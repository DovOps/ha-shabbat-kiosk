"""Persistent display profiles, launch dispatch and target lifecycle."""
from __future__ import annotations

import asyncio
from datetime import timedelta
import logging
from time import time
from uuid import uuid4

from homeassistant.core import callback
from homeassistant.exceptions import HomeAssistantError
from homeassistant.helpers.event import async_call_later, async_track_time_interval
from homeassistant.helpers.storage import Store

from .backup import make_backup, normalize_settings, review_import, REVISION_KEY
from .configuration import effective_settings, lines
from .const import DOMAIN, MAX_TARGETS
from .echo import EchoRequest, FALLBACK_LEAD, QUICK_RETRY
from .layouts import identifier, layout, next_action, target, timestamp, valid_progress, window

_LOGGER = logging.getLogger(__name__)
HEARTBEAT_TTL = 90
STARTUP_GRACE = 45
TARGET_IDENTITY = ("profile", "type", "url", "launch_script", "device_id", "silk_bridge", "echo_confirmation")


def store_key(entry_id):
    return f"{DOMAIN}.displays.{entry_id}"


class DisplayManager:
    def __init__(self, controller):
        self.controller = controller
        self.hass = controller.hass
        self.store = Store(self.hass, 1, store_key(controller.entry.entry_id), atomic_writes=True)
        self.layouts = {}
        self.targets = {}
        self.progress = {}
        self.outcomes = {}
        self.heartbeats = {}
        self.requests = {}
        self.lock = asyncio.Lock()
        self.timer = None
        self.started_at = time()
        self.closed = False
        self.storage_healthy = True
        self.configuration_recovery = None
        self.import_pending = False

    @property
    def profiles(self):
        return lines(self.controller.settings["profiles"])

    async def async_start(self):
        try:
            data = await self.store.async_load() or {}
            self.layouts = {identifier(key): layout(value) for key, value in data.get("layouts", {}).items()}
            # Retain definitions of temporarily removed profiles, but do not
            # publish or run them until that profile is configured again.
            self.targets = {
                identifier(key): target(value, [value["profile"]])
                for key, value in data.get("targets", {}).items()
            }
            self.progress = data.get("progress", {})
            self.outcomes = data.get("outcomes", {})
            if (not isinstance(self.progress, dict) or not isinstance(self.outcomes, dict)
                or not all(valid_progress(value) for value in self.progress.values())):
                raise ValueError("Invalid target storage")
            recovery = data.get("configuration_recovery")
            if recovery is not None:
                if not isinstance(recovery, dict) or set(recovery) != {"revision", "settings"}:
                    raise ValueError("Invalid configuration recovery record")
                revision = identifier(recovery["revision"])
                settings = normalize_settings(recovery["settings"])
                self.configuration_recovery = {"revision": revision, "settings": settings}
                entry = self.controller.entry
                if entry.options.get(REVISION_KEY) != revision:
                    # The display Store was committed before the HA entry update.
                    # Recover its matching configuration before any provider starts.
                    self.hass.config_entries.async_update_entry(
                        entry, options={**settings, REVISION_KEY: revision}
                    )
                    self.controller.settings = effective_settings(entry.data, entry.options)
        except Exception:
            self.storage_healthy = False
            _LOGGER.exception("Unable to restore kiosk display settings")
        self.started_at = time()
        self.timer = async_track_time_interval(self.hass, self._periodic, timedelta(seconds=15))

    async def async_stop(self):
        self.closed = True
        if self.timer:
            self.timer()
        async with self.lock:
            for request in self.requests.values():
                request.cancel()
            self.requests.clear()

    async def _save(self):
        if not self.storage_healthy:
            raise HomeAssistantError("Display storage unavailable")
        try:
            await self.store.async_save({
                "layouts": self.layouts, "targets": self.targets,
                "progress": self.progress, "outcomes": self.outcomes,
                "configuration_recovery": self.configuration_recovery,
            })
        except Exception as exc:
            self.storage_healthy = False
            self.controller.notify()
            raise HomeAssistantError("Unable to save display settings") from exc

    @callback
    def config_attributes(self):
        return {
            "layouts": {key: value for key, value in self.layouts.items() if key in self.profiles},
            "targets": {key: value for key, value in self.targets.items() if value["profile"] in self.profiles},
            "target_health_entity": self.controller.ids.get("targets"),
            "display_storage_healthy": self.storage_healthy,
        }

    def _target(self, target_id):
        config = self.targets.get(target_id)
        if not config or config["profile"] not in self.profiles:
            raise HomeAssistantError("Select a configured display target")
        return config

    def _available(self):
        if self.closed or self.import_pending or not self.storage_healthy:
            raise HomeAssistantError("Display settings unavailable or reloading")

    def _configuration(self):
        self._available()
        entry = self.controller.entry
        settings = effective_settings(entry.data, entry.options)
        if settings != self.controller.settings:
            raise HomeAssistantError("Integration settings are reloading")
        return make_backup(settings, self.layouts, self.targets)

    async def async_export_configuration(self):
        async with self.lock:
            return self._configuration()

    async def async_review_configuration(self, raw, enable_schedules):
        async with self.lock:
            _, review = review_import(self.hass, raw, enable_schedules, self._configuration())
            return review

    async def async_import_configuration(self, raw, enable_schedules, digest):
        async with self.lock:
            current = self._configuration()
            backup, review = review_import(self.hass, raw, enable_schedules, current)
            if review["digest"] != digest:
                raise HomeAssistantError("Configuration changed. Review this backup again.")
            revision = uuid4().hex
            recovery = {"revision": revision, "settings": backup["settings"]}
            # Keep local run state only for targets whose dispatch identity is unchanged.
            retained = {
                key for key, config in backup["targets"].items()
                if key in self.targets and all(self.targets[key].get(field) == config.get(field) for field in TARGET_IDENTITY)
            }
            progress = {key: dict(value) for key, value in self.progress.items() if key in retained}
            for key, value in progress.items():
                if not backup["targets"][key]["scheduled"]:
                    value["restore_attempted"] = True
            outcomes = {key: value for key, value in self.outcomes.items() if key in retained}
            previous_options = dict(self.controller.entry.options)
            self.import_pending = True
            try:
                await self.store.async_save({
                    "layouts": backup["layouts"], "targets": backup["targets"],
                    "progress": progress, "outcomes": outcomes,
                    "configuration_recovery": recovery,
                })
            except Exception as exc:
                self.import_pending = False
                raise HomeAssistantError("Unable to save imported configuration") from exc
            if self.controller.entry.options != previous_options:
                # Another native settings edit completed during the Store write.
                # Restore prior definitions and require a new import review.
                await self._save()
                self.import_pending = False
                raise HomeAssistantError("Integration settings changed. Review this backup again.")
            # The old runtime remains inert until the entry reloads. A crash
            # before updating the entry is recovered from the same atomic Store.
            try:
                self.hass.config_entries.async_update_entry(
                    self.controller.entry, options={**backup["settings"], REVISION_KEY: revision}
                )
            except Exception as exc:
                raise HomeAssistantError("Configuration saved for recovery; reload the integration to finish") from exc

    async def async_layout(self, profile, raw):
        async with self.lock:
            self._available()
            if profile not in self.profiles:
                raise HomeAssistantError("Select a configured display profile")
            previous = dict(self.layouts)
            if raw is None:
                self.layouts.pop(profile, None)
            else:
                self.layouts[profile] = layout(raw)
            try:
                await self._save()
            except HomeAssistantError:
                self.layouts = previous
                self.controller.notify()
                raise
            self.controller.notify()

    async def async_target(self, target_id, raw):
        async with self.lock:
            self._available()
            identifier(target_id)
            saved = (dict(self.targets), dict(self.progress), dict(self.outcomes), dict(self.heartbeats))
            previous = self.targets.get(target_id)
            if raw is None:
                self.targets.pop(target_id, None)
            else:
                if not previous and len(self.targets) >= MAX_TARGETS:
                    raise HomeAssistantError("Maximum display targets reached")
                self.targets[target_id] = target(raw, self.profiles)
            current = self.targets.get(target_id)
            if previous is None or current is None or any(previous.get(key) != current.get(key) for key in TARGET_IDENTITY):
                self.progress.pop(target_id, None)
                self.outcomes.pop(target_id, None)
                self.heartbeats.pop(target_id, None)
            elif previous["scheduled"] and not current["scheduled"] and target_id in self.progress:
                self.progress[target_id] = {**self.progress[target_id], "restore_attempted": True}
            try:
                await self._save()
            except HomeAssistantError:
                self.targets, self.progress, self.outcomes, self.heartbeats = saved
                self.controller.notify()
                raise
            if previous != current:
                self._cancel_request(target_id)
            self.controller.notify()

    def _visible(self, target_id, now):
        heartbeat = self.heartbeats.get(target_id)
        return bool(heartbeat and heartbeat["visible"] and 0 <= now - heartbeat["last_seen"] <= HEARTBEAT_TTL)

    async def async_heartbeat(self, call):
        # Ephemeral observations are updated synchronously on HA's event loop.
        # They remain available while an independent launch service is slow.
        if self.closed:
            return
        config = self._target(call.data["target_id"])
        if config["profile"] != call.data["profile"]:
            raise HomeAssistantError("Display profile does not match target")
        target_id = call.data["target_id"]
        now = time()
        request = self.requests.get(target_id)
        if request and call.data.get("launch_id") != request.launch_id:
            # Do not let another tab acknowledge a request or mask its fallback.
            if (now - self.outcomes[target_id]["last_request"] < HEARTBEAT_TTL
                    or request.scheduled and request.deadline and now < request.deadline):
                return
            self._cancel_request(target_id)
            request = None
        visible = call.data["visible"]
        self.heartbeats[target_id] = {
            "visible": visible,
            "focused": visible and call.data.get("focused", False),
            "fullscreen": visible and call.data["fullscreen"],
            "wake_lock": visible and call.data["wake_lock"],
            "last_seen": now,
        }
        if request:
            request.observe(self.heartbeats[target_id], now)
        self.controller.notify()

    @callback
    def health(self, now=None):
        now = time() if now is None else now
        result = {}
        for target_id, config in self.targets.items():
            if config["profile"] not in self.profiles:
                continue
            heartbeat = self.heartbeats.get(target_id, {})
            request = self.requests.get(target_id)
            fresh = bool(heartbeat and 0 <= now - heartbeat["last_seen"] <= HEARTBEAT_TTL)
            result[target_id] = {
                **self.outcomes.get(target_id, {}),
                "last_seen": heartbeat.get("last_seen"),
                "online": fresh,
                "focused": fresh and heartbeat.get("focused", False),
                "confirmation": request.confirmation if request and fresh else None,
                "retry_pending": bool(request and request.cancel_timer),
                "visible": fresh and heartbeat.get("visible", False),
                "fullscreen": fresh and heartbeat.get("fullscreen", False),
                "wake_lock": fresh and heartbeat.get("wake_lock", False),
                "window": dict(self.progress[target_id]) if target_id in self.progress else None,
            }
        return result

    async def _dispatch(self, target_id, config, action, now, context=None, progress=None, request=None, retry=False):
        """Record dispatch intent before service call; failure remains visible."""
        self.outcomes[target_id] = {"status": f"{action}_requested", "last_request": now}
        await self._save()
        self.controller.notify()
        try:
            if action == "restore":
                script = config.get("restore_script")
                if not script:
                    raise HomeAssistantError("No restore script configured")
                await self._script(script, target_id, config, context)
            elif config["type"] == "browser":
                self.outcomes[target_id]["status"] = "open_manually"
                return
            elif config["type"] in {"echo_show", "script"}:
                if request and (not self._permitted() or (request.deadline is not None and time() >= request.deadline)):
                    raise HomeAssistantError("Echo launch blocked")
                await self._script(config["launch_script"], target_id, config, context, request, retry)
            else:
                if not self.hass.services.has_service("fully_kiosk", "load_url"):
                    raise HomeAssistantError("Fully Kiosk action unavailable")
                await asyncio.wait_for(self.hass.services.async_call(
                    "fully_kiosk", "load_url", {"device_id": config["device_id"], "url": config["url"]},
                    blocking=True, context=context,
                ), timeout=20)
            self.outcomes[target_id]["status"] = f"{action}_dispatched"
            if progress is not None and action == "launch":
                progress["launched"] = True
        except Exception as exc:
            self.outcomes[target_id]["status"] = f"{action}_failed"
            self.outcomes[target_id]["error"] = str(exc)[:240]
            raise HomeAssistantError(f"Display {action} failed: {exc}") from exc
        finally:
            await self._save()
            self.controller.notify()

    async def _script(self, script, target_id, config, context, request=None, retry=False):
        state = self.hass.states.get(script)
        if not state or state.state != "off" or not self.hass.services.has_service("script", "turn_on"):
            raise HomeAssistantError("Selected script is unavailable or already running")
        variables = {"kiosk_url": config["url"], "kiosk_profile": config["profile"], "kiosk_target": target_id}
        if request:
            # Direct script service waits for completion. script.turn_on only queues it.
            variables.update(request.variables(config["url"], retry))
            service, data = script.split(".", 1)[1], variables
        else:
            service, data = "turn_on", {"entity_id": script, "variables": variables}
        await asyncio.wait_for(self.hass.services.async_call(
            "script", service, data, blocking=True, context=context,
        ), timeout=20)

    async def async_action(self, target_id, action, context):
        async with self.lock:
            self._available()
            config = self._target(target_id)
            if action == "launch" and self._visible(target_id, time()):
                latest = self.heartbeats[target_id]
                if (not config.get("echo_confirmation") or latest.get("focused")
                        or latest["fullscreen"] and latest["wake_lock"]):
                    raise HomeAssistantError("Target is already reporting a visible page")
            if config.get("echo_confirmation"):
                if not self._permitted():
                    raise HomeAssistantError("Check the observance and HOME status before launching")
                if action == "launch":
                    return await self._launch_echo(target_id, config, time(), context)
                self._cancel_request(target_id)
            await self._dispatch(target_id, config, action, time(), context)

    def _permitted(self):
        return (not self.closed and not self.import_pending and self.storage_healthy
                and self._state("issur_melacha") == "off"
                and (not self.controller.settings["oref_enabled"] or self.controller.safe_to_share))

    def _cancel_request(self, target_id):
        if request := self.requests.pop(target_id, None):
            request.cancel()

    async def _launch_echo(self, target_id, config, now, context=None, progress=None, fallback=False):
        self._cancel_request(target_id)
        self.heartbeats.pop(target_id, None)
        deadline = progress["start"] if progress else timestamp(self._state("candle_lighting"))
        request = EchoRequest(progress is not None, deadline if deadline and deadline > now else None)
        self.requests[target_id] = request
        await self._dispatch(target_id, config, "launch", now, context, progress, request, fallback)
        if fallback or request.confirmation or not self._permitted():
            return

        async def retry(_when):
            async with self.lock:
                if self.requests.get(target_id) is not request:
                    return
                request.cancel_timer = None
                at = time()
                if (request.confirmed(at) or not self._permitted()
                    or request.deadline is not None and at >= request.deadline):
                    self.controller.notify()
                    return
                if progress is not None:
                    progress["attempts"] += 1
                    progress["last_attempt"] = at
                request.retried = True
                try:
                    await self._dispatch(target_id, config, "launch", at, context, progress, request, True)
                except HomeAssistantError:
                    _LOGGER.warning("Echo retry failed for %s", target_id)

        request.cancel_timer = async_call_later(self.hass, QUICK_RETRY, retry)
        self.controller.notify()

    async def _echo_slot(self, target_id, config, progress, now):
        remaining = progress["start"] - now
        if not 0 < remaining <= 1800 or not self._permitted():
            return
        fallback = remaining <= FALLBACK_LEAD
        slot = "fallback" if fallback else "initial"
        if progress.get(slot):
            return
        progress[slot] = True
        pending = self.requests.get(target_id)
        last = self.outcomes.get(target_id, {}).get("last_request")
        if self._visible(target_id, now) or (pending and pending.cancel_timer) or (
            last is not None and 0 <= now - last < QUICK_RETRY
        ):
            await self._save()
            return
        progress["attempts"] += 1
        progress["last_attempt"] = now
        await self._launch_echo(target_id, config, now, progress=progress, fallback=fallback)

    async def _periodic(self, _now):
        # Allow connected browsers to report again after any entry/core reload.
        if self.hass.is_running and time()-self.started_at >= STARTUP_GRACE:
            await self.async_reconcile()

    def _state(self, key):
        entity_id = self.controller.settings.get(key)
        state = self.hass.states.get(entity_id) if entity_id else None
        return state.state if state else None

    async def async_reconcile(self, now=None):
        now = time() if now is None else now
        async with self.lock:
            if self.closed or self.import_pending or not self.storage_healthy:
                return
            for target_id, config in self.targets.items():
                if not config["scheduled"] or config["profile"] not in self.profiles:
                    continue
                try:
                    await self._reconcile_target(target_id, config, max(now, time()))
                except Exception:
                    _LOGGER.exception("Scheduled kiosk target action failed for %s", target_id)
                    if not self.storage_healthy:
                        break
            self.controller.notify()

    async def _reconcile_target(self, target_id, config, now):
        progress = self.progress.get(target_id)
        if progress:
            action = next_action(progress, config, now, self._visible(target_id, now))
            if action == "restore":
                if not config.get("echo_confirmation") or now - progress["end"] <= 900:
                    if config.get("echo_confirmation") and not self._permitted():
                        return
                    self._cancel_request(target_id)
                    progress["restore_attempted"] = True
                    await self._dispatch(target_id, config, action, now)
                    return
            if now >= progress["end"]:
                progress = None
        if progress is None:
            candidate = window(self._state("candle_lighting"), self._state("havdalah"), now, config["lead_minutes"])
            previous = self.progress.get(target_id)
            if not candidate or (previous and candidate["start"] <= previous["start"]):
                return
            self.progress[target_id] = progress = candidate
            await self._save()
        if config.get("echo_confirmation"):
            return await self._echo_slot(target_id, config, progress, now)
        recent_request = self.outcomes.get(target_id, {})
        if recent_request.get("status") in {"launch_requested", "launch_dispatched", "launch_failed"}:
            last = recent_request.get("last_request")
            if last is not None and 0 <= now-last < config["retry_seconds"]:
                return
        if next_action(progress, config, now, self._visible(target_id, now)) == "launch":
            progress["attempts"] += 1
            progress["last_attempt"] = now
            await self._dispatch(target_id, config, "launch", now, progress=progress)

"""Persistent display profiles, launch dispatch and target lifecycle."""
from __future__ import annotations

import asyncio
from datetime import timedelta
import logging
from time import time

from homeassistant.core import callback
from homeassistant.exceptions import HomeAssistantError
from homeassistant.helpers.event import async_track_time_interval
from homeassistant.helpers.storage import Store

from .configuration import lines
from .const import DOMAIN
from .layouts import identifier, layout, next_action, target, valid_progress, window

_LOGGER = logging.getLogger(__name__)
HEARTBEAT_TTL = 90
STARTUP_GRACE = 45
MAX_TARGETS = 16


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
        self.lock = asyncio.Lock()
        self.timer = None
        self.started_at = time()
        self.closed = False
        self.storage_healthy = True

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
            pass

    async def _save(self):
        if not self.storage_healthy:
            raise HomeAssistantError("Display storage unavailable")
        try:
            await self.store.async_save({
                "layouts": self.layouts, "targets": self.targets,
                "progress": self.progress, "outcomes": self.outcomes,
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
        if self.closed or not self.storage_healthy:
            raise HomeAssistantError("Display settings unavailable")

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
            identity = ("profile", "type", "url", "launch_script", "device_id")
            if previous is None or current is None or any(previous.get(key) != current.get(key) for key in identity):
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
        visible = call.data["visible"]
        self.heartbeats[call.data["target_id"]] = {
            "visible": visible,
            "fullscreen": visible and call.data["fullscreen"],
            "wake_lock": visible and call.data["wake_lock"],
            "last_seen": time(),
        }
        self.controller.notify()

    @callback
    def health(self, now=None):
        now = time() if now is None else now
        result = {}
        for target_id, config in self.targets.items():
            if config["profile"] not in self.profiles:
                continue
            heartbeat = self.heartbeats.get(target_id, {})
            fresh = bool(heartbeat and 0 <= now - heartbeat["last_seen"] <= HEARTBEAT_TTL)
            result[target_id] = {
                **self.outcomes.get(target_id, {}),
                "last_seen": heartbeat.get("last_seen"),
                "online": fresh,
                "visible": fresh and heartbeat.get("visible", False),
                "fullscreen": fresh and heartbeat.get("fullscreen", False),
                "wake_lock": fresh and heartbeat.get("wake_lock", False),
                "window": dict(self.progress[target_id]) if target_id in self.progress else None,
            }
        return result

    async def _dispatch(self, target_id, config, action, now, context=None, progress=None):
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
                await self._script(config["launch_script"], target_id, config, context)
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

    async def _script(self, script, target_id, config, context):
        state = self.hass.states.get(script)
        if not state or state.state != "off" or not self.hass.services.has_service("script", "turn_on"):
            raise HomeAssistantError("Selected script is unavailable or already running")
        await asyncio.wait_for(self.hass.services.async_call("script", "turn_on", {
            "entity_id": script,
            "variables": {"kiosk_url": config["url"], "kiosk_profile": config["profile"],
                          "kiosk_target": target_id},
        }, blocking=True, context=context), timeout=20)

    async def async_action(self, target_id, action, context):
        async with self.lock:
            self._available()
            config = self._target(target_id)
            if action == "launch" and self._visible(target_id, time()):
                raise HomeAssistantError("Target is already reporting a visible page")
            await self._dispatch(target_id, config, action, time(), context)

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
            if self.closed or not self.storage_healthy:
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
        recent_request = self.outcomes.get(target_id, {})
        if recent_request.get("status") in {"launch_requested", "launch_dispatched", "launch_failed"}:
            last = recent_request.get("last_request")
            if last is not None and 0 <= now-last < config["retry_seconds"]:
                return
        if next_action(progress, config, now, self._visible(target_id, now)) == "launch":
            progress["attempts"] += 1
            progress["last_attempt"] = now
            await self._dispatch(target_id, config, "launch", now, progress=progress)

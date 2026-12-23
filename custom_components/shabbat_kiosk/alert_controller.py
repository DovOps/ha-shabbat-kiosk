"""Durable local alert state and isolated administrator simulations."""

from __future__ import annotations

import asyncio
from datetime import datetime, timedelta, timezone
import logging
from math import isfinite

from homeassistant.const import EVENT_HOMEASSISTANT_STARTED
from homeassistant.core import callback
from homeassistant.exceptions import HomeAssistantError
from homeassistant.helpers.event import async_call_later, async_track_state_change_event, async_track_time_interval
from homeassistant.helpers.storage import Store

from .alert_model import ACTIVE_CATEGORIES, TRUSTED_CHANNELS, apply_record, display_status
from .configuration import display_config, effective_settings, lines
from .const import DOMAIN, SIMULATION_EVENT
from .provider import snapshot
from .launch import DisplayManager
from .flow import FlowReader

_LOGGER = logging.getLogger(__name__)

SPEECH = {
    "en": {
        "warning": "This is a test only. Simulated Oref advance warning. This is a test.",
        "shelter": "This is a test only. Simulated Oref shelter alert. This is a test.",
        "all_clear": "This is a test only. Simulated Oref all clear. This is a test.",
    },
    "he": {
        "warning": "זוהי בדיקה בלבד. הדמיית התרעה מקדימה. זוהי בדיקה.",
        "shelter": "זוהי בדיקה בלבד. הדמיית התרעת פיקוד העורף. זוהי בדיקה.",
        "all_clear": "זוהי בדיקה בלבד. הדמיית סיום האירוע. זוהי בדיקה.",
    },
    "fr": {
        "warning": "Ceci est uniquement un test. Préalerte Oref simulée. Ceci est un test.",
        "shelter": "Ceci est uniquement un test. Alerte de mise à l'abri Oref simulée. Ceci est un test.",
        "all_clear": "Ceci est uniquement un test. Fin d'alerte Oref simulée. Ceci est un test.",
    },
    "es": {
        "warning": "Esto es solo una prueba. Prealerta Oref simulada. Esto es una prueba.",
        "shelter": "Esto es solo una prueba. Alerta de refugio Oref simulada. Esto es una prueba.",
        "all_clear": "Esto es solo una prueba. Fin de alerta Oref simulado. Esto es una prueba.",
    },
    "ru": {
        "warning": "Это только тест. Имитация предупреждения Ореф. Это тест.",
        "shelter": "Это только тест. Имитация тревоги Ореф. Это тест.",
        "all_clear": "Это только тест. Имитация отбоя Ореф. Это тест.",
    },
    "ar": {
        "warning": "هذا اختبار فقط. محاكاة إنذار مبكر. هذا اختبار.",
        "shelter": "هذا اختبار فقط. محاكاة تنبيه الاحتماء. هذا اختبار.",
        "all_clear": "هذا اختبار فقط. محاكاة انتهاء التنبيه. هذا اختبار.",
    },
}


def utc_now():
    return datetime.now(timezone.utc).timestamp()


def store_key(entry_id):
    return f"{DOMAIN}.{entry_id}"


def valid_saved_record(area, record):
    return (
        isinstance(area, str) and isinstance(record, dict)
        and record.get("area") == area
        and isinstance(record.get("category"), int)
        and isinstance(record.get("source"), str)
        and isinstance(record.get("title"), str)
        and isinstance(record.get("date"), str)
        and isinstance(record.get("timestamp"), (int, float))
        and isfinite(record["timestamp"])
    )


class KioskController:
    def __init__(self, hass, entry):
        self.hass = hass
        self.entry = entry
        self.settings = effective_settings(entry.data, entry.options)
        self.store = Store(hass, 1, store_key(entry.entry_id), atomic_writes=True)
        self.lock = asyncio.Lock()
        self.known = {}
        self.areas = []
        self.storage_healthy = True
        self.simulation = None
        self.simulation_timer = None
        self.live = {"phase": "unavailable", "source_available": False}
        self.ids = {}
        self.listeners = set()
        self.unsubscribers = []
        self.closed = False
        self.displays = DisplayManager(self)
        self.flow = FlowReader(hass, self.settings["flow_enabled"])

    async def async_start(self):
        await self.displays.async_start()
        self.flow = FlowReader(self.hass, self.settings["flow_enabled"])
        try:
            saved = await self.store.async_load() or {}
            records = saved.get("records", {})
            areas = saved.get("areas", [])
            if not isinstance(records, dict) or not isinstance(areas, list):
                raise ValueError("Invalid stored alert state")
            self.known = {area: record for area, record in records.items() if valid_saved_record(area, record)}
            self.storage_healthy = len(self.known) == len(records)
            self.areas = [area for area in areas if isinstance(area, str)]
        except Exception:
            self.storage_healthy = False
            _LOGGER.exception("Could not restore Oref kiosk state")

        if self.settings["oref_enabled"]:
            watch = [
                self.settings.get("home_alert"),
                *(self.settings.get("oref_area_entities") or []),
                *(self.settings.get("oref_event_entities") or []),
            ]
            watched = list(dict.fromkeys(entity for entity in watch if entity))
            if watched:
                self.unsubscribers.append(async_track_state_change_event(self.hass, watched, self._source_changed))
        self.unsubscribers.append(async_track_time_interval(
            self.hass, self._periodic, timedelta(seconds=5)
        ))
        self.unsubscribers.append(self.hass.bus.async_listen_once(
            EVENT_HOMEASSISTANT_STARTED, self._started
        ))
        if self.settings["flow_enabled"]:
            self.unsubscribers.append(async_track_time_interval(
                self.hass, self._refresh_flow, timedelta(seconds=30)
            ))
            await self.flow.async_refresh()
        await self.async_reconcile()

    async def async_stop(self):
        self.closed = True
        await self.displays.async_stop()
        for unsubscribe in self.unsubscribers:
            unsubscribe()
        self.unsubscribers.clear()
        async with self.lock:
            self._cancel_simulation_timer()
            self.simulation = None

    @callback
    def add_listener(self, listener):
        self.listeners.add(listener)
        return lambda: self.listeners.discard(listener)

    @callback
    def register_id(self, key, entity_id):
        self.ids[key] = entity_id
        self.notify()

    @callback
    def notify(self):
        for listener in list(self.listeners):
            listener()

    async def _source_changed(self, event):
        await self.async_reconcile(event.data.get("new_state"))

    async def _periodic(self, _now):
        await self.async_reconcile()

    async def _started(self, _event):
        await self.async_reconcile()
        await self._refresh_flow(None)

    async def _refresh_flow(self, _now):
        if self.closed:
            return
        await self.flow.async_refresh()
        if not self.closed:
            self.notify()

    async def save(self):
        try:
            await self.store.async_save({"records": self.known, "areas": self.areas})
        except Exception:
            self.storage_healthy = False
            _LOGGER.exception("Could not persist Oref kiosk state")

    async def async_reconcile(self, incoming=None):
        async with self.lock:
            if self.closed:
                return
            await self._reconcile(incoming)

    async def _reconcile(self, incoming=None):
        sample = snapshot(self.hass.states, self.settings, self.areas, incoming)
        changed = sample.areas != self.areas
        self.areas = sample.areas
        now = utc_now()
        for record in sorted(sample.records, key=lambda item: item["timestamp"]):
            if record["timestamp"] <= now + 300:
                changed = apply_record(self.known, record, self.areas) or changed

        trusted_active = any(
            record["source"] in TRUSTED_CHANNELS and record["timestamp"] <= now + 300
            for record in sample.current_active
        )
        if (
            (sample.home_state == "on" or sample.area_state == "alert")
            and not sample.synthetic_active and not trusted_active
        ):
            # An active local report without details must survive restart as
            # unresolved; subsequent genuine alert data can replace provenance.
            for area in self.areas:
                previous = self.known.get(area)
                if not previous or previous["category"] not in ACTIVE_CATEGORIES:
                    self.known[area] = {
                        "area": area, "category": 4, "source": "unverified",
                        "title": "", "timestamp": now,
                        "date": datetime.fromtimestamp(now, timezone.utc).isoformat(),
                    }
                    changed = True

        if changed:
            await self.save()

        phase, record, available, deadline = display_status(
            self.known, self.areas, sample.home_state, sample.area_state,
            now, self.settings["amber_backoff_minutes"], sample.synthetic_active,
        )
        if not self.storage_healthy:
            available = False
            if phase == "normal":
                phase = "unavailable"
        if not self.settings["oref_enabled"]:
            phase, available = "disabled", False

        self.live = {
            "phase": phase,
            "source_available": available,
            "storage_healthy": self.storage_healthy,
            "areas": self.areas,
            "provider_home_state": sample.home_state,
            "provider_area_state": sample.area_state,
            "amber_backoff_minutes": self.settings["amber_backoff_minutes"],
            "warning_until": datetime.fromtimestamp(deadline, timezone.utc).isoformat() if deadline else None,
            "last_record": record,
            "active_records": [
                value for area, value in self.known.items()
                if area in self.areas and value["category"] in ACTIVE_CATEGORIES
            ],
        }
        if self.simulation and now >= self.simulation["expires_at"]:
            self._clear_simulation()
        if self.simulation and self.simulation["show_on_kiosk"] and not self.safe_to_share:
            # A suppressed test must never reappear on a shared screen.
            self.simulation["show_on_kiosk"] = False
        self.notify()

    @property
    def safe_to_share(self):
        return self.live["phase"] == "normal" and self.live["source_available"]

    @callback
    def settings_attributes(self):
        return {
            "display": {
                **display_config(self.settings, self.ids),
                **self.displays.config_attributes(),
            },
            "live_entity": self.ids.get("oref_home"),
            "simulation_entity": self.ids.get("simulation"),
            "oref_enabled": self.settings["oref_enabled"],
            "home_source": self.settings.get("home_alert"),
            "area_sources": self.settings.get("oref_area_entities") or [],
            "event_sources": self.settings.get("oref_event_entities") or [],
            "all_source": self.settings.get("all_alert"),
            "amber_backoff_minutes": self.settings["amber_backoff_minutes"],
            "audio_mode": self.settings["audio_mode"],
            "audio_targets": self.settings["audio_targets"] if self.settings["audio_mode"] != "none" else [],
            "related_automations": self.settings.get("related_automations") or [],
            "profiles": lines(self.settings["profiles"]),
            "configuration_entry_id": self.entry.entry_id,
        }

    @callback
    def _cancel_simulation_timer(self):
        if self.simulation_timer:
            self.simulation_timer()
            self.simulation_timer = None

    @callback
    def _clear_simulation(self):
        self._cancel_simulation_timer()
        self.simulation = None
        self.notify()

    async def _expire(self, _now):
        async with self.lock:
            # A replaced simulation may have a later deadline.
            if self.simulation and utc_now() >= self.simulation["expires_at"]:
                self._clear_simulation()

    def _audio_call(self, kind, target):
        mode = self.settings["audio_mode"]
        selected = self.settings["audio_targets"]
        player = self.hass.states.get(target)
        if mode == "none" or target not in selected:
            raise HomeAssistantError("Select a configured test audio target.")
        if not player or player.state in {"unavailable", "unknown"}:
            raise HomeAssistantError("The test audio target is unavailable.")
        language = self.settings["language"]
        if language == "auto":
            language = self.hass.config.language
        message = SPEECH.get(language.lower().replace("_", "-").split("-")[0], SPEECH["en"])[kind]
        if mode == "tts":
            engine = self.settings.get("tts_entity")
            engine_state = self.hass.states.get(engine) if engine else None
            if not engine_state or engine_state.state in {"unavailable", "unknown"} or not self.hass.services.has_service("tts", "speak"):
                raise HomeAssistantError("The configured TTS provider is unavailable.")
            return "tts", "speak", {
                "entity_id": engine, "media_player_entity_id": target, "message": message,
            }
        if not self.hass.services.has_service("notify", "alexa_media"):
            raise HomeAssistantError("The Alexa Media Player notification service is unavailable.")
        return "notify", "alexa_media", {
            "target": [target], "message": message, "data": {"type": "tts"},
        }

    async def async_simulate(self, call):
        kind = call.data["kind"]
        audio_call = None
        async with self.lock:
            if self.closed:
                raise HomeAssistantError("Shabbat Kiosk is unloading.")
            if kind == "stop":
                self._clear_simulation()
                self.hass.bus.async_fire(SIMULATION_EVENT, {"kind": "stop", "simulation": True}, context=call.context)
                return
            await self._reconcile()
            profile = call.data.get("target_profile")
            target = call.data.get("audio_target")
            share = bool(profile)
            if share and profile not in lines(self.settings["profiles"]):
                raise HomeAssistantError("Select a configured display profile.")
            if (share or target) and not self.safe_to_share:
                raise HomeAssistantError("Shared display and audio require a normal, available HOME status.")
            if target:
                if not call.data["confirm_audio"]:
                    raise HomeAssistantError("Separate audio confirmation is required.")
                audio_call = self._audio_call(kind, target)
            seconds = call.data["duration_seconds"]
            self._cancel_simulation_timer()
            self.simulation = {
                "kind": kind, "test": True, "show_on_kiosk": share,
                "target_profile": profile, "audio_target": target,
                "expires_at": utc_now() + seconds,
            }
            self.simulation_timer = async_call_later(self.hass, seconds, self._expire)
            self.notify()
            self.hass.bus.async_fire(SIMULATION_EVENT, {
                "kind": kind, "simulation": True, "area": "HOME",
                "show_on_kiosk": share, "target_profile": profile, "audio_requested": bool(target),
            }, context=call.context)

        # Do not block live-provider reconciliation while a test audio action
        # executes. The action is selected only after explicit confirmation.
        if audio_call:
            await self.hass.services.async_call(*audio_call, blocking=True, context=call.context)

    async def async_configure_backoff(self, minutes):
        # Persist in the config entry. The options update listener reloads it.
        async with self.displays.lock:
            self.displays._available()
            values = {**self.settings, "amber_backoff_minutes": minutes}
            self.hass.config_entries.async_update_entry(self.entry, options=values)

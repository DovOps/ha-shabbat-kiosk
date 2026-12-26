"""Versioned configuration-only backups and administrator review commands."""
from __future__ import annotations

from hashlib import sha256
import json

import voluptuous as vol
from homeassistant.components import websocket_api
from homeassistant.exceptions import HomeAssistantError
from homeassistant.helpers import device_registry as dr

from .configuration import NIGHT_DIM_FIELDS, effective_settings, lines, validate_alerts, validate_display
from .const import DEFAULTS, DISPLAY_ENTITIES, LANGUAGES, MAX_TARGETS
from .layouts import boolean, choice, entity_id, identifier, integer, layout, target, text

FORMAT = "shabbat-kiosk-configuration"
VERSION = 1
MAX_BYTES = 1024 * 1024
REVISION_KEY = "configuration_revision"
SINGLE_ENTITIES = {
    **DISPLAY_ENTITIES, "home_alert": ["binary_sensor"], "all_alert": ["binary_sensor"],
    "tts_entity": ["tts"],
}
MULTIPLE_ENTITIES = {
    "oref_area_entities": ["sensor"], "oref_event_entities": ["event"],
    "related_automations": ["automation"], "audio_targets": ["media_player"],
}
SETTINGS_FIELDS = set(DEFAULTS) | set(SINGLE_ENTITIES) | set(MULTIPLE_ENTITIES)


def canonical(value):
    return json.dumps(value, ensure_ascii=False, sort_keys=True, separators=(",", ":"), allow_nan=False)


def normalize_settings(raw):
    if not isinstance(raw, dict) or set(raw) - SETTINGS_FIELDS:
        raise ValueError("Unknown or invalid integration settings")
    values = effective_settings(raw, {})
    result = {
        "title": text(values["title"], 256),
        "language": choice(values["language"], {"auto", *LANGUAGES}),
        "timezone": text(values["timezone"], 128),
        "theme": choice(values["theme"], {"light", "dark"}),
        "profiles": text(values["profiles"], 16000, required=True),
        "home_areas": text(values["home_areas"], 16000),
        "audio_mode": choice(values["audio_mode"], {"none", "tts", "alexa_media"}),
        **{f"night_dim_{key}": values[f"night_dim_{key}"] for key in NIGHT_DIM_FIELDS},
    }
    for key in ("seconds", "hour12", "countdown_enabled", "flow_enabled", "ksym_enabled", "oref_enabled"):
        result[key] = boolean(values[key])
    for key, minimum, maximum in (
        ("countdown_lead_minutes", 1, 1440),
        ("countdown_cycle_seconds", 5, 300),
        ("countdown_duration_seconds", 1, 299),
        ("amber_backoff_minutes", 1, 120),
    ):
        result[key] = integer(values[key], minimum, maximum)
    for key, domains in SINGLE_ENTITIES.items():
        if key in values:
            result[key] = entity_id(values[key], {domains} if isinstance(domains, str) else set(domains))
    for key, domains in MULTIPLE_ENTITIES.items():
        entities = values.get(key, [])
        if not isinstance(entities, list) or len(entities) > 128:
            raise ValueError(f"Invalid entity list: {key}")
        result[key] = list(dict.fromkeys(entity_id(item, set(domains)) for item in entities))
    error = validate_display(result) or validate_alerts(result)
    if error:
        raise ValueError(error)
    return result


def normalize_backup(raw, enable_schedules=False):
    if not isinstance(raw, dict) or set(raw) != {"format", "version", "settings", "layouts", "targets"}:
        raise ValueError("Invalid kiosk backup structure")
    if raw["format"] != FORMAT or type(raw["version"]) is not int or raw["version"] != VERSION:
        raise ValueError("Unsupported kiosk backup version")
    if len(canonical(raw).encode("utf-8")) > MAX_BYTES:
        raise ValueError("Kiosk backup exceeds the 1 MiB limit")
    settings = normalize_settings(raw["settings"])
    profiles = lines(settings["profiles"])
    if not isinstance(raw["layouts"], dict) or not isinstance(raw["targets"], dict):
        raise ValueError("Invalid saved layouts or targets")
    if len(raw["targets"]) > MAX_TARGETS:
        raise ValueError("Too many launch targets")
    layouts, targets = {}, {}
    for key, value in raw["layouts"].items():
        identifier(key)
        if key not in profiles:
            raise ValueError("Layout references an unconfigured profile")
        layouts[key] = layout(value)
    scheduled = 0
    for key, value in raw["targets"].items():
        identifier(key)
        config = target(value, profiles)
        scheduled += int(config["scheduled"])
        if not enable_schedules:
            config["scheduled"] = False
        targets[key] = config
    return {"format": FORMAT, "version": VERSION, "settings": settings,
            "layouts": layouts, "targets": targets}, scheduled


def make_backup(settings, layouts, targets):
    """Export configured definitions; never expose runtime or internal revision."""
    profiles = lines(settings["profiles"])
    raw = {
        "format": FORMAT, "version": VERSION,
        "settings": {key: value for key, value in settings.items() if key in SETTINGS_FIELDS},
        "layouts": {key: value for key, value in layouts.items() if key in profiles},
        "targets": {key: value for key, value in targets.items() if value["profile"] in profiles},
    }
    # Export original schedule preferences; restore pauses them by default.
    return normalize_backup(raw, enable_schedules=True)[0]


def source_references(backup):
    settings = backup["settings"]
    entities = {settings[key] for key in SINGLE_ENTITIES if key in settings}
    entities.update(item for key in MULTIPLE_ENTITIES for item in settings.get(key, []))
    devices = set()
    for profile in backup["layouts"].values():
        for widget in profile["widgets"]:
            if widget.get("entity"):
                entities.add(widget["entity"])
            entities.update(marker["entity"] for marker in widget.get("markers", []))
    for config in backup["targets"].values():
        for key in ("launch_script", "restore_script"):
            if config.get(key):
                entities.add(config[key])
        if config.get("device_id"):
            devices.add(config["device_id"])
    return entities, devices


def review_import(hass, raw, enable_schedules, current):
    backup, scheduled = normalize_backup(raw, enable_schedules)
    entities, devices = source_references(backup)
    registry = dr.async_get(hass)
    missing = sorted(entity for entity in entities if hass.states.get(entity) is None)
    unavailable = sorted(entity for entity in entities if (
        (state := hass.states.get(entity)) is not None and state.state in {"unknown", "unavailable"}
    ))
    digest = sha256(canonical({"backup": backup, "current": current,
                               "enable_schedules": enable_schedules}).encode("utf-8")).hexdigest()
    return backup, {
        "digest": digest,
        "profiles": lines(backup["settings"]["profiles"]),
        "layouts": len(backup["layouts"]),
        "targets": len(backup["targets"]),
        "replaces_profiles": lines(current["settings"]["profiles"]),
        "replaces_layouts": len(current["layouts"]),
        "replaces_targets": len(current["targets"]),
        "paused_schedules": 0 if enable_schedules else scheduled,
        "enabled_schedules": scheduled if enable_schedules else 0,
        "flow_enabled": backup["settings"]["flow_enabled"],
        "ksym_enabled": backup["settings"]["ksym_enabled"],
        "oref_enabled": backup["settings"]["oref_enabled"],
        "missing_entities": missing,
        "unavailable_entities": unavailable,
        "missing_devices": sorted(device for device in devices if registry.async_get(device) is None),
    }


def register_backup_commands(hass, controller):
    """All configuration transfer is explicitly administrator-only."""
    @websocket_api.require_admin
    @websocket_api.websocket_command({"type": "shabbat_kiosk/configuration/export"})
    @websocket_api.async_response
    async def export(host, connection, msg):
        try:
            result = await controller().displays.async_export_configuration()
        except (ValueError, HomeAssistantError) as exc:
            connection.send_error(msg["id"], "configuration_unavailable", str(exc))
            return
        connection.send_result(msg["id"], result)

    @websocket_api.require_admin
    @websocket_api.websocket_command({
        "type": "shabbat_kiosk/configuration/validate",
        "backup": dict,
        vol.Optional("enable_schedules", default=False): bool,
    })
    @websocket_api.async_response
    async def validate(host, connection, msg):
        try:
            result = await controller().displays.async_review_configuration(
                msg["backup"], msg["enable_schedules"]
            )
        except (ValueError, TypeError, RecursionError, HomeAssistantError) as exc:
            connection.send_error(msg["id"], "invalid_configuration", str(exc))
            return
        connection.send_result(msg["id"], result)

    @websocket_api.require_admin
    @websocket_api.websocket_command({
        "type": "shabbat_kiosk/configuration/import",
        "backup": dict, "confirmed": bool, "digest": str,
        vol.Optional("enable_schedules", default=False): bool,
    })
    @websocket_api.async_response
    async def import_configuration(host, connection, msg):
        if not msg["confirmed"]:
            connection.send_error(msg["id"], "confirmation_required", "Confirm configuration replacement")
            return
        try:
            await controller().displays.async_import_configuration(
                msg["backup"], msg["enable_schedules"], msg["digest"]
            )
        except (ValueError, TypeError, RecursionError, HomeAssistantError) as exc:
            connection.send_error(msg["id"], "invalid_configuration", str(exc))
            return
        connection.send_result(msg["id"], {"status": "accepted"})

    for handler in (export, validate, import_configuration):
        websocket_api.async_register_command(hass, handler)

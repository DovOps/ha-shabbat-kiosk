"""Portable settings validation and public display configuration."""

from __future__ import annotations

import re
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from .const import DEFAULTS, DISPLAY_ENTITIES

PROFILE_PATTERN = re.compile(r"[a-zA-Z0-9_-]{1,60}")
LOCAL_TIME = re.compile(r"(?:[01][0-9]|2[0-3]):[0-5][0-9]")
NIGHT_DIM_FIELDS = ("enabled", "start", "end", "percent")


def night_dim_settings(values):
    """Collect flat HA preferences into the same object used by profile overrides."""
    return {key: values.get(f"night_dim_{key}", DEFAULTS[f"night_dim_{key}"])
            for key in NIGHT_DIM_FIELDS}


def valid_night_dim(value):
    """A complete local-time schedule, including when explicitly disabled."""
    return (
        isinstance(value, dict) and set(value) == set(NIGHT_DIM_FIELDS)
        and type(value["enabled"]) is bool
        and type(value["percent"]) is int and 1 <= value["percent"] <= 100
        and all(isinstance(value[key], str) and LOCAL_TIME.fullmatch(value[key])
                for key in ("start", "end"))
        and value["start"] != value["end"]
    )


def lines(value):
    """Read one configured value per line; area names may contain commas."""
    return list(dict.fromkeys(line.strip() for line in value.splitlines() if line.strip()))


def effective_settings(data, options):
    """Options are a complete replacement for initial configuration data."""
    return {**DEFAULTS, **(options or data)}


def validate_display(values):
    timezone = values.get("timezone")
    if timezone:
        try:
            ZoneInfo(timezone)
        except (ZoneInfoNotFoundError, ValueError, TypeError):
            return "invalid_timezone"
    profiles = lines(values.get("profiles", ""))
    if not profiles or any(not PROFILE_PATTERN.fullmatch(profile) for profile in profiles):
        return "invalid_profiles"
    if values["countdown_duration_seconds"] >= values["countdown_cycle_seconds"]:
        return "invalid_countdown"
    if not valid_night_dim(night_dim_settings(values)):
        return "invalid_night_dim"
    return None


def validate_alerts(values):
    if values["oref_enabled"] and not values.get("home_alert"):
        return "missing_home_source"
    mode = values["audio_mode"]
    if mode != "none":
        if not values.get("audio_targets"):
            return "missing_audio_targets"
        if mode == "tts" and not values.get("tts_entity"):
            return "missing_tts"
    return None


def display_config(settings, ids):
    """Published, non-sensitive defaults consumed by the Lovelace card."""
    entities = {key: settings[key] for key in DISPLAY_ENTITIES if settings.get(key)}
    if settings["ksym_enabled"] and ids.get("ksym"):
        entities.setdefault("published_times", ids["ksym"])
    if settings["oref_enabled"]:
        for key in ("home_alert", "all_alert"):
            if settings.get(key):
                entities[key] = settings[key]
        if ids.get("oref_home"):
            entities["alert_phase"] = ids["oref_home"]
    # A simulation entity can exist even when the live provider is disabled.
    if ids.get("simulation"):
        entities["simulation"] = ids["simulation"]
    if ids.get("flow"):
        entities["shabbat_flow"] = ids["flow"]
    return {
        "title": settings["title"],
        "language": None if settings["language"] == "auto" else settings["language"],
        "timezone": settings["timezone"] or None,
        "theme": settings["theme"],
        "seconds": settings["seconds"],
        "hour12": settings["hour12"],
        "night_dim": night_dim_settings(settings),
        "profiles": lines(settings["profiles"]),
        "countdown": {
            "enabled": settings["countdown_enabled"],
            "lead_minutes": settings["countdown_lead_minutes"],
            "cycle_seconds": settings["countdown_cycle_seconds"],
            "duration_seconds": settings["countdown_duration_seconds"],
        },
        "entities": entities,
    }

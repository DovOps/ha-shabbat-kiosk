"""Validation and defaults for managed display layouts and launch targets."""
from __future__ import annotations

from datetime import datetime
from math import isfinite
import re
from urllib.parse import parse_qsl, urlsplit

from .configuration import PROFILE_PATTERN

DEFAULT_WIDGETS = [
    {"type": "times", "width": "full"},
    {"type": "calendar", "width": "full"},
]
BUILTIN_TYPES = {"times", "calendar"}
ENTITY_TYPES = {"entity", "schedule", "plan", "image"}
WIDGET_TYPES = BUILTIN_TYPES | ENTITY_TYPES | {"notice"}
TARGET_TYPES = {"browser", "script", "echo_show", "fully_kiosk"}
ENTITY_ID = re.compile(r"[a-z0-9_]+\.[a-z0-9_]+")
DEVICE_ID = re.compile(r"[a-f0-9]{32}")


def text(value, maximum, *, required=False):
    if not isinstance(value, str) or len(value) > maximum or (required and not value.strip()):
        raise ValueError("Invalid text value")
    return value.strip()


def identifier(value):
    if not isinstance(value, str) or not PROFILE_PATTERN.fullmatch(value):
        raise ValueError("Invalid identifier")
    return value


def choice(value, allowed):
    if not isinstance(value, str) or value not in allowed:
        raise ValueError("Invalid selection")
    return value


def boolean(value):
    if not isinstance(value, bool):
        raise ValueError("Expected a boolean")
    return value


def integer(value, minimum, maximum):
    if type(value) is not int or not minimum <= value <= maximum:
        raise ValueError("Number outside allowed range")
    return value


def entity_id(value, domains=None):
    if not isinstance(value, str) or not ENTITY_ID.fullmatch(value):
        raise ValueError("Invalid entity ID")
    if domains and value.split(".")[0] not in domains:
        raise ValueError("Unsupported entity type")
    return value


def layout(raw):
    if not isinstance(raw, dict):
        raise ValueError("Layout must be an object")
    raw_widgets = raw.get("widgets", DEFAULT_WIDGETS)
    if not isinstance(raw_widgets, list) or len(raw_widgets) > 24:
        raise ValueError("Select at most 24 widgets")
    widgets = []
    builtins = set()
    for raw_widget in raw_widgets:
        if not isinstance(raw_widget, dict):
            raise ValueError("Invalid widget")
        kind = choice(raw_widget.get("type"), WIDGET_TYPES)
        widget = {"type": kind, "width": choice(raw_widget.get("width", "full"), {"full", "half"})}
        if kind in BUILTIN_TYPES:
            if kind in builtins:
                raise ValueError("Built-in widgets can only appear once")
            builtins.add(kind)
        else:
            widget["label"] = text(raw_widget.get("label", ""), 80)
        if kind in ENTITY_TYPES:
            widget["entity"] = entity_id(raw_widget.get("entity"), {"image", "camera"} if kind == "image" else None)
            if kind in {"entity", "schedule"} and raw_widget.get("attribute"):
                widget["attribute"] = text(raw_widget["attribute"], 80, required=True)
        if kind == "notice":
            widget["text"] = text(raw_widget.get("text", ""), 1000, required=True)
        widgets.append(widget)
    return {
        "theme": choice(raw.get("theme", "inherit"), {"inherit", "light", "dark"}),
        "language": choice(raw.get("language", "inherit"), {"inherit", "en", "he"}),
        "font_scale": integer(raw.get("font_scale", 100), 75, 150),
        "show_weather": boolean(raw.get("show_weather", True)),
        "widgets": widgets,
    }


def display_url(value):
    value = text(value, 512, required=True)
    if any(char.isspace() or ord(char) < 32 for char in value) or "\\" in value:
        raise ValueError("Enter a dashboard URL without credentials")
    try:
        url = urlsplit(value)
        valid = (
            value.startswith("/") and not value.startswith("//") and not url.netloc
            or url.scheme in {"http", "https"} and bool(url.hostname) and url.username is None and url.password is None
        )
        if not valid or url.fragment or any(
            key.casefold() in {"token", "access_token", "auth", "password", "api_key"}
            for key, _ in parse_qsl(url.query)
        ):
            raise ValueError
    except ValueError as exc:
        raise ValueError("Enter a dashboard URL without credentials") from exc
    return value


def target(raw, profiles):
    if not isinstance(raw, dict):
        raise ValueError("Target must be an object")
    kind = choice(raw.get("type"), TARGET_TYPES)
    result = {
        "label": text(raw.get("label", ""), 80, required=True),
        "profile": choice(raw.get("profile"), set(profiles)),
        "type": kind,
        "url": display_url(raw.get("url")),
        "scheduled": boolean(raw.get("scheduled", False)),
        "lead_minutes": integer(raw.get("lead_minutes", 15), 0, 180),
        "retry_seconds": integer(raw.get("retry_seconds", 120), 30, 900),
        "max_attempts": integer(raw.get("max_attempts", 3), 1, 5),
    }
    if kind in {"script", "echo_show"}:
        result["launch_script"] = entity_id(raw.get("launch_script"), {"script"})
    if kind == "fully_kiosk":
        device = raw.get("device_id")
        if not isinstance(device, str) or not DEVICE_ID.fullmatch(device):
            raise ValueError("Select a Fully Kiosk device ID")
        result["device_id"] = device
        if result["url"].startswith("/"):
            raise ValueError("Fully Kiosk requires an absolute HTTP(S) URL")
    if raw.get("restore_script"):
        result["restore_script"] = entity_id(raw["restore_script"], {"script"})
    if kind == "browser" and (result["scheduled"] or result.get("restore_script")):
        raise ValueError("Browser targets are opened manually")
    return result


def timestamp(value):
    if not isinstance(value, str):
        return None
    try:
        parsed = datetime.fromisoformat(value)
        return parsed.timestamp() if parsed.tzinfo and parsed.utcoffset() is not None else None
    except (ValueError, OverflowError, OSError):
        return None


def window(candle, end, now, lead):
    """Accept one explicit upcoming/active observance pair of at most seven days."""
    start, finish = timestamp(candle), timestamp(end)
    if start is None or finish is None or not 0 < finish - start <= 7 * 86400:
        return None
    if not start - lead * 60 <= now < finish:
        return None
    return {"start": start, "end": finish, "attempts": 0, "last_attempt": None,
            "launched": False, "restore_attempted": False}


def valid_progress(progress):
    if not isinstance(progress, dict):
        return False
    start, end, last = (progress.get(key) for key in ("start", "end", "last_attempt"))
    return (
        type(start) in {int, float} and isfinite(start)
        and type(end) in {int, float} and isfinite(end)
        and 0 < end-start <= 7*86400
        and type(progress.get("attempts")) is int and 0 <= progress["attempts"] <= 5
        and (last is None or type(last) in {int, float} and isfinite(last))
        and type(progress.get("launched")) is bool
        and type(progress.get("restore_attempted")) is bool
    )


def next_action(progress, config, now, visible):
    if now < progress["start"] - config["lead_minutes"] * 60:
        return None
    if now >= progress["end"]:
        return "restore" if (
            now - progress["end"] <= 6 * 3600 and config.get("restore_script")
            and progress["launched"] and not progress["restore_attempted"]
        ) else None
    if visible or progress["attempts"] >= config["max_attempts"]:
        return None
    last = progress["last_attempt"]
    return "launch" if last is None or now - last >= config["retry_seconds"] else None

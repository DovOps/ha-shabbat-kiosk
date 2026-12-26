"""Validation and defaults for managed display layouts and launch targets."""
from __future__ import annotations

from datetime import date, datetime
from math import isfinite
import re
from urllib.parse import parse_qsl, urlsplit

from .configuration import PROFILE_PATTERN, valid_night_dim
from .const import LANGUAGES
from .echo import QUICK_RETRY

DEFAULT_WIDGETS = [
    {"type": "times", "width": "full"},
    {"type": "calendar", "width": "full"},
]
BUILTIN_TYPES = {"times", "calendar"}
ENTITY_TYPES = {"entity", "schedule", "plan", "image"}
WIDGET_TYPES = BUILTIN_TYPES | ENTITY_TYPES | {"notice", "shabbat_flow", "synagogue", "blueprint"}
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


def date_value(value):
    if not isinstance(value, str) or not re.fullmatch(r"\d{4}-\d{2}-\d{2}", value):
        raise ValueError("Enter a date in YYYY-MM-DD format")
    try:
        return date.fromisoformat(value).isoformat()
    except ValueError as exc:
        raise ValueError("Enter a valid calendar date") from exc


def manual_schedule(value):
    value = text(value, 10000)
    rows = []
    for line in value.splitlines():
        if not line.strip():
            continue
        parts = [part.strip() for part in line.split("|")]
        if not 4 <= len(parts) <= 8:
            raise ValueError("Schedule rows need date | time | English | Hebrew, with optional FR | ES | RU | AR")
        day, clock, *labels = parts
        date_value(day)
        if clock and not re.fullmatch(r"(?:[01]\d|2[0-3]):[0-5]\d", clock):
            raise ValueError("Enter a 24-hour time (HH:MM) or leave blank for all day")
        if not any(labels):
            raise ValueError("Enter at least one schedule label")
        rows.append(" | ".join([day, clock, *(text(value, 120) for value in labels)]))
    if not rows or len(rows) > 100:
        raise ValueError("Enter between one and 100 schedule rows")
    return "\n".join(rows)


def synagogue(raw):
    source = choice(raw.get("source", "manual"), {"manual", "calendar", "entity"})
    widget = {
        "source": source,
        "days": integer(raw.get("days", 7), 1, 14),
        "max_rows": integer(raw.get("max_rows", 10), 1, 20),
        "stale_days": integer(raw.get("stale_days", 7), 1, 90),
    }
    if source == "manual":
        widget["manual_rows"] = manual_schedule(raw.get("manual_rows", ""))
        widget["published_date"] = date_value(raw.get("published_date"))
    elif source == "calendar":
        widget["entity"] = entity_id(raw.get("entity"), {"calendar"})
    else:
        widget["entity"] = entity_id(raw.get("entity"))
        widget["attribute"] = text(raw.get("attribute", "rows"), 80, required=True)
        widget["published_attribute"] = text(raw.get("published_attribute", "published_at"), 80, required=True)
    return widget


def local_artwork(value):
    value = text(value, 512, required=True)
    if (not value.startswith("/local/") or any(char.isspace() for char in value)
        or any(char in value for char in ("\\", "?", "#", "%"))
        or any(part in {".", "..", ""} for part in value[7:].split("/"))):
        raise ValueError("Artwork must use a clean /local/ image path")
    if not value.lower().endswith((".png", ".jpg", ".jpeg", ".webp", ".svg", ".gif", ".avif")):
        raise ValueError("Select a supported local image file")
    return value


def coordinate(value, minimum=0, maximum=100):
    if type(value) not in {int, float} or not isfinite(value) or not minimum <= value <= maximum:
        raise ValueError("Enter an in-range percentage")
    return value


def blueprint(raw):
    source = choice(raw.get("source", "local"), {"local", "entity", "floorplan"})
    if source == "floorplan":
        dashboard = text(raw.get("dashboard"), 100, required=True)
        view = text(raw.get("view", ""), 100)
        layer = text(raw.get("layer", ""), 80)
        if (not re.fullmatch(r"[A-Za-z0-9_-]+", dashboard)
                or not re.fullmatch(r"[A-Za-z0-9_-]*", view)
                or not re.fullmatch(r"[A-Za-z0-9_-]*", layer)):
            raise ValueError("Use a dashboard path, view path and optional layer name")
        box = text(raw.get("view_box", ""), 100)
        if box:
            fields = box.split()
            if (len(fields) != 4 or not all(re.fullmatch(r"-?[0-9]+(?:[.][0-9]+)?", part)
                                           and abs(float(part)) <= 100000 for part in fields)
                    or min(float(fields[2]), float(fields[3])) <= 0):
                raise ValueError("Use four SVG view box numbers with positive width and height")
        return {
            "source": source, "dashboard": dashboard, "view": view, "layer": layer,
            "card_number": integer(raw.get("card_number", 1), 1, 100),
            "hide_controls": boolean(raw.get("hide_controls", True)), "view_box": box,
        }
    widget = {"source": source}
    if source == "local":
        widget["image_path"] = local_artwork(raw.get("image_path"))
    else:
        widget["entity"] = entity_id(raw.get("entity"), {"image", "camera"})
    markers = raw.get("markers", [])
    if not isinstance(markers, list) or len(markers) > 40:
        raise ValueError("Select at most 40 blueprint markers")
    normalized = []
    for raw_marker in markers:
        if not isinstance(raw_marker, dict):
            raise ValueError("Invalid blueprint marker")
        mode = choice(raw_marker.get("mode", "both"), {"icon", "label", "both", "image"})
        marker = {
            "entity": entity_id(raw_marker.get("entity")),
            "label": text(raw_marker.get("label", ""), 80),
            "x": coordinate(raw_marker.get("x")),
            "y": coordinate(raw_marker.get("y")),
            "mode": mode,
        }
        if mode in {"icon", "both"} and raw_marker.get("icon"):
            icon = text(raw_marker["icon"], 80, required=True)
            if not re.fullmatch(r"mdi:[a-z0-9-]+", icon):
                raise ValueError("Enter an mdi icon name")
            marker["icon"] = icon
        if mode == "image":
            marker["on_image"] = local_artwork(raw_marker.get("on_image"))
            marker["off_image"] = local_artwork(raw_marker.get("off_image"))
            marker["image_width"] = coordinate(raw_marker.get("image_width", 15), 2, 100)
        normalized.append(marker)
    widget["markers"] = normalized
    return widget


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
        elif kind == "shabbat_flow":
            widget["max_rows"] = integer(raw_widget.get("max_rows", 5), 0, 12)
        elif kind == "synagogue":
            widget.update(synagogue(raw_widget))
        elif kind == "blueprint":
            widget.update(blueprint(raw_widget))
        widgets.append(widget)
    result = {
        "theme": choice(raw.get("theme", "inherit"), {"inherit", "light", "dark"}),
        "language": choice(raw.get("language", "inherit"), {"inherit", *LANGUAGES}),
        "font_scale": integer(raw.get("font_scale", 100), 75, 150),
        "show_weather": boolean(raw.get("show_weather", True)),
        "widgets": widgets,
    }
    if "night_dim" in raw:
        if not valid_night_dim(raw["night_dim"]):
            raise ValueError("Night dimming requires distinct HH:MM times and 1–100% brightness")
        result["night_dim"] = dict(raw["night_dim"])
    return result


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
    bridge = boolean(raw.get("silk_bridge", False))
    confirmed = boolean(raw.get("echo_confirmation", False))
    if (bridge and kind != "browser") or (confirmed and kind != "echo_show"):
        raise ValueError("Choose a single compatible Echo launch owner")
    result = {
        "label": text(raw.get("label", ""), 80, required=True),
        "profile": choice(raw.get("profile"), set(profiles)),
        "type": kind,
        "url": display_url(raw.get("url")),
        "scheduled": boolean(raw.get("scheduled", False)),
        "lead_minutes": 30 if confirmed else integer(raw.get("lead_minutes", 15), 0, 180),
        "retry_seconds": QUICK_RETRY if confirmed else integer(raw.get("retry_seconds", 120), 30, 900),
        "max_attempts": 3 if confirmed else integer(raw.get("max_attempts", 3), 1, 5),
    }
    if bridge:
        result["silk_bridge"] = True
    if confirmed:
        if any(key.casefold() == "kiosk_launch" for key, _ in parse_qsl(urlsplit(result["url"]).query, keep_blank_values=True)):
            raise ValueError("Launch IDs are generated per request")
        result["echo_confirmation"] = True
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
        and all(type(progress.get(slot, False)) is bool for slot in ("initial", "fallback"))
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

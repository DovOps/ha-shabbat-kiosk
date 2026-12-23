"""Pure Oref Alert adapter policy; intentionally independent of Home Assistant."""

from __future__ import annotations

from datetime import datetime
from zoneinfo import ZoneInfo

TRUSTED_CHANNELS = {"website", "website-history", "mobile", "tzevaadom"}
ACTIVE_CATEGORIES = {1, 2, 3, 4, 7, 8, 9, 10, 11, 12}
SHELTER_CATEGORIES = {1, 2}
CLEAR_TITLES = (
    "האירוע הסתיים", "הארוע הסתיים", "האירוע נגמר", "הארוע נגמר",
    "ניתן לצאת", "אפשר לצאת", "סיום האירוע", "סיום הארוע",
    "all clear", "event ended", "incident ended",
)
UNCLEAR_TITLES = (
    "אין לצאת", "לא ניתן לצאת", "לא לצאת", "יש להישאר", "הישארו",
    "do not", "not safe", "remain in", "stay in",
)
IST = ZoneInfo("Asia/Jerusalem")


def normalize(raw, area=None):
    """Use the actual record's date, area, category and receiving channel."""
    if not isinstance(raw, dict):
        return None
    try:
        stamp = datetime.fromisoformat(raw["alertDate"])
        timestamp = stamp.replace(tzinfo=IST).timestamp() if stamp.tzinfo is None else stamp.timestamp()
        record = {
            "area": area or raw["data"],
            "category": int(raw["category"]),
            "source": raw["channel"],
            "title": str(raw["title"]),
            "timestamp": timestamp,
            "date": stamp.replace(tzinfo=IST).isoformat() if stamp.tzinfo is None else stamp.isoformat(),
        }
    except (KeyError, TypeError, ValueError, OverflowError):
        return None
    if not isinstance(record["area"], str) or not record["area"].strip():
        return None
    if not isinstance(record["source"], str):
        return None
    return record


def verified_clear(record):
    title = " ".join(record["title"].casefold().split())
    return (
        record["category"] == 13
        and record["source"] in TRUSTED_CHANNELS
        and any(label in title for label in CLEAR_TITLES)
        and not any(label in title for label in UNCLEAR_TITLES)
    )


def apply_record(known, record, areas):
    """Apply newer provider records, preserving an active alert until verified end."""
    if not record or record["area"] not in areas or record["source"] not in TRUSTED_CHANNELS:
        return False
    category = record["category"]
    if category not in ACTIVE_CATEGORIES and category != 14 and not verified_clear(record):
        return False
    previous = known.get(record["area"])
    if previous:
        if record["timestamp"] <= previous["timestamp"]:
            return False
        if previous["category"] in ACTIVE_CATEGORIES and category == 14:
            return False
    known[record["area"]] = record
    return True


def display_status(known, areas, home_state, enum_state, now, amber_minutes, synthetic_active=False):
    """Derive the display phase. A timeout can only expire a warning."""
    records = [known[area] for area in areas if area in known]
    active = [record for record in records if record["category"] in ACTIVE_CATEGORIES]
    warnings = [record for record in records if record["category"] == 14]
    latest = max(records, key=lambda record: record["timestamp"], default=None)
    available = bool(areas and home_state in {"on", "off"} and enum_state in {"ok", "pre_alert", "alert"})
    warning_until = max((record["timestamp"] + amber_minutes * 60 for record in warnings), default=None)
    if active:
        chosen = max(active, key=lambda record: record["timestamp"])
        phase = "shelter" if any(record["category"] in SHELTER_CATEGORIES for record in active) else "alert"
        return phase, chosen, available, warning_until
    if home_state == "on" or enum_state == "alert":
        # A real alert without usable details is still urgent; clearly identify uncertainty.
        return ("unavailable" if synthetic_active else "alert"), latest, available, warning_until
    if warnings and (not available or enum_state == "pre_alert" or now < warning_until):
        return "warning", max(warnings, key=lambda record: record["timestamp"]), available, warning_until
    if not available or enum_state == "pre_alert":
        return "unavailable", latest, available, warning_until
    return "normal", latest, available, warning_until

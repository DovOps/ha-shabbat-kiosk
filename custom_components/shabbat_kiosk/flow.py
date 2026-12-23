"""Optional projection of Shabbat Flow's read-only execution presentation."""
from __future__ import annotations

from datetime import datetime, timezone
from importlib import import_module
import logging

from .layouts import timestamp
from .const import LANGUAGES

_LOGGER = logging.getLogger(__name__)
ACTIVE = {"armed", "running"}
KNOWN = ACTIVE | {"approved", "completed", "disarmed", "blocked", "replaced"}
MAX_TIMELINE = 12


def limited_text(value, limit=80):
    return value[:limit] if isinstance(value, str) else ""


def label(value):
    if isinstance(value, dict):
        return {lang: limited_text(value.get(lang)) for lang in LANGUAGES if value.get(lang)}
    name = limited_text(value)
    return {"en": name, "he": name}


def event_summary(stamp, name, action, conditional=False):
    if timestamp(stamp) is None:
        return None
    return {
        "at": stamp,
        "label": label(name),
        "action": limited_text(action, 40),
        "conditional": conditional is True,
    }


def select_run(result, now):
    """Use provider status as the authority; do not infer arming from dates."""
    if not isinstance(result, dict) or result.get("error") or not isinstance(result.get("runs"), list):
        raise ValueError("Invalid Flow listing")
    rows = []
    for row in result["runs"]:
        if not isinstance(row, dict) or row.get("status") not in KNOWN:
            raise ValueError("Unknown Flow plan status")
        if row["status"] not in ACTIVE | {"approved"}:
            continue
        start, end = timestamp(row.get("start")), timestamp(row.get("end"))
        if start is None or end is None or end <= start:
            raise ValueError("Invalid Flow plan period")
        rows.append((row, start, end))
    active = [item for item in rows if item[0]["status"] in ACTIVE]
    upcoming = [item for item in rows if item[0]["status"] == "approved" and item[2] >= now]
    # Prefer a currently applicable active run, then a future one; an overdue
    # active run remains active while the provider still reports it as such.
    def key(item):
        row, start, end = item
        return (0 if start <= now <= end else 1 if start > now else 2,
                0 if row["status"] == "running" else 1, abs(start-now))
    selected = min(active or upcoming, key=key, default=None)
    return ("active" if active else "inactive"), selected[0] if selected else None, len(active)


def summarize(result, detail_reader, now):
    state, selected, count = select_run(result, now)
    summary = {
        "state": state, "active_count": count,
        "observed_at": datetime.fromtimestamp(now, timezone.utc).isoformat(),
        "timeline": [], "timeline_available": False,
    }
    if not selected:
        return summary
    summary.update(plan_status=selected["status"], start=selected["start"], end=selected["end"])
    next_event = selected.get("next_event")
    if isinstance(next_event, dict):
        summary["next_change"] = event_summary(next_event.get("utc"), next_event.get("name"),
                                               next_event.get("state"), next_event.get("conditional"))
    try:
        detail = detail_reader(selected["id"])
        if not isinstance(detail, dict) or detail.get("status") != selected["status"]:
            return summary
        devices = {device["id"]: device.get("label") for device in detail["devices"]}
        events = detail["events"]
        rows = []
        for event in events:
            stamp = timestamp(event.get("utc"))
            if stamp is None or stamp < now or event.get("outcome") is not None or event.get("kind") == "suppressed":
                continue
            row = event_summary(event["utc"], devices.get(event.get("device")), event.get("state"),
                                event.get("kind") in {"window_on", "window_off"})
            if row:
                rows.append((stamp, row))
        summary["timeline"] = [row for _, row in sorted(rows, key=lambda item: item[0])[:MAX_TIMELINE]]
        summary["timeline_available"] = True
    except (AttributeError, KeyError, TypeError, ValueError):
        # The authoritative listing can still be displayed without details.
        _LOGGER.debug("Shabbat Flow visual detail unavailable")
    return summary


class FlowReader:
    """Poll a loaded provider only after the owner opts into display sharing."""

    def __init__(self, hass, enabled):
        self.hass = hass
        self.enabled = enabled
        self.snapshot = {"state": "unavailable" if enabled else "disabled"}

    async def async_refresh(self, now=None):
        if not self.enabled:
            self.snapshot = {"state": "disabled"}
            return
        provider = self.hass.data.get("shabbat_flow", {})
        if not isinstance(provider, dict):
            self.snapshot = {"state": "unavailable"}
            return
        executor = provider.get("executor")
        if not provider.get("entry") or executor is None or getattr(executor, "closed", False):
            self.snapshot = {"state": "unavailable"}
            return
        try:
            module = await self.hass.async_add_executor_job(
                import_module, "custom_components.shabbat_flow.armed_plan"
            )
            current = self.hass.data.get("shabbat_flow", {})
            if not isinstance(current, dict) or current.get("executor") is not executor or not current.get("entry") or getattr(executor, "closed", False):
                self.snapshot = {"state": "unavailable"}
                return
            # Same event-loop read-only projections used by Flow's own API.
            now = datetime.now(timezone.utc).timestamp() if now is None else now
            self.snapshot = summarize(module.listing(executor), lambda rid: module.read(self.hass, rid), now)
        except Exception:
            # Optional provider compatibility must never interfere with kiosk
            # or Oref state; do not log potentially private result data.
            _LOGGER.debug("Shabbat Flow display summary unavailable", exc_info=False)
            self.snapshot = {"state": "unavailable"}

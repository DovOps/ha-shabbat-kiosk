"""Read the configured Oref Alert entities, preserving local area boundaries."""

from __future__ import annotations

from dataclasses import dataclass

from .alert_model import ACTIVE_CATEGORIES, TRUSTED_CHANNELS, normalize
from .configuration import lines


@dataclass
class Snapshot:
    areas: list[str]
    records: list[dict]
    home_state: str
    area_state: str
    synthetic_active: bool
    current_active: list[dict]


def known_areas(state):
    areas = state.attributes.get("areas", []) if state else []
    return list(dict.fromkeys(area for area in areas if isinstance(area, str) and area)) if isinstance(areas, (list, tuple)) else []


def extract_records(state, home_entity, area_entities):
    if not state or state.state in {"unknown", "unavailable"}:
        return []
    attrs = state.attributes
    if state.entity_id == home_entity:
        records = []
        for key in ("selected_areas_active_alerts", "selected_areas_updates"):
            values = attrs.get(key, [])
            if isinstance(values, (list, tuple)):
                records.extend(normalize(raw) for raw in values)
        return [record for record in records if record is not None]

    raw = attrs.get("record")
    record = normalize(raw)
    # An area entity is an additional source, not permission to reinterpret
    # an explicitly different record as a local alert or clearance.
    if state.entity_id in area_entities and attrs.get("area") and record:
        if attrs["area"] != record["area"]:
            return []
    return [record] if record else []


def snapshot(states, settings, previous_areas, incoming=None):
    """Read the current provider snapshot and optionally a just-received record."""
    if not settings["oref_enabled"]:
        return Snapshot(previous_areas, [], "unavailable", "unavailable", False, [])

    home_entity = settings.get("home_alert")
    area_entities = settings.get("oref_area_entities") or []
    event_entities = settings.get("oref_event_entities") or []
    home = states.get(home_entity) if home_entity else None
    provider_areas = known_areas(home)
    configured = lines(settings["home_areas"])
    areas = configured or provider_areas or previous_areas
    local = set(areas)
    selected = [states.get(entity) for entity in area_entities + event_entities]
    current = extract_records(home, home_entity, area_entities)
    for state in selected:
        current.extend(extract_records(state, home_entity, area_entities))
    records = current + extract_records(incoming, home_entity, area_entities)
    records = [record for record in records if record["area"] in local]

    home_state = home.state if home else "unavailable"
    if not local or not provider_areas or not local.issubset(provider_areas):
        home_state = "unavailable"

    # The HOME binary source may cover a superset of the selected local areas.
    # Treat activity exclusively in a demonstrably different configured area
    # as wider-area activity. Missing details cannot prove local inactivity.
    home_records = extract_records(home, home_entity, area_entities)
    active = [record for record in home_records if record["category"] in ACTIVE_CATEGORIES]
    active_local = [record for record in active if record["area"] in local]
    if home_state == "on" and local != set(provider_areas) and not active_local:
        if active and all(record["area"] in provider_areas and record["source"] in TRUSTED_CHANNELS for record in active):
            home_state = "off"
        else:
            home_state = "unavailable"

    # A configured enum is preferred for its own area. Otherwise the current
    # binary sensor's per-area updates supply warning/active status.
    statuses = {}
    for entity_id in area_entities:
        state = states.get(entity_id)
        if not state or state.state not in {"ok", "pre_alert", "alert"}:
            statuses[entity_id] = "unavailable"
            continue
        binding = state.attributes.get("area")
        if binding in local:
            statuses[binding] = state.state
        elif not binding:
            statuses[entity_id] = "unavailable"

    for area in local.difference(statuses):
        area_records = [record for record in home_records if record["area"] == area]
        latest = max(area_records, key=lambda record: record["timestamp"], default=None)
        category = latest["category"] if latest else None
        if category in ACTIVE_CATEGORIES:
            statuses[area] = "alert"
        elif category == 14 and latest["source"] in TRUSTED_CHANNELS:
            statuses[area] = "pre_alert"
        elif home_state in {"off", "on"}:
            statuses[area] = "ok"
    values = set(statuses.values())
    if "unavailable" in values or not areas or home_state == "unavailable":
        area_state = "unavailable"
    elif "alert" in values or home_state == "on":
        area_state = "alert"
    elif "pre_alert" in values:
        area_state = "pre_alert"
    else:
        area_state = "ok"

    active_samples = list(active)
    for entity_id in area_entities:
        state = states.get(entity_id)
        if state and state.state == "alert":
            active_samples.extend(extract_records(state, home_entity, area_entities))
    scoped_current = [
        record for record in active_samples if record["area"] in local
        and record["category"] in ACTIVE_CATEGORIES
    ]
    synthetic_active = bool(scoped_current) and all(
        record["source"] not in TRUSTED_CHANNELS for record in scoped_current
    )
    return Snapshot(areas, records, home_state, area_state, synthetic_active, scoped_current)

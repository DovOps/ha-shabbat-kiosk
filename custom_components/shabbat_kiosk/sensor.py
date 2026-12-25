"""Read-only display, live alert and simulation state entities."""

from __future__ import annotations

from homeassistant.components.sensor import SensorEntity
from homeassistant.core import callback

from .ksym_sensor import KSYMSensor


async def async_setup_entry(hass, entry, async_add_entities):
    manager = entry.runtime_data
    if manager.settings["ksym_enabled"]:
        async_add_entities([KSYMSensor(manager)])
    async_add_entities([
        KioskSensor(manager, "settings", "mdi:tune"),
        KioskSensor(manager, "oref_home", "mdi:shield-alert-outline"),
        KioskSensor(manager, "simulation", "mdi:flask-outline"),
        KioskSensor(manager, "targets", "mdi:monitor-dashboard"),
        KioskSensor(manager, "flow", "mdi:calendar-clock"),
    ])


class KioskSensor(SensorEntity):
    """Publish controller snapshots using ordinary HA entity lifecycle."""

    _attr_should_poll = False
    _attr_has_entity_name = False

    def __init__(self, manager, key, icon):
        self.manager = manager
        self.key = key
        self._attr_translation_key = key
        self._attr_unique_id = f"{manager.entry.entry_id}_{key}"
        self.entity_id = f"sensor.shabbat_kiosk_{key}"
        self._attr_icon = icon

    async def async_added_to_hass(self):
        self.async_on_remove(self.manager.add_listener(self._update))
        self.manager.register_id(self.key, self.entity_id)

    @callback
    def _update(self):
        if self.hass is not None:
            self.async_write_ha_state()

    @property
    def native_value(self):
        if self.key == "settings":
            return "ready"
        if self.key == "targets":
            return len(self.manager.displays.health())
        if self.key == "flow":
            return self.manager.flow.snapshot["state"]
        if self.key == "oref_home":
            return self.manager.live["phase"]
        return self.manager.simulation["kind"] if self.manager.simulation else "idle"

    @property
    def extra_state_attributes(self):
        if self.key == "settings":
            return self.manager.settings_attributes()
        if self.key == "targets":
            return {"targets": self.manager.displays.health()}
        if self.key == "flow":
            return {key: value for key, value in self.manager.flow.snapshot.items() if key != "state"}
        if self.key == "oref_home":
            return {key: value for key, value in self.manager.live.items() if key != "phase"}
        sim = self.manager.simulation
        return dict(sim) if sim else {"test": True, "show_on_kiosk": False}

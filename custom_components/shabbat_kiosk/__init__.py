"""Shabbat Kiosk Home Assistant integration."""

from __future__ import annotations

from pathlib import Path

import voluptuous as vol
from homeassistant.components.http import StaticPathConfig
from homeassistant.const import Platform
from homeassistant.exceptions import HomeAssistantError
from homeassistant.helpers import config_validation as cv
from homeassistant.helpers.service import async_register_admin_service
from homeassistant.helpers.storage import Store

from .alert_controller import KioskController, store_key
from .const import DEFAULT_DURATION, DOMAIN, STATIC_PATH

CONFIG_SCHEMA = cv.config_entry_only_config_schema(DOMAIN)
PLATFORMS = [Platform.SENSOR]

CONFIGURE_SCHEMA = vol.Schema({
    vol.Required("confirmed"): vol.All(cv.boolean, vol.In([True])),
    vol.Required("amber_backoff_minutes"): vol.All(vol.Coerce(int), vol.Range(min=1, max=120)),
})
SIMULATE_SCHEMA = vol.Schema({
    vol.Required("confirmed"): vol.All(cv.boolean, vol.In([True])),
    vol.Required("kind"): vol.In(["warning", "shelter", "all_clear", "stop"]),
    vol.Optional("duration_seconds", default=DEFAULT_DURATION): vol.All(vol.Coerce(int), vol.Range(min=10, max=300)),
    vol.Optional("target_profile"): vol.All(cv.string, vol.Length(min=1, max=60)),
    vol.Optional("audio_target"): cv.entity_id,
    vol.Optional("confirm_audio", default=False): cv.boolean,
})


async def async_setup(hass, config):
    """Register static assets and administrator actions."""
    hass.data.setdefault(DOMAIN, {})
    await hass.http.async_register_static_paths([
        StaticPathConfig(STATIC_PATH, str(Path(__file__).parent / "www"), False),
    ])

    def controller():
        controllers = hass.data[DOMAIN]
        if len(controllers) != 1:
            raise HomeAssistantError("Shabbat Kiosk must be configured and loaded.")
        return next(iter(controllers.values()))

    async def simulate(call):
        await controller().async_simulate(call)

    async def configure(call):
        await controller().async_configure_backoff(call.data["amber_backoff_minutes"])

    async_register_admin_service(hass, DOMAIN, "simulate", simulate, schema=SIMULATE_SCHEMA)
    async_register_admin_service(hass, DOMAIN, "configure", configure, schema=CONFIGURE_SCHEMA)
    return True


async def async_setup_entry(hass, entry):
    """Start the configured singleton."""
    manager = KioskController(hass, entry)
    entry.runtime_data = manager
    hass.data[DOMAIN][entry.entry_id] = manager
    try:
        await manager.async_start()
        await hass.config_entries.async_forward_entry_setups(entry, PLATFORMS)
    except Exception:
        await manager.async_stop()
        hass.data[DOMAIN].pop(entry.entry_id, None)
        raise
    entry.async_on_unload(entry.add_update_listener(_reload))
    return True


async def _reload(hass, entry):
    await hass.config_entries.async_reload(entry.entry_id)


async def async_unload_entry(hass, entry):
    """Stop only resources belonging to this entry."""
    if not await hass.config_entries.async_unload_platforms(entry, PLATFORMS):
        return False
    await entry.runtime_data.async_stop()
    hass.data[DOMAIN].pop(entry.entry_id, None)
    return True


async def async_remove_entry(hass, entry):
    """Remove the integration-specific record store when explicitly removed."""
    await Store(hass, 1, store_key(entry.entry_id), atomic_writes=True).async_remove()

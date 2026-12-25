"""Shabbat Kiosk Home Assistant integration."""

from __future__ import annotations

from pathlib import Path
import logging

from homeassistant.components import frontend, panel_custom

import voluptuous as vol
from homeassistant.components.http import StaticPathConfig
from homeassistant.const import Platform
from homeassistant.exceptions import HomeAssistantError
from homeassistant.helpers import config_validation as cv
from homeassistant.helpers.service import async_register_admin_service
from homeassistant.helpers.storage import Store

from .alert_controller import KioskController, store_key
from .backup import register_backup_commands
from .const import DEFAULT_DURATION, DOMAIN, STATIC_PATH, SETUP_PANEL
from .launch import store_key as display_store_key

_LOGGER = logging.getLogger(__name__)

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

DISPLAY_SCHEMA = vol.Schema({
    vol.Required("confirmed"): vol.All(cv.boolean, vol.In([True])),
    vol.Required("profile"): cv.string,
    vol.Optional("layout"): dict,
})
TARGET_SCHEMA = vol.Schema({
    vol.Required("confirmed"): vol.All(cv.boolean, vol.In([True])),
    vol.Required("target_id"): cv.string,
    vol.Optional("target"): dict,
})
ACTION_SCHEMA = vol.Schema({
    vol.Required("confirmed"): vol.All(cv.boolean, vol.In([True])),
    vol.Required("target_id"): cv.string,
    vol.Required("action"): vol.In(["launch", "restore"]),
})
HEARTBEAT_SCHEMA = vol.Schema({
    vol.Required("target_id"): cv.string,
    vol.Required("profile"): cv.string,
    vol.Required("visible"): cv.boolean,
    vol.Required("fullscreen"): cv.boolean,
    vol.Required("wake_lock"): cv.boolean,
    vol.Optional("focused", default=False): cv.boolean,
    vol.Optional("launch_id"): vol.All(cv.string, vol.Match(r"^[a-zA-Z0-9_-]{1,64}$")),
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

    async def save_layout(call):
        try:
            await controller().displays.async_layout(call.data["profile"], call.data.get("layout"))
        except ValueError as exc:
            raise HomeAssistantError(str(exc)) from exc

    async def save_target(call):
        try:
            await controller().displays.async_target(call.data["target_id"], call.data.get("target"))
        except ValueError as exc:
            raise HomeAssistantError(str(exc)) from exc

    async def target_action(call):
        await controller().displays.async_action(call.data["target_id"], call.data["action"], call.context)

    async def heartbeat(call):
        user_id = call.context.user_id
        if not user_id or not (user := await hass.auth.async_get_user(user_id)) or not user.is_active:
            raise HomeAssistantError("An authenticated display user is required")
        await controller().displays.async_heartbeat(call)

    async_register_admin_service(hass, DOMAIN, "save_layout", save_layout, schema=DISPLAY_SCHEMA)
    async_register_admin_service(hass, DOMAIN, "save_target", save_target, schema=TARGET_SCHEMA)
    async_register_admin_service(hass, DOMAIN, "target_action", target_action, schema=ACTION_SCHEMA)
    hass.services.async_register(DOMAIN, "heartbeat", heartbeat, schema=HEARTBEAT_SCHEMA)

    register_backup_commands(hass, controller)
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
        if not frontend.async_panel_exists(hass, SETUP_PANEL):
            try:
                await panel_custom.async_register_panel(
                    hass, frontend_url_path=SETUP_PANEL,
                    webcomponent_name="shabbat-kiosk-setup-panel",
                    sidebar_title="Shabbat Kiosk", sidebar_icon="mdi:candle",
                    module_url=f"{STATIC_PATH}/setup-panel.js",
                    require_admin=True, config={"settings_entity": manager.ids.get("settings")},
                )
                manager.setup_panel_registered = True
            except (HomeAssistantError, ValueError):
                _LOGGER.warning("Unable to register the optional Shabbat Kiosk setup panel")
        else:
            _LOGGER.warning("Shabbat Kiosk setup panel URL is already occupied")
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
    if getattr(entry.runtime_data, "setup_panel_registered", False):
        frontend.async_remove_panel(hass, SETUP_PANEL)
    await entry.runtime_data.async_stop()
    hass.data[DOMAIN].pop(entry.entry_id, None)
    return True


async def async_remove_entry(hass, entry):
    """Remove the integration-specific record store when explicitly removed."""
    await Store(hass, 1, store_key(entry.entry_id), atomic_writes=True).async_remove()
    await Store(hass, 1, display_store_key(entry.entry_id), atomic_writes=True).async_remove()

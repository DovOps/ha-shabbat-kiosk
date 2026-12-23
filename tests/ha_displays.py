"""Widget and target integration test against isolated HA Core.

Runs real HA script entities with an in-memory event-only sequence and a
stubbed Fully Kiosk action. All timestamps and target IDs are fictional.
"""
import asyncio
from datetime import datetime, timezone
from pathlib import Path
import shutil
import tempfile
from time import time
from unittest.mock import patch

from aiohttp import ClientSession
from homeassistant.auth.const import GROUP_ID_ADMIN, GROUP_ID_USER
from homeassistant.core import Context
from homeassistant.exceptions import HomeAssistantError, Unauthorized
from probatio import Invalid

from ha_integration import boot, settle, expect, DISPLAY, ALERTS, SETTINGS, DOMAIN

HEALTH = "sensor.shabbat_kiosk_targets"
CANDLE = "sensor.example_candle"
END = "sensor.example_end"
DEVICE = "a" * 32
SCRIPT_CONFIG = {
    "script": {
        "example_echo": {
            "sequence": [{"event": "example_launch", "event_data": {
                "url": "{{ kiosk_url }}", "profile": "{{ kiosk_profile }}", "target": "{{ kiosk_target }}",
            }}],
        },
        "example_restore": {
            "sequence": [{"event": "example_restore", "event_data": {"target": "{{ kiosk_target }}"}}],
        },
    },
}
LAYOUT = {
    "theme": "dark", "language": "he", "font_scale": 120, "show_weather": False,
    "widgets": [
        {"type": "notice", "label": "Example", "text": "Welcome", "width": "half"},
        {"type": "entity", "entity": "sensor.example_value", "width": "half"},
        {"type": "calendar", "width": "full"},
        {"type": "schedule", "entity": "sensor.example_schedule", "attribute": "entries", "width": "full"},
    ],
}
ECHO = {
    "label": "Example Echo", "profile": "spare", "type": "echo_show",
    "url": "/dashboard-example/1", "launch_script": "script.example_echo",
    "restore_script": "script.example_restore", "scheduled": True,
    "lead_minutes": 5, "retry_seconds": 60, "max_attempts": 2,
}
TABLET = {
    "label": "Example tablet", "profile": "default", "type": "fully_kiosk",
    "url": "https://example.invalid/dashboard-example/2", "device_id": DEVICE,
    "scheduled": True, "lead_minutes": 5, "retry_seconds": 60, "max_attempts": 2,
}


def iso(value):
    return datetime.fromtimestamp(value, timezone.utc).isoformat()


async def set_dates(hass, start, end):
    hass.states.async_set(CANDLE, iso(start))
    hass.states.async_set(END, iso(end))
    await settle(hass)


async def register_fixtures(hass):
    launches, restores, tablet = [], [], []
    hass.bus.async_listen("example_launch", lambda event: launches.append(dict(event.data)))
    hass.bus.async_listen("example_restore", lambda event: restores.append(dict(event.data)))
    hass.services.async_register("fully_kiosk", "load_url", lambda call: tablet.append(dict(call.data)))
    return launches, restores, tablet


async def call(hass, service, context, **data):
    await hass.services.async_call(DOMAIN, service, data, blocking=True, context=context)
    await settle(hass)


async def rejects(hass, service, context, **data):
    try:
        await call(hass, service, context, **data)
    except (HomeAssistantError, Unauthorized, ValueError, Invalid):
        return
    raise AssertionError(f"Unexpected accepted action {service}: {data}")


async def exercise(config_dir):
    base = int(time()) + 3600
    start, end = base + 60, base + 3600
    hass = await boot(config_dir, SCRIPT_CONFIG)
    try:
        admin = await hass.auth.async_create_user("Display admin", group_ids=[GROUP_ID_ADMIN])
        viewer = await hass.auth.async_create_user("Display viewer", group_ids=[GROUP_ID_USER])
        admin_context, viewer_context = Context(user_id=admin.id), Context(user_id=viewer.id)
        launches, restores, tablet = await register_fixtures(hass)
        flow = await hass.config_entries.flow.async_init(DOMAIN, context={"source": "user"})
        await hass.config_entries.flow.async_configure(flow["flow_id"], {
            **DISPLAY, "candle_lighting": CANDLE, "havdalah": END,
        })
        result = await hass.config_entries.flow.async_configure(flow["flow_id"], {
            "oref_enabled": False, "home_areas": "", "amber_backoff_minutes": 20, "audio_mode": "none",
        })
        assert result["type"] == "create_entry", result
        await settle(hass)
        entry = hass.config_entries.async_entries(DOMAIN)[0]
        manager = entry.runtime_data.displays
        async with ClientSession() as session:
            async with session.get("http://127.0.0.1:8123/shabbat_kiosk/static/shabbat-kiosk-manager.js") as response:
                assert response.status == 200 and "javascript" in response.headers["Content-Type"]

        await rejects(hass, "save_layout", viewer_context, confirmed=True, profile="spare", layout=LAYOUT)
        await rejects(hass, "save_layout", admin_context, confirmed=True, profile="invalid", layout=LAYOUT)
        await rejects(hass, "save_layout", admin_context, confirmed=True, profile="spare", layout={**LAYOUT,"font_scale":200})
        await rejects(hass, "save_layout", admin_context, confirmed=True, profile="spare", layout={"widgets":[{"type":"image","entity":"light.example"}]})
        await call(hass, "save_layout", admin_context, confirmed=True, profile="spare", layout=LAYOUT)
        settings = expect(hass, SETTINGS, "ready").attributes["display"]
        assert settings["layouts"]["spare"]["widgets"][3]["attribute"] == "entries"
        assert "default" not in settings["layouts"]
        assert settings["target_health_entity"] == HEALTH
        await rejects(hass, "save_target", viewer_context, confirmed=True, target_id="echo", target=ECHO)
        await rejects(hass, "save_target", admin_context, confirmed=True, target_id="echo", target={**ECHO,"url":"javascript:alert(1)"})
        await rejects(hass, "save_target", admin_context, confirmed=True, target_id="echo", target={**ECHO,"url":"https://example.invalid/?access_token=secret"})
        await rejects(hass, "save_target", admin_context, confirmed=True, target_id="browser", target={
            "label":"Invalid scheduled browser","profile":"default","type":"browser","url":"/dashboard-example","scheduled":True,
        })
        await call(hass, "save_target", admin_context, confirmed=True, target_id="echo", target=ECHO)
        await call(hass, "save_target", admin_context, confirmed=True, target_id="broken", target={
            **ECHO, "label":"Missing script", "launch_script":"script.missing", "restore_script":"",
        })
        await call(hass, "save_target", admin_context, confirmed=True, target_id="tablet", target=TABLET)
        await call(hass, "save_target", admin_context, confirmed=True, target_id="browser", target={
            "label":"Example browser", "profile":"default", "type":"browser", "url":"/dashboard-example/browser",
        })
        expect(hass, HEALTH, "4")
        await rejects(hass, "target_action", viewer_context, confirmed=True, target_id="echo", action="launch")
        await rejects(hass, "target_action", admin_context, confirmed=False, target_id="echo", action="launch")
        await call(hass, "target_action", admin_context, confirmed=True, target_id="echo", action="launch")
        assert launches[-1] == {"url":ECHO["url"],"profile":"spare","target":"echo"}, launches
        await call(hass, "target_action", admin_context, confirmed=True, target_id="browser", action="launch")
        assert manager.health()["browser"]["status"] == "open_manually"
        await rejects(hass, "heartbeat", Context(), target_id="echo", profile="spare", visible=True, fullscreen=True, wake_lock=True)
        await rejects(hass, "heartbeat", viewer_context, target_id="echo", profile="default", visible=True, fullscreen=True, wake_lock=True)
        await call(hass, "heartbeat", viewer_context, target_id="echo", profile="spare", visible=True, fullscreen=True, wake_lock=True)
        assert manager.health()["echo"]["fullscreen"]
        await rejects(hass, "target_action", admin_context, confirmed=True, target_id="echo", action="launch")
        await call(hass, "target_action", admin_context, confirmed=True, target_id="tablet", action="launch")
        assert tablet[-1] == {"device_id":DEVICE, "url":TABLET["url"]}
        await manager.async_reconcile(base)
        assert not manager.progress, "Missing timestamps must not launch"
        await set_dates(hass, start, end)
        await manager.async_reconcile(base - 600)
        assert not manager.progress, "Before lead time"
        with patch(manager.__class__.__module__+".time", return_value=base):
            manager.started_at = base
            await manager._periodic(None)
        assert not manager.progress, "Reload grace allows existing pages to report before launch"
        manager.started_at = time()
        # A real authenticated heartbeat is stamped at the fictional schedule time.
        with patch(manager.__class__.__module__+".time", return_value=base):
            await call(hass, "heartbeat", viewer_context, target_id="echo", profile="spare", visible=True, fullscreen=True, wake_lock=True)
            await manager._periodic(None)
        await settle(hass)
        assert manager.progress["echo"]["attempts"] == 0
        assert manager.progress["tablet"]["attempts"] == 1
        assert manager.progress["broken"]["attempts"] == 1
        assert manager.health(base)["broken"]["status"] == "launch_failed"
        await manager.async_reconcile(base+30)
        assert manager.progress["tablet"]["attempts"] == 1
        await manager.async_reconcile(base+100)
        await settle(hass)
        assert manager.progress["echo"]["attempts"] == 1
        assert manager.progress["tablet"]["attempts"] == 2
        assert manager.progress["broken"]["attempts"] == 2
        await manager.async_reconcile(base+170)
        await settle(hass)
        assert manager.progress["echo"]["attempts"] == 2
        assert manager.progress["tablet"]["attempts"] == 2
        # A later calendar update must not replace the accepted active window.
        await set_dates(hass, start+86400, end+86400)
        await manager.async_reconcile(base+240)
        assert manager.progress["echo"]["end"] == end
        assert await hass.config_entries.async_reload(entry.entry_id)
        await settle(hass)
        manager = entry.runtime_data.displays
        assert manager.progress["echo"]["attempts"] == 2
        assert manager.layouts["spare"]["theme"] == "dark"
        assert manager.health()["echo"]["online"] is False
        print("Profiles, real HA scripts, Fully Kiosk stub, target auth, health, schedule and reload verified",flush=True)
    finally:
        await hass.async_stop(force=True)

    hass = await boot(config_dir, SCRIPT_CONFIG)
    try:
        launches, restores, tablet = await register_fixtures(hass)
        await settle(hass)
        entry = hass.config_entries.async_entries(DOMAIN)[0]
        manager = entry.runtime_data.displays
        assert manager.targets["echo"]["type"] == "echo_show"
        assert manager.progress["echo"]["end"] == end
        assert manager.layouts["spare"]["widgets"][0]["text"] == "Welcome"
        await manager.async_reconcile(base+300)
        assert not launches and not tablet
        await manager.async_reconcile(end+1)
        await settle(hass)
        assert restores == [{"target":"echo"}], restores
        await manager.async_reconcile(end+120)
        await settle(hass)
        assert len(restores) == 1
        assert manager.progress["echo"]["restore_attempted"]
        assert not manager.progress["broken"]["restore_attempted"]
        admin = next(user for user in await hass.auth.async_get_users() if user.name=="Display admin")
        context = Context(user_id=admin.id)
        await call(hass,"save_layout",context,confirmed=True,profile="spare")
        assert "spare" not in manager.layouts
        await call(hass,"save_target",context,confirmed=True,target_id="echo")
        assert "echo" not in manager.targets and "echo" not in manager.progress
        expect(hass,HEALTH,"3")
        with patch.object(type(manager.store), "async_save", side_effect=OSError("Fictional write failure")):
            await rejects(hass,"save_layout",context,confirmed=True,profile="spare",layout=LAYOUT)
        assert "spare" not in manager.layouts
        assert not manager.storage_healthy
        print("Full Core restart, bounded retry, matching window, one restore and removal verified",flush=True)
    finally:
        await hass.async_stop(force=True)


if __name__ == "__main__":
    with tempfile.TemporaryDirectory(prefix="shabbat-kiosk-display-test-") as config_dir:
        shutil.copytree(Path(__file__).resolve().parents[1]/"custom_components/shabbat_kiosk",
                        Path(config_dir)/"custom_components/shabbat_kiosk")
        asyncio.run(exercise(config_dir))

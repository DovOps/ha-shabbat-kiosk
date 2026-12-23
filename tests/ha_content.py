"""Isolated HA test of optional content widgets and the committed Flow read contract.

FLOW_SOURCE points to an archive of the public custom_components/shabbat_flow
source at the reviewed revision, never a live HA config directory.
"""
import asyncio
from copy import deepcopy
from datetime import datetime, timedelta, timezone
from importlib import import_module
from pathlib import Path
import os
import shutil
import tempfile

from aiohttp import ClientSession
from homeassistant.auth.const import GROUP_ID_ADMIN, GROUP_ID_USER
from homeassistant.core import Context

from ha_integration import boot, settle, expect, DISPLAY, SETTINGS, DOMAIN
from ha_displays import call, rejects

FLOW = "sensor.shabbat_kiosk_flow"
ALERTS_DISABLED = {
    "oref_enabled": False, "home_areas": "", "amber_backoff_minutes": 20,
    "audio_mode": "none",
}
DAY = "2026-12-25"
MANUAL = {
    "type": "synagogue", "label": "Example prayers", "source": "manual",
    "days": 7, "max_rows": 10, "stale_days": 7, "published_date": "2026-12-23",
    "manual_rows": f"{DAY} | 16:45 | Evening service | ערבית\n{DAY} | 08:30 | Morning service | שחרית",
    "width": "half",
}
BLUEPRINT = {
    "type": "blueprint", "label": "Example floorplan", "source": "local",
    "image_path": "/local/example-floorplan.png", "width": "half",
    "markers": [
        {"entity": "light.example_light", "x": 25.5, "y": 55, "mode": "both",
         "label": "Example light", "icon": "mdi:lightbulb"},
        {"entity": "switch.example_switch", "x": 75, "y": 50, "mode": "image",
         "on_image": "/local/example-on.png", "off_image": "/local/example-off.png", "image_width": 20},
    ],
}
LAYOUT = {"theme": "dark", "language": "ar", "widgets": [
    {"type": "shabbat_flow", "max_rows": 6, "width": "full"},
    MANUAL, BLUEPRINT,
    {"type":"synagogue", "source":"calendar", "entity":"calendar.example_synagogue"},
    {"type":"synagogue", "source":"entity", "entity":"sensor.example_schedule",
     "attribute":"services", "published_attribute":"published_at"},
]}


def fictional_run(now):
    physical = "example_load"
    room = "example_room"
    rid = "a" * 32
    timestamp = lambda delta: (now + timedelta(minutes=delta)).isoformat()
    return {
        "id": rid, "status": "armed", "revision": 1,
        "snapshot_hash": "fictional_digest", "start": timestamp(-30), "end": timestamp(120),
        "included": [physical], "excluded": [], "mapping": {physical: {"entity_id": "light.example_light"}},
        "blocked": {}, "ledger": {}, "contracts": {},
        "bundle": {
            "config": {
                "loads": {"example": {"physical_id": physical, "label": {"en": "Example lamp", "he": "מנורה לדוגמה"},
                                       "display": {"room": room, "role": "main_lights"}, "kind": "binary"}},
                "rooms": {room: {"en": "Example room", "he": "חדר לדוגמה"}}, "groups": {}, "profiles": {},
            },
            "plan": {"snapshot": {"timezone": "UTC", "segments": [
                {"id": "example_day", "kind": "shabbat", "candle_lighting": timestamp(-20),
                 "sunrise": timestamp(30), "end": timestamp(120)}
            ]}},
        },
        "events": [{"id": f"example_event{i}", "physical_id": physical, "utc": timestamp(i+10),
                    "action": {"state": "on" if i % 2 == 0 else "off"}, "reasons": []}
                   for i in range(20)],
    }


async def configure(hass, enabled=False):
    flow = await hass.config_entries.flow.async_init(DOMAIN, context={"source":"user"})
    result = await hass.config_entries.flow.async_configure(flow["flow_id"], {**DISPLAY, "flow_enabled":enabled,"language":"fr"})
    assert result["step_id"] == "alerts", result
    result = await hass.config_entries.flow.async_configure(flow["flow_id"], ALERTS_DISABLED)
    assert result["type"] == "create_entry", result
    await settle(hass)
    assert expect(hass,SETTINGS,"ready").attributes["display"]["language"]=="fr"
    return hass.config_entries.async_entries(DOMAIN)[0]


async def flow_options(hass, entry, enabled):
    flow = await hass.config_entries.options.async_init(entry.entry_id)
    result = await hass.config_entries.options.async_configure(flow["flow_id"], {**DISPLAY, "flow_enabled":enabled})
    assert result["step_id"] == "alerts", result
    result = await hass.config_entries.options.async_configure(flow["flow_id"], ALERTS_DISABLED)
    assert result["type"] == "create_entry", result
    await settle(hass)


async def calendar_contract(hass, admin, viewer):
    flow = await hass.config_entries.flow.async_init("local_calendar", context={"source":"user"})
    result = await hass.config_entries.flow.async_configure(flow["flow_id"], {"calendar_name":"Example Synagogue"})
    assert result["type"] == "create_entry", result
    await settle(hass)
    now = datetime.now(timezone.utc)
    start = now + timedelta(hours=1)
    end = start + timedelta(minutes=45)
    await hass.services.async_call("calendar","create_event", {
        "entity_id":"calendar.example_synagogue", "summary":"Morning service | שחרית",
        "start_date_time":start.isoformat(),"end_date_time":end.isoformat(),
    }, blocking=True, context=Context(user_id=admin.id))
    tomorrow = (now+timedelta(days=1)).date()
    await hass.services.async_call("calendar","create_event", {
        "entity_id":"calendar.example_synagogue", "summary":"Example community event",
        "start_date":tomorrow.isoformat(), "end_date":(tomorrow+timedelta(days=1)).isoformat(),
    }, blocking=True, context=Context(user_id=admin.id))
    await settle(hass)
    refresh = await hass.auth.async_create_refresh_token(viewer, client_id="http://127.0.0.1:8123/")
    token = hass.auth.async_create_access_token(refresh)
    url = "http://127.0.0.1:8123/api/calendars/calendar.example_synagogue"
    params={"start":now.isoformat(),"end":(now+timedelta(days=3)).isoformat()}
    async with ClientSession() as session:
        async with session.get(url,params=params) as response:
            assert response.status == 401
        async with session.get(url,params=params,headers={"Authorization":f"Bearer {token}"}) as response:
            assert response.status == 200, await response.text()
            events = await response.json()
            assert any(event["summary"]=="Morning service | שחרית" and "dateTime" in event["start"] for event in events)
            assert any(event["summary"]=="Example community event" and "date" in event["start"] for event in events)
        async with session.get("http://127.0.0.1:8123/shabbat_kiosk/static/content-widgets.mjs") as response:
            assert response.status==200 and "javascript" in response.headers["Content-Type"]
    print("Actual Local Calendar authenticated GET returned timed and all-day events",flush=True)


async def exercise(config_dir):
    hass=await boot(config_dir)
    try:
        admin=await hass.auth.async_create_user("Content admin",group_ids=[GROUP_ID_ADMIN])
        viewer=await hass.auth.async_create_user("Content viewer",group_ids=[GROUP_ID_USER])
        context=Context(user_id=admin.id)
        entry=await configure(hass)
        expect(hass,FLOW,"disabled")
        await flow_options(hass,entry,True)
        expect(hass,FLOW,"unavailable")
        manager=entry.runtime_data
        assert manager.settings["flow_enabled"]
        await calendar_contract(hass,admin,viewer)

        module=await hass.async_add_executor_job(import_module,"custom_components.shabbat_flow.execution")
        executor=module.Executor(hass)  # No load, tick, arm or execute calls.
        now=datetime.now(timezone.utc)
        run=fictional_run(now)
        executor.data={"schema_version":1,"runs":{run["id"]:run}}
        hass.data["shabbat_flow"]={"entry":object(),"executor":executor}
        before=deepcopy(executor.data)
        await manager._refresh_flow(None)
        state=expect(hass,FLOW,"active")
        assert state.attributes["plan_status"]=="armed"
        assert state.attributes["active_count"]==1
        assert state.attributes["next_change"]["label"]["en"]=="Example lamp"
        assert len(state.attributes["timeline"])==12 and state.attributes["timeline_available"]
        assert "entity_id" not in repr(state.attributes) and run["id"] not in repr(state.attributes)
        assert "mapping" not in state.attributes and "ledger" not in state.attributes
        assert executor.data==before
        run["status"]="running"
        await manager._refresh_flow(None)
        assert expect(hass,FLOW,"active").attributes["plan_status"]=="running"
        run["status"]="approved"
        await manager._refresh_flow(None)
        inactive=expect(hass,FLOW,"inactive")
        assert inactive.attributes["plan_status"]=="approved" and inactive.attributes["next_change"]
        run["status"]="disarmed"
        await manager._refresh_flow(None)
        assert "next_change" not in expect(hass,FLOW,"inactive").attributes
        run["status"]="armed"
        run["start"]="invalid"
        await manager._refresh_flow(None)
        expect(hass,FLOW,"unavailable")
        run["start"]=before["runs"][run["id"]]["start"]
        executor.error="example failure"
        await manager._refresh_flow(None)
        expect(hass,FLOW,"unavailable")
        executor.error=None
        await manager._refresh_flow(None)
        expect(hass,FLOW,"active")
        hass.data.pop("shabbat_flow")
        await manager._refresh_flow(None)
        expect(hass,FLOW,"unavailable")
        hass.data["shabbat_flow"]="fictional incompatible provider"
        await manager._refresh_flow(None)
        expect(hass,FLOW,"unavailable")
        hass.data.pop("shabbat_flow")

        for invalid in [
            {**MANUAL,"manual_rows":"2026-02-30 | 15:00 | Invalid |"},
            {**MANUAL,"manual_rows":"2026-12-25 | 25:00 | Invalid |"},
            {**MANUAL,"published_date":"invalid"},
            {**BLUEPRINT,"image_path":"https://example.invalid/image.png"},
            {**BLUEPRINT,"image_path":"/local/../example.png"},
            {**BLUEPRINT,"markers":[{**BLUEPRINT["markers"][0],"x":101}]},
            {**BLUEPRINT,"markers":[{**BLUEPRINT["markers"][1],"on_image":"/api/services/light/turn_on"}]},
            {"type":"synagogue","source":"calendar","entity":"light.example_light"},
            {"type":"shabbat_flow","max_rows":13},
        ]:
            await rejects(hass,"save_layout",context,confirmed=True,profile="spare",layout={"widgets":[invalid]})
        await rejects(hass,"save_layout",Context(user_id=viewer.id),confirmed=True,profile="spare",layout=LAYOUT)
        await call(hass,"save_layout",context,confirmed=True,profile="spare",layout=LAYOUT)
        settings=expect(hass,SETTINGS,"ready").attributes["display"]
        assert settings["entities"]["shabbat_flow"]==FLOW
        widgets=settings["layouts"]["spare"]["widgets"]
        assert settings["layouts"]["spare"]["language"]=="ar"
        assert widgets[1]["manual_rows"]==MANUAL["manual_rows"]
        assert widgets[2]["markers"][0]["x"]==25.5
        assert widgets[2]["markers"][1]["on_image"]=="/local/example-on.png"
        assert widgets[3]["entity"]=="calendar.example_synagogue"
        assert widgets[4]["attribute"]=="services"
        await flow_options(hass,entry,False)
        expect(hass,FLOW,"disabled")
        assert entry.runtime_data.displays.layouts["spare"]["widgets"]==widgets
        print("Actual Flow 0.40.0 listing/detail projection, optional state and widget validation/reload verified",flush=True)
    finally:
        await hass.async_stop(force=True)

    hass=await boot(config_dir)
    try:
        await settle(hass)
        expect(hass,FLOW,"disabled")
        widgets=expect(hass,SETTINGS,"ready").attributes["display"]["layouts"]["spare"]["widgets"]
        assert len(widgets)==5 and widgets[2]["markers"][1]["image_width"]==20
        assert expect(hass,SETTINGS,"ready").attributes["display"]["layouts"]["spare"]["language"]=="ar"
        print("Optional provider settings and content widgets persisted across full Core restart",flush=True)
    finally:
        await hass.async_stop(force=True)


if __name__=="__main__":
    flow_source=Path(os.environ["FLOW_SOURCE"])
    with tempfile.TemporaryDirectory(prefix="shabbat-kiosk-content-test-") as config_dir:
        components=Path(config_dir)/"custom_components"
        shutil.copytree(Path(__file__).resolve().parents[1]/"custom_components/shabbat_kiosk",components/"shabbat_kiosk")
        shutil.copytree(flow_source,components/"shabbat_flow")
        asyncio.run(exercise(config_dir))

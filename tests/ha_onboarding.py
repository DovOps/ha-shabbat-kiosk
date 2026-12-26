"""Install the packaged integration and test actual HA WebSocket onboarding and recovery."""

import asyncio
from copy import deepcopy
from pathlib import Path
import os
import shutil
import tempfile
from unittest.mock import patch
from zipfile import ZipFile

from aiohttp import ClientSession
from homeassistant.auth.const import GROUP_ID_ADMIN, GROUP_ID_USER
from homeassistant.components import frontend
from homeassistant.core import Context

from ha_integration import boot, settle, expect, provider, raw, DISPLAY, ALERTS, LIVE, SETTINGS, DOMAIN
from ha_displays import ECHO, TABLET, LAYOUT, call


class Socket:
    def __init__(self, session, url):
        self.session, self.url, self.counter = session, url, 0

    async def open(self, token):
        self.ws = await self.session.ws_connect(self.url)
        assert (await self.ws.receive_json())["type"] == "auth_required"
        await self.ws.send_json({"type": "auth", "access_token": token})
        assert (await self.ws.receive_json())["type"] == "auth_ok"
        return self

    async def request(self, kind, fail=False, **fields):
        self.counter += 1
        ident = self.counter
        await self.ws.send_json({"id": ident, "type": kind, **fields})
        while True:
            result = await self.ws.receive_json()
            if result.get("id") == ident and result.get("type") == "result":
                if fail:
                    assert not result["success"], result
                else:
                    assert result["success"], result
                return result.get("result") if result["success"] else result.get("error")

    async def close(self):
        await self.ws.close()


async def token(hass, user):
    refresh = await hass.auth.async_create_refresh_token(user, client_id="http://127.0.0.1:8123/")
    return hass.auth.async_create_access_token(refresh)


async def create_entry(hass):
    flow = await hass.config_entries.flow.async_init(DOMAIN, context={"source":"user"})
    result = await hass.config_entries.flow.async_configure(flow["flow_id"], DISPLAY)
    assert result["step_id"] == "alerts"
    result = await hass.config_entries.flow.async_configure(flow["flow_id"], ALERTS)
    assert result["type"] == "create_entry"
    await settle(hass)
    return hass.config_entries.async_entries(DOMAIN)[0]


PLAN = {"type":"blueprint","source":"floorplan","width":"full","label":"Example plan",
        "dashboard":"example-plan","view":"layout","card_number":1,"hide_controls":True,
        "layer":"lighting","view_box":"-5 0 810 500"}
NIGHT_DIM = {"enabled": True, "start": "21:30", "end": "06:00", "percent": 1}
PROFILE_DIM = {"enabled": False, "start": "00:00", "end": "23:59", "percent": 100}


async def dashboard_contract(admin, viewer):
    await viewer.request("lovelace/dashboards/create", fail=True, title="Forbidden",url_path="forbidden-display")
    info = await admin.request("lovelace/info")
    assert info["resource_mode"] == "storage"
    unrelated = await admin.request("lovelace/dashboards/create", title="Example unrelated",
                                    url_path="unrelated-display",show_in_sidebar=False,require_admin=False,icon="mdi:home")
    separate = {"views":[{"title":"Example unrelated view","cards":[]}]}
    await admin.request("lovelace/config/save", url_path="unrelated-display",config=separate)
    # The actual resource endpoint must load before create; leave the unrelated
    # resource in place while adding the kiosk module.
    await admin.request("lovelace/resources")
    resource = await admin.request("lovelace/resources/create",url="/local/example-unrelated.js",res_type="module")
    await admin.request("lovelace/resources/create",url="/shabbat_kiosk/static/shabbat-kiosk-card.js",res_type="module")
    new = await admin.request("lovelace/dashboards/create", title="Example Kiosk",
                              url_path="example-kiosk-display",show_in_sidebar=True,require_admin=False,icon="mdi:candle",mode="storage")
    error = await admin.request("lovelace/config",fail=True,url_path="example-kiosk-display",force=True)
    assert error["code"] == "config_not_found", error
    config={"title":"Example Kiosk","views":[
        {"title":"default","path":"profile-default","type":"panel","cards":[{"type":"custom:shabbat-kiosk-display","profile":"default"}]},
        {"title":"Example Echo","path":"target-echo","type":"panel","cards":[{"type":"custom:shabbat-kiosk-display","profile":"spare","target":"echo"}]},
    ]}
    await admin.request("lovelace/config/save",url_path="example-kiosk-display",config=config)
    assert await admin.request("lovelace/config",url_path="example-kiosk-display",force=True)==config
    await admin.request("lovelace/dashboards/create", fail=True,title="Collision",url_path="example-kiosk-display")
    await admin.request("lovelace/dashboards/create",title="Example plan",url_path=PLAN["dashboard"],
                        show_in_sidebar=False,require_admin=True)
    plan_card = {"type":"custom:floorplan-card","config":{"image":"/local/example.svg","rules":[
        {"entity":"light.example","element":"lamp","tap_action":{"action":"toggle"},
         "state_action":{"action":"call-service","service":"floorplan.class_set",
                         "service_data":{"class":"${entity.state}"}}}]}}
    plan_source = {"views":[{"path":"layout","cards":[{"type":"vertical-stack","cards":[plan_card]}]}]}
    await admin.request("lovelace/config/save",url_path=PLAN["dashboard"],config=plan_source)
    assert await admin.request("lovelace/config",url_path=PLAN["dashboard"]) == plan_source
    # Use dashboard metadata as a separate visibility check before config reads.
    visible = await viewer.request("lovelace/dashboards/list")
    assert not any(d["url_path"] == PLAN["dashboard"] and d.get("require_admin") is False for d in visible)
    assert any(d["url_path"] == "unrelated-display" and d.get("require_admin") is False for d in visible)
    listing=await admin.request("lovelace/dashboards/list")
    assert any(item["id"]==new["id"] for item in listing)
    assert any(item["id"]==unrelated["id"] for item in listing)
    assert await admin.request("lovelace/config",url_path="unrelated-display",force=True)==separate
    assert any(item["id"]==resource["id"] for item in await admin.request("lovelace/resources"))
    print("Real HA dashboard/resource create, collision, admin rights and preservation verified",flush=True)


async def exercise(config_dir):
    hass=await boot(config_dir)
    try:
        admin=await hass.auth.async_create_user("Onboarding admin",group_ids=[GROUP_ID_ADMIN])
        viewer=await hass.auth.async_create_user("Onboarding viewer",group_ids=[GROUP_ID_USER])
        admin_context=Context(user_id=admin.id)
        await provider(hass)
        entry=await create_entry(hass)
        assert frontend.async_panel_exists(hass,"shabbat-kiosk-setup")
        await call(hass,"save_layout",admin_context,confirmed=True,profile="spare",layout={
            **LAYOUT, "widgets":[*LAYOUT["widgets"],PLAN], "night_dim":NIGHT_DIM,
        })
        await call(hass,"save_target",admin_context,confirmed=True,target_id="echo",target=ECHO)
        await call(hass,"save_target",admin_context,confirmed=True,target_id="tablet",target=TABLET)
        await provider(hass,"on","alert",raw(1,-30))
        expect(hass,LIVE,"shelter")
        alerts_before=deepcopy(entry.runtime_data.known)
        # Real action invocations would be visible here; importing should not call any.
        calls=[]
        hass.services.async_register("script","turn_on",lambda service:calls.append(service.data))
        hass.services.async_register("fully_kiosk","load_url",lambda service:calls.append(service.data))
        async with ClientSession() as session:
            url="ws://127.0.0.1:8123/api/websocket"
            admin_ws=await Socket(session,url).open(await token(hass,admin))
            viewer_ws=await Socket(session,url).open(await token(hass,viewer))
            async with session.get("http://127.0.0.1:8123/shabbat_kiosk/static/setup-panel.js") as response:
                assert response.status==200 and "javascript" in response.headers["Content-Type"]
            await dashboard_contract(admin_ws,viewer_ws)
            export="shabbat_kiosk/configuration/export"
            validate="shabbat_kiosk/configuration/validate"
            restore="shabbat_kiosk/configuration/import"
            backup=await admin_ws.request(export)
            assert backup["format"]=="shabbat-kiosk-configuration" and backup["version"]==1
            assert backup["targets"]["echo"]["scheduled"] is True
            assert backup["targets"]["tablet"]["scheduled"] is True
            assert backup["layouts"]["spare"]["theme"]=="dark"
            assert backup["layouts"]["spare"]["widgets"][-1] == PLAN
            assert backup["layouts"]["spare"]["night_dim"] == NIGHT_DIM
            assert backup["settings"]["night_dim_enabled"] is False
            legacy = deepcopy(backup)
            legacy["settings"] = {key: value for key, value in legacy["settings"].items()
                                  if not key.startswith("night_dim_")}
            del legacy["layouts"]["spare"]["night_dim"]
            await admin_ws.request(validate, backup=legacy)
            for field, value in (("enabled", 1), ("enabled", "false"), ("percent", True),
                                 ("percent", 0), ("percent", 101), ("percent", 2.5),
                                 ("start", None), ("start", "6:00"), ("start", "24:00"),
                                 ("end", "21:30"), ("end", "07:60"), ("end", "07:00:00")):
                bad_dim = {**NIGHT_DIM, field: value}
                settings = {**backup["settings"], **{f"night_dim_{k}": v for k, v in bad_dim.items()}}
                await admin_ws.request(validate, fail=True, backup={**backup, "settings":settings})
                layouts = {"spare":{"night_dim":bad_dim}}
                await admin_ws.request(validate, fail=True, backup={**backup, "layouts":layouts})
            for invalid in (None, {}, {"enabled":True}, {**NIGHT_DIM, "unknown":False}):
                layouts = {"spare":{"night_dim":invalid}}
                await admin_ws.request(validate, fail=True, backup={**backup, "layouts":layouts})
            assert "state_action" not in str(backup) and "example.svg" not in str(backup)
            for invalid in [{"dashboard":"https://example.invalid"}, {"card_number":0},
                            {"layer":"bad name"}, {"view":"../example"}, {"view_box":"0 0 -10 10"}]:
                altered={**backup,"layouts":{"spare":{"widgets":[{**PLAN,**invalid}]}}}
                await admin_ws.request(validate,fail=True,backup=altered)
            assert set(backup)=={"format","version","settings","layouts","targets"}
            assert "configuration_revision" not in backup["settings"]
            await viewer_ws.request(export,fail=True)
            await viewer_ws.request(validate,fail=True,backup=backup)
            await viewer_ws.request(restore,fail=True,backup=backup,confirmed=True,digest="invalid")
            for invalid in [
                {**backup,"version":999},
                {**backup,"runtime":{"alert":"shelter"}},
                {**backup,"settings":{**backup["settings"],"configuration_revision":"forged"}},
                {**backup,"settings":{**backup["settings"],"countdown_cycle_seconds":4}},
                {**backup,"layouts":{"spare":{"widgets":[{"type":"blueprint","source":"local","image_path":"https://example.invalid"}]}}},
                {**backup,"targets":{"echo":{**ECHO,"profile":"unknown"}}},
            ]:
                await admin_ws.request(validate,fail=True,backup=invalid)
            assert await admin_ws.request(export)==backup
            revised=deepcopy(backup)
            revised["settings"]["title"]="Restored Example Kiosk"
            revised["settings"]["language"]="fr"
            revised["settings"]["weather"]="weather.missing_example"
            revised["settings"].update({f"night_dim_{k}": v for k, v in NIGHT_DIM.items()})
            revised["layouts"]["spare"]["night_dim"] = PROFILE_DIM
            review=await admin_ws.request(validate,backup=revised,enable_schedules=False)
            assert review["paused_schedules"]==2 and review["enabled_schedules"]==0
            assert "weather.missing_example" in review["missing_entities"]
            assert TABLET["device_id"] in review["missing_devices"]
            enabled=await admin_ws.request(validate,backup=revised,enable_schedules=True)
            assert enabled["enabled_schedules"]==2 and enabled["digest"]!=review["digest"]
            await admin_ws.request(restore,fail=True,backup=revised,confirmed=False,digest=review["digest"])
            await admin_ws.request(restore,fail=True,backup=revised,confirmed=True,digest=review["digest"],enable_schedules=True)
            await call(hass,"save_layout",admin_context,confirmed=True,profile="default",layout={"theme":"dark"})
            await admin_ws.request(restore,fail=True,backup=revised,confirmed=True,digest=review["digest"])
            review=await admin_ws.request(validate,backup=revised)
            await admin_ws.request(restore,backup=revised,confirmed=True,digest=review["digest"])
            await settle(hass)
            saved=await admin_ws.request(export)
            assert saved["settings"]["title"]=="Restored Example Kiosk"
            assert saved["settings"]["language"]=="fr"
            assert all(saved["settings"][f"night_dim_{k}"] == v for k, v in NIGHT_DIM.items())
            assert saved["layouts"]["spare"]["night_dim"] == PROFILE_DIM
            assert saved["layouts"]["spare"]["widgets"][-1] == PLAN
            assert saved["targets"]["echo"]["scheduled"] is False and saved["targets"]["tablet"]["scheduled"] is False
            assert "default" not in saved["layouts"]
            assert entry.runtime_data.known==alerts_before
            expect(hass,LIVE,"shelter")
            assert calls==[]
            assert frontend.async_panel_exists(hass,"shabbat-kiosk-setup")
            revision=entry.options["configuration_revision"]
            # Simulate an interruption after atomic display Store commit but
            # before updating the HA config entry, then restart with the journal.
            recovering=deepcopy(saved)
            recovering["settings"]["title"]="Recovered Example Kiosk"
            recovering["layouts"]["spare"]["font_scale"]=125
            review=await admin_ws.request(validate,backup=recovering)
            with patch.object(type(hass.config_entries),"async_update_entry",side_effect=OSError("Fictional interruption")):
                await admin_ws.request(restore,fail=True,backup=recovering,confirmed=True,digest=review["digest"])
            assert entry.runtime_data.displays.import_pending
            assert entry.options["configuration_revision"]==revision
            await viewer_ws.close();await admin_ws.close()
        print("Configuration-only backup, strict review, digest and paused restore verified",flush=True)
    finally:
        await hass.async_stop(force=True)

    hass=await boot(config_dir)
    try:
        await settle(hass)
        entry=hass.config_entries.async_entries(DOMAIN)[0]
        settings=expect(hass,SETTINGS,"ready").attributes["display"]
        assert settings["title"]=="Recovered Example Kiosk" and settings["layouts"]["spare"]["font_scale"]==125
        assert settings["night_dim"] == NIGHT_DIM
        assert settings["layouts"]["spare"]["night_dim"] == PROFILE_DIM
        assert not settings["targets"]["echo"]["scheduled"]
        expect(hass,LIVE,"shelter")
        assert frontend.async_panel_exists(hass,"shabbat-kiosk-setup")
        new_revision=entry.options["configuration_revision"]
        assert new_revision!=revision
        # Normal option editing preserves the recovery revision; subsequent
        # reloads must not restore stale imported settings over newer edits.
        flow=await hass.config_entries.options.async_init(entry.entry_id)
        await hass.config_entries.options.async_configure(flow["flow_id"],{**DISPLAY,"title":"Edited after recovery"})
        result=await hass.config_entries.options.async_configure(flow["flow_id"],ALERTS)
        assert result["type"]=="create_entry"
        await settle(hass)
        assert entry.options["configuration_revision"]==new_revision
        assert expect(hass,SETTINGS,"ready").attributes["display"]["title"]=="Edited after recovery"
        print("Interrupted import recovery across full restart and later option edits verified",flush=True)
    finally:
        await hass.async_stop(force=True)


if __name__=="__main__":
    repo=Path(__file__).resolve().parents[1]
    with tempfile.TemporaryDirectory(prefix="shabbat-kiosk-package-test-") as config_dir:
        destination=Path(config_dir)/"custom_components/shabbat_kiosk"
        if archive:=os.environ.get("KIOSK_ARCHIVE"):
            destination.mkdir(parents=True)
            with ZipFile(archive) as zipped:
                zipped.extractall(destination)
        else:
            shutil.copytree(repo/"custom_components/shabbat_kiosk",destination)
        asyncio.run(exercise(config_dir))

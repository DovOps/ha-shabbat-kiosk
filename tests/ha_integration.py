"""Run against a disposable Home Assistant Core with network disabled."""

import asyncio
from datetime import datetime, timedelta, timezone
from pathlib import Path
import shutil
import tempfile

from aiohttp import ClientSession
from probatio import to_field_list as convert
from homeassistant.helpers.config_validation import custom_serializer

from homeassistant import loader
from homeassistant.bootstrap import async_from_config_dict
from homeassistant.core import Context, HomeAssistant
from homeassistant.auth.const import GROUP_ID_ADMIN, GROUP_ID_USER

DOMAIN = "shabbat_kiosk"
HOME = "binary_sensor.example_home"
AREA = "sensor.example_area"
EVENT = "event.example_oref"
LIVE = "sensor.shabbat_kiosk_oref_home"
SIM = "sensor.shabbat_kiosk_simulation"
SETTINGS = "sensor.shabbat_kiosk_settings"
LOCAL = "Example Home"
REMOTE = "Example Remote"
PLAYER = "media_player.example_test"

DISPLAY = {
    "title": "Example Kiosk", "language": "en", "timezone": "UTC",
    "theme": "light", "seconds": True, "hour12": False,
    "countdown_enabled": True, "countdown_lead_minutes": 120,
    "countdown_cycle_seconds": 40, "countdown_duration_seconds": 8,
    "profiles": "default\nspare", "weather": "weather.example",
}
ALERTS = {
    "oref_enabled": True, "home_alert": HOME, "home_areas": LOCAL,
    "oref_area_entities": [AREA], "oref_event_entities": [EVENT],
    "amber_backoff_minutes": 20, "audio_mode": "alexa_media",
    "audio_targets": [PLAYER], "related_automations": ["automation.example"],
}


def raw(category, offset, area=LOCAL, channel="mobile", title=None):
    return {
        "category": category, "data": area, "channel": channel,
        "title": title or ("האירוע הסתיים" if category == 13 else "Example"),
        "alertDate": (datetime.now(timezone.utc) + timedelta(seconds=offset)).isoformat(),
    }


async def boot(config_dir, extra_config=None):
    hass = HomeAssistant(config_dir)
    loader.async_setup(hass)
    hass.config.skip_pip = True
    config = {
        "homeassistant": {
            "name": "Isolated kiosk", "time_zone": "UTC", "latitude": 0,
            "longitude": 0, "unit_system": "metric", "currency": "USD",
            "country": "US",
        },
        "http": {"server_host": "127.0.0.1", "server_port": 8123},
        "frontend": {}, "config": {},
        **(extra_config or {}),
    }
    assert await async_from_config_dict(config, hass)
    await hass.async_start()
    return hass


async def settle(hass):
    await hass.async_block_till_done()
    await asyncio.sleep(0.05)
    await hass.async_block_till_done()


async def provider(hass, home="off", enum="ok", record=None, *, remote=False):
    attrs = {"areas": [LOCAL, REMOTE], "selected_areas_active_alerts": [],
             "selected_areas_updates": []}
    if record:
        key = "selected_areas_active_alerts" if home == "on" else "selected_areas_updates"
        attrs[key] = [record]
    hass.states.async_set(HOME, home, attrs)
    hass.states.async_set(AREA, enum, {"area": LOCAL, **({"record": record} if record and not remote else {})})
    await settle(hass)


def expect(hass, entity, value):
    state = hass.states.get(entity)
    assert state is not None and state.state == value, (entity, state, value)
    return state


async def exercise(config_dir):
    hass = await boot(config_dir)
    try:
        admin = await hass.auth.async_create_user("Test admin", group_ids=[GROUP_ID_ADMIN])
        ordinary = await hass.auth.async_create_user("Test viewer", group_ids=[GROUP_ID_USER])
        context = Context(user_id=admin.id)
        await provider(hass)
        hass.states.async_set(PLAYER, "idle")
        audio = []
        events = []
        hass.services.async_register("notify", "alexa_media", lambda call: audio.append(dict(call.data)))
        hass.bus.async_listen("shabbat_kiosk_simulation", lambda event: events.append(event.data))

        flow = await hass.config_entries.flow.async_init(DOMAIN, context={"source": "user"})
        assert flow["step_id"] == "user", flow
        assert convert(flow["data_schema"], custom_serializer=custom_serializer)
        flow_id = flow["flow_id"]
        result = await hass.config_entries.flow.async_configure(flow_id, {**DISPLAY, "timezone": "Invalid/Zone"})
        assert result["errors"]["base"] == "invalid_timezone", result
        for start in ("7:00", "24:00", "07:00", "21:60", "23:00:00"):
            result = await hass.config_entries.flow.async_configure(flow_id, {
                **DISPLAY, "night_dim_start": start, "night_dim_end": "07:00",
            })
            assert result["errors"]["base"] == "invalid_night_dim", result
        result = await hass.config_entries.flow.async_configure(flow_id, {**DISPLAY, "night_dim_start": "22:00"})
        assert result["step_id"] == "alerts", result
        assert convert(result["data_schema"], custom_serializer=custom_serializer)
        result = await hass.config_entries.flow.async_configure(flow_id, {key: value for key, value in ALERTS.items() if key != "home_alert"})
        assert result["type"] == "form", result
        result = await hass.config_entries.flow.async_configure(flow_id, ALERTS)
        assert result["type"] == "create_entry", result
        await settle(hass)
        entry = hass.config_entries.async_entries(DOMAIN)[0]
        expect(hass, LIVE, "normal")
        async with ClientSession() as session:
            for resource in ("shabbat-kiosk-card.js", "shabbat-kiosk-admin.js", "kiosk-core.mjs"):
                async with session.get(f"http://127.0.0.1:8123/shabbat_kiosk/static/{resource}") as response:
                    assert response.status == 200, (resource, response.status)
                    assert "javascript" in response.headers["Content-Type"]
        settings = expect(hass, SETTINGS, "ready").attributes
        assert settings["display"]["night_dim"] == {
            "enabled": False, "start": "22:00", "end": "07:00", "percent": 45,
        }
        assert settings["display"]["entities"]["weather"] == "weather.example"
        assert settings["display"]["entities"]["alert_phase"] == LIVE

        async def simulate(kind, **fields):
            await hass.services.async_call(DOMAIN, "simulate", {"kind": kind, "confirmed": True, **fields},
                                           blocking=True, context=context)
            await settle(hass)

        async def rejected(kind, **fields):
            try:
                await simulate(kind, **fields)
            except Exception:
                return
            raise AssertionError(f"Unexpected accepted simulation: {kind}, {fields}")

        await rejected("warning", confirmed=False)
        await rejected("warning", target_profile="unknown")
        await rejected("warning", audio_target=PLAYER)
        try:
            await hass.services.async_call(DOMAIN, "simulate", {"kind": "warning", "confirmed": True},
                                           blocking=True, context=Context(user_id=ordinary.id))
        except Exception:
            pass
        else:
            raise AssertionError("Non-admin simulation accepted")

        await provider(hass, "on", record=raw(1, -150, REMOTE), remote=True)
        expect(hass, LIVE, "normal")
        await provider(hass)
        await simulate("warning")
        assert not expect(hass, SIM, "warning").attributes["show_on_kiosk"]
        assert not audio and events[-1]["simulation"]
        await simulate("all_clear", target_profile="spare", audio_target=PLAYER, confirm_audio=True)
        assert expect(hass, SIM, "all_clear").attributes["target_profile"] == "spare"
        assert len(audio) == 1 and "test only" in audio[0]["message"]
        expect(hass, HOME, "off")

        await provider(hass, record=raw(14, -120), enum="pre_alert")
        expect(hass, LIVE, "warning")
        assert not expect(hass, SIM, "all_clear").attributes["show_on_kiosk"]
        await rejected("shelter", target_profile="default")
        await simulate("shelter")
        shelter = raw(1, -90)
        await provider(hass, "on", "alert", shelter)
        expect(hass, LIVE, "shelter")
        for record in (raw(13, -100), raw(13, -60, REMOTE), raw(13, -60, channel="synthetic")):
            await provider(hass, record=record, remote=record["data"] == REMOTE)
            expect(hass, LIVE, "shelter")
        await provider(hass, "unavailable", "unavailable")
        expect(hass, LIVE, "shelter")
        assert await hass.config_entries.async_reload(entry.entry_id)
        await settle(hass)
        expect(hass, LIVE, "shelter")
        expect(hass, SIM, "idle")
        await provider(hass)
        expect(hass, LIVE, "shelter")
        print("Config flow, simulation, warning, durable shelter and reload verified", flush=True)
    finally:
        await hass.async_stop(force=True)

    hass = await boot(config_dir)
    try:
        await settle(hass)
        expect(hass, LIVE, "shelter")
        await provider(hass, record=raw(13, -10))
        expect(hass, LIVE, "normal")
        entry = hass.config_entries.async_entries(DOMAIN)[0]
        flow = await hass.config_entries.options.async_init(entry.entry_id)
        result = await hass.config_entries.options.async_configure(flow["flow_id"], {
            **DISPLAY, "night_dim_start": "06:15", "night_dim_end": "06:15",
        })
        assert result["errors"]["base"] == "invalid_night_dim", result
        result = await hass.config_entries.options.async_configure(flow["flow_id"], {
            **DISPLAY, "theme": "dark", "published_times": "sensor.fixture_published",
            "night_dim_enabled": True, "night_dim_start": "23:15",
            "night_dim_end": "06:15", "night_dim_percent": 35,
        })
        assert result["step_id"] == "alerts", result
        result = await hass.config_entries.options.async_configure(flow["flow_id"], {**ALERTS, "amber_backoff_minutes": 8})
        assert result["type"] == "create_entry", result
        await settle(hass)
        assert expect(hass, SETTINGS, "ready").attributes["amber_backoff_minutes"] == 8
        assert expect(hass, SETTINGS, "ready").attributes["display"]["theme"] == "dark"
        assert expect(hass, SETTINGS, "ready").attributes["display"]["night_dim"] == {
            "enabled": True, "start": "23:15", "end": "06:15", "percent": 35,
        }
        assert expect(hass, SETTINGS, "ready").attributes["display"]["entities"]["published_times"] == "sensor.fixture_published"
        admin = next(user for user in await hass.auth.async_get_users() if user.name == "Test admin")
        await hass.services.async_call(DOMAIN, "configure", {"confirmed": True, "amber_backoff_minutes": 7},
                                       blocking=True, context=Context(user_id=admin.id))
        await settle(hass)
        assert expect(hass, SETTINGS, "ready").attributes["amber_backoff_minutes"] == 7
        await hass.services.async_call(DOMAIN, "simulate", {"confirmed": True, "kind": "warning", "duration_seconds": 10},
                                       blocking=True, context=Context(user_id=admin.id))
        expect(hass, SIM, "warning")
        await asyncio.sleep(11)
        expect(hass, SIM, "idle")
        tts_calls = []
        hass.states.async_set(PLAYER, "idle")
        hass.states.async_set("tts.example", "ready")
        hass.services.async_register("tts", "speak", lambda call: tts_calls.append(dict(call.data)))
        flow = await hass.config_entries.options.async_init(entry.entry_id)
        await hass.config_entries.options.async_configure(flow["flow_id"], {**DISPLAY,"language":"fr"})
        result = await hass.config_entries.options.async_configure(flow["flow_id"], {
            **ALERTS, "audio_mode": "tts", "tts_entity": "tts.example",
        })
        assert result["type"] == "create_entry", result
        await settle(hass)
        await hass.services.async_call(DOMAIN, "simulate", {
            "confirmed": True, "kind": "all_clear", "audio_target": PLAYER, "confirm_audio": True,
        }, blocking=True, context=Context(user_id=admin.id))
        assert len(tts_calls) == 1 and tts_calls[0]["media_player_entity_id"] == PLAYER
        assert "uniquement un test" in tts_calls[0]["message"]
        flow = await hass.config_entries.options.async_init(entry.entry_id)
        await hass.config_entries.options.async_configure(flow["flow_id"], {key: value for key, value in DISPLAY.items() if key != "weather"})
        result = await hass.config_entries.options.async_configure(flow["flow_id"], {
            "oref_enabled": False, "home_areas": "", "amber_backoff_minutes": 7, "audio_mode": "none",
        })
        assert result["type"] == "create_entry", result
        await settle(hass)
        expect(hass, LIVE, "disabled")
        assert "weather" not in expect(hass, SETTINGS, "ready").attributes["display"]["entities"]
        await hass.services.async_call(DOMAIN, "simulate", {"confirmed": True, "kind": "shelter"},
                                       blocking=True, context=Context(user_id=admin.id))
        expect(hass, SIM, "shelter")
        await hass.services.async_call(DOMAIN, "simulate", {"confirmed": True, "kind": "stop"},
                                       blocking=True, context=Context(user_id=admin.id))
        expect(hass, SIM, "idle")
        assert await hass.config_entries.async_unload(entry.entry_id)
        await settle(hass)
        assert hass.states.get(LIVE) is None or hass.states.get(LIVE).state == "unavailable"

        print("Core restart, all-clear, options, backoff service, expiry verified", flush=True)
    finally:
        await hass.async_stop(force=True)


if __name__ == "__main__":
    with tempfile.TemporaryDirectory(prefix="shabbat-kiosk-test-") as config_dir:
        shutil.copytree(Path(__file__).resolve().parents[1] / "custom_components/shabbat_kiosk",
                        Path(config_dir) / "custom_components/shabbat_kiosk")
        asyncio.run(exercise(config_dir))

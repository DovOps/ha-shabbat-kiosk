"""Network-disabled Core, event-only Echo script and deterministic timers."""
import asyncio
from pathlib import Path
import shutil
import tempfile
from time import time
from unittest.mock import patch

from homeassistant.auth.const import GROUP_ID_ADMIN, GROUP_ID_USER
from homeassistant.core import Context

from ha_displays import CANDLE, END, ECHO, call, rejects, set_dates
from ha_integration import boot, settle, DISPLAY, DOMAIN, ALERTS, provider

ISSUR = "binary_sensor.example_observance"
LAUNCH = "custom_components.shabbat_kiosk.launch"
CONFIG = {"script": {"example_echo": {"sequence": [{"event": "example_echo_dispatch", "event_data": {
    "url": "{{ kiosk_url }}", "id": "{{ kiosk_launch_id }}", "retry": "{{ kiosk_retry }}",
    "target": "{{ kiosk_target }}", "profile": "{{ kiosk_profile }}",
}}]}}}
TARGET = {**ECHO, "scheduled": False, "echo_confirmation": True, "url": "/example-display/home?kiosk"}


async def exercise(config_dir):
    hass = await boot(config_dir, CONFIG)
    try:
        admin = await hass.auth.async_create_user("Example admin", group_ids=[GROUP_ID_ADMIN])
        viewer = await hass.auth.async_create_user("Example viewer", group_ids=[GROUP_ID_USER])
        ctx, display = Context(user_id=admin.id), Context(user_id=viewer.id)
        hass.states.async_set(ISSUR, "off")
        await provider(hass)
        flow = await hass.config_entries.flow.async_init(DOMAIN, context={"source": "user"})
        await hass.config_entries.flow.async_configure(flow["flow_id"], {
            **DISPLAY, "candle_lighting": CANDLE, "havdalah": END, "issur_melacha": ISSUR,
        })
        await hass.config_entries.flow.async_configure(flow["flow_id"], ALERTS)
        await settle(hass)
        entry = hass.config_entries.async_entries(DOMAIN)[0]
        manager = entry.runtime_data.displays
        launches, timers = [], []
        hass.bus.async_listen("example_echo_dispatch", lambda event: launches.append(dict(event.data)))

        def later(host, seconds, callback):
            assert seconds == 10 and host is hass
            timers.append(callback)
            return lambda: timers.remove(callback)

        async def save(target=TARGET):
            await call(hass, "save_target", ctx, confirmed=True, target_id="echo", target=target)

        async def launch():
            await call(hass, "target_action", ctx, confirmed=True, target_id="echo", action="launch")
            assert len(timers) == 1
            event = launches[-1]
            assert event["target"] == "echo" and event["profile"] == "spare"
            assert event["url"] == TARGET["url"]+"&kiosk_launch="+event["id"]
            assert event["retry"] is False
            return event["id"]

        async def beat(launch_id, focused=False, visible=True, active=False):
            await call(hass, "heartbeat", display, target_id="echo", profile="spare", visible=visible,
                       fullscreen=active, wake_lock=active, focused=focused, launch_id=launch_id)

        async def fire():
            clock.return_value += 10
            await timers.pop()(None)
            await settle(hass)

        await rejects(hass, "save_target", ctx, confirmed=True, target_id="echo", target={**TARGET,"silk_bridge":True})
        await rejects(hass, "save_target", ctx, confirmed=True, target_id="echo", target={**TARGET,"url":"/example?kiosk_launch=old"})
        await save({"type":"browser","url":"/example","profile":"spare","label":"External","silk_bridge":True})
        assert manager.targets["echo"]["silk_bridge"]
        await save()
        # Run one actual HA timer as well as the accelerated boundary cases.
        async def wait_for_retry():
            while len(launches) < 2:
                await asyncio.sleep(0.1)
        began = hass.loop.time()
        await call(hass, "target_action", ctx, confirmed=True, target_id="echo", action="launch")
        await asyncio.wait_for(wait_for_retry(), timeout=18)
        elapsed = hass.loop.time()-began
        assert elapsed >= 9.9 and launches[-1]["retry"] and launches[-1]["id"] == launches[0]["id"]
        print(f"Real HA retry after {elapsed:.2f} s",flush=True)
        launches.clear()
        base = int(time()) + 1000
        with patch(LAUNCH+".time",return_value=base) as clock, patch(LAUNCH+".async_call_later",later):
            first = await launch()
            await beat("old", focused=True, active=True)
            assert not manager.health()["echo"]["visible"]
            await beat(first)  # Visible behind the Silk home surface.
            await fire()
            assert len(launches) == 2 and launches[-1]["retry"] is True and launches[-1]["id"] == first
            assert not timers
            await beat(first,focused=True)
            assert manager.health()["echo"]["confirmation"] == "focused"
            await beat(first, visible=False)
            second = await launch()
            assert first != second
            clock.return_value += 8
            await beat(second, focused=True)
            clock.return_value -= 8
            await fire()
            assert len(launches) == 3 and manager.health()["echo"]["confirmation"] == "focused"
            await beat(second,visible=False)
            third = await launch()
            await beat(third,active=True)
            assert not timers and manager.health()["echo"]["confirmation"] == "activated"
            await beat(third,visible=False)
            fourth = await launch()
            await beat(fourth,focused=True)
            await fire()
            assert launches[-1]["retry"] and launches[-1]["id"] == fourth, "stale focus"
            await beat(fourth,visible=False)
            await launch()
            hass.states.async_set(ISSUR,"unknown")
            await fire()
            assert not launches[-1]["retry"]
            await rejects(hass, "target_action", ctx, confirmed=True, target_id="echo", action="launch")
            hass.states.async_set(ISSUR,"off")
            await launch()
            await provider(hass, enum="pre_alert")
            await fire()
            assert not launches[-1]["retry"]
            await provider(hass)
            assert manager.controller.safe_to_share
            await launch()
            await save({**TARGET,"scheduled":True})
            assert not timers
            backup = await manager.async_export_configuration()
            assert backup["targets"]["echo"]["echo_confirmation"]
            assert "launch_id" not in str(backup)
            launches.clear()
            start = base+3000
            await set_dates(hass,start,start+86400)
            clock.return_value = start-1800
            await manager.async_reconcile()
            await settle(hass)
            assert len(launches)==1 and not launches[0]["retry"] and len(timers)==1
            await beat(launches[-1]["id"])
            assert not timers and manager.health()["echo"]["confirmation"] == "scheduled_visible"
            clock.return_value = start-1200
            await manager.async_reconcile()
            assert len(launches)==1
            clock.return_value = start-900
            await beat("old",focused=True,active=True)
            await manager.async_reconcile()
            await settle(hass)
            assert len(launches)==2 and launches[1]["retry"] and not timers
            assert launches[1]["id"] != launches[0]["id"]
            assert await hass.config_entries.async_reload(entry.entry_id)
            await settle(hass)
            manager = entry.runtime_data.displays
            clock.return_value = start-600
            await manager.async_reconcile()
            assert manager.progress["echo"]["fallback"] and len(launches)==2
            clock.return_value = start-4
            await launch()
            await fire()
            assert len(launches)==3, "crossed observance deadline"
            await manager.async_reconcile()
            assert len(launches)==3
            # A subsequent period uses its own identity and at most two
            # initial commands. A fresh matching page suppresses the fallback.
            start += 7*86400
            await set_dates(hass,start,start+86400)
            clock.return_value = start-1800
            await manager.async_reconcile()
            await settle(hass)
            await fire()
            assert len(launches)==5 and launches[-1]["retry"]
            clock.return_value = start-900
            await beat(launches[-1]["id"],focused=True)
            await manager.async_reconcile()
            await settle(hass)
            assert len(launches)==5 and manager.progress["echo"]["fallback"]
            await beat(launches[-1]["id"],visible=False)
            await launch()
            await call(hass, "save_target", ctx, confirmed=True, target_id="echo")
            assert not timers and "echo" not in manager.requests
        print("Echo launch identity, focus, activation, quiet retries, guards, calendar slots and reload verified")
    finally:
        await hass.async_stop(force=True)


if __name__ == "__main__":
    with tempfile.TemporaryDirectory(prefix="shabbat-kiosk-echo-") as config_dir:
        shutil.copytree(Path(__file__).resolve().parents[1]/"custom_components/shabbat_kiosk",
                        Path(config_dir)/"custom_components/shabbat_kiosk")
        asyncio.run(exercise(config_dir))

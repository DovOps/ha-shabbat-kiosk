"""Opt-in provider exercise in a network-disabled Core with a fictional publication."""
import asyncio
from pathlib import Path
import shutil
import tempfile
from unittest.mock import patch

from ha_integration import boot, settle, expect, DISPLAY, SETTINGS, DOMAIN
from test_ksym import page, reader

SENSOR = "sensor.shabbat_kiosk_ksym"
END = "sensor.example_end"
SOURCE = "custom_components.shabbat_kiosk.ksym_sensor"
ALERTS = {"oref_enabled": False, "home_areas": "", "amber_backoff_minutes": 20, "audio_mode": "none"}


async def exercise(config_dir):
    hass = await boot(config_dir)
    try:
        settings = {**DISPLAY, "timezone": "Asia/Jerusalem", "havdalah": END}
        flow = await hass.config_entries.flow.async_init(DOMAIN, context={"source": "user"})
        await hass.config_entries.flow.async_configure(flow["flow_id"], settings)
        await hass.config_entries.flow.async_configure(flow["flow_id"], ALERTS)
        await settle(hass)
        entry = hass.config_entries.async_entries(DOMAIN)[0]

        async def configure(**changes):
            flow = await hass.config_entries.options.async_init(entry.entry_id)
            await hass.config_entries.options.async_configure(flow["flow_id"], {**settings, **changes})
            await hass.config_entries.options.async_configure(flow["flow_id"], ALERTS)
            await settle(hass)

        assert hass.states.get(SENSOR) is None
        # Keep the entire publication in the future regardless of the host clock.
        data = reader.parse_schedule(page().replace("Dec 31 2027", "Jan 3 2098").replace("Jan 1", "Jan 4"))
        hass.states.async_set(END, "2098-01-04T17:00:00+02:00")
        with (patch(SOURCE+".fetch_schedule", return_value=data) as fetch,
              patch(SOURCE+".monotonic", return_value=100) as clock):
            await configure(ksym_enabled=True)
            assert expect(hass, SENSOR, "current").attributes["rows"]
            display = expect(hass, SETTINGS, "ready").attributes["display"]
            assert display["entities"]["published_times"] == SENSOR
            backup = await entry.runtime_data.displays.async_export_configuration()
            assert backup["settings"]["ksym_enabled"]
            clock.return_value = 700
            hass.states.async_set(END, "2098-01-04T17:02:00+02:00")
            await settle(hass)
            assert fetch.await_count == 1
            clock.return_value = 1900
            hass.states.async_set(END, "2098-01-04T17:03:00+02:00")
            await settle(hass)
            assert fetch.await_count == 2
            hass.states.async_set(END, "2098-01-11T17:02:00+02:00")
            await settle(hass)
            stale = expect(hass, SENSOR, "wrong_week").attributes
            assert stale["date"] == data["date"] and not stale["rows"]
            fetch.side_effect = TimeoutError()
            clock.return_value = 2500
            hass.states.async_set(END, "2098-01-11T17:03:00+02:00")
            await settle(hass)
            failure = expect(hass, SENSOR, "failed").attributes
            assert failure["fetch_failed"] and not failure["rows"] and fetch.await_count == 3
            fetch.side_effect = None
            await configure(ksym_enabled=True, published_times="sensor.other")
            assert expect(hass, SETTINGS, "ready").attributes["display"]["entities"]["published_times"] == "sensor.other"
            await configure(ksym_enabled=False)
            assert "published_times" not in expect(hass, SETTINGS, "ready").attributes["display"]["entities"]
            disabled = hass.states.get(SENSOR)
            assert not disabled or (disabled.state == "unavailable" and not disabled.attributes.get("rows")), disabled
            assert "ksym" not in entry.runtime_data.ids
        print("Optional KSYM, refresh cadence, stale data, failure, overrides and unload verified")
    finally:
        await hass.async_stop(force=True)


if __name__ == "__main__":
    with tempfile.TemporaryDirectory(prefix="shabbat-kiosk-ksym-") as config_dir:
        shutil.copytree(Path(__file__).resolve().parents[1]/"custom_components/shabbat_kiosk",
                        Path(config_dir)/"custom_components/shabbat_kiosk")
        asyncio.run(exercise(config_dir))

"""Optional KSYM publication reader. No network work on the setup path."""
from __future__ import annotations

import asyncio
from datetime import datetime, timedelta
from time import monotonic
from zoneinfo import ZoneInfo

from aiohttp import ClientError, ClientTimeout
from homeassistant.components.sensor import SensorEntity
from homeassistant.helpers.aiohttp_client import async_get_clientsession
from homeassistant.helpers.event import async_track_state_change_event, async_track_time_interval

from .ksym import URL, ZONE, parse_schedule
from .layouts import timestamp

MAX_BODY = 512 * 1024


async def fetch_schedule(hass):
    session = async_get_clientsession(hass)
    async with session.get(URL, timeout=ClientTimeout(total=10), allow_redirects=False) as response:
        if response.status != 200:
            raise ValueError("Timetable unavailable")
        body = bytearray()
        async for chunk in response.content.iter_chunked(8192):
            body.extend(chunk)
            if len(body) > MAX_BODY:
                raise ValueError("Oversized response")
    return await hass.async_add_executor_job(parse_schedule, body.decode("utf-8"))


class KSYMSensor(SensorEntity):
    _attr_should_poll = False
    _attr_translation_key = "ksym"
    _attr_icon = "mdi:calendar-clock"

    def __init__(self, manager):
        self.manager = manager
        self.entity_id = "sensor.shabbat_kiosk_ksym"
        self._attr_unique_id = f"{manager.entry.entry_id}_ksym"
        self._attr_native_value = "loading"
        self._attr_extra_state_attributes = {"rows": [], "fetch_failed": True}
        self.data = None
        self.failed = False
        self.checked = None
        self.lock = asyncio.Lock()
        self.removed = False

    async def async_added_to_hass(self):
        self.manager.register_id("ksym", self.entity_id)
        self.async_on_remove(async_track_time_interval(self.hass, self._tick, timedelta(minutes=1)))
        reference = self.manager.settings.get("havdalah")
        if reference and reference != self.entity_id:
            self.async_on_remove(async_track_state_change_event(self.hass, [reference], self._tick))
        self.manager.entry.async_create_background_task(self.hass, self._tick(None), "KSYM refresh")

    async def async_will_remove_from_hass(self):
        self.removed = True

    def _status(self):
        if self.failed or not self.data:
            return "failed"
        key = self.manager.settings.get("havdalah")
        reference = self.hass.states.get(key) if key else None
        end = timestamp(reference.state) if reference else None
        zone = ZoneInfo(ZONE)
        now = datetime.now(zone)
        if end is None or end <= now.timestamp():
            return "unavailable"
        return "current" if datetime.fromtimestamp(end, zone).date().isoformat() == self.data["date"] else "wrong_week"

    async def _tick(self, _event):
        if self.removed or self.lock.locked():
            return
        interval = 1800 if self._status() == "current" else 600
        if self.checked is None or monotonic() - self.checked >= interval:
            await self.async_update()
        else:
            self._project()
        if not self.removed:
            self.async_write_ha_state()

    async def async_update(self):
        async with self.lock:
            if self.removed:
                return
            self.checked = monotonic()
            try:
                self.data = await fetch_schedule(self.hass)
                self.failed = False
            except (ClientError, TimeoutError, ValueError, OverflowError):
                self.failed = True
            if not self.removed:
                self._project()

    def _project(self):
        status = self._status()
        self._attr_native_value = status
        self._attr_extra_state_attributes = {
            **(self.data or {}), "source_timezone": ZONE,
            "fetch_failed": self.failed,
            "rows": self.data["rows"] if status == "current" else [],
        }

import test from "node:test";
import assert from "node:assert/strict";
import {normalizeSchedule,calendarSchedule,dateWindow,publication,localDate,localArtwork,markerState} from "../custom_components/shabbat_kiosk/www/content-widgets.mjs";

test("dated schedules sort, bound, identify stale data and honor timezone",()=>{
  const rows=normalizeSchedule("2026-12-26 | 08:30 | Morning | שחרית\n2026-12-25 | 17:00 | Evening | ערבית");
  assert.equal(rows.invalid,false);
  assert.equal(rows.rows[0].label.he,"ערבית");
  assert.equal(normalizeSchedule("2026-02-30 | 08:30 | Invalid |").invalid,true);
  assert.equal(normalizeSchedule("2026-12-25 | 25:00 | Invalid |").invalid,true);
  assert.equal(dateWindow(rows.rows,"2026-12-26",1,10).rows.length,1);
  assert.equal(dateWindow(rows.rows,"2026-12-27",1,10).past,true);
  assert.equal(publication("2026-12-20",Date.parse("2026-12-28T08:00:00Z"),"UTC",7).stale,true);
  assert.equal(publication("2026-12-24",Date.parse("2026-12-28T08:00:00Z"),"UTC",7).stale,false);
  const events=calendarSchedule([
    {summary:"Evening | ערבית",start:{dateTime:"2026-12-25T23:30:00Z"}},
    {summary:"Community",start:{date:"2026-12-25"},end:{date:"2026-12-28"}}
  ],"Asia/Jerusalem");
  assert.equal(events.rows[1].date,"2026-12-26");
  assert.equal(events.rows[1].time,"01:30");
  assert.equal(events.rows[0].endDate,"2026-12-27");
  assert.equal(dateWindow(events.rows,"2026-12-27",1,10).rows.length,1);
  assert.equal(localDate(Date.parse("2026-12-25T23:30:00Z"),"Asia/Jerusalem"),"2026-12-26");
});
test("blueprint artwork and marker presentation are limited to read-only data",()=>{
  assert.equal(localArtwork("/local/example.png","https://example.invalid"),"https://example.invalid/local/example.png");
  assert.equal(localArtwork("/local/../example.png","https://example.invalid"),null);
  assert.equal(localArtwork("https://different.invalid/map.png","https://example.invalid"),null);
  assert.equal(markerState({state:"on"}).tone,"on");
  assert.equal(markerState({state:"off"}).tone,"off");
  assert.equal(markerState({state:"unknown"}).tone,"unavailable");
});

test("extended language selection, RTL and optional translated schedule labels",async()=>{
  const {languageCode,rtl,LANGUAGES}=await import("../custom_components/shabbat_kiosk/www/localization.mjs");
  const {planStatus}=await import("../custom_components/shabbat_kiosk/www/kiosk-core.mjs");
  assert.equal(LANGUAGES.length,6);
  assert.equal(languageCode("fr-CA"),"fr");
  assert.equal(languageCode("unsupported"),"en");
  assert.equal(rtl("ar"),true);
  assert.equal(rtl("he"),true);
  assert.equal(rtl("fr"),false);
  assert.equal(planStatus("armed","es"),"Automatización activa");
  assert.equal(normalizeSchedule("2026-12-25 | 08:30 | Morning | שחרית | Matin | Mañana | Утро | صباح").rows[0].label.ar,"صباح");
});

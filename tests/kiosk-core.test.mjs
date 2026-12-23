import test from "node:test";
import assert from "node:assert/strict";
import {
  normalizeCountdown, timestamp, countdownRemaining, canChangeTheme,
  entityOf, formatTime, selectPresentation, resolveDisplayConfig, planStatus, safeImageUrl,
} from "../custom_components/shabbat_kiosk/www/kiosk-core.mjs";

test("countdown uses the actual candle-lighting instant and bounded cycle", () => {
  const candle = timestamp("2026-01-02T16:24:00+02:00");
  const config = normalizeCountdown();
  const check = (remaining, expected) => assert.equal(countdownRemaining(candle - remaining, candle, config), expected);
  check(7200001, null);
  check(7200000, null);
  check(7168001, null);
  check(7168000, 120);
  check(7160000, null);
  check(2682000, 45);
  check(8000, 1);
  check(1, 1);
  check(0, null);
  check(-1, null);
  assert.equal(countdownRemaining(candle - 8000, candle, normalizeCountdown({enabled:false})), null);
  assert.equal(countdownRemaining(candle - 8000, null, config), null);
  assert.deepEqual(normalizeCountdown({cycle_seconds:5,duration_seconds:20}), {enabled:true,lead_minutes:120,cycle_seconds:5,duration_seconds:4});
});

test("invalid or naive timestamps and unavailable observance remain gated", () => {
  assert.equal(timestamp("unavailable"), null);
  assert.equal(timestamp("2026-03-29T18:00:00"), null);
  assert.equal(timestamp("2026-02-30T18:00:00+02:00"), null);
  assert.equal(timestamp("2026-03-29T18:00+03:00"), timestamp("2026-03-29T15:00:00Z"));
  assert.equal(timestamp("2026-03-29T18:00:00+03:00"), timestamp("2026-03-29T15:00:00Z"));
  assert.equal(canChangeTheme("off", true), true);
  for (const state of ["on", "unknown", "unavailable", undefined]) assert.equal(canChangeTheme(state, true), false);
  assert.equal(canChangeTheme("off", false), false);
  assert.equal(entityOf({connected:false,states:{x:{state:"off"}}}, "x"), undefined);
  assert.equal(formatTime(timestamp("2026-01-02T00:00:00Z"),{timezone:"UTC"}),"00:00:00");
  assert.equal(formatTime(0,{timezone:"invalid"}),"—");
});

test("live urgency takes priority, persists during disconnect, and clears on authoritative normal", () => {
  const now = 10000;
  const simulation = {state:"all_clear",attributes:{test:true,show_on_kiosk:true,expires_at:60}};
  const shared = {alertConfigured:true, simulation, now};
  const red = selectPresentation({...shared,live:{state:"shelter",attributes:{source_available:true,last_record:{title:"Example"}}}});
  assert.equal(red.phase,"shelter");
  assert.equal(red.simulation,false);
  const disconnected = selectPresentation({...shared,previousUrgency:red.urgency});
  assert.equal(disconnected.phase,"shelter");
  assert.equal(disconnected.sourceAvailable,false);
  const cleared = selectPresentation({...shared,previousUrgency:red.urgency,live:{state:"normal",attributes:{source_available:true}}});
  assert.equal(cleared.urgency,null);
  assert.equal(cleared.phase,"all_clear");
  assert.equal(cleared.simulation,true);
  const uncertain = selectPresentation({...shared,previousUrgency:red.urgency,live:{state:"normal",attributes:{source_available:false}}});
  assert.equal(uncertain.phase,"shelter");
  const degraded = selectPresentation({...shared,previousUrgency:red.urgency,live:{state:"warning",attributes:{source_available:false}}});
  assert.equal(degraded.phase,"shelter");
});

test("strict display-sharing opt-in, expiration, and optional provider", () => {
  const live = {state:"normal",attributes:{source_available:true}};
  const base = {live,alertConfigured:true,now:2000};
  const simulate = attributes => selectPresentation({...base,simulation:{state:"warning",attributes}});
  assert.equal(simulate({test:true,show_on_kiosk:true,expires_at:9}).phase,"warning");
  assert.equal(simulate({test:true,show_on_kiosk:false,expires_at:9}).phase,"normal");
  assert.equal(simulate({test:true,show_on_kiosk:true,expires_at:2}).phase,"normal");
  assert.equal(simulate({show_on_kiosk:true,expires_at:9}).phase,"normal");
  assert.equal(selectPresentation({now:2000}).phase,"normal");
  assert.equal(selectPresentation({alertConfigured:true,now:2000}).phase,"unavailable");
});

test("integration defaults and explicit card overrides preserve profile isolation", () => {
  const defaults = {theme:"light",entities:{weather:"weather.example",simulation:"sensor.tests"},
    countdown:{lead_minutes:120,cycle_seconds:40}};
  const config = resolveDisplayConfig({profile:"spare",theme:"dark",entities:{weather:"weather.other"},
    countdown:{lead_minutes:90}},defaults);
  assert.equal(config.profile,"spare");
  assert.equal(config.theme,"dark");
  assert.equal(config.entities.weather,"weather.other");
  assert.equal(config.entities.simulation,"sensor.tests");
  assert.equal(config.countdown.lead_minutes,90);
  const live = {state:"normal",attributes:{source_available:true}};
  const simulation = {state:"warning",attributes:{test:true,show_on_kiosk:true,target_profile:"spare",expires_at:60}};
  const base = {live,alertConfigured:true,simulation,now:2000};
  assert.equal(selectPresentation({...base,profile:"default"}).phase,"normal");
  assert.equal(selectPresentation({...base,profile:"spare"}).phase,"warning");
});

test("profile layouts and target defaults preserve per-card overrides",()=>{
  const defaults={profiles:["default","spare"],theme:"light",language:"en",
    layouts:{spare:{theme:"dark",language:"he",font_scale:120,show_weather:false,widgets:[{type:"notice",text:"Example"}]}},
    targets:{echo:{profile:"spare"}}};
  const resolved=resolveDisplayConfig({target:"echo"},defaults);
  assert.equal(resolved.profile,"spare");
  assert.equal(resolved.font_scale,120);
  assert.equal(resolved.show_weather,false);
  assert.equal(resolved.theme,"dark");
  assert.equal(resolved.widgets[0].type,"notice");
  assert.equal(resolveDisplayConfig({profile:"default"},defaults).widgets[0].type,"times");
  assert.deepEqual(resolveDisplayConfig({target:"echo",theme:"light",widgets:[]},defaults).widgets,[]);
  assert.equal(planStatus("armed"),"Automation Active");
  assert.equal(planStatus("off"),"Not Activated");
  assert.equal(planStatus("unavailable"),"Plan unavailable");
  assert.equal(safeImageUrl("/api/image_proxy/image.example","https://example.invalid/dashboard"),"https://example.invalid/api/image_proxy/image.example");
  assert.equal(safeImageUrl("https://different.invalid/image","https://example.invalid/dashboard"),null);
  assert.equal(safeImageUrl("javascript:alert(1)","https://example.invalid/dashboard"),null);
});

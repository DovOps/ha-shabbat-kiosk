import test from "node:test";
import assert from "node:assert/strict";
import {publishedTimes} from "../custom_components/shabbat_kiosk/www/kiosk-core.mjs";

const candle = Date.parse("2027-12-31T16:20:00+02:00");
const end = Date.parse("2028-01-01T17:30:00+02:00");
const source = {date:"2028-01-01",candle_lighting:"16:10",havdalah:"17:40"};
const select = patch => publishedTimes(candle,end,{...source,...patch},"Europe/Athens",candle-60000);
test("Published pair takes precedence across New Year in the target timezone",()=>{
  assert.deepEqual(select({}),{status:"published",candle:candle-600000,end:end+600000});
  assert.equal(select({date:"2027-12-25"}).status,"wrong_week");
});
test("A partial, ambiguous, expired or unavailable source never mixes providers",()=>{
  for (const patch of [{fetch_failed:true},{unavailable:true},{date:"2027-02-29"},{havdalah:"25:00"},
    {candle_lighting:"4:10"},{havdalah:null},{date:"2028-01-08"}]) {
    const times=select(patch);
    assert.equal(times.candle,candle);
    assert.equal(times.end,end);
  }
  for (const [start,finish,zone,now] of [[null,end,"UTC",0],[candle,end,"UTC",end],
    [candle,end,"Bad/Zone",0],[candle-86400000,end,"Europe/Athens",0]]) {
    assert.equal(publishedTimes(start,finish,source,zone,now).status,"unavailable");
  }
});
test("DST gap and repeated local hour are rejected",()=>{
  for (const [date,clock,zone] of [["2026-03-27","02:30","Asia/Jerusalem"],["2021-10-29","00:30","Asia/Amman"]]) {
    const endDate = new Date(Date.parse(date)+86400000).toISOString().slice(0,10);
    const result = publishedTimes(Date.parse(date+"T"+clock+":00+02:00"),Date.parse(endDate+"T17:00:00+02:00"),
      {date:endDate,candle_lighting:clock,havdalah:"17:00"},zone,0);
    assert.equal(result.status,"unavailable");
  }
});
test("KSYM wall times apply only in the source timezone",()=>{
  const data={...source,source_timezone:"Asia/Jerusalem"};
  assert.equal(select(data).status,"unavailable");
  assert.equal(publishedTimes(candle,end,data,"Asia/Jerusalem",candle-60000).status,"published");
});

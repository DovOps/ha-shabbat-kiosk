import assert from "node:assert/strict";
import test from "node:test";
import {DEFAULT_NIGHT_DIM, validNightDim, nightBrightness, resolveDisplayConfig}
  from "../custom_components/shabbat_kiosk/www/kiosk-core.mjs";

const night={...DEFAULT_NIGHT_DIM,enabled:true};
const at=(value,config=night,zone="America/New_York",phase="normal",clear=true)=>
  nightBrightness(config,Date.parse(value),zone,phase,clear);

test("Local start inclusive, end exclusive, winter and summer, independent of client timezone",()=>{
  for(const [date,offset] of [["2027-01-01","-05:00"],["2027-07-15","-04:00"]]){
    for (const [clock,expected] of [["21:59:59",100],["22:00:00",45],["00:00:00",45],["06:59:59",45],["07:00:00",100]]) {
      assert.equal(at(date+"T"+clock+offset),expected);
    }
  }
  const daytime={...night,start:"13:00",end:"14:15",percent:60};
  assert.equal(at("2027-01-01T18:00:00Z",daytime),60);
  assert.equal(at("2027-01-01T19:15:00Z",daytime),100);
  assert.equal(at("2027-01-01T18:00:00Z",daytime,"UTC"),100);
  for (const utc of ["05:30", "06:30"]) {
    assert.equal(at("2027-11-07T"+utc+":00Z",{...night,start:"01:15",end:"01:45"}),45);
  }
});

test("Disabled, invalid, active and unknown conditions retain normal appearance",()=>{
  const time="2027-01-01T23:00:00-05:00";
  for(const bad of [{enabled:false},{enabled:1},{percent:0},{percent:101},{percent:7.5},{percent:"60"},
      {start:"24:00"},{start:"1:00"},{end:"22:00"},{end:"07:60"},{end:null},{extra:1}]){
    assert.equal(at(time,{...night,...bad}),100);
  }
  for(const phase of ["warning","alert","shelter","all_clear","unavailable"])assert.equal(at(time,night,"UTC",phase),100);
  assert.equal(at(time,night,"America/New_York","normal",false),100);
  assert.equal(at(time,night,"Invalid/Example"),100);
  assert.equal(nightBrightness(null,Date.now(),"UTC","normal"),100);
  assert.equal(validNightDim(DEFAULT_NIGHT_DIM),true);
  assert.equal(nightBrightness(night,NaN,"UTC","normal"),100);
});

test("Profile and card overrides are independent and allow explicit opt-out",()=>{
  const base={night_dim:night,layouts:{a:{night_dim:DEFAULT_NIGHT_DIM}, b:{}}};
  assert.equal(resolveDisplayConfig({profile:"a"},base).night_dim.enabled,false);
  assert.equal(resolveDisplayConfig({profile:"b"},base).night_dim.percent,45);
  const specific={...night,percent:25};
  assert.equal(resolveDisplayConfig({profile:"a",night_dim:specific},base).night_dim.percent,25);
  assert.equal(resolveDisplayConfig().night_dim,undefined);
  assert.equal(base.night_dim.enabled,true);
});

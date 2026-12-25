import assert from "node:assert/strict";
import test from "node:test";
import {compileValue,findFloorplan,visualRules,UnsupportedPlan} from "../custom_components/shabbat_kiosk/www/floorplan-rules.mjs";

test("bounded expressions read state and scalar attributes only",()=>{
  const temperature=compileValue('${entity.state === "unavailable" || entity.state === "unknown" || entity.attributes.current_temperature == null ? "—" : entity.attributes.current_temperature + "°"}');
  assert.equal(temperature({state:"cool",attributes:{current_temperature:0}}),"0°");
  assert.equal(temperature({state:"heat",attributes:{current_temperature:21.5}}),"21.5°");
  assert.equal(temperature({state:"unknown",attributes:{current_temperature:24}}),"—");
  assert.equal(temperature({state:"heat"}),"—");
  assert.equal(compileValue('${typeof entity.attributes.missing}')({}),"undefined");
  assert.equal(compileValue('${entity.state == 0}')({state:"0"}),true);
  assert.equal(compileValue('${entity.state === 0}')({state:"0"}),false);
  assert.equal(compileValue('${entity.state != 0}')({state:"0"}),false);
  assert.equal(compileValue('${entity.state !== 0}')({state:"0"}),true);
  const zone=compileValue('${entity.state === "on" ? "active" : entity.state === "off" ? "clear" : "unknown"}');
  assert.deepEqual(["on","off","unavailable"].map(state=>zone({state})),["active","clear","unknown"]);
  for(const input of ['${hass.callService("light","turn_on")}','${entity.state.toString()}',
    '${window.location}', '${entity.attributes.data[0]}','${entity.state; true}', '${entity.state ? "x"}',
    '${entity.state} extra', '${entity.attributes.a.b}',"z".repeat(513)]){
    assert.throws(()=>compileValue(input),UnsupportedPlan);
  }
});

test("nested view selection counts floorplans only",()=>{
  const plan=id=>({type:"custom:floorplan-card",config:{id}});
  const dashboard={views:[{cards:[plan(1)]},{path:"example",sections:[
    {cards:[{type:"grid",cards:[{type:"markdown"},plan(2),{type:"conditional",card:plan(3)}]}]}]}]};
  assert.equal(findFloorplan(dashboard,{view:"example",card_number:2}).id,3);
  assert.equal(findFloorplan(dashboard,{}).id,1);
  assert.throws(()=>findFloorplan(dashboard,{view:"other"}));
});

test("visual actions are projected without retaining service or gesture handlers",()=>{
  const tap_action={action:"call-service",service:"light.toggle"};
  const state_action={action:"call-service",service:"floorplan.class_set",service_data:{class:"${entity.state}"}};
  const rule={entity:"light.example",element:"example",state_action,tap_action};
  const {count,bindings}=visualRules([{tap_action},rule]);
  assert.equal(count,1);
  assert.deepEqual(Object.keys(bindings[0]),["entity","id","field","read"]);
  assert.equal(bindings[0].read({state:"on"}),"on");
  assert.throws(()=>visualRules([{...rule,state_action:tap_action}]),UnsupportedPlan);
  assert.throws(()=>visualRules([{...rule,state_action:{...state_action,service:"floorplan.execute"}}]),UnsupportedPlan);
  assert.throws(()=>visualRules(Array(1001).fill(rule)),UnsupportedPlan);
});

test("numeric positions distinguish motion, unknowns, endpoints and partial opening",()=>{
  const position=compileValue('${entity.state === "unavailable" ? "offline" : entity.state === "opening" || entity.state === "closing" ? entity.state : typeof entity.attributes.current_position === "number" && entity.attributes.current_position >= 0 && entity.attributes.current_position <= 100 ? (entity.attributes.current_position === 0 ? "shut" : entity.attributes.current_position === 100 ? "open" : entity.attributes.current_position + "%") : "unknown"}');
  for (const [state,current_position,expected] of [
    ["open",0,"shut"],["closed",100,"open"],["open",43,"43%"],["open","10","unknown"],
    ["open",-1,"unknown"],["closed",105,"unknown"],["unavailable",45,"offline"],
    ["opening",0,"opening"],["closing",100,"closing"],
  ])assert.equal(position({state,attributes:{current_position}}),expected);
});

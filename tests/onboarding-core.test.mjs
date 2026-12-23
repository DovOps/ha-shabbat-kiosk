import test from "node:test";
import assert from "node:assert/strict";
import {dashboardPlan,provisionDashboard,KIOSK_RESOURCE} from "../custom_components/shabbat_kiosk/www/dashboard-setup.mjs";

test("dashboard creation plan gives distinct profile and target URLs",()=>{
  const plan=dashboardPlan({title:"Example",urlPath:"example-display",profiles:["A","a","a_b"],
    targets:{echo:{profile:"A",label:"Echo"},invalid:{profile:"missing"}},settingsEntity:"sensor.example_settings"});
  assert.deepEqual(plan.config.views.map(view=>view.path),["profile-a","profile-a-2","profile-a-b","target-echo"]);
  assert.equal(plan.config.views[3].cards[0].settings_entity,"sensor.example_settings");
  assert.equal(plan.config.views[3].cards[0].target,"echo");
  assert.throws(()=>dashboardPlan({title:"Example",urlPath:"existing",profiles:["default"]}));
});

test("provisioning refuses collisions and YAML resource fallback without writes",async()=>{
  const plan=dashboardPlan({title:"Example",urlPath:"example-display",profiles:["default"]});
  const calls=[];
  const collision=await provisionDashboard(async msg=>{calls.push(msg);return [{id:"other",url_path:"example-display"}];},plan);
  assert.equal(collision.status,"conflict");
  assert.deepEqual(calls.map(call=>call.type),["lovelace/dashboards/list"]);
  calls.length=0;
  const manual=await provisionDashboard(async msg=>{
    calls.push(msg);
    return msg.type==="lovelace/info"?{resource_mode:"yaml"}:[];
  },plan);
  assert.equal(manual.status,"manual");
  assert(!calls.some(call=>call.type.includes("create")));
});
test("pending dashboard can be completed only with matching new ID and empty config",async()=>{
  const plan=dashboardPlan({title:"Example",urlPath:"example-display",profiles:["default"]});
  let dashboard=null,stored=null,fail=true,creates=0;
  const ws=async msg=>{
    switch(msg.type){
      case "lovelace/dashboards/list":return dashboard?[dashboard]:[];
      case "lovelace/info":return {resource_mode:"storage"};
      case "lovelace/resources":return [{url:KIOSK_RESOURCE,type:"module"}];
      case "lovelace/dashboards/create":creates++;return dashboard={id:"created",url_path:msg.url_path};
      case "lovelace/config":if(!stored)throw {code:"config_not_found"};return stored;
      case "lovelace/config/save":if(fail)throw new Error("Fictional interrupted save");stored=msg.config;return;
      default:throw new Error(msg.type);
    }
  };
  const result=await provisionDashboard(ws,plan);
  assert.equal(result.status,"pending");
  assert.equal(result.pending.id,"created");
  fail=false;
  assert.equal((await provisionDashboard(ws,plan,result.pending)).status,"created");
  assert.equal(creates,1);
  stored={views:[{title:"Someone else's edited dashboard"}]};
  assert.equal((await provisionDashboard(ws,plan,result.pending)).status,"conflict");
  assert.equal(stored.views[0].title,"Someone else's edited dashboard");
});

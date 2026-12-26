/** Optional browser smoke test. Use playwright-core and a locally installed browser. */
import assert from "node:assert/strict";
import {verifyFullscreenRecovery} from "./fullscreen-recovery.mjs";
import {createServer} from "node:http";
import {readFile, mkdir} from "node:fs/promises";
import {extname,resolve,sep} from "node:path";
import {fileURLToPath} from "node:url";

const {chromium} = await import(process.env.PLAYWRIGHT_MODULE || "playwright-core");
const root = fileURLToPath(new URL("../", import.meta.url));
const types = {".html":"text/html;charset=utf-8",".js":"text/javascript",".mjs":"text/javascript"};
const server = createServer(async (request,response) => {
  const path = resolve(root, "." + new URL(request.url, "http://127.0.0.1").pathname);
  if(!path.startsWith(root.endsWith(sep)?root:root+sep)) {response.writeHead(403).end();return;}
  try {
    const content=await readFile(path);
    response.writeHead(200,{"Content-Type":types[extname(path)]||"application/octet-stream"}).end(content);
  } catch {response.writeHead(404).end();}
});

await new Promise(resolve=>server.listen(0,"127.0.0.1",resolve));
const browser = await chromium.launch({headless:true,...(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{})});
try {
  const page=await browser.newPage({viewport:{width:1280,height:800}});
  const errors=[];
  page.on("pageerror",error=>errors.push(error.message));
  await page.goto("http://127.0.0.1:"+server.address().port+"/examples/preview.html");
  const card=page.locator("shabbat-kiosk-display");
  await card.locator("#clock").waitFor({state:"visible"});
  assert.equal(await card.locator("#clock").textContent(),"15:39:00");
  await page.getByRole("button",{name:"45 min before candle lighting"}).click();
  assert.equal(await card.locator("#countdownValue").textContent(),"45 min");
  assert(await card.locator("#countdown").isVisible());
  await page.getByRole("button",{name:"Warning",exact:true}).click();
  assert(await card.locator("#simLabel").isVisible());
  assert.equal(await card.locator("#header").getAttribute("data-phase"),"warning");
  assert.equal(await card.locator("#home strong").textContent(),"Warning");
  assert(await card.locator("#clock").isVisible());
  assert(!(await card.locator("#countdown").isVisible()));
  await card.locator("#themeToggle").click();
  assert.equal(await card.locator("ha-card").getAttribute("data-theme"),"dark");
  assert(await card.locator("#simLabel").isVisible());
  await page.getByRole("button",{name:"Shelter alert",exact:true}).click();
  assert.equal(await card.locator("#header").getAttribute("data-phase"),"shelter");
  await page.getByRole("button",{name:"All-clear",exact:true}).click();
  assert.equal(await card.locator("#header").getAttribute("data-phase"),"all_clear");
  await page.getByRole("button",{name:"Mock live alert",exact:true}).click();
  assert.equal(await card.locator("#header").getAttribute("data-phase"),"shelter");
  assert(!(await card.locator("#simLabel").isVisible()));
  await page.getByRole("button",{name:"Mock live normal",exact:true}).click();
  assert.equal(await card.locator("#header").getAttribute("data-phase"),"all_clear");
  await page.getByRole("button",{name:"Stop",exact:true}).click();
  assert(!(await card.locator("#banner").isVisible()));
  for(const state of ["on","unavailable"]){
    await page.locator("select#observance").selectOption(state);
    assert(!(await card.locator("#themeToggle").isEnabled()));
  }
  await page.locator("select#observance").selectOption("off");
  assert(await card.locator("#themeToggle").isEnabled());
  await page.locator("#language").selectOption("he");
  assert.equal(await card.locator("ha-card").getAttribute("dir"),"rtl");
  assert.equal(await card.locator("#title").textContent(),"מסך שבת");
  await page.locator("#language").selectOption("en");
  for(const [width,height] of [[1280,800],[960,540],[390,844]]){
    await page.setViewportSize({width,height});
    for(const theme of ["dark","light"]){
      if((await card.locator("ha-card").getAttribute("data-theme"))!==theme)await card.locator("#themeToggle").click();
      for(const kind of ["warning","shelter","all_clear","idle"]){
        await page.locator('[data-kind="'+kind+'"]').click();
        const bounds=await card.evaluate(el=>{
          const root=el.shadowRoot;
          const a=root.getElementById("header").getBoundingClientRect();
          const b=root.getElementById("clockArea").getBoundingClientRect();
          return {a:a.toJSON(),b:b.toJSON(),viewport:innerWidth};
        });
        assert(bounds.b.left>=bounds.a.left && bounds.b.right<=bounds.a.right,JSON.stringify({width,theme,kind,bounds}));
        assert(bounds.a.right<=bounds.viewport+1);
      }
    }
  }
  await page.evaluate(()=>{
    const manager=document.createElement("shabbat-kiosk-admin");
    manager.setConfig({});
    document.body.append(manager);
    const entity=(state,attributes={})=>({state,attributes});
    window.testCalls=[];
    window.testHass={
      user:{is_admin:true},language:"en",connected:true,
      callService:async (domain,service,data)=>window.testCalls.push({domain,service,data}),
      states:{
        "sensor.shabbat_kiosk_settings":entity("ready",{
          live_entity:"sensor.example_live",simulation_entity:"sensor.example_sim",
          display:{language:"en"},profiles:["default","spare"],amber_backoff_minutes:20,
          audio_targets:["media_player.example_test"],related_automations:["automation.example"],
        }),
        "sensor.example_live":entity("normal",{source_available:true,areas:["Example"]}),
        "sensor.example_sim":entity("idle"),
        "media_player.example_test":entity("idle",{friendly_name:"Test speaker"}),
      },
    };
    manager.hass=window.testHass;
    window.testManager=manager;
    window.scrollTo(0,document.body.scrollHeight);
  });
  await page.setViewportSize({width:1280,height:800});
  const manager=page.locator("shabbat-kiosk-admin");
  const button=kind=>manager.locator('[data-test="'+kind+'"]');
  const confirm=async (kind,answers)=>{
    let count=0;
    const handler=async dialog=>{const answer=answers[count++];await (answer?dialog.accept():dialog.dismiss());};
    page.on("dialog",handler);
    try{await button(kind).click();await page.waitForTimeout(100);}
    finally{page.off("dialog",handler);}
    assert.equal(count,answers.length);
  };
  await confirm("warning",[false]);
  assert.deepEqual(await page.evaluate(()=>window.testCalls),[]);
  await confirm("warning",[true]);
  assert.deepEqual((await page.evaluate(()=>window.testCalls)).at(-1).data,{kind:"warning",confirmed:true,duration_seconds:60});
  await manager.locator("#profile").selectOption("spare");
  await manager.locator("#audio").selectOption("media_player.example_test");
  await confirm("shelter",[true,false]);
  assert.equal((await page.evaluate(()=>window.testCalls)).length,1);
  await confirm("shelter",[true,true]);
  assert.deepEqual((await page.evaluate(()=>window.testCalls)).at(-1).data,{
    kind:"shelter",confirmed:true,duration_seconds:60,target_profile:"spare",
    audio_target:"media_player.example_test",confirm_audio:true,
  });
  await page.evaluate(()=>{
    window.testHass.states["sensor.example_live"]={state:"shelter",attributes:{source_available:true}};
    window.testManager.hass=window.testHass;
  });
  assert(await manager.locator("#profile").isDisabled());
  assert(await manager.locator("#audio").isDisabled());
  assert.equal(await manager.locator("#live").getAttribute("data-phase"),"shelter");
  await page.evaluate(()=>{
    window.testHass.user.is_admin=false;
    window.testHass.states["sensor.shabbat_kiosk_settings"].attributes.display.language="he";
    window.testManager.hass=window.testHass;
  });
  assert(await button("warning").isDisabled());
  assert.equal(await manager.locator("ha-card").getAttribute("dir"),"rtl");
  await manager.evaluate(el=>el.remove());
  await page.evaluate(()=>{
    const entity=(state,attributes={})=>({state,attributes});
    const settings={
      profiles:["default","spare"],language:"en",theme:"light",
      entities:{weather:"weather.example",issur_melacha:"binary_sensor.example_issur",alert_phase:"sensor.example_live",hebrew_date:"sensor.example_date"},
      layouts:{spare:{theme:"dark",language:"en",font_scale:120,show_weather:false,
        widgets:[{type:"notice",label:"Welcome",text:"Shabbat shalom",width:"half"},{type:"plan",entity:"sensor.example_plan",width:"half"}]}},
      targets:{echo:{label:"Example Echo",profile:"spare",type:"echo_show",url:"/dashboard-example/1",launch_script:"script.example_launch",scheduled:false}},
      target_health_entity:"sensor.example_health",
    };
    const displayManager=document.createElement("shabbat-kiosk-manager");
    displayManager.setConfig({});
    window.displayCalls=[];
    const hass={
      user:{is_admin:true},language:"en",connected:true,
      states:{"sensor.shabbat_kiosk_settings":entity("ready",{display:settings}),
        "sensor.example_health":entity("1",{targets:{echo:{online:false}}}),
        "binary_sensor.example_issur":entity("off"),"sensor.example_live":entity("normal",{source_available:true}),
        "sensor.example_plan":entity("armed"),"sensor.example_date":entity("Example Hebrew Date"),
        "script.example_launch":entity("off",{friendly_name:"Example launch"}),"weather.example":entity("sunny",{temperature:20,temperature_unit:"°C"})},
      callService:async(domain,service,data)=>{
        window.displayCalls.push({domain,service,data});
        if(service==="save_layout"){
          if(data.layout)settings.layouts[data.profile]=data.layout;
          else delete settings.layouts[data.profile];
          displayManager.hass=hass;
        }
        if(service==="save_target"){
          if(data.target)settings.targets[data.target_id]=data.target;
          else delete settings.targets[data.target_id];
          displayManager.hass=hass;
        }
      },
    };
    window.displayHass=hass;
    displayManager.hass=hass;
    document.body.append(displayManager);
    window.displayManager=displayManager;
    const target=document.createElement("shabbat-kiosk-display");
    target.setConfig({target:"echo"});
    target.hass=hass;
    document.body.append(target);
    target.id="managedTarget";
    window.targetDisplay=target;
    let fullscreen=null;
    Object.defineProperty(document,"fullscreenElement",{configurable:true,get:()=>fullscreen});
    HTMLElement.prototype.requestFullscreen=async function(){fullscreen=this;document.dispatchEvent(new Event("fullscreenchange"));};
    document.exitFullscreen=async()=>{fullscreen=null;document.dispatchEvent(new Event("fullscreenchange"));};
    const lock=new EventTarget();
    lock.released=false;
    lock.release=async()=>{lock.released=true;lock.dispatchEvent(new Event("release"));};
    Object.defineProperty(navigator,"wakeLock",{configurable:true,value:{request:async()=>{lock.released=false;return lock;}}});
  });
  const displayManager=page.locator("shabbat-kiosk-manager");
  const target=page.locator("#managedTarget");
  await displayManager.locator("#profile select").selectOption("spare");
  const preview=displayManager.locator("shabbat-kiosk-display");
  assert.equal(await preview.locator("ha-card").getAttribute("data-theme"),"dark");
  assert(await preview.locator('[data-widget="notice"]').isVisible());
  assert.equal(await target.locator('[data-widget="plan"] strong').textContent(),"Automation Active");
  assert(!(await target.locator("#weather").isVisible()));
  assert.equal(await target.locator('[data-widget="notice"]').getAttribute("data-width"),"half");
  await displayManager.getByRole("button",{name:"Move down",exact:true}).first().click();
  const reordered=await preview.locator("#widgetGrid > section").evaluateAll(nodes=>nodes.map(node=>node.dataset.widget));
  assert.deepEqual(reordered,["plan","notice"]);
  await displayManager.getByRole("button",{name:"Add widget",exact:true}).click();
  await displayManager.getByLabel("Notice text").last().fill("Example notice");
  assert.equal(await preview.locator('[data-widget="notice"] strong').last().textContent(),"Example notice");
  page.once("dialog",dialog=>dialog.accept());
  await displayManager.getByRole("button",{name:"Save layout",exact:true}).click();
  await page.waitForTimeout(100);
  assert((await page.evaluate(()=>window.displayCalls)).some(call=>call.service==="save_layout"&&call.data.profile==="spare"&&call.data.layout.widgets.length===3));
  await displayManager.locator("#targetSelector select").selectOption("echo");
  assert(await displayManager.getByRole("link",{name:"Open configured URL"}).isVisible());
  await displayManager.getByLabel("Confirm Echo launches").check();
  assert((await displayManager.locator("#scheduleHelp").textContent()).includes("10 seconds"));
  await displayManager.getByLabel("Schedule before candle lighting").check();
  assert.equal(await displayManager.getByLabel("Retry interval (seconds)").count(),0);
  await displayManager.getByLabel("Schedule before candle lighting").uncheck();
  await displayManager.getByLabel("Confirm Echo launches").uncheck();
  page.once("dialog",dialog=>dialog.dismiss());
  await displayManager.getByRole("button",{name:"Test launch",exact:true}).click();
  assert(!(await page.evaluate(()=>window.displayCalls)).some(call=>call.service==="target_action"));
  page.once("dialog",dialog=>dialog.accept());
  await displayManager.getByRole("button",{name:"Test launch",exact:true}).click();
  assert((await page.evaluate(()=>window.displayCalls)).some(call=>call.service==="target_action"&&call.data.target_id==="echo"));
  await displayManager.locator("#targetSelector select").selectOption("");
  await displayManager.getByLabel("Report Silk activation").check();
  assert.equal(await displayManager.getByLabel("Schedule before candle lighting").count(),0);
  await displayManager.getByLabel("Target ID",{exact:true}).fill("tablet");
  await displayManager.getByLabel("Display name",{exact:true}).fill("Example tablet");
  await displayManager.getByLabel("Launch method",{exact:true}).selectOption("fully_kiosk");
  await displayManager.getByLabel("Dashboard URL",{exact:true}).fill("https://example.invalid/dashboard-example/2");
  await displayManager.getByLabel("Fully Kiosk device ID",{exact:true}).fill("aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa");
  await displayManager.getByLabel("Schedule before candle lighting",{exact:true}).check();
  page.once("dialog",dialog=>dialog.accept());
  await displayManager.getByRole("button",{name:"Save target",exact:true}).click();
  assert((await page.evaluate(()=>window.displayCalls)).some(call=>call.service==="save_target"&&call.data.target.type==="fully_kiosk"&&call.data.target.scheduled));
  await target.scrollIntoViewIfNeeded();
  const receipts=await page.evaluate(()=>{
    const original=Date.now;
    let now=original();
    Date.now=()=>now;
    const target=window.targetDisplay,hass=window.displayHass;
    const cfg=hass.states["sensor.shabbat_kiosk_settings"].attributes.display.targets.echo;
    const messages=[];
    hass.callApi=async(method,path,body)=>messages.push({method,path,...body});
    history.replaceState(null,"","?kiosk&kiosk_launch=example_123");
    Object.defineProperty(document,"hasFocus",{configurable:true,value:()=>false});
    Object.assign(cfg,{type:"browser",silk_bridge:true});
    target.hass=hass;
    const nonSilk=messages.length;
    Object.defineProperty(navigator,"userAgent",{configurable:true,value:"Example Silk/123"});
    target.hass=hass;
    for(let i=1;i<=20;i++){now+=1000;target.sendHeartbeat();}
    const probes=messages.length;
    now+=19000;target.sendHeartbeat();
    const paused=messages.length;
    now+=1000;target.sendHeartbeat();
    Object.defineProperty(document,"hasFocus",{configurable:true,value:()=>true});
    window.dispatchEvent(new Event("focus"));
    window.receipts=messages;
    Date.now=original;
    return {nonSilk,probes,paused,messages};
  });
  assert.equal(receipts.nonSilk,0);
  assert.equal(receipts.probes,11);
  assert.equal(receipts.paused,11);
  assert.equal(receipts.messages.length,13);
  assert.deepEqual(receipts.messages[0],{method:"POST",path:"alexa_floorplan/activation",
    launch_id:"example_123",visible:true,focused:false,active:false});
  assert(receipts.messages.at(-1).focused);
  await target.locator("#activateDisplay").click();
  assert(await page.evaluate(()=>window.receipts.at(-1).active));
  // A previously activated page may recover a released screen lock even
  // when controls are gated. Report both loss and recovery without a tap.
  const recovery=await page.evaluate(async()=>{
    const target=window.targetDisplay,hass=window.displayHass;
    const observance=hass.states["binary_sensor.example_issur"];
    observance.state="on";
    target.hass=hass;
    const since=window.displayCalls.length;
    await target.wakeLock.release();
    target.tick();
    await Promise.resolve();
    const lost=!window.receipts.at(-1).active && target.wakeLock.released;
    target.lastWakeAttempt=Date.now()-30001;
    target.tick();
    await Promise.resolve();
    const regained=window.receipts.at(-1).active && !target.wakeLock.released;
    const disabled=target.el("activateDisplay").disabled;
    observance.state="off";
    target.hass=hass;
    return {lost,regained,disabled,actions:window.displayCalls.slice(since).map(call=>call.service)};
  });
  assert.deepEqual(recovery,{lost:true,regained:true,disabled:true,actions:["heartbeat","heartbeat"]});
  await verifyFullscreenRecovery(page,target);
  // On a Silk device without wake lock, verify the opt-in silent fallback
  // starts only with activation and releases its media on deactivation.
  await target.locator("#activateDisplay").click();
  const wakeLock=await page.evaluateHandle(()=>navigator.wakeLock);
  await page.evaluate(()=>Object.defineProperty(navigator,"wakeLock",{configurable:true,value:undefined}));
  await target.locator("#activateDisplay").click();
  await page.waitForFunction(()=>window.receipts.at(-1).active && window.targetDisplay.keepAlive?.readyState>=2);
  assert(await page.evaluate(async()=>{
    const f=window.displayRecovery,card=window.targetDisplay,audio=card.keepAlive;
    f.now=Date.now();
    Date.now=()=>f.now;
    try {
      await f.interrupt();
      f.focusPage(true);
      await f.tick(2000);
      return card.fullscreen && audio===card.keepAlive && !audio.paused;
    } finally { Date.now=f.clock; }
  }));
  const offline=await page.evaluate(async()=>{
    const target=window.targetDisplay,hass=window.displayHass;
    const audio=target.keepAlive,observance=hass.states["binary_sensor.example_issur"];
    const calls=window.displayCalls.length,reports=window.receipts.length;
    observance.state="on";
    target.hass={...hass,connected:false};
    target.tick();
    const quiet=window.displayCalls.length===calls && window.receipts.length===reports;
    const retained=target.keepAlive===audio && !audio.paused;
    target.hass=hass;
    await target.activateDisplay();
    const resumed=target.keepAlive===audio && window.receipts.length===reports+1 &&
      window.receipts.at(-1).active && target.el("activateDisplay").disabled;
    target.hass={...hass,connected:false};
    audio.pause();
    target.hass=hass;
    const interrupted=audio.paused && !window.receipts.at(-1).active;
    observance.state="off";
    target.hass=hass;
    return {quiet,retained,resumed,interrupted};
  });
  assert.deepEqual(offline,{quiet:true,retained:true,resumed:true,interrupted:true});
  await target.locator("#activateDisplay").click();
  assert(await page.evaluate(()=>!window.receipts.at(-1).active && !window.targetDisplay.keepAlive));
  await target.locator("#activateDisplay").click();
  await page.waitForFunction(()=>window.receipts.at(-1).active && window.targetDisplay.keepAlive?.readyState>=2);
  assert(await page.evaluate(()=>{
    const target=window.targetDisplay,hass=window.displayHass;
    const cfg=hass.states["sensor.shabbat_kiosk_settings"].attributes.display.targets.echo;
    const audio=target.keepAlive;
    cfg.silk_bridge=false;
    target.hass={...hass,connected:false};
    cfg.silk_bridge=true;
    target.hass=hass;
    return audio.paused && !target.keepAlive && !window.receipts.at(-1).active;
  }));
  await target.locator("#activateDisplay").click();
  await page.evaluate(lock=>Object.defineProperty(navigator,"wakeLock",{configurable:true,value:lock}),wakeLock);
  await target.locator("#activateDisplay").click();
  const native=await page.evaluate(()=>{
    const target=window.targetDisplay,hass=window.displayHass;
    const cfg=hass.states["sensor.shabbat_kiosk_settings"].attributes.display.targets.echo;
    Object.assign(cfg,{type:"echo_show",silk_bridge:false,echo_confirmation:true});
    const count=window.receipts.length;
    target.hass=hass;
    target.sendHeartbeat(true);
    return {extra:window.receipts.length-count,report:window.displayCalls.at(-1).data};
  });
  assert.equal(native.extra,0);
  assert.equal(native.report.launch_id,"example_123");
  assert(native.report.focused&&native.report.visible&&native.report.fullscreen&&native.report.wake_lock);
  assert((await page.evaluate(()=>window.displayCalls)).some(call=>call.service==="heartbeat"&&call.data.fullscreen&&call.data.wake_lock));
  await page.evaluate(()=>{
    window.displayHass.states["binary_sensor.example_issur"].state="on";
    window.targetDisplay.hass=window.displayHass;
    window.displayHass.states["sensor.example_live"]={state:"shelter",attributes:{source_available:true}};
    window.targetDisplay.hass=window.displayHass;
    window.displayManager.setConfig({language:"he"});
  });
  assert(await target.locator("#activateDisplay").isDisabled());
  assert(await target.locator("#themeToggle").isDisabled());
  assert.equal(await target.locator("#header").getAttribute("data-phase"),"shelter");
  assert.equal(await displayManager.locator("ha-card").first().getAttribute("dir"),"rtl");
  await page.setViewportSize({width:390,height:844});
  assert(await displayManager.getByRole("button",{name:"שמירת פריסה"}).isVisible());
  await page.evaluate(()=>{window.targetDisplay.remove();window.displayManager.remove();});
  assert.deepEqual(errors,[]);
  await page.evaluate(() => {
    const display=document.getElementById("kiosk");
    const hass=display._hass;
    const config=display.rawConfig;
    const source="sensor.fixture_timetable";
    const published={friendly_name:"Example",date:"2026-01-03",candle_lighting:"16:14",havdalah:"17:38"};
    const render=(attributes,language="en")=>{
      display.setConfig({...config,language,entities:{...config.entities,published_times:source}});
      display.hass={...hass,states:{...hass.states,[source]:{state:"ready",attributes}}};
      display.update(Date.parse("2026-01-02T15:39:00+02:00"));
      return display.el("timeSource").textContent;
    };
    if (!render(published).includes("Official times") || display.candleAt!==Date.parse("2026-01-02T16:14:00+02:00")
        || !display.el("endValue").textContent.includes("17:38")) throw Error("Published pair missing");
    const warning=render({...published,date:"2025-12-27"},"he");
    if (!warning.includes("השבוע שגוי") || !warning.includes("2026-01-03") || !warning.includes("2025-12-27")
        || display.candleAt!==Date.parse("2026-01-02T16:24:00+02:00")) throw Error("Wrong-week fallback missing");
    display.setConfig(config);
    display.hass=hass;
    if (!display.el("timeSource").hidden) throw Error("Source was not removed");
  });
  if(process.env.PREVIEW_SCREENSHOT_DIR){
    await mkdir(process.env.PREVIEW_SCREENSHOT_DIR,{recursive:true});
    await page.setViewportSize({width:1280,height:800});
    await page.getByRole("button",{name:"45 min before candle lighting"}).click();
    await page.screenshot({path:resolve(process.env.PREVIEW_SCREENSHOT_DIR,"foundation-light.png")});
    await card.locator("#themeToggle").click();
    await page.getByRole("button",{name:"Shelter alert",exact:true}).click();
    await page.screenshot({path:resolve(process.env.PREVIEW_SCREENSHOT_DIR,"foundation-dark-shelter.png")});
  }
  console.log("Browser fixture verified: countdown, all visual simulation states, live priority, themes, RTL, widget editor, target management, activation and heartbeats.");
}finally{
  await browser.close();
  await new Promise(resolve=>server.close(resolve));
}

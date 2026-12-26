/** Optional browser smoke test. Use playwright-core and a locally installed browser. */
import assert from "node:assert/strict";
import {createServer} from "node:http";
import {readFile} from "node:fs/promises";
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
  const page=await browser.newPage({viewport:{width:390,height:860},timezoneId:"America/Los_Angeles"});
  const errors=[];
  page.on("pageerror",error=>errors.push(error.message));
  page.on("dialog",dialog=>dialog.accept());
  await page.goto("http://127.0.0.1:"+server.address().port+"/examples/preview.html");
  await page.evaluate(()=>{
    document.body.replaceChildren();
    const display={language:"en",timezone:"Europe/Paris",profiles:["test"],layouts:{},targets:{},entities:{},
      night_dim:{enabled:true,percent:45,start:"22:00",end:"07:00"}};
    window.demo={user:{is_admin:true},language:"en",connected:true,states:{
      "sensor.shabbat_kiosk_settings":{state:"ready",attributes:{display}},
    },callService:async(domain,service,payload)=>window.saved={domain,service,payload}};
    window.screenCard=document.createElement("shabbat-kiosk-display");
    screenCard.now=()=>Date.parse("2027-01-01T21:00:00Z");
    screenCard.setConfig({profile:"test"});
    screenCard.hass=demo;
    document.body.append(screenCard);
  });
  const display=page.locator("shabbat-kiosk-display").first();
  const brightness=()=>display.locator("ha-card").evaluate(el=>getComputedStyle(el).filter);
  assert.equal(await brightness(),"brightness(0.45)");
  await page.evaluate(()=>{
    screenCard.setConfig({profile:"test",entities:{alert_phase:"sensor.warning",home_alert:"binary_sensor.example"}});
    demo.states["binary_sensor.example"]={state:"off"};
    screenCard.hass=demo;
  });
  assert.equal(await brightness(),"none");
  for(const [status,expected] of [["normal","brightness(0.45)"],["shelter","none"],["normal","brightness(0.45)"]]){
    await page.evaluate(status=>{
      demo.states["sensor.warning"]={state:status,attributes:{source_available:true}};
      screenCard.hass=demo;
    },status);
    assert.equal(await brightness(),expected);
  }
  await page.evaluate(()=>{demo.states["binary_sensor.example"].state="on";screenCard.hass=demo;});
  assert.equal(await brightness(),"none");
  await page.evaluate(()=>{demo.states["binary_sensor.example"].state="off";screenCard.hass=demo;demo.connected=false;screenCard.tick();});
  assert.equal(await brightness(),"none");
  await page.evaluate(()=>{demo.connected=true;screenCard.hass=demo;});
  assert.equal(await brightness(),"brightness(0.45)");
  await page.evaluate(()=>{screenCard.now=()=>Date.parse("2027-01-02T06:00:00Z");screenCard.tick()});
  assert.equal(await brightness(),"none");
  // Enter native Chromium fullscreen once, then let the card's own clock
  // cross both boundaries under the observance lock with no further clicks.
  await page.evaluate(()=>{
    demo.states["sensor.shabbat_kiosk_settings"].attributes.display.targets.example={profile:"test"};
    demo.states["binary_sensor.example_lock"]={state:"off"};
    screenCard.setConfig({target:"example",theme:"dark",entities:{issur_melacha:"binary_sensor.example_lock"}});
    screenCard.hass=demo;
  });
  await display.locator("#activateDisplay").click();
  await page.waitForFunction(()=>document.fullscreenElement===screenCard);
  for(const [utc,expected] of [["2027-01-02T21:00:00Z","brightness(0.45)"],["2027-01-03T06:00:00Z","none"]]){
    await page.evaluate(utc=>{
      demo.states["binary_sensor.example_lock"].state="on";
      screenCard.now=()=>Date.parse(utc);
      screenCard.tick();
    },utc);
    assert.equal(await brightness(),expected);
    assert.equal(await display.locator("ha-card").getAttribute("data-theme"),"dark");
    assert(await display.locator("#activateDisplay").isDisabled());
    assert(await page.evaluate(()=>document.fullscreenElement===screenCard));
  }
  await page.evaluate(()=>document.exitFullscreen());
  await page.evaluate(()=>screenCard.remove());
  for(const language of ["en","he","fr","es","ru","ar"]){
    await page.evaluate(lang=>{
      document.body.replaceChildren();
      window.mgr=document.createElement("shabbat-kiosk-manager");
      mgr.setConfig({language:lang});
      mgr.hass=demo;document.body.append(mgr);
      mgr.preview.now=()=>Date.parse("2027-01-01T21:45:00Z");
      mgr.preview.tick();
    },language);
    const manager=page.locator("shabbat-kiosk-manager");
    const picker=manager.locator("#dimMode");
    assert.equal(await manager.locator("ha-card").first().getAttribute("dir"),["he","ar"].includes(language)?"rtl":"ltr");
    assert.equal(await picker.inputValue(),"inherit");
    await picker.focus();await picker.press("ArrowDown");await picker.press("Enter");
    if(await picker.inputValue()!=="schedule")await picker.selectOption("schedule");
    assert(await picker.evaluate(el=>el.getRootNode().activeElement===el));
    const fields=manager.locator("#dimming input");
    assert.equal(await fields.count(),3);
    await fields.nth(0).fill("22:30");await fields.nth(1).fill("06:30");await fields.nth(2).fill("33");
    assert.equal(await brightness(),"brightness(0.33)");
    await page.evaluate(()=>{window.saved=null;});
    await fields.nth(1).fill("22:30");
    await page.evaluate(()=>mgr.saveLayout(false));
    assert.equal(await page.evaluate(()=>window.saved),null);
    await fields.nth(1).fill("06:30");
    await page.evaluate(()=>mgr.saveLayout(false));
    assert.deepEqual(await page.evaluate(()=>saved.payload.layout.night_dim),{enabled:true,start:"22:30",end:"06:30",percent:33});
    await picker.selectOption("off");
    assert.equal(await brightness(),"none");
    await picker.selectOption("inherit");
    assert.equal(await brightness(),"brightness(0.45)");
    assert.equal(await page.evaluate(()=>Object.hasOwn(mgr.draft,"night_dim")),false);
  }
  assert.deepEqual(errors,[]);
  console.log("Dimming schedule, alerts, offline state, manager, six languages and keyboard focus passed.");
} finally {
  await browser.close();
  server.close();
}

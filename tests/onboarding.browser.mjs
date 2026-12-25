/** Browser-only setup/backend mocks plus actual static Pages artifact. */
import assert from "node:assert/strict";
import {createServer} from "node:http";
import {readFile,mkdir} from "node:fs/promises";
import {resolve,extname,sep} from "node:path";
import {fileURLToPath} from "node:url";
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE||"playwright-core");
const root=fileURLToPath(new URL("../",import.meta.url));
const build=resolve(root,"dist/site");
const prefix="/ha-shabbat-kiosk/";
const server=createServer(async(request,response)=>{
  const url=new URL(request.url,"http://127.0.0.1").pathname;
  const base=url.startsWith(prefix)?build:root;
  const relative=url.startsWith(prefix)?url.slice(prefix.length):url.slice(1);
  const path=resolve(base,relative.endsWith("/")||!relative?relative+"index.html":relative);
  if(!path.startsWith(base.endsWith(sep)?base:base+sep)){response.writeHead(403).end();return;}
  try{const body=await readFile(path);response.writeHead(200,{"Content-Type":{".html":"text/html",".css":"text/css",".js":"text/javascript",".mjs":"text/javascript",".png":"image/png"}[extname(path)]||"application/octet-stream"}).end(body);}
  catch{response.writeHead(404).end();}
});
await new Promise(resolve=>server.listen(0,"127.0.0.1",resolve));
const origin="http://127.0.0.1:"+server.address().port;
const browser=await chromium.launch({headless:true,...(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{})});
try{
  const page=await browser.newPage({viewport:{width:1440,height:1000},acceptDownloads:true});
  const errors=[];page.on("pageerror",error=>errors.push(error.message));
  await page.goto(origin+prefix);
  assert.equal(await page.title(),"Shabbat Kiosk – Home Assistant");
  await page.locator(".hero-screen img").evaluate(img=>img.decode());
  assert.equal(await page.locator(".hero-screen img").evaluate(img=>img.naturalWidth),1178);
  assert((await page.locator(".version").textContent()).includes("0.7.0-dev.1"));
  assert((await page.getByRole("link",{name:"Add custom repository in HACS"}).getAttribute("href")).includes("owner=DovOps"));
  assert(await page.getByRole("heading",{name:"Configure each display."}).isVisible());
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  if(process.env.SITE_SCREENSHOT_DIR){
    await mkdir(process.env.SITE_SCREENSHOT_DIR,{recursive:true});
    await page.screenshot({path:resolve(process.env.SITE_SCREENSHOT_DIR,"microsite-desktop.png"),fullPage:true});
  }
  await page.setViewportSize({width:390,height:844});
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  if(process.env.SITE_SCREENSHOT_DIR)await page.screenshot({path:resolve(process.env.SITE_SCREENSHOT_DIR,"microsite-mobile.png"),fullPage:true});
  await page.getByRole("link",{name:"Try the preview"}).click();
  assert(page.url().endsWith("/ha-shabbat-kiosk/demo.html"));
  const demo=page.locator("#kiosk");
  await demo.locator(".blueprint-art").waitFor({state:"visible"});
  assert.equal(await demo.locator("ha-card").getAttribute("data-theme"),"dark");
  await page.getByRole("button",{name:"Light / dark"}).click();
  assert.equal(await demo.locator("ha-card").getAttribute("data-theme"),"light");
  await page.getByRole("button",{name:"Warning",exact:true}).click();
  assert(await demo.locator("#simLabel").isVisible());
  await page.getByRole("button",{name:"Candle countdown"}).click();
  assert(await demo.locator("#countdown").isVisible());
  await page.locator("#language").selectOption("ar");
  assert.equal(await demo.locator("ha-card").getAttribute("dir"),"rtl");

  await page.setViewportSize({width:1280,height:800});
  await page.goto(origin+"/examples/preview.html");
  await page.locator("shabbat-kiosk-display").waitFor();
  await page.evaluate(async()=>{
    await import("/custom_components/shabbat_kiosk/www/setup-panel.js");
    document.body.replaceChildren();
    const display={profiles:["default","spare"],language:"en",theme:"light",
      targets:{echo:{label:"Example Echo",profile:"spare",type:"echo_show",url:"/example/echo",scheduled:false}},layouts:{},entities:{}};
    const states={"sensor.shabbat_kiosk_settings":{state:"ready",attributes:{display,configuration_entry_id:"example"}}};
    const history=[],dashboards=[{id:"other",url_path:"existing-dashboard"}],resources=[{id:"other-resource",url:"/local/example.js",type:"module"}],
      configs={"existing-dashboard":{views:[{title:"Unrelated",cards:[]}]}};
    const backup={format:"shabbat-kiosk-configuration",version:1,settings:{profiles:"default\nspare"},layouts:{},targets:{echo:display.targets.echo}};
    window.mock={history,dashboards,resources,configs,mode:"storage",failSave:false,backup};
    const hass={user:{is_admin:true},connected:true,language:"en",states,
      callWS:async msg=>{
        history.push(msg);
        switch(msg.type){
          case "lovelace/dashboards/list":return dashboards;
          case "lovelace/info":return {resource_mode:window.mock.mode};
          case "lovelace/resources":return resources;
          case "lovelace/resources/create":{const item={id:"resource-"+resources.length,url:msg.url,type:msg.res_type};resources.push(item);return item;}
          case "lovelace/dashboards/create":{const item={id:"dashboard-"+dashboards.length,url_path:msg.url_path};dashboards.push(item);return item;}
          case "lovelace/config":if(!(msg.url_path in configs))throw {code:"config_not_found"};return configs[msg.url_path];
          case "lovelace/config/save":if(window.mock.failSave)throw new Error("Fictional save interrupted");configs[msg.url_path]=msg.config;return;
          case "shabbat_kiosk/configuration/export":return backup;
          case "shabbat_kiosk/configuration/validate":return {digest:msg.enable_schedules?"enabled-digest":"paused-digest",profiles:["default","spare"],layouts:0,targets:1,replaces_profiles:["default","spare"],replaces_layouts:0,replaces_targets:1,paused_schedules:msg.enable_schedules?0:1,enabled_schedules:msg.enable_schedules?1:0,flow_enabled:false,oref_enabled:true,missing_entities:["script.example_missing"],unavailable_entities:[],missing_devices:[]};
          case "shabbat_kiosk/configuration/import":return {status:"accepted"};
          default:throw new Error(msg.type);
        }
      },
    };
    window.setupHass=hass;const panel=document.createElement("shabbat-kiosk-setup-panel");panel.hass=hass;document.body.append(panel);window.setupPanel=panel;
  });
  const panel=page.locator("shabbat-kiosk-setup-panel");
  assert.equal(await panel.locator("#views li").count(),3);
  assert(await panel.getByText("/shabbat-kiosk-display/target-echo",{exact:true}).isVisible());
  page.once("dialog",dialog=>dialog.dismiss());
  await panel.getByRole("button",{name:"Create dashboard",exact:true}).click();
  assert.equal((await page.evaluate(()=>window.mock.history)).length,0);
  page.once("dialog",dialog=>dialog.accept());
  await panel.getByRole("button",{name:"Create dashboard",exact:true}).click();
  await panel.getByText("Dashboard created. Open a view below.",{exact:true}).waitFor();
  assert(await panel.getByRole("link",{name:"/shabbat-kiosk-display/target-echo"}).isVisible());
  const state=await page.evaluate(()=>window.mock);
  assert.equal(state.configs["shabbat-kiosk-display"].views[2].cards[0].target,"echo");
  assert.equal(state.resources.length,2);
  assert.deepEqual(state.configs["existing-dashboard"],{views:[{title:"Unrelated",cards:[]}]});
  await panel.getByLabel("Dashboard URL path",{exact:true}).fill("existing-dashboard");
  page.once("dialog",dialog=>dialog.accept());
  await panel.getByRole("button",{name:"Create dashboard",exact:true}).click();
  await panel.getByText("This dashboard path already exists. Choose a different path.").waitFor();
  await panel.getByLabel("Dashboard URL path",{exact:true}).fill("partial-display");
  await page.evaluate(()=>{window.mock.failSave=true;});
  page.once("dialog",dialog=>dialog.accept());
  await panel.getByRole("button",{name:"Create dashboard",exact:true}).click();
  await panel.getByText("Dashboard created but configuration was not saved. Retry to finish this same dashboard.").waitFor();
  await page.evaluate(()=>{window.mock.failSave=false;});
  page.once("dialog",dialog=>dialog.accept());
  await panel.getByRole("button",{name:"Finish dashboard setup",exact:true}).click();
  await panel.getByText("Dashboard created. Open a view below.",{exact:true}).waitFor();
  assert.equal((await page.evaluate(()=>window.mock.dashboards)).filter(item=>item.url_path==="partial-display").length,1);
  await page.evaluate(()=>{window.mock.mode="yaml";window.mock.resources.splice(1);});
  await panel.getByLabel("Dashboard URL path",{exact:true}).fill("yaml-display");
  page.once("dialog",dialog=>dialog.accept());
  await panel.getByRole("button",{name:"Create dashboard",exact:true}).click();
  await panel.getByText("Register the module manually or use YAML setup.",{exact:true}).waitFor();
  assert(!(await page.evaluate(()=>window.mock.dashboards)).some(item=>item.url_path==="yaml-display"));
  await panel.getByRole("button",{name:"Configuration backup",exact:true}).click();
  const downloadPromise=page.waitForEvent("download");
  await panel.getByRole("button",{name:"Download configuration"}).click();
  const download=await downloadPromise;
  assert(download.suggestedFilename().startsWith("shabbat-kiosk-configuration-"));
  const backup=await page.evaluate(()=>window.mock.backup);
  await panel.locator("#file").setInputFiles({name:"fictional.json",mimeType:"application/json",buffer:Buffer.from(JSON.stringify(backup))});
  await panel.getByRole("button",{name:"Review configuration"}).click();
  await panel.getByText("script.example_missing",{exact:true}).waitFor();
  assert(await panel.getByText("Paused schedules",{exact:true}).isVisible());
  page.once("dialog",dialog=>dialog.dismiss());
  await panel.getByRole("button",{name:"Import configuration"}).click();
  assert(!(await page.evaluate(()=>window.mock.history)).some(msg=>msg.type==="shabbat_kiosk/configuration/import"));
  await panel.getByLabel("Enable imported launch schedules").check();
  assert(await panel.getByRole("button",{name:"Import configuration"}).isDisabled());
  await panel.getByRole("button",{name:"Review configuration"}).click();
  await panel.getByText("script.example_missing",{exact:true}).waitFor();
  page.once("dialog",dialog=>dialog.accept());
  await panel.getByRole("button",{name:"Import configuration"}).click();
  await panel.getByText("Configuration saved. The integration will reload.").waitFor();
  assert((await page.evaluate(()=>window.mock.history)).some(msg=>msg.type==="shabbat_kiosk/configuration/import"&&msg.confirmed&&msg.enable_schedules&&msg.digest==="enabled-digest"));
  await page.evaluate(()=>{window.setupHass.states["sensor.shabbat_kiosk_settings"].attributes.display.language="ar";window.setupPanel.hass=window.setupHass;});
  assert.equal(await panel.locator("main").getAttribute("dir"),"rtl");
  assert(await panel.getByText("نسخ احتياطي للتكوين",{exact:true}).first().isVisible());
  await page.evaluate(()=>{window.setupHass.user.is_admin=false;window.setupPanel.hass=window.setupHass;});
  assert(await panel.locator("#tabs").isHidden());
  assert.deepEqual(errors,[]);
  console.log("Guided onboarding, partial recovery, backup review/import, RTL and Pages subpath demo verified.");
}finally{
  await browser.close();
  await new Promise(resolve=>server.close(resolve));
}

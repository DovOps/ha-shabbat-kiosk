/** Fictional dashboard, rules and devices. No external network. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE||"playwright-core");
const browser=await chromium.launch({headless:true,...(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{})});
try {
  const page=await browser.newPage({viewport:{width:1050,height:700},hasTouch:true});
  page.setDefaultTimeout(5000);
  const errors=[],unexpected=[];
  page.on("pageerror",e=>errors.push(e.message));
  await page.route("**/*",async route=>{
    const url=new URL(route.request().url());
    if(url.origin==="http://127.0.0.1"){
      if(url.pathname==="/")return route.fulfill({body:"<!doctype html><body></body>",contentType:"text/html"});
      if(/^\/[a-z-]+\.m?js$/.test(url.pathname))return route.fulfill({
        body:await readFile(new URL("../custom_components/shabbat_kiosk/www"+url.pathname,import.meta.url)),
        contentType:"text/javascript",
      });
      if(url.pathname==="/local/example.svg")return route.fulfill({
        body:'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 70"><rect width="40" height="40"/></svg>',
        contentType:"image/svg+xml",
      });
    }
    unexpected.push(url.protocol);return route.abort();
  });
  await page.goto("http://127.0.0.1/");
  await page.evaluate(async()=>{
    await import("/shabbat-kiosk-card.js");
    const rules=[],art=[],states={};
    const action=(element,cls)=>({action:"call-service",service:"floorplan.class_set",service_data:{element,class:cls}});
    const toggle={action:"call-service",service:"light.toggle"};
    rules.push({element:"lighting",tap_action:action("mode","lighting")});
    for(let i=0;i<128;i++){
      const entity="light.example_"+i;
      states[entity]={state:"off",attributes:{}};
      art.push('<rect id="pin'+i+'" x="'+(i%16)*10+'" y="'+Math.floor(i/16)*10+'" width="10" height="10"/>');
      rules.push({entity,element:"pin"+i,tap_action:toggle,hold_action:toggle,hover_action:toggle,
        state_action:action("pin"+i,'${entity.state === "on" ? "lit" : entity.state}')});
    }
    rules.push({entity:"climate.example",element:"value",state_action:[
      action("badge","${entity.state}"),{action:"call-service",service:"floorplan.text_set",service_data:{
        element:"value",text:'${entity.attributes.current_temperature == null ? "—" : entity.attributes.current_temperature + "°"}'}}]});
    states["climate.example"]={state:"heat",attributes:{current_temperature:20}};
    const svg='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 100"><g id="mode" class="overview"><g id="nav"/>'+
      art.join("")+'<g id="badge"><text id="value" y="97">...</text></g><g id="key"/></g></svg>';
    const css="rect{fill:#0000ff}.lit{fill:#ff0000}.lighting .lit{fill:#00ff00}";
    const source={image:{location:"data:image/svg+xml;base64,"+btoa(svg)},stylesheet:{location:"data:text/css;base64,"+btoa(css)},
      startup_action:toggle,defaults:{tap_action:toggle},rules};
    const view={path:"map",cards:[{type:"vertical-stack",cards:[
      {type:"custom:floorplan-card",config:source},{type:"iframe",url:"https://example.invalid"}]}]};
    const widget={type:"blueprint",source:"floorplan",dashboard:"example-plan",view:"map",card_number:1};
    const calls=[],reads=[];
    const hass={user:{id:"example",is_admin:true},language:"en",connected:true,states,
      callService:async(...args)=>calls.push(args),
      callWS:async request=>{
        reads.push(request.type);
        if(request.type==="lovelace/dashboards/list")return [{url_path:"example-plan",require_admin:true}];
        if(request.type!=="lovelace/config"||request.url_path!=="example-plan")throw Error("Unavailable");
        return structuredClone({views:[view]});
      }};
    const card=document.createElement("shabbat-kiosk-display");
    const show=(options={},locale="en")=>{
      card.setConfig({settings_entity:false,language:locale,theme:locale==="he"?"dark":"light",
        widgets:[{...widget,...options}],entities:{issur_melacha:"binary_sensor.example"}});
      card.hass=hass;
    };
    states["binary_sensor.example"]={state:"off"};
    document.body.append(card);
    show();
    Object.assign(window,{card,show,hass,calls,reads,source});
  });
  const plan=page.locator('[data-widget="blueprint"]'),image=plan.locator(".blueprint-art");
  const pixel=()=>image.evaluate(img=>{
    const canvas=document.createElement("canvas"),ctx=canvas.getContext("2d");
    ctx.drawImage(img,0,0);
    return [...ctx.getImageData(5,5,1,1).data];
  });
  await image.waitFor({state:"visible"});
  assert.deepEqual(await pixel(),[0,0,255,255]);
  assert.equal(await plan.locator("svg,iframe,floorplan-card,button,a").count(),0);
  assert(await plan.locator(".blueprint-map").evaluate(el=>el.inert));
  const box=await image.boundingBox();
  await page.mouse.click(box.x+10,box.y+10);
  await page.mouse.dblclick(box.x+10,box.y+10);
  await page.touchscreen.tap(box.x+10,box.y+10);
  await image.evaluate(img=>img.focus());
  await page.keyboard.press("Enter");
  const first=await image.getAttribute("src");
  await page.evaluate(()=>{
    hass.states["light.example_0"].state="on";
    hass.states["light.example_127"].state="on";
    hass.states["climate.example"].attributes.current_temperature=23;
    card.hass=hass;
  });
  await page.waitForFunction(before=>card.shadowRoot.querySelector(".blueprint-art")?.src!==before,first);
  assert.deepEqual(await pixel(),[255,0,0,255]);
  const frame=decodeURIComponent((await image.getAttribute("src")).split(",").slice(1).join(","));
  assert.match(frame,/23°/);
  assert.match(frame,/id="pin127"[^>]*class="lit"/);
  assert(!frame.includes('id="nav"')&&!frame.includes('id="key"'));
  assert.deepEqual(await page.evaluate(()=>reads),["lovelace/config"]);
  assert.deepEqual(await page.evaluate(()=>calls),[]);
  await page.evaluate(()=>show({layer:"lighting",view_box:"0 0 160 80"},"he"));
  await image.waitFor({state:"visible"});
  assert.deepEqual(await pixel(),[0,255,0,255]);
  assert.equal(await plan.locator(".blueprint-map").getAttribute("dir"),"ltr");
  assert.equal(await image.evaluate(img=>img.naturalHeight),80);
  await page.evaluate(()=>{hass.connected=false;card.hass=hass;});
  assert.equal(await image.count(),0);
  await page.evaluate(()=>{hass.connected=true;hass.user.is_admin=false;card.hass=hass;});
  await plan.getByText("תוכנית הבית אינה זמינה",{exact:true}).waitFor();
  assert.equal(await image.count(),0);
  assert.equal(await page.evaluate(()=>reads.at(-1)),"lovelace/dashboards/list");
  await page.evaluate(()=>{
    hass.user.is_admin=true;
    source.rules[1].state_action.service_data.class='${window.unexpected = true}';
    show({label:"Unsupported"});
  });
  await plan.getByText("Unsupported floorplan artwork or rule").waitFor();
  assert.equal(await image.count(),0);
  await page.evaluate(()=>{
    source.rules[1].state_action.service_data.class='${entity.state}';
    source.image.location="data:image/svg+xml;base64,"+btoa('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10" onload="window.unexpected=true"/>');
    show({label:"Unsafe"});
  });
  await plan.getByText("Unsupported floorplan artwork or rule").waitFor();
  assert.equal(await page.evaluate(()=>window.unexpected),undefined);
  await page.evaluate(()=>{
    source.image.location="/local/example.svg";source.rules=[];
    show({label:"Local"});
  });
  await image.waitFor({state:"visible"});
  assert.equal(await image.evaluate(img=>img.naturalWidth),100);
  await page.evaluate(()=>{
    // Expire just the source cache while keeping the same profile and view.
    source.image.location="data:image/svg+xml;base64,"+btoa('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 90"/>');
    card.widgetNodes[0].floorplan.refreshAt=0;
    card.hass=hass;
  });
  await page.waitForFunction(()=>card.shadowRoot.querySelector(".blueprint-art")?.naturalWidth===200);
  await page.evaluate(()=>{
    // A late response after a disconnect must never restore the old image.
    const read=hass.callWS;
    hass.callWS=message=>new Promise(resolve=>{window.finishRead=()=>resolve(read(message));});
    show({label:"Pending"});
    hass.connected=false;
    card.hass=hass;
    window.finishRead();
    hass.callWS=read;
  });
  assert.equal(await image.count(),0);
  await page.evaluate(()=>{
    hass.connected=true;
    card.remove();
    source.image.location="data:image/svg+xml;base64,"+btoa('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 60"><g id="mode"><rect id="lamp" width="90" height="50"/></g></svg>');
    source.rules=[
      {tap_action:{action:"call-service",service:"floorplan.class_set",service_data:{element:"mode",class:"lighting"}}},
      {element:"lamp",entity:"light.example_0",state_action:{action:"call-service",service:"floorplan.class_set",service_data:{class:"${entity.state}"}}}
    ];
    hass.states["sensor.shabbat_kiosk_settings"]={state:"ready",attributes:{display:{
      profiles:["default"],language:"en",theme:"light",entities:{},targets:{},layouts:{default:{widgets:[]}}}}};
    const manager=document.createElement("shabbat-kiosk-manager");
    manager.setConfig({});manager.hass=hass;document.body.append(manager);
  });
  const manager=page.locator("shabbat-kiosk-manager");
  await manager.getByRole("button",{name:"Add widget",exact:true}).click();
  await manager.getByLabel("Widget",{exact:true}).last().selectOption("blueprint");
  await manager.getByLabel("Data source").selectOption("floorplan");
  await manager.getByLabel("Dashboard path").fill("example-plan");
  await manager.getByLabel("View path").fill("map");
  await manager.getByText("Visual rules loaded · 1").waitFor();
  await manager.getByLabel("Fixed layer").selectOption("lighting");
  await manager.getByLabel("Crop (SVG viewBox, optional)").fill("0 0 90 50");
  await manager.getByText("Visual rules loaded · 1").waitFor();
  const edited=manager.locator(".blueprint-art");
  assert.equal(await edited.evaluate(img=>img.naturalWidth),90);
  assert.match(decodeURIComponent(await edited.getAttribute("src")),/id="mode" class="lighting"/);
  assert.deepEqual(await page.evaluate(()=>calls),[]);
  page.once("dialog",dialog=>dialog.accept());
  await manager.getByRole("button",{name:"Save layout",exact:true}).click();
  const saved=await page.evaluate(()=>calls.at(-1));
  assert.equal(saved[1],"save_layout");
  const widget=saved[2].layout.widgets.at(-1);
  assert.equal(widget.dashboard,"example-plan");
  assert.equal(widget.layer,"lighting");
  assert.equal(widget.view_box,"0 0 90 50");
  assert(!JSON.stringify(saved).includes("state_action"));
  assert.deepEqual(unexpected,[]);
  assert.deepEqual(errors,[]);
  console.log("Floorplan verified: 129 visual rules, decoded pixels, inert controls, roles, reload, unsupported content and editor.");
}finally{await browser.close();}

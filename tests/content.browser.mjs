/** Isolated browser fixture for content widgets and their manager. */
import assert from "node:assert/strict";
import {createServer} from "node:http";
import {readFile} from "node:fs/promises";
import {extname,resolve,sep} from "node:path";
import {fileURLToPath} from "node:url";
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE||"playwright-core");
const root=fileURLToPath(new URL("../",import.meta.url));
const server=createServer(async(request,response)=>{
  const path=resolve(root,"."+new URL(request.url,"http://127.0.0.1").pathname);
  if(!path.startsWith(root.endsWith(sep)?root:root+sep)){response.writeHead(403).end();return;}
  try{response.writeHead(200,{"Content-Type":{".html":"text/html",".js":"text/javascript",".mjs":"text/javascript",".png":"image/png"}[extname(path)]||"application/octet-stream"}).end(await readFile(path));}
  catch{response.writeHead(404).end();}
});
await new Promise(resolve=>server.listen(0,"127.0.0.1",resolve));
const browser=await chromium.launch({headless:true,...(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{})});
try{
  const page=await browser.newPage({viewport:{width:1280,height:800}});
  const errors=[];page.on("pageerror",error=>errors.push(error.message));
  const floorplan=await readFile(resolve(root,"examples/fixture-floorplan.png"));
  await page.route("**/local/example-*.png",route=>route.fulfill({status:200,contentType:"image/png",body:floorplan}));
  await page.route("**/local/missing-map.png",route=>route.fulfill({status:404,body:"not found"}));
  await page.goto("http://127.0.0.1:"+server.address().port+"/examples/preview.html");
  await page.locator("shabbat-kiosk-display").waitFor();
  await page.evaluate(()=>{
    document.body.replaceChildren();
    const now=Date.now(),today=new Date(now).toISOString().slice(0,10);
    const day=n=>new Date(now+n*86400000).toISOString().slice(0,10);
    const entity=(state,attributes={})=>({state,attributes});
    const manual={type:"synagogue",source:"manual",label:"Example manual schedule",
      manual_rows:day(-1)+" | 09:00 | Old service | תפילה ישנה\n"+today+" | 18:00 | Evening service | ערבית | Office du soir | Servicio nocturno | Вечерняя служба | صلاة المساء\n"+today+" | 08:30 | Morning service | שחרית | Office du matin | Servicio matutino | Утренняя служба | صلاة الصباح",
      published_date:today,days:7,max_rows:10,width:"half"};
    const map={type:"blueprint",source:"local",label:"Example blueprint",image_path:"/local/example-floorplan.png",width:"half",
      markers:[{entity:"light.example_light",mode:"both",label:"Example light",x:25,y:30,icon:"mdi:lightbulb"},
        {entity:"switch.example_switch",mode:"image",x:75,y:70,on_image:"/local/example-on.png",off_image:"/local/example-off.png",image_width:15}]};
    const display={profiles:["default","spare"],theme:"light",language:"en",timezone:"UTC",
      entities:{shabbat_flow:"sensor.example_flow",issur_melacha:"binary_sensor.example_issur",alert_phase:"sensor.example_live"},
      layouts:{spare:{widgets:[{type:"shabbat_flow",max_rows:5,width:"full"},manual,map,
        {type:"synagogue",source:"calendar",entity:"calendar.example_synagogue",label:"Example calendar",days:7,max_rows:10},
        {type:"synagogue",source:"entity",entity:"sensor.example_schedule",attribute:"rows",published_attribute:"published_at",label:"Example feed",stale_days:7}]}}};
    const future=new Date(now+3600000).toISOString();
    const flowAttributes={plan_status:"armed",observed_at:new Date(now).toISOString(),start:new Date(now-1000).toISOString(),
      end:new Date(now+86400000).toISOString(),next_change:{at:future,label:{en:"Example lamp",he:"מנורה לדוגמה"},action:"on"},
      timeline_available:true,timeline:[{at:future,label:{en:"Example lamp",he:"מנורה לדוגמה"},action:"on",conditional:true}]};
    window.contentCalls=[];window.contentReads=[];window.calendarError=false;
    const hass={user:{is_admin:true},connected:true,language:"en",config:{time_zone:"UTC"},
      states:{
        "sensor.shabbat_kiosk_settings":entity("ready",{display}),
        "sensor.example_flow":entity("active",flowAttributes), "binary_sensor.example_issur":entity("on"),
        "sensor.example_live":entity("normal",{source_available:true}),
        "light.example_light":entity("on",{friendly_name:"Example light"}), "switch.example_switch":entity("off",{friendly_name:"Example switch"}),
        "image.example_map":entity("2026-12-23T00:00:00Z",{entity_picture:"/local/example-floorplan.png"}),
        "calendar.example_synagogue":entity("off"), "sensor.example_schedule":entity("ready",{
          rows:[{date:today,time:"10:00",label_en:"Example service",label_he:"תפילה לדוגמה"}],published_at:day(-10),
        }),
      },
      callApi:async(method,path)=>{
        window.contentReads.push({method,path});
        if(window.calendarError)throw new Error("Fictional calendar unavailable");
        return [{summary:"Calendar prayer | תפילת לוח השנה",start:{dateTime:future}},
          {summary:"Community",start:{date:day(1)},end:{date:day(2)}}];
      },
      callService:async(domain,service,data)=>{
        window.contentCalls.push({domain,service,data});
        if(service==="save_layout"){display.layouts[data.profile]=data.layout;window.contentManager.hass=hass;}
      },
    };
    window.contentHass=hass;window.contentDay=today;window.contentFlow=flowAttributes;
    const view=document.createElement("shabbat-kiosk-display");
    view.id="contentView";view.setConfig({profile:"spare"});view.hass=hass;document.body.append(view);
    window.contentView=view;
    const editor=document.createElement("shabbat-kiosk-manager");editor.id="contentManager";
    editor.setConfig({});editor.hass=hass;document.body.append(editor);window.contentManager=editor;
  });
  const content=page.locator("#contentView");
  const flow=content.locator('[data-widget="shabbat_flow"]');
  const schedules=content.locator('[data-widget="synagogue"]');
  const blueprint=content.locator('[data-widget="blueprint"]');
  assert.equal(await flow.locator(".content-status").textContent(),"Automation Active");
  assert((await flow.locator(".flow-next").textContent()).includes("Example lamp"));
  assert.deepEqual(await schedules.nth(0).locator(".schedule-title").allTextContents(),["Morning service","Evening service"]);
  await schedules.nth(1).getByText("Calendar prayer",{exact:true}).waitFor({state:"visible"});
  assert((await page.evaluate(()=>window.contentReads)).every(call=>call.method==="GET"&&call.path.startsWith("calendars/calendar.example_synagogue?")));
  assert.equal(await schedules.nth(2).getAttribute("data-content-state"),"stale");
  assert(await schedules.nth(2).getByText("Outdated schedule").isVisible());
  await blueprint.locator(".blueprint-art").waitFor({state:"visible"});
  assert(await blueprint.locator(".blueprint-art").evaluate(img=>img.complete&&img.naturalWidth===560));
  const marker=blueprint.locator('[data-entity="light.example_light"]');
  assert.equal(await marker.getAttribute("data-tone"),"on");
  const overlay=blueprint.locator('[data-entity="switch.example_switch"]');
  assert((await overlay.locator("img").getAttribute("src")).endsWith("example-off.png"));
  await marker.scrollIntoViewIfNeeded();
  const bounds=await marker.boundingBox();
  await page.mouse.click(bounds.x+bounds.width/2,bounds.y+bounds.height/2);
  await page.mouse.dblclick(bounds.x+bounds.width/2,bounds.y+bounds.height/2);
  assert.deepEqual(await page.evaluate(()=>window.contentCalls),[]);
  assert(await content.locator("#themeToggle").isDisabled());
  await page.evaluate(()=>{
    window.contentHass.states["light.example_light"].state="off";
    window.contentHass.states["switch.example_switch"].state="on";
    window.contentHass.states["sensor.example_flow"].state="inactive";
    window.contentHass.states["sensor.example_flow"].attributes={...window.contentFlow,plan_status:"approved"};
    window.contentView.hass=window.contentHass;
  });
  assert.equal(await marker.getAttribute("data-tone"),"off");
  assert((await overlay.locator("img").getAttribute("src")).endsWith("example-on.png"));
  assert.equal(await flow.locator(".content-status").textContent(),"Not Activated");
  await page.evaluate(()=>{
    window.calendarError=true;
    for(const entry of window.contentView.calendarCache.values())entry.requestAt=0;
    window.contentHass.states["light.example_light"].state="unavailable";
    window.contentHass.states["sensor.example_flow"].state="unavailable";
    window.contentHass.states["sensor.example_live"].state="shelter";
    window.contentView.hass=window.contentHass;
  });
  await schedules.nth(1).getByText("Calendar data may be outdated").waitFor({state:"visible"});
  assert(await schedules.nth(1).getByText("Calendar prayer",{exact:true}).isVisible());
  assert.equal(await marker.getAttribute("data-tone"),"unavailable");
  assert.equal(await flow.locator(".content-status").textContent(),"Plan unavailable");
  assert.equal(await content.locator("#header").getAttribute("data-phase"),"shelter");
  await page.evaluate(()=>{
    window.contentView.setConfig({profile:"spare",language:"he",theme:"dark"});
    window.contentHass.states["sensor.example_flow"]={state:"active",attributes:window.contentFlow};
    window.contentView.hass=window.contentHass;
  });
  assert.equal(await content.locator("ha-card").getAttribute("dir"),"rtl");
  assert.equal(await content.locator("ha-card").getAttribute("data-theme"),"dark");
  assert(await schedules.nth(0).getByText("שחרית",{exact:true}).isVisible());
  assert(await flow.getByText("האוטומציה פעילה",{exact:true}).isVisible());
  assert.equal(await marker.evaluate(el=>el.style.left),"25%");
  await page.setViewportSize({width:390,height:844});
  await blueprint.locator(".blueprint-art").scrollIntoViewIfNeeded();
  const mapBounds=await blueprint.locator(".blueprint-map").boundingBox();
  assert(mapBounds.width<=390&&Math.abs(mapBounds.width/mapBounds.height-560/320)<0.05);
  await page.evaluate(()=>{
    const layout=window.contentHass.states["sensor.shabbat_kiosk_settings"].attributes.display.layouts.spare;
    layout.widgets[2]={...layout.widgets[2],source:"entity",entity:"image.example_map"};
    window.contentView.hass=window.contentHass;
  });
  await blueprint.locator(".blueprint-art").waitFor({state:"visible"});
  await page.evaluate(()=>{
    const layout=window.contentHass.states["sensor.shabbat_kiosk_settings"].attributes.display.layouts.spare;
    layout.widgets[2]={...layout.widgets[2],source:"local",image_path:"/local/missing-map.png"};
    window.contentView.hass=window.contentHass;
  });
  await blueprint.getByText("תוכנית הבית אינה זמינה",{exact:true}).waitFor({state:"visible"});
  await page.setViewportSize({width:1280,height:800});
  for(const [locale,title,direction,status,prayer] of [
    ["fr","Écran de Shabbat","ltr","Automatisation active","Office du matin"],
    ["es","Pantalla de Shabat","ltr","Automatización activa","Servicio matutino"],
    ["ru","Экран Шаббата","ltr","Автоматизация активна","Утренняя служба"],
    ["ar","شاشة السبت","rtl","الأتمتة نشطة","صلاة الصباح"],
  ]){
    await page.evaluate(locale=>window.contentView.setConfig({profile:"spare",language:locale,theme:"light"}),locale);
    assert.equal(await content.locator("#title").textContent(),title);
    assert.equal(await content.locator("ha-card").getAttribute("dir"),direction);
    assert.equal(await flow.locator(".content-status").textContent(),status);
    assert(await schedules.nth(0).getByText(prayer,{exact:true}).isVisible());
  }
  await page.evaluate(()=>{
    const settings=window.contentHass.states["sensor.shabbat_kiosk_settings"].attributes.display;
    settings.language="fr";
    window.contentManager.hass=window.contentHass;
    const admin=document.createElement("shabbat-kiosk-admin");admin.id="localeAdmin";
    admin.setConfig({language:"ar"});admin.hass=window.contentHass;document.body.append(admin);
  });
  assert(await page.locator("#contentManager").getByText("Écran de Shabbat · affichages").isVisible());
  assert.equal(await page.locator("#localeAdmin ha-card").getAttribute("dir"),"rtl");
  await page.evaluate(()=>{document.getElementById("localeAdmin").remove();window.contentHass.states["sensor.shabbat_kiosk_settings"].attributes.display.language="en";window.contentManager.hass=window.contentHass;});
  const editor=page.locator("#contentManager");
  const add=()=>editor.getByRole("button",{name:"Add widget",exact:true}).click();
  await add();
  await editor.getByLabel("Widget",{exact:true}).last().selectOption("shabbat_flow");
  await editor.getByLabel("Maximum visible rows",{exact:true}).last().fill("3");
  await editor.locator("#appearance select").nth(1).selectOption("es");
  await add();
  await editor.getByLabel("Widget",{exact:true}).last().selectOption("synagogue");
  const today=await page.evaluate(()=>window.contentDay);
  await editor.getByLabel("Publication date",{exact:true}).fill(today);
  await editor.getByLabel("Schedule rows (date | time | English | Hebrew | optional FR | ES | RU | AR)",{exact:true}).fill(today+" | 09:00 | Example prayer | תפילה");
  await add();
  await editor.getByLabel("Widget",{exact:true}).last().selectOption("blueprint");
  await editor.getByLabel("Local image path",{exact:true}).fill("/local/example-floorplan.png");
  await editor.getByRole("button",{name:"Add marker",exact:true}).click();
  await editor.getByLabel("Entity",{exact:true}).last().selectOption("light.example_light");
  await editor.getByLabel("Horizontal position (%)",{exact:true}).fill("35");
  await editor.getByLabel("Vertical position (%)",{exact:true}).fill("45");
  const draft=editor.locator("shabbat-kiosk-display");
  await draft.locator('[data-widget="blueprint"] .blueprint-art').waitFor({state:"visible"});
  assert.equal(await draft.locator('[data-entity="light.example_light"]').evaluate(el=>el.style.left),"35%");
  page.once("dialog",dialog=>dialog.accept());
  await editor.getByRole("button",{name:"Save layout",exact:true}).click();
  assert((await page.evaluate(()=>window.contentCalls)).some(call=>call.service==="save_layout"&&
    call.data.layout.language==="es"&&call.data.layout.widgets.some(widget=>widget.type==="blueprint"&&widget.markers[0].x===35)&&
    call.data.layout.widgets.some(widget=>widget.type==="synagogue")&&call.data.layout.widgets.some(widget=>widget.type==="shabbat_flow")));
  assert.deepEqual(errors,[]);
  console.log("Content fixture verified: Flow states, dates and stale calendar, image load/error and live inert markers, RTL and widget editor.");
}finally{
  await browser.close();
  await new Promise(resolve=>server.close(resolve));
}

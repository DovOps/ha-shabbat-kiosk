/** Optional browser smoke test. Use playwright-core and a locally installed browser. */
import assert from "node:assert/strict";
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
  assert.deepEqual(errors,[]);
  if(process.env.PREVIEW_SCREENSHOT_DIR){
    await mkdir(process.env.PREVIEW_SCREENSHOT_DIR,{recursive:true});
    await page.setViewportSize({width:1280,height:800});
    await page.getByRole("button",{name:"45 min before candle lighting"}).click();
    await page.screenshot({path:resolve(process.env.PREVIEW_SCREENSHOT_DIR,"foundation-light.png")});
    await card.locator("#themeToggle").click();
    await page.getByRole("button",{name:"Shelter alert",exact:true}).click();
    await page.screenshot({path:resolve(process.env.PREVIEW_SCREENSHOT_DIR,"foundation-dark-shelter.png")});
  }
  console.log("Browser fixture verified: 45-minute countdown, all visual simulation states, live priority, theme gate, Hebrew RTL, both themes at desktop, kiosk and mobile widths.");
}finally{
  await browser.close();
  await new Promise(resolve=>server.close(resolve));
}

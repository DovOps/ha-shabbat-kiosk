/** Capture only the website's fictional offline demo; no HA connection. */
import {createServer} from "node:http";
import {readFile,mkdir} from "node:fs/promises";
import {resolve,extname,sep} from "node:path";
import {fileURLToPath} from "node:url";
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE||"playwright-core");
const root=fileURLToPath(new URL("../",import.meta.url));
const build=resolve(root,"dist/site");
const server=createServer(async(request,response)=>{
  const path=resolve(build,"."+new URL(request.url,"http://127.0.0.1").pathname);
  if(!path.startsWith(build+sep)){response.writeHead(403).end();return;}
  try{const body=await readFile(path);response.writeHead(200,{"Content-Type":{".html":"text/html",".css":"text/css",".js":"text/javascript",".mjs":"text/javascript",".png":"image/png"}[extname(path)]||"application/octet-stream"}).end(body);}
  catch{response.writeHead(404).end();}
});
await new Promise(resolve=>server.listen(0,"127.0.0.1",resolve));
const browser=await chromium.launch({headless:true,...(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{})});
try{
  const page=await browser.newPage({viewport:{width:1248,height:1000},deviceScaleFactor:1});
  page.on("pageerror",error=>{throw error;});
  await page.goto("http://127.0.0.1:"+server.address().port+"/demo.html");
  const card=page.locator("#kiosk");
  await card.locator(".blueprint-art").waitFor({state:"visible"});
  await card.locator(".blueprint-art").evaluate(img=>img.decode());
  await page.evaluate(()=>document.fonts.ready);
  const destination=resolve(root,"site/assets");
  await mkdir(destination,{recursive:true});
  await card.screenshot({path:resolve(destination,"kiosk-dark.png"),animations:"disabled"});
  await page.locator("#theme").click();
  await card.screenshot({path:resolve(destination,"kiosk-light.png"),animations:"disabled"});
  await page.locator('[data-kind="warning"]').click();
  await card.locator("#simLabel").waitFor({state:"visible"});
  await card.screenshot({path:resolve(destination,"kiosk-warning.png"),animations:"disabled"});
  console.log("Captured fictional preview in both themes and labeled amber simulation.");
}finally{
  await browser.close();
  await new Promise(resolve=>server.close(resolve));
}

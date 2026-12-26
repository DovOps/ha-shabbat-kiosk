import assert from "node:assert/strict";

// The fictional managed target was activated with a click in the preview.
export async function verifyFullscreenRecovery(page,target) {
  const restore=target.locator("#restoreDisplay");
  await page.evaluate(()=>{
    const card=window.targetDisplay,hass=window.displayHass;
    const settings=hass.states["sensor.shabbat_kiosk_settings"].attributes.display;
    const original=card.requestFullscreen.bind(card);
    const fixture=window.displayRecovery={
      calls:[],first:window.displayCalls.length, mode:"accept", focus:true, visible:true,
      focusPage(on){
        this.focus=on;
        window.dispatchEvent(new Event(on?"focus":"blur"));
      },
      visibility(on){
        this.visible=on;
        document.dispatchEvent(new Event("visibilitychange"));
      },
      update(gate="off",phase="normal",language="en"){
        hass.states["binary_sensor.example_issur"].state=gate;
        hass.states["sensor.example_live"].state=phase;
        settings.layouts.spare.language=language;
        card.hass=hass;
      },
      async interrupt(){
        this.focusPage(false);
        await document.exitFullscreen();
      },
      async tick(ms){
        this.now+=ms;
        card.tick();await Promise.resolve();await Promise.resolve();
      },
    };
    fixture.clock=Date.now;
    fixture.now=Date.now();
    Date.now=()=>fixture.now;
    Object.defineProperty(document,"hasFocus",{configurable:true,value:()=>fixture.focus});
    Object.defineProperty(document,"visibilityState",{configurable:true,get:()=>fixture.visible?"visible":"hidden"});
    card.requestFullscreen=()=>{
      fixture.calls.push(fixture.mode);
      if(fixture.mode==="deny")return Promise.reject(new DOMException("Requires gesture","NotAllowedError"));
      if(fixture.mode==="pending")return new Promise(resolve=>{fixture.finish=()=>resolve(original());});
      return original();
    };
  });
  const result=await page.evaluate(async()=>{
    const f=window.displayRecovery,card=window.targetDisplay;
    f.update("on");
    await f.interrupt();
    await f.tick(8000);
    f.visibility(false);f.focusPage(true);await f.tick(8000);
    f.update("on","warning");f.visibility(true);await f.tick(8000);
    f.update("on","shelter");await f.tick(8000);
    f.update("unavailable");await f.tick(8000);
    const blocked=f.calls.length;
    f.update("on");await f.tick(0);await f.tick(1999);
    const early=f.calls.length;
    await f.tick(1);
    const accepted=card.fullscreen&&card.el("restoreDisplay").hidden;
    await f.interrupt();f.focusPage(true);await f.tick(8000);
    const count=f.calls.length;
    f.update();
    return {blocked,early,accepted,count};
  });
  assert.deepEqual(result,{blocked:0,early:0,accepted:true,count:1});
  assert.equal(await restore.innerText(),"Restore fullscreen");
  await restore.press("Enter");
  const denied=await page.evaluate(async()=>{
    const f=window.displayRecovery,card=window.targetDisplay;
    f.mode="deny";
    await f.interrupt();f.focusPage(true);await f.tick(0);await f.tick(3000);
    await f.tick(50000);f.focusPage(false);f.focusPage(true);await f.tick(10000);
    f.update("on");
    const locked=card.el("restoreDisplay").hidden && card.el("restoreDisplay").disabled;
    f.update("off","normal","he");
    f.mode="accept";
    return {attempts:f.calls.filter(x=>x==="deny").length,active:card.fullscreen,locked};
  });
  assert.deepEqual(denied,{attempts:1,active:false,locked:true});
  assert.equal(await restore.innerText(),"חזרה למסך מלא");
  assert.equal(await target.locator("ha-card").getAttribute("dir"),"rtl");
  await restore.press("Space");
  const pending=await page.evaluate(async()=>{
    const f=window.displayRecovery,card=window.targetDisplay;
    f.update();
    f.mode="pending";
    await f.interrupt();f.focusPage(true);await f.tick(0);await f.tick(3000);await f.tick(60000);
    const inactive=!card.fullscreen && !window.receipts.at(-1).active;
    f.finish();await Promise.resolve();
    const back=card.fullscreen;
    f.mode="accept";
    return {count:f.calls.filter(x=>x==="pending").length,inactive,back};
  });
  assert.deepEqual(pending,{count:1,inactive:true,back:true});
  for(const kind of ["plain","escape","opt-out"]){
    const stayed=await page.evaluate(async kind=>{
      const f=window.displayRecovery,card=window.targetDisplay;
      const before=f.calls.length;
      if(kind==="opt-out")card.setConfig({target:"echo",fullscreen_recovery:false});
      if(kind==="escape")window.dispatchEvent(new KeyboardEvent("keydown",{key:"Escape"}));
      if(kind==="plain")await document.exitFullscreen();
      else {await f.interrupt();f.focusPage(true);}
      await f.tick(0);await f.tick(5000);
      return !card.fullscreen&&before===f.calls.length;
    },kind);
    assert(stayed,kind);
    await restore.click();
  }
  assert(await page.evaluate(()=>{
    const card=window.targetDisplay,f=window.displayRecovery;
    Date.now=f.clock;
    delete card.requestFullscreen;
    delete document.visibilityState;
    card.setConfig({target:"echo"});
    return card.fullscreen && window.displayCalls.slice(f.first).every(c=>c.service==="heartbeat");
  }));
}

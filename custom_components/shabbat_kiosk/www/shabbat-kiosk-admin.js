import {entityOf} from "./kiosk-core.mjs";
import {selectedLanguage, rtl, localizedWords} from "./localization.mjs";

const LABELS = {
  en:{
    title:"Shabbat Kiosk · Oref manager", settings:"Manage integration settings",
    unavailable:"Unavailable", disabled:"Optional Oref provider disabled",
    normal:"Normal · no unresolved local alert", warning:"Advance warning · HOME",
    shelter:"Shelter alert · HOME", alert:"Active alert · HOME",
    all_clear:"All-clear · HOME", idle:"No test running",
    areas:"HOME areas", provider:"Provider state", record:"Last provider record",
    sources:"Configured sources", broader:"All areas", storage:"Alert storage", healthy:"Available",
    backoff:"Amber backoff (minutes)", save:"Save",
    hold:"The current provider warning or loss of source keeps amber visible. Red requires verified newer local clearance.",
    simulator:"Alert simulator", label:"SIMULATION · NOT LIVE",
    explanation:"Confirmed tests use dedicated simulation state and events. Existing Oref entities and announcement automations stay independent.",
    duration:"Test duration (seconds)", share:"Display sharing", local:"Management preview only",
    audio:"Optional audio test target", silent:"Silent (default)",
    audioHelp:"Test speech is explicitly labeled and uses one selected target at its existing settings.",
    stop:"Stop simulation", previewOnly:"Management preview only", shared:"Shared profile",
    admin:"Administrator access is required.", manage:"Set up or configure Shabbat Kiosk in Devices & services.",
    related:"Configured alert automations", none:"None configured",
    success:"Request completed.", failed:"Request failed.",
    blocked:"A normal, available HOME source is required for shared display and audio.",
    confirmSave:n=>`Save amber backoff of ${n} minutes?`,
    confirmTest:(kind,target,n)=>`Run a simulated ${kind} on ${target} for ${n} seconds?`,
    confirmStop:"Stop the simulation?",
    confirmAudio:target=>`Speak a clearly labeled test message on ${target} now? People nearby may hear it.`,
  },
  he:{
    title:"מסך שבת · ניהול פיקוד העורף",settings:"הגדרות האינטגרציה",
    unavailable:"לא זמין",disabled:"חיבור פיקוד העורף כבוי",
    normal:"מצב רגיל · אין התרעה פתוחה",warning:"התרעה מקדימה · הבית",
    shelter:"התרעה · הבית",alert:"התרעה פעילה · הבית",
    all_clear:"סיום האירוע · הבית",idle:"אין הדמיה פעילה",
    areas:"אזורי הבית",provider:"מצב ספק ההתרעות",record:"עדכון אחרון מהספק",
    sources:"מקורות מוגדרים",broader:"כל האזורים",storage:"אחסון התרעות",healthy:"זמין",
    backoff:"משך התרעה מקדימה (דקות)",save:"שמירה",
    hold:"התרעה מקדימה פעילה או אובדן מקור משאירים את הצבע הכתום. התרעה אדומה דורשת הודעת סיום מקומית חדשה ומאומתת.",
    simulator:"הדמיית התרעות",label:"הדמיה בלבד · לא התרעה אמיתית",
    explanation:"בדיקות מאושרות משתמשות במצב ובאירועים ייעודיים להדמיה. ישויות פיקוד העורף ואוטומציות ההכרזה ממשיכות בנפרד.",
    duration:"משך בדיקה (שניות)",share:"שיתוף לתצוגה",local:"תצוגה מקדימה בלבד",
    audio:"יעד שמע אופציונלי לבדיקה",silent:"ללא שמע (ברירת מחדל)",
    audioHelp:"הודעת הבדיקה מזוהה בבירור ומופעלת ביעד אחד שנבחר עם הגדרותיו הקיימות.",
    stop:"עצירת הדמיה",previewOnly:"תצוגה מקדימה בלבד",shared:"פרופיל משותף",
    admin:"נדרשת הרשאת מנהל.",manage:"הגדר את מסך שבת במכשירים ושירותים.",
    related:"אוטומציות התרעה מוגדרות",none:"לא הוגדרו",
    success:"הבקשה הושלמה.",failed:"הבקשה נכשלה.",
    blocked:"נדרש מצב בית תקין וזמין לשיתוף תצוגה ולשמע.",
    confirmSave:n=>`לשמור משך התרעה מקדימה של ${n} דקות?`,
    confirmTest:(kind,target,n)=>`להפעיל הדמיית ${kind} ב-${target} למשך ${n} שניות?`,
    confirmStop:"לעצור את ההדמיה?",
    confirmAudio:target=>`להשמיע כעת הודעת בדיקה מסומנת ב-${target}? אנשים בסביבה עשויים לשמוע אותה.`,
  },
};

export class ShabbatKioskAdmin extends HTMLElement {
  setConfig(config) {
    this.config = config || {};
    if (this.shadowRoot) { this.render(); return; }
    this.attachShadow({mode:"open"});
    this.shadowRoot.innerHTML = `
      <style>
        :host{display:block;color:var(--primary-text-color,#233a49);font-family:system-ui,sans-serif}
        ha-card{padding:18px;display:grid;gap:15px}
        h2,h3,p{margin:0}h2{font-size:20px}h3{font-size:15px}
        .muted{font-size:13px;color:var(--secondary-text-color,#52666e);line-height:1.45}
        .status,.preview{display:grid;gap:6px;padding:13px;border:1px solid var(--divider-color,#dae4e4);border-radius:9px;background:var(--secondary-background-color,#f6f8f5)}
        .status strong,.preview strong{font-size:17px}
        [data-phase="warning"],[data-phase="unavailable"]{background:#f4b83f;color:#2b1c08}
        [data-phase="shelter"],[data-phase="alert"]{background:#b92532;color:#fff}
        [data-phase="all_clear"]{background:#cef0d9;color:#154b2a}
        .preview small{font-weight:800;letter-spacing:.035em}
        .row{display:grid;grid-template-columns:1fr auto;gap:8px;align-items:end}
        label{display:grid;gap:5px;font-size:13px;font-weight:600}
        input,select,button{font:inherit;color:var(--primary-text-color,#233a49);border:1px solid var(--divider-color,#ccd8d5);border-radius:6px;padding:10px;box-sizing:border-box;background:var(--card-background-color,#fff)}
        input,select{width:100%;min-width:0}
        button{font-weight:650;cursor:pointer;font-size:13px}
        button:focus-visible,input:focus-visible,select:focus-visible{outline:2px solid var(--primary-color,#206294);outline-offset:2px}
        button:disabled,select:disabled{opacity:.5;cursor:default}
        .actions{display:grid;grid-template-columns:1fr 1fr;gap:8px}
        button[data-test="warning"]{background:#f4b83f;color:#2b1c08}button[data-test="shelter"]{background:#b92532;color:white}
        button[data-test="all_clear"]{background:#cef0d9;color:#154b2a}
        a{color:var(--primary-color,#206294);font-size:13px}
        .rule{height:1px;background:var(--divider-color,#dae4e4)}
        ul{margin:0;padding-inline-start:18px;font-size:13px}
        #feedback{font-size:13px}#feedback:empty{display:none}[hidden]{display:none!important}
      </style>
      <ha-card>
        <h2 id="title"></h2>
        <a href="/config/integrations/integration/shabbat_kiosk" id="settingsLink"></a>
        <div class="status" id="live"><strong id="phase"></strong><span dir="auto" id="areas"></span><span id="provider"></span><span id="storage"></span><span id="broader"></span><span dir="auto" id="sources"></span><span dir="auto" id="record"></span><span dir="ltr" id="recordMeta"></span></div>
        <p id="message" class="muted" role="status"></p>
        <div class="row"><label><span id="backoffLabel"></span><input id="backoff" type="number" min="1" max="120" required></label><button id="save" type="button"></button></div>
        <p class="muted" id="hold"></p>
        <div class="rule"></div>
        <h3 id="simTitle"></h3><p class="muted" id="explanation"></p>
        <div class="preview" id="preview"><small id="testLabel"></small><strong id="testPhase"></strong><span id="delivery"></span></div>
        <label><span id="durationLabel"></span><input id="duration" type="number" min="10" max="300" value="60" required></label>
        <label><span id="shareLabel"></span><select id="profile"></select></label>
        <label><span id="audioLabel"></span><select id="audio"></select></label>
        <p id="audioHelp" class="muted"></p>
        <div class="actions">
          <button data-test="warning" type="button"></button><button data-test="shelter" type="button"></button>
          <button data-test="all_clear" type="button"></button><button data-test="stop" type="button"></button>
        </div>
        <p id="feedback" role="status"></p>
        <div class="rule"></div><h3 id="related"></h3><ul id="automations"></ul>
      </ha-card>`;
    this.el = id=>this.shadowRoot.getElementById(id);
    this.el("backoff").addEventListener("input",()=>{this.editingBackoff=true;});
    this.el("save").addEventListener("click",()=>this.saveBackoff());
    for (const button of this.shadowRoot.querySelectorAll("[data-test]")) {
      button.addEventListener("click",()=>this.runSimulation(button.dataset.test));
    }
    this.render();
  }

  set hass(hass) { this._hass=hass; this.render(); }
  getCardSize(){return 10;}
  get settings(){
    const entity = entityOf(this._hass,this.config?.settings_entity||"sensor.shabbat_kiosk_settings");
    return entity?.state==="ready" ? entity.attributes : null;
  }
  get language(){return selectedLanguage(this.config?.language,this.settings?.display?.language,this._hass?.language);}
  get words(){return localizedWords(LABELS,"admin",this.language);}
  get live(){return entityOf(this._hass,this.settings?.live_entity);}
  get simulation(){return entityOf(this._hass,this.settings?.simulation_entity);}
  get admin(){return this._hass?.user?.is_admin===true;}
  get normal(){return this.live?.state==="normal"&&this.live.attributes?.source_available===true;}

  setOptions(select, entries){
    const signature=JSON.stringify(entries);
    if(select.dataset.signature===signature)return;
    const previous=select.value;
    select.replaceChildren(...entries.map(([value,label])=>new Option(label,value)));
    if([...select.options].some(option=>option.value===previous))select.value=previous;
    select.dataset.signature=signature;
  }

  render(){
    if(!this.shadowRoot||!this.el)return;
    const settings=this.settings;
    const words=this.words;
    const live=this.live;
    const data=live?.attributes||{};
    const sim=this.simulation;
    const livePhase=live?.state||"unavailable";
    const simulationPhase=sim?.state||"idle";
    this.shadowRoot.querySelector("ha-card").dir=rtl(this.language)?"rtl":"ltr";
    this.shadowRoot.querySelector("ha-card").lang=this.language;
    for(const [id,key] of [
      ["title","title"],["settingsLink","settings"],["backoffLabel","backoff"],["save","save"],
      ["hold","hold"],["simTitle","simulator"],["explanation","explanation"],
      ["testLabel","label"],["durationLabel","duration"],["shareLabel","share"],
      ["audioLabel","audio"],["audioHelp","audioHelp"],["related","related"],
    ])this.el(id).textContent=words[key];
    this.el("live").dataset.phase=livePhase;
    this.el("phase").textContent=words[livePhase]||words.unavailable;
    this.el("areas").textContent=words.areas+" · "+((data.areas||[]).join(" · ")||"—");
    this.el("provider").textContent=words.provider+" · "+[data.provider_home_state,data.provider_area_state].filter(Boolean).join(" / ");
    const all=entityOf(this._hass,settings?.all_source);
    this.el("storage").textContent=words.storage+" · "+(data.storage_healthy===true?words.healthy:words.unavailable);
    this.el("broader").hidden=!settings?.all_source;
    this.el("broader").textContent=words.broader+" · "+(all?.state||words.unavailable);
    this.el("sources").textContent=words.sources+" · "+[
      settings?.home_source,...(settings?.area_sources||[]),...(settings?.event_sources||[]),settings?.all_source,
    ].filter(Boolean).join(" · ");
    this.el("record").textContent=data.last_record?.title||"—";
    this.el("recordMeta").textContent=[data.last_record?.date,data.last_record?.source].filter(Boolean).join(" · ");
    this.el("message").textContent=!this.admin?words.admin:!settings?words.manage:!this.normal?words.blocked:"";
    if(!this.editingBackoff)this.el("backoff").value=settings?.amber_backoff_minutes??20;
    const audioEntries=(settings?.audio_targets||[]).map(entity=>[
      entity,this._hass?.states?.[entity]?.attributes?.friendly_name||entity,
    ]);
    this.setOptions(this.el("audio"),[["",words.silent],...audioEntries]);
    this.setOptions(this.el("profile"),[["",words.local],...(settings?.profiles||[]).map(profile=>[profile,profile])]);
    this.el("preview").dataset.phase=simulationPhase;
    this.el("testPhase").textContent=words[simulationPhase]||words.idle;
    this.el("delivery").textContent=simulationPhase==="idle"?"":sim?.attributes?.show_on_kiosk
      ? words.shared+" · "+sim.attributes.target_profile:words.previewOnly;
    const disabled=!settings||!this.admin||this.busy;
    for(const id of ["save","backoff","duration"])this.el(id).disabled=Boolean(disabled);
    for(const id of ["profile","audio"])this.el(id).disabled=Boolean(disabled||!this.normal);
    if(!this.normal){
      this.el("profile").value="";
      this.el("audio").value="";
    }
    for(const button of this.shadowRoot.querySelectorAll("[data-test]")){
      const kind=button.dataset.test;
      button.textContent=words[kind];
      button.disabled=Boolean(disabled);
    }
    const automations=(settings?.related_automations||[]).map(id=>{
      const state=this._hass?.states?.[id];
      const item=document.createElement("li");
      item.textContent=(state?.attributes?.friendly_name||id)+" · "+(state?.state||words.unavailable);
      return item;
    });
    if(!automations.length){const item=document.createElement("li");item.textContent=words.none;automations.push(item);}
    this.el("automations").replaceChildren(...automations);
  }

  async service(name,data){
    if(!this.admin||!this.settings||this.busy)return;
    this.busy=true;this.render();
    try {
      await this._hass.callService("shabbat_kiosk",name,data);
      this.el("feedback").textContent=this.words.success;
    }catch(error){
      this.el("feedback").textContent=error.message||this.words.failed;
    }finally{
      this.busy=false;this.render();
    }
  }

  async saveBackoff(){
    const field=this.el("backoff");
    if(!field.reportValidity()||!this.admin)return;
    const minutes=Number(field.value);
    if(!window.confirm(this.words.confirmSave(minutes)))return;
    this.editingBackoff=false;
    await this.service("configure",{confirmed:true,amber_backoff_minutes:minutes});
  }

  async runSimulation(kind){
    if(!this.admin||!this.settings)return;
    if(kind==="stop"){
      if(window.confirm(this.words.confirmStop))await this.service("simulate",{kind,confirmed:true});
      return;
    }
    const duration=this.el("duration"), profile=this.el("profile"), audio=this.el("audio");
    if(!duration.reportValidity())return;
    const targetProfile=profile.value;
    const audioTarget=audio.value;
    if((targetProfile||audioTarget)&&!this.normal)return;
    const seconds=Number(duration.value);
    const where=targetProfile||this.words.local;
    if(!window.confirm(this.words.confirmTest(this.words[kind],where,seconds)))return;
    const data={kind,confirmed:true,duration_seconds:seconds};
    if(targetProfile)data.target_profile=targetProfile;
    if(audioTarget){
      if(!window.confirm(this.words.confirmAudio(audio.selectedOptions[0].textContent)))return;
      data.audio_target=audioTarget;
      data.confirm_audio=true;
    }
    profile.value="";audio.value="";
    await this.service("simulate",data);
  }
}

if(!customElements.get("shabbat-kiosk-admin"))customElements.define("shabbat-kiosk-admin",ShabbatKioskAdmin);
if(typeof window!=="undefined"){
  window.customCards=window.customCards||[];
  if(!window.customCards.some(card=>card.type==="shabbat-kiosk-admin")){
    window.customCards.push({type:"shabbat-kiosk-admin",name:"Shabbat Kiosk Alert Manager",description:"Administrator-only alert configuration and confirmed isolated simulations."});
  }
}

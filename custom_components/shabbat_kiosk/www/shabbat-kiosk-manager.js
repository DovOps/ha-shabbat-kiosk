import {DEFAULT_WIDGETS, DEFAULT_NIGHT_DIM, validNightDim, entityOf} from "./kiosk-core.mjs";
import {localDate} from "./content-widgets.mjs";
import {LANGUAGES, selectedLanguage, rtl, localizedWords} from "./localization.mjs";

const DIM_TEXT = {
  en:["Scheduled dimming","Use schedule","Off","Dim from","Return to normal at","Brightness (%)",
    "Uses the display clock. Local alert banners stay at normal brightness.",
    "Set two different times and a whole brightness percentage from 1 to 100."],
  he:["עמעום מתוזמן","לפי שעות","כבוי","עמעום משעה","חזרה לבהירות רגילה בשעה","בהירות (%)",
    "לפי שעון התצוגה. התראות מקומיות יוצגו בבהירות רגילה.",
    "יש לבחור שתי שעות שונות ואחוז בהירות שלם בין 1 ל־100."],
  fr:["Atténuation programmée","Selon un horaire","Désactivée","Réduire dès","Rétablir à","Luminosité (%)",
    "Selon l’heure de l’écran. Les alertes locales gardent la luminosité normale.",
    "Choisissez deux heures différentes et un pourcentage entier de 1 à 100."],
  es:["Atenuación programada","Usar horario","Desactivada","Atenuar desde","Restablecer a las","Brillo (%)",
    "Se usa el reloj de la pantalla. Las alertas locales mantienen el brillo normal.",
    "Elige dos horas distintas y un porcentaje entero entre 1 y 100."],
  ru:["Затемнение по расписанию","По расписанию","Выключено","Начало затемнения","Вернуть яркость в","Яркость (%)",
    "По часам экрана. Местные оповещения сохраняют обычную яркость.",
    "Укажите разное время начала и конца и целое число от 1 до 100."],
  ar:["تعتيم مجدول","حسب الجدول","إيقاف","بدء التعتيم","استعادة السطوع في","السطوع (%)",
    "حسب توقيت الشاشة. تظهر التنبيهات المحلية بالسطوع المعتاد.",
    "اختر وقتين مختلفين ونسبة سطوع صحيحة من 1 إلى 100."],
};
const LANG = {
  en:{
    floorplanSource:"Existing HA Floorplan",
    dashboardPath:"Dashboard path",
    viewPath:"View path (optional)",
    cardNumber:"Floorplan number in view",
    layer:"Fixed layer",
    defaultLayer:"Source default",
    hideControls:"Hide navigation, live button and legend",
    viewBox:"Crop (SVG viewBox, optional)",
    floorplanHelp:"Use the dashboard path without slashes. Number only the floorplan cards, starting at 1. The preview reads visual rules only. Crop with x, y, width and height separated by spaces.",
    title:"Shabbat Kiosk · displays", profile:"Display profile", layout:"Widgets and appearance",
    theme:"Default theme", language:"Language", inherit:"Use integration default", light:"Light", dark:"Dark",
    en:"English", he:"Hebrew", scale:"Font size (%)", weather:"Show outside weather",
    shabbat_flow:"Shabbat Flow",synagogue:"Synagogue schedule",blueprint:"House blueprint",
    maxRows:"Maximum visible rows",days:"Days to display",staleDays:"Publication becomes stale after (days)",
    source:"Data source",manual:"Manual rows",calendarSource:"Home Assistant calendar",entitySource:"Entity attribute",
    manualRows:"Schedule rows (date | time | English | Hebrew | optional FR | ES | RU | AR)",publishedDate:"Publication date",
    publishedAttribute:"Publication date attribute",flowHelp:"Enable the Shabbat Flow display summary in the integration options. Choose zero timeline rows to hide the timeline.",
    manualHelp:"Use YYYY-MM-DD and HH:MM (24-hour time). Leave time blank for all-day entries. One row per line; at least one language is required.",
    calendarHelp:"Calendar event titles may contain English | Hebrew | optional FR | ES | RU | AR. Calendar retrieval time is shown separately from publication.",
    entityHelp:"Select a structured list attribute with date, time, label_en and label_he fields, plus a publication date attribute.",
    local:"Local image file",imageSource:"HA image or camera",imagePath:"Local image path",
    marker:"State marker",addMarker:"Add marker",positionX:"Horizontal position (%)",positionY:"Vertical position (%)",
    markerMode:"Marker style",icon:"Icon",labelMode:"State label",both:"Icon and label",stateImage:"On/off image overlay",
    iconName:"MDI icon (optional)",onImage:"On image path",offImage:"Off image path",imageWidth:"Overlay width (%)",
    blueprintHelp:"Use a /local/ image path or HA camera/image entity. Set marker coordinates from the left and top of the image; all markers display state without controls.",
    widget:"Widget", width:"Width", full:"Full", half:"Half", label:"Label (optional)", entity:"Entity", attribute:"Attribute (optional)",
    times:"Candle lighting & Havdalah", calendar:"Calendar", notice:"Notice", schedule:"Schedule text",
    plan:"Plan status", image:"Read-only image", text:"Notice text", up:"Move up", down:"Move down",
    remove:"Remove", add:"Add widget", save:"Save layout", reset:"Reset layout", preview:"Draft preview",
    targets:"Launch targets", newTarget:"New target", id:"Target ID", name:"Display name",
    type:"Launch method", browser:"Browser (manual URL)", script:"Home Assistant script",
    echo_show:"Amazon Echo Show (Alexa launch script)", fully_kiosk:"Fully Kiosk Browser",
    url:"Dashboard URL", launchScript:"Launch script", device:"Fully Kiosk device ID", restore:"Optional restore script",
    auto:"Schedule before candle lighting", lead:"Launch lead (minutes)", retry:"Retry interval (seconds)",
    attempts:"Maximum launch attempts", saveTarget:"Save target", removeTarget:"Remove target",
    open:"Open configured URL", launch:"Test launch", restoreAction:"Test restore",
    status:"Target health", cardConfig:"Display card YAML", online:"Connected", offline:"No recent heartbeat", visible:"Visible",
    fullscreen:"Fullscreen", wake:"Screen wake lock", lastSeen:"Last seen", request:"Last request",
    notReported:"Not reported", admin:"Administrator access required.", ready:"Configure Shabbat Kiosk to manage displays.",
    saved:"Saved.", failed:"Request failed.", confirmLayout:"Save this profile layout?",
    confirmReset:"Reset this profile to its default layout?", confirmTarget:"Save this target? An enabled schedule may dispatch launch actions automatically.",
    confirmRemove:"Remove this display target?", confirmLaunch:"Request a test launch on this target now?",
    confirmRestore:"Run the configured restore script on this target now?",
    scriptHelp:"Select a script that opens the matching dashboard on this device. The Echo Show script can invoke your installed Alexa skill or routine.",
    scheduleHelp:"Automatic launch uses the configured candle-lighting and final Havdalah timestamps. A visible page suppresses launch retries.",
    bridge:"Report Silk activation to the external Alexa Floorplan controller",confirmEcho:"Confirm Echo launches with a unique URL",echoHelp:"Only for scripts that forward kiosk_url and honor kiosk_retry. Retry once after 10 seconds. Scheduled launches start 30 minutes before candle lighting with a quiet fallback at 15 minutes.",focused:"Focused",confirmed:"Confirmed",pending:"Retry pending",
    browserHelp:"Open the URL on the target browser. The dashboard card must specify this target ID and profile.",
    noTargets:"No launch targets configured.", stale:"Unknown", statusNames:{
      launch_requested:"Launch requested",launch_dispatched:"Launch dispatched",launch_failed:"Launch failed",
      restore_requested:"Restore requested",restore_dispatched:"Restore dispatched",restore_failed:"Restore failed",
      open_manually:"Open browser manually",
    },
  },
  he:{
    floorplanSource:"תוכנית קיימת של HA Floorplan",
    dashboardPath:"נתיב לוח הבקרה",
    viewPath:"נתיב התצוגה (אופציונלי)",
    cardNumber:"מספר התוכנית בתצוגה",
    layer:"שכבה קבועה",
    defaultLayer:"ברירת המחדל של המקור",
    hideControls:"הסתרת ניווט, כפתור שידור חי ומקרא",
    viewBox:"חיתוך (SVG viewBox, אופציונלי)",
    floorplanHelp:"הזינו את נתיב הלוח ללא לוכסנים. ספרו רק כרטיסי תוכנית החל מ־1. התצוגה המקדימה קוראת רק כללים חזותיים. לחיתוך הזינו x, y, רוחב וגובה עם רווחים.",
    title:"מסך שבת · תצוגות",profile:"פרופיל תצוגה",layout:"רכיבים ומראה",
    theme:"ערכת נושא",language:"שפה",inherit:"ברירת המחדל של האינטגרציה",light:"בהיר",dark:"כהה",
    en:"אנגלית",he:"עברית",scale:"גודל גופן (%)",weather:"הצגת מזג אוויר בחוץ",
    shabbat_flow:"Shabbat Flow",synagogue:"זמני תפילה",blueprint:"תוכנית הבית",
    maxRows:"מספר שורות מרבי",days:"ימים להצגה",staleDays:"התיישנות הפרסום לאחר (ימים)",
    source:"מקור נתונים",manual:"שורות ידניות",calendarSource:"לוח שנה Home Assistant",entitySource:"מאפיין ישות",
    manualRows:"שורות (תאריך | שעה | אנגלית | עברית | FR | ES | RU | AR אופציונליים)",publishedDate:"תאריך פרסום",
    publishedAttribute:"מאפיין תאריך פרסום",flowHelp:"יש להפעיל את תקציר Shabbat Flow בהגדרות האינטגרציה. אפס שורות מסתיר את לוח השינויים.",
    manualHelp:"השתמש בתאריך YYYY-MM-DD ובשעה HH:MM. השאר שעה ריקה לאירוע כל היום. שורה אחת לכל אירוע, לפחות שפה אחת.",
    calendarHelp:"כותרת אירוע יכולה להכיל אנגלית | עברית. זמן שליפת לוח השנה מוצג בנפרד מתאריך הפרסום.",
    entityHelp:"בחר מאפיין רשימה מובנית עם date, time, label_en, label_he ומאפיין של תאריך פרסום.",
    local:"קובץ תמונה מקומי",imageSource:"ישות תמונה או מצלמה",imagePath:"נתיב תמונה מקומי",
    marker:"סמן מצב",addMarker:"הוספת סמן",positionX:"מיקום אופקי (%)",positionY:"מיקום אנכי (%)",
    markerMode:"סגנון סמן",icon:"סמל",labelMode:"תווית מצב",both:"סמל ותווית",stateImage:"תמונת פעיל/כבוי",
    iconName:"סמל MDI (רשות)",onImage:"נתיב תמונה פעילה",offImage:"נתיב תמונה כבויה",imageWidth:"רוחב שכבה (%)",
    blueprintHelp:"בחר נתיב /local/ או ישות תמונה/מצלמה. קבע את מיקום הסמנים משמאל ומלמעלה. הסמנים מציגים מצב ללא שליטה.",
    widget:"רכיב",width:"רוחב",full:"מלא",half:"חצי",label:"כותרת (רשות)",entity:"ישות",attribute:"מאפיין (רשות)",
    times:"הדלקת נרות והבדלה",calendar:"לוח שנה",notice:"הודעה",schedule:"טקסט לוח זמנים",
    plan:"מצב התוכנית",image:"תמונה לקריאה בלבד",text:"טקסט ההודעה",up:"העברה מעלה",down:"העברה מטה",
    remove:"הסרה",add:"הוספת רכיב",save:"שמירת פריסה",reset:"איפוס פריסה",preview:"תצוגה מקדימה",
    targets:"יעדי הפעלה",newTarget:"יעד חדש",id:"מזהה יעד",name:"שם תצוגה",
    type:"שיטת הפעלה",browser:"דפדפן (כתובת ידנית)",script:"סקריפט Home Assistant",
    echo_show:"Amazon Echo Show (סקריפט Alexa)",fully_kiosk:"Fully Kiosk Browser",
    url:"כתובת לוח הבקרה",launchScript:"סקריפט הפעלה",device:"מזהה מכשיר Fully Kiosk",restore:"סקריפט שחזור אופציונלי",
    auto:"הפעלה לפני הדלקת נרות",lead:"דקות לפני הדלקת נרות",retry:"מרווח ניסיון חוזר (שניות)",
    attempts:"מספר ניסיונות מרבי",saveTarget:"שמירת יעד",removeTarget:"הסרת יעד",
    open:"פתיחת כתובת מוגדרת",launch:"בדיקת הפעלה",restoreAction:"בדיקת שחזור",
    status:"מצב היעד",cardConfig:"תצורת YAML של כרטיס התצוגה",online:"מחובר",offline:"אין דיווח עדכני",visible:"מוצג",
    fullscreen:"מסך מלא",wake:"שמירה על מסך ער",lastSeen:"דיווח אחרון",request:"בקשה אחרונה",
    notReported:"לא דווח",admin:"נדרשת הרשאת מנהל.",ready:"יש להגדיר את מסך שבת כדי לנהל תצוגות.",
    saved:"נשמר.",failed:"הבקשה נכשלה.",confirmLayout:"לשמור את פריסת הפרופיל?",
    confirmReset:"לאפס את הפרופיל לפריסת ברירת המחדל?",confirmTarget:"לשמור יעד? תזמון פעיל עשוי לשלוח פעולות הפעלה אוטומטיות.",
    confirmRemove:"להסיר את יעד התצוגה?",confirmLaunch:"להפעיל בדיקה ביעד זה עכשיו?",
    confirmRestore:"להפעיל את סקריפט השחזור המוגדר עכשיו?",
    scriptHelp:"בחר סקריפט שפותח את לוח הבקרה המתאים במכשיר. סקריפט Echo Show יכול להפעיל מיומנות או שגרת Alexa מותקנת.",
    scheduleHelp:"הפעלה אוטומטית משתמשת בזמני הדלקת נרות והבדלה סופית. תצוגה פעילה מונעת ניסיון חוזר.",
    bridge:"דיווח על הפעלת Silk לבקר החיצוני Alexa Floorplan",confirmEcho:"אישור פתיחת Echo באמצעות כתובת ייחודית",echoHelp:"רק לסקריפטים שמעבירים kiosk_url ומכבדים kiosk_retry. ניסיון חוזר אחד אחרי 10 שניות. הפעלה מתוזמנת 30 דקות לפני הדלקת נרות וגיבוי שקט 15 דקות לפני ההדלקה.",focused:"במיקוד",confirmed:"התקבל אישור",pending:"ממתין לניסיון חוזר",
    browserHelp:"פתח את הכתובת בדפדפן היעד. בכרטיס התצוגה יש לציין את מזהה היעד והפרופיל.",
    noTargets:"לא הוגדרו יעדים.",stale:"לא ידוע",statusNames:{
      launch_requested:"הפעלה התבקשה",launch_dispatched:"הפעלה נשלחה",launch_failed:"הפעלה נכשלה",
      restore_requested:"שחזור התבקש",restore_dispatched:"שחזור נשלח",restore_failed:"שחזור נכשל",
      open_manually:"פתיחת דפדפן ידנית",
    },
  },
};
const TYPES=["times","calendar","entity","notice","schedule","plan","image","shabbat_flow","synagogue","blueprint"];
const TARGET_TYPES=["browser","script","echo_show","fully_kiosk"];
const clone=value=>JSON.parse(JSON.stringify(value));

function defaultLayout(){
  return {theme:"inherit",language:"inherit",font_scale:100,show_weather:true,widgets:clone(DEFAULT_WIDGETS)};
}
function defaultTarget(profile){
  return {label:"",profile,type:"browser",url:"",scheduled:false,lead_minutes:15,retry_seconds:120,max_attempts:3};
}
function node(tag, text, attributes={}){
  const element=document.createElement(tag);
  if(text!==undefined)element.textContent=text;
  for(const [name,value] of Object.entries(attributes))element.setAttribute(name,value);
  return element;
}
function field(label, input){
  const container=node("label");
  input.setAttribute("aria-label",label);
  container.append(node("span",label),input);
  return container;
}
function select(options,value,onChange){
  const input=node("select");
  for(const [key,label] of options)input.append(new Option(label,key));
  input.value=value??"";
  input.addEventListener("change",()=>onChange(input.value));
  return input;
}
function input(type,value,onInput,attributes={}){
  const element=node(type==="textarea"?"textarea":"input",undefined,attributes);
  if(type!=="textarea")element.type=type;
  if(type==="checkbox")element.checked=Boolean(value);
  else element.value=value??"";
  element.addEventListener("input",()=>onInput(type==="checkbox"?element.checked:type==="number"?Number(element.value):element.value));
  return element;
}
function button(label,action,attributes={}){
  const element=node("button",label,{type:"button",...attributes});
  element.addEventListener("click",action);
  return element;
}

export class ShabbatKioskManager extends HTMLElement {
  setConfig(config){
    this.config=config||{};
    if(!this.shadowRoot){
      this.attachShadow({mode:"open"});
      this.shadowRoot.innerHTML=`
        <style>
          :host{display:block;color:var(--primary-text-color,#223b49);font-family:system-ui,sans-serif}
          ha-card{padding:20px;display:grid;gap:16px}h2,h3,p{margin:0}
          h2{font-size:22px}h3{font-size:16px}.muted{color:var(--secondary-text-color,#52666e);font-size:13px}
          .section{display:grid;gap:12px;border-top:1px solid var(--divider-color,#d5dfdf);padding-top:16px}
          .columns{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}
          label{display:grid;gap:5px;font-size:13px;font-weight:600;min-width:0}
          input,select,textarea,button{font:inherit;font-size:13px;color:inherit;background:var(--card-background-color,#fff);border:1px solid var(--divider-color,#c9d5d5);border-radius:6px;padding:9px;box-sizing:border-box;min-width:0}
          input:not([type=checkbox]),select,textarea{width:100%}textarea{min-height:65px}input[type=checkbox]{width:20px;height:20px}
          button{cursor:pointer;font-weight:600}button:disabled{opacity:.5;cursor:default}
          button:focus-visible,input:focus-visible,select:focus-visible,textarea:focus-visible{outline:2px solid var(--primary-color,#206294);outline-offset:2px}
          .actions{display:flex;flex-wrap:wrap;gap:8px;align-items:center}.primary{background:var(--primary-color,#206294);color:var(--text-primary-color,#fff)}
          .widget{border:1px solid var(--divider-color,#d5dfdf);padding:10px;border-radius:8px;display:grid;gap:8px}
          #widgets{display:grid;gap:8px}.target-health{border:1px solid var(--divider-color,#d5dfdf);border-radius:8px;padding:10px;display:grid;gap:4px}
          .target-health strong{font-size:15px}.target-health span{font-size:13px;overflow-wrap:anywhere}
          #targetSummary{display:grid;gap:4px;font-size:13px}.summary-row{display:flex;justify-content:space-between;gap:8px}
          pre{white-space:pre-wrap;overflow-wrap:anywhere;margin:0;padding:10px;border-radius:6px;background:var(--secondary-background-color,#edf2f1);font-size:12px;user-select:all}
          #preview{overflow:hidden;border:1px solid var(--divider-color,#d5dfdf);border-radius:8px}
          a{color:var(--primary-color,#206294);font-size:13px}fieldset{border:0;padding:0;margin:0;min-width:0;display:grid;gap:12px}
          [hidden]{display:none!important}@media(max-width:590px){.columns{grid-template-columns:1fr}}
        </style>
        <ha-card><h2 id="title"></h2><p class="muted" id="message"></p>
          <fieldset id="editor">
            <section class="section"><h3 id="layoutTitle"></h3><div id="profile"></div><div class="columns" id="appearance"></div>
              <div class="columns" id="dimming"></div><p class="muted" id="dimHelp" aria-live="polite"></p>
              <div id="widgets"></div><div class="actions" id="layoutActions"></div><h3 id="previewTitle"></h3><div id="preview"></div>
            </section>
            <section class="section"><h3 id="targetTitle"></h3><div id="targetSummary" aria-live="polite"></div><div id="targetSelector"></div><div id="targetFields" class="columns"></div>
              <p class="muted" id="targetHelp"></p><p class="muted" id="scheduleHelp"></p>
              <div id="targetActions" class="actions"></div><div id="cardConfig"></div><div id="health" class="target-health"></div>
            </section>
          </fieldset>
          <p id="feedback" role="status"></p>
        </ha-card>`;
      this.el=id=>this.shadowRoot.getElementById(id);
    }
    this.refresh();
  }
  set hass(hass){this._hass=hass;this.refresh();}
  getCardSize(){return 14;}
  get settings(){const state=entityOf(this._hass,this.config?.settings_entity||"sensor.shabbat_kiosk_settings");return state?.state==="ready"?state.attributes.display:null;}
  get admin(){return this._hass?.user?.is_admin===true;}
  get language(){return selectedLanguage(this.config?.language,this.settings?.language,this._hass?.language);}
  get words(){return localizedWords(LANG,"manager",this.language);}
  get profiles(){return this.settings?.profiles||[];}
  get targets(){return this.settings?.targets||{};}
  refresh(){
    if(!this.el)return;
    const w=this.words;
    this.shadowRoot.querySelector("ha-card").dir=rtl(this.language)?"rtl":"ltr";
    this.shadowRoot.querySelector("ha-card").lang=this.language;
    this.el("title").textContent=w.title;
    this.el("message").textContent=!this.admin?w.admin:!this.settings?w.ready:"";
    this.el("editor").disabled=!this.admin||!this.settings||Boolean(this.busy);
    for(const [id,key] of [["layoutTitle","layout"],["previewTitle","preview"],["targetTitle","targets"]])this.el(id).textContent=w[key];
    if(this.preview)this.preview.hass=this._hass;
    if(!this.settings)return;
    const signature=JSON.stringify([this.profiles,this.targets,this.language]);
    if(this.signature!==signature){
      this.signature=signature;
      if(!this.profiles.includes(this.profileId))this.loadProfile(this.profiles[0]);
      if(this.targetId&&!this.targets[this.targetId])this.loadTarget("");
      if(!this.targetDraft)this.loadTarget("");
      this.renderSelectors();this.renderLayout();this.renderTarget();
    }
    this.renderHealth();
  }
  choices(values){return values.map(value=>[value,this.words[value]||value]);}
  entities(domains){
    const entries=Object.entries(this._hass?.states||{}).filter(([id])=>!domains||domains.includes(id.split(".")[0]));
    return [["","—"],...entries.map(([id,state])=>[id,state.attributes?.friendly_name?state.attributes.friendly_name+" · "+id:id])];
  }
  selectEntity(value,update,domains){
    const choices=this.entities(domains);
    if(value&&!choices.some(([id])=>id===value))choices.push([value,value]);
    return select(choices,value,update);
  }
  loadProfile(id){
    this.profileId=id;
    this.draft={...defaultLayout(),...clone(this.settings?.layouts?.[id]||{})};
  }
  loadTarget(id){
    this.targetId=id;
    this.draftId=id;
    this.targetDraft=clone(this.targets[id]||defaultTarget(this.profileId||this.profiles[0]));
  }
  renderSelectors(){
    const w=this.words;
    this.el("profile").replaceChildren(field(w.profile,select(this.profiles.map(id=>[id,id]),this.profileId,id=>{this.loadProfile(id);this.renderLayout();})));
    this.el("targetSelector").replaceChildren(field(w.targets,select([["",w.newTarget],...Object.entries(this.targets).map(([id,target])=>[id,target.label+" · "+id])],this.targetId,id=>{this.loadTarget(id);this.renderTarget();this.renderHealth();})));
  }
  renderDimming(){
    const [label, scheduled, off, start, end, percent] = DIM_TEXT[this.language] || DIM_TEXT.en;
    const mode = this.draft.night_dim ? (this.draft.night_dim.enabled ? "schedule" : "off") : "inherit";
    const defaults = this.settings.night_dim || DEFAULT_NIGHT_DIM;
    const policy = {...defaults,...this.draft.night_dim};
    const picker = select([["inherit",this.words.inherit],["schedule",scheduled],["off",off]],mode,value=>{
      if(value==="inherit") delete this.draft.night_dim;
      else this.draft.night_dim={...(validNightDim(policy)?policy:defaults), enabled:value==="schedule"};
      this.renderDimming();
      this.renderPreview();
      this.el("dimMode").focus();
    });
    picker.id="dimMode";
    picker.setAttribute("aria-describedby","dimHelp");
    const controls = [field(label,picker)];
    if(mode==="schedule"){
      for(const [key,title] of [["start",start],["end",end],["percent",percent]]){
        const numeric=key==="percent";
        const control=input(numeric?"number":"time",policy[key],value=>{
          policy[key]=value;
          this.draft.night_dim={...policy};
          this.dimHelp();
          this.renderPreview();
        },{dir:"ltr",required:"",...(numeric?{min:1,max:100,step:1}:{step:60})});
        control.setAttribute("aria-describedby","dimHelp");
        controls.push(field(title,control));
      }
    }
    this.el("dimming").replaceChildren(...controls);
    this.dimHelp();
  }
  dimHelp(){
    const words = DIM_TEXT[this.language] || DIM_TEXT.en;
    const policy = this.draft.night_dim || this.settings.night_dim || DEFAULT_NIGHT_DIM;
    const valid = validNightDim(policy);
    const summary = policy.enabled ? policy.start+" – "+policy.end+" · "+policy.percent+"%" : words[2];
    this.el("dimHelp").textContent = valid ? "\u2066"+summary+"\u2069 · "+words[6] : words[7];
    return valid;
  }
  renderLayout(){
    if(!this.draft)return;
    const w=this.words,draft=this.draft,update=(key,value)=>{draft[key]=value;this.renderPreview();};
    this.el("appearance").replaceChildren(
      field(w.theme,select(this.choices(["inherit","light","dark"]),draft.theme,value=>update("theme",value))),
      field(w.language,select(this.choices(["inherit",...LANGUAGES]),draft.language,value=>update("language",value))),
      field(w.scale,input("number",draft.font_scale,value=>update("font_scale",value),{min:75,max:150})),
      field(w.weather,input("checkbox",draft.show_weather,value=>update("show_weather",value))),
    );
    this.renderDimming();
    this.renderWidgets();
    const add=button(w.add,()=>{
      if(draft.widgets.length>=24)return;
      draft.widgets.push({type:"notice",width:"full",label:"",text:""});
      this.renderWidgets();this.renderPreview();
    },{id:"addWidget"});
    add.disabled=draft.widgets.length>=24;
    const save=button(w.save,()=>this.saveLayout(false),{class:"primary"});
    const reset=button(w.reset,()=>this.saveLayout(true));
    this.el("layoutActions").replaceChildren(add,save,reset);
    this.renderPreview();
  }
  renderWidgets(){
    const w=this.words,list=this.draft.widgets;
    const rows=list.map((widget,index)=>{
      const row=node("div",undefined,{class:"widget"});
      const choices=node("div",undefined,{class:"columns"});
      const availableTypes=TYPES.filter(kind=>!["times","calendar"].includes(kind)||kind===widget.type||!list.some(item=>item.type===kind));
      choices.append(field(w.widget,select(this.choices(availableTypes),widget.type,value=>{list[index]=this.newWidget(value,widget);this.renderWidgets();this.renderPreview();})),
        field(w.width,select(this.choices(["full","half"]),widget.width,value=>{widget.width=value;this.renderPreview();})));
      row.append(choices);
      if(!["times","calendar"].includes(widget.type)){
        row.append(field(w.label,input("text",widget.label||"",value=>{widget.label=value;this.renderPreview();},{maxlength:80})));
        if(widget.type==="notice")row.append(field(w.text,input("textarea",widget.text||"",value=>{widget.text=value;this.renderPreview();},{maxlength:1000})));
        else if(widget.type==="shabbat_flow"){
          row.append(field(w.maxRows,input("number",widget.max_rows??5,value=>{widget.max_rows=value;this.renderPreview();},{min:0,max:12})),node("p",w.flowHelp,{class:"muted"}));
        }
        else if(widget.type==="synagogue")row.append(this.synagogueFields(widget));
        else if(widget.type==="blueprint")row.append(this.blueprintFields(widget));
        else {
          row.append(field(w.entity,this.selectEntity(widget.entity,value=>{widget.entity=value;this.renderPreview();},widget.type==="image"?["image","camera"]:null)));
          if(["entity","schedule"].includes(widget.type))row.append(field(w.attribute,input("text",widget.attribute||"",value=>{widget.attribute=value;this.renderPreview();},{maxlength:80})));
        }
      }
      const actions=node("div",undefined,{class:"actions"});
      const shift=direction=>{const other=index+direction;if(other<0||other>=list.length)return;[list[index],list[other]]=[list[other],list[index]];this.renderWidgets();this.renderPreview();};
      const up=button(w.up,()=>shift(-1)),down=button(w.down,()=>shift(1));
      up.disabled=index===0;down.disabled=index===list.length-1;
      actions.append(up,down,button(w.remove,()=>{list.splice(index,1);this.renderWidgets();this.renderPreview();}));
      row.append(actions);
      return row;
    });
    this.el("widgets").replaceChildren(...rows);
    const add=this.el("addWidget");if(add)add.disabled=list.length>=24;
  }
  newWidget(type,previous){
    const base={type,width:previous.width||"full",label:previous.label||""};
    if(type==="synagogue")return {...base,source:"manual",days:7,max_rows:10,stale_days:7,manual_rows:"",
      published_date:localDate(Date.now(),this.settings?.timezone||this._hass?.config?.time_zone)||""};
    if(type==="blueprint")return {...base,source:"local",image_path:"",markers:[]};
    if(type==="shabbat_flow")return {...base,max_rows:5};
    return base;
  }
  synagogueFields(widget){
    const w=this.words,box=node("div",undefined,{class:"widget"});
    const update=(key,value)=>{widget[key]=value;this.renderPreview();};
    const source=widget.source||"manual";
    box.append(field(w.source,select([["manual",w.manual],["calendar",w.calendarSource],["entity",w.entitySource]],source,value=>{
      widget.source=value;delete widget.entity;this.renderWidgets();this.renderPreview();
    })));
    const common=node("div",undefined,{class:"columns"});
    common.append(field(w.days,input("number",widget.days??7,value=>update("days",value),{min:1,max:14})),
      field(w.maxRows,input("number",widget.max_rows??10,value=>update("max_rows",value),{min:1,max:20})));
    if(source!=="calendar")common.append(field(w.staleDays,input("number",widget.stale_days??7,value=>update("stale_days",value),{min:1,max:90})));
    box.append(common);
    if(source==="manual"){
      box.append(field(w.publishedDate,input("date",widget.published_date,value=>update("published_date",value))),
        field(w.manualRows,input("textarea",widget.manual_rows,value=>update("manual_rows",value),{maxlength:10000,placeholder:"YYYY-MM-DD | 08:30 | Morning prayer | שחרית"})),
        node("p",w.manualHelp,{class:"muted"}));
    }else if(source==="calendar"){
      box.append(field(w.entity,this.selectEntity(widget.entity,value=>update("entity",value),["calendar"])),node("p",w.calendarHelp,{class:"muted"}));
    }else{
      box.append(field(w.entity,this.selectEntity(widget.entity,value=>update("entity",value))),
        field(w.attribute,input("text",widget.attribute||"rows",value=>update("attribute",value),{maxlength:80})),
        field(w.publishedAttribute,input("text",widget.published_attribute||"published_at",value=>update("published_attribute",value),{maxlength:80})),
        node("p",w.entityHelp,{class:"muted"}));
    }
    return box;
  }
  blueprintFields(widget){
    const w=this.words,box=node("div",undefined,{class:"widget"});
    const update=(key,value)=>{widget[key]=value;this.renderPreview();};
    const source=widget.source||"local";
    box.append(field(w.source,select([["local",w.local],["entity",w.imageSource],["floorplan",w.floorplanSource]],source,value=>{
      widget.source=value;delete widget.entity;this.renderWidgets();this.renderPreview();
    })));
    if(source==="floorplan"){
      const dashboards=node("datalist",undefined,{id:"plans-"+this.draft.widgets.indexOf(widget)});
      const dashboard=input("text",widget.dashboard,val=>remember("dashboard",val.trim()),{
        list:dashboards.id,maxlength:100,placeholder:"dashboard-example",dir:"ltr",
      });
      dashboard.addEventListener("focus",async()=>{
        if(dashboards.children.length||!this.admin)return;
        try{
          const items=await this._hass.callWS({type:"lovelace/dashboards/list"});
          for(const item of items)dashboards.append(new Option(item.title||item.url_path,item.url_path));
        }catch{} // Manual entry also works for YAML dashboards.
      });
      const layer=select([["",w.defaultLayer],...(widget.layer?[[widget.layer,widget.layer]]:[])],
        widget.layer||"",val=>update("layer",val));
      this.layerSelectors??=new WeakMap();
      this.layerSelectors.set(widget,layer);
      const remember=(key,value)=>{
        widget.layer="";
        layer.replaceChildren(new Option(w.defaultLayer,""));
        update(key,value);
      };
      box.append(field(w.dashboardPath,dashboard),dashboards,
        field(w.viewPath,input("text",widget.view,val=>remember("view",val.trim()),{maxlength:100,dir:"ltr"})),
        field(w.cardNumber,input("number",widget.card_number??1,val=>remember("card_number",val),{min:1,max:100})),
        field(w.layer,layer),
        field(w.hideControls,input("checkbox",widget.hide_controls!==false,val=>update("hide_controls",val))),
        field(w.viewBox,input("text",widget.view_box,val=>update("view_box",val.trim()),{maxlength:100,placeholder:"0 0 800 500",dir:"ltr"})),
        node("p",w.floorplanHelp,{class:"muted"}));
      return box;
    }
    if(source==="local")box.append(field(w.imagePath,input("text",widget.image_path,value=>update("image_path",value),{maxlength:512,placeholder:"/local/example-floorplan.png"})));
    else box.append(field(w.entity,this.selectEntity(widget.entity,value=>update("entity",value),["image","camera"])));
    box.append(node("p",w.blueprintHelp,{class:"muted"}));
    widget.markers??=[];
    for(const [index,marker] of widget.markers.entries()){
      const item=node("div",undefined,{class:"widget"});
      const change=(key,value)=>{marker[key]=value;this.renderPreview();};
      item.append(node("strong",w.marker+" "+(index+1)),
        field(w.entity,this.selectEntity(marker.entity,value=>change("entity",value))),
        field(w.label,input("text",marker.label,value=>change("label",value),{maxlength:80})));
      const coordinates=node("div",undefined,{class:"columns"});
      coordinates.append(field(w.positionX,input("number",marker.x??50,value=>change("x",value),{min:0,max:100,step:"0.1"})),
        field(w.positionY,input("number",marker.y??50,value=>change("y",value),{min:0,max:100,step:"0.1"})));
      item.append(coordinates,field(w.markerMode,select([["both",w.both],["icon",w.icon],["label",w.labelMode],["image",w.stateImage]],marker.mode||"both",value=>{
        marker.mode=value;this.renderWidgets();this.renderPreview();
      })));
      if(marker.mode==="image")item.append(
        field(w.onImage,input("text",marker.on_image,value=>change("on_image",value),{maxlength:512,placeholder:"/local/example-on.png"})),
        field(w.offImage,input("text",marker.off_image,value=>change("off_image",value),{maxlength:512,placeholder:"/local/example-off.png"})),
        field(w.imageWidth,input("number",marker.image_width??15,value=>change("image_width",value),{min:2,max:100,step:"0.1"})));
      else if(marker.mode!=="label")item.append(field(w.iconName,input("text",marker.icon,value=>change("icon",value),{maxlength:80,placeholder:"mdi:lightbulb"})));
      item.append(button(w.remove,()=>{widget.markers.splice(index,1);this.renderWidgets();this.renderPreview();}));
      box.append(item);
    }
    const add=button(w.addMarker,()=>{
      if(widget.markers.length>=40)return;
      widget.markers.push({entity:"",label:"",x:50,y:50,mode:"both"});
      this.renderWidgets();this.renderPreview();
    });
    add.disabled=widget.markers.length>=40;
    box.append(add);
    return box;
  }
  renderPreview(){
    if(!this.settings||!this.draft)return;
    if(!this.preview){
      this.preview=document.createElement("shabbat-kiosk-display");
      this.preview.addEventListener("floorplan-ready",event=>{
        const {widget,layers}=event.detail;
        const control=this.layerSelectors?.get(widget);
        if(!control)return;
        control.replaceChildren(new Option(this.words.defaultLayer,""),...layers.map(name=>new Option(name,name)));
        control.value=widget.layer||"";
      });
      this.el("preview").append(this.preview);
    }
    const appearance={night_dim:this.settings.night_dim || DEFAULT_NIGHT_DIM,...this.draft};
    if(appearance.theme==="inherit")appearance.theme=this.settings.theme;
    if(appearance.language==="inherit")appearance.language=this.settings.language;
    this.preview.setConfig({...this.settings,...appearance,settings_entity:false,profile:this.profileId,preview:true,target:null});
    this.preview.hass=this._hass;
  }
  renderTarget(){
    const w=this.words,draft=this.targetDraft;
    if(!draft)return;
    const update=(key,value)=>{draft[key]=value;};
    const id=input("text",this.draftId,value=>{this.draftId=value;},{maxlength:60});
    id.disabled=Boolean(this.targetId);
    const nodes=[field(w.id,id),field(w.name,input("text",draft.label,value=>update("label",value),{maxlength:80})),
      field(w.profile,select(this.profiles.map(id=>[id,id]),draft.profile,value=>update("profile",value))),
      field(w.type,select(this.choices(TARGET_TYPES),draft.type,value=>{draft.type=value;delete draft.silk_bridge;
        if(draft.echo_confirmation){delete draft.echo_confirmation;draft.retry_seconds=120;}
        if(value==="browser"){draft.scheduled=false;delete draft.restore_script;}this.renderTarget();})),
      field(w.url,input("text",draft.url,value=>update("url",value),{maxlength:512}))];
    if(["echo_show","script"].includes(draft.type))nodes.push(field(w.launchScript,this.selectEntity(draft.launch_script,value=>update("launch_script",value),["script"])));
    if(draft.type==="browser")nodes.push(
      field(w.bridge,input("checkbox",draft.silk_bridge===true,value=>update("silk_bridge",value))));
    if(draft.type==="echo_show")nodes.push(
      field(w.confirmEcho,input("checkbox",draft.echo_confirmation===true,value=>{
        update("echo_confirmation",value);
        if(!value&&draft.retry_seconds===10)draft.retry_seconds=120;
        this.renderTarget();
      })));
    if(draft.type==="fully_kiosk"){
      const device=input("text",draft.device_id,value=>update("device_id",value),{maxlength:32,list:"fullyDevices"});
      const datalist=node("datalist",undefined,{id:"fullyDevices"});
      for(const [id,entry] of Object.entries(this._hass?.devices||{}))datalist.append(node("option",undefined,{value:id,label:entry.name_by_user||entry.name||id}));
      const container=field(w.device,device);container.append(datalist);nodes.push(container);
    }
    if(draft.type!=="browser")nodes.push(
      field(w.restore,this.selectEntity(draft.restore_script,value=>update("restore_script",value),["script"])),
      field(w.auto,input("checkbox",draft.scheduled,value=>{draft.scheduled=value;this.renderTarget();})),
    );
    if(draft.scheduled&&!draft.echo_confirmation)nodes.push(
      field(w.lead,input("number",draft.lead_minutes,value=>update("lead_minutes",value),{min:0,max:180})),
      field(w.retry,input("number",draft.retry_seconds,value=>update("retry_seconds",value),{min:30,max:900})),
      field(w.attempts,input("number",draft.max_attempts,value=>update("max_attempts",value),{min:1,max:5})),
    );
    this.el("targetFields").replaceChildren(...nodes);
    this.el("targetHelp").textContent=draft.type==="browser"?w.browserHelp:["echo_show","script"].includes(draft.type)?w.scriptHelp:"";
    this.el("scheduleHelp").textContent=draft.type==="browser"?"":draft.echo_confirmation?w.echoHelp:w.scheduleHelp;
    const actions=[button(w.saveTarget,()=>this.saveTarget(false),{class:"primary"})];
    const saved=this.targets[this.targetId];
    if(saved){
      actions.push(button(w.removeTarget,()=>this.saveTarget(true)));
      if(saved.type!=="browser")actions.push(button(w.launch,()=>this.action("launch"),{id:"testLaunch"}));
      if(saved.restore_script)actions.push(button(w.restoreAction,()=>this.action("restore")));
      try{
        const url=new URL(saved.url,location.href);
        if(["http:","https:"].includes(url.protocol)&&!url.username&&!url.password)actions.push(node("a",w.open,{href:url.href,target:"_blank",rel:"noopener noreferrer"}));
      }catch{}
    }
    this.el("targetActions").replaceChildren(...actions);
    this.el("cardConfig").replaceChildren(...(saved?[
      node("p",w.cardConfig,{class:"muted"}),
      node("pre",`type: custom:shabbat-kiosk-display
profile: ${JSON.stringify(saved.profile)}
target: ${JSON.stringify(this.targetId)}`,{dir:"ltr"}),
    ]:[]));
  }
  renderHealth(){
    const w=this.words,allHealth=entityOf(this._hass,this.settings?.target_health_entity)?.attributes?.targets||{};
    const health=allHealth[this.targetId];
    this.el("targetSummary").replaceChildren(...Object.entries(this.targets).map(([id,target])=>{
      const row=node("div",undefined,{class:"summary-row"});
      row.append(node("strong",target.label),node("span",allHealth[id]?.visible?w.visible:allHealth[id]?.online?w.online:w.offline));
      return row;
    }));
    const output=[node("strong",w.status)];
    if(!this.targets[this.targetId])output.push(node("span",w.noTargets));
    else if(!health)output.push(node("span",w.notReported));
    else{
      const stamp=value=>value?new Date(value*1000).toLocaleString():"—";
      output.push(node("span",health.online?w.online:w.offline),
        node("span",[health.visible&&w.visible,health.focused&&w.focused,health.confirmation&&w.confirmed,health.retry_pending&&w.pending,health.fullscreen&&w.fullscreen,health.wake_lock&&w.wake].filter(Boolean).join(" · ")||w.notReported),
        node("span",w.lastSeen+" · "+stamp(health.last_seen)),
        node("span",w.request+" · "+(w.statusNames[health.status]||w.notReported)+" · "+stamp(health.last_request)));
      if(health.error)output.push(node("span",health.error));
      if(health.window)output.push(node("span",w.attempts+" · "+health.window.attempts));
    }
    const launchButton=this.el("testLaunch");
    if(launchButton)launchButton.disabled=Boolean(health?.visible);
    this.el("health").replaceChildren(...output);
  }
  async request(service,data,confirmation){
    if(!this.admin||!this.settings||this.busy||!window.confirm(confirmation))return false;
    this.busy=true;this.refresh();
    try{
      await this._hass.callService("shabbat_kiosk",service,{confirmed:true,...data});
      this.el("feedback").textContent=this.words.saved;
      return true;
    }catch(error){this.el("feedback").textContent=error.message||this.words.failed;return false;}
    finally{this.busy=false;this.refresh();}
  }
  async saveLayout(reset){
    if(!reset&&!this.dimHelp()){
      const dim=this.el("dimming");
      (dim.querySelector("input:invalid") || dim.querySelector("input"))?.focus();
      return;
    }
    const data={profile:this.profileId};
    if(!reset)data.layout=clone(this.draft);
    if(await this.request("save_layout",data,reset?this.words.confirmReset:this.words.confirmLayout)&&reset){
      this.draft=defaultLayout();this.renderLayout();
    }
  }
  async saveTarget(remove){
    const data={target_id:this.targetId||this.draftId};
    if(!remove)data.target=clone(this.targetDraft);
    if(await this.request("save_target",data,remove?this.words.confirmRemove:this.words.confirmTarget)){
      this.targetId=remove?"":data.target_id;
      this.signature=null;
      this.refresh();
    }
  }
  async action(action){await this.request("target_action",{target_id:this.targetId,action},action==="launch"?this.words.confirmLaunch:this.words.confirmRestore);}
}

if(!customElements.get("shabbat-kiosk-manager"))customElements.define("shabbat-kiosk-manager",ShabbatKioskManager);
window.customCards=window.customCards||[];
if(!window.customCards.some(card=>card.type==="shabbat-kiosk-manager"))window.customCards.push({
  type:"shabbat-kiosk-manager",name:"Shabbat Kiosk Display Manager",description:"Configure and preview layouts and manage display launch targets.",
});

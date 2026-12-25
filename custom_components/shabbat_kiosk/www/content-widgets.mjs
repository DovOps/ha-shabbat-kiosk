/** Read-only optional providers. Browser reads retain HA's entity permissions. */
import {renderFloorplan} from "./floorplan.mjs";
import {LANGUAGES, localizedWords} from "./localization.mjs";
import {entityOf, usefulState, formatTime, timestamp, safeImageUrl, planStatus} from "./kiosk-core.mjs";

const WORDS = {
  en:{flow:"Shabbat Flow",synagogue:"Synagogue schedule",blueprint:"House blueprint",
    visualRules:"Visual rules loaded",
    unsupportedPlan:"Unsupported floorplan artwork or rule",
    disabled:"Shabbat Flow disabled",unavailable:"Unavailable",loading:"Loading…",
    planUnavailable:"Plan unavailable",period:"Plan period",next:"Next planned change",
    timeline:"Upcoming planned changes",conditional:"Conditional",noChanges:"No pending changes",
    timelineUnavailable:"Timeline unavailable",approved:"Approved · awaiting activation",
    on:"On",off:"Off",open:"Open",closed:"Closed",locked:"Locked",unlocked:"Unlocked",heat:"Heating",cool:"Cooling",idle:"Idle",auto:"Automatic",fan_only:"Fan only",dry:"Dry",allDay:"All day",published:"Published",retrieved:"Last retrieved",
    unknownPublication:"Publication date unavailable",stale:"Outdated schedule",
    staleCalendar:"Calendar data may be outdated",noRows:"No services in this period",
    showMissing:"Blueprint artwork unavailable",loadingMap:"Loading blueprint…",
    device:"Planned device",unknownTime:"Time unavailable",pending:"Pending",
  },
  he:{flow:"Shabbat Flow",synagogue:"זמני תפילה",blueprint:"תוכנית הבית",
    visualRules:"כללי תצוגה נטענו",
    unsupportedPlan:"האיור או כלל בתוכנית אינם נתמכים",
    disabled:"Shabbat Flow כבוי",unavailable:"לא זמין",loading:"טוען…",
    planUnavailable:"מצב התוכנית לא זמין",period:"תקופת התוכנית",next:"השינוי המתוכנן הבא",
    timeline:"שינויים מתוכננים קרובים",conditional:"מותנה",noChanges:"אין שינויים ממתינים",
    timelineUnavailable:"לוח השינויים לא זמין",approved:"אושר · ממתין להפעלה",
    on:"פעיל",off:"כבוי",open:"פתוח",closed:"סגור",locked:"נעול",unlocked:"לא נעול",heat:"חימום",cool:"קירור",idle:"ממתין",auto:"אוטומטי",fan_only:"מאוורר בלבד",dry:"ייבוש",allDay:"כל היום",published:"פורסם",retrieved:"עדכון אחרון",
    unknownPublication:"תאריך הפרסום לא זמין",stale:"לוח זמנים לא מעודכן",
    staleCalendar:"ייתכן שנתוני לוח השנה אינם מעודכנים",noRows:"אין תפילות בתקופה זו",
    showMissing:"תוכנית הבית אינה זמינה",loadingMap:"טוען את תוכנית הבית…",
    device:"מכשיר מתוכנן",unknownTime:"השעה לא זמינה",pending:"ממתין",
  },
};

const DAY=86400000;
const CALENDAR_REFRESH=300000;
const CALENDAR_RETRY=60000;
const CONTENT_TYPES=new Set(["shabbat_flow","synagogue","blueprint"]);
export function isContentWidget(type){return CONTENT_TYPES.has(type);}

function words(card){return localizedWords(WORDS,"content",card.language);}
function element(tag, className, text){
  const item=document.createElement(tag);
  if(className)item.className=className;
  if(text!==undefined)item.textContent=text;
  return item;
}
function bounded(value,limit=120){return typeof value==="string"?value.trim().slice(0,limit):"";}
function localized(value,language){
  if(typeof value==="string")return bounded(value);
  if(!value||typeof value!=="object")return "";
  return bounded(value[language])||bounded(value.en)||bounded(value.he)||LANGUAGES.map(lang=>bounded(value[lang])).find(Boolean)||"";
}
function dateOnly(value){
  if(typeof value!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(value))return null;
  const stamp=Date.parse(value+"T00:00:00Z");
  return Number.isFinite(stamp)&&new Date(stamp).toISOString().slice(0,10)===value?value:null;
}
function datePlus(value,days){
  if(!dateOnly(value))return null;
  return new Date(Date.parse(value+"T00:00:00Z")+days*DAY).toISOString().slice(0,10);
}
export function localDate(value,timezone){
  try{
    const parts=new Intl.DateTimeFormat("en-CA",{timeZone:timezone,year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(value);
    const part=key=>parts.find(item=>item.type===key)?.value;
    return dateOnly(part("year")+"-"+part("month")+"-"+part("day"));
  }catch{return null;}
}
function localClock(value,timezone){
  try{return new Intl.DateTimeFormat("en-GB",{timeZone:timezone,hour:"2-digit",minute:"2-digit",hourCycle:"h23"}).format(value);}
  catch{return "";}
}
function localStamp(value,card){
  const stamp=timestamp(value);
  if(stamp===null)return words(card).unknownTime;
  return [localDate(stamp,card.timezone),formatTime(stamp,{language:card.language,timezone:card.timezone,seconds:false,hour12:card.config.hour12===true})].filter(Boolean).join(" · ");
}
function actionName(value,w){
  return typeof value==="string"&&typeof w[value]==="string"?w[value]:bounded(value,40);
}

function normalizeRow(raw){
  if(!raw||typeof raw!=="object")return null;
  const date=dateOnly(raw.date);
  const time=raw.time==="all_day"||raw.time===undefined||raw.time===null?"":raw.time;
  if(!date||typeof time!=="string"||(time&&!/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(time)))return null;
  const label=Object.fromEntries(LANGUAGES.map(lang=>[lang,bounded(raw["label_"+lang]??raw.label?.[lang])]));
  if(!Object.values(label).some(Boolean))return null;
  const endDate=dateOnly(raw.endDate);
  return {date,time,label,...(endDate&&endDate>=date?{endDate}:{})};
}
export function normalizeSchedule(input){
  if(typeof input==="string"){
    input=input.split(/\r?\n/).filter(line=>line.trim()).map(line=>{
      const parts=line.split("|").map(part=>part.trim());
      return parts.length>=4&&parts.length<=8?{date:parts[0],time:parts[1],label:Object.fromEntries(LANGUAGES.map((lang,index)=>[lang,parts[index+2]||""]))}:null;
    });
  }
  if(!Array.isArray(input))return {rows:[],invalid:true};
  const rows=input.slice(0,500).map(normalizeRow).filter(Boolean);
  rows.sort((a,b)=>a.date.localeCompare(b.date)||a.time.localeCompare(b.time));
  return {rows,invalid:rows.length!==input.length};
}
export function calendarSchedule(events,timezone){
  if(!Array.isArray(events))return {rows:[],invalid:true};
  const normalized=events.slice(0,500).map(event=>{
    if(!event||typeof event.summary!=="string")return null;
    const parts=event.summary.split("|").map(value=>value.trim());
    const label=Object.fromEntries(LANGUAGES.map((lang,index)=>[lang,parts.length<=LANGUAGES.length?parts[index]||"":index===0?event.summary:""]));
    if(dateOnly(event.start?.date)){
      const end=dateOnly(event.end?.date);
      return {date:event.start.date,time:"",label,endDate:end?datePlus(end,-1):null};
    }
    const instant=timestamp(event.start?.dateTime);
    if(instant===null)return null;
    return {date:localDate(instant,timezone),time:localClock(instant,timezone),label};
  });
  const result=normalizeSchedule(normalized);
  return {...result,invalid:result.invalid||events.length>500};
}
export function dateWindow(rows,today,days,maxRows){
  const end=datePlus(today,Math.max(1,Math.min(14,days))-1);
  if(!end)return {rows:[],past:false};
  const selected=rows.filter(row=>(row.endDate||row.date)>=today&&row.date<=end);
  const past=rows.length>0&&rows.every(row=>(row.endDate||row.date)<today);
  const limit=Math.max(1,Math.min(20,maxRows));
  return {rows:past?rows.slice(-limit):selected.slice(0,limit),past};
}
export function publication(raw,now,timezone,staleDays){
  const day=dateOnly(raw)??(timestamp(raw)!==null?localDate(timestamp(raw),timezone):null);
  const today=localDate(now,timezone);
  return {date:day,stale:!day||!today||day>today||datePlus(day,Math.max(1,Math.min(90,staleDays)))<today};
}

/** One read-only cached GET per selected entity/date horizon, with bounded retry. */
function calendarData(card,widget,now){
  const calendar=widget.entity;
  const timezone=card.timezone;
  const today=localDate(now,timezone);
  const days=Math.max(1,Math.min(14,Number(widget.days)||7));
  if(!today||typeof calendar!=="string"||!/^calendar\.[a-z0-9_]+$/.test(calendar))return {phase:"unavailable",rows:[]};
  const user=card._hass?.user?.id||"anonymous-display";
  if(card.calendarUser!==user){
    card.calendarCache=new Map();card.calendarUser=user;
  }
  card.calendarCache??=new Map();
  const key=[calendar,timezone,today,days].join("|");
  let data=card.calendarCache.get(key);
  if(!data){
    const previous=[...card.calendarCache.entries()].reverse().find(([id,value])=>id.startsWith(calendar+"|"+timezone+"|")&&value.fetchedAt)?.[1];
    data={rows:previous?.rows||[],fetchedAt:previous?.fetchedAt||0,requestAt:0,pending:false,error:Boolean(previous)};
    card.calendarCache.set(key,data);
    if(card.calendarCache.size>24)card.calendarCache.delete(card.calendarCache.keys().next().value);
  }
  const calendarEntity=entityOf(card._hass,calendar);
  if(card.connected&&!calendarEntity){
    card.calendarCache.delete(key);
    return {phase:"unavailable",rows:[]};
  }
  const live=Boolean(usefulState(calendarEntity)&&card.connected);
  const wall=Date.now();
  if(live&&card._hass?.callApi&&!data.pending&&wall-data.requestAt>=(data.error?CALENDAR_RETRY:CALENDAR_REFRESH)){
    data.pending=true;data.requestAt=wall;
    const start=new Date(Date.parse(today+"T00:00:00Z")-DAY).toISOString();
    const end=new Date(Date.parse(today+"T00:00:00Z")+(days+1)*DAY).toISOString();
    const url="calendars/"+encodeURIComponent(calendar)+"?start="+encodeURIComponent(start)+"&end="+encodeURIComponent(end);
    let timer;
    Promise.race([
      Promise.resolve().then(()=>card._hass.callApi("GET",url)),
      new Promise((_,reject)=>{timer=setTimeout(()=>reject(new Error("calendar timeout")),15000);}),
    ]).then(response=>{
      if(!Array.isArray(response))throw new Error("invalid calendar response");
      const result=calendarSchedule(response,timezone);
      data.error=result.invalid;
      if(!result.invalid||result.rows.length){data.rows=result.rows;data.fetchedAt=Date.now();}
    }).catch(error=>{
      data.error=true;
      if([401,403].includes(error?.status)||[401,403].includes(error?.status_code)||error?.code==="unauthorized"){
        for(const [cacheKey,cacheValue] of card.calendarCache.entries()){
          if(cacheKey.startsWith(calendar+"|")){cacheValue.rows=[];cacheValue.fetchedAt=0;}
        }
      }
    }).finally(()=>{
      clearTimeout(timer);data.pending=false;
      if(card.isConnected)card.update();
    });
  }
  if(!data.fetchedAt)return {phase:data.pending?"loading":"unavailable",rows:[]};
  return {phase:!live||data.error||wall-data.fetchedAt>2*CALENDAR_REFRESH?"stale":"ready",rows:data.rows,fetchedAt:data.fetchedAt};
}

function scheduleProjection(card,widget,now){
  const w=words(card),source=widget.source||"manual";
  let rows,phase,metadata;
  if(source==="calendar"){
    const data=calendarData(card,widget,now);
    rows=data.rows;phase=data.phase;
    metadata=data.fetchedAt?w.retrieved+" · "+localStamp(new Date(data.fetchedAt).toISOString(),card):"";
  }else{
    const entity=source==="entity"?entityOf(card._hass,widget.entity):null;
    if(source==="entity"&&!usefulState(entity))return {phase:"unavailable",rows:[]};
    const result=normalizeSchedule(source==="entity"?entity.attributes?.[widget.attribute||"rows"]:widget.manual_rows);
    rows=result.rows;
    const published=publication(source==="entity"?entity.attributes?.[widget.published_attribute||"published_at"]:widget.published_date,
      now,card.timezone,Number(widget.stale_days)||7);
    metadata=published.date?w.published+" · "+published.date:w.unknownPublication;
    phase=result.invalid&&!rows.length?"unavailable":result.invalid||published.stale?"stale":"ready";
  }
  const selected=dateWindow(rows,localDate(now,card.timezone),Number(widget.days)||7,Number(widget.max_rows)||10);
  if(selected.past&&phase==="ready")phase="stale";
  return {phase,metadata,rows:selected.rows};
}

function renderSchedule(card,view,now){
  const w=words(card),projection=scheduleProjection(card,view.widget,now);
  const signature=JSON.stringify([projection,card.language]);
  if(view.signature===signature)return;
  view.signature=signature;
  view.body.replaceChildren();
  const {phase,metadata,rows}=projection;
  view.section.dataset.contentState=phase;
  if(metadata)view.body.append(element("p","content-meta",metadata));
  if(phase!=="ready"){
    const message=phase==="stale"?(view.widget.source==="calendar"?w.staleCalendar:w.stale):phase==="loading"?w.loading:w.unavailable;
    view.body.append(element("p","content-status",message));
  }
  if(rows.length){
    const list=element("div","schedule-list");list.setAttribute("role","list");
    for(const row of rows){
      const line=element("div","schedule-row");line.setAttribute("role","listitem");
      const when=element("span","schedule-when",[row.endDate&&row.endDate!==row.date?row.date+" – "+row.endDate:row.date,row.time||w.allDay].join(" · "));
      when.dir="ltr";
      const title=element("span","schedule-title",localized(row.label,card.language));title.dir="auto";
      line.append(when,title);list.append(line);
    }
    view.body.append(list);
  }else if(phase==="ready"||phase==="stale")view.body.append(element("p","content-meta",w.noRows));
}

function renderFlow(card,view,now){
  const w=words(card);
  const entity=card.entity("shabbat_flow");
  const observed=timestamp(entity?.attributes?.observed_at);
  let state=entity?.state;
  if(state!=="disabled"&&(!["active","inactive"].includes(state)||observed===null||Date.now()-observed>90000||observed-Date.now()>300000))state="unavailable";
  const data=state==="active"||state==="inactive"?entity.attributes:{};
  const signature=JSON.stringify([state,data,card.language,card.timezone,card.config.hour12,Number(view.widget.max_rows)]);
  if(signature===view.signature)return;
  view.signature=signature;
  view.section.dataset.contentState=state;
  view.body.replaceChildren();
  view.body.append(element("strong","content-status",state==="disabled"?w.disabled:state==="unavailable"?w.planUnavailable:planStatus(state,card.language)));
  if(state!=="active"&&state!=="inactive")return;
  if(data.plan_status==="approved")view.body.append(element("p","content-meta",w.approved));
  if(data.start&&data.end)view.body.append(element("p","content-meta",w.period+" · "+localStamp(data.start,card)+" – "+localStamp(data.end,card)));
  const next=data.next_change;
  if(next){
    const title=localized(next.label,card.language)||w.device;
    const line=element("p","flow-next",[w.next+": "+title,actionName(next.action,w),localStamp(next.at,card),next.conditional?w.conditional:""].filter(Boolean).join(" · "));
    line.dir="auto";view.body.append(line);
  }else if(state==="active")view.body.append(element("p","content-meta",w.noChanges));
  const limit=Math.max(0,Math.min(12,Number(view.widget.max_rows??5)));
  if(limit&&data.plan_status){
    if(!data.timeline_available){view.body.append(element("p","content-meta",w.timelineUnavailable));return;}
    const list=element("div","schedule-list");list.setAttribute("role","list");
    for(const item of (Array.isArray(data.timeline)?data.timeline:[]).slice(0,limit)){
      if(timestamp(item?.at)===null)continue;
      const row=element("div","schedule-row");row.setAttribute("role","listitem");
      row.append(element("span","schedule-when",localStamp(item.at,card)),
        element("span","schedule-title",[localized(item.label,card.language)||w.device,actionName(item.action,w),item.conditional?w.conditional:""].filter(Boolean).join(" · ")));
      list.append(row);
    }
    if(list.childElementCount)view.body.append(element("p","content-meta",w.timeline),list);
  }
}

export function localArtwork(path,base){
  if(typeof path!=="string"||!path.startsWith("/local/")||/[\s\\?#%]/.test(path)||
    path.slice(7).split("/").some(part=>!part||part==="."||part==="..")||
    !/\.(?:png|jpe?g|webp|svg|gif|avif)$/i.test(path))return null;
  return safeImageUrl(path,base);
}
const ICONS={light:"mdi:lightbulb",switch:"mdi:power-socket",climate:"mdi:thermostat",fan:"mdi:fan",
  binary_sensor:"mdi:motion-sensor",lock:"mdi:lock",cover:"mdi:window-shutter",sensor:"mdi:gauge",media_player:"mdi:speaker"};
export function markerState(entity){
  const state=usefulState(entity);
  if(!state)return {state:null,tone:"unavailable"};
  if(state==="on"||state==="open"||state==="unlocked")return {state,tone:"on"};
  if(state==="off"||state==="closed"||state==="locked")return {state,tone:"off"};
  return {state,tone:"neutral"};
}
function buildBlueprint(view){
  const map=element("div","blueprint-map");
  map.dir="ltr";map.hidden=true;
  map.setAttribute("role","group");
  const image=element("img","blueprint-art");image.alt="";image.draggable=false;
  const status=element("p","content-status");
  map.append(image);view.body.append(status,map);
  view.map=map;view.art=image;view.status=status;view.markers=[];
  if(view.widget.source==="floorplan"){
    map.inert=true;
    map.replaceChildren();
    return;
  }
  image.addEventListener("load",()=>{
    if(!image.naturalWidth||image.currentSrc!==view.source)return;
    map.hidden=false;status.hidden=true;view.section.dataset.contentState="ready";
  });
  image.addEventListener("error",()=>{
    map.hidden=true;status.hidden=false;status.textContent=view.errorText;view.section.dataset.contentState="unavailable";
  });
  for(const marker of (Array.isArray(view.widget.markers)?view.widget.markers:[]).slice(0,40)){
    if(!marker||typeof marker.entity!=="string"||!Number.isFinite(marker.x)||!Number.isFinite(marker.y))continue;
    const x=Math.max(0,Math.min(100,marker.x)),y=Math.max(0,Math.min(100,marker.y));
    const root=element("div","blueprint-marker");
    root.style.left=x+"%";root.style.top=y+"%";
    root.style.transform="translate("+(x===0?0:x===100?-100:-50)+"%, "+(y===0?0:y===100?-100:-50)+"%)";
    root.dataset.entity=marker.entity;
    const icon=element("ha-icon","marker-icon");
    const overlay=element("img","marker-overlay");overlay.alt="";overlay.draggable=false;overlay.hidden=true;
    overlay.addEventListener("error",()=>{overlay.hidden=true;});
    const caption=element("span","marker-caption");
    root.append(overlay,icon,caption);map.append(root);
    if(marker.mode==="image")root.style.width=Math.max(2,Math.min(100,Number(marker.image_width)||15))+"%";
    view.markers.push({marker,root,icon,overlay,caption});
  }
}
function renderBlueprint(card,view){
  const w=words(card);
  view.errorText=w.showMissing;
  if(!view.status.hidden)view.status.textContent=view.section.dataset.contentState==="loading"?w.loadingMap:w.showMissing;
  view.map.setAttribute("aria-label",view.widget.label||w.blueprint);
  const entity=entityOf(card._hass,view.widget.entity);
  const src=view.widget.source==="entity"?
    usefulState(entity)&&safeImageUrl(entity.attributes?.entity_picture,location.href):
    localArtwork(view.widget.image_path,location.href);
  if(src!==view.source){
    view.source=src;
    view.map.hidden=true;view.status.hidden=false;
    view.status.textContent=src?w.loadingMap:w.showMissing;
    view.section.dataset.contentState=src?"loading":"unavailable";
    if(src)view.art.src=src;else view.art.removeAttribute("src");
  }
  for(const {marker,root,icon,overlay,caption} of view.markers){
    const entity=entityOf(card._hass,marker.entity);
    const {state,tone}=markerState(entity);
    const text=state===null?w.unavailable:actionName(state,w);
    const title=marker.label||entity?.attributes?.friendly_name||marker.entity;
    root.dataset.tone=tone;
    root.setAttribute("aria-label",[title,text].join(" · "));
    icon.setAttribute("icon",/^mdi:[a-z0-9-]+$/.test(marker.icon||"")?marker.icon:ICONS[marker.entity.split(".")[0]]||"mdi:circle-outline");
    icon.hidden=marker.mode==="label"||marker.mode==="image";
    caption.textContent=marker.mode==="icon"?text:[title,text].join(" · ");
    caption.dir="auto";
    const overlaySrc=marker.mode==="image"&&tone==="on"?localArtwork(marker.on_image,location.href):
      marker.mode==="image"&&tone==="off"?localArtwork(marker.off_image,location.href):null;
    if(overlaySrc!==overlay.dataset.source){
      overlay.dataset.source=overlaySrc||"";
      if(overlaySrc){overlay.src=overlaySrc;overlay.hidden=false;}
      else{overlay.hidden=true;overlay.removeAttribute("src");}
    }
  }
}

export function createContentWidget(widget){
  const section=element("section","custom-widget optional-content");
  section.dataset.width=widget.width==="half"?"half":"full";
  section.dataset.widget=widget.type;
  const label=element("small","content-heading");
  const body=element("div","content-body");section.append(label,body);
  const view={widget,section,label,body,content:true};
  if(widget.type==="blueprint")buildBlueprint(view);
  return view;
}
export function renderContentWidget(card,view,now){
  const w=words(card);
  view.label.textContent=view.widget.label||w[view.widget.type==="shabbat_flow"?"flow":view.widget.type];
  if(view.widget.type==="shabbat_flow")renderFlow(card,view,now);
  else if(view.widget.type==="synagogue")renderSchedule(card,view,now);
  else if(view.widget.source==="floorplan")renderFloorplan(card,view,w);
  else renderBlueprint(card,view);
}

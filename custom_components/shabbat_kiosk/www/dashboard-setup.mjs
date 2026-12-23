/** Guided creation uses Home Assistant's own authenticated Lovelace commands. */
export const KIOSK_RESOURCE="/shabbat_kiosk/static/shabbat-kiosk-card.js";

function slug(value){return String(value).toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"");}
function stable(value){
  if(Array.isArray(value))return "["+value.map(stable).join(",")+"]";
  if(value&&typeof value==="object")return "{"+Object.keys(value).sort().map(key=>JSON.stringify(key)+":"+stable(value[key])).join(",")+"}";
  return JSON.stringify(value);
}

export function dashboardPlan({title,urlPath,profiles,targets={},includeTargets=true,sidebar=true,adminOnly=false,settingsEntity=null}){
  const name=String(title||"").trim();
  if(!name||name.length>80)throw new Error("Enter a dashboard title (1–80 characters).");
  if(!/^[a-z0-9]+(?:-[a-z0-9]+)+$/.test(urlPath)||urlPath.length>64)throw new Error("Use a unique URL path with lowercase letters, digits and at least one hyphen.");
  if(!Array.isArray(profiles)||!profiles.length)throw new Error("Configure at least one display profile.");
  const paths=new Set(),views=[],links=[];
  function add(label,base,profile,target){
    let path=base||"display";
    for(let suffix=2;paths.has(path);suffix++)path=base+"-"+suffix;
    paths.add(path);
    const card={type:"custom:shabbat-kiosk-display",profile};
    if(target)card.target=target;
    if(settingsEntity&&settingsEntity!=="sensor.shabbat_kiosk_settings")card.settings_entity=settingsEntity;
    views.push({title:label,path,type:"panel",cards:[card]});
    links.push({title:label,profile,target:target||null,url:"/"+urlPath+"/"+path});
  }
  for(const profile of profiles)add(profile,"profile-"+slug(profile),profile,null);
  if(includeTargets)for(const [id,config] of Object.entries(targets)){
    if(profiles.includes(config.profile))add(config.label||id,"target-"+slug(id),config.profile,id);
  }
  return {
    metadata:{url_path:urlPath,title:name,icon:"mdi:candle",show_in_sidebar:Boolean(sidebar),require_admin:Boolean(adminOnly),mode:"storage"},
    config:{title:name,views},links,
  };
}

function resourceKind(item){return item.type||item.res_type;}
function matchesResource(item){return typeof item.url==="string"&&item.url.split("?")[0]===KIOSK_RESOURCE;}
function notFound(error){return error?.code==="config_not_found";}
async function existingConfig(ws,path){
  try{return await ws({type:"lovelace/config",url_path:path,force:true});}
  catch(error){if(notFound(error))return null;throw error;}
}

/** A retry may complete only the dashboard ID created by this wizard. */
export async function provisionDashboard(ws,plan,pending=null){
  const path=plan.metadata.url_path;
  const dashboards=await ws({type:"lovelace/dashboards/list"});
  const existing=dashboards.find(item=>item.url_path===path);
  if(existing&&(!pending||existing.id!==pending.id||pending.path!==path)){
    return {status:"conflict",path};
  }
  if(pending&&(!existing||existing.id!==pending.id)){
    return {status:"conflict",path};
  }
  const info=await ws({type:"lovelace/info"});
  const resources=await ws({type:"lovelace/resources"}); // Load storage before create.
  const matches=resources.filter(matchesResource);
  if(matches.some(item=>resourceKind(item)!=="module"))return {status:"resource_conflict",path};
  if(!matches.length){
    if(info.resource_mode!=="storage")return {status:"manual",path};
    await ws({type:"lovelace/resources/create",url:KIOSK_RESOURCE,res_type:"module"});
  }
  let created=pending;
  if(!created){
    const item=await ws({type:"lovelace/dashboards/create",...plan.metadata});
    created={id:item.id,path};
  }
  try{
    const config=await existingConfig(ws,path);
    if(config){
      return stable(config)===stable(plan.config)?{status:"created",path}:{status:"conflict",path};
    }
    await ws({type:"lovelace/config/save",url_path:path,config:plan.config});
    return {status:"created",path};
  }catch(error){
    // A lost response may follow a successful save. A retry checks the exact
    // newly created dashboard rather than overwriting any existing views.
    try{
      const config=await existingConfig(ws,path);
      if(config)return stable(config)===stable(plan.config)?{status:"created",path}:{status:"conflict",path};
    }catch{}
    return {status:"pending",path,pending:created,error:String(error?.message||error)};
  }
}

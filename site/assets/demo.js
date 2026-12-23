import "../custom_components/shabbat_kiosk/www/shabbat-kiosk-card.js";
if(!customElements.get("ha-icon")){
  const visual={"mdi:candle":"🕯","mdi:home-outline":"⌂","mdi:map-marker-radius-outline":"◎","mdi:gesture-tap":"☝",
    "mdi:weather-partly-cloudy":"⛅","mdi:weather-sunny":"☀","mdi:weather-night":"☾","mdi:alert-outline":"⚠",
    "mdi:shield-alert-outline":"⚠","mdi:shield-check-outline":"✓","mdi:alert-circle-outline":"ⓘ","mdi:lightbulb":"●","mdi:fan":"◉"};
  customElements.define("ha-icon",class extends HTMLElement{
    static observedAttributes=["icon"];
    connectedCallback(){this.draw();}
    attributeChangedCallback(){this.draw();}
    draw(){this.textContent=visual[this.getAttribute("icon")]||"•";this.setAttribute("aria-hidden","true");}
  });
}
const kiosk=document.getElementById("kiosk");
const candle=Date.parse("2026-01-02T16:24:00+02:00");
let now=candle-45*60000,theme="dark",language="en",countdown=false,phase="idle";
const state=(value,attributes={})=>({state:value,attributes});
const states={
  "sensor.example_candles":state("2026-01-02T16:24:00+02:00"),"sensor.example_end":state("2026-01-03T17:28:00+02:00"),
  "sensor.example_date":state("14 Tevet 5786"),"sensor.example_parasha":state("Vayechi"),
  "weather.example":state("partlycloudy",{temperature:16,temperature_unit:"°C"}),
  "binary_sensor.example_home":state("off"),"binary_sensor.example_all":state("off"),"binary_sensor.example_issur":state("off"),
  "sensor.example_alert":state("normal",{source_available:true}),"sensor.example_simulation":state("idle"),
  "image.example_plan":state("ready",{entity_picture:new URL("fixture-floorplan.png",import.meta.url).href}),
  "light.example_room":state("on",{friendly_name:"Living area"}),"switch.example_fan":state("off",{friendly_name:"Hall fan"}),
};
const widgets=[
  {type:"times",width:"full"},
  {type:"blueprint",source:"entity",entity:"image.example_plan",width:"half",markers:[
    {entity:"light.example_room",x:25,y:30,mode:"both",label:"Lights",icon:"mdi:lightbulb"},
    {entity:"switch.example_fan",x:75,y:70,mode:"both",label:"Fan",icon:"mdi:fan"},
  ]},
  {type:"synagogue",source:"manual",width:"half",published_date:"2026-01-01",days:2,max_rows:4,stale_days:7,
    manual_rows:"2026-01-02 | 16:35 | Mincha | מנחה | Min’ha | Minjá | Минха | منחה\n2026-01-02 | 17:05 | Kabbalat Shabbat | קבלת שבת\n2026-01-03 | 08:30 | Shacharit | שחרית\n2026-01-03 | 16:15 | Mincha | מנחה"},
  {type:"shabbat_flow",max_rows:0,width:"half"},{type:"calendar",width:"half"},
];
kiosk.now=()=>now;
function draw(){
  states["sensor.example_flow"]=state("active",{observed_at:new Date().toISOString(),plan_status:"armed",
    start:"2026-01-02T16:00:00+02:00",end:"2026-01-03T17:28:00+02:00",next_change:{at:"2026-01-02T21:30:00+02:00",label:{en:"Living area lights",he:"אורות הסלון"},action:"off"}});
  states["sensor.example_simulation"]=state(phase,{test:true,show_on_kiosk:true,expires_at:now/1000+3600});
  kiosk.setConfig({title:"",theme,language,profile:"site-fixture",preview:true,settings_entity:false,timezone:"Asia/Jerusalem",
    widgets,countdown:{enabled:countdown},entities:{weather:"weather.example",hebrew_date:"sensor.example_date",parasha:"sensor.example_parasha",
      candle_lighting:"sensor.example_candles",havdalah:"sensor.example_end",home_alert:"binary_sensor.example_home",all_alert:"binary_sensor.example_all",
      issur_melacha:"binary_sensor.example_issur",alert_phase:"sensor.example_alert",simulation:"sensor.example_simulation",shabbat_flow:"sensor.example_flow"}});
  kiosk.hass={connected:true,language,states};
}
for(const btn of document.querySelectorAll("[data-kind]"))btn.addEventListener("click",()=>{phase=btn.dataset.kind;draw();});
document.getElementById("theme").addEventListener("click",()=>{theme=theme==="dark"?"light":"dark";draw();});
document.getElementById("language").addEventListener("change",event=>{language=event.target.value;draw();});
document.getElementById("countdown").addEventListener("click",()=>{countdown=!countdown;phase="idle";now=candle-(countdown?45*60000-18000:45*60000);draw();});
draw();

setInterval(draw,30000);

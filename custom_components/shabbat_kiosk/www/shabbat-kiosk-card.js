import {
  nightBrightness, publishedTimes, timestamp, countdownRemaining, canChangeTheme,
  entityOf, usefulState, formatTime, formatDate, selectPresentation, resolveDisplayConfig, planStatus, safeImageUrl,
} from "./kiosk-core.mjs";
import {TIME_SOURCES, selectedLanguage, rtl, localizedWords, weatherText} from "./localization.mjs";
import {disposeFloorplan} from "./floorplan.mjs";
import {isContentWidget, createContentWidget, renderContentWidget} from "./content-widgets.mjs";
import "./shabbat-kiosk-admin.js";
import "./shabbat-kiosk-manager.js";

const WORDS = {
  en: {
    title: "Shabbat Kiosk", home: "Oref Alert HOME", all: "Oref Alert All Areas",
    observance: "Issur Melacha", on: "On", off: "Off", unavailable: "Unavailable",
    safe: "Safe", alert: "Alert", warning: "Warning", active: "No active report",
    candles: "Candle lighting", end: "Shabbat ends", countdown: "Candle lighting in",
    min: "min", weather: "Outside weather", clock: "Current time",
    dark: "Switch to dark mode", light: "Switch to light mode", locked: "Theme locked",
    warningTitle: "Oref advance warning · HOME", shelterTitle: "Shelter alert · HOME",
    alertTitle: "Oref alert · HOME", clearTitle: "Oref all-clear · HOME",
    unknownTitle: "Oref status unavailable · HOME", warningDetail: "Advance warning in your area",
    awaiting: "Awaiting verified all-clear", offline: "Source unavailable",
    unknownDetail: "Alert information cannot be verified", clearDetail: "Simulated clearance",
    simulation: "SIMULATION · NOT LIVE", dateLabel: "Hebrew date", parasha: "Parasha",
    holiday: "Observance", nextChange: "Next planned change",
    restoreDisplay:"Restore fullscreen", activate:"Activate fullscreen and keep-awake", deactivate:"Deactivate fullscreen and keep-awake",
    entity:"Status", notice:"Notice", schedule:"Schedule", plan:"Plan status", image:"Image",
  },
  he: {
    title: "מסך שבת", home: "התרעות פיקוד העורף בבית", all: "התרעות בכל האזורים",
    observance: "איסור מלאכה", on: "פעיל", off: "כבוי", unavailable: "לא זמין",
    safe: "אין התרעה", alert: "התרעה", warning: "התרעה מקדימה", active: "אין דיווח פעיל",
    candles: "הדלקת נרות", end: "צאת שבת", countdown: "הדלקת נרות בעוד",
    min: "דק׳", weather: "מזג אוויר בחוץ", clock: "השעה הנוכחית",
    dark: "מעבר למצב כהה", light: "מעבר למצב בהיר", locked: "שינוי מצב תצוגה נעול",
    warningTitle: "התרעה מקדימה · הבית", shelterTitle: "התרעה · הבית",
    alertTitle: "התרעת פיקוד העורף · הבית", clearTitle: "סיום האירוע · הבית",
    unknownTitle: "מצב התרעות לא זמין · הבית", warningDetail: "התרעה מקדימה באזור הבית",
    awaiting: "ממתינים להודעת סיום מאומתת", offline: "מקור המידע לא זמין",
    unknownDetail: "אין אפשרות לאמת את המידע", clearDetail: "הדמיית סיום האירוע",
    simulation: "הדמיה בלבד · לא התרעה אמיתית", dateLabel: "תאריך עברי", parasha: "פרשה",
    holiday: "חג או מועד", nextChange: "השינוי המתוכנן הבא",
    restoreDisplay:"חזרה למסך מלא", activate:"הפעלת מסך מלא ושמירה על המסך", deactivate:"ביטול מסך מלא ושמירה על המסך",
    entity:"מצב", notice:"הודעה", schedule:"לוח זמנים", plan:"מצב התוכנית", image:"תמונה",
  },
};

const WEATHER = {
  "clear-night":["mdi:weather-night","Clear night","לילה בהיר"],
  cloudy:["mdi:weather-cloudy","Cloudy","מעונן"],
  exceptional:["mdi:alert-circle-outline","Exceptional","חריג"],
  fog:["mdi:weather-fog","Fog","ערפל"],
  hail:["mdi:weather-hail","Hail","ברד"],
  lightning:["mdi:weather-lightning","Lightning","ברקים"],
  "lightning-rainy":["mdi:weather-lightning-rainy","Thunderstorms","סופות רעמים"],
  partlycloudy:["mdi:weather-partly-cloudy","Partly cloudy","מעונן חלקית"],
  pouring:["mdi:weather-pouring","Heavy rain","גשם כבד"],
  rainy:["mdi:weather-rainy","Rain","גשם"],
  snowy:["mdi:weather-snowy","Snow","שלג"],
  "snowy-rainy":["mdi:weather-snowy-rainy","Sleet","גשם ושלג"],
  sunny:["mdi:weather-sunny","Sunny","שמשי"],
  windy:["mdi:weather-windy","Windy","רוחות"],
  "windy-variant":["mdi:weather-windy-variant","Windy","רוחות"],
};

export class ShabbatKioskDisplay extends HTMLElement {
  setConfig(config) {
    if (!config || typeof config !== "object" || Array.isArray(config)) throw new Error("Configure the Shabbat Kiosk display.");
    this.rawConfig = config;
    this.lastHeartbeat = 0;
    this.settingsDefaults = {};
    this.resolveConfig();
    if (!this.shadowRoot) this.build();
    this.update();
  }

  resolveConfig() {
    if (!this.rawConfig) return;
    const settingsId = this.rawConfig.settings_entity === false
      ? null
      : this.rawConfig.settings_entity || "sensor.shabbat_kiosk_settings";
    const settings = entityOf(this._hass, settingsId);
    if (settings?.state === "ready" && settings.attributes?.display) {
      this.settingsDefaults = settings.attributes.display;
    }
    const previousAlert = this.config?.entities?.alert_phase;
    this.config = resolveDisplayConfig(this.rawConfig, this.settingsDefaults);
    if (previousAlert && previousAlert !== this.config.entities.alert_phase) this.urgency = null;
    const key = "shabbat-kiosk.theme." + this.config.profile;
    const preferred = this.config.theme === "dark" ? "dark" : "light";
    if (this.themeKey !== key || this.defaultTheme !== preferred) {
      this.themeKey = key;
      this.defaultTheme = preferred;
      this.theme = preferred;
      try {
        const saved = this.config.preview ? null : localStorage.getItem(key);
        if (saved === "dark" || saved === "light") this.theme = saved;
      } catch {}
    }
  }

  build() {
    this.attachShadow({mode:"open"});
    this.shadowRoot.innerHTML = `
      <style>
        :host{display:block;container-type:inline-size;font-family:system-ui,-apple-system,BlinkMacSystemFont,sans-serif}
        ha-card{
          --page:#f6f8f5;--surface:white;--ink:#233a49;--muted:#52666e;--line:#dae4e4;
          --tile:#e4ebe3;--tile-label:#506454;--ink-blue:#206294;--warning:#875715;
          --success:#246b43;--success-bg:#e5f2e7;--danger:#b62829;--danger-bg:#ffe5e5;
          --warning-bg:#f7e9c9;--neutral:#596a73;--neutral-bg:#e9edf0;
          color:var(--ink);background:var(--page);border:0;border-radius:0;
          padding:clamp(12px,1.6vw,28px);box-sizing:border-box;display:grid;gap:clamp(12px,1.4vw,22px)
        }
        :host(:fullscreen){overflow:auto;background:var(--primary-background-color,#f6f8f5)}
        :host(:fullscreen) ha-card{min-height:100vh;align-content:start}
        ha-card[data-theme="dark"]{
          color-scheme:dark;--page:#131a20;--surface:#1e2831;--ink:#f0f4f4;--muted:#b4c4cc;--line:#394952;
          --tile:#253a35;--tile-label:#b5cbc0;--ink-blue:#98c9ff;--warning:#ffd28b;
          --success:#9cdbad;--success-bg:#233d31;--danger:#ffb0b1;--danger-bg:#512629;
          --warning-bg:#49371f;--neutral:#d1dbe0;--neutral-bg:#303e46;
        }
        h1,p{margin:0}header{display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:center;gap:clamp(10px,1.5vw,22px);border-bottom:1px solid var(--line);padding-bottom:12px}
        .header-left{min-width:0}.heading{display:flex;align-items:center;gap:10px}.heading ha-icon{--mdc-icon-size:clamp(28px,3vw,50px);color:var(--ink-blue)}
        h1{font-size:calc(clamp(22px,2.7vw,47px)*var(--font-scale,1));font-weight:680;line-height:1.12;letter-spacing:-.035em}
        .date{font-size:clamp(12px,1.3vw,21px);color:var(--muted);margin-top:5px}
        .badges{display:flex;flex-wrap:wrap;align-items:center;gap:6px;margin-top:10px}
        .badge{display:flex;align-items:center;gap:6px;border:1px solid var(--line);border-radius:999px;padding:5px 9px;background:var(--neutral-bg);color:var(--neutral);white-space:nowrap;font-size:clamp(11px,1.15vw,17px);line-height:1.15}
        .badge ha-icon{--mdc-icon-size:clamp(15px,1.6vw,22px)}.badge small{display:block;font-size:.83em}.badge strong{display:block;margin-top:2px}
        .badge[data-tone="safe"]{background:var(--success-bg);color:var(--success)}.badge[data-tone="alert"]{background:var(--danger-bg);color:var(--danger);border-color:currentColor}
        .badge[data-tone="warning"],.badge[data-tone="unavailable"]{background:var(--warning-bg);color:var(--warning)}
        .header-right{display:flex;flex-wrap:wrap;align-items:center;justify-content:flex-end;gap:clamp(8px,1.7vw,28px)}.weather{display:flex;align-items:center;gap:8px;white-space:nowrap;color:var(--muted)}
        .weather ha-icon{--mdc-icon-size:clamp(30px,4vw,64px);color:var(--ink-blue)}.weather strong{font-size:calc(clamp(21px,2.8vw,46px)*var(--font-scale,1));color:var(--ink);display:block;line-height:1.05;font-weight:650}.weather small{font-size:clamp(10px,1.15vw,17px)}
        .clock-area{position:relative;display:grid;align-items:center;justify-items:center;direction:ltr;min-width:0}
        .clock{font-size:calc(clamp(38px,6.1vw,110px)*var(--font-scale,1));line-height:1.06;font-weight:690;letter-spacing:-.045em;font-variant-numeric:tabular-nums;white-space:nowrap;grid-area:1/1}
        .clock-area[data-countdown] .clock{visibility:hidden}
        .countdown{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;line-height:1;color:var(--warning);white-space:nowrap;gap:3px}
        .countdown small{font-weight:650;font-size:clamp(12px,1.45vw,24px)}.countdown strong{font-size:clamp(25px,4vw,76px);font-variant-numeric:tabular-nums;letter-spacing:-.045em}
        button{height:38px;width:38px;display:grid;place-items:center;border-radius:50%;border:1px solid var(--line);background:var(--surface);color:var(--ink);cursor:pointer}
        #restoreDisplay{width:auto;min-height:38px;height:auto;padding:8px 12px;border-radius:8px;font:inherit;justify-self:center}
        button:disabled{opacity:.5;cursor:default}button:focus-visible{outline:2px solid var(--ink-blue);outline-offset:3px}
        .widget-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:clamp(10px,1.4vw,20px)}
        .widget-grid>*{min-width:0;grid-column:1/-1}
        .widget-grid>[data-width="half"]{grid-column:auto}
        .custom-widget{display:grid;gap:8px;background:var(--surface);border:1px solid var(--line);border-radius:10px;padding:clamp(12px,1.6vw,24px)}
        .custom-widget small{color:var(--muted);font-size:calc(clamp(12px,1.3vw,19px)*var(--font-scale,1))}
        .custom-widget strong{white-space:pre-wrap;overflow-wrap:anywhere;font-size:calc(clamp(16px,2.1vw,32px)*var(--font-scale,1));font-weight:630}
        .custom-widget img{display:block;width:100%;max-height:60vh;object-fit:contain;border-radius:6px}
        .optional-content{align-content:start}.content-body{display:grid;gap:8px;min-width:0}
        .content-meta{font-size:calc(clamp(12px,1.25vw,18px)*var(--font-scale,1));color:var(--muted);overflow-wrap:anywhere}
        .content-status{font-size:calc(clamp(15px,1.8vw,26px)*var(--font-scale,1));font-weight:650;overflow-wrap:anywhere}
        [data-content-state="active"] .content-status{color:var(--success)}
        [data-content-state="inactive"] .content-status{color:var(--neutral)}
        [data-content-state="unsupported"] .content-status,[data-content-state="stale"] .content-status,[data-content-state="unavailable"] .content-status{color:var(--warning)}
        .flow-next{font-size:calc(clamp(14px,1.5vw,22px)*var(--font-scale,1));font-weight:600;overflow-wrap:anywhere}
        .schedule-list{display:grid;gap:6px}
        .schedule-row{display:grid;grid-template-columns:minmax(105px,.85fr) minmax(0,1.15fr);align-items:baseline;gap:10px;padding:8px 10px;background:var(--tile);border-radius:7px}
        .schedule-when{font-size:calc(clamp(12px,1.25vw,18px)*var(--font-scale,1));font-variant-numeric:tabular-nums;color:var(--tile-label);overflow-wrap:anywhere}
        .schedule-title{font-size:calc(clamp(14px,1.5vw,23px)*var(--font-scale,1));font-weight:650;overflow-wrap:anywhere}
        .blueprint-map{position:relative;overflow:hidden;pointer-events:none;user-select:none;isolation:isolate;border-radius:8px}
        .blueprint-map .blueprint-art{display:block;width:100%;height:auto;max-height:none;object-fit:fill;border-radius:0}
        .blueprint-marker{position:absolute;display:grid;justify-items:center;gap:2px;max-width:96%;pointer-events:none}
        .blueprint-marker .marker-overlay{width:100%;height:auto;max-height:none;object-fit:contain;border-radius:0}
        .marker-icon{color:var(--neutral);background:var(--surface);border:1px solid currentColor;border-radius:50%;padding:4px;--mdc-icon-size:clamp(16px,2.1vw,32px)}
        .marker-caption{display:block;background:var(--neutral-bg);color:var(--neutral);border:1px solid var(--line);border-radius:5px;padding:2px 4px;text-align:center;font-size:clamp(9px,1.05vw,15px);line-height:1.15;font-weight:600;overflow-wrap:anywhere}
        .blueprint-marker[data-tone="on"] .marker-icon,.blueprint-marker[data-tone="on"] .marker-caption{background:var(--success-bg);color:var(--success)}
        .blueprint-marker[data-tone="unavailable"] .marker-icon,.blueprint-marker[data-tone="unavailable"] .marker-caption{background:var(--warning-bg);color:var(--warning)}
        @container(max-width:400px){.schedule-row{grid-template-columns:1fr;gap:3px}}
        @media(max-width:650px){.widget-grid>[data-width="half"]{grid-column:1/-1}}
        .time-source{grid-column:1/-1;font-weight:650;overflow-wrap:anywhere}
        .time-source[data-warning="true"]{background:var(--warning-bg);color:var(--warning);padding:10px 14px;border-inline-start:6px solid currentColor;border-radius:6px;font-size:clamp(17px,1.8vw,30px)}
        .tiles{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}
        .tile{background:var(--tile);padding:clamp(12px,1.6vw,24px);border-radius:10px;display:grid;gap:4px;min-width:0}
        .tile small{font-size:clamp(12px,1.3vw,19px);color:var(--tile-label)}.tile strong{font-size:calc(clamp(24px,3.8vw,54px)*var(--font-scale,1));font-weight:680;line-height:1.1;color:var(--ink);font-variant-numeric:tabular-nums}
        .calendar{background:var(--surface);border:1px solid var(--line);border-radius:10px;padding:clamp(12px,1.6vw,24px);display:grid;grid-template-columns:repeat(auto-fit,minmax(155px,1fr));gap:14px}
        .calendar span{display:grid;gap:4px;min-width:0}.calendar small{color:var(--muted);font-size:clamp(12px,1.1vw,17px)}.calendar strong{font-size:calc(clamp(16px,1.8vw,28px)*var(--font-scale,1));overflow-wrap:anywhere}
        [hidden]{display:none!important}
        header[data-phase]{border:1px solid var(--alert-border);border-radius:12px;background:var(--alert-background);color:var(--alert-ink);--ink:var(--alert-ink);--muted:var(--alert-muted);--ink-blue:var(--alert-ink);--line:var(--alert-border);padding:clamp(10px,1.25vw,22px)}
        header[data-phase="warning"],header[data-phase="unavailable"]{--alert-background:#f4b83f;--alert-border:#d19a27;--alert-ink:#2b1c08;--alert-muted:#57380d;--test-bg:#ffebae;--test-ink:#402a09}
        header[data-phase="shelter"],header[data-phase="alert"]{--alert-background:#b92532;--alert-border:#d35a63;--alert-ink:white;--alert-muted:#ffe0e4;--test-bg:#ffe4e5;--test-ink:#801923}
        header[data-phase="all_clear"]{--alert-background:#cef0d9;--alert-border:#8bc7a0;--alert-ink:#154b2a;--alert-muted:#275c3b;--test-bg:#e6f7eb;--test-ink:#154b2a}
        ha-card[data-theme="dark"] header[data-phase="warning"],ha-card[data-theme="dark"] header[data-phase="unavailable"]{--alert-background:#704708;--alert-border:#b7822e;--alert-ink:#ffebbb;--alert-muted:#ffdb91;--test-bg:#3f2c0a;--test-ink:#ffdf9e}
        ha-card[data-theme="dark"] header[data-phase="shelter"],ha-card[data-theme="dark"] header[data-phase="alert"]{--alert-background:#8b1826;--alert-border:#d05d68;--alert-ink:white;--alert-muted:#ffd5d9;--test-bg:#4a111b;--test-ink:#ffd4d9}
        ha-card[data-theme="dark"] header[data-phase="all_clear"]{--alert-background:#204b33;--alert-border:#46825d;--alert-ink:#ddf8e4;--alert-muted:#b7e8c4;--test-bg:#183b28;--test-ink:#ddf8e4}
        header[data-phase] button{background:var(--test-bg);color:var(--test-ink)}
        header[data-phase] .badge[data-tone="alert"],header[data-phase] .badge[data-tone="warning"]{background:var(--test-bg);color:var(--test-ink)}
        .banner{grid-column:1/-1;display:flex;justify-content:space-between;align-items:center;gap:12px;border-bottom:1px solid var(--alert-border);padding-bottom:12px}
        .banner-content{display:flex;align-items:center;gap:10px}.banner-content ha-icon{--mdc-icon-size:clamp(25px,3.4vw,52px);flex-shrink:0}.banner strong{display:block;font-size:clamp(20px,2.8vw,42px);line-height:1.12;letter-spacing:-.035em}.banner p{font-size:clamp(12px,1.3vw,21px);color:var(--alert-muted);margin-top:3px;overflow-wrap:anywhere}
        .sim-label{flex-shrink:0;background:var(--test-bg);color:var(--test-ink);border:1px solid currentColor;border-radius:6px;padding:6px 10px;font-weight:750;letter-spacing:.02em;font-size:clamp(10px,1vw,16px)}
        @media(max-width:800px){.header-right{gap:8px}.badge{padding:4px 6px}.weather small{white-space:normal;max-width:75px}button{width:34px;height:34px}}
        @media(max-width:650px){header{grid-template-columns:minmax(0,1fr)}.header-right{justify-content:space-between}.clock{font-size:calc(clamp(42px,10vw,68px)*var(--font-scale,1))}.banner{gap:6px}.sim-label{font-size:10px;max-width:85px;white-space:normal;text-align:center}.banner strong{font-size:18px}.tiles{gap:8px}}
        @supports (width:1cqw){
          .clock{font-size:calc(clamp(32px,6.1cqw,110px)*var(--font-scale,1))}
          h1{font-size:calc(clamp(20px,2.7cqw,47px)*var(--font-scale,1))}
          .weather strong{font-size:calc(clamp(20px,2.8cqw,46px)*var(--font-scale,1))}
          .tile strong{font-size:calc(clamp(23px,3.8cqw,54px)*var(--font-scale,1))}
        }
        @container(max-width:650px){
          header{grid-template-columns:minmax(0,1fr)}
          .header-right{justify-content:space-between}
          .clock{font-size:calc(clamp(34px,9cqw,68px)*var(--font-scale,1))}
          .widget-grid>[data-width="half"]{grid-column:1/-1}
          .tiles{gap:8px}.banner strong{font-size:18px}
        }
      </style>
      <ha-card>
        <header id="header">
          <div class="banner" id="banner" hidden>
            <div class="banner-content"><ha-icon id="alertIcon" icon="mdi:alert-outline"></ha-icon><div><strong id="alertTitle"></strong><p id="alertDetail"></p></div></div>
            <span class="sim-label" id="simLabel" hidden></span>
          </div>
          <div class="header-left">
            <div class="heading"><ha-icon icon="mdi:candle"></ha-icon><div><h1 id="title"></h1><p class="date" id="date"></p></div></div>
            <div class="badges">
              <div class="badge" id="home" hidden><ha-icon icon="mdi:home-outline"></ha-icon><div><small></small><strong></strong></div></div>
              <div class="badge" id="all" hidden><ha-icon icon="mdi:map-marker-radius-outline"></ha-icon><div><small></small><strong></strong></div></div>
              <div class="badge" id="observance"><ha-icon icon="mdi:gesture-tap"></ha-icon><div><small></small><strong></strong></div></div>
            </div>
          </div>
          <div class="header-right">
            <div class="weather" id="weather" hidden><ha-icon id="weatherIcon" icon="mdi:weather-cloudy-question"></ha-icon><div><strong id="temperature"></strong><small id="weatherLabel"></small></div></div>
            <div class="clock-area" id="clockArea">
              <div class="clock" id="clock"></div>
              <div id="countdown" class="countdown" hidden><small id="countdownLabel"></small><strong id="countdownValue"></strong></div>
            </div>
            <button id="activateDisplay" type="button" hidden disabled><ha-icon icon="mdi:fullscreen"></ha-icon></button>
            <button id="themeToggle" type="button" disabled><ha-icon id="themeIcon" icon="mdi:lock-outline"></ha-icon></button>
          </div>
        </header>
        <button id="restoreDisplay" type="button" hidden disabled></button>
        <div class="widget-grid" id="widgetGrid">
        <div class="tiles" id="times">
          <div class="time-source" role="status" id="timeSource" hidden></div>
          <div class="tile"><small id="candlesLabel"></small><strong id="candlesValue" dir="ltr"></strong></div>
          <div class="tile"><small id="endLabel"></small><strong id="endValue" dir="ltr"></strong></div>
        </div>
        <div class="calendar" id="calendar" hidden>
          <span id="hebrewDateRow" hidden><small id="hebrewDateLabel"></small><strong id="hebrewDateValue" dir="auto"></strong></span>
          <span id="parashaRow" hidden><small id="parashaLabel"></small><strong id="parashaValue" dir="auto"></strong></span>
          <span id="holidayRow" hidden><small id="holidayLabel"></small><strong id="holidayValue" dir="auto"></strong></span>
          <span id="nextChangeRow" hidden><small id="nextChangeLabel"></small><strong id="nextChangeValue" dir="auto"></strong></span>
        </div>
        </div>
      </ha-card>`;
    this.el = id => this.shadowRoot.getElementById(id);
    this.el("themeToggle").addEventListener("click", () => this.toggleTheme());
    this.el("activateDisplay").addEventListener("click", () => this.activateDisplay());
    this.el("restoreDisplay").addEventListener("click", () => {
      if (this.canRestore && this.state("issur_melacha")==="off") this.enterFullscreen();
    });
    this.builtinWidgets = {times:this.el("times"),calendar:this.el("calendar")};
  }

  getCardSize() { return 6; }

  set hass(hass) {
    this._hass = hass;
    this.update();
  }

  connectedCallback() {
    this.update();
    if (!this.timer) this.timer = setInterval(() => this.tick(), 1000);
    this.onVisibility = () => {
      if (this.activated && document.visibilityState === "visible") this.acquireWakeLock();
      this.onFullscreen();
    };
    this.onFullscreen = () => {
      this.checkFullscreen();
      this.sendHeartbeat(true);
    };
    this.onExitKey = event => {
      if (this.recovery && ["Escape","BrowserBack","GoBack"].includes(event.key)) {
        this.recovery.attempted=true;
      }
    };
    window.addEventListener("keydown",this.onExitKey,true);
    document.addEventListener("webkitfullscreenchange",this.onFullscreen);
    document.addEventListener("visibilitychange", this.onVisibility);
    document.addEventListener("fullscreenchange",this.onFullscreen);
    window.addEventListener("focus",this.onFullscreen);
    window.addEventListener("blur",this.onFullscreen);
  }

  disconnectedCallback() {
    for(const view of this.widgetNodes||[])disposeFloorplan(view);
    clearInterval(this.timer);
    this.timer = null;
    document.removeEventListener("visibilitychange",this.onVisibility);
    document.removeEventListener("fullscreenchange",this.onFullscreen);
    window.removeEventListener("focus",this.onFullscreen);
    window.removeEventListener("blur",this.onFullscreen);
    window.removeEventListener("keydown",this.onExitKey,true);
    document.removeEventListener("webkitfullscreenchange",this.onFullscreen);
    this.probeKey=null;
    this.endActivation();
    this.sendHeartbeat(true,false);
  }

  get language() {
    return selectedLanguage(this.config.language,this._hass?.language);
  }

  get words() { return localizedWords(WORDS,"display",this.language); }
  get timezone() { return this.config.timezone || this._hass?.config?.time_zone; }
  entity(key) { return entityOf(this._hass, this.config.entities[key]); }
  state(key) { return usefulState(this.entity(key)); }
  get connected() { return Boolean(this._hass && this._hass.connected !== false && this._hass.connection?.connected !== false); }

  toggleTheme() {
    if (this.config.preview || !canChangeTheme(this.state("issur_melacha"), this.connected)) return;
    this.theme = this.theme === "light" ? "dark" : "light";
    try { localStorage.setItem(this.themeKey, this.theme); } catch {}
    this.update();
  }

  applyTheme() {
    const card = this.shadowRoot.querySelector("ha-card");
    card.dataset.theme = this.theme;
    card.dir = rtl(this.language) ? "rtl" : "ltr";
    card.lang = this.language;
    const words = this.words;
    const enabled = !this.config.preview && canChangeTheme(this.state("issur_melacha"), this.connected);
    const scale=Number(this.config.font_scale);
    card.style.setProperty("--font-scale", Number.isFinite(scale) ? Math.max(.75,Math.min(1.5,scale/100)) : 1);
    const activation=this.el("activateDisplay");
    activation.hidden=!this.targetConfig;
    activation.disabled=!enabled;
    activation.title=activation.disabled?words.locked:this.activated||this.fullscreen?words.deactivate:words.activate;
    activation.setAttribute("aria-label",activation.title);
    const label = enabled ? (this.theme === "light" ? words.dark : words.light) : words.locked;
    const button = this.el("themeToggle");
    button.disabled = !enabled;
    button.title = label;
    button.setAttribute("aria-label", label);
    this.el("themeIcon").setAttribute("icon", enabled ? this.theme === "light" ? "mdi:weather-night" : "mdi:weather-sunny" : "mdi:lock-outline");
  }

  renderBadge(id, key, type) {
    const badge = this.el(id);
    const words = this.words;
    const state = this.state(key);
    const configured = Boolean(this.config.entities[key] || type === "observance");
    badge.hidden = !configured;
    if (!configured) return;
    badge.querySelector("small").textContent = words[type];
    const on = state === "on", off = state === "off";
    badge.dataset.tone = on ? (type === "observance" ? "warning" : "alert") : off ? "safe" : "unavailable";
    badge.querySelector("strong").textContent = on ? (type === "observance" ? words.on : words.alert) : off ? (type === "observance" ? words.off : words.safe) : words.unavailable;
  }

  renderWeather() {
    const weather = this.entity("weather");
    this.el("weather").hidden = !this.config.entities.weather || this.config.show_weather === false;
    const condition = WEATHER[usefulState(weather)];
    const temperature = weather?.attributes?.temperature;
    this.el("weatherIcon").setAttribute("icon", condition?.[0] || "mdi:weather-cloudy-question");
    this.el("temperature").textContent = condition && Number.isFinite(temperature)
      ? Math.round(temperature) + (weather.attributes.temperature_unit || "") : "—";
    this.el("weatherLabel").textContent = condition ? weatherText(usefulState(weather),this.language,condition[this.language === "he" ? 2 : 1]) : this.words.unavailable;
    this.el("weather").title = weather?.attributes?.attribution || this.words.weather;
  }

  renderCalendar(now) {
    const words = this.words;
    const options = {language:this.language, timezone:this.timezone, seconds:false, hour12:this.config.hour12 === true};
    this.el("title").textContent = this.config.title || words.title;
    this.el("date").textContent = formatDate(now, options);
    const candle = timestamp(this.state("candle_lighting"));
    const end = timestamp(this.state("havdalah"));
    const source = this.entity("published_times");
    const attributes = source?.attributes;
    const selected = publishedTimes(candle, end, this.connected && usefulState(source) ? attributes : null, this.timezone, now);
    this.candleAt = selected.candle;
    const endAt = selected.end;
    const banner = this.el("timeSource");
    banner.hidden = !this.config.entities.published_times;
    if (!banner.hidden) {
      const [official,wrongWeek,expected,calculated,unavailable] = TIME_SOURCES[this.language];
      const name = attributes?.friendly_name || this.config.entities.published_times;
      banner.dataset.warning = String(selected.status !== "published");
      const message = selected.status === "published" ? official
        : selected.status === "wrong_week" ? `${wrongWeek} · ${selected.received} · ${expected} ${selected.expected} · ${calculated}`
        : `${unavailable} · ${calculated}`;
      const label = `${name} · ${message}`;
      if (banner.textContent !== label) banner.textContent = label;
    }
    this.el("candlesLabel").textContent = words.candles;
    this.el("candlesValue").textContent = this.candleAt === null ? "—" : formatTime(this.candleAt, options);
    this.el("endLabel").textContent = words.end;
    this.el("endValue").textContent = endAt === null ? "—" : formatTime(endAt, options);
    let count = 0;
    for (const [key, prefix, label] of [
      ["hebrew_date","hebrewDate",words.dateLabel],["parasha","parasha",words.parasha],
      ["holiday","holiday",words.holiday],["next_change","nextChange",words.nextChange],
    ]) {
      const configured = Boolean(this.config.entities[key]);
      this.el(prefix+"Row").hidden = !configured;
      if (!configured) continue;
      count++;
      this.el(prefix+"Label").textContent = label;
      this.el(prefix+"Value").textContent = this.state(key) || words.unavailable;
    }
    this.el("calendar").hidden = count === 0;
  }

  get targetConfig() {
    if (this.config?.preview) return null;
    const target = this.config?.targets?.[this.rawConfig?.target];
    return target?.profile === this.config?.profile ? target : null;
  }

  get fullscreen() {
    for(let element=this;element;){
      const root=element.getRootNode();
      const fullscreen=root.fullscreenElement || root.webkitFullscreenElement;
      if(fullscreen&&(fullscreen===element||fullscreen.contains(element)))return true;
      element=root.host;
    }
    return false;
  }

  get clearForFullscreen() {
    return this.targetConfig && this.connected && this.phase==="normal" &&
      ["on","off"].includes(this.state("issur_melacha")) &&
      ["home_alert","all_alert"].every(key=>!this.config.entities[key] || this.state(key)==="off");
  }

  get canRestore() {
    return this.activated && !this.fullscreen && this.clearForFullscreen && this.pageVisible &&
      Boolean(this.requestFullscreen || this.webkitRequestFullscreen || this.webkitRequestFullScreen) &&
      !(this.recovery?.pendingUntil>Date.now());
  }

  endActivation() {
    this.recovery=null;
    this.activated=false;
    this.stopKeepAlive();
    this.wakeLock?.release().catch(()=>{});
    this.wakeLock=null;
  }

  enterFullscreen(automatic=false) {
    const request=this.requestFullscreen || this.webkitRequestFullscreen || this.webkitRequestFullScreen;
    // Only a deliberate gesture can arm another automatic request.
    if (!automatic) this.recovery={target:this.rawConfig.target, profile:this.config.profile};
    const session=this.recovery;
    if (!request) return;
    if (automatic) session.attempted=true;
    session.pendingUntil=Date.now()+5000;
    const settled=()=>{
      if (this.recovery!==session) return;
      session.pendingUntil=0;
      this.checkFullscreen();
    };
    try {
      const result=request.call(this);
      if (result?.then) result.then(settled,settled);
    } catch { settled(); }
  }

  checkFullscreen() {
    if (!this.el) return;
    const s=this.recovery;
    if (s) {
      const now=Date.now();
      const foreground=this.pageVisible && document.hasFocus();
      if (!this.targetConfig || this.rawConfig.target!==s.target || this.config.profile!==s.profile) {
        this.endActivation();
      } else if (this.fullscreen) {
        s.seen=true;
        s.pendingUntil=0;
        s.interrupted=document.visibilityState!=="visible" || !document.hasFocus();
        s.lostAt=null;
        s.readyAt=null;
      } else if (s.seen && !s.attempted) {
        // A focused exit alone is not evidence of an interruption. Blur
        // and fullscreen loss can arrive in either order.
        s.lostAt ??= now;
        if ((document.visibilityState!=="visible" || !document.hasFocus()) && now-s.lostAt<2000) s.interrupted=true;
        if (this.config.fullscreen_recovery===false) s.attempted=true;
        if (s.attempted || !foreground || !s.interrupted || !this.clearForFullscreen) s.readyAt=null;
        else {
          s.readyAt ??= now+2000;
          if (now>=s.readyAt) this.enterFullscreen(true);
        }
      }
    }
    const restore=this.el("restoreDisplay");
    restore.hidden=!(this.canRestore && this.state("issur_melacha")==="off");
    restore.disabled=restore.hidden;
    if (!restore.hidden && restore.textContent!==this.words.restoreDisplay) restore.textContent=this.words.restoreDisplay;
    if (!this.activated && !this.fullscreen) this.el("activateDisplay").disabled=!(
      this.clearForFullscreen && this.state("issur_melacha")==="off"
    );
  }

  async activateDisplay() {
    if (!this.targetConfig || !canChangeTheme(this.state("issur_melacha"),this.connected)) return;
    if (this.activated || this.fullscreen) {
      this.endActivation();
      const exit=document.exitFullscreen || document.webkitExitFullscreen;
      if(this.fullscreen)try { await exit?.call(document); } catch {}
    } else {
      if (!this.clearForFullscreen) return;
      this.activated=true;
      // Older Silk builds lack the screen wake lock API. Only start the
      // opt-in compatibility fallback from the user's activation gesture.
      if(this.silkBridge && !navigator.wakeLock?.request)this.startKeepAlive();
      this.enterFullscreen();
      await this.acquireWakeLock({report:false}); // Activation reports below.
    }
    this.sendHeartbeat(true);
    this.update();
  }

  get silkBridge() {
    return this.targetConfig?.type==="browser" && this.targetConfig.silk_bridge && /Silk\//i.test(navigator.userAgent);
  }

  startKeepAlive() {
    // A one-second silent mono PCM loop, local to the activated Silk page.
    this.stopKeepAlive();
    const buffer=new ArrayBuffer(44+8000), view=new DataView(buffer);
    const text=(offset,value)=>[...value].forEach((c,i)=>view.setUint8(offset+i,c.charCodeAt(0)));
    text(0,"RIFF"); text(8,"WAVEfmt "); text(36,"data");
    for(const [offset,value] of [[4,8036],[16,16],[24,8000],[28,8000],[40,8000]])view.setUint32(offset,value,true);
    for(const [offset,value] of [[20,1],[22,1],[32,1],[34,8]])view.setUint16(offset,value,true);
    new Uint8Array(buffer,44).fill(128);
    this.keepAlive=new Audio(URL.createObjectURL(new Blob([buffer],{type:"audio/wav"})));
    this.keepAlive.loop=true;
    this.keepAlive.onplaying=this.keepAlive.onpause=()=>this.sendHeartbeat(true);
    this.keepAlive.play().catch(()=>{});
  }

  stopKeepAlive() {
    if(!this.keepAlive)return;
    this.keepAlive.onplaying=this.keepAlive.onpause=null;
    this.keepAlive.pause();
    URL.revokeObjectURL(this.keepAlive.src);
    this.keepAlive=null;
  }

  async acquireWakeLock({report=true}={}) {
    if (!this.activated || this.wakeLock && !this.wakeLock.released || this.requestingWakeLock) return;
    this.requestingWakeLock=true;
    this.lastWakeAttempt=Date.now();
    try {
      const lock=await navigator.wakeLock?.request("screen");
      if (!this.activated || !this.isConnected) { await lock?.release(); return; }
      this.wakeLock=lock;
      lock?.addEventListener("release",()=>this.sendHeartbeat(true),{once:true});
      if(report && lock)this.sendHeartbeat(true);
    } catch {} finally { this.requestingWakeLock=false; }
  }

  get pageVisible() {
    if(!this.isConnected||document.visibilityState!=="visible")return false;
    const rect=this.getBoundingClientRect();
    return rect.width>0&&rect.height>0&&rect.bottom>0&&rect.top<innerHeight;
  }

  sendHeartbeat(force=false, visible=this.pageVisible) {
    const target=this.targetConfig;
    const bridge=this.silkBridge;
    // A transient HA disconnect cannot restore the gesture that started
    // local playback. Keep it running while the bridge is still selected.
    if(!bridge&&this.keepAlive)this.stopKeepAlive();
    if(!target || !this.connected || !this._hass?.callService){
      this.probeKey=null;
      return;
    }
    const echo=bridge||target.echo_confirmation;
    const id=echo?new URLSearchParams(location.search).get("kiosk_launch"):null;
    const launchId=/^[a-zA-Z0-9_-]{1,64}$/.test(id||"")?id:null;
    const now=Date.now(), key=JSON.stringify([this.rawConfig.target,this.config.profile,bridge,launchId]);
    if(key!==this.probeKey){
      this.probeKey=key;
      this.probeUntil=launchId?now+20000:0;
      force=true;
    }
    // The normal one-second display tick drives the short probe window.
    const interval=now<=this.probeUntil?2000:echo?20000:30000;
    if(!force && now-this.lastHeartbeat<interval)return;
    this.lastHeartbeat=now;
    const focused=visible&&document.hasFocus();
    const fullscreen=visible&&this.fullscreen;
    const wake=visible&&Boolean(this.wakeLock&&!this.wakeLock.released);
    this._hass.callService("shabbat_kiosk","heartbeat",{
      target_id:this.rawConfig.target,profile:this.config.profile,visible,focused,
      fullscreen,wake_lock:wake,...(launchId?{launch_id:launchId}:{}),
    }).catch(()=>{});
    if(bridge && this._hass.callApi){
      const audio=this.keepAlive;
      const active=fullscreen&&Boolean(wake||(audio&&!audio.paused&&!audio.ended&&!audio.error));
      this._hass.callApi("POST","alexa_floorplan/activation",{
        launch_id:launchId,visible,focused,active,
      }).catch(()=>{});
    }
  }

  renderWidgets(now) {
    const widgets=this.config.widgets||[];
    const signature=JSON.stringify(widgets);
    if(this.widgetSignature!==signature){
      for(const view of this.widgetNodes||[])disposeFloorplan(view);
      this.widgetSignature=signature;
      this.widgetNodes=[];
      const nodes=[];
      const used=new Set();
      for(const widget of widgets.slice(0,24)){
        if(!widget||typeof widget!=="object")continue;
        const builtin=this.builtinWidgets[widget.type];
        if(builtin){
          if(used.has(widget.type)) continue;
          used.add(widget.type);
          builtin.dataset.width=widget.width==="half"?"half":"full";
          nodes.push(builtin);
        }else if(isContentWidget(widget.type)){
          const view=createContentWidget(widget);
          this.widgetNodes.push(view);nodes.push(view.section);
        }else if(["entity","schedule","notice","plan","image"].includes(widget.type)){
          const section=document.createElement("section");
          section.className="custom-widget";
          section.dataset.width=widget.width==="half"?"half":"full";
          section.dataset.widget=widget.type;
          const label=document.createElement("small");
          const value=document.createElement("strong");
          value.dir="auto";
          section.append(label,value);
          const image=widget.type==="image"?document.createElement("img"):null;
          if(image){
            image.alt="";
            image.addEventListener("error",()=>{image.hidden=true;value.hidden=false;});
            section.append(image);
          }
          this.widgetNodes.push({widget,label,value,image});
          nodes.push(section);
        }
      }
      this.el("widgetGrid").replaceChildren(...nodes);
      // Detached built-in sections remain addressable by the existing renderer.
      this.el = id=>this.shadowRoot.getElementById(id) ||
        Object.values(this.builtinWidgets).map(section=>section.id===id?section:section.querySelector("#"+id)).find(Boolean);
    }
    for(const view of this.widgetNodes){
      if(view.content){
        renderContentWidget(this,view,now);
        continue;
      }
      const {widget,label,value,image}=view;
      const entity=entityOf(this._hass,widget.entity);
      label.textContent=widget.label||entity?.attributes?.friendly_name||this.words[widget.type];
      const state=usefulState(entity);
      if(widget.type==="image"){
        const src=state&&safeImageUrl(entity.attributes?.entity_picture,location.href);
        value.textContent=this.words.unavailable;
        if(src!==image.dataset.source){
          image.dataset.source=src||"";
          if(src){image.src=src;image.hidden=false;value.hidden=true;}
          else{image.removeAttribute("src");image.hidden=true;value.hidden=false;}
        }
        image.alt=label.textContent;
      }else{
        const attribute=widget.attribute&&state?entity.attributes?.[widget.attribute]:undefined;
        const attributeValue=Array.isArray(attribute)?attribute.map(item=>typeof item==="object"?JSON.stringify(item):String(item)).join("\n"):
          attribute!==undefined&&attribute!==null?typeof attribute==="object"?JSON.stringify(attribute):String(attribute):null;
        value.textContent=widget.type==="notice"?widget.text:
          widget.type==="plan"?planStatus(state,this.language):
          widget.attribute?attributeValue??this.words.unavailable:
          state?state+(entity.attributes?.unit_of_measurement?" "+entity.attributes.unit_of_measurement:""):this.words.unavailable;
      }
    }
  }

  renderAlert(now) {
    const words = this.words;
    const presentation = selectPresentation({
      live:this.entity("alert_phase"), simulation:this.entity("simulation"),
      previousUrgency:this.urgency, alertConfigured:Boolean(this.config.entities.alert_phase), profile:this.config.profile, now,
    });
    this.urgency = presentation.urgency;
    const {phase, simulation, sourceAvailable, record} = presentation;
    this.phase = phase;
    const homeClear = !this.config.entities.home_alert || this.state("home_alert") === "off";
    const level = nightBrightness(this.config.night_dim, now, this.timezone, phase, homeClear);
    const display = this.shadowRoot.querySelector("ha-card");
    const filter = level < 100 ? "brightness(" + level + "%)" : "";
    if (display.style.filter !== filter) display.style.filter = filter;
    const header = this.el("header");
    this.el("banner").hidden = phase === "normal";
    this.el("simLabel").hidden = !simulation;
    this.el("simLabel").textContent = words.simulation;
    if (phase === "normal") {
      delete header.dataset.phase;
      return;
    }
    header.dataset.phase = phase;
    const messages = {
      warning:[words.warningTitle, words.warningDetail, "mdi:alert-outline"],
      shelter:[words.shelterTitle, words.awaiting, "mdi:shield-alert-outline"],
      alert:[words.alertTitle, words.awaiting, "mdi:shield-alert-outline"],
      unavailable:[words.unknownTitle, words.unknownDetail, "mdi:alert-circle-outline"],
      all_clear:[words.clearTitle, words.clearDetail, "mdi:shield-check-outline"],
    };
    const [title, detail, icon] = messages[phase];
    this.el("alertTitle").textContent = title;
    const original = !simulation && record?.title ? String(record.title) : "";
    this.el("alertDetail").textContent = [original, detail, !sourceAvailable && phase !== "unavailable" ? words.offline : ""].filter(Boolean).join(" · ");
    this.el("alertIcon").setAttribute("icon", icon);
    const badge = this.el("home");
    if (["warning","shelter","alert","unavailable"].includes(phase)) {
      badge.hidden = false;
      badge.querySelector("small").textContent = words.home;
      badge.dataset.tone = phase === "warning" ? "warning" : phase === "unavailable" ? "unavailable" : "alert";
      badge.querySelector("strong").textContent = phase === "warning" ? words.warning : phase === "unavailable" ? words.unavailable : words.alert;
      if (simulation && this.config.entities.all_alert) {
        const all = this.el("all");
        all.dataset.tone = phase === "shelter" ? "alert" : "safe";
        all.querySelector("strong").textContent = phase === "shelter" ? words.alert : words.active;
      } else if (["warning","shelter","alert"].includes(phase) && this.state("all_alert") === "off") {
        this.el("all").querySelector("strong").textContent = words.active;
      }
    }
  }

  renderClock(now) {
    const words = this.words;
    this.el("clock").setAttribute("aria-label", words.clock);
    this.el("clock").textContent = formatTime(now, {
      language:this.language, timezone:this.timezone, seconds:this.config.seconds !== false, hour12:this.config.hour12 === true,
    });
    const minutes = this.phase === "normal" ? countdownRemaining(now, this.candleAt, this.config.countdown) : null;
    this.el("clockArea").toggleAttribute("data-countdown", minutes !== null);
    this.el("countdown").hidden = minutes === null;
    this.el("countdownLabel").textContent = words.countdown;
    if (minutes !== null) this.el("countdownValue").textContent = minutes + " " + words.min;
  }

  now() { return Date.now(); }

  update(now = this.now()) {
    if (!this.rawConfig || !this.shadowRoot) return;
    this.resolveConfig();
    this.applyTheme();
    this.renderWidgets(now);
    this.renderCalendar(now);
    this.renderWeather();
    this.renderBadge("home","home_alert","home");
    this.renderBadge("all","all_alert","all");
    this.renderBadge("observance","issur_melacha","observance");
    this.renderAlert(now);
    this.renderClock(now);
    if(this.isConnected){
      this.checkFullscreen();
      this.sendHeartbeat();
      if(this.activated&&document.visibilityState==="visible"&&Date.now()-(this.lastWakeAttempt||0)>=30000)this.acquireWakeLock();
    }
  }

  tick(now = this.now()) {
    // Reevaluate the shared test deadline and connectivity on each tick.
    this.update(now);
  }
}

if (!customElements.get("shabbat-kiosk-display")) {
  customElements.define("shabbat-kiosk-display", ShabbatKioskDisplay);
}
if (typeof window !== "undefined") {
  window.customCards = window.customCards || [];
  if (!window.customCards.some(card => card.type === "shabbat-kiosk-display")) {
    window.customCards.push({
      type:"shabbat-kiosk-display", name:"Shabbat Kiosk Display",
      description:"Read-only configured Shabbat information and optional visual alerts.",
    });
  }
}

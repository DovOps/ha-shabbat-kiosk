import {
  timestamp, countdownRemaining, canChangeTheme,
  entityOf, usefulState, formatTime, formatDate, selectPresentation, resolveDisplayConfig,
} from "./kiosk-core.mjs";
import "./shabbat-kiosk-admin.js";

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
        const saved = localStorage.getItem(key);
        if (saved === "dark" || saved === "light") this.theme = saved;
      } catch {}
    }
  }

  build() {
    this.attachShadow({mode:"open"});
    this.shadowRoot.innerHTML = `
      <style>
        :host{display:block;font-family:system-ui,-apple-system,BlinkMacSystemFont,sans-serif}
        ha-card{
          --page:#f6f8f5;--surface:white;--ink:#233a49;--muted:#52666e;--line:#dae4e4;
          --tile:#e4ebe3;--tile-label:#506454;--ink-blue:#206294;--warning:#875715;
          --success:#246b43;--success-bg:#e5f2e7;--danger:#b62829;--danger-bg:#ffe5e5;
          --warning-bg:#f7e9c9;--neutral:#596a73;--neutral-bg:#e9edf0;
          color:var(--ink);background:var(--page);border:0;border-radius:0;
          padding:clamp(12px,1.6vw,28px);box-sizing:border-box;display:grid;gap:clamp(12px,1.4vw,22px)
        }
        ha-card[data-theme="dark"]{
          color-scheme:dark;--page:#131a20;--surface:#1e2831;--ink:#f0f4f4;--muted:#b4c4cc;--line:#394952;
          --tile:#253a35;--tile-label:#b5cbc0;--ink-blue:#98c9ff;--warning:#ffd28b;
          --success:#9cdbad;--success-bg:#233d31;--danger:#ffb0b1;--danger-bg:#512629;
          --warning-bg:#49371f;--neutral:#d1dbe0;--neutral-bg:#303e46;
        }
        h1,p{margin:0}header{display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:center;gap:clamp(10px,1.5vw,22px);border-bottom:1px solid var(--line);padding-bottom:12px}
        .header-left{min-width:0}.heading{display:flex;align-items:center;gap:10px}.heading ha-icon{--mdc-icon-size:clamp(28px,3vw,50px);color:var(--ink-blue)}
        h1{font-size:clamp(22px,2.7vw,47px);font-weight:680;line-height:1.12;letter-spacing:-.035em}
        .date{font-size:clamp(12px,1.3vw,21px);color:var(--muted);margin-top:5px}
        .badges{display:flex;flex-wrap:wrap;align-items:center;gap:6px;margin-top:10px}
        .badge{display:flex;align-items:center;gap:6px;border:1px solid var(--line);border-radius:999px;padding:5px 9px;background:var(--neutral-bg);color:var(--neutral);white-space:nowrap;font-size:clamp(11px,1.15vw,17px);line-height:1.15}
        .badge ha-icon{--mdc-icon-size:clamp(15px,1.6vw,22px)}.badge small{display:block;font-size:.83em}.badge strong{display:block;margin-top:2px}
        .badge[data-tone="safe"]{background:var(--success-bg);color:var(--success)}.badge[data-tone="alert"]{background:var(--danger-bg);color:var(--danger);border-color:currentColor}
        .badge[data-tone="warning"],.badge[data-tone="unavailable"]{background:var(--warning-bg);color:var(--warning)}
        .header-right{display:flex;align-items:center;justify-content:flex-end;gap:clamp(8px,1.7vw,28px)}.weather{display:flex;align-items:center;gap:8px;white-space:nowrap;color:var(--muted)}
        .weather ha-icon{--mdc-icon-size:clamp(30px,4vw,64px);color:var(--ink-blue)}.weather strong{font-size:clamp(21px,2.8vw,46px);color:var(--ink);display:block;line-height:1.05;font-weight:650}.weather small{font-size:clamp(10px,1.15vw,17px)}
        .clock-area{position:relative;display:grid;align-items:center;justify-items:center;direction:ltr;min-width:0}
        .clock{font-size:clamp(38px,6.1vw,110px);line-height:1.06;font-weight:690;letter-spacing:-.045em;font-variant-numeric:tabular-nums;white-space:nowrap;grid-area:1/1}
        .clock-area[data-countdown] .clock{visibility:hidden}
        .countdown{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;line-height:1;color:var(--warning);white-space:nowrap;gap:3px}
        .countdown small{font-weight:650;font-size:clamp(12px,1.45vw,24px)}.countdown strong{font-size:clamp(25px,4vw,76px);font-variant-numeric:tabular-nums;letter-spacing:-.045em}
        button{height:38px;width:38px;display:grid;place-items:center;border-radius:50%;border:1px solid var(--line);background:var(--surface);color:var(--ink);cursor:pointer}
        button:disabled{opacity:.5;cursor:default}button:focus-visible{outline:2px solid var(--ink-blue);outline-offset:3px}
        .tiles{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}
        .tile{background:var(--tile);padding:clamp(12px,1.6vw,24px);border-radius:10px;display:grid;gap:4px;min-width:0}
        .tile small{font-size:clamp(12px,1.3vw,19px);color:var(--tile-label)}.tile strong{font-size:clamp(24px,3.8vw,54px);font-weight:680;line-height:1.1;color:var(--ink);font-variant-numeric:tabular-nums}
        .calendar{background:var(--surface);border:1px solid var(--line);border-radius:10px;padding:clamp(12px,1.6vw,24px);display:grid;grid-template-columns:repeat(auto-fit,minmax(155px,1fr));gap:14px}
        .calendar span{display:grid;gap:4px;min-width:0}.calendar small{color:var(--muted);font-size:clamp(12px,1.1vw,17px)}.calendar strong{font-size:clamp(16px,1.8vw,28px);overflow-wrap:anywhere}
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
        @media(max-width:650px){header{grid-template-columns:minmax(0,1fr)}.header-right{justify-content:space-between}.clock{font-size:clamp(42px,10vw,68px)}.banner{gap:6px}.sim-label{font-size:10px;max-width:85px;white-space:normal;text-align:center}.banner strong{font-size:18px}.tiles{gap:8px}}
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
            <button id="themeToggle" type="button" disabled><ha-icon id="themeIcon" icon="mdi:lock-outline"></ha-icon></button>
          </div>
        </header>
        <div class="tiles" id="times">
          <div class="tile"><small id="candlesLabel"></small><strong id="candlesValue" dir="ltr"></strong></div>
          <div class="tile"><small id="endLabel"></small><strong id="endValue" dir="ltr"></strong></div>
        </div>
        <div class="calendar" id="calendar" hidden>
          <span id="hebrewDateRow" hidden><small id="hebrewDateLabel"></small><strong id="hebrewDateValue" dir="auto"></strong></span>
          <span id="parashaRow" hidden><small id="parashaLabel"></small><strong id="parashaValue" dir="auto"></strong></span>
          <span id="holidayRow" hidden><small id="holidayLabel"></small><strong id="holidayValue" dir="auto"></strong></span>
          <span id="nextChangeRow" hidden><small id="nextChangeLabel"></small><strong id="nextChangeValue" dir="auto"></strong></span>
        </div>
      </ha-card>`;
    this.el = id => this.shadowRoot.getElementById(id);
    this.el("themeToggle").addEventListener("click", () => this.toggleTheme());
  }

  getCardSize() { return 6; }

  set hass(hass) {
    this._hass = hass;
    this.update();
  }

  connectedCallback() {
    this.update();
    if (!this.timer) this.timer = setInterval(() => this.tick(), 1000);
  }

  disconnectedCallback() {
    clearInterval(this.timer);
    this.timer = null;
  }

  get language() {
    const chosen = this.config.language || this._hass?.language || "en";
    return String(chosen).toLowerCase().startsWith("he") ? "he" : "en";
  }

  get words() { return WORDS[this.language]; }
  get timezone() { return this.config.timezone || this._hass?.config?.time_zone; }
  entity(key) { return entityOf(this._hass, this.config.entities[key]); }
  state(key) { return usefulState(this.entity(key)); }
  get connected() { return Boolean(this._hass && this._hass.connected !== false && this._hass.connection?.connected !== false); }

  toggleTheme() {
    if (!canChangeTheme(this.state("issur_melacha"), this.connected)) return;
    this.theme = this.theme === "light" ? "dark" : "light";
    try { localStorage.setItem(this.themeKey, this.theme); } catch {}
    this.update();
  }

  applyTheme() {
    const card = this.shadowRoot.querySelector("ha-card");
    card.dataset.theme = this.theme;
    card.dir = this.language === "he" ? "rtl" : "ltr";
    const words = this.words;
    const enabled = canChangeTheme(this.state("issur_melacha"), this.connected);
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
    this.el("weather").hidden = !this.config.entities.weather;
    const condition = WEATHER[usefulState(weather)];
    const temperature = weather?.attributes?.temperature;
    this.el("weatherIcon").setAttribute("icon", condition?.[0] || "mdi:weather-cloudy-question");
    this.el("temperature").textContent = condition && Number.isFinite(temperature)
      ? Math.round(temperature) + (weather.attributes.temperature_unit || "") : "—";
    this.el("weatherLabel").textContent = condition?.[this.language === "he" ? 2 : 1] || this.words.unavailable;
    this.el("weather").title = weather?.attributes?.attribution || this.words.weather;
  }

  renderCalendar(now) {
    const words = this.words;
    const options = {language:this.language, timezone:this.timezone, seconds:false, hour12:this.config.hour12 === true};
    this.el("title").textContent = this.config.title || words.title;
    this.el("date").textContent = formatDate(now, options);
    this.candleAt = timestamp(this.state("candle_lighting"));
    const endAt = timestamp(this.state("havdalah"));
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

  renderAlert(now) {
    const words = this.words;
    const presentation = selectPresentation({
      live:this.entity("alert_phase"), simulation:this.entity("simulation"),
      previousUrgency:this.urgency, alertConfigured:Boolean(this.config.entities.alert_phase), profile:this.config.profile, now,
    });
    this.urgency = presentation.urgency;
    const {phase, simulation, sourceAvailable, record} = presentation;
    this.phase = phase;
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
    this.renderCalendar(now);
    this.renderWeather();
    this.renderBadge("home","home_alert","home");
    this.renderBadge("all","all_alert","all");
    this.renderBadge("observance","issur_melacha","observance");
    this.renderAlert(now);
    this.renderClock(now);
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

/** Pure presentation decisions used by the HA card and offline fixture. */
import {languageCode, PLAN_STATUS} from "./localization.mjs";
export const DEFAULT_COUNTDOWN = Object.freeze({
  enabled: true,
  lead_minutes: 120,
  cycle_seconds: 40,
  duration_seconds: 8,
});

export const DEFAULT_NIGHT_DIM = Object.freeze({
  enabled:false, start:"22:00", end:"07:00", percent:45,
});

export function validNightDim(settings) {
  const time = value => typeof value === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(value);
  return typeof settings?.enabled === "boolean" && Object.keys(settings).length === 4 &&
    time(settings.start) && time(settings.end) &&
    settings.start !== settings.end && Number.isInteger(settings.percent) &&
    settings.percent >= 1 && settings.percent <= 100;
}

let wallClock;
let clockZone;
// Compare local wall-clock readings, including both occurrences of a repeated DST hour.
export function nightBrightness(settings, now, zone, phase, homeClear = true) {
  if (!validNightDim(settings) || !settings.enabled || phase !== "normal" ||
      !homeClear || !Number.isFinite(now)) return 100;
  try {
    if (!wallClock || clockZone !== zone) {
      wallClock = new Intl.DateTimeFormat("en-GB", {
        timeZone:zone || undefined, hourCycle:"h23", hour:"2-digit", minute:"2-digit",
      });
      clockZone = zone;
    }
    const time = wallClock.format(now);
    const {start, end, percent} = settings;
    const dim = start < end ? time >= start && time < end : time >= start || time < end;
    return dim ? percent : 100;
  } catch {
    return 100;
  }
}

const ALERT_PHASES = new Set(["normal", "warning", "shelter", "alert", "unavailable"]);
const URGENT_PHASES = new Set(["warning", "shelter", "alert"]);
const SIMULATION_PHASES = new Set(["warning", "shelter", "all_clear"]);

function integerInRange(value, min, max, fallback) {
  return Number.isInteger(value) && value >= min && value <= max ? value : fallback;
}

export function normalizeCountdown(overrides = {}) {
  const cycle = integerInRange(overrides.cycle_seconds, 5, 300, DEFAULT_COUNTDOWN.cycle_seconds);
  const duration = integerInRange(overrides.duration_seconds, 1, cycle - 1, Math.min(DEFAULT_COUNTDOWN.duration_seconds, cycle - 1));
  return {
    enabled: overrides.enabled !== false,
    lead_minutes: integerInRange(overrides.lead_minutes, 1, 1440, DEFAULT_COUNTDOWN.lead_minutes),
    cycle_seconds: cycle,
    duration_seconds: duration,
  };
}

/** HA timestamp entities should provide an unambiguous ISO timestamp with offset. */
export function timestamp(value) {
  if (typeof value !== "string") return null;
  const parts = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?(?:Z|[+-]\d{2}:\d{2})$/i.exec(value);
  if (!parts) return null;
  const [, year, month, day, hour, minute] = parts.map(Number);
  const second = Number(parts[6] || 0);
  if (month < 1 || month > 12 || day < 1 ||
      day > new Date(Date.UTC(year, month, 0)).getUTCDate() ||
      hour > 23 || minute > 59 || second > 59) return null;
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? parsed : null;
}

export function countdownRemaining(now, candleAt, config) {
  if (!config.enabled || !Number.isFinite(now) || !Number.isFinite(candleAt)) return null;
  const remaining = candleAt - now;
  const window = config.lead_minutes * 60000;
  if (remaining <= 0 || remaining > window) return null;
  const phase = (window - remaining) % (config.cycle_seconds * 1000);
  const start = (config.cycle_seconds - config.duration_seconds) * 1000;
  return phase >= start ? Math.ceil(remaining / 60000) : null;
}

export function canChangeTheme(observanceState, connected) {
  return connected && observanceState === "off";
}

export function entityOf(hass, entityId) {
  return hass?.connected === false || hass?.connection?.connected === false
    ? undefined
    : entityId && hass?.states?.[entityId];
}

export function usefulState(entity) {
  const state = entity?.state;
  if (typeof state !== "string" || !state.trim() || ["unknown", "unavailable", "none"].includes(state.toLowerCase())) return null;
  return state;
}

export function formatTime(value, {language = "en", timezone, seconds = true, hour12 = false} = {}) {
  const format = {
    hour: "2-digit", minute: "2-digit",
    ...(seconds ? {second: "2-digit"} : {}),
    hourCycle: hour12 ? "h12" : "h23",
  };
  try {
    return new Intl.DateTimeFormat(language, {...format, ...(timezone ? {timeZone: timezone} : {})}).format(new Date(value));
  } catch {
    return "—";
  }
}

export function formatDate(value, {language = "en", timezone} = {}) {
  try {
    return new Intl.DateTimeFormat(language, {
      weekday: "long", year: "numeric", month: "long", day: "numeric",
      ...(timezone ? {timeZone: timezone} : {}),
    }).format(new Date(value));
  } catch {
    return "—";
  }
}

/**
 * Select the presentation from separate live and test state machines.
 * The backend supplies the actual alert/clearance classification; this function
 * holds the last observed urgency during a frontend disconnect.
 */
export function selectPresentation({live, simulation, previousUrgency = null, alertConfigured = false, profile = "default", now}) {
  const actual = ALERT_PHASES.has(live?.state) ? live.state : "unavailable";
  const sourceAvailable = live?.attributes?.source_available === true;
  // An unconfigured optional adapter does not create an unavailable warning.
  if (!alertConfigured) {
    return {phase: "normal", simulation: false, sourceAvailable: false, urgency: null, record: null};
  }
  let phase = actual;
  let record = live?.attributes?.last_record ?? null;
  let urgency = previousUrgency;

  if (URGENT_PHASES.has(phase)) {
    if (!sourceAvailable && phase === "warning" && ["shelter", "alert"].includes(urgency?.phase)) {
      phase = urgency.phase;
      record = urgency.record;
    } else {
      urgency = {phase, record};
    }
  } else if (phase === "normal" && sourceAvailable) {
    urgency = null;
  } else {
    phase = "unavailable";
    if (urgency) {
      phase = urgency.phase;
      record = urgency.record;
    }
  }

  const expires = Number(simulation?.attributes?.expires_at);
  const test = phase === "normal" && sourceAvailable &&
    simulation?.attributes?.test === true &&
    simulation?.attributes?.show_on_kiosk === true &&
    (!simulation.attributes.target_profile || simulation.attributes.target_profile === profile) &&
    Number.isFinite(expires) && expires * 1000 > now &&
    SIMULATION_PHASES.has(simulation.state);

  return {
    phase: test ? simulation.state : phase,
    simulation: Boolean(test),
    sourceAvailable,
    urgency,
    record,
  };
}


export const DEFAULT_WIDGETS = Object.freeze([
  {type:"times",width:"full"},
  {type:"calendar",width:"full"},
]);

/** Merge explicit card overrides with the selected profile and global defaults. */
export function resolveDisplayConfig(raw = {}, defaults = {}) {
  const profile = raw.profile || defaults.targets?.[raw.target]?.profile || defaults.profiles?.[0] || "default";
  const layout = defaults.layouts?.[profile] || {};
  const overrides = {...layout};
  if (overrides.theme === "inherit") delete overrides.theme;
  if (overrides.language === "inherit") delete overrides.language;
  return {
    ...defaults, ...overrides, ...raw, profile,
    entities: {...(defaults.entities || {}), ...(raw.entities || {})},
    countdown: normalizeCountdown({...(defaults.countdown || {}), ...(raw.countdown || {})}),
    widgets: Array.isArray(raw.widgets) ? raw.widgets : Array.isArray(layout.widgets) ? layout.widgets : DEFAULT_WIDGETS,
  };
}

export function planStatus(state, language="en") {
  const labels=PLAN_STATUS[languageCode(language)];
  if (["armed","running","active","on"].includes(state)) return labels[0];
  if (["idle","inactive","off","not_armed","disarmed","not_activated"].includes(state)) return labels[1];
  return labels[2];
}

/** Restrict image rendering to HA's own origin and never allow an interactive frame. */
export function safeImageUrl(value, base) {
  if (typeof value !== "string" || !value) return null;
  try {
    const url = new URL(value, base);
    return url.origin === new URL(base).origin && ["http:","https:"].includes(url.protocol) &&
      !url.username && !url.password ? url.href : null;
  } catch { return null; }
}

/** Match a published Friday/Saturday pair to this display's reference instants.
 * Never use a wall clock without verifying its date in the configured zone.
 */
export function publishedTimes(candle, end, source, timezone, now) {
  const fallback = {candle, end, status:"unavailable"};
  if (!source || !Number.isFinite(candle) || !Number.isFinite(end) || !timezone || end <= now || candle >= end) return fallback;
  let formatter;
  try {
    formatter = new Intl.DateTimeFormat("sv-SE", {timeZone:timezone, year:"numeric", month:"2-digit",
      day:"2-digit", hour:"2-digit", minute:"2-digit", hourCycle:"h23"});
  } catch { return fallback; }
  const local = instant => {
    const parts = Object.fromEntries(formatter.formatToParts(instant).map(part => [part.type,part.value]));
    return `${parts.year}-${parts.month}-${parts.day} ${parts.hour}:${parts.minute}`;
  };
  const friday = local(candle).slice(0,10), saturday = local(end).slice(0,10);
  const midnight = Date.parse(saturday + "T00:00:00Z");
  if (new Date(midnight).getUTCDay() !== 6 ||
      new Date(midnight - 86400000).toISOString().slice(0,10) !== friday) return fallback;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(source?.date) || !Number.isFinite(Date.parse(source.date)) ||
      new Date(source.date).toISOString().slice(0,10) !== source.date) return fallback;
  if (source.date !== saturday) return {...fallback, status:"wrong_week", expected:saturday, received:source.date};
  if (source.fetch_failed || source.unavailable || (source.source_timezone && source.source_timezone !== timezone)) return fallback;
  function resolve(day, value) {
    if (typeof value !== "string" || !/^([01]?\d|2[0-3]):[0-5]\d$/.test(value)) return null;
    const target = day + " " + value.padStart(5,"0");
    const wall = Date.parse(target.replace(" ","T") + ":00Z");
    // Compare both sides of an offset transition. Reject skipped and repeated minutes.
    const matches = new Set();
    for (const probe of [wall - 86400000, wall, wall + 86400000]) {
      const offset = Date.parse(local(probe).replace(" ","T") + ":00Z") - probe;
      const instant = wall - offset;
      if (Number.isFinite(instant) && local(instant) === target) matches.add(instant);
    }
    return matches.size === 1 ? [...matches][0] : null;
  }
  const startAt = resolve(friday, source.candle_lighting);
  const endAt = resolve(saturday, source.havdalah);
  if (startAt === null || endAt === null || startAt >= endAt ||
      Math.abs(startAt - candle) > 10800000 || Math.abs(endAt - end) > 10800000) return fallback;
  return {candle:startAt, end:endAt, status:"published"};
}

/** Pure presentation decisions used by the HA card and offline fixture. */
export const DEFAULT_COUNTDOWN = Object.freeze({
  enabled: true,
  lead_minutes: 120,
  cycle_seconds: 40,
  duration_seconds: 8,
});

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


/** Merge explicit card overrides into the integration's published defaults. */
export function resolveDisplayConfig(raw = {}, defaults = {}) {
  return {
    ...defaults,
    ...raw,
    profile: raw.profile || defaults.profiles?.[0] || "default",
    entities: {...(defaults.entities || {}), ...(raw.entities || {})},
    countdown: normalizeCountdown({...(defaults.countdown || {}), ...(raw.countdown || {})}),
  };
}

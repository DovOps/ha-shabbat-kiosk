# 007 — KSYM timetable and Echo launch confirmation

**Scope** — Optional household migration features for the standalone integration.

## User stories and acceptance

1. **US1 · P1** An administrator can opt into KSYM's weekly publication without operating a second integration. A matching Friday and Saturday supply the clock tiles and countdown. The schedule widget can display dated English and Hebrew entries. A stale Saturday shows both dates, suppresses stale rows and restores calculated times. An unreadable, duplicate or incomplete pair also falls back together. Refresh at startup, every 30 minutes while current and every 10 minutes while stale or failing.
2. **US2 · P1** A browser target can acknowledge a compatible external Echo launcher. A Silk start screen with a background page must report visibility separately from foreground focus. A matching launch is probed promptly for 20 seconds, then reports every 20 seconds. Activation requires observed fullscreen and keep-alive. The external controller retains exclusive ownership of retries and fallback.
3. **US3 · P1** An administrator without that controller can opt into confirmed Echo script launches. One quick retry follows an unconfirmed dispatch by 10 seconds. Match the current request and target, use recent focus or activation for manual requests and accept matching visibility for scheduled launches. Retain a distinct quiet check 15 minutes before candle lighting. No retry after a successful confirmation, cancellation, observance start, loss of required safety information or HOME urgency.

## Requirements and success criteria

- FR1. All options default off. Explicit timetable sensors retain priority. A failed publication cannot change observance, plan execution or scheduling. Do not include private URLs, credentials or copied publications.
- FR2. Separate launch receipt, focus, visibility and sustained activation. Old pages cannot confirm a new dispatch. Preserve script targets with no confirmation support.
- FR3. Use one scheduler per target. Keep retries silent, bounded and cancellable. Reconfiguration, removal, reload and restart must not duplicate attempts. A failed target cannot trigger retries on another display.
- FR4. Preserve import/export, existing layouts, localization and interaction gating. Verify with fictional source data, isolated browser fixtures and disposable HA. No household deployment, announcements or live alerts.
- FR5 (US2). Once a viewer activates the opt-in Silk fallback, a lost HA connection must leave the same local keep-alive running. Withhold reports while disconnected. On reconnection report the actual page and playback state immediately, including while observance locks the controls. If playback was interrupted, report inactive and do not restart audio automatically. Release playback on deactivation, removal or withdrawal of the opt-in.
- FR6 (US2). A visible, previously activated page must report a released screen wake lock and its subsequent recovery promptly. Keep the existing rate limit on periodic wake requests and never request fullscreen, launch the browser, change device settings or initiate new playback during recovery. A hidden page cannot report activation.

## Assumptions

KSYM publishes local Israel time. A confirmed script forwards the supplied URL unchanged and honors quiet retries. An external controller uses its own existing authenticated activation endpoint. Physical Echo endurance and a household cutover are separate acceptance work.

### US2 · Recovering an interrupted fullscreen display

- FR7. Only a managed target explicitly activated by a viewer and then observed fullscreen may request automatic recovery. Permit one local browser request per activation after interruption and two continuous seconds visible, focused, connected and clear of configured alerts. A missing observance state blocks attempts. A card may opt out with `fullscreen_recovery: false`. Stop on target removal, deactivation, card removal, explicit Exit or Escape. A page that stays focused after a normal fullscreen exit must remain windowed.
- FR8. Treat rejection, a pending request and an unconfirmed result as windowed. Keep a single keyboard-accessible restore control available outside observance when safe. Reuse a playing keep-alive without pausing or restarting it. Keep the existing heartbeat contract. No new launch, storage, telemetry, synthetic gesture or browser navigation for recovery.

Acceptance covers accepted, pending and denied requests, an initial denial, explicit Exit, alert and connectivity interruptions, keyboard recovery in Hebrew and English, and independent wake and audio lifetimes.

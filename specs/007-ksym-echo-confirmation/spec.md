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

## Assumptions

KSYM publishes local Israel time. A confirmed script forwards the supplied URL unchanged and honors quiet retries. An external controller uses its own existing authenticated activation endpoint. Physical Echo endurance and a household cutover are separate acceptance work.

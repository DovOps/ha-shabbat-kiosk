# Shabbat Kiosk product specification

**Status** — Standalone HA setup, persistent Oref controller, administrator simulator, managed profile widgets, launch target lifecycle, optional Shabbat Flow, synagogue schedule and blueprint widgets, six selectable locales, guided dashboard setup, configuration backup and restore, reproducible HACS packaging and a project microsite implemented in development. See the [current milestone](../specs/008-readonly-ha-floorplan/verification.md) for verification and follow-on work. A private household kiosk provided a working reference for the display, launch sequence, alert state machine and isolated simulator. Public implementation and verification progress are tracked independently in specs/.

## 1. Purpose and architecture

A standalone Home Assistant (HA) custom integration for informative, primarily
hands-free displays during Shabbat, Yom Tov and consecutive observances.
Users can install it with HACS or manually. A configured browser can show
the kiosk even when optional integrations are absent.

Shabbat Kiosk owns layouts, presentation, display configuration, interaction
policy, display target lifecycle, alert presentation and test simulation.
Shabbat Flow can contribute read-only plan data when installed. Calendar
providers, weather, synagogue schedules, floorplans, Oref Alert and target
launch mechanisms can be independently enabled. The installation must coexist
with other dashboards, automations and scheduling integrations.

### Reference behavior

A private installation previously demonstrated a large clock, religious and
civil date, parasha, candle lighting and Havdalah, local weather, independent
HOME/All Areas alert and Issur Melacha badges, read-only plan and floorplan
information, a bilingual timetable, a persistent light/dark theme, countdown,
scheduled Echo Show launch, amber/red alert headers and an administrative
simulator. These behaviors guide the reusable product. See [verification
levels](#7-verification-and-migration).

## 2. Setup and widgets

| ID | Requirement |
| --- | --- |
| SK-01 | Install independently and expose an authenticated HA kiosk view or documented Lovelace card with stable URL; guided setup and preview are the target workflow. |
| SK-02 | Configure by entity selection and location/convention. Support Israel/diaspora dates, timezone, candle lighting, Havdalah, contiguous Shabbat/Yom Tov and daylight-saving boundaries. |
| SK-02a | A selected published timetable supplies a matching Friday/Saturday pair for display and countdown. Clearly identify both dates on wrong-week fallback. See [published times](../specs/006-published-times/spec.md). |
| SK-02b | Optional KSYM retrieval supplies dated service rows and the published display pair. Refresh every 30 minutes while current, 10 minutes otherwise. Suppress stale rows and keep observance scheduling independent. |
| SK-03 | Named display profiles with widget layout, font scale, light/dark theme, language, display size and target selection. Allow shared and target-specific preferences. |
| SK-04 | Configure, add/remove, reorder and size widgets in an admin editor. Optional sources give useful unavailable feedback; empty optional widgets can be hidden. |
| SK-05 | Keep displays readable and mostly noninteractive while the configured Issur Melacha state is active or unavailable. Theme controls are gated; real alerts and periodic display information continue. Provide pre-observance activation when required. |

### Widget catalog

| ID | Widget | Expected behavior |
| --- | --- | --- |
| W-01 | Clock | Large local time, optional seconds and 12/24-hour display. |
| W-02 | Calendar | Civil/Hebrew date, parasha, holiday, candle lighting and Havdalah. |
| W-03 | Issur Melacha | On, off or unavailable from configured observance entity. |
| W-04 | Weather | Temperature/unit and current condition, optional forecast; configured HA weather entity. |
| W-05 | Alerts | Distinct household and broader-area status plus emergency header override when enabled. |
| W-06 | Synagogue schedule | Configured calendar, schedule feed or manual entries, including bilingual labels, applicable date, last published time and stale indication. |
| W-07 | Blueprint | Read-only image with markers or a [linked HA Floorplan](../specs/008-readonly-ha-floorplan/spec.md). Preserve supported visual rules without device or navigation actions. |
| W-08 | Shabbat Flow | Optional upcoming/current plan summary, Automation Active for armed/running plans and Not Activated for inactive plans (separate unavailable state), next planned change and read-only schedule. |
| W-09 | Entity widget | Configurable status and measurements with label/icon/unit/formatting. |
| W-10 | Notice | Optional plain-text announcements or reminders configured in advance. |
| W-11 | Countdown | Prominent minutes until the selected upcoming candle-lighting timestamp. Default starts two hours before the event; clock for 32 seconds, countdown for 8 seconds per 40-second cycle. Whole minutes rounded up, clock restored at candle lighting; stable layout. |

Countdown options include enable/disable, lead time, interval and duration.
A missing, expired or invalid time preserves clock display. The emergency
header takes precedence over clock/countdown alternation and remains readable
in either theme. With sufficient space, weather sits beside the clock and
alert/observance badges sit near the title. Content can scroll automatically
where necessary. All public fixtures use fictional layouts and entities.

## 3. Display targets

| ID | Requirement |
| --- | --- |
| SK-06 | Ordinary browser URL, optional HA action/script targets, Amazon Echo Show via existing supported browser/skill tooling, Fully Kiosk Browser tablets and other connected-browser targets. Device-specific launch adapters are optional. |
| SK-07 | Manual launch, scheduled pre-candle-lighting launch with per-target offsets, continuous observance, optional restoration at final Havdalah, bounded retries, restart recovery and protection against duplicate launches for an already active page. |
| SK-08 | Track launch requested, page visible, fullscreen/keep-alive, last seen and unavailable independently per target. Explicit administrator test launch. One failing device must leave other targets usable. |
| SK-09 | Echo Show reference sequence: prepare target, open kiosk, pre-observance fullscreen activation if browser requires a gesture, and quiet retry only if missing. Optional voice/volume/DND preparation is configured separately from display launch. |
| SK-09a | An opt-in Silk browser bridge reports activation to an external owner. Alternatively a URL-aware Echo script receives a unique launch ID, one quiet retry after ten seconds if unconfirmed and a separate T−15 fallback for scheduled launches. See [confirmation contracts](../specs/007-ksym-echo-confirmation/contracts/interfaces.md). |
| SK-09b | Preserve an already activated Silk keep-alive across HA disconnections. Report actual activation on reconnect and native wake lock recovery. Respect media interruptions and never relaunch a browser for recovery during observance. |
| SK-09c | An activated target may try once to restore interrupted fullscreen after two seconds of safe foreground visibility. Respect Exit, card opt-out and alert priority. Provide a manual restore control only when interaction is permitted. |
| SK-09d | [Scheduled dimming](../specs/009-night-dimming/spec.md) is optional. Set the local hours and percentage in integration options, per profile or on the card. Keep local alerts at normal brightness and preserve fullscreen, the theme and device settings. |
| SK-10 | Expose target health and a read-only Shabbat Flow adapter. Coordinate schedules when other integrations manage the same display. |

Device compatibility and endurance over a complete observance must be
demonstrated in a test installation. User gesture needs, firmware differences,
and restoration after interruption are explicit adapter capabilities.

## 4. Optional Oref Alert presentation

| ID | Requirement |
| --- | --- |
| SK-11 | Configure Oref status sources and relevant HOME shelter areas separately from wider area information. Remote-only events change their own badge under default policy. |
| SK-12 | Normal theme for normal status; full-width amber header during relevant warning; red header for unresolved local alert, with shelter-specific language where appropriate; explicit uncertainty on unavailable source. Text, icon and area accompany color. Clock remains visible; both themes and Hebrew/English supported. |
| SK-13 | Amber backoff default 20 minutes, bounded 1–120 minutes from latest relevant warning. Repeat warnings extend the interval. A verified warning end may clear immediately. Current provider warning or unavailable source preserves amber beyond the interval; otherwise expiry can return to normal when the provider is healthy and inactive. |
| SK-14 | Persist per-area active record across kiosk reload, backend restart, source expiry and loss of connection. Only a newer, matching verified provider end can resolve that area's latch. Synthetic/manual, ambiguous or negative clearance wording, unrelated area, old event and timeout are insufficient clearance evidence. An active condition takes priority over warning. |
| SK-15 | Visual live alert controller is independent of production alarms and announcements. Alert display is supplementary; official emergency guidance remains authoritative. |
| SK-16 | Browser-local design preview receives deterministic records and clock, with a conspicuous simulation label in every test state. |
| SK-17 | Administrator-managed platform simulation uses its own state and event namespace. Confirmed warning, shelter, all-clear and stop, with optional confirmed shared-display and selected test audio. |

The initial provider under study is [Oref Alert](https://github.com/amitfin/oref_alert).
Its area enum distinguishes normal, advance warning and active alert. Binary
HOME and country sensors illustrate distinct scope; record provenance matters
when the source creates synthetic end records. The reference controller
observed a specific provider version and used category 14 for advance
warnings, categories 1/2 for shelter wording, other supported categories for
generic active-alert wording and category 13 plus affirmative end-message
text and recognized source provenance for verified clearance. Validate
supported version record shapes, area identifiers, ordering, expiry and
localization. A generic alert provider must define its own semantics.

### Simulator behavior

- Admin preview defaults to silent, using separate test-state presentation.
- A platform dispatch requires explicit confirmation and produces a
  dedicated simulation event/state with a test marker and event kind.
- Four choices: warning, shelter, all-clear, stop. Default lifetime
  60 seconds, configurable 10–300 seconds. Use conspicuous **SIMULATION —
  NOT LIVE** identification. Expiry, stop and restart clear simulated state.
- Display sharing is an explicit opt-in; a real warning/alert or uncertain
  provider status immediately overrides shared simulations. The independent
  local preview remains available.
- Optional sound requires an administrator-selected available target and
  separate confirmation. Speech is clearly marked as test-only, uses
  existing target audio settings, and invokes the chosen test capability
  independently of production emergency preparation or automation hooks.
- Production provider sensors, real alerts, their native synthetic/end
  actions, production announcements, sirens and device controls remain
  outside the simulation action path.
- A management page shows configured source and areas, live phase and
  last record, backoff, provider availability, configured relevant
  automations, simulation state and target options.

### Acceptance

Exercise initial warning, renewal/expiry, explicit warning end, direct active
alert, duplicate/out-of-order or unrelated ends, synthetic expiry/manual end,
unknown provider, matching verified clear across all relevant areas and
reload/restart recovery. Verify remote-only activity leaves HOME status
independent. Verify both themes, mobile/landscape and bilingual alert text.
Explicitly observe silent isolation, confirmation, bounded timer, real-state
priority and chosen single-target test speech in a test environment before
claiming full interoperability.

## 5. Delivery milestones

1. Portable reference foundation with separately configured clock, calendar,
   weather and observance display, countdown and alert/simulator contract.
2. Installable HA setup and managed profile/widget editor implemented,
   including generic readings, dated manual/calendar/entity synagogue schedules,
   notices, plan status and read-only blueprint artwork with live state markers.
   English, Hebrew, French, Spanish, Russian and Arabic are configurable.
   Guided Lovelace dashboard creation is implemented. Linked HA Floorplan widgets can reuse the original SVG, CSS and supported visual state rules.
3. Generic target lifecycle with browser, Echo Show script, Fully Kiosk
   Browser and HA script adapters implemented, with persistent opt-in
   scheduling, bounded retry, restoration and observed health. Demonstrate
   physical device compatibility and full-observance endurance separately.
4. Optional Shabbat Flow read-only summary adapter and absence-of-integration tests implemented. Validate installed-provider interoperability separately before migration.
5. Oref provider contract, state persistence and management simulator are
   implemented in development. Complete installed-provider version compatibility,
   physical target/audio delivery and live-cycle acceptance before migration.
6. Guided administrator onboarding, configuration-only export/import with
   explicit review, paused schedules and interrupted import recovery,
   installation documentation, reproducible HACS ZIP and automated release
   qualification are implemented. A responsive project website and GitHub
   Pages workflow are included. The site is published on GitHub Pages. Versioned release publication
   and physical acceptance remain pending.

## 6. Community research

See [ecosystem research](ecosystem.md). Investigate existing integrations and
established HA components first; review exact interfaces and licenses before
adopting third-party code. Collaboration and optional adapters remain possible.

## 7. Verification and migration

The private household reference had deployed clock, themes, weather, status
badges, alert controller, countdown, live floorplan, timetable, plan summary,
Echo launch and simulator management. Its visual tests exercised desktop,
960×540 landscape and mobile layouts; time fixtures exercised countdown
boundaries and observance scheduling; alert fixtures exercised warning
renewal, red latch and verified end. An actual normal-state kiosk and
management page rendered successfully. The household user confirmed the
platform simulator worked while production Oref alerts remained independent.

The exact optional test-audio and active-alert cycle coverage was unspecified
in the user report; real emergency transitions, full-observance fullscreen
persistence and recovery across actual active-alert restart need further
verification. All household source bindings and evidence remain private.
The standalone project's tests establish its own status.

Migrate by implementing portable entity/provider bindings and target adapters,
using fictional fixture-based parity tests, testing in a disposable HA
instance, and only then proposing an explicit household cutover with a
rollback path. Keep the current household installation operating throughout
development.

# Feature Specification — Optional Shabbat Flow, synagogue schedules and blueprints

**Branch** main | **Created** 2026-12-23 | **Status** Implemented and verified in isolation (development build)

**Input** Extend the standalone kiosk with optional Shabbat Flow integration,
configurable synagogue schedules, read-only blueprint widgets and multilingual
settings. Test
independently of the existing household kiosk.

**Related** SK-01–05, SK-10, W-06–09; [product spec](../../docs/product-spec.md)
and [feature 003](../003-widgets-launch-targets/spec.md).

## User scenarios

### 1. Read Shabbat Flow plan information (P1)

An administrator explicitly enables publication of a minimal Shabbat Flow
summary to HA dashboard users, then adds a Shabbat Flow widget to a
profile. The widget shows Automation Active for armed/running plans,
Not Activated when no plan is active, selected current/upcoming plan
dates, next pending planned change and a bounded optional timeline.
Approved but inactive plans are identified as inactive. Missing, unhealthy,
incompatible or disabled Flow is separately identified. No planner
operation, approval, arming, disarming, calendar scheduling or device action
is performed.

**Independent test:** Install Kiosk in disposable HA with no Flow, enable
the adapter, attach a fictional read-only provider using the actual Flow
listing/detail contract, exercise armed/running/approved/empty/error/unload,
and check that no private identifiers or mutable plan data are published.

### 2. Manage a synagogue schedule (P1)

An administrator adds a schedule widget, chooses manual dated bilingual
service rows, a selected HA calendar, or a structured HA entity attribute.
They set the number of applicable days, maximum rows and publication
staleness threshold. Dates and services render in chronological order,
in the configured kiosk timezone and language. A manual or entity schedule
can show its publication date; calendar data shows its last successful
retrieval separately. Empty, outdated and unavailable data are distinct.
On a temporary calendar error, cached rows can display with an explicit
stale indication.

**Independent test:** Test editor validation and persistent rows, authentic
calendar GET contract in isolated HA, entity feed and manual date filtering,
bilingual fallback, expiry, stale cache and calendar permission/error
handling using fictional schedules.

### 3. View a state-aware read-only blueprint (P1)

An administrator configures a same-origin HA local floorplan image or image
entity and assigns live entity markers using percentage coordinates. Each
marker has an optional friendly label, display mode, icon and optional
on/off image overlay. The floorplan keeps its natural proportions, geometry
does not mirror in Hebrew, and markers reflect current state without tap,
hold, double-tap, keyboard or service actions. Missing artwork and entity
states remain explicit. The emergency header stays above configured widgets.

**Independent test:** Configure fictional map art and marker coordinates,
verify position/readability, on/off/unavailable updates, image-load/error,
responsive and RTL rendering, and no service calls from gestures.

### 4. Choose a kiosk language from settings (P1)

An administrator chooses English, Hebrew, French, Spanish, Russian or
Arabic globally or overrides it per display profile. Auto follows the HA
language with English fallback for unsupported locales. Display, management,
alert simulator, settings and optional widget labels use the configured
language; Hebrew and Arabic are RTL. The synagogue schedule can optionally
supply additional translated labels. Provider-supplied names remain as
provided with language fallback. Test speech uses the selected integration
language and remains explicitly marked as a test.

**Independent test:** Persist a French integration language and Arabic
profile, exercise all six browser locales, Arabic/Hebrew direction and
translated schedule rows, and verify a separately confirmed simulated
speech payload in the chosen language.

## Requirements

- FR-001 Persist opt-in Flow setting and new widget types in the existing
  configuration/layout schema; preserve old profiles and YAML overrides.
- FR-002 Read the installed Flow 0.40.0 read-only contract, publish only
  status, period dates and bounded localized next/timeline data. Do not
  depend on or mutate Flow. Disabled/unavailable status is distinct.
- FR-003 Provide manual, calendar and entity schedule modes with structured,
  validated dates/times, localized labels, chronological order, date horizon,
  published/retrieved and stale/unavailable indicators.
- FR-004 Calendar reads use the dashboard user's authenticated HA calendar
  GET endpoint with a bounded query and refresh interval; no write actions
  or credential storage.
- FR-005 Render a read-only local image or image entity floorplan with
  validated 0–100 percentage coordinates, entity states, safe local image
  overlays, noninteractive markers and load/error presentation.
- FR-006 Support the three widgets in the multilingual editor and draft preview;
  fixed alert header and observance policy remain in effect.
- FR-007 Verify actual isolated HA configuration/storage and HA calendar
  contract, Flow contract and browser fixtures, with no household access.
- FR-008 Provide the six supported locales through HA configuration and
  profile settings with RTL layout and native date/time formatting.

## Success criteria

- Configured widgets persist and render independently in all supported languages,
  both themes and multiple screen sizes.
- Shabbat Flow absence or failure cannot stop the kiosk or show a false
  inactive status; provider state is never mutated.
- Manual and calendar schedules show actual dates and freshness, where
  publication metadata is supplied; stale data is visibly identified.
- Blueprint shows live entity state and full artwork without invoking
  control actions, including during observance.

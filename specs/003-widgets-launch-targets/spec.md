# Feature Specification — Configurable widgets and launch targets

**Branch** main | **Created** 2026-12-23 | **Status** Implemented and verified in isolation (development build)

**Input** Continue the standalone integration with configurable widgets and
launch targets, including Amazon Echo Show. Test separately from the household.

**Related** [Product specification](../../docs/product-spec.md), SK-01–10,
W-01–11; builds on [feature 002](../002-ha-integration-simulator/spec.md).

## User scenarios

### 1. Edit a profile and preview it (P1)

An admin selects an existing display profile and sets theme, language, font
scale and ordered widgets. They add/remove/reorder timings, calendar, entity,
notice, schedule, plan and read-only image widgets, choose full or half width,
and preview the draft. Clock, alert header and observance gating are always
available; weather visibility is configurable. Multiple targets may share
the profile. Existing cards without saved layouts keep their defaults.

**Independent test** Configure two profiles in an isolated HA instance, verify
saved settings and reload, preview draft, reorder and hide widgets with
keyboard-accessible controls. Verify explicit YAML overrides and Hebrew RTL.

### 2. Configure and test a display target (P1)

An admin assigns a target ID, profile and HA view URL. Browser targets may
be opened manually. Echo Show and generic HA script targets invoke an
explicitly selected script, receiving kiosk URL, target and profile
variables. Fully Kiosk targets use the documented load_url action for a
selected device. A separate administrator confirmation is required to test
launch or restore. A visible browser reports target health and activation
independently of a successful dispatch. A user may request fullscreen and
screen wake lock before observance if supported by the browser.

**Independent test** Stub the script and Fully Kiosk services in an isolated
HA installation, check exact payloads, authorization, health, target
isolation, missing service, browser-only behavior and reload. Mock
fullscreen and wake lock in browser fixtures. No physical Echo is used.

### 3. Schedule and recover launch lifecycle (P1)

An administrator explicitly enables a launch schedule on an action-capable
target, chooses a lead time, retry interval and maximum attempts. The
controller uses the configured candle-lighting and final Havdalah timestamps,
retains the accepted window through provider rollover/restart, allows a 45-second
startup reporting grace, and attempts
only missing displays. A fresh visible heartbeat prevents duplicate
launches. Optional selected restore script runs once after final Havdalah
if the target was managed for that window. Missing or invalid dates cannot
start an automatic window. A target failure does not block other targets.

**Independent test** Exercise fictional dates, healthy and missing pages,
bounded attempts, restarted controller, provider rollover, optional restore
and independent targets through the actual HA state machine.

## Requirements

- FR-001 Persist per-profile layout and appearance with server validation,
  backward compatibility and explicit YAML override support.
- FR-002 Provide an English/Hebrew management card with accessible widget
  editing, draft preview, target editing, status and confirmed actions.
- FR-003 Display read-only entity readings, plan status, schedule text,
  notice and HA image entities; always retain clock/emergency header.
- FR-004 Use browser URL, generic script, Echo Show script and Fully Kiosk
  device adapters, with no required external integration.
- FR-005 Track dispatch outcome, last heartbeat, visibility, fullscreen,
  keep-awake and connection freshness per configured target. Report observed
  browser capabilities rather than inferring success from service calls.
- FR-006 Schedule only opt-in action targets with valid observance windows;
  persist attempt and restore records, suppress duplicate/fresh targets,
  bound retries, and allow recovery after restart.
- FR-007 Keep manual test actions administrator-only and confirmed; ordinary
  authenticated browsers can only report configured target/profile health.
  Keep existing alert/provider/voice state independent.
- FR-008 Test exclusively in disposable HA and offline browser fixtures,
  document actual limits, commit signed-off changes directly to main.

## Success criteria

- Two independent profiles and targets survive reload and Core restart.
- Widget selection, ordering, sizing and profile overrides work in both themes
  and Hebrew RTL without hiding emergency presentation.
- Confirmed launch, optional restore, heartbeat and opt-in schedule use
  configured target only. No production or real device service is invoked.
- Physical Echo Show activation, skill/routine setup and complete observance
  endurance remain separate device acceptance checks.

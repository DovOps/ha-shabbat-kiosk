# Implementation Plan — Configurable widgets and launch targets

**Branch** main | **Spec** [spec.md](spec.md)

## Architecture

Add one integration-owned HA Store per config entry for validated profile
layouts, launch targets and schedule progress. Existing config flow keeps
its profile IDs and entity selections; a new administrator card manages
layout and target configuration without reloading the Oref controller.
Layout and target configuration are published through the existing settings
sensor, health through a dedicated sensor. Profile amendments override
global display defaults before explicit card YAML.

Native Web Components use the existing renderer, with ordered full/half
width read-only content below a fixed emergency-aware clock and status
header. Add a management card with local draft and preview. No third-party
UI runtime or external identity credentials.

Target controller dispatches only configured script or Fully Kiosk service.
Echo Show requires a user-provided HA script wrapping a previously installed
Alexa skill/routine or compatible launch integration. Browser targets use
the configured URL directly. Browser heartbeats describe observed state,
and fullscreen/wake-lock are browser-requested capabilities. Keep the
automatic scheduling path independent of the emergency alert model.

Use HA Store atomic writes and a lock to serialize persisted state before
each dispatch. Run scheduled checks once per interval. Each target retains
its candle/end pair and finite attempt count across restart, using the
configured final Havdalah timestamp. Optional restoration runs once after
the recorded end; failures are surfaced. Avoid duplicate launches when a
recent visible heartbeat exists. New windows require valid future end
timestamps, and auto scheduling defaults off.

## Verification

Python tests for validation and deterministic scheduling, existing HA
regression tests and additional real Core test in disposable Docker with
network disabled, plus browser tests with fictional states/actions and
desktop/mobile/RTL. No household or physical target calls.

## Constitution check

Use existing HA interfaces, independent opt-in adapters, admin-confirmed
actions, read-only observance-aware display, fictional fixtures and signed
commits. Firmware-dependent fullscreen and complete observance endurance
require separately authorized test-device acceptance.

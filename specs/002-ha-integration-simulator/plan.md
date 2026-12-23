# Implementation Plan: Configurable HA integration and simulator

**Branch**: main | **Date**: 2026-12-23 | [Spec](spec.md)

## Summary

Add a singleton HA config-entry integration around the portable display and
provider model. Register versioned static resources, configure entity
bindings using selectors, publish settings/live/simulation sensors and keep
the alert controller durable with HA Store. Reuse the first feature's
renderer and pure alert policy, with profile-targeted simulation and an
administrator management card. Verify against a separate HA core instance.

## Technical context

- Home Assistant core 2026.12.3 as isolated reference environment; supported
  minimum is bounded by interfaces exercised in the isolated environment.
- HA config flow and options flow, entity selectors, SensorEntity, Store,
  event helpers, admin-restricted service actions and async static resources.
- Python standard library plus HA-provided dependencies; no external runtime
  libraries. ES modules/native Web Components. Translation files in English
  and Hebrew.
- On HA shutdown/unload, stop scheduled callbacks and remove runtime
  references; keep valid provider records across reload/restart. For removal,
  delete that config entry's store.
- No direct Oref network access; optional Oref adapter observes selected
  HA state entities only. Optional audio adapters use selected HA TTS or
  explicitly configured Alexa media notification service.
- Docker isolated test or equivalent real HA runtime, with fictional data,
  isolated config directory and fake audio service. Node/browser tests
  exercise the management card and display selection.

## Architecture and contract

    config_flow / options
             |
    config entry -> controller -> Store (live records only)
             |           |       |
    settings sensor  live sensor simulation sensor
             |           |       |
         kiosk frontend / management frontend
                        ^
                 admin actions + isolated event

One config entry owns its initial default profile and explicit allowed
display profile identifiers. Sharing selects a profile; physical target
identity and launch scheduling are later adapter work. An Oref-disabled
installation can run management-only simulations, with shared/audio gated
until an optional live source is enabled and normal. The settings sensor
publishes the actual registered live/sim entity IDs so renamed entities
remain usable by the renderer. Explicit Lovelace card config values win over
stored defaults.

Live record state is scoped per configured/discovered HOME area, survives
restarts and is never mutated by simulation. A real reported active state
with no usable record has a conservative provisional latch; future real
record may resolve the provenance, but synthetic records cannot clear it.
A source/Store failure yields uncertainty and preserves known urgency.

## Constitution check

The first feature's renderer is reused; production provider state and
simulation events remain independent; all test data and config locations
are fictional/temporary. Both languages retain functional accessible
controls. The isolated test runtime is the only HA instance to be changed.

## Project structure

    custom_components/shabbat_kiosk/
      __init__.py
      manifest.json
      config_flow.py
      configuration.py
      const.py
      provider.py
      alert_model.py
      alert_controller.py
      sensor.py
      services.yaml
      strings.json
      translations/{en,he}.json
      www/{kiosk-core.mjs,shabbat-kiosk-card.js,shabbat-kiosk-admin.js}
    tests/
      test_alert_model.py
      ha_integration.py
      preview.browser.mjs
      kiosk-core.test.mjs
    specs/002-ha-integration-simulator/

# Implementation Plan: Portable kiosk foundation

**Branch**: main | **Date**: 2026-12-23 | [Spec](spec.md)

## Summary

Create a reusable Lovelace card and alert model from demonstrated reference
behaviors. The basic display consumes standard HA entities and configurable
presentation state. An isolated fixture allows preview and testing before an
integration or household migration.

## Technical Context

- Language: Python 3.11+ standard library; modern ES modules, native web
  components, built-in Node test harness.
- Storage: Card-local theme preference; injectable ordered alert record
  map, with persistent HA storage planned in the provider adapter.
- Testing: Python unittest and Node built-in test runner; Chromium
  browser smoke verification when available.
- Platform: Lovelace resource and ordinary browser fixture, zero runtime
  third-party frontend dependencies, configurable entity sources.
- Target: Landscape/portrait, including approximately 960×540 kiosk
  display size, default English/Hebrew RTL.

## Constitution Check

Optional providers and the local preview operate independently. Interaction
fails closed, real alert priority remains explicit, and synthetic data
cannot mutate provider state. Public source uses entirely fictional
fixtures. Existing Apache 2.0 license governs project source.

## Project Structure

    docs/
      product-spec.md
      ecosystem.md
    specs/001-portable-foundation/
    custom_components/shabbat_kiosk/
      alert_model.py
      www/kiosk-core.mjs
      www/shabbat-kiosk-card.js
    examples/
      preview.html
    tests/
      test_alert_model.py
      kiosk-core.test.mjs

## Approach

1. Resolve the reference's functional contracts into public requirements
   and fictitious inputs.
2. Port the pure alert model and timing functions; add fixture tests.
3. Provide configurable read-only rendering, theme gate, responsive
   display and safe status precedence. Use the same rendering in the preview.
4. Document manual local preview/HA resource evaluation, the future HA
   lifecycle and administrator services, and verification evidence.
5. Maintain installed household resources. Plan future integration entry,
   provider persistence/configuration and delivery adapters.

# Verification: Portable kiosk foundation

**Date**: 2026-12-23

**Scope**: Reusable source and isolated fictional browser preview.

| Check | Evidence | Status |
| --- | --- | --- |
| Spec Kit scaffold | Official v1.5.1 initialization; feature directory resolved by prerequisite script on main | Passed |
| Pure alert adapter model | Six Python unittest cases covering warning renewal, hold, outage, stale/remote/synthetic/ambiguous clearance, matching newer end, multiple-area ordering, generic active category, JSON round-trip of red state, and Israeli record timestamp | Passed |
| Presentation core | Four Node test cases covering exact countdown boundaries, validation, timezone offsets, explicit theme gate, disconnection, live priority and simulation expiry/opt-in | Passed |
| Browser fixture | Optional Chromium smoke test, isolated loopback, all visual test states, 45-minute countdown and clock, live override, theme preservation/gate, Hebrew RTL, both themes at 1280×800, 960×540 and 390×844 | Passed |
| Source review | Generic entities, fixture data, no hardwired household location, floorplan, API keys or installation dependencies; distinct custom card type | Passed |
| Standalone HA installation | Pending integration entry and resource registration; manual resource has not been installed in a test HA instance | Pending |
| Platform simulator and optional audio | Card consumes labeled simulation state; isolated preview exercised. HA management actions, durable adapter, shared display and confirmed audio are next feature work | Pending |
| Physical display / real Oref emergency cycle | No production action or live emergency test performed | Pending |

Commands:

    python3 -m unittest discover -s tests -v
    node --test tests/kiosk-core.test.mjs
    node --check custom_components/shabbat_kiosk/www/shabbat-kiosk-card.js
    CHROME_PATH=/path/to/chromium node tests/preview.browser.mjs

Browser smoke verification uses an optional local Playwright Core installation.
The first two suites have no supplemental runtime dependencies.

The prior private reference is the behavioral basis, not verification of
this card against an actual HA installation. Existing household deployment
and source remain independently managed.

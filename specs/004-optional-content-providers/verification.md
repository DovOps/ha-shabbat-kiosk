# Verification — Optional content providers and multilingual settings

## Results

- Existing Python Oref policy tests, Node presentation tests, browser
  fixture and isolated Core integration/launch-target suites passed.
  A separate Node suite checks schedule date validation, sorting, local
  timezone conversion, all-day event coverage, publication age, artwork
  boundaries, marker state and six-language selection.
- A disposable Home Assistant Core 2026.12.3 installation ran with
  network disabled and a temporary configuration directory. The actual
  Shabbat Flow 0.40.0 source from public revision
  [3564a28](https://github.com/DovOps/ha-shabbat-flow/commit/3564a284f44634ec3110d2edd48abcf34728d47d)
  was mounted read-only from a source archive. Tests instantiated its real
  executor with fictional in-memory runs and invoked the actual execution
  listing and frozen detail projections. The executor was never loaded,
  armed, ticked, or allowed to dispatch any device action. The Kiosk
  adapter was tested for default disabled, missing, active, running,
  approved, inactive, malformed, error and removed provider states.
  It bounded the timeline, excluded private IDs and mapping, and left
  provider data identical through reads.
- The same HA test added an actual Local Calendar via its config flow,
  created timed and all-day fictional events, verified unauthorized GET
  rejection, and retrieved events as a separate authenticated non-admin
  user through HA's calendar REST view. The resource module was served by
  the integration. No external calendar or cloud source was contacted.
- The HA test exercised confirmed admin-only widget persistence, invalid
  dates, invalid sources, artwork-path and coordinate validation, per-profile
  Arabic and integration French settings, reload and complete Core restart.
  The Oref regression additionally verified an explicitly confirmed test
  audio message in French through the stubbed HA TTS service.
- The independent Chrome/Playwright content fixture exercised a
  fully loaded fictional PNG blueprint, live on/off/unavailable states,
  image-overlay switching, missing artwork, HA image entity mode, fixed
  marker geometry in RTL, and no service invocation from click/double-click
  gestures during observance. It exercised the editor, preview and save
  payload, actual Flow summary presentation with mock HA state, dated
  schedules, calendar GET-only requests and stale cached rows on failure.
  It checked English, Hebrew, French, Spanish, Russian and Arabic
  headings, plan state, schedule labels, LTR/RTL direction, localized
  manager/alert card, Spanish profile selection, dark mode and mobile
  blueprint proportions. Existing alert/display tests cover both themes,
  desktop/kiosk/mobile widths, observance lock and real-urgency priority.

## Reproduce

From the kiosk repository root with Chrome and Docker available:

    python3 -m unittest discover -s tests -v
    node --test tests/*.test.mjs
    CHROME_PATH=/path/to/chromium node tests/preview.browser.mjs
    CHROME_PATH=/path/to/chromium node tests/content.browser.mjs
    docker run --rm --network none --entrypoint python -v "$PWD:/repo:ro" ghcr.io/home-assistant/home-assistant:2026.12.3 /repo/tests/ha_integration.py
    docker run --rm --network none --entrypoint python -v "$PWD:/repo:ro" ghcr.io/home-assistant/home-assistant:2026.12.3 /repo/tests/ha_displays.py

For the Flow contract and Local Calendar test, use the publicly committed
Flow source, not a household configuration:

    flow_fixture=$(mktemp -d)
    git -C /path/to/ha-shabbat-flow archive 3564a284f44634ec3110d2edd48abcf34728d47d custom_components/shabbat_flow | tar -xf - -C "$flow_fixture"
    docker run --rm --network none --entrypoint python -e FLOW_SOURCE=/flow/custom_components/shabbat_flow -v "$PWD:/repo:ro" -v "$flow_fixture:/flow:ro" ghcr.io/home-assistant/home-assistant:2026.12.3 /repo/tests/ha_content.py

## Verification boundaries

Flow interoperability was tested against its actual reviewed read projection
source in an isolated HA host with fictional executor state. A fully
installed and executing Flow instance was not exercised. Physical Echo Show,
full-observance endurance, TTS device language capability, external calendar
feeds, and automatic import of arbitrary existing interactive floorplan
cards remain separate acceptance or follow-on work. User-provided names and
schedule text are displayed as supplied, with translated-label fallback.

The screenshot fixture artwork is a fictional schematic created for this
test. The existing household kiosk, Flow installation, automations, provider
state and physical devices were never accessed or modified during testing.

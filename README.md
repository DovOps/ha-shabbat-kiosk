# Shabbat Kiosk

A standalone Home Assistant display for Shabbat and Yom Tov. Development
draws on a working private reference and uses [Spec Kit](https://github.com/github/spec-kit)
to guide the portable extension.

## Project status

The development integration provides an HA configuration/options flow,
a reusable clock and status display, persistent local Oref alert state,
and administrator-controlled simulation. Named display profiles can be
targeted by shared visual simulations. Configurable widget layouts,
launch targets, and the Shabbat Flow adapter are planned follow-on work.

- [Product specification](docs/product-spec.md)
- [Community ecosystem research](docs/ecosystem.md)
- [Portable foundation](specs/001-portable-foundation/spec.md)
- [Current milestone specification](specs/002-ha-integration-simulator/spec.md)
- [Implementation plan](specs/002-ha-integration-simulator/plan.md)
- [Task status](specs/002-ha-integration-simulator/tasks.md)
- [Verification record](specs/002-ha-integration-simulator/verification.md)

## Install a development build

Use a separate test instance running Home Assistant 2026.12.3 or later.
For manual installation, copy the entire
`custom_components/shabbat_kiosk` directory to the instance's
`custom_components` directory and restart HA. The repository has the
HACS integration structure. A versioned HACS release is pending.

1. Open Settings → Devices & services → Add integration → Shabbat Kiosk.
2. Configure optional calendar, weather and observance entity bindings,
   language, theme, clock and candle-lighting countdown. Enter named
   display profiles, one per line.
3. In the alert setup step, optionally enable Oref Alert. Choose its HOME
   binary sensor, optional area/status and event entities, and wider-area
   binary sensor. Specify HOME areas one per line, or use the HOME source's
   area list. Save the amber backoff (default 20 minutes).
4. Leave audio mode at None for silent simulations, or configure test-only
   TTS (one HA TTS entity and allowed media players) or Alexa Media Player
   (allowed media players). Optionally list related automation entities for
   read-only management diagnostics.
5. Add the following dashboard resource as a JavaScript module in Settings →
   Dashboards → Resources (advanced mode may be required).

       /shabbat_kiosk/static/shabbat-kiosk-card.js

6. Create a panel view with a display card. Use the same profile name as
   specified in the options flow.

```yaml
type: custom:shabbat-kiosk-display
profile: default
```

Open the integration's Configure action to change preferences and sources.
The display reads `sensor.shabbat_kiosk_settings` automatically. If renamed,
provide its current entity ID using `settings_entity` in each card's YAML.
Explicit card options override integration defaults.

## Oref management and simulation

Add a separate custom card to an administrator dashboard, such as a Security
view. It shows source health, HOME areas, the latest record, wider-area
status, backoff, configured automation states and the simulation controls.

```yaml
type: custom:shabbat-kiosk-admin
```

- Warning, shelter and all-clear actions require confirmation and default
  to silent management-only preview. Stop or expiry clears the test.
- Selecting a configured display profile shares the labeled test with
  matching kiosk cards for 10–300 seconds. Real urgency or unavailable
  HOME status suppresses sharing.
- A selected configured audio target requires a separate confirmation.
  Speech is explicitly labeled as a test and uses that target's existing
  settings.
- The `shabbat_kiosk.simulate` action publishes the dedicated
  `shabbat_kiosk_simulation` event and simulation sensor. The
  `shabbat_kiosk.configure` action saves the confirmed warning backoff.
  Neither action rewrites Oref provider entities or production automations.

The optional Oref controller persists unresolved records and requires newer,
affirmative, verified clearance for the matching HOME area. An active
warning or source loss can keep amber visible beyond the configured
backoff. The display is supplementary to official emergency guidance.

## Offline preview

From the repository root, run:

    python3 -m http.server 8765 --bind 127.0.0.1

Open [the fictional preview](http://127.0.0.1:8765/examples/preview.html).
The toolbar controls warning, shelter, all-clear, clock rotation, live-state
priority, observance and language fixtures. The card includes a theme button.
The example uses a simulated clock and entirely fictional HA state objects.

## Manual Lovelace card evaluation

In a disposable HA instance, copy all three files from
custom_components/shabbat_kiosk/www/ into a new www/shabbat-kiosk directory.
Add /local/shabbat-kiosk/shabbat-kiosk-card.js as a JavaScript module
resource, then use a panel view with a custom card. Bind actual timestamp
entities as available. Example configuration with fictional entity IDs:

```yaml
type: custom:shabbat-kiosk-display
settings_entity: false
profile: test-display
language: en
timezone: Asia/Jerusalem
theme: light
countdown:
  enabled: true
  lead_minutes: 120
  cycle_seconds: 40
  duration_seconds: 8
entities:
  candle_lighting: sensor.example_candle_lighting
  havdalah: sensor.example_havdalah
  hebrew_date: sensor.example_hebrew_date
  parasha: sensor.example_parasha
  holiday: sensor.example_holiday
  weather: weather.example_home
  issur_melacha: binary_sensor.example_issur
```

The entity bindings are optional. Use timestamp sensors with full ISO
timestamps including an offset. The clock defaults to HA's time zone and
the language defaults to HA's configured language. An absent observance
entity keeps theme changes locked. Optional alert presentation entity
bindings are described in the feature specification. Set up the integration
for the managed persistent controller and simulator.

## Development

Run the deterministic source tests:

    python3 -m unittest discover -s tests -v
    node --test tests/kiosk-core.test.mjs

For an optional browser smoke test install Playwright Core in a local
development environment with a Chromium/Chrome binary, then run
CHROME_PATH with that binary:

    npm install --no-save --no-package-lock playwright-core
    CHROME_PATH=/path/to/chromium node tests/preview.browser.mjs

The browser test binds its fixture server to loopback and checks both themes,
simulation priority, countdown, RTL, mobile/kiosk/desktop sizes, management
confirmations, audio opt-in and administrator restrictions.

Run the real HA Core integration test from the repository root after
pulling the test image. The temporary configuration directory and all
fictional entity state remain inside the disposable container.

    docker run --rm --network none --entrypoint python -v "$PWD:/repo:ro" ghcr.io/home-assistant/home-assistant:2026.12.3 /repo/tests/ha_integration.py

Use the pinned Spec Kit v1.5.1 CLI if necessary:

    uvx --from git+https://github.com/github/spec-kit.git@v1.5.1 specify version

The Apache 2.0 [license](LICENSE) applies to project source. See [NOTICE](NOTICE)
for the Spec Kit scaffold attribution.

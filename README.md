# Shabbat Kiosk

A standalone Home Assistant display for Shabbat and Yom Tov. Development
draws on a working private reference and uses [Spec Kit](https://github.com/github/spec-kit)
to guide the portable extension.

## Project status

The first source foundation includes a configurable Lovelace display,
clock/countdown, multilingual read-only calendar/weather/status, theme gate,
pure Oref alert policy, and an isolated fictional visual simulation. The
installable HA integration, persistent provider controller, user-managed
widget profiles, platform simulator service and display launch targets are
subsequent milestones.

- [Product specification](docs/product-spec.md)
- [Community ecosystem research](docs/ecosystem.md)
- [First feature specification](specs/001-portable-foundation/spec.md)
- [Implementation plan](specs/001-portable-foundation/plan.md)
- [Task status](specs/001-portable-foundation/tasks.md)
- [Verification record](specs/001-portable-foundation/verification.md)

## Offline preview

From the repository root, run:

    python3 -m http.server 8765 --bind 127.0.0.1

Open [the fictional preview](http://127.0.0.1:8765/examples/preview.html).
The toolbar controls warning, shelter, all-clear, clock rotation, live-state
priority, observance and language fixtures. The card includes a theme button.
The example uses a simulated clock and entirely fictional HA state objects.

## Manual Lovelace card evaluation

In a disposable HA instance, copy both files from
custom_components/shabbat_kiosk/www/ into a new www/shabbat-kiosk directory.
Add /local/shabbat-kiosk/shabbat-kiosk-card.js as a JavaScript module
resource, then use a panel view with a custom card. Bind actual timestamp
entities as available. Example configuration with fictional entity IDs:

```yaml
type: custom:shabbat-kiosk-display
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
bindings are described in the feature specification; the provider
controller and confirmed HA simulation service will be delivered separately.
The existing reference installation remains independent of this initial
card and should be migrated only after test-installation verification.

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
simulation priority, countdown, RTL and mobile/kiosk/desktop sizes.

Use the pinned Spec Kit v1.5.1 CLI if necessary:

    uvx --from git+https://github.com/github/spec-kit.git@v1.5.1 specify version

The Apache 2.0 [license](LICENSE) applies to project source. See [NOTICE](NOTICE)
for the Spec Kit scaffold attribution.

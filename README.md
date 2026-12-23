# Shabbat Kiosk

A standalone Home Assistant display for Shabbat and Yom Tov. Development
draws on a working private reference and uses [Spec Kit](https://github.com/github/spec-kit)
to guide the portable extension.

## Project status

The development integration provides an HA configuration/options flow,
a reusable clock and status display, persistent local Oref alert state,
administrator-controlled simulation, configurable widget layouts and named
display launch targets. The display manager supports browser, Echo Show,
generic HA script and Fully Kiosk Browser targets, with an opt-in
observance schedule and independent target health. A dedicated Shabbat Flow
adapter, richer source widgets and physical display acceptance are follow-on
work.

- [Product specification](docs/product-spec.md)
- [Community ecosystem research](docs/ecosystem.md)
- [Portable foundation](specs/001-portable-foundation/spec.md)
- [HA integration and Oref simulator](specs/002-ha-integration-simulator/spec.md)
- [Current milestone specification](specs/003-widgets-launch-targets/spec.md)
- [Implementation plan](specs/003-widgets-launch-targets/plan.md)
- [Task status](specs/003-widgets-launch-targets/tasks.md)
- [Verification record](specs/003-widgets-launch-targets/verification.md)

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

## Configure display profiles and widgets

Add the display manager to an administrator dashboard using the same module
resource:

```yaml
type: custom:shabbat-kiosk-manager
```

Choose a profile created in the integration options. Adjust font size,
theme, language and outside-weather visibility. Add, remove, reorder or
resize the body widgets in the editor. The draft preview uses your normal
HA entity bindings. The header retains the clock, emergency display and
observance controls.

Available widgets include candle lighting/Havdalah, calendar, an arbitrary
entity state or selected attribute, a notice, schedule text, plan status,
and a read-only HA camera/image entity picture. Use a sensor or attribute
containing synagogue timetable text or a list for the schedule widget.
The plan widget maps armed/running/active states to **Automation Active**
and idle/disarmed/inactive states to **Not Activated**, with a separate
unavailable status. A dedicated Shabbat Flow source adapter and interactive
floorplan import remain future work.

Layouts are saved per profile. Multiple displays can share a profile, and
explicit YAML can override the profile settings. Reset removes the managed
layout and reverts to the integration defaults. A manually selected theme
is remembered locally per profile.

## Configure launch targets

In the display manager, select New target. Enter a stable ID such as
`example_echo`, a display name, a profile, the HA dashboard URL, and
a launch method. Use a URL your target browser can open with its HA login.
Do not include credentials or access tokens in a dashboard URL.

| Method | Setup |
| --- | --- |
| Browser | Open the configured dashboard URL on the device. |
| Home Assistant script | Select a script that opens the chosen dashboard on the device. |
| Amazon Echo Show | Select a script that invokes an installed Alexa skill, routine or other compatible Silk launch mechanism. |
| Fully Kiosk Browser | Select the HA device ID for the Fully Kiosk integration and enter an absolute HTTP(S) dashboard URL. |

Create the target's dashboard view as a panel with the YAML shown by the
manager. For example:

```yaml
type: custom:shabbat-kiosk-display
profile: default
target: example_echo
```

The same target ID should be assigned to a single browser/display. Other
devices may use the same profile with different target IDs. The display
reports visibility, fullscreen, screen wake-lock and last seen to
`sensor.shabbat_kiosk_targets` approximately every 30 seconds. Health expires
after 90 seconds. A successful dispatch records action acceptance; browser
visibility is reported separately. The activation button requests fullscreen
and screen wake-lock when the browser supports them, before observance.
Fullscreen and wake-lock depend on browser capabilities and secure context.

### Amazon Echo Show

One possible setup is the [Echo Show dashboard viewer skill](https://github.com/aldadic/home-assistant-on-echo-show),
which opens configured dashboard views in Silk, together with
[Alexa Media Player](https://github.com/alandtse/alexa_media_player).
Install and configure those independently if using that route. Create a
dashboard view corresponding to the skill's page number and sign into
Home Assistant on Silk. Create a device-specific HA script such as this
fictional example (HA script editor YAML):

```yaml
alias: Example Echo Show kiosk launch
mode: single
sequence:
  - action: media_player.play_media
    target:
      entity_id: media_player.example_echo_show
    data:
      media_content_type: custom
      media_content_id: "tell dashboard viewer to open page 1"
```

Select the resulting script in the Echo Show target. Alternatively select
your existing routine-launch or skill-launch script. The launch and optional
restore scripts receive `kiosk_url`, `kiosk_profile` and `kiosk_target` as HA
script variables. The configured skill/routine must open the same view;
the kiosk does not provision Alexa skills or pass credentials. Some custom
Alexa commands can produce audible responses. Use a separately tested
launch mechanism suitable for the intended environment.

Use Test launch in the manager and confirm the request, then check whether
the target reports a visible page. Before observance, use the on-screen
activation button if supported. Physical device firmware, login persistence,
fullscreen and wake-lock endurance require separate acceptance testing.

### Scheduled launch and restoration

Schedules default to disabled. For an action-capable target, enable its
schedule and choose a lead time (0–180 minutes), retry interval (30–900
seconds) and maximum attempts (1–5). The integration uses the configured
candle-lighting and **final** Havdalah timestamp entities, with explicit
offsets. For contiguous observances the selected source must provide the
end of the final observance. Missing dates prevent a new window from
starting.

The accepted window, attempts and dispatch status persist across reload
and restart. After loading, the scheduler allows 45 seconds for connected
pages to report again. Fresh visible reports suppress retries. If a successful
scheduled launch occurred, an optional selected restore script can run
once after the stored end, within six hours of that end. A failed target
does not stop the other targets. Removing/turning off a target schedule
ends its future automatic actions. Use one schedule owner per display.

The integration exposes administrator-confirmed `save_layout`,
`save_target` and `target_action` actions and an authenticated,
target/profile-scoped `heartbeat` action for connected displays.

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

In a disposable HA instance, copy all files from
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
entity keeps theme and fullscreen activation locked. Optional alert presentation entity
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
confirmations, audio opt-in, widget editing, profile targeting, fullscreen
and wake-lock reporting, and administrator restrictions.

Run the real HA Core integration test from the repository root after
pulling the test image. The temporary configuration directory and all
fictional entity state remain inside the disposable container.

    docker run --rm --network none --entrypoint python -v "$PWD:/repo:ro" ghcr.io/home-assistant/home-assistant:2026.12.3 /repo/tests/ha_integration.py
    docker run --rm --network none --entrypoint python -v "$PWD:/repo:ro" ghcr.io/home-assistant/home-assistant:2026.12.3 /repo/tests/ha_displays.py

Use the pinned Spec Kit v1.5.1 CLI if necessary:

    uvx --from git+https://github.com/github/spec-kit.git@v1.5.1 specify version

The Apache 2.0 [license](LICENSE) applies to project source. See [NOTICE](NOTICE)
for the Spec Kit scaffold attribution.

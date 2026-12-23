# Verification — Configurable widgets and launch targets

## Results

- Existing Python Oref policy suite and Node presentation suite pass,
  including profile-specific layouts, explicit card overrides, plan labels,
  target profile selection, same-origin image validation, countdown and
  live alert priority.
- Home Assistant Core 2026.12.3 integration regression suite passes in a
  disposable Docker container with network disabled. The original config,
  options, persistent Oref, simulator, authorization and audio-stub tests
  continue to pass.
- A second isolated Core suite configures fictional profile widgets and
  four launch targets (Echo Show, Fully Kiosk, browser, and missing script).
  The Echo and restore adapter runs actual HA script entities with
  event-only fictional sequences, confirming the selected script and exact
  URL, profile and target variables. Fully Kiosk is a stub verifying the
  documented device ID and URL payload. No device or Alexa service is used.
- The Core suite covers invalid layouts, unsafe URLs, unconfirmed and
  non-admin launch, non-admin settings changes, authenticated matched-profile
  heartbeat, unauthenticated/mismatched heartbeat rejection, visible
  page duplicate prevention, disabled browser scheduling, missing timestamps,
  lead time, startup reporting grace, retry bounds, independent target
  failure, calendar rollover, reload, full restart, one-time restoration
  and removal. An injected storage write failure verifies layout rollback.
- Chrome/Playwright with fictional HA state exercises widget reorder, notice
  addition, draft preview, persisted profile use, layout save, target
  edit/save, test-launch cancellation and confirmation, simulated fullscreen
  and wake-lock reporting, observance lock and live emergency precedence.
  Both themes, Hebrew RTL and desktop/kiosk/mobile viewport checks are
  covered by the same existing fixture.

## Reproduction

From the repository root:

    python3 -m unittest discover -s tests -v
    node --test tests/kiosk-core.test.mjs
    CHROME_PATH=/path/to/chromium node tests/preview.browser.mjs
    docker run --rm --network none --entrypoint python -v "$PWD:/repo:ro" ghcr.io/home-assistant/home-assistant:2026.12.3 /repo/tests/ha_integration.py
    docker run --rm --network none --entrypoint python -v "$PWD:/repo:ro" ghcr.io/home-assistant/home-assistant:2026.12.3 /repo/tests/ha_displays.py

## Verification boundaries

The isolated HA services exercise actual script dispatch and simulated
device actions. The browser fixture mocks fullscreen/wake-lock APIs for
deterministic testing. A successful HA dispatch does not establish actual
Echo Show, Fully Kiosk or other device visibility. Echo Show needs a
previously configured compatible skill, routine or other launch script.
Firmware-specific fullscreen, persistent login, wake-lock, audible launch
behavior and complete observance endurance remain device acceptance checks.

The widget editor supports read-only entity and attribute values, schedule
text, plan state and HA image snapshots. Optional content providers were
subsequently developed in [feature 004](../004-optional-content-providers/spec.md).
Guided dashboard creation and physical device acceptance remain follow-on work. A versioned HACS release is pending.

No production dashboard, device, automation, or provider was accessed or
changed during this milestone.

# Verification — configurable HA integration and simulator

## Automated evidence

- Python pure alert-policy tests and Node presentation tests cover warning
  renewal and expiry, newer verified local clearance, independent areas,
  synthetic and ambiguous records, record restore, countdown, connectivity,
  profile targeting and explicit YAML overrides.
- A disposable Home Assistant Core 2026.12.3 container ran with
  `--network none`, a disposable configuration directory, read-only
  source mount and entirely fictional entities. It exercised actual config
  flow and options flow validation and serialization, registered module
  resources, sensors, administrator service authorization, optional provider
  configuration, settings clearing, and unload.
- The same HA run exercised remote-only activity, amber, red suppression of
  a shared simulation, synthetic/remote/stale clearance rejection, red
  persistence across entry reload and full Core restart, genuine all-clear,
  backoff update, silent simulation, profile-targeted simulation, expiry,
  stop and confirmed test speech via stubbed Alexa notification and HA TTS services.
- The local Chrome/Playwright fixture exercised the portable display at
  desktop, kiosk and mobile dimensions, both themes and Hebrew RTL.
  The management card was checked with fictional HA state and stubbed
  service calls for canceled and accepted confirmation, default silent
  delivery, profile selection, independent audio confirmation, urgent
  state restrictions and non-administrator controls.

## Reproduction

From the repository root:

    python3 -m unittest discover -s tests -v
    node --test tests/kiosk-core.test.mjs
    CHROME_PATH=/path/to/chromium node tests/preview.browser.mjs
    docker run --rm --network none --entrypoint python -v "$PWD:/repo:ro" ghcr.io/home-assistant/home-assistant:2026.12.3 /repo/tests/ha_integration.py

## Verification boundaries

The isolated HA test replays provider-shaped fictional state and invokes
fake audio endpoints. Physical speech, installed Oref Alert version
interoperability, HACS installation from a tagged release, and a complete
observance are pending dedicated test-installation acceptance. The
standalone milestone was developed and tested independently of the existing
household kiosk; it was not deployed there.

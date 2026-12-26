# Verification

All 8 Python tests, 23 Node tests and five Chromium suites passed. The static site built and the integration archive passed its checksum check. Tests used fictional configurations.

- **ND-01, ND-04** · [Manager checks](../../tests/night-dimming.browser.mjs) verified inheritance, override, disabling, rejected equal times, keyboard focus and preview in six languages, including Hebrew and Arabic RTL. The [integration](../../tests/ha_integration.py) and [packaged setup](../../tests/ha_onboarding.py) suites cover options, validation, profile settings, backups and older data. All six isolated Home Assistant Core suites passed on 2026.12.2, including the optional content contract with the pinned public Flow source.
- **ND-02** · [Clock tests](../../tests/night-dimming.test.mjs) cover same-day and overnight intervals, both boundaries, summer and winter offsets, midnight, a repeated hour, invalid settings, and card overrides. The browser used a different time zone from the display. Native Chromium fullscreen stayed active in the dark theme with controls locked through dimming and restoration.
- **ND-03** · The browser returned to normal brightness on an alert, missing configured provider, active local signal and disconnect. The clock tests cover normal rendering for all non-normal phases.

Real display brightness, ambient sensors, browser permissions on other devices and overnight endurance need physical checks.

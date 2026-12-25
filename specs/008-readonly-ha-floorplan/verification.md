# Verification of the read-only blueprint

Development build 0.7.0-dev.1 passed the following isolated checks.

- All 8 Python and 20 Node tests passed. The expression tests include absent attributes, temperature readings, numeric shutter positions, motion, unavailable entities, nested conditional expressions and rejected calls.
- All four Chromium suites passed with fictional data. A dashboard with 129 visual rules rendered decoded pixels that changed with state and layer. The fixture checked Hebrew layout, cropping, an inert drawing, pointer, touch and keyboard input, no service calls, no unexpected network requests, an inaccessible dashboard, unsupported artwork and expressions, revalidation, disconnects and late responses. The manager discovered layers, showed the rule count and saved a reference.
- Six network-disabled Home Assistant Core 2026.12.3 suites passed. Onboarding exercised real dashboard configuration and role metadata, layout validation, backup and restore. The configuration preserves a dashboard reference and display preferences. Artwork and source rules stay on the source dashboard. Launch, schedule, alert, display and optional provider suites also passed.
- The static site built and the 38-file archive passed its SHA-256 check. Both new browser modules are required by the packager.

The HA tests exercise the integration and HA APIs. Browser tests supply simulated dashboard responses and states. No physical display, household HA instance, device command or live alert was used. Before switching a display, check the source permissions with the display account, review the layer and framing on the device, and wait for the loaded rule count in preview.

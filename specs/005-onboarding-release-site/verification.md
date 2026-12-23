# Verification — Guided setup, portability and release site

Version 0.5.0-dev.1 was tested using fictional configurations on 2026-12-23.
All actual Core tests ran in disposable Home Assistant 2026.12.3 containers
with networking disabled. No household installation, source bindings,
devices, alerts or announcement automations were accessed.

## Test results

| Test | Result |
| --- | --- |
| Python unit tests | 6 passed |
| Node source tests | 12 passed |
| Browser preview and content fixtures | Passed: countdown, themes, locales and RTL, live priority, widget editing, target reporting, image loading, Flow and schedule presentation |
| Browser onboarding and site fixture | Passed: new dashboard, collision, YAML mode, partial-save retry, backup download, import review and confirmation, admin access, project-subpath navigation, fictional demo, mobile layout |
| HA Oref integration | Passed: configuration, simulation, durable shelter latch, reload, restart, verified clearance, warning backoff |
| HA displays | Passed: layouts, actual HA scripts, Fully Kiosk stub, authorization, target health, scheduling, reload, restart and once-only restoration |
| HA content | Passed: actual Local Calendar GET, reviewed Flow 0.40.0 read-projection contract, optional provider settings and widgets across restart |
| HA onboarding from release ZIP | Passed: actual authenticated dashboard/resource WebSocket creation; existing dashboard/resource preservation; collision and nonadmin rejection; strict backup validation, digest, paused schedules and source diagnostics; local Oref state retained; interrupted import recovered on restart and later option edits preserved |
| Package and checksum | Passed: complete 33-file deterministic archive, version and brand validation, repeat build and offline installation |
| Website | Passed: static build, browser rendering at the repository subpath and desktop/mobile visual inspection; fixture screenshots captured after blueprint image decode |
| Workflow syntax | Passed using actionlint |

The packaged ZIP SHA-256 is
`fa4ad8c0dfd78e758ef659a65fd90b7745d0ddd77ffb8a82264984d17cf2ed3d`.
The final archive with category metadata was built twice and passed the packaged Core onboarding and recovery test again. The initial [GitHub isolated checks run](https://github.com/DovOps/ha-shabbat-kiosk/actions/runs/51306857050) completed successfully. The website and demo use fictional fixture data and have no Home Assistant
connection.

## Release and migration boundaries

The tag-triggered release workflow is configured. Publication of the first
versioned GitHub release and HACS distribution remain separate release steps.
GitHub Pages is enabled with GitHub Actions as the source. The first [deployment](https://github.com/DovOps/ha-shabbat-kiosk/actions/runs/51306857038) succeeded and both the public [microsite](https://dovops.io/ha-shabbat-kiosk/) and demo returned HTTP 200. The [HACS validation workflow](https://github.com/DovOps/ha-shabbat-kiosk/actions/runs/51306857071) succeeded; an informational manifest category warning prompted the productivity and information metadata addition.
Physical Echo Show and other display endurance, installed optional provider
acceptance and automatic existing floorplan import remain follow-on work.

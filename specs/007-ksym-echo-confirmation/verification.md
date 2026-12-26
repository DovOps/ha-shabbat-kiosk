# Verification for 0.6.0-dev.1

- **US1**. Eight Python unit tests and sixteen Node tests passed across the project. Generated weekly tables exercise the year boundary, multiple sections, hidden rows, incomplete, invalid and duplicate times. The source-timezone check and existing pair, date and countdown tests pass. A read-only format check also parsed the public KSYM page. No published timetable contents are bundled.
- **US2**. The Chromium preview exercised target settings, a mocked Silk user agent, authenticated API call shape, visible-but-unfocused state, focus changes, immediate receipt, ten two-second probes, the steady 20-second report and separate fullscreen/wake-lock and silent-loop activation. Non-Silk and standalone paths did not send external activation calls. Preview, content and onboarding browser suites passed, including RTL and locked controls.
- **US3**. A network-disabled HA Core 2026.12.3 installation ran an event-only script. A real ten-second timer produced one matching retry after 10.06 seconds in a local run. Controlled time covered stale focus, unrelated IDs, activation, pending cancellation, HOME warning and unavailable observance gates, pre-start deadlines, T−30, T−15, suppression when fresh, reload and removal.
- **Regression and delivery**. All six isolated Core scripts passed. KSYM used a mocked fetch with real configuration and sensor lifecycle, refresh cadence, week change, timeout, explicit override and disable checks. Other suites covered persistent alerts, target scheduling, packaged onboarding, configuration recovery, Local Calendar and the pinned Flow fixture. The microsite and development ZIP built. SHA-256 verification passed.

## Remaining acceptance

The external activation endpoint was mocked. No physical Echo, live HA instance, Alexa account, voice announcements or production alert delivery were exercised. Check Silk foreground behavior, pre-observance activation, screen endurance, provider changes and restoration on a separate device before cutover. Certification or release publication is outside this milestone.

## US2 follow-up · Interrupted connections

The Chromium fixture reproduced the loss of the silent loop on HA disconnect and delayed recovery reporting after screen wake lock loss. Both regressions passed after the change. The fixture verified that the same player survives disconnect, reports stop while offline, reconnection reflects playback and a paused player stays paused. Withdrawing the bridge stops playback even while disconnected. Native wake lock loss and recovery produced two heartbeats while controls remained locked.

All 8 Python and 20 Node tests passed, along with the four Chromium suites for preview, content, floorplan and onboarding. The browser tests mock HA, the native wake lock and a Silk user agent. No Core installation, device launch or real overnight endurance test was performed for this follow-up.

## US2 follow-up · Fullscreen recovery

All four Chromium suites, 8 Python tests and 20 Node tests passed locally. The preview suite invokes the fullscreen recovery fixture. It verified the two-second boundary, interrupted focus, a hidden document, active warnings and shelter alerts, unavailable observance, accepted and rejected requests, a pending request, a deliberate focused exit, Escape, opt-out and the one-attempt limit. The same playing Silk fallback survived recovery, and HA calls remained limited to the existing heartbeat. English Enter and Hebrew Space key presses restored fullscreen when unlocked. Hebrew displayed right-to-left.

These are fictional browser fixtures with simulated fullscreen and wake lock APIs. The follow-up made no live service calls. Physical browser permission and endurance still need separate checks.

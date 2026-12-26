# 009 · Scheduled dashboard dimming

## User stories and clarifications

- **ND-01** An administrator can enable a dimming window for the integration, override it or turn it off in a display profile, and configure the same feature directly on a dashboard card. Existing installations inherit a disabled initial default. Propose 22:00–07:00 and 45 percent. Accept distinct valid HH:MM values and whole percentages 1 through 100. English and Hebrew controls expose the local clock and the limits.
- **ND-02** The display uses the configured local time zone in either theme. Windows include the start and exclude the end. Support same-day and overnight ranges, daylight saving changes, midnight, opening mid-window, reloading and returning from the background. Use visual brightness only. Preserve the theme, full-screen session, audio, wake lock and all browser interaction restrictions.
- **ND-03** Local warnings, unresolved alerts, clear banners, shown simulations and unavailable configured local alert sources must remain at normal brightness. No provider is required. The dimmer never issues hardware, device or presence commands. Return to scheduled rendering after verified normal status.
- **ND-04** Preserve and validate admin defaults and profile overrides in setup, options, backup and restore. Existing profiles and backups without dimming controls remain valid. Reject malformed persisted values and render malformed hand-written card options at normal brightness.

## Acceptance

Use fictional fixtures for local time boundaries, independent client time zone, mid-session changes, alert precedence, empty providers and theme retention. Exercise the manager with keyboard and RTL, administrative settings and exports. Verify legacy data, validation and no extra device calls. Private release procedures, individual household settings and hardware tests are separate.

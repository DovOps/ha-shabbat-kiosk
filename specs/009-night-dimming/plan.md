# Plan

Use flat integration preferences night_dim_enabled, night_dim_start, night_dim_end and night_dim_percent. The frontend receives night_dim with enabled, start, end and percent. Profile absence inherits. A manual card can select its own window. Use the existing presentation clock and alert resolution. Apply one CSS filter to the display without replacing its contents. Keep all control, notification and power ownership unchanged. Do not add dependencies.

Exercise the integration and backup contracts in isolated Home Assistant. Run the dimming fixture alongside the existing browser checks in CI so a change to the display or profile editor also tests the schedule boundaries and interaction lock.

# Plan

Use the existing display entity selector and backup validator. Match typed
sensor attributes against the reference candle and end dates in the kiosk
timezone. Resolve published wall times independently for each day. Render
localized source and warning text with safe DOM bindings. Use fictional
fixtures for boundary tests and keep site-specific retrieval outside the repo.

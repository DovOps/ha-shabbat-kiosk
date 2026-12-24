# Verification

Fictional fixtures cover New Year, mismatched weeks, incomplete pairs,
invalid timezones, a daylight-saving gap and a repeated hour. Chromium
checked the official pair, countdown instant, Hebrew wrong-week message,
both ISO dates and reverting to the existing source on removal. The existing
preview, content and onboarding browser suites passed. Six Python unit tests
and fifteen Node tests passed. A development ZIP and static site were built.
The isolated HA options test also checks publishing the selected sensor
through the settings entity. Its Core execution is tracked in CI.

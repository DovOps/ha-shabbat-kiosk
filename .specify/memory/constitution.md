# Shabbat Kiosk Constitution

## Core Principles

### I. Independent Home Assistant Integration

Shabbat Kiosk owns display configuration, presentation, simulations and display
lifecycle. It MUST operate without Shabbat Flow, Oref Alert, an Alexa account,
or any household-specific integration. Optional providers and launch adapters
MUST be independently selectable and absent providers must degrade gracefully.
Planning or execution of household device schedules stays with its owner.

### II. Glanceable and Observance-Aware

Screens MUST be readable at a distance, responsive to landscape and portrait
displays, and provide accessible text alongside color and icon cues. English
and Hebrew, including right-to-left text, are first-class. Interaction policies
must respect the configured observance state and prevent screen controls when
that state is active or unavailable. Automated display updates continue.

### III. Truthful Alert and Test States

Live emergency status MUST come from the configured provider and relevant
areas. An unresolved local shelter alert requires matching, newer verified
clearance; a timeout, disconnect, synthetic event or unrelated area's update
cannot establish a clearance. Synthetic previews must be labeled, separate
from production provider state, silent by default and confirmed for platform
dispatch, shared display or optional test audio. Real urgency has priority.
The kiosk is a supplementary visual display and must communicate uncertainty.

### IV. Portable and Private

Published source, examples, tests, screenshots and specifications MUST use
fictional fixtures or generic configuration. Household identifiers, credentials,
addresses, layouts and deployment history remain private. Production
installations require their own authorization. Existing installations continue
to operate while the standalone product is developed.

### V. Spec-Driven Verification and Simplicity

Every feature or behavioral fix MUST update its retained Spec Kit requirements,
plan, task status and relevant verification evidence. Prefer existing Home
Assistant capabilities and small testable adapters. Verify boundary behavior,
state persistence, localization and optional providers at the appropriate
level. State explicitly when an implementation has only been tested with
fixtures, when an HA installation has been validated and when it has been
observed in real-world use.

## Delivery Constraints

- Reuse documented HA interfaces and review dependency licenses before adoption.
- Keep changes compatible with the repository's Apache 2.0 license.
- A first release may begin with manual Lovelace setup; guided dashboard
  creation and per-target configuration follow the product specification.
- Use a test installation and development version before enabling features on a
  household production dashboard.

## Development Workflow

Use the pinned Spec Kit workflow: specification, clarification where needed,
plan, tasks, analysis, implementation and convergence. Retain feature records
and synchronize them with actual progress. Direct commits to main are
authorized. Include DCO sign-off using the configured contributor identity.
Test the scoped change and inspect tracked files for private data before
committing; deployment is a distinct verification stage.

## Governance

Amend this constitution through an explicit, versioned change with a rationale
and corresponding requirements updates. Review each checkpoint for conformance;
record justified scope changes and outstanding acceptance checks. The
constitution governs subsequent feature specifications.

**Version**: 1.0.0 | **Ratified**: 2026-12-23 | **Last Amended**: 2026-12-23

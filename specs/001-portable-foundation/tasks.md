# Tasks: Portable kiosk foundation

**Input** — [Spec](spec.md), [Plan](plan.md)

## Phase 1 — Foundation

- [x] T001 Initialize official Spec Kit v1.5.1 in existing main checkout.
- [x] T002 Establish constitution, contributor instructions and sanitized
  product and ecosystem specifications.
- [x] T003 Define bounded first feature, plan and acceptance scenarios.

## Phase 2 — Portable logic (FR-002 to FR-005)

- [x] T004 Port the provider-specific pure Oref record model with generic
  fixtures and focused clearance/latch tests.
- [x] T005 Implement clock/countdown, theme gate, and simulated/live
  presentation priority with deterministic Node tests.

## Phase 3 — Rendering and preview (FR-002, FR-003, FR-005, FR-006)

- [x] T006 Implement a reusable, configurable read-only kiosk card.
- [x] T007 Create a fictional local preview with simulation controls for
  normal, warning, shelter, all-clear and stop.

## Phase 4 — Verification

- [x] T008 Run tests and inspect responsive fixture rendering in both themes.
- [x] T009 Document actual verification and outstanding integration tasks.
- [x] T010 Inspect staged source/specs for private content and verify
  signed-off commits.

## Future feature handoffs

- [x] H001 Register the HA integration/config-entry and resource,
  add provider availability/restart storage and admin service with confirmed
  test events, audio target selection and simulation lifetime. Follow
  SK-11 through SK-17 and isolate real alert entities. See
  [feature 002](../002-ha-integration-simulator/verification.md).
- [x] H002 Add managed profile/widget editor, including generic schedule,
  plan and read-only image widgets. See [feature 003](../003-widgets-launch-targets/verification.md).
- [x] H003 Add target scheduling and visible/fullscreen heartbeat adapters,
  verified in disposable HA. Physical display acceptance remains pending.
- [x] H004 Add optional Shabbat Flow, synagogue schedule and read-only blueprint
  widgets and six-language settings. See [feature 004](../004-optional-content-providers/verification.md).
- [x] H005 Add guided dashboard creation, configuration backup and restore,
  packaging and project website. See [feature 005](../005-onboarding-release-site/verification.md).
- [ ] H006 Complete automatic floorplan import, physical display and
  installed-provider verification.

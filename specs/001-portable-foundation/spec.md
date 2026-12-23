# Feature Specification: Portable kiosk foundation

**Feature Branch**: main

**Created**: 2026-12-23

**Status**: Portable source and isolated browser verification complete; HA integration milestone tracked separately

**Input**: Establish a portable source baseline from the approved product
specification and a private reference, preserving existing installations.

[Product specification](../../docs/product-spec.md) defines the complete
extension. This bounded feature creates source and testable core behavior;
follow-on features deliver generalized dashboard management, providers,
target orchestration and full deployment validation.

## User Scenarios & Testing

### User Story 1 — View a basic Shabbat kiosk (Priority: P1)

A user opens a read-only kiosk card bound to configured HA entities for a
clock, candle lighting/end, optional date/parasha, weather and observance.
The clock alternates with the countdown near candle lighting. A light/dark
theme can be chosen while observance state is explicitly off.

**Independent Test:** Run a fixture in a browser using fake HA entities and
a known clock. Before, during and after the countdown window, inspect
the rendered state. Set observance on/unavailable and verify the gate.

**Acceptance Scenarios:**

1. Given configured sources, when the page is opened, it displays current
   values and a local clock with accessible labels.
2. Given a configured upcoming candle-lighting time, when the time enters
   the two-hour window, the default 32/8 second cycle displays the clock
   and rounded remaining minutes, restoring clock at candle lighting.
3. Given an active, unknown or unavailable observance state, the theme
   toggle is disabled. When explicitly off, it works and persists.
4. Given missing/invalid optional entities, the clock and remaining
   configured content still function, with accurate unavailable states.

### User Story 2 — Evaluate a visual alert lifecycle (Priority: P1)

An optional Oref-compatible model can consume normalized per-area records
and preserve unresolved local alert state through warning expiry, synthetic
ends, stale events and source loss. The renderer uses provider phase for
accessible amber and red headers and distinct local/broad status.

**Independent Test:** Feed deterministic fixtures into the model and pass
its presentation result into a browser fixture, independent of HA.

**Acceptance Scenarios:**

1. Given an advance warning, the model displays amber, extends its hold on
   a newer warning and changes to normal on valid expiry or verified end.
2. Given a relevant active alert, the model displays red and keeps a
   per-area unresolved record when a previous, unrelated, synthetic or
   ambiguous end arrives, the provider goes unavailable, or time expires.
3. Given all relevant areas have a newer verified clearance, the visual
   state returns to normal; other-area activity can change its own badge.
4. Given a live alert and a simulation, live urgency is shown first,
   replacing the countdown. Title, icon or text convey severity in both
   themes.

### User Story 3 — Start from a safe preview and maintainable source (Priority: P2)

A maintainer can review a self-contained browser fixture for the alert
visual states, with a separate test-state marker and fixture controls,
and execute automated verification of reusable source logic.

**Independent Test:** Serve the fixture locally and exercise warning,
shelter, all-clear and stop, confirming that only preview state changes.

**Acceptance Scenarios:**

1. Given the isolated preview harness, selecting a fictional scenario shows
   the test banner and corresponding header; stop clears the scenario.
2. Given a real-state fixture while test state is active, real urgency
   overrides the simulated shared header.
3. Given the repository, all tracked example data is generic and the
   product contract documents the deferred HA administrator service,
   optional shared-display and audio paths.

### Edge Cases

- Missing time, exactly 120 minutes, cycle boundary, exactly candle lighting,
  and DST-aware configured timestamps.
- Disconnected HA, unavailable status, unsupported locale/timezone and
  optional or malformed weather entity.
- Duplicate, out-of-order, wrong-area and source-synthetic alert records;
  active provider reports without a usable record.
- Shared simulation expiry and real-state priority.
- Multiple cards with independent theme preference identifiers.

## Requirements

- **FR-001**: Public repository MUST contain a Spec Kit specification,
  plan, tasks, verification, and source modules without private references.
- **FR-002**: Portable kiosk card MUST use configured entity bindings,
  timezone and language. Clock, date, weather, observance and candle-time
  display operate independently of optional integrations.
- **FR-003**: Countdown MUST implement the documented default timing and
  configurable bounds, use a valid authoritative timestamp, and yield to
  alert presentation. A selected theme is persisted and only editable when
  the observance entity is explicitly clear.
- **FR-004**: Alert classification MUST preserve ordered per-area state,
  verify candidate clearance using the provider-specific policy, and
  distinguish phase from availability. It MUST be testable without HA.
- **FR-005**: Frontend MUST accept a separately configured live presentation
  entity and simulation entity, clearly mark simulation, prioritize live
  urgency and preserve the normal clock when alert state is displayed.
- **FR-006**: The standalone local preview MUST use fixtures and limited
  display-only actions. Controls exercise all supported visual states
  without HA contact.
- **FR-007**: Source MUST be replaceable by optional provider or target
  adapters without requiring private household configuration.

### Key Entities

- **Card settings** — language, timezone, entity bindings, theme key and
  countdown policy.
- **Alert record** — area, category, title, provenance and timestamp.
- **Alert phase** — normal, warning, shelter, alert, unavailable, with
  authoritative model inputs and per-area provenance.
- **Simulation** — kind, label, expiry and shared-display eligibility;
  separate from live record state.

## Success Criteria

- **SC-001**: Runnable portable source and fictional fixture are part of
  main and have deterministic tests for countdown, alert transitions and
  simulation priority.
- **SC-002**: Desktop and compact viewport preview can render normal,
  amber, red and green simulation states in both themes with the clock
  available.
- **SC-003**: Existing household installations require no changes.
- **SC-004**: A reviewer can identify the remaining HA integration,
  generalized adapter and physical-target verification work from the tasks
  and product specification.

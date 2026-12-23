# Feature Specification: Configurable HA integration and simulator

**Feature Branch**: main

**Created**: 2026-12-23

**Status**: Implemented and verified in isolation (development build)

**Input**: Continue the standalone integration milestone with configurable
Home Assistant setup, durable Oref state, and a full administrator simulator.
Test independently of existing household deployments.

**Related requirements**: [Product spec](../../docs/product-spec.md), SK-01 to
SK-05, SK-11 to SK-17 and W-01 through W-05/W-11. Continues
[001-portable-foundation](../001-portable-foundation/spec.md).

## User Scenarios & Testing

### User Story 1 — Install and configure kiosk independently (Priority: P1)

An administrator installs Shabbat Kiosk, selects optional calendar, weather and
observance entities and display preferences through HA setup, and opens a
documented Lovelace resource/card. It receives the saved preferences without
requiring Shabbat Flow or Oref Alert. Changing integration options updates
the configured entities and display defaults while card YAML may override
presentation settings per profile.

**Independent Test:** Start a disposable HA installation, complete the
configuration flow using fictional entity inputs, verify the resource and
settings entity, change options, and reload.

**Acceptance Scenarios:**

1. Given no optional provider or target, when adding Shabbat Kiosk, the
   clock/display can operate with the chosen optional entity sources.
2. Given selected calendar, weather, observance, localization, theme and
   countdown settings, when the card has no explicit overrides, it uses
   the persisted HA settings. Explicit card values retain precedence.
3. Given the admin options dialog, the same entity selections and bounds
   are editable. Clearing optional bindings removes them, and unloading
   the integration removes listeners/services' active entry references.
4. Given existing dashboards, the integration serves its own resource
   and entities; no other dashboard, alert provider or action is modified.

### User Story 2 — Persist honest Oref visual alert state (Priority: P1)

An administrator may opt into the Oref-compatible provider and select a HOME
binary source, optional area status/event entities and wider-area source.
The controller observes live state and preserves unresolved, per-area alert
records in HA storage. It distinguishes source availability and verified end
evidence, recovers after reload/restart, and retains urgency until a matching
newer verified clearance.

**Independent Test:** Replay fictional Oref records through the actual HA
state machine, including multiple areas, synthetic and unrelated ends,
disconnection, restart/storage restore and genuine clearance.

**Acceptance Scenarios:**

1. When a warning arrives, amber begins; a newer warning renews the
   configured hold. A current source pre-alert/outage preserves warning;
   healthy inactive provider plus elapsed hold permits return to normal.
2. When an active HOME alert arrives, red remains across timer expiry,
   duplicate or stale updates, synthetic/manual end, ambiguous end and
   provider outage. A matching verified newer end resolves only that area.
3. When the component is unloaded and reloaded or HA restarts, unresolved
   records restore and stale restored event entities cannot clear them.
4. Wider-area activity only changes its own indicator. Missing provider
   entities show uncertainty. Unrecognized active HOME reports are
   represented conservatively until usable provider evidence arrives.

### User Story 3 — Run a confirmed platform simulator safely (Priority: P1)

An administrator opens the separate simulator management card, sees
live source/status/record and configured settings, chooses warning, shelter,
all-clear or stop, and explicitly confirms. Default simulation is silent and
management-only. Optional display sharing targets a selected profile and
requires a normal, available live HOME provider. Optional test speech
requires a selected allowed available media target/provider and second
confirmation. Actual production state and event streams remain independent.

**Independent Test:** Dispatch administrator service actions in a disposable
HA installation. Inspect emitted event, simulation sensor, expiry, actual
entity states, and a stubbed TTS/notification service. Test browser controls
with mock HA, including confirmation and real urgency.

**Acceptance Scenarios:**

1. Confirmed default warning, shelter, and all-clear update only dedicated
   simulation state/events; stop, expiry and restart clear simulation.
   Missing confirmation or unauthorized user cannot dispatch.
2. Shared test has explicit target profile, clear simulation label and
   bounded lifetime; other profiles ignore it. A real warning/alert or
   source uncertainty suppresses sharing and prevents new sharing/audio.
3. Audio defaults off; selecting an allowed available media target and
   separately confirming invokes exactly one labeled test speech action.
   Unconfirmed, unavailable or unconfigured targets are rejected.
4. The simulator card exposes settings and source diagnostics and
   supports English/Hebrew and keyboard-accessible controls. Live alert
   priority survives disconnected clients and countdown yields to alert.
5. Native Oref synthetic/end actions, live provider states, production
   emergency automations, device volume, DND and siren calls stay outside
   the simulator action path.

### Edge Cases

- Empty optional sources and alarm provider disabled; local platform preview
  remains available, shared/audio delivery gated on configured normal source.
- Bad time zone, out-of-range countdown or backoff, duration or profile name.
- Invalid or future-dated record; mismatched area record; stale "end";
  configuration selection changes, multi-area health and duplicate input.
- HA unload while services run, simulation replacement/expiry race and
  storage corruption or I/O failure.
- Live urgency after a shared simulation, unavailable media or audio
  service failure, stale browser state after reconnect.
- Existing manual fixture YAML precedence and optional entity absence.

## Requirements

- **FR-001**: Provide a HACS-compatible config-entry integration with
  resource registration, translated setup/options, optional entity selectors
  and stable presentation/settings entities.
- **FR-002**: Read HA configuration defaults and explicit display overrides,
  with validated countdown, profile, language and timezone preferences.
- **FR-003**: Configurable Oref provider uses only selected entities; ordered
  per-area records persist using HA storage and update on state changes with
  bounded periodic reconciliation. Source health and scope are explicit.
- **FR-004**: Clear red only when newer, area-relevant trusted provider
  record qualifies as affirmative clearance. No synthetic, ambiguous,
  stale, unrelated or timeout clearance.
- **FR-005**: Separate admin-only test service, event and state with validated
  confirmation, duration (10–300 seconds, default 60), warning, shelter,
  all-clear and stop. Test state is ephemeral and has no provider state writes.
- **FR-006**: Shared display and audio require explicit confirmation,
  configured target and available normal live source; urgent live state
  preempts sharing. Audio requires a second confirmation and uses either
  configured HA TTS or an optional supported Alexa test-only notification.
- **FR-007**: Provide a localized admin management card with actual live
  diagnostics, countdown configuration entry point, shared target selector,
  audio selector, test buttons and confirmation. Present the test label in
  every simulation state.
- **FR-008**: Test new source on isolated HA core and fixtures, preserve
  installed household kiosk, and retain actual verification evidence.

### Key Entities

- **Config entry/settings** — persisted entity bindings, presentation defaults,
  optional Oref sources, area scope, backoff, allowed profile/audio targets.
- **Live alert** — phase, area scope, source availability, last record,
  active records, persisted per-area ordering; independent of test state.
- **Simulation** — kind, test marker, optional profile, expiry and optional
  confirmed audio target. Never stored as an active live record.

## Success Criteria

- **SC-001**: A disposable HA installation supports adding, changing and
  unloading the configurable integration with registered frontend assets.
- **SC-002**: Oref tests prove area-specific state persistence and fail-closed
  clearance across reload/restart, expiry and source loss.
- **SC-003**: Confirmed simulator scenarios emit only their own event/state by
  default; target/profile selection, audio double confirmation, expiry and
  live preemption pass integration and browser tests.
- **SC-004**: Python, Node and browser suites pass; integration is source-
  controlled with sign-off and actual verification record. The standalone milestone does not deploy to the household
  installation.

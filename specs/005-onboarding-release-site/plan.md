# Implementation Plan — Guided setup, portability and release site

**Branch** main | [Specification](spec.md)

## Technical design

- Register an admin-only HA custom panel using the existing static path and
  HA panel_custom API. Reuse display/Oref managers, language settings and
  dashboard profile/target metadata. Use HA WebSocket storage dashboard and
  resource commands from the administrator's authorized frontend session,
  with preview and confirmation; never overwrite existing paths. Generate
  explicit manual instructions and configuration for YAML mode.
- Use dedicated admin-only websocket commands for configuration download,
  validation and confirmed import. A versioned JSON schema reuses the
  integration settings and layout/target validators. Export definitions
  only, including source references; report missing entities and affected
  schedules. Validate the entire import and hash canonical configuration
  and current baseline before commit. Pause imported schedules by default.
- Use the existing atomic display Store for configuration import plus a
  recovery revision/settings journal. Store immutable import configuration
  before updating HA config entry options; keep the revision in options
  and journal, so a restart can finish an interrupted update without
  reapplying later edited layouts. Suspend target actions while import
  is pending. Preserve local unresolved Oref state. Never import target
  progress, outcomes, heartbeats or simulation state.
- Prepare an original brand image, deterministic HACS zip with integration
  files at archive root, checksum, manifest/metadata validation and workflows
  for test and release. Tag must match manifest; release job publishes
  artifact only on matching version tag. Use dev/prerelease version for
  isolated qualification pending device acceptance.
- Create a static microsite in the repo with real fictional fixture
  screenshots, accessible responsive layout, installation and source links.
  Build self-contained project-subpath artifact and GitHub Pages deploy
  pipeline for main/manual dispatch. The owner enables GitHub Pages.

## Verification

Python/Node source tests, actual HA Core isolated network-disabled tests
including authenticated dashboard WebSocket calls, import boundaries and
restart from packaged ZIP, mock browser setup flows, local static site
build and responsive visual checks. Inspect tracked files for household
data. Commit signed-off main and push.

## Constitution check

No production installation or external target invoked. Administrator-only
configuration, read-only dashboard display, recovery and explicit
confirmation preserve existing ownership/observance behavior.

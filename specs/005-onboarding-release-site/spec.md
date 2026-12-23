# Feature Specification — Guided setup, configuration portability and release website

**Branch** main | **Created** 2026-12-23 | **Status** Implemented and verified in isolation

**Input** Add guided dashboard setup, import/export, HACS release packaging
and a GitHub Pages microsite/workflow. All tests separate from the household.

**Related** SK-01–05, SK-06–10 and [product specification](../../docs/product-spec.md).

## User scenarios

### 1. Guide an administrator from installation to a working dashboard (P1)

After configuring the integration, an admin opens the native Shabbat Kiosk
setup sidebar panel without manually installing a Lovelace resource. They
see the selected settings, choose a new dashboard title and unique path,
preview the panel views for configured profiles and targets, and confirm
creation. The wizard reuses an existing compatible resource or creates it
in storage mode, creates a new dashboard only, and offers its view URLs.
The administrator can manage widgets and Oref in the same admin panel.
YAML resource mode receives explicit manual instructions and generated
configuration without changing YAML or existing dashboards.

**Independent test:** Exercise the actual HA resource/dashboard WebSocket
contract in disposable Core, and browser wizard with fictional HA state.
Test duplicate paths, resource reuse, access control, partial failure,
profile/target URL uniqueness and manual fallback.

### 2. Export and restore the kiosk configuration (P1)

An administrator downloads a versioned JSON backup containing integration
preferences, profile layouts, target definitions and source mappings. The
file contains only kiosk configuration. They select it on another instance,
review the validation results, missing entities and number of schedules
affected, then confirm import. Missing sources are permitted and reported.
Launch schedules start paused by default; re-enabling imported schedules
is a separate explicit choice. Existing configuration is replaced only
after full validation. Existing local runtime alert state is retained,
and imported files cannot inject runtime or automation state.

**Independent test:** Export and import a fictional setup in disposable HA,
validate malformed/unsupported documents and authorization, test reload,
restart, interrupted commit recovery, source mapping diagnostics and
schedule opt-in. Confirm no target, alert or audio actions on default import.

### 3. Prepare a distributable HACS development release (P1)

Package the complete integration directory with manifest, translations,
frontend modules and original brand icon, with version checks and a
checksum. Add integration validation/CI and a tag-triggered release workflow
to publish the matching ZIP asset on GitHub. Document installing via HACS
custom repository and manually. The package can be installed and tested
offline in HA, without a household upgrade.

**Independent test:** Build and inspect ZIP, verify reproducibility,
manifest/version parity and isolated installation from the ZIP. Exercise
the CI commands locally. Actual HACS store submission/release publication
remains a maintainer-controlled release step.

### 4. Publish a project microsite (P2)

A public static website introduces the kiosk, optional integrations, guided
setup and configuration backup, displays fictional kiosk preview screenshots,
and links to installation instructions, source and issue tracker. It is
responsive and accessible, works at the repository subpath, and deploys
via GitHub Actions when Pages is enabled for the repo.

**Independent test:** Build the static Pages artifact, serve at a local
project subpath, verify main navigation, links, assets and mobile layout.
Repository owner can enable GitHub Pages and run the workflow.

## Requirements

- FR-001 Admin-only HA panel with setup, management and backup workflows.
- FR-002 Create only a new storage dashboard with unique URL and deterministic
  profile/target views. Use native HA admin WebSocket APIs, reuse compatible
  module resource and never rewrite existing dashboards/resources.
- FR-003 Versioned config-only JSON backup with strict existing schema
  validation, bounded upload, source diagnostics, review digest and explicit
  confirmed replacement. Runtime state and unrelated data excluded.
- FR-004 Persist configuration imports recoverably across store/entry update
  and HA reload, preserve local Oref records, never import runtime state,
  suppress target schedules by default and preserve existing behavior.
- FR-005 HACS metadata, original brand assets, complete deterministic ZIP,
  version checks, local install qualification, and GitHub Actions validation/
  release automation.
- FR-006 Publish a static responsive Pages website with fictional visual
  assets and a Pages deployment workflow. Maintainer controls Pages settings.
- FR-007 Use Spec Kit and signed main commits, test in disposable HA/browser
  and local site build only.

## Success criteria

- Admin can create a new dashboard or obtain instructions in unsupported
  resource mode with no existing dashboard modification.
- Export/import validation and persistent recovery pass in actual isolated HA;
  invalid documents and non-admin actions leave configuration unchanged.
- Release archive is usable in the same isolated HA installation tests.
- Pages artifact builds and renders at a repository subpath; Pages deployment
  awaits repository owner enablement.

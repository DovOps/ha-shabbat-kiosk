# Implementation Plan — Optional content providers

**Branch** main | [Specification](spec.md)

## Architecture

- Extend the existing display options form with explicit opt-in publication
  of a minimal Flow display summary (default disabled). Use the installed
  Shabbat Flow 0.40.0 execution listing/detail read functions, confirmed
  from its checked-in source, without calling its administrative HTTP
  actions or manipulating its storage. Poll independently on a modest
  interval and publish a dedicated read-only sensor. Project only the
  selected plan status, dates, localized device labels, pending action/time
  and bounded upcoming rows. Exclude IDs, private mapping, credentials,
  execution ledger and control methods. Explicit opt-in permits display
  users to read this summary. Provider absence and schema errors degrade
  independently; no required dependency or source installation.
- Extend existing layout validation and editor with `shabbat_flow`,
  `synagogue` and `blueprint` types. Manual dated schedule text is parsed
  and validated server-side; structured entity attributes and authenticated
  HA calendar GET responses are normalized in the browser. Limit date
  horizon and visible rows, cache calendar results per source, mark
  stale on failure and distinguish last publication from retrieval.
- Read-only blueprint uses native image elements and absolute percentage
  position markers (state icon, state text or local image overlay). Avoid
  loading arbitrary interactive Lovelace/custom cards or HTML/iframes.
  Validate local artwork paths and marker configuration; use existing
  same-origin image handling for entity snapshots. Preserve fixed alert
  header and interact only in the admin editor.
- Extend the existing integration and profile language settings to six locales
  with shared language resolution, UI text dictionaries, HA config translations,
  schedule label fallback, RTL Hebrew/Arabic and localized test speech.
- Reuse the current module resource, settings sensor, layout store and
  editor lifecycle. Add test-only fictional fixtures. Existing target
  scheduling and Oref provider paths remain separate.

## Verification

Real HA config flow and layout store in an offline Docker instance,
authenticated Local Calendar GET, compatible Flow code/read contract with
fictional execution rows, and browser tests (manual, calendar and feed
schedule, Flow status/update, image ready/error, marker state and gesture
isolation, light/dark/RTL, prior tests). Do not install or touch the
household kiosk or Flow instance. Use a public committed Flow source
archive for contract validation, with no copy of household state.

## Constitution check

Optional providers, transparent status and read-only display preserve
integration ownership, observance and emergency requirements. All fixtures
and test data fictional. Record real verification level and remaining
device/source interoperability in the repository.

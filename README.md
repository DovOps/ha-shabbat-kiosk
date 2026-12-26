# Shabbat Kiosk

A standalone Home Assistant display for Shabbat and Yom Tov. Development
draws on a working private reference and uses [Spec Kit](https://github.com/github/spec-kit)
to guide the portable extension. Visit the [project website](https://dovops.io/ha-shabbat-kiosk/)
and [interactive demo](https://dovops.io/ha-shabbat-kiosk/demo.html).

## Project status

The development integration provides an HA configuration/options flow,
a reusable clock and status display, persistent local Oref alert state,
administrator-controlled simulation, configurable widget layouts and named
display launch targets. The display manager supports browser, Echo Show,
generic HA script and Fully Kiosk Browser targets, with an opt-in
observance schedule and independent target health, optional read-only Shabbat
Flow summary, dated synagogue schedules, state-aware blueprint widgets and
six selectable display languages. Version 0.7.0-dev.1 adds read-only reuse of
existing HA Floorplan dashboards. Optional KSYM retrieval and Echo launch
confirmation are included. The project also includes a guided
administrator setup panel, configuration backup and restore, reproducible
HACS packaging and a public project microsite. Physical display acceptance
and publication of a versioned release remain follow-on work.

- [Product specification](docs/product-spec.md)
- [Community ecosystem research](docs/ecosystem.md)
- [Portable foundation](specs/001-portable-foundation/spec.md)
- [HA integration and Oref simulator](specs/002-ha-integration-simulator/spec.md)
- [Widgets and launch targets](specs/003-widgets-launch-targets/spec.md)
- [Optional content providers and languages](specs/004-optional-content-providers/spec.md)
- [Guided setup, backups and packaging](specs/005-onboarding-release-site/spec.md)
- [Published times](specs/006-published-times/spec.md)
- [KSYM and Echo confirmation](specs/007-ksym-echo-confirmation/spec.md)
- [Current milestone specification](specs/008-readonly-ha-floorplan/spec.md)
- [Implementation plan](specs/008-readonly-ha-floorplan/plan.md)
- [Task status](specs/008-readonly-ha-floorplan/tasks.md)
- [Verification record](specs/008-readonly-ha-floorplan/verification.md)

## Install a development build

Use a separate test instance running Home Assistant 2026.12.3 or later.

- For HACS, [add Shabbat Kiosk as a custom integration repository](https://my.home-assistant.io/redirect/hacs_repository/?owner=DovOps&repository=ha-shabbat-kiosk&category=integration).
  The repository is structured for HACS, with versioned ZIP assets ready for
  the first tagged release.
- For manual installation, copy the entire
  `custom_components/shabbat_kiosk` directory to the instance's
  `custom_components` directory, or extract the qualified development ZIP
  from [Isolated checks](https://github.com/DovOps/ha-shabbat-kiosk/actions/workflows/checks.yml)
  into `<ha-config>/custom_components/shabbat_kiosk/`. Restart HA.

1. Open Settings → Devices & services → Add integration → Shabbat Kiosk.
2. Configure optional calendar, weather and observance entity bindings,
   language, theme, clock and candle-lighting countdown. Enter named
   display profiles, one per line. Optionally enable the read-only Shabbat Flow
   summary for dashboard users.
3. In the alert setup step, optionally enable Oref Alert. Choose its HOME
   binary sensor, optional area/status and event entities, and wider-area
   binary sensor. Specify HOME areas one per line, or use the HOME source's
   area list. Save the amber backoff (default 20 minutes).
4. Leave audio mode at None for silent simulations, or configure test-only
   TTS (one HA TTS entity and allowed media players) or Alexa Media Player
   (allowed media players). Optionally list related automation entities for
   read-only management diagnostics.
5. Open the administrator-only **Shabbat Kiosk** sidebar panel
   (`/shabbat-kiosk-setup`). Select Dashboard setup, choose a unique dashboard
   path, review the profile and target views, then confirm creation.
6. Open one of the generated views. Copy the corresponding view URL into
   each launch target in Display manager.

The setup panel includes Display manager, Oref manager, Configuration backup
and a link to Integration settings. The wizard uses HA's storage dashboard
and resource APIs. It reuses the module resource when available and creates
a new dashboard at the chosen path. If YAML-managed resources are in use,
the wizard provides manual instructions and generated dashboard configuration.

For manual setup, add the following JavaScript module resource in Settings →
Dashboards → Resources (advanced mode may be required).

    /shabbat_kiosk/static/shabbat-kiosk-card.js

Create a panel view using a configured profile.

```yaml
type: custom:shabbat-kiosk-display
profile: default
```

Open the integration's Configure action to change preferences and sources.
The display reads `sensor.shabbat_kiosk_settings` automatically. If renamed,
provide its current entity ID using `settings_entity` in each card's YAML.
Explicit card options override integration defaults.

## Back up and restore configuration

Open Configuration backup in the administrator setup panel. Download a
versioned JSON file containing integration preferences, profile layouts,
source mappings and target definitions. Keep this file private, since it can
include entity IDs, schedule text, dashboard URLs and device references.

On the destination installation, choose the backup and select Review
configuration. Inspect the current and imported configuration counts, source
diagnostics and optional provider settings. The review reports missing or
unavailable entities and missing devices. Confirm replacement when ready.
Imported automatic launch schedules are paused by default. Enable them
explicitly only after reviewing the destination's target mappings.

The entire file is validated before application. The review is tied to the
file and current configuration, and must be repeated if either changes.
A recovery record allows an interrupted import to finish after restart.
The integration reloads after import and preserves its local Oref alert
records. The file contains configuration only, excluding alert and
simulation history, target execution progress, credentials and unrelated
Home Assistant data. Local artwork references are included, so transfer the
referenced artwork separately. Use guided setup to create a new Lovelace
dashboard after importing.

## Configure display profiles and widgets

Add the display manager to an administrator dashboard using the same module
resource:

```yaml
type: custom:shabbat-kiosk-manager
```

Choose a profile created in the integration options. Adjust font size,
theme, language and outside-weather visibility. Add, remove, reorder or
resize the body widgets in the editor. The draft preview uses your normal
HA entity bindings. The header retains the clock, emergency display and
observance controls.

Available widgets include candle lighting/Havdalah, calendar, arbitrary
entity state or selected attribute, a notice, schedule text, basic plan
status, read-only HA camera/image picture, Shabbat Flow, synagogue schedule
and blueprint. The basic plan widget maps armed/running/active states to
**Automation Active** and idle/disarmed/inactive states to **Not Activated**,
with a separate unavailable status.

Layouts are saved per profile. Multiple displays can share a profile, and
explicit YAML can override the profile settings. Reset removes the managed
layout and reverts to the integration defaults. A manually selected theme
is remembered locally per profile.

### Scheduled dimming

Enable dimming in the integration options, or choose **Scheduled dimming**
in the display manager for a single profile. Profiles can inherit the
integration schedule, use their own hours or switch dimming off. The
initial setting is off. Choose two different local times and a whole
brightness percentage from 1 to 100.

For example, add this setting to a `custom:shabbat-kiosk-display` card
to dim it every night from 22:00 until 07:00 in the display's time zone.

```yaml
night_dim:
  enabled: true
  start: "22:00"
  end: "07:00"
  percent: 45
```

The card applies a visual filter while it is open. The device still
controls its own backlight, so adaptive brightness can dim it further.
The filter clears at the end of the window, during local alerts and
when a configured local alert source cannot be verified. The card keeps
its theme and fullscreen session throughout the change.

### עמעום מתוזמן

אפשר להפעיל עמעום בהגדרות האינטגרציה או לבחור **עמעום מתוזמן** במנהל
התצוגה לכל פרופיל בנפרד. ניתן להשתמש בשעות של האינטגרציה, להגדיר שעות
אחרות או לכבות את העמעום. כברירת מחדל העמעום כבוי. יש לבחור שתי שעות
שונות ואחוז בהירות שלם בין 1 ל־100.

בדוגמה למעלה הכרטיס מוצג בבהירות של 45% בכל לילה מ־22:00 עד 07:00
לפי שעון התצוגה. הבהירות האוטומטית במכשיר עדיין יכולה להחשיך את המסך.
הכרטיס חוזר לבהירות רגילה בסוף פרק הזמן, בזמן התרעה מקומית או כשאין אפשרות
לאמת את מצב ההתרעות המקומיות שהוגדרו. ערכת הנושא ומצב המסך המלא נשמרים.

### Language settings

Select English, Hebrew, French, Spanish, Russian or Arabic in the
integration's Configure options, or choose Auto to follow Home Assistant's
UI language. Unsupported HA languages fall back to English. Each display
profile can inherit the integration language or choose its own. Explicit
card YAML `language: fr` (or another supported language code) takes
precedence. Hebrew and Arabic use right-to-left layouts while clocks and
blueprint geometry retain their intended direction. The widget manager,
alert manager and test-speech labels support the same languages. Custom
entity names and provider text remain as supplied.

### Optional Shabbat Flow

Install [Shabbat Flow](https://github.com/DovOps/ha-shabbat-flow) separately
if desired. In Kiosk integration options select **Publish read-only Shabbat
Flow summary to dashboard users**. This explicit opt-in makes a small
display summary available to HA users who can read the kiosk sensor.
Add the **Shabbat Flow** widget to a profile, and set the maximum timeline
rows (zero hides the timeline).

The widget reports Automation Active for armed/running plans, Not Activated
for approved but inactive or absent plans, and a distinct unavailable or
disabled state. It shows the selected period, next pending planned change
and up to 12 upcoming changes. Conditional changes are identified.
The adapter uses the existing Flow 0.40.0 read-only presentation functions,
publishes a bounded `sensor.shabbat_kiosk_flow` summary, and has no planner
or execution actions. It uses the plan's labels with language fallback,
and does not determine candle-lighting or launch times.

### KSYM weekly timetable

1. In **Shabbat Kiosk → Integration settings → Configure**, enable **Fetch
   KSYM weekly times**. This optional setting makes a read-only request from
   HA to the [public KSYM timetable](https://ksym.org.il/en/zmanim). It defaults
   to off. No Alexa component, browser credential or template sensor is needed.
2. Set the display timezone to `Asia/Jerusalem` or inherit that HA timezone.
   Keep both calculated timestamp entities. Leave **Official published
   times** empty to use KSYM automatically. An explicitly selected sensor
   wins. The display uses a matching pair for time tiles and countdown only.
3. For service times add **Synagogue schedule → Entity attribute** in Display
   manager. Choose the KSYM sensor (normally `sensor.shabbat_kiosk_ksym`)
   and keep the `rows` and `published_at` attributes. Choose enough days
   to include the coming Shabbat. The widget uses the dated English and
   Hebrew labels from the first published Shabbat section.

The sensor fetches at startup, then checks for a refresh every minute.
It fetches every 30 minutes for a current week, every 10 minutes for a
different week, a failed read or a missing Havdalah reference. Opening
multiple dashboards shares the same sensor. Use HA's **Update entity** on
that sensor for an immediate refresh. The provider depends on the site's
table format. Missing or duplicate official rows, invalid publication
dates and network errors flag failed retrieval. Stale and failed rows
are withheld. Wrong-week dates remain available for the warning banner.

### Official published times

In **Shabbat Kiosk → Integration settings → Configure**, select the optional
**Official published times** sensor. Keep the usual candle-lighting and
Havdalah timestamp entities configured as date references and fallback times.
Use a trusted local timetable integration or template sensor with a valid
state, a recognizable friendly name and these example attributes.

```yaml
date: "2028-01-01"          # Saturday in the display timezone
candle_lighting: "16:10"  # Friday, 24-hour local time
havdalah: "17:40"         # Saturday, 24-hour local time
fetch_failed: false
```

A dashboard can override the sensor with `entities.published_times` or
set it to `null` to opt out. A matching pair controls the time tiles and
candle-lighting countdown. The source is named above the times. A wrong-week
warning shows the supplied and expected dates. On failure the display falls
back to both reference values together. It rejects unavailable sensors,
invalid or ambiguous hours, values over three hours from their references,
and periods other than a Friday–Saturday pair. The provider should set
`fetch_failed: true` on refresh failure. External timetable sensors manage their own retrieval.

Scheduled launches, observance locks and plan execution continue to use
their own configured inputs. The synagogue schedule widget is independent.

### Synagogue schedules

Add a **Synagogue schedule** widget and choose a source, viewing horizon
(1–14 days), and maximum visible rows (1–20).

- **Manual rows**: enter the publication date and one service per line.
  Use the format below. Times are local 24-hour times; an empty time is
  an all-day entry. At least one label must be present. Optional translated
  columns follow the English and Hebrew labels in order FR, ES, RU, AR.

      2026-12-25 | 16:45 | Evening service | ערבית | Office du soir | Servicio nocturno | Вечерняя служба | صلاة المساء
      2026-12-26 | 08:30 | Morning service | שחרית

- **Home Assistant calendar**: select the intended synagogue calendar (for
  example, Local Calendar or an installed calendar feed). Events are
  retrieved periodically via HA's authenticated calendar GET interface using
  the display user's own read permissions. Titles may use the same
  language-column order, separated by vertical bars. All-day dates retain
  their calendar date; timed events use the kiosk time zone.
- **Entity attribute**: select an entity publishing structured schedule
  rows and an attribute containing the publication date. Example attribute:

      rows:
        - date: "2026-12-26"
          time: "08:30"
          label_en: Morning service
          label_he: שחרית
          label_fr: Office du matin
        - date: "2026-12-26"
          time: "17:30"
          label:
            en: Evening service
            he: ערבית
      published_at: "2026-12-23T12:00:00+02:00"

  The default row attribute is `rows`, and the default publication
  attribute is `published_at`. Additional `label_es`, `label_ru`,
  `label_ar` or equivalent keys in the label object are supported.

Manual and entity schedules show the publication date, and flag old or
missing publication metadata or past schedules. Calendar results show
their last successful retrieval time and may temporarily retain clearly
marked stale data if a read fails. Empty or unavailable sources receive
distinct messages. Names supplied by a provider are displayed using the
selected language when available, with English/Hebrew fallback.

### Read-only blueprint widgets

#### Reuse an existing HA Floorplan card

1. In **Display manager**, choose a profile and add **House blueprint**.
   Set **Data source** to **Existing HA Floorplan**.
2. Enter the dashboard path without slashes. For `/example-plan/map`, use
   `example-plan` and view path `map`. The view is optional. The card number
   starts at 1 and counts only `custom:floorplan-card` entries, including
   those in stacks and sections. Specify the view if the dashboard contains
   multiple plans.
3. Wait for the preview image and visual rule count. Choose a fixed layer
   if the plan has simple mode buttons, or keep its initial layer. The
   optional crop uses four SVG viewBox numbers separated by spaces
   (x, y, width and height). The hide-controls option removes groups with
   IDs `nav`, `open-live` and `key`. All gestures stay disabled even if
   those graphics are visible.
4. Save the layout. Check the result with the actual display account.
   Use separate widgets or profiles for different fixed layers.

The viewer reads the dashboard with its own HA session. A non-admin
viewer must have a listed dashboard marked as accessible and a visible
view. Use an account with appropriate access to the underlying entities.
The kiosk saves only the reference and display options. It never alters
the source dashboard. Transfer the source dashboard and any local artwork
separately when moving to another HA installation.

**Supported source** — A single-page card with an inline configuration,
SVG image and optional CSS. Use base64 SVG/CSS data URLs or same-origin
`/local/` SVG and CSS paths without query strings. A rule can read one
entity and apply multiple `floorplan.class_set` or `floorplan.text_set`
visual changes to named SVG elements. This path supports up to 1,000
rules and 4,000 visual changes, independently of manual markers. The
restricted expression reader supports scalar state and attribute values,
comparisons, boolean operators, conditionals, addition and type checks.
The widget also recognizes literal class selections on the `mode` group.

**Read-only behavior** — The kiosk renders the drawing as an image. It
never loads the source card's code, opens cameras, runs startup or gesture
actions, or sends HA service calls from the drawing. Unsupported state
actions, scripts or artwork show an error. Test compatibility with your
own plan in preview. State changes update the drawing immediately. The
dashboard definition refreshes every five minutes and on reconnection.
A failed read hides the image and retries after 30 seconds.

#### Use an image with manual markers

Choose an HA image/camera entity or a local static image. For a static file, place the
floorplan image you own or have permission to use under HA's
`www` folder and enter a path such as `/local/example-floorplan.png`.
The fictional diagram in [examples](examples/fixture-floorplan.png) can
be used in a test installation.

Add a marker for each entity to display. Set horizontal and vertical
positions in percentages measured from the left and top of the image
and choose an icon, state label, both, or an on/off image overlay. The
overlay mode accepts two local artwork paths and a width percentage.
The preview shows the coordinates and current state before saving.

The blueprint uses the image's natural aspect ratio and its geometry is
fixed in both RTL and LTR. All state markers and image overlays are inert
on the kiosk. The editor can reconstruct layouts using existing
picture-elements artwork and coordinates. The linked HA Floorplan source
above uses the original drawing and visual rules directly.

## Configure launch targets

In the display manager, select New target. Enter a stable ID such as
`example_echo`, a display name, a profile, the HA dashboard URL, and
a launch method. Use a URL your target browser can open with its HA login.
Do not include credentials or access tokens in a dashboard URL.

| Method | Setup |
| --- | --- |
| Browser | Open the configured dashboard URL on the device. |
| Home Assistant script | Select a script that opens the chosen dashboard on the device. |
| Amazon Echo Show | Select a script that invokes an installed Alexa skill, routine or other compatible Silk launch mechanism. |
| Fully Kiosk Browser | Select the HA device ID for the Fully Kiosk integration and enter an absolute HTTP(S) dashboard URL. |

Create the target's dashboard view as a panel with the YAML shown by the
manager. For example:

```yaml
type: custom:shabbat-kiosk-display
profile: default
target: example_echo
```

The same target ID should be assigned to a single browser/display. Other
devices may use the same profile with different target IDs. The display
reports visibility, fullscreen, screen wake-lock and last seen to
`sensor.shabbat_kiosk_targets` approximately every 30 seconds. Health expires
after 90 seconds. A successful dispatch records action acceptance; browser
visibility is reported separately. The activation button requests fullscreen
and screen wake-lock when the browser supports them, before observance.
Fullscreen and wake-lock depend on browser capabilities and secure context.

### Amazon Echo Show

One possible setup is the [Echo Show dashboard viewer skill](https://github.com/aldadic/home-assistant-on-echo-show),
which opens configured dashboard views in Silk, together with
[Alexa Media Player](https://github.com/alandtse/alexa_media_player).
Install and configure those independently if using that route. Create a
dashboard view corresponding to the skill's page number and sign into
Home Assistant on Silk. Create a device-specific HA script such as this
fictional example (HA script editor YAML):

```yaml
alias: Example Echo Show kiosk launch
mode: single
sequence:
  - action: media_player.play_media
    target:
      entity_id: media_player.example_echo_show
    data:
      media_content_type: custom
      media_content_id: "tell dashboard viewer to open page 1"
```

Select the resulting script in the Echo Show target. Alternatively select
your existing routine-launch or skill-launch script. The launch and optional
restore scripts receive `kiosk_url`, `kiosk_profile` and `kiosk_target` as HA
script variables. The configured skill/routine must open the same view;
the kiosk does not provision Alexa skills or pass credentials. Some custom
Alexa commands can produce audible responses. Use a separately tested
launch mechanism suitable for the intended environment.

Use Test launch in the manager and confirm the request, then check whether
the target reports a visible page. Before observance, use the on-screen
activation button if supported. Physical device firmware, login persistence,
fullscreen and wake-lock endurance require separate acceptance testing.

### Restoring fullscreen after an interruption

Activate a managed display before observance. If an overlay or background
tab interrupts an active fullscreen session, the card makes one local
fullscreen request after two seconds back in the visible, focused window.
It waits for the connection, a known observance state and clear configured
alert sources. A browser may require a gesture. When controls are available,
select **Restore fullscreen** with a tap or the keyboard. The existing
activation button can still deactivate keep-awake. Recovery leaves playing
audio alone and never launches the browser or repeats a rejected request.

An ordinary focused exit, Escape, Back or deactivation stops automatic
recovery. Set `fullscreen_recovery: false` in the display card YAML to
disable the automatic request. A closed or suspended page cannot recover
itself. Test foreground return on the intended device before relying on it.

### חזרה למסך מלא אחרי הפרעה

יש להפעיל את התצוגה לפני כניסת השבת. אם חלון אחר קטע את התצוגה במסך
מלא, הכרטיס ינסה לחזור למסך מלא פעם אחת אחרי שתי שניות שבהן הדף גלוי
ובמוקד. הניסיון מותנה בחיבור תקין, במצב ידוע של איסור מלאכה ובכך שכל
מקורות ההתרעה שהוגדרו מדווחים על מצב תקין. אם הדפדפן דורש פעולה ידנית,
אפשר לבחור **חזרה למסך מלא** בנגיעה או במקלדת כשהפקדים זמינים. הכרטיס
לא יפעיל את הדפדפן מחדש ולא יפסיק שמע שמתנגן.

יציאה יזומה, מקש Escape, חזרה לאחור או ביטול ההפעלה עוצרים את הניסיון
האוטומטי. אפשר לבטל אותו בהגדרת `fullscreen_recovery: false` בכרטיס.
דף שנסגר או הושהה לא יוכל לחזור בעצמו. מומלץ לבדוק את החזרה במסך המיועד.

### Echo launch confirmation

Choose **one** owner for a physical screen. Both options default off.
Use a target view with its own target ID. Keep test browsers on a separate
target or use the profile-only view.

**Existing Alexa Floorplan launcher** — Choose a **Browser** target and
check **Report Silk activation to the external Alexa Floorplan controller**
(`silk_bridge`). Keep the existing controller, its dashboard URL, login,
scripts, preparation, retry timer and schedule. No new action is sent to
the Echo. Enable this option only with a compatible controller on this HA
instance. Its authenticated `alexa_floorplan/activation` endpoint receives
`launch_id` from the `kiosk_launch` query parameter, plus observed `visible`,
`focused` and `active` flags. Only Silk sends that extra report. Activation
requires fullscreen plus a held wake lock or playing silent keep-alive.
On Silk without the wake lock API, tapping activation starts a local silent
loop. A lost HA connection leaves that loop running. The card reports its
actual state on reconnect, without replaying interrupted media. Deactivating,
removing the card or disabling the bridge releases it. On browsers with
a screen wake lock, the card reports loss and recovery of the lock.

For an overnight failure, compare the last visible, focused and active
reports with the launcher's history and any device sleep or Do Not Disturb
schedule. A missing report alone cannot distinguish a network interruption
from the browser closing. The card does not change those schedules or wake a
device after the browser has been suspended. Confirm screen retention and
interaction with other media on the device before migration.

**Standalone owner** — Choose **Amazon Echo Show**, select the launch script
and check **Confirm Echo launches with a unique URL** (`echo_confirmation`).
Configure the Issur Melacha entity. The integration waits for the script to
finish and passes the ordinary variables plus `kiosk_launch_id` and
`kiosk_retry`. Each new request appends `kiosk_launch` to `kiosk_url`.
The script and skill must forward this URL intact and skip speech and
preparation when `kiosk_retry` is true. A fixed-URL skill cannot acknowledge
this mode. Keep such scripts on the standard behavior or the external
controller path above.

- The display reports immediately, on focus and visibility changes, about
  every two seconds for the first 20 seconds of a launch, then every
  20 seconds. Target health distinguishes focus, confirmation and pending retry.
- A manual request accepts matching activation or focus within the last
  six seconds at the ten-second check. A scheduled request also accepts
  matching visibility. If unconfirmed after ten seconds, one quiet retry
  reuses the request ID. A script dispatch alone cannot confirm a launch.
- Enabling the schedule selects fixed slots at 30 and 15 minutes before
  calculated candle lighting. The first slot supports the quick retry.
  The second is a single quiet fallback if the page is missing. A late
  start uses the remaining slot. Slots persist across reloads. The quick
  timer is cancelled on reload or target changes. An optional restore
  script can run within 15 minutes after the final end.
- Launching requires Issur Melacha to be off and, if Oref is enabled, a
  healthy, clear HOME status. Scheduled attempts stop at candle lighting.
  The integration does not generate greetings or modify voice automations.

### Scheduled launch and restoration

Schedules default to disabled. For standard action-capable targets, enable the
schedule and choose a lead time (0–180 minutes), retry interval (30–900
seconds) and maximum attempts (1–5). The integration uses the configured
candle-lighting and **final** Havdalah timestamp entities, with explicit
offsets. For contiguous observances the selected source must provide the
end of the final observance. Missing dates prevent a new window from
starting.

The accepted window, attempts and dispatch status persist across reload
and restart. After loading, the scheduler allows 45 seconds for connected
pages to report again. Fresh visible reports suppress retries. If a successful
scheduled launch occurred, an optional selected restore script can run
once after the stored end, within six hours of that end. A failed target
does not stop the other targets. Removing/turning off a target schedule
ends its future automatic actions. Use one schedule owner per display.

The integration exposes administrator-confirmed `save_layout`,
`save_target` and `target_action` actions and an authenticated,
target/profile-scoped `heartbeat` action for connected displays.

## Oref management and simulation

Add a separate custom card to an administrator dashboard, such as a Security
view. It shows source health, HOME areas, the latest record, wider-area
status, backoff, configured automation states and the simulation controls.

```yaml
type: custom:shabbat-kiosk-admin
```

- Warning, shelter and all-clear actions require confirmation and default
  to silent management-only preview. Stop or expiry clears the test.
- Selecting a configured display profile shares the labeled test with
  matching kiosk cards for 10–300 seconds. Real urgency or unavailable
  HOME status suppresses sharing.
- A selected configured audio target requires a separate confirmation.
  Speech is explicitly labeled as a test and uses that target's existing
  settings.
- The `shabbat_kiosk.simulate` action publishes the dedicated
  `shabbat_kiosk_simulation` event and simulation sensor. The
  `shabbat_kiosk.configure` action saves the confirmed warning backoff.
  Neither action rewrites Oref provider entities or production automations.

The optional Oref controller persists unresolved records and requires newer,
affirmative, verified clearance for the matching HOME area. An active
warning or source loss can keep amber visible beyond the configured
backoff. The display is supplementary to official emergency guidance.

## Offline preview

From the repository root, run:

    python3 -m http.server 8765 --bind 127.0.0.1

Open [the fictional preview](http://127.0.0.1:8765/examples/preview.html).
The toolbar controls warning, shelter, all-clear, clock rotation, live-state
priority, observance and language fixtures. The card includes a theme button.
The example uses a simulated clock and entirely fictional HA state objects.

## Manual Lovelace card evaluation

In a disposable HA instance, copy all files from
custom_components/shabbat_kiosk/www/ into a new www/shabbat-kiosk directory.
Add /local/shabbat-kiosk/shabbat-kiosk-card.js as a JavaScript module
resource, then use a panel view with a custom card. Bind actual timestamp
entities as available. Example configuration with fictional entity IDs:

```yaml
type: custom:shabbat-kiosk-display
settings_entity: false
profile: test-display
language: en
timezone: Asia/Jerusalem
theme: light
countdown:
  enabled: true
  lead_minutes: 120
  cycle_seconds: 40
  duration_seconds: 8
entities:
  candle_lighting: sensor.example_candle_lighting
  havdalah: sensor.example_havdalah
  hebrew_date: sensor.example_hebrew_date
  parasha: sensor.example_parasha
  holiday: sensor.example_holiday
  weather: weather.example_home
  issur_melacha: binary_sensor.example_issur
```

The entity bindings are optional. Use timestamp sensors with full ISO
timestamps including an offset. The clock defaults to HA's time zone and
the language defaults to HA's configured language. An absent observance
entity keeps theme and fullscreen activation locked. Optional alert presentation entity
bindings are described in the feature specification. Set up the integration
for the managed persistent controller and simulator.

## Release packaging and microsite

From the repository root, build the reproducible integration archive and
check its checksum.

    python3 scripts/package_release.py --tag v0.7.0-dev.1
    (cd dist && shasum -a 256 -c shabbat_kiosk.zip.sha256)

The archive contains the complete integration at its root. The automated
checks upload the qualified ZIP and checksum as a workflow artifact. A
matching version tag on a main-branch commit triggers the release workflow,
which runs the isolated checks and publishes the HACS ZIP and checksum.
Development version tags produce prereleases.

Build and preview the website locally.

    python3 scripts/build_site.py
    python3 -m http.server 8765 --bind 127.0.0.1 --directory dist/site

Open [the local microsite](http://127.0.0.1:8765/). The included interactive
demo uses fictional data and runs entirely in the browser.

The [published microsite](https://dovops.io/ha-shabbat-kiosk/) is hosted
on GitHub Pages. Changes to site source trigger the
[Publish microsite workflow](https://github.com/DovOps/ha-shabbat-kiosk/actions/workflows/pages.yml).
The workflow can also be run manually. GitHub Actions is the publishing
source in [Pages settings](https://github.com/DovOps/ha-shabbat-kiosk/settings/pages).

## Development

Run the deterministic source tests:

    python3 -m unittest discover -s tests -v
    node --test tests/*.test.mjs

For an optional browser smoke test install Playwright Core in a local
development environment with a Chromium/Chrome binary, then run
CHROME_PATH with that binary:

    npm install --no-save --no-package-lock playwright-core
    CHROME_PATH=/path/to/chromium node tests/preview.browser.mjs
    CHROME_PATH=/path/to/chromium node tests/night-dimming.browser.mjs
    CHROME_PATH=/path/to/chromium node tests/content.browser.mjs
    CHROME_PATH=/path/to/chromium node tests/floorplan.browser.mjs
    python3 scripts/build_site.py
    CHROME_PATH=/path/to/chromium node tests/onboarding.browser.mjs

The browser test binds its fixture server to loopback and checks both themes,
simulation priority, countdown, RTL, mobile/kiosk/desktop sizes, management
confirmations, audio opt-in, widget editing, profile targeting, fullscreen
and wake-lock reporting, and administrator restrictions.

Run the real HA Core integration test from the repository root after
pulling the test image. The temporary configuration directory and all
fictional entity state remain inside the disposable container.

    docker run --rm --network none --entrypoint python -v "$PWD:/repo:ro" ghcr.io/home-assistant/home-assistant:2026.12.3 /repo/tests/ha_integration.py
    docker run --rm --network none --entrypoint python -v "$PWD:/repo:ro" ghcr.io/home-assistant/home-assistant:2026.12.3 /repo/tests/ha_displays.py
    python3 scripts/package_release.py
    docker run --rm --network none --entrypoint python -e KIOSK_ARCHIVE=/repo/dist/shabbat_kiosk.zip -v "$PWD:/repo:ro" ghcr.io/home-assistant/home-assistant:2026.12.3 /repo/tests/ha_onboarding.py

For the optional content contract test, use a source checkout of public
Shabbat Flow and archive the reviewed revision, without any household
configuration. The test runs actual Flow read-only projection functions
with fictional in-memory execution rows and a real local calendar in
the disposable HA instance.

    flow_fixture=$(mktemp -d)
    git -C /path/to/ha-shabbat-flow archive 3564a284f44634ec3110d2edd48abcf34728d47d custom_components/shabbat_flow | tar -xf - -C "$flow_fixture"
    docker run --rm --network none --entrypoint python -e FLOW_SOURCE=/flow/custom_components/shabbat_flow -v "$PWD:/repo:ro" -v "$flow_fixture:/flow:ro" ghcr.io/home-assistant/home-assistant:2026.12.3 /repo/tests/ha_content.py

Use the pinned Spec Kit v1.5.1 CLI if necessary:

    uvx --from git+https://github.com/github/spec-kit.git@v1.5.1 specify version

The Apache 2.0 [license](LICENSE) applies to project source. See [NOTICE](NOTICE)
for the Spec Kit scaffold attribution.

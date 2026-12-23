# Provider interface research

- Shabbat Flow 0.40.0 exposes an administrator-only execution listing and
  a read-only visual detail through its existing
  [armed_plan module](https://github.com/DovOps/ha-shabbat-flow/blob/main/custom_components/shabbat_flow/armed_plan.py).
  The optional Kiosk adapter uses those same read-only projections in-process,
  only after explicit admin opt-in for a limited display summary. It never
  reads the private store files directly, calls plan mutations, or makes
  Flow mandatory.
- [HA REST API](https://contributors.home-assistant.io/core/internals/rest-api/)
  documents calendar GET for a selected entity and start/end timestamps. The
  Core view checks the authenticated user's entity read permission; event
  start/end use date or dateTime objects. No calendar action is required.
- [Picture elements](https://www.home-assistant.io/dashboards/picture-elements/)
  establishes percentage-positioned floorplan elements as a familiar HA
  configuration model. Kiosk renders an inert image and native state markers
  to avoid inheriting arbitrary control behaviors from third-party cards.

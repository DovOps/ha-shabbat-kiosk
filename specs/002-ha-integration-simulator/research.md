# Implementation research

- [HA config flow](https://developers.home-assistant.io/docs/config_entries_config_flow_handler/) and [options flow](https://developers.home-assistant.io/docs/config_entries_options_flow_handler/) support translated setup and entity selectors; updates reload the singleton.
- [Async static path registration](https://developers.home-assistant.io/blog/2024/06/18/async_register_static_paths/) exposes packaged frontend resources.
- [Integration actions](https://developers.home-assistant.io/docs/dev_101_services/) and the actual HA core API provide administrator service registration.
- [Oref Alert](https://github.com/amitfin/oref_alert#entities-and-attributes) documents independent home/country entities, status and area records. The adapter uses provider state and provenance, avoiding native synthetic actions.
- [HACS integration requirements](https://hacs.xyz/docs/publish/integration/) inform packaging and manifest.
- No third-party runtime code or UI asset was incorporated. All state-machine inputs are fictional in testing.

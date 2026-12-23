# Implementation research

- [Fully Kiosk load_url](https://www.home-assistant.io/actions/fully_kiosk.load_url/) supports device_id and URL, without direct integration credentials.
- [Echo Show dashboard skill](https://github.com/aldadic/home-assistant-on-echo-show) demonstrates Alexa APL opening a configured dashboard view in Silk. The skill is optional and separately installed; the kiosk invokes a configured HA script that wraps the installed launch mechanism.
- [Echo Show browser discussion](https://github.com/aldadic/home-assistant-on-echo-show/issues/9) documents browser fullscreen limitations. Activation is explicit and firmware-dependent.
- Existing HA script actions, static module resource and store APIs are reused.
- [HA script.turn_on](https://www.home-assistant.io/actions/script.turn_on/) accepts an entity and variables. [Alexa Media Player](https://github.com/alandtse/alexa_media_player) supports invoking installed skills, routines and custom commands through play_media. The adapter calls the user's selected HA script; no Alexa component or device is contacted during verification.

# Adapter contracts

- KSYM publishes the 006 sensor attributes and the 004 schedule row format. The local reference date comes from the configured Havdalah timestamp.
- An opted-in Silk target reports launch_id, visible, focused and active through the authenticated alexa_floorplan/activation API. Regular HA heartbeat continues.
- A confirmed Echo script receives kiosk_url with kiosk_launch, kiosk_profile, kiosk_target, kiosk_launch_id and kiosk_retry. Forward the URL through a trusted launcher. Use the retry flag to skip preparation and greetings. The authenticated heartbeat reports launch_id and focused in addition to the existing fields.

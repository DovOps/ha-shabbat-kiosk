"""Stable integration and configuration names."""

DOMAIN = "shabbat_kiosk"
STATIC_PATH = "/shabbat_kiosk/static"
SIMULATION_EVENT = "shabbat_kiosk_simulation"
DEFAULT_BACKOFF = 20
DEFAULT_DURATION = 60
MAX_TARGETS = 16
SETUP_PANEL = "shabbat-kiosk-setup"
LANGUAGES = ("en", "he", "fr", "es", "ru", "ar")
DISPLAY_ENTITIES = {
    "candle_lighting": ["sensor", "input_datetime"],
    "havdalah": ["sensor", "input_datetime"],
    "published_times": "sensor",
    "hebrew_date": ["sensor", "input_text"],
    "parasha": ["sensor", "input_text"],
    "holiday": ["sensor", "input_text"],
    "next_change": ["sensor", "input_text"],
    "weather": "weather",
    "issur_melacha": ["binary_sensor", "input_boolean"],
}
DEFAULTS = {
    "title": "",
    "language": "auto",
    "timezone": "",
    "theme": "light",
    "seconds": True,
    "hour12": False,
    "night_dim_enabled": False,
    "night_dim_start": "22:00",
    "night_dim_end": "07:00",
    "night_dim_percent": 45,
    "countdown_enabled": True,
    "countdown_lead_minutes": 120,
    "countdown_cycle_seconds": 40,
    "countdown_duration_seconds": 8,
    "profiles": "default",
    "flow_enabled": False,
    "ksym_enabled": False,
    "oref_enabled": False,
    "home_areas": "",
    "amber_backoff_minutes": DEFAULT_BACKOFF,
    "oref_area_entities": [],
    "oref_event_entities": [],
    "audio_mode": "none",
    "audio_targets": [],
}

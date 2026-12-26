"""Configure the singleton Shabbat Kiosk integration."""

from __future__ import annotations

import voluptuous as vol
from homeassistant import config_entries
from homeassistant.core import callback
from homeassistant.helpers import selector

from .configuration import effective_settings, validate_alerts, validate_display
from .backup import REVISION_KEY
from .const import DISPLAY_ENTITIES, DOMAIN, LANGUAGES


def entity(domain, multiple=False):
    return selector.EntitySelector(selector.EntitySelectorConfig(domain=domain, multiple=multiple))


def number(low, high):
    return vol.All(
        selector.NumberSelector(selector.NumberSelectorConfig(
            min=low, max=high, step=1, mode=selector.NumberSelectorMode.BOX,
        )),
        vol.Coerce(int),
        vol.Range(min=low, max=high),
    )


def select(key, choices):
    return selector.SelectSelector(selector.SelectSelectorConfig(
        options=choices, translation_key=key, mode=selector.SelectSelectorMode.DROPDOWN
    ))


def field(key, values, *, optional=False):
    if optional:
        # A suggested value is editable and can be cleared in the options form.
        return vol.Optional(key, description={"suggested_value": values.get(key)} if values.get(key) else {})
    return vol.Required(key, default=values[key])


def display_schema(values):
    text = selector.TextSelector()
    boolean = selector.BooleanSelector()
    entries = {
        field("title", values): text,
        field("language", values): select("language", ["auto", *LANGUAGES]),
        field("timezone", values): text,
        field("theme", values): select("theme", ["light", "dark"]),
        field("seconds", values): boolean,
        field("hour12", values): boolean,
        field("night_dim_enabled", values): bool,
        field("night_dim_start", values): text,
        field("night_dim_end", values): text,
        field("night_dim_percent", values): vol.All(int, vol.Range(min=1, max=100)),
        field("countdown_enabled", values): boolean,
        field("countdown_lead_minutes", values): number(1, 1440),
        field("countdown_cycle_seconds", values): number(5, 300),
        field("countdown_duration_seconds", values): number(1, 299),
        field("profiles", values): selector.TextSelector(selector.TextSelectorConfig(multiline=True)),
        field("flow_enabled", values): boolean,
        field("ksym_enabled", values): boolean,
    }
    entries.update({
        field(key, values, optional=True): entity(domains)
        for key, domains in DISPLAY_ENTITIES.items()
    })
    return vol.Schema(entries)


def alert_schema(values):
    boolean = selector.BooleanSelector()
    return vol.Schema({
        field("oref_enabled", values): boolean,
        field("home_alert", values, optional=True): entity("binary_sensor"),
        field("all_alert", values, optional=True): entity("binary_sensor"),
        field("oref_area_entities", values, optional=True): entity("sensor", multiple=True),
        field("oref_event_entities", values, optional=True): entity("event", multiple=True),
        field("home_areas", values): selector.TextSelector(selector.TextSelectorConfig(multiline=True)),
        field("amber_backoff_minutes", values): number(1, 120),
        field("related_automations", values, optional=True): entity("automation", multiple=True),
        field("audio_mode", values): select("audio_mode", ["none", "tts", "alexa_media"]),
        field("tts_entity", values, optional=True): entity("tts"),
        field("audio_targets", values, optional=True): entity("media_player", multiple=True),
    })


class SetupSteps:
    """Shared form steps for initial setup and editing options."""

    async def display_step(self, step_id, user_input):
        if user_input is not None:
            error = validate_display(user_input)
            if not error:
                self.display_data = dict(user_input)
                return await self.async_step_alerts()
        else:
            error = None
        values = {**self.defaults, **(user_input or {})}
        return self.async_show_form(
            step_id=step_id, data_schema=display_schema(values),
            errors={"base": error} if error else {},
        )

    async def async_step_alerts(self, user_input=None):
        if user_input is not None:
            error = validate_alerts(user_input)
            if not error:
                return await self.finish({**self.display_data, **user_input})
        else:
            error = None
        values = {**self.defaults, **(user_input or {})}
        return self.async_show_form(
            step_id="alerts", data_schema=alert_schema(values),
            errors={"base": error} if error else {},
        )


class ShabbatKioskConfigFlow(SetupSteps, config_entries.ConfigFlow, domain=DOMAIN):
    VERSION = 1

    async def async_step_user(self, user_input=None):
        if self._async_current_entries():
            return self.async_abort(reason="already_configured")
        await self.async_set_unique_id(DOMAIN)
        self._abort_if_unique_id_configured()
        self.defaults = effective_settings({}, {})
        return await self.display_step("user", user_input)

    async def finish(self, data):
        return self.async_create_entry(title="Shabbat Kiosk", data=data)

    @staticmethod
    @callback
    def async_get_options_flow(config_entry):
        return ShabbatKioskOptionsFlow()


class ShabbatKioskOptionsFlow(SetupSteps, config_entries.OptionsFlow):
    async def async_step_init(self, user_input=None):
        self.defaults = effective_settings(self.config_entry.data, self.config_entry.options)
        return await self.display_step("init", user_input)

    async def finish(self, data):
        revision = self.config_entry.options.get(REVISION_KEY)
        if revision:
            data[REVISION_KEY] = revision
        return self.async_create_entry(title="", data=data)

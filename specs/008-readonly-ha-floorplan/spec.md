# 008 — Read-only HA Floorplan

## User stories

- **US1 · P1** An administrator links a blueprint widget to an existing HA Floorplan dashboard. Select a view, a card within the view, an optional fixed layer and a crop. Preview a fully loaded result before saving. Editing the source later updates the display without maintaining duplicate markers.
- **US2 · P1** A viewer sees the original plan, styling and visual rules update with HA states including temperature, light, zone and unavailable conditions. Preserve geometry in English and Hebrew. Device control, more-info, navigation, live feeds, script execution and layer-switching gestures are absent at all times.
- **US3 · P1** A disconnected viewer or an unsupported, changed or inaccessible source gets a clear status. Clear the old picture rather than showing stale states as current. Reconnect and retry without distracting from the alert display.

## Acceptance criteria

1. Resolve cards in stacks and sections using only the current user's HA connection. A layout and its export contain just the reference and rendering preferences. Existing image and marker widgets remain compatible.
2. Render every supported state rule in a fictional plan of over 100 bindings, including rules updating several elements. Reflect changes without fetching the dashboard for each state update. Provide a count in the preview. Reject unrecognized visual logic explicitly. Never execute arbitrary expressions, nested Lovelace cards, or service calls.
3. No device actions on load, state changes, mouse, touch, or keyboard. Test inactive controls even outside observance. Verify source replacement, permission denial, reconnect, corrupt data, both themes, RTL and authenticated HA readback.
4. Use only fictional fixtures in the repository. Private source and device testing stay separate. No deployment.

## Scope

The initial adapter targets single-page SVG HA Floorplan cards with class and text projections. A visual rule is a state-driven change to the drawing. Gesture-only rules do not count toward visual coverage. A static layer can be chosen from simple mode controls. Other Lovelace plugins and executable templates are outside this contract.

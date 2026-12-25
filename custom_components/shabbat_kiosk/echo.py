"""One transient Echo dispatch and its browser acknowledgement."""
from __future__ import annotations

from collections.abc import Callable
from dataclasses import dataclass, field
from uuid import uuid4

QUICK_RETRY = 10
FOCUS_TTL = 6
FALLBACK_LEAD = 15 * 60


@dataclass
class EchoRequest:
    scheduled: bool
    deadline: float | None
    launch_id: str = field(default_factory=lambda: uuid4().hex)
    confirmation: str | None = None
    last_focus: float | None = None
    cancel_timer: Callable | None = None
    retried: bool = False

    def observe(self, heartbeat, now):
        visible = heartbeat["visible"]
        self.last_focus = now if visible and heartbeat["focused"] else None
        if visible and heartbeat["fullscreen"] and heartbeat["wake_lock"]:
            self.confirmation = "activated"
        elif self.scheduled and visible:
            self.confirmation = self.confirmation or "scheduled_visible"
        elif self.last_focus is not None and self.cancel_timer is None and self.retried:
            self.confirmation = self.confirmation or "focused"
        if self.confirmation:
            self.cancel()

    def confirmed(self, now):
        # A foreground that lost focus before the timer fired is not a receipt.
        if self.last_focus is not None and 0 <= now - self.last_focus <= FOCUS_TTL:
            self.confirmation = self.confirmation or "focused"
        return bool(self.confirmation)

    def cancel(self):
        if self.cancel_timer:
            self.cancel_timer()
            self.cancel_timer = None

    def variables(self, url, retry):
        separator = "&" if "?" in url else "?"
        return {"kiosk_url": f"{url}{separator}kiosk_launch={self.launch_id}",
                "kiosk_launch_id": self.launch_id, "kiosk_retry": retry}

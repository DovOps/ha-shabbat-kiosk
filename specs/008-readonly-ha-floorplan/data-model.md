# Model

A floorplan blueprint stores dashboard, optional view path, one-based card number, optional mode class, hide-controls preference and optional view box. The viewer owns a temporary parsed drawing, compiled bindings, source identity and current frame. These are never persisted. Empty → loading → decoded, with unavailable and unsupported states clearing the image. Reloading a changed layout invalidates pending work.

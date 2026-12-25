"""Create the HACS integration ZIP and checksum from checked-in runtime files."""
from __future__ import annotations

import argparse
import hashlib
import json
from pathlib import Path
import re
import struct
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo

ROOT = Path(__file__).resolve().parents[1]
DOMAIN = "shabbat_kiosk"
COMPONENT = ROOT / "custom_components" / DOMAIN
ARCHIVE = f"{DOMAIN}.zip"
REQUIRED = {
    "__init__.py", "manifest.json", "config_flow.py", "configuration.py", "services.yaml", "strings.json",
    "ksym.py", "ksym_sensor.py", "echo.py", "backup.py", "layouts.py", "launch.py", "flow.py", "alert_controller.py", "alert_model.py", "provider.py", "sensor.py", "const.py",
    "www/shabbat-kiosk-card.js", "www/setup-panel.js", "www/dashboard-setup.mjs",
    "www/floorplan-rules.mjs", "www/floorplan.mjs", "www/kiosk-core.mjs", "www/localization.mjs", "www/content-widgets.mjs",
    "www/shabbat-kiosk-admin.js", "www/shabbat-kiosk-manager.js",
    "brand/icon.png", "brand/icon@2x.png", "LICENSE", "NOTICE",
    *(f"translations/{lang}.json" for lang in ("en", "he", "fr", "es", "ru", "ar")),
}
ALLOWED = {".py", ".json", ".yaml", ".js", ".mjs", ".css", ".png", ".md"}


def metadata(version_tag=None):
    manifest = json.loads((COMPONENT / "manifest.json").read_text())
    hacs = json.loads((ROOT / "hacs.json").read_text())
    required = {"domain", "name", "version", "documentation", "issue_tracker", "codeowners"}
    if not required <= manifest.keys() or manifest["domain"] != DOMAIN:
        raise ValueError("Invalid integration manifest")
    version = manifest["version"]
    if not re.fullmatch(r"\d+\.\d+\.\d+(?:-(?:dev|alpha|beta|rc)\.\d+)?", version):
        raise ValueError("Invalid release version")
    if version_tag and version_tag.removeprefix("v") != version:
        raise ValueError(f"Release tag {version_tag} does not match manifest {version}")
    if len([item for item in COMPONENT.parent.iterdir() if item.is_dir() and not item.name.startswith(".")]) != 1:
        raise ValueError("HACS requires exactly one integration")
    if not hacs.get("zip_release") or hacs.get("filename") != ARCHIVE or not hacs.get("homeassistant"):
        raise ValueError("HACS ZIP metadata does not match release artifact")
    for filename, dimension in (("icon.png", 256), ("icon@2x.png", 512)):
        raw = (COMPONENT / "brand" / filename).read_bytes()
        if raw[:8] != b"\x89PNG\r\n\x1a\n" or struct.unpack("!II", raw[16:24]) != (dimension, dimension):
            raise ValueError(f"Invalid brand asset {filename}")
    return version


def release_files():
    files = {}
    for path in sorted(COMPONENT.rglob("*")):
        relative = path.relative_to(COMPONENT)
        if any(part.startswith(".") or part == "__pycache__" for part in relative.parts):
            continue
        if path.is_symlink():
            raise ValueError(f"Archive may not contain symlinks: {relative}")
        if path.is_file():
            if path.suffix not in ALLOWED and path.name not in {"LICENSE", "NOTICE"}:
                raise ValueError(f"Unexpected integration file: {relative}")
            files[relative.as_posix()] = path
    if missing := REQUIRED - files.keys():
        raise ValueError(f"Required files missing: {sorted(missing)}")
    return files


def package(output, version_tag=None):
    version = metadata(version_tag)
    files = release_files()
    output.mkdir(parents=True, exist_ok=True)
    archive = output / ARCHIVE
    with ZipFile(archive, "w", compression=ZIP_DEFLATED, compresslevel=9) as zipped:
        for name, path in files.items():
            entry = ZipInfo(name, (2020, 1, 1, 0, 0, 0))
            entry.compress_type = ZIP_DEFLATED
            entry.external_attr = 0o100644 << 16
            zipped.writestr(entry, path.read_bytes(), compress_type=ZIP_DEFLATED, compresslevel=9)
    digest = hashlib.sha256(archive.read_bytes()).hexdigest()
    (output / f"{ARCHIVE}.sha256").write_text(f"{digest}  {ARCHIVE}\n")
    print(f"Packaged {DOMAIN} {version}: {len(files)} files, SHA-256 {digest}")
    return archive


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--output", type=Path, default=ROOT / "dist")
    parser.add_argument("--tag")
    args = parser.parse_args()
    package(args.output, args.tag)

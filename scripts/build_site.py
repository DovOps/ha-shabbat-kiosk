"""Assemble the static GitHub Pages project site with the fictional demo."""
from __future__ import annotations
import argparse
import json
from pathlib import Path
import shutil

ROOT=Path(__file__).resolve().parents[1]
COMPONENT=ROOT/"custom_components/shabbat_kiosk"


def build(output):
    marker=output/".kiosk-pages-build"
    if output.exists():
        if not marker.exists():
            raise ValueError("Refusing to replace a directory without the kiosk site build marker")
        shutil.rmtree(output)
    shutil.copytree(ROOT/"site",output)
    marker.touch()
    version=json.loads((COMPONENT/"manifest.json").read_text())["version"]
    index=output/"index.html"
    index.write_text(index.read_text().replace("__VERSION__",version))
    assets=output/"assets"
    shutil.copy2(COMPONENT/"brand/icon.png",assets/"icon.png")
    shutil.copy2(ROOT/"examples/fixture-floorplan.png",assets/"fixture-floorplan.png")
    modules=output/"custom_components/shabbat_kiosk/www"
    modules.mkdir(parents=True)
    for path in (COMPONENT/"www").iterdir():
        if path.suffix in {".js",".mjs"}:
            shutil.copy2(path,modules/path.name)
    (output/".nojekyll").touch()
    print(f"Built GitHub Pages site for {version}: {output}")


if __name__=="__main__":
    parser=argparse.ArgumentParser()
    parser.add_argument("--output",type=Path,default=ROOT/"dist/site")
    args=parser.parse_args()
    # Build into a dedicated output directory only.
    if args.output.resolve()==ROOT or ROOT/"site"==args.output.resolve():
        raise SystemExit("Choose a separate site build output directory")
    build(args.output)

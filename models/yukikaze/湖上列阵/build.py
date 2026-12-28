# SPDX-License-Identifier: MIT
"""Create the lake formation manifest and optional self-contained map viewer."""

import argparse
import base64
import gzip
import hashlib
import html as markup
import json
import subprocess
from pathlib import Path

from campus import Terrain
from hull import bounds
from layout import GAP, MARGIN, plan_lakes

HERE = Path(__file__).resolve().parent


def embedded(buf):
    return base64.b64encode(gzip.compress(buf, compresslevel=4, mtime=0)).decode(
        "ascii"
    )


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--engine", type=Path, default=HERE.parents[2] / "engine")
    parser.add_argument("--ship", type=Path, default=HERE.parent / "雪风号.glb")
    parser.add_argument("--out", type=Path, default=HERE / "build")
    parser.add_argument("--count", type=int, choices=range(2, 7), default=4)
    parser.add_argument("--layout-only", action="store_true")
    args = parser.parse_args()
    terrain = Terrain(args.engine)
    raw = (args.engine / "content/campus/hydrology.json").read_bytes()
    ship = args.ship.read_bytes()
    model = bounds(ship)
    lakes = list(plan_lakes(json.loads(raw), terrain, model, args.count))
    report = {
        "waterSHA256": hashlib.sha256(raw).hexdigest(),
        "surfaceSHA256": terrain.atlas["contact"]["sha256"],
        "geometrySHA256": terrain.atlas["geometry"]["sha256"],
        "shipSHA256": hashlib.sha256(ship).hexdigest(),
        "modelXZ": model,
        "maxCount": args.count,
        "minShore": MARGIN,
        "minGap": GAP,
        "lakes": lakes,
    }
    args.out.mkdir(parents=True, exist_ok=True)
    encoded = json.dumps(report, ensure_ascii=False, separators=(",", ":"))
    (args.out / "fleet.json").write_text(encoded + "\n", encoding="utf-8")
    for lake in lakes:
        values = [
            f"{len(row['centers'])} x {row['scale']:.0%}" if row else "0"
            for row in (lake["fit"], lake["actual"])
        ]
        print(lake["key"], *values, flush=True)
    if args.layout_only:
        return
    shape, scenery = terrain.scenery(lakes)
    print(shape, flush=True)
    assets = {
        "ship": embedded(ship),
        "site": embedded(scenery),
        "plate": embedded(terrain.plate()),
        "shape": shape,
        "report": report,
    }
    script = subprocess.check_output(
        [
            "node",
            "-e",
            (
                "process.stdout.write(require('esbuild').buildSync({"
                "entryPoints:['viewer.mjs'],bundle:true,minify:true,write:false,"
                "legalComments:'inline',target:'es2022'}).outputFiles[0].text)"
            ),
        ],
        cwd=HERE,
    ).decode("utf-8")
    credits = [
        args.engine / "content/campus/CREDITS.md",
        args.engine / "content/campus/LICENSE",
        args.engine / "LICENSE-MIT",
        HERE.parent / "node_modules/three/LICENSE",
    ]
    license_text = "\n\n".join(
        markup.escape(f.read_text(encoding="utf-8")) for f in credits
    )
    html = (HERE / "index.html").read_text(encoding="utf-8")
    html = html.replace("<!--license-->", license_text).replace("/*bundle*/", script)
    payload = json.dumps(assets, ensure_ascii=False, separators=(",", ":")).replace(
        "<", "\\u003c"
    )
    html = html.replace("<!--assets-->", payload)
    (args.out / "雪风号湖上列阵.html").write_text(html, encoding="utf-8")


if __name__ == "__main__":
    main()

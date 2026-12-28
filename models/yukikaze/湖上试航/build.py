# SPDX-License-Identifier: MIT
"""Prepare the Hongze Lake course and compact, offline campus scenery."""

import argparse
import gzip
import hashlib
import json
from pathlib import Path

from campus import Terrain
from hull import bounds
from layout import navigation_area, route, water_surface

HERE = Path(__file__).resolve().parent


def write_json(path, value):
    text = json.dumps(value, ensure_ascii=False, allow_nan=False, separators=(",", ":"))
    path.write_text(text + "\n", encoding="utf-8")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--engine", type=Path, default=HERE.parents[2] / "engine")
    parser.add_argument("--ship", type=Path, default=HERE.parent / "雪风号.glb")
    parser.add_argument("--out", type=Path, default=HERE / "build")
    args = parser.parse_args()
    ship = args.ship.read_bytes()
    model = bounds(ship)
    terrain = Terrain(args.engine)
    raw = (args.engine / "content/campus/hydrology.json").read_bytes()
    lake, level, faces = water_surface(json.loads(raw))
    area = navigation_area(lake, level, terrain)
    report = route(lake, level, faces, area, model)
    report.update(
        {
            "waterSHA256": hashlib.sha256(raw).hexdigest(),
            "surfaceSHA256": terrain.atlas["contact"]["sha256"],
            "geometrySHA256": terrain.atlas["geometry"]["sha256"],
            "shipSHA256": hashlib.sha256(ship).hexdigest(),
        }
    )
    shape, scenery = terrain.scenery(lake, level)
    plate = terrain.plate()
    args.out.mkdir(parents=True, exist_ok=True)
    write_json(args.out / "lake.json", report)
    write_json(args.out / "shape.json", shape)
    for name, data in (("scenery", scenery), ("plate", plate)):
        compressed = gzip.compress(data, compresslevel=4, mtime=0)
        (args.out / f"{name}.bin.gz").write_bytes(compressed)
    sources = [
        args.engine / "content/campus/CREDITS.md",
        args.engine / "content/campus/LICENSE",
        args.engine / "LICENSE-MIT",
    ]
    credits = "\n\n".join(path.read_text(encoding="utf-8") for path in sources)
    (args.out / "CREDITS.txt").write_text(credits, encoding="utf-8")
    print(report["id"], report["start"], report["straightRun"], "m", shape)


if __name__ == "__main__":
    main()

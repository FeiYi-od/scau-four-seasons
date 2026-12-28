# SPDX-License-Identifier: MIT
"""Verify the complete surveyed course independently of the browser controls."""

import argparse
import gzip
import hashlib
import json
import math
from pathlib import Path

import numpy as np
import shapely as sh

from campus import Terrain
from hull import bounds
from layout import MARGIN, RUN, WATER_ID, water_surface

HERE = Path(__file__).resolve().parent


def check_course(report, lake, terrain, level):
    regions = []
    for outer, *holes in report["area"]:
        for ring in (outer, *holes):
            assert len(ring) >= 4 and ring[0] == ring[-1]
        regions.append(sh.Polygon(outer, holes))
    area = sh.MultiPolygon(regions)
    assert area.is_valid and not area.is_empty
    assert lake.contains(area) and lake.boundary.distance(area) >= MARGIN
    ground = terrain.obstacles(lake, level)
    if not ground.is_empty:
        assert area.distance(ground) >= MARGIN
    # Check the original projections including line- and point-like walls.
    overhead = np.concatenate(list(terrain.overhangs(lake, level)))
    if len(overhead):
        assert sh.distance(area, overhead).min() >= MARGIN

    start, end = report["start"], report["end"]
    length, beam = report["modelXZ"]
    assert 118.5 <= length < 119 and 10.8 < beam < 12
    assert report["straightRun"] == RUN and report["minShore"] == MARGIN
    assert end["yaw"] == start["yaw"]
    c, s = math.cos(start["yaw"]), math.sin(start["yaw"])
    forward = np.array([-c, s])
    across = np.array([s, c])
    first = np.array([start["x"], start["z"]])
    last = np.array([end["x"], end["z"]])
    assert np.allclose(last, first + forward * RUN, rtol=0, atol=1e-8)
    offsets = np.array(
        [
            forward * u * length / 2 + across * v * beam / 2
            for u, v in ((1, 1), (1, -1), (-1, -1), (-1, 1))
        ]
    )
    # For straight translation of a convex hull, the convex hull of both end
    # footprints covers every intermediate position, even between time steps.
    swept = sh.MultiPoint(np.vstack((first + offsets, last + offsets))).convex_hull
    assert area.contains_properly(swept)
    shore = swept.distance(lake.boundary)
    assert math.isclose(shore, report["straightShore"], abs_tol=1e-6)
    assert area.boundary.distance(swept) > 1.0
    reverse = sh.MultiPoint(
        np.vstack((first + offsets, first - 3 * forward + offsets))
    ).convex_hull
    assert area.contains_properly(reverse)
    print(
        f"{RUN:g} m forward and 3 m reverse checked. Forward minimum gaps: "
        f"shore {shore:.3f} m, allowed boundary {area.boundary.distance(swept):.3f} m."
    )


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--engine", type=Path, default=HERE.parents[2] / "engine")
    parser.add_argument("--ship", type=Path, default=HERE.parent / "雪风号.glb")
    parser.add_argument("--out", type=Path, default=HERE / "build")
    args = parser.parse_args()
    survey = json.loads((args.out / "lake.json").read_bytes())
    terrain = Terrain(args.engine)
    ship = args.ship.read_bytes()
    water = (args.engine / "content/campus/hydrology.json").read_bytes()
    assert hashlib.sha256(ship).hexdigest() == survey["shipSHA256"]
    assert hashlib.sha256(water).hexdigest() == survey["waterSHA256"]
    assert terrain.atlas["contact"]["sha256"] == survey["surfaceSHA256"]
    assert terrain.atlas["geometry"]["sha256"] == survey["geometrySHA256"]
    assert np.allclose(bounds(ship), survey["modelXZ"], atol=1e-6, rtol=0)
    lake, level, faces = water_surface(json.loads(water))
    assert survey["id"] == WATER_ID and survey["key"] == "hongze"
    assert survey["level"] == level and np.array_equal(survey["faces"], faces)
    check_course(survey, lake, terrain, level)
    expected, data = terrain.scenery(lake, level)
    assert json.loads((args.out / "shape.json").read_bytes()) == expected
    assert gzip.decompress((args.out / "scenery.bin.gz").read_bytes()) == data
    assert gzip.decompress((args.out / "plate.bin.gz").read_bytes()) == terrain.plate()
    credits = (args.out / "CREDITS.txt").read_text(encoding="utf-8")
    for path in ("content/campus/CREDITS.md", "content/campus/LICENSE", "LICENSE-MIT"):
        assert (args.engine / path).read_text(encoding="utf-8") in credits
    print(
        "Verified mosaic GLB, Hongze Lake water surface, mesh, plate, trees and credits."
    )


if __name__ == "__main__":
    main()

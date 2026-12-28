# SPDX-License-Identifier: MIT
"""Independently verify the exported rows and check above-water atlas geometry."""

import argparse
import hashlib
import itertools
import json
import math
from pathlib import Path

import numpy as np
import shapely as sh

from campus import Terrain
from hull import bounds
from layout import LAKES, faces_at

HERE = Path(__file__).resolve().parent


def validate_rows(report, terrain, water):
    records = []
    model = np.asarray(report["modelXZ"])
    assert [lake["key"] for lake in report["lakes"]] == [spec[0] for spec in LAKES]
    for lake in report["lakes"]:
        body = next(body for body in water if body["id"] == lake["id"])
        faces = faces_at(body, lake["level"])
        assert np.allclose(faces, lake["faces"], atol=1e-5, rtol=0)
        outline = sh.union_all(sh.polygons(faces[:, :, [0, 2]]))
        free = outline.difference(terrain.obstacles(outline, lake["level"]))
        for mode in ("fit", "actual"):
            row = lake[mode]
            if row is None:
                continue
            assert 0 < len(row["centers"]) <= report["maxCount"]
            assert 0 < row["scale"] <= 1
            if mode == "actual":
                assert row["scale"] == 1
            # Three.js positive Y rotations carry local +X toward world -Z.
            c, s = math.cos(row["yaw"]), math.sin(row["yaw"])
            along = np.array([c, -s])
            across = np.array([s, c])
            length, width = model * row["scale"]
            centers = np.asarray(row["centers"])
            assert np.ptp(centers @ along) < 1e-6
            assert np.allclose(np.diff(centers @ across), width + report["minGap"])
            corners = [
                (u * length * along + v * width * across) / 2
                for u, v in [(-1, -1), (-1, 1), (1, 1), (1, -1)]
            ]
            hulls = [sh.Polygon(pt + corners) for pt in centers]
            for hull in hulls:
                assert free.contains(hull)
                assert free.boundary.distance(hull) >= report["minShore"]
            for first, second in itertools.combinations(hulls, 2):
                assert first.distance(second) >= report["minGap"] - 1e-6
            formation = sh.union_all(hulls)
            assert math.isclose(
                outline.boundary.distance(formation), row["shore"], abs_tol=1e-5
            )
            records.append((lake["key"], mode, lake["level"], formation))
    assert records
    return records


def check_scene(terrain, records):
    # Inspect original pages, including fine geometry and all material types.
    sites = [shape.centroid.coords[0] for _, _, _, shape in records]
    boxes = [np.array(shape.bounds) + [-10, -10, 10, 10] for _, _, _, shape in records]
    nearest = np.full(len(records), 10.0)
    for _, vertices, _ in terrain.fragments(sites, max_level=2, all_materials=True):
        low, high = vertices.min(1), vertices.max(1)
        lo, hi = low.min(0), high.max(0)
        for i, (_, _, level, formation) in enumerate(records):
            x0, z0, x1, z1 = boxes[i]
            if (
                hi[0] < x0
                or lo[0] > x1
                or hi[2] < z0
                or lo[2] > z1
                or hi[1] < level + 0.17
            ):
                continue
            region = (
                (low[:, 0] <= x1)
                & (high[:, 0] >= x0)
                & (low[:, 2] <= z1)
                & (high[:, 2] >= z0)
                & (high[:, 1] > level + 0.17)
            )
            if not np.any(region):
                continue
            # A vertical wall can have a zero-area XZ projection.
            shapes = sh.convex_hull(sh.polygons(vertices[region, :, 0::2]))
            nearest[i] = min(nearest[i], sh.distance(formation, shapes).min())
    for (key, mode, _, _), distance in zip(records, nearest):
        print(f"{key:10} {mode:6} scene gap {distance:.3f} m (search radius 10 m)")
        assert distance > 0, (key, mode, "campus overlap")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--engine", type=Path, default=HERE.parents[2] / "engine")
    parser.add_argument("--ship", type=Path, default=HERE.parent / "雪风号.glb")
    parser.add_argument("--out", type=Path, default=HERE / "build")
    args = parser.parse_args()
    survey = json.loads((args.out / "fleet.json").read_bytes())
    terrain = Terrain(args.engine)
    ship = args.ship.read_bytes()
    water = (args.engine / "content/campus/hydrology.json").read_bytes()
    assert hashlib.sha256(ship).hexdigest() == survey["shipSHA256"]
    assert hashlib.sha256(water).hexdigest() == survey["waterSHA256"]
    assert terrain.atlas["contact"]["sha256"] == survey["surfaceSHA256"]
    assert terrain.atlas["geometry"]["sha256"] == survey["geometrySHA256"]
    assert np.allclose(bounds(ship), survey["modelXZ"])
    rows = validate_rows(survey, terrain, json.loads(water))
    check_scene(terrain, rows)
    print(f"{len(rows)} occupied rows checked")


if __name__ == "__main__":
    main()

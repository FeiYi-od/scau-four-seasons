# SPDX-License-Identifier: MIT
"""Fit a static broadside row to the level parts of the Wushan lake survey."""

import itertools
import math

import numpy as np
import shapely as sh

# The two water levels of m304.p276 are separated by a sloping stream.
# Labels follow terrain743/lakebed.py. The Poyang labels are provisional.
LAKES = (
    ("hongze", "洪泽湖", "m736.p206", -10.03),
    ("ningyin", "宁荫湖", "m481.m287", -3.83),
    ("zhaoyang", "昭阳湖", "p153.m330", -11.4),
    ("xihu", "西湖", "m1190.m349", -6.33),
    ("west", "鄱阳湖西片", "m453.p448", -11.83),
    ("north", "竹园宾馆北侧", "m304.p276", -8.63),
    ("marsh", "鄱阳湖湿地", "m304.p276", -11.83),
)
MARGIN = 3.0
GAP = 5.0


def faces_at(body, level):
    """Apply the engine/src/content/water.ts entity transform before filtering."""
    yaw = body.get("yaw", 0.0)
    c, s = math.cos(yaw), math.sin(yaw)
    faces = np.asarray(body["water"]["faces"]) @ [[c, 0, -s], [0, 1, 0], [s, 0, c]]
    faces += body["p"]
    selected = faces[np.max(abs(faces[:, :, 1] - level), axis=1) <= 0.005]
    if not len(selected):
        raise ValueError(f"{body['id']} has no level section at {level} m")
    return selected


def rectangle(length, width):
    return np.array([[-1, -1], [1, -1], [1, 1], [-1, 1]]) * (length / 2, width / 2)


def search_space(available):
    # Search east/south coordinates with angles increasing clockwise.
    # Full-polygon containment below rejects intrusions between the corners,
    # including islands, bridge decks and slivers on concave shores.
    x0, z0, x1, z1 = available.bounds
    x, z = np.mgrid[x0:x1:2.5, z0:z1:2.5]
    inside = sh.contains_xy(available, x, z)
    x, z = x[inside], z[inside]
    angles = np.radians(np.arange(0, 180, 3))
    a = np.repeat(angles, len(x))
    return np.tile(x, len(angles)), np.tile(z, len(angles)), a, np.cos(a), np.sin(a)


def find_pose(water, poses, corners):
    x, z, a, c, s = poses
    for u, v in corners:
        keep = sh.contains_xy(water, x + c * u - s * v, z + s * u + c * v)
        x, z, a, c, s = (arr[keep] for arr in (x, z, a, c, s))
        if not len(a):
            return None
    u, v = corners.T
    xx = x[:, None] + np.outer(c, u) - np.outer(s, v)
    zz = z[:, None] + np.outer(s, u) + np.outer(c, v)
    shapes = sh.polygons(np.stack((xx, zz), axis=-1))
    ids = np.flatnonzero(sh.contains_properly(water, shapes))
    if not len(ids):
        return None
    best = ids[sh.distance(water.boundary, shapes[ids]).argmax()]
    return x[best], z[best], a[best]


def plan_row(lake, accessible, model, count, actual):
    length, width = model
    area = accessible.buffer(-MARGIN, quad_segs=16)
    if area.is_empty:
        return None
    sh.prepare(area)
    poses = search_space(area)
    scales = [1.0] if actual else [s / 100 for s in range(100, 29, -5)]
    for n, scale in itertools.product(range(count, 0, -1), scales):
        step = width * scale + GAP
        envelope = rectangle(length * scale, width * scale + (n - 1) * step)
        if sh.Polygon(envelope).area > area.area:
            continue
        result = find_pose(area, poses, envelope)
        if result is None:
            continue
        x, z, a = result
        c, s = math.cos(a), math.sin(a)
        rot = np.array([[c, s], [-s, c]])
        centers = (
            np.array([x, z]) + np.outer(np.arange(n) - (n - 1) / 2, [-s, c]) * step
        )
        shape = rectangle(length * scale, width * scale) @ rot
        boxes = [sh.Polygon(shape + center) for center in centers]
        shore = min(lake.boundary.distance(box) for box in boxes)
        safe = min(accessible.boundary.distance(box) for box in boxes)
        # A rounded negative buffer near a concave vertex can be slightly
        # optimistic. Check the actual polygons against the initial boundary.
        if safe < MARGIN or not all(accessible.contains(b) for b in boxes):
            continue
        gap = min(
            (a.distance(b) for a, b in itertools.combinations(boxes, 2)), default=None
        )
        if gap is not None and gap < GAP - 1e-7:
            raise ValueError("Overlapping fleet")
        return {
            "centers": centers.tolist(),
            "yaw": -a,
            "scale": scale,
            "shore": shore,
            "clearance": safe,
            "gap": gap,
        }
    return None


def plan_lakes(bodies, terrain, model, count):
    by_id = {b["id"]: b for b in bodies}
    sections = []
    for key, name, suffix, level in LAKES:
        body = by_id["campus.water." + suffix]
        triangles = faces_at(body, level)
        lake = sh.union_all(sh.polygons(triangles[:, :, [0, 2]]))
        if not lake.is_valid or lake.is_empty:
            raise ValueError(f"Invalid water geometry for {name}")
        sections.append((key, name, body, level, triangles, lake))
    structures = terrain.above_water([(item[-1], item[3]) for item in sections])
    for (key, name, body, level, triangles, lake), spans in zip(sections, structures):
        accessible = lake.difference(terrain.obstacles(lake, level).union(spans))
        fit = plan_row(lake, accessible, model, count, False)
        actual = plan_row(lake, accessible, model, count, True)
        yield {
            "key": key,
            "name": name,
            "id": body["id"],
            "level": level,
            "faces": np.round(triangles, 5).tolist(),
            "fit": fit,
            "actual": actual,
        }

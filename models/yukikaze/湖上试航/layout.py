# SPDX-License-Identifier: MIT
"""A full-size Yukikaze and a checked straight run on Hongze Lake."""

import math

import numpy as np
import shapely as sh

WATER_ID = "campus.water.m736.p206"
MARGIN = 3.0
# Fixed course, chosen on the surveyed shore with room for steering at spawn.
MIDPOINT = (-724.0, 218.7)
YAW = math.radians(-16.4)
RUN = 55.0


def water_surface(bodies):
    """Reproduce engine/src/content/water.ts in the campus X/Y/Z coordinates."""
    body = next(b for b in bodies if b["id"] == WATER_ID)
    yaw = body.get("yaw", 0.0)
    c, s = math.cos(yaw), math.sin(yaw)
    faces = np.asarray(body["water"]["faces"]) @ [[c, 0, -s], [0, 1, 0], [s, 0, c]]
    faces += body["p"]
    level = body["p"][1]
    if np.max(abs(faces[:, :, 1] - level)) > 0.005:
        raise ValueError("Recheck the water level on the new Hongze Lake surface")
    lake = sh.union_all(sh.polygons(faces[:, :, [0, 2]]))
    if not lake.is_valid or lake.is_empty:
        raise ValueError("Invalid Hongze Lake geometry")
    return lake, level, faces


def navigation_area(lake, level, terrain):
    """Return water available to all points of the hull, not just its origin."""
    obstacles = terrain.obstacles(lake, level)
    # Inflate vertical projections slightly before subtracting them, otherwise
    # a zero-width wall does not cut a hole out of a polygon.
    debris = [
        sh.buffer(part, 0.02, quad_segs=2) for part in terrain.overhangs(lake, level)
    ]
    if debris:
        obstacles = obstacles.union(sh.union_all(np.concatenate(debris)))
    free = lake.difference(obstacles)
    # Leave a small reserve for polygonal arcs and simplification. Verify the
    # exact distance after both operations, before exporting any coordinates.
    area = free.buffer(-MARGIN - 0.04, quad_segs=20).simplify(0.018)
    if (
        area.is_empty
        or not free.contains(area)
        or area.distance(free.boundary) < MARGIN
    ):
        raise ValueError("Insufficient clearance from the surveyed shore or structures")
    return area


def position(offset):
    # The bow is local -X. In Three.js a positive yaw carries it toward +Z.
    return {
        "x": MIDPOINT[0] - offset * math.cos(YAW),
        "z": MIDPOINT[1] + offset * math.sin(YAW),
        "yaw": YAW,
    }


def route(lake, level, faces, area, model):
    # Translating along the bow produces one rectangle for the entire run.
    u, v = math.cos(YAW), math.sin(YAW)
    corners = np.array([[-1, -1], [1, -1], [1, 1], [-1, 1]])
    local = corners * [(model[0] + RUN) / 2, model[1] / 2]
    swept = sh.Polygon(local @ [[u, -v], [v, u]] + MIDPOINT)
    if not area.contains_properly(swept):
        raise ValueError("The full-size course no longer fits this campus revision")
    rings = [
        [list(ring.coords) for ring in (p.exterior, *p.interiors)]
        for p in sh.get_parts(area)
    ]
    return {
        "key": "hongze",
        "name": "洪泽湖",
        "id": WATER_ID,
        "level": level,
        "modelXZ": model,
        "start": position(-RUN / 2),
        "end": position(RUN / 2),
        "straightRun": RUN,
        "minShore": MARGIN,
        "straightShore": swept.distance(lake.boundary),
        "faces": faces.tolist(),
        "area": rings,
    }

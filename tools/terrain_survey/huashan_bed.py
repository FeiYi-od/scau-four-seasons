# SPDX-License-Identifier: GPL-3.0-only
"""Huashan 1, west junction: close the asphalt bed between two GLB edges.

The draped WSP is 92 mm below the survey. The new road top is 66 mm
above it. Merely filling the plan triangle still leaves daylight under
the road in a pedestrian view. Return the asphalt up to the two lips.
No change to either road, the adjoining flagstones or their contacts.
"""

from pathlib import Path

import numpy as np
import shapely as sh
from admin_bed import append_panels
from claims import reservations
from entrance_bake import Passage
from game_relief import ENGINE
from grade_surface import Grade
from shore_road import road_primitive
from street_clearance import graded
from survey import read

PARENT = ("75f85181cf224a61", 9, 10212, 369)
INDEX = ENGINE / "src/content/huashanBed.json"
PART = "hsporch-road_mesh-0"


def crossing(a, b, c, d):
    u, v = np.linalg.solve(np.array([b - a, c - d])[:, ::2].T, (c - a)[::2])
    if not (0 < u < 1 and 0 < v < 1):
        raise ValueError("changed Huashan junction")
    return a + (b - a) * u


def close(bed, road, flags):
    # Source face order of huashan-porch.road-mesh, in millimetres.
    # The stops are the two kerbs of this T junction. The GLB supplies no sidewall between them.
    a, b, _ = bed
    _, knot, edge = road[15196]
    _, north, same = road[15184]
    stop, across, _ = road[17853]
    _, kerb, _ = road[15401]
    join = crossing(knot, north, stop, across)
    if not np.array_equal(knot, same) or abs(join[1] - crossing(stop, across, knot, north)[1]) > .01:
        raise ValueError("unmatched Huashan courses")
    lip = np.array([crossing(edge, knot, a, b), knot, join, crossing(stop, across, a, b)])
    opening = sh.Polygon(lip[:, ::2])
    if not 46113 < opening.area < 46116:
        raise ValueError("changed Huashan opening")

    # Snap inward below the grey surface, including its acute corner.
    # Keep the original parent intact: gcd(900,40,3000)=20 intervals
    # with integral XYZ on its long edge. Use the two bracketing knots.
    segments = np.gcd.reduce(np.abs(b - a).astype(int))
    t = (lip[[0, -1], 2] - a[2]) * segments / (b[2] - a[2])
    bank = a + np.outer([np.floor(t[0]), np.ceil(t[-1])], (b - a) // segments)
    tip = np.rint(lip + [1, 0, -1])
    tip[2, 0] += 1
    ring = np.vstack((bank[0], tip, bank[1]))
    bed_plane = np.linalg.solve(np.c_[bed[:, ::2], np.ones(3)], bed[:, 1])

    def level(p):
        return np.rint(p[:, ::2] @ bed_plane[:2] + bed_plane[2])

    ring[:, 1] = level(ring)
    fill = ring[[[0, 1, 5], [1, 4, 5], [1, 2, 4], [2, 3, 4]]]
    skin = sh.union_all(sh.polygons(fill[:, :, ::2]))
    area = np.cross(fill[:, 1] - fill[:, 0], fill[:, 2] - fill[:, 0])[:, 1]
    if (not np.array_equal(ring[[0, -1]], bank) or np.any(area <= 0)
            or skin.area != area.sum() / 2 or not skin.covers(opening)
            or skin.area - opening.area >= 500 or (skin & sh.Polygon(bed[:, ::2])).area):
        raise ValueError("folded Huashan asphalt")

    # At the original kerb stop use the asphalt height, not the raised
    # stone cap. The two returns straddle the old pavement at each end.
    end = kerb.copy()
    end[1] = edge[1] + (edge[1]-knot[1]) * (kerb[2]-edge[2]) / (edge[2]-knot[2])
    # Both kerbs have original 870 mm cheeks. Between them the cross
    # road contributes five top sections and no return. End on the
    # last section exactly where the other kerb starts, not on its cap.
    span = road[17853:17918:16]
    last = road[18221, 0].copy()
    lo, hi = span[-1, [0, 2]]
    cut = lo + (hi - lo) * ((last[2]-lo[2]) / (hi[2]-lo[2]))
    if (not np.array_equal(span[:-1, 2], span[1:, 0])
            or abs(cut[0] - last[0]) > .1 or not 38 < last[1] - cut[1] < 44):
        raise ValueError("changed Huashan kerb")
    return_edge = np.vstack((span[:, 0], cut))
    top = np.rint(np.vstack((end, tip, return_edge)))
    # Enter the upper GLB by a WSP unit and round down. Rounding up
    # exposed the side above the deck when seen from a near-vertical eye.
    top[5:-1, 0] += 1
    top[:, 1] = np.floor(np.r_[end[1], lip[:, 1], return_edge[:, 1]])
    floor = top.copy()
    floor[:, 1] = level(floor)
    floor[0, 1] -= 1
    for point, flag in zip(floor[5:], [flags[i] for i in (0, 1, 1, 1, 2, 2)], strict=True):
        if not sh.Polygon(flag[:, ::2]).contains(sh.Point(point[::2])):
            raise ValueError("changed flagstone beneath Huashan road edge")
        plane = np.linalg.solve(np.c_[flag[:, ::2], np.ones(3)], flag[:, 1])
        point[1] = np.floor(plane @ np.r_[point[::2], 1]) - 1
    walls = []
    for u, v, p, q in zip(floor, floor[1:], top, top[1:]):
        walls.extend(([u, p, v], [p, q, v]))
    return np.vstack((fill, walls)), opening.area


def panels(atlas, site, spec):
    i, k = site.face(PARENT)
    old, ink = site.sample(i, k)
    _, x, y, z, q, _, mask = site.frames[i]
    paint = np.memmap(site.capture / "corners.bin", dtype="u1", mode="r").reshape(-1, 12)[k].tolist()
    if (mask or q != .001 or ink != [121, 123, 119, 5] or paint != ink * 3
            or any(PARENT[0] in c["pages"] for c in reservations())):
        raise ValueError("changed or reserved Huashan bed")
    bed = np.reshape(old, (3, 3)) + np.array([x, y, z]) * 1000
    source = read(Path(__file__).with_name("paved_walks.json"))["sources"]["hsporch"]
    mesh = road_primitive(ENGINE, atlas, {**source, "part": PART})
    (changes,) = [r for r in spec["graded"] if r["part"] == PART]
    flags = []
    for n in (301, 252, 254):
        _, row = site.face([*PARENT[:3], n])
        block, ink = site.sample(i, row)
        if ink != [181, 173, 153, 0]:
            raise ValueError("changed Huashan flagstone")
        flags.append(np.reshape(block, (3, 3)) + np.array([x, y, z]) * 1000)
    patch, area = close(bed, graded(mesh, changes) * 1000, flags)
    frame = site.meta["frame"]
    grade = Grade(site.capture, frame, site.grid.reshape(frame["rows"], frame["cols"]))
    # The three corners have the exact 92 mm recess. Between corners
    # the survey uses a different diagonal from this asphalt triangle.
    base = bed / 1000
    if np.max(abs(grade(base) - base[:, 1] - .092)) > .0005:
        raise ValueError("changed Huashan walking support")
    local = site.local(i, patch / 1000).ravel().tolist()
    return {i: [(PARENT[3], paint, old, old + local)]}, area


def fit_bed(atlas, mesh, spec):
    site = Passage(mesh)
    rows, area = panels(atlas, site, spec)
    if append_panels(site, spec["fans"], rows) != read(INDEX):
        raise ValueError("unverified Huashan road bed")
    added = sum(len(r[3]) // 9 - 1 for group in rows.values() for r in group)
    return {"source": list(PARENT), "closedMM2": round(area), "added": added}

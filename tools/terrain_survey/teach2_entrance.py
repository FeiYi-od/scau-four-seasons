# SPDX-License-Identifier: GPL-3.0-only
"""Teach 2 entrance: one raised turf corner, one grass joint and two treads.

Re-read the assembled courses. Only the grass changes shape. The tread tops
and the support grid stay in place. All coordinates are half-mm world units
until converted to the original 1 mm fragment.
"""

from itertools import pairwise

import numpy as np
import shapely as sh

from profile_courses import check_sides
from rim_geometry import SCALE, Unbound, sample
from stair_banks import at_lip, curtain, faces, sections

PAGE, CHUNK = "b7ee4a7a8d1382cf", 11
SIGNATURE = "678fe018ceb0eb480220e9ba"
WINDOW = (-1162.1, -128.4, -1154.1, -124.9)
TIP = (432, 453, 454, 455, 456, 457)
RAISED = (711, 713, 743, 744, 767, 768, 769)
CHAIN = (679, 711, 743, 767, 807)
STONE = (182, 183)
GRASS = 0x99B76104


def scan(tape):
    """Take actual line intersections, including breaks between grid stations."""
    slots = [k for k, r in enumerate(tape.rows) if r[:2] == [PAGE, CHUNK]]
    if len(slots) != 1:
        raise Unbound("unavailable Teach 2 stair")
    k = slots[0]
    in_page = np.flatnonzero((tape.chunk == k) & (tape.normal[:, 1] > 0))
    index = {int(tape.order[i]): i for i in in_page}
    ids = {*TIP, *RAISED, *CHAIN, *STONE, 1715, 1716, 1728}
    if not ids.issubset(index):
        raise Unbound("missing Teach 2 parents")
    candidates = in_page[tape.colour[in_page] == GRASS]
    turf = sh.polygons(tape.p[candidates, :, ::2])
    under = {}
    for ordinal in STONE:
        edge = tape.p[index[ordinal], :2, ::2]
        cuts = sh.intersection(turf, sh.LineString(edge))
        under[ordinal] = tape.order[candidates[sh.length(cuts) > 0]].tolist()
        ids.update(under[ordinal])
    numbers = sorted(ids)
    owners = faces(tape, (PAGE, CHUNK, numbers, SIGNATURE))
    return dict(zip(numbers, owners, strict=True)), under, candidates


def join(p, level):
    """Adjust every copy, never one triangle of a fan on its own."""
    out = {}
    tip = p[432][2]
    for i in TIP:
        tri = p[i].copy()
        if not np.array_equal(tri[2], tip):
            raise Unbound("detached tread turf")
        tri[2, 1] = level
        out[i] = tri[None]
    # On the second joint the 1.09 m edge runs continuously to 1728.
    # Only two false peaks need to follow the original straight course.
    origin, end, start = p[1716]
    v = end - start
    knees = np.array([p[743][0], p[767][0]])
    fixes = []
    for q in knees:
        value = start[1] + (q[2] - start[2]) * v[1] / v[2]
        fixes.append(2 * round(value / 2))
    for i in RAISED:
        tri = p[i].copy()
        ids, k = np.nonzero((tri[:, None] == knees).all(2))
        if not len(ids):
            raise Unbound("detached lawn peak")
        tri[ids, 1] = np.asarray(fixes)[k]
        out[i] = tri[None]
    chain = [out[i][0] if i in out else p[i] for i in CHAIN]
    if (
        not np.array_equal(chain[0][0], start)
        or not all(np.array_equal(a[1], b[0]) for a, b in pairwise(chain))
        or not np.array_equal(p[1728][:2], [p[807][1], end])
    ):
        raise Unbound("disconnected turf chain")
    # Both old parents keep their exact footprint. A single split in 807
    # is shared with 1728. No T junction remains along this two metre edge.
    nodes = [tri[0] for tri in chain] + [end]
    out[1716] = np.array([[origin, b, a] for a, b in pairwise(nodes)])
    a, b, c = p[807]
    out[807] = np.array([[a, end, c], [end, b, c]])
    for i, pieces in out.items():
        before = sh.Polygon(p[i][:, ::2])
        after = sh.polygons(pieces[:, :, ::2])
        normal = np.cross(pieces[:, 1] - pieces[:, 0], pieces[:, 2] - pieces[:, 0])
        if (
            np.any(normal[:, 1] <= 0)
            or not before.equals(sh.union_all(after))
            or before.area != sh.area(after).sum()
        ):
            raise Unbound("changed Teach 2 plan")
    return out


def height(tri, xz):
    n = np.cross(tri[1] - tri[0], tri[2] - tri[0])
    return tri[0, 1] - (xz - tri[0, ::2]) @ n[::2] / n[1]


def clearance(stone, grass):
    """The maximum rise of two intersecting planes is at a clip vertex."""
    target = sh.Polygon(stone[:, ::2])
    outlines = sh.polygons(grass[:, :, ::2])
    selected = sh.intersects(outlines, target)
    peak = -np.inf
    for tri, contour in zip(grass[selected], outlines[selected], strict=True):
        overlap = target & contour
        if overlap.area:
            xz = sh.get_coordinates(overlap)
            peak = max(peak, float(np.max(height(tri, xz) - height(stone, xz))))
    return peak


def close(tape):
    ids, under, candidates = scan(tape)
    p = {i: tape.p[j] for i, j in ids.items()}
    k = tape.chunk[ids[182]]
    frame = tape.frames[k]
    origin = np.asarray(frame[1:4]) * SCALE
    step = round(frame[4] * SCALE)
    tip = p[432][2]
    grade = tape.check(tip[None])[0]
    if abs(tip[1] - grade - 339) > 0.01 or step != 2:
        raise Unbound("recheck Teach 2 grade")
    level = 2 * int(np.floor(grade / 2 + 0.5))
    out = join(p, level)
    for q in (tip, p[743][0], p[767][0]):
        active = set(tape.order[candidates[(tape.p[candidates] == q).all(2).any(1)]].tolist())
        if not active or not active.issubset(out):
            raise Unbound("unclaimed Teach 2 shared corner")
    for q in (out[743][0, 0], out[767][0, 0]):
        if abs(tape.check(q[None])[0] - q[1]) > 0.012 * SCALE:
            raise Unbound("detached Teach 2 grass")
    before = tape.p[candidates]
    after = np.vstack([out.get(int(tape.order[i]), tape.p[i : i + 1]) for i in candidates])
    if clearance(p[183], before) < 0.04 * SCALE or any(clearance(p[i], after) > -0.002 * SCALE for i in STONE):
        raise Unbound("unexpected Teach 2 penetration")
    window = sh.box(*(np.asarray(WINDOW) * SCALE))
    if len(tape.zones.query(window, predicate="intersects")):
        raise Unbound("reserved Teach 2 entrance")
    pending = []
    for nr in STONE:
        edge = p[nr][:2]
        tape.check(sample(edge))
        low = np.vstack([out[i] if i in out else p[i][None] for i in under[nr]])
        parts = sections(edge, low)
        if nr == 182:
            lip = p[1715][1:]
            t = at_lip(edge, lip, step)
            station = parts[0][0][0]
            if abs(station - t[0]) * np.linalg.norm((edge[1] - edge[0])[::2]) > 1:
                raise Unbound("changed turf junction")
            parts.insert(0, [(0, lip[1, 1]), (station, lip[0, 1])])
        wall = curtain(edge, parts, step)
        out[nr] = wall
        pending.append(((edge[:, ::2].ravel(), SIGNATURE), ids[nr], (wall - origin) // step, candidates))
    check_sides(tape, pending)
    for nr, tri in sorted(out.items()):
        local, rem = np.divmod(tri - origin, step)
        if ids[nr] in tape.patches.get(k, {}) or rem.any() or local.min() < -32768 or local.max() > 32767:
            raise Unbound("invalid Teach 2 command")
        tape.add(ids[nr], local)

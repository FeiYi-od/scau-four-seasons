# SPDX-License-Identifier: GPL-3.0-only
"""Restore signed open side profiles below native stair and path edges.

The neighbouring surfaces overlap in plan. Intersect every measured
underlying triangle with the vertical plane of the upper chord, right
through the junctions, rather than sampling just its two end heights.
Keep every top, collision and XZ footprint untouched.
"""

from hashlib import sha256

import numpy as np
import shapely as sh

from cut_returns import upright
from game_relief import packed
from profile_courses import check_sides
from rim_geometry import SCALE, Unbound, outside, sample, split


def sections(edge, triangles):
    """Return a single connected chain of plane cuts, in chord fractions."""
    a, b = edge
    v = b - a
    shape = sh.LineString(edge[:, ::2])
    parts = []
    for tri in triangles:
        n = np.cross(tri[1] - tri[0], tri[2] - tri[0])
        cut = shape.intersection(sh.Polygon(tri[:, ::2]))
        if n[1] <= 0 or cut.length < 1:
            raise Unbound("missing lower course")
        p = np.asarray(cut.coords)
        t = (p - a[::2]) @ v[::2] / (v[::2] @ v[::2])
        y = tri[0, 1] - (p - tri[0, ::2]) @ n[::2] / n[1]
        parts.append(sorted(zip(t, y, strict=True)))
    return sorted(parts)


def at_lip(edge, lip, unit):
    """A short, directed turf edge terminating at a crossing into a bank."""
    a, b = edge
    v = b - a
    t = (lip - a)[:, ::2] @ v[::2] / (v[::2] @ v[::2])
    gap = a[::2] + t[:, None] * v[::2] - lip[:, ::2]
    if (
        not 0 <= t[1] < t[0] <= 1
        or not (t[1] == 0 or t[0] == 1)
        or np.linalg.norm(gap, axis=1).max() > 1.2 * unit
    ):
        raise Unbound("disconnected native lip")
    return t


def section_points(parts):
    knots = [parts[0][0]]
    for start, stop in parts:
        t, y = knots[-1]
        if abs(start[0] - t) > 0.00001 or abs(start[1] - y) > 4:
            raise Unbound("disconnected or layered bank")
        knots[-1] = (t, min(start[1], y))
        knots.append(stop)
    return np.array(knots)


def bed_chain(stations, x, y, unit, spacing):
    """Fit a one-sided integer profile. Do not miss fractional valleys."""
    lo = np.floor(np.interp(stations, x, y) / unit + 1e-8).astype("i8") * unit
    # A triangle can turn inside one cell. Lower the nearer end enough
    # to enclose the knot. This is below the donor, inside the bank.
    for t, height in zip(x, y, strict=True):
        if t < stations[0]:
            continue
        extra = np.interp(t, stations, lo) - height
        if extra > 1e-6:
            k = round(t)
            lo[k - stations[0]] -= int(np.ceil(extra / (1 - abs(t - k)) / unit)) * unit
    # Simplify long linear runs only if they still contain every turn.
    keep = [0]
    while keep[-1] < len(lo) - 1:
        i = keep[-1]
        for j in range(len(lo) - 1, i, -1):
            axis = stations[i : j + 1]
            turn = x[(x > axis[0]) & (x < axis[-1])]
            pts = np.r_[axis, turn]
            diff = np.interp(pts, x, y) - np.interp(pts, stations[[i, j]], lo[[i, j]])
            if diff.min() >= -1e-6 and (diff.max() <= unit + 1e-6 or j == i + 1):
                keep.append(j)
                break
        else:
            raise Unbound("lost profile knot")
    sx = np.r_[stations, x[x >= stations[0]]]
    error = np.interp(sx, x, y) - np.interp(sx, stations[keep], lo[keep])
    if error.min() < -1e-6 or error.max() > spacing:
        raise Unbound(f"unbound bank deviation {error.min()}...{error.max()}")
    return stations[keep], lo[keep]


def curtain(edge, parts, unit, short=False):
    a, b = edge
    v = b - a
    n = np.gcd(*abs(v[::2] // unit))
    if not 1 <= n <= 512:
        raise Unbound("changed native station count")
    points = section_points(parts)
    t, y = points.T
    if not 0 <= t[0] < 1 or abs(t[-1] - 1) > 1e-8:
        raise Unbound("uncovered native end")
    h = a[1] + t * v[1]
    delta = h - y
    keep = np.flatnonzero(delta > 0)
    if not len(keep) or max(delta) > 0.27 * SCALE:
        raise Unbound("invalid stair profile")
    if not t[0] and delta.min() >= 0:
        # The tread is exposed throughout. A shared end may already
        # touch the grass. Do not duplicate that vertex in the ring.
        start = 0
        top = [[0, a[1]], [n, b[1]]]
    elif short:
        if t[0] or delta[0] >= 0 or delta[0] < -5 * unit:
            raise Unbound("changed starting junction")
        start = 0
        # The first turf tip is higher for less than two stations.
        # Enclose the exchange on the same vertical plane.
        top = [[0, int(y[0])], [2, int(np.ceil((a[1] + 2 * v[1] / n) / unit)) * unit], [n, b[1]]]
        if not 0 < n * t[1] * (-delta[0]) / (delta[1] - delta[0]) < 2:
            raise Unbound("moved junction")
    else:
        j = keep[0]
        if j == 0:
            raise Unbound("no lower crossing")
        root = t[j - 1] - delta[j - 1] * (t[j] - t[j - 1]) / (delta[j] - delta[j - 1])
        # Start at the last station on the exact 3D line before the
        # grass climbs above the treads. No end wall across the steps.
        stride = n // np.gcd(n, v[1] // unit)
        start = int(np.floor(root * n / stride)) * stride
        if start < t[0] * n:
            raise Unbound("uncovered start")
        top = [[start, a[1] + start * v[1] // n], [n, b[1]]]
    grid = np.arange(start, n + 1)
    # Include each change of height order, not just triangle endpoints.
    j = np.flatnonzero(delta[:-1] * delta[1:] < 0)
    roots = t[j] - delta[j] * (t[j + 1] - t[j]) / (delta[j + 1] - delta[j])
    turns = np.sort(np.r_[t, roots])
    lower = np.minimum(a[1] + turns * v[1], np.interp(turns, t, y))
    x, lo = bed_chain(grid, turns * n, lower, unit, np.linalg.norm(v[::2]) / n)
    ring = np.vstack([top, np.c_[x, lo][::-1]])
    if np.array_equal(ring[0], ring[-1]):
        ring = ring[:-1]
    # A profile projection is exactly upright. Reconstruct XYZ using
    # integral lattice stations, with one unsplit top chord.
    pieces = split(ring, np.zeros(len(ring), dtype="i8")).astype("i8")
    panels = np.tile(a, (*pieces.shape[:2], 1))
    panels[:, :, ::2] += pieces[:, :, 0, None] * (v[::2] // n)
    panels[:, :, 1] = pieces[:, :, 2]
    return panels


# Page, chunk, primary ordinal(s) and digest of 3D frame, coordinates and inks.
# Huashan 19 south step plus its full bank, outer course with the grass below,
# Huashan 5's sloping stair lawn above three pavers, and the livestock walk.
SOUTH = ("75f85181cf224a61", 6, (308, 1981, *range(701, 729)), "cd8a8257102938f56389bf7c")
FLAG = ("f0ed43b3009abb21", 16, (1, 0), "2948db1d0b3d8e177d8e8b27")
OUTER = ("75f85181cf224a61", 6, (459, 442, 460, 440, 461, 439, 438), "02d48aa9d74d25e191e13a43")
LOW = ("75f85181cf224a61", 6, (99, 100, 179, 101, 84, 107, 83, 108, 110), "f20898086c6145460e000390")
LAWN = ("63a978b7546dacd5", 23, (23,), "5c775495bb7156e59c0bfdd2")
START = ("f3acedfbd25e5231", 2, (372,), "883b246b95b89d2cadedc2a6")
TREADS = ("9d423765a82afe1c", 4, (2, 3), "317a61c7c3946fb69a94d662")
WALK = ("88f4a90032b121bd", 4, (361, 1603), "690cf78c5c521e1f1cf43bd7")


def windows():
    for box in [(-1334, -366, -1299, -344), (-1285, -247, -1275, -233), (-896, -425, -892, -423)]:
        yield sh.box(*(np.array(box) * SCALE))


def faces(tape, desc):
    page, chunk, ids, stamp = desc
    slots = [k for k, r in enumerate(tape.rows) if r[:2] == [page, chunk]]
    if page in tape.reserved or len(slots) != 1:
        raise Unbound("lost bank block")
    k = slots[0]
    frame = tape.frames[k]
    near = np.flatnonzero(tape.chunk == k)
    indices = []
    for ordinal in ids:
        picked = near[tape.order[near] == ordinal]
        if len(picked) != 1 or tape.parent[picked[0]] != ordinal:
            raise Unbound("missing bank parent")
        indices.append(picked[0])
    signed = [tape.rows[k][:5], frame[:5], tape.p[indices].tolist(), tape.paint[indices].tolist()]
    if frame[6] or sha256(packed(signed)).hexdigest()[:24] != stamp:
        raise Unbound("resurvey changed bank " + page)
    return indices


def opposing(slab, slope):
    """The same strip crosses a WSP page boundary and a turn."""
    candidates = []
    for j in range(3):
        edge = slab[[j, (j + 1) % 3]]
        for k in range(3):
            low = slope[[(k + 1) % 3, k]]
            if np.array_equal(edge[:, ::2], low[:, ::2]):
                candidates.append((edge, low))
    if len(candidates) != 1:
        raise Unbound("changed outer course")
    edge, low = candidates[0]
    if np.any(edge[:, 1] <= low[:, 1]):
        raise Unbound("turned outer bank")
    return edge, upright(edge, low[:, 1])


def compile_profiles(tape):
    step, turf, *bed = faces(tape, SOUTH)
    edge = tape.p[step, :2]
    lip = tape.p[turf, :2]
    t = at_lip(edge, lip, 4)
    # 724 and 727 are on the far side of the lower bed.
    cuts = sections(edge, tape.p[[i for i in bed if tape.parent[i] not in (724, 727)]])
    junction = cuts[0][0][0]
    if np.linalg.norm((edge[1] - edge[0])[::2]) * abs(junction - t[0]) > 1:
        raise Unbound("detached grass junction")
    cuts.insert(0, [(0, lip[1, 1]), (junction, lip[0, 1])])
    yield step, edge, curtain(edge, cuts, 4, short=True)

    slabs = faces(tape, FLAG) + faces(tape, OUTER)
    for slab, slope in zip(slabs, faces(tape, LOW), strict=True):
        yield slab, *opposing(tape.p[slab], tape.p[slope])

    (bank,) = faces(tape, LAWN)
    edge = tape.p[bank, 1:]
    below = faces(tape, START) + faces(tape, TREADS)
    yield bank, edge, curtain(edge, sections(edge, tape.p[below]), 1)

    stone, grass = faces(tape, WALK)
    line = tape.p[stone, [2, 0]]
    lip = tape.p[grass, [2, 0]]
    t = at_lip(line, lip, 2)
    delta = line[0, 1] + t * (line[1, 1] - line[0, 1]) - lip[:, 1]
    if not delta[0] < 0 < delta[1]:
        raise Unbound("lost lawn intersection")
    # Split at the measured order reversal; never fold a quad.
    pos = delta[0] / (delta[0] - delta[1])
    pin = np.rint((lip[0] + pos * (lip[1] - lip[0])) / 2).astype("i8") * 2
    levels = outside(lip[:, 1] + delta, lip[:, 1], 2)
    for start, end, heights in [(lip[0], pin, [levels[0], pin[1]]), (pin, lip[1], [pin[1], levels[1]])]:
        e = np.array([start, end])
        yield grass, e, upright(e, heights)


def close(tape):
    pending = []
    for owner, edge, patch in compile_profiles(tape):
        k = tape.chunk[owner]
        frame = tape.frames[k]
        page, chunk, band = tape.rows[k][:3]
        step = round(frame[4] * SCALE)
        tape.check(sample(edge))
        if len(tape.zones.query(sh.LineString(edge[:, ::2]), predicate="intersects")):
            raise Unbound("reserved bank")
        panel, rem = np.divmod(patch - np.asarray(frame[1:4]) * SCALE, step)
        n = np.cross(panel[:, 1] - panel[:, 0], panel[:, 2] - panel[:, 0])
        if rem.any() or panel.min() < -32768 or panel.max() > 32767 or not n.any(1).all() or n[:, 1].any():
            raise Unbound("invalid bank return")
        # Include adjacent fragments when rejecting a pre-existing
        # upright. Their top-face bounding boxes selected this window.
        plan = tape.p[:, :, ::2]
        hits = np.flatnonzero(
            np.all(plan.min(1) <= edge[:, ::2].max(0), axis=1)
            & np.all(plan.max(1) >= edge[:, ::2].min(0), axis=1)
        )
        pending.append(((edge[:, ::2].ravel(), page), owner, panel, hits))
        if band == 1:
            tape.courses[page].add(chunk)
    check_sides(tape, pending)
    for _, owner, panel, _ in pending:
        tape.add(owner, panel)

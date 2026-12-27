# SPDX-License-Identifier: GPL-3.0-only
"""Vertical returns at the Zijing Road / Taishan 1 junction.

Each surveyed stone edge faces either two asphalt half-edges or one edge
of the lawn. The two heights can swap twice, including between lattice
stations. Keep every top, the painted course and the tree beds intact.
"""

from copy import deepcopy
from hashlib import sha256
from itertools import pairwise
from math import gcd

import numpy as np
import shapely as sh
from game_relief import packed
from profile_courses import (
    ASPHALT,
    EXCLUSIVE,
    GRASS,
    STONE,
    check_sides,
    edges,
    supported,
)
from profile_returns import join_profiles
from rim_geometry import SCALE, Unbound, split

BASE, FINE = "48a86ba74b82e287", "9e81853f0942ed58"
# Directed stone edge in half mm. Each digest includes both grades,
# parents, full corner inks and native frames, before adding any rims.
COURSES = (
    (BASE, 2, 390, (1626800, 928400, 1627000, 936600), "35fa87ed188ebb88"),
    (BASE, 2, 409, (1629200, 947000, 1629000, 938200), "98369628c28864f9"),
    (BASE, 4, 138, (1630000, 975000, 1618800, 975000), "b0604d2a15e73b06"),
    (BASE, 4, 139, (1618800, 975000, 1607600, 975000), "fab82359ba445bc0"),
    (BASE, 8, 447, (1638800, 930400, 1639200, 939600), "653f301a123b70f3"),
    (BASE, 8, 448, (1639200, 939600, 1639400, 949000), "765fbd72baf3b8a2"),
    (BASE, 9, 279, (1640000, 972800, 1640200, 980600), "87fcfd9eea6c409c"),
    (BASE, 9, 315, (1640000, 962800, 1650600, 962800), "5146570d01323bfe"),
    (FINE, 35, 8, (1618200, 947000, 1629200, 947000), "b0e353a2091a694c"),
    (FINE, 36, 5, (1617000, 977000, 1628000, 977000), "d0315abd28b9d7ed"),
    (FINE, 51, 14, (1650600, 972800, 1640000, 972800), "ea2269e14d739199"),
)


def windows():
    return [
        sh.box(min(x, u) - 1, min(z, v) - 1, max(x, u) + 1, max(z, v) + 1)
        for *_, (x, z, u, v), _ in COURSES
    ] + [sh.box(1630399, 953599, 1630601, 964201)]


def sections(a, b, da, db, scale):
    """Outward bounds of two exact lines in the *native* stone lattice.

    da and db are signed stone-minus-road heights times scale. At a
    crossing use only an adjacent lattice station enclosing BOTH lines
    in at most one unit. Joining maxima above and minima below covers
    the intervening gap by convexity, without drawing a folded quad.
    """
    v = b - a
    n = gcd(*abs(v[::2]))
    if not n:
        raise Unbound("collapsed Zijing side")

    def bounds(at):
        p = a.copy()
        p[::2] += at * (v[::2] // n)
        road = (n * a[1] + at * v[1]) * scale
        stone = road + (n - at) * da + at * db
        top, foot = p.copy(), p.copy()
        top[1] = -(-max(road, stone) // (n * scale))
        foot[1] = min(road, stone) // (n * scale)
        return top, foot

    cuts = [0]
    if da * db < 0:
        target, total = n * abs(da), abs(da) + abs(db)
        low, rem = divmod(target, total)
        choices = []
        for at in range(low, low + 1 + bool(rem)):
            top, foot = bounds(at)
            if 0 < at < n and top[1] - foot[1] <= 1:
                choices.append((top[1] - foot[1], abs(at * total - target), at))
        if not choices:
            raise Unbound("off-grid Zijing crossing")
        cuts.append(min(choices)[2])
    cuts.append(n)
    for i, j in pairwise(cuts):
        at, lo = bounds(i)
        bt, hi = bounds(j)
        side = join_profiles(np.array([at, bt]), np.array([hi, lo]), 1)
        # Normal points from the higher course toward the lower one.
        if (2 * n - i - j) * da + (i + j) * db < 0:
            side = side[:, ::-1]
        yield side


def panels(chord, reverse, unit):
    """Evaluate the entire original chord, even for a fractional mid-height."""
    if np.any(chord % unit) or np.any(reverse % unit):
        raise Unbound("unrepresentable Zijing grade")
    a, b = chord // unit
    chain = reverse[::-1] // unit
    m = len(chain) - 1
    d = b - a
    if m not in (1, 2) or not np.array_equal(
        (chain - a)[:, ::2] * m, np.arange(m + 1)[:, None] * d[::2]
    ):
        raise Unbound("changed Zijing stations")
    gap = (a[1] - chain[:, 1]) * m + np.arange(m + 1) * d[1]
    if np.any(gap == 0) or max(abs(gap)) * unit > 75 * m:
        raise Unbound("changed Zijing rise")
    if min(gap) > 0:
        # Both 35/8 and 9/279 stand above the whole asphalt chain.
        # Keep their original, unsplit upper edges.
        ring = np.vstack((chord, reverse))
        axis = 2 * int(abs(d[2]) > abs(d[0]))
        side = split(ring[:, [axis, 1]], ring[:, 2 - axis])
        patch = side[:, :, [0, 2, 1] if axis == 0 else [1, 2, 0]]
        normal = np.cross(patch[0, 1] - patch[0, 0], patch[0, 2] - patch[0, 0])
        return patch if normal @ [-d[2], 0, d[0]] > 0 else patch[:, ::-1]
    sides = []
    for j, (u, v) in enumerate(pairwise(chain)):
        sides.extend(sections(u, v, gap[j], gap[j + 1], m))
    return np.concatenate(sides) * unit


def plan(tape, hits, entry):
    page, chunk, face, line, stamp = entry
    key, spans, back = edges(tape, hits, line)
    if key != (page, chunk, face) or back:
        raise Unbound("changed Zijing side owner")
    signature = []
    points = []
    for i, j in spans:
        k = tape.chunk[i]
        row, frame = tape.rows[k], tape.frames[k]
        ink = STONE if not points else GRASS if face in (390, 5) else ASPHALT
        if (
            tuple(row[:2]) in EXCLUSIVE
            or row[0] in tape.reserved
            or frame[6]
            or tape.parent[i] != tape.order[i]
            or i in tape.patches.get(k, {})
            or tape.colour[i] != ink
            or tape.normal[i, 1] <= 0
        ):
            raise Unbound("occupied or changed Zijing side")
        signature.append(
            [row[:5], frame[:5], int(tape.parent[i]), j, tape.p[i].tolist(), tape.paint[i].tolist()]
        )
        points.append(tape.p[i, [j, (j + 1) % 3]])
    if sha256(packed(signature)).hexdigest()[:16] != stamp:
        raise Unbound("changed Zijing side sources")
    chord, *parts = points
    if any(not np.array_equal(u[1], v[0]) for u, v in pairwise(parts)):
        raise Unbound("detached Zijing asphalt")
    chain = np.vstack([p[0] for p in parts] + [parts[-1][1]])
    supported(tape, hits, spans, chord, chain)
    owner = spans[0][0]
    frame = tape.frames[tape.chunk[owner]]
    step = round(frame[4] * SCALE)
    patch = panels(chord, chain, step) - np.asarray(frame[1:4]) * SCALE
    if np.any(patch % step) or np.min(patch) < -32768 * step or np.max(patch) >= 32768 * step:
        raise Unbound("Zijing return outside the parent frame")
    return entry, owner, (patch // step).astype("i8"), hits


def close(tape, first):
    groups = tape.hits[first : first + len(COURSES)]
    pending = [plan(tape, hits, entry) for hits, entry in zip(groups, COURSES, strict=True)]
    pending.append(tip(tape, tape.hits[first + len(COURSES)]))
    check_sides(tape, pending)
    for _, owner, patch, _ in pending:
        tape.add(owner, patch)


def fit(mesh, spec):
    """Remove just the old two-piece return on 36/5, never the source.

    Its rounded intersection misses the grass line by 0.2 mm. The corrected
    return belongs to the same stone edge in the final, signed rim pass.
    """
    from entrance_bake import Passage
    from lawn_faces import replace_sides

    site = Passage(mesh)
    key = (FINE, 36)
    slot = site.index[key]
    (row,) = [r for r in spec["groundEdges"] if tuple(r[:2]) == key]
    if (row[2:6] != [14472, 21, 21, 2377734960]
            or site.frames[slot] != [21, 806, -1, 489, .0005, 21, False]
            or row[7][-3:] != [1, 26, -8]):
        raise Unbound("changed Zijing verge return")
    new = deepcopy(row)
    replace_sides(site, slot, new, {}, {7: {15: ((26, -8), None)}})
    if new[5] != 3838612433 or new[7] != row[7][:-3] or new[6] != row[6]:
        raise Unbound("changed Zijing neighbour")
    row[:] = new
    return {"page": FINE, "chunk": 36, "parent": 5, "retired": 2, "stamp": new[5]}


def taper(upper, lower):
    """First shared lattice point *inside* the overlap of 221 and 668.

    The high end of 221 is 1 mm above the neighbouring asphalt. Its west
    lip already has a return to 544. Along the other lip, a single triangle
    can close the opening once the heights exchange. Evaluate both original
    planes with integer ordinates. Do not extend across the rest of 221.
    """
    start, end = upper[[1, 0]]
    foot, p, q = lower
    v = end - start
    n = gcd(*abs(v[::2])) // 2
    normal = np.cross(p - foot, q - foot)
    if n != 100 or normal[1] <= 0 or not np.array_equal(start - foot, [0, 2, 0]):
        raise Unbound("changed asphalt tip")
    for at in range(1, n):
        xyz = start.copy()
        xyz[::2] += v[::2] // n * at
        # The upper side is on a 1 mm grid (two half-mm units).
        xyz[1] += -(-(v[1] * at) // (n * 2)) * 2
        if (xyz - foot) @ normal <= 0:
            if at != 13 or not sh.Polygon(lower[:, ::2]).covers(sh.Point(xyz[::2])):
                raise Unbound("moved asphalt tip")
            return np.array([start, xyz, foot])
    raise Unbound("no supporting asphalt intersection")


def tip(tape, hits):
    keys = [(4, 221), (2, 668), (2, 544), (2, 669)]
    spans, signature = [], []
    for chunk, face in keys:
        match = [
            i for i in hits if tape.parent[i] == face and tape.rows[tape.chunk[i]][:2] == [BASE, chunk]
        ]
        if len(match) != 1:
            raise Unbound("lost asphalt lip")
        (i,) = match
        k = tape.chunk[i]
        if BASE in tape.reserved or tape.order[i] != face or tape.frames[k][6] or i in tape.patches.get(k, {}):
            raise Unbound("occupied asphalt lip")
        spans.append((i, 0))
        signature.append([tape.rows[k][:5], tape.frames[k][:5], face, tape.p[i].tolist(), tape.paint[i].tolist()])
    if sha256(packed(signature)).hexdigest() != "8803f2214d88642f555cf29db5b5e1fa8e80de6e2b0e406b0708c14110aa933f":
        raise Unbound("changed Zijing asphalt knot")
    owner = spans[0][0]
    patch = taper(tape.p[owner], tape.p[spans[1][0]])
    supported(tape, hits, spans[:2], patch[:2], patch[1:])
    entry = (BASE, 4, 221, patch[:2, ::2].ravel().tolist(), None)
    frame = tape.frames[tape.chunk[owner]]
    local = patch - np.asarray(frame[1:4]) * SCALE
    if np.any(local % 2) or np.min(local) < -65536 or np.max(local) >= 65536:
        raise Unbound("Zijing tip outside the parent frame")
    return entry, owner, (local // 2).astype("i8")[None], hits

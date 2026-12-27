# SPDX-License-Identifier: GPL-3.0-only
"""Meet the split Qilin service road at the original Runhua paving, 770..785.6 m.

Here the fine strip has four long edges. The coarse road has ten, split
by the asphalt markings. Rounding the road intersections moved two of them
~1 mm in plan. Reuse the actual road corners, including their elevations.
The three original corners of each stone are also used by adjacent stones.
Moving any one of those corners would simply transfer the fault.
"""

from hashlib import sha256
from itertools import pairwise

import numpy as np
from rim_geometry import SCALE, Unbound, sample

BOUNDS = (769.8, -468.55, 785.9, -467.8)
WALK = ("146cefcf1c8507f7", 2)
ROAD = ("7a7c7765cff82b16", 1)
# Fine face, leading corner, opposing (assembled ordinal, trailing corner).
RUNS = (
    (2, 2, ((1384, 2), (1385, 0))),
    (3, 0, ((1383, 2), (1382, 2))),
    (4, 0, ((600, 0), (1462, 2), (1463, 0))),
    (5, 2, ((1461, 2), (1460, 2), (597, 0))),
)
SOURCE = "97c02005373aca477c9bd0a01ef85402814f0ac32313cefb1259ef7ba3539175"


def split_course(triangle, opposite):
    """Subdivide exactly one edge by a contiguous, reverse-wound neighbour.

    Work in integer half millimetres, including the area checks. Two or
    more spans let each end return taper to an actual interior vertex.
    """
    a, b, c = triangle
    edges = np.asarray(opposite, dtype=np.int64)
    if len(edges) < 2 or not np.array_equal(edges[:-1, 1], edges[1:, 0]):
        raise Unbound("broken neighbouring course")
    line = np.vstack((edges[:, 0], edges[-1, 1]))
    if not np.array_equal(line[[0, -1], ::2], triangle[:2, ::2]):
        raise Unbound("moved course end")
    knots = line.copy()
    knots[0], knots[-1] = a, b
    u = (b - a)[::2]
    offsets = (line - a)[:, ::2]
    length = u @ u
    along = offsets @ u
    away = offsets[:, 1] * u[0] - offsets[:, 0] * u[1]
    if length <= 0 or (np.diff(along) <= 0).any() or (away < 0).any() or (away**2 > 4 * length).any():
        raise Unbound("road leaves or overlaps its stone")
    if np.max(abs(line[:, 1] - a[1] - (b[1] - a[1]) * (along / length))) > 32:
        raise Unbound("stone course height changed")
    pieces = [[left, right, c] for left, right in pairwise(knots)]
    # Each vertical wedge ends at the neighbouring interior knot, not
    # on an unsplit diagonal. These are the only non-shared ordinates.
    for i, j in ((0, 1), (-1, -2)):
        if knots[i, 1] != line[i, 1]:
            pieces.append([knots[i], line[i], knots[j]])
    tri = np.array(pieces)
    n = np.cross(tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0])
    if not n.any(axis=1).all() or (n[: len(edges), 1] <= 0).any() or n[len(edges) :, 1].any():
        raise Unbound("folded or empty stone")
    return tri


def panels(tape):
    ink = []

    def cells(key, band, start, frame, order):
        chunks = [i for i, row in enumerate(tape.rows) if tuple(row[:2]) == key]
        if len(chunks) != 1 or key[0] in tape.reserved:
            raise Unbound("ambiguous Runhua ownership")
        k = chunks[0]
        if tape.rows[k][2:4] != [band, start] or tape.frames[k] != frame:
            raise Unbound("stale Runhua lattice")
        ids = np.flatnonzero(tape.chunk == k)
        result = {}
        for face in order:
            match = ids[tape.order[ids] == face]
            if len(match) != 1:
                raise Unbound("missing Runhua corner")
            i = match[0]
            result[face] = tape.p[i]
            ink.append([face, tape.parent[i], *tape.p[i].ravel(), *tape.paint[i]])
        return result

    frame = [36, 778, -14, -468, 0.0005, 40, False]
    walk = cells(WALK, 1, 28, frame, [f for f, _, _ in RUNS])
    road = cells(
        ROAD, 0, 389, [1170, 790, 1, -456, 0.001, 1606, False], [i for _, _, run in RUNS for i, _ in run]
    )
    if sha256(np.asarray(ink, "<i4").tobytes()).hexdigest() != SOURCE:
        raise Unbound("renew Runhua after road or material edits")
    centre = np.asarray(frame[1:4]) * SCALE
    result = []
    for face, corner, run in RUNS:
        tri = np.roll(walk[face], -corner, axis=0)
        pairs = [road[i][[q, q - 1]] for i, q in run]
        cut = split_course(tri, pairs)
        pts = np.vstack([sample(t) for t in cut])
        if np.max(abs(tape.check(pts) - pts[:, 1])) > 50:
            raise Unbound("recheck support along the Runhua course")
        result.append((*WALK, face, cut - centre))
    return result

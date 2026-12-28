# SPDX-License-Identifier: GPL-3.0-only
"""Lift the sunken strip behind the existing kerb at Songshan 56."""

from hashlib import sha256

import numpy as np
import shapely as sh

from songshan_lawn import TURF, WEST, moves
from stair_paving import contact_cells
from street_clearance import constraints

# These parents meet the two long sides of the 15-piece fan of 314.
FACES = (286, 287, 288, 289, 294, 323, *range(325, 335))
SOURCE = "bbd4105cb36542a7af2a23caf07faaf0d84d6f09c86982384190263f70c9e97d"
FRONT = "124f396403be4bbcab371fbd7f771da45b9cabd409800188889f2eaf5176958c"


def reunite(faces, grade):
    """Five millimetres below the surveyed support, retaining the entire
    perimeter. The central edge has one extra point two fifths along it.
    Choose the closest level that keeps the three points collinear in XYZ.
    """
    keep = [-27400, 1628, -161100]
    toes = np.array(
        [
            [-28700, 1425, -165000],
            [-28000, 697, -161200],
            [-27300, 413, -157300],
            [-26500, 667, -153500],
            [-25900, 1592, -153400],
            [-25800, 1006, -149700],
            [-25400, 1597, -149600],
            [-25100, 1405, -145900],
        ]
    )
    split = (3 * toes[2] + 2 * np.array(keep)) // 5
    old = np.vstack([toes, split])
    y = np.round(grade(toes / 1000) * 1000, 3) - 5
    toes[:, 1] = np.rint(y)
    toes[2, 1] = keep[1] + 5 * round((y[2] - keep[1]) / 5)
    new = np.vstack([toes, (3 * toes[2] + 2 * np.array(keep)) // 5])
    result = faces.copy()
    for a, b, copies in zip(old, new, (6, 6, 7, 5, 6, 6, 6, 5, 2), strict=True):
        seen = (faces == a).all(2)
        if seen.sum() != copies:
            raise ValueError("unpaired Songshan lawn corner")
        result[seen] = b
    return result


def verge_bed(site, grade, spec):
    slot = site.index[WEST, 19]
    fan = next(r for r in spec["fans"] if r[:2] == [WEST, 19])
    edge = next(r for r in spec["groundEdges"] if r[:2] == [WEST, 19])
    edits = [r for r in fan[7] if r[0] == 314]
    if (
        len(edits) != 1
        or len(edits[0]) != 3
        or len(edits[0][2]) != 135
        or any(
            np.isin(moves(raw, width)[:, 0] // 3, [314, *FACES]).any()
            for raw, width in [(edge[6], 2), (edge[7], 3)]
        )
    ):
        raise ValueError("changed Songshan lawn ownership")
    old = edits[0]
    _, x, y, z, q, *_ = site.frames[slot]
    origin = np.rint(np.array([x, y, z]) * 1000).astype(int)
    rows = []
    for n in (314, *FACES):
        _, k = site.face((WEST, 19, 14410, n))
        expected, ink = site.sample(slot, k)
        if q != 0.001 or ink != TURF or (n == 314 and old[1] != expected):
            raise ValueError("changed Songshan lawn source")
        rows.append(np.reshape(expected, (3, 3)) + origin)
    raw = np.array(rows)
    live = np.vstack([np.reshape(old[2], (-1, 3, 3)) + origin, raw[1:]])
    for tri, stamp in ((raw, SOURCE), (live, FRONT)):
        if sha256(tri.astype("<i4").tobytes()).hexdigest() != stamp:
            raise ValueError("changed Songshan lawn profile")
    fitted = reunite(live, grade)
    polys = sh.polygons(fitted[:, :, ::2])
    deck = fitted / 1000
    _, delta, _ = constraints(contact_cells(grade, deck), deck)
    if (
        sh.area(polys).sum() != 34095000
        or sh.union_all(polys).area != 34095000
        or abs(delta).max() > 0.019
    ):
        raise ValueError("unsupported Songshan lawn")
    adjacent = {i: v[None] for i, v in zip(FACES, fitted[15:], strict=True)}
    patch = site.local(slot, deck[:15]).ravel().tolist()
    return adjacent, (old, patch), {314: fitted[:15], **adjacent}

# SPDX-License-Identifier: GPL-3.0-only
"""Join the two sides of the Huijing residential cut, in the native WSP.

One fan has different knot spacings on either side. For each interval,
take the union of the original 3-D anchors and split only the longer side.
Do this after the height adjustments, since the signed donors include
earlier ground edits. The three front stones also keep their exposed lip.
"""

from itertools import pairwise

import numpy as np
from arena_chords import signed_faces
from huijing_bed import KEY
from rim_geometry import Unbound

BOUNDS = (-376, 604, -361, 614)
SOURCE = "1a00d2c3424ee6561f4dbc627d27de1ab1b0121243e4d1cb9e37e743a3c61822"
LAWN = (
    668, 679, 697, 710, 802, 1036, 1037, 1073, 1344, 1425, 1426, 1443, 1481,
    1486, 1487, 1532, 1534, 1541, 1785, 1787, 1976, 1978, 1985, 1986, 2007,
    2008, 2010, 2011, 2012, 2013, 2016, 2018, 2019, 2020, 2022,
)
EARTH = (1987, 1988, 1989, 1991, 1992, 1995, 1996, 1997, 1998, 2000, 2001, 2002, 2003, 2005, 2006)
# Axis, fixed coordinate, first/last station in the 1 mm block.
LINES = (
    (2, -11000, 6685, 12000), (2, -3000, 8145, 12000), (0, 12000, -9000, -5000),
    (2, -5000, 7990, 8000), (0, 8000, -5000, -4900),
)


def zipper(cells, axis, fixed, start, end):
    """Split opposing directed chains; reject singles, stacks and conflicting heights."""
    samples, edges = {}, []
    for face, tri in cells.items():
        for side, p in enumerate(tri):
            q = tri[(side + 1) % 3]
            a, b = p[axis], q[axis]
            if (
                p[2 - axis] != fixed or q[2 - axis] != fixed or a == b
                or max(a, b) <= start or min(a, b) >= end
            ):
                continue
            for v in (p, q):
                if samples.setdefault(v[axis], v) != v:
                    raise Unbound("two different heights at a shared Huijing knot")
            edges.append((face, side, a, b))
    interior = sorted(k for k in samples if start <= k <= end)
    if not interior or interior[0] != start or interior[-1] != end:
        raise Unbound("lost Huijing receiver")
    for u, v in pairwise(interior):
        both = [a < b for _, _, a, b in edges if min(a, b) <= u and max(a, b) >= v]
        if sorted(both) != [False, True]:
            raise Unbound("unpaired Huijing chain")
    result = {}
    for face, side, a, b in edges:
        order = sorted((k for k in samples if min(a, b) <= k <= max(a, b)), reverse=b < a)
        if len(order) == 2:
            continue
        opposite = cells[face][(side + 2) % 3]
        result[face] = [[samples[l], samples[r], opposite] for l, r in pairwise(order)]
    return result


def front(cells):
    """Carry the two millimetre-quantised kerb intersections into the paving.

    At x=-371 the old straight line misses the earth by 1.279 mm, at
    x=-363 it overlaps by 1.154 mm. Follow the old survey split there.
    """
    result = {}
    for face, donor, depths in (
        (302, 1989, (4, 7, 21)), (303, None, (21, 31)), (319, 1996, (31, 31, 5)),
    ):
        a, b, c = cells[face]
        knots = [a, b]
        if donor:
            p = cells[donor][0].copy()
            t = (p[0] - a[0]) / (b[0] - a[0])
            if not 0 < t < 1 or abs(p[2] - (a[2] + t * (b[2] - a[2]))) > 1.3:
                raise Unbound("changed Huijing paving cut")
            p[1] = round(a[1] + t * (b[1] - a[1]))
            knots.insert(1, p)
        # 20.27 and 30.67 mm are the greatest separations from the
        # underlying turf along 303 and 319. Terminate the exposed strip
        # inside the bed and meet the adjacent stone at the two ends.
        patch = result[face] = []
        for j, (left, right) in enumerate(pairwise(knots)):
            u, v = left.copy(), right.copy()
            u[1] -= depths[j]
            v[1] -= depths[j + 1]
            patch.extend([[left, right, c], [left, u, right], [right, v, u]])
    return result


def panels(tape):
    colours = {i: [153, 183, 97, 4] for i in LAWN}
    colours.update({i: [137, 147, 111, 9] for i in EARTH})
    colours.update({i: [181, 173, 153, 0] for i in (302, 303, 319)})
    cells = signed_faces(tape, *KEY, 830, [2143, -360, 3, 599, 0.001], SOURCE, colours)
    pieces = front(cells)
    for line in LINES:
        changed = zipper(cells, *line)
        if pieces.keys() & changed.keys():
            raise Unbound("second cut on same Huijing face")
        pieces.update(changed)
    # The centre of the existing two extra children of 2022 used to lie
    # exactly on its long edge. Rejoin the parent to that surveyed knot.
    a, b, c = cells[2022]
    mid = [-9250, -6634, 13000]
    pieces[2022] = [[a, b, mid], [mid, b, c]]
    result = []
    for face, rows in sorted(pieces.items()):
        tri = np.asarray(rows)
        normal = np.cross(tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0])
        old = np.array(cells[face])
        area = np.cross(old[1] - old[0], old[2] - old[0])[1]
        if (
            (normal[:, 1] < 0).any()
            or not normal.any(1).all()
            or (face not in (302, 319) and normal[:, 1].sum() != area)
        ):
            raise Unbound("invalid Huijing side subdivision")
        result.append((*KEY, face, tri))
    return result

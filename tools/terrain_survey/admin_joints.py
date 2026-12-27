# SPDX-License-Identifier: GPL-3.0-only
"""Join the three cut concrete panels at the foot of the two curved drives.

The same source edge crosses a 1 mm and a 0.5 mm fragment. Clipping in
their different local lattices leaves a triangular slit from the cut to the
next original corner. The coarser result is representable in both frames.
"""

import numpy as np
from inlay import area2

WEST, WEST_FINE = "c10edcb156120466", "bb47686de87be47c"
EAST, EAST_FINE = "fb7d6d8e144dfdd6", "2f0117155162c7ae"
# Only the last seam has half-unit differences at the original endpoints.
# Include both concrete neighbours carrying copies of those endpoints.
JOINTS = (
    ((WEST, 20, 111), (WEST_FINE, 36, 4), {4}),
    ((WEST, 11, 408), (WEST_FINE, 21, 21), {21}),
    ((EAST, 16, 318), (EAST_FINE, 54, 4), {1, 4, 5}),
)
CONCRETE = [181, 173, 153, 0]*3


def fragment(site, panels, key, step):
    page, block, face = key
    i = site.index[page, block]
    _, x, y, z, scale, *_ = site.frames[i]
    origin = np.rint(np.array([x, y, z])*2000).astype(np.int64)
    item = next((row for row in panels[i] if row[0] == face), None)
    if item is None or item[1] != CONCRETE or scale*2000 != step:
        raise ValueError("changed concrete inlay source")
    return i, origin, np.array(item[2]).reshape(3, 3)*step + origin, np.array(item[3]).reshape(-1, 3)*step + origin


def station(points, edge):
    """Find the single 70 mm riser intersecting this original edge."""
    a, b = np.array(edge)
    d = b - a
    found = []
    for point in np.unique(points[:, ::2], axis=0):
        r = point - a
        if not 0 < r @ d < d @ d or (r[0]*d[1] - r[1]*d[0])**2 > 2*(d @ d):
            continue
        levels = np.unique(points[np.all(points[:, ::2] == point, axis=1), 1])
        if len(levels) == 2 and levels[1] - levels[0] == 140:
            found.append(tuple(point))
    if len(found) != 1:
        raise ValueError("missing or ambiguous concrete inlay cut")
    return found[0]


def match_cuts(site, panels):
    for coarse, fine, owners in JOINTS:
        _, _, first, left = fragment(site, panels, coarse, 2)
        i, origin, second, right = fragment(site, panels, fine, 1)
        edge = sorted(set(map(tuple, first[:, ::2])) & set(map(tuple, second[:, ::2])))
        if len(edge) != 2:
            raise ValueError("concrete inlay lost its common edge")
        move = {}
        # Match the upper and recessed course as a pair. Never move an
        # entire face, the neighbouring asphalt or a second layer in Y.
        for src, dst in [(p, p) for p in edge] + [(station(right, edge), station(left, edge))]:
            old = np.unique(right[np.all(right[:, ::2] == src, axis=1)], axis=0)
            new = np.unique(left[np.all(left[:, ::2] == dst, axis=1)], axis=0)
            if not len(old) or old.shape != new.shape:
                raise ValueError("incomplete concrete inlay lip")
            delta = new - old
            if np.any(delta != delta[0]) or delta[0, 1] not in (-1, 0) or delta[0, ::2] @ delta[0, ::2] > 5:
                raise ValueError("concrete inlay exceeds lattice rounding")
            if np.any(delta):
                move.update((tuple(p-origin), q-origin) for p, q in zip(old, new))
        changed = set()
        for face, paint, _, patch in panels[i]:
            if paint != CONCRETE:
                continue
            before = np.array(patch).reshape(-1, 3)
            after = np.array([move.get(tuple(p), p) for p in before])
            if np.array_equal(before, after):
                continue
            for a, b in zip(before.reshape(-1, 3, 3), after.reshape(-1, 3, 3)):
                if np.sign(area2(a)) != np.sign(area2(b)):
                    raise ValueError("folded concrete inlay")
            changed.add(face)
            patch[:] = after.ravel().tolist()
        if changed != owners:
            raise ValueError("changed concrete inlay ownership")

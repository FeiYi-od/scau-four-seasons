# SPDX-License-Identifier: GPL-3.0-only
"""Locate overlapping vertical pairs by the faces blocking the south view."""
from collections import defaultdict
import numpy as np


def backings(scene, geometry, points, ink, band):
    lo, hi = points.min(1), points.max(1)
    eligible = (band == 0) & (hi[:, 2] == lo[:, 2]) & (hi[:, 0]-lo[:, 0] > 15)
    # Each ray is inside both original triangles' shared rectangular extent.
    # Require the same measured depth order on both sides of the diagonal.
    def at(x, y, z, pigment):
        i = np.flatnonzero(eligible & (ink == pigment) & (lo[:, 0] < x) & (hi[:, 0] > x) &
                           (lo[:, 1] < y) & (hi[:, 1] > y) & (abs(lo[:, 2]-z) < .003))
        assert len(i) == 2 and np.ptp(lo[i, 2]) < .002
        return i

    pairs = []
    for side in (-1, 1):
        for span, height, front, back in ((18.638, 32.092, 202.292, 202.275),
                                          (31.825, 24.862, 207.095, 207.077)):
            x = -491.27+side*span
            red = at(x, height, front, 0xb8564100)
            trim = at(x, height, back, 0xe9e5d800)
            pairs.append(('wing', trim, red))
    slab = at(-491.27, 35.482, 197.348, 0x96918500)
    bar = at(-491.27, 35.482, 197.322, 0x31353800)
    pairs.append(('atrium', bar, slab))
    groups = defaultdict(dict)
    for fn, backing, front in pairs:
        for k in backing:
            gap = round(1000*(lo[front, 2].min()-lo[k, 2]))
            page, chunk, _, _, count, _ = scene.scene[scene.si[k]]
            spans = groups[fn, gap].setdefault(page, [])
            ordinal = int(scene.tris['face'][k])
            if spans and spans[-1][:2] == [chunk, count] and sum(spans[-1][2:]) == ordinal:
                spans[-1][3] += 1
            else:
                spans.append([chunk, count, ordinal, 1])
    assert sorted(groups) == [('atrium', 26), ('wing', 16), ('wing', 17), ('wing', 18)]
    # Give both host pages a complete table. An empty list explicitly
    # keeps the other wing unchanged for this particular clearance.
    hosts = sorted({key for group in groups.values() for key in group})
    assert len(hosts) == 2
    return dict(geometry=geometry, backings=[
        dict(id=f'admin.{fn}.{gap}', source=scene.meta['source']+':src/seasons/architecture.py#'+fn,
             clearanceMm=gap, pages={k: pages.get(k, []) for k in hosts})
        for (fn, gap), pages in sorted(groups.items())])

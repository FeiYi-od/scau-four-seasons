# SPDX-License-Identifier: GPL-3.0-only
"""The fine planting bed under the west apron of Songshan 51.

Work in the native millimetre frame. The largest intrusion is at the
intersection of two edges, not at a grid sample. Keep the old blend,
collision and neighbouring stone. Only the actual turf ring and three
stations on the long lip can move.
"""

import itertools

import numpy as np
import shapely as sh
from review_plantings import planes
from rim_geometry import Unbound
from southwest import lower

# Additional witnesses, including the unchanged second slab and the two
# isolated peaks next to the building. Other parents are signed by Corner.
NEIGHBOURS = (
    294,
    1776,
    1778,
    1779,
    1780,
    2030,
    2031,
    2032,
    2044,
    2060,
    2063,
    2066,
    2074,
    2075,
    2076,
    2077,
    2099,
    2102,
    2105,
    2108,
    2109,
    2112,
    2115,
)
SIGNATURE = "91b40e7996c9feab1cd0017996e1d7012fccf2ad5357c7ac49b23d136b5838d6"
BED = (2032, *range(2045, 2054), 2056, 2059, 2060, 2078)
RING = (1778, 1780, 2044, 2074, 2075, 2076, 2077, 2078, 2099, 2102, 2105, 2108, 2109, 2112, 2115)
COURSE = (*BED, *RING, 1776, 1779, 2063, 2066, 2069, 2072)


def under(points, xz):
    return (points[..., None, ::2] == xz).all(-1).any(-1)


def grass_seat(stone, grass, free, maximum):
    def bounds(v):
        return np.zeros(len(v)), maximum * under(v, free), np.ones(len(v))

    return lower(stone, grass.astype(float), 1, maximum, 5, bounds).astype("i8")


def rise(stone, grass, stations, grade):
    # Reverse both planes to reuse the constrained excavation. All samples
    # are original heights except for these three jointly owned stations.
    def bounds(v):
        # grade is the survey less the standard 5 mm planting allowance.
        # Keep the surface within 16 mm of the foot support at a raised knot.
        high = np.where(under(v, stations), np.floor(grade(v[:, ::2]) + 21 + v[:, 1]), 0)
        return np.zeros(len(v)), high, np.ones(len(v))

    sign = np.array([1.0, -1.0, 1.0])
    fitted = lower(grass * sign, stone * sign, 1, 24, 5, bounds) * sign
    return fitted.astype("i8")


def facing(edge, grass):
    """Return the stone vertically to the measured turf at every crossing.

    Use one lower point per joint. Bury at most one small course below
    the hidden grass. The east tip is shared by the stone and grass.
    """
    cells = sh.polygons(grass[:, :, ::2])
    eq = planes(grass)
    drop = np.zeros(len(edge))
    for j, (a, b) in enumerate(itertools.pairwise(edge)):
        line = sh.LineString([a[::2], b[::2]])
        slices = sh.intersection(line, cells)
        keep = sh.length(slices) > 1e-6
        xz, ids = sh.get_coordinates(slices[keep], return_index=True)
        v = b - a
        t = (xz - a[::2]) @ v[::2] / (v[::2] @ v[::2])
        runs = np.sort(t.reshape(-1, 2), axis=1)
        runs = runs[np.argsort(runs[:, 0])]
        if not len(runs) or not np.allclose(np.r_[0, runs[:, 1]], np.r_[runs[:, 0], 1], atol=1e-8, rtol=0):
            raise Unbound("incomplete Songshan turf below lip")
        gap = a[1] + t * v[1] - (np.c_[xz, np.ones(len(xz))] * eq[keep][ids]).sum(1)
        if min(gap) < -1e-6 or max(gap) > 30:
            raise Unbound("unsupported Songshan rim")
        if j + 2 == len(edge):
            touch = t > 1 - 1e-8
            if not np.allclose(gap[touch], 0, atol=1e-6):
                raise Unbound("lost Songshan common foot")
            drop[j] = max(drop[j], max(gap[~touch] / (1 - t[~touch])))
        else:
            drop[j : j + 2] = np.maximum(drop[j : j + 2], max(gap))
    if np.any(drop[:-1] <= 0) or max(drop) > 40:
        raise Unbound("unexpected Songshan apron depth")
    low = edge.copy()
    low[:, 1] -= np.ceil(drop - 1e-7).astype("i8")
    triangles = []
    for j, (a, b) in enumerate(itertools.pairwise(edge)):
        triangles.append((a, low[j], b))
        if drop[j + 1]:
            triangles.append((b, low[j], low[j + 1]))
    return np.asarray(triangles)


def join(groups, original, adjacent, grade):
    start, end = original[293][2, ::2], original[3108][1, ::2]
    if np.any((end - start) % 5):
        raise Unbound("lost native stations on Songshan apron")
    line = start + (end - start) // 5 * np.arange(6)[:, None]
    panels = {i: tri[None] for i, tri in adjacent.items()} | groups
    turf = np.vstack([panels[i] for i in BED])
    top = rise(groups[293], turf, line[2:-1], grade)
    pocket = np.stack([adjacent[2030], adjacent[2031]])
    pair = grass_seat(np.vstack((top, panels[294])), pocket, pocket[0, [0, 2], ::2], 70)
    groups[2030], groups[2031] = pair[:1], pair[1:]

    # Restore the old sunken wedge to the same grade as the adjoining
    # grass. Shared coordinates move once across every incident parent.
    foot = np.array(
        [
            panels[k][0, j, ::2]
            for k, j in (
                (1778, 2),
                (2074, 0),
                (2074, 2),
                (2076, 2),
                (2044, 0),
                (2044, 2),
            )
        ]
    )
    ring = np.concatenate([panels[i] for i in RING])
    active = under(ring, foot)
    if not active.any(1).all():
        raise Unbound("changed Songshan corner fan")
    ring[:, :, 1][active] = np.rint(grade(ring[active][:, ::2]))
    fitted = grass_seat(top, ring, foot, 45)
    for i, tri in zip(RING, fitted, strict=True):
        groups[i] = panels[i] = tri[None]
    unique = np.unique(top.reshape(-1, 3), axis=0)
    edge = np.array([unique[(unique[:, ::2] == p).all(1)].reshape(3) for p in line])
    support = np.vstack([panels[i] for i in sorted(set(COURSE))])
    groups[293] = np.vstack([top, facing(edge, support)])

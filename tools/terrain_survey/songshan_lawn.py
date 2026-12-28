# SPDX-License-Identifier: GPL-3.0-only
"""The market lawn across the lane, between the surveyed pavers and the trees."""

from copy import deepcopy

import numpy as np
import shapely as sh

from ground_edges import commands
from stair_paving import contact_cells
from street_clearance import constraints

WEST = "f6df3839cfb919c7"
EAST = "499c600c843e7e34"
TURF = [153, 183, 97, 4]
# 5309/10 are the pre-existing two children of 32 at tree 9967.
INCIDENT = {
    19: [49, 50, 51],
    6: [32, 33, 34, 36, 37, 38, 41, 47, 2735, 2736, 2737, 2739, 5309, 5310],
}
LAWN = (
    (
        WEST,
        19,
        14410,
        [*INCIDENT[19], 310, 311],
        "c9928827396dc3a3eb45c8ea39257aa78324186fc721c223cd4bc350f8bcd8fe",
    ),
    (
        EAST,
        6,
        7923,
        [*INCIDENT[6], 114, 115, 119, 120, 2781, 2788],
        "c23ed75b1878ce023c0bdbf410208b8dcf34176ea3d8747398c6a1b3ee08ed14",
    ),
)


def cells(ring):
    """Constrained faces on the original integer lattice. Stable order and
    winding keep child addresses independent of the GEOS traversal order."""
    vertices = np.asarray(ring)
    path = sh.Polygon(vertices[:, ::2])
    if not path.is_valid or path.area == 0:
        raise ValueError("broken Songshan outline")
    strips = sh.constrained_delaunay_triangles(path)
    corners = sh.get_coordinates(strips).reshape(-1, 4, 2)[:, :3]
    index = {(x, z): i for i, (x, _, z) in enumerate(vertices)}
    ids = np.array([[index[x, z] for x, z in t] for t in corners])
    faces = vertices[ids]
    normal = np.cross(faces[:, 1] - faces[:, 0], faces[:, 2] - faces[:, 0])[:, 1]
    ids[normal < 0] = ids[normal < 0, ::-1]
    ids = np.take_along_axis(ids, (ids.argmin(1)[:, None] + np.arange(3)) % 3, axis=1)
    if not np.all(normal) or abs(normal).sum() != 2 * path.area:
        raise ValueError("folded Songshan contour")
    return vertices[sorted(ids.tolist())]


def at_grade(points, grade):
    # Use the same 2 mm lattice on the two sides. Stay beneath the roots.
    p = np.array(points, dtype=int)
    p[:, 1] = np.rint((grade(p / 1000) - 0.006) * 500).astype(int) * 2
    return p


def meet(cap, rim, pts):
    return cells([*cap, rim[0], pts[0]]), cells([*rim, *pts[::-1]])


def turf_panels(source, grade):
    # Six existing points, all copies. The other ends are either a surveyed
    # tree or an existing path edge. Keep those coordinates bit-for-bit.
    foot = [(19, 49, 1), (19, 49, 0), (6, 36, 1), (6, 36, 0), (6, 33, 0), (6, 32, 0)]
    pts = at_grade([source[c, i][j] for c, i, j in foot], grade)
    panels = {}
    for c, numbers in INCIDENT.items():
        for i in numbers:
            tri = source[c, i].astype(int)
            a, b = np.where((tri[:, None, ::2] == pts[None, :, ::2]).all(2))
            if not len(a):
                raise ValueError("missing market lawn corner")
            tri[a, 1] = pts[b, 1]
            panels[c, i] = tri[None]
    # Bridge 310/311 to 50 on its original 1 mm lattice. From the welded
    # corner of 311 / 114 onwards both rims use the 2 mm page. The old
    # 35.6 m chord of 2781 both missed and overlapped these surveyed turns.
    cap = source[19, 310][[1, 2]].astype(int)
    west = source[6, 114][1].astype(int)
    rim = [
        west,
        source[6, 114][2],
        source[6, 115][1],
        source[6, 119][2],
        source[6, 2788][0],
        source[6, 2788][1],
        source[6, 2739][1],
    ]
    extra, panels[6, 2781] = meet(cap, np.asarray(rim, dtype=int), pts)
    panels[19, 50] = np.vstack([panels[19, 50], extra])

    # The last two long diagonals crossed the surveyed break at z=-166.
    # Split both copies. Keep the original high corner against the outer
    # path on 2736/37. Extending a straight chord would lift the interior.
    left, right, toe = panels[6, 2736][0]

    def knots(end, fractions):
        points = toe + (end - toe) * np.array(fractions)[:, None]
        return at_grade(np.rint(points), grade)

    a = knots(left, [13 / 27, 18 / 27])
    b = knots(right, [2 / 3, 4 / 5])
    panels[6, 34] = cells([panels[6, 34][0, 0], left, *a[::-1], toe])
    panels[6, 2736] = cells([left, right, *b[::-1], toe, *a])
    panels[6, 2737] = cells([panels[6, 2737][0, 0], toe, *b, right])

    old = sh.union_all(sh.polygons(np.array([source[k] for k in panels])[:, :, ::2]))
    tri = np.vstack(list(panels.values()))
    faces = sh.polygons(tri[:, :, ::2])
    new = sh.union_all(faces)
    if (
        sh.area(faces).sum() != new.area
        or (old - new).area
        or abs((new - old).area - 1398320) > 0.001
    ):
        raise ValueError("changed market lawn area")
    # Do not demand a different height at either untouched end. Check
    # all other panels, including the complete 35.6 m junction.
    fixed = np.array([source[19, 50][1], right])
    kept = ~(tri[:, :, None] == fixed).all(-1).any((1, 2))
    deck = tri[kept] / 1000
    _, delta, _ = constraints(contact_cells(grade, deck), deck)
    if abs(delta).max() > 0.020001:
        raise ValueError("unsupported market lawn")
    return panels


def moves(row, stride):
    data = np.asarray(row, dtype=int).reshape(-1, stride)
    return np.c_[np.cumsum(data[:, 0]) - 1, data[:, 1:]]


def revise_return(site, edges, panels):
    """The 1 mm edge between 49 and 41 no longer exists. Verify every
    original command in this block before removing just that return and
    re-encoding its neighbours against the original faces.
    """
    west = deepcopy(edges[WEST, 19])
    east = edges[EAST, 6]
    for row, required in (
        (west, [(311 * 3 + 1, -1)]),
        (east, [(120 * 3 + 1, 3), (2788 * 3 + 2, -3)]),
    ):
        contour = next(nums for p, c, _, nums, _ in LAWN if c == row[1])
        if [tuple(v) for v in moves(row[6], 2) if v[0] // 3 in contour] != required:
            raise ValueError("changed market lawn welds")
    if not np.array_equal(panels[19, 49][0, [2, 0]], panels[6, 41][0, [2, 1]]):
        raise ValueError("unpaired market lawn return")
    slot = site.index[WEST, 19]

    def encode(records):
        corner = records[:, 0]
        ids = np.array([site.face((WEST, 19, 14410, int(k) // 3))[1] for k in corner])
        order = np.arange(len(ids)) * 3 + corner % 3
        return commands(
            order,
            records[:, 1:],
            ids,
            np.full(len(ids), slot),
            site.ids,
            site.frames,
            site.faces,
        )[slot]

    weld, live = encode(moves(west[6], 2))
    returns = moves(west[7], 3)
    stamp, old = encode(returns)
    cut = returns[:, 0] == 49 * 3 + 2
    if (
        live != west[6]
        or old != west[7]
        or (65537 * weld + stamp) & 0xFFFFFFFF != west[5]
        or returns[cut, 1:].tolist() != [[0, -1]]
    ):
        raise ValueError("changed market lawn return")
    stamp, west[7] = encode(returns[~cut])
    west[5] = (65537 * weld + stamp) & 0xFFFFFFFF
    return west

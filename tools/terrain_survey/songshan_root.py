# SPDX-License-Identifier: GPL-3.0-only
"""Fit the two T-junctions either side of market tree 2089 to its existing bed."""

from hashlib import sha256

import numpy as np
import shapely as sh

from songshan_lawn import TURF, WEST, moves
from stair_paving import contact_cells
from street_clearance import constraints

HOSTS = (223, 224, 225, 356, 357, 358, 3220, 3221)
SOURCE = "ea104ab3c7bd23ee730de94e13f2a6b9605e995290d27bf448bc96c454c8ebe5"
STITCH = "255055c2bec1069657e14a1469cff9b846155ece51913fd02c6dc27109e033f0"


def paired_slope(triangles, grade):
    """The existing odd-child split bisects each long slope on one side.
    Pick the nearest 1 mm height with the parity of the fixed end. Both
    halves then agree exactly with the unsplit edge, including the midpoint.
    """
    result = triangles.copy()
    for toe, end, repeat in (
        ([-6900, 527, -166000], [-10400, 1505, -163500], 4),
        ([-5400, 1242, -166000], [-6000, 1374, -166100], 5),
    ):
        node = np.array(toe)
        half = (node + end) // 2
        hit = (result == node).all(2)
        mid = (result == half).all(2)
        if hit.sum() != repeat or mid.sum() != 2:
            raise ValueError("changed market root junction")
        y = round(float(grade(node[None] / 1000)[0]) * 1000, 3) - 5
        # At a tie keep an even midpoint displacement from the anchor.
        # East target 1369 mm, anchor 1374: choose 1370 with midpoint 1372.
        node[1] = round((y - end[1]) / 2) * 2 + end[1]
        result[hit] = node
        result[mid] = (node + end) // 2
    return result


def tree_bed(site, grade, spec):
    slot = site.index[WEST, 19]
    fan = next(r for r in spec["fans"] if r[:2] == [WEST, 19])
    old = {r[0]: r for r in fan[7] if r[0] in HOSTS}
    if (
        set(old) != {3220, 3221}
        or any(k // 8 in HOSTS for k in fan[6])
        or np.rint(site.forest[2089, :3] * 1000).tolist() != [-6000, 1380, -166100]
    ):
        raise ValueError("changed market tree ownership")
    edge = next(r for r in spec["groundEdges"] if r[:2] == [WEST, 19])
    if any(
        np.isin(moves(raw, stride)[:, 0] // 3, [3220, 3221]).any()
        for raw, stride in [(edge[6], 2), (edge[7], 3)]
    ):
        raise ValueError("occupied market root edge")
    _, x, y, z, q, *_ = site.frames[slot]
    origin = np.rint(np.array([x, y, z]) * 1000).astype(int)
    raw, live = [], []
    for n in HOSTS:
        child = n in old
        _, i = site.face((WEST, 19, 14410, n), derived=child)
        source, ink = site.sample(slot, i)
        if (
            q != 0.001
            or ink != TURF
            or (
                child
                and (
                    site.faces[i]["face"] != 356
                    or len(old[n]) != 3
                    or old[n][1] != source
                    or len(old[n][2]) != 27
                )
            )
        ):
            raise ValueError("stale market tree source")
        raw.append(np.reshape(source, (1, 3, 3)) + origin)
        live.append(np.reshape(old[n][2], (-1, 3, 3)) + origin if child else raw[-1])
    for rows, stamp in [(raw, SOURCE), (live, STITCH)]:
        if sha256(np.vstack(rows).astype("<i4").tobytes()).hexdigest() != stamp:
            raise ValueError("changed market tree contour")
    panels = paired_slope(np.vstack(live), grade)
    faces = sh.polygons(panels[:, :, ::2])
    deck = panels / 1000
    _, delta, _ = constraints(contact_cells(grade, deck), deck)
    if (
        sh.area(faces).sum() != 24345000
        or sh.union_all(faces).area != 24345000
        or abs(delta).max() > 0.015
    ):
        raise ValueError("market tree support")
    spans = np.split(panels, np.cumsum([len(row) for row in live])[:-1])
    all_panels = dict(zip(HOSTS, spans, strict=True))
    direct = {i: v for i, v in all_panels.items() if i not in old and i != 356}
    replace = [
        (row, site.local(slot, all_panels[i] / 1000).ravel().tolist())
        for i, row in old.items()
    ]
    return direct, replace, all_panels

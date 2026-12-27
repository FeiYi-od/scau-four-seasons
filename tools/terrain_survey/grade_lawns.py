# SPDX-License-Identifier: GPL-3.0-only
"""Fit signed campus grass joins before the final street and verge survey."""

import numpy as np
import shapely as sh
from claims import reservations
from engineering_soil import fit as fit_engineering_soil
from entrance_bake import Passage
from grade_surface import Grade
from hongze_slope import fit as fit_hongze
from hongze_soil import fit_lawn as fit_hongze_bed
from lawn_faces import SCALE, Lawn, audit, cover, follow_grade
from mechanical_soil import fit as fit_mechanical
from paving_fillets import west_line
from qilin48_soil import fit_lawn as fit_qilin_bed
from songshan_bed import fit_bed
from songshan_lane import fit as fit_lane
from songshan_lawn import cells

ARCH = "ebc33b3defd0f552"
WENS = "c4d17d1313187fe9"
SOURCES = {
    (ARCH, 12): (
        5551,
        [10, 32, 33, 36, 37, 177],
        [],
        "7ecfb17fb9659805ae914f0f7e21b0302c93ee8fef78a2d7e14959b44ac02b3f",
    ),
    (ARCH, 13): (
        5735,
        [2, 22, 1525, 1526, 1527, 1528, 1542],
        [1542],
        "7253425f41aa842c192bb578a45c408a9c3a063ee46dc4450d604a6702233505",
    ),
    (WENS, 0): (
        0,
        [16, 17, 18, 19, 20, 25, 26, 63, 164, 165, 1107, 1114, 1121, 1122, 1132],
        [63],
        "c1c9a9c5341cebd4ec1bed05620bfa021fe03e8d53aa0a9b10d818083c32b84b",
    ),
    (WENS, 4): (
        2261,
        [0, 1, 45],
        [],
        "3f2b285ac6c2e5976fe9dc7c7c8955e65912b689ab7676f1b0dc9a701d0086a3",
    ),
}


def reconnect(parts, grade, points):
    for panel in parts:
        for deck in panel.values():
            for corner in deck.reshape(-1, 3):
                key = tuple(corner[::2] // 2)
                if key in points:
                    y = points[key]
                    if y is None:
                        y = round((grade(corner[None] / SCALE)[0] - 0.006) * 500) * 4
                    corner[1] = y


def architecture(a, b, grade):
    # The eastern chord had already been cut at x=-1042.1.
    reconnect(
        (a, b),
        grade,
        {
            (-1042500, -111000): None,
            (-1044000, -110800): None,
            (-1042100, -110520): None,
            (-1045000, -111340): 32,
            (-1044700, -110700): 10,
            (-1044600, -108800): 6,
            (-1047600, -109000): 16,
        },
    )
    # Retain the original half-mm height against the unedited paving.
    a[10][0, 0, 1] = 11
    end, mid, _ = b[1542][0]
    start = b[1542][1, 0]
    pivot = a[33][0, 0]
    a[33] = np.vstack((a[33], cells([start, pivot, end, mid])))
    # Face 22 is the other side of the 4.8 m slope from the tree toward the walk.
    first = {k: a[k] for k in (33, 36, 37)}
    opposite = {k: b[k] for k in (2, 22, 1542)}
    follow_grade([first, opposite], grade)
    a.update(first)
    b.update(opposite)
    return {
        12: {
            7: {
                31: ((0, -1), None),
                32: (None, (0, 5)),
                96: (None, (-2, 0)),
                111: ((1, 0), None),
                532: ((-1, 0), None),
            }
        }
    }


def wens(a, b, grade):
    reconnect(
        (a, b),
        grade,
        {
            (-864400, -372000): None,
            (-865100, -371200): None,
            (-864300, -371200): None,
            (-864200, -370300): None,
            (-867400, -370300): None,
            (-870500, -369500): None,
            (-873600, -368600): None,
            (-871900, -367800): 10752,
            (-861200, -372000): 10900,
        },
    )
    left, _, north = a[1132][0]
    # Follow every turn of the opposite strand. Its straight chord formerly
    # cut through five different triangles and left the unpaired north edge.
    turn = a[19][0, 0]
    mid = left + (turn - left) * 17 // 35
    mid[1] = round((grade(mid[None] / SCALE)[0] - 0.006) * 1000) * 2
    a[1132] = cells(
        [
            left,
            north,
            a[164][0, 1],
            b[45][0, 0],
            b[0][0, 1],
            a[18][0, 0],
            a[18][0, 1],
            turn,
            mid,
        ]
    )
    a[1114] = cells([left, mid, turn, a[1114][0, 1], [-1750000, 10740, -736000]])
    a[1107] = cells([*a[1107][0], a[1121][0, 0], a[1122][0, 1]])
    return {
        0: {
            6: {495: ((-1,), None)},
            7: {80: ((1, 1), (1, 0)), 492: (None, (6, 0)), 3363: (None, (11, 4))},
        }
    }


def fit_lawns(mesh, spec):
    site = Passage(mesh)
    frame = site.meta["frame"]
    grade = Grade(mesh, frame, site.grid.reshape(frame["rows"], frame["cols"]))
    areas = {key: Lawn(site, spec, key, source) for key, source in SOURCES.items()}
    receipts = {}
    for page, func, chunks, label, area, limit in (
        (ARCH, architecture, (12, 13), "architecture37", 0.220, 0.048),
        (WENS, wens, (0, 4), "wens22-2", 0.195, 0.016),
    ):
        items = [areas[page, chunk] for chunk in chunks]
        changes = func(*(item.panels for item in items), grade)
        count = sum(item.finish(changes.get(item.key[1])) for item in items)
        adjacent = []
        if page == WENS:
            _, idx = site.face((WENS, 0, 0, 1133))
            adjacent = [
                sh.Polygon(np.rint(site.faces[idx]["p"][:, ::2].astype(float) * SCALE))
            ]
        receipts[label] = dict(audit(items, grade, adjacent, area, limit), added=count)
        window = sh.union_all(np.hstack([cover(o.panels) for o in items]))
        for claim in reservations():
            if page in claim["pages"] or sh.box(
                *(np.asarray(claim["bounds"]) * SCALE)
            ).intersects(window):
                raise ValueError("reserved lawn")
    receipts["songshan1"] = fit_bed(site, spec, grade)
    receipts["songshanLane"] = fit_lane(site, spec, grade)
    receipts["hongze18"] = fit_hongze(site, spec, grade)
    receipts["hongzeBed"] = fit_hongze_bed(site, spec, grade)
    receipts["qilin48Bed"] = fit_qilin_bed(site, spec, grade)
    receipts["mechanical34"] = fit_mechanical(site, spec, grade)
    receipts["engineering33"] = fit_engineering_soil(site, spec, grade, west_line)
    for item in areas.values():
        item.commit(spec)
    return receipts

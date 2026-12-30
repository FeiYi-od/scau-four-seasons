# SPDX-License-Identifier: GPL-3.0-only
"""Rejoin the split lawn south of the west stair of building 18 on Hongze Road."""

from hashlib import sha256

import numpy as np
import shapely as sh
from claims import reservations
from lawn_faces import SCALE, Lawn, cover, measure
from songshan_lawn import TURF, moves

KEY = ("63af8dde86fdf726", 0)
FACES = (1070, 1071, 1090)
SOURCE = (0, FACES, (), "5f2d6eca4c109e54417d74f51d03553c504419093b966712df80f813a6b65c7a")
# The tree at (-763.7, 28.1) already splits 44 into several children.
# Only 1179 and 1180 meet the same corner as the three high copies.
RING = ((6, 6), (8, 8), (43, 43), (1179, 44), (1180, 44))
SHA = "e3eef0266cacc774cf11ea47206223429a8a56100f71f6df3d3b68757a16b541"


def neighbours(site, lawn):
    used = {q // 8 for q in lawn.block[6]} | {row[0] for row in lawn.block[7]}
    used.update(corner // 3 for step in (2, 3) for corner, *_ in moves(lawn.edges[step + 4], step))
    if any(i in used or parent in used for i, parent in RING):
        raise ValueError("claimed Hongze lawn neighbour")
    points = []
    for ordinal, parent in RING:
        k, row = site.face((*KEY, 0, ordinal), derived=ordinal != parent)
        xyz, ink = site.sample(k, row)
        if ink != TURF or site.faces[row]["face"] != parent:
            raise ValueError("changed Hongze lawn neighbour")
        points.append(xyz)
    if sha256(np.asarray(points, dtype="<i2").tobytes()).hexdigest() != SHA:
        raise ValueError("changed Hongze lawn contour")
    return lawn.origin + np.array(points).reshape(-1, 3, 3) * lawn.step


def fit(site, spec, grade):
    lawn = Lawn(site, spec, KEY, SOURCE)
    contour = neighbours(site, lawn)
    target, foot = contour[-1, :2]
    window = sh.union_all(cover(lawn.panels))
    if any(
        KEY[0] in held["pages"] or sh.box(*(np.asarray(held["bounds"]) * SCALE)).intersects(window)
        for held in reservations()
    ):
        raise ValueError("reserved Hongze lawn")

    # Corner 3272 of 1090 already meets child 1180. Keep that weld in
    # the first triangle, checking its former command before retiring it.
    tip = lawn.panels[1090][0, 2]
    if not np.array_equal(tip + [0, -147 * lawn.step, 0], foot):
        raise ValueError("changed Hongze tree bed")
    tip[:] = foot
    stations, before, _ = measure(lawn.panels, grade)
    high = lawn.panels[1090][0, 0].copy()
    ground = grade(target[None] / SCALE)[0]
    if abs(ground - target[1] / SCALE) > 0.021 or high[1] / SCALE - ground < 0.6:
        raise ValueError("changed Hongze grade")

    # The outer points stay fixed. Restore the two full shared
    # edges, including their opposite winding. No vertical skirt or cut.
    for deck in lawn.panels.values():
        at = np.all(deck[0] == high, axis=1)
        if np.count_nonzero(at) != 1:
            raise ValueError("changed Hongze summit")
        deck[0, at] = target
    if not (
        np.array_equal(lawn.panels[1090][0, [2, 0]], contour[-1, [1, 0]])
        and np.array_equal(lawn.panels[1071][0, [2, 0]], contour[1, [2, 1]])
    ):
        raise ValueError("open Hongze lawn")
    copy, after, _ = measure(lawn.panels, grade)
    if not np.array_equal(stations, copy) or np.any(abs(after) > abs(before) + 1e-8):
        raise ValueError("worse Hongze support")
    if lawn.finish({6: {3272: ((-147,), None)}}):
        raise ValueError("new Hongze face")
    lawn.commit(spec)
    return {"corners": 3, "dropMM": int((high[1] - target[1]) / lawn.step), "grade": round(float(ground), 6)}

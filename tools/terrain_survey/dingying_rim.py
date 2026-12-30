# SPDX-License-Identifier: GPL-3.0-only
"""The stone walk at Dingying's east gate and the four asphalt segments.

Both ends of the 22.2 m seam have an existing 8 mm kerb. The strip is
continuous under the eave. Use the stone parent for colour and picking,
without moving the road, adding a walking layer or covering the old face.
"""

from hashlib import sha256

import numpy as np
import shapely as sh
from claims import reservations

PAGE = "d7276bd282ea2425"
EDGES = ((3, 5347, 340), (3, 5347, 341), (4, 5844, 226), (4, 5844, 227), (4, 5844, 212))
SOURCE = "2f3ef2934ab4f3529668c9a64061af512c0b82a9fbc5526a7ca375845843f5a3"
ORIGIN = np.array([-496, -1, 110])


def stitch(records):
    """Use exact millimetres in the stone panel's WSP frame."""
    if sha256(np.asarray(records, dtype="<i4").tobytes()).hexdigest() != SOURCE:
        raise ValueError("changed Dingying road edge, stone or paint")
    edges = np.asarray(records, dtype=np.int64)[:, -9:].reshape(-1, 3, 3)
    a, b, c, d = edges[:4, 0]
    e = edges[3, 1]
    _, z, q = edges[4]
    # Split the 8 mm terminal edge, never a shared road or slab edge.
    # Two upward tiles and four vertical returns in three WSP pairs.
    m = (a + q) // 2
    faces = np.array([[q, b, m], [m, b, a], [q, c, b], [q, z, c], [z, d, c], [z, e, d]])
    opening = sh.Polygon(np.array([a, b, c, d, e])[:, ::2])
    n = np.cross(faces[:, 1] - faces[:, 0], faces[:, 2] - faces[:, 0])
    if (
        not np.array_equal(edges[:4, 1], [b, c, d, e])
        or not np.array_equal([q - a, z - e], [[0, 8, 0], [0, 8, 0]])
        or min(n[:, 0]) <= 0
        or min(n[:, 1]) < 0
        or n[:, 1].sum() != 1_670_000
        or not sh.union_all(sh.polygons(faces[n[:, 1] > 0, :, ::2])).equals(opening)
    ):
        raise ValueError("invalid Dingying kerb")
    return opening, faces


def vacancy(site, opening):
    origin = ORIGIN * 1000
    if any(
        opening.intersects(sh.box(*(np.asarray(r["bounds"]) * 1000 - np.tile(origin[::2], 2))))
        for r in reservations()
    ):
        raise ValueError("reserved Dingying rim")
    # Exclude the high roof and the far background, not steep bank faces.
    lo = np.array([-494.5, -1, 88])
    hi = np.array([-494.4, 1, 110.2])
    for i, (_, x, y, z, q, *_) in enumerate(site.frames):
        centre = np.array([x, y, z])
        if np.any((centre - q * 32768 > hi) | (centre + q * 32768 < lo)):
            continue
        p = site.faces["p"][site.rows(i)]
        hits = p[np.all((p.max(axis=1) >= lo) & (p.min(axis=1) <= hi), axis=1)]
        if len(hits):
            old = np.rint(hits[:, :, ::2].astype(float) * 1000) - origin[::2]
            if np.any(sh.area(sh.intersection(sh.polygons(old), opening)) > 0):
                raise ValueError("occupied Dingying rim")


def panels(site):
    slot = site.index[PAGE, 4]
    if site.frames[slot][1:5] != [*ORIGIN, 0.001] or site.frames[slot][-1]:
        raise ValueError("changed Dingying frame")
    corners = np.memmap(site.capture / "corners.bin", dtype="u1", mode="r", shape=(len(site.faces), 12))
    records = []
    for edge in EDGES:
        i, j = site.face([PAGE, *edge])
        if site.blocks[i][2] != 0:
            raise ValueError("changed Dingying band")
        points = site.local(slot, site.faces["p"][j])
        records.append([*edge, *corners[j], *points.ravel()])
    opening, faces = stitch(records)
    vacancy(site, opening)
    return [(PAGE, 4, 212, faces.reshape(-1, 9).tolist())]


def verify(site):
    from grade_surface import Grade

    page, chunk, face, rows = panels(site)[0]
    frame = site.meta["frame"]
    grade = Grade(site.capture, frame, site.grid.reshape(frame["rows"], frame["cols"]))
    vertices = np.asarray(rows).reshape(-1, 3) / 1000 + ORIGIN
    delta = np.max(abs(grade(vertices) - vertices[:, 1]))
    if delta > 0.015:
        raise ValueError("Dingying walk no longer meets road grade")
    return dict(parent=[page, chunk, face], children=len(rows), m2=0.835, maxVertexMM=round(delta * 1000, 2))


if __name__ == "__main__":
    import json
    import sys
    from pathlib import Path

    from entrance_bake import Passage

    print(json.dumps(verify(Passage(Path(sys.argv[1])))))

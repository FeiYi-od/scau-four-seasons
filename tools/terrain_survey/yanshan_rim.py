# SPDX-License-Identifier: GPL-3.0-only
"""Close the daylight between two grass contours north of Yanshan 5.

The long side is a single edge, even after the old fan on face 51.
The other side has seven 3.4 m stations followed by the topological
return on vertical face 42. None of the existing vertices move.
"""

from hashlib import sha256

import numpy as np
import shapely as sh
from claims import reservations

# Ordered short edges, then the opposite edge. World millimetres, prior to fans.
CONTOUR = ((11, 3848, (21, 22)), (10, 3273, (36, 37, 39, 40, 41, 42, 51)))
SOURCE = "e22e5705f4a4e78050c535460e277bc7bf72a180c754a0f89ffe1bcc2e21c7a3"


def contour(source):
    if sha256(np.asarray(source, dtype="<i4").tobytes()).hexdigest() != SOURCE:
        raise ValueError("changed Yanshan rim source")
    edges = source[:-1, :2]
    chain = np.vstack([edges[:, 0], edges[-1, 1]])
    if not np.array_equal(edges[:, 1], chain[1:]) or not np.array_equal(
        source[-1, 1:], chain[[-1, 0]]
    ):
        raise ValueError("broken Yanshan rim")
    return chain


def bridge(bank):
    """A single fan from the east end would run diagonally across the
    existing depression. Retain a narrow inner rail (two grid units in
    from the chord), pairing each bank station with its own cross-section.
    Split the final edge at its exact 3D midpoint for paired WSP children.
    """
    a, b = bank[[0, -1]]
    axis = np.linspace(a, b, 9)
    rail = np.rint(axis / 2).astype(int) * 2
    rail[1:-1, 2] = np.floor((axis[1:-1, 2] - 4) / 2).astype(int) * 2
    mid = (bank[-2] + b) // 2
    faces = [[a, b, rail[4]]]
    for j in range(1, 4):
        faces.extend([[a, rail[j + 1], rail[j]], [b, rail[8 - j], rail[7 - j]]])
    for j in range(1, 8):
        faces.append([rail[j - 1], rail[j], bank[j]])
        if j > 1:
            faces.append([rail[j - 1], bank[j], bank[j - 1]])
    faces.extend([[rail[7], b, mid], [rail[7], mid, bank[-2]]])
    triangles = np.asarray(faces)
    area2 = np.cross(
        triangles[:, 1] - triangles[:, 0], triangles[:, 2] - triangles[:, 0]
    )[:, 1]
    if (triangles % 2).any() or min(area2) <= 0 or area2.sum() != 2_380_000:
        raise ValueError("folded Yanshan rim")
    return triangles


def close_rim(site, spec, page, turf, points, patches):
    active = {r[1]: r for r in spec["fans"] if r[0] == page}
    rows, nearby = [], []
    slot, parent = site.face((page, 10, 3273, 37))
    for chunk, fragment, ids in CONTOUR:
        for number in ids:
            i, row = site.face((page, chunk, fragment, number))
            if site.frames[i][4] != 0.002 or site.faces[row]["ink"].tolist() != turf:
                raise ValueError("changed Yanshan turf")
            rows.append(row)
        group = active.get(chunk)
        if group:
            edited = {v // 8 for v in group[6]} | {r[0] for r in group[7]}
            if edited.intersection(set(ids) - {51}):
                raise ValueError("occupied Yanshan rim")
        nearby.append(site.faces["p"][site.rows(i)])
    source = np.rint(site.faces["p"][rows].astype(float) * 1000).astype(int)
    bank = contour(source)
    # The pre-existing refinement of #51 is on the other two edges.
    # Do not silently bridge to an old position after a new subdivision.
    chord = site.local(slot, bank[[-1, 0]] / 1000).ravel().tolist()
    prior = active.get(10)
    fan = prior and next((r for r in prior[7] if r[0] == 51), None)
    if (
        not fan
        or len(fan) != 3
        or len(fan[2]) != 27
        or fan[1][3:9] != chord
        or fan[2][3:9] != chord
        or any(row in patches for row in rows)
    ):
        raise ValueError("missing Yanshan bank chord")
    opening = sh.Polygon(bank[:, ::2])
    if any(
        sh.intersects(opening, sh.box(*(np.asarray(r["bounds"]) * 1000)))
        for r in reservations()
    ):
        raise ValueError("reserved Yanshan rim")
    # Include steep ditch faces 41 and 43. A walkable-slope filter
    # would overstate the opening by 0.405 square metres.
    old = np.rint(np.vstack(nearby).astype(float)[:, :, ::2] * 1000)
    footprints = sh.polygons(old)
    coverage = footprints[sh.area(footprints) > 0]
    covered = sh.union_all(coverage[sh.intersects(coverage, opening)])
    tiles = bridge(bank)
    if (opening & covered).area or not sh.union_all(
        sh.polygons(tiles[:, :, ::2])
    ).equals(opening):
        raise ValueError("occupied Yanshan opening")
    points[parent] = slot
    patches[parent] = np.vstack([source[[rows.index(parent)]], tiles]) / 1000

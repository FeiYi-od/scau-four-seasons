# SPDX-License-Identifier: GPL-3.0-only
"""Restore the two dry earth joints north of the Huijing planting strip.

The grass pass moved 88 and 89 to the height of the neighbouring turf.
Earth 26 had shared its first corner with both, and its other end also
straddled 2004. Follow the actual neighbouring corners, retaining each
paving lip. No new top, collision, material, XZ or parent.
"""

from copy import deepcopy
from hashlib import sha256

import huijing_bed
import numpy as np
from claims import reservations
from entrance_bake import Passage
from grade_surface import Grade
from lawn_faces import replace_sides

PAGE, CHUNK = "e28c7efe0b05a4f0", 4
FRAME = [2143, -360, 3, 599, 0.001, 2143, False]
# Includes the triplet, swatch and original index of every incident face.
RINGS = "144e0bc1f752c7a677430163736d3acbd9138596355e7deda231b8484a52a27a"
WEST, EAST = (-2700, 10200), (1500, 8600)
EARTH = [137, 147, 111, 9]


def join(cells, edge):
    """Reconcile only the two surveyed open earth rings on the 1 mm lattice."""
    welds = dict(zip(np.cumsum(edge[6][::2]) - 1, edge[6][1::2], strict=True))
    held = {i: v for i, v in welds.items() if i // 3 in cells}
    if held != {3 * 88 + 2: 8, 3 * 89 + 2: 8} or any(
        k // 3 in cells for k in np.cumsum(edge[7][::3]) - 1
    ):
        raise ValueError("changed Huijing earth edge ownership")
    # The west ring meets grass 89 and earth 2004. The east ring under
    # the pavers meets 26, 14 and 39 at the same original earth level.
    tops = {face: np.asarray(raw).reshape(3, 3).copy() for face, (raw, _) in cells.items()}
    for k, dy in held.items():
        tops[k // 3][k % 3, 1] += dy
    targets = {WEST: tops[2004][2, 1], EAST: tops[26][2, 1]}
    shifts = {}
    for face, top in tops.items():
        if cells[face][1] != EARTH:
            continue
        for i, (x, y, z) in enumerate(top):
            dy = int(targets.get((x, z), y) - y)
            if dy:
                shifts[3 * face + i] = (None, (dy,))
                top[i, 1] += dy
    if shifts != {78: (None, (8,)), 5983: (None, (3,)), 5996: (None, (3,)), 6012: (None, (3,))}:
        raise ValueError("changed Huijing earth heights")
    sides = {}
    for face, corner, other, opposite in (
        (26, 0, 89, 1), (26, 2, 2004, 2), (296, 0, 14, 2), (320, 2, 1994, 1),
    ):
        a = tops[face][[corner, (corner + 1) % 3]]
        b = tops[other][[(opposite + 1) % 3, opposite]]
        dy = b - a
        if np.any(dy[:, ::2]) or (face == 26 and np.any(dy)):
            raise ValueError("unpaired Huijing earth end")
        if face != 26:
            sides[3 * face + corner] = (None, tuple(dy[:, 1].tolist()))
    if sides != {888: (None, (-4, -1)), 962: (None, (-5, -4))}:
        raise ValueError("changed Huijing paving lip")
    return {6: shifts, 7: sides}


def fit(mesh, spec):
    site = Passage(mesh)
    slot = site.index[PAGE, CHUNK]
    (edge,) = [r for r in spec["groundEdges"] if r[:2] == [PAGE, CHUNK]]
    (fan,) = [r for r in spec["fans"] if r[:2] == [PAGE, CHUNK]]
    if (
        site.frames[slot] != FRAME
        or site.blocks[slot][2:] != [0, 830, 2143, 2143]
        or edge[2:5] != [830, 2143, 2145]
        or fan[2:7] != [830, 2143, 2143, 2, []]
        or [r[0] for r in fan[7]] != [2022]
        or any((b["page"], b["chunk"]) == (PAGE, CHUNK) for b in spec["entries"]["blocks"])
    ):
        raise ValueError("changed Huijing earth page")
    for claim in reservations():
        x0, z0, x1, z1 = claim["bounds"]
        if PAGE in claim["pages"] or (x0 <= -334 and x1 >= -384 and z0 <= 613 and z1 >= 603.7):
            raise ValueError("reserved Huijing earth")
    cells = {}
    pts = site.local(slot, site.faces[site.rows(slot)]["p"])
    incident = np.any(np.all(pts[:, :, ::2] == WEST, 2) | np.all(pts[:, :, ::2] == EAST, 2), 1)
    digest = sha256()
    for face in np.flatnonzero(incident).tolist():
        raw, ink = site.sample(*site.face((PAGE, CHUNK, 830, face)))
        digest.update(np.asarray([face, *raw, *ink], "<i4").tobytes())
        cells[face] = raw, ink
    if digest.hexdigest() != RINGS:
        raise ValueError("changed Huijing earth neighbours")
    frame, grid = site.meta["frame"], site.grid.copy()
    for key, _, cm in spec["entries"]["coarse"]:
        grid[key] = cm
    grade = Grade(mesh, frame, grid.reshape(frame["rows"], frame["cols"]))
    points = np.array([[-362.7, 0, 609.2], [-358.5, 0, 607.6], [-353.7, 0, 607.2], [-362.3, 0, 607.2]])
    if not np.allclose(grade(points), [-3.8825, -3.8545, -3.7405, -3.9485], rtol=0, atol=1e-6):
        raise ValueError("changed Huijing earth support")
    changes = join(cells, edge)
    # Publish the paired fan and edge only after every donor and grade
    # check passes, including the neighbouring detail-band stones.
    draft, turf = deepcopy(edge), deepcopy(fan)
    replace_sides(site, slot, draft, {}, changes)
    piece = {"fans": [turf], "groundEdges": [draft], "entries": spec["entries"]}
    footway = huijing_bed.fit(site, piece, grade)
    edge[:], fan[:] = draft, turf
    return {
        "page": PAGE, "chunk": CHUNK, "corners": len(changes[6]),
        "returns": len(changes[7]), "stamp": edge[5], "footway": footway,
    }

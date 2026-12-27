# SPDX-License-Identifier: GPL-3.0-only
"""Rejoin the research building's two turf chains at the original walkway."""

import numpy as np
from arena_chords import signed_faces
from huijing_margin import zipper
from rim_geometry import Unbound

PAGE, CHUNK = "7a7c7765cff82b16", 11
BOUNDS = (892.9, -393.1, 895.1, -386.9)
FRAME = [3171, 878, -8, -414, 0.002]
SOURCE = "9a9ee21fc0384650ad343fdddd204e8d06b55fa756797f35d4438472c2d5438d"
FAN = range(744, 751)
BANK = (1084, 1131, 1200, 1201, 1223, 1304, 1325, 1339, 1343, 1351, 1353, 1354, 1355, 1356, 1358, 1360)


def panels(tape):
    # Include the three untouched pavers in the donor signature. The first
    # two knots of 749 face 1353. Its other end runs under these pavers.
    colours = {i: [153, 183, 97, 4] for i in (*FAN, *BANK)}
    colours.update({i: [174, 170, 153, 0] for i in (111, 113, 115)})
    cells = signed_faces(tape, PAGE, CHUNK, 6102, FRAME, SOURCE, colours)
    cuts = zipper(cells, 2, 15000, 23000, 27000)  # x=893, z=-391..-387
    cuts.update(zipper(cells, 0, 23000, 15000, 15646))  # z=-391, x=893..893.646

    # Join opposite corners of the original bed through the enclosed knot
    # at (894,-392). Its previously draped height pierced paving 111 by
    # 31.8 mm. Only the common interior vertex moves, never a slab or lip.
    midpoint = (np.array(cells[744][0]) + cells[750][0]) // 2
    for face in FAN:
        batch = cuts.setdefault(face, [cells[face].copy()])
        for tri in batch:
            if tri[2][::2] != midpoint[::2].tolist():
                raise Unbound("lost research walkway fan")
            tri[2] = midpoint.tolist()

    result = []
    for face, pieces in sorted(cuts.items()):
        tri = np.asarray(pieces)
        old = np.asarray(cells[face])
        normal = np.cross(tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0])[:, 1]
        if (tri % 2).any() or (normal <= 0).any() or normal.sum() != np.cross(old[1] - old[0], old[2] - old[0])[1]:
            raise Unbound("changed research walkway footprint or 2 mm grid")
        result.append((PAGE, CHUNK, face, tri // 2))
    return result

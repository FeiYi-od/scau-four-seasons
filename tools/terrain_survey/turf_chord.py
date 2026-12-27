# SPDX-License-Identifier: GPL-3.0-only
"""Two photographed openings on the f6df turf. Preserve every top and weld.

The 5 m edge runs from X -109 to -104 at Z -142. The two opposing
fragments meet 2 m along the chord. Just north of the joint, a steep
child of 217 (ny .390) does not participate in ordinary ground welding.
Its neighbours do. Keep the excluded child intact, return both higher
edges to it, and never promote a steep face to ordinary ground.
"""

from hashlib import sha256

import numpy as np

from faculty_edge import anchors, split_sides

PAGE = "f6df3839cfb919c7"
TURF = 0x99B76104
WEST = (PAGE, 7, 3833, 1798)
NORTH = (PAGE, 5, 1114, 2344)
CHORD = ((*WEST, 1331, 1), (*WEST, 1333, 0), (*WEST, 72, 0))
BANK = ((*NORTH, 217, 1), (*WEST, 55, 1))
# CHORD, BANK, then the original tree cut ordinal 2350. Half-mm XYZ.
SOURCE = "e19c3965e2dace410e30b38d070d944fb45ea859c0f664edf9d0f831373ef48d"


def close(blocks, ends, raw, ordinal, ids, chunk, vertex, points, ink, step,
          locked, walls, grade, scale, returns):
    corners = list(anchors(blocks, chunk, ordinal, ids, CHORD + BANK))
    if not corners:
        return np.empty((0, 3), dtype="i8")
    if len(corners) != 5:
        raise ValueError("incomplete turf joint")
    long, left, right, north, east = corners
    faces = np.asarray(corners) // 3
    slot = chunk[north // 3]
    lo, hi = ends[slot] - blocks[slot][-1], ends[slot]
    cut = np.flatnonzero(ordinal[lo:hi] == 2350) + lo
    if (len(cut) != 1 or raw["face"][cut[0]] != 217
            or not np.array_equal(raw["face"][ids[faces]], ordinal[ids[faces]])
            or raw["ink"][cut[0]].tobytes() != TURF.to_bytes(4, "big")
            or np.any(locked[faces]) or np.any(ink[faces] != TURF)
            or np.any(step[faces] != 2)):
        raise ValueError("changed or reserved turf cut")
    native = np.rint(raw["p"][np.r_[ids[faces], cut]].astype(float) * scale).astype("<i4")
    if sha256(native.tobytes()).hexdigest() != SOURCE:
        raise ValueError("changed turf contour")

    short = split_sides([long], vertex, points, ink, chunk, step, locked, walls, grade, scale,
                        ratio=(2, 5), swatches=(TURF, TURF))
    if short.tolist() != [[left, 12, 0], [right, 5, 12]]:
        raise ValueError("changed turf chord")

    # Child edges 2 and 0 oppose the signed bank edges. Use the same
    # grade and attachment checks as ordinary paired returns, locally.
    bank = np.array([north, east])
    for c in bank:
        a, b = vertex[c // 3, [1, 2]]
        if (min(a, b) << 32 | max(a, b)) in walls:
            raise ValueError("closed turf bank")
    patch = np.vstack((points[bank // 3], native[5:]))
    if not np.array_equal(patch[:2, 1:, ::2], patch[2, [[0, 2], [1, 0]], ::2]):
        raise ValueError("displaced turf bank")
    # The retained child uses its parent's fragment, paint and unit.
    owner = np.array([north, east, north]) // 3
    host, u, v = returns(patch, step[owner], locked[owner], ink[owner], grade,
                         np.array([1, 4]), np.array([8, 6]))
    if np.c_[host, u, v].tolist() != [[1, -3, 0], [4, 0, -3]]:
        raise ValueError("changed turf bank")
    return np.vstack((short, np.c_[bank, u, v]))

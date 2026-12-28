# SPDX-License-Identifier: GPL-3.0-only
"""Match the north forecourt and west bank of the Third Teaching Building.

The two captures of each shared edge have different WSP quanta. They
can cross between the ends. Rebuild the finer face on its neighbours'
original 3-D chords. Keep the old openings already fitted to that parent.
"""

from hashlib import sha256

import numpy as np
import shapely as sh
from game_relief import packed
from rim_geometry import SCALE, Unbound, split

BASE = "c3ce87a6f63f027e"
WEST = "16ab5ab8b30be437"
NORTH = "392b4363ceab0055"
BOUNDS = ((-752, -82, -735, -66), (-702, -125, -663, -110))
SOURCE = "68952537059b999846687daaa1d5ce4f6a24fb7928cc6260022d9c015f3bc4f0"

# Fine page + chunk, coarse chunk, then (parent face, donors, rim).
# 0..2 are corners of the parent, 3..5 of the first donor, and 6..8
# of the second. A tuple (u,v,n,d) is the exact n/d point along u-v.
# At crossings stay on the coarser edge up to a shared lattice point
# inside the former overlap. Joining the two ends blindly folds the fan.
COURSES = (
    (WEST, 26, 5, (
        (208, (3204,), (4, 3, 2)),
        (209, (104, 3214), (8, (4, 3, 9, 20), 3, 1, 2, 6)),
        (212, (106, 3219), (0, 5, 4, 7, 2)),
        (215, (3234,), (0, 5, 4, 2)),
        (216, (3234,), (0, 4, (3, 4, 1, 4), 1, 2)),
    )),
    (NORTH, 0, 11, (
        (250, (3934,), (0, 5, 4, 2)),
        (251, (3936,), (0, 1, 4, 3, 2)),
        (254, (3949, 3942), (0, 1, (7, 8, 1, 2), 3, 5)),
        (256, (3952, 3957), ((5, 3, 1, 2), 0, (0, 1, 1, 2), 7, 3)),
        (257, (3907,), (0, 5, (4, 5, 1, 2), 1, 2)),
        (259, (3958, 3957), (0, (5, 3, 1, 4), 5, (7, 8, 1, 2), 1, 2)),
    )),
    (NORTH, 31, 11, (
        (31, (3928,), (5, 1, 2, 3)),
        (32, (3959,), (5, 0, 1, 2, (5, 3, 1, 16))),
        (33, (3960,), (0, (4, 3, 1, 4), 3, 1, 2)),
        (34, (3965,), (5, 4, 1, 2)),
        (35, (3978, 3961), (5, 4, 1, 2, 6)),
        (38, (3967,), (0, 4, 1, 2)),
        (39, (3968,), (5, 0, 1, 2)),
        (40, (3972, 3923), (4, 3, 1, 2, (7, 8, 1, 2))),
    )),
    (NORTH, 61, 20, (
        (71, (2660, 370), (5, 4, 1, 2, 8)),
        (72, (2658, 371), (0, 4, 3, 8, 2)),
        (74, (2669,), (5, 4, 2)),
    )),
    (NORTH, 62, 20, (
        (179, (2679,), (4, 1, 2, 5)),
    )),
)


def knot(corners, ref):
    if isinstance(ref, int):
        return corners[ref]
    a, b, n, d = ref
    step = (corners[b] - corners[a]) * n
    if a // 3 != b // 3 or not 0 < n < d or np.any(step % d):
        raise Unbound("off-edge teaching entrance knot")
    return corners[a] + step // d


def course(faces, rim):
    xyz = np.concatenate(faces)
    ring = np.array([knot(xyz, ref) for ref in rim])
    # No drawing across a neighbouring panel. The re-cut stays within
    # the original 2 mm quantisation envelope, including both ends.
    old = sh.Polygon(faces[0][:, ::2])
    shape = sh.Polygon(ring[:, ::2])
    if not shape.is_valid or sh.is_ccw(shape.exterior) or sh.hausdorff_distance(old, shape) > 4:
        raise Unbound("folded or displaced teaching entrance rim")
    return split(ring[:, ::2], ring[:, 1])


def close(tape):
    """Read both sides and any previous strips before emitting a single cut."""
    signature, changes = [], {}
    blocks = {(r[0], r[1]): k for k, r in enumerate(tape.rows)}
    indices = {}
    bank = None

    def source(page, chunk, face):
        k = blocks.get((page, chunk))
        if k is None or page in tape.reserved or tape.frames[k][6]:
            raise Unbound("unavailable teaching entrance block")
        if k not in indices:
            indices[k] = np.flatnonzero(tape.chunk == k)
        matches = indices[k][tape.order[indices[k]] == face]
        if len(matches) != 1 or tape.parent[matches[0]] != face:
            raise Unbound("changed teaching entrance owner")
        i = int(matches[0])
        prior = tape.patches.get(k, {}).get(i, [])
        signature.append([
            tape.rows[k][:5], tape.frames[k][:5], face, tape.p[i].tolist(), tape.paint[i].tolist(), prior,
        ])
        return i

    for page, chunk, coarse, rows in COURSES:
        for face, donors, rim in rows:
            i = source(page, chunk, face)
            other = [source(BASE, coarse, donor) for donor in donors]
            changes[i] = course(tape.p[[i, *other]], rim)
            if page == WEST and donors == (106, 3219):
                bank = tape.p[other[0], 1], tape.p[other[1], 2]

    # A 10 mm drop at one common corner leaves a dark line when viewed
    # from the west entrance. Stitch to 106's own corner (1.484 m),
    # 6 mm below the survey. Keep the neighbouring terrace untouched.
    if bank is None:
        raise Unbound("missing west bank")
    high, low = bank
    if (
        not np.array_equal(high[::2], low[::2])
        or high[1] - low[1] != 20
        or abs(tape.check(high[None])[0] - high[1]) > 16
    ):
        raise Unbound("changed west bank elevation")
    for page, chunk, faces in ((BASE, 5, (3202, 3218, 3219)), (WEST, 26, (206, 210, 211))):
        for face in faces:
            i = source(page, chunk, face)
            tri = tape.p[i].copy()
            hit = (abs(tri[:, 0] - low[0]) <= 1) & (tri[:, 1] == low[1]) & (tri[:, 2] == low[2])
            if hit.sum() != 1:
                raise Unbound("changed west grass corner")
            tri[hit, 1] = high[1]
            changes[i] = tri[None]

    if len(changes) != 29 or sha256(packed(signature)).hexdigest() != SOURCE:
        raise Unbound("renew the source survey of the teaching entrances")
    for i, triangles in changes.items():
        k = tape.chunk[i]
        frame = tape.frames[k]
        origin = np.rint(np.asarray(frame[1:4]) * SCALE).astype("i8")
        unit = round(frame[4] * SCALE)
        xyz = triangles - origin
        if unit not in (1, 4) or np.any(xyz % unit) or np.any(abs(xyz) > 32767 * unit):
            raise Unbound("teaching entrance outside native frame")
        if tape.rows[k][2] == 1:
            tape.courses[tape.rows[k][0]].add(tape.rows[k][1])
        tape.add(i, xyz // unit)

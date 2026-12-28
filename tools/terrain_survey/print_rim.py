# SPDX-License-Identifier: GPL-3.0-only
"""Join the two surveyed profiles south of the university print centre.

The two long chords on the south side are not the bank profile. One even
crosses it twice between source vertices. A vertical panel would intersect
itself. Reuse both original chains in the two donors' own 4 mm lattice.
"""

from hashlib import sha256

import numpy as np
import shapely as sh
from claims import reservations

PAGE = "30f61ee5cc8d8ed8"
CHUNK, FRAGMENT, HOST = 11, 15566, 236
FRAME = [944, -328, -2, -263, 0.004, 954, False]
PARENTS = (231, 232, 233, 234, HOST)
SOURCE = "6f3fd4c9ad1e2eae77a73b270ba29f26c4d06efa0bd8424304fe44113d307da5"
BOUNDS = (-317.4, -281.8, -288, -280)
REAR = (179, 182, 183, 184, 185, 229, 238, 239, 240, 241, 227, 228)
COURSE = [166, -313, 8, -280, 0.001, 166, False]
REAR_SOURCE = "17ec5f1bece6c54d5946bb874e1a704f454614dc9b522d610b931cd3ab3db801"


def stitch(records):
    """Original front-only repair. Also defines the only two open footprints."""
    if sha256(np.asarray(records, dtype="<i4").tobytes()).hexdigest() != SOURCE:
        raise ValueError("changed print centre turf or lip")
    edges = np.asarray(records, dtype=np.int64)[:, -9:].reshape(-1, 3, 3)
    a, _, e = edges[4]
    b, c, d = edges[1:4, 0]
    # In the 4 mm source lattice C lies above chord AE. Never create a
    # projected midpoint on AE: its half-unit Y is not representable here.
    faces = np.array([[a, c, b], [c, e, d], [a, e, c]])
    n = np.cross(faces[:, 1]-faces[:, 0], faces[:, 2]-faces[:, 0])
    if (
        not np.array_equal(edges[0, 1:], [a, b])
        or not np.array_equal(edges[1:4, 1], [c, d, e])
        or not np.array_equal(2*c-a-e, [0, 257, 0])
        or n[:, 1].tolist() != [31250, 31250, 0]
        or n[2, 2] <= 0
    ):
        raise ValueError("folded print centre bank")
    return faces


def returns(front, rear):
    caps = stitch(front)
    if sha256(np.asarray(rear, dtype="<i4").tobytes()).hexdigest() != REAR_SOURCE:
        raise ValueError("changed print centre reverse edge or paving")
    edges = np.asarray(rear, dtype=np.int64)[:, -9:].reshape(-1, 3, 3)
    # The profiles run in opposite directions. Every new perimeter edge
    # must have its exact reverse, including the common A-B diagonal.
    a, b, end = np.array(front[-1][-9:]).reshape(3, 3)
    _, mid, left = caps[0]
    right = caps[1, 2]
    # The opposite edge of 229 meets faces 227 and 228 at a midpoint
    # 102 mm below its chord. Use the original junction on that side too.
    w, v, u, start = edges[6:10, 1]
    bend = edges[11, 0]
    west = np.array([
        [a, w, b], [a, v, w], [a, bend, v], [bend, u, v], [bend, start, u],
    ])
    _, d, e, f = edges[1:5, 0]
    east = np.array([
        [a, b, left], [b, f, left], [f, mid, left], [f, e, mid],
        [e, right, mid], [e, d, right], [d, end, right],
    ])
    # The tilted paving is on a different lattice. Both ends convert
    # exactly. Keep the deck and the turf tops, closing only the side.
    low = edges[0, [0, 2]]
    high, remainder = np.divmod(edges[-1, 1:] + (np.array(COURSE[1:4])-FRAME[1:4])*1000, 4)
    if remainder.any() or not np.array_equal(high-low, [[0, 21, 0], [0, 16, 0]]):
        raise ValueError("unaligned print centre paving")
    side = np.array([[*low, high[1]], [low[0], high[1], high[0]]])
    turf = np.vstack((west, east))
    projected = sh.polygons(turf[:, :, ::2])
    before = sh.polygons(np.array([edges[5], [a, b, end], *caps[:2]])[:, :, ::2])
    n = np.cross(turf[:, 1]-turf[:, 0], turf[:, 2]-turf[:, 0])
    area = sh.union_all(before)
    if (
        min(n[:, 1]) <= 0 or area.area != sh.area(projected).sum()
        or not area.equals(sh.union_all(projected))
        or any(sh.intersects(sh.box(*BOUNDS), sh.box(*claim["bounds"])) for claim in reservations())
    ):
        raise ValueError("overlapping or reserved print centre bank")
    return side, west, east


def vacancy(site, faces):
    # Check at the finest neighbouring resolution, including steep faces
    # and overlaid objects. The two original openings meet only at C.
    xyz = faces*8 + np.array(FRAME[1:4])*2000
    opening = sh.union_all(sh.polygons(xyz[:2, :, ::2]))
    if opening.area != 2_000_000 or any(
        PAGE in claim["pages"] or sh.intersects(opening, sh.box(*(np.array(claim["bounds"])*2000)))
        for claim in reservations()
    ):
        raise ValueError("reserved or overlapping print centre bank")
    lo = xyz.min((0, 1))/2000 - [0, .5, 0]
    hi = xyz.max((0, 1))/2000 + [0, .5, 0]
    for i, (_, x, y, z, step, *_) in enumerate(site.frames):
        centre = np.array([x, y, z])
        if np.any((centre-step*32768 > hi) | (centre+step*32768 < lo)):
            continue
        p = site.faces["p"][site.rows(i)]
        hits = p[np.all((p.max(1) >= lo) & (p.min(1) <= hi), axis=1)]
        if len(hits):
            plan = np.rint(hits[:, :, ::2].astype(float)*2000)
            if np.any(sh.area(sh.intersection(sh.polygons(plan), opening)) > 0):
                raise ValueError("occupied print centre bank")


def panels(site):
    i = site.index[PAGE, CHUNK]
    j = site.index[PAGE, 12]
    if (site.frames[i] != FRAME or site.blocks[i][2:5] != [0, FRAGMENT, FRAME[0]]
            or site.frames[j] != COURSE or site.blocks[j][2:5] != [0, 16510, COURSE[0]]):
        raise ValueError("changed print centre turf frame")
    ink = np.memmap(site.capture/"corners.bin", dtype="u1", mode="r", shape=(len(site.faces), 12))

    def record(face, chunk=CHUNK, fragment=FRAGMENT):
        block, k = site.face((PAGE, chunk, fragment, face))
        old, _ = site.sample(block, k)
        return [chunk, fragment, face, *ink[k], *old]

    front = [record(f) for f in PARENTS]
    rear = [record(f) for f in REAR] + [record(31, 12, 16510)]
    vacancy(site, stitch(front))
    return [(PAGE, CHUNK, parent, faces.reshape(-1, 9).tolist())
            for parent, faces in zip((179, 229, HOST), returns(front, rear), strict=True)]

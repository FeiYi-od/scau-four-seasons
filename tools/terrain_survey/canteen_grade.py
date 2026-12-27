# SPDX-License-Identifier: GPL-3.0-only
"""Reseat the raised stone return over the final WestGrade at HS-052.

The 92 mm road cut belongs to the drive, not the walking seam. Keep its
outer corners, fit only edges shared with the original raised return or adjoining stone and
issue each subdivision on both sides. Coordinates are half-millimetres.
"""

import math

import numpy as np

from grade_surface import Grade
from west_walks import need, ticks

PAGE = "eae1f3c59df19bc3"
FINE = "71e29a91ebbbfa2b"
# (chunk, fragment, parent, active ordinal, projected corners in decimetres)
COURSE = (
    (15, 5238, 23, 1558, ((-11970, -4410), (-11963, -4301), (-11966, -4358))),
    (15, 5238, 23, 1559, ((-11970, -4410), (-11960, -4245), (-11963, -4301))),
    (15, 5238, 23, 1560, ((-11970, -4410), (-11957, -4188), (-11960, -4245))),
    (19, 12713, 331, 331, ((-11970, -4410), (-11964, -4295), (-11957, -4188))),
    (19, 12713, 336, 336, ((-11964, -4295), (-11961, -4238), (-11957, -4188))),
    (19, 12713, 323, 323, ((-11953, -4246), (-11958, -4302), (-11963, -4301))),
    (19, 12713, 325, 325, ((-11955, -4245), (-11963, -4301), (-11960, -4245))),
    (15, 8041, 3, 3, ((-11963, -4301), (-11955, -4245), (-11953, -4246))),
)
STONE = bytes.fromhex("b5ad9900") * 3


def _faces(d, changes, moves):
    for chunk, first, parent, address, corners in COURSE:
        fine = first == 8041
        block = d.lookup[(FINE if fine else PAGE, chunk, int(fine), first)]
        window = d.slots(block)
        ids = np.flatnonzero(d.order[window] == address)
        need(len(ids) == 1 and d.frames[block][4] == (0.0005 if fine else 0.002), "stale stone lattice")
        slot = int(window.start + ids[0])
        need(d.v["face"][slot] == parent and d.colours[slot].tobytes() == STONE, "changed stone source")
        p = ticks(d.v["p"][slot])
        need(np.array_equal(p[:, ::2], np.array(corners) * 200), "stone footprint changed")
        for j, v in enumerate(p):
            v[1] = changes.get(3 * slot + j, v[1])
            need(tuple(v) not in moves and v[1] % 4 == 0, "conflicting stone adjustment")
        yield slot, p


def _chain(a, b, grade, cut=False):
    # Quantise stations along the original straight edge, never X or Z
    # independently. An odd count preserves paired-child face addresses.
    delta = (b[::2] - a[::2]) // 4
    steps = math.gcd(*delta)
    count = math.ceil(abs(b[2] - a[2]) / 4000) | 1
    stations = np.rint(np.arange(1, count) * steps / count).astype(int)
    p = np.zeros((count - 1, 3), dtype=np.int64)
    p[:, ::2] = a[::2] + 4 * (delta // steps) * stations[:, None]
    # At the two exposed shoulders, interpolate the original 92 mm
    # stone-to-bed cut on the same edge instead of flattening the kerb.
    level = grade(p / 2000)
    if cut:
        level -= 0.092 * stations / steps
    p[:, 1] = np.rint(level * 500).astype(int) * 4
    return np.vstack((a, p, b))


def _strip(first, second):
    # The three rays and the two untouched outside edges share a north
    # corner. Join the next pair in longitudinal order along each ray.
    need(np.array_equal(first[0], second[0]), "split stone root")
    sign = 1 if first[-1, 2] > first[0, 2] else -1
    yield first[0], first[1], second[1]
    i = j = 1
    while i + 1 < len(first) or j + 1 < len(second):
        if j + 1 == len(second) or i + 1 < len(first) and sign * (first[i + 1, 2] - second[j + 1, 2]) < 0:
            yield first[i], first[i + 1], second[j]
            i += 1
        else:
            yield first[i], second[j + 1], second[j]
            j += 1


def _area(mesh):
    a, b, c = mesh.transpose(1, 0, 2)
    return (b[:, 2] - a[:, 2]) * (c[:, 0] - a[:, 0]) - (b[:, 0] - a[:, 0]) * (c[:, 2] - a[:, 2])


def seat(d, changes, moves, splits):
    frame = d.meta["frame"]
    grid = np.memmap(d.folder / "survey.i16", mode="r", dtype="<i2", shape=(frame["rows"], frame["cols"]))
    grade = Grade(d.folder, frame, grid)
    faces = list(_faces(d, changes, moves))
    triples = np.stack([p for _, p in faces])
    residue = grade(triples / 2000) * 2000 - triples[:, :, 1]
    for i, j in ((3, 1), (4, 0), (4, 1), (5, 0), (7, 2)):
        need(abs(residue[i, j] - 184) < 6, "lost recessed drive")
        residue[i, j] = 0
    need(np.max(abs(residue)) <= 5, "lost raised course")

    pending = {}

    def add(i, first, second):
        slot, p = faces[i]
        mesh = np.array(list(_strip(first, second)))
        area = _area(mesh)
        need((area > 0).all() and area.sum() == _area(p[None])[0], "stone footprint mismatch")
        need(slot not in splits and len(mesh) % 2 and len(mesh) <= 127, "conflicting stone fan")
        pending[slot] = mesh

    # Reuse each run on both incident faces, including the two sides of
    # the narrow drive cut. The outer boundary remains wholly unsplit.
    prev = triples[0, [0, 2]]
    for i in range(3):
        p = triples[i]
        need(np.array_equal(prev[-1], p[2]), "separated stone edge")
        line = _chain(p[0], p[1], grade)
        add(i, line, prev)
        prev = line
    a, w, b = triples[3]
    need(
        np.array_equal(prev[[0, -1]], [a, b]) and np.array_equal(triples[4, [0, 2]], [w, b]), "separated drive cut"
    )
    bw = _chain(b, w, grade, cut=True)
    add(3, prev[::-1], bw)
    add(4, bw, triples[4, [2, 1]])

    # L1 face 3 is already a donor to the distant stone course. Share
    # the two coarse edges after lattice alignment; never promote the
    # whole fragment or touch the separate inlays at 981..996.
    p, f, h = triples[5]
    q, h1, c = triples[6]
    need(np.array_equal(h, h1) and np.array_equal(triples[7], [h, q, p]), "misaligned fine stone")
    hp = _chain(h, p, grade, cut=True)
    hq = _chain(h, q, grade)
    add(5, hp, np.array([h, f]))
    add(6, np.array([h, c]), hq)
    add(7, hq, hp)
    splits.update(pending)

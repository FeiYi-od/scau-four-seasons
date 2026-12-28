# SPDX-License-Identifier: GPL-3.0-only
"""The narrow west verge of Qilin North 55 (OSM 969710182).

The grass and the planted edge are one sheet here. Its ridge was as much
as 565 mm above the surveyed ground. Keep the existing dry support, wall
line and all exterior chords. Bind only the two incident fragments.
"""

from hashlib import sha256

import numpy as np
import shapely as sh
from game_relief import packed
from qilin_bank import PAGE, TURF, build, links, verify_footprints
from stair_paving import contact_cells
from street_clearance import constraints

SOURCE = "1659c9c83a229b5a1f58c8519371d150082e9b4ed9a2a48eb3f504b1f8469cf1"
FACES = {
    10: (1, 6, 8, 10, 15, 16, 33, 176),
    11: (*range(69, 83), 84, *range(87, 91), 366, 369, 377, 382, *range(394, 412)),
}
# The displacement ends at this row of ten original survey stations.
RIDGE = {
    (1088300, -559000),
    *((1088400, z) for z in (-563100, -567200, -571300, -575300)),
    *((x, z) for x in (1089300, 1091100) for z in (-563100, -571300)),
    (1090200, -567200),
}
LIP = (1092000, -13474, -575300)
BED = (1092000, -13493, -575300)
END = (1097800, -12900, -575300)
RETURN = (11, 382)


def gather(site):
    colours = np.memmap(site.capture / "corners.bin", dtype="u1", mode="r").reshape(
        -1, 12
    )
    proof, old, paint = [], {}, {}
    for chunk, numbers in FACES.items():
        slot = site.index[PAGE, chunk]
        block, frame = site.blocks[slot], site.frames[slot]
        if block[2] or frame[6] or frame[4] != 0.001:
            raise ValueError("changed Qilin 55 lattice")
        proof.append([block, frame])
        # Also bind the unmodified lawn opposite the terminal return.
        for n in (*numbers, 91) if chunk == 11 else numbers:
            _, r = site.face((PAGE, chunk, block[3], n))
            raw, ink = site.sample(slot, r)
            colour = colours[r].tolist()
            if colour[:4] != ink or (
                bytes(ink) != TURF and bytes(ink[:3]) != b"\xae\xaa\x99"
            ):
                raise ValueError("changed Qilin 55 paint")
            proof.append([n, raw, colour])
            if n != 91:
                old[chunk, n] = np.rint(
                    site.faces[r]["p"].astype(float)[None] * 1000
                ).astype("i8")
                paint[chunk, n] = colour
    stamp = sha256(packed(proof)).hexdigest()
    if stamp != SOURCE:
        raise ValueError("changed Qilin 55 source " + stamp)
    return old, paint


def settle(old, grade):
    """Set every copy of a ridge vertex, on both materials and fragments."""
    aligned = {}
    for k, deck in old.items():
        face = deck.copy()
        vertices = face[0]
        heights = np.rint(grade(vertices / 1000) * 1000).astype(int)
        for p, h in zip(vertices, heights, strict=True):
            if tuple(p[::2]) in RIDGE:
                if not 300 < p[1] - h < 600:
                    raise ValueError("unrecognised Qilin 55 grade")
                p[1] = h - 6
            elif tuple(p) == LIP:
                p[:] = BED
        aligned[k] = face
    return aligned


def matched(old, new):
    original = links(old)
    revised = links(new)
    # The paired copies of every internal edge must agree in XYZ.
    for edge in revised.values():
        if len(edge) == 1:
            continue
        if len(edge) != 2 or not np.array_equal(edge[0][1:], edge[1][1:][::-1]):
            raise ValueError("detached Qilin 55 edge")

    def border(index, moved):
        result = {}
        for key, edge in index.items():
            if len(edge) == 1:
                owner, a, b = edge[0]
                result[key] = (
                    owner,
                    *(BED if moved and tuple(p) == LIP else tuple(p) for p in (a, b)),
                )
        return result

    if border(original, True) != border(revised, False):
        raise ValueError("changed Qilin 55 perimeter")
    if not np.array_equal(new[RETURN][0, [2, 0]], (END, BED)):
        raise ValueError("changed Qilin 55 return")


def prepare(site, grade):
    old, paint = gather(site)
    work = settle(old, grade)
    # Already enclosed by the unlabelled building south of 55. Keep
    # these three faces whole and carry only the shared ridge endpoint.
    enclosed = {k: work.pop(k) for k in ((11, 69), (11, 70), (11, 71))}
    new, count = build(work, grade, endpoints={RETURN: (2, 0, BED[::2])})
    new.update(enclosed)
    matched(old, new)
    area = verify_footprints(old, new)
    p = np.vstack(list(new.values())) / 1000
    forest = np.asarray(site.forest[:, :3], dtype=float)
    zone = sh.union_all(sh.polygons(p[:, :, ::2]))
    if abs(area - 191.99) > 1e-6 or sh.intersects_xy(zone, *forest[:, ::2].T).any():
        raise ValueError("changed Qilin 55 footprint or planting")
    pos, gap, _ = constraints(contact_cells(grade, p), p)
    x, z = pos.T
    # From the N end of the small building to the grass cap behind 55.
    lane = (x >= 1084.5) & (x <= 1089.72) & (z >= -578.9) & (z <= -559.8)
    peak = float(abs(gap[lane]).max())
    if peak > 0.042:
        raise ValueError("unsupported Qilin 55 verge")
    return (
        new,
        paint,
        {
            "parents": len(old),
            "added": sum(len(row) - 1 for row in new.values()),
            "refined": count,
            "maxErrorM": round(peak, 6),
            "source": SOURCE,
        },
    )

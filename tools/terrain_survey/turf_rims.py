# SPDX-License-Identifier: GPL-3.0-only
"""Close two grass collars against their original, undivided f6df chords.

A chord crossing a grade break has an exact XZ knot on the WSP grid,
but its interpolated height need not be representable there. Nearest
rounding opened a row of sub-pixel gaps either side of the new collar.
Keep its triangulation. Bracket each donor height in one signed unit.
"""

from hashlib import sha256

import numpy as np
import shapely as sh

from game_relief import packed
from rim_geometry import SCALE, Unbound, outside, refine, rim_profile, sample, side_faces, split, vertices

HOST = ["f6df3839cfb919c7", 7, 0, 3833, 1798]
# Catalogue entry, ordered native mouths and full first-pass patch.
SITES = {
    "5015eb75c11c63ed": (1331, "4a0422f6502f262dd37ae472dbcb7cc9ca3fef9d49ecfc525d31e28a29a63321"),
    "7725d8d45e610bd5": (1356, "3c5ccd6a643dc24406c61298afd7689d0f20265f4eb450dec8b457450d246ae6"),
}


def bracket(ring, high, outgoing, incoming, unit):
    """Upper side of each cut. Never lower the existing grade or touch a donor."""
    top = np.maximum(high, np.ceil(np.maximum(outgoing, incoming) / unit - 1e-8) * unit)
    if not np.isfinite(top).all() or np.max(top - high) > unit:
        raise Unbound("unrecognised turf grade change")
    top = top.astype("i8")
    low = outside(outgoing, top, unit)
    end = outside(incoming, top, unit)
    p = np.column_stack((ring[:, 0], top, ring[:, 1]))
    sides = side_faces(p // unit, low // unit, end // unit) * unit
    return p, np.vstack([split(ring, top), sides])


def close(tape, sites, done):
    """Resolve and verify only these two already assembled, unmasked openings."""
    for i, row in enumerate(sites):
        key = row[0]
        if key not in SITES:
            continue
        parent, expected = SITES[key]
        loop = vertices(sh.Polygon(np.asarray(row[2]) * SCALE))
        owner, a, b, stamp = tape.locate(i, loop)
        face = owner[1]
        slot = tape.chunk[face]
        frame = tape.frames[slot]
        payload = tape.patches.get(slot, {}).get(face)
        if (stamp != row[1] or tape.rows[slot][:5] != HOST or frame[:5] != [1798, -110, 11, -136, .001]
                or frame[6] or tape.parent[face] != parent or tape.order[face] != parent
                or sha256(packed([row, tape.p[owner].tolist(), payload])).hexdigest() != expected):
            raise Unbound("changed turf collar")
        origin = np.rint(np.asarray(frame[1:4]) * SCALE).astype("i8")
        unit = round(frame[4] * SCALE)
        ring = refine(loop.astype("i8"), unit, tape.bed)
        prior = np.reshape(payload, (-1, 3, 3)) * unit + origin
        cap = prior[:len(ring) - 2]
        heights = {(x, z): y for x, y, z in cap.reshape(-1, 3)}
        level = np.array([heights[tuple(p)] for p in ring])
        if not np.array_equal(cap, split(ring, level)):
            raise Unbound("changed turf triangulation")
        depart, arrive = rim_profile(ring, loop, a, b)
        path, result = bracket(ring, level, depart, arrive, unit)
        top = result[:len(cap)]
        probes = np.vstack([sample(path), top.mean(1)])
        drift = float(np.max(abs(tape.check(probes) - probes[:, 1])) / SCALE)
        if drift > done[key]["drift"] + unit / SCALE or drift > .085:
            raise Unbound("unsupported turf collar")
        done[key].update(faces=len(result), drift=drift)
        payload[:] = ((result - origin) // unit).ravel().tolist()

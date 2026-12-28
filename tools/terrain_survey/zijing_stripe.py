# SPDX-License-Identifier: GPL-3.0-only
"""Restore asphalt under the yellow cross-line at the Zijing Road junction.

A 150 mm L2 line clipped the end of one existing L0 opening. Insetting
both halves on a 2 mm lattice left daylight next to either end of the
paint. Reuse the complete eight-edge asphalt loop, including at distances
where the independently streamed line disappears.
"""

from hashlib import sha256

import numpy as np
import shapely as sh
from game_relief import FACES, packed
from rim_geometry import SCALE, Unbound, lattice_footprints, vertices
from street_clearance import constraints

SITE = "568286d7d4fafb64"
PAVING = ["48a86ba74b82e287", 2, 0, 4065, 1151]
LINE = ["12844d6491a2d9d9", 0, 2, 0, 10]
SOURCE = "a1f31947381b1b82aa798b380eab6a373642279b59689e4e47d221f3d10fead2"
PAINT = "6bef247a99b3985a463739839a11c24a6a133dddd740568945a76bc2baa34604"


def stripe(tape):
    # inspect_scene intentionally keeps only bands 0 and 1. Read the two
    # real L2 triangles, including all corner colours, at the same stage.
    slots = [k for k, r in enumerate(tape.rows) if r[:5] == LINE]
    if len(slots) != 1 or tape.frames[slots[0]] != [10, 815, -4, 477, .0005, 10, False]:
        raise Unbound("changed Zijing stripe frame")
    k = slots[0]
    start, n = sum(r[-1] for r in tape.rows[:k]), tape.rows[k][-1]
    faces = np.fromfile(tape.folder / "visible.bin", FACES, n, offset=start * np.dtype(FACES).itemsize)
    ids = np.fromfile(tape.folder / "ordinals.u32", "<u4", n, offset=4 * start)
    ink = np.fromfile(tape.folder / "corners.bin", "u1", n * 12, offset=12 * start).reshape(n, 12)
    take = np.flatnonzero(np.isin(ids, [4, 5]))
    points = np.rint(faces["p"][take].astype(float) * SCALE).astype("i8")
    if (ids[take].tolist() != [4, 5] or faces["face"][take].tolist() != [4, 5]
            or ink[take].tolist() != [[226, 223, 169, 0] * 3] * 2
            or sha256(packed(points.tolist())).hexdigest() != PAINT):
        raise Unbound("changed Zijing stripe")
    return points


def verify(plate, paint, prior):
    """Check the unchanged five northern pieces and all actual paint crossings."""
    if len(plate) != 6 or not np.array_equal(plate[[0, 2, 3, 4, 5]], prior[3:8]):
        raise Unbound("changed Zijing adjoining asphalt")
    a, b, c = plate.transpose(1, 0, 2)
    if (np.cross(b - a, c - a)[:, 1] <= 0).any():
        raise Unbound("reversed Zijing asphalt")
    _, gap, _ = constraints(paint / SCALE, plate / SCALE)
    if not len(gap) or gap.max() > -.014 or gap.min() < -.016:
        raise Unbound("changed Zijing stripe clearance")


def close(tape, sites, done):
    for i, row in enumerate(sites):
        if row[0] != SITE:
            continue
        poly = sh.Polygon(np.asarray(row[2]) * SCALE)
        ring = vertices(poly)
        if len(ring) != 8:
            raise Unbound("changed Zijing loop")
        owner, a, b, stamp = tape.locate(i, ring)
        host = owner[4]
        k = tape.chunk[host]
        frame = tape.frames[k]
        payload = tape.patches.get(k, {}).get(host)
        identity = [row, tape.p[owner].tolist(), tape.paint[owner].tolist(), payload]
        if (stamp != row[1] or tape.rows[k][:5] != PAVING or frame[:5] != [1151, 783, -2, 439, .002]
                or frame[6] or tape.parent[host] != 650 or tape.order[host] != 650
                or not np.array_equal(a, b) or sha256(packed(identity)).hexdigest() != SOURCE):
            raise Unbound("changed Zijing opening, ownership or grade")
        # Re-run the ordinary dry-cell and occupancy checks over the full
        # ring. Only the verified painted stripe may lie above the old cut.
        tape.clear(i, poly, tape.bed(ring))
        step = round(frame[4] * SCALE)
        origin = np.asarray(frame[1:4]) * SCALE
        # Keep the compiler's canonical start vertex and winding.
        (complete,) = lattice_footprints(poly, step)
        plate, drift = tape.build(complete, step, ring, a, b, step)
        prior = np.asarray(payload).reshape(-1, 3, 3) * step + origin
        verify(plate, stripe(tape), prior)
        if drift > .011 or np.any((plate - origin) % step) or not sh.union_all(
            sh.polygons(plate[:, :, ::2])
        ).equals(poly):
            raise Unbound("unsupported or incomplete Zijing asphalt")
        payload[:] = ((plate - origin) // step).ravel().tolist()
        done[SITE].update(faces=len(plate), area=poly.area / SCALE**2, missing=0., spill=0., drift=float(drift))

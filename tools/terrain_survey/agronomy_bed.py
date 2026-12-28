# SPDX-License-Identifier: GPL-3.0-only
"""The last lawn grid under the north doorway of Agronomy 76.

Two stone panels meet an independent, half-millimetre stair landing.
Neither frame moves. Keep the original exposed grid east of the landing
by cutting its underlying grass triangles just beyond the last stone edge.
"""

from hashlib import sha256
from itertools import pairwise

import numpy as np
from pavement import settle
from rim_geometry import SCALE, Unbound
from street_clearance import constraints

TURF = (
    744,
    745,
    746,
    747,
    749,
    *range(758, 766),
    *range(779, 786),
    788,
    789,
    791,
    796,
    1036,
    1037,
    1038,
    1061,
    1077,
    1108,
    1131,
    1132,
    1367,
    1390,
)
SOURCE = "359a7fb0e9b272a8c0f5bdcb3af32164c6d3749bfadc22936db40f326b60fd55"
JOIN = "47819feb0c6897b62846e4c54d16f47f281952f8544f12dd5576833555a514b7"


def landing(tape):
    page = "3fad3aca5da294bd"
    slots = [i for i, r in enumerate(tape.rows) if r[:2] == [page, 20]]
    if len(slots) != 1 or page in tape.reserved:
        raise Unbound("reserved agronomy stair")
    k = slots[0]
    frame = tape.frames[k]
    hits = np.flatnonzero((tape.chunk == k) & (tape.order == 147))
    if (
        tape.rows[k][2:5] != [1, 1014, 157]
        or frame[:5] != [157, 57, -3, -376, 0.0005]
        or frame[5] < 157
        or frame[6]
        or len(hits) != 1
    ):
        raise Unbound("changed agronomy stair frame")
    i = hits[0]
    if (
        tape.parent[i] != 147
        or tape.paint[i].tolist() != [174, 170, 153, 0] * 3
        or tape.p[i].tolist()
        != [
            [102848, -2304, -741968],
            [102800, -2240, -744000],
            [100714, -1608, -741914],
        ]
    ):
        raise Unbound("changed agronomy stair")
    return tape.p[i] / SCALE


def subdivide(tri):
    """Keep the signed grid edges. Split both faces at the same lattice knot."""
    ring = []
    stations = []
    for a, b in zip(tri, np.roll(tri, -1, axis=0), strict=True):
        ring.append(a)
        if min(a[0], b[0]) < 51430 < max(a[0], b[0]):
            p = a + (b - a) * ((51430 - a[0]) / (b[0] - a[0]))
            if -371610 <= p[2] <= -370900:
                if abs(p[2] - round(p[2])) > 1e-7:
                    raise Unbound("agronomy knot off chord")
                stations.append(len(ring))
                ring.append(np.rint(p).astype(int))
    m = np.array(ring)
    if not stations:
        return m[None]

    def fan(p):
        return [[p[0], a, b] for a, b in pairwise(p[1:])]

    if len(stations) == 1:
        return np.array(fan(np.roll(m, -stations[0], axis=0)))
    i, j = stations
    return np.array(fan(m[i : j + 1]) + fan(np.vstack([m[j:], m[: i + 1]])))


def tuck(tape, src, origin):
    plates = np.array([src[298], src[315], landing(tape)])
    parts = [subdivide(np.rint(src[k] * 1000).astype("i8")) for k in TURF]
    mesh = np.vstack(parts) * 0.001
    tape.check(mesh.reshape(-1, 3) * SCALE)
    fixed = {tuple(p) for p in mesh.reshape(-1, 3) if p[0] > 51.43}
    # West of the plinth, only the identical corner of each incident
    # triangle follows the new height. Never fit through the wall.
    near = mesh[:, :, 0].min(1) >= 50
    new = mesh.copy()
    new[near] = settle(plates, mesh[near], 0.001, fixed)
    diff = mesh[:, :, 1] - new[:, :, 1]
    moved = np.unique(
        np.column_stack([mesh[diff > 1e-6], new[:, :, 1][diff > 1e-6]]), axis=0
    )
    for x, y, z, level in moved:
        new[(mesh == [x, y, z]).all(-1), 1] = level
    raw = np.rint((new - origin) * 1000).astype("<i4")
    normals = np.cross(raw[:, 1] - raw[:, 0], raw[:, 2] - raw[:, 0])
    if (
        len(moved) != 14
        or diff.max() > 0.285001
        or diff.min() < -1e-8
        or np.any(normals[:, 1] <= 0)
        or constraints(plates, new[near])[1].max() > -0.004 + 1e-8
        or sha256(raw.tobytes()).hexdigest() != JOIN
    ):
        raise Unbound("changed agronomy stair clearance")
    cuts = np.split(raw, np.cumsum([len(p) for p in parts])[:-1])
    return zip(TURF, cuts, strict=True)

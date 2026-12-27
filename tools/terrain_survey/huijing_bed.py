# SPDX-License-Identifier: GPL-3.0-only
"""Fit the turf and footway at the measured Huijing residential cut.

This one block has two copies of the radial verge, one clipped to the
apron and one outside it. Use their common vertices, without disturbing
the stair, building plinth, original sill, obstacle or contact grid.
"""

from hashlib import sha256

import numpy as np
from lawn_faces import Lawn, replace_sides
from street_clearance import constraints

KEY = "e28c7efe0b05a4f0", 4
BLOCK = "2533393371b6586ea5bd1785be68c91bf87917793c952d25fa059e3092086fe5"
TURF = (
    830, (85, 2007, 2008, 2009, 2010, 2012, 2014, 2015, 2016, 2020, 2021, 2022),
    (2022,), "086ffa1e458a5fa82d968f02a6e64476fbdf716da0b88fd03e12646e154659e0",
)
# Millimetres in game coordinates. Copy existing grade-aligned source
# corners at the wall. For the middle of the slope and the old fan centre,
# neither draped copy meets the bed. Resample those two from the bed.
BANK = {
    (-362700, -3280, 613000): -3527,
    (-368500, -3310, 613000): -3438,
    (-365600, -3619, 611100): -3718,
    (-365600, -3872, 611100): -3718,
    (-369250, -3510, 612000): -3634,
}
WEST = {
    (-374200, -4106, 609200): -4127,
    (-374600, -4168, 608800): -4186,
    (-373100, -4197, 608100): -4210,
    (-374800, -4347, 604800): -4344,
}
EAST = {
    (-349000, -3650, 606900): -3651,
    (-344300, -3563, 606500): -3566,
    (-339600, -3503, 606200): -3499,
}
TIP = (-366200, -4059, 606900)
COURSE = [301, 302, 303, 307, 308, 309, 319, 321, 323]
# The last tiny earth triangle shares the corner at (-365,607) with turf.
BED = [*range(662, 1487), 1997]


def bank(site, spec):
    lawn = Lawn(site, spec, KEY, TURF)
    covered = set()
    for face, parts in lawn.panels.items():
        for p in parts.reshape(-1, 3):
            v = tuple(p // 2)
            if v in BANK:
                p[1] = 2 * BANK[v]
                covered.add(v)
        if face == 2021:
            # Preserve the earlier grass weld as part of this replacement.
            parts[0, 1, 1] -= 38
        if np.array_equal(parts, lawn.old[face]):
            raise ValueError("unreached Huijing slope face")
    if covered != BANK.keys():
        raise ValueError("missing Huijing slope anchors")
    # The two old ends now coincide. Retire their former 128 mm side.
    corner = 3 * 2021 + 1
    if lawn.finish({6: {corner: ((-19,), None)}, 7: {corner: ((0, -128), None)}}):
        raise ValueError("Huijing lawn budget")
    lawn.commit(spec)


def lower(cap, bed):
    """Clear the original lip at all polygon vertices, not only at turf samples."""
    xz, dy, j = constraints(cap, bed)
    # The unaffected edge has 6.1 mm clearance. Stay within that local
    # envelope while keeping all points outside the interference fixed.
    take = dy > -0.006 + 1e-9
    xz, dy, j = xz[take], dy[take], j[take]
    t = bed[j][:, :, [0, 2]]
    uv = np.einsum("nk,nkj->nj", xz - t[:, 0], np.linalg.inv(t[:, 1:] - t[:, :1]))
    weights = np.c_[1 - uv.sum(1), uv].clip(0, 1)
    required = (dy[:, None] + 0.006) * weights / (weights**2).sum(1)[:, None]
    words = np.rint(bed.reshape(-1, 3) * 1000).astype(int)
    keys, ids = np.unique(words, axis=0, return_inverse=True)
    drop = np.zeros(len(keys))
    np.maximum.at(drop, ids.reshape(-1, 3)[j].ravel(), required.ravel())
    return {tuple(k): int(np.ceil(d * 1000 - 1e-7)) for k, d in zip(keys, drop, strict=True) if d > 1e-9}


def shifts(p, grade):
    controls = np.array([*BANK, *WEST, TIP], dtype=float)
    measured = grade(controls / 1000) * 1000
    if not np.allclose(
        measured, [-3525, -3432.5, -3712.5, -3712.5, -3628.75, -4116, -4176, -4202, -4340, -4015],
        rtol=0, atol=1e-6,
    ):
        raise ValueError("changed Huijing bank controls")
    # One original shared paving corner is 44 mm below the measured foot.
    q = p.copy()
    q[np.all(p == TIP, axis=2), 1] = round(measured[-1])
    # The matching grass corner on 2017 already received its -21 mm weld.
    earth = q[1987:2003]
    for old, y in WEST.items():
        earth[np.all(earth == old, axis=2), 1] = y
    # Follow the lip of the east stone run, including the plate on
    # the neighbouring detail band. Crossings at 1 mm round open again.
    for old, y in EAST.items():
        q[np.all(p == old, axis=2), 1] = y
    if not np.allclose(
        grade(np.asarray(list(EAST)) / 1000), [-3.6455, -3.5585, -3.499],
        rtol=0, atol=1e-6,
    ):
        raise ValueError("changed east footway support")
    cover = q[COURSE] / 1000
    drops = lower(cover, p[BED] / 1000)
    if len(drops) != 46 or max(drops.values()) != 21:
        raise ValueError("changed Huijing turf interference")
    for row, v in zip(q.reshape(-1, 3), p.reshape(-1, 3), strict=True):
        row[1] -= drops.get(tuple(v), 0)
    soil = q[BED] / 1000
    if (
        constraints(cover, soil)[1].max() > -0.006
        or np.max(grade(soil) - soil[:, :, 1]) > 0.026
        or np.abs(grade(cover) - cover[:, :, 1]).max() > 0.0021
    ):
        raise ValueError("Huijing soil or paving no longer meets the ground")
    changes = {}
    for key, dy in enumerate((q[:, :, 1] - p[:, :, 1]).ravel().tolist()):
        if dy:
            changes[key] = (None, (dy,))
    return changes


def fit(site, spec, grade):
    k = site.index[KEY]
    sample = site.faces[site.rows(k)]
    p = np.rint(sample["p"].astype(float) * 1000).astype(int)
    if (
        not np.array_equal(site.ids[site.rows(k)], np.arange(2143))
        or sha256(np.c_[p.reshape(-1, 9), sample["ink"]].astype("<i4").tobytes()).hexdigest() != BLOCK
    ):
        raise ValueError("changed Huijing residential bed")
    # This unmodified edge is the donor across detail levels.
    donor = site.face(("fbb0c1336beeb563", 24, 1455, 0))
    if (
        site.frames[donor[0]] != [6, -345, -4, 601, 0.0005, 6, False]
        or site.sample(*donor) != (
            [10800, 1002, 10400, 1400, 866, 10600, 1400, 868, 11000], [181, 173, 153, 0]
        )
    ):
        raise ValueError("changed Huijing east paver")
    donor = site.face(("fbb0c1336beeb563", 2, 38, 1))
    if (
        site.frames[donor[0]] != [29, -377, -1, 602, 0.0005, 29, False]
        or site.sample(*donor) != (
            [-6000, -7026, 6800, -14000, -7350, 7400, -14000, -7350, 7600], [181, 173, 153, 0]
        )
    ):
        raise ValueError("changed Huijing west paver")
    changes = shifts(p, grade)
    bank(site, spec)
    (edge,) = [r for r in spec["groundEdges"] if tuple(r[:2]) == KEY]
    # The first return follows the cross-page joint from the low side.
    # Paver 304 and earth 5 share both endpoints, at 4 mm separation.
    sides = {
        1 * 3 + 1: (None, (4, 8)),
        304 * 3 + 1: (None, (-4, -4)),
        297 * 3 + 2: (None, (-1, 0)),
        306 * 3 + 2: (None, (0, -2)),
    }
    replace_sides(site, k, edge, {}, {6: changes, 7: sides})
    return {"bank": len(TURF[1]), "corners": len(changes), "turfPoints": 46, "peakTrimMM": 21}

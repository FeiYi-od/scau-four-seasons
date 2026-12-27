# SPDX-License-Identifier: GPL-3.0-only
"""Restore the open side of the grass bank east of Yanshan hall 4.

Four opposing grass edges turn uphill behind the retaining wall. They
share XZ but separate by 362 / 574 / 574 mm before meeting again. Keep
the two profiles, including the existing ground-edge weld at the toe.
"""

from hashlib import sha256

import numpy as np
import shapely as sh

BANK = ("cf5a2af8654481d1", 10, 8254)
PARENTS = [12, 28, 47, 48, 1242, 1259, 1265, 1267]
SOURCE = "8d3039b3fd801ef4f043995481756e393a9b8ccdd562fbd188a8743aec86516d"


def side(a, b, high_a, high_b):
    """Face the lower course. At a tapered end split the opposite upright
    so the two triangles of a fan pair both retain positive surface area.
    """
    if a[1] == high_a[1]:
        m = (b + high_b) // 2
        return [[b, a, m], [m, a, high_b]]
    if b[1] == high_b[1]:
        m = (a + high_a) // 2
        return [[b, a, m], [b, m, high_a]]
    return [[b, a, high_a], [b, high_a, high_b]]


def open_bank(raw, frames, ends, lines, floor, ceiling):
    # Check all detail bands, including differently segmented wall panels.
    # Each WSP origin and its signed 16-bit quantum bound the search.
    bounds = sh.bounds(sh.union_all(lines))
    lo, hi = bounds[:2] - .03, bounds[2:] + .03
    frame = np.asarray([r[1:5] for r in frames])
    centre, span = frame[:, :3], frame[:, 3:] * 32768
    lo = np.insert(lo, 1, floor - .03)
    hi = np.insert(hi, 1, ceiling + .03)
    nearby = ((centre + span >= lo) & (centre - span <= hi)).all(1)
    for k in np.flatnonzero(nearby):
        p = raw["p"][ends[k - 1] if k else 0:ends[k]]
        p = p[((p.max(1) >= lo) & (p.min(1) <= hi)).all(1)].astype(float)
        if not len(p):
            continue
        normal = np.cross(p[:, 1] - p[:, 0], p[:, 2] - p[:, 0])
        vertical = np.abs(normal[:, 1]) <= .08 * np.linalg.norm(normal, axis=1)
        walls = p[vertical & (np.ptp(p[:, :, 1], axis=1) > .001)]
        if len(walls):
            outlines = sh.convex_hull(sh.multipoints(walls[:, :, ::2]))
            if sh.dwithin(lines[:, None], outlines, .03).any():
                raise ValueError("existing Yanshan bank side")


def close_bank(raw, frames, ends, ordinal, k, fan, pending, claims):
    a, x, y, z, step, count, masked = frames[k]
    taken = {q[0] for q in fan[7] + pending} | {q // 8 for q in fan[6]}
    if masked or step != .002 or fan[3:5] != [a, count] or taken.intersection(PARENTS):
        raise ValueError("occupied Yanshan bank")
    ids = np.arange(ends[k - 1] if k else 0, ends[k])
    local = ids[np.isin(ordinal[ids], PARENTS)]
    mm = np.rint(raw["p"][local].astype(float) * 1000).astype("<i4")
    if (
        not np.array_equal(ordinal[local], PARENTS)
        or not np.array_equal(raw["face"][local], PARENTS)
        or not (raw["ink"][local] == [153, 183, 97, 4]).all()
        or sha256(mm.tobytes()).hexdigest() != SOURCE
    ):
        raise ValueError("changed Yanshan bank")
    # Same reversed pairs as the ground-edge pass, ordered from toe to head.
    original = np.rint((mm * .001 - [x, y, z]) / step).astype(int)
    bottom = original[:4].copy()
    top = original[[4, 5, 7, 6]]
    low_edges = np.array([[0, 1], [1, 2], [0, 1], [0, 1]])
    high_edges = np.array([[2, 1], [2, 1], [0, 2], [0, 2]])
    upper = top[np.arange(4)[:, None], high_edges]
    # The generic weld skips edited faces. Preserve its signed 4 mm
    # reconciliation to the same vertex on faces 1242 through 1247.
    bottom[0, 0, 1] = upper[0, 0, 1]
    lower = bottom[np.arange(4)[:, None], low_edges]
    if (
        not np.array_equal(lower[:, :, ::2], upper[:, :, ::2])
        or not np.array_equal(lower[1:, 0], lower[:-1, 1])
        or not np.array_equal(upper[1:, 0], upper[:-1, 1])
        or np.any(upper[:, :, 1] < lower[:, :, 1])
    ):
        raise ValueError("discontinuous Yanshan bank")
    lines = sh.linestrings(lower[:, :, ::2] * step + [x, z])
    if any(sh.intersects(lines, sh.box(*c["bounds"])).any() for c in claims):
        raise ValueError("reserved Yanshan bank")
    open_bank(raw, frames, ends, lines, y + lower[:, :, 1].min() * step, y + upper[:, :, 1].max() * step)
    for i, (low, high) in enumerate(zip(lower, upper, strict=True)):
        patch = np.array([bottom[i], *side(*low, *high)])
        pending.append([PARENTS[i], original[i].ravel().tolist(), patch.ravel().tolist()])

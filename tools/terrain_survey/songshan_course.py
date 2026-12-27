# SPDX-License-Identifier: GPL-3.0-only
"""The original 33 m walk beside the Songshan slope and its east turn."""

from itertools import pairwise

import numpy as np
from rim_geometry import SCALE, Unbound, sample

EAST = "440f30025b9812b5"
ROAD = ((3070, 1), (3071, 0), (3073, 1), (3074, 0), (3076, 1), (3077, 0), (3079, 1), (3080, 0), (3081, 0))
DONORS = (164, 399, 420, 3099, 3100, *(f for f, _ in ROAD))


def course(tape, bank, lawn, curb, side, east, lip, encode):
    """One triangle had ignored all seventeen slope breaks on its two edges.

    Keep each 0.5 mm station in its own source. The 2 mm walk can meet
    them exactly in plan. Close only non-zero vertical rounding differences.
    """
    def emit(slot, owner, faces):
        if owner in tape.patches[slot]:
            raise Unbound("occupied Songshan pavement")
        tape.add(owner, encode(slot, faces))
        page, chunk, level = tape.rows[slot][:3]
        if level:
            tape.courses[page].add(chunk)

    def verify(tri, parent):
        probes = np.vstack([sample(np.array(t)) for t in tri])
        bed = tape.check(probes)
        drift = abs(bed - probes[:, 1])
        # By the rail the coarse grid rises over both actual courses.
        # Follow the stone and asphalt, only if this also reduces the
        # original discrepancy at every sample beyond their local fit.
        src = tape.p[lawn[parent]]
        plane = np.linalg.solve(np.column_stack((src[:, ::2], np.ones(3))), src[:, 1])
        old = np.column_stack((probes[:, ::2], np.ones(len(probes)))) @ plane
        if drift.max() > .15 * SCALE or np.any(drift > np.maximum(abs(bed - old), .055 * SCALE)):
            raise Unbound(f"unsupported Songshan pavement {parent}")

    edge, west, start = tape.p[lawn[164]]
    north = [west]
    for i, j in ROAD:
        a, b = tape.p[lawn[i], [j, (j + 1) % 3]]
        if not np.array_equal(north[-1][::2], a[::2]):
            raise Unbound("changed service road")
        north.append(b)
    south = [start]
    stones = ((curb, side[4], 0), (curb, side[3], 0), (curb, side[2], 0), (curb, side[1], 1),
              (bank, lawn[399], 0), (east[0], east[1][10], 1), (east[0], east[1][9], 0), (lip[0], lip[1][0], 1))
    for slot, i, j in stones:
        right, left = tape.p[i, [j, (j + 1) % 3]]
        lo, hi = south[-1], right // 4 * 4
        if not np.array_equal(left[::2], lo[::2]) or not np.array_equal(hi[::2], right[::2]):
            raise Unbound("changed stone station")
        skirt = []
        if left[1] != lo[1]:
            skirt.append([left, right, lo])
        if right[1] != hi[1]:
            skirt.append([right, hi, lo])
        if skirt:
            emit(slot, i, skirt)
        south.append(hi)
    if not np.array_equal(north[-1], south[-1]) or not np.array_equal(north[-1][::2], edge[::2]):
        raise Unbound("changed east threshold")

    panels = []
    # Only the seventh asphalt span has an extra knot.
    for j, (left, right) in enumerate(pairwise(south)):
        k = j + (j > 6)
        panels.append([left, right, north[k]])
        if j != 7:
            for a, b in pairwise(north[k:k + (3 if j == 6 else 2)]):
                panels.append([right, b, a])
    verify(panels, 164)
    panels.append([west, north[1], tape.p[lawn[3070], 1]])
    emit(bank, lawn[164], panels)

    # At the turn, 420 passes 12 mm below the asphalt midpoint but
    # retains a 4 mm lip at both ends. Join the midpoint and both lips.
    a, b, c = tape.p[lawn[420]]
    low_b, mid, _ = tape.p[lawn[3099]]
    low_a = tape.p[lawn[3100], 1]
    turn = [[a, mid, c], [mid, b, c], [mid, a, low_a], [b, mid, low_b]]
    verify(turn, 420)
    emit(bank, lawn[420], turn)

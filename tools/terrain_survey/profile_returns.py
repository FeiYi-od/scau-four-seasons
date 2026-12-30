# SPDX-License-Identifier: GPL-3.0-only
"""Vertical join between a surveyed edge and an oppositely wound chain.

The caller selects real, unoccupied source edges and a frame they share.
This is a geometry primitive for signed sites, not a proximity search.
"""

import numpy as np
from rim_geometry import Unbound


def crossing(left, right, step):
    """Smallest representable section at an exchange of height order.

    Work in the destination lattice. An exact crossing is a point. For
    a non-integral crossing try only the two bracketing planar stations.
    One half-mm interval must contain both original lines. A coarser
    host can be used only when the actual crossing is representable.
    Connecting successive maxima above and minima below encloses the
    true gap, since max is convex and min is concave. Even at the pinch
    the excess is strictly less than a single grid unit on either side.
    """
    diff = right[0] - left[0]
    count = int(np.gcd(*abs(diff[::2])))
    a, b = (int(abs(pair[0, 1] - pair[1, 1])) for pair in (left, right))
    numerator, denominator = a * count, a + b
    first, remainder = divmod(numerator, denominator)
    choices = []
    for at in range(first, first + 1 + bool(remainder)):
        if not 0 < at < count:
            continue
        y = (count - at) * left[:, 1] + at * right[:, 1]
        lo, hi = min(y) // count, -(-max(y) // count)
        if (hi - lo) * step <= 1:
            # Minimise excess area, then distance to the true crossing.
            area = a * at + b * (count - at) + (hi - lo) * count
            pos = left[0, ::2] + at * (diff[::2] // count)
            choices.append(
                (area, abs(at * denominator - numerator), tuple(pos), hi, lo)
            )
    if not choices:
        raise Unbound("unrepresentable side crossing")
    _, _, pos, hi, lo = min(choices)
    section = left.copy()
    section[:, ::2] = pos
    section[:, 1] = hi, lo
    return section


def join_profiles(chord, chain, step):
    """Project the exact reverse chain and return only vertical triangles.

    Inputs and output use half-mm world integers. Step is the host's
    vertex quantum in those units. Never snap a top or invent a horizontal
    point beside the edge. Refuse a missing or off-grid chain station.
    """
    chord, chain = np.asarray(chord), np.asarray(chain)
    if (
        not isinstance(step, (int, np.integer))
        or step < 1
        or chord.shape != (2, 3)
        or chain.ndim != 2
        or chain.shape[1] != 3
        or len(chain) < 2
        or any(a.dtype.kind != "i" or np.any(a % step) for a in (chord, chain))
    ):
        raise Unbound("off-grid side course")
    u, v = chord.astype("i8") // step
    reverse = chain[::-1].astype("i8") // step
    dx, dy, dz = v - u
    length = dx * dx + dz * dz
    x, _, z = (reverse - u).T
    t = dx * x + dz * z
    if t[0] or t[-1] != length or np.any(np.diff(t) <= 0) or np.any(dx * z != dz * x):
        raise Unbound("not a contiguous reverse edge")
    # Remove a collinear split only if its height is also on the line.
    # The 1 mm and 2 mm courses may otherwise disagree at a half step.
    bend, run = np.diff(reverse[:, 1]), np.diff(t)
    keep = np.r_[True, bend[1:] * run[:-1] != bend[:-1] * run[1:], True]
    t, reverse = t[keep], reverse[keep]
    rise, off = np.divmod(t * dy, length)
    if np.any(off):
        raise Unbound("off-grid chord station")
    lip = reverse.copy()
    lip[:, 1] = u[1] + rise
    stations = []
    for pair in np.stack((lip, reverse), axis=1):
        if (
            stations
            and (pair[0, 1] - pair[1, 1]) * (stations[-1][0, 1] - stations[-1][1, 1])
            < 0
        ):
            stations.append(crossing(stations[-1], pair, step))
        stations.append(pair)
    panels = []
    for i in range(1, len(stations)):
        a, lo = sorted(stations[i - 1], key=lambda p: -p[1])
        b, hi = sorted(stations[i], key=lambda p: -p[1])
        if a[1] != lo[1]:
            panels.append([b, a, lo])
        if b[1] != hi[1]:
            panels.append([b, lo, hi])
    return np.array(panels, dtype="i8").reshape(-1, 3, 3) * step

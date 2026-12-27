# SPDX-License-Identifier: GPL-3.0-only
"""Keep the top of a road seam intact where it crosses another surface.

Coordinates are signed half millimetres. A one-unit weld between a fine
and a coarse slab can lift a third surface through either slab. Protect
the whole incident ring there and use the existing vertical edge return.
"""

import numpy as np
import shapely as sh


def inside(a, b):
    """Strict half-planes of upward triangles. Shared edges have zero area."""
    edges = np.roll(a, -1, axis=1) - a
    # Up on +Y means a clockwise footprint in XZ.
    hit = np.ones(len(a), bool)
    for j in range(3):
        dx = b[:, :, 0] - a[:, j, 0, None]
        dz = b[:, :, 2] - a[:, j, 2, None]
        hit &= (dx * edges[:, j, 2, None] > dz * edges[:, j, 0, None]).any(1)
    return hit


def crossing(points, corners, dy, *, context=()):
    """Return a per-face mask. Don't let a sheltered vertex move anywhere.

    Use an index only for candidate faces. Reject merely adjacent cells,
    and unrelated storeys outside the swept elevation interval (+/-4 mm).
    Other signed ground types can protect a slab without being weldable.
    """
    touched = np.unique(corners // 3)
    guard = np.zeros(len(points), bool)
    if not len(touched):
        return guard
    if len(context):
        points = np.concatenate((points, context))
    low = points.min(1)
    high = points.max(1)
    after = points.reshape(-1, 3)[corners, 1] + dy
    np.minimum.at(low[:, 1], corners // 3, after)
    np.maximum.at(high[:, 1], corners // 3, after)

    def boxes(i):
        return sh.box(low[i, 0], low[i, 2], high[i, 0], high[i, 2])

    tree = sh.STRtree(boxes(touched))
    for start in range(0, len(points), 32768):
        i, j = tree.query(boxes(slice(start, start + 32768)))
        i += start
        j = touched[j]
        accept = (i != j) & ~guard[j] & (low[i, 1] <= high[j, 1] + 8) & (low[j, 1] <= high[i, 1] + 8)
        i, j = i[accept], j[accept]
        same = inside(points[i], points[j]) & inside(points[j], points[i])
        guard[j[same]] = True
    return guard


def separates(points, corners, delta, grade, scale):
    """Find a new unsupported strip *inside* a welded face.

    A split lawn can have perfect corners and still cross a dip in the
    half-metre contact grid. Height is affine on each intersection polygon.
    Compare at the new extrema on every contact triangle. Use the same
    20 cm exposure limit as ground_offsets, with a 20 mm allowance
    for the original soil inset.
    """
    from stair_paving import contact_cells
    from street_clearance import constraints

    # A convex combination of shifts no larger than 20 mm cannot add
    # more than 20 mm of error. Almost all joins just reconcile two LODs.
    affected = np.unique(corners[abs(delta) > 0.02 * scale] // 3)
    if not len(affected):
        return affected
    i = np.searchsorted(affected, corners // 3)
    sel = affected[i.clip(max=len(affected) - 1)] == corners // 3
    before = points[affected] / scale
    after = before.copy()
    after[i[sel], corners[sel] % 3, 1] += delta[sel] / scale
    blocked = []
    for k, face in enumerate(after):
        # Long background panels are not candidates for a local weld.
        if np.ptp(face[:, ::2], axis=0).max() > 64:
            blocked.append(affected[k])
            continue
        deck = face[None]
        xz, gap, _ = constraints(contact_cells(grade, deck), deck)
        mask = abs(gap) > 0.20
        if not mask.any():
            continue
        t = face[:, ::2]
        u = (xz[mask] - t[0]) @ np.linalg.inv(t[1:] - t[0])
        change = face[:, 1] - before[k, :, 1]
        shift = change[0] + u @ (change[1:] - change[0])
        if np.any(abs(gap[mask]) - abs(gap[mask] - shift) > 0.02):
            blocked.append(affected[k])
    return np.asarray(blocked, dtype=np.int64)

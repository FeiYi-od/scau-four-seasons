# SPDX-License-Identifier: GPL-3.0-only
"""Keep an inspected curb when its grass host was retessellated.

An ordinary fan is always locked. A caller can explicitly register a single
directed edge, preserved in its first child. No other edges of that parent
are exposed to the ground weld or to the ordinary return generator.
"""

import numpy as np


def bind(commands, blocks, frames, ends, ordinal, raw, ids, up, scale):
    """Resolve signed parent addresses before the old steep-face filter.

    A steep, obsolete parent can now have an ordinary upward first child.
    Validate that child and its exact projected edge before including it in
    pairing. Host and paint remain those of the immutable original.
    """
    slots = {tuple(row[:2]): i for i, row in enumerate(blocks)}
    owners = {}
    for (page, part, face), (side, old, new) in sorted(commands.items()):
        k = slots[page, part]
        lo, hi = int(ends[k] - blocks[k][-1]), int(ends[k])
        found = np.flatnonzero(ordinal[lo:hi] == face)
        if len(found) != 1 or side not in (0, 1, 2):
            raise ValueError("missing or duplicate curb host")
        index = lo + int(found[0])
        at = ids.searchsorted(index)
        if at >= len(ids) or ids[at] != index or index in owners:
            raise ValueError("ineligible fan curb")
        orig, patch = (np.reshape(row, (3, 3)) for row in (old, new))
        left, right = [side, side-2], [0, 2]
        _, x, y, z, q, *_ = frames[k]
        expected = np.rint((raw["p"][index].astype(float) - [x, y, z]) / q).astype(int)
        n = np.cross(patch[1] - patch[0], patch[2] - patch[0])
        if (not np.array_equal(orig, expected) or not np.array_equal(orig[left][:, right], patch[left][:, right])
                or np.max(abs(orig[left, 1] - patch[left, 1])) * q > .001
                or n[1] <= .5 * np.hypot(n[0], n[2])):
            raise ValueError("fan lost its inspected boundary")
        owners[index] = (side, old, patch[:, 1].tolist(), np.rint(([x, y, z] + patch * q) * scale).astype("i8"))
        up[at] = True
    return owners


def restore(owners, ids, points, i, j, upright, step, locked, ink, beds, grade, returns, paint, neighbour):
    """Run the same return rule on isolated, uniquely reversed edge pairs."""
    faces = ids.searchsorted(list(owners))
    slots = faces * 3 + [item[0] for item in owners.values()]
    a, b = np.isin(i, slots), np.isin(j, slots)
    left = np.r_[i[a], j[b]]
    right = np.r_[j[a], i[b]]
    if (not np.array_equal(np.sort(left), np.sort(slots)) or np.any(upright[a | b]) or
            not np.all(locked[faces]) or np.any(locked[right // 3]) or
            np.any(ink[faces] != paint) or np.any(ink[right // 3] != neighbour)):
        raise ValueError("missing, pre-closed or reassigned fan curb")
    # The original lock excludes these pairs from ordinary returns. Only
    # the signed directed edge participates, never the other two corners.
    paired = dict(zip(left, right, strict=True))
    mate = np.asarray([paired[corner] for corner in slots])
    host = np.asarray([row[3] for row in owners.values()])
    selected = np.r_[faces, mate // 3]
    local = np.vstack((host, points[mate // 3]))
    n = np.arange(len(owners)) * 3
    zero = np.zeros(len(selected), dtype=bool)
    edges, u, v = returns(local, step[selected], zero, ink[selected], grade, n + slots % 3, n + n.size*3 + mate % 3)
    if len(edges) != len(owners):
        raise ValueError("unverified curb height")
    for face, (_, before, after, _) in zip(faces, owners.values(), strict=True):
        if face in beds:
            raise ValueError("two owners of one curb")
        beds[face] = (before, after)
    return np.c_[selected[edges // 3]*3 + edges % 3, u, v]

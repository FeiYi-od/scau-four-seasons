# SPDX-License-Identifier: GPL-3.0-only
"""Resolve surveyed stone / earth crossings smaller than a source quantum.

In the east walk the 5.855 m slab crosses the soil at two thirds of
its length. The exact intersection cannot be encoded on its 2 mm
lattice. One endpoint has a full closed ring of seven copies at two
adjacent levels, equally close to the measured inset. Use the existing
earth corner on all three stones. The normal side pass then has a
tapering step on one side and a completely closed edge on the other.
"""

from hashlib import sha256

import numpy as np
from earth_returns import EARTH, STONE, dry_cells
from edge_cover import crossing

# Original block, signed corner, ordered XYZ of every incident face.
# A re-export or a changed neighbouring course requires a new survey.
TIES = {
    ("1a46c56d7a480428", 6): (347, 1, "8c3d895b541075571387315723346c7f5f9d2b98431b7101d8fa4f76bd547de7"),
}


def fit_ring(fan, material, step, foot):
    """All incident rays must mate in reverse, once, in one dry fan."""
    origin = fan[:, 0]
    if len(fan) < 4 or not np.all(origin[:, ::2] == origin[0, ::2]):
        raise ValueError("incomplete stone ring")
    outward = {tuple(q) for q in fan[:, 1, ::2]}
    inward = {tuple(q) for q in fan[:, 2, ::2]}
    if len(outward) != len(fan) or outward != inward:
        raise ValueError("unpaired radial edge")
    ground = material == EARTH
    hard = material == STONE
    if not (ground.any() and hard.any() and (ground | hard).all()):
        raise ValueError("mixed stone owner")
    target, prior = origin[ground, 1], origin[hard, 1]
    if np.ptp(target) or np.ptp(prior) or abs(target[0] - prior[0]) != step:
        raise ValueError("not a single lattice step")
    if max(abs(float(foot) - origin[:, 1])) > step / 2 + 1e-5:
        raise ValueError("not a surveyed grade tie")
    return (target[0] - prior[0]) // step


def bind(blocks, ends, ids, ordinal, raw, points, vertex, wall, locked, step, grade, mesh, scale):
    moves, amounts = [], []
    for slot, block in enumerate(blocks):
        ref = TIES.get(tuple(block[:2]))
        if not ref:
            continue
        face, corner, stamp = ref
        start, stop = ends[slot] - block[-1], ends[slot]
        batch = np.rint(raw["p"][start:stop].astype(float) * scale).astype("<i4")
        if not np.array_equal(ordinal[start:stop], np.arange(block[-1])):
            raise ValueError("changed stone ordinals")
        center = batch[face, corner]
        rows, where = np.where((batch[:, :, ::2] == center[::2]).all(2))
        if sha256(batch[rows].tobytes()).hexdigest() != stamp:
            raise ValueError("changed stone or opposite earth")
        fan = batch[rows[:, None], (where[:, None] + np.arange(3)) % 3]
        material = raw["ink"][start + rows].copy().view(">u4").ravel()
        side = material == STONE
        index = ids.searchsorted(start + rows[side])
        if not np.array_equal(ids[index], start + rows[side]) or not np.array_equal(
            points[index], batch[rows[side]]
        ):
            raise ValueError("stone already edited")
        corners = index * 3 + where[side]
        key = vertex.ravel()[corners[0]]
        if (
            locked[index].any()
            or np.ptp(step[index])
            or not np.array_equal(np.flatnonzero(vertex.ravel() == key), corners)
            or np.any((wall >> 32 == key) | ((wall & 0xFFFFFFFF) == key))
        ):
            raise ValueError("changed stone ring ownership")
        q = step[index[0]]
        foot = (grade(center[None] / scale)[0] - 0.005) * scale
        dy = fit_ring(fan, material, q, foot)
        delta = np.full(len(corners), dy * q)
        if (
            not dry_cells(mesh, grade.frame, fan, scale).all()
            or crossing(points, corners, delta, context=batch[rows[~side]])[index].any()
        ):
            raise ValueError("obstructed stone ring")
        points.reshape(-1, 3)[corners, 1] += delta
        moves.extend(corners)
        amounts.extend([dy] * len(corners))
    return np.asarray(moves, dtype="i8"), np.asarray(amounts, dtype="i8")

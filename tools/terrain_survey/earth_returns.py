# SPDX-License-Identifier: GPL-3.0-only
"""Preserve the exposed lip where two lattice precisions meet the original earth.

Follow the adjoining course as far as its last supported edge. Earth is a
witness, never a weld target. Neither top, material, collision, tree,
page nor drawing batch changes. Dimensions here are half-millimetres.
"""

import numpy as np

EARTH = 0x89936F09
STONE = 0xB5AD9900


def opposites(vertices, keys, earth, walls):
    """A single, complete, reversed XZ edge. Reject duplicates on either side."""
    empty = np.empty(0, dtype="i8")
    if not len(keys) or not len(earth):
        return empty, empty
    xz = (earth[:, :, 0] << 32) | (earth[:, :, 2] & 0xFFFFFFFF)
    ids = keys.searchsorted(xz).clip(0, len(keys) - 1)
    present = keys[ids] == xz
    k = np.flatnonzero(present & np.roll(present, -1, axis=1))
    a, b = ids.ravel()[k], np.roll(ids, -1, axis=1).ravel()[k]
    code = (np.minimum(a, b) << 32) | np.maximum(a, b)
    data, where, count = np.unique(code, return_index=True, return_counts=True)
    valid = (count == 1) & ~np.isin(data, walls) & (a[where] != b[where])
    where, target = where[valid], data[valid]
    if not len(target):
        return empty, empty

    # Observe locked and unedited neighbours too. Keep only the matched
    # indices from each batch instead of allocating another campus mesh.
    saved = []
    for i in range(0, len(vertices), 65536):
        t = vertices[i : i + 65536]
        u, v = t.ravel(), np.roll(t, -1, axis=1).ravel()
        edge = (np.minimum(u, v) << 32) | np.maximum(u, v)
        j = target.searchsorted(edge).clip(0, len(target) - 1)
        at = np.flatnonzero(edge == target[j])
        saved.append(np.c_[j[at], i * 3 + at])
    if not saved:
        return empty, empty
    pairs = np.vstack(saved)
    key, first, counts = np.unique(pairs[:, 0], return_index=True, return_counts=True)
    left = pairs[first[counts == 1], 1]
    owner = where[key[counts == 1]]
    reverse = vertices.ravel()[left] == b[owner]
    return left[reverse], k[owner[reverse]]


def dry_cells(folder, frame, points, scale):
    """Require dry, uncut cells along the full segment, not only at the ends."""
    cols, rows = frame["cols"], frame["rows"]
    wet = np.unpackbits(np.fromfile(folder / "water.u8", dtype="u1"), bitorder="little")
    cuts = np.unpackbits(np.fromfile(folder / "gaps.u8", dtype="u1"), bitorder="little")
    if len(wet) < cols * rows or len(cuts) < (cols - 1) * (rows - 1):
        raise ValueError("incomplete ground or water mask")
    cells = (points[:, :, ::2] / scale - [frame["x"], frame["z"]]) / frame["cell"]
    lo = np.floor(cells.min(1)).astype("i8")
    hi = np.floor(cells.max(1)).astype("i8")
    valid = (lo >= 0).all(1) & (hi < [cols - 1, rows - 1]).all(1)
    water = wet[: cols * rows].reshape(rows, cols)
    gaps = cuts[: (cols - 1) * (rows - 1)].reshape(rows - 1, cols - 1)
    for k in np.flatnonzero(valid):
        x, z = lo[k]
        X, Z = hi[k]
        if gaps[z : Z + 1, x : X + 1].any() or water[z : Z + 2, x : X + 2].any():
            valid[k] = False
    return valid


def continuous(nodes, seeds):
    """Keep a complete run, stopping at the first missing or rejected edge.

    The measured quantisation change may touch only one slab on a path.
    A half-repaired course is still visible while the player walks past.
    Every segment must independently pass the geometric and dry-bed tests.
    """
    if not len(nodes) or not len(seeds):
        return np.zeros(len(nodes), dtype=bool)
    # Compress the endpoint IDs before following the small, disjoint runs.
    keys, idx = np.unique(nodes, return_inverse=True)
    idx = idx.reshape(nodes.shape)
    found = np.isin(keys, seeds)
    count = -1
    while count != found.sum():
        count = found.sum()
        active = found[idx].any(1)
        found[idx[active]] = True
    return active


def resolve(
    vertices,
    keys,
    earth,
    walls,
    points,
    ink,
    locked,
    step,
    grade,
    shifts,
    sides,
    mesh,
    scale,
    *,
    claimed=None,
):
    """Use the signed slab's local lattice for the entire height difference."""
    i, j = opposites(vertices, keys, earth, walls)
    m, n = (np.where(k % 3 == 2, k - 2, k + 1) for k in (i, j))
    a = i // 3
    take = (ink[a] == STONE) & ~locked[a] & ~np.isin(i, sides)
    if claimed is not None:
        if len(claimed) != len(earth):
            raise ValueError("incomplete earth owners")
        take &= ~claimed[j // 3]
    edge = np.c_[i, m][take]
    stone = points.reshape(-1, 3)[edge]
    soil = earth.reshape(-1, 3)[np.c_[n, j][take]]
    if not np.array_equal(stone[:, :, ::2], soil[:, :, ::2]):
        raise ValueError("unmatched earth corner")
    delta = soil[:, :, 1] - stone[:, :, 1]
    q = step[a[take], None]
    exact = (delta % q == 0).all(1)
    peak = np.abs(delta).max(1)
    valid = exact & (peak > 0) & (peak <= 0.020 * scale)
    # joinGroundEdges splits opposite signs at one common intersection,
    # never into a bow-tie. Both wedges must survive rounding at the owner
    # resolution. Limit the intersection error to half a millimetre per
    # axis even on distant courses.
    cross = np.flatnonzero(valid & (delta.prod(1) < 0))
    if len(cross):
        start, end = stone[cross, 0], stone[cross, 1]
        unit = q[cross]
        da, db = delta[cross].T
        cut = (end - start) * (da / (da - db))[:, None]
        split = unit * np.floor(cut / unit + 0.5)
        valid[cross] &= (np.abs(cut - split) <= 0.0005 * scale).all(1)
        for piece in (split, end - start - split):
            valid[cross] &= (piece[:, ::2] != 0).any(1)
    valid &= np.max(np.ptp(stone[:, :, ::2], axis=1), axis=1) <= 12 * scale
    idx = np.flatnonzero(valid)
    if len(idx):
        idx = idx[dry_cells(mesh, grade.frame, stone[idx], scale)]
    if len(idx):
        floor = grade(stone[idx] / scale) * scale
        low = np.maximum(abs(floor - stone[idx, :, 1]), abs(floor - soil[idx, :, 1]))
        idx = idx[(low <= 0.060 * scale).all(1)]
    ends = vertices.ravel()[edge[idx]]
    idx = idx[continuous(ends, vertices.ravel()[np.asarray(shifts, dtype="i8")])]
    return np.c_[edge[idx, 0], delta[idx] // q[idx]]

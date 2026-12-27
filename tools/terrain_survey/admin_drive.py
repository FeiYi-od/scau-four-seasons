# SPDX-License-Identifier: GPL-3.0-only
"""Fit the two six-metre service drives of the administration building.

The transverse aisle, the long strips (places.landmarks) and the terrace
(terrain743.fore) have different triangulations. Preserve horizontal source
coordinates and side faces. Fit an upper surface AND its centimetre collision
grid in one solve. Only the hidden part of the intersecting aisle is tucked
under the longitudinal strips. The raised red wings remain structural.
"""

from hashlib import sha256

import numpy as np
from garden_walk import X, Z, up
from grade_surface import Grade
from mesh_contacts import half_edges
from scipy import sparse
from scipy.optimize import linprog
from southwest import level
from street_clearance import constraints

# Pages containing pieces of the three original boxes, their slab or curb.
BLOCKS = {
    "c10edcb156120466": [9, 11],
    "fb7d6d8e144dfdd6": [12, 16, 22, 23],
    "4f7a107d1d303500": [0, 2, 5, 6, 10, 11],
    "bb47686de87be47c": [0, 2, 4, 5, 10, 14, 21, 25],
    "45b91c5ab141ebf8": [52, 60],
    "bab3adb59ca1c401": [3, 4, 7, 9],
    "b812104ac1b0d16b": [0, 5, 9, 11, 15, 19, 23],
    "c1ce442dc5c46a27": [2, 3, 4, 5, 6, 7, 8, 9],
    "1448ab442834f4a1": [4, 10, 16, 22, 23, 27, 29, 35],
    "6a16a20a579bdbc2": [0, 1, 2, 3],
    "98844a855e7dbc97": [29, 36, 42, 48],
}
ASPHALT = 0x72757505
BED = [
    0xAEAA9900,
    0xAEAA9964,
    0xAEAA9965,
    0xAEAA9966,
    0xAEAA9967,
    0x99B76104,
    0x797B7705,
    0xB5AD9900,
    ASPHALT,
]
CLEARANCE = 0.012
STATIONS = np.array([1024 / 6, 128 / 65])


def collect(site):
    blocks = [site.index[page, chunk] for page, chunks in BLOCKS.items() for chunk in chunks]
    # Follow the authoring order, independent of which pages are in a capture.
    raw = np.concatenate([np.arange(site.start[i], site.start[i + 1]) for i in blocks])
    a = site.faces[raw]
    p = a["p"].astype(float)
    ink = a["ink"].copy().view(">u4").ravel()
    u, v = abs(p[:, :, 0] - X), p[:, :, 2] - Z
    top = up(p) > 0.00001
    # A cross street shares this paint, but not the 65 m box's dyadic cuts.
    cuts = v * STATIONS[1]
    axis = (np.abs(cuts - np.rint(cuts)) < 0.0021 * STATIONS[1]).all(1)
    lane = (ink == ASPHALT) & (abs(u - 63) < 3.003).all(1) & axis & (abs(v) < 32.503).all(1)
    corner = (
        (ink == ASPHALT)
        & ~lane
        & (abs(v - 17) < 5.504).all(1)
        & (u <= 64.503).all(1)
        & (u.max(1) > 60)
        & (u.min(1) > 50)
    )
    under = (
        np.isin(ink, BED)
        & ~lane
        & ~corner
        & top
        & (abs(u - 63).min(1) < 19)
        & (v.min(1) < 36)
        & (v.max(1) > -40)
    )
    deck = p[lane]
    area = up(deck)
    if (
        len(deck) != 7699
        or corner.sum() != 660
        or (area > 0).sum() != 2513
        or abs(area[area > 0].sum() / 2 - 780) > 0.02
    ):
        raise ValueError("changed source of administration drives")
    signature = sha256()
    for mask in (lane, corner):
        signature.update(site.ids[raw[mask]].astype("<u4").tobytes())
        signature.update(a["p"][mask].astype("<f4").tobytes())
    if signature.hexdigest() != "86e0c6e67a400249cee807840250e38b737058ef2fb78651dde3fd6472c7363e":
        raise ValueError("unexpected administration drive vertices " + signature.hexdigest())
    return p[under], (raw[lane], deck), (raw[corner], p[corner])


def tuck(old, bed):
    """Lower only the part of the intersecting apron inside a drive.
    A shared column is displaced by one amount, including its underside."""
    points = old.reshape(-1, 3)
    roof = old[up(old) > 0]
    # A vertical return can be quantised one lattice step beyond its cap.
    gutter = level(roof, points)
    outer = ~np.isfinite(gutter)
    if outer.any():
        rim = points[outer].copy()
        rim[:, 0] += np.sign(X - rim[:, 0]) * 0.002
        rim[:, 2] += np.sign(Z + 17 - rim[:, 2]) * 0.002
        gutter[outer] = level(roof, rim)
    depth = gutter - level(bed, points) - 0.007
    if not np.isfinite(depth).all() or depth.max() > 0.32:
        raise ValueError("unexpected transverse aisle")
    t = np.clip((abs(points[:, 0] - X) - 60.02) / 2.72, 0, 1)
    result = old.copy()
    result[:, :, 1] -= (np.maximum(0, depth) * t).reshape(-1, 3)
    return result


def weights(t, points):
    uv = np.einsum("nk,nkj->nj", points - t[:, 0], np.linalg.inv(t[:, 1:] - t[:, :1]))
    return np.c_[1 - uv.sum(1), uv].clip(0, 1)


def influence(w, k, n):
    active = w > 1e-8
    return sparse.coo_matrix((w[active], (np.nonzero(active)[0], k[active])), shape=(len(k), n)).tocsr()


def grid_patch(grade):
    f = grade.frame
    if f["cell"] != 2:
        raise ValueError("drive contact spacing changed")
    # Both triangles of each grid cell. Include one row past each endpoint.
    mesh = []
    for centre in (-554, -428):
        x, z = np.meshgrid(np.arange(centre - 8, centre + 10, 2), np.arange(160, 230, 2))
        p = np.stack([x, np.zeros_like(x), z], axis=-1).astype(float)
        k = (x - f["x"]) // 2 + (z - f["z"]) // 2 * f["cols"]
        if grade.index[k].any():
            raise ValueError("drive now has a refined road grid")
        p[..., 1] = grade(p)
        a, b, c, d = [m.reshape(-1, 3) for m in [p[:-1, :-1], p[:-1, 1:], p[1:, :-1], p[1:, 1:]]]
        mesh.extend([np.stack([a, c, b], axis=1), np.stack([c, d, b], axis=1)])
    return np.concatenate(mesh)


def controls(f, xz):
    ij = (xz - [f["x"], f["z"]]) / f["cell"]
    index = np.floor(ij).astype(int)
    i = index[:, 0] + f["cols"] * index[:, 1]
    a, b = (ij - index).T
    d = np.maximum(a + b - 1, 0)
    values = np.column_stack([1 - a - b + d, a - d, b - d, d])
    k = np.column_stack([i, i + 1, i + f["cols"], i + f["cols"] + 1])
    active = np.unique(k[values > 1e-8])
    return active, influence(values, np.searchsorted(active, k), len(active))


def locations(k, f):
    return np.column_stack([f["x"] + k % f["cols"] * 2, np.zeros(len(k)), f["z"] + k // f["cols"] * 2])


def exposed(xz):
    # The two solid stair towers of architecture.build_admin consume the
    # inner half of this stretch. Never use that buried part as a floor.
    x, z = xz.T
    return (abs(x - X) >= 63.26) | (z <= 196.06) | (z >= 214.18)


def share(contact, deck, bed):
    """Rows are intersections of actual triangles, not metre-spaced probes.

    Heights are affine on each intersection polygon. Each demand therefore
    holds over its full area. Unknowns are one lift per source corner, one
    vertical correction per ground node and its absolute value. The latter
    keeps the existing substrate wherever it already fits.
    """
    keys, idx = np.unique(
        np.rint((deck.reshape(-1, 3)[:, ::2] - [X, Z]) * STATIONS).astype(int), axis=0, return_inverse=True
    )
    idx = idx.reshape(-1, 3)
    n = len(keys)
    bottom = np.full(n, -np.inf)
    upper = np.full(n, np.inf)
    np.maximum.at(bottom, idx, level(bed, deck.reshape(-1, 3)).reshape(-1, 3) + CLEARANCE)
    np.minimum.at(upper, idx, deck[:, :, 1] + 0.805)
    if n != 1491 or not np.isfinite(bottom).all() or np.any(upper < bottom):
        raise ValueError("drive no longer meets terrace")
    # At the edge of a crossing, a long triangle can miss the bed's crown.
    surface = deck.copy()
    surface[:, :, 1] = bottom[idx]
    xz, distance, j = constraints(bed, surface)
    use = distance < CLEARANCE
    floor = influence(weights(deck[j[use], :, ::2], xz[use]), idx[j[use]], n)
    demand = CLEARANCE - distance[use]
    # The target grid uses the same diagonal as SurfaceData.height.
    xz, delta, j = constraints(grid_patch(contact), surface)
    take = exposed(xz)
    xz, delta, j = xz[take], delta[take], j[take]
    indices, ground = controls(contact.frame, xz)
    nodes = locations(indices, contact.frame)
    old = contact.grid.ravel()[indices] * 0.01
    native = level(bed, nodes)
    fixed = (nodes[:, 2] < 162) | (nodes[:, 2] > 222)
    target = np.where(fixed | ~np.isfinite(native), old, native + CLEARANCE)
    delta -= ground @ (target - old)
    travel = np.where(fixed, 0.0, 0.144)
    span = influence(weights(deck[j, :, ::2], xz), idx[j], n)
    # Neighbouring stations cannot form a spike over a transverse aisle.
    edge = np.stack((idx.ravel(), np.roll(idx, -1, axis=1).ravel()), axis=1)
    a, b = np.unique(np.sort(edge, axis=1), axis=0).T
    unit = sparse.eye(n, format="csr")
    # LOD boundaries inside the authored strips have T junctions. A point
    # clears the soil only if the two incident versions ALSO agree in Y.
    first, midpoint, last = half_edges(keys, idx).T
    if len(midpoint) != 321:
        raise ValueError("drive subdivision topology changed")
    join = unit[midpoint] - 0.5 * (unit[first] + unit[last])
    difference = unit[a] - unit[b]
    initial = difference @ bottom
    rise = np.linalg.norm((keys[b] - keys[a]) / STATIONS, axis=1) * 0.295
    m = len(indices)
    eye = sparse.eye(m)
    matrix = sparse.bmat(
        [
            [-floor, None, None],
            [span, -ground, None],
            [-span, ground, None],
            [difference, None, None],
            [-difference, None, None],
            [None, eye, -eye],
            [None, -eye, -eye],
        ],
        format="csr",
    )
    # Leave room for 5 mm contact and 1 mm WSP quantisation.
    limit = np.r_[-demand, 0.029 - delta, 0.029 + delta, rise - initial, rise + initial, np.zeros(2 * m)]
    outcome = linprog(
        np.r_[np.ones(n), np.zeros(m), np.full(m, 0.9)],
        matrix,
        limit,
        A_eq=sparse.hstack([join, sparse.csr_matrix((len(midpoint), 2 * m))]),
        b_eq=-(join @ bottom),
        bounds=[
            *zip(np.zeros(n), upper - bottom, strict=True),
            *zip(-travel, travel, strict=True),
            *[(0, 0.144)] * m,
        ],
    )
    if not outcome.success:
        raise ValueError("drive and support constraints disagree: " + outcome.message)
    surface[:, :, 1] = (outcome.x[:n] + bottom)[idx]
    grid = contact.grid.ravel().copy()
    grid[indices] = np.rint((target + outcome.x[n : n + m]) * 100).astype(int)
    shoulders(contact, grid, indices, bed)
    return surface, grid


def shoulders(contact, grid, indices, bed):
    """Meet the existing outer slope over two more control points."""
    _, _, z = locations(indices, contact.frame).T
    for direction in (-1, 1):
        outside = ~np.isin(indices + direction, indices)
        outer = (locations(indices, contact.frame)[:, 0] - X) * direction > 64
        edge = indices[outside & outer & (z > 160) & (z < 220)]
        for offset, weight in [(1, 1.0), (2, 0.5)]:
            i = edge + offset * direction
            h = level(bed, locations(i, contact.frame))
            ok = np.isfinite(h) & (abs(grid[i] * 0.01 - h) < 0.35)
            grid[i[ok]] = np.rint(grid[i[ok]] * (1 - weight) + h[ok] * 100 * weight)


def close_edges(lane, cap, bed):
    """Restore the original 7 cm section. Retain the existing topology and
    extend the bottom below the sloping verge where the box overhangs it."""
    orient = up(lane)
    points = lane.reshape(-1, 3)
    outer = level(lane[orient > 0], points)
    inner = -level(lane[orient < 0] * [1, -1, 1], points)
    target = level(cap, points)
    reach = level(bed, points)
    depth = np.maximum(0.07, target - reach + 0.020)
    ratio = np.clip((outer - points[:, 1]) / np.maximum(outer - inner, 0.0005), 0, 1)
    if not np.isfinite(target + depth + ratio).all() or depth.max() > 0.20:
        raise ValueError("exposed drive return")
    adjusted = lane.copy()
    adjusted[:, :, 1] = (target - depth * ratio).reshape(-1, 3)
    adjusted[orient < 0, :, 1] = (target - depth).reshape(-1, 3)[orient < 0]
    adjusted[orient > 0] = cap
    return adjusted


def commands(site, faces, xyz):
    edits = []
    mounted = np.empty_like(xyz)
    for index, (k, triangle) in enumerate(zip(faces, xyz, strict=True)):
        i = int(np.searchsorted(site.start, k, side="right") - 1)
        page, chunk, _, fragment, *_ = site.blocks[i]
        origin = np.array(site.frames[i][1:4])
        step = site.frames[i][4]
        old, _ = site.sample(i, k)
        local = site.local(i, triangle)
        mounted[index] = local * step + origin
        new = local.ravel().tolist()
        if old != new:
            edits.append([page, chunk, fragment, int(site.ids[k]), old, new])
    return edits, mounted


def fit(site):
    f = site.meta["frame"]
    grade = Grade(site.capture, f, site.grid.reshape(f["rows"], f["cols"]))
    foundation, (lane_faces, lane), (ends, original) = collect(site)
    folded, corner = commands(site, ends, tuck(original, foundation))
    bed = np.concatenate([foundation, corner[up(original) > 0]])
    top = up(lane) > 0
    cap, grid = share(grade, lane[top], bed)
    lane_edits, road = commands(site, lane_faces, close_edges(lane, cap, bed))
    after = Grade(site.capture, f, grid.reshape(grade.grid.shape))
    xz, diff, _ = constraints(grid_patch(after), road[top])
    if np.max(abs(diff[exposed(xz)])) > 0.036 or constraints(bed, road[top])[1].min() < 0.009:
        raise ValueError("quantised administration drive misses its support")
    changed = np.flatnonzero(grid != site.grid)
    if len(changed) > 400 or np.max(abs(grid - site.grid)) > 35:
        raise ValueError("administration shoulder exceeds the source terrace")
    return lane_edits + folded, [[int(k), int(site.grid[k]), int(grid[k])] for k in changed]

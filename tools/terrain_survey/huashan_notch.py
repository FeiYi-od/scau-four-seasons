# SPDX-License-Identifier: GPL-3.0-only
"""Restore turf at Huashan 2 after removal of the old external stair.

huashan_dorms.REMOVED_ENTRIES retires campus.plot.694564808.entry-2.
Its two landing faces (528, 529) used to cover a notch cut into the lawn.
The lake road and the grass were lowered separately. Refit the exposed
grass to the surveyed grade while keeping the path, outer rim and physics.
"""

from collections import Counter

import numpy as np
from scipy.optimize import linprog
from scipy.sparse import coo_matrix, csr_matrix, eye, hstack, vstack

from paved_walks import install, millimetres, read_faces, sidewalk
from stair_paving import triangulate


def restore(lawn, stone):
    """Recover the common corner from the surviving slope, in millimetres."""
    (apex, _, toe), (_, foot, join), (start, _, end) = lawn
    west, east, _ = stone
    if (not np.array_equal(start, apex) or not np.array_equal(join, end)
            or not np.array_equal(east - toe, [0, 328, 0]) or not np.array_equal(west - foot, [0, 328, 0])):
        raise ValueError("different Huashan 2 path or slope")
    fixed = lawn.copy()
    fixed[1, 0] = fixed[2, 1] = toe
    return fixed


def rim(near, far, toe, foot, reverse=False):
    """Two collinear knots keep the bank just beneath the path. Return to
    the old lowered corner at the far end shared with the next parcel.
    """
    if not np.array_equal(far - foot, [0, 328, 0]) or not np.array_equal(near[::2], toe[::2]):
        raise ValueError("mismatched Huashan 2 apron")
    middle = near + (far - near) // np.array([[4], [2]])
    if np.any((far - near)[::2] % 4):
        raise ValueError("unaligned Huashan 2 apron")
    middle[:, 1] -= 4
    chain = np.array([toe, *middle, foot])
    walls = np.array([[near, far, toe], *[[far, v, u] for u, v in zip(chain[:-1], chain[1:], strict=True)]])
    return chain, walls[:, ::-1] if reverse else walls


def partition(source, rims):
    """Split the two sides of each internal edge together. Leave every
    exterior edge beyond the two measured aprons completely untouched.
    """
    xz = source[:, :, ::2]

    def key(a, b):
        return tuple(sorted((tuple(a), tuple(b))))

    sides = Counter(key(a, b) for tri in xz for a, b in zip(tri, np.roll(tri, -1, axis=0), strict=True))
    if sorted(sides.values()) != [1] * 7 + [2] * 10:
        raise ValueError("different Huashan 2 neighbourhood")
    toe = tuple(xz[0, 2])
    fixed, chains = {}, {}
    for (a, b), count in sides.items():
        if count == 1:
            if toe in (a, b):
                chain, = [r for r in rims if key(r[0, ::2], r[-1, ::2]) == (a, b)]
                for row in chain:
                    fixed[tuple(row[::2])] = int(row[1])
                points = chain[1:-1, ::2] if a == toe else chain[-2:0:-1, ::2]
            else:
                for p in (a, b):
                    fixed[p] = np.unique(source[:, :, 1][(xz == p).all(2)]).item()
                continue
        else:
            spacing = 350 if toe in (a, b) else 550
            n = 2 * int(np.ceil((np.linalg.norm(np.subtract(a, b)) / spacing - 1) / 2))
            points = np.linspace(a, b, n + 2)[1:-1]
        chains[a, b], chains[b, a] = points, points[::-1]
    faces, parents = [], []
    for i, tri in enumerate(xz):
        points = list(tri)
        for a, b in zip(tri, np.roll(tri, -1, axis=0), strict=True):
            points.extend(chains.get((tuple(a), tuple(b)), []))
        # Sample interior breaks on the actual half-metre support grid.
        grid = np.meshgrid(*(np.arange(np.ceil(a / 500) * 500, b, 500)
                             for a, b in zip(tri.min(0), tri.max(0), strict=True)))
        grid = np.column_stack([v.ravel() for v in grid])
        d = np.roll(tri, -1, axis=0) - tri
        unit = (grid[:, None] - tri) / np.linalg.norm(d, axis=1)[None, :, None]
        inside = unit[:, :, 0] * d[:, 1] - unit[:, :, 1] * d[:, 0]
        points.extend(grid[inside.min(1) > 90])
        points = np.array(points)
        idx = triangulate(tri * .001, points * .001).simplices
        faces.extend(np.rint(points[idx]).astype(np.int64))
        parents.extend([i] * len(idx))
    xz, ids = np.unique(np.reshape(faces, (-1, 2)), axis=0, return_inverse=True)
    return xz, ids.reshape(-1, 3), np.array(parents), fixed


def fit(source, rims, grade):
    """Minimise absolute residual to the existing ground. Only the fixed
    crest against the raised building terrace needs the steeper gradient.
    """
    xz, ids, parents, fixed = partition(source, rims)
    n = len(xz)
    points = np.c_[xz[:, 0], np.zeros(n), xz[:, 1]]
    target = np.rint(grade(points * .001) * 1000) - 5
    bounds = [(fixed.get(tuple(p)),) * 2 for p in xz]
    uv = xz[ids]
    grad = np.linalg.inv(uv[:, 1:] - uv[:, :1]) @ np.array([[-1, 1, 0], [-1, 0, 1]])
    top = np.linalg.norm(uv - source[0, 0, ::2], axis=2).min(1) < 850
    limit = np.where(top, 1.20, .82)
    rows = []
    for angle in np.arange(16) * np.pi / 8:
        weights = [np.cos(angle), np.sin(angle)] @ grad
        rows.append(coo_matrix((weights.ravel(), (np.repeat(np.arange(len(ids)), 3), ids.ravel())),
                               shape=(len(ids), n)))
    mat = vstack([hstack([vstack(rows), csr_matrix((len(ids) * len(rows), n))]),
                  hstack([eye(n), -eye(n)]), hstack([-eye(n), -eye(n)])])
    result = linprog(np.r_[np.zeros(n), np.ones(n)], A_ub=mat, b_ub=np.r_[np.tile(limit, len(rows)), target, -target],
                     bounds=bounds + [(0, None)] * n, method="highs")
    if not result.success:
        raise ValueError("cannot fit Huashan 2 bank to foot support")
    points[:, 1] = np.rint(result.x[:n])
    slope = np.linalg.norm(np.einsum("ijk,ik->ij", grad, points[ids, 1]), axis=1)
    faces = points[ids].astype(np.int64)
    area = np.cross(faces[:, 1] - faces[:, 0], faces[:, 2] - faces[:, 0])[:, 1]
    if np.any(slope > limit * 1.03 + .01) or area.min() <= 0:
        raise ValueError("steep or folded Huashan 2 bank")
    return faces, parents


def rejoin(surface, blocks, flags, reserved, recipe, grade):
    rows, lawn = read_faces(surface, blocks, [recipe["soil"]], flags, reserved)
    rest, slope = read_faces(surface, blocks, [recipe["slope"]], flags, reserved)
    path, top = read_faces(surface, blocks, [recipe["stone"]], flags, reserved, ink=0)
    fine = sidewalk(surface, blocks, [recipe["neighbour"]], flags, reserved)[0]
    block = surface.chunks[path[0][0]]
    if (any(surface.chunks[k] != block or prior is not None for k, prior, _ in rows + rest)
            or np.isin(surface.ordinal[surface.chunks == block], recipe["retired"]).any()):
        raise ValueError("Huashan 2 still has a stair or a different bank")
    stone = millimetres(top[0]).astype(np.int64)
    base = restore(millimetres(lawn), stone)
    source = np.concatenate((base, millimetres(slope))).astype(np.int64)
    # Source 461 already owns the draped pair 612/613. Keep those
    # ordinals separate for the renderer's original parent lookup.
    toe = stone[1] - [0, 4, 0]
    left, west = rim(stone[1], stone[0], toe, source[1, 1])
    # The L1 kerb ends half a millimetre above the coarser stone. Reach
    # that face on the 1 mm lattice without opening a second pinhole.
    near = np.rint(fine[2] * 2000).astype(np.int64)
    if not np.array_equal(near - stone[1] * 2, [0, 1, 0]):
        raise ValueError("different Huashan 2 fine landing")
    right, east = rim((near + 1) // 2, millimetres(fine[0]), toe, source[3, 1], True)
    walls = np.concatenate((west, east))
    normals = np.cross(walls[:, 1] - walls[:, 0], walls[:, 2] - walls[:, 0])
    if np.any(normals[:, 1]) or np.any(normals @ (source[0, 0] - toe) <= 0):
        raise ValueError("folded Huashan 2 return")
    faces, parents = fit(source, [left, right], grade)
    first = parents < len(base)
    install(surface, rows, faces[first] * .001, parents[first])
    other = np.concatenate((faces[~first], east))
    install(surface, rest, other * .001, np.r_[parents[~first] - len(base), np.zeros(len(east), int)])
    kerb = np.concatenate(([stone], west))
    install(surface, path, kerb * .001, np.zeros(len(kerb), dtype=int))
    return {"turfFaces": len(faces), "kerbSides": len(walls), "retired": recipe["retired"]}

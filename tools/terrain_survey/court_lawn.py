# SPDX-License-Identifier: GPL-3.0-only
"""Restore the exposed shoulder of Huashan's d03 stone court.

The original WSP cut was wider than the two installed paving meshes. The
capsule follows the half-metre road grade there, but several lawn triangles
bridge the bend at z=-306 and others still descend into the old trench.
Refit the original grass parents after the d03.1 entrance pass. Keep those
children as the input; never edit the street, survey or contact layers.
"""

from collections import Counter

import numpy as np
import shapely as sh
from scipy.spatial import Delaunay

from paved_walks import install, millimetres, read_faces, settle
from review_plantings import inside_box, planes
from street_clearance import constraints

# Four open ends inside the footprint of the transverse stone path. All
# other perimeter coordinates are shared with unedited ground and fixed.
RAIL = {(-1165400, -291100), (-1162000, -290800), (-1160500, -290700), (-1157200, -290200)}


def partition(source, grade):
    coords = millimetres(source[:, :, ::2])
    sides = Counter(
        tuple(sorted((tuple(a), tuple(b))))
        for tri in coords
        for a, b in zip(tri, np.roll(tri, 1, axis=0), strict=True)
    )
    border = {v for edge, n in sides.items() if n == 1 for v in edge}
    if max(sides.values()) != 2 or not RAIL <= border:
        raise ValueError("different d03 cut boundary")
    border -= RAIL
    chains = {}
    for (a, b), count in sides.items():
        rail = (a in RAIL or b in RAIL) and min(a[1], b[1]) >= -291300
        if count != 2 and not rail:
            continue
        # Add pairs so each parent retains an odd number of children.
        length = np.linalg.norm(np.subtract(a, b)) * 0.001
        n = 2 * int(np.ceil((length / 0.45 - 1) * 0.5))
        chain = np.linspace(a, b, n + 2)[1:-1]
        chains[a, b] = chain
        chains[b, a] = chain[::-1]
    result, parent, locked = [], [], []
    for i, (tri, old) in enumerate(zip(coords, source, strict=True)):
        pts = list(tri)
        for a, b in zip(tri, np.roll(tri, -1, axis=0), strict=True):
            pts.extend(chains.get((tuple(a), tuple(b)), ()))
        # Interior samples coincide with the support field. Do not put a
        # second point less than 90 mm from an already sampled edge.
        lo, hi = tri.min(0), tri.max(0)
        x, z = np.meshgrid(*(np.arange(np.ceil(a / 500) * 500, b, 500) for a, b in zip(lo, hi, strict=True)))
        grid = np.column_stack([x.ravel(), z.ravel()])
        d = np.roll(tri, -1, axis=0) - tri
        h = (grid[:, None] - tri) / np.linalg.norm(d, axis=1)[None, :, None]
        inside = h[:, :, 0] * d[:, 1] - h[:, :, 1] * d[:, 0]
        pts.extend(grid[inside.min(1) > 90])
        pts = np.array(pts)
        axes = tri[1:] - tri[0]
        uv = np.rint((pts - tri[0]) @ np.linalg.inv(axes) * 2**28) / 2**28
        faces = Delaunay(uv @ (axes * [1, -1])).simplices if len(pts) > 3 else np.array([[0, 1, 2]])
        out = np.zeros((len(pts), 3))
        out[:, ::2] = np.rint(pts) * 0.001
        out[:, 1] = np.round(grade(out) - 0.005, 3)
        fixed = [k for k, corner in enumerate(tri) if tuple(corner) in border]
        out[fixed] = old[fixed]
        locked.extend(old[fixed])
        result.extend(out[faces])
        parent.extend([i] * len(faces))
    return np.array(result), np.array(parent), np.array(locked)


def measure(mesh, grade):
    """Read the same unpaved strip that the route crosses beside the kerb."""

    x, z = np.meshgrid(np.arange(-1162.20, -1158.75, 0.1), np.arange(-307.9, -295.7, 0.1))
    points = np.stack([x, 0 * x, z], axis=2).reshape(-1, 3)
    i, j = sh.STRtree(sh.polygons(mesh[:, :, ::2])).query(sh.points(points[:, ::2]), predicate="intersects")
    if len(np.unique(i)) != len(points):
        raise ValueError("missing d03 lawn")
    plane = planes(mesh)
    ground = grade(points)
    y = np.einsum("ij,ij->i", plane[j], np.c_[points[i, ::2], np.ones(len(i))])
    return float(np.max(abs(y - ground[i])))


def restore(surface, blocks, flags, reserved, groups, grade, meshes):
    rows, source = read_faces(surface, blocks, groups, flags, reserved)
    if len(source) != 100 or len(rows) != 66:
        raise ValueError("different d03 entry fit")
    deck = []
    for t in meshes:
        t = t[inside_box(t, [-1175, -5, -315], [-1147, 4, -283])]
        normal = np.cross(t[:, 1] - t[:, 0], t[:, 2] - t[:, 0])
        deck.append(t[normal[:, 1] > 0.5 * np.linalg.norm(normal, axis=1)])
    paving = np.concatenate(deck)
    # The only original corners released at the open end lie under stone.
    rail = np.array(sorted(RAIL)) * 0.001
    if not sh.covered_by(
        sh.points(rail), sh.union_all(sh.polygons(paving[:, :, ::2]), grid_size=0.001)
    ).all():
        raise ValueError("missing stone over the d03 boundary")
    mesh, parent, locked = partition(source, grade)
    cross = np.cross(mesh[:, 1] - mesh[:, 0], mesh[:, 2] - mesh[:, 0])[:, 1]
    if cross.min() <= 0.001 or not np.all(np.bincount(parent) % 2):
        raise ValueError("folded d03 lawn")
    fitted = settle(locked, mesh, paving, grade, [], slope_limit=0.81)
    before, after = (measure(a, grade) for a in (source, fitted))
    clearance = -float(constraints(paving, fitted)[1].max())
    if not 0.77 < before < 0.82 or after > 0.055 or clearance < 0.010:
        raise ValueError("d03 slope disagrees with paving or support")
    install(surface, rows, fitted, parent)
    return dict(
        parents=len(rows),
        added=len(fitted) - len(source),
        beforeM=round(before, 6),
        afterM=round(after, 6),
        clearanceM=round(clearance, 6),
    )

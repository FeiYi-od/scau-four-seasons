# SPDX-License-Identifier: GPL-3.0-only
"""Fit selected source pavement to the mounted walk surface, including its two verges.

Shared edges are sampled once in their common 2 mm lattice. Insert
interior knots only at measured extrema against the actual 0.5 m contact
triangles. A flat ribbon needs no extra triangles. Retain parent order.
"""

from collections import defaultdict

import numpy as np
import shapely as sh
from stair_paving import chain, contact_cells, triangulate
from street_clearance import constraints

Q = .002


def key(point):
    return tuple(np.rint(point[::2] * 2000).astype(int))


def triangle(grade, original, ends, stations, fit, *, bank=False):
    edge = original[:, ::2]
    points = np.vstack([edge, stations]) if stations else edge
    if fit:
        cells = contact_cells(grade, original[None])
        inside = sh.Polygon(edge).buffer(-.20 if bank else -.035)
    for _ in range(36):
        xz = points.copy()
        xz[3:] = np.rint(xz[3:] / Q) * Q
        xyz = np.c_[xz[:, 0], np.zeros(len(xz)), xz[:, 1]]
        xyz[:3] = ends
        if len(points) > 3:
            xyz[3:, 1] = Q * np.rint(grade(xyz[3:]) / Q)
            patch = xyz[triangulate(edge, points).simplices]
        else:
            patch = xyz[None]
        n = np.cross(patch[:, 1] - patch[:, 0], patch[:, 2] - patch[:, 0])
        if len(patch) % 2 != 1 or len(patch) > 127 or np.any(n[:, 1] < 1e-6):
            raise ValueError("folded driveway panel")
        if not fit:
            return patch
        pos, delta, _ = constraints(cells, patch)
        error = np.where(sh.contains_xy(inside, *pos.T), abs(delta), 0)
        if error.max() <= (.019 if bank else .005):
            return patch
        point = pos[error.argmax()]
        if np.linalg.norm(points - point, axis=1).min() < (.075 if bank else .012):
            return patch
        points = np.vstack([points, point])
    raise ValueError("unresolved driveway bend")


def profile(grade, faces, active, hard, asphalt):
    """One reverse chain per edge. Hold the old cross street at both ends."""
    keys, boundary = {}, set()
    for i in active:
        a = faces[i]
        for u, v in zip(a, np.roll(a, -1, axis=0), strict=True):
            keys[key(u)] = u
            boundary.add(tuple(sorted((key(u), key(v)))))
    anchors, sides = defaultdict(list), set()
    for i in hard - active:
        a = faces[i]
        for u, v in zip(a, np.roll(a, -1, axis=0), strict=True):
            if key(u) in keys:
                anchors[key(u)].append((i not in asphalt, u[1]))
            sides.add(tuple(sorted((key(u), key(v)))))
    heights = dict(zip(keys, Q * np.rint(grade(np.array(list(keys.values()))) / Q), strict=True))
    for k, samples in anchors.items():
        heights[k] = Q * round(min(samples)[1] / Q)
    seams = {}
    for u, v in sorted(boundary - sides):
        points = chain(u, v, grade)
        if points:
            seams[u, v] = points
            seams[v, u] = points[::-1]
    edits = {}
    for i, original in faces.items():
        ends = original.copy()
        stations = []
        for j, (a, b) in enumerate(zip(original, np.roll(original, -1, axis=0), strict=True)):
            ends[j, 1] = heights.get(key(a), a[1])
            stations.extend(seams.get((key(a), key(b)), []))
        if i not in active and not stations and np.max(abs(original - ends)) < .0001:
            continue
        try:
            patch = triangle(grade, original, ends, stations, i in active)
        except ValueError as exc:
            raise ValueError(f"driveway {i}: {exc}") from exc
        if len(patch) > 1 or np.max(abs(patch[0] - original)) > .0001:
            edits[i] = patch
    return edits

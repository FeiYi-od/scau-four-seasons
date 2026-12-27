# SPDX-License-Identifier: GPL-3.0-only
"""Stable Delaunay ties on the paving grid, independent of Qhull's facet order."""

import json
from collections import defaultdict
from math import gcd
from pathlib import Path

import numpy as np

# A diagonal can change a slope even when the projected footprint is identical.
# Only the non-default diagonals from the approved groundEdges.rims are recorded.
# Keys are the four sorted (x,z) pairs in page-local units, never vertex indices.
ALTERNATE = {
    (page, chunk): frozenset(map(tuple, quads))
    for page, chunk, quads in json.loads(Path(__file__).with_suffix(".json").read_text())
}


def circle(a, b, c):
    """Exact primitive coefficients of d*(x*x+z*z) - u*x - v*z + w = 0."""
    x, z = a
    i, j = b[0] - x, b[1] - z
    k, m = c[0] - x, c[1] - z
    s, t = i*i + j*j, k*k + m*m
    d = i*m - j*k
    u, v = 2*x*d + s*m - t*j, 2*z*d + t*i - s*k
    w = u*x + v*z - d*(x*x + z*z)
    g = gcd(d, u, v, w)
    return d // g, u // g, v // g, w // g


def stable_faces(grid, faces, alternate=()):
    """Resolve each empty circle once, preserving its oriented perimeter."""
    # Python ints: determinant products on real pages can overflow int64.
    points = grid.tolist()
    cells = defaultdict(list)
    for a, b, c in faces.tolist():
        cells[circle(points[a], points[b], points[c])].append((a, b, c))
    result = []
    for triangles in cells.values():
        if len(triangles) == 1:
            result.extend(triangles)
            continue
        edges = {(a, b) for tri in triangles for a, b in zip(tri, tri[1:] + tri[:1])}
        boundary = {a: b for a, b in edges if (b, a) not in edges}
        if len(boundary) != len(triangles) + 2:
            raise ValueError("invalid cyclic paving cell")
        vertices = sorted(boundary, key=points.__getitem__)
        root = vertices[0]
        if len(vertices) == 4 and tuple(v for i in vertices for v in points[i]) in alternate:
            root = boundary[root]
        b = boundary[root]
        for _ in triangles:
            result.append((root, b, boundary[b]))
            b = boundary[b]
    return np.asarray(result, dtype=faces.dtype)

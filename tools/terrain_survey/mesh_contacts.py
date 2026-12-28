# SPDX-License-Identifier: GPL-3.0-only
"""Junctions within one identified surface, in its integer source lattice."""

from collections import Counter

import numpy as np


def half_edges(nodes, triangles):
    """Find a long edge exactly opposite two exposed halves.

    Feed one level of one source primitive. No distance matching, nearest
    endpoint or spatial window: parallel stacked roads must stay separate.
    Endpoints, the exact midpoint and the three directions all have to agree.
    """
    if not np.issubdtype(nodes.dtype, np.integer) or nodes.ndim != 2 or nodes.shape[1] != 2:
        raise ValueError("expected a horizontal source lattice")
    points = nodes.astype(np.int64)
    lookup = {tuple(p): i for i, p in enumerate(points)}
    if len(lookup) != len(points):
        raise ValueError("duplicate station or more than one layer")
    count = Counter(zip(triangles.ravel(), np.roll(triangles, -1, axis=1).ravel(), strict=True))
    open_edges = {(a, b) for (a, b), n in count.items() if n == 1 and a != b and (b, a) not in count}
    matches = []
    for a, b in sorted(open_edges):
        x, z = points[a] + points[b]
        if x % 2 or z % 2:
            continue
        mid = lookup.get((x // 2, z // 2))
        if mid is not None and (b, mid) in open_edges and (mid, a) in open_edges:
            matches.append((a, mid, b))
    return np.asarray(matches, dtype=int).reshape(-1, 3)

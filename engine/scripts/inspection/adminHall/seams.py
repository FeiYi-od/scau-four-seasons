# SPDX-License-Identifier: GPL-3.0-only
"""Weld only duplicated course corners on the eight identified shells."""
from collections import Counter, defaultdict
import numpy as np
from scipy.spatial import cKDTree


def edge_counts(vertices):
    nodes, index = np.unique(vertices, axis=0, return_inverse=True)
    tri = index.reshape(-1, 3)
    edges = np.concatenate([tri[:, [j, (j+1) % 3]] for j in range(3)])
    pairs = Counter(map(tuple, np.sort(edges, axis=1)))
    assert max(pairs.values()) == 2
    return nodes, index.ravel(), [e for e, count in pairs.items() if count == 1]


def seams(scene, frames, sheets, points):
    # Integer coordinates below are in units of 0.5 mm. WSP packets
    # quantise the same corner on three different integer lattices.
    cells = np.rint(points[sheets].reshape(-1, 3).astype('d')*2000).astype(int)
    stride = np.repeat([round(frames[k][4]*2000) for k in scene.si[sheets]], 3)
    assert set(stride) == {1, 2, 4}
    original, index, edges = edge_counts(cells)
    assert len(edges) == 1546
    same = np.arange(len(original))
    for a, b in sorted(cKDTree(original).query_pairs(6)):
        same[same == same[b]] = same[a]
    ids = same[index]
    result = cells.copy()
    for group, size in Counter(same).items():
        if size < 2:
            continue
        positions = np.flatnonzero(ids == group)
        values = cells[positions]
        assert np.ptp(values, axis=0).max() <= 4
        # Reuse the existing representable corner with the least total
        # movement. Never average different samples of the graded roof.
        options = np.unique(values[(values % stride[positions].max() == 0).all(1)], axis=0)
        score = np.square(values[None, :, :]-options[:, None, :]).sum((1, 2))
        result[positions] = options[score.argmin()]

    # Seven mirrored ridge courses sample the middle in opposite orders.
    # Their two intermediate X positions are intentionally different.
    # Require all four endpoints on the exact same ridge line and verify
    # the two polylines cover each interval twice, without a missing span.
    nodes, index, edges = edge_counts(result)
    assert len(edges) == 56
    neighbors = defaultdict(set)
    for a, b in edges:
        neighbors[a].add(b)
        neighbors[b].add(a)
    closed = set()
    for a in neighbors:
        if a in closed:
            continue
        row = neighbors[a] | {a}
        row.update(set().union(*(neighbors[b] for b in row)))
        assert len(row) == 4 and all(len(neighbors[b]) == 2 for b in row)
        closed.update(row)
        ids = np.flatnonzero(np.isin(index, list(row)))
        p = result[ids]
        assert np.ptp(p[:, 1]) == 0 and np.ptp(p[:, 2]) <= 2
        result[ids, 2] = p[stride[ids].argmax(), 2]
        xs = np.unique(p[:, 0])
        assert len(xs) == 4
        for x in (xs[1:]+xs[:-1])/2:
            assert sum(nodes[j, 0] < x < nodes[k, 0] for j in row for k in neighbors[j]) == 2
    assert len(closed) == 56

    # One signed sparse change per WSP corner. Each includes the original
    # three local coordinates, so a different vertical fit cannot apply it.
    delta = result-cells
    assert not (delta % stride[:, None]).any() and abs(delta).max() <= 4
    delta //= stride[:, None]
    data = {}
    for i in np.flatnonzero(delta.any(1)):
        k = sheets[i//3]
        block = scene.si[k]
        page, chunk, _, _, count, _ = scene.scene[block]
        frame = frames[block]
        v = int(scene.tris['face'][k])*3+i % 3
        old = (cells[i]-np.array(frame[1:4], int)*2000)//stride[i]
        dx, dy, dz = delta[i]+4
        edits = data.setdefault(page, {}).setdefault(chunk, [count, frame[4], []])[2]
        edits.extend([int(729*v+81*dx+9*dy+dz), *old.tolist()])
    points[sheets] = result.reshape(-1, 3, 3)*.0005
    print('shells', len(edges), 'covered ridge edges,', int(delta.any(1).sum()), 'corners joined')
    return data

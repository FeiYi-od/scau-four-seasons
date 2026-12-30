# SPDX-License-Identifier: GPL-3.0-only
"""Close measured one-to-two seams at the Faculty Development Centre.

The R74.3 drive has a crowned midpoint. The adjoining concrete verge has
a single straight edge. The two road halves retain their own ordinals,
heights and asphalt. Emit only the missing vertical sides on those halves.
"""

from collections import defaultdict

import numpy as np

# Only the five photographed openings. WSP page, chunk, fragment, original
# size, concrete parent and its directed edge. No inferred neighbouring sites.
PAGE = "9b6281fdb8939ffd"
FACULTY = (
    (PAGE, 2, 623, 588, 108, 0),
    (PAGE, 2, 623, 588, 109, 2),
    (PAGE, 2, 623, 588, 119, 0),
    (PAGE, 5, 1375, 3270, 203, 0),
    (PAGE, 5, 1375, 3270, 218, 0),
)
VERGE, DRIVE = 0xB5AD9900, 0x797B7705


def anchors(blocks, chunk, ordinal, ids, sites):
    """Resolve the original parent, never a descendant from another layer."""
    lookup = {(q[0], q[1]): i for i, q in enumerate(blocks)}
    for page, index, fragment, size, face, edge in sites:
        owner = lookup.get((page, index))
        if owner is None:
            continue
        if blocks[owner][2:5] != [0, fragment, size] or face >= size:
            raise ValueError("changed verge host")
        a, b = chunk.searchsorted([owner, owner + 1])
        rows = np.flatnonzero(ordinal[ids[a:b]] == face)
        if len(rows) != 1:
            raise ValueError("missing or repeated verge face")
        yield 3 * (a + rows[0]) + edge


def split_sides(origins, vertex, points, ink, owner, step, locked, walls, grade, scale,
                *, ratio=(1, 2), swatches=(VERGE, DRIVE)):
    """Match one verge edge A→B to B→M and M→A, within one signed host.

    XZ must tile exactly, including the surveyed split. The source split height
    may fall between WSP levels. Round the vertical return *towards* the
    concrete, covering the remaining fraction of a unit in the joint.
    """
    origins = list(origins)
    if not origins:
        return np.empty((0, 3), dtype="i8")
    run, length = ratio
    if not 0 < run < length:
        raise ValueError("split outside source edge")
    # Index just the one-rings of the observed endpoints. Include incident
    # faces of all colours and pages to reject duplicate or ambiguous decks.
    ends = vertex.ravel()
    targets = set()
    for c in origins:
        f, e = divmod(c, 3)
        targets.update((ends[c], vertex[f, (e + 1) % 3]))
    found = defaultdict(list)
    for c in np.flatnonzero(np.isin(ends, list(targets))):
        f, e = divmod(c, 3)
        for j in (e, (e - 1) % 3):
            a, b = vertex[f, j], vertex[f, (j + 1) % 3]
            found[min(a, b), max(a, b)].append(3 * f + j)

    def edge(a, b):
        key = min(a, b), max(a, b)
        uses = set(found[key])
        if len(uses) != 1 or (key[0] << 32 | key[1]) in walls:
            raise ValueError("stacked or closed verge edge")
        c = uses.pop()
        if ends[c] != a:
            raise ValueError("inverted verge edge")
        return c

    result = []
    for c in origins:
        f, e = divmod(c, 3)
        nxt = (e + 1) % 3
        a, b = ends[c], vertex[f, nxt]
        if edge(a, b) != c or ink[f] != swatches[0]:
            raise ValueError("unrecognised verge")
        p, q = points[f, [e, nxt]]
        mid = ((length - run) * p + run * q) / length
        halves = []
        for h in found:
            if a not in h or b in h:
                continue
            m = h[0] if h[1] == a else h[1]
            if (min(m, b), max(m, b)) not in found:
                continue
            at = found[h][0]
            k, j = divmod(at, 3)
            r = points[k, j if ends[at] == m else (j + 1) % 3]
            if np.array_equal(r[::2], mid[::2]):
                halves.append((edge(m, a), edge(b, m)))
        if len(halves) != 1:
            raise ValueError("no unique pair of road halves")
        left, right = halves[0]
        rows = np.array([f, left // 3, right // 3])
        if (locked[rows].any() or not np.all(owner[rows] == owner[f])
                or not np.all(ink[rows[1:]] == swatches[1]) or not np.all(step[rows] == step[f])):
            raise ValueError("protected or unrelated road halves")
        road = []
        for short, start, end in ((left, mid, p), (right, q, mid)):
            row, side = divmod(short, 3)
            pair = points[row, [side, (side + 1) % 3]]
            road.append(pair)
            gap = (np.array([start[1], end[1]]) - pair[:, 1]) / step[row]
            dy = np.sign(gap) * np.ceil(abs(gap))
            if np.any(abs(dy) * step[row] > .024 * scale):
                raise ValueError("verge beyond measured joint depth")
            if np.any(dy):
                result.append((short, int(dy[0]), int(dy[1])))
        sample = np.vstack([p, q, mid, *road])
        if (not np.array_equal(road[0][0], road[1][1])
                or not np.all(abs(grade(sample / scale) * scale - sample[:, 1]) <= .030 * scale)):
            raise ValueError("discontinuous road or distant support")
    return np.array(result, dtype="i8").reshape(-1, 3)

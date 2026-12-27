# SPDX-License-Identifier: GPL-3.0-only
"""Restore the west grass to the original two stone faces at QB-020."""
from hashlib import sha256
from math import gcd

import numpy as np
import shapely as sh

from street_clearance import constraints, lower
from west_walks import need, ticks

BLOCK = ("9c6cfb3af80027ca", 0, 0, 0)
SOURCE = "c933fdc15c54302be6802061348080f570517f7670b5821d13756dc19da4eddb"


def _lip(tri):
    # The three segments along the north edge already exist in the grass
    # opposite 990. Reuse its vertices, rather than projecting a flat rim.
    start, end, _ = tri[52]
    high, _, low = tri[990]
    b, c, d = tri[985][2], tri[983][2], tri[986][1]
    need(np.array_equal(high, end) and b[0] == high[0] == start[0], "Lost walk edge")
    need(np.all(np.diff([b[0], c[0], d[0], low[0]]) < 0) and b[2] == c[2] == d[2] == low[2],
         "Moved north edge")
    # A vertical return has zero XZ area. Terminate its upper edge exactly
    # on the stone lattice. The east side of the adjoining lawn already
    # continues below the last portion, so the buried taper needs no cap.
    delta = start - high
    step = delta // gcd(*(delta // 4))
    u = high + step * (1 + (b[2] - high[2]) // step[2])
    mid = (u + b) // 2
    fan = np.array([[high, b, c], [high, c, d], [high, d, low], [high, mid, b], [high, u, mid]])
    normal = np.cross(fan[:, 1] - high, fan[:, 2] - high)
    original = np.cross(tri[990][1] - high, low - high)
    need(not np.any(fan % 4) and np.all(normal[:3, 1] > 0) and np.all(normal[3:, 0] < 0)
         and np.all(normal[3:, 1] == 0) and normal[:, 1].sum() == original[1], "Changed turf footprint")
    return fan


def seat(live, changes, splits):
    block = live.lookup.get(BLOCK)
    need(block is not None and live.frames[block] == [1271, 1289, -10, -348, 0.002], "Moved gym apron")
    span = live.slots(block)
    faces = ticks(live.v["p"][span])
    order = live.order[span]
    parents = live.v["face"][span]
    address = {int(k): i for i, k in enumerate(order)}
    fixed = [address[n] for n in (52, 57, 983, 985, 986, 990)]
    deck = faces[fixed[:2]] / 2000
    up = np.cross(faces[:, 1] - faces[:, 0], faces[:, 2] - faces[:, 0])[:, 1] > 0
    soil = (live.v["ink"][span, 3] == 4) & up
    ground = faces[soil] / 2000
    # Lower only positive-area intrusions. The envelope of the overlap
    # includes the diagonal cut across the outer corner of the landing.
    apron = sh.union_all(sh.polygons(deck[:, :, ::2]))
    clips = sh.intersection(sh.polygons(ground[:, :, ::2]), apron)
    hits = np.flatnonzero(soil)[sh.area(clips) > 1e-10]
    old = faces[hits]
    fitted, stats = lower(deck, old / 2000, set(), np.inf)
    need(len(hits) == 61 and stats["vertices"] == 27 and stats["peakMM"] == 76
         and constraints(deck, fitted)[1].max() < -.00799, "Review gym apron clearance")
    targets = {tuple(a): int(b[1]) for a, b in zip(old.reshape(-1, 3), ticks(fitted).reshape(-1, 3),
                                                   strict=True) if a[1] != b[1]}
    # Match every original XYZ copy but never propagate to a wall, a
    # different storey or an edited donor sharing the same horizontal key.
    pending = {}
    scope = set(fixed) | set(hits)
    for k, point in enumerate(faces.reshape(-1, 3)):
        new = targets.get(tuple(point))
        if new is not None:
            scope.add(k // 3)
            pending[int(span.start * 3 + k)] = new
    i = sorted(scope)
    record = np.c_[order[i], parents[i], faces[i].reshape(len(i), 9), live.colours[span][i].reshape(len(i), 12)]
    need(sha256(record.astype("<i4").tobytes()).hexdigest() == SOURCE, "Changed gym apron sources")
    need(all(span.start + k not in splits and
             all((span.start + k) * 3 + j not in changes for j in range(3)) for k in i), "Overlapping gym apron")
    patch = _lip({int(order[k]): faces[k] for k in fixed})
    need(len(pending) == 141, "Missing duplicate apron corners")
    splits[int(span.start + address[990])] = patch
    changes.update(pending)

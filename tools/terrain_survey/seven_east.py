# SPDX-License-Identifier: GPL-3.0-only
"""Meet the existing sloped paving east of Huashan No.7 after its old shell retires."""
from hashlib import sha256

import numpy as np
import shapely as sh

from street_clearance import constraints, lower
from west_walks import need, ticks

PAGE = "45b12c1284970227"
SOURCE = "dbf92c41b28a465f0f97cd88188226c4491d171fc9cb59ad982be03617aa953c"


def seat(live, changes, splits):
    def part(chunk, first):
        span = live.slots(live.lookup[(PAGE, chunk, 0, first)])
        return span, ticks(live.v["p"][span]), live.order[span], live.v["face"][span]

    a, fa, oa, pa = part(17, 9965)
    b, fb, ob, pb = part(20, 10817)
    # These are source addresses. The final road course has subdivided the
    # second stone into many children, each with its own local plane.
    curb, slab = np.flatnonzero(pa == 234), np.flatnonzero(pb == 68)
    deck = np.vstack([fa[curb], fb[slab]]) / 2000
    need(len(curb) == 1 and len(deck) == 57, "Review No.7 paving")
    up = np.cross(fb[:, 1] - fb[:, 0], fb[:, 2] - fb[:, 0])[:, 1] > 0
    grass = np.flatnonzero(up & (live.v["ink"][b, 3] == 4))
    footprint = sh.union_all(sh.polygons(deck[:, :, ::2]))
    cells = sh.intersection(sh.polygons(fb[grass][:, :, ::2] / 2000), footprint)
    hits = grass[sh.area(cells) > 1e-10]
    need(len(hits) == 72, "New contact at No.7")
    fitted, stats = lower(deck, fb[hits] / 2000, set(), np.inf)
    need(stats["vertices"] == 25 and stats["peakMM"] == 86 and constraints(deck, fitted)[1].max() < -.008,
         "No.7 east walk clearance")
    # Match complete XYZ to keep each shared corner together, never an XZ column.
    targets = {tuple(q): int(r[1]) for q, r in zip(fb[hits].reshape(-1, 3),
               ticks(fitted).reshape(-1, 3), strict=True) if q[1] != r[1]}
    pending = {i: targets[tuple(pt)] for i, pt in enumerate(fb.reshape(-1, 3)) if tuple(pt) in targets}
    ids = sorted(set(hits) | set(slab) | {i // 3 for i in pending})

    def record(span, xyz, order, parents, take):
        return np.c_[order[take], parents[take], xyz[take].reshape(len(take), 9),
                     live.colours[span][take].reshape(len(take), 12)]

    source = np.vstack([record(a, fa, oa, pa, curb), record(b, fb, ob, pb, ids)])
    need(sha256(source.astype("<i4").tobytes()).hexdigest() == SOURCE, "Changed No.7 apron signature")
    need(len(pending) == 102 and all(live.v["ink"][b][i // 3, 3] == 4 for i in pending),
         "Changed No.7 lawn")
    need(all(b.start + k not in splits and
             all((b.start + k) * 3 + j not in changes for j in range(3)) for k in ids),
         "Overlapping No.7 authoring edits")
    changes.update({int(b.start * 3 + i): h for i, h in pending.items()})

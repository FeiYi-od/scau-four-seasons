# SPDX-License-Identifier: GPL-3.0-only
"""The narrow planter at Life Sciences, entry 5 of plot 1005782929.

The post-stair walk crosses a 2 mm lawn, a 1 mm road and a half-mm
landing. Their plans meet, but their exposed side profiles do not.
Resolve the actual fan children on the assembled surface. Append
vertical faces only. The landing already travels with returnIndex.
"""

from hashlib import sha256
from itertools import pairwise

import numpy as np
import shapely as sh
from game_relief import packed
from profile_courses import check_sides
from profile_returns import join_profiles
from rim_geometry import SCALE, Unbound, outside, sample

BOUNDS = (238.99, -172.01, 240.86, -170.79)
PAGE = "6c6a39798a729aaa"
STAIR = "b1fa32ddf4e3a42a"
# Ordinal and original WSP owner. 722 and 759 are cut stones, 810 is
# the asphalt opposite 722. The #18 landing triangle is another child.
GROUPS = (
    (PAGE, 17, ((1744, 1744), (1751, 1751), (1807, 1807), (1802, 1802), (1803, 1803))),
    (PAGE, 25, ((722, 168), (759, 172), (810, 200))),
    (STAIR, 39, ((17, 17), (149, 18), (19, 19))),
)
SOURCE = "e150d54d3206deecdfe7a2d1382ce893ca487169c41c63ad10ed75b4fc6c1871"


def sources(tape):
    found = {}
    signature = []
    for page, chunk, faces in GROUPS:
        slots = [k for k, r in enumerate(tape.rows) if r[:2] == [page, chunk]]
        if len(slots) != 1 or page in tape.reserved:
            raise Unbound("missing or reserved Life Sciences fragment")
        k = slots[0]
        frame = tape.frames[k]
        ids = np.flatnonzero(tape.chunk == k)
        for ordinal, parent in faces:
            picked = ids[tape.order[ids] == ordinal]
            if (
                frame[6]
                or frame[5] <= ordinal
                or len(picked) != 1
                or tape.parent[picked[0]] != parent
            ):
                raise Unbound("changed Life Sciences stair cut")
            i = picked[0]
            if i in tape.patches.get(k, {}) or ordinal in found:
                raise Unbound("occupied Life Sciences edge")
            found[ordinal] = i
            signature.append(
                [
                    tape.rows[k][:5],
                    frame[:5],
                    ordinal,
                    parent,
                    tape.p[i].tolist(),
                    tape.paint[i].tolist(),
                ]
            )
    if sha256(packed(signature)).hexdigest() != SOURCE:
        raise Unbound("changed Life Sciences planter source")
    return found


def grass(src):
    """Cover the two changes of height order without a folded diagonal."""
    # In the vertical section at z=-171 the two grass courses are
    # A--B--------D--E and A-------C---------F. All five upper knots
    # belong to the original edges. Stop where the lawn meets the stone.
    a, b = src[1807][[2, 1]]
    c, f = src[1751][:2]
    e, d, start = src[1803]
    top = np.array([a, b, c, d, e])
    x = top[:, 0]
    left = np.interp(x, *top[[0, 1, 3, 4], :2].T)
    right = np.interp(x, *np.array([a, c, f])[:, :2].T)
    foot = e.copy()
    foot[1] = outside(right[-1], e[1], 4)
    bottom = np.interp(x, *np.array([a, foot])[:, :2].T)
    # Max of the two linear spans is convex, min is concave. Checking
    # every original knot certifies coverage throughout both crossings.
    excess = np.minimum(left, right) - bottom
    if (
        not np.array_equal(np.maximum(left, right), top[:, 1])
        or excess.min() < 0
        or excess.max() >= 4
    ):
        raise Unbound("uncovered grass return")
    strips = np.array([[foot, u, v] for u, v in pairwise(top)])
    yield 1802, np.array([a, e]), strips[:2]
    yield 1803, np.array([a, e]), strips[2:]

    # The stone overlaps the lawn by 0..1.44 mm in plan. Follow the
    # exact 2 mm grass boundary down to the stone. E is already inside
    # the stone, so the vertical section tapers to a point there.
    low = start.copy()
    low[1] = outside(src[19][2, 1], start[1], 4)
    yield 1803, np.array([start, e]), np.array([[start, low, e]])


def profiles(src):
    # Both edges of the fine landing meet the same one-mm insert.
    for owner, pair, mate, reverse, unit in (
        (17, [1, 2], 759, [2, 0], 1),
        (149, [2, 0], 759, [1, 2], 1),
        (722, [2, 0], 810, [1, 2], 2),
    ):
        edge = src[owner][pair]
        yield owner, edge, join_profiles(edge, src[mate][reverse], unit)
    yield from grass(src)


def close(tape):
    found = sources(tape)
    plan = tape.p[:, :, ::2]
    lo, hi = plan.min(1), plan.max(1)
    pending = []
    for ordinal, edge, panel in profiles({j: tape.p[i] for j, i in found.items()}):
        i = found[ordinal]
        frame = tape.frames[tape.chunk[i]]
        step = round(frame[4] * SCALE)
        local, rem = np.divmod(panel - np.array(frame[1:4]) * SCALE, step)
        n = np.cross(local[:, 1] - local[:, 0], local[:, 2] - local[:, 0])
        line = edge[:, ::2]
        pts = sample(edge)
        if (
            not len(local)
            or rem.any()
            or local.min() < -32768
            or local.max() > 32767
            or n[:, 1].any()
            or not n.any(1).all()
            or len(tape.zones.query(sh.LineString(line), predicate="intersects"))
            or max(abs(tape.check(pts) - pts[:, 1])) > 0.04 * SCALE
        ):
            raise Unbound("invalid Life Sciences side")
        hits = np.flatnonzero(
            np.all(lo <= line.max(0), axis=1) & np.all(hi >= line.min(0), axis=1)
        )
        pending.append(((line.ravel(), tape.rows[tape.chunk[i]][0]), i, local, hits))
    check_sides(tape, pending)
    for _, i, panel, _ in pending:
        tape.add(i, panel)

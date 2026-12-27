# SPDX-License-Identifier: GPL-3.0-only
"""The service kerb and the separate entrance apron on the Songshan slope.

Positions are in half-mm survey units. Read the actual soil under each
lip, including the interior slope breaks. Never use the roadway or an
upper landing as the foot of a return.
"""

from hashlib import sha256
from itertools import pairwise

import numpy as np
import shapely as sh
from game_relief import packed
from rim_geometry import SCALE, Unbound, sample
from songshan_course import DONORS, EAST, course
from songshan_lane import LIPS
from songshan_lane import join as join_lane

PAGE, STONE = "adf2197a42edc0e2", "4351b8a8f49c40d2"
SITE = "4a3bc8b3ce033901"
BOUNDS = (-338.7, -188.1, -300.7, -170.6)
CORNERS = (59, 69, 3048, 3050, 3058, 3059)
SOURCE = "0b92dc581809ba3fdcd98c4b36accfaefbc584d12c1e964ead011e79ddc10e19"


def lower(mesh, a, b, qa, qb):
    """Highest straight lower lip that remains buried across every grass span."""
    stroke = sh.LineString([a[::2], b[::2]])
    tri = sh.polygons(mesh[:, :, ::2])
    touched = np.flatnonzero(sh.intersects(tri, stroke))
    if not sh.union_all(tri[touched]).covers(stroke):
        raise Unbound("interrupted Songshan soil")
    stations = []
    for k in touched:
        v = mesh[k]
        xz = sh.get_coordinates(stroke.intersection(tri[k]))
        plane = np.linalg.solve(np.column_stack((v[:, ::2], np.ones(3))), v[:, 1])
        height = np.column_stack((xz, np.ones(len(xz)))) @ plane
        stations.extend(zip((xz[:, 0] - a[0]) / (b[0] - a[0]), height, strict=True))
    if not stations or min(stations)[0] != 0 or max(stations)[0] != 1:
        raise Unbound("missing Songshan foot")
    start, end = a.copy(), b.copy()
    start[1] = int(np.floor(min(stations)[1] / qa)) * qa
    gradient = min((y - start[1]) / f for f, y in stations if f > 0)
    end[1] = int(np.floor((start[1] + gradient) / qb)) * qb
    if max(y - ((1 - f) * start[1] + f * end[1]) for f, y in stations) > .2 * SCALE:
        raise Unbound("excess Songshan return")
    return start, end


def close(tape, sites, done):
    from ground_rims import outline

    index, row = next((i, r) for i, r in enumerate(sites) if r[0] == SITE)
    records = []

    def read(page, key, frame, donors):
        part, = [i for i, r in enumerate(tape.rows) if r[:5] == [page, *key]]
        if tape.frames[part][:5] != frame or tape.frames[part][6] or page in tape.reserved:
            raise Unbound("changed Songshan foot frame")
        native = np.flatnonzero((tape.chunk == part) & (tape.order == tape.parent))
        ids = {int(tape.parent[i]): int(i) for i in native}
        if len(ids) != len(native) or not set(donors).issubset(ids):
            raise Unbound("missing Songshan donor")
        for d in sorted(set(donors)):
            i = ids[d]
            records.append([page, key[0], d, tape.p[i].tolist(), tape.paint[i].tolist()])
        return part, ids

    curb, side = read(STONE, (64, 1, 5401, 155), [155, -326, 6, -173, .0005], (1, 2, 3, 4, 5))
    bank, lawn = read(PAGE, (13, 0, 14959, 4259), [4259, -320, 16, -170, .002],
                      (*CORNERS, 2800, 2832, 2856, 2861, 2885, 3057, 640, 626, *DONORS, *LIPS))
    apron, west = read(PAGE, (5, 0, 4846, 4909), [4909, -358, 14, -171, .002], (106, 416, 2992, 2993, 2995))
    before = tape.patches[apron][west[2992]]
    east = read(EAST, (0, 1, 0, 32), [32, -313, 5, -184, .0005], (9, 10))
    lip = read(EAST, (15, 1, 916, 7), [7, -296, 5, -182, .0005], (0,))
    digest = sha256(packed([records, row, before])).hexdigest()
    if done[SITE]["parent"] != [PAGE, 5, 2992] or digest != SOURCE:
        raise Unbound(f"changed Songshan slope {digest}")
    earth = tape.p[(tape.chunk == bank) & (tape.colour == 0x99B76104) & (tape.normal[:, 1] > 0)]

    def encode(part, triangles):
        tri = np.asarray(triangles)
        if tape.zones.query(sh.box(*tri[:, :, ::2].min((0, 1)), *tri[:, :, ::2].max((0, 1)))).size:
            raise Unbound("reserved Songshan district")
        n = np.cross(tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0])
        frame = tape.frames[part]
        step = round(frame[4] * SCALE)
        offsets, remainder = np.divmod(tri - np.array(frame[1:4]) * SCALE, step)
        if remainder.any() or not n.any(1).all() or (n[:, 1] < 0).any() or np.max(abs(offsets)) >= 32768:
            raise Unbound("invalid Songshan lip")
        tape.check(tri.reshape(-1, 3))
        return offsets

    # At the entrance two original tops differ by just 2 mm. The first
    # pass instead terminated at the coarse survey 236 mm below the lip.
    # Retain all three mixed vertex weights on 416. Its first exact XZ
    # station east of the 2992 tip is 79/100 of the original 4.6 m edge.
    a, b, _ = tape.p[west[416]]
    _, c, hinge = tape.p[west[2992]]
    w = a + (b - a) * 79 // 100
    foot, end = lower(earth, w, b, 4, 4)
    if c[1] != foot[1] or abs(end[1] - b[1]) > 240:
        raise Unbound("moved Songshan apron foot")
    ledge = [[a, hinge, c], [a, c, foot], [a, foot, b], [b, foot, end]]
    patch = encode(apron, ledge)
    area = sh.Polygon(np.array(ledge[1])[:, ::2])
    hole = outline(row)
    missing, spill = hole.difference(area).area, area.difference(hole).area
    if missing > .05 or spill > 37 * 4:
        raise Unbound("changed Songshan opening")
    tape.clear(index, hole, np.array(ledge[1])[:, 1])
    before[:] = patch.ravel().tolist()
    drift = float(max(abs(tape.check(np.array(ledge[1])) - np.array(ledge[1])[:, 1])) / SCALE)
    done[SITE].update(faces=len(patch), missing=missing/SCALE**2, spill=spill/SCALE**2, drift=drift)

    # On the service road, the kerb and 69 share the surveyed point
    # 5.568. The two adjoining copies in 3057/8 alone rose to 6.564.
    corner, outer, inner = tape.p[side[5]]
    top, split, spike = tape.p[lawn[3057]].copy()
    behind = tape.p[lawn[59], 0]
    if not np.array_equal(corner, tape.p[lawn[69], 2]) or not np.array_equal(spike[::2], corner[::2]):
        raise Unbound("moved Songshan kerb")
    split[1] = round((corner[1] + (outer[1] - corner[1]) * (split[0] - corner[0]) / (outer[0] - corner[0])) / 4) * 4
    low, far = lower(earth, split, outer, 4, 1)
    kerb = [[corner, split, inner], [split, outer, inner], [outer, split, low], [outer, low, far]]
    if side[5] in tape.patches[curb]:
        raise Unbound("occupied Songshan kerb")
    tape.add(side[5], encode(curb, kerb))
    tape.courses[STONE].add(64)
    course(tape, bank, lawn, curb, side, east, lip, encode)
    join_lane(tape, lawn, bank, sites, done, encode)

    # One fully enclosed grass fan has a 215.5 mm pit immediately
    # behind the crest. Use the same soil allowance as the ground pass.
    at = tape.check(behind[None, :])[0]
    join = behind.copy()
    join[1] = round((at - .005 * SCALE) / 4) * 4
    repairs = {}
    for d in CORNERS:
        t = tape.p[lawn[d]].copy()
        t[(t == behind).all(1)] = join
        t[(t == spike).all(1)] = corner
        repairs[d] = [t]

    # The east bank meets the long west edge at x=-327. Reuse each
    # short edge in reverse order; retain the earth running under the kerb.
    t0, t1, tip = tape.p[lawn[2885]]
    mid = tape.p[lawn[3048], 0]
    repairs[2885] = [[l, r, tip] for l, r in pairwise([t0, top, mid, t1])]
    g, f, _ = tape.p[lawn[2832]]
    chain = [top, t0, tape.p[lawn[2861], 0], f, split]
    repairs[3057] = [[l, r, corner] for l, r in pairwise(chain)] + [[split, f, g], [split, g, low]]
    for donor, faces in sorted(repairs.items()):
        if lawn[donor] in tape.patches[bank]:
            raise Unbound("occupied Songshan bank")
        probes = np.vstack([sample(np.asarray(t)) for t in (faces[:4] if donor == 3057 else faces)])
        # 59 and 3050 retain the same uphill boundary, 123 mm below
        # the survey. Do not move the adjoining untouched fan uphill.
        limit = .1231 if donor in (59, 3050) else .075
        if max(abs(tape.check(probes) - probes[:, 1])) > limit * SCALE:
            raise Unbound(f"unsupported Songshan slope {donor}")
        tape.add(lawn[donor], encode(bank, faces))

# SPDX-License-Identifier: GPL-3.0-only
"""Taishan 10 west, way 853584761.0. Retain the seven tread boxes.

The first five boxes stop above the grass. Give their *inside* faces a
vertical return to the bank. Join duplicate grass corners on the coarser
of the two frames. Neither the steps nor the collision survey moves.
"""

import numpy as np
from admin_bed import append_panels
from claims import reservations
from entrance_bake import Passage
from game_relief import ENGINE
from survey import read

PAGE = "daccc8bd46f7171f"
DETAIL = "68acf030a13f9290"
INDEX = ENGINE / "src/content/taishanSteps.json"
ORIGIN = np.array([1057, 0, 620])
FRAGMENTS = {4: 1807, 6: 3274, 12: 6111, 14: 9080, 37: 2306, 42: 2579}
SIDES = [(37, 28), (37, 36), (37, 44), (42, 27), (42, 34), (42, 42), (42, 50)]
TOPS = [(12, 1736), (12, 1738), (12, 1740), (12, 1716), (14, 340)]
GRASS, STONE = [153, 183, 97, 4], [162, 158, 148, 40]


def panels(site):
    for claim in reservations():
        x0, z0, x1, z1 = claim["bounds"]
        if (PAGE in claim["pages"] or DETAIL in claim["pages"]
                or (x0 <= 1057.5 and z0 <= 630.7 and x1 >= 1052.8 and z1 >= 619.3)):
            raise ValueError("reserved Taishan west steps")
    corners = np.memmap(site.capture / "corners.bin", dtype="u1", mode="r").reshape(-1, 12)
    rows = {}
    source = {}

    def face(chunk, n, ink=GRASS):
        page = DETAIL if chunk in (37, 42) else PAGE
        i, k = site.face((page, chunk, FRAGMENTS[chunk], n))
        old, paint = site.sample(i, k)
        _, x, y, z, q, _, mask = site.frames[i]
        if (mask or paint != ink or corners[k].tolist() != ink * 3
                or q != (.0005 if page == DETAIL else .002 if chunk == 14 else .001)):
            raise ValueError("changed Taishan step source")
        source[chunk, n] = i, ink * 3, old
        return np.rint((np.reshape(old, (3, 3)) * q + [x, y, z] - ORIGIN) * 1000).astype(int)

    def put(key, *triangles):
        i, ink, old = source[key]
        points = np.vstack(triangles)
        local = site.local(i, points / 1000 + ORIGIN)
        _, x, y, z, q, *_ = site.frames[i]
        if not np.allclose((local * q + [x, y, z] - ORIGIN) * 1000, points, rtol=0):
            raise ValueError("off-grid Taishan return")
        rows.setdefault(i, []).append((key[1], ink, old, local.ravel().tolist()))

    # Actual, independently quantised west edges of the side panels.
    edges = np.array([face(*key, STONE)[:2] for key in SIDES])
    if np.any(abs(edges[1:, 0, 2] - edges[:-1, 1, 2] + 8) > 1):
        raise ValueError("changed Taishan tread overlaps")
    rim = np.vstack((edges[:, 0], edges[-1, 1]))
    # Both grass fragments must terminate on identical XYZ. Carry the
    # grass 6 mm under the stone to absorb their 1 and 2 mm grids.
    join = {}
    for z in (3146, 3446, 4760, 6070, 6860, 6906, 6930, 7375, 8696):
        join[z] = int(2 * np.ceil((np.interp(z, rim[:, 2], rim[:, 0]) + 6) / 2))
    bank = {}
    for chunk, ids in ((14, range(306, 312)), (6, [5, 6, 158, 159, 160, 161, 162]), (12, [497])):
        for n in ids:
            tri = face(chunk, n)
            for p in tri:
                if tuple(p) == (-3000, -8319, 7400):
                    p[1] = -8320
                # The last lip starts 2 mm beyond the seventh tread.
                # Tuck both copies one 2 mm unit inside the end face.
                if p[2] == 8700:
                    p[2] = edges[-1, 1, 2] // 2 * 2 - 2
                if not 420 < p[0] < 500:
                    continue
                if p[2] in (3145, 3445):
                    p[2] += 1
                p[0] = join[p[2]]
                p[1] = bank.setdefault(p[2], p[1])
                if p[2] == 3146:
                    knot = p.copy()
            put((chunk, n), tri)

    # The 3145 mm bank corner lands just off the adjacent long edge.
    # Make it an explicit knot there. Keep the original endpoints and
    # the neighbouring signed opening on 12/498 entirely unchanged.
    a, b, c = face(12, 500)
    mid = (knot + b) // 2
    put((12, 500), [a, b, mid], [a, mid, knot], [a, knot, c])

    # Same XZ but 253 mm apart at the downhill end of the lawn crease.
    toe = face(12, 503)
    _, far, high = face(4, 10)
    low = toe[1]
    if not np.array_equal(far, toe[2]) or (high - low).tolist() != [0, 253, 0]:
        raise ValueError("changed Taishan lawn crease")
    mid = (low + high) // 2
    put((12, 503), toe, [far, high, mid], [far, mid, low])

    # Turn the crease back to the original paving edge. End precisely
    # where the existing 498 return begins, without tracing over it.
    side = face(12, 501)
    start, end, _ = face(12, 376, [170, 148, 122, 0])
    if not np.array_equal(side[2], low) or start[0] != end[0] or start[0] != low[0]:
        raise ValueError("changed Taishan paving edge")
    corner = side[1].copy()
    corner[1] = np.ceil(np.interp(corner[2], [start[2], end[2]], [start[1], end[1]]))
    put((12, 501), side, [low, side[1], corner], [low, corner, high])

    # Treads overlap 8 mm. Meet the returns halfway through each overlap
    # on the 2 mm grid. The 2 mm setback avoids any coincident side,
    # including the independent grass return under the first step.
    joints = rim[:6].copy()
    joints[1:, 2] += 4
    joints[:, 0] += 2
    joints = 2 * np.rint(joints / 2).astype(int)
    bank.update({toe[0, 2]: toe[0, 1], a[2]: a[1], knot[2]: knot[1]})
    z, y = np.array(sorted(bank.items())).T
    joints[:, 1] = 2 * np.floor(np.interp(joints[:, 2], z, y) / 2) - 10
    # The third return passes a dip immediately before the bank breaks
    # to a steeper grade. Its chord must stay under that knot as well.
    joints[3, 1] = min(joints[3, 1], knot[1] - 10)
    for j, key in enumerate(TOPS):
        top = face(*key, STONE)
        if np.max(abs(top[[2, 0], ::2] - edges[j, :, ::2])) > 1:
            raise ValueError("changed Taishan side alignment")
        a, b = joints[j:j + 2]
        c, d = a.copy(), b.copy()
        c[1] = d[1] = top[0, 1] - 8
        put(key, top, [a, b, d], [a, d, c])
    return rows


def fit_steps(mesh, spec):
    site = Passage(mesh)
    rows = panels(site)
    if append_panels(site, spec["fans"], rows) != read(INDEX):
        raise ValueError("unverified Taishan step returns")
    added = sum(len(r[3]) // 9 - 1 for group in rows.values() for r in group)
    return {"source": "853584761.0", "blocks": len(rows), "added": added}

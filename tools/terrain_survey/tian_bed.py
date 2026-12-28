# SPDX-License-Identifier: GPL-3.0-only
"""The west bank at Tian Jiabing Gymnasium.

Different source elevations meet in three grass edges beside tree 13646.
The two largest discrepancies (869 and 728 mm) exceed the automatic join
limit. Bind these corners to their surveyed ground and retain the immutable
tree, neighbouring finishes, steps and building. Same format as a soil fan.
"""

import numpy as np

from claims import reservations


def gymnasium(spec, mesh, blocks, frames, ordinal, raw, grade):
    key, chunk = "8045fc35c03a69f3", 7
    slot = next((k for k, b in enumerate(blocks) if b[:2] == [key, chunk]), None)
    if slot is None:
        return None
    source = next((f for f in spec["fans"] if f[:2] == [key, chunk]), None)
    if (source is None or source[2:5] != [2961, 1810, 1812]
        or frames[slot] != [1810, -112, 10, 248, .001, 1812, False]
        or any(e["page"] == key and e["chunk"] == chunk for e in spec.get("entries", {}).get("blocks", []))):
        raise ValueError("review west bank source")
    reserved = {v // 8 for v in source[6]} | {v[0] for v in source[7]}
    start = sum(b[-1] for b in blocks[:slot])
    end = start + blocks[slot][-1]
    faces = {int(i): start + j for j, i in enumerate(ordinal[start:end])}
    # XZ, old levels and degree of each source ring, in millimetres.
    # A neighbour already matching the ground can stay in place.
    knots = {
        (-122500, 249000): (1246, 2115, 9, None),
        (-121600, 246100): (1711, 2439, 7, None),
        (-123200, 243200): (501, 1010, 8, 1010),
        (-124100, 246100): (445, 461, 7, 445),
    }
    tree = 13646
    root = np.rint(np.fromfile(mesh / "forest.f32", "<f4").reshape(-1, 6)[tree, :3] * 1000).astype(int)
    if root.tolist() != [-122900, 1040, 246700] or abs(grade(root[None] / 1000)[0] * 1000 - root[1]) > 5:
        raise ValueError("west bank root no longer on surveyed terrain")
    xyz = np.rint(raw["p"][start:end].astype(float) * 1000).astype(int)
    old = {i: xyz[k - start] for i, k in faces.items()}
    pending = {}
    for (x, z), (lo, hi, degree, y) in knots.items():
        ring = np.argwhere((xyz[:, :, 0] == x) & (xyz[:, :, 2] == z))
        if len(ring) != degree or set(xyz[ring[:, 0], ring[:, 1], 1]) != {lo, hi}:
            raise ValueError("changed grass fan at gymnasium")
        bed = grade(np.array([[x, 0, z]]) / 1000)[0] * 1000
        if y is None:
            y = int(np.rint(bed - 5))
        if abs(bed - y) > 10 or not lo <= y <= hi:
            raise ValueError("west bank support left its source interval")
        for k, j in ring:
            i = int(ordinal[start + k])
            if old[i][j, 1] != y:
                pending.setdefault(i, old[i].copy())[j, 1] = y
    # The detailed grass border at z=245 runs along one long triangle.
    # Reuse its four actual inner knots, avoiding a new T junction.
    a, b, opposite = old[1342]
    chain = np.array([a, old[1612][1], old[1608][0], old[1609][1], old[1605][0], b])
    if not np.all(chain[:, 2] == 245000) or np.any(np.diff(chain[:, 0]) <= 0):
        raise ValueError("west bank contour changed")
    pending[1342] = np.array([[p, q, opposite] for p, q in zip(chain, chain[1:])])
    # At the far end the existing 221 mm bank continues into a separately
    # fitted patch. Retain both endpoints of that boundary.
    a, _, b = pending[7]
    c = old[1616][2]
    if a.tolist() != [-124000, -90, 237500] or c.tolist() != [-124000, 131, 237500]:
        raise ValueError("west bank toe changed")
    mid = (a + c) // 2
    pending[7] = np.array([pending[7], [a, b, mid], [mid, b, c]])
    # The old chord ran 525 mm above the tree base. Anchor one interior
    # sample, leaving every outer XZ edge unmodified.
    ground = pending[1612]
    weights = np.linalg.solve(np.vstack((ground[:, [0, 2]].T, np.ones(3))), [root[0], root[2], 1])
    if weights.min() <= 0:
        raise ValueError("gymnasium tree left its parent triangle")
    root[1] -= 5
    pending[1612] = np.array([[ground[j], ground[(j+1) % 3], root] for j in range(3)])
    origin = np.array(frames[slot][1:4]) * 1000
    claims = reservations()
    extra = 0
    for i, patch in sorted(pending.items()):
        if i in reserved or raw["ink"][faces[i]].tolist() != [153, 183, 97, 4]:
            raise ValueError("west bank edit conflicts with another owner")
        for owner in claims:
            x0, z0, x1, z1 = np.array(owner["bounds"]) * 1000
            low, high = old[i].min(0), old[i].max(0)
            if key in owner["pages"] or (low[0] <= x1 and high[0] >= x0 and low[2] <= z1 and high[2] >= z0):
                raise ValueError("claimed gymnasium bank")
        native = (patch - origin).ravel()
        if abs(native).max() > 32767 or len(native) % 18 != 9:
            raise ValueError("invalid west bank extension")
        source[7].append([i, (old[i] - origin).ravel().tolist(), native.tolist()])
        extra += len(native) // 9 - 1
    source[5] += extra
    return dict(page=key, chunk=chunk, tree=tree, edited=sorted(pending), extra=extra,
                beforeMm=round(float(old[1612][:, 1] @ weights)), afterMm=int(root[1]))

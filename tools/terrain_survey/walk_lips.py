# SPDX-License-Identifier: GPL-3.0-only
"""Reconcile two split walkway chords with their original hardscape lips.

Both original openings are bounded by a long WSP edge opposite two short
edges. Use the latter as the shared boundary. All earthwork is visual:
the existing 0.5 m contact triangulation supplies the levels, never the
other way round. Keep the earlier grass fans and their parent pick IDs.
"""

from collections import Counter, defaultdict
from itertools import pairwise

import numpy as np
from admin_bed import panel
from entrance_bake import Passage
from grade_surface import Grade
from stair_paving import chain, interior, triangulate
from stitch import odd
from survey import ROOT, read

INDEX = ROOT / "engine/src/content/walkLips.json"
BANK = ("a22df352e049ba7b", 5, 4012, 598)
FINE = ("a6f6e1b0fc7b568a", 50, 2498, 26)
NORTH = (FINE[0], 48, 2440, 46)
WALK = ("c78090533f3e60dc", 12, 6097, 465)
STONE, PAVING, GRASS = 0xB5AD9900, 0xAEAA9900, 0x99B76104


def source(site, key, face, colour):
    i, f = site.face([*key[:3], face])
    old, paint = site.sample(i, f)
    size, x, y, z, q, _, masked = site.frames[i]
    if (masked or q != (.0005 if key in (FINE, NORTH) else .001) or key[3] != size
            or int.from_bytes(bytes(paint), "big") != colour):
        raise ValueError(f"changed walk source {key}/{face}")
    return np.array(old).reshape(3, 3) * (q * 1000) + np.array([x, y, z]) * 1000


def level(grade, vertices):
    return np.rint(grade(vertices / 1000) * 1000).astype(int)


def join_verge(old):
    # A midpoint of the existing 160 fan lies exactly on the long edge
    # of 141. Sampling it independently would open a 6.5 mm vertical gap
    # between two grass faces. Snap the common end to the nearest lower
    # even millimetre and interpolate that same edge exactly.
    seed = old[160]
    a0, b0 = old[141][0, :2].copy()
    mid = (a0 + b0) // 2
    if np.any((a0 + b0)[::2] % 2):
        raise ValueError("inexact grass midpoint")
    target = np.all(seed[:, :, ::2] == mid[::2], axis=2)
    if target.sum() != 2:
        raise ValueError("changed grass fan")
    for face in (141, 142, 160):
        t = old[face]
        t[np.all(t == b0, axis=2)] = mid * 2 - a0
    seed[target] = mid


def join_stone(site):
    # Face 446 abuts two 0.5 mm WSP fragments. Their shared midpoint is
    # 5.5 mm below the chord. Keep the north endpoint unchanged for 448
    # and the neighbouring opening, turning up one 1 mm tick to meet the
    # fine course. The turn has no horizontal projection.
    start, elbow, end = source(site, BANK, 446, STONE).astype(int)
    tip, mid, far = source(site, NORTH, 36, STONE)
    middle, last, other = source(site, FINE, 23, STONE)
    if (not np.array_equal([mid, end, far], [middle, last, other])
            or not np.array_equal(tip - start, [0, .5, 0])
            or not np.array_equal(start + end - 2 * mid, [0, 11, 0])):
        raise ValueError("changed north stone joint")
    mid = mid.astype(int)
    return np.array([[start, elbow, mid], [mid, elbow, end], [start, start + [0, 1, 0], mid]])


def economics(site, grade, seed):
    # The 0.23 m² sliver touches the 21.5 m Z run. Snap just the
    # three grass stations to quarters of the stone chord. The 7 mm and
    # 2 mm end cheeks keep all surrounding courses at their own levels.
    c, a, d = source(site, BANK, 447, STONE).astype(int)
    e, _, f = source(site, BANK, 448, STONE).astype(int)
    a1, b, p = source(site, FINE, 24, STONE)
    b1, c1, p1 = source(site, FINE, 25, STONE)
    if (not np.array_equal([a, d, b, c, p], [e, f, b1, c1, p1])
            or not np.array_equal(a - a1, [0, .5, 0])):
        raise ValueError("changed economics stone courses")
    b = b.astype(int)
    old = {face: source(site, BANK, face, GRASS).astype(int)[None]
           for face in (141, 142, *range(152, 161))}
    old[160] = seed
    low, _, g = old[158][0]
    h, g1, _ = old[157][0]
    _, high, j = old[155][0]
    if not np.array_equal(g, g1) or not np.array_equal(low[::2], d[::2]) or not np.array_equal(
            high[::2], c[::2]):
        raise ValueError("changed economics verge")
    chain_points = np.rint(np.linspace(d, c, 5)).astype(int)
    if np.max(abs(chain_points[1:4, ::2] - np.array([g, h, j])[:, ::2])) > 80:
        raise ValueError("changed economics chord")
    changes = {tuple(k): v for k, v in zip((g, h, j), chain_points[1:4], strict=True)}
    for pieces in old.values():
        for t in pieces.reshape(-1, 3):
            if tuple(t) in changes:
                t[:] = changes[tuple(t)]
            else:
                y = int(level(grade, t[None])[0])
                if t[1] < y - 80:
                    t[1] = y - 5
    join_verge(old)
    old[446] = join_stone(site)
    g, h, j = chain_points[1:4]
    old[447] = np.array([[c, b, j], [b, a, j], [a, h, j], [a, g, h], [a, d, g],
                         [d, low, g], [c, j, high]])
    return old


def cobbles(site, grade, seed):
    old = {face: source(site, WALK, face, GRASS if face < 100 else PAVING).astype(int)[None]
           for face in (50, 54, 78, 79, 80, 87, 150, 152, 162, 164, 168, 169, 172, 173)}
    old[87] = seed
    # Replace the original long chord by the same elbow as faces
    # 168 and 169. There is no extra floor or overlapping patch.
    u, v, w = old[172][0]
    m, w1, _ = old[169][0]
    if not np.array_equal([u, m, w], [*old[168][0, :2], w1]):
        raise ValueError("changed Liuyi outer walk")
    old[172] = np.array([[u, v, m], [m, v, w]])
    # Include every incident face at the three displaced grade points.
    # The outside edge, including the existing walls and the street at
    # either end of this walk, stays locked.
    controls = [w, m, old[78][0, 1]]
    deck = [(face, t) for face, tris in old.items() for t in tris]
    hits = Counter()
    for _, t in deck:
        for a, b in pairwise([*t, t[0]]):
            hits[tuple(sorted((tuple(a[::2]), tuple(b[::2]))))] += 1
    # A station next to an untouched outside edge must also meet that
    # edge's precise height, including where it crosses a support ridge.
    fixed = np.asarray([[a, b] for _, t in deck for a, b in pairwise([*t, t[0]])
                        if hits[tuple(sorted((tuple(a[::2]), tuple(b[::2]))))] == 1])
    first = fixed[:, 0]
    delta = fixed[:, 1] - first
    fitted = defaultdict(list)
    joins = {}
    for face, t in deck:
        extra = []
        for a, b in pairwise([*t, t[0]]):
            k = tuple(sorted((tuple(a[::2]), tuple(b[::2]))))
            if hits[k] != 2:
                continue
            if k not in joins:
                joins[k] = chain(*(np.array(p) * 2 for p in k), grade)
            extra.extend(joins[k] if tuple(a[::2]) == k[0] else joins[k][::-1])
        edge = t[:, ::2] / 1000
        extra.extend(interior(edge))
        points = np.vstack([edge, extra]) if extra else edge
        xyz = np.rint(np.c_[points[:, 0], np.zeros(len(points)), points[:, 1]] * 1000).astype(int)
        xyz[:, 1] = level(grade, xyz)
        plan = xyz[:, None, ::2] - first[:, ::2]
        mix = ((plan * delta[:, ::2]).sum(2) / (delta[:, ::2] ** 2).sum(1)).clip(0, 1)
        projected = first + mix[:, :, None] * delta
        # Blend only at the retained outer rim. A 0.43 m/m rise to the
        # nearest rim avoids folds in the narrowest end triangles. Test
        # actual slope after quantising, including every interior diagonal.
        reach = np.linalg.norm(xyz[:, None, ::2] - projected[:, :, ::2], axis=2) * .43
        lower = (projected[:, :, 1] - reach).max(1)
        upper = (projected[:, :, 1] + reach).min(1)
        xyz[:, 1] = np.rint(np.clip(xyz[:, 1], lower, upper))
        for i, p in enumerate(t):
            if not any(np.array_equal(p, q) for q in controls):
                xyz[i] = p
        pieces = triangulate(edge, points).simplices if extra else [[0, 1, 2]]
        fitted[face].extend(xyz[pieces])
    # The stone is 35 and 31 mm higher than the turf at the two ends.
    # Return the stone face down to the exact turf point. Split vertically
    # so the shared upper edge has no extra vertex.
    for grass, stone, top in ((54, 150, old[150][0, 1]), (87, 173, old[173][0, 1])):
        def neighbours(face):
            return {tuple(q) for triangle in fitted[face]
                    if any(np.array_equal(p[::2], top[::2]) for p in triangle)
                    for q in triangle}
        lower, upper = neighbours(grass), neighbours(stone)
        end, = lower & upper
        foot, = (p for p in lower if np.array_equal(p[::2], top[::2]))
        mid = (foot + top) // 2
        fitted[stone].extend([np.array([top, mid, end]), np.array([mid, foot, end])])
    for face, tris in fitted.items():
        if not odd(tris):
            raise ValueError(f"unpaired walkway {face}")
    return fitted


def assemble(site, spec, key):
    frame = site.meta["frame"]
    grade = Grade(site.capture, frame, site.grid.reshape(frame["rows"], frame["cols"]))
    record, = [r for r in spec["fans"] if tuple(r[:2]) == key[:2]]
    shared = [b for b in spec["entries"]["blocks"] if (b["page"], b["chunk"]) == key[:2]]
    if shared:
        # YS-115's original canopy lip shares the page, not any ground
        # parent. Rebind its pre-edit size after subdivision.
        import yanshan_porch
        b, = shared
        if (key != WALK or b["before"] != record[4] + record[5] or b["extension"]
                or [e[0] for e in b["edits"]] != [391, 392]
                or any(spec["entries"]["recipes"][e[4]] != yanshan_porch.SOURCE for e in b["edits"])):
            raise ValueError("conflicting porch")
    if tuple(record[:4]) != key or record[6] or len(record[7]) != 1:
        raise ValueError("conflicting walkway")
    first, original, children = record[7][0]
    i = site.index[key[:2]]
    if first != (160 if key == BANK else 87) or record[4] != site.frames[i][5]:
        raise ValueError("missing earlier grass fan")
    origin = np.rint(np.asarray(site.frames[i][1:4]) * 1000).astype(int)
    seed = np.reshape(children, (-1, 3, 3)) + origin
    patches = (economics if key == BANK else cobbles)(site, grade, seed)
    corners = np.memmap(site.capture / "corners.bin", dtype="u1", mode="r", shape=(len(site.faces), 12))
    rows = []
    for face, tris in sorted(patches.items()):
        _, f = site.face([*key[:3], face])
        old, ink = site.sample(i, f)
        paint = corners[f].tolist()
        xyz = np.array(tris)
        normals = np.cross(xyz[:, 1] - xyz[:, 0], xyz[:, 2] - xyz[:, 0])
        patch = (xyz - origin).ravel().tolist()
        tops = normals[normals[:, 1] > 0]
        if not len(tops) or np.any(np.linalg.norm(tops[:, ::2], axis=1) > tops[:, 1]):
            raise ValueError(f"folded walkway {face}")
        if ((face == first and old != original) or paint != ink * 3 or not 1 <= len(tris) <= 127
                or len(tris) % 2 != 1 or max(map(abs, patch)) > 32767
                or np.any(normals[:, 1] < 0) or np.any(~normals.any(1))):
            raise ValueError(f"invalid walk subdivision {face}")
        if patch != old:
            rows.append((face, paint, old, patch))
    record[7] = [[face, old, patch] for face, _, old, patch in rows]
    record[5] = sum(len(patch) // 9 - 1 for _, _, _, patch in rows)
    if shared:
        shared[0]["before"] = record[4] + record[5]
    return [*key, *panel(rows)]


def install(bank, walk, spec):
    # Run AFTER the original edge weld, as for road_openings. In particular
    # keep the +1 half-mm tick on fine stone 24 opposite the fitted chord.
    # Neither main block has a weld or a return on a replaced parent.
    edges = {tuple(row[:2]): row for row in spec["groundEdges"]}
    rows, added = [], 0
    for site, key, stamp in ((bank, BANK, 4283533677), (walk, WALK, 2735161480)):
        edge = edges[key[:2]]
        if tuple(edge[:4]) != key or edge[5] != stamp:
            raise ValueError("changed walk edge batch")
        entry, = (r for r in spec["fans"] if tuple(r[:2]) == key[:2])
        if edge[4] != entry[4] + entry[5]:
            raise ValueError("stale walk child count")
        row = assemble(site, spec, key)
        rows.append(row)
        ids = {face for face, _, _ in entry[7]}
        for commands, stride in ((edge[6], 2), (edge[7], 3)):
            active = (np.cumsum(commands[::stride]) - 1) // 3
            if ids.intersection(active) or np.any(active >= entry[4]):
                raise ValueError("walk would overwrite edge command")
        extra = entry[4] + entry[5] - edge[4]
        if extra <= 0:
            raise ValueError("missing walk children")
        edge[4] += extra
        added += extra
    north = edges[NORTH[:2]]
    if tuple(north[:4]) != NORTH or north[4:6] != [46, 4201316245]:
        raise ValueError("changed economics north edge")
    fine = edges[FINE[:2]]
    if (tuple(fine[:4]) != FINE or fine[4:6] != [26, 2528128938]
            or (72, 1) not in zip(np.cumsum(fine[6][::2]) - 1, fine[6][1::2], strict=True)):
        raise ValueError("missing economics stone weld")
    if rows != read(INDEX):
        raise ValueError("unverified walkway slopes")
    return {"parents": sum(len(ids) for row in rows for _, ids in row[5]), "added": added}


def fit_bed(mesh, spec):
    site = Passage(mesh)
    return install(site, site, spec)

# SPDX-License-Identifier: GPL-3.0-only
"""Rejoin the turf outside the Huashan 4 bend to its existing surveyed bed.

The older WSP carries a flat track (-6.69 m) into a later road embankment.
The 2 m survey actually turns between the track and the swimming pool.
Preserve all source footprints, contacts and the road/track/pool models.
Only the four high knots of the original Blender turf underlay can pierce
the corrected surface. Split-normal copies get the same grade.
"""

import gzip
import json
from collections import Counter
from hashlib import sha256
from pathlib import Path

import numpy as np
import shapely as sh
from claims import reservations
from entrance_bake import Passage
from game_relief import ENGINE, packed
from grade_surface import Grade
from lawn_faces import Lawn
from scipy.spatial import Delaunay
from shore_road import road_primitive
from street_clearance import constraints
from survey import read

PAGE = "63a978b7546dacd5"
WEST = "2950f329a51f6197"
FINE = "b277fda4f6ba7c17"
# Original faces way out of grade between the three fixed courses. Face
# addresses are disjoint across 5 and 14. The surrounding ring shares their
# knots but keeps each point on its unmodified outside rim.
# fmt: off
PRIMARY = (
    19, 23, 26, 27, 28, 29, 30, 31, 32, 33, 34, 38, 79, 80,
    81, 83, 84, 89, 103, 112, 127, 129, 130, 131, 132, 163, 164, 165,
    166, 167, 168, 169, 170, 171, 173, 174, 182, 183, 184, 185, 187, 188,
    189, 190, 191, 192, 193, 194, 195, 196, 197, 198, 199, 204, 205, 206,
    207, 208, 209, 210, 279, 280, 524, 525, 526, 527, 528, 529, 566, 567,
    570, 571, 572, 573, 575, 576, 580, 590, 591, 592, 593, 598, 599, 600,
    601, 602,
)
RING = (
    18, 20, 24, 25, 37, 39, 44, 46, 48, 49, 51, 60, 61, 63, 64, 65, 66, 68,
    70, 71, 76, 82,
    85, 88, 90, 104, 105, 106, 108, 109, 111, 113, 114, 117, 121, 123,
    124, 125, 126, 128, 134, 136, 137, 138, 172, 175, 176, 177, 181, 186,
    200, 201, 202, 203, 282, 284, 285, 287, 540, 541, 568, 569, 574, 577,
    578, 579, 581, 583, 588, 594, 596, 597, 603, 607, 630,
)
BREAKS = (
    *PRIMARY, 39, 37, 181, 186, 18, 20, 24, 25, 282, 285, 284, 287, 90,
    88, 76, 71, 70, 85, 108, 177,
)
# The lowered turf continues beyond the original boundary at x=-1391.5.
# Only the exposed pool-side grass, not the infield or stands. Coordinates
# in chunks 1 and 12 need their own keys, since face numbers recur there.
POOL_CORE = {
    5: (43, 45, 50),
    1: (15, 16, 17, 18, 19, 22, 23, 24, 25, 26, 27, 35, 36, 37, 38, 39, 40, 41, 42, 78),
    12: (30, 32, 33, 34, 35, 37, 71, 72, 81, 82, 94, 118, 120, 121, 122, 123,
         125, 134, 135, 136, 138, 147, 148, 151, 152, 153, 154, 161, 162, 163, 166, 167),
}
POOL_RING = {
    1: (20, 21, 28, 29, 30, 31, 33, 48, 60, 63, 64, 65, 66, 67, 70, 73, 76, 79),
    12: (22, 23, 24, 25, 31, 36, 40, 51, 54, 56, 57, 58, 61, 66, 69, 70, 73,
         74, 75, 76, 77, 80, 83, 84, 92, 93, 95, 104, 115, 119, 124, 130, 131, 132,
         133, 137, 139, 140, 141, 142, 143, 145, 149, 150, 156, 159, 164, 165, 169,
         171, 172, 173),
}
# fmt: on
SOURCES = {
    5: (PAGE, 1897, "fb06aa92d32e0438b2b5df9e428524e6f9013d2122069c936c0dc8ba324bda60"),
    14: (
        PAGE,
        5964,
        "adea6fd8f20f20f58b81417685072fbe7dc824e0aede87531d529d8ea87578ec",
    ),
    1: (PAGE, 267, "5b167931e71f3331d6c923fc22cb9b67ef2e0c583674b3969f05efafed4d8ff5"),
    12: (
        WEST,
        4613,
        "6dd39c073892053d53b9c629494d2f34b84dedabaa3bb3380fea7785d121d0cd",
    ),
}
# The stone edge is shared by two WSP pitches. Its original coarse knots
# take precedence at the two joins, otherwise use the nearest millimetre.
CURB = (
    (27, PAGE, 5, 1897, 238),
    (28, FINE, 20, 1247, 21),
    (29, FINE, 19, 1231, 8),
    (30, FINE, 19, 1231, 7),
    (528, PAGE, 5, 1897, 229),
    (529, PAGE, 5, 1897, 228),
    (600, FINE, 17, 1189, 2),
    (601, FINE, 17, 1189, 1),
    (279, PAGE, 14, 5964, 353),
    (280, PAGE, 14, 5964, 352),
)
VERGE = "hsporch-verge-0"
UNDERLAY = "c2e9f5bdc89e645ca8436b073906f27168db06fac80816e23e38681ee4860b13"
POOL = "587fdfaadbcb084a109fc5d9b5048940be35fa35e5f0afd6af0b6845e106f617"
TRACK = "900424b9b87bf1182069cb03d914920354ba15f86b0f21c92a8d93795e940539"
# The other side of the track, between the footpath and the red apron.
# Leave the path shoulders (including 5, 14 and 15) and prior pool fans alone.
TRACK_BANK = (10, 11, 12, 13, 16, 17, 18, 19, 20, 21, 22, 23, 53)
TRACK_SOURCE = "a59cc1711ae4506da5e13159dd7135e943d601f8f08e5ffb26a494a9c1d4dee9"
TURN = (342, 343, 346, 347, 348, 349, 350, 351)
TURN_SOURCE = "21b42e64c60344e657aba99800b026916ed5410f0d2e688c134ccbfd5f910cd4"
PRIOR_POOL = "c495823be7781d80011b018fbfa7fdcc4964265ef5b65592d6457c68bc90f4f6"


def track_cuts(placements):
    # 343, 346, 347 and 351 are lowered by the track. Their neighbours
    # 342, 348, 349 and 350 share the same corners but belong to the pool.
    for name, model, chunk, fragment, size, ids, digest in (
        (
            "track",
            TRACK,
            11,
            4251,
            362,
            TRACK_BANK,
            "de12419260278abecdae20f02d20fbbe5f457d1fcd1267659a04d3810dca2b21",
        ),
        (
            "track",
            TRACK,
            12,
            4613,
            554,
            TURN,
            "3b40f6faaa981a3eb287d91592d77c829dbf30b277212ae8ad859ee5d3056f90",
        ),
        (
            "pool",
            POOL,
            12,
            4613,
            554,
            TURN,
            "fb5f657634e5701c6ebee66be5d78cb435d04c7f6184fc96c720f326cbefc503",
        ),
    ):
        (p,) = [v for v in placements if v["site"] == "huashan-" + name]
        if p["asset"] != "hs" + name or p["sha256"] != model:
            raise ValueError(f"changed Huashan {name} owner")
        (block,) = [
            r
            for r in p["render"]
            if (r["page"], r["chunk"], r["fragment"], r["faces"])
            == (WEST, chunk, fragment, size)
        ]
        cuts = [r for r in block["lower"] if r[0] // 3 in ids]
        if (
            any(begin <= i < begin + n for begin, n in block["drop"] for i in ids)
            or sha256(packed(cuts)).hexdigest() != digest
        ):
            raise ValueError(f"changed Huashan {name} lowering")


def pool_cuts(placements):
    """Bind each added core face to the old owner that lowered it."""
    (pool,) = [p for p in placements if p["site"] == "huashan-pool"]
    if pool["asset"] != "hspool" or pool["sha256"] != POOL:
        raise ValueError("changed Huashan pool owner")
    lower = []
    for chunk, ids in POOL_CORE.items():
        page, fragment, _ = SOURCES[chunk]
        (block,) = [
            r
            for r in pool["render"]
            if (r["page"], r["chunk"], r["fragment"]) == (page, chunk, fragment)
        ]
        for i in ids:
            lower.append(
                [page, chunk, i, [r for r in block["lower"] if r[0] // 3 == i]]
            )
    if sha256(packed(sorted(lower))).hexdigest() != (
        "23dadf4bf736798858fc6edad6aed5e3eaefd2c4bfa8b834003d7bfa405143fc"
    ):
        raise ValueError("changed Huashan pool lowering")


def address(chunk, face):
    return (chunk, face) if chunk in POOL_RING else face


def sides(tri):
    return [
        tuple(sorted((tuple(a), tuple(b))))
        for a, b in zip(tri, np.roll(tri, -1, axis=0), strict=True)
    ]


def upward(tri):
    return np.cross(tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0])


def kerb(site, source):
    anchors, locked = {}, set()
    originals = []
    for face, *address in CURB:
        slot, row = site.face(address)
        raw, ink = site.sample(slot, row)
        originals.append(raw)
        f = site.frames[slot]
        p = np.rint((np.reshape(raw, (3, 3)) * f[4] + f[1:4]) * 2000).astype(int)
        lip = p[
            np.array(
                [tuple(v[::2]) in set(map(tuple, source[face][:, ::2] * 2)) for v in p]
            )
        ]
        if len(lip) != 2 or ink != [181, 173, 153, 0]:
            raise ValueError("changed Huashan flagstone")
        locked.add(tuple(sorted(tuple(v[::2] // 2) for v in lip)))
        for v in lip:
            key = tuple(v[::2] // 2)
            if abs(anchors.get(key, v[1]) - v[1]) > 1:
                raise ValueError("split Huashan flagstone")
            if key not in anchors or not v[1] % 2:
                anchors[key] = v[1]
    if (
        len(anchors) != 11
        or len(locked) != 10
        or sha256(packed(originals)).hexdigest()
        != "59aec3bf810dd5440563bc9f9dcb1bbf6e9a49c0c30df30c52e0f973c40f7ab4"
    ):
        raise ValueError("changed Huashan curb")
    return {k: round(int(y) / 2) for k, y in anchors.items()}, locked


def stations(key):
    """Use exact integer stations. Matching edge chains in reverse order
    and inserting pairs preserve the parent's address in the pick table."""
    a, b = np.array(key)
    n = np.gcd.reduce(abs(b - a))
    knots = set()
    for u, v in zip([*a, sum(a)], [*b, sum(b)], strict=True):
        if u == v:
            continue
        for line in range((min(u, v) // 2000 + 1) * 2000, max(u, v), 2000):
            pos = round((line - u) * n / (v - u))
            if 0 < pos < n:
                knots.add(pos)
    if len(knots) % 2:
        span = np.array([0, *sorted(knots), n])
        i = np.argmax(np.diff(span))
        knots.add((span[i] + span[i + 1]) // 2)
    if len(knots) % 2:
        raise ValueError("unpaired Huashan split")
    return [tuple(a + (b - a) // n * k) for k in sorted(knots)]


def level(points, grade):
    xyz = np.zeros((len(points), 3), int)
    xyz[:, ::2] = points
    xyz[:, 1] = np.rint(grade(xyz / 1000) * 1000).astype(int) - 6
    return xyz


def split(xyz):
    if len(xyz) == 3:
        return xyz[None]
    # QHull's facets have no storage order; normalise both start and order.
    ids = Delaunay(xyz[:, ::2] - xyz[0, ::2]).simplices[:, ::-1]
    order = np.take_along_axis(ids, (ids.argmin(1)[:, None] + np.arange(3)) % 3, axis=1)
    return xyz[sorted(order.tolist())]


def cells(grade, deck):
    lo = deck[:, :, ::2].min((0, 1)) // 2 * 2
    hi = deck[:, :, ::2].max((0, 1))
    x, z = np.meshgrid(np.arange(lo[0], hi[0], 2.0), np.arange(lo[1], hi[1], 2.0))
    points = np.stack([x.ravel(), np.zeros(x.size), z.ravel()], axis=-1)
    tri = (
        points[:, None, None, :]
        + np.array(
            [[[0, 0, 0], [0, 0, 2], [2, 0, 0]], [[2, 0, 0], [0, 0, 2], [2, 0, 2]]]
        )
    ).reshape(-1, 3, 3)
    tri[:, :, 1] = grade(tri)
    return tri


def refine(grade, tri, base):
    """Insert interior extrema missed by the first triangulation. A wrong
    diagonal through a steep cell can put its centre half a metre too low."""
    ground = cells(grade, tri / 1000)
    hull = sh.Polygon(base[:, ::2]).buffer(-9)
    xyz = np.unique(tri.reshape(-1, 3), axis=0)
    for _ in range(9):
        xz, dr, _ = constraints(ground, tri / 1000)
        pts = np.unique(
            np.rint(xz[(dr > 0.012) | (dr < -0.022)] * 1000).astype(int), axis=0
        )
        pts = pts[sh.contains_xy(hull, pts[:, 0], pts[:, 1])]
        if not len(pts):
            break
        more = np.unique(np.vstack([xyz, level(pts, grade)]), axis=0)
        if len(more) == len(xyz):
            break
        xyz = more
        tri = split(xyz)
    return tri


def rebuild(source, grade, anchors, locked, primary=PRIMARY, breaks=BREAKS):
    outline = {i: t[:, ::2] for i, t in source.items()}
    keys = {tuple(v) for i in primary for v in outline[i]}
    counts = Counter(e for p in outline.values() for e in sides(p))
    shared = {
        e: stations(e)
        for i in breaks
        for e in sides(outline[i])
        if counts[e] == 2 and e not in locked
    }
    if any(counts[e] != 1 for e in locked):
        raise ValueError("overlapped Huashan curb")
    for chain in shared.values():
        keys.update(chain)
    inside = {}
    for face in breaks:
        p = outline[face]
        lo, hi = p.min(0), p.max(0)
        grid = (
            np.mgrid[
                (lo[0] // 2000 + 1) * 2000 : hi[0] : 2000,
                (lo[1] // 2000 + 1) * 2000 : hi[1] : 2000,
            ]
            .reshape(2, -1)
            .T
        )
        inside[face] = sorted(
            map(tuple, grid[sh.contains(sh.Polygon(p), sh.points(grid))])
        )
        keys.update(inside[face])
    sampled = level(sorted(keys), grade)
    heights = {tuple(p[::2]): p[1] for p in sampled}
    heights.update(anchors)
    out = {}
    for i, p in source.items():
        rows = list(map(tuple, outline[i]))
        for edge in sides(outline[i]):
            rows += shared.get(edge, [])
        rows += inside.get(i, [])
        old = {tuple(k[::2]): k[1] for k in p}
        xyz = [
            [x, heights[x, z] if (x, z) in heights else old[x, z], z] for x, z in rows
        ]
        tri = split(np.array(xyz))
        out[i] = refine(grade, tri, p) if i in primary else tri
    return out


def boundary(out):
    edges = {}
    for deck in out.values():
        for tri in deck.reshape(-1, 3, 3):
            for i, e in enumerate(sides(tri[:, ::2])):
                edges.setdefault(e, []).append(tri[[i, (i + 1) % 3]])
    return edges


def inspect_edges(source, out, anchors):
    old, new = boundary(source), boundary(out)
    if {k for k, v in old.items() if len(v) == 1} != {
        k for k, v in new.items() if len(v) == 1
    }:
        raise ValueError("unpaired Huashan split")
    # An old rim may already use two levels. Never introduce a new
    # mismatch and never unpin the outer side of the surrounding ring.
    fixed = {tuple(p) for tri in source.values() for p in tri}
    for edge, rows in new.items():
        if len(rows) == 1:
            for p, q in zip(old[edge][0], rows[0], strict=True):
                if anchors.get(tuple(p[::2]), p[1]) != q[1]:
                    raise ValueError("moved Huashan outer edge")
        elif len(rows) == 2:
            for p, q in zip(rows[0], rows[1][::-1], strict=True):
                if p[1] != q[1] and not {tuple(p), tuple(q)} <= fixed:
                    raise ValueError("split Huashan levels")
        else:
            raise ValueError("overlapping Huashan panels")


def blend(out, *, rise=None):
    """Keep the exact outer rim. Limit steep interpolation against a fixed
    edge on each side of the transition, including narrow corner slivers."""
    rim = np.stack([a[0] for a in boundary(out).values() if len(a) == 1])
    end = rim[:, :, ::2]
    xyz, key = np.unique(
        np.vstack(list(out.values())).reshape(-1, 3), axis=0, return_inverse=True
    )
    pinned = set(map(tuple, end.reshape(-1, 2)))
    movable = np.array([tuple(x) not in pinned for x in xyz[:, ::2]])
    a = end[:, 0]
    u = end[:, 1] - a
    d = xyz[:, None, ::2] - a
    t = ((d * u).sum(2) / (u * u).sum(1)).clip(0, 1)
    dist = np.linalg.norm(d - u * t[:, :, None], axis=2)
    y = rim[:, 0, 1] + np.diff(rim[:, :, 1], axis=1).ravel() * t
    if rise is None:
        cap = np.clip(xyz[:, 1], (y - dist * 2.05).max(1), (y + dist * 1.35).min(1))
        col = np.take_along_axis(y, np.argmin(dist, axis=1)[:, None], 1).ravel()
        cap += (col - cap) * np.clip(1 - dist.min(1) / 120, 0, 1)
    else:
        # This side of the track was only pushed down. Never exceed the
        # support target, even close to an existing higher rim.
        cap = np.minimum(xyz[:, 1], (y + dist * rise).min(1))
    xyz[movable, 1] = np.rint(cap[movable]).astype(int)
    new = xyz[key.ravel()].reshape(-1, 3, 3)
    at = 0
    for i, deck in out.items():
        out[i] = new[at : at + len(deck)]
        at += len(deck)


def underlay(atlas, earth):
    """Lower only the high corner(s) of the second Blender turf if their
    triangle would emerge through the new soil. Retain its buried toe."""
    source = read(Path(__file__).with_name("paved_walks.json"))["sources"]["hsporch"]
    part = road_primitive(ENGINE, atlas, {**source, "part": VERGE})
    xyz = part.positions()
    m = xyz[part.index]
    good = np.flatnonzero(upward(m)[:, 1] > 0.00001)
    xz, dy, k = constraints(earth, m[good])
    hot = dy > -0.012
    if not hot.any():
        raise ValueError("missing Huashan underlay crossing")
    rims = m[good[k[hot]]][:, :, ::2]
    uv = np.einsum(
        "ni,nij->nj", xz[hot] - rims[:, 0], np.linalg.inv(rims[:, 1:] - rims[:, :1])
    )
    weights = np.c_[1 - uv.sum(1), uv].clip(0, 1)
    t = part.index[good[k[hot]]]
    high = weights * (xyz[t, 1] > -6.38)
    if np.any(high.sum(1) < 1.0e-6):
        raise ValueError("Huashan verge toe would move")
    drop = np.zeros(len(xyz))
    reach = (dy[hot] + 0.012) / high.sum(1)
    for i in np.unique(t[high > 0]):
        drop[(xyz == xyz[i]).all(1)] = reach[(t == i).any(1)].max()
    selected = np.flatnonzero(drop > 0)
    old = np.rint(xyz[selected] * 1000).astype(int)
    y = np.floor((xyz[selected, 1] - drop[selected]) * 1000).astype(int)
    if (
        len(np.unique(old, axis=0)) != 4
        or len(selected) != 22
        or np.any(old[:, 1] - y > 2000)
        or not np.all(
            np.rint(part.attrib("COLOR_0")[selected] * 255) == [17, 29, 8, 255]
        )
    ):
        raise ValueError("changed grass split or material")
    result = {
        **source,
        "part": VERGE,
        "vertices": len(xyz),
        "rows": np.c_[selected, old, y].tolist(),
    }
    moved = xyz.copy()
    moved[selected, 1] = y * 0.001
    after = constraints(earth, moved[part.index[good]])[1]
    if (
        after.max() > -0.01199
        or sha256(packed(dict(sorted(result.items())))).hexdigest() != UNDERLAY
    ):
        raise ValueError("unverified Huashan underlay")
    return result


def verify(source, out, grade, primary=PRIMARY):
    for i, tri in out.items():
        before = upward(source[i][None])[:, 1].item()
        n = upward(tri)
        if (
            n[:, 1].min() <= 0
            or n[:, 1].sum() != before
            or np.any(np.linalg.norm(n[:, ::2], axis=1) > n[:, 1] * 3)
        ):
            raise ValueError(f"changed or folded Huashan footprint {i}")
    core = np.vstack([out[i] for i in primary]) / 1000
    xz, diff, _ = constraints(cells(grade, core), core)
    if not len(xz) or abs(diff).max() > 0.095:
        raise ValueError("Huashan bend misses the ground")
    return round(float(abs(diff).max()), 6)


def clearance(atlas, earth, asset, name, digest):
    part = road_primitive(
        ENGINE, atlas, {"asset": asset, "part": name, "sha256": digest}
    )
    deck = part.positions()[part.index]
    up = upward(deck)[:, 1] > 0.00001
    delta = constraints(deck[up], earth)[1]
    if not len(delta) or delta.max() > -0.008:
        raise ValueError("Huashan turf crosses " + name)
    return round(float(-delta.max()), 6)


def bank_panels(source, grade):
    """Keep both original heights at a pre-existing split rim. Use 1 m
    interior samples for the narrow transition to the untouched perimeter.
    Shared edges take only the paired integer stations from rebuild()."""
    rim = {p for e, sides in boundary(source).items() if len(sides) == 1 for p in e}
    out = rebuild(source, grade, {}, set(), (), TRACK_BANK + TURN)
    # The first coarse station on 10/17 is 1.3 m from their fixed north
    # corner. Subdivide that diagonal in pairs on both sides of the line.
    common = set(sides(source[10][:, ::2])) & set(sides(source[17][:, ::2]))
    ((a, b),) = common
    ramp = np.array(b) + np.array([[500], [1000]]) * np.sign(np.subtract(a, b))
    for i, raw in source.items():
        footprint = raw[:, ::2]
        lo = footprint.min(0) // 1000 * 1000
        hi = footprint.max(0)
        grid = np.mgrid[lo[0] : hi[0] : 1000, lo[1] : hi[1] : 1000].reshape(2, -1).T
        inner = grid[sh.contains(sh.Polygon(footprint).buffer(-125), sh.points(grid))]
        if i in (10, 17):
            inner = np.vstack((inner, ramp))
        points = np.unique(np.vstack((out[i].reshape(-1, 3)[:, ::2], inner)), axis=0)
        tri = split(level(points, grade))
        for p in raw:
            if tuple(p[::2]) in rim:
                tri[np.all(tri[:, :, ::2] == p[::2], axis=2)] = p
        out[i] = tri
    blend(out, rise=0.38)
    inspect_edges(source, out, {})
    for i, tri in out.items():
        n = upward(tri)
        if (
            n[:, 1].min() <= 0
            or n[:, 1].sum() != upward(source[i][None])[0, 1]
            or np.any(np.linalg.norm(n[:, ::2], axis=1) > n[:, 1] * 0.8)
        ):
            raise ValueError("folded Huashan track bank")
    return out


def bank_underlay(atlas, earth, asset, digest):
    part = road_primitive(
        ENGINE, atlas, {"asset": asset, "part": asset + "-verge-0", "sha256": digest}
    )
    deck = part.positions()[part.index]
    buried = constraints(earth, deck[upward(deck)[:, 1] > 1.0e-5])[1]
    if not len(buried) or buried.max() > -0.12:
        raise ValueError("unverified Huashan track underlay")
    return round(float(-buried.max()), 6)


def fit_track_bank(atlas, site, spec, placements, grade, wet, colors):
    track_cuts(placements)
    if (
        wet[450:460, 81:88].any()
        or grade.index.reshape(grade.grid.shape)[450:459, 81:87].any()
        or sha256(grade.grid[450:460, 81:88].astype("<i2").tobytes()).hexdigest()
        != "c094ba94c91fed62976d2e6c25ab2c8af6abe287a4b6c6ad87e82a74c096b5b1"
    ):
        raise ValueError("changed Huashan track bed")
    lawn = Lawn(site, spec, (WEST, 11), (4251, TRACK_BANK, [], TRACK_SOURCE))
    # Chunk 12 has no GroundEdges record (see slope_lawn). Append only
    # after the 84 signed pool fans, retaining all prior drawing ordinals.
    (prior,) = [r for r in spec["fans"] if r[:2] == [WEST, 12]]
    if sha256(packed(prior)).hexdigest() != PRIOR_POOL or any(
        r[:2] == [WEST, 12] for r in spec["groundEdges"]
    ):
        raise ValueError("changed Huashan pool fans")
    local = {**spec, "groundEdges": [[WEST, 12, 4613, 554, sum(prior[4:6]), 0, [], []]]}
    turn = Lawn(site, local, (WEST, 12), (4613, TURN, [], TURN_SOURCE))
    rows = [site.face((*f.key, f.block[2], i))[1] for f in (lawn, turn) for i in f.old]
    if (
        lawn.original is not None
        or lawn.step != 2
        or turn.step != 2
        or not np.all(colors[rows] == [153, 183, 97, 4] * 3)
    ):
        raise ValueError("changed Huashan track grass")
    out = bank_panels(
        {i: t[0] // 2 for f in (lawn, turn) for i, t in f.old.items()}, grade
    )
    earth = np.vstack(list(out.values())) / 1000
    track = clearance(atlas, earth, "hstrack", "hstrack-track-0", TRACK)
    path = clearance(atlas, earth, "hstrack", "hstrack-road_mesh-0", TRACK)
    pool = clearance(atlas, earth, "hspool", "hspool-road_mesh-0", POOL)
    under = min(
        bank_underlay(atlas, earth, "hstrack", TRACK),
        bank_underlay(atlas, earth, "hspool", POOL),
    )
    added = 0
    for f in (lawn, turn):
        f.panels = {i: out[i] * 2 for i in f.old}
        added += f.finish({})
    lawn.commit(spec)
    turn.commit(spec)
    return {
        "sources": [[WEST, 11, 4251], [WEST, 12, 4613]],
        "faces": len(out),
        "added": added,
        "trackM": track,
        "pathM": path,
        "poolM": pool,
        "underlayM": under,
    }


def slope_lawn(site, spec, chunk):
    page, fragment, digest = SOURCES[chunk]
    key = (page, chunk)
    if chunk in POOL_RING:
        # These two standalone, unsplit source chunks have no edge commands.
        # Keep the empty counter local to Lawn. Never emit a fictitious
        # ground-edge page, or overwrite any future owner's corrections.
        if any(tuple(r[:2]) == key for r in (*spec["fans"], *spec["groundEdges"])):
            raise ValueError("claimed Huashan pool edge")
        size = site.blocks[site.index[key]][4]
        spec = {**spec, "groundEdges": [[page, chunk, fragment, size, size, 0, [], []]]}
        ids = sorted((*POOL_CORE[chunk], *POOL_RING[chunk]))
    else:
        ids = sorted(
            i
            for i in (*PRIMARY, *RING, *POOL_CORE[5])
            if (279 <= i <= 287) == (chunk == 14)
        )
    return Lawn(site, spec, key, (fragment, ids, [], digest))


def fit_slope(atlas, mesh, spec):
    site = Passage(mesh)
    frame = site.meta["frame"]
    grade = Grade(mesh, frame, site.grid.reshape(frame["rows"], frame["cols"]))
    if any({PAGE, FINE, WEST}.intersection(r["pages"]) for r in reservations()):
        raise ValueError("reserved Huashan bend")
    wet = np.unpackbits(
        np.fromfile(mesh / "water.u8", "u1"), bitorder="little", count=site.grid.size
    ).reshape(grade.grid.shape)
    # X=-1438..-1338, Z=-240..-192. The solver uses the actual coarse
    # diagonal; reject new sub-cell refinements or a different survey.
    if (
        [frame[k] for k in ("x", "z", "cell", "rows", "cols")]
        != [-1600, -1152, 2, 993, 1601]
        or wet[456:481, 81:132].any()
        or grade.index.reshape(grade.grid.shape)[456:480, 81:131].any()
        or sha256(grade.grid[456:481, 81:132].astype("<i2").tobytes()).hexdigest()
        != "dfb89e92572ca08bd5206dee7db18cf9667b49106b937fa0bb72cb526ee79996"
    ):
        raise ValueError("changed Huashan dry ground")
    packet = gzip.decompress((ENGINE / "public/campus/hsreal.bin.gz").read_bytes())
    placements = json.loads(packet[4 : 4 + int.from_bytes(packet[:4], "little")])[
        "placements"
    ]
    pool_cuts(placements)
    west = tuple(address(c, i) for c, ids in POOL_CORE.items() for i in ids)
    lawns = []
    source = {}
    colors = np.memmap(mesh / "corners.bin", mode="r", dtype="u1").reshape(-1, 12)
    for chunk, (page, fragment, _) in SOURCES.items():
        lawn = slope_lawn(site, spec, chunk)
        rows = [site.face((page, chunk, fragment, i))[1] for i in lawn.old]
        if lawn.step != 2 or not np.all(colors[rows] == [153, 183, 97, 4] * 3):
            raise ValueError("changed Huashan grass frame or paint")
        lawns.append(lawn)
        source.update({address(chunk, i): t[0] // 2 for i, t in lawn.old.items()})
    if any(r["part"] == VERGE for r in spec["graded"]):
        raise ValueError("duplicate Huashan verge")
    anchors, locked = kerb(site, source)
    out = rebuild(source, grade, anchors, locked, PRIMARY + west, BREAKS + west)
    blend(out)
    inspect_edges(source, out, anchors)
    peak = verify(source, out, grade)
    pool_peak = verify(source, out, grade, west)
    if pool_peak > 0.025:
        raise ValueError("Huashan pool shoulder missed its support")
    earth = np.vstack(list(out.values())) / 1000
    pool = clearance(atlas, earth, "hspool", "hspool-road_mesh-0", POOL)
    track = clearance(atlas, earth, "hstrack", "hstrack-track-0", TRACK)
    verge = underlay(atlas, earth)
    added = 0
    for lawn in lawns:
        lawn.panels = {i: out[address(lawn.key[1], i)] * 2 for i in lawn.old}
        added += lawn.finish({})
    for lawn in lawns:
        lawn.commit(spec)
    spec["graded"].append(verge)
    return {
        "sources": [[p, c, f] for c, (p, f, _) in SOURCES.items()],
        "faces": len(out),
        "core": len(PRIMARY) + len(west),
        "added": added,
        "coreErrorM": peak,
        "poolErrorM": pool_peak,
        "trackM": track,
        "poolM": pool,
        "copiedKnots": len(verge["rows"]),
        "westTrack": fit_track_bank(atlas, site, spec, placements, grade, wet, colors),
    }

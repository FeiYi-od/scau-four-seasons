# SPDX-License-Identifier: GPL-3.0-only
"""Recover the surveyed face of QB-020's second, withdrawn stair.

All dimensions are integer 0.5 mm ticks except while evaluating physical
heights and intersecting the grass with the two paved channels. This is
a post-grade authoring operation. No bed, transit or contact layer moves.
"""

import numpy as np
import shapely as sh
from scipy.spatial import Delaunay
from collections import defaultdict
from street_clearance import constraints, lower
from hashlib import sha256
from paving_diagonals import stable_faces
from west_walks import ticks, need
from grade_surface import Grade
from collections import Counter

BLOCK = ("9c6cfb3af80027ca", 10, 0, 4273)
TOP = (
    *range(60, 67),
    68,
    69,
    70,
    311,
    312,
    313,
    314,
    *range(319, 331),
    *range(339, 343),
    *range(363, 373),
)


def edge(a, b):
    return tuple(sorted((tuple(a), tuple(b))))


def up(q):
    return np.cross(q[..., 1, :] - q[..., 0, :], q[..., 2, :] - q[..., 0, :])[..., 1]


def tile(xyz, order, grade):
    ptr = {int(k): i for i, k in enumerate(order)}
    forms = {i: xyz[ptr[i]] for i in TOP}
    edges = defaultdict(list)
    for i, p in forms.items():
        a = p[:, ::2]
        for u, v in zip(a, a[[1, 2, 0]]):
            edges[edge(u, v)].append(i)
    # Leave the outside uncut. Hold every external control apart from
    # 323/324, the lowered backers of the two restored stones.
    anchors = {}
    for i, p in forms.items():
        if i in (323, 324):
            continue
        a = p[:, ::2]
        for u, v, y in zip(a, a[[1, 2, 0]], p[:, 1]):
            if len(edges[edge(u, v)]) == 1:
                anchors[tuple(u)] = y
    # Preserve the levels at the two ends of the former landing.
    anchors[tuple(forms[323][0, ::2])] = forms[326][1, 1]
    anchors[tuple(forms[324][1, ::2])] = forms[313][0, 1]
    # Four internodes per shared edge keep the perimeter odd and leave
    # both incident faces on exactly the same native line and lattice.
    out = {}
    for i, p in forms.items():
        rim = p[:, ::2]
        xz = list(rim)
        for u, v in zip(rim, rim[[1, 2, 0]]):
            if len(edges[edge(u, v)]) == 2 or i in (323, 324):
                xz.extend([u + (v - u) * n // 5 for n in range(1, 5)])
        shape = sh.Polygon(rim)
        x, z, u, v = map(int, shape.bounds)
        step = 1000 if i in (68, 69, 323, 324) else 2000
        pts = np.mgrid[x // step * step : u : step, z // step * step : v : step].reshape(2, -1).T
        xz.extend(pts[sh.contains_xy(shape.buffer(-120), *pts.T)])
        xz = np.asarray(xz)
        sample = np.column_stack([xz[:, 0], np.zeros(len(xz), int), xz[:, 1]])
        # Never introduce a cliff where this small repair ends at a higher, unreviewed bay.

        weights = (sample[:, ::2] - p[0, ::2]) @ np.linalg.inv(p[1:, ::2] - p[0, ::2])
        bary = np.column_stack([1 - weights.sum(1), weights])
        along = np.array([anchors.get(tuple(point[::2]), np.nan) for point in p]) / 2000 - grade(p / 2000)
        delta = np.where(along > 0.15, along, 0.0)
        sample[:, 1] = np.rint((grade(sample / 2000) + bary @ delta) * 500) * 4
        need(not np.any(sample % 4), "South apron off 2 mm lattice")
        for point in sample:
            key = tuple(point[::2])
            if key in anchors:
                point[1] = anchors[key]
        path = Delaunay(xz - xz.min(0)).simplices[:, ::-1]
        path = stable_faces((xz - xz.min(0)) // 4, path)
        path = np.take_along_axis(path, (path.argmin(1)[:, None] + np.arange(3)) % 3, axis=1)
        tri = sample[np.asarray(sorted(path.tolist()))]
        need(
            np.all(up(tri) > 0) and up(tri).sum() == up(p) and len(tri) % 2 == 1 and len(tri) <= 127,
            "invalid fan " + str(i),
        )
        out[i] = tri
    audit(out, forms)
    return out


def audit(mesh, forms):
    def edges(faces):
        e = Counter((tuple(a), tuple(b)) for f in faces for a, b in zip(f, f[[1, 2, 0]]))
        return e - Counter({(a, b): n for (b, a), n in e.items()})

    # Every interior edge must cancel an identical opposite edge in XYZ.
    # The original outer rim is immutable except the two lifted stones.
    installed = edges(np.vstack(list(mesh.values())))
    boundary = Counter()
    for i, f in forms.items():
        if i in (323, 324):
            continue
        boundary += edges([f])
    rev = Counter({(a, b): n for (b, a), n in boundary.items()})
    outside = boundary - rev
    for i in (323, 324):
        f = forms[i]
        for u, v in zip(f, f[[1, 2, 0]]):
            a, b = tuple(u[::2]), tuple(v[::2])
            for e in list(outside):
                if tuple(e[0][::2]) == b and tuple(e[1][::2]) == a:
                    del outside[e]
    need(
        not (outside - installed) and sum((installed - outside).values()) == 10, "Unmatched slope station"
    )


def return_faces(tiles, xyz, ord, turf):
    from review_plantings import planes

    walls = sh.polygons(turf[:, :, ::2])
    eq = planes(turf)
    chain = []
    for k in (323, 324):
        a, b = xyz[np.flatnonzero(ord == k)[0], :2]
        xz = np.linspace(a[::2], b[::2], 6).round().astype(int)
        keys = {tuple(x[::2]): x for x in tiles[k].reshape(-1, 3)}
        chain.extend([keys[tuple(key)] for key in xz[: 5 if k == 323 else 6]])
    chain = np.array(chain)
    depth = np.zeros(len(chain), dtype=int)
    # Difference to every intersected soil plane is affine on that
    # segment. Lower only the bottom of the vertical return to the
    # furthest witness, with one native 2 mm step of cover.
    for j, (u, v) in enumerate(zip(chain, chain[1:])):
        seg = sh.LineString([u[::2] / 2000, v[::2] / 2000])
        clipped = sh.intersection(walls, seg)
        xz, rows = sh.get_coordinates(clipped, return_index=True)
        t = (xz * 2000 - u[::2]) @ (v - u)[::2] / np.dot((v - u)[::2], (v - u)[::2])
        floor = (np.c_[xz, np.ones(len(xz))] * eq[rows]).sum(1)
        clearance = u[1] + (v[1] - u[1]) * t - floor * 2000
        depth[j : j + 2] = np.maximum(depth[j : j + 2], int(np.ceil(clearance.max() / 4)) * 4 + 4)
    need(np.all((depth > 0) & (depth <= 224)), "Changed cut thickness")
    under = chain.copy()
    under[:, 1] -= depth
    for k, n in ((323, 0), (324, 5)):
        extra = []
        for j in range(n, n + 5):
            u, v = chain[j : j + 2]
            a, b = under[j : j + 2]
            extra.extend([[v, u, a], [a, b, v]])
        tiles[k] = np.vstack([tiles[k], extra])


WALK = ("68fcc1489840a0a6", 2, 1, 63)
ROAD = (20, 21, 22, 23, 24, 26, 27, 30, 31, 32, 33, 34)
SOURCE = "2def0727a776da15e06ae03bb8378bc20fbb602c5077ae57d3aebbb0f862bc35"


def record(client, span, use):
    return np.c_[
        client.order[span][use],
        client.v["face"][span][use],
        ticks(client.v["p"][span][use]).reshape(-1, 9),
        client.colours[span][use].reshape(-1, 12),
    ]


def stitch(tiles, adjusted, lookup):
    # The 1.4 m grass edge abuts a subdivided bank. Carry its actual
    # intersections into the long triangle instead of draping one side.
    def at(n):
        return adjusted[lookup[n]]

    corner, west, end = at(1676)
    east, start, apex = at(1750)
    # A second, collinear knot keeps both fans odd on the 2 mm lattice.
    middle = start + (end - start) * 3 // 5
    left = np.array([[corner, west, start], [corner, start, middle], [corner, middle, end]])
    border = [start, middle, end, at(1690)[1], at(1692)[1], at(1680)[2], at(1682)[2]]
    # Where the bank dives under the sloping stone, follow the true lower
    # edge. Terminate the return at the original upright beside 329.
    foot = [border[-1], at(1684)[2], at(1686)[2]]
    lo, hi = at(1688)[1:]
    base = at(2386)[0]
    last = east.copy()
    last[1] = (lo[1] + (east[0] - lo[0]) * (hi[1] - lo[1]) // (hi[0] - lo[0])) // 4 * 4
    need(np.array_equal(base[::2], east[::2]) and lo[0] < east[0] < hi[0], "Changed toe station")
    foot.append(last)
    for v in foot[1:3]:
        top = v.copy()
        a = foot[0]
        top[1] = a[1] + round((v[0] - a[0]) * (east[1] - a[1]) / (4 * (east[0] - a[0]))) * 4
        border.append(top)
    border.append(east)
    faces = [[b, a, apex] for a, b in zip(border, border[1:])]
    i, j, k, l = border[-4:]
    _, u, v, w = foot
    faces.extend([[i, j, u], [j, k, v], [j, v, u], [k, l, base], [k, base, w], [k, w, v]])
    right = np.array(faces)
    for n, p in ((1676, left), (1750, right)):
        need(np.all(up(p) >= 0) and up(p).sum() == up(at(n)) and not np.any(p % 4), "Moved lateral turf")
        tiles[n] = p
    need(
        (np.cross(right[-6:, 1] - right[-6:, 0], right[-6:, 2] - right[-6:, 0])[:, 2] < 0).all(),
        "Flipped lateral return",
    )


def seat(client, changes, splits, sweep):
    b = client.lookup[BLOCK]
    span = client.slots(b)
    need(client.frames[b] == [2348, 1314, -10, -326, 0.002], "Changed south apron")
    xyz = ticks(client.v["p"][span])
    ids = client.order[span]
    lookup = {int(n): j for j, n in enumerate(ids)}
    f = client.meta["frame"]
    grade = Grade(
        client.folder,
        f,
        np.memmap(client.folder / "survey.i16", mode="r", dtype="<i2", shape=(f["rows"], f["cols"])),
    )
    tiles = tile(xyz, ids, grade)
    paving = np.vstack(list(tiles.values())) / 2000
    w = client.slots(client.lookup[WALK])
    curb = np.flatnonzero(np.isin(client.order[w], ROAD))
    need(len(curb) == len(ROAD), "Missing L1 walk")
    walk = ticks(client.v["p"][w][curb]) / 2000
    grass = np.flatnonzero((client.v["ink"][span, 3] == 4) & (up(xyz) > 0))
    regions = sh.polygons(xyz[grass, :, ::2] / 2000)

    def overlap(deck):
        section = sh.union_all(sh.polygons(deck[:, :, ::2]))
        return grass[sh.area(sh.intersection(regions, section)) > 1.0e-10]

    upper = overlap(paving)
    side = overlap(walk)
    need((len(upper), len(side)) == (300, 197), "Changed slope intersections")
    before = xyz[upper] / 2000
    old = before.copy()
    old[:, :, 1] = np.minimum(old[:, :, 1], np.rint((grade(old) - 0.008) * 500) / 500)
    fitted, stats = lower(paving, old, set(), np.inf)
    # The other side of this stair crosses a separate L1 stone walk.
    # The same minimax solver as the other registered site bindings
    # finds the smallest lowering under the walk, including grazing cuts.
    road = xyz[side] / 2000
    toe = sweep(walk, road, {tuple(a): 0.12 for a in xyz[side].reshape(-1, 3)})
    targets = {}
    for a, b in [(before, fitted), (road, toe)]:
        for u, v in zip(ticks(a).reshape(-1, 3), ticks(b).reshape(-1, 3), strict=True):
            if u[1] != v[1]:
                k = tuple(u)
                targets[k] = min(targets.get(k, int(u[1])), int(v[1]))
    pending = {k: targets[tuple(pt)] for k, pt in enumerate(xyz.reshape(-1, 3)) if tuple(pt) in targets}
    touched = {k // 3 for k in pending}
    scope = sorted(set(upper) | set(side) | touched | {lookup[i] for i in TOP})
    source = np.vstack([record(client, span, scope), record(client, w, curb)])
    seal = sha256(source.astype("<i4").tobytes()).hexdigest()
    need(seal == SOURCE and len(pending) == 1503 and len(targets) == 343, "Changed south apron controls")
    need(
        stats["peakMM"] <= 104 and np.max(before[:, :, 1] - fitted[:, :, 1]) <= 0.661,
        "Changed south grass",
    )
    need(
        all(
            ids[n] == client.v["face"][span][n]
            and (span.start + n) not in splits
            and all((span.start + n) * 3 + j not in changes for j in range(3))
            for n in scope
        ),
        "Occupied grade source",
    )
    need(touched <= set(grass), "Foreign slope controls")
    adjusted = xyz.copy()
    for k, y in pending.items():
        adjusted.reshape(-1, 3)[k, 1] = y
    need(
        constraints(paving, adjusted[upper] / 2000)[1].max() <= -0.00799
        and constraints(walk, adjusted[side] / 2000)[1].max() <= -0.00999,
        "Unseated gym slope",
    )
    return_faces(tiles, xyz, ids, adjusted[grass] / 2000)
    # Seal the last T-junction at the eastern end of this return. Read
    # the already fitted soil, retaining all 1,503 individual corner edits.
    group = [1676, 1680, 1682, 1684, 1686, 1688, 1690, 1692, 1750, 2386]
    peers = [lookup[n] for n in group]
    join = sha256(record(client, span, peers).astype("<i4").tobytes()).hexdigest()
    need(join == "26a8341d16569f877222e4bf60b43d77d29f00a9c20d75e119280dd7a4faa666",
         "Changed grass lip at the second gym landing")
    need(all((span.start + k) not in splits
             and all((span.start + k) * 3 + j not in changes for j in range(3)) for k in peers)
         and not {lookup[1676], lookup[1750]}.intersection(touched), "Occupied lateral lawn")
    stitch(tiles, adjusted, lookup)
    changes.update({int(span.start * 3 + k): y for k, y in pending.items()})
    splits.update({int(span.start + lookup[n]): m for n, m in tiles.items()})
    asphalt_edge(client, span, adjusted, lookup, overlap, grass, changes, splits, sweep)


def asphalt_edge(client, span, adjusted, lookup, overlap, grass, changes, splits, sweep):
    """Tuck the lawn under the three retained walk and asphalt triangles."""
    deck = [lookup[n] for n in (424, 470, 477)]
    paving = adjusted[deck] / 2000
    below = overlap(paving)
    soil = adjusted[below] / 2000
    seated = sweep(paving, soil, {})
    # Keep the slope already seated under the adjacent L1 walk. Move
    # *all* copies of a corner together, by at most 30 mm on native Y.
    targets = {
        tuple(a): int(b[1])
        for a, b in zip(adjusted[below].reshape(-1, 3), ticks(seated).reshape(-1, 3), strict=True)
        if a[1] != b[1]
    }
    pending = {
        k: targets[tuple(p)] for k, p in enumerate(adjusted.reshape(-1, 3)) if tuple(p) in targets
    }
    touched = {k // 3 for k in pending}
    scope = sorted(touched | set(below) | set(deck))
    seal = sha256(record(client, span, scope).astype("<i4").tobytes()).hexdigest()
    need(seal == "84ce1be88bdf651ac900eed52c43fe9c2935b13f3085470cc25b1149050ef587",
         "Changed edge of the gym approach")
    need(touched <= set(grass) and (len(below), len(targets), len(pending)) == (52, 10, 48)
         and all(0 < p[1] - y <= 60 for p, y in targets.items()), "Unbounded asphalt edge")
    need(all(span.start + n not in splits
             and client.order[span][n] == client.v["face"][span][n] for n in scope)
         and all(span.start * 3 + k not in changes for k in pending), "Occupied gym approach")
    for k, height in pending.items():
        adjusted.reshape(-1, 3)[k, 1] = height
    need(constraints(paving, adjusted[below] / 2000)[1].max() <= -0.00999, "Exposed road edge")
    changes.update({int(span.start * 3 + k): y for k, y in pending.items()})


def pigment(item, address, ink):
    """Preserve 32-bit paints. Only signed verges use RGB plus three weights."""
    if (item["page"], item["chunk"]) == BLOCK[:2] and address in TOP:
        need(np.all(ink[:, :3] == [174, 170, 153]), "Repainted gym stone")
        if address in (323, 324):
            # The backing stones never received the colours of their clipped
            # tops. Continue the original common corners from 326 and 313.
            # The central cut splits the turf on 1057 at the withdrawn step.
            need(not np.any(ink[:, 3]), "Changed gym rebate")
            item.setdefault("rebates", []).append(
                [address, *([103, 103, 102] if address == 323 else [103, 100, 102])]
            )
        if np.any(ink != ink[0]):
            need(np.all((ink[:, 3] >= 100) & (ink[:, 3] <= 103)), "Changed verge pigment")
            return int.from_bytes(ink[0, :3].tobytes() + ink[:, 3].tobytes(), "big")
    need(np.all(ink == ink[0]), "stale or mixed fan")
    return int.from_bytes(ink[0], "big")

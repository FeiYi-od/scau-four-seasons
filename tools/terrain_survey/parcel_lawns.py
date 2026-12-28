# SPDX-License-Identifier: GPL-3.0-only
"""Finish the paths revealed by the eight campus replacement shells.

Read only the mounted WSP faces in the authoring capture. A bed is the
intersection of named paving and *actual* grass triangles, not a rectangle,
a set of sample points, or an exception in the overlap checker. Coordinates
are half millimetres. A corner is shared only if XYZ and material agree.
"""

from hashlib import sha256

import numpy as np
import shapely as sh

from grade_surface import Grade
from street_clearance import constraints, lower
from west_walks import need, ticks

HS = "468c68157665a5e9"
SS = "6c6a39798a729aaa"
YS = "6b238447cac1d1ff"
EAST = (HS, 19, 0, 9671)
BEND = (
    ("6fac7ef8eb6ff2c6", 21, 0, 10005),
    ("13c42796240206e5", 6, 0, 257),
    ("c06492f6aea42189", 22, 1, 767),
    ("4333f524538c20ca", 2, 1, 33),
)

# (page, chunk, band, first face), source paving. Cross-page
# sources are explicit to avoid any nearest search.
BEDS = {
    "hs031-west": ((HS, 1, 0, 136), [352]),
    "hs031-east": (EAST, [348, 350]),
    "ys008-front": (("1fa6dc21c4c90c4f", 7, 0, 2667), [146, 148, 149, 150, 151, 153, 188, 189, 190, 191, 193]),
    "ys008-verge": ((YS, 11, 0, 6231), [80], (YS, 6, 0, 2371)),
    "ys002-stone": (("c20756150581e749", 3, 0, 2662), [343, 345, 346, 347, 350, 358, *range(361, 367)]),
    "ys002-bend": (BEND[0], [93, 150, 151, 152, 156, 158, 163]),
    "ss003-west": ((SS, 8, 0, 1212), [265, 274]),
    "ss003-east": ((SS, 15, 0, 5324), [178, 180, 185]),
    "ss003-return": ((SS, 17, 0, 6965), [27, 28, 33, 48, 214, 354]),
    "qb020-verge": (("9c6cfb3af80027ca", 0, 0, 0), [50]),
}
SEALS = {
    "hs031-west": "5e2b9a02cf6de3d54a83e0c7c135ed3310d91eb7e6ad8e3811d76790077f519c",
    "hs031-east": "b4d4f974a7b29072453fa6c5e94ca817e2031b87d02770df54c3bdde96c3c779",
    "ys008-front": "c45a4d94114d35170d1c9354c5abe8231568f234128c797d7684cfaf6b599002",
    "ys008-verge": "f866683d47ca8a283df67ec47c989867a5440c823f1d51916600304ba835f1f8",
    "ys002-stone": "cff184580903f0040323bc0ef408d3bf26968377ba9c838c90a8199a876ac9b4",
    "ys002-bend": "5a79385dec09cab0539556550aaf92822ef3a7a55067b652afbc5c0cc9af8a05",
    "ss003-west": "4f3f13888bdd814984db87ae88654e880313c5d4592948ffab80bda9450abce0",
    "ss003-east": "5758b7810b360886ff8a2d0508ec1d851b1f5ee1619a97d228bc4e08f60f930e",
    "ss003-return": "d39478e1b2a290a87f80be783c1924f13698b86435d0d04cbd8b880969ce20a1",
    "qb020-verge": "c0f642e81161de27c1b7766be831d40c87370ef57b0fecdc418cb99bd2303f4e",
}


def _ids(scene, key, numbers=None):
    span = scene.slots(scene.lookup[key])
    ids = np.arange(span.start, span.stop)
    if numbers is None:
        return ids
    ids = ids[np.isin(scene.order[span], numbers)]
    need(len(ids) == len(numbers) and np.array_equal(scene.v["face"][ids], scene.order[ids]),
         "Changed source paving")
    return ids


def _up(v):
    return np.cross(v[:, 1] - v[:, 0], v[:, 2] - v[:, 0])[:, 1]


def _infill(scene):
    # Old stair: two L0 backing faces and *eight* L1 stone fragments.
    # Close their common rim once, never draw a full infill under L1.
    # Keep all ten source addresses; the fine band can represent every
    # point on the coarse 2 mm grid, including the two interior centroids.
    controls = _ids(scene, EAST, range(3414, 3420))
    left, right = _ids(scene, EAST, [348, 350])
    upper = _ids(scene, ("89c2b31d814371c9", 11, 1, 1820), range(417, 425))
    need(np.all(scene.colours[upper] == [174, 170, 153, 0]), "Different grade of stone")
    rim = ticks(scene.v["p"][controls])
    (p, _, q), (_, r, s), (_, _, c), (t, u, _), (d, m, n), _ = rim
    v = (c + m) // 2
    a, b = np.rint([(t + s + r) / 3, (r + u + t) / 3]).astype(int)
    end = np.array([[s, r, a], [t, s, a], [r, t, a], [t, r, b],
                    [t, p, q], [u, t, b], [r, u, b], [v, c, s]])
    fill = {int(i): tri[None] for i, tri in zip(upper, end, strict=True)}
    fill[int(left)] = np.array([[t, q, n], [s, t, n], [m, s, n]])
    fill[int(right)] = np.array([[s, m, v]])
    patch = np.vstack(list(fill.values()))
    need(np.all(_up(patch) > 0) and not np.any(fill[int(left)] % 4)
         and not np.any(fill[int(right)] % 4), "Changed forecourt lattice")

    def area(v):
        return sh.union_all(sh.polygons(v[:, :, ::2] / 2000))

    old = area(ticks(scene.v["p"][[left, right]]))
    surrounds = area(rim)
    hole = sh.difference(old, surrounds)
    total = _up(patch).sum() / 8_000_000
    # Only the donor's original sub-mm rounding wedges may remain
    # outside the union. Every new inside edge must agree in XYZ.
    need(2.36 < sh.area(hole) < 2.37 and sh.area(sh.symmetric_difference(hole, area(patch))) < .002
         and sh.area(sh.intersection(area(patch), surrounds)) < .0004
         and abs(sh.area(area(patch)) - total) < 1e-9, "Changed former stair opening")
    return controls, upper, fill, d


def _corner(scene):
    # A single verge spans four blocks in two bands. After the old base
    # retired, the six mixed stone controls remained 144-357 mm below
    # support. Lift all incident copies from the same surveyed surface.
    f = scene.meta["frame"]
    grid = np.memmap(scene.folder / "survey.i16", mode="r", dtype="<i2", shape=(f["rows"], f["cols"]))
    grade = Grade(scene.folder, f, grid)
    controls = _ids(scene, BEND[0], [87, 93])
    tip, = _ids(scene, BEND[2], [2])
    v = ticks(scene.v["p"][[*controls, tip]])
    keys = np.unique(v[:, :, ::2].reshape(-1, 2), axis=0)
    need(len(keys) == 6, "Changed corner profile")
    paving = np.concatenate([_ids(scene, key) for key in BEND])
    points = ticks(scene.v["p"][paving]).reshape(-1, 3)
    select = np.zeros(len(points), bool)
    for x, z in keys:
        select |= (points[:, 0] == x) & (points[:, 2] == z)
    indices = np.flatnonzero(select)
    addresses = paving[indices // 3] * 3 + indices % 3
    stone = scene.colours[addresses // 3, addresses % 3]
    need(len(addresses) == 32 and np.all(stone[:, :3] == [174, 170, 153]), "Foreign apron or storey")
    floor = grade(points[indices] / 2000)
    gap = floor - points[indices, 1] / 2000
    need(np.all((gap > .14) & (gap < .36)), "Check the garden path against fresh terrain")
    heights = np.rint((floor + .004) * 500).astype(int) * 4
    return tip, {int(k): int(y) for k, y in zip(addresses, heights, strict=True)}


def _stone(v, colours):
    """The actual stone side of a 100..103 blended apron, as in overlap_lawn."""
    gradient = colours[:, 3].astype(float) - 101.5
    if max(gradient) < 0:
        return [v]
    need(gradient.min() >= -1.5 and max(gradient) <= 1.5, "Bad stone weights")
    polygon = []
    for i, a in enumerate(gradient):
        b = gradient[i - 1]
        if a * b < 0:
            polygon.append(v[i - 1] + (v[i] - v[i - 1]) * (b / (b - a)))
        if a < 0:
            polygon.append(v[i])
    return [[polygon[0], polygon[i - 1], polygon[i]] for i in range(2, len(polygon))]


def _edge(scene, old, sides, lifts):
    """Raise the old buried lawn with the revealed side of the apron.

    Each side uses its own interpolated height including the two fixed
    ends. The original raised pavement has a buried grass reveal running
    along this edge. Retain the reveal on the new grade and taper the
    change back to the donor within two native lawn cells.
    """
    raw = old.reshape(-1, 3)
    floor = raw[:, 1].copy()
    for face in sides:
        a, b = ticks(scene.v["p"][face, :2])
        tangent = b[::2] - a[::2]
        u = (((raw[:, ::2] - a[::2]) @ tangent) / (tangent @ tangent)).clip(0, 1)
        d = np.linalg.norm(raw[:, ::2] - (a[::2] + u[:, None] * tangent), axis=1)
        before = a[1] + u * (b[1] - a[1])
        h = lifts.get(face * 3, a[1])
        height = h + u * (lifts.get(face * 3 + 1, b[1]) - h)
        weight = np.clip((800 - d) / 460, 0, 1)
        active = (d < 800) & (np.abs(raw[:, 1] - before) < 320) & (raw[:, 1] < height - 24)
        value = np.minimum(height - 24, raw[:, 1] + (height - before) * weight)
        floor[active] = np.maximum(floor[active], (np.floor(value[active] / 4) * 4).astype(int))
    restored = old.copy()
    restored[:, :, 1] = floor.reshape(-1, 3)
    return restored


def _stamp(scene, ids):
    digest = sha256()
    for i in sorted(ids):
        page, chunk, first, parent, order = scene.key(i)
        digest.update(bytes.fromhex(page))
        digest.update(np.array([chunk, first, parent, order], dtype="<i4").tobytes())
        digest.update(ticks(scene.v["p"][i]).astype("<i4").tobytes())
        digest.update(scene.colours[i].tobytes())
    return digest.hexdigest()


def seat(scene, changes, splits, sweep, names=None):
    for name in BEDS if names is None else names:
        bed, numbers, *other = BEDS[name]
        beds = _ids(scene, bed)
        stones = _ids(scene, other[0] if other else bed, numbers)
        extra, lifts, fill = [], {}, {}
        if name == "hs031-east":
            extra, upper, fill, end = _infill(scene)
            stones = np.r_[stones, upper, extra[[2, 4]]]
        if name == "ys002-bend":
            tip, lifts = _corner(scene)
            sides = np.r_[_ids(scene, BEND[2], [1, 2]), _ids(scene, BEND[3], [0])]
            need(tip == sides[1], "Mixed apron edge moved")
            stones = np.r_[stones, sides, _ids(scene, BEND[1], [282, 287, 289, 296])]
            beds = np.concatenate((beds, _ids(scene, BEND[1])))
        deck = []
        for i in stones:
            if i in fill:
                deck.extend(fill[i])
            else:
                v = ticks(scene.v["p"][i])
                for j in range(3):
                    v[j, 1] = lifts.get(3 * i + j, v[j, 1])
                deck.extend(_stone(v, scene.colours[i]) if name == "ys002-bend" else [v])
        deck = np.array(deck) / 2000
        need(np.all(_up(deck) > 0), "Reversed source stone")
        grass = beds[(scene.v["ink"][beds, 3] == 4) & (_up(ticks(scene.v["p"][beds])) > 0)]
        raw = ticks(scene.v["p"][grass])
        cover = sh.union_all(sh.polygons(deck[:, :, ::2]))
        area = sh.area(sh.intersection(sh.polygons(raw[:, :, ::2] / 2000), cover))
        hits = area > 1.e-10
        if name == "hs031-east":
            # The west end meets the retained sloped lawn on a common
            # vertex. A forced clearance there would pull the tread apart.
            fixed = hits & (raw == end).all(2).any(1)
            need(np.any(fixed) and constraints(deck, raw[fixed] / 2000)[1].max() < .0001,
                 "Recheck the pinned west end")
            hits &= ~fixed
        raised = _edge(scene, raw, sides, lifts) if name == "ys002-bend" else raw
        before = raised[hits] / 2000
        if name == "ys002-bend":
            limits = {tuple(v): .146 for v in raised[hits].reshape(-1, 3)}
            fitted = sweep(deck, before, limits)
        else:
            fitted, _ = lower(deck, before, set(), np.inf)
        need(np.max(before[:, :, 1] - fitted[:, :, 1]) < .147 and constraints(deck, fitted)[1].max() < -.00799,
             f"Re-grade, do not bury {name}")
        adjusted = raised.copy()
        adjusted[hits] = ticks(fitted)
        targets = {}
        for p, t in zip(raw.reshape(-1, 3), adjusted.reshape(-1, 3), strict=True):
            if p[1] != t[1]:
                targets[tuple(p)] = min(targets.get(tuple(p), int(t[1])), int(t[1]))
        # Revisit all copies, including vertical edge returns. Never
        # move an unrelated storey above or below the original corner.
        pts = ticks(scene.v["p"][beds]).reshape(-1, 3)
        pending = {int(beds[k // 3] * 3 + k % 3): targets[tuple(p)]
                   for k, p in enumerate(pts) if tuple(p) in targets}
        need(all(np.array_equal(scene.colours[k // 3, k % 3], [153, 183, 97, 4]) for k in pending),
             "Conflicting claim on a grass corner")
        pending.update(lifts)
        touched = {k // 3 for k in pending}
        scope = touched | set(stones) | set(grass[hits]) | set(extra)
        children = {(int(scene.order[i]), int(scene.v["face"][i])) for i in touched | set(fill)
                    if scene.order[i] != scene.v["face"][i]}
        # Keep the 2 mm vertical seam return attached to its parent.
        need(children == ({(1730, 277)} if name == "ys002-stone" else set()), "Changed underlying fan")
        need(all(i not in splits for i in touched | set(fill))
             and not (pending.keys() & changes.keys())
             and all(k // 3 not in fill for k in changes), "Conflicting terminal grade")
        seal = _stamp(scene, scope)
        need(seal == SEALS[name], f"Changed source or intersections at {name}")
        changes.update(pending)
        splits.update(fill)

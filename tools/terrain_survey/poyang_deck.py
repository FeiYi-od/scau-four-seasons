# SPDX-License-Identifier: GPL-3.0-only
"""Recover the sections of the signed 962341680 Poyang deck.

The old landscape deck (slate, concrete rails and five bents) was draped
over both riverbanks. That left different elevations even at the two ends
of one cross section. Keep the installed line, span, bearings, supports,
water mesh and all original XZ. Read the live lane profile, never the bank.
"""

import json
from hashlib import sha256
from pathlib import Path

import numpy as np
from grade_surface import Grade
from street_clearance import constraints

SOURCE = "src/campus/landscape.py#deck"
PAGES = ("bbabc238a88025e1", "6c4cb0ca8fc0b164", "617596b6ca1597a5", "879c3d7e76a34019")
CONCRETE = [181, 173, 153, 0]
POST_TOP = 0.770
POST_FOOT = -0.014
SLATE = [119, 124, 124, 0]
FRAME = [181, 187, 180, 0]
PIERS = np.arange(9, 50, 10)
RAW = "bac615ed5a6f86d1bf93f39b8ff1b79ed0d4c0b41586482f3df6fbc61b835972"
X, Z = -373.43, 302.18
SLOPE = 0.23 / 51.88


def coords(p):
    dx, dz = p[..., 0] - X, p[..., 2] - Z
    return dx + SLOPE * dz, dz - SLOPE * dx


def parts(p, ink):
    u, r = coords(p)
    span = (np.abs(r).max(1) < 4.8) & (u.min(1) > -0.25) & (u.max(1) < 52.15)
    concrete = span & np.all(ink == CONCRETE, axis=1)
    edge = concrete & (abs(r).min(1) > 4.04)
    post = edge & (np.ptp(u, axis=1) < 0.30) & (abs(r).max(1) < 4.61) & (abs(r).min(1) > 4.23)
    station = np.min(np.abs(u[:, :, None] - PIERS), axis=2).max(1)
    bent = concrete & ~edge & (station < 1.35) & (abs(r).max(1) < 3.86)
    shaft = bent & (abs(r).max(1) < 2.0)
    return {
        "slab": span & np.all(ink == SLATE, axis=1),
        "rail": span & np.all(ink == FRAME, axis=1),
        "kerb": edge & ~post,
        "post": post,
        "shaft": shaft,
        "head": bent & ~shaft,
    }


def normal(p):
    return np.cross(p[:, 1] - p[:, 0], p[:, 2] - p[:, 0])[:, 1]


def source(site):
    ids = []
    chunks = []
    for i, block in enumerate(site.blocks):
        if block[0] not in PAGES:
            continue
        span = site.rows(i)
        ids.extend(range(span.start, span.stop))
        chunks.extend([i] * (span.stop - span.start))
    rows = site.faces[ids]
    p = rows["p"].astype(float)
    masks = parts(p, rows["ink"])
    counts = tuple(sum(m) for m in masks.values())
    if counts != (180, 140, 120, 292, 60, 92):
        raise ValueError("changed Poyang geometry " + str(counts))
    active = np.logical_or.reduce(list(masks.values()))
    refs = {}
    for k in np.flatnonzero(active):
        i, index = chunks[k], ids[k]
        page, c, _, fragment, n, _ = site.blocks[i]
        old, ink = site.sample(i, index)
        face = int(site.ids[index])
        if face >= n or site.faces[index]["face"] != face or site.frames[i][4] > 0.002 or site.frames[i][6]:
            raise ValueError("unavailable Poyang face")
        refs[k] = ([page, c, fragment, face], old, ink, i, index)
    signed = sorted(row[:3] for row in refs.values())
    digest = sha256(json.dumps(signed, separators=(",", ":")).encode()).hexdigest()
    if digest != RAW:
        raise ValueError("changed Poyang source " + digest)
    # Only upstream approach paving, earth and river count. Never support
    # slate on a handrail, tree or a deformed corner of its own pier head.
    u, r = coords(p)
    candidates = ~active & (abs(r.mean(1)) < 32) & (u.mean(1) > -28) & (u.mean(1) < 84) & (normal(p) > 1e-6)
    bed = candidates & np.logical_or.reduce(
        [
            np.all(rows["ink"] == colour, axis=1)
            for colour in [[153, 183, 97, 4], [121, 123, 119, 5], CONCRETE]
        ]
    )
    water = candidates & (rows["ink"][:, 3] == 3)
    return p, refs, masks, p[bed], p[water]


def corners(p):
    """Separate signed top and bottom sheets, even where export collapsed
    them to the same coordinate. Read actual vertical edges on the sides."""
    _, ids = np.unique(np.rint(p[:, :, ::2].reshape(-1, 2) * 10), axis=0, return_inverse=True)
    ids = ids.reshape(-1, 3)
    lo = np.full(ids.max() + 1, np.inf)
    hi = -lo.copy()
    np.minimum.at(lo, ids, p[:, :, 1])
    np.maximum.at(hi, ids, p[:, :, 1])
    n = normal(p)[:, None]
    upper = np.where(n == 0, 2 * p[:, :, 1] >= lo[ids] + hi[ids], n > 0)
    return upper, hi[ids] - lo[ids]


def pressure(deck, bed, margin):
    """Fit only violating deck corners against exact triangle overlaps.

    The least squared shift for one constraint is proportional to its
    barycentric weights. Taking the maximum per shared corner satisfies
    all the inequalities without bending an unrelated station.
    """
    xz, gap, j = constraints(bed, deck)
    if not len(j):
        raise ValueError("missing abutment or river mesh")
    a = deck[j][:, :, ::2]
    uv = np.einsum("nk,nkj->nj", xz - a[:, 0], np.linalg.inv(a[:, 1:] - a[:, :1]))
    weights = np.column_stack((1 - uv.sum(1), uv)).clip(0, 1)
    _, columns = np.unique(deck[:, :, ::2].reshape(-1, 2), axis=0, return_inverse=True)
    columns = columns.reshape(-1, 3)
    demand = (margin - gap)[:, None] * weights / (weights**2).sum(1)[:, None]
    correction = np.zeros(columns.max() + 1)
    np.maximum.at(correction, columns[j], demand)
    return correction[columns]


def course(p, y):
    """Return the two deck edges and centre across all active stations."""
    u, r = coords(p)
    profiles = []
    for side, n in [(-1, 12), (0, 23), (1, 12)]:
        selected = np.rint(r / 4.625) == side
        s, k = np.unique(u[selected], return_index=True)
        if len(s) != n:
            raise ValueError("incomplete bridge station " + str((side, len(s))))
        profiles.append((s, y[selected][k]))

    def sample(points):
        station, offset = coords(points)
        lane = np.rint(offset / 4.625)
        z = np.interp(station, *profiles[1])
        for side in (-1, 1):
            z = np.where(lane == side, np.interp(station, *profiles[1 + side]), z)
        return z

    return sample


def datum(deck, bed, water, grade):
    n = normal(deck)
    top = deck[n > 0].copy()
    bottom = deck[n < 0].copy()
    centre = top.copy()
    centre[:, :, 2] = Z + (centre[:, :, 0] - X) * SLOPE
    top[:, :, 1] = grade(centre) + 0.012
    top[:, :, 1] += pressure(top, bed, 0.012)
    if abs(top[:, :, 1] - grade(centre)).max() > 0.095:
        raise ValueError("bridge grade exceeds abutment")
    level = course(top, top[:, :, 1])
    bottom[:, :, 1] = level(bottom) - 0.49
    bottom[:, :, 1] += pressure(bottom, water, 0.090)
    if np.min(level(bottom) - bottom[:, :, 1]) < 0.12:
        raise ValueError("insufficient Poyang deck section")
    return level, course(bottom, bottom[:, :, 1])


def realign(p, masks, level, soffit):
    q = p.copy()
    for part, m in masks.items():
        tri = p[m]
        top, span = corners(tri)
        bed = level(tri)
        if part == "slab":
            high, low = bed, soffit(tri)
        elif part == "rail":
            high, low = bed + 1.19, bed + 0.76
        elif part == "kerb":
            # The concrete kerb feathers out where the asphalt begins.
            high = np.where(span > 0.006, bed + 0.18, bed + 0.018)
            # The outside edge is 65 mm beyond slate in the source. Three
            # spans round onto the same decimetre grid line. Their concrete
            # return ends at the deck instead of occupying the slate wall.
            slab = p[masks["slab"]]
            shared = np.any(
                np.all(abs(tri[:, :, None, ::2] - slab.reshape(-1, 3)[None, None, :, ::2]) < 0.001, axis=3),
                axis=2,
            )
            low = np.where(span > 0.006, np.where(shared, bed, soffit(tri)), high)
        elif part == "post":
            # The exported rectangular rail is 430 mm deep, not the
            # original two open bands. Socket the post 10 mm into its
            # underside, not all the way through a coplanar side panel.
            high, low = bed + POST_TOP, bed + POST_FOOT
            # At either abutment the export lost the four upright sides.
            # Two sub-millimetre fragments in the west belong in the foot.
            station, _ = coords(tri)
            top[(station.mean(1) < 5) & (normal(tri) == 0)] = False
        elif part == "shaft":
            # Keep the buried foot at its original depth.
            high, low = bed - 0.9, tri[:, :, 1]
        elif part == "head":
            high, low = soffit(tri) + 0.055, soffit(tri) - 0.745
        q[m, :, 1] = np.where(top, high, low)
    return q


def check_bearings(p, masks, water, bed):
    """Verify intersections over the full width, not only at the road axis."""
    n = normal(p)
    top = {k: p[v & (n > 0)] for k, v in masks.items()}
    low = {k: p[v & (n < 0)] for k, v in masks.items()}

    def overlap(a, b, minimum, maximum):
        xy, gap, _ = constraints(a, b)
        if not len(gap) or gap.min() < minimum or gap.max() > maximum:
            raise ValueError("invalid bearing or clearance on Poyang deck")
        return coords(np.column_stack((xy[:, 0], np.zeros(len(xy)), xy[:, 1])))

    overlap(bed, top["slab"], 0.009, 2.1)
    overlap(water, low["slab"], 0.08, 1.0)
    overlap(top["slab"], top["kerb"], 0.008, 0.20)
    # The shaft reaches into its transverse head. The head enters the
    # underside of the slab and may not break the wearing course.
    for lower, upper in [("shaft", "head"), ("head", "slab")]:
        u, _ = overlap(low[upper], top[lower], 0.01, 0.39)
        if set(np.rint((u - 9) / 10)) != set(range(5)):
            raise ValueError("missing Poyang support")
    overlap(top["head"], top["slab"], 0.12, 0.55)
    # The upper rail has depth 430 mm. Each of the 28 posts must engage
    # that underside, and must also land on its own kerb on the same bank.
    for u, r in [
        overlap(low["post"], top["kerb"], 0.01, 0.21),
        overlap(top["post"], top["rail"], 0.41, 0.426),
    ]:
        if len(set(zip(np.rint(u / 3.9), np.sign(r), strict=True))) != 28:
            raise ValueError("missing Poyang rail support")


def rounded(column):
    xyz = np.asarray(column)
    if xyz.shape != (4, 3) or not np.isfinite(xyz).all():
        raise ValueError("bad column profile")
    return tuple(np.rint(xyz.ravel() * 1e6).astype(int))


def columns(site, refs, masks, p, q):
    """Close only the surviving caps that have no full upright side.

    The WSP export retains 28 cap pairs in band 2, but at both abutments
    six posts have no side higher than 1 mm. Register each missing panel
    with the original band-1 concrete kerb in that very span.
    """
    u, r = coords(p)
    anchors = [k for k in np.flatnonzero(masks["kerb"]) if site.blocks[refs[k][3]][2] == 1]
    n = normal(p)
    result = []
    for side in (-1, 1):
        for j in range(14):
            post = masks["post"] & (side * r.mean(1) > 0) & (abs(u.mean(1) - 3.9 * j) < 0.30)
            walls = post & (n == 0)
            if walls.sum() == 8:
                continue
            if j not in (0, 1, 13) or walls.sum() not in (0, 2):
                raise ValueError("changed Poyang post")

            # Verify that the top and foot still describe the same square.
            def rectangle(face):
                return np.unique(np.rint(p[face][:, :, ::2].reshape(-1, 2) * 10).astype(int), axis=0)

            footprint = rectangle(post & (n > 0))
            if len(footprint) != 4 or not np.array_equal(footprint, rectangle(post & (n < 0))):
                raise ValueError("incomplete Poyang cap")
            if np.any(np.ptp(footprint, axis=0) > 2):
                raise ValueError("wide Poyang post")
            for tri in p[walls]:
                a, b = np.triu_indices(3, 1)
                pair = np.all(tri[a, ::2] == tri[b, ::2], axis=1)
                if np.max(abs(tri[a, 1] - tri[b, 1])[pair]) > 0.0011:
                    raise ValueError("overlapping original Poyang post side")
            # Top edges opposite the diagonal have a constant X or Z.
            for t in q[post & (n > 0)]:
                for a, b in ((0, 1), (1, 2), (2, 0)):
                    if np.all(t[a, ::2] != t[b, ::2]):
                        continue
                    edge = t[[b, a]]
                    mid = coords(edge)[0].mean()
                    nearby = [
                        k
                        for k in anchors
                        if r[k].mean() * side > 0 and u[k].min() - 0.16 <= mid <= u[k].max() + 0.16
                    ]
                    if not nearby:
                        raise ValueError("missing same-span Poyang footing")
                    k = min(nearby, key=lambda k: abs(u[k].mean() - mid))
                    anchor, _, ink, i, index = refs[k]
                    quad = np.vstack((edge, edge[::-1] - [0, POST_TOP - POST_FOOT, 0]))
                    site.local(i, quad)
                    result.append((anchor, quad, ink, i, index))
    if len(result) != 24:
        raise ValueError("Poyang abutment count")
    return result


def running_surface(site, refs, selected, q):
    """Follow the final slate, not the lane axis or the banks below it.

    The upstream road profile spans the three inner columns at 2 m
    spacing. Both outer shoulders sit above unmodified riverbank cells.
    Keep the deck top on its own support page so the channel remains open.
    """
    from stair_paving import contact_cells

    top = []
    for index in selected:
        i = refs[index][3]
        _, x, y, z, step, *_ = site.frames[i]
        # Compare in world units after the same page rounding as the view.
        top.append(site.local(i, q[index]) * step + [x, y, z])
    surface = np.asarray(top)
    if len(top) != 66 or abs(normal(surface).sum() / 2 - 479.85) > 1e-6:
        raise ValueError("changed Poyang running surface")
    deck = np.rint(np.round(surface, 6) * 100) / 100
    if np.max(abs(deck - surface)) > 0.00501:
        raise ValueError("Poyang support lost the slate course")
    n = np.cross(deck[:, 1] - deck[:, 0], deck[:, 2] - deck[:, 0])
    if np.any(n[:, 1] <= 0) or np.any(np.linalg.norm(n[:, ::2], axis=1) > n[:, 1] * 0.12):
        raise ValueError("folded Poyang shoulder")

    # A single dry point just inside the southeastern abutment stands
    # 45 mm proud of the slate. Do not flatten the rest of that riverbank.
    f = site.meta["frame"]
    grid = site.grid.copy()
    if (f["x"], f["z"], f["cols"], f["cell"]) != (-1600, -1152, 1601, 2):
        raise ValueError("changed Poyang grid")
    index = (306 - f["z"]) // 2 * f["cols"] + (-328 - f["x"]) // 2
    if grid[index] != -576:
        raise ValueError("changed Poyang abutment")
    grid[index] = -581
    grade = Grade(site.capture, f, grid.reshape(f["rows"], f["cols"]))
    _, separation, _ = constraints(contact_cells(grade, deck), deck)
    if not len(separation) or separation.min() < -0.007 or separation.max() > 1.11:
        raise ValueError("Poyang bed penetrates the deck or its river changed")
    return dict(
        host="campus.landmark.poyang-bridge",
        key="962341680",
        source=SOURCE,
        anchor=refs[selected[0]][0],
        triangles=deck.tolist(),
        coarse=[[index, -576, -581]],
    )


def build(site, skirts):
    f = site.meta["frame"]
    grade = Grade(site.capture, f, site.grid.reshape(f["rows"], f["cols"]))
    p, refs, masks, bed, water = source(site)
    level, soffit = datum(p[masks["slab"]], bed, water, grade)
    q = realign(p, masks, level, soffit)
    check_bearings(q, masks, water, bed)
    panels = columns(site, refs, masks, p, q)
    edits = []
    raised = {}
    for k, (ref, old, ink, i, index) in refs.items():
        new = site.local(i, q[k]).ravel().tolist()
        if new == old:
            continue
        edit = [*ref, old, new]
        edits.append(edit)
        shift = (np.asarray(new[1::3]) - old[1::3]) * site.frames[i][4]
        if abs(shift).max() > 1.31:
            raise ValueError("excess movement of Poyang section")
        if abs(shift).max() > 0.81:
            raised[i, tuple(ink), tuple(old), tuple(new)] = (tuple(ref), index)
    site.poyang_changes = raised
    site.poyang_panels = {(i, index, rounded(quad), tuple(colour)) for _, quad, colour, i, index in panels}
    skirts.extend((anchor, quad, ink) for anchor, quad, ink, _, _ in panels)
    top = np.flatnonzero(masks["slab"] & (normal(p) > 0))
    order = sorted(top, key=lambda i: refs[i][0])
    return edits, running_surface(site, refs, order, q)


def fit(site, skirts):
    proposed = []
    edits, crossing = build(site, proposed)
    expected = Path(__file__).resolve().parents[2] / "engine/src/view/grounds/poyangTrim.json"
    if json.loads(expected.read_bytes()) != trim_table(site):
        raise ValueError("re-survey the Poyang deck before changing its signed trim")
    skirts.extend(proposed)
    return edits, crossing


def validate_column(site, i, index, quad, colour):
    if (i, index, rounded(quad), tuple(colour)) not in getattr(site, "poyang_panels", ()):
        raise ValueError("unsigned Poyang column")
    if site.sample(i, index)[1] != CONCRETE or site.blocks[i][2] != 1:
        raise ValueError("unbound Poyang kerb")


def validate(site, i, part, ink, new, shift):
    """Only allow exact signed Y changes computed from verified source rows."""
    old = list(new)
    old[1::3] = np.rint(np.asarray(new[1::3]) - shift / site.frames[i][4]).astype(int).tolist()
    bound = getattr(site, "poyang_changes", {}).get((i, tuple(ink), tuple(old), tuple(new)))
    if not bound or part.get("source") != SOURCE:
        raise ValueError("unsigned Poyang change")
    address, index = bound
    if site.sample(i, index) != (old, ink) or [*address, old, new] not in part["terrain"]:
        raise ValueError("unbound Poyang change")


def trim_table(site):
    """Exact half-millimetre exceptions for the client's .81 m Y guard."""
    rows = {}
    for (i, ink, old, new), (address, _) in site.poyang_changes.items():
        page, chunk, fragment, face = address
        key = f"{page}/{chunk}/{fragment}/{bytes(ink).hex()}"
        values = (np.asarray(new[1::3]) - old[1::3]) * site.frames[i][4]
        for q in set(np.rint(values[abs(values) > 0.81] * 2000).astype(int).tolist()):
            rows.setdefault(key, []).append(face * 8192 + 4096 + q)
    return {key: sorted(vals) for key, vals in sorted(rows.items())}

# SPDX-License-Identifier: GPL-3.0-only
"""Yuquan Road 205495144. Recover the original dry crossing above the lake.

Use the installed abutment elevations with the authored R74.3 deck profile.
The old mesh was projected onto the sloping shore, even on adjacent copies
of the same bridge station. Keep its plan, members, lake and original piers.
"""

import json
from hashlib import sha256
from pathlib import Path

import numpy as np
from grade_surface import Grade
from poyang_deck import CONCRETE, FRAME, SLATE, corners, normal, pressure
from street_clearance import constraints

SOURCE = "src/campus/terrain743/decks.py#path_deck"
PAGE = "50be594b8b6b083f"
PAGES = (PAGE, "f47ebf994c5be943", "4d08c5ad93390857", "f009097188699aaa")
RAW = "a4200de577c122b446831ed1d5d074e5966b979daf9aedd3fa31dec36a85e896"
ANCHOR = [PAGE, 9, 5006, 679]
HOST = "campus.landmark.yuquan-bridge"
# navigation.bin.gz, 205495144.0. South junction to north junction.
X, Z = -441.51, -196.61
DX, DZ = 2.44, -40.16
LENGTH = np.hypot(DX, DZ)
BENTS = np.array([9, 19, 29])


def coords(p):
    x, z = p[..., 0] - X, p[..., 2] - Z
    return (x * DX + z * DZ) / LENGTH, (z * DX - x * DZ) / LENGTH


def parts(p, ink):
    u, r = coords(p)
    near, far = abs(r).min(1), abs(r).max(1)
    span = (far < 4.82) & (u.min(1) > -0.19) & (u.max(1) < LENGTH + 0.19)
    stone = span & np.all(ink == CONCRETE, 1)
    edge = stone & (near > 4.06)
    post = edge & (np.ptp(u, 1) < 0.28) & (near > 4.23) & (far < 4.61)
    bent = stone & (np.min(abs(u[..., None] - BENTS), 2).max(1) < 1.36) & (far < 3.87)
    return {
        "slab": span & np.all(ink == SLATE, 1),
        "rail": span & np.all(ink == FRAME, 1),
        "kerb": edge & ~post,
        "post": post,
        "shaft": bent & (far < 2),
        "head": bent & (far >= 2),
    }


def source(site):
    ids, chunks = [], []
    for i, block in enumerate(site.blocks):
        if block[0] in PAGES:
            span = site.rows(i)
            ids.extend(range(span.start, span.stop))
            chunks.extend([i] * (span.stop - span.start))
    rows = site.faces[ids]
    p = rows["p"].astype(float)
    masks = parts(p, rows["ink"])
    if tuple(int(m.sum()) for m in masks.values()) != (132, 104, 80, 216, 36, 60):
        raise ValueError("Incomplete Yuquan structure")
    active = np.logical_or.reduce(list(masks.values()))
    refs = {}
    for k in np.flatnonzero(active):
        i, index = chunks[k], ids[k]
        page, c, _, frag, n, _ = site.blocks[i]
        old, ink = site.sample(i, index)
        face = int(site.ids[index])
        if face >= n or int(rows[k]["face"]) != face or site.frames[i][4] > 0.002 or site.frames[i][6]:
            raise ValueError("Unavailable Yuquan face")
        refs[k] = ([page, c, frag, face], old, ink, i, index)
    signed = sorted(row[:3] for row in refs.values())
    if sha256(json.dumps(signed, separators=(",", ":")).encode()).hexdigest() != RAW:
        raise ValueError("Changed Yuquan source")
    u, r = coords(p)
    near = (
        ~active & (normal(p) > 1e-6) & (abs(r.mean(1)) < 32) & (u.mean(1) > -30) & (u.mean(1) < LENGTH + 30)
    )
    bed = near & np.logical_or.reduce(
        [np.all(rows["ink"] == c, 1) for c in [[153, 183, 97, 4], [121, 123, 119, 5], CONCRETE]]
    )
    water = near & (rows["ink"][:, 3] == 3)
    return p, refs, masks, p[bed], p[water]


def profile(s, a, b):
    """R74.3 path_deck(205495144) with local approach datums a and b."""
    from scipy.interpolate import PchipInterpolator

    def smooth(t):
        x = np.clip(t, 0, 1)
        return x * x * (3 - 2 * x)

    t = np.clip(s, 0, LENGTH)
    edge = np.minimum(t, LENGTH - t)
    xs = [0, 3.75, 6.8, LENGTH * 0.43, LENGTH * 0.68, LENGTH - 6, LENGTH - 2.7, LENGTH]
    ys = [
        a - 0.008,
        a - 0.048,
        a + 0.037,
        a + (b - a) * 0.43 + 0.155,
        a + (b - a) * 0.68 + 0.155,
        b - 0.078,
        b - 0.027,
        b - 0.008,
    ]
    return (
        PchipInterpolator(xs, ys)(t)
        + 0.028 * smooth((10 - edge) / 5)
        - 0.014 * smooth((t - 1.5) / 2) * smooth((8 - t) / 3)
    )


def course(top):
    u, r = coords(top)
    lines = []
    for side, count in [(-1, 9), (0, 17), (1, 9)]:
        use = np.rint(r / 4.625) == side
        station, index = np.unique(u[use], return_index=True)
        if len(station) != count:
            raise ValueError("Incomplete Yuquan section " + str((side, len(station))))
        lines.append((station, top[use, 1][index]))

    def level(points):
        station, offset = coords(points)
        central = np.interp(station, *lines[1])
        for side in (-1, 1):
            outside = np.interp(station, *lines[1 + side])
            central = np.where(offset * side > 2.31, outside, central)
        return central

    return level


def close_ends(top):
    """The 9.2 m end walls are not split at the deck centre. Their
    centreline must coincide with both half-width wearing courses."""
    u, r = coords(top)
    for end in (u < 0.2, u > LENGTH - 0.2):
        west = top[end & (r < -2)]
        east = top[end & (r > 2)]
        centre = end & (abs(r) < 1)
        if not len(west) or not len(east) or not centre.any():
            raise ValueError("Missing Yuquan end station")
        seam = (west[0] + east[0]) / 2
        if abs(top[centre][:, ::2] - seam[::2]).max() > 0.0001:
            raise ValueError("Displaced Yuquan end station")
        top[centre, 1] = seam[1]


def align(site, p, masks, bed):
    f = site.meta["frame"]
    grade = Grade(site.capture, f, site.grid.reshape(f["rows"], f["cols"]))
    a, b = grade(np.array([[X, 0, Z], [X + DX, 0, Z + DZ]]))
    if not (-1.21 < a < -1.15 and -0.2 < b < -0.135):
        raise ValueError("Changed Yuquan junctions")
    slab = masks["slab"]
    top = p[slab & (normal(p) > 0)].copy()
    # Six end vertices meet the existing approach survey. Keep the bridge
    # crown elsewhere, then solve only actual intersections with the banks.
    u, _ = coords(top)
    top[:, :, 1] = np.where(np.minimum(u, LENGTH - u) < 0.2, grade(top), profile(u, a, b))
    top[:, :, 1] += pressure(top, bed, 0.012)
    close_ends(top)
    level = course(top)
    q = p.copy()
    for role, mask in masks.items():
        tri = p[mask]
        upper, span = corners(tri)
        y = level(tri)
        if role == "slab":
            high, low = y, y - 0.49
        elif role == "kerb":
            shared = np.any(
                np.all(
                    abs(tri[:, :, None, ::2] - p[slab].reshape(-1, 3)[None, None, :, ::2]) < 0.001, axis=3
                ),
                axis=2,
            )
            high = np.where(span > 0.006, y + 0.18, y + 0.018)
            low = np.where(span > 0.006, np.where(shared, y, y - 0.49), high)
        elif role == "rail":
            high, low = y + 1.19, y + 0.76
        elif role == "post":
            high, low = y + 0.77, y - 0.014
        elif role == "head":
            high, low = y - 0.435, y - 1.235
        elif role == "shaft":
            high, low = y - 0.90, tri[:, :, 1]
        q[mask, :, 1] = np.where(upper, high, low)
    return q


def caps(p, q, post):
    """Six pairs of cap triangles lost their four walls at the abutments.
    The other sixteen posts retain all sides. Use only those original XZs."""
    u, r = coords(p)
    n = normal(p)
    triangles = []
    for side in (-1, 1):
        for j in range(11):
            group = post & (r.mean(1) * side > 0) & (np.rint(u.mean(1) / 3.9) == j)
            top = group & (n > 0)
            bottom = group & (n < 0)
            walls = group & (n == 0)
            missing = j in (0, 1, 10)
            if top.sum() != 2 or bottom.sum() != 2 or walls.sum() != (0 if missing else 8):
                raise ValueError("Changed Yuquan post topology")
            if not missing:
                continue

            def ring(mask):
                return np.unique(np.rint(q[mask][:, :, ::2].reshape(-1, 2) * 10).astype(int), axis=0)

            base = ring(bottom)
            if len(base) != 4 or not np.array_equal(base, ring(top)) or np.any(np.ptp(base, axis=0) > 2):
                raise ValueError("Changed Yuquan post outline")
            for t in q[top]:
                for a, b in [(0, 1), (1, 2), (2, 0)]:
                    if np.all(t[a, ::2] != t[b, ::2]):
                        continue
                    edge = t[[b, a]]
                    quad = np.vstack((edge, edge[::-1] - [0, 0.784, 0]))
                    triangles.extend([(quad[[0, 1, 2]], CONCRETE), (quad[[0, 2, 3]], CONCRETE)])
    if len(triangles) != 48:
        raise ValueError("Incomplete Yuquan post returns")
    return triangles


# Dry ground left above the rebuilt deck at the two bridge ends. Each
# (x, z, before cm, after cm) belongs to this bridge alone. The global
# binder independently rejects wet or cut cells and duplicate owners.
NODES = (
    (-442, -236, -7, -19),
    (-440, -236, -8, -20),
    (-438, -236, -9, -20),
    (-436, -236, -8, -20),
    (-446, -202, -95, -118),
    (-446, -200, -104, -120),
    (-444, -200, -100, -120),
    (-442, -200, -109, -121),
    (-446, -198, -114, -119),
    (-444, -198, -110, -120),
    (-442, -198, -104, -121),
    (-440, -198, -102, -122),
)


def abutments(site):
    f = site.meta["frame"]
    if (f["x"], f["z"], f["cell"], f["cols"], f["rows"]) != (-1600, -1152, 2, 1601, 993):
        raise ValueError("Changed Yuquan survey")
    rows = []
    for x, z, old, new in NODES:
        k = (z - f["z"]) // 2 * f["cols"] + (x - f["x"]) // 2
        if site.grid[k] != old:
            raise ValueError("Changed Yuquan approach " + str((x, z)))
        rows.append([k, old, new])
    return rows


def bearings(q, masks, water, bed):
    """Test the quantized WSP faces over their whole overlap, including
    both banks, all three bearings and the rail stations on both sides."""
    n = normal(q)
    high = {k: q[mask & (n > 0)] for k, mask in masks.items()}
    low = {k: q[mask & (n < 0)] for k, mask in masks.items()}

    def check(lower, upper, minimum, maximum):
        xz, gap, _ = constraints(lower, upper)
        if not len(gap) or not np.isfinite(gap).all() or gap.min() < minimum or gap.max() > maximum:
            raise ValueError("Invalid Yuquan clearance")
        return coords(np.column_stack((xz[:, 0], np.zeros(len(xz)), xz[:, 1])))

    check(bed, high["slab"], 0.009, 3.10)
    check(water, low["slab"], 2.12, 3.20)
    check(low["slab"], high["slab"], 0.485, 0.495)
    check(high["slab"], high["kerb"], 0.008, 0.20)
    for station, _ in [
        check(low["head"], high["shaft"], 0.31, 0.36),
        check(low["slab"], high["head"], 0.038, 0.08),
    ]:
        if set(np.rint((station - 9) / 10)) != set(range(3)):
            raise ValueError("Missing Yuquan bearing")
    for station, side in [
        check(low["post"], high["kerb"], 0.01, 0.21),
        check(high["post"], high["rail"], 0.41, 0.426),
    ]:
        if len(set(zip(np.rint(station / 3.9), np.sign(side), strict=True))) != 22:
            raise ValueError("Missing Yuquan rail support")


def build(site):
    p, refs, masks, bed, water = source(site)
    q = align(site, p, masks, bed)
    edits = []
    raised = {}
    mounted = q.copy()
    for k, (ref, old, ink, i, index) in refs.items():
        new = site.local(i, q[k]).ravel().tolist()
        _, _, datum, _, scale, *_ = site.frames[i]
        mounted[k, :, 1] = datum + np.asarray(new[1::3]) * scale
        if old == new:
            continue
        edit = [*ref, old, new]
        edits.append(edit)
        shift = (np.asarray(new[1::3]) - old[1::3]) * site.frames[i][4]
        if abs(shift).max() > 0.81:
            raised[tuple(ref)] = (i, index, tuple(ink), tuple(old), tuple(new))
    bearings(mounted, masks, water, bed)
    site.yuquan_changes = raised
    deck = q[masks["slab"] & (normal(q) > 0)]
    return {
        "host": HOST,
        "key": "205495144",
        "source": SOURCE,
        "anchor": ANCHOR.copy(),
        "triangles": deck,
        "terrain": edits,
        "coarse": abutments(site),
        "apronAnchor": [PAGE, 9, 5006, 156],
        "apron": caps(p, q, masks["post"]),
    }


def trim_table(site):
    table = {}
    for (page, chunk, frag, face), (i, _, ink, old, new) in site.yuquan_changes.items():
        key = f"{page}/{chunk}/{frag}/{bytes(ink).hex()}"
        ticks = np.rint((np.array(new[1::3]) - old[1::3]) * site.frames[i][4] * 2000).astype(int)
        if abs(ticks).max() >= 8192:
            raise ValueError("Yuquan displacement exceeds the signed range")
        for j, tick in enumerate(ticks.tolist()):
            if abs(tick) > 1620:
                table.setdefault(key, []).append(face * 65536 + j * 16384 + 8192 + tick)
    return {k: sorted(vals) for k, vals in sorted(table.items())}


def bridge(site):
    plan = build(site)
    path = Path(__file__).resolve().parents[2] / "engine/src/view/grounds/yuquanTrim.json"
    if json.loads(path.read_bytes()) != trim_table(site):
        raise ValueError("Re-survey the Yuquan bridge trim")
    return plan


def validate(site, i, index, part, ink, old, new):
    page, c, _, frag, *_ = site.blocks[i]
    ref = (page, c, frag, int(site.ids[index]))
    if (
        part.get("source") != SOURCE
        or part.get("host") != HOST
        or part.get("anchor") != ANCHOR
        or getattr(site, "yuquan_changes", {}).get(ref) != (i, index, tuple(ink), tuple(old), tuple(new))
        or site.sample(i, index) != (old, ink)
    ):
        raise ValueError("Unsigned Yuquan change")

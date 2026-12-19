# SPDX-License-Identifier: GPL-3.0-only
"""Hongze Lake, north shore. Metres, +Y north, LS-011 at (0,0).

Road and bank traces adapted from © OpenStreetMap contributors, ODbL 1.0
https://www.openstreetmap.org/copyright
scau-four-seasons 6c6653c, src/campus/terrain74/inputs/geo/base.json
Ways 858352689, 859118678–680, 205382436. Points translated by
(655.928,158.55), cropped, rounded and gently smoothed for presentation.
Paving, paths to door axes, plantings, ground heights and seating inferred.
The geometry is scenery only, never a survey or a walkability mesh.
"""

from math import cos, sin, tau, hypot, ceil, sqrt
from random import Random


def smooth(points, passes=2):
    p = list(points)
    for _ in range(passes):
        q = [p[0]]
        for (x, y), (u, v) in zip(p, p[1:]):
            q.extend(((x + (u - x) * t, y + (v - y) * t) for t in (0.25, 0.75)))
        p = q + [p[-1]]
    return p


def offsets(p):
    """Unit mitres for parallel surfaces with shared boundaries."""
    n = []
    for (x, y), (u, v) in zip(p, p[1:]):
        length = hypot(u - x, v - y)
        n.append(((y - v) / length, (u - x) / length))
    out = [n[0]]
    for (a, b), (c, d) in zip(n, n[1:]):
        k = 1 / (1 + a * c + b * d)
        out.append(((a + c) * k, (b + d) * k))
    return out + [n[-1]]


def ribbons(g, name, p, profile):
    n = offsets(p)

    def rail(w, h):
        return [(x + a * w, y + b * w, h) for (x, y), (a, b) in zip(p, n)]

    for material, l, z, r, t in profile:
        left, right = rail(l, z), rail(r, t)
        vs = [v for pair in zip(left, right) for v in pair]
        g.mesh(name, material, vs, [(i, i + 2, i + 3, i + 1) for i in range(0, len(vs) - 2, 2)])


def grounds(g):
    # A cropped slice of the lake extends past the camera. Split at the
    # northeast point to keep the north bank x-monotone and the east y-monotone.
    north = smooth(
        [
            (-112, 13.38),
            (-94.4, -19.7),
            (-52.5, -50),
            (-9.2, -50.3),
            (19, -49.42),
            (26, -49.2),
            (30, -53.74),
        ]
    )
    east = smooth([north[-1], (37, -61.7), (35.9, -82), (35.6, -86.6), (30, -90.44)])
    for land, water, pts in [
        (lambda x, y: (x, 92), lambda x, y: (x, -90.44), north),
        (lambda x, y: (86, y), lambda x, y: (30, y), east),
    ]:
        for material, depth, edge in [("grass", -0.032, land), ("water", -0.63, water)]:
            vs = [(*v, depth) for x, y in pts for v in [(x, y), edge(x, y)]]
            fs = []
            for j in range(0, len(vs) - 2, 2):
                a, b, c, d = j, j + 2, j + 3, j + 1
                f = [a, b, c, d]
                if vs[a] == vs[d]:
                    f.pop()
                if vs[b] == vs[c]:
                    f.pop(2)
                if material == "water":
                    f.reverse()
                fs.append(f)
            used = sorted(set(k for f in fs for k in f))
            remap = {j: i for i, j in enumerate(used)}
            g.mesh(
                "Lake" if material == "water" else "Lawn",
                material,
                [vs[j] for j in used],
                [tuple(remap[k] for k in f) for f in fs],
            )
    g.mesh(
        "Lawn",
        "grass",
        [(30, north[-1][1], -0.032), (86, north[-1][1], -0.032), (86, 92, -0.032), (30, 92, -0.032)],
        [(0, 1, 2, 3)],
    )
    bank = north + east[1:]
    ribbons(
        g,
        "Shore",
        bank,
        [
            ("stone_dark", -0.35, -0.8, 0.0, -0.036),
            ("stone", 0.0, -0.036, 0.33, 0.035),
            ("stone_dark", 0.33, 0.035, 0.38, -0.04),
            ("l_gravel", 0.38, -0.022, 1.95, -0.022),
        ],
    )
    # Road axis, smoothed. Small lateral profiles create gutters and edging.
    road = smooth(
        [
            (-112, 74),
            (-106.6, 56.7),
            (-96.6, 24.4),
            (-84.8, 3.9),
            (-67.3, -12.3),
            (-47.9, -22.8),
            (-26.8, -24.1),
            (-3.7, -22.4),
            (22, -16.4),
            (57.1, -16.4),
            (63.7, -16.6),
        ]
    )
    from finishes import edges

    edges(g, road, offsets(road))
    ribbons(
        g,
        "HongzeRd",
        road,
        [
            ("l_gravel", -5.6, -0.019, -3.76, -0.019),
            ("stone", -3.76, -0.019, -3.52, 0.025),
            ("stone_dark", -3.52, 0.025, -3.49, -0.018),
            ("asphalt", -3.49, -0.018, 3.49, -0.018),
            ("stone", 3.49, -0.018, 3.72, -0.013),
            ("l_gravel", 3.72, -0.013, 5.05, -0.013),
        ],
    )
    ribbons(
        g,
        "YuehanRd",
        [(62.43, -90.44), (63.5, -30.1), (65.4, 92)],
        [("asphalt", -3.6, -0.023, 3.6, -0.023)],
    )
    ribbons(
        g,
        "CentralWalk",
        [(-26.8, -21), (-26.7, -11.1), (-25.8, 25.3)],
        [
            ("granite", -1.43, -0.009, 1.43, -0.009),
            ("stone_dark", -1.54, 0, -1.43, 0),
            ("stone_dark", 1.43, 0, 1.54, 0),
        ],
    )
    for i in range(35):
        t = (i + 0.5) / 35
        g.box(
            "WalkJoints",
            "l_joint",
            (-26.7 + 0.9 * t, -11.1 + 36.4 * t, -0.008),
            (2.85, 0.02, 0.002),
            -0.025,
        )


def court(g, rng, x1, x2, y1, y2):
    # Staggered pavers above a single recessed mortar bed.
    g.box("Court", "l_joint", ((x1 + x2) * 0.5, (y1 + y2) * 0.5, -0.025), (x2 - x1, y2 - y1, 0.031))
    ny, nx = ceil((y2 - y1) / 0.67), ceil((x2 - x1) / 1.17)
    h = (y2 - y1) / ny
    w = (x2 - x1) / nx
    for j in range(ny):
        y = y1 + (j + 0.5) * h
        for i in range(nx + j % 2):
            a = x1 + (i - 0.5 * (j % 2)) * w
            u, v = max(a, x1), min(a + w, x2)
            mat = rng.choice(("l_pale", "l_tile", "l_tile", "l_tile", "l_warm"))
            if i == 0 or i == nx + j % 2 - 1:
                mat = "l_tile"
            g.box("Pavers", mat, ((u + v) * 0.5, y, -0.014), (v - u - 0.009, h - 0.009, 0.024))


def tree(g, rng, x, y, h, near):
    """Tapered limbs, staggered forks and a canopy of torn-edged leaf sprays."""
    u = rng.uniform
    palette = rng.choice(
        (
            ("l_pine", "l_laurel", "l_sap", "l_lime"),
            ("l_fern", "l_sage", "l_bud", "l_lime"),
            ("l_deep", "l_fern", "l_laurel", "l_sap"),
        )
    )
    # Preserve the free side of each crown. Turn growth away from the
    # buildings' eave envelopes on the shaded side, with a smooth taper.
    limits = []
    for bx, by, w, d in ((0, 0, 14.3, 6.1), (-49.224, -1.883, 12.6, 6.8)):
        gap, axis, sgn = max(
            (abs(x - bx) - w, 0, 1 if x > bx else -1), (abs(y - by) - d, 1, 1 if y > by else -1)
        )
        if 0 < gap < h:
            limits.append((gap, axis, sgn))

    def trimmed(v):
        p = list(v)
        for gap, axis, sgn in limits:
            root = (x, y)[axis]
            excess = (root - p[axis]) * sgn - gap * 0.5
            if excess > 0:
                p[axis] = root - sgn * (gap * 0.5 + excess / (1 + 2 * excess / gap))
        return p

    def emit(name, mat, vertices, faces):
        g.mesh(name, mat, [trimmed(v) for v in vertices] if limits else vertices, faces)

    def branch(a, b, ra, rb, ns=5):
        # Orthonormal ring planes keep the slender side limbs round.
        dx, dy, dz = [m - n for m, n in zip(b, a)]
        d = hypot(dx, dy)
        co, si = (dx / d, dy / d) if d else (1, 0)
        r = hypot(d, dz)
        vs = []
        for (xx, yy, zz), rad in ((a, ra), (b, rb)):
            for j in range(ns):
                angle = j * tau / ns
                s = rad * sin(angle)
                c = rad * cos(angle)
                vs.append(
                    (xx - si * c - co * s * dz / r, yy + co * c - si * s * dz / r, zz + s * d / r)
                )
        fs = [tuple(reversed(range(ns))), tuple(range(ns, 2 * ns))]
        fs.extend((j, (j + 1) % ns, (j + 1) % ns + ns, j + ns) for j in range(ns))
        emit("TreeWood", "bark", vs, fs)

    def delta(a, theta, r, z):
        return (a[0] + r * cos(theta), a[1] + r * sin(theta), a[2] + z)

    base = (x, y, -0.12)
    az = u(0, tau)
    radius = h * u(0.017, 0.025)
    heel = delta(base, az, h * 0.008, h * 0.067)
    mid = delta(heel, az, h * 0.024, h * 0.17)
    fork = delta(mid, az + u(-1.6, 1.6), h * 0.022, h * 0.118)
    branch(base, heel, radius * 1.55, radius, 8)
    branch(heel, mid, radius * 1.03, radius * 0.87, 8)
    branch(mid, fork, radius * 0.9, radius * 0.67, 7)
    if near:
        for j in range(5):
            branch(
                delta(heel, az, 0.01, -h * 0.035),
                delta(base, az + j * tau / 5, radius * 3, 0.065),
                radius * 0.66,
                radius * 0.14,
            )

    def foliage(c, r, idx):
        # Each terminal spray has an irregular core plus smaller fold-over leaf tips.
        dirs = 7 if near else 6
        spin = u(0, tau)
        edge = []
        for j in range(dirs):
            edge.append(delta(c, spin + j * tau / dirs, r * u(0.68, 1.23), r * u(-0.30, 0.28)))
        vs = [
            delta(c, spin, r * 0.21, r * u(0.45, 0.87)),
            delta(c, spin + 3, r * 0.19, -r * 0.53),
        ] + edge
        fs = [
            f
            for j in range(dirs)
            for f in [(0, j + 2, (j + 1) % dirs + 2), (1, (j + 1) % dirs + 2, j + 2)]
        ]
        emit("TreeCrown", palette[idx], vs, fs)
        if not near:
            return
        for j, p in enumerate(edge):
            a = spin + j * tau / dirs
            p0 = delta(p, a, -0.27 * r, r * 0.05)
            for w in (-0.55, 0.08, 0.6):
                phi = a + w + u(-0.33, 0.33)
                length = r * u(0.31, 0.7)
                tip = delta(p0, phi, length, length * u(-0.44, 0.45))
                m = delta(p0, phi, length * 0.43, length * 0.12)
                left = delta(m, phi + 1.57, 0.22 * length, -0.15 * length)
                right = delta(m, phi - 1.57, 0.22 * length, -0.12 * length)
                emit(
                    "TreeSpray",
                    palette[min(3, idx + rng.choice((0, 0, 1)))],
                    [p0, right, tip, left],
                    [(0, 1, 2), (0, 2, 3)],
                )

    n = 5 if near else 4
    for j in range(n):
        a = az + j * 2.4 + u(-0.23, 0.23)
        src = mid if j == 0 else fork
        r = h * u(0.12, 0.21) if j < n - 1 else h * 0.035
        elbow = delta(src, a, r * 0.55, h * u(0.105, 0.18))
        tip = delta(elbow, a + u(-0.52, 0.52), r, h * (0.12 + 0.046 * j))
        branch(src, elbow, radius * 0.59, radius * 0.38, 6)
        branch(elbow, tip, radius * 0.40, radius * 0.23)
        for k in range(3):
            phi = a + (k - 1) * 1.03 + u(-0.27, 0.27)
            twig = delta(tip, phi, h * u(0.062, 0.137), h * u(0.07, 0.157))
            branch(tip, twig, radius * 0.26, radius * 0.052, 4)
            for m in range(4 if near else 3):
                b = phi + m * 2.41
                p = delta(twig, b, h * u(0.036, 0.082), h * u(-0.055, 0.052))
                level = min(2, max(0, int((p[2] / h - 0.46) * 4.5 + u(-0.28, 0.88))))
                sz = h * u(0.088, 0.135)
                if hasattr(g, "crowns"):
                    g.crowns.append((trimmed(p), sz, level, near))
                    branch(twig, (p[0], p[1], p[2] - 0.21 * sz), 0.027, 0.012, 4)
                foliage(p, sz, level)


def border(g, rng, x, y, rx, ry, amount):
    """Small shaded banks of lanceolate leaves, kept clear of the stairs."""
    for _ in range(amount):
        theta = rng.random() * tau
        r = sqrt(rng.random())
        bx = x + rx * cos(theta) * r
        by = y + ry * sin(theta) * r
        height = rng.uniform(0.22, 0.71) * (1.25 - 0.53 * r)
        for k in range(8):
            a = theta + k * 2.4
            reach = height * rng.uniform(0.43, 1.2)
            side = height * rng.uniform(0.065, 0.16)
            c, s = cos(a), sin(a)
            mx, my = bx + reach * 0.37 * c, by + reach * 0.37 * s
            top = rng.uniform(0.5, 1.0) * height
            g.mesh(
                "Groundcover",
                rng.choice(("l_laurel", "l_sage", "l_pine", "l_sap")),
                [
                    (bx, by, -0.045),
                    (mx + s * side, my - c * side, top * 0.67),
                    (bx + c * reach, by + s * reach, top),
                    (mx - s * side, my + c * side, top * 0.64),
                ],
                [(0, 1, 2), (0, 2, 3)],
            )


def bench(g, x, y):
    for t in (-0.76, 0.76):
        for k in (-0.19, 0.19):
            g.box("Bench", "metal", (x + t, y + k, 0.174), (0.055, 0.055, 0.415))
        g.box("Bench", "metal", (x + t, y, 0.374), (0.063, 0.54, 0.06))
        g.beam("Bench", "metal", (x + t, y - 0.17, 0.37), (x + t, y - 0.3, 0.92), 0.045)
    for j in range(5):
        g.box("Bench", "wood", (x, y + (j - 2) * 0.105, 0.43), (1.97, 0.092, 0.045))
    for j in range(3):
        g.box("Bench", "wood", (x, y - 0.193 - 0.025 * j, 0.626 + 0.109 * j), (1.97, 0.039, 0.094))


def build(g):
    rng = Random(19091213)
    for key, color in {
        "l_pale": "#b4b1a6",
        "l_tile": "#aaa99f",
        "l_warm": "#b1a99c",
        "l_edge": "#82847c",
        "l_joint": "#575c51",
        "l_gravel": "#97998e",
        "l_pine": "#30583b",
        "l_laurel": "#487442",
        "l_sap": "#769644",
        "l_lime": "#a9b95b",
        "l_fern": "#3b6137",
        "l_sage": "#607f39",
        "l_bud": "#8da848",
        "l_deep": "#244837",
    }.items():
        g.material(key, color, 0.8)
    from finishes import fittings

    grounds(g)
    fittings(g)
    for x, y, w, d in [(0, 0, 26.8, 10.55), (-49.224, -1.883, 23.24, 11.54)]:
        g.box("BuildingPads", "stone_dark", (x, y, -0.071), (w, d, 0.142))
    court(g, rng, -14, 14, -11.1, -4.6)
    court(g, rng, -3.6, 3.6, -18.55, -11.1)
    court(g, rng, -61.4, -37.1, -11.4, -7.19)
    court(g, rng, -59.63, -56.51, -13.48, -11.4)
    court(g, rng, -41.93, -38.83, -19.1, -11.4)
    for x, y in [(-10, -10.61), (10, -10.61), (-49.2, -10.98)]:
        bench(g, x, y)
    for x, y, w, d, n in [
        (-10, -12.27, 4.9, 0.55, 92),
        (10, -12.27, 4.9, 0.55, 92),
        (-49.4, -12.1, 5.4, 0.6, 110),
        (-18, -2, 2.6, 6, 112),
        (17.3, 1, 2.4, 6, 112),
        (-34, -3, 1.75, 6, 106),
        (-64, 1, 2, 5, 86),
        (-19, -14, 2.8, 1, 84),
        (-31, -14.7, 2.5, 1, 64),
    ]:
        border(g, rng, x, y, w, d, n)
    for x, y, h in [
        (-16, -8.4, 13.2),
        (16.9, -8, 12.8),
        (-18.4, 4.6, 14.8),
        (19.1, 3.8, 13.4),
        (-23, -14.3, 10.7),
        (-31.1, -7, 11.6),
        (-34.2, 4.8, 14.5),
        (-63.7, -6.3, 13.2),
        (-66, 5.3, 15.3),
        (-56, 10.1, 15.4),
        (-42, 10.8, 13.6),
        (0, 11.6, 14.6),
        (-9, 11, 13.3),
    ]:
        tree(g, rng, x, y, h, True)
    for x, y in [
        (-83, 16),
        (-76, 3),
        (-70, 24),
        (-7, 26),
        (9, 17),
        (14, 31),
        (25, 15),
        (-90, 33),
        (-76, 37),
        (-60, 29),
        (-48, 25),
        (-37, 16),
        (-13, 15),
        (35, 0),
        (25, -8),
        (-53, -35),
        (-75, -16),
        (41, -8),
        (48, 25),
        (31, 39),
        (-55, 45),
        (51, 42),
        (-47, 39),
        (-87, 49),
        (-75, 54),
    ]:
        tree(g, rng, x, y, rng.uniform(10.6, 18), False)
    # Optional landscape dressing. Not part of either cadastral footprint.
    for x, y, h in [
        (-12.9, -14.9, 13.1),
        (18.2, -12.55, 11.8),
        (-68, -17, 12.7),
        (-31, -36, 9.8),
        (-8, -39, 7.1),
        (14, -33.8, 10.6),
        (-65, -26.0, 8.1),
        (0, 36, 18.5),
        (-28, 28, 18),
        (-20, 23, 13),
        (-69, 16, 14),
        (-95, 5, 16),
        (34, 12, 13.2),
        (-17, 47, 18),
    ]:
        tree(g, rng, x, y, h, False)
    # Shrubs on the lakeside. Leave broad sightlines facing the entrances.
    for x, y, w, d in [
        (-5, -45, 6, 1.3),
        (-35, -44, 3.8, 1.4),
        (-29, -41, 6, 0.9),
        (-8, -38.3, 3, 1.55),
        (15, -41.6, 4, 1.1),
        (-50, -36, 4, 1.5),
    ]:
        border(g, rng, x, y, w, d, 125)

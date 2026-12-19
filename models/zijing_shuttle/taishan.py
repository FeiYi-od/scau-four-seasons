# SPDX-License-Identifier: GPL-3.0-only
"""Taishan #9 electric shuttle stop, estimated streetscape from the university photo.

The vehicle points toward -Y. Road surface 0, planting pocket .14, pavers .15 m.
Signpost and vehicle are separate assets. No georeferencing is implied.
"""

from math import sin, cos, tau
from random import Random
from geometry import Geometry
import trees


def _palette(g):
    for key, tint in {
        "asphalt": "#565c63",
        "granite": "#a8a39a",
        "grass": "#83935a",
        "bark": "#59483c",
        "site_wash": "#e1e3dc",
        "site_chalk": "#bdbdb4",
        "site_roadwhite": "#e7e5db",
        "site_amber": "#dda954",
        "site_sideband": "#976f73",
        "site_mortar": "#876a66",
        "site_red0": "#b76e61",
        "site_red1": "#c07b6c",
        "site_red2": "#c37b6c",
        "site_red3": "#ab665d",
        "site_tactile": "#d2a56e",
        "site_tactile_top": "#dbb784",
        "site_sand": "#826c50",
        "site_border": "#ccc7bb",
        "site_iron": "#44423e",
        "site_curb": "#aba599",
        "site_warmgrey": "#bfb7ac",
        "site_coolgrey": "#908e8a",
        "site_litter": "#987448",
        "site_ochre": "#c99540",
        "site_lime": "#9d9e4a",
        "site_sap": "#728039",
        "site_straw": "#bda668",
        "site_reed": "#67692c",
        "site_grove0": "#1b3825",
        "site_grove1": "#294833",
        "site_grove2": "#375732",
        "site_grove3": "#4c6736",
        "site_grove4": "#6a8745",
        "site_grove5": "#8d9f50",
        "site_window": "#476669",
        "site_facade": "#dddcd5",
        "site_band": "#608ba7",
        "site_wall": "#afad9e",
    }.items():
        g.material(key, tint, 0.76)
    g.material("site_lamp", "#637c8c", 0.39, 0.49)
    g.material("site_light", "#f8f2d9", 0.31, 0.16)


def _paving(g, rng):
    def rect(name, mat, x0, x1, y0, y1, z, d):
        g.box(name, mat, ((x0 + x1) / 2, (y0 + y1) / 2, z - d * 0.5), (x1 - x0, y1 - y0, d))

    rect("Meadow", "grass", -114, 100, -69, 147, -0.044, 0.44)
    rect("Street", "asphalt", -1.4, 6.0, -36, 68, 0, 0.18)
    rect("Street", "asphalt", -67, 69, 68, 76, 0, 0.19)
    rect("Shoulder", "site_sideband", -1.4, -0.77, -36, 67, 0.002, 0.009)
    rect("Shoulder", "site_sideband", 5.37, 6, -36, 67, 0.002, 0.009)
    for x in [-0.77, 5.37]:
        rect("Lines", "site_roadwhite", x - 0.048, x + 0.048, -36, 67, 0.004, 0.006)
    for i in range(-5, 11):
        y = 6.5 * i - 3.46
        rect("Lines", "site_amber", 2.234, 2.366, y, y + 3.08, 0.004, 0.006)
    for j in range(9):
        rect("Lines", "site_roadwhite", -1.05 + j * 0.8, -0.67 + j * 0.8, 59.6, 62.6, 0.005, 0.009)

    # The shelter-side bed is extended for the stop pole immediately before the first trunk.
    places = [-31, -21, -10, 0, 10, 20, 30, 40, 50, 60]
    for left in [True, False]:
        side = -1 if left else 1
        edge = -1.4 if left else 6

        def slab(name, mat, start, end, y0, y1, z, d):
            x1, x2 = sorted((edge + side * start, edge + side * end))
            rect(name, mat, x1, x2, y0, y1, z, d)

        slab("WalkBacking", "site_mortar", 0.16, 3.76, -36, 68, 0.135, 0.24)
        beds = []
        for y in places:
            a, b = y - (1.80 if left and y == 0 else 0.80), y + 0.80
            beds.append((a, b))
            slab("TreeWell", "site_sand", 0.16, 1.36, a, b, 0.14, 0.11)
            slab("TreeWell", "site_border", 1.324, 1.36, a, b, 0.154, 0.06)
            for v in [a, b - 0.036]:
                slab("TreeWell", "site_border", 0.16, 1.36, v, v + 0.036, 0.154, 0.065)
        # Dense joints only around the approach to the hero vehicle.
        for i in range(-36, 68):
            s = rng.choice(["granite", "granite", "site_curb", "site_warmgrey"])
            slab("Curb", s, 0, 0.16, i + 0.003, i + 0.997, 0.155, 0.207)
            slab("GardenEdging", "site_border", 3.76, 3.89, i + 0.004, i + 0.996, 0.181, 0.224)
            if left and -10 <= i < 22:
                for j in range(5):
                    t = i + j * 0.2
                    for k in range(9):
                        if k < 3 and any(a < t + 0.10 < b for a, b in beds):
                            continue
                        m = "site_red" + str(rng.choice([0, 0, 1, 1, 1, 2, 3]))
                        if k == 6:
                            m = "site_tactile"
                        x = 0.16 + k * 0.4
                        slab("WalkTiles", m, x + 0.0035, x + 0.3965, t + 0.003, t + 0.197, 0.15, 0.019)
                        if k == 6:
                            for offset in [0.07, 0.157, 0.243, 0.33]:
                                slab(
                                    "Guidance",
                                    "site_tactile_top",
                                    x + offset - 0.018,
                                    x + offset + 0.018,
                                    t + 0.015,
                                    t + 0.185,
                                    0.155,
                                    0.005,
                                )
            else:
                for j in range(5):
                    t = i + j * 0.2
                    if not any(a < t + 0.10 < b for a, b in beds):
                        slab("WalkEdge", "site_red1", 0.16, 1.36, t, t + 0.199, 0.148, 0.02)
                slab("Walk", "site_red0", 1.36, 2.56, i, i + 1, 0.149, 0.021)
                slab("Walk", "site_tactile", 2.56, 2.96, i, i + 1, 0.149, 0.021)
                slab("Walk", "site_red1", 2.96, 3.76, i, i + 1, 0.149, 0.021)
        for y in (-29, -15, -6.5, 6.8, 16.7, 26.3, 36.7, 46.7, 56.6):
            slab("Gutter", "site_iron", -0.305, -0.02, y, y + 0.55, 0.006, 0.018)
            for j in range(12):
                t = y + 0.024 + j * 0.044
                slab("Gutter", "metal", -0.29, -0.036, t, t + 0.016, 0.011, 0.01)
    return places


def _painted_tree(g, x, y, z, h, r, seed, paint=1.13):
    """Split the actual trunk at the lime-wash line so it follows the taper."""
    local = Geometry()
    trees.tree(local, x, y, z, h, r, seed)
    g.crowns.extend(local.crowns)
    cut = z + paint
    for (part, mat), (verts, faces) in local.buffers.items():
        if part not in ("Evergreen", "EvergreenRoots"):
            g.mesh("Avenue" + part, mat, verts, faces)
            continue
        for face in faces:
            points = [verts[i] for i in face]
            if min(p[2] for p in points) >= cut:
                g.mesh("AvenueWood", mat, points, [tuple(range(len(points)))])
                continue
            white = "site_chalk" if part == "EvergreenRoots" else "site_wash"
            if max(p[2] for p in points) <= cut:
                g.mesh("Limewash", white, points, [tuple(range(len(points)))])
                continue
            low, high = [], []
            for p, q in zip(points, points[1:] + points[:1]):
                (low if p[2] < cut else high).append(p)
                if (p[2] < cut) != (q[2] < cut):
                    t = (cut - p[2]) / (q[2] - p[2])
                    mid = (p[0] + t * (q[0] - p[0]), p[1] + t * (q[1] - p[1]), cut)
                    low.append(mid)
                    high.append(mid)
            g.mesh("AvenueWood", mat, high, [tuple(range(len(high)))])
            g.mesh("Limewash", white, low, [tuple(range(len(low)))])


def _lawn(g, rng):
    # Patchy lawn, straw and leaf litter beneath the street trees.
    u = rng.uniform
    for i in range(1950):
        if i < 1300:
            x, y, z = u(-21, -5.31), u(-9, 30), -0.045
            height = u(0.038, 0.14)
        else:
            x = u(-2.71, -1.6)
            y = u(-1.72, 0.75) if i < 1620 else rng.choice([-10, 10, 20]) + u(-0.72, 0.72)
            z = 0.139
            height = u(0.017, 0.075)
        for j in range(4):
            a = u(0, tau)
            width = height * u(0.036, 0.116)
            t = height * u(0.55, 1.32)
            px, py = x + cos(a) * height * 0.16, y + sin(a) * height * 0.16
            dx, dy = width * cos(a), width * sin(a)
            lean = t * u(0.21, 0.88)
            m = rng.choice(["site_lime", "site_sap", "site_reed", "site_straw"])
            g.mesh(
                "Grass",
                m,
                [
                    (px - dy, py + dx, z),
                    (px + dy, py - dx, z),
                    (px + cos(a) * lean, py + sin(a) * lean, z + t),
                ],
                [(0, 1, 2)],
            )
    # Small shoots around the near tree wells. Separate seed keeps the
    # original plant placement unchanged when varying the ground detail.
    detail = Random(91174)
    for j in range(1050):
        x = detail.uniform(-2.70, -1.59)
        y = detail.uniform(-1.746, 0.741)
        if (x + 2.12) ** 2 + (y - 0.04) ** 2 < 0.115 or (x + 2.274) ** 2 + (y + 1.549) ** 2 < 0.02:
            continue
        a = detail.uniform(0, tau)
        l = detail.uniform(0.014, 0.043)
        w = l * detail.uniform(0.043, 0.14)
        px, py = l * cos(a), l * sin(a)
        dx, dy = w * cos(a), w * sin(a)
        g.mesh(
            "LowGrowth",
            detail.choice(["site_reed", "site_sap", "site_lime"]),
            [
                (x + dy, y - dx, 0.139),
                (x - dy, y + dx, 0.139),
                (x + 0.32 * px - dy, y + 0.32 * py + dx, 0.139 + l * 0.74),
                (x + 0.32 * px + dy, y + 0.32 * py - dx, 0.139 + l * 0.74),
                (x + px, y + py, 0.139 + l),
            ],
            [(0, 1, 2, 3), (3, 2, 4)],
        )
    for j in range(187):
        y = u(-10, 23)
        if j < 91:
            x, z = u(-1.385, -0.923), 0.003
        else:
            x, z = u(-5.10, -2.80), 0.156
        d = u(0.021, 0.065)
        a = u(0, tau)
        dx, dy = cos(a) * d, sin(a) * d
        g.mesh(
            "FallenLeaves",
            rng.choice(["site_litter", "site_ochre", "site_lime"]),
            [
                (x - dx, y - dy, z),
                (x + dy * 0.37, y - dx * 0.37, z + 0.006),
                (x + dx, y + dy, z + 0.002),
                (x - dy * 0.31, y + dx * 0.31, z + 0.004),
            ],
            [(0, 1, 2), (0, 2, 3)],
        )


def _lamp(g, x, y):
    g.rod("Streetlights", "site_lamp", (x, y, 0.146), (x, y, 0.64), 0.112, 12)
    g.rod("Streetlights", "site_lamp", (x, y, 0.63), (x, y, 6.48), 0.059, 12)
    for side in [-1, 1]:
        g.rod("Streetlights", "site_lamp", (x, y, 5.81), (x + side * 1.49, y, 6.47), 0.038, 8)
        g.box("Streetlights", "site_lamp", (x + side * 1.47, y, 6.47), (0.69, 0.25, 0.102))
        g.box("Streetlights", "site_light", (x + side * 1.47, y, 6.408), (0.56, 0.21, 0.037))


def _woodline(g, rng):
    """Distant green belt beyond the sports lawn and the campus cross street."""
    u = rng.uniform

    def mass(x, y, z, w, h, c):
        vs = [(x, y, z - 0.66 * h), (x, y, z + 0.75 * h)]
        fs = []
        phi = u(0, tau)
        for k in range(8):
            a = phi + k * tau / 8
            r = u(0.58, 0.94) * w
            p = (x + r * cos(a), y + r * sin(a), z + h * u(-0.31, 0.28))
            vs.append(p)
            fs.extend([(0, 2 + (k + 1) % 8, k + 2), (1, k + 2, 2 + (k + 1) % 8)])
            for m in range(3):
                b = a + u(-1.4, 1.4)
                d = w * u(0.09, 0.17)
                dx, dy = d * cos(b), d * sin(b)
                vx, vy = p[0] + dx * 0.42, p[1] + dy * 0.42
                dz = h * u(-0.155, 0.195)
                g.mesh(
                    "WoodlineTips",
                    "site_grove" + str(max(0, min(5, c + rng.randrange(-1, 3)))),
                    [
                        p,
                        (vx + dy * 0.23, vy - dx * 0.23, p[2] + 0.48 * dz),
                        (p[0] + dx, p[1] + dy, p[2] + dz),
                        (vx - dy * 0.23, vy + dx * 0.23, p[2] + 0.59 * dz),
                    ],
                    [(0, 1, 2), (0, 2, 3)],
                )
        g.mesh("Woodline", "site_grove" + str(max(0, c - 1)), vs, fs)

    def belt(x, y, dx, dy, n):
        for i in range(n):
            a, b = x + dx * i + u(-0.94, 0.94), y + dy * i + u(-0.94, 0.94)
            h = u(7.8, 17.6)
            q = a, b, 0.48 * h
            g.rod("Woodline", "bark", (a, b, -0.13), q, 0.014 * h, 5)
            c = rng.choice([1, 1, 2, 2, 3])
            for k in range(6):
                theta = k * 2.4 + a
                p = a + 0.155 * h * cos(theta), b + 0.155 * h * sin(theta), h * (0.52 + 0.064 * k)
                g.rod("Woodline", "bark", q, p, 0.009 * h, 4)
                mass(*p, 0.24 * h, 0.26 * h, c)
            for k in [-1, 0, 1]:
                mass(a + dx * k * 0.39, b + dy * k * 0.39, u(0.4, 1.25), u(1.8, 2.74), u(1.41, 2.6), c)

    belt(-44, -34, 0, 4.65, 26)
    belt(-32, -30, 0, 4.65, 23)
    belt(-34, 55, 4.0, 0.3, 8)
    belt(-48, 83, 4.3, 0, 28)
    belt(18, -34, 0, 4.5, 26)
    belt(-52, -43, 3.4, 0, 26)
    belt(-55, -55, 3.7, 0, 28)
    belt(-63, 62, 3.20, 0, 18)
    belt(-49, 51, 0.7, 2.93, 11)
    for i in range(39):
        mass(-26 - i * 0.71, 49 + i * 0.13, 2.6, 3.2, 4.53, 2)
    for i in range(31):
        mass(-44 + i * 2.2, -38.0, 2.6, 2.97, 3.91, 1 + i % 3)


def _garden(g, rng):
    # Low concrete blocks and two clear transverse paths on the open lawn.
    for y in [20.0, 38.8]:
        g.box("GardenPath", "site_curb", (-17.4, y, -0.062), (24.2, 2.8, 0.135))
        for j in range(10):
            x = -8.4 - j * 2.19
            for offset in [-2.05, 2.05]:
                g.box("Seat", "site_coolgrey", (x, y + offset, 0.171), (1.47, 0.54, 0.42))
                g.box("Seat", "site_warmgrey", (x, y + offset, 0.402), (1.53, 0.58, 0.058))
    for y in [-23.0, 8.0, 25.0, 44.0, 61.0]:
        _lamp(g, -4.93, y)
        _lamp(g, 9.34, y + 4)
    for y in [-16.4, 16.1, 46.6]:
        for x in [-5.9, 10.67]:
            g.box("Planters", "site_warmgrey", (x, y, 0.118), (1.14, 5.36, 0.37))
            g.box("Planters", "earth", (x, y, 0.31), (1.0, 5.21, 0.048))
            for j in range(6):
                trees.shrub(
                    g,
                    x,
                    y - 2.14 + 0.86 * j,
                    0.337,
                    rng.uniform(0.44, 0.72),
                    rng.uniform(0.48, 0.67),
                    rng.randrange(18123),
                    j % 3 == 1,
                )
    # Faint distant wall seen through the foliage.
    g.box("CampusBackdrop", "site_wall", (-18, 54.0, 1.04), (26, 0.19, 2.26))
    for i in range(15):
        g.box("CampusBackdrop", "site_facade", (-30 + 1.72 * i, 53.90, 1.1), (0.2, 0.22, 2.48))


def build(g):
    rng = Random(3909)
    if not hasattr(g, "crowns"):
        g.crowns = []
    _palette(g)
    places = _paving(g, rng)
    for i, y in enumerate(places):
        h, r = rng.uniform(9.85, 12.32), rng.uniform(4.21, 5.58)
        if y == 0:
            h, r = 9.73, 4.33
        _painted_tree(g, -2.12, y + 0.04, 0.14, h, r, 315 + i, 1.08 if y == 0 else 1.18)
        _painted_tree(
            g, 6.74, y + 0.05, 0.14, rng.uniform(10.4, 13.2), rng.uniform(4.41, 5.43), 748 + i
        )
    for i, (x, y) in enumerate(
        [
            (-9.1, 2.5),
            (-12, -6),
            (-13.8, 7.4),
            (-20, 6.3),
            (-19, -4.8),
            (-27, -9),
            (-19, 15.1),
            (-27, 12),
            (-22, 26),
            (-15, 26.4),
            (-9.8, 25.7),
            (-17, 34),
            (-21, 31.4),
            (-26, 35.4),
            (-8, 43.7),
        ]
    ):
        _painted_tree(
            g,
            x,
            y,
            -0.045,
            rng.uniform(9.7, 15.2),
            rng.uniform(4.1, 6.33),
            1901 + i,
            rng.uniform(1.0, 1.37),
        )
    _lawn(g, rng)
    _garden(g, rng)
    _woodline(g, rng)
    # Add smaller leaf clusters to both visible faces of the distant belt.
    # The simple polygon cores remain inside the silhouettes of the sprays.
    border = Random(7054)
    for begin, delta, count in [
        ((-28, -34), (0, 3.8), 25),
        ((15, -36), (0, 3.6), 26),
        ((-36, -35), (3.8, 0), 16),
        ((-44, 78), (4, 0), 17),
    ]:
        for k in range(count):
            px, py = begin[0] + delta[0] * k, begin[1] + delta[1] * k
            px += border.uniform(-0.55, 0.55)
            py += border.uniform(-0.55, 0.55)
            trees.shrub(
                g, px, py, -0.042, border.uniform(3.9, 6.5), border.uniform(2.7, 4.1), 15460 + k, False
            )
    for j in range(15):
        trees.shrub(g, -21.55, -21.8 + j * 2.76, -0.045, rng.uniform(1.65, 2.4), 2.1, 8150 + j, False)
    for j in range(15):
        trees.shrub(g, -22 + j * 2.31, -32.0, -0.045, 3.1, 2.42, 946 + j, False)
    for j in range(15):
        trees.shrub(g, -32 + j * 2.36, 49, -0.045, rng.uniform(2.3, 3.4), 2.86, 1094 + j, False)

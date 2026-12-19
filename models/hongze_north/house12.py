# SPDX-License-Identifier: GPL-3.0-only
"""LS-010 · 华南农业大学 12 号楼（原教职员食堂，今体育教研部）。

米制单楼，南面为 -Y，平面原点为底图包围框中心，门前路面暂作 Z=0。
项目 way 383469184 的相邻边长约 22.90 / 11.25 m（© OpenStreetMap
contributors, ODbL, https://www.openstreetmap.org/way/383469184）。
南面依据 https://scau.edu.cn/2025/0220/c18772a399727/page.htm 12号楼配图。
三排窗、两端入口、二楼下檐与落水管按可见形态制作。层高、开间、构造、
门内楼梯、低坡屋面、侧面与背面均为推定，非实测。面积不用于反算开间。
"""

import math
import random

W, D = 22.90, 11.25
T = 0.32
ENTRY, ENTRY_W = 8.85, 1.83
FLOORS = (0.0, 3.76, 7.52)
SILL, HEAD, EAVE = 1.32, 3.68, 11.96


class Wall:
    """u = right when seen from outside, d = distance outward from brick."""

    def __init__(self, g, side, angle, half, span):
        self.g, self.name, self.a = g, side + ".", angle
        self.half, self.span = half, span
        self.c, self.s = round(math.cos(angle)), round(math.sin(angle))

    def p(self, u, d, z):
        r = self.half + d
        return (u * self.c + r * self.s, u * self.s - r * self.c, z)

    def box(self, part, mat, u, d, z, w, depth, h):
        self.g.box(self.name + part, mat, self.p(u, d, z), (w, depth, h), self.a)

    def rod(self, part, mat, a, b, r, sides=8):
        self.g.rod(self.name + part, mat, self.p(*a), self.p(*b), r, sides)

    def wall(self, openings, south=False):
        """Full-depth masonry piers and spandrels around actual apertures."""
        b = self.box
        edge = -self.span / 2
        for x, width, kind in openings + [(self.span / 2, 0, "end")]:
            stop = x - width / 2
            if stop > edge:
                b(
                    "Piers",
                    "brick",
                    (edge + stop) / 2,
                    -T / 2,
                    (EAVE + 0.53) / 2,
                    stop - edge,
                    T,
                    EAVE - 0.53,
                )
            edge = x + width / 2
            if kind == "end":
                break
            low = 0.53
            for level, floor in enumerate(FLOORS):
                door = level == 0 and kind == "entrance"
                bottom = 0.56 if door else floor + SILL
                top = floor + HEAD
                if bottom > low:
                    b("Aprons", "brick", x, -T / 2, (bottom + low) / 2, width, T, bottom - low)
                if door:
                    self.entrance(x, width, bottom, top)
                else:
                    self.window(x, width, bottom, top, level, south)
                low = top
            b("Aprons", "brick", x, -T / 2, (EAVE + low) / 2, width, T, EAVE - low)
        b("Plinth", "stone", 0, -0.144, 0.255, self.span, 0.352, 0.55)
        b("Plinth", "granite", 0, -0.132, 0.512, self.span, 0.38, 0.085)
        b("Plinth", "stone_dark", 0, -0.134, 0.065, self.span, 0.395, 0.125)
        b("Cornice", "brick_light", 0, -0.105, EAVE - 0.35, self.span, 0.43, 0.095)
        b("Cornice", "brick_dark", 0, -0.104, EAVE - 0.27, self.span, 0.445, 0.058)

    def window(self, x, width, low, high, level, south):
        """Recessed pane, transom, weathered sash and proud protective grille."""
        b = self.box
        h = high - low
        z = low + h / 2
        wide = width > 2.3
        n = 4 if wide else 2
        transom = high - 0.52
        b("Reveals", "shadow", x, -0.32, z, width, 0.035, h)
        b("Reveals", "mortar", x, -0.025, low - 0.012, width + 0.118, 0.27, 0.085)
        b("Cills", "granite", x, 0.064, low - 0.064, width + 0.18, 0.155, 0.058)
        b("Cills", "brick_dark", x, 0.013, low - 0.14, width + 0.08, 0.06, 0.083)
        b("Lintel", "brick_light", x, 0.013, high + 0.058, width + 0.15, 0.066, 0.116)
        # Mullions cover the joints of independently tinted sheets.
        for k in range(n):
            centre = x + ((k + 0.5) / n - 0.5) * width
            dark = (k + level + round(x * 3)) % 5 in (0, 1)
            b(
                "Glazing",
                "glass_dark" if dark else "glass",
                centre,
                -0.192,
                z,
                width / n - 0.022,
                0.024,
                h - 0.045,
            )
        for k in range(n + 1):
            b(
                "Casements",
                "12.sash",
                x + width * (k / n - 0.5),
                -0.13,
                z,
                0.069 if k in (0, n, n / 2) else 0.047,
                0.118,
                h,
            )
        for t in (low + 0.034, transom, high - 0.034):
            b("Casements", "12.sash", x, -0.124, t, width, 0.118, 0.068)
        # Pale security bars are particularly conspicuous in the south photo.
        count = int(round(width / (0.136 if south else 0.165)))
        for k in range(1, count):
            b("Grilles", "12.grille", x + width * (k / count - 0.5), 0.015, z, 0.017, 0.024, h - 0.05)
        for t in (low + 0.06, transom - 0.09, high - 0.06):
            b("Grilles", "12.grille", x, 0.028, t, width + 0.028, 0.032, 0.035)
        if south:
            for sign in (-1, 1):
                b("Grilles", "12.grille", x + sign * (width / 2 - 0.026), 0.01, z, 0.034, 0.06, h)
            b("Grilles", "12.grille", x, 0.014, low + 0.46, width, 0.029, 0.021)

    def entrance(self, x, width, low, high):
        b = self.box
        z = (low + high) / 2
        h = high - low
        transom = high - 0.63
        # Open, deep vestibule with two folded gate leaves and a stair silhouette.
        b("Vestibule", "shadow", x, -3.45, z, width + 0.12, 0.15, h + 0.12)
        b("Vestibule", "stone_dark", x, -1.85, low - 0.065, width, 0.32 + 3.2, 0.13)
        b("Vestibule", "plaster", x, -1.8, high + 0.046, width + 0.16, 3.24, 0.092)
        for sign in (-1, 1):
            b("Vestibule", "12.lobby", x + sign * (width / 2 + 0.032), -1.845, z, 0.088, 3.04, h)
            b("Gate_posts", "12.sash", x + sign * (width / 2 - 0.038), -0.072, z, 0.076, 0.135, h)
            b("Gate_posts", "granite", x + sign * (width / 2 + 0.062), 0.025, z, 0.125, 0.084, h + 0.04)
            b(
                "Gate_leaf",
                "12.sash",
                x + sign * (width / 2 - 0.08),
                -0.5,
                (low + transom) / 2,
                0.056,
                0.868,
                transom - low,
            )
            b(
                "Gate_leaf",
                "metal",
                x + sign * (width / 2 - 0.157),
                -0.32,
                low + 1.04,
                0.056,
                0.06,
                0.35,
            )
        b("Gate_posts", "12.sash", x, -0.045, transom, width, 0.129, 0.087)
        b("Gate_posts", "12.sash", x, -0.058, high - 0.045, width, 0.14, 0.092)
        for k in range(1, 14):
            b(
                "Gate_posts",
                "12.grille",
                x + width * (k / 14 - 0.5),
                -0.038,
                (high + transom) / 2,
                0.024,
                0.065,
                high - transom - 0.05,
            )
        b("Gate_posts", "glass_dark", x, -0.156, (high + transom) / 2, width, 0.025, 0.63)
        for j in range(8):
            b(
                "Inner_steps",
                "12.lobby",
                x,
                -(1.23 + j * 0.278),
                low + 0.085 * (j + 1),
                width - 0.18,
                0.279,
                0.17 * (j + 1),
            )
        for j in range(4):
            d = (4 - j) * 0.36
            b("Steps", "stair", x, d / 2, 0.14 * (j + 0.5), 2.48, d, 0.14)
            b("Step_nose", "granite", x, d + 0.005, 0.14 * (j + 1) - 0.019, 2.5, 0.032, 0.038)
        b("Threshold", "granite", x, -0.15, 0.547, width + 0.12, 0.455, 0.055)
        # The original photograph does not resolve the lettering on these strips.
        if x > 0:
            b("Plaques", "12.porcelain", x + 1.107, 0.047, 1.98, 0.206, 0.088, 2.36)
            for du in (-0.09, 0.09):
                b("Plaques", "wood_dark", x + 1.107 + du, 0.097, 1.98, 0.012, 0.015, 2.36)
            ux = x - 2.08
            b("Plaques", "ivory", ux, 0.052, 3.87, 0.543, 0.075, 0.271)
            b("Plaques", "12.enamel", ux, 0.096, 3.87, 0.507, 0.022, 0.234)
            b("Plaques", "ivory", ux - 0.064, 0.112, 3.87, 0.019, 0.013, 0.158)
            for dz in (-0.072, 0, 0.072):
                b("Plaques", "ivory", ux + 0.05, 0.112, 3.87 + dz, 0.092, 0.013, 0.017)
            for s in (-1, 1):
                b(
                    "Plaques",
                    "ivory",
                    ux + 0.05 + 0.036 * s,
                    0.112,
                    3.87 + s * 0.036,
                    0.019,
                    0.013,
                    0.069,
                )

    def canopy(self, x, w, z):
        """Green glazed drip tiles above sill mouldings and the two doorways."""
        b = self.box
        depth = 0.49
        for mat, amount, extent, thick in [
            ("brick_dark", -0.15, 0.165, 0.16),
            ("ivory", -0.064, 0.29, 0.099),
            ("12.fascia", 0.021, 0.45, 0.084),
        ]:
            b("Canopies", mat, x, extent / 2, z + amount, w, extent, thick)
        self.g.beam(
            self.name + "Canopies",
            "roof_dark",
            self.p(x - w / 2, 0.244, z + 0.126),
            self.p(x + w / 2, 0.244, z + 0.126),
            depth + 0.028,
            0.105,
        )
        count = round(w / 0.16)
        for k in range(count):
            u = x + w * ((k + 0.5) / count - 0.5)
            self.rod(
                "Sill_tiles",
                "roof_light" if k % 5 == 1 else "roof",
                (u, -0.012, z + 0.233),
                (u, depth + 0.057, z + 0.105),
                0.063,
                8,
            )
            self.rod(
                "Drips", "roof_dark", (u, depth + 0.053, z + 0.1), (u, depth + 0.079, z + 0.1), 0.068, 8
            )
        for s in (-1, 1):
            for delta in (0.1, 0.26):
                b(
                    "Brackets",
                    "brick_light",
                    x + s * (w / 2 - delta),
                    0.078,
                    z - 0.22,
                    0.112,
                    0.19,
                    0.225,
                )

    def drain(self, u):
        pts = [
            (u, 0.455, EAVE - 0.055),
            (u, 0.455, EAVE - 0.24),
            (u, 0.136, EAVE - 0.59),
            (u, 0.136, 0.48),
            (u, 0.32, 0.22),
            (u, 0.32, 0.085),
        ]
        for a, b in zip(pts, pts[1:]):
            self.rod("Rainwater", "12.pipe", a, b, 0.065, 10)
        for z in (0.73, 1.82, 3.73, 5.54, 7.45, 9.28, 11.06):
            self.rod("Cleats", "metal", (u, 0.136, z - 0.041), (u, 0.136, z + 0.041), 0.081, 10)
            self.box("Cleats", "metal", u, 0.05, z, 0.179, 0.10, 0.045)
        self.box("Rainwater", "12.pipe", u, 0.439, EAVE - 0.056, 0.225, 0.232, 0.212)


def roof(g):
    # The hip slope and material are provisional. Keep the ridge low and simple.
    a, b, rise = W / 2 + 0.53, D / 2 + 0.53, 1.25
    x0, z = a - b, EAVE + 0.21
    for name, mat, dx, h, mid in (
        ("Band", "12.fascia", 0.195, 0.105, EAVE - 0.123),
        ("Soffit", "plaster", 0.478, 0.132, EAVE - 0.007),
        ("Fascia", "12.fascia", 0.54, 0.101, EAVE + 0.103),
        ("Eave", "roof_dark", 0.586, 0.076, EAVE + 0.182),
    ):
        g.box("Roof." + name, mat, (0, 0, mid), (W + 2 * dx, D + 2 * dx, h))
    g.mesh(
        "Roof.Slopes",
        "roof_dark",
        [(-a, -b, z), (a, -b, z), (a, b, z), (-a, b, z), (-x0, 0, z + rise), (x0, 0, z + rise)],
        [(3, 2, 1, 0), (0, 1, 5, 4), (1, 2, 5), (2, 3, 4, 5), (3, 0, 4)],
    )
    for s in (-1, 1):
        for t in (-1, 1):
            g.rod(
                "Roof.Hips", "roof", (s * a, t * b, z + 0.044), (s * x0, 0, z + rise + 0.043), 0.129, 10
            )
    g.rod(
        "Roof.Ridge",
        "roof",
        (-x0 - 0.1, 0, z + rise + 0.061),
        (x0 + 0.1, 0, z + rise + 0.061),
        0.156,
        12,
    )
    for s in (-1, 1):
        for long_side, extent in ((True, a), (False, b)):
            count = round(extent * 2 / 0.186)
            for j in range(count):
                x = extent * (2 * (j + 0.5) / count - 1)
                length = min(extent - abs(x), b)
                top = z + rise * length / b
                p = (x, s * (b + 0.057), z) if long_side else (s * (a + 0.057), x, z)
                q = (x, s * (b - length), top) if long_side else (s * (a - length), x, top)
                g.rod("Roof.Roll_tiles", "roof" if j % 9 else "roof_light", p, q, 0.048, 6)


def bed(g):
    g.box("Planter.Base", "brick_dark", (0, -6.184, 0.255), (14.40, 1.12, 0.51))
    g.box("Planter.Border", "brick", (0, -6.185, 0.57), (14.46, 1.16, 0.134))
    g.box("Planter.Top", "granite", (0, -6.193, 0.664), (14.53, 1.19, 0.061))
    g.box("Planter.Soil", "earth", (0, -6.19, 0.708), (14.18, 0.845, 0.034))
    # Folded spear leaves in two low rows at the foot of the centre windows.
    rng = random.Random(12037)
    for j in range(120):
        x = -6.93 + (j // 2) * 0.235 + rng.uniform(-0.044, 0.044)
        y = -6.38 + j % 2 * 0.36 + rng.uniform(-0.085, 0.085)
        h = rng.uniform(0.215, 0.403)
        for k in range(8):
            u = rng.uniform(0, 0.47) + k * math.pi / 4
            c, s = math.cos(u), math.sin(u)
            r = rng.uniform(0.132, 0.323)
            t = h * rng.uniform(0.46, 1.13)
            w = rng.uniform(0.041, 0.072)
            v = (x + 0.55 * r * c, y + 0.55 * r * s, 0.73 + t * 0.78)
            g.mesh(
                "Planter.Leaves",
                "leaf_light" if rng.random() < 0.26 else "leaf",
                [
                    (x, y, 0.716),
                    (v[0] - w * s, v[1] + w * c, v[2]),
                    (x + r * c, y + r * s, 0.73 + t),
                    (v[0] + w * s, v[1] - w * c, v[2]),
                    (v[0], v[1], v[2] + 0.042),
                ],
                [(0, 4, 1), (1, 4, 2), (2, 4, 3), (3, 4, 0), (0, 1, 2), (2, 3, 0)],
            )
        if j % 3 == 1:
            g.rod("Planter.Stems", "leaf", (x, y, 0.72), (x, y, 0.81 + h), 0.008, 4)
            g.rod("Planter.Blooms", "flower", (x, y, 0.79 + h), (x, y, 0.86 + h), 0.049, 6)


def build(g):
    for name, rgb, rough, metal in [
        ("sash", "#8c9e8b", 0.41, 0.24),
        ("grille", "#a3aa99", 0.39, 0.34),
        ("lobby", "#525045", 0.84, 0),
        ("pipe", "#747567", 0.59, 0.18),
        ("porcelain", "#e2d6bc", 0.64, 0),
        ("enamel", "#205494", 0.44, 0.19),
        ("fascia", "#b2a081", 0.77, 0),
    ]:
        g.material("12." + name, rgb, rough, metal)
    front = Wall(g, "South", 0, D / 2, W)
    rear = Wall(g, "North", math.pi, D / 2, W)
    east = Wall(g, "East", math.pi / 2, W / 2, D - 2 * T)
    west = Wall(g, "West", -math.pi / 2, W / 2, D - 2 * T)
    middle = [(x, 2.80, "wide") for x in (-3.95, 0, 3.95)]
    front.wall([(-ENTRY, ENTRY_W, "entrance")] + middle + [(ENTRY, ENTRY_W, "entrance")], True)
    rear.wall([(-ENTRY, 1.66, "stair")] + middle + [(ENTRY, 1.66, "stair")])
    for side in (east, west):
        side.wall([(-3.1, 1.64, "small"), (0, 1.64, "small"), (3.1, 1.64, "small")])
    for floor in FLOORS:
        g.box("Interior.Floors", "plaster", (0, 0, floor + 0.43), (W - 2 * T, D - 2 * T, 0.185))
    for u in (-6.525, 6.525):
        g.box("Interior.Partitions", "plaster", (u, 0, EAVE / 2), (0.2, D - 2 * T, EAVE))
    for f in (front, rear):
        for s in (-1, 1):
            f.drain(6.55 * s)
            f.canopy(ENTRY * s, 2.30, HEAD + 0.32)
            f.canopy(ENTRY * s, 2.30, HEAD + FLOORS[1] + 0.32)
        f.canopy(0, 12.29, HEAD + FLOORS[1] + 0.32)
    for sign in (-1, 1):
        u = sign * ENTRY
        front.box("Lamps", "black", u, 0.178, 3.75, 0.21, 0.34, 0.081)
        front.box("Lamps", "ivory", u, 0.22, 3.697, 0.179, 0.242, 0.041)
    roof(g)
    bed(g)

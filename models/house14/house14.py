# SPDX-License-Identifier: GPL-3.0-only
"""LS-012 · 四层主楼与东段外露下层，东西入口、双端高窗和混凝土遮阳板。

坐标约定（米）  +X 东，+Y 北，原点为 383469182 矩形中心，旋转留给总装。
西门槛 (-18.89,-1.18,0)，最外级 x=-21.57，y=-4.34..0.78，外地面 -0.30。
东门槛 (17.46,-1.27,-3.32)，最外级 x=20.28，y=-3.11..0.41，外地面 -3.62。
西北、西南按 -0.30，东北、东南按 -3.62 预留外地面。南面四扇低窗在东段。
楼底延至 -4.14，埋地部分为与展示地形配合的封底。仅建外景。

可选 build(g, flat=True) 适配近水平的宿主地面，不代表实拍的地形。
此时东西门 XY、楼身位置及朝向保持不变，门槛均为 0，两侧接平台均为 -0.30。
楼底缩至 -1.34，移除低层开窗和层间线，东面首层中窗改为入门洞。

依据：广州市天河区传统风貌建筑保护图则 TH-02-0041，印刷第 89、90 页
（2021 地形图与 2024 年四面实拍），2009-07-10 Panoramio 25454331 近照。
以底图长宽约束墙线，端部退台按图则归一。层高、外挑深度、窗格、管线、
屋面细节和设备位置为比例估计。除实照中的楼号 14 外不重写无法辨识的铭文。
"""

from math import cos, sin, tau

WEST, EAST, HALF = -18.89, 18.89, 6.2075
START, END = -14.92, 17.46
LOW, TOP = -4.14, 14.32
FLAT_LOW = -1.34
LEVELS = (0.0, 3.58, 7.16, 10.74)
BAY = 3.28
BAYS = tuple(START + (j + 0.5) * BAY for j in range(9))


def palette(g):
    for key, shade, roughness, metal in (
        ("brick14", "#ab4d3b", 0.78, 0),
        ("brick14_pier", "#a44a37", 0.74, 0),
        ("brick14_recess", "#913c2b", 0.80, 0),
        ("plaster", "#dbd7cb", 0.74, 0),
        ("granite", "#b6afa2", 0.71, 0),
        ("concrete14", "#c7bca9", 0.75, 0),
        ("sill14", "#b6a995", 0.69, 0),
        ("drip14", "#776e61", 0.71, 0),
        ("stair", "#bd8175", 0.44, 0.035),
        ("rose14", "#995c50", 0.49, 0.06),
        ("soffit14", "#eee7d7", 0.75, 0),
        ("glass14", "#33454a", 0.16, 0.43),
        ("glass14_moss", "#35443f", 0.14, 0.45),
        ("glass14_sky", "#58646a", 0.19, 0.38),
        ("glass14_closed", "#606762", 0.27, 0.21),
        ("glass14_entry", "#243232", 0.11, 0.52),
        ("glass14_low", "#293c4b", 0.22, 0.35),
        ("lining14", "#162322", 0.95, 0),
        ("alu14", "#b5b7b1", 0.35, 0.58),
        ("bar14", "#686960", 0.42, 0.65),
        ("joint14", "#3a3932", 0.69, 0.22),
        ("chrome14", "#c7c8c0", 0.25, 0.86),
        ("vent14", "#d6d2bf", 0.64, 0),
        ("panel14", "#d8d6c8", 0.52, 0.17),
        ("blue14", "#22579c", 0.41, 0.17),
        ("ink14", "#fffcf0", 0.52, 0),
        ("roof14", "#93887c", 0.90, 0.01),
        ("roof14_joint", "#70695e", 0.86, 0),
    ):
        g.material(key, shade, roughness, metal)


class Face:
    """Facade coordinates u, elevation z and outward distance d. Recesses are cut."""

    def __init__(self, g, side, plane, label):
        self.g = g
        self.side = side
        self.axis = 0 if side in ("W", "E") else 1
        self.sign = 1 if side in ("N", "E") else -1
        self.plane = plane
        self.label = label + "."

    def p(self, u, z, d=0):
        v = self.plane + d * self.sign
        return (v, u, z) if self.axis == 0 else (u, v, z)

    def box(self, name, mat, u, z, d, width, height, depth):
        dims = (depth, width, height) if self.axis == 0 else (width, depth, height)
        self.g.box(self.label + name, mat, self.p(u, z, d), dims)

    def span(self, mat, a, b, z0, z1):
        if b - a > 0.001 and z1 - z0 > 0.001:
            self.box("Masonry", mat, (a + b) / 2, (z0 + z1) / 2, -0.20, b - a, z1 - z0, 0.40)

    def wall(self, a, b, z0, z1, holes, mat="brick14"):
        # Subdivide at every opening edge. A physical reveal surrounds each sash.
        breaks = {z0, z1}
        for u, lo, w, h in holes:
            assert a - 0.0001 <= u - w / 2 < u + w / 2 <= b + 0.0001, (self.label, a, b, u, w)
            assert z0 - 0.0001 <= lo < lo + h <= z1 + 0.0001, (self.label, lo, h, z0, z1)
            breaks.update((lo, lo + h))
        ordered = sorted(breaks)
        for lo, hi in zip(ordered, ordered[1:]):
            left = a
            for u, z, w, h in sorted(holes):
                if z < (lo + hi) / 2 < z + h:
                    self.span(mat, left, u - w / 2, lo, hi)
                    left = u + w / 2
            self.span(mat, left, b, lo, hi)

    def bar(self, name, mat, p, q, width, depth):
        self.g.beam(self.label + name, mat, self.p(*p), self.p(*q), width, depth)

    def rod(self, name, mat, p, q, r, sides=8):
        self.g.rod(self.label + name, mat, self.p(*p), self.p(*q), r, sides)

    def glass(self, hole, seed, panes=4, transom=True, bars=False, low=False):
        u, z, w, h = hole
        cx, cz = u - w / 2, z + h / 2
        self.box("Shadow", "lining14", u, cz, -0.236, w + 0.018, h + 0.018, 0.052)
        self.box("Reveal", "joint14", u, cz, -0.169, w, h, 0.048)
        split = h * 0.752
        sections = [(0, split, panes), (split, h, max(2, panes // 2))] if transom else [(0, h, panes)]
        for i, (bottom, top, count) in enumerate(sections):
            height = top - bottom
            for j in range(count):
                x = cx + (j + 0.5) * w / count
                material = (
                    "glass14",
                    "glass14_moss",
                    "glass14",
                    "glass14_sky",
                    "glass14_closed",
                    "glass14_moss",
                )[(seed * 5 + j // 2 + i * 3) % 6]
                self.box(
                    "Leaf",
                    "glass14_low" if low else material,
                    x,
                    z + (bottom + top) / 2,
                    -0.129,
                    w / count - 0.046,
                    height - 0.046,
                    0.036,
                )
            for j in range(count + 1):
                self.box(
                    "Mullion",
                    "alu14",
                    cx + j * w / count,
                    z + (bottom + top) / 2,
                    -0.091,
                    0.064 if j in (0, count) else 0.041,
                    height,
                    0.078,
                )
        for row in [0.021, split, h - 0.021] if transom else [0.021, h - 0.021]:
            self.box("Transom", "alu14", u, z + row, -0.086, w + 0.026, 0.053, 0.083)
        self.box("Sill", "sill14", u, z - 0.048, 0.022, w + 0.28, 0.096, 0.364)
        self.box("SillDrip", "drip14", u, z - 0.090, 0.158, w + 0.24, 0.026, 0.044)
        if bars:
            n = round(w / 0.122)
            for j in range(n + 1):
                x = cx + w * j / n
                self.box("Grille", "bar14", x, cz, 0.037, 0.016, h - 0.012, 0.018)
            for v in (0.043, h * 0.35, h * 0.69, h - 0.035):
                self.box("Grille", "bar14", u, z + v, 0.039, w + 0.024, 0.026, 0.027)
            if h > 1.6:
                for x in (u - w * 0.25, u + w * 0.25):
                    for t in range(12):

                        def ring(i):
                            return (
                                x + 0.055 * cos(tau * i / 12),
                                z + h * 0.35 + 0.055 * sin(tau * i / 12),
                                0.059,
                            )

                        self.rod("Grille", "alu14", ring(t), ring(t + 1), 0.009, 6)

    def vent(self, u, z, width=0.51):
        # Double chevron lattice as seen in TH-02-0041 detail (5).
        r = width / 2
        self.box("Reveal", "lining14", u, z, -0.243, width, width, 0.036)
        for k in range(4):
            co, si = cos(k * tau / 4), sin(k * tau / 4)

            def corner(a, b):
                return u + r * (a * co - b * si), z + r * (a * si + b * co), -0.071

            for sign in (-1, 1):
                self.bar("Fret", "vent14", corner(0, 0.075), corner(sign * 0.928, 1.003), 0.102, 0.041)
                self.bar("Fret", "vent14", corner(0, 1.004), corner(sign * 0.469, 0.54), 0.102, 0.037)

    def band(self, a, b, z, reach=0.52):
        self.box("BriseSoleil", "concrete14", (a + b) / 2, z, reach / 2 - 0.035, b - a, 0.134, reach + 0.09)
        self.box("Nosing", "sill14", (a + b) / 2, z - 0.019, reach + 0.012, b - a + 0.018, 0.129, 0.05)
        self.box("Groove", "drip14", (a + b) / 2, z - 0.075, reach - 0.04, b - a - 0.012, 0.023, 0.026)

    def number(self, u, z):
        # Blue house number, as visible on the west and east elevations.
        self.box("Number", "blue14", u, z, 0.024, 0.388, 0.342, 0.047)
        for a, b, x, y in (
            (-0.128, 0.063, -0.078, 0.112),
            (-0.078, 0.112, -0.078, -0.116),
            (0.092, 0.112, 0.092, -0.116),
            (0.092, 0.112, -0.008, -0.036),
            (-0.009, -0.036, 0.137, -0.036),
        ):
            self.bar(
                "Digits",
                "ink14",
                (u + a * self.sign, z + b, 0.053),
                (u + x * self.sign, z + y, 0.053),
                0.018,
                0.022,
            )
        for j in (-1, 1):
            self.rod("Fixings", "chrome14", (u + 0.17 * j, z, 0.047), (u + 0.17 * j, z, 0.055), 0.008)


def aircon(f, x, z, flip):
    """Exterior condenser with open rack, coil grille and service pipe."""
    n = 16
    f.box("AC.Body", "panel14", x, z, 0.249, 0.84, 0.538, 0.347)
    f.box("AC.Cap", "alu14", x, z + 0.272, 0.25, 0.854, 0.042, 0.355)
    for j in (-1, 1):
        p = x + j * 0.317
        f.box("AC.Rack", "bar14", p, z - 0.31, 0.215, 0.034, 0.038, 0.47)
        f.bar("AC.Gusset", "bar14", (p, z - 0.56, 0.008), (p, z - 0.31, 0.392), 0.027, 0.028)
    mid = x - 0.119 * flip
    f.rod("AC.Fan", "joint14", (mid, z, 0.418), (mid, z, 0.434), 0.216, 32)
    f.rod("AC.Fan", "alu14", (mid, z, 0.43), (mid, z, 0.446), 0.056, 20)
    for i in range(-6, 7):
        r = i * 0.0315
        t = (0.216**2 - r**2) ** 0.5
        f.rod("AC.Grid", "alu14", (mid + r, z - t, 0.441), (mid + r, z + t, 0.441), 0.005, 5)
    for r in (0.091, 0.156, 0.211):

        def pt(j):
            return mid + r * cos(j * tau / n), z + r * sin(j * tau / n), 0.442

        for j in range(n):
            f.rod("AC.Grid", "alu14", pt(j), pt(j + 1), 0.005, 5)
    p = x + flip * 0.47
    for i in range(5):
        f.box("AC.Louvres", "bar14", x + 0.247 * flip, z + 0.126 - 0.036 * i, 0.425, 0.172, 0.012, 0.009)
    for a, b in zip([(p, z + 0.26, 0.066), (p, z, 0.16)], [(p, z, 0.16), (x + flip * 0.40, z, 0.215)]):
        f.rod("AC.Line", "panel14", a, b, 0.02)
    f.rod("AC.Line", "panel14", (p, z + 0.26, 0.066), (p, z + 0.93, 0.083), 0.02)


def pipe(f, x, bottom, top):
    f.rod("Drain", "alu14", (x, bottom, 0.188), (x, top, 0.188), 0.055, 12)
    f.rod("Drain", "alu14", (x, top, 0.188), (x, top + 0.105, 0.035), 0.055, 12)
    for j in range(int((top - bottom) / 1.68) + 1):
        z = bottom + 0.18 + j * 1.68
        if z < top:
            f.rod("Collar", "bar14", (x, z, 0.188), (x, z + 0.044, 0.188), 0.064, 12)
            f.box("Collar", "bar14", x, z + 0.022, 0.079, 0.043, 0.029, 0.169)


def elevations(g, base=LOW, flat=False):
    for north in (False, True):
        f = Face(g, "N" if north else "S", HALF if north else -HALF, "North" if north else "South")
        stop = EAST if north else END
        basement = [] if north or flat else [(x, -2.885, 2.18, 2.10) for x in BAYS[5:]]
        f.wall(START, stop, base, 0.678, basement, "plaster")
        for i, rect in enumerate(basement):
            f.glass(rect, i, 3, True, True, True)
        for j in range(10):
            x = START + BAY * j
            f.box("Pilaster", "brick14_pier", x, (TOP + 0.68) / 2, 0.062, 0.32, TOP - 0.68, 0.179)
            f.box("Plinth", "granite", x, (0.68 + base) / 2, 0.062, 0.335, 0.68 - base, 0.182)
        f.box("Dado", "granite", (stop + START) / 2, 0.594, 0.038, stop - START, 0.157, 0.17)
        if not flat:
            f.band(START - 0.05, stop + 0.035, -0.245, 0.303 if north else 0.58)
        for level, floor in enumerate(LEVELS):
            holes = []
            for j, x in enumerate(BAYS):
                win = (x, floor + 0.751, 2.15 if north else 2.258, 2.382)
                f.glass(win, 7 * j + level, 4, True, level == 0)
                holes.append(win)
            last = ((16.811 if north else 16.03), floor + 1.607, 2.84 if north else 1.83, 1.11)
            if north:
                holes.append(last)
                f.glass(last, level + 4, 4, False, level == 0)
            else:
                for row in (-1, 1):
                    for col in (-1, 1):
                        u = 16.104 + col * 0.355
                        z = floor + 1.763 + row * 0.35
                        holes.append((u, z - 0.254, 0.508, 0.508))
                        f.vent(u, z, 0.508)
            f.wall(START, stop, max(floor, 0.678), floor + 3.58, holes)
            f.band(START - 0.212, 14.795, floor + 3.242, 0.458 if north else 0.739)
            if north:
                f.band(15.18, 18.494, floor + 2.807, 0.225)
            else:
                for j in range(10):
                    f.box("SlabSupport", "sill14", START + j * BAY, floor + 3.104, 0.25, 0.115, 0.152, 0.44)
        for j in (1, 5, 8):
            x = START + BAY * j - 0.255
            bottom = -3.457 if not flat and not north and j > 4 else -0.124
            pipe(f, x, bottom, 14.069)
        appliances = (
            ((4, 1), (5, 1), (1, 3), (7, 2))
            if north
            else (
                (0, 0),
                (1, 0),
                (3, 0),
                (4, 0),
                (5, 0),
                (6, 0),
                (8, 0),
                (1, 1),
                (3, 1),
                (6, 1),
                (7, 1),
                (3, 2),
                (7, 2),
            )
        )
        for i, (bay, level) in enumerate(appliances):
            x = BAYS[bay] - 0.61 if i % 2 else BAYS[bay] + 0.593
            aircon(f, x, LEVELS[level] + 0.235, 1 if i % 3 else -1)


def screen(f, u, depth, z, height):
    """Staggered trapezoid lattice on the side of each porch."""
    w = depth / 5.5
    v = height / 12
    f.box("ScreenBase", "stair", u, z + 0.059, depth * 0.5, 0.172, 0.118, depth)
    for j in range(12):
        t = z + 0.104 + j * v
        for i in range(6):
            dx = (0.5 if j % 2 else 0.0) + i
            path = ((dx, 0), (dx + 0.166, 0.974), (dx + 0.834, 0.974), (dx + 1, 0))
            for (a, b), (c, d) in zip(path, path[1:]):
                if a > 5.48:
                    continue
                # Last partial cell terminates on the adjacent column.
                if c > 5.5:
                    d = b + (d - b) * (5.5 - a) / (c - a)
                    c = 5.5
                f.bar("PorchScreen", "vent14", (u, t + b * v, a * w), (u, t + d * v, c * w), 0.127, 0.033)


def entrance(f, center, door, z, width, depth):
    """Stepped red terrazzo platform, canopy, round columns and steel doors."""
    f.box("Step", "stair", center, z - 0.73, (depth + 0.352) / 2, width + 0.28, 1.146, depth + 0.352)
    f.box("Landing", "stair", center, z - 0.092, depth / 2, width, 0.184, depth)
    for i in range(2):
        f.box(
            "StepEdge",
            "rose14",
            center,
            z - 0.034 - i * 0.157,
            depth + 0.352 * i,
            width + 0.28 * i,
            0.051,
            0.019,
        )
    h = 2.963 if f.side == "W" else 2.874
    f.box("PorchRoof", "soffit14", center, z + h + 0.148, depth * 0.492, width + 0.122, 0.228, depth + 0.174)
    f.box("PorchCap", "granite", center, z + h + 0.273, depth * 0.492, width + 0.148, 0.064, depth + 0.218)
    f.box("Fascia", "rose14", center, z + h - 0.035, depth - 0.085, width - 0.14, 0.226, 0.242)
    for s in (-1, 1):
        x = center + s * (width / 2 - 0.192)
        f.box("Fascia", "rose14", x, z + h - 0.037, depth / 2 - 0.046, 0.229, 0.219, depth - 0.126)
        for bottom, top, radius in (
            (0, h + 0.04, 0.149),
            (0.008, 0.054, 0.156),
            (h - 0.168, h - 0.085, 0.157),
        ):
            f.rod("Terrazzo", "stair", (x, z + bottom, depth - 0.14), (x, z + top, depth - 0.14), radius, 36)
        f.rod(
            "Light",
            "vent14",
            (center + s * 0.73, z + h + 0.03, 0.85),
            (center + s * 0.73, z + h + 0.013, 0.85),
            0.093,
            16,
        )
    # On both approaches the decorative breeze-block screen is on the left.
    screen(f, center + (0.5 * width - 0.192) * (-f.sign), depth - 0.20, z, h - 0.248)
    f.box("DoorCode", "blue14", center, z + h - 0.023, depth + 0.038, 0.423, 0.134, 0.016)
    w, high = 2.17, 2.521
    f.box("Lobby", "lining14", door, z + high / 2, -0.375, w + 0.036, high, 0.029)
    f.box("DoorGlass", "glass14_entry", door, z + high / 2, -0.187, w, high, 0.027)
    for off in (-1.079, -0.769, 0, 0.769, 1.079):
        f.box("DoorJamb", "alu14", door + off, z + high / 2, -0.144, 0.062, high, 0.099)
    for off in (0.064, 2.015, 2.485):
        f.box("DoorHead", "alu14", door, z + off, -0.136, w + 0.061, 0.073, 0.112)
    for sign in (-1, 1):
        for off in (0.77, 1.265):
            f.rod(
                "Handle",
                "chrome14",
                (door + sign * 0.101, z + off, -0.155),
                (door + sign * 0.101, z + off, -0.031),
                0.014,
                10,
            )
        f.rod(
            "Handle",
            "chrome14",
            (door + sign * 0.101, z + 0.719, -0.031),
            (door + sign * 0.101, z + 1.321, -0.031),
            0.018,
            12,
        )
    f.box("Threshold", "stair", door, z - 0.018, -0.139, w + 0.05, 0.036, 0.314)
    f.box("Access", "bar14", door - 1.275, z + 1.198, 0.043, 0.104, 0.17, 0.088)


def western(g, base=LOW):
    wall = Face(g, "W", WEST, "West")
    high = 15.764
    # Deep, tall return of the west stair. Four paired grille groups next to
    # three full-height windows; the bottom pair crosses the pale plinth band.
    vents = []
    for level in range(4):
        for j in (-1, 1):
            for i in (-1, 1):
                u = 3.571 + i * 0.355
                z = 0.696 + level * 3.58 + j * 0.358
                vents.append((u, z - 0.256, 0.512, 0.512))
                wall.vent(u, z, 0.512)
    stair = [(-1.14, floor + 0.339, 2.016, 2.393) for floor in LEVELS[1:]]
    for i, rect in enumerate(stair):
        wall.glass(rect, i, 3, True, i == 0)
        wall.band(-2.327, 0.079, rect[1] + 2.47, 0.335)
    door = (-1.18, 0, 2.17, 2.521)
    wall.wall(
        -2.47, 4.56, base, 0.69, [v for v in vents if v[1] < 0.69] + [(-1.18, 0, 2.17, 0.69)], "plaster"
    )
    wall.wall(
        -2.47, 4.56, 0.69, high, [v for v in vents if v[1] > 0.69] + stair + [(-1.18, 0.69, 2.17, 1.831)]
    )
    wall.number(2.373, 4.334)
    wall.box("Plaque", "bar14", 2.39, 1.367, 0.025, 0.414, 0.285, 0.05)
    entrance(wall, -1.78, door[0], 0, 4.84, 2.328)
    up = Face(g, "N", 4.96, "StairNorth")
    lights = [(-16.885, z, 3.158, 0.914) for z in (0.701, 4.181, 7.556, 10.917, 14.005)]
    up.wall(WEST, START, base, 0.678, [], "plaster")
    up.wall(WEST, START, 0.678, high, lights)
    for i, rect in enumerate(lights):
        up.glass(rect, i, 6, False, i == 0)
    for x in (-17.462, -16.354):
        up.box("Fins", "concrete14", x, (base + high) / 2, 0.079, 0.184, high - base, 0.209)
    up.band(WEST - 0.10, START + 0.03, high - 0.093, 0.306)
    pipe(up, WEST + 0.084, -0.112, high - 0.293)
    end = Face(g, "S", -2.87, "StairSouth")
    end.wall(WEST, START, base, 0.682, [], "plaster")
    end.wall(WEST, START, 0.682, high, [])
    for a, b in ((-HALF, -2.87), (4.96, HALF)):
        ret = Face(g, "W", START, "ReturnWest")
        ret.wall(max(-HALF + 0.4, a), min(HALF - 0.4, b), base, 0.68, [], "plaster")
        ret.wall(max(-HALF + 0.4, a), min(HALF - 0.4, b), 0.68, TOP, [])
    ret = Face(g, "E", START, "StairAttic")
    ret.wall(-2.47, 4.56, TOP, high, [])


def eastern(g, base=LOW, flat=False):
    f = Face(g, "E", END, "East")
    entry = (-1.27, 0.0 if flat else -3.32, 2.17, 2.521)
    low = [(-4.94, -1.936, 1.52, 0.759), (-3.517, -2.076, 0.685, 1.016)]
    # In the level-ground variant, split one door opening across the
    # plaster/brick joint so neither material obstructs the threshold.
    windows = []
    if flat:
        u, z, w, h = entry
        f.wall(-HALF + 0.4, 0.116, base, 0.606, [(u, z, w, 0.606)], "plaster")
        windows.append((u, 0.606, w, h - 0.606))
    else:
        f.wall(-HALF + 0.4, 0.116, base, 0.606, low + [entry], "plaster")
        for rect in low:
            f.glass(rect, 3, 2, False, True)
    for i, z in enumerate(LEVELS):
        a = (-4.135, z + 1.669, 1.738, 0.923)
        b = (-1.15, z + 0.722, 1.758, 2.357)
        windows.append(a)
        f.glass(a, i, 2, False)
        if flat and i == 0:
            # The canopy replaces the stair window's short shading slab.
            continue
        windows.append(b)
        f.glass(b, i + 2, 2, True, i == 0)
        f.band(-2.17, -0.13, z + 3.154, 0.368)
    f.wall(-HALF + 0.4, 0.116, 0.606, TOP, windows)
    if not flat:
        f.band(-HALF, 0.115, -0.235, 0.369)
    entrance(f, -1.35, entry[0], entry[1], 3.24, 2.468)
    f.box("Plaque", "bar14", -3.496, 1.281 if flat else -1.733, 0.029, 0.433, 0.503, 0.045)
    # Grey storey with one tall light and paired small ventilation slots.
    end = Face(g, "E", EAST, "EastReturn")
    lower = [(1.826, -2.653, 0.872, 1.718), (3.198, -1.666, 0.804, 0.634), (4.38, -1.666, 0.804, 0.634)]
    if flat:
        lower = []
    end.wall(0.516, HALF - 0.4, base, 0.606, lower, "plaster")
    for i, rect in enumerate(lower):
        end.glass(rect, i, 2, False, True)
    if not flat:
        end.band(0.115, HALF, -0.235, 0.347)
    lights = [(3.213, z + 1.081, 3.709, 1.426) for z in LEVELS]
    end.wall(0.516, HALF - 0.4, 0.606, 15.025, lights)
    for i, rect in enumerate(lights):
        x, z, w, h = rect
        # Three paired narrow sashes separated by red brick piers.
        end.glass(rect, i + 2, 6, False)
        for x in (2.595, 3.831):
            end.box("BrickMullion", "brick14_pier", x, z + h / 2, -0.04, 0.183, h, 0.252)
        end.band(1.174, 5.263, z + h + 0.086, 0.236)
    end.number(3.10, 2.971)
    end.box("Plaque", "bar14", 0.774, 1.662, 0.034, 0.507, 0.363, 0.058)
    ret = Face(g, "S", 0.116, "Setback")
    ret.wall(END, EAST, base, 0.618, [], "plaster")
    ret.wall(END, EAST, 0.618, 15.025, [])
    # Close the clerestory above the long facade.
    Face(g, "N", HALF, "Attic").wall(14.60, EAST, TOP, 15.025, [])
    Face(g, "W", 14.6, "Attic").wall(0.516, HALF - 0.4, TOP, 15.025, [])
    Face(g, "S", 0.116, "Attic").wall(14.6, END, TOP, 15.025, [])


def roof(g, base=LOW):
    # The 2024 aerial shows an almost level roof. Use subtle waterproofing
    # strips rather than a pitched tile roof. The stair caps rise separately.
    def slab(label, x0, x1, y0, y1, z, over=0.294):
        x, y = (x0 + x1) / 2, (y0 + y1) / 2
        w, d = x1 - x0, y1 - y0
        for mat, dz, thick, ext in (
            ("concrete14", -0.094, 0.208, over),
            ("drip14", 0.025, 0.041, over + 0.022),
            ("granite", 0.086, 0.091, over + 0.047),
            ("roof14", 0.142, 0.023, 0.055),
        ):
            g.box(label, mat, (x, y, z + dz), (w + 2 * ext, d + 2 * ext, thick))
        for i in range(1, round(w)):
            g.box(label + "Seam", "roof14_joint", (x0 + w * i / round(w), y, z + 0.155), (0.017, d, 0.014))
        for sign in (-1, 1):
            g.box(
                label + "Coping",
                "sill14",
                (x, y + sign * (d / 2 + 0.079), z + 0.184),
                (w + 0.27, 0.112, 0.173),
            )
            g.box(
                label + "Coping",
                "sill14",
                (x + sign * (w / 2 + 0.079), y, z + 0.185),
                (0.115, d + 0.079, 0.17),
            )

    slab("Roof.Long", START, END, -HALF, HALF, TOP)
    slab("Roof.East", 14.6, EAST, 0.116, HALF, 15.025)
    slab("Roof.West", WEST, START, -2.87, 4.96, 15.764, 0.218)
    for y in (-HALF, HALF):
        for j in range(19):
            x = START + 0.045 + (END - START - 0.09) * j / 18
            g.rod("Roof.Bond", "bar14", (x, y, TOP + 0.128), (x, y, TOP + 0.47), 0.012)
        g.rod("Roof.Bond", "bar14", (START, y, TOP + 0.47), (END, y, TOP + 0.47), 0.012)
    for x0, x1, y0, y1 in ((START, END, -HALF, HALF), (WEST, START, -2.87, 4.96), (END, EAST, 0.116, HALF)):
        g.box(
            "Foundation",
            "granite",
            ((x0 + x1) * 0.5, (y0 + y1) * 0.5, base + 0.074),
            (x1 - x0 - 0.034, y1 - y0 - 0.028, 0.148),
        )


def build(g, flat=False):
    """Use the hillside study by default or adapt both entrances to ground z=-0.30."""
    base = FLAT_LOW if flat else LOW
    palette(g)
    elevations(g, base, flat)
    western(g, base)
    eastern(g, base, flat)
    roof(g, base)

# SPDX-License-Identifier: GPL-3.0-only
"""LS-013 · 十五号楼。复用十四号楼构件库，立面和场地依据手持15独立放样。"""

import itertools
from math import cos, sin, tau

WEST, EAST, HALF = -18.08, 18.08, 6.6125
LOW, TOP = -2.94, 14.32
LEVELS = (0.0, 3.58, 7.16, 10.74)
BAY = 3.23
LEFT = -14.81
RIGHT = LEFT + 9 * BAY
BAYS = [LEFT + BAY * (i + 0.5) for i in range(9)]


def palette(g):
    for key, shade, roughness, metal in (
        ("brick14", "#aa4235", 0.78, 0),
        ("brick14_pier", "#a34034", 0.74, 0),
        ("brick14_recess", "#913c2b", 0.80, 0),
        ("plaster", "#cbc5b9", 0.74, 0),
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
        for lo, hi in itertools.pairwise(ordered):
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

                        def ring(i, x=x):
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

            def corner(a, b, co=co, si=si):
                return u + r * (a * co - b * si), z + r * (a * si + b * co), -0.071

            for sign in (-1, 1):
                self.bar("Fret", "vent14", corner(0, 0.075), corner(sign * 0.928, 1.003), 0.102, 0.041)
                self.bar("Fret", "vent14", corner(0, 1.004), corner(sign * 0.469, 0.54), 0.102, 0.037)

    def band(self, a, b, z, reach=0.52):
        self.box("BriseSoleil", "concrete14", (a + b) / 2, z, reach / 2 - 0.035, b - a, 0.134, reach + 0.09)
        self.box("Nosing", "sill14", (a + b) / 2, z - 0.019, reach + 0.012, b - a + 0.018, 0.129, 0.05)
        self.box("Groove", "drip14", (a + b) / 2, z - 0.075, reach - 0.04, b - a - 0.012, 0.023, 0.026)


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

        def pt(j, r=r):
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
            for (a, b), (c, d) in itertools.pairwise(path):
                if a > 5.48:
                    continue
                # Last partial cell terminates on the adjacent column.
                if c > 5.5:
                    d = b + (d - b) * (5.5 - a) / (c - a)
                    c = 5.5
                f.bar("PorchScreen", "vent14", (u, t + b * v, a * w), (u, t + d * v, c * w), 0.127, 0.033)


def entrance(f, center, door, z, width, depth):
    """Stepped red terrazzo platform, canopy, round columns and steel doors."""
    # Two intermediate steps bridge the east verge without crossing the shared curb.
    for i in range(1, 3):
        reach = depth + 0.345 * i
        f.box("Step", "stair", center, z - 0.14 * i - 0.405, reach / 2, width + 0.185 * i, 0.81, reach)
    f.box("Landing", "stair", center, z - 0.092, depth / 2, width, 0.184, depth)
    for i in range(3):
        f.box(
            "StepEdge",
            "rose14",
            center,
            z - 0.034 - i * 0.14,
            depth + 0.345 * i,
            width + 0.185 * i,
            0.051,
            0.019,
        )
    h = 2.963 if f.side == "W" else 2.874
    f.box(
        "PorchRoof", "soffit14", center, z + h + 0.148, depth * 0.492, width + 0.122, 0.228, depth + 0.174
    )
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
            f.rod(
                "Terrazzo", "stair", (x, z + bottom, depth - 0.14), (x, z + top, depth - 0.14), radius, 36
            )
        f.rod(
            "Light",
            "vent14",
            (center + s * 0.73, z + h + 0.03, 0.85),
            (center + s * 0.73, z + h + 0.013, 0.85),
            0.093,
            16,
        )
    screen(f, center + (0.5 * width - 0.192) * f.sign, depth - 0.20, z, h - 0.248)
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


def roof(g):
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

    slab("Roof.Long", LEFT, RIGHT, -HALF, HALF, TOP)
    slab("Roof.West", WEST, LEFT, -5.96, 5.96, TOP + 0.36, 0.22)
    slab("Roof.East", RIGHT, EAST, -4.73, 4.98, TOP + 0.52, 0.24)
    for y in (-HALF, HALF):
        for j in range(19):
            x = LEFT + 0.06 + (RIGHT - LEFT - 0.12) * j / 18
            g.rod("Roof.Bond", "bar14", (x, y, TOP + 0.13), (x, y, TOP + 0.46), 0.012)
        g.rod("Roof.Bond", "bar14", (LEFT, y, TOP + 0.46), (RIGHT, y, TOP + 0.46), 0.012)
    for x0, x1, a, b in [(WEST, LEFT, -5.96, 5.96), (RIGHT, EAST, -4.73, 4.98), (LEFT, RIGHT, -HALF, HALF)]:
        g.box("Foundation", "granite", ((x0 + x1) / 2, (a + b) / 2, LOW + 0.07), (x1 - x0, b - a, 0.14))


def plate(f, u, z):
    for r, d, depth, key in [
        (0.31, 0, 0.026, "bar14"),
        (0.296, 0.026, 0.006, "ink14"),
        (0.28, 0.032, 0.009, "blue14"),
    ]:
        f.rod("No15", key, (u, z, d), (u, z, d + depth), r, 64)
    for path in [
        [(-0.174, 0.084), (-0.105, 0.144), (-0.105, -0.153)],
        [
            (0.165, 0.141),
            (0.018, 0.141),
            (0.004, 0.008),
            (0.046, 0.037),
            (0.12, 0.036),
            (0.155, 0.009),
            (0.173, -0.039),
            (0.164, -0.105),
            (0.13, -0.143),
            (0.074, -0.154),
            (0.026, -0.14),
            (-0.002, -0.103),
        ],
    ]:
        for a, b in itertools.pairwise(path):

            def point(x):
                return u + x[0] * f.sign, z + x[1], 0.044

            f.rod("Fifteen", "ink14", point(a), point(b), 0.022, 14)
        for x, y in path:
            f.rod(
                "Fifteen",
                "ink14",
                (u + x * f.sign, z + y, 0.041),
                (u + x * f.sign, z + y, 0.061),
                0.021,
                14,
            )


def grille(f, u, z):
    holes = []
    for i in [-1, 1]:
        for j in [-1, 1]:
            x = u + i * 0.367
            y = z + j * 0.348
            holes.append((x, y - 0.264, 0.528, 0.528))
            f.vent(x, y, 0.528)
    return holes


def end_block(g, west):
    side = "W" if west else "E"
    x = WEST if west else EAST
    x1 = LEFT if west else RIGHT
    a, b = (-5.96, 5.96) if west else (-4.73, 4.98)
    top = TOP + (0.36 if west else 0.52)
    base = 1.27 if west else 0.63
    f = Face(g, side, x, "West" if west else "East")
    win = -0.36 if west else -1.27
    entry = win - 0.60 if west else win
    threshold = -1.74 if west else 0.0
    lintel = threshold + 2.521
    low = [(entry, threshold, 2.17, min(lintel, base) - threshold)]
    high = [] if west else [(entry, base, 2.17, lintel - base)]
    for i, z in enumerate(LEVELS):
        high += grille(f, 3.94 if west else 3.64, z + (3.01 if west else 2.09))
        if not west and i == 0:
            continue
        rect = (win, z + (3.46 if west else 0.31), 2.39 if west else 2.55, 1.94 if west else 2.56)
        if rect[1] + rect[3] > top - 0.13:
            continue
        f.glass(rect, i, 2 if west else 3, True, False)
        high.append(rect)
        f.band(win - 1.35, win + 1.35, rect[1] + rect[3] + 0.08, 0.164 if west else 0.296)
    if west:
        # The barred half-landing is visible just above the lower canopy.
        low.append((win, 1.05, 2.39, 0.22))
        high.append((win, base, 2.39, 0.81))
        f.glass((win, 1.05, 2.39, 1.03), 6, 3, False, True, True)
        low.append((-4.09, -1.16, 1.34, 1.59))
        f.glass(low[-1], 2, 2, False, True, True)
        plate(f, 2.91, 3.47)
    f.wall(a + 0.4, b - 0.4, LOW, base, low, "plaster")
    f.wall(a + 0.4, b - 0.4, base, top, high)
    for sign in (-1, 1):
        f.box(
            "StairFrame",
            "concrete14",
            win + sign * 1.286,
            (top + 1.01) / 2 if west else (top + 3.04) / 2,
            0.056,
            0.15,
            top - (1.01 if west else 3.04),
            0.15,
        )
    if west:
        # Render horizontal joints across the exposed, staggered cement-block base.
        for i in range(16):
            height = base - 0.178 - i * 0.205
            for aa, bb in [(a + 0.4, -4.91), (-3.29, -3.08), (1.12, b - 0.4)]:
                if bb - aa > 0.10:
                    f.box("Courses", "weather", 0.5 * (aa + bb), height, 0.00055, bb - aa, 0.006, 0.0022)
            for j in range(4):
                xx = 1.56 + j * 1.135 + (i % 2) * 0.486
                f.box("VerticalJoint", "weather", xx, height + 0.098, 0.00053, 0.006, 0.204, 0.0022)
        f.box("AirSlot", "lining14", 3.67, -1.783, 0.018, 0.71, 0.085, 0.042)
        for i in range(7):
            f.box("AirSlotGrid", "bar14", 3.37 + 0.10 * i, -1.783, 0.043, 0.016, 0.084, 0.025)
        for sign in (-1, 1):
            for j in range(12):
                u = entry + sign * (0.049 + j * 0.087)
                f.rod("Security", "bar14", (u, threshold, -0.065), (u, lintel, -0.065), 0.013, 10)
            f.box(
                "BlueKickPlate", "patina", entry + sign * 0.53, threshold + 1.01, -0.042, 1.0, 0.41, 0.028
            )
            for z in (0.04, 0.78, 1.24, 2.09, 2.492):
                f.box("Crossrail", "bar14", entry + sign * 0.54, threshold + z, -0.06, 1.085, 0.038, 0.036)
        f.box("Basement", "lining14", entry, threshold + 1.26, -0.53, 2.37, 2.57, 0.06)
        f.box("Canopy", "concrete14", entry, lintel + 0.11, 0.61, 4.28, 0.155, 1.49)
        for sign in [-1, 1]:
            u = entry + sign * 1.878
            f.box("Porch", "plaster", u, (lintel + LOW) / 2, 0.55, 0.254, lintel - LOW + 0.11, 1.24)
            for i in [-1, 1]:
                for j in [-1, 1]:
                    f.box(
                        "PanelInset",
                        "weather",
                        u + sign * 0.13,
                        -0.14 + j * 0.279,
                        0.55 + i * 0.258,
                        0.022,
                        0.35,
                        0.31,
                    )
                    for v in (-0.146, 0.146):
                        f.box(
                            "Trim",
                            "plaster",
                            u + sign * 0.157,
                            -0.14 + j * 0.279,
                            0.55 + i * 0.258 + v,
                            0.042,
                            0.39,
                            0.024,
                        )
        f.box("Landing", "granite", entry, threshold - 0.31, 0.471, 3.58, 0.62, 1.52)
        f.box("Step", "concrete14", entry, threshold - 0.410, 1.41, 3.77, 0.5, 0.39)
        for j in range(12):
            h = LOW + 0.139 * j
            if h > threshold:
                break
            f.box("InternalStair", "sill14", entry, h, -0.38 - 0.24 * j, 1.98, 0.14, 0.26)
    else:
        entrance(f, -1.17, entry, 0, 5.15, 1.245)
        f.box("WallPlaque", "bar14", 3.46, 1.344, 0.03, 0.694, 0.369, 0.062)
        f.band(-4.43, 4.93, 3.532, 0.108)
        pipe(f, 1.70, -0.46, 3.441)
    for sign, y in [(-1, a), (1, b)]:
        lo, hi = sorted([x, x1])
        s = Face(g, "N" if sign == 1 else "S", y, side + ".Stair")
        mid = (lo + hi) * 0.5
        lights = [(mid, z + 1.57, hi - lo - 0.64, 1.203) for z in LEVELS] if sign == 1 else []
        for i, rect in enumerate(lights):
            s.glass(rect, i, 4, False, i == 0)
        basements = []
        if west and sign == 1:
            # Preserve head height and lift the sill above the R74.4 north grade.
            basements = [(mid, -0.52, 1.69, 0.45)]
            s.glass(basements[0], 1, 3, False, True, True)
        s.wall(lo, hi, LOW, base, basements, "plaster")
        s.wall(lo, hi, base, top, lights)
        for p in [lo + 0.14, hi - 0.14]:
            s.box("Reveal", "sill14", p, (base + top) / 2, 0.023, 0.117, top - base, 0.078)
        ret = Face(g, side, x1, side + ".Return")
        l, r = (-HALF + 0.4, a) if sign == -1 else (b, HALF - 0.4)
        ret.wall(l, r, LOW, 0.62, [], "plaster")
        ret.wall(l, r, 0.62, TOP, [])
    Face(g, "E" if west else "W", x1, "Roof.Return").wall(a + 0.4, b - 0.4, TOP, top, [])


def elevations(g):
    for north in (True, False):
        f = Face(g, "N" if north else "S", HALF if north else -HALF, "North" if north else "South")
        basement = (
            [(x, -0.46 + 0.014 * i, 1.78, 0.599 - 0.014 * i) for i, x in enumerate(BAYS[:5])]
            if north
            else []
        )
        f.wall(LEFT, RIGHT, LOW, 0.648, basement, "plaster")
        for i, r in enumerate(basement):
            f.glass(r, i, 3, False, True, True)
        for i, z in enumerate(LEVELS):
            rects = [(x, z + 0.792, 2.22, 2.319) for x in BAYS]
            f.wall(LEFT, RIGHT, max(z, 0.648), z + 3.58, rects)
            for j, r in enumerate(rects):
                f.glass(r, i + j, 4, True, north or i == 0)
            f.band(LEFT - 0.14, RIGHT + 0.14, z + 3.227, 0.64 if north else 0.47)
        for j in range(10):
            x = LEFT + j * BAY
            f.box("Pier", "brick14_pier", x, (TOP + 0.649) / 2, 0.048, 0.31, TOP - 0.649, 0.157)
            f.box("Base", "granite", x, (LOW + 0.649) / 2, 0.048, 0.32, 0.649 - LOW, 0.162)
            for z in LEVELS:
                f.box("Corbel", "sill14", x, z + 3.073, 0.212, 0.173, 0.167, 0.424)
        f.box("Dado", "granite", (LEFT + RIGHT) / 2, 0.581, 0.069, RIGHT - LEFT, 0.121, 0.194)
        for j in (0, 3, 6, 9):
            pipe(f, LEFT + j * BAY + (0.242 if j < 9 else -0.242), -2.38 + 0.204 * j, 14.09)
        for bay, level in (
            [(i, 0) for i in range(9)]
            + [(0, 1), (2, 1), (4, 1), (6, 1), (8, 1), (1, 2), (2, 2), (3, 2), (6, 2), (5, 3)]
            if north
            else [(2, 0), (3, 0), (7, 1), (6, 2), (1, 3)]
        ):
            x = BAYS[bay] + (-0.49 if (level + bay) % 2 else 0.55)
            aircon(f, x, LEVELS[level] + 0.313, 1 if bay % 3 else -1)
        if north:
            # Bundled exposed services following the drip edge.
            for i in range(3):
                for j in range(9):
                    for k in range(7):

                        def loc(t, i=i, j=j):
                            return (
                                LEFT + (j + t) * BAY,
                                3.43 + i * 0.049 - (0.07 + 0.008 * j) * sin(t * tau / 2),
                                0.29 + 0.058 * i,
                            )

                        f.rod("Service", "joint14", loc(k / 7), loc((k + 1) / 7), 0.014, 8)
            for j in range(1, 9):
                f.box("Cable hook", "bar14", LEFT + j * BAY, 3.407, 0.219, 0.036, 0.232, 0.426)


def build(g):
    palette(g)
    g.material("weather", "#958e82", 0.91)
    g.material("patina", "#48616b", 0.64, 0.13)
    end_block(g, True)
    end_block(g, False)
    elevations(g)
    roof(g)

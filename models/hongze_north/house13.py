# SPDX-License-Identifier: GPL-3.0-only
"""LS-011 校友之家外观。米制局部坐标，正面朝南，临湖梯脚为零。
学校正面照 https://scau.edu.cn/2025/0220/c18772a399727/page.htm
两层、绿瓦庑殿顶、屋脊装饰 https://scauxyh.scau.edu.cn/14987/list.htm
外框参照 OSM way 857432476，© OpenStreetMap contributors, ODbL 1.0。
立面开间按照片比例拟合。台阶级数、背面、侧窗、出檐与层高为估计。
"""

from math import sin, cos, pi
from random import Random


def _tiles(g, name, x0, y0, w, d, base, rise, pitch, radius, small=False):
    """Four sloping tiled surfaces meeting at the hipped ridges."""
    a, b = w / 2, d / 2
    m = 4 if not small else 3

    def P(x, y, z):
        return x0 + x, y0 + y, base + z

    def h(t):
        return rise * (0.60 * t + 0.40 * t * t)

    def ring(t):
        x, y = a - t * b, b * (1 - t)
        return [P(-x, -y, h(t)), P(x, -y, h(t)), P(x, y, h(t)), P(-x, y, h(t))]

    # Roof shell. Last course terminates on one line, with triangular ends.
    vs, fs = [], []
    for j in range(m):
        vs.extend(ring(j / m))
        k = j * 4
        if j < m - 1:
            for i in range(4):
                n = (i + 1) % 4
                fs.append((k + i, k + n, k + n + 4, k + i + 4))
        else:
            vs.extend(ring(1)[:2])
            fs += [
                (k, k + 1, k + 5, k + 4),
                (k + 1, k + 2, k + 5),
                (k + 2, k + 3, k + 4, k + 5),
                (k + 3, k, k + 4),
            ]
    fs.append((3, 2, 1, 0))
    g.mesh(name, "roof", vs, fs)
    # Rolled tiles are shortened individually at the hips. The plate extends
    # past the fascia. Round end tiles face out toward the viewer.
    for axis, half in ((0, a), (1, b)):
        n = int((2 * half) / pitch)
        for side in (-1, 1):
            for k in range(n):
                q = (k + 0.5) * 2 * half / n - half
                limit = min(1.0, (half - abs(q)) / b)

                def tile(t, off=0):
                    x, y = q, side * ((a if axis else b) - b * t + off)
                    return P(y, x, h(t) + radius * 0.12) if axis else P(x, y, h(t) + radius * 0.12)

                path = [tile(0, radius * 0.45)]
                for j in range(1, m + 1):
                    if j / m >= limit - 1e-5:
                        break
                    path.append(tile(j / m))
                path.append(tile(limit))
                mat = "roof_light" if (k * 7 + side) % 10 in (0, 3, 6) else "roof"
                for p, r in zip(path, path[1:]):
                    g.rod(name + "Rolls", mat, p, r, radius, 7)
                g.rod(
                    name + "Ends",
                    "roof_dark",
                    tile(0, radius * 0.45),
                    tile(0, radius * 0.9),
                    radius * 1.13,
                    9,
                )
                g.rod(
                    name + "Ends",
                    "roof_light",
                    tile(0, radius * 0.8),
                    tile(0, radius * 1.03),
                    radius * 0.78,
                    8,
                )
            # Horizontal coursing of the flat tiles.
            rows = 3 if small else 16
            for k in range(1, rows):
                t = k / rows
                s = half - b * t
                f = side * ((a if axis else b) - b * t)
                p, q = (P(f, -s, h(t)), P(f, s, h(t))) if axis else (P(-s, f, h(t)), P(s, f, h(t)))
                g.rod(name + "Courses", "roof_dark", p, q, 0.010 if small else 0.014, 5)
    r = radius * 1.82
    for j in range(4):
        pts = []
        for k in range(m + 1):
            x, y, z = ring(k / m)[j]
            pts.append((x, y, z + r * 0.63))
        for p, q in zip(pts, pts[1:]):
            g.rod(name + "Hips", "roof_light", p, q, r, 10)
        # A restrained ridge silhouette at each hip: base and curved tip.
        sx, sy = (-1 if j in (0, 3) else 1), (-1 if j in (0, 1) else 1)
        p = P(sx * (a - 0.18), sy * (b - 0.18), r * 0.95)
        g.rod(name + "Hips", "roof", p, P(sx * (a + 0.035), sy * (b + 0.035), r * 2.35), r * 0.7, 8)
        if not small:
            # Small abstract finials; no claim to recover the carved figures.
            for delta in (0.38, 0.62, 0.86):
                z = h(delta / b) + r * 1.48
                p = P(sx * (a - delta), sy * (b - delta), z)
                q = P(sx * (a - delta + 0.036), sy * (b - delta + 0.036), z + 0.14)
                g.rod(name + "Hips", "roof_dark", p, q, 0.065, 6)
                g.rod(
                    name + "Hips",
                    "roof_light",
                    q,
                    (q[0] + 0.06 * sx, q[1] + 0.06 * sy, q[2] + 0.02),
                    0.046,
                    6,
                )
    L = a - b
    g.box(name + "Crest", "roof_dark", P(0, 0, rise + r * 0.07), (L * 2 + 0.08, r * 2, r * 2.10))
    g.rod(
        name + "Crest",
        "roof_light",
        P(-L - 0.08, 0, rise + 1.2 * r),
        P(L + 0.08, 0, rise + 1.2 * r),
        r * 0.76,
        10,
    )
    for side in (-1, 1):
        g.box(name + "Crest", "roof", P(side * L, 0, rise + r * 1.49), (r * 1.9, r * 1.65, r * 3.7))
        g.rod(
            name + "Crest",
            "roof_light",
            P(side * (L - 0.15), 0, rise + 1.9 * r),
            P(side * (L + r), 0, rise + 3.15 * r),
            r * 0.91,
            8,
        )
    # White soffit, slim horizontal shading line and outer cornice.
    for shrink, down, height, mat in (
        (0.26, 0.19, 0.22, "plaster"),
        (0.13, 0.092, 0.045, "wood_dark"),
        (0.055, 0.045, 0.09, "ivory"),
    ):
        g.box(name + "Eaves", mat, P(0, 0, -down), (w - shrink, d - shrink, height))


def _facade(g, name, position, heading, length, bottom, top, openings, mat="brick"):
    """A wall with real recesses. heading is the rotation from a south facade."""
    co, si = cos(heading), sin(heading)

    def block(part, material, u, v, z, w, d, h):
        x, y = position
        g.box(name + part, material, (x + co * u - si * v, y + si * u + co * v, z), (w, d, h), heading)

    def wall(a, b, z0, z1):
        if b - a > 0.001 and z1 - z0 > 0.001:
            block("Wall", mat, (a + b) / 2, 0.16, (z0 + z1) / 2, b - a, 0.32, z1 - z0)

    cursor = -length / 2
    for center, w, l, h, kind in openings:
        left, right = center - w / 2, center + w / 2
        assert left >= cursor - 0.0001 and right <= length / 2 + 0.0001
        wall(cursor, left, bottom, top)
        wall(left, right, bottom, l)
        wall(left, right, h, top)
        cursor = right
        if kind == "open":
            continue
        # The glazing and muntins sit behind the wall face.
        high = h - l
        upper = kind == "upper"
        color = "wood_dark" if upper else "metal"
        block("Lights", "glass_dark" if upper else "glass", center, 0.201, (l + h) / 2, w, 0.028, high)
        if l > bottom + 0.12:
            block("Sills", "brick_dark", center, 0.012, l - 0.035, w + 0.105, 0.23, 0.07)
            block("Sills", "granite", center, 0.031, l + 0.004, w + 0.06, 0.242, 0.031)
        if kind == "hall":
            block("Shade", "shadow", center, 0.228, (l + h) / 2, w - 0.02, 0.018, high - 0.01)
        if kind == "hall":
            n = 8
        elif upper:
            n = 2
        else:
            n = max(2, round(w / 0.59))
        frame = 0.055 if not upper else 0.049
        for k in range(n + 1):
            x = left + (w - frame) * k / n + frame / 2
            dw = frame + 0.031 if k in (0, n) else frame if k % 2 == 0 else frame * 0.68
            block("Frames", color, x, 0.147, (h + l) / 2, dw, 0.094, high)
        line = l + high * (0.637 if kind == "hall" else 0.73)
        for z in (l + 0.044, line, h - 0.046):
            block("Frames", color, center, 0.117, z, w, 0.064, 0.078)
        if kind == "hall":
            # Fine subdivision on top lights and lower casement frames.
            for k in range(n):
                x = left + w * (k + 0.5) / n
                block("Frames", color, x, 0.132, (h + line) / 2, 0.021, 0.04, h - line - 0.055)
                for sign in (-1, 1):
                    block(
                        "Frames",
                        color,
                        x + sign * (w / n / 2 - 0.067),
                        0.117,
                        (line + l) / 2,
                        0.022,
                        0.028,
                        line - l - 0.06,
                    )
            block("Frames", color, center, 0.101, line - 0.085, w, 0.042, 0.035)
            for k in range(1, n, 2):
                block("Hardware", "wood_dark", left + w * k / n, 0.075, l + 0.62, 0.016, 0.026, 0.11)
    wall(cursor, length / 2, bottom, top)


def _approach(g):
    # Raised plinth and road-facing flower ledges, with full-length stone curb.
    g.box("Plinth", "stone", (0, -0.405, 0.865), (25.82, 10.32, 1.73))
    g.box("Landing", "granite", (0, -0.4, 1.742), (26.03, 10.55, 0.116))
    g.box("Landing", "stone_dark", (0, -6.025, 0.846), (7.07, 0.932, 1.692))
    g.box("Landing", "stair", (0, -6.0675, 1.741), (7.125, 0.785, 0.118))
    for i in range(12):
        h = (i + 1) * 0.15
        y = -10.3 + (i + 0.5) * 0.32
        g.box("Steps", "granite", (0, y, (h - 0.035) / 2), (6.4, 0.320, h - 0.035))
        g.box("Steps", "stair", (0, y - 0.014, h - 0.019), (6.4, 0.348, 0.038))
        g.box("Nosings", "stone_dark", (0, y - 0.172, h - 0.044), (6.39, 0.019, 0.012))
    for s in (-1, 1):
        x = s * 3.365

        # Solid masonry stringer, trimmed to the road rather than running
        # through its surface. Exterior face is stone below a brick band.
        def stringer(mat, width, low, high):
            side = [(-10.3, low[0]), (-6.46, low[1]), (-6.46, high[1]), (-10.3, high[0])]
            verts = [(x + u, y, z) for u in (-width / 2, width / 2) for y, z in side]
            faces = [(3, 2, 1, 0), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)]
            g.mesh("StairCheeks", mat, verts, faces)

        stringer("stone", 0.315, (0.0, 0.0), (0.036, 1.836))
        stringer("brick_dark", 0.328, (0.036, 1.836), (0.254, 2.054))
        stringer("brick_light", 0.36, (0.254, 2.054), (0.327, 2.127))
        g.box("Footings", "granite", (x, -10.208, 0.191), (0.398, 0.283, 0.382))
        g.box("StairCheeks", "brick", (x, -5.886, 1.925), (0.319, 1.20, 0.26))
        g.box("StairCheeks", "brick_light", (x, -5.902, 2.081), (0.36, 1.22, 0.073))
        w = 8.55
        x = s * 8.235
        g.box("Planters", "brick", (x, -5.029, 1.99), (w, 1.018, 0.38))
        g.box("Planters", "brick_light", (x, -5.044, 2.205), (w + 0.062, 1.058, 0.058))
        g.box("Planters", "earth", (x, -5.042, 2.245), (w - 0.15, 0.89, 0.036))
    _beds(g)


def _beds(g):
    rng = Random(1937)
    for s in (-1, 1):
        for i in range(35):
            x = s * (4.18 + i * 0.236) + rng.uniform(-0.034, 0.034)
            y = -5.04 + rng.uniform(-0.16, 0.15)
            h = rng.uniform(0.14, 0.31)
            for j in range(5):
                a = pi * 2 * j / 5 + rng.random() * 0.3
                ux, uy = cos(a), sin(a)
                z = 2.26 + h * rng.uniform(0.68, 1.23)
                g.mesh(
                    "Foliage",
                    "leaf" if rng.random() < 0.66 else "leaf_light",
                    [
                        (x, y, 2.227),
                        (x + 0.16 * ux - 0.057 * uy, y + 0.16 * uy + 0.057 * ux, z - 0.029),
                        (x + 0.275 * ux, y + 0.275 * uy, z),
                        (x + 0.16 * ux + 0.057 * uy, y + 0.16 * uy - 0.057 * ux, z - 0.029),
                        (x + 0.15 * ux, y + 0.15 * uy, z + 0.019),
                    ],
                    [(0, 4, 1), (1, 4, 2), (2, 4, 3), (3, 4, 0), (0, 1, 2), (2, 3, 0)],
                )
            a = rng.random() * pi * 2
            X, Y = x + 0.09 * cos(a), y + 0.09 * sin(a)
            Z = 2.26 + h + 0.079
            g.rod("Stems", "leaf", (x, y, 2.24), (X, Y, Z), 0.009, 4)
            g.rod("Flowers", "flower", (X, Y, Z - 0.026), (X, Y, Z + 0.025), 0.054, 6)


def _portal(g):
    # Door surround is recessed in the centre bay, behind the two porch pillars.
    g.box("Recess", "brick_dark", (0, -3.38, 3.545), (6.10, 0.26, 3.49))
    for s in (-1, 1):
        g.box("Cheeks", "brick_dark", (s * 2.94, -3.82, 3.54), (0.24, 1.24, 3.48))
        x = s * 3.202
        g.box("Porch", "red", (x, -5.91, 3.47), (0.398, 0.422, 3.34))
        g.box("Porch", "wood_dark", (x, -5.91, 1.903), (0.445, 0.456, 0.20))
        g.box("Porch", "red", (x, -5.91, 5.01), (0.494, 0.491, 0.25))
        g.box("Door", "wood", (s * 1.38, -3.603, 3.45), (0.124, 0.22, 3.30))
        g.box("Door", "wood_dark", (s * 0.836, -3.632, 3.39), (0.116, 0.18, 3.18))
        g.box("Door", "glass", (s * 1.097, -3.57, 3.215), (0.428, 0.045, 2.69))
        for z in (1.94, 2.35, 4.32, 4.51):
            g.box("Door", "wood_dark", (s * 1.101, -3.605, z), (0.438, 0.09, 0.08))
        g.box("Door", "glass_dark", (s * 0.395, -3.592, 3.064), (0.779, 0.06, 2.55))
        for z, h in ((1.961, 0.30), (4.29, 0.112)):
            g.box("Door", "wood_dark", (s * 0.394, -3.646, z), (0.784, 0.068, h))
        g.box("Door", "wood_dark", (s * 0.03, -3.661, 3.07), (0.054, 0.11, 2.52))
        g.rod("Pulls", "gold", (s * 0.118, -3.779, 2.62), (s * 0.118, -3.779, 3.18), 0.018, 8)
        for z in (2.68, 3.12):
            g.rod("Pulls", "gold", (s * 0.118, -3.779, z), (s * 0.118, -3.597, z), 0.015, 7)
        # Brass side panels are blank: no inferred inscription.
        g.box("Brass", "wood_dark", (s * 1.974, -3.558, 3.42), (0.39, 0.109, 2.28))
        g.box("Brass", "gold", (s * 1.974, -3.622, 3.42), (0.34, 0.037, 2.22))
        g.box("Brass", "wood_dark", (s * 1.974, -3.645, 3.42), (0.272, 0.014, 2.153))
    g.box("Door", "wood_dark", (0, -3.634, 4.398), (2.75, 0.20, 0.16))
    g.box("Fanlight", "glass_dark", (0, -3.582, 4.778), (2.65, 0.095, 0.60))
    for k in range(-6, 7):
        g.box("Fanlight", "wood", (k * 0.205, -3.668, 4.777), (0.035, 0.058, 0.61))
    for k in range(4):
        g.box("Fanlight", "wood", (0, -3.67, 4.51 + k * 0.176), (2.66, 0.061, 0.033))
    g.box("Porch", "ivory", (0, -5.328, 5.176), (7.16, 2.40, 0.192))
    g.box("Porch", "wood_dark", (0, -5.434, 5.303), (7.26, 2.27, 0.065))
    for x in (-2.2, 0, 2.2):
        g.rod("PorchLights", "metal", (x, -5.202, 5.049), (x, -5.202, 5.095), 0.145, 12)
        g.rod("PorchLights", "ivory", (x, -5.202, 5.041), (x, -5.202, 5.054), 0.119, 12)
    _tiles(g, "PorchTiles", 0, -5.362, 7.48, 2.695, 5.598, 0.493, 0.163, 0.048, True)


def build(g):
    g.material("hn_number", "#175480", 0.49, 0.19)
    _approach(g)
    # Ground floor. First-floor room enclosure is behind the outer parapet.
    _facade(
        g,
        "South",
        (0, -4.46),
        0,
        24.7,
        1.8,
        5.33,
        [
            (-7.31, 4.88, 2.697, 5.104, "hall"),
            (0, 5.87, 1.80, 5.089, "open"),
            (7.31, 4.88, 2.697, 5.104, "hall"),
        ],
    )
    # Side and rear fenestration below is an estimate, deliberately simplified.
    for sign in (-1, 1):
        _facade(
            g,
            "Sides",
            (sign * 12.35, 0.085),
            sign * pi / 2,
            8.45,
            1.8,
            5.33,
            [(x, 1.83, 2.76, 5.04, "side") for x in (-2.78, 0, 2.78)],
        )
    _facade(
        g,
        "North",
        (0, 4.63),
        pi,
        24.70,
        1.8,
        5.33,
        [(x, 2.62, 2.76, 5.04, "side") for x in (-10.22, -6.28, -2.16, 2.16, 6.28, 10.22)],
    )
    # The roof terrace is visible through the upper-storey recessed bay.
    g.box("Deck", "granite", (0, 0.058, 5.388), (24.55, 8.97, 0.15))
    for sign in (-1, 1):
        y = 0.085 + 4.419 * sign
        g.box("Parapet", "brick", (0, y, 5.86), (24.70, 0.252, 1.06))
        g.box("Coping", "brick_light", (0, y, 6.411), (24.76, 0.312, 0.058))
        g.box("Parapet", "brick", (sign * 12.22, 0.085, 5.86), (0.26, 8.585, 1.06))
        g.box("Coping", "brick_light", (sign * 12.22, 0.085, 6.411), (0.316, 8.54, 0.058))
    # Upper front has a wider dark opening left of centre.
    front = [
        (-8.98, 0.91),
        (-7.47, 1.12),
        (-5.86, 0.91),
        (-1.86, 0.91),
        (0.02, 1.206),
        (1.79, 0.91),
        (3.50, 1.12),
        (5.26, 0.91),
        (7.27, 1.12),
        (8.96, 0.91),
    ]
    apertures = [(x, w, 5.58, 7.954, "upper") for x, w in front]
    apertures.insert(3, (-3.98, 1.894, 5.46, 8.026, "open"))
    _facade(g, "UpperSouth", (0, -3.22), 0, 20.74, 5.46, 8.08, apertures)
    g.box("UpperBay", "brick_dark", (-3.98, -1.554, 6.762), (2.25, 0.236, 2.604))
    g.box("UpperBay", "wood_dark", (-3.93, -1.724, 6.531), (0.97, 0.159, 2.14))
    for s in (-1, 1):
        g.box("UpperBay", "brick", (-3.98 + s * 1.021, -2.235, 6.768), (0.158, 1.537, 2.616))
        _facade(
            g,
            "UpperSides",
            (s * 10.37, 0.178),
            s * pi / 2,
            6.156,
            5.46,
            8.08,
            [(x, 0.943, 5.971, 7.91, "upper") for x in (-1.8, 0, 1.8)],
        )
    _facade(
        g,
        "UpperNorth",
        (0, 3.576),
        pi,
        20.74,
        5.46,
        8.08,
        [(x, 1.31, 5.983, 7.91, "upper") for x in (-8.64, -6.07, -3.71, -1.31, 1.31, 3.71, 6.07, 8.64)],
    )
    g.box("Ceiling", "plaster", (0, 0.142, 8.054), (20.9, 6.96, 0.123))
    _portal(g)
    _tiles(g, "MainTiles", 0, 0.012, 26.60, 10.06, 8.373, 1.816, 0.203, 0.061)
    # Plaque position in local metres. Numerals are added by the scene builder.
    g.box("Number", "ivory", (11.28, -4.479, 4.84), (0.496, 0.043, 0.354))
    g.box("Number", "hn_number", (11.28, -4.506, 4.84), (0.465, 0.013, 0.321))

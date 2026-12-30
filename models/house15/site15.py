# SPDX-License-Identifier: GPL-3.0-only
"""拆分式场地，原点是上层门槛。道路和高差参考 R74.4。
© OpenStreetMap contributors, ODbL 1.0, https://www.openstreetmap.org/copyright
"""

from math import ceil, cos, sin, sqrt, tau
from random import Random


def grade(x, y):
    # East and west kerbs differ by ~1.65m. Slope tapers at intersections.
    x = max(-20, min(x, 20)) + 0.08 * max(0, min(20, x - 20)) + 0.15 * max(-19, min(0, x + 20))
    return -1.167 + 0.0413 * x + 0.027 * max(-18, min(22, y))


def grid(g, name, mat, a, b, c, d, offset, step=0.66):
    # Surface edges use continuous height at the photo-derived terrace break.
    nx = max(1, ceil((b - a) / step))
    ny = max(1, ceil((d - c) / step))
    coords = [(a + (b - a) * i / nx, c + (d - c) * j / ny) for i in range(nx + 1) for j in range(ny + 1)]
    vs = [(x, y, grade(x, y) + offset) for x, y in coords]
    fs = [
        (k, k + ny + 1, k + ny + 2, k + 1) for i in range(nx) for j in range(ny) for k in [i * (ny + 1) + j]
    ]
    if -0.06 < offset < 0.034 and name not in ("Center marks",):
        # Extruded edges where pavement meets a lower verge.
        loop = [i * (ny + 1) for i in range(nx)] + [nx * (ny + 1) + j for j in range(ny)]
        loop += [i * (ny + 1) + ny for i in range(nx, 0, -1)] + list(range(ny, 0, -1))
        start = len(vs)
        vs.extend((vs[j][0], vs[j][1], vs[j][2] - 0.154) for j in loop)
        for k, j in enumerate(loop):
            n = (k + 1) % len(loop)
            fs.append((loop[n], j, start + k, start + n))
    g.mesh(name, mat, vs, fs)


def trunk(g, x, y, h, r, rng, crowns, near):
    z = grade(x, y) - 0.13

    def branch(p, q, r0, r1, k, lime=False):
        verts = []
        for center, radius in ((p, r0), (q, r1)):
            verts.extend(
                (center[0] + cos(i * tau / k) * radius, center[1] + sin(i * tau / k) * radius, center[2])
                for i in range(k)
            )
        g.mesh(
            "Pale trunks" if near else "Grove",
            "trunk_lime14" if lime else "gum14" if near and h > 14 else "bark",
            verts,
            [(i, (i + 1) % k, (i + 1) % k + k, i + k) for i in range(k)],
        )

    def delta(p, angle, reach, lift):
        return p[0] + reach * cos(angle), p[1] + reach * sin(angle), p[2] + lift

    a = rng.random() * tau
    mid = delta((x, y, z), a, h * 0.024, h * 0.26)
    fork = delta(mid, a + 0.45, h * 0.025, h * 0.29)
    foot = delta((x, y, z), a, 0.012, 0.47)
    branch((x, y, z), foot, r * 1.32, r * 1.05, 14, near)
    lower = tuple(foot[i] + (mid[i] - foot[i]) * 0.8 / (mid[2] - foot[2]) for i in range(3))
    branch(foot, lower, 1.05 * r, 0.996 * r, 14, near)
    branch(lower, mid, 0.996 * r, 0.89 * r, 14)
    if near:
        for i in range(9):
            theta = tau * i / 9 + 0.09 * sin(4.8 * i + x)
            u, v = (
                x + cos(theta) * r * (1.92 + 0.44 * sin(i * 4.13)),
                y + sin(theta) * r * (1.92 + 0.44 * sin(i * 4.13)),
            )
            branch(
                (u, v, grade(u, v) - 0.129),
                (x + cos(theta) * r * 0.78, y + sin(theta) * r * 0.78, z + 0.389),
                r * 0.07,
                r * 0.26,
                8,
                True,
            )
    branch(mid, fork, r * 0.89, r * 0.68, 14)
    for i in range(5):
        phi = a + i * 2.4
        start = fork if i else mid
        j = delta(start, phi, h * rng.uniform(0.054, 0.132), h * (0.27 if not i else 0.125 + 0.023 * i))
        branch(start, j, r * 0.51, r * 0.241, 9)
        for t in [-0.73, 0.03, 0.66]:
            q = delta(j, phi + t, h * rng.uniform(0.047, 0.12), h * rng.uniform(0.095, 0.179))
            branch(j, q, r * 0.25, r * 0.053, 7)
            for k in range(2 if near else 1):
                p = delta(q, phi + k * 2.14, rng.uniform(0.13, 0.64), 0.34)
                crowns.append(
                    (p, rng.uniform(1.51, 2.71) if near else rng.uniform(1.81, 3.06), i % 3, near)
                )


def build(g):
    rng = Random(140041)
    for k, v in {
        "gum14": "#baa78b",
        "tile14": "#bcaaa1",
        "warm14": "#c7aa94",
        "slate14": "#574f47",
        "kerb14": "#b3aa9d",
        "trunk_lime14": "#e7decb",
        "shade14": "#5f7832",
        "laurel14": "#315327",
        "goldleaf14": "#b98033",
        "fibre14": "#8f9675",
    }.items():
        g.material(k, v, 0.76)
    g.material("paint", "#ecb12e", 0.71)
    # Pavement strips, laid on a common continuous height field.
    grid(g, "Lawn", "grass", -90, 90, -85, 85, -0.081, 1.0)

    def strip(name, kind, start, end, width, h=0):
        a, b = start
        c, d = end
        size = sqrt((d - b) ** 2 + (c - a) ** 2)
        dx, dy = (b - d) * width * 0.5 / size, (c - a) * width * 0.5 / size
        count = ceil(size / 0.5)
        vs, fs = [], []
        for j in range(count + 1):
            x, y = a + (c - a) * j / count, b + (d - b) * j / count
            for u, v in [(x + dx, y + dy), (x - dx, y - dy)]:
                vs.extend([(u, v, grade(u, v) + h), (u, v, grade(u, v) + h - 0.162)])
            if j:
                i = j * 4
                fs.extend(
                    [(i - 4, i - 2, i + 2, i), (i - 4, i, i + 1, i - 3), (i - 2, i - 1, i + 3, i + 2)]
                )
        fs.extend([(0, 1, 3, 2), (i, i + 2, i + 3, i + 1)])
        g.mesh(name, kind, vs, fs)

    def road(x):
        return 18.179 - 0.0174 * x

    strip("Zhujiang", "asphalt", (-66, road(-66)), (70, road(70)), 7.2)
    strip("Hongze", "asphalt", (-42.382, 18.915), (-24.22, -37.17), 7.2, -0.017)
    strip("LaneWest", "asphalt", (-23.494, 18.587), (-22.295, -13.175), 5, -0.007)
    strip("LaneEast", "asphalt", (23.295, 17.773), (22.832, -12.957), 5, -0.007)
    strip("LaneSouth", "asphalt", (-24.71, -13.175), (42.832, -12.957), 5, -0.013)
    for y in [-3.71, 3.71]:
        for a, b in (
            [(-60, -46.14), (-38.4, -28.043), (-18.945, 20.44), (26.1, 65)] if y < 0 else [(-60, 60)]
        ):
            strip("Edge", "kerb14", (a, road(a) + y), (b, road(b) + y), 0.183, 0.063)
    for i in range(10):
        v = road(-28) - 3.26 + i * 0.705
        grid(g, "Crosswalk", "ivory", -29.48, -27.39, v, v + 0.314, 0.011, 0.16)
    for j in range(14):
        x = -14.13
        y = road(x) - 3.3 + j * 0.47
        for k in range(8):
            l = x + 0.049 * k
            strip(
                "Rubber",
                "paint" if j % 2 == 0 else "black",
                (l, y + 0.235),
                (l + 0.049, y + 0.235),
                0.465,
                0.01 + 0.039 * sin(tau * (k + 0.5) / 16),
            )
    for a, b, c, d in [(-20.996, -19.544, -3.21, 1.36), (19.91, 20.58, -4.15, 1.95)]:
        grid(g, "Landing", "granite", a, b, c, d, 0.015, 0.21)
    crowns = g.crowns = []
    for x, y, h, r in [
        (-19.66, 9.72, 11.8, 0.35),
        (-14.2, 11.25, 20.1, 0.359),
        (-8.91, 10.67, 21.4, 0.295),
        (-3.11, 11.2, 19.6, 0.399),
        (4.9, 10.92, 22.4, 0.285),
        (11.71, 10.34, 18.7, 0.28),
        (17.1, 11.41, 20, 0.395),
        (19.65, 2.28, 12.1, 0.17),
    ]:
        trunk(g, x, y, h, r, rng, crowns, True)
    for i in range(13):
        trunk(
            g,
            -36 + 6.77 * i,
            rng.uniform(26.22, 29.72),
            rng.uniform(10.4, 16.4),
            rng.uniform(0.18, 0.35),
            rng,
            crowns,
            True,
        )
    for x in (-18.6, -12.43, -3.81, 5.41, 13.331):
        trunk(g, x, -8.14, rng.uniform(12, 17), 0.24, rng, crowns, True)
    for z in (-56.0, 48.0):
        for j in range(16):
            x, y = z + rng.uniform(-2.1, 3.44), -5 + j * 2.44
            for k in range(5):
                crowns.append(((x, y, grade(x, y) + 0.7 + k * 1.9), rng.uniform(3.1, 4.68), j % 3, False))
    for j in range(-7, 8):
        for x, y in [(j * 7.33, 42), (j * 7.33, -36), (-57, j * 7.33), (51, j * 7.33)]:
            x += rng.uniform(-2, 2)
            y += rng.uniform(-1.7, 1.7)
            trunk(g, x, y, rng.uniform(8.0, 19.1), 0.26, rng, crowns, False)
            for i in range(4):
                u = x + rng.uniform(-2.4, 2.4)
                v = y + rng.uniform(-2.6, 2.6)
                crowns.append(
                    ((u, v, grade(u, v) + rng.uniform(0.2, 5)), rng.uniform(2.41, 4.96), i % 3, False)
                )
    for j in range(11500):
        x = rng.uniform(-20.4, 20.1)
        y = rng.uniform(7.13, 14.55)
        z = grade(x, y) - 0.082
        h = rng.uniform(0.036, 0.159)
        ang = rng.uniform(0, tau)
        for i in range(3):
            p = ang + i * 2.11
            u, v = cos(p) * 0.013, sin(p) * 0.013
            g.mesh(
                "Grass",
                rng.choice(["shade14", "fibre14", "laurel14"]),
                [(x - u, y - v, z), (x + u, y + v, z), (x - v * 4, y + u * 4, z + h)],
                [(0, 1, 2)],
            )
    for i in range(690):
        x = rng.uniform(-25, 20)
        y = rng.uniform(7.25, 14.38)
        z = grade(x, y) - 0.074
        a = rng.uniform(0, tau)
        dx, dy = cos(a) * 0.067, sin(a) * 0.067
        g.mesh(
            "Leaves",
            rng.choice(["goldleaf14", "fibre14", "earth"]),
            [
                (x - dx, y - dy, z),
                (x + dy * 0.41, y - dx * 0.41, z + 0.011),
                (x + dx, y + dy, z + 0.019),
                (x - dy * 0.35, y + dx * 0.35, z + 0.014),
            ],
            [(0, 1, 2, 3)],
        )
    # North retaining wall with random-bond face, red walk and concrete nosing.
    for a, b in [(-47, -18), (-18, 18), (18, 39)]:
        strip("Terrace", "stone", (a, road(a) + 6.61), (b, road(b) + 6.61), 2.11, 0.547)
        strip("Coping", "kerb14", (a, road(a) + 5.562), (b, road(b) + 5.562), 0.21, 0.573)
        strip("Walk", "red", (a, road(a) + 4.67), (b, road(b) + 4.67), 1.764, 0.025)
        for j in range(ceil((b - a) * 1.7)):
            x = a + j / 1.7
            y = road(x) + 5.56
            g.box("Quarry", "stone", (x, y, grade(x, y) + 0.171), (0.615, 0.19, 0.698))
            strip("Walk joint", "slate14", (x, y - 1.769), (x, y - 0.077), 0.007, 0.032)
    # The road shoulder curves towards the lane in the reference.
    for x0, sgn in [(-20.88, 1), (-26.1, -1)]:
        y0 = road(x0) - 3.791
        r = 1.963
        last = None
        for j in range(16):
            ang = tau * 0.25 * j / 15
            xy = x0 + sgn * r * (1 - sin(ang)), y0 - r * (1 - cos(ang))
            if last:
                strip("Corner", "kerb14", last, xy, 0.136, 0.064)
                p = (x0, y0)
                verts = [(u, v, grade(u, v) - 0.017) for u, v in (p, last, xy)]
                g.mesh("Asphalt return", "asphalt", verts, [(0, 2, 1) if sgn > 0 else (0, 1, 2)])
            last = xy
    for x in [-25.46, -24.72, -23.98, -23.24, -22.5, -21.76]:
        grid(g, "South crossing", "ivory", x - 0.183, x + 0.183, 9.45, 11.61, -0.002, 0.1)
    for x, y in [(-26.5, 15.48), (-26.49, 21.36)]:
        z = grade(x, y)
        g.box("Delineator", "ivory", (x, y, z + 0.041), (0.386, 0.386, 0.082))
        for j in range(6):
            rr = 0.15 - 0.017 * j
            g.rod(
                "Delineator",
                "red" if j in (2, 4) else "ivory",
                (x, y, z + 0.075 + 0.121 * j),
                (x, y, z + 0.198 + 0.121 * j),
                rr,
                4,
            )
    for x, y in [(-25.90, 12.35), (-20.75, 12.35)]:
        strip("Edge", "kerb14", (x, y + 0.595), (x + 0.759, -8.4), 0.139, 0.063)
    # Manholes along the gutter, trees on the slope, a safety mirror at the junction.
    for x in [-14.12, -1.08, 14.0]:
        y = road(x) - 3.29
        z = grade(x, y) - 0.003
        g.box("Inlet", "joint14", (x, y, z), (0.656, 0.381, 0.036))
        for j in range(12):
            u = x - 0.292 + 0.053 * j
            g.box("DrainSlots", "bar14", (u, y, grade(u, y) + 0.022), (0.029, 0.363, 0.025))
    x, y = -20.113, 12.16
    z = grade(x, y) - 0.081
    g.rod("MirrorPost", "alu14", (x, y, z), (x, y, z + 2.64), 0.049, 18)
    g.rod(
        "ConvexMirror",
        "rose14",
        (x + 0.055, y + 0.022, z + 2.61),
        (x - 0.08, y - 0.016, z + 2.61),
        0.414,
        56,
    )
    g.rod(
        "ConvexMirror",
        "chrome14",
        (x - 0.079, y - 0.016, z + 2.61),
        (x - 0.101, y - 0.022, z + 2.61),
        0.381,
        56,
    )
    for i in range(4):
        x = -52 + i * 3.384
        strip("Road marks", "paint", (x, 17.562), (x + 3.387, 17.559), 0.114, 0.013)
    # Vary the distant tree line. Mesh copies share the same 12 branch types.
    for i in range(35):
        x = rng.uniform(-55.0, 55.0)
        y = rng.uniform(32.0, 39.0)
        trunk(g, x, y, rng.uniform(8, 16), rng.uniform(0.13, 0.27), rng, crowns, False)

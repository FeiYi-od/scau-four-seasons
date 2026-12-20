# SPDX-License-Identifier: GPL-3.0-only
"""East entrance. Two armoured pedestrian aisles and two crosswise bike lanes.
Reconstructed from the 2022 SCAU gate photo and rider feedback. Dimensions in m.
"""

from math import pi, sin, cos, sqrt

PAD = 0.13
MACHINE_X = (5.0, 6.16, 7.27)
BICYCLE_Y = (-4.28, -5.84, -7.40)
STEEL, ALU, DARK, SEAL = "e_steel", "e_alu", "e_sash", "e_rubber"
RED, AMBER, GREEN, WHITE = "e_reflector", "e_amber", "e_teal", "e_white_steel"
SCREEN, GLASS, GO, STOP = "glass_e_screen", "glass_e_pane3", "glow_e_go", "glow_e_stop"


def add_lanes(g):
    box, rod, beam = g.box, g.rod, g.beam
    shell = g.material("e_brushed", "#9eaeb5", 0.31, 0.69)
    top = g.material("e_graphite", "#232f39", 0.23, 0.42)
    aqua = g.material("e_safety_edge", "#40979c", 0.32, 0.28)
    lens = g.material("e_detector", "#161b21", 0.14, 0.35)
    bolt = g.material("e_nickel", "#dce3ea", 0.2, 0.82)
    t = "Turnstile"

    def plate(x, y, w, d, r, lo, hi, mat):
        points = []
        for k, (sx, sy) in enumerate(((1, 1), (-1, 1), (-1, -1), (1, -1))):
            for i in range(7):
                a = (k + i / 6) * pi / 2
                points.append((x + sx * (w / 2 - r) + r * cos(a), y + sy * (d / 2 - r) + r * sin(a)))
        g.poly(t, mat, points, lo, hi)

    def reader(x, y, direction):
        # Slightly tilted face panel, camera rings, LED and two tone perimeter.
        a = 0.20

        def point(u, v, w):
            return (x + u, y + direction * (v * cos(a) + w * sin(a)), 1.478 + w * cos(a) - v * sin(a))

        def screen(mat, z, halfW, halfH, thick, offset=0):
            v = [
                point(u, h, w + offset)
                for h in (z, z + thick)
                for u, w in ((-halfW, -halfH), (halfW, -halfH), (halfW, halfH), (-halfW, halfH))
            ]
            faces = [(0, 1, 2, 3), (7, 6, 5, 4)] + [
                (i, i + 4, (i + 1) % 4 + 4, (i + 1) % 4) for i in range(4)
            ]
            g.mesh(t, mat, v, [tuple(reversed(f)) for f in faces] if direction < 0 else faces)

        rod(t, DARK, (x, y, 1.105), (x, y, 1.337), 0.025, 20)
        rod(t, ALU, (x, y, 1.128), (x, y, 1.164), 0.048, 20)
        rod(t, STEEL, (x - 0.052, y, 1.333), (x + 0.052, y, 1.333), 0.035, 20)
        screen(ALU, -0.032, 0.103, 0.151, 0.062)
        screen(SEAL, 0.03, 0.10, 0.148, 0.009)
        screen(SCREEN, 0.039, 0.085, 0.105, 0.006, -0.014)
        screen(GO, 0.039, 0.06, 0.006, 0.003, -0.132)
        for u in (-0.029, 0.029):
            rod(t, bolt, point(u, 0.039, 0.119), point(u, 0.043, 0.119), 0.012, 16)
            rod(t, lens, point(u, 0.043, 0.119), point(u, 0.045, 0.119), 0.008, 16)
        for a0, a1 in ((-0.047, -0.024), (0.024, 0.047)):
            for h in (0.044, -0.073):
                beam(t, aqua, point(a0, 0.046, h), point(a1, 0.046, h), 0.003)
                q = a0 if a0 < 0 else a1
                beam(
                    t,
                    aqua,
                    point(q, 0.046, h),
                    point(q, 0.046, h + (-0.022 if h > 0 else 0.022)),
                    0.003,
                )

    for i, x in enumerate(MACHINE_X):
        y = -0.516
        for w, d, r, lo, hi, mat in [
            (0.285, 1.422, 0.062, PAD, 0.188, SEAL),
            (0.269, 1.404, 0.06, 0.188, 0.226, DARK),
            (0.256, 1.39, 0.062, 0.226, 1.063, shell),
            (0.272, 1.405, 0.064, 1.063, 1.082, ALU),
            (0.268, 1.402, 0.064, 1.082, 1.112, SEAL),
            (0.254, 1.384, 0.06, 1.112, 1.126, top),
        ]:
            plate(x, y, w, d, r, lo, hi, mat)
        for side in (-1, 1):
            # Etched maintenance covers, optical pairs and their housings.
            for dy in (-0.38, 0.38):
                xx = x + side * 0.129
                box(t, DARK, (xx, y + dy, 0.624), (0.005, 0.489, 0.734))
                box(t, shell, (xx + side * 0.003, y + dy, 0.624), (0.005, 0.481, 0.726))
                for z in (0.455, 0.854):
                    box(t, SEAL, (xx + side * 0.007, y + dy, z), (0.009, 0.373, 0.05))
                    for o in (-0.145, 0, 0.145):
                        rod(
                            t,
                            lens,
                            (xx + side * 0.01, y + dy + o, z),
                            (xx + side * 0.017, y + dy + o, z),
                            0.018,
                            16,
                        )
                for z in (0.297, 0.956):
                    for o in (-0.21, 0.21):
                        rod(
                            t,
                            bolt,
                            (xx + side * 0.005, y + dy + o, z),
                            (xx + side * 0.009, y + dy + o, z),
                            0.007,
                            8,
                        )
            tip = y + side * 0.695
            box(t, SEAL, (x, tip, 0.826), (0.146, 0.011, 0.205))
            box(t, SCREEN, (x, tip + side * 0.007, 0.826), (0.129, 0.009, 0.187))
            face = tip + side * 0.014
            if (i == 0 and side > 0) or (i == 2 and side < 0):
                box(t, STOP, (x, face, 0.835), (0.106, 0.012, 0.024))
            else:
                for d in (-1, 1):
                    beam(t, GO, (x, face, 0.88), (x + d * 0.047, face, 0.825), 0.014)
                box(t, GO, (x, face, 0.817), (0.017, 0.012, 0.105))
            for z in range(6):
                box(t, DARK, (x, tip, 0.33 + 0.022 * z), (0.095, 0.009, 0.009))
            for j in (-1, 1):
                rod(
                    t,
                    bolt,
                    (x + j * 0.057, tip, 0.647),
                    (x + j * 0.057, tip + side * 0.006, 0.647),
                    0.007,
                    10,
                )
            # Inductive pad with three signal arcs. No user data or actual QR.
            yy = y + side * 0.526
            plate(x, yy, 0.171, 0.207, 0.021, 1.126, 1.134, ALU)
            plate(x, yy, 0.16, 0.196, 0.019, 1.134, 1.138, SCREEN)
            for r in (0.024, 0.036, 0.048):
                pts = [
                    (x + sin(h) * r, yy + side * (cos(h) * r - 0.022), 1.14)
                    for h in [(-0.91 + 0.182 * k) for k in range(11)]
                ]
                for a, b in zip(pts, pts[1:]):
                    beam(t, WHITE, a, b, 0.003)
            rod(t, GO, (x, yy - side * 0.025, 1.138), (x, yy - side * 0.025, 1.142), 0.007, 16)
            for j in (-1, 1):
                box(t, GO, (x + j * 0.111, y + side * 0.348, 1.127), (0.006, 0.492, 0.004))
        if i < 2:
            reader(x, y - 0.23, -1)
        if i > 0:
            reader(x, y + 0.23, 1)

    # Two rotating glazed leaves per aisle. The upper and lower clips, rubber
    # leading edges and visible hinge sleeves rotate with the glass.
    for i, (x1, x2) in enumerate(zip(MACHINE_X, MACHINE_X[1:])):
        mid = (x1 + x2) / 2
        for s, x in ((1, x1), (-1, x2)):
            px, py = x + s * 0.174, -0.516
            part = "Walk" + str(i + 1) + ("L" if s > 0 else "R")
            g.joints[part] = (
                (px, py, 0.663),
                "Z",
                s * (90 if i == 0 else -90),
                "walk" + str(i + 1),
                0.0,
            )
            length = abs(mid - px) - 0.009
            for h in (0.308, 1.025):
                box(t, DARK, (x + s * 0.151, py, h), (0.065, 0.102, 0.059))
                rod(t, STEEL, (px, py, h - 0.029), (px, py, h + 0.029), 0.035, 24)
            rod(part, STEEL, (px, py, 0.341), (px, py, 0.992), 0.032, 24)
            for z in (0.441, 0.914):
                rod(part, DARK, (px, py, z - 0.073), (px, py, z + 0.073), 0.037, 24)
                box(part, ALU, (px + s * 0.056, py, z), (0.094, 0.048, 0.116))
                for d in (-1, 1):
                    rod(
                        part,
                        bolt,
                        (px + s * 0.077, py + d * 0.024, z),
                        (px + s * 0.077, py + d * 0.029, z),
                        0.011,
                        12,
                    )

            def leaf(mat, a, b, z, h, d):
                box(part, mat, (px + s * (a + b) / 2, py, z), (b - a, d, h))

            leaf(GLASS, 0.035, length - 0.012, 0.67, 0.609, 0.016)
            leaf(aqua, 0.032, length - 0.012, 0.975, 0.013, 0.021)
            leaf(aqua, 0.032, length - 0.012, 0.364, 0.013, 0.021)
            leaf(DARK, length - 0.012, length, 0.67, 0.625, 0.028)
            leaf(RED, 0.104, length - 0.019, 0.769, 0.054, 0.019)
            leaf(WHITE, 0.104, length - 0.019, 0.811, 0.014, 0.019)

    # West-side stainless rails. Extend to the cabinet so that there is
    # no path between the gate jamb and the end of the queue divider.
    def rail(x, a, b, across=False):
        def p(u, z):
            return (u, x, z) if across else (x, u, z)

        for u in (a, b):
            rod(t, ALU, p(u, 0.13), p(u, 1.103), 0.026, 12)
            box(t, ALU, p(u, 0.148), (0.102, 0.103, 0.036))
        for z in (0.333, 1.095):
            rod(t, STEEL, p(a, z), p(b, z), 0.024, 12)
        n = round((b - a) / 0.158)
        for i in range(1, n):
            u = a + (b - a) * i / n
            rod(t, STEEL, p(u, 0.332), p(u, 1.096), 0.011, 8)
            if i % 2:
                rod(t, RED, p(u, 0.513), p(u, 0.968), 0.017, 10)

    for x, a in ((4.747, 0.27), (-4.743, 0.691)):
        if x > 0:
            rail(x, a, 1.257)
            a = 1.604
        pivot = (a + 5.55) / 2
        rail(x, a, pivot - 0.043)
        rail(x, pivot + 0.043, 5.55)
    rail(-7.689, 9.65, 12.09, True)
    rail(-5.84, 11.097, 12.21, True)
    # Close the bypass between the rounded booth and the last bike pedestal.
    rail(10.22, -4.135, -3.78)
    for z in (0.356, 0.978):
        rod(t, STEEL, (10.22, -4.193, z), (10.22, -3.716, z), 0.024, 16)
    # Two guard rails and no square-ended floor blocks between the two lanes.
    for u, v in ((4.808, 4.868), (7.4, 7.536), (7.611, 7.734)):
        box(t, STEEL, ((u + v) / 2, -0.516, 0.65), (v - u, 0.057, 0.86))
    add_cycle(g, bolt)
    hump(g, 9.205, -7.49, -5.91, 0.327, 0.043, 6)
    hump(g, 7.68, -7.49, -5.91, 0.318, 0.039, 6)


def add_cycle(g, bolt):
    box, rod = g.box, g.rod
    t = "CycleAccess"
    xx = 10.22
    for j, y in enumerate(BICYCLE_Y):
        # Two square posts beside one continuous axis, with a reader at
        # both approaches, foot plate, impact guards and reflective bands.
        box(t, SEAL, (xx, y, 0.153), (0.335, 0.208, 0.046))
        box(t, STEEL, (xx, y, 0.622), (0.292, 0.177, 0.896))
        box(t, "e_graphite", (xx, y, 1.093), (0.297, 0.178, 0.05))
        for d in (-1, 1):
            for dy in (-0.066, 0.066):
                rod(t, bolt, (xx + 0.146 * d, y + dy, 0.176), (xx + 0.146 * d, y + dy, 0.193), 0.012, 6)
            box(t, AMBER, (xx + d * 0.148, y, 0.974), (0.013, 0.142, 0.101))
            box(t, DARK, (xx + d * 0.149, y, 0.621), (0.013, 0.143, 0.53))
            for z in (0.462, 0.787):
                rod(t, SCREEN, (xx + d * 0.157, y, z), (xx + d * 0.165, y, z), 0.029, 14)
        box(t, SCREEN, (xx, y, 1.121), (0.224, 0.135, 0.017))
        for s in (-1, 1):
            box(t, GO, (xx + 0.087 * s, y, 1.134), (0.013, 0.103, 0.009))
        for x in (9.617, 10.829):
            rod(t, ALU, (x, y, PAD), (x, y, 0.991), 0.027, 12)
            for z in (0.452, 0.981):
                rod(t, STEEL, (min(x, xx), y, z), (max(x, xx), y, z), 0.022, 12)
            for z in (0.384, 0.754):
                rod(t, AMBER, (x, y, z), (x, y, z + 0.093), 0.032, 12)
    for i, (y0, y1) in enumerate(zip(BICYCLE_Y, BICYCLE_Y[1:])):
        mid = (y0 + y1) / 2
        for s, y in [(-1, y0), (1, y1)]:
            py = y + s * 0.138
            d = abs(mid - py) - 0.011
            part = "Cycle" + str(i + 1) + ("N" if s < 0 else "S")
            g.joints[part] = (
                (xx, py, 0.604),
                "Z",
                s * (90 if i == 0 else -90),
                "cycle" + str(i + 1),
                0.0,
            )
            for h in (0.255, 1.024):
                box(t, ALU, (xx, y + s * 0.112, h), (0.095, 0.064, 0.048))
                rod(t, STEEL, (xx, py, h - 0.022), (xx, py, h + 0.022), 0.031, 18)
            rod(part, DARK, (xx, py, 0.281), (xx, py, 0.997), 0.027, 24)

            def wing(col, a, b, z, h, w):
                box(part, col, (xx, py + s * (a + b) * 0.5, z), (w, b - a, h))

            # Clear framed swing leaves for normal passage. No temporary
            # opaque partitions, mesh fencing or emergency closure boards.
            wing(GLASS, 0.055, d - 0.046, 0.685, 0.383, 0.014)
            for z in (0.478, 0.892):
                rod(part, STEEL, (xx, py + s * 0.026, z), (xx, py + s * (d - 0.028), z), 0.023, 20)
                for k in (0.071, d - 0.075):
                    wing(ALU, k - 0.023, k + 0.023, z + (0.025 if z < 0.6 else -0.025), 0.065, 0.035)
                    rod(
                        part,
                        bolt,
                        (xx - 0.021, py + s * k, z + (0.045 if z < 0.6 else -0.045)),
                        (xx + 0.021, py + s * k, z + (0.045 if z < 0.6 else -0.045)),
                        0.007,
                        10,
                    )
            rod(
                part,
                ALU,
                (xx, py + s * (d - 0.028), 0.474),
                (xx, py + s * (d - 0.028), 0.897),
                0.018,
                20,
            )
            rod(
                part,
                SEAL,
                (xx, py + s * (d - 0.014), 0.467),
                (xx, py + s * (d - 0.014), 0.904),
                0.014,
                20,
            )
            for z in (0.478, 0.892):
                rod(part, ALU, (xx, py, z - 0.069), (xx, py, z + 0.069), 0.036, 24)
                rod(part, STEEL, (xx, py + s * 0.034, z), (xx, py + s * 0.097, z), 0.032, 20)
            # Reflective tape wraps the rail. A modest band makes clear
            # polycarbonate legible without screening the gap below.
            for k in range(4):
                q = 0.115 + k * (d - 0.192) / 4
                rod(
                    part,
                    RED if not k % 2 else WHITE,
                    (xx, py + s * q, 0.892),
                    (xx, py + s * (q + (d - 0.21) / 4), 0.892),
                    0.0241,
                    20,
                )
            wing(WHITE, 0.062, d - 0.055, 0.69, 0.073, 0.016)
            wing(GREEN, 0.064, d - 0.057, 0.69, 0.058, 0.018)
            for face in (-1, 1):
                for k in range(4):
                    m = py + s * (0.17 + k * 0.086)
                    for direction in (-1, 1):
                        g.beam(
                            part,
                            WHITE,
                            (xx + face * 0.010, m, 0.69 + direction * 0.018),
                            (xx + face * 0.010, m + 0.021 * (1 if i == 0 else -1), 0.69),
                            0.006,
                            0.003,
                        )


def hump(g, x, a, b, w, h, n):
    # Circular rubber cross-section; half-round tapered ends. The grooves,
    # anchor caps and tread ribs lie on the curved surface, not a flat lid.
    part = "SpeedHump"
    top = PAD + 0.0015
    r = (w * w / 4 + h * h) / (2 * h)

    def z(u):
        return top + sqrt(max(0, r * r - u * u)) - r + h

    m = 32

    def tile(y0, y1, left, right, mat):
        us = [w * (i / m - 0.5) for i in range(m + 1)]
        verts = []
        for u in us:
            t = sqrt(max(0, 1 - (u / (w / 2)) ** 2))
            lo = y0 + left * (1 - t)
            hi = y1 - right * (1 - t)
            for y, v in ((lo, PAD - 0.011), (hi, PAD - 0.011), (hi, z(u)), (lo, z(u))):
                verts.append((x + u, y, v))
        faces = [(3, 2, 1, 0), (4 * m, 4 * m + 1, 4 * m + 2, 4 * m + 3)]
        for i in range(m):
            for j in range(4):
                k = i * 4 + j
                l = i * 4 + (j + 1) % 4
                faces.append((k, l, l + 4, k + 4))
        g.mesh(part, mat, verts, faces)

    for j in range(n):
        lo = a + j * (b - a) / n + 0.001
        hi = lo + (b - a) / n - 0.002
        mat = AMBER if j % 2 else SEAL
        tile(lo, hi, 0.134 if j == 0 else 0, 0.134 if j == n - 1 else 0, mat)
        yc = (lo + hi) * 0.5
        for s in (-1, 1):
            u = w * 0.28 * s
            dx = -u / r
            dz = sqrt(1 - dx * dx)

            def p(t):
                return (x + u - dx * t, yc, z(u) + dz * t)

            g.rod(part, DARK, p(-0.002), p(0.0015), 0.02, 20)
            g.rod(part, ALU, p(0.0015), p(0.003), 0.011, 6)
        for dy in (-0.076, -0.048, 0.048, 0.076):
            for s in (-1, 1):
                for k in range(6):
                    pts = []
                    for j2 in (k, k + 1):
                        u = s * (0.01 + j2 * 0.017)
                        pts.append((x + u, yc + dy + (0.015 - abs(u) * 0.2), z(u) + 0.0008))
                    g.beam(part, mat, *pts, 0.008, 0.003)

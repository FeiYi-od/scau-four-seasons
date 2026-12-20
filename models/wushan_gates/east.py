# SPDX-License-Identifier: GPL-3.0-only
"""Hui jing north / East entrance. Local metres, looking into campus along +Y.

Reference: the 2022 SCAU campus introduction and 2026 GDIC arrival guide.
Sizes and hidden faces are inferred. The domed gateway across the road serves
the housing estate. It is intentionally not part of this campus asset.
"""

from math import cos, sin, pi, hypot, atan2, radians
from random import Random


def build(g):
    rng = Random(896215)
    m, box, rod, beam, poly = g.material, g.box, g.rod, g.beam, g.poly
    # Units in metres. Vehicle lanes end at +/-4.50. Raised plaza at +0.13.
    X, Y, R, BACK = 10.26, -1.17, 2.52, 3.65
    PAD = 0.13
    L, H = X - R, X + R
    C = "Booth"
    F = "Facade"
    W = "Windows"
    P = "Parapet"
    A = "Canopies"
    T = "Pedestrian"
    D = "Drive"
    S = "StainlessGate"
    tiles = [
        m("e_ceramic" + str(i), c, 0.29, 0.015)
        for i, c in enumerate(("#e9e6db", "#e5e4dd", "#e3dfd5", "#ece9df"))
    ]
    grout = m("e_grout", "#aba69e", 0.79)
    base = m("e_kick", "#726e65", 0.61)
    silk = m("e_silk", "#efece4", 0.54)
    rim = m("e_rim", "#c5bcae", 0.48)
    alu = m("e_alu", "#b9c2bf", 0.32, 0.65)
    steel = m("e_steel", "#a4afb5", 0.26, 0.78)
    frame = m("e_sash", "#4b5454", 0.28, 0.56)
    gasket = m("e_rubber", "#212829", 0.58)
    blue = m("glass_e_blue", "#32658f", 0.224, 0.31)
    cap = m("e_blue_edge", "#32617a", 0.26, 0.46)
    panel = m("e_white_steel", "#edf0ea", 0.35, 0.19)
    curtain = [
        m("glass_e_pane" + str(i), c, 0.17, 0.30)
        for i, c in enumerate(("#233f44", "#294649", "#26444b", "#36585b"))
    ]
    red = m("e_reflector", "#c72e22", 0.32, 0.13)
    yellow = m("e_amber", "#eead33", 0.40, 0.12)
    green = m("e_teal", "#048a73", 0.28, 0.2)
    blueblack = m("glass_e_screen", "#0d282c", 0.17, 0.21)
    lamp = m("glow_e_opal", "#ffebbf", 0.25, 0.08)
    led = m("glow_e_go", "#49c399", 0.26)
    ledred = m("glow_e_stop", "#ee3d31", 0.26)

    def arc(r, angle):
        return X + r * cos(angle), Y + r * sin(angle)

    def plan(delta=0, n=72):
        return [arc(R + delta, -pi + pi * i / n) for i in range(n + 1)] + [
            (H + delta, BACK + delta),
            (L - delta, BACK + delta),
        ]

    def band(part, material, r0, r1, lo, hi, a0=-pi, a1=0, n=72):
        # Each section is a convex solid, even for tiny segments of the nose.
        for j in range(n):
            aa, bb = [a0 + (a1 - a0) * k / n for k in (j, j + 1)]
            poly(part, material, [arc(r0, aa), arc(r1, aa), arc(r1, bb), arc(r0, bb)], lo, hi)

    def ring(part, material, d, thickness, lo, hi):
        r, rear = R + d, BACK + d
        band(part, material, r - thickness, r, lo, hi)
        for sign in (-1, 1):
            box(
                part,
                material,
                (X + sign * (r - thickness / 2), (Y + rear) / 2, (lo + hi) / 2),
                (thickness, rear - Y, hi - lo),
            )
        box(
            part,
            material,
            (X, rear - thickness / 2, (lo + hi) / 2),
            (2 * (r - thickness), thickness, hi - lo),
        )

    def tile_curve(r, lo, hi, n, rows, part, depth=0.03):
        gap = 0.0027 / r
        for i in range(n):
            a, b = -pi + pi * i / n + gap, -pi + pi * (i + 1) / n - gap
            for j in range(rows):
                z = lo + (hi - lo) * j / rows
                band(
                    part,
                    rng.choice(tiles),
                    r - depth,
                    r,
                    z + 0.0023,
                    z + (hi - lo) / rows - 0.0023,
                    a,
                    b,
                    1,
                )

    # D-shaped base with a convex southern end. A recessed inner shell
    # supports the window reveals without applying a decal to the wall.
    poly(C, base, plan(0.018), PAD, 0.223)
    poly(C, silk, plan(-0.147), 0.223, 0.231)
    poly(C, silk, plan(-0.147), 3.185, 3.213)
    from booth import fit_out

    fit_out(g, X, Y, R, zfloor=0.231)
    z0, dz = 0.223, 0.249
    z1, z2 = z0 + 4 * dz, z0 + 11 * dz
    for a, b, nrow in ((z0, z1, 4), (z2, 3.212, 1)):
        band(F, grout, R - 0.152, R - 0.009, a, b)
        tile_curve(R, a, b, 81, nrow, F)
    for a, b in ((z1 - 0.034, z1 + 0.024), (z2 - 0.027, z2 + 0.018)):
        band(W, alu, R - 0.126, R + 0.037, a, b)
    # Nine curved sections, each with a narrow compression gasket.
    for j in range(9):
        aa, bb = -pi + j * pi / 9, -pi + (j + 1) * pi / 9
        band(W, curtain[(j * 7 + 1) % 3], R - 0.096, R - 0.069, z1 + 0.019, z2 - 0.022, aa, bb, 8)
    for j in range(10):
        t = -pi + pi * j / 9
        box(W, gasket, (*arc(R - 0.061, t), (z1 + z2) / 2), (0.097, 0.060, z2 - z1 - 0.04), t)
        box(W, frame, (*arc(R - 0.013, t), (z1 + z2) / 2), (0.031, 0.039, z2 - z1 - 0.04), t)

    def panelwall(start, end, cols, openings):
        # Along-wall and outward directions, CCW perimeter.
        dx, dy = end[0] - start[0], end[1] - start[1]
        length, ang = hypot(dx, dy), atan2(dy, dx)
        pitch = length / cols

        def pos(u, v, z):
            return start[0] + u * cos(ang) + v * sin(ang), start[1] + u * sin(ang) - v * cos(ang), z

        def put(part, mat, u, v, z, w, d, h):
            box(part, mat, pos(u, v, z), (w, d, h), ang)

        for i in range(cols):
            r = next((cut for cut in openings if cut[0] <= i < cut[1]), None)
            spans = [(0, 12)] if r is None else [(0, r[2]), (r[3], 12)]
            u = (i + 0.5) * pitch
            for low, high in spans:
                if low == high:
                    continue
                put(F, grout, u, -0.081, z0 + dz * (low + high) / 2, pitch, 0.14, (high - low) * dz)
                for k in range(low, high):
                    put(
                        F,
                        rng.choice(tiles),
                        u,
                        -0.007,
                        z0 + (k + 0.5) * dz,
                        pitch - 0.005,
                        0.014,
                        dz - 0.0046,
                    )
        for i, j, low, high, n, kind in openings:
            u0, u1 = i * pitch, j * pitch
            w, u = u1 - u0, (u0 + u1) / 2
            a, b = z0 + low * dz, z0 + high * dz
            h, z = b - a, (b + a) / 2
            for edge in (u0 + 0.015, u1 - 0.015):
                put(W, gasket, edge, -0.104, z, 0.03, 0.087, h)
            for t in (a + 0.028, b - 0.028):
                put(W, alu, u, -0.018, t, w + 0.019, 0.115, 0.057)
            if low:
                put(W, rim, u, 0.022, a - 0.023, w + 0.055, 0.093, 0.048)
            for k in range(n + 1):
                uc = u0 + 0.029 + k * (w - 0.058) / n
                put(W, frame, uc, -0.042, z, 0.054, 0.087, h - 0.101)
                put(W, alu, uc, 0.002, z, 0.021, 0.014, h - 0.108)
            for k in range(n):
                uc = u0 + 0.029 + (k + 0.5) * (w - 0.058) / n
                wid = (w - 0.058) / n - 0.045
                if kind == "door":
                    put(W, panel, uc, -0.052, a + 0.387, wid, 0.049, 0.678)
                    put(W, panel, uc, -0.052, b - 0.114, wid, 0.049, 0.178)
                    for s in (-1, 1):
                        put(W, panel, uc + s * (wid / 2 - 0.041), -0.052, z, 0.082, 0.049, h - 0.096)
                        put(
                            W,
                            gasket,
                            uc + s * (wid / 2 - 0.09),
                            -0.025,
                            z + 0.26,
                            0.023,
                            0.027,
                            h - 0.84,
                        )
                    for s in (-1, 1):
                        put(
                            W,
                            gasket,
                            uc,
                            -0.025,
                            z + 0.26 + s * (h - 0.868) / 2,
                            wid - 0.165,
                            0.027,
                            0.043,
                        )
                    put(W, curtain[2], uc, -0.009, z + 0.26, wid - 0.194, 0.024, h - 0.916)
                    put(W, alu, uc, -0.011, a + 0.113, wid - 0.021, 0.037, 0.107)
                    for s in (0.93, 1.21):
                        rod(
                            W,
                            steel,
                            pos(uc + wid * 0.35, -0.035, s),
                            pos(uc + wid * 0.35, 0.057, s),
                            0.014,
                        )
                    rod(
                        W,
                        steel,
                        pos(uc + wid * 0.35, 0.057, 0.89),
                        pos(uc + wid * 0.35, 0.057, 1.25),
                        0.019,
                    )
                else:
                    put(W, curtain[(k + 1) % 4], uc, -0.068, z, wid, 0.033, h - 0.105)
                    put(W, frame, uc, -0.026, b - 0.309, wid, 0.054, 0.037)
                    if kind == "bars":
                        for q in range(6):
                            us = uc + wid * (q - 2.5) / 6
                            rod(
                                W, frame, pos(us, 0.012, a + 0.042), pos(us, 0.012, b - 0.042), 0.008, 6
                            )
                        put(W, frame, uc, 0.015, z, wid, 0.024, 0.021)

    panelwall(
        (L, BACK),
        (L, Y),
        48,
        [(4, 14, 0, 10, 1, "door"), (18, 30, 4, 11, 2, "glass"), (32, 48, 4, 11, 2, "glass")],
    )
    panelwall(
        (H, Y),
        (H, BACK),
        48,
        [(0, 14, 4, 11, 2, "glass"), (19, 29, 0, 10, 1, "door"), (32, 44, 4, 10, 1, "bars")],
    )
    panelwall((H, BACK), (L, BACK), 50, [(5, 14, 3, 11, 1, "bars"), (22, 39, 3, 11, 2, "bars")])

    # Cantilevered roof with double tile fascia, a genuine recessed flat
    # roof, coping, drain outlets and short flashings.
    poly(P, silk, plan(0.399), 3.206, 3.301)
    poly(P, grout, plan(0.395), 3.301, 3.553)
    poly(P, "granite", plan(0.294), 3.552, 3.597)
    ring(P, rim, 0.431, 0.154, 3.536, 3.574)
    ring(P, grout, 0.481, 0.184, 3.574, 3.888)
    ring(P, rim, 0.512, 0.228, 3.888, 3.926)
    ring(P, silk, 0.522, 0.241, 3.926, 3.945)
    for r, low, high in ((R + 0.408, 3.302, 3.537), (R + 0.494, 3.577, 3.883)):
        tile_curve(r, low, high, 94, 1, P)
        back = BACK + r - R
        for s in (-1, 1):
            for k in range(54):
                w = (back - Y) / 54
                box(
                    P,
                    rng.choice(tiles),
                    (X + s * (r - 0.01), Y + (k + 0.5) * w, (low + high) / 2),
                    (0.02, w - 0.005, high - low),
                )
        for k in range(60):
            w = (r - 0.02) * 2 / 60
            box(
                P,
                rng.choice(tiles),
                (X - r + 0.02 + (k + 0.5) * w, back - 0.01, (low + high) / 2),
                (w - 0.005, 0.02, high - low),
            )
    for ex in (-1, 1):
        xx = X + ex * (R - 0.19)
        rod(P, frame, (xx, BACK - 0.06, 3.591), (xx, BACK - 0.06, 3.608), 0.119, 18)
        for i in range(-2, 3):
            box(P, alu, (xx + i * 0.031, BACK - 0.06, 3.611), (0.011, 0.155, 0.01))
    for y0 in (Y - 0.35, BACK - 1.47):
        box(P, base, (X, y0, 3.598), ((R + 0.25) * 2, 0.016, 0.006))
    xx, yy = H - 0.274, BACK + 0.099
    rod(C, panel, (xx, yy, 0.25), (xx, yy, 3.216), 0.056, 12)
    for z in (0.56, 1.88, 3.035):
        rod(C, alu, (xx, yy, z), (xx, yy, z + 0.028), 0.064, 12)
        box(C, alu, (xx, yy - 0.08, z), (0.057, 0.075, 0.033))
    rod(C, panel, (xx, yy, 0.25), (xx, yy + 0.157, 0.185), 0.056, 12)
    # Two wall lights.
    for x in (H - 0.12, L + 0.16):
        box(C, frame, (x, Y + 0.04, 3.181), (0.272, 0.153, 0.058))
        box(C, lamp, (x, Y + 0.04, 3.142), (0.218, 0.1, 0.028))

    # The west porch covers the turnstiles. The narrow southern porch
    # shelters the wide lane. Both have removable aluminum glazing rails.
    def canopy(x0, x1, y0, y1, postx, cols, rows):
        z = 2.987
        for x in postx:
            for y in (y0 + 0.087, y1 - 0.087):
                box(A, panel, (x, y, (z + PAD) / 2), (0.134, 0.134, z - PAD))
                box(A, alu, (x, y, PAD + 0.035), (0.178, 0.178, 0.07))
                box(A, panel, (x, y, z - 0.086), (0.147, 0.147, 0.193))
                for sx in (-1, 1):
                    for sy in (-1, 1):
                        rod(
                            A,
                            steel,
                            (x + sx * 0.075, y + sy * 0.075, PAD + 0.064),
                            (x + sx * 0.075, y + sy * 0.075, PAD + 0.079),
                            0.009,
                            6,
                        )
                # Narrow identification stripe with white chevrons.
                side = -1 if y <= (y1 + y0) * 0.5 else 1
                box(A, green, (x, y + side * 0.069, 1.36), (0.104, 0.008, 0.347))
                for q in (-1, 1):
                    beam(
                        A,
                        panel,
                        (x, y + side * 0.075, 1.44),
                        (x + 0.027 * q, y + side * 0.075, 1.409),
                        0.009,
                    )
                box(A, panel, (x, y + side * 0.076, 1.394), (0.009, 0.006, 0.084))
        for y in (y0 + 0.066, y1 - 0.066):
            box(A, panel, ((x0 + x1) / 2, y, z), (x1 - x0, 0.125, 0.128))
            box(A, alu, ((x0 + x1) / 2, y, z + 0.066), (x1 - x0, 0.129, 0.015))
        for x in (x0 + 0.0625, x1 - 0.0625):
            box(A, panel, (x, (y1 + y0) / 2, z), (0.125, y1 - y0 - 0.258, 0.128))
        dx, dy = (x1 - x0) / cols, (y1 - y0) / rows
        for i in range(cols + 1):
            x = x0 + dx * i
            box(A, cap, (x, (y0 + y1) / 2, z + 0.080), (0.029, y1 - y0, 0.029))
            if 0 < i < cols:
                box(A, alu, (x, (y0 + y1) / 2, z + 0.021), (0.037, y1 - y0 - 0.26, 0.088))
        for j in range(rows + 1):
            y = y0 + dy * j
            box(A, cap, ((x0 + x1) / 2, y, z + 0.077), (x1 - x0, 0.023, 0.03))
            for ii in range(cols + 1):
                xx = x0 + dx * ii
                rod(A, gasket, (xx, y, z + 0.094), (xx, y, z + 0.101), 0.026, 16)
                rod(A, alu, (xx, y, z + 0.101), (xx, y, z + 0.107), 0.023, 16)
                rod(A, steel, (xx, y, z + 0.107), (xx, y, z + 0.116), 0.011, 6)
        for x in postx:
            for y, s in ((y0 + 0.087, 1), (y1 - 0.087, -1)):
                beam(A, panel, (x, y, z - 0.374), (x, y + s * 0.34, z - 0.041), 0.052, 0.068)
                for side in (-1, 1):
                    rod(
                        A,
                        steel,
                        (x + side * 0.062, y, z - 0.34),
                        (x + side * 0.076, y, z - 0.34),
                        0.013,
                        6,
                    )
        for j in range(1, rows):
            box(A, alu, ((x0 + x1) / 2, y0 + dy * j, z + 0.029), (x1 - x0 - 0.24, 0.036, 0.067))
        for i in range(cols):
            for j in range(rows):
                box(
                    A,
                    blue,
                    (x0 + (i + 0.5) * dx, y0 + (j + 0.5) * dy, z + 0.081),
                    (dx - 0.023, dy - 0.017, 0.022),
                )
        mid = (x0 + x1) / 2
        box(A, frame, (mid, y1 - 0.067, z - 0.086), (1.111, 0.096, 0.051))
        box(A, lamp, (mid, y1 - 0.067, z - 0.119), (1.051, 0.072, 0.022))

    canopy(4.637, 7.939, -2.15, 1.51, (4.74, 7.574), 4, 3)
    canopy(9.382, 11.073, -7.635, -4.031, (9.478, 10.977), 2, 4)

    # Stainless flaps, edge trims, QR/display head and paired light strips.
    def turnstile(x, y, idx, count):
        width, length = 0.233, 1.183

        def capsule(w, d, ch=0.044):
            return [
                (x + u, y + v)
                for u, v in [
                    (-w / 2, -d / 2 + ch),
                    (-w / 2 + ch, -d / 2),
                    (w / 2 - ch, -d / 2),
                    (w / 2, -d / 2 + ch),
                    (w / 2, d / 2 - ch),
                    (w / 2 - ch, d / 2),
                    (-w / 2 + ch, d / 2),
                    (-w / 2, d / 2 - ch),
                ]
            ]

        poly(T, gasket, capsule(width + 0.009, length + 0.009), PAD, PAD + 0.057)
        poly(T, steel, capsule(width, length), PAD + 0.057, 1.079)
        poly(T, alu, capsule(width + 0.012, length + 0.008), 1.079, 1.105)
        poly(T, frame, capsule(width - 0.011, length - 0.011), 1.105, 1.119)
        for direction in (-1, 1):
            yy = y + direction * (length / 2 - 0.167)
            box(T, blueblack, (x, yy, 1.127), (0.16, 0.178, 0.017))
            box(T, green, (x, yy, 1.139), (0.074, 0.097, 0.009))
            box(T, gasket, (x, y + direction * length / 2, 0.864), (0.135, 0.008, 0.151))
            if direction < 0:
                for side in (-1, 1):
                    beam(
                        T,
                        led,
                        (x, y + direction * (length / 2 + 0.009), 0.90),
                        (x + 0.035 * side, y + direction * (length / 2 + 0.009), 0.855),
                        0.013,
                    )
            else:
                box(T, ledred, (x, y + direction * (length / 2 + 0.009), 0.867), (0.069, 0.009, 0.012))
        if idx < count - 1:
            ry = y - 0.181
            rod(T, steel, (x, ry, 1.115), (x, ry, 1.428), 0.021)
            rod(T, frame, (x, ry, 1.118), (x, ry, 1.147), 0.044)
            box(T, gasket, (x, ry, 1.471), (0.136, 0.049, 0.216))
            box(T, blueblack, (x, ry - 0.026, 1.484), (0.113, 0.012, 0.156))
            box(T, led, (x, ry - 0.028, 1.387), (0.066, 0.007, 0.013))
        for side in (-1, 1):
            if (side < 0 and idx == 0) or (side > 0 and idx == count - 1):
                continue
            box(T, frame, (x + side * 0.118, y + 0.031, 0.716), (0.016, 0.367, 0.58))
            box(T, curtain[3], (x + side * 0.177, y + 0.048, 0.74), (0.126, 0.203, 0.392))
            box(T, alu, (x + side * 0.148, y - 0.021, 0.953), (0.094, 0.294, 0.032))

    for j, x in enumerate((4.995, 6.16, 7.27)):
        turnstile(x, -0.516, j, 3)

    # Slim stock barriers make the open bicycle lane legible.
    def rail(x, y0, y1, reflect=True, across=False):
        def pos(y, z):
            return (y, x, z) if across else (x, y, z)

        foot = 0.133
        for y in (y0, y1):
            rod(T, steel, pos(y, 0.13), pos(y, 1.103), 0.026, 10)
            box(T, alu, pos(y, foot + 0.012), (0.104, 0.143, 0.03))
        for z in (0.333, 1.095):
            rod(T, alu, pos(y0, z), pos(y1, z), 0.022, 10)
        n = round((y1 - y0) / 0.178)
        for i in range(1, n):
            yy = y0 + i * (y1 - y0) / n
            rod(T, alu, pos(yy, 0.332), pos(yy, 1.096), 0.010, 6)
            if reflect and i % 2:
                rod(T, red, pos(yy, 0.513), pos(yy, 0.968), 0.021, 8)

    for x, y0 in ((4.747, 1.604), (-4.743, 0.691)):
        pivot = (y0 + 5.55) * 0.5
        rail(x, y0, pivot - 0.043)
        rail(x, pivot + 0.043, 5.55)
    rail(-7.689, 9.65, 12.09, False, True)
    rail(-5.846, 9.678, 11.88, False, True)
    for y in (-4.323, -5.844, -7.356):
        box(T, yellow, (9.591, y, 0.581), (0.179, 0.117, 0.902))
        box(T, gasket, (9.591, y, 1.047), (0.192, 0.126, 0.064))
        for h in (0.27, 0.581):
            box(T, frame, (9.591, y, h), (0.181, 0.119, 0.062))
        box(T, steel, (10.973, y, 0.656), (0.22, 0.17, 1.051))
        box(T, blueblack, (10.973, y, 1.197), (0.224, 0.176, 0.044))
    # Rubber ramp with chequered end tabs.
    for i in range(12):
        yy = -7.54 + i * 0.286
        poly(
            T,
            gasket if i % 2 == 0 else yellow,
            [(8.939, yy), (8.939, yy + 0.28), (9.177, yy + 0.28), (9.177, yy)],
            PAD,
            0.162,
        )
        for dy in (0.051, 0.225):
            rod(T, frame, (9.058, yy + dy, 0.162), (9.058, yy + dy, 0.166), 0.012, 6)

    # Island with two independent boom assemblies. The open lane is on
    # the west side, keeping the view of the curved facade unobstructed.
    island = [(0.32 * cos(i * pi / 12), 0.862 + 0.32 * sin(i * pi / 12)) for i in range(13)]
    island += [(0.32 * cos(i * pi / 12), -0.39 + 0.32 * sin(i * pi / 12)) for i in range(12, 25)]
    poly(D, "granite", island, 0.001, 0.131)
    poly(D, yellow, [(x * 0.963, y * 0.974) for x, y in island], 0.131, 0.149)
    poly(D, "granite", [(x * 0.885, y * 0.92) for x, y in island], 0.149, 0.155)

    def boom(s, y, angle):
        x = 0.085 * s
        box(D, gasket, (x, y, 0.199), (0.401, 0.381, 0.092))
        box(D, panel, (x, y, 0.733), (0.348, 0.34, 0.994))
        box(D, frame, (x, y, 1.211), (0.361, 0.352, 0.064))
        box(D, alu, (x, y, 1.254), (0.369, 0.356, 0.031))
        box(D, red, (x, y + 0.172, 0.847), (0.29, 0.009, 0.045))
        box(D, red, (x, y - 0.172, 0.847), (0.29, 0.009, 0.045))
        for k in range(4):
            box(D, frame, (x + s * 0.175, y, 0.453 + 0.034 * k), (0.013, 0.17, 0.012))
        x += s * 0.055
        rod(D, frame, (x, y - 0.253, 1.066), (x, y + 0.252, 1.066), 0.102, 16)
        yy = y + s * 0.222

        def end(d):
            return x + s * d * cos(angle), yy, 1.066 + d * sin(angle)

        beam(D, panel, end(-0.126), end(3.936), 0.073, 0.109)
        for i in range(8):
            d = 0.237 + i * 0.466
            beam(D, red, end(d), end(d + 0.221), 0.077, 0.113)
        beam(D, frame, end(3.918), end(3.966), 0.087, 0.122)
        rod(D, steel, (x, yy - 0.057, 1.066), (x, yy + 0.057, 1.066), 0.066, 12)

    boom(1, 0.589, 0)
    boom(-1, -0.128, radians(69))

    # Folded accordion gate with a geared head, paired wheels, pivot
    # diagonals and independent tie bars. Retracted next to the west curb.
    yy = -1.467
    for j in range(7):
        x = -4.35 + j * 0.122
        for side in (-1, 1):
            ya = yy + side * 0.272
            box(S, steel, (x, ya, 0.768), (0.041, 0.042, 1.29))
            rod(S, alu, (x, ya, 1.387), (x, ya, 1.469), 0.028, 8)
            if j % 2 == 0:
                rod(S, gasket, (x, ya - 0.028, 0.081), (x, ya + 0.028, 0.081), 0.081, 12)
                rod(S, alu, (x, ya - 0.03, 0.081), (x, ya + 0.03, 0.081), 0.043, 10)
            if j < 6:
                for a, b in ((0.253, 1.279), (1.279, 0.253)):
                    yb = ya + side * (0.035 if a < b else 0.069)
                    beam(S, alu, (x, yb, a), (x + 0.122, yb, b), 0.029, 0.024)
                rod(S, frame, (x + 0.061, ya, 0.766), (x + 0.061, ya + side * 0.092, 0.766), 0.025, 10)
        for z in (0.154, 1.392):
            rod(S, steel, (x, yy - 0.285, z), (x, yy + 0.285, z), 0.028)
    xx = -3.462
    box(S, frame, (xx, yy, 0.733), (0.217, 0.703, 1.198))
    for side in (-1, 1):
        ya = yy + side * 0.355
        box(S, alu, (xx, ya, 0.735), (0.221, 0.025, 1.22))
        box(S, red, (xx, ya + side * 0.016, 0.953), (0.161, 0.011, 0.313))
        rod(S, gasket, (xx, ya - 0.045, 0.101), (xx, ya + 0.045, 0.101), 0.101, 12)
        rod(S, steel, (xx, ya - 0.048, 0.101), (xx, ya + 0.048, 0.101), 0.035, 10)
    box(S, alu, (xx, yy, 1.369), (0.247, 0.755, 0.064))
    for z, depth, mat in ((1.407, 0.028, frame), (1.435, 0.055, yellow)):
        rod(S, mat, (xx, yy, z), (xx, yy, z + depth), 0.048, 12)

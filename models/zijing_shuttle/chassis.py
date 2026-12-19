# SPDX-License-Identifier: GPL-3.0-only
"""Rolling chassis for the white open shuttle. Dimensions in metres.

Forward is -Y. Each wheel (including its drum, nut set and hub) is kept
separate from the fixed axle. Origins here use the driver's left/right.
Rims and tread are modeled, not textures. Mechanical internals are indicative.
"""

from math import cos, sin, tau, pi

CENTRES = {
    "FL": (0.658, -1.635, 0.285),
    "FR": (-0.658, -1.635, 0.285),
    "RL": (0.658, 1.750, 0.285),
    "RR": (-0.658, 1.750, 0.285),
}


def build(g):
    paint = g.material("wheel_fibreglass", "#eef3ef", 0.34, 0.09)
    deck = g.material("wheel_deck", "#c3c8c6", 0.53, 0.28)
    steel = g.material("wheel_pressed", "#bdc2c5", 0.37, 0.61)
    alloy = g.material("wheel_hot_rolled", "#64696c", 0.46, 0.69)
    lip = g.material("wheel_bright", "#e3e7e3", 0.22, 0.76)
    stud = g.material("wheel_lugs", "#bda16f", 0.32, 0.75)
    grommet = g.material("wheel_hub", "#373a3c", 0.35, 0.59)
    dark = g.material("wheel_shadow", "#141618", 0.6, 0.12)
    iron = g.material("wheel_frame", "#2c3236", 0.54, 0.48)
    seal = g.material("wheel_gasket", "#424649", 0.48, 0.15)
    tyre = g.material("wheel_rubber", "#262628", 0.72, 0.02)
    tread = g.material("wheel_tread", "#323233", 0.77, 0.01)
    box, rod, beam = g.box, g.rod, g.beam

    def wheel(id, center):
        xc, y, z = center
        sign = 1 if xc > 0 else -1

        def at(u, r, angle):
            return xc + sign * u, y + r * cos(angle), z + r * sin(angle)

        def put(part, mat, v, f):
            if sign < 0:
                f = [tuple(reversed(q)) for q in f]
            g.mesh(id + "." + part, mat, v, f)

        def lathe(part, mat, profile, n=96):
            # Closed section in the axial/radial plane, spun around X.
            if sum(x * R - X * r for (x, r), (X, R) in zip(profile, profile[1:] + profile[:1])) < 0:
                profile = list(reversed(profile))
            k = len(profile)
            v = [at(u, r, tau * i / n) for i in range(n) for u, r in profile]
            f = []
            for i in range(n):
                h = (i + 1) % n
                for j in range(k):
                    m = (j + 1) % k
                    f.append((i * k + j, i * k + m, h * k + m, h * k + j))
            put(part, mat, v, f)

        def ax(part, mat, start, end, r, n=32, dy=0, dz=0):
            rod(
                id + "." + part,
                mat,
                (xc + sign * start, y + dy, z + dz),
                (xc + sign * end, y + dy, z + dz),
                r,
                n,
            )

        # Rounded shoulders, inset bead, and three circumferential grooves.
        section = [
            (0.0, 0.276),
            (0.003, 0.276),
            (0.004, 0.285),
            (0.025, 0.284),
            (0.026, 0.277),
            (0.031, 0.277),
            (0.032, 0.284),
            (0.053, 0.283),
            (0.064, 0.280),
            (0.074, 0.271),
            (0.081, 0.253),
            (0.086, 0.229),
            (0.083, 0.210),
            (0.077, 0.191),
            (0.069, 0.177),
            (0.057, 0.168),
        ]
        lathe("Tyre", tyre, section[1:] + [(-u, r) for u, r in reversed(section[1:])])
        for u, r in ((0.0849, 0.219), (0.081, 0.247)):
            lathe(
                "Bead",
                tread,
                [
                    (u - 0.003, r - 0.002),
                    (u + 0.0011, r - 0.002),
                    (u + 0.002, r),
                    (u + 0.0011, r + 0.002),
                    (u - 0.003, r + 0.002),
                ],
            )
        # Raised moulding ridges and recesses at the rim interface.
        for u, r in ((0.083, 0.211), (0.087, 0.228), (0.0845, 0.241), (0.081, 0.251)):
            lathe(
                "Moulding",
                tyre,
                [
                    (u - 0.0028, r - 0.001),
                    (u + 0.0007, r - 0.001),
                    (u + 0.0012, r),
                    (u + 0.0007, r + 0.001),
                    (u - 0.0028, r + 0.001),
                ],
            )
        for j in range(84):
            a = tau * j / 84
            rod(id + ".Sipes", tread, at(0.081, 0.25, a), at(0.075, 0.269, a + 0.034), 0.00082, 5)
        # Separate shoulder blocks. The diagonal cuts are real gaps.
        for j in range(36):
            for side in (-1, 1):
                theta = (j + (0.42 if side < 0 else 0.0)) * tau / 36
                v = []
                for offset in (-0.004, 0.001):
                    for a in (theta + 0.017, theta + 0.146):
                        v.extend(
                            (
                                at(side * 0.034, 0.284 + offset, a),
                                at(side * 0.058, 0.282 + offset, a + 0.031),
                                at(side * 0.074, 0.271 + offset, a + 0.051),
                            )
                        )
                f = [
                    (0, 1, 4, 3),
                    (1, 2, 5, 4),
                    (6, 9, 10, 7),
                    (7, 10, 11, 8),
                    (0, 6, 7, 1),
                    (1, 7, 8, 2),
                    (3, 4, 10, 9),
                    (4, 5, 11, 10),
                    (0, 3, 9, 6),
                    (2, 8, 11, 5),
                ]
                if side < 0:
                    f = [q[::-1] for q in f]
                put("Tread", tread, v, f)
        # Actual open vents in the dished steel rim: eight oval apertures
        # cut into radial sectors with a rolled lip on each opening.
        lathe(
            "Barrel",
            steel,
            [
                (-0.081, 0.171),
                (-0.08, 0.181),
                (-0.074, 0.183),
                (-0.069, 0.173),
                (0.068, 0.173),
                (0.076, 0.181),
                (0.081, 0.177),
                (0.080, 0.169),
                (0.071, 0.163),
                (0.047, 0.158),
                (0.039, 0.145),
                (0.031, 0.145),
                (0.033, 0.159),
                (-0.069, 0.162),
            ],
        )
        lathe(
            "BeadRing",
            lip,
            [(0.077, 0.175), (0.079, 0.182), (0.082, 0.182), (0.084, 0.178), (0.082, 0.174)],
        )
        lathe(
            "CentreDish",
            steel,
            [
                (0.047, 0.052),
                (0.061, 0.052),
                (0.067, 0.083),
                (0.061, 0.097),
                (0.055, 0.102),
                (0.042, 0.102),
                (0.048, 0.092),
            ],
        )
        for j in range(8):
            mid = (j + 0.5) * tau / 8

            def p(u, v, depth):
                r = 0.123 + 0.022 * u
                return at(0.048 - 0.009 * u + depth, r, mid + v * pi / 8)

            n = 16
            outer = []
            bevel = []
            inner = []
            for i in range(n):
                u, v = cos(tau * i / n), sin(tau * i / n)
                s = max(abs(u), abs(v))
                outer.append((u / s, v / s))
                bevel.append((0.58 * u, 0.63 * v))
                inner.append((0.43 * u, 0.55 * v))
            levels = [(outer, 0), (bevel, 0), (inner, -0.004), (inner, -0.011), (outer, -0.011)]
            points = [p(u, v, b) for loop, b in levels for u, v in loop]
            f = []
            for k in range(len(levels)):
                h = (k + 1) % len(levels)
                for i in range(n):
                    m = (i + 1) % n
                    f.append((k * n + i, k * n + m, h * n + m, h * n + i))
            put("Vents", steel, points, f)
        ax("Drum", iron, -0.089, 0.017, 0.136, 32)
        ax("Rotor", alloy, 0.014, 0.024, 0.123, 32)
        ax("Boss", grommet, 0.023, 0.068, 0.058)
        ax("Hub", dark, 0.066, 0.086, 0.049)
        ax("Cap", stud, 0.084, 0.093, 0.033)
        ax("Cap", lip, 0.093, 0.097, 0.026)
        for j in range(6):
            a = tau * j / 6 + 0.21
            dy, dz = 0.077 * cos(a), 0.077 * sin(a)
            ax("Washers", alloy, 0.059, 0.071, 0.016, 10, dy, dz)
            ax("Lugs", stud, 0.069, 0.085, 0.0123, 6, dy, dz)
            ax("Lugs", grommet, 0.084, 0.087, 0.0066, 8, dy, dz)
        lathe("CapRim", alloy, [(0.095, 0.022), (0.098, 0.022), (0.098, 0.024), (0.095, 0.024)])
        ax("Valve", dark, 0.040, 0.079, 0.0044, 12, 0.127, -0.076)
        ax("ValveCap", grommet, 0.076, 0.085, 0.0051, 10, 0.127, -0.076)

    for id, ctr in CENTRES.items():
        wheel(id, ctr)

    def profile(part, mat, x0, x1, yz):
        # Extrusion of a side elevation along world X.
        if sum(y * w - z * v for (y, z), (v, w) in zip(yz, yz[1:] + yz[:1])) < 0:
            yz = yz[::-1]
        a, b = sorted((x0, x1))
        n = len(yz)
        vs = [(x, y, z) for x in (a, b) for y, z in yz]
        fs = [tuple(range(n - 1, -1, -1)), tuple(range(n, 2 * n))]
        fs.extend((i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n))
        g.mesh(part, mat, vs, fs)

    # The middle deck stays flat for the seat plinths, the outboard deck
    # is interrupted at the wheel arches. Do not pass a slab through the tyres.
    # Cut the front wheel wells down to x = ±0.437 m. At full lock the
    # inside tyre shoulders sweep past the original full-width floor.
    for a, b, half in ((-2.38, -2.059, 0.541), (-2.059, -1.211, 0.437), (-1.211, 2.19, 0.541)):
        box("Footwell", deck, (0, (a + b) / 2, 0.318), (half * 2, b - a, 0.054))
        box("Undertray", iron, (0, (a + b) / 2, 0.283), (half * 2 - 0.013, b - a, 0.020))
    for sign in (-1, 1):
        X = lambda d: sign * d
        for a, b in ((-2.38, -2.059), (-1.211, 1.326), (2.174, 2.19)):
            length = b - a
            mid = (a + b) / 2
            box("EntryFloor", deck, (X(0.6505), mid, 0.318), (0.219, length, 0.054))
            box("Rocker", paint, (X(0.735), mid, 0.288), (0.08, length, 0.112))
            if length > 0.1:
                box("SillEdge", steel, (X(0.7445), mid, 0.346), (0.060, length - 0.005, 0.006))
                box("SkirtTrim", seal, (X(0.752), mid, 0.23), (0.042, length - 0.014, 0.012))
                for q in range(3):
                    box(
                        "SillGrooves",
                        alloy,
                        (X(0.725 + 0.019 * q), mid, 0.3495),
                        (0.006, length - 0.011, 0.002),
                    )
        # Diamond-plate front entry step.
        for i in range(7):
            for j in range(7):
                box(
                    "FrontTread",
                    lip,
                    (X(0.52 + i * 0.027), -2.344 + 0.042 * j, 0.3462),
                    (0.009, 0.029, 0.003),
                    (0.81 if (i + j) % 2 else -0.81),
                )
        for yc in (-1.635, 1.750):

            def crown(r):
                return [(yc + r * cos(pi * i / 32), 0.285 + r * sin(pi * i / 32)) for i in range(33)]

            cut = [(yc + 0.401, 0.236)] + crown(0.401) + [(yc - 0.401, 0.236)]
            shell = [
                (yc - 0.424, 0.236),
                (yc - 0.424, 0.716),
                (yc - 0.404, 0.736),
                (yc + 0.404, 0.736),
                (yc + 0.424, 0.716),
                (yc + 0.424, 0.236),
            ] + cut
            inset = 0.437 if yc < 0 else 0.541
            profile("ArchPanel", paint, X(inset), X(0.768), shell)
            # Recessed inboard panel shields the seating area.
            box("InnerWheelhouse", paint, (X(inset + 0.005), yc, 0.502), (0.012, 0.844, 0.453))
            over = [(yc - 0.423, 0.236)] + crown(0.423)[::-1] + [(yc + 0.423, 0.236)] + cut
            profile("ArchLip", seal, X(0.767), X(0.775), over)
            lining = [(yc - 0.399, 0.236)] + crown(0.399)[::-1] + [(yc + 0.399, 0.236)] + cut
            profile("ArchLiner", dark, X(inset + 0.007), X(0.774), lining)
            profile(
                "Mudflap",
                tyre,
                X(0.566),
                X(0.757),
                [(yc + 0.407, 0.249), (yc + 0.422, 0.249), (yc + 0.434, 0.164), (yc + 0.418, 0.167)],
            )
        for y in (-2.073, -1.193, 1.307):
            box("CornerGuard", seal, (X(0.7485), y, 0.274), (0.053, 0.030, 0.082))

    # Rear tread for the backwards-facing bench. Raised strips and a dark
    # nosing distinguish the walkable step from the white body.
    poly = [
        (-0.744, 2.19),
        (0.744, 2.19),
        (0.744, 2.623),
        (0.692, 2.675),
        (-0.692, 2.675),
        (-0.744, 2.623),
    ]
    g.poly("RearStep", paint, poly, 0.239, 0.308)
    g.poly(
        "RearStepInlay", deck, [(x * 0.974, 2.42 + (y - 2.42) * 0.95) for x, y in poly], 0.308, 0.317
    )
    for i in range(9):
        box("RearStepRibs", seal, (0, 2.239 + 0.046 * i, 0.3195), (1.355, 0.014, 0.005))
    box("RearNosing", seal, (0, 2.664, 0.273), (1.378, 0.022, 0.071))
    for sign in (-1, 1):
        box("RearStepEdge", seal, (sign * 0.734, 2.419, 0.304), (0.025, 0.414, 0.053))

    # Ladder frame, battery box, dampers and laminated spring packs.
    for s in (-1, 1):
        x = s * 0.399
        box("FrameRails", iron, (x, -0.041, 0.235), (0.089, 4.611, 0.082))
        box("RearBrackets", iron, (x, 2.395, 0.218), (0.075, 0.455, 0.041))
        beam("RearBrackets", alloy, (x, 2.03, 0.176), (x, 2.60, 0.227), 0.058, 0.027)
    for y in (-2.223, -1.152, -0.303, 0.61, 1.219, 2.118):
        box("FrameTies", iron, (0, y, 0.24), (0.812, 0.053, 0.062))
    box("BatteryPack", iron, (0, 0.033, 0.211), (0.663, 2.115, 0.132))
    box("BatteryCover", alloy, (0, 0.033, 0.145), (0.672, 2.123, 0.012))
    for y in (-0.853, -0.435, 0.014, 0.467, 0.904):
        box("PackStraps", iron, (0, y, 0.138), (0.684, 0.041, 0.016))
    for y in (-1.635, 1.75):
        rod("Axle", iron, (-0.582, y, 0.265), (0.582, y, 0.265), 0.044, 14)
        for s in (-1, 1):
            rod("AxleEnd", alloy, (0.504 * s, y, 0.285), (0.575 * s, y, 0.285), 0.068, 12)
            shock = 0.404 if y < 0 else 0.46
            spring = 0.404 if y < 0 else 0.437
            rod("Shock", alloy, (shock * s, y, 0.196), ((shock + 0.01) * s, y + 0.192, 0.327), 0.027, 10)
            rod("Shock", iron, (shock * s, y, 0.196), (shock * s, y + 0.102, 0.263), 0.041, 10)
            for i in range(3):
                a = 0.336 - i * 0.067
                for j in range(5):

                    def tip(t):
                        u = t / 2.5 - 1
                        return spring * s, y + a * u, 0.176 + i * 0.011 + 0.031 * u * u

                    beam("SpringLeaves", iron, tip(j), tip(j + 1), 0.061, 0.011)
            for dy in (-0.069, 0.069):
                box("SpringClamp", alloy, (spring * s, y + dy, 0.218), (0.074, 0.018, 0.102))
    rod("RearMotor", iron, (-0.261, 1.752, 0.226), (0.176, 1.752, 0.226), 0.103, 16)
    for b in (-0.271, -0.179, -0.098, 0.036, 0.144):
        rod("MotorFins", alloy, (b, 1.752, 0.226), (b + 0.014, 1.752, 0.226), 0.109, 16)
    rod("Steering", alloy, (-0.511, -1.734, 0.216), (0.511, -1.734, 0.216), 0.016)
    for s in (-1, 1):
        rod("TieEnds", iron, (s * 0.512, -1.734, 0.216), (s * 0.556, -1.635, 0.265), 0.017)

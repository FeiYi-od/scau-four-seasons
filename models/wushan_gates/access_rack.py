# SPDX-License-Identifier: GPL-3.0-only
"""East gate pickup shelf. Frame proportions follow the oblique gate photo.
Numbering, metalwork details and anonymous orders are illustrative.
"""

from math import cos, sin, pi


def add_rack(g):
    """Four tiers facing -Y, with the shelf feet on the +0.13 m plaza."""
    cx, cy = 10.545, -8.0825
    levels = (0.365, 0.773, 1.181, 1.589)
    rack, labels, orders = "TakeawayRack", "TakeawayNumbers", "TakeawayOrders"
    m = g.material
    tube = m("rack_tube", "#c5cfd1", 0.235, 0.82)
    edge = m("rack_rim", "#dce1de", 0.30, 0.72)
    sheet = m("rack_sheet", "#aab6ba", 0.40, 0.68)
    shadow = m("rack_dark_steel", "#58656e", 0.34, 0.72)
    rubber = m("rack_rubber", "#313638", 0.60)
    jade = m("rack_enamel", "#07645f", 0.32, 0.10)
    ivory = m("rack_ivory", "#fff9e9", 0.45)
    amber = m("rack_ochre", "#e69b2f", 0.42)
    kraft = m("rack_kraft", "#c89155", 0.77)
    paper = m("rack_light_kraft", "#ddb27c", 0.76)
    cord = m("rack_cord", "#965c33", 0.68)
    ink = m("rack_ink", "#4c4135", 0.74)
    red = m("rack_tape", "#c34f39", 0.43)
    lid = m("rack_lid", "#e3e3dc", 0.23)

    def box(mat, x, y, z, w, d, h, group=rack):
        g.box(group, mat, (cx + x, cy + y, z), (w, d, h))

    def p(x, y, z):
        return cx + x, cy + y, z

    def pin(mat, x, y, lo, hi, r, n=12):
        g.rod(rack, mat, p(x, y, lo), p(x, y, hi), r, n)

    def fastener(x, y, z, side=0):
        # Stainless washer and slightly raised hex head.
        dx, dy = (side, 0) if side else (0, -1)
        for a, b, r, n, mat in ((0, 0.0018, 0.011, 12, shadow), (0.0018, 0.006, 0.007, 6, edge)):
            g.rod(rack, mat, p(x + a * dx, y + a * dy, z), p(x + b * dx, y + b * dy, z), r, n)

    # Square brushed tube uprights with clipped corners, levelling screws,
    # locknuts and four non-slip pads. All diagonal bracing is at the ends.
    post, depth = 1.149, 0.246
    for s in (-1, 1):
        x = post * s
        for y in (-depth, depth):
            pin(rubber, x, y, 0.130, 0.142, 0.032, 16)
            pin(shadow, x, y, 0.142, 0.149, 0.028, 16)
            pin(tube, x, y, 0.149, 0.184, 0.009)
            pin(edge, x, y, 0.162, 0.172, 0.016, 6)
            outline = [
                (cx + x + u, cy + y + v)
                for u, v in [
                    (-0.016, -0.013),
                    (-0.013, -0.016),
                    (0.013, -0.016),
                    (0.016, -0.013),
                    (0.016, 0.013),
                    (0.013, 0.016),
                    (-0.013, 0.016),
                    (-0.016, 0.013),
                ]
            ]
            g.poly(rack, tube, outline, 0.180, 1.750)
            box(shadow, x, y, 0.184, 0.034, 0.034, 0.011)
            box(shadow, x, y, 1.752, 0.032, 0.032, 0.004)
            box(edge, x, y, 1.756, 0.029, 0.029, 0.004)
        g.beam(
            rack, tube, p(x + 0.021 * s, -depth, 0.425), p(x + 0.021 * s, depth, 1.536), 0.009, 0.024
        )
        for y, z in ((-depth, 0.425), (depth, 1.536)):
            box(tube, x + 0.021 * s, y, z, 0.010, 0.028, 0.057)
            fastener(x + 0.026 * s, y, z, s)
        g.rod(rack, tube, p(x, -depth, 1.723), p(x, depth, 1.723), 0.011, 12)
    g.rod(rack, tube, p(-post, depth, 1.723), p(post, depth, 1.723), 0.011, 12)

    def number(x, z, value):
        # Vector numerals on replaceable tags, left to right from the plaza.
        box(shadow, x, -0.263, z, 0.130, 0.003, 0.046, labels)
        box(jade, x, -0.265, z, 0.125, 0.0015, 0.042, labels)
        box(amber, x - 0.054, -0.266, z, 0.009, 0.001, 0.036, labels)
        segs = ("abcdef", "bc", "abdeg", "abcdg", "bcfg", "acdfg", "acdefg", "abc", "abcdefg", "abcdfg")
        for dx, digit in zip((-0.010, 0.017), f"{value:02d}"):
            for seg in segs[int(digit)]:
                u, h, w, t = {
                    "a": (0, 0.014, 0.014, 0.003),
                    "g": (0, 0, 0.014, 0.003),
                    "d": (0, -0.014, 0.014, 0.003),
                    "b": (0.008, 0.007, 0.003, 0.011),
                    "c": (0.008, -0.007, 0.003, 0.011),
                    "f": (-0.008, 0.007, 0.003, 0.011),
                    "e": (-0.008, -0.007, 0.003, 0.011),
                }[seg]
                box(ivory, x + dx + u, -0.2663, z + h, w, 0.0011, t, labels)

    # Folded down edges, underside returns, intermediate stiffeners, side
    # rails and rear stops leave the entire pickup edge clear.
    for i, z in enumerate(levels):
        box(sheet, 0, 0, z - 0.002, 2.266, 0.516, 0.004)
        for s in (-1, 1):
            box(edge, 0, 0.259 * s, z - 0.026, 2.266, 0.004, 0.052)
            box(tube, 0, 0.251 * s, z - 0.053, 2.266, 0.020, 0.003)
            box(shadow, 0, 0.242 * s, z - 0.049, 2.222, 0.003, 0.005)
            box(tube, post * s, 0, z - 0.018, 0.031, 0.460, 0.036)
            box(edge, post * s, 0, z + 0.003, 0.021, 0.460, 0.006)
            fastener(post * s, -0.262, z - 0.022)
            for y in (-depth, depth):
                fastener((post + 0.016) * s, y, z - 0.019, s)
            if i < 3:
                g.rod(rack, tube, p(post * s, -depth, z + 0.098), p(post * s, depth, z + 0.098), 0.008)
        if i < 3:
            g.rod(rack, tube, p(-post, depth, z + 0.098), p(post, depth, z + 0.098), 0.009, 12)
        for x in (-0.56, 0, 0.56):
            box(shadow, x, 0, z - 0.018, 0.028, 0.481, 0.028)
            box(amber, x, -0.262, z - 0.026, 0.010, 0.002, 0.032, labels)
        for j in range(4):
            number((j - 1.5) * 0.56, z - 0.026, 1 + j + (3 - i) * 4)

    def order(x, y, level, angle):
        # Each parcel has its own local coordinates, in metres from the tray.
        c, s = cos(angle), sin(angle)

        def pt(u, v, h):
            return cx + x + c * u - s * v, cy + y + s * u + c * v, levels[level] + h

        def block(mat, u, v, h, w, d, t):
            g.box(orders, mat, pt(u, v, h), (w, d, t), angle)

        def skin(mat, rings):
            n = len(rings[0])
            k = (len(rings) - 1) * n
            faces = [tuple(reversed(range(n))), tuple(range(k, k + n))]
            for j in range(0, k, n):
                for i in range(n):
                    a, b = j + i, j + (i + 1) % n
                    faces.append((a, b, b + n, a + n))
            g.mesh(orders, mat, [v for ring in rings for v in ring], faces)

        def bag(w, d, h, mat, tape):
            # Pinched top and folded side gussets; the handles meet the
            # reinforced band on both faces. Paper slips have no real text.
            def fold(a, b, tuck, z):
                return [
                    pt(u, v, z)
                    for u, v in ((-a, -b), (a, -b), (a - tuck, 0), (a, b), (-a, b), (-a + tuck, 0))
                ]

            a, b = w / 2, d / 2
            skin(
                mat,
                [
                    fold(a - 0.005, b - 0.005, 0.004, 0),
                    fold(a, b, 0.008, 0.020),
                    fold(a, b, 0.010, h * 0.66),
                    fold(a - 0.003, 0.017, 0.048, h),
                ],
            )
            block(mat, 0, 0, h + 0.006, w - 0.005, 0.034, 0.012)
            block(tape, 0, 0, h + 0.013, 0.038, 0.039, 0.003)
            block(tape, 0, -0.018, h + 0.004, 0.038, 0.002, 0.014)
            for side in (-1, 1):
                for u in (-0.048, 0.048):
                    block(cord, u, 0.018 * side, h + 0.005, 0.012, 0.002, 0.012)
                path = [pt(-0.048, 0.019 * side, h + 0.005)]
                path.extend(
                    pt(
                        -0.048 * cos(pi * j / 14),
                        side * (0.019 + 0.011 * sin(pi * j / 14)),
                        h + 0.043 + 0.049 * sin(pi * j / 14),
                    )
                    for j in range(15)
                )
                path.append(pt(0.048, 0.019 * side, h + 0.005))
                for start, end in zip(path, path[1:]):
                    g.rod(orders, cord, start, end, 0.003, 8)
            block(ivory, -0.029, -b - 0.0009, h * 0.425, 0.078, 0.002, 0.093)
            block(tape, -0.029, -b - 0.0023, h * 0.425 + 0.034, 0.064, 0.001, 0.009)
            for j, length in enumerate((0.045, 0.056, 0.036)):
                block(
                    ink,
                    -0.059 + length / 2,
                    -b - 0.0023,
                    h * 0.425 + 0.015 - j * 0.012,
                    length,
                    0.001,
                    0.003,
                )
            for j in range(10):
                block(
                    ink,
                    -0.054 + 0.005 * j,
                    -b - 0.0023,
                    h * 0.425 - 0.029,
                    0.003 if j % 3 else 0.0015,
                    0.001,
                    0.012,
                )

        def rounded(mat, u, v, stages):
            def ring(w, d, r, z):
                points = []
                for i, (sx, sy) in enumerate(((1, 1), (-1, 1), (-1, -1), (1, -1))):
                    for t in range(5):
                        theta = (i + t / 4) * pi / 2
                        points.append(
                            pt(
                                u + sx * (w / 2 - r) + r * cos(theta),
                                v + sy * (d / 2 - r) + r * sin(theta),
                                z,
                            )
                        )
                return points

            skin(mat, [ring(*row) for row in stages])

        def meal(base):
            rounded(
                ivory,
                0,
                0,
                [
                    (0.207, 0.145, 0.021, base),
                    (0.214, 0.152, 0.024, base + 0.006),
                    (0.229, 0.167, 0.027, base + 0.048),
                    (0.237, 0.175, 0.029, base + 0.050),
                    (0.237, 0.175, 0.029, base + 0.054),
                ],
            )
            rounded(
                lid,
                0,
                0,
                [
                    (0.240, 0.178, 0.029, base + 0.054),
                    (0.240, 0.178, 0.029, base + 0.060),
                    (0.224, 0.162, 0.024, base + 0.063),
                    (0.218, 0.156, 0.023, base + 0.071),
                ],
            )
            block(red, 0.026, 0, base + 0.072, 0.029, 0.179, 0.002)
            for sgn in (-1, 1):
                block(red, 0.026, 0.089 * sgn, base + 0.061, 0.029, 0.002, 0.022)
            block(ivory, -0.055, -0.005, base + 0.072, 0.063, 0.078, 0.002)

        def drinks():
            rounded(
                kraft,
                0,
                0,
                [
                    (0.199, 0.100, 0.016, 0),
                    (0.219, 0.116, 0.020, 0.032),
                    (0.224, 0.120, 0.021, 0.034),
                    (0.224, 0.120, 0.021, 0.040),
                ],
            )
            for u, tint in ((-0.054, jade), (0.054, red)):

                def lathe(mat, stages):
                    skin(
                        mat,
                        [
                            [pt(u + r * cos(i * pi / 12), r * sin(i * pi / 12), z) for i in range(24)]
                            for r, z in stages
                        ],
                    )

                lathe(ivory, [(0.033, 0.040), (0.044, 0.162)])
                lathe(tint, [(0.036, 0.063), (0.0405, 0.111)])
                lathe(
                    lid,
                    [
                        (0.047, 0.161),
                        (0.048, 0.166),
                        (0.048, 0.170),
                        (0.044, 0.172),
                        (0.041, 0.181),
                        (0.036, 0.183),
                    ],
                )
                block(ink, u, -0.026, 0.183, 0.017, 0.006, 0.002)
                block(tint, u, 0.003, 0.184, 0.014, 0.033, 0.002)

        return bag, meal, drinks

    # Sparse packs keep the numbered bays and open-frame silhouette visible.
    for x, y, level, angle, w, d, h, mat, tape in (
        (-0.884, -0.024, 3, -0.12, 0.273, 0.154, 0.239, kraft, jade),
        (-0.218, -0.074, 2, 0.09, 0.251, 0.154, 0.229, paper, red),
        (0.857, 0.011, 2, -0.17, 0.244, 0.142, 0.211, kraft, jade),
        (-0.744, -0.053, 1, 0.12, 0.297, 0.185, 0.236, kraft, red),
    ):
        bag, _, _ = order(x, y, level, angle)
        bag(w, d, h, mat, tape)
    for x, y, level, angle in ((0.323, -0.071, 3, 0.13), (0.175, 0.007, 0, -0.15)):
        _, meal, _ = order(x, y, level, angle)
        meal(0)
        meal(0.073)
    _, _, drinks = order(0.361, -0.096, 1, -0.09)
    drinks()

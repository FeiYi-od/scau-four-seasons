# SPDX-License-Identifier: GPL-3.0-only
"""Cab and bench interiors of the white open campus shuttle. Local metres.

The nose faces -Y. Reference views from SCAU (The Paper, 282/437/218,
224, 199, 223 and 292/921/406, 408) show padded grey benches, white lockers,
the hanging straps, angled column, and a reverse-facing rear bench. Hidden
fixings, steering controls, mirror and the instrument layout are approximated.
"""

from math import pi, sin, cos, tau


WHEEL_ORIGIN = (0.42, -2.060, 1.071)
TILT = 0.309
ROWS = (-1.635, -0.790, 0.055, 0.900, 1.680, 2.218)


def build(g):
    upholstery = g.material("seat_charcoal", "#56595d", 0.57)
    bolster = g.material("seat_welt", "#393c40", 0.55)
    cushion_edge = g.material("seat_lower", "#292d32", 0.71)
    locker = g.material("seat_cabinet", "#e6e9e5", 0.40, 0.09)
    enamel = g.material("seat_enamel", "#f2f3ee", 0.34, 0.09)
    recess = g.material("seat_recess", "#9eaaa9", 0.61, 0.06)
    black = g.material("seat_iron", "#282d32", 0.32, 0.53)
    rubber = g.material("seat_rubber", "#141b21", 0.69)
    belt = g.material("seat_webbing", "#21212a", 0.88)
    alu = g.material("seat_alloy", "#a4aeaf", 0.31, 0.67)
    stud = g.material("seat_bolt", "#c2c8c7", 0.20, 0.83)
    trim = g.material("seat_trim", "#828f97", 0.43, 0.17)
    red = g.material("seat_release", "#c92c29", 0.46)
    blue = g.material("seat_mirror", "#a9c4cd", 0.10, 0.92)
    display = g.material("seat_LCD", "#173133", 0.21, 0.04)
    petrol = g.material("seat_charge", "#61ca9f", 0.31)
    amber = g.material("seat_amber", "#e69a38", 0.28)
    thread = g.material("seat_thread", "#737678", 0.73)
    grain = g.material("seat_cord", "#3c4146", 0.63)
    spec = g.material("seat_ticks", "#f5efdc", 0.36)

    def arc_ring(a, b, r, n=5):
        # Counter-clockwise rounded rectangle. All rings in a stack must
        # have equal samples per corner to preserve the edge loops.
        pts = []
        r = min(r, a - 0.00001, b - 0.00001)
        for j, (x, y) in enumerate(
            ((a - r, b - r), (-a + r, b - r), (-a + r, -b + r), (a - r, -b + r))
        ):
            for k in range(n + 1):
                angle = (j + k / n) * pi / 2
                pts.append((x + r * cos(angle), y + r * sin(angle)))
        return pts

    def shell(name, mat, place, sections, n=5):
        # Sections: (elevation, width, depth, rounded corner radius).
        v = []
        for z, w, d, r in sections:
            loop = arc_ring(0.5 * w, 0.5 * d, r, n)
            v.extend(place(x, y, z) for x, y in loop)
        m = len(loop)
        faces = [tuple(reversed(range(m))), tuple(range(len(v) - m, len(v)))]
        for start in range(0, len(v) - m, m):
            for j in range(m):
                a = start + j
                b = start + (j + 1) % m
                faces.append((a, b, b + m, a + m))
        g.mesh(name, mat, v, faces)

    def fascia(name, mat, place, w, h, radius, z0, z1, n=4):
        shell(name, mat, place, [(z0, w, h, radius), (z1, w, h, radius)], n)

    def at(x, y, z):
        return lambda u, v, t: (x + u, y + v, z + t)

    def front(x, y, z, theta=0.0):
        # In a front-facing pad, the third axis points towards the nose.
        s, c = sin(theta), cos(theta)
        return lambda u, v, t: (x + u, y + s * v - c * t, z + c * v + s * t)

    def rear(x, y, z, theta=0.0):
        # Visible from the driver or the reverse-facing passengers.
        s, c = sin(theta), cos(theta)
        return lambda u, v, t: (x - u, y - s * v + c * t, z + c * v + s * t)

    def tube(name, mat, path, r, n=8):
        for a, b in zip(path, path[1:]):
            g.rod(name, mat, a, b, r, n)

    def yz_tube(name, mat, x, path, r, n=8):
        # Constant-X bent tubular grab handle with mitred continuous joints.
        v = []
        f = []
        for j, (y, z) in enumerate(path):
            prev = path[max(0, j - 1)]
            nxt = path[min(j + 1, len(path) - 1)]
            dy, dz = nxt[0] - prev[0], nxt[1] - prev[1]
            norm = (dy * dy + dz * dz) ** 0.5
            for k in range(n):
                phi = k * tau / n
                v.append((x + r * cos(phi), y + r * dz / norm * sin(phi), z - r * dy / norm * sin(phi)))
        f.append(tuple(reversed(range(n))))
        for j in range(len(path) - 1):
            for k in range(n):
                a, b = j * n + k, j * n + (k + 1) % n
                f.append((a, b, b + n, a + n))
        f.append(tuple(range(len(v) - n, len(v))))
        g.mesh(name, mat, v, f)

    def web(name, points, w=0.038, d=0.0045):
        # The belt follows an XZ path. A real thickness keeps it visible
        # from below the bench and from the two sides of the shuttle.
        v = []
        f = []
        for i, (x, y, z) in enumerate(points):
            p = points[max(0, i - 1)]
            q = points[min(i + 1, len(points) - 1)]
            dx = q[0] - p[0]
            dz = q[2] - p[2]
            s = 0.5 * d / (dx * dx + dz * dz) ** 0.5
            for side, sign in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
                v.append((x - sign * dz * s, y + side * w * 0.5, z + sign * dx * s))
        f.append((3, 2, 1, 0))
        for j in range(len(points) - 1):
            for k in range(4):
                a, b = j * 4 + k, j * 4 + (k + 1) % 4
                f.append((a, b, b + 4, a + 4))
        f.append(tuple(range(len(v) - 4, len(v))))
        g.mesh(name, belt, v, f)

    def pedestal(i, y):
        # The two wheel housings occupy the space below the outer ends.
        over_arch = i in (0, 4, 5)
        width = 0.874 if i == 0 else 1.08 if over_arch else 1.27
        lift = 0.049 if over_arch else 0.0
        center = at(0, y, 0)
        shell(
            "Benches.Lockers",
            locker,
            center,
            [
                (0.344, width - 0.033, 0.398, 0.039),
                (0.357, width - 0.017, 0.408, 0.046),
                (0.640 + lift, width, 0.418, 0.054),
                (0.672 + lift, width, 0.422, 0.052),
                (0.684 + lift, width - 0.011, 0.419, 0.050),
                (0.691 + lift, width - 0.03, 0.410, 0.046),
            ],
        )
        fascia("Benches.ToeKick", recess, center, width - 0.019, 0.405, 0.047, 0.349, 0.356)

        # Bridge the final wheel panels (.736) with a shallower upper tray.
        def tray(u, v, z):
            return (u, y + v, 0.737 + (z - 0.685) * 0.50 if over_arch else z)

        shell(
            "Benches.Pan",
            enamel,
            tray,
            [
                (0.685, 1.299, 0.422, 0.041),
                (0.693, 1.336, 0.451, 0.044),
                (0.706, 1.336, 0.451, 0.044),
                (0.711, 1.32, 0.444, 0.042),
            ],
        )
        fascia("Benches.PanSeal", cushion_edge, tray, 1.299, 0.435, 0.046, 0.710, 0.718)
        for s in (-1, 1):
            # Hatches on exposed middle boxes. End boxes are visually
            # occluded by the wheel arches and need no false hatch.
            if i not in (0, 4, 5):

                def side(u, v, t):
                    return (s * (width * 0.5 + t), y + s * u, 0.505 + v)

                fascia("Benches.HatchReveal", recess, side, 0.264, 0.256, 0.028, -0.011, 0.002)
                fascia("Benches.Hatch", locker, side, 0.253, 0.245, 0.026, 0.001, 0.005)
                g.box(
                    "Benches.HatchLock",
                    alu,
                    (s * (width * 0.5 + 0.008), y, 0.636),
                    (0.013, 0.045, 0.017),
                )
                for q in (-1, 1):
                    for j in (-1, 1):
                        g.rod(
                            "Benches.HatchScrews",
                            stud,
                            (s * 0.639, y + q * 0.108, 0.506 + j * 0.10),
                            (s * 0.643, y + q * 0.108, 0.506 + j * 0.10),
                            0.005,
                            6,
                        )
            g.box("Benches.PanMount", black, tray(s * 0.654, -0.147, 0.700), (0.087, 0.060, 0.011))
            g.box("Benches.PanMount", black, tray(s * 0.654, 0.160, 0.702), (0.087, 0.059, 0.011))

    def seat(i, y):
        # The rolled lower seam remains visible under the slightly crowned
        # vinyl surface. No texture or Blender subdivision is required.
        def center(u, v, z):
            return (u, y + v, 0.753 + (z - 0.714) * 0.755 if i in (0, 4, 5) else z)

        shell(
            "Benches.Boxing",
            bolster,
            center,
            [
                (0.714, 1.289, 0.423, 0.038),
                (0.718, 1.312, 0.437, 0.043),
                (0.728, 1.326, 0.446, 0.047),
                (0.739, 1.330, 0.451, 0.049),
            ],
        )
        shell(
            "Benches.Cushions",
            upholstery,
            center,
            [
                (0.738, 1.328, 0.449, 0.049),
                (0.751, 1.330, 0.452, 0.049),
                (0.765, 1.323, 0.446, 0.048),
                (0.779, 1.309, 0.435, 0.049),
                (0.790, 1.292, 0.415, 0.051),
                (0.797, 1.274, 0.389, 0.054),
                (0.804, 1.228, 0.330, 0.056),
                (0.809, 1.124, 0.257, 0.054),
                (0.811, 1.033, 0.143, 0.046),
            ],
            6,
        )
        fascia("Benches.Piping", cushion_edge, center, 1.331, 0.4524, 0.049, 0.737, 0.741)

        # Edge piping along the seat shoulder, above the lower tray.
        # Following the actual cushion contour keeps each inset on its surface.
        loop = arc_ring(1.310 / 2, 0.436 / 2, 0.049, 9)
        pts = [center(u, v, 0.779) for u, v in loop]
        tube("Benches.ShoulderWelt", grain, pts + [pts[0]], 0.0019, 10)
        for sign in (-1, 1):
            # One needle-run across each end of the cushion.
            for j in range(20):
                a = -0.131 + j * 0.0131
                g.rod(
                    "Benches.Stitch",
                    thread,
                    center(sign * 0.614, a, 0.804),
                    center(sign * 0.614, a + 0.0076, 0.804),
                    0.00068,
                    5,
                )

    def backrest(i, y):
        double = i == 4
        cy = 1.96 if double else y + 0.215
        theta = 0.0 if double else 0.12
        profile = front(0, cy, 1.072, theta)
        shell(
            "Benches.Backrests",
            upholstery,
            profile,
            [
                (-0.052, 1.193, 0.236, 0.044),
                (-0.050, 1.243, 0.268, 0.051),
                (-0.043, 1.273, 0.296, 0.055),
                (-0.031, 1.301, 0.311, 0.056),
                (-0.017, 1.311, 0.317, 0.056),
                (0.004, 1.314, 0.319, 0.057),
                (0.019, 1.308, 0.314, 0.056),
                (0.033, 1.287, 0.303, 0.055),
                (0.045, 1.248, 0.279, 0.054),
                (0.052, 1.173, 0.252, 0.046),
                (0.056, 1.060, 0.181, 0.042),
            ],
            6,
        )
        fascia("Benches.BackSeam", bolster, profile, 1.315, 0.320, 0.057, -0.005, 0.000, 6)
        loop = arc_ring(0.624, 0.1395, 0.054, 10)
        pts = [profile(u, v, 0.045) for u, v in loop]
        tube("Benches.ShoulderWelt", grain, pts + [pts[0]], 0.00145, 8)
        for s in (-1, 1):
            x = s * 0.495
            # A steel hoop carries each pad; the rear two benches share one pad.
            base = y + 0.185
            end = cy if double else cy + 0.046
            yz_tube(
                "Benches.Stanchions",
                black,
                x,
                [
                    (base, 0.696),
                    (base, 0.726),
                    (base + 0.006, 0.747),
                    (end - 0.020, 0.839),
                    (end, 0.904),
                    (end + 0.011, 1.005),
                ],
                0.016,
            )
            g.box("Benches.BackMount", black, (x, base, 0.710), (0.067, 0.079, 0.017))
            if not double:
                yz_tube(
                    "Benches.BackBands",
                    black,
                    x,
                    [
                        (end + 0.009, 0.955),
                        (end + 0.021, 1.17),
                        (end + 0.014, 1.20),
                        (end + 0.004, 1.218),
                        (end - 0.025, 1.23),
                        (end - 0.049, 1.227),
                    ],
                    0.009,
                )
                g.rod(
                    "Benches.BackBands", stud, (x, end + 0.009, 1.125), (x, end + 0.03, 1.125), 0.008, 8
                )
            else:
                yz_tube(
                    "Benches.Stanchions",
                    black,
                    x,
                    [(cy, 0.961), (cy + 0.044, 0.868), (cy + 0.086, 0.78), (cy + 0.09, 0.696)],
                    0.016,
                )

    def rails(i, y):
        direction = -1 if i == 5 else 1
        base = 0.743 if i in (0, 4, 5) else 0.696
        for s in (-1, 1):
            x = s * 0.682
            profile = [
                (-0.148, base),
                (-0.148, 0.938),
                (-0.146, 0.951),
                (-0.141, 0.966),
                (-0.133, 0.979),
                (-0.118, 0.990),
                (-0.104, 0.994),
                (-0.087, 0.997),
                (0.135, 1.024),
                (0.152, 1.022),
                (0.167, 1.013),
                (0.177, 0.999),
                (0.183, 0.976),
                (0.183, base + 0.004),
            ]
            yz_tube(
                "Benches.GrabRail", black, x, [(y + direction * d, z) for d, z in profile], 0.0135, 10
            )
            for offset in (-0.148, 0.183):
                g.rod(
                    "Benches.RailSocket",
                    black,
                    (x, y + direction * offset, base + 0.002),
                    (x, y + direction * offset, base + 0.031),
                    0.0175,
                    10,
                )
            # Short, unfastened webbing at the end of the bench. Slight
            # differences in sag are deliberately deterministic.
            sag = 0.151 + 0.013 * ((i * 7 + s) % 4)
            p = y + 0.061 * direction
            if i in (1, 2, 3):
                web(
                    "Belts.LooseEnd",
                    [
                        (s * 0.623, p, 0.695),
                        (s * 0.657, p, 0.699),
                        (s * 0.669, p, 0.692),
                        (s * 0.677, p, 0.676),
                        (s * 0.682, p - 0.005, 0.64),
                        (s * 0.679, p - 0.010, 0.704 - sag * 0.68),
                        (s * 0.687, p - 0.021, 0.704 - sag),
                    ],
                )
                z = 0.704 - sag
                g.box("Belts.Clasp", black, (s * 0.687, p - 0.021, z - 0.015), (0.024, 0.049, 0.045))
                g.box("Belts.Release", red, (s * 0.700, p - 0.021, z - 0.014), (0.004, 0.031, 0.014))
                g.box("Belts.Tongue", alu, (s * 0.685, p - 0.021, z - 0.044), (0.008, 0.026, 0.019))
                g.rod("Belts.Bolt", stud, (s * 0.66, p, 0.696), (s * 0.681, p, 0.696), 0.009, 8)
            # A slack lap strap folded over the outer corner of the pad.
            q = y + 0.122 * direction

            def strap(z):
                return 0.753 + (z - 0.714) * 0.755 if i in (0, 4, 5) else z

            web(
                "Belts.Lap",
                [
                    (s * 0.645, q, strap(0.701)),
                    (s * 0.668, q, strap(0.726)),
                    (s * 0.670, q, strap(0.755)),
                    (s * 0.65, q, strap(0.782)),
                    (s * 0.62, q, strap(0.80)),
                    (s * 0.584, q, strap(0.810)),
                    (s * 0.517, q - 0.009, strap(0.813)),
                    (s * 0.449, q - 0.027, strap(0.819)),
                    (s * 0.371, q - 0.053, strap(0.816)),
                ],
                0.033,
            )
            g.box(
                "Belts.Catch",
                black,
                (s * 0.355, q - 0.059, strap(0.82)),
                (0.043, 0.039, 0.016),
                s * 0.17,
            )
            g.box(
                "Belts.Button",
                red,
                (s * 0.352, q - 0.06, strap(0.82) + 0.009),
                (0.019, 0.022, 0.005),
                s * 0.17,
            )

    def dash():
        # The rear face of the front cowl. All controls face the driver.
        p = at(0, -2.312, 0)
        shell(
            "Cab.Dashboard",
            locker,
            p,
            [
                (0.347, 1.294, 0.111, 0.034),
                (0.389, 1.317, 0.113, 0.040),
                (0.697, 1.344, 0.125, 0.044),
                (0.802, 1.354, 0.132, 0.047),
                (0.858, 1.34, 0.130, 0.044),
                (0.900, 1.292, 0.122, 0.041),
                (0.915, 1.244, 0.101, 0.036),
            ],
        )
        fascia("Cab.DashTop", trim, p, 1.234, 0.116, 0.047, 0.905, 0.922)
        # The binnacle has a curved hood and an inclined glass face.
        hood = rear(0.342, -2.265, 0.941, 0.23)
        shell(
            "Cab.InstrumentHood",
            trim,
            hood,
            [
                (-0.068, 0.543, 0.218, 0.080),
                (-0.047, 0.581, 0.232, 0.088),
                (0.019, 0.587, 0.229, 0.086),
                (0.054, 0.575, 0.219, 0.076),
                (0.067, 0.547, 0.188, 0.071),
            ],
        )
        fascia("Cab.Binnacle", rubber, hood, 0.533, 0.177, 0.061, 0.056, 0.070)
        fascia("Cab.Instruments", display, hood, 0.496, 0.152, 0.049, 0.069, 0.072)

        def digit(cx, cy, h, t, depth, mat):
            # Tiny seven-segment numeral strokes in gauge-plane space.
            marks = (
                (0, 2, 2, 2),
                (2, 2, 2, 1),
                (2, 1, 2, 0),
                (2, 0, 0, 0),
                (0, 0, 0, 1),
                (0, 1, 0, 2),
                (0, 1, 2, 1),
            )
            code = (
                "abcdef",
                "bc",
                "abged",
                "abgcd",
                "fgbc",
                "afgcd",
                "afgcde",
                "abc",
                "abcdefg",
                "abfgcd",
            )[t]

            def pos(x, y):
                return hood(cx + (x - 1) * h * 0.24, cy + (y - 1) * h * 0.50, depth)

            for i, (a, b, c, d) in enumerate(marks):
                if "abcdefg"[i] in code:
                    g.rod("Cab.FacePrint", mat, pos(a, b), pos(c, d), h * 0.044, 5)

        for x, r in ((-0.049, 0.064), (0.085, 0.047)):
            g.rod("Cab.ClockRim", stud, hood(x, 0, 0.071), hood(x, 0, 0.076), r, 64)
            g.rod("Cab.ClockFace", rubber, hood(x, 0, 0.076), hood(x, 0, 0.079), r - 0.004, 64)
            for j in range(49):
                angle = pi * 1.19 - 1.38 * pi * j / 48
                if j % 4 == 0:
                    continue
                a, b = cos(angle), sin(angle)
                g.rod(
                    "Cab.DialMinors",
                    spec,
                    hood(x + a * r * 0.829, b * r * 0.829, 0.0792),
                    hood(x + a * r * 0.87, b * r * 0.87, 0.0792),
                    0.00035,
                    5,
                )
            for j in range(7):
                angle = pi * 1.19 - 1.38 * pi * j / 6
                a, b = cos(angle), sin(angle)
                val = str(j * 10 if x < 0 else j)
                for k, d in enumerate(val):
                    digit(
                        x + a * r * 0.593 + (k - (len(val) - 1) / 2) * r * 0.071,
                        b * r * 0.593,
                        0.101 * r,
                        int(d),
                        0.0794,
                        spec,
                    )
            # A neutral zeroed readout, not a manufacturer-specific decal.
            if x < 0:
                fascia(
                    "Cab.Readout",
                    display,
                    lambda a, b, t: hood(x + a, b - 0.025, t),
                    0.039,
                    0.012,
                    0.002,
                    0.079,
                    0.0797,
                )
                for j in range(5):
                    digit(x + 0.0064 * (j - 2), -0.025, 0.0072, 0, 0.080, petrol)
            for j in range(13):
                angle = pi * 1.19 - 1.38 * pi * j / 12
                a, b = cos(angle), sin(angle)
                g.rod(
                    "Cab.Graduations",
                    amber if j > 10 else spec,
                    hood(x + a * r * 0.77, b * r * 0.77, 0.080),
                    hood(x + a * r * 0.87, b * r * 0.87, 0.080),
                    0.001,
                    5,
                )
            g.rod(
                "Cab.Needle", red, hood(x, 0, 0.081), hood(x - r * 0.612, -r * 0.405, 0.081), 0.0017, 6
            )
            g.rod("Cab.Hub", alu, hood(x, 0, 0.080), hood(x, 0, 0.083), 0.0045, 10)
        for j in range(5):
            x = 0.157 + j * 0.013
            g.beam(
                "Cab.Battery",
                petrol if j < 4 else trim,
                hood(x, -0.016, 0.074),
                hood(x, 0.019, 0.074),
                0.009,
                0.004,
            )
        # Frame, terminals and cap of the electric charge gauge.
        for yy in (-0.021, 0.024):
            g.rod("Cab.ChargeFrame", stud, hood(0.149, yy, 0.074), hood(0.217, yy, 0.074), 0.0011, 8)
        for xx in (0.149, 0.217):
            g.rod("Cab.ChargeFrame", stud, hood(xx, -0.021, 0.074), hood(xx, 0.024, 0.074), 0.0011, 8)
        g.rod("Cab.ChargeFrame", stud, hood(0.221, -0.007, 0.074), hood(0.221, 0.010, 0.074), 0.0028, 8)
        # Small two-position switches and passenger grab rail on the cowl.
        for i in range(4):
            x = -0.051 - i * 0.054
            g.box("Cab.Switch", black, (x, -2.242, 0.803), (0.037, 0.031, 0.061))
            g.box("Cab.SwitchCap", (red if i == 0 else trim), (x, -2.221, 0.804), (0.027, 0.014, 0.042))
        for x in (-0.567, -0.278):
            g.rod("Cab.Grip", black, (x, -2.255, 0.796), (x, -2.18, 0.796), 0.014, 10)
        g.rod("Cab.Grip", black, (-0.579, -2.18, 0.796), (-0.266, -2.18, 0.796), 0.014, 12)
        g.rod("Cab.Grip", rubber, (-0.538, -2.18, 0.796), (-0.306, -2.18, 0.796), 0.019, 12)

    def steering():
        # A tilted steering shaft and its three-spoke wheel. The torus has
        # a continuous rim, an elliptical section and a raised centre pad.
        c, s = cos(TILT), sin(TILT)
        ox, oy, oz = WHEEL_ORIGIN

        def wheel(x, y, z):
            return (ox + x, oy + c * y + s * z, oz - s * y + c * z)

        g.rod("Cab.Column", black, wheel(0, 0, -0.75), wheel(0, 0, -0.315), 0.045, 16)
        g.rod("Cab.Column", trim, wheel(0, 0, -0.36), wheel(0, 0, -0.075), 0.052, 16)
        g.rod("Cab.ColumnRim", alu, wheel(0, 0, -0.122), wheel(0, 0, -0.112), 0.053, 16)
        g.rod("Cab.ColumnRim", rubber, wheel(0, 0, -0.078), wheel(0, 0, -0.039), 0.036, 16)
        g.rod("Cab.Stalk", black, wheel(-0.022, 0, -0.102), wheel(-0.136, 0.031, -0.11), 0.009, 8)
        g.rod(
            "Cab.Stalk", rubber, wheel(-0.104, 0.022, -0.107), wheel(-0.151, 0.036, -0.111), 0.016, 10
        )
        g.rod("Cab.Ignition", stud, wheel(0.045, 0, -0.162), wheel(0.058, 0, -0.162), 0.016, 12)
        g.rod("Cab.Ignition", black, wheel(0.055, 0, -0.162), wheel(0.086, 0, -0.162), 0.007, 8)
        g.box("Cab.Key", rubber, wheel(0.090, 0, -0.162), (0.024, 0.032, 0.014))
        n, m = 112, 24
        v = []
        f = []
        for i in range(n):
            a = tau * i / n
            for j in range(m):
                b = tau * j / m
                r = 0.187 + 0.0147 * cos(b)
                v.append(wheel(r * cos(a), r * sin(a), 0.0158 * sin(b)))
        for i in range(n):
            for j in range(m):
                p = i * m + j
                q = (i + 1) % n * m + j
                f.append((p, q, (i + 1) % n * m + (j + 1) % m, i * m + (j + 1) % m))
        g.mesh("Cab.WheelRim", rubber, v, f)
        # Recessed wrap joints and thumbgrip seams on both sides.
        for a in (0.37, -0.37, pi - 0.37, pi + 0.37):
            loop = [
                wheel(
                    (0.187 + 0.0148 * cos(b)) * cos(a),
                    (0.187 + 0.0148 * cos(b)) * sin(a),
                    0.01595 * sin(b),
                )
                for b in (tau * j / 20 for j in range(21))
            ]
            tube("Cab.Wrap", grain, loop, 0.00086, 6)
        for a in (0.07, pi - 0.07, pi * 1.50):
            x, y = cos(a), sin(a)
            g.beam(
                "Cab.WheelSpokes",
                black,
                wheel(0.044 * x, 0.044 * y, -0.021),
                wheel(0.19 * x, 0.19 * y, 0),
                0.029,
                0.016,
            )
        shell(
            "Cab.Horn",
            rubber,
            wheel,
            [
                (-0.059, 0.118, 0.072, 0.018),
                (-0.045, 0.139, 0.089, 0.025),
                (-0.004, 0.143, 0.089, 0.024),
                (0.004, 0.127, 0.078, 0.021),
            ],
        )
        g.rod("Cab.HornButton", trim, wheel(0, 0, 0.003), wheel(0, 0, 0.007), 0.021, 36)
        g.rod("Cab.HornButton", black, wheel(0, 0, 0.007), wheel(0, 0, 0.009), 0.017, 36)

        # Small embossed horn pictogram.
        def emboss(shape):
            tube(
                "Cab.HornMark",
                alu,
                [wheel(x * 0.001, y * 0.001, 0.00935) for x, y in shape],
                0.00048,
                6,
            )

        emboss([(-7, -5), (-2, -2), (4, -2), (4, 2), (-2, 2), (-7, 5), (-7, -5)])
        emboss([(-10, -3), (-11, 0), (-10, 3)])
        emboss([(7, -3), (8, 0), (7, 3)])

    def footwell():
        fascia("Cab.FloorMat", rubber, at(0.306, -2.153, 0), 0.454, 0.173, 0.029, 0.346, 0.353)
        for j in range(11):
            g.box("Cab.MatTread", black, (0.124 + 0.037 * j, -2.153, 0.354), (0.007, 0.154, 0.003))
        for x, w, h in ((0.20, 0.058, 0.143), (0.34, 0.091, 0.102)):
            p = rear(x, -2.136, 0.417, 0.83)
            g.rod("Cab.PedalPivot", black, (x, -2.218, 0.354), p(0, 0, -0.012), 0.013, 8)
            fascia("Cab.Pedal", black, p, w, h, 0.009, -0.014, 0.0, 3)
            fascia("Cab.Tread", rubber, p, w - 0.005, h - 0.005, 0.006, 0, 0.007, 3)
            for j in range(5):
                y = h * (j - 2) / 6
                g.rod("Cab.Tread", trim, p(-w * 0.396, y, 0.007), p(w * 0.396, y, 0.007), 0.002, 6)

    def mirror():
        # Mirror hangs below the roof rather than floating on the windscreen.
        g.box("Cab.MirrorMount", black, (0, -1.85, 1.98), (0.093, 0.047, 0.016))
        tube(
            "Cab.MirrorMount",
            black,
            [(0, -1.85, 1.977), (0, -1.85, 1.921), (0, -1.805, 1.869)],
            0.0095,
            10,
        )
        p = rear(0, -1.792, 1.864, -0.098)
        shell(
            "Cab.MirrorHousing",
            rubber,
            p,
            [
                (-0.028, 0.163, 0.046, 0.018),
                (-0.015, 0.201, 0.072, 0.022),
                (0.006, 0.219, 0.079, 0.021),
                (0.016, 0.217, 0.077, 0.021),
            ],
        )
        fascia("Cab.MirrorGlass", blue, p, 0.201, 0.063, 0.017, 0.015, 0.019)

    for i, y in enumerate(ROWS):
        pedestal(i, y)
        seat(i, y)
        if i < 5:
            backrest(i, y)
        rails(i, y)
    dash()
    steering()
    footwell()
    mirror()

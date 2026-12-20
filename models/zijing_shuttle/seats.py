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
PLACES = ((0.42, -0.38),) + ((0.42, 0.0, -0.42),) * (len(ROWS) - 1)


# Vehicle-local rest points for the handset, push-to-talk key and retractable lead.
MIC_ORIGIN = (-0.104, -2.229, 0.9385)


def _mic(u, v, t):
    # Face up on the service hatch. +u is the operator's left, +v the cord end.
    x, y, z = MIC_ORIGIN
    return (x + 0.8 * u + 0.6 * v, y - 0.6 * u + 0.8 * v, z - 0.014 + t)


MIC_PLUG = _mic(0, 0.079, 0.014)
MIC_REEL = (0.014, -2.152, 0.9385)
MIC_PTT = _mic(0.0305, -0.017, 0.014)
MIC_PRESS = (-0.0024, 0.0018, 0.0)
MIC_TX = _mic(0.014, -0.051, 0.031)
MIC_RX = _mic(0.005, -0.051, 0.031)


def build(g):
    upholstery = g.material("seat_charcoal", "#56595d", 0.57)
    bolster = g.material("seat_welt", "#393c40", 0.55)
    cushion_edge = g.material("seat_lower", "#292d32", 0.71)
    locker = g.material("seat_cabinet", "#e6e9e5", 0.40, 0.09)
    enamel = g.material("seat_enamel", "#f2f3ee", 0.34, 0.09)
    recess = g.material("seat_recess", "#9eaaa9", 0.61, 0.06)
    black = g.material("seat_iron", "#282d32", 0.32, 0.53)
    rubber = g.material("seat_rubber", "#141b21", 0.69)
    alu = g.material("seat_alloy", "#a4aeaf", 0.31, 0.67)
    stud = g.material("seat_bolt", "#c2c8c7", 0.20, 0.83)
    trim = g.material("seat_trim", "#828f97", 0.43, 0.17)
    red = g.material("seat_release", "#c92c29", 0.46)
    blue = g.material("seat_mirror", "#a9c4cd", 0.10, 0.92)
    gauge = g.material("seat_gauge", "#272933", 0.21, 0.04)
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

        if i == 0:
            # Paired front seats share a base. Follow its crown at the join.
            half = [(0.221, 0.766), (0.217, 0.779), (0.207, 0.790), (0.194, 0.797),
                    (0.165, 0.804), (0.128, 0.809), (0.071, 0.811)]
            seam = [center(0.02, -dy, z) for dy, z in half]
            seam += [center(0.02, dy, z) for dy, z in reversed(half)]
            tube("Benches.FrontJoin", cushion_edge, seam, 0.003, 10)
            for side in (-1, 1):
                for j in range(20):
                    a = -0.108 + j * 0.011
                    x = 0.02 + side * 0.007
                    z = 0.8115 - max(abs(a) - 0.071, 0) * 0.035
                    g.rod("Benches.Stitch", thread, center(x, a, z), center(x, a + 0.006, z), 0.00068, 6)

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

    def dash():
        # Lower bulkhead and projecting vinyl shelf. Individual access covers
        # leave a level surface for the right-hand passenger's payment decal.
        vinyl = g.material("cab_vinyl", "#bfc1c6", 0.53)
        fascia("Cab.Bulkhead", locker, at(0, -2.312, 0), 1.324, 0.137, 0.039, 0.345, 0.731)
        p = at(0, -2.260, 0)
        shell(
            "Cab.Dashboard",
            vinyl,
            p,
            [
                (0.700, 1.273, 0.206, 0.048),
                (0.716, 1.304, 0.244, 0.049),
                (0.732, 1.329, 0.260, 0.052),
                (0.858, 1.344, 0.266, 0.052),
                (0.886, 1.345, 0.264, 0.052),
                (0.904, 1.327, 0.253, 0.051),
                (0.920, 1.294, 0.233, 0.046),
            ],
        )
        fascia("Cab.DashSeam", trim, p, 1.346, 0.267, 0.053, 0.856, 0.859)
        for x, width in ((-0.395, 0.366), (-0.081, 0.225)):
            center = at(x, -2.262, 0)
            fascia("Cab.HatchSeal", grain, center, width + 0.003, 0.198, 0.019, 0.919, 0.922)
            fascia("Cab.Hatch", vinyl, center, width, 0.195, 0.018, 0.921, 0.9245)
            for k in (-1, 1):
                for j in (-1, 1):
                    f = at(x + k * (width / 2 - 0.017), -2.262 + j * 0.081, 0.9245)
                    g.rod("Cab.Fixing", stud, f(0, 0, -0.001), f(0, 0, 0.0016), 0.0062, 16)
                    for u, v in ((0.0035, 0), (0, 0.0035)):
                        g.rod("Cab.FixingSlot", grain, f(-u, -v, 0.0016), f(u, v, 0.0016), 0.0007, 5)
        # Curved instrument binnacle with analogue gauges and two rocker switches.
        hood = rear(0.342, -2.209, 0.988, 0.23)
        shell(
            "Cab.Visor",
            black,
            hood,
            [
                (-0.158, 0.459, 0.124, 0.056),
                (-0.116, 0.533, 0.194, 0.091),
                (-0.028, 0.563, 0.225, 0.098),
            ],
        )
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
        fascia("Cab.Instruments", gauge, hood, 0.496, 0.152, 0.049, 0.069, 0.072)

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
        for x, lamp in ((-0.244, petrol), (0.244, red)):

            def panel(a, b, t, x=x):
                return hood(x + a, b + 0.003, t)

            fascia("Cab.SwitchFrame", alu, panel, 0.040, 0.069, 0.006, 0.067, 0.074)
            fascia("Cab.Switch", black, panel, 0.035, 0.064, 0.004, 0.073, 0.077)

            def rocker(a, b, t):
                return panel(a, b, t + b * 0.14)

            fascia("Cab.SwitchCap", rubber, rocker, 0.026, 0.054, 0.004, 0.075, 0.083)
            fascia(
                "Cab.Pilot",
                lamp,
                lambda a, b, t: rocker(a, b + 0.014, t),
                0.019,
                0.013,
                0.002,
                0.082,
                0.084,
            )
        radio()

    def radio():
        # A slotted radio and a handheld microphone resting across the centre lid.
        face = rear(-0.077, -2.128, 0.792)
        fascia("Cab.RadioSurround", trim, face, 0.218, 0.093, 0.009, -0.009, 0.005)
        fascia("Cab.RadioBay", rubber, face, 0.206, 0.081, 0.006, 0.004, 0.008)
        fascia("Cab.Radio", black, face, 0.191, 0.061, 0.005, 0.007, 0.012)
        for j in range(9):
            u = 0.006 + j * 0.009
            g.rod("Cab.RadioGrille", rubber, face(u, -0.017, 0.012), face(u, 0.017, 0.012), 0.002, 6)
        for x in (-0.066, -0.026):
            g.rod("Cab.RadioDial", alu, face(x, 0, 0.012), face(x, 0, 0.015), 0.015, 18)
            g.rod("Cab.RadioDial", rubber, face(x, 0, 0.015), face(x, 0, 0.027), 0.012, 18)
            g.rod("Cab.RadioIndex", spec, face(x, 0.004, 0.027), face(x, 0.009, 0.027), 0.001, 6)
        g.rod("Cab.Jack", rubber, face(-0.092, 0, 0.011), face(-0.092, 0, 0.052), 0.008, 12)

        # Each movable piece has its own material/mesh pair. All Cab.Mic*
        # pieces travel with the handset, including the side key and lenses.
        mic = _mic
        ptt = g.material("mic_key", "#e77c37", 0.48)
        tx = g.material("glow_mic_tx", "#ff392a", 0.21)
        rx = g.material("glow_mic_rx", "#4cf994", 0.21)
        lcd = g.material("glow_mic_lcd", "#83ffe3", 0.26)
        glass = g.material("mic_display", "#0f2830", 0.16)

        def panel(u, v):
            return lambda x, y, t: mic(u + x, v + y, t)

        def dot(name, mat, u, v, start, end, radius, sides=16):
            g.rod(name, mat, mic(u, v, start), mic(u, v, end), radius, sides)

        shell(
            "Cab.MicCase",
            rubber,
            mic,
            [
                (0.000, 0.044, 0.114, 0.008),
                (0.002, 0.051, 0.122, 0.010),
                (0.006, 0.056, 0.127, 0.011),
                (0.023, 0.056, 0.127, 0.011),
                (0.027, 0.053, 0.124, 0.010),
                (0.028, 0.049, 0.122, 0.009),
            ],
        )
        fascia("Cab.MicSeam", grain, mic, 0.0564, 0.1274, 0.011, 0.011, 0.0125)
        fascia("Cab.MicPlate", alu, mic, 0.047, 0.119, 0.008, 0.027, 0.029)
        for u in (-0.019, 0.019):
            for v in (-0.054, 0.054):
                dot("Cab.MicFixing", black, u, v, 0.0288, 0.0294, 0.0014, 10)
                dot("Cab.MicFixing", stud, u, v, 0.0293, 0.0295, 0.0008, 6)

        # Moulded PTT on the left edge. Its ribs share the same moving mesh.
        def side(v, t, u):
            return mic(u, -0.017 + v, 0.014 + t)

        fascia("Cab.MicBezel", black, side, 0.044, 0.018, 0.005, 0.026, 0.029)
        shell(
            "Cab.MicPTT",
            ptt,
            side,
            [
                (0.027, 0.038, 0.013, 0.004),
                (0.032, 0.038, 0.013, 0.004),
                (0.033, 0.036, 0.011, 0.003),
            ],
            3,
        )
        for j in range(-3, 4):
            v = j * 0.004
            g.rod("Cab.MicPTT", ptt, side(v, -0.004, 0.033), side(v, 0.004, 0.033), 0.00065, 8)

        # Independent TX/RX lenses can retract behind their dark bezels.
        for u, lamp, mat in ((0.014, "Cab.MicTX", tx), (0.005, "Cab.MicRX", rx)):
            dot("Cab.MicBezel", black, u, -0.051, 0.028, 0.0305, 0.0037)
            dot(lamp, mat, u, -0.051, 0.030, 0.032, 0.0027)
        for i in range(7):
            angle = tau * i / 6
            u = -0.010 + (0.003 * cos(angle) if i else 0)
            v = -0.051 + (0.003 * sin(angle) if i else 0)
            dot("Cab.MicPorts", rubber, u, v, 0.0288, 0.0293, 0.00095, 8)

        # Example radio channel 01 and signal strength, read with the cord down.
        fascia("Cab.MicBezel", black, panel(0, -0.032), 0.042, 0.025, 0.004, 0.028, 0.031)
        fascia("Cab.MicDisplay", glass, panel(0, -0.032), 0.037, 0.020, 0.002, 0.030, 0.0313)
        for j in range(4):
            u, h = 0.015 - 0.003 * j, 0.003 + 0.0023 * j
            fascia("Cab.MicSignal", lcd, panel(u, -0.026 - h / 2), 0.0018, h, 0.0004, 0.0312, 0.0316, 2)
        for u in (0.001, -0.006, -0.014):
            fascia("Cab.MicDigits", lcd, panel(u, -0.032), 0.0016, 0.013, 0.0004, 0.0312, 0.0316, 2)
        for v in (-0.0386, -0.0254):
            fascia("Cab.MicDigits", lcd, panel(-0.0025, v), 0.0067, 0.0015, 0.0004, 0.0312, 0.0316, 2)

        # Loudspeaker louvers above the knurled volume wheel and paired keys.
        for j in range(-4, 5):
            y = 0.003 + j * 0.004
            width = 0.035 - 0.0005 * j * j
            fascia("Cab.MicGrille", rubber, panel(0, y), width, 0.0023, 0.001, 0.0288, 0.0295, 3)
            g.rod(
                "Cab.MicGrille",
                stud,
                mic(-width / 2, y + 0.0013, 0.029),
                mic(width / 2, y + 0.0013, 0.029),
                0.0004,
                6,
            )
        dot("Cab.MicVolume", black, 0.009, 0.038, 0.028, 0.031, 0.011, 28)
        dot("Cab.MicVolume", rubber, 0.009, 0.038, 0.031, 0.037, 0.008, 28)
        for j in range(18):
            a = j * tau / 18
            dot(
                "Cab.MicVolume",
                grain,
                0.009 + 0.008 * cos(a),
                0.038 + 0.008 * sin(a),
                0.031,
                0.0365,
                0.0006,
                6,
            )
        g.rod("Cab.MicIndex", spec, mic(0.010, 0.035, 0.037), mic(0.012, 0.0315, 0.037), 0.0007, 6)
        for v, mat in ((0.031, black), (0.045, red)):
            fascia("Cab.MicKey", mat, panel(-0.012, v), 0.014, 0.010, 0.004, 0.028, 0.032, 3)
            g.rod("Cab.MicIndex", spec, mic(-0.015, v, 0.032), mic(-0.009, v, 0.032), 0.0006, 6)
        g.rod("Cab.MicIndex", spec, mic(-0.012, 0.028, 0.032), mic(-0.012, 0.034, 0.032), 0.0006, 6)

        # Flexible boot and telescoping lead between the plug and fixed fairlead.
        g.rod("Cab.MicPlug", rubber, mic(0, 0.059, 0.014), MIC_PLUG, 0.0045, 14)
        for j in range(4):
            v = 0.063 + 0.004 * j
            g.rod(
                "Cab.MicPlug",
                grain,
                mic(0, v, 0.014),
                mic(0, v + 0.002, 0.014),
                0.0065 - j * 0.00045,
                14,
            )
        g.rod("Cab.CordFlex", rubber, MIC_REEL, MIC_PLUG, 0.0021, 10)
        anchor = at(*MIC_REEL)
        g.rod("Cab.CordDock", black, anchor(0, 0, -0.019), anchor(0, 0, -0.012), 0.011, 18)
        g.rod("Cab.CordDock", rubber, anchor(0, 0, -0.012), anchor(0, 0, 0.002), 0.005, 14)

        # The loose coils sit on the cover. The lead runs over the lip and
        # hangs clear of the lower console before entering the radio socket.
        coils = [
            (
                -0.052 + 0.051 * cos(i * tau / 32),
                -2.312 + 0.035 * sin(i * tau / 32),
                0.9266 + i * 0.00014,
            )
            for i in range(105)
        ]
        tube(
            "Cab.Cord",
            rubber,
            [
                MIC_REEL,
                (0.022, -2.155, 0.937),
                (0.026, -2.165, 0.933),
                (0.018, -2.183, 0.930),
                (0.001, -2.211, 0.927),
                *coils,
                (-0.011, -2.259, 0.943),
                (0.014, -2.195, 0.935),
                (0.031, -2.139, 0.925),
                (0.036, -2.110, 0.912),
                (0.040, -2.084, 0.860),
                (0.044, -2.055, 0.735),
                (0.041, -2.033, 0.672),
                (0.033, -2.021, 0.652),
                (0.022, -2.016, 0.652),
                (0.015, -2.015, 0.665),
                (0.013, -2.024, 0.731),
                (0.015, -2.045, 0.783),
                face(-0.092, 0, 0.052),
            ],
            0.0021,
            6,
        )

    def extinguisher():
        # Passenger-side footwell. The cylinder is retained against the bulkhead.
        p = at(-0.406, -2.190, 0.345)
        g.rod("Cab.FireBase", rubber, p(0, 0, 0), p(0, 0, 0.017), 0.055, 32)
        g.rod("Cab.FireBottle", red, p(0, 0, 0.012), p(0, 0, 0.232), 0.048, 36)
        # A domed shoulder beneath the brass valve.
        shell(
            "Cab.FireShoulder",
            red,
            p,
            [
                (0.230, 0.096, 0.096, 0.0479),
                (0.243, 0.091, 0.091, 0.0454),
                (0.253, 0.076, 0.076, 0.0379),
                (0.260, 0.032, 0.032, 0.0159),
            ],
            8,
        )
        for z, height, mat in ((0.046, 0.012, stud), (0.125, 0.045, enamel), (0.196, 0.016, alu)):
            g.rod("Cab.FireBand", mat, p(0, 0, z), p(0, 0, z + height), 0.049, 36)
        g.box("Cab.FireBracket", alu, p(0, -0.052, 0.204), (0.052, 0.020, 0.016))
        g.rod("Cab.FireValve", amber, p(0, 0, 0.258), p(0, 0, 0.285), 0.014, 18)
        g.rod("Cab.FireGauge", stud, p(-0.003, 0, 0.276), p(-0.003, 0.024, 0.276), 0.015, 20)
        g.rod("Cab.FireGauge", spec, p(-0.003, 0.024, 0.276), p(-0.003, 0.025, 0.276), 0.012, 20)
        g.rod("Cab.FireNeedle", black, p(-0.003, 0.025, 0.276), p(-0.009, 0.025, 0.283), 0.001, 6)
        for top in (0.270, 0.311):
            g.beam("Cab.FireLever", red, p(0, 0, 0.284), p(0.077, 0, top), 0.018, 0.008)
        tube(
            "Cab.FireHose",
            rubber,
            [
                p(-0.011, 0, 0.274),
                p(-0.045, 0, 0.277),
                p(-0.064, 0, 0.258),
                p(-0.069, 0, 0.219),
                p(-0.060, 0, 0.107),
            ],
            0.006,
            10,
        )
        g.rod("Cab.FireNozzle", black, p(-0.060, 0, 0.115), p(-0.058, 0, 0.079), 0.010, 10)

    def steering():
        # A tilted steering shaft and its three-spoke wheel. The torus has
        # a continuous rim, an elliptical section and a raised centre pad.
        c, s = cos(TILT), sin(TILT)
        ox, oy, oz = WHEEL_ORIGIN

        def wheel(x, y, z):
            return (ox + x, oy + c * y + s * z, oz - s * y + c * z)

        g.rod("Cab.Column", black, wheel(0, 0, -0.75), wheel(0, 0, -0.315), 0.045, 16)
        # Stationary moulded column shroud, stalk, ignition barrel and key.
        ivory = g.material("cab_column", "#dcd8bf", 0.44)
        shell(
            "Cab.ColumnCover",
            ivory,
            wheel,
            [
                (-0.38, 0.131, 0.126, 0.047),
                (-0.36, 0.162, 0.159, 0.054),
                (-0.202, 0.181, 0.192, 0.056),
                (-0.121, 0.176, 0.171, 0.063),
                (-0.083, 0.144, 0.139, 0.058),
                (-0.076, 0.114, 0.116, 0.049),
            ],
        )
        fascia("Cab.ColumnJoint", grain, wheel, 0.181, 0.190, 0.058, -0.185, -0.183)
        g.rod("Cab.ColumnRim", alu, wheel(0, 0, -0.079), wheel(0, 0, -0.071), 0.049, 32)
        g.rod("Cab.ColumnRim", rubber, wheel(0, 0, -0.072), wheel(0, 0, -0.039), 0.036, 32)
        g.rod("Cab.Stalk", black, wheel(-0.056, 0, -0.114), wheel(-0.136, 0.033, -0.11), 0.009, 12)
        g.rod(
            "Cab.Stalk", rubber, wheel(-0.104, 0.020, -0.112), wheel(-0.161, 0.044, -0.110), 0.016, 16
        )
        for j in range(3):
            x, y = -0.147 - 0.004 * j, 0.038 + 0.0017 * j
            g.rod(
                "Cab.StalkBand",
                grain,
                wheel(x, y, -0.110),
                wheel(x - 0.002, y + 0.001, -0.110),
                0.0165,
                16,
            )
        g.rod(
            "Cab.Ignition", stud, wheel(-0.074, 0.040, -0.171), wheel(-0.101, 0.040, -0.171), 0.018, 20
        )
        g.rod(
            "Cab.Ignition", black, wheel(-0.101, 0.040, -0.171), wheel(-0.117, 0.040, -0.171), 0.010, 16
        )
        fascia(
            "Cab.Key",
            rubber,
            lambda u, v, t: wheel(-0.125 + u, 0.040 + t, -0.171 - v),
            0.025,
            0.033,
            0.006,
            -0.006,
            0.006,
        )
        tube(
            "Cab.KeyRing",
            stud,
            [
                wheel(-0.131, 0.040 + 0.012 * cos(a * tau / 20), -0.191 + 0.012 * sin(a * tau / 20))
                for a in range(21)
            ],
            0.001,
            5,
        )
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

            def spoke(u, v, t, x=x, y=y):
                return wheel(t * x - u * y, t * y + u * x, v + (t - 0.185) * 0.14)

            shell(
                "Cab.WheelSpokes",
                black,
                spoke,
                [
                    (0.037, 0.058, 0.027, 0.009),
                    (0.075, 0.051, 0.023, 0.008),
                    (0.139, 0.031, 0.017, 0.006),
                    (0.185, 0.043, 0.021, 0.008),
                ],
                3,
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

    def checker_plate():
        # Continue the alternating front step tread across the exposed deck.
        # Each pressed lozenge has a short raised ridge and a chamfer at either end.
        deck = g.material("cab_checker", "#d0d3cf", 0.31, 0.68)
        aisles = [(-2.230, -2.072, -0.490, 0.063), (-2.045, ROWS[0] - 0.219, -0.418, 0.418)]
        for i in range(4):
            aisles.append(
                (max(-1.196, ROWS[i] + 0.223), min(1.311, ROWS[i + 1] - 0.223), -0.694, 0.694)
            )
        # Narrow central floor continues between the wheel housings.
        aisles.extend(
            [(ROWS[0] + 0.223, -1.225, -0.419, 0.419), (1.340, ROWS[4] - 0.223, -0.521, 0.521)]
        )
        faces = [(0, 1, 4), (1, 2, 5, 4), (2, 3, 5), (3, 0, 4, 5), (3, 2, 1, 0)]
        for y0, y1, x0, x1 in aisles:
            for i in range(1 + int((x1 - x0) / 0.029)):
                for j in range(1 + int((y1 - y0) / 0.039)):
                    x, y = x0 + 0.029 * i, y0 + 0.039 * j
                    k = -1 if (i + j) % 2 else 1
                    points = [
                        (x + u - k * v, y + v + k * u, 0.3449 + h)
                        for u, v, h in (
                            (0.011, 0, 0),
                            (0, 0.0034, 0),
                            (-0.011, 0, 0),
                            (0, -0.0034, 0),
                            (0.006, 0, 0.0026),
                            (-0.006, 0, 0.0026),
                        )
                    ]
                    g.mesh("Cab.CheckerPlate", deck, points, faces)

    def footwell():
        checker_plate()
        extinguisher()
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

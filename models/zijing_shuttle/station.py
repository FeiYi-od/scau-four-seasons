# SPDX-License-Identifier: GPL-3.0-only
"""Tai Shan 9 stop for the SCAU electric shuttle, as introduced in 2023.

Reference: https://m.thepaper.cn/newsDetail_forward_25650057
https://imagepphcloud.thepaper.cn/pph/image/282/437/218.jpg
https://imagepphcloud.thepaper.cn/pph/image/282/437/204.jpg
The reverse mounts and measurements are inferred. The small-print area
retains the route names only. No fare, schedule, or machine-readable code.
"""

from math import cos, sin, pi, tau

X, Y = -2.274, -1.549
BASE, POLE_TOP = 0.140, 4.800
FACE = Y - 0.130
WHITE, TEAL, ORANGE, INK = "station_white", "station_teal", "station_orange", "station_ink"
STOPS = ("泰山九栋", "教四", "经管学院", "教六", "西南门")
DOTS = tuple(-0.168 + 0.069 * i for i in range(5))

# Front of the panel faces -Y. Characters are centered on each given origin.
TEXTS = [
    ("泰山九栋站", (X, FACE - 0.003, 2.169), 0.560, 0.115, WHITE),
    ("校园紫荆小巴", (X, FACE - 0.003, 2.010), 0.396, 0.044, TEAL),
    ("4", (X - 0.369, FACE - 0.003, 1.852), 0.101, 0.151, WHITE),
    ("泰山线", (X + 0.302, FACE - 0.003, 1.897), 0.141, 0.039, WHITE),
    ("往西南门", (X + 0.303, FACE - 0.003, 1.815), 0.153, 0.035, WHITE),
]
for _i, _stop in enumerate(STOPS):
    for _j, _name in enumerate(_stop):
        TEXTS.append(
            (
                _name,
                (X + DOTS[_i], FACE - 0.003, 1.878 - 0.031 * _j),
                0.026,
                0.026,
                ORANGE if _i == 0 else INK,
            )
        )


def build(g):
    g.material(WHITE, "#f8f6ef", 0.45, 0.012)
    g.material(TEAL, "#007e86", 0.44, 0.012)
    g.material(INK, "#294053", 0.6, 0.008)
    g.material(ORANGE, "#f18836", 0.46, 0.018)
    pale = g.material("station_ivory", "#e7eeed", 0.5, 0.037)
    frame = g.material("station_frame", "#afbcc0", 0.4, 0.55)
    rubber = g.material("station_seal", "#44515a", 0.53, 0.08)
    blue = g.material("station_blue", "#237fb7", 0.48, 0.26)
    blue_dark = g.material("station_collar", "#296997", 0.49, 0.29)
    line = g.material("station_route", "#c55a23", 0.47)

    # Diameter tapers slightly towards the lantern arm. A ring flange
    # with exposed bolt heads rises from the planting pocket.
    def shaft(a, b, ra, rb, mat):
        n = 48
        v = [
            (X + r * cos(i * tau / n), Y + r * sin(i * tau / n), z)
            for z, r in ((a, ra), (b, rb))
            for i in range(n)
        ]
        f = [tuple(reversed(range(n))), tuple(range(n, 2 * n))]
        f.extend((i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n))
        g.mesh("SignPost", mat, v, f)

    shaft(BASE, 0.160, 0.14, 0.14, blue_dark)
    shaft(0.160, 0.218, 0.097, 0.081, blue_dark)
    shaft(0.218, POLE_TOP, 0.081, 0.046, blue)
    for i in range(4):
        a = pi * 0.25 + i * pi * 0.5
        x, y = X + 0.114 * cos(a), Y + 0.114 * sin(a)
        g.rod("Anchors", frame, (x, y, 0.16), (x, y, 0.167), 0.015, 12)
        g.rod("Anchors", rubber, (x, y, 0.167), (x, y, 0.182), 0.011, 6)
    for z in (1.836, 2.167):
        # Clamp bands behind the sign and two backing rails.
        shaft(z - 0.021, z + 0.021, 0.073, 0.073, frame)
        g.box("Mounts", blue_dark, (X, Y - 0.072, z), (0.126, 0.04, 0.068))
        g.box("Mounts", frame, (X, Y - 0.094, z), (0.694, 0.026, 0.038))
        for s in (-1, 1):
            g.box("Mounts", frame, (X + 0.085 * s, Y - 0.043, z), (0.012, 0.087, 0.054))
            for d in (0.085, 0.286):
                g.rod("Mounts", rubber, (X + d * s, Y - 0.091, z), (X + d * s, Y - 0.073, z), 0.008, 6)

    # Radius corners are actual contours. Each printable front is a single
    # layer with the same face coordinate, free of superimposed coplanar ink.
    def panel(mat, x0, x1, z0, z1, radii, y=FACE, t=0.005, part="StopPlate"):
        pts = []
        for j, (u, v, r) in enumerate(
            ((x1, z0, radii[0]), (x1, z1, radii[1]), (x0, z1, radii[2]), (x0, z0, radii[3]))
        ):
            if r == 0:
                pts.append((X + u, v))
                continue
            a = (j - 1) * pi / 2
            a1 = a + pi / 4
            xmid, zmid = X + u - r * (1 if cos(a1) > 0 else -1), v - r * (1 if sin(a1) > 0 else -1)
            for i in range(9):
                th = a + i * pi / 16
                pts.append((xmid + r * cos(th), zmid + r * sin(th)))
        n = len(pts)
        vertices = [(u, depth, v) for depth in (y, y + t) for u, v in pts]
        faces = [tuple(range(n)), tuple(reversed(range(n, 2 * n)))]
        faces.extend((n + i, n + (i + 1) % n, (i + 1) % n, i) for i in range(n))
        g.mesh(part, mat, vertices, faces)

    panel(frame, -0.403, 0.403, 1.960, 2.285, (0.005, 0.056, 0.056, 0.005), FACE + 0.005, 0.019)
    panel(TEAL, -0.400, 0.400, 2.057, 2.282, (0, 0.053, 0.053, 0))
    panel(pale, -0.400, 0.400, 1.962, 2.057, (0.003, 0, 0, 0.003))
    # The top drip edge turns down on both sides, leaving the rounded
    # green corners intact.
    panel(
        WHITE, -0.352, 0.352, 2.281, 2.291, (0.003, 0.003, 0.003, 0.003), FACE - 0.021, 0.086, "DripCap"
    )
    g.box("DripCap", frame, (X, FACE + 0.049, 2.274), (0.672, 0.009, 0.022))
    g.box("DripCap", WHITE, (X, FACE - 0.017, 2.28), (0.679, 0.007, 0.008))
    panel(frame, -0.470, 0.417, 1.744, 1.960, (0.012, 0.012, 0.098, 0.098), FACE + 0.005, 0.019)
    panel(ORANGE, -0.467, -0.305, 1.747, 1.957, (0, 0, 0.096, 0.096))
    panel(WHITE, -0.305, 0.155, 1.747, 1.957, (0, 0, 0, 0))
    panel(ORANGE, 0.155, 0.414, 1.747, 1.957, (0.009, 0.009, 0, 0))

    def dot(x, z, r, m, y=FACE - 0.0018):
        g.rod("Wayfinding", m, (X + x, y, z), (X + x, FACE + 0.0003, z), r, 20)

    def stroke(x, z, u, v, width, m, y=FACE - 0.0015):
        g.beam("Wayfinding", m, (X + x, y, z), (X + u, y, v), 0.0009, width)

    # Slim divider and forward arrows on the left of the station list.
    g.box("Wayfinding", pale, (X - 0.221, FACE - 0.0006, 1.852), (0.002, 0.0014, 0.162))
    for za in (1.842, 1.878):
        for s in (-1, 1):
            stroke(-0.279, za + s * 0.014, -0.253, za, 0.007, ORANGE)
    z = 1.921
    g.box(
        "Wayfinding",
        ORANGE,
        (X + (DOTS[-1] + DOTS[0]) / 2, FACE - 0.0005, z),
        (DOTS[-1] - DOTS[0], 0.0015, 0.004),
    )
    for i, x in enumerate(DOTS):
        dot(x, z, 0.015 if i == 0 else 0.010, line)
        dot(x, z, 0.007 if i == 0 else 0.005, WHITE, FACE - 0.0026)
        if i == 0:
            dot(x, z, 0.004, INK, FACE - 0.0033)
    # Two pictograms: a vehicle and a right arrow.
    panel(WHITE, 0.174, 0.213, 1.882, 1.915, (0.006,) * 4, FACE - 0.0012, 0.0014, "Wayfinding")
    panel(ORANGE, 0.178, 0.209, 1.895, 1.911, (0.003,) * 4, FACE - 0.0022, 0.0012, "Wayfinding")
    for x in (0.181, 0.206):
        dot(x, 1.888, 0.0029, ORANGE, FACE - 0.0024)
        g.box("Wayfinding", WHITE, (X + x, FACE - 0.001, 1.881), (0.006, 0.002, 0.008))
    g.box("Wayfinding", WHITE, (X + 0.192, FACE - 0.001, 1.815), (0.039, 0.002, 0.006))
    for s in (-1, 1):
        stroke(0.195, 1.815 + s * 0.015, 0.211, 1.815, 0.006, WHITE)

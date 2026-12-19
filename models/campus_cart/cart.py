# SPDX-License-Identifier: GPL-3.0-only
"""Compact black campus trolley. Design all profiles in mm, output meshes in m."""

from math import sin, cos, tau
from collections import defaultdict
from mathutils import Vector

# Linear RGB, roughness and metal fraction
FINISH = {
    "Carbon": ((0.013, 0.016, 0.020), 0.285, 0.42),
    "Wire": ((0.019, 0.022, 0.025), 0.255, 0.49),
    "Chrome": ((0.60, 0.64, 0.68), 0.175, 1.0),
    "Zinc": ((0.455, 0.478, 0.48), 0.265, 0.92),
    "Rubber": ((0.010, 0.012, 0.015), 0.55, 0.0),
    "Grip": ((0.023, 0.027, 0.031), 0.44, 0.0),
    "Nylon": ((0.057, 0.064, 0.068), 0.345, 0.1),
    "Gunmetal": ((0.073, 0.085, 0.093), 0.305, 0.78),
}
PIVOTS = {"FL": (259, 141, -13), "FR": (259, -141, -5), "RL": (-305, 199, 4), "RR": (-305, -199, 12)}


class Parts:
    """Build separate material meshes per moving part."""

    def __init__(self):
        self.groups = defaultdict(lambda: ([], []))

    def mesh(self, label, mat, vs, fs):
        v, f = self.groups[label, mat]
        base = len(v)
        v.extend([tuple(c * 0.001 for c in p) for p in vs])
        f.extend([tuple(base + i for i in face) for face in fs])

    def slab(self, label, mat, poly, low, high, side=False):
        n = len(poly)
        vs = [(x, -h, y) if side else (x, y, h) for h in (low, high) for x, y in poly]
        fs = [tuple(reversed(range(n))), tuple(range(n, n * 2))]
        fs.extend((i, (i + 1) % n, (i + 1) % n + n, i + n) for i in range(n))
        self.mesh(label, mat, vs, fs)

    def skin(self, label, mat, rings, loop=False):
        n = len(rings[0])
        m = len(rings)
        fs = []
        for i in range(m if loop else m - 1):
            a, b = i * n, (i + 1) % m * n
            fs.extend((a + j, a + (j + 1) % n, b + (j + 1) % n, b + j) for j in range(n))
        if not loop:
            fs.extend([tuple(reversed(range(n))), tuple(range((m - 1) * n, m * n))])
        self.mesh(label, mat, [p for ring in rings for p in ring], fs)

    def lathe(self, label, mat, center, profile, axis="Z", n=40, loop=False):
        x, y, z = center
        trig = [(cos(tau * i / n), sin(tau * i / n)) for i in range(n)]
        rings = []
        for h, r in profile:
            if axis == "Z":
                ring = [(x + r * c, y + r * s, z + h) for c, s in trig]
            else:
                ring = [(x + r * c, y + h, z - r * s) for c, s in trig]
            rings.append(ring)
        self.skin(label, mat, rings, loop)

    def tube(self, label, mat, pts, r, fillet=0, n=16, loop=False, steps=8):
        pts = [Vector(p) for p in pts]
        path = []
        for i, p in enumerate(pts):
            if not fillet or (not loop and i in (0, len(pts) - 1)):
                path.append(p)
                continue
            a, b = pts[i - 1] - p, pts[(i + 1) % len(pts)] - p
            d = min(a.length * 0.48, b.length * 0.48, fillet)
            a, b = a.normalized() * d, b.normalized() * d
            for j in range(steps + 1):
                t = j / steps
                path.append(p + a * (1 - t) ** 2 + b * t * t)
        rings = []
        u = None
        for i, p in enumerate(path):
            a = (p - path[i - 1]).normalized() if loop or i else Vector()
            b = (path[(i + 1) % len(path)] - p).normalized() if loop or i < len(path) - 1 else Vector()
            w = (a + b).normalized()
            if u is None:
                u = w.orthogonal().normalized()
            u = (u - w * w.dot(u)).normalized()
            v = w.cross(u)
            rings.append(
                [p + u * (r * cos(tau * j / n)) + v * (r * sin(tau * j / n)) for j in range(n)]
            )
        self.skin(label, mat, rings, loop)


def frame(g):
    # Tapered base with bent continuous front rail.
    g.tube(
        "Chassis",
        "Carbon",
        [(-305, -199, 118), (294, -137, 118), (294, 137, 118), (-305, 199, 118)],
        11.7,
        48,
        32,
        steps=12,
    )
    for s in (-1, 1):
        y = 199 * s
        g.tube(
            "Uprights",
            "Carbon",
            [(-305, y, 113), (-305, y, 205), (-61, y, 297), (-222, y, 923), (-355, y, 923)],
            12.8,
            52,
            32,
            steps=14,
        )
        g.tube(
            "Uprights", "Carbon", [(-125, y, 531), (25, 177 * s, 531), (134, 160 * s, 532)], 9.5, 21, 24
        )
        g.tube("Side plugs", "Grip", [(125, 161 * s, 531), (137, 159.5 * s, 531)], 9.95, n=32)
        g.tube(
            "Side braces",
            "Carbon",
            [(-94, y, 423), (-24, 185 * s, 495), (55, 173 * s, 531)],
            5.5,
            17,
            16,
        )
        g.tube(
            "Shelf",
            "Wire",
            [(-222, 191 * s, 118), (-152, 163 * s, 147), (234, 123 * s, 147), (272, 140 * s, 118)],
            4,
            16,
        )
        g.tube(
            "Rail caps",
            "Grip",
            [(-332, y, 923), (-425, y, 923), (-425, 148 * s, 923)],
            16.3,
            34,
            32,
            steps=16,
        )
        g.tube("Rail collars", "Gunmetal", [(-337, y, 923), (-328, y, 923)], 16.5, n=32)
        for x in (-356, -350, -344):
            g.tube("Rail collars", "Grip", [(x, y, 923), (x + 2, y, 923)], 16.85, n=32)
        g.tube("Handle clamp", "Chrome", [(-425, 148 * s, 923), (-425, 153 * s, 923)], 16.75, n=36)
        g.lathe("Button screws", "Zinc", (-365, y, 923), [(14, 4.5), (16.4, 4.5), (17.3, 3.9)], n=24)
        g.lathe("Button screws", "Gunmetal", (-365, y, 923), [(17.2, 2), (17.45, 2)], n=6)
        g.tube("Eye bolts", "Zinc", [(-183, 181 * s, 771), (-183, 214 * s, 771)], 5.3, n=24)
        g.tube("Eye bolts", "Zinc", [(-183, 211 * s, 771), (-183, 216 * s, 771)], 8.1, n=6)
        g.tube("Eye bolts", "Gunmetal", [(-183, 211 * s, 771), (-183, 213 * s, 771)], 9.4, n=24)
    g.tube("Handle", "Chrome", [(-425, -148, 923), (-425, 148, 923)], 15, n=48)
    for x in (-166, -58, 57, 156, 238):
        y = 147 - 0.105 * x
        g.tube("Shelf", "Wire", [(x, -y, 147), (x, y, 147)], 3.9)
    for i in range(-3, 4):
        g.tube("Shelf", "Wire", [(-166, i * 44, 152), (238, i * 34, 152)], 2.75)
    g.tube(
        "Shelf",
        "Carbon",
        [(-186, -186, 118), (-171, -150, 139), (-171, 150, 139), (-186, 186, 118)],
        6.5,
        15,
    )
    for x, y in ((-122, 199), (124, 161)):
        g.tube("Cradle", "Carbon", [(x, -y, 531), (x, y, 531)], 9.5, n=24)


def basket(g):
    # The curved basket mouth is wider at the rear. Bent one-piece U ribs run under the floor.
    for z, r in ((550, 4), (591, 2.7), (662, 2.6), (731, 2.7), (771, 5.2)):
        t = (z - 550) / 221
        a, b, w, v = -173 - 10 * t, 302 + 37 * t, 174 + 12 * t, 135 + 14 * t
        g.tube("Basket belts", "Wire", [(a, -w, z), (b, -v, z), (b, v, z), (a, w, z)], r, 27, 20, True)
    for i in range(19):
        t = (i + 1) / 20
        x, y = -173 + 475 * t, 171 - 39 * t
        X, Y = -183 + 522 * t, 183 - 37 * t
        g.tube(
            "Basket ribs",
            "Wire",
            [(X, -Y, 771), (x, -y, 550), (x, y, 550), (X, Y, 771)],
            1.82,
            17,
            12,
            steps=6,
        )
    for i in range(-6, 7):
        g.tube(
            "Basket runners",
            "Wire",
            [(-173, 25 * i, 547), (299, 19.3 * i, 547), (336, 21.5 * i, 771)],
            1.7,
            13,
            12,
            steps=6,
        )
    for s in (-1, 1):
        g.tube(
            "Basket bumpers",
            "Grip",
            [(290, 152 * s, 771), (339, 149 * s, 771), (339, 99 * s, 771)],
            9.1,
            27,
            24,
            steps=12,
        )
        g.tube("Basket corners", "Carbon", [(339, 136 * s, 771), (302, 122 * s, 550)], 4, n=18)
        g.tube("Basket corners", "Carbon", [(-183, 173 * s, 771), (-173, 161 * s, 550)], 4, n=18)
        g.tube("Basket hinge", "Zinc", [(-183, 112 * s, 771), (-183, 146 * s, 771)], 7.3, n=24)
        for x in (-122, 124):
            y = 137.5 - x * 0.072
            g.tube("Welds", "Carbon", [(x, s * y, 536), (x, s * y, 547)], 5.8, n=20)
            g.tube(
                "Clamp",
                "Gunmetal",
                [
                    (x - 8, s * y, 548),
                    (x - 8, s * y, 530),
                    (x - 8, s * (y - 13), 519),
                    (x + 8, s * (y - 13), 519),
                    (x + 8, s * y, 530),
                    (x + 8, s * y, 548),
                ],
                2.2,
                7,
                n=12,
            )
            g.tube("Clamp", "Zinc", [(x - 12, s * y, 549), (x + 12, s * y, 549)], 2.8, n=16)
    # Rear panel hangs inside the rim. Its pivot is independent for editing.
    g.tube(
        "Flap.frame",
        "Wire",
        [(-183, -129, 771), (-164, -159, 558), (-164, 159, 558), (-183, 129, 771)],
        3.45,
        15,
        18,
    )
    for z in (600, 679, 740):
        t = (z - 558) / 213
        x, y = -164 - 19 * t, 159 - 30 * t
        g.tube("Flap.frame", "Wire", [(x, -y, z), (x, y, z)], 2.35)
    for i in range(-4, 5):
        g.tube("Flap.mesh", "Wire", [(-162, i * 30, 558), (-180, i * 25, 771)], 1.85, n=12)


def caster(g, key):
    """Local positions with a 25 mm caster trail. Wheel rotates about local Y."""
    mount = key + ".Fork"
    wheel = key + ".Tire"
    center = (-25, 0, 38)
    g.lathe(mount, "Zinc", (0, 0, 0), [(121, 9), (131, 9), (132.2, 8)], n=6)
    g.lathe(
        mount,
        "Zinc",
        (0, 0, 0),
        [
            (91, 15),
            (91.5, 18),
            (95, 18),
            (96, 16),
            (98, 16),
            (99, 18),
            (102, 18),
            (103, 16),
            (104, 11),
            (109, 11),
        ],
    )
    g.lathe(mount, "Gunmetal", (0, 0, 0), [(96, 16.2), (98, 16.2)])
    g.lathe(mount, "Gunmetal", (0, 0, 0), [(103.5, 12), (104, 13.3), (108, 13.3), (109, 12)])
    g.lathe(
        mount,
        "Carbon",
        (0, 0, 0),
        [(108.5, 11), (109, 13.7), (110, 14.5), (116, 14.5), (117, 13.9), (118.5, 12.6)],
    )
    g.lathe(mount, "Zinc", (0, 0, 0), [(104.8, 13.4), (105.3, 13.8), (106.8, 13.8), (107.2, 13.4)])
    g.slab(key + ".Plate", "Chrome", [(-21, -18), (18, -18), (18, 18), (-21, 18)], 86, 91)
    for s in (-1, 1):
        fork = [
            (-38, 38),
            (-37.56, 34.64),
            (-36.26, 31.5),
            (-34.19, 28.81),
            (-31.5, 26.74),
            (-28.36, 25.44),
            (-25, 25),
            (-21.64, 25.44),
            (-18.5, 26.74),
            (-15.81, 28.81),
            (-13.74, 31.5),
            (17, 81),
            (17, 89),
            (-20, 89),
            (-22, 78),
        ]
        y = 16 * s
        g.slab(key + ".Plate", "Zinc", fork, y - 1.65, y + 1.65, True)
        g.tube(mount, "Zinc", [(-25, 13 * s, 38), (-25, 19 * s, 38)], 9.2, n=32)
        g.tube(mount, "Chrome", [(-25, 18 * s, 38), (-25, 23 * s, 38)], 7.8, n=6)
        g.tube(mount, "Gunmetal", [(-25, 22 * s, 38), (-25, 23.3 * s, 38)], 4.1, n=24)
        g.tube(mount, "Chrome", [(-25, 23 * s, 38), (-25, 24.2 * s, 38)], 3.7, n=24)
        g.tube(mount, "Chrome", [(-14, 17 * s, 58), (-2, 17 * s, 79)], 1.9, n=12)
        g.tube(mount, "Zinc", [(-14, 17 * s, 58), (-14, 19 * s, 58)], 1.92, n=20)
        g.tube(mount, "Zinc", [(-2, 17 * s, 79), (-2, 19 * s, 79)], 1.92, n=20)
        g.tube(mount, "Gunmetal", [(-25, 17.75 * s, 38), (-25, 18.08 * s, 38)], 9.45, n=40)
        g.tube(mount, "Zinc", [(-25, 18 * s, 38), (-25, 18.85 * s, 38)], 8.8, n=40)
        g.tube(mount, "Gunmetal", [(-25, 24.1 * s, 38), (-25, 24.35 * s, 38)], 1.85, n=6)
        g.lathe(
            wheel,
            "Rubber",
            center,
            [(s * 11.9, 32), (s * 12.3, 32), (s * 12.3, 31.3), (s * 11.9, 31.3)][::s],
            "Y",
            64,
            True,
        )
        g.lathe(
            wheel,
            "Gunmetal",
            center,
            [(s * 9, 21), (s * 10.8, 21), (s * 11, 20), (s * 11, 17), (s * 9, 17)][::s],
            "Y",
            48,
            True,
        )
    g.lathe(
        wheel,
        "Nylon",
        center,
        [
            (-13, 10),
            (-12, 12),
            (-9.6, 12),
            (-9.6, 25),
            (-8, 27),
            (8, 27),
            (9.6, 25),
            (9.6, 12),
            (12, 12),
            (13, 10),
        ],
        "Y",
        56,
    )
    profile = [
        (-11, 25),
        (-12, 28),
        (-12, 34),
        (-11, 36),
        (-9, 37.6),
        (-7, 38),
        (-3, 38),
        (-2.6, 37.2),
        (-2.1, 38),
        (2.1, 38),
        (2.6, 37.2),
        (3, 38),
        (7, 38),
        (9, 37.6),
        (11, 36),
        (12, 34),
        (12, 28),
        (11, 25),
    ]
    g.lathe(wheel, "Rubber", center, profile, "Y", 64, True)

# SPDX-License-Identifier: GPL-3.0-only
"""Column fittings at 00:30–00:33, 00:50, 06:15, and 06:40.

The upper floor has a separate low extinguisher case and an exposed cast
branch. The glazing, couplings and fittings behind the printed notice
are reconstructed by eye. The notice diagram is illustrative, not a copy
of a real inspection record or operating instructions.
"""

from functools import lru_cache
from math import cos, pi, sin, tau

from common import glass, label, mat, mesh, obj
from mathutils import Vector


class Fittings:
    """Build each variant once. Coordinates relative to the column face."""

    def __init__(self):
        self.red = mat("消火栓 · 烤漆", "#b2202a", 0.34, 0.22, 0.032)
        self.pipe = mat("消火栓 · 铸管红漆", "#98232a", 0.46, 0.24, 0.062)
        self.ink = mat("消火栓 · 密封条", "#302d2c", 0.58)
        self.dark = mat("消火栓 · 暗槽", "#551e24", 0.52, 0.17)
        self.silver = mat("消火栓 · 银灰铝", "#caccc8", 0.29, 0.65, 0.025)
        self.metal = mat("消火栓 · 镀锌", "#908c84", 0.39, 0.72)
        self.white = mat("消火栓 · 白丝印", "#fff9e8", 0.41)
        self.paper = mat("消火栓 · 标贴", "#cd1b2c", 0.51)
        self.brass = mat("消火栓 · 黄铜", "#c99455", 0.33, 0.7)
        self.blue = mat("消火栓 · 铭牌", "#2a6487", 0.49, 0.32)
        self.clear = glass("消火栓 · 灰玻", "#8e9c98", 0.22, 0.12)
        self.surfaces = []
        self.faces = []
        self.vertices = []
        self.indices = []
        self.smooth = []
        self.texts = []

    def surface(self, finish, points, faces, smooth=0):
        if finish not in self.surfaces:
            self.surfaces.append(finish)
        mid = self.surfaces.index(finish)
        start = len(self.vertices)
        self.vertices.extend(points)
        for j, face in enumerate(faces):
            self.faces.append(tuple(start + k for k in face))
            self.indices.append(mid)
            self.smooth.append(j < smooth)

    def box(self, finish, x, y, z, w, d, h, radius=0):
        # Thin front plates with rounded corners retained by GLB export.
        a, c = w / 2, h / 2
        outline = [(-a, -c), (a, -c), (a, c), (-a, c)]
        if radius:
            outline = [
                (
                    sx * (a - radius) + radius * cos(t),
                    sz * (c - radius) + radius * sin(t),
                )
                for corner, (sx, sz) in enumerate(((1, -1), (1, 1), (-1, 1), (-1, -1)))
                for j in range(4)
                for t in [(corner - 1 + j / 3) * pi / 2]
            ]
        n = len(outline)
        self.surface(
            finish,
            [(x + u, y + v, z + t) for v in (-d / 2, d / 2) for u, t in outline],
            [(j, j + n, n + (j + 1) % n, (j + 1) % n) for j in range(n)]
            + [tuple(range(n)), tuple(reversed(range(n, n * 2)))],
        )

    def sweep(self, finish, path, radius, n=10, flat=False):
        # Transport the cross-section along an elbow or coiled hose.
        p = list(map(Vector, path))
        v = []
        for j, point in enumerate(p):
            tangent = (p[min(j + 1, len(p) - 1)] - p[max(0, j - 1)]).normalized()
            if not j:
                u = tangent.orthogonal().normalized()
            else:
                u = (u - u.dot(tangent) * tangent).normalized()
            t = tangent.cross(u)
            for i in range(n):
                angle = tau * i / n
                v.append(point + radius * (u * cos(angle) + t * sin(angle)))
        f = [
            (k + i, k + (i + 1) % n, k + (i + 1) % n + n, k + i + n)
            for k in range(0, len(v) - n, n)
            for i in range(n)
        ]
        self.surface(
            finish,
            v,
            f + [tuple(reversed(range(n))), tuple(range(len(v) - n, len(v)))],
            0 if flat else len(f),
        )

    def rod(self, finish, a, b, radius, n=10, flat=False):
        self.sweep(finish, (a, b), radius, n, flat)

    def screw(self, x, y, z, r=0.004):
        self.rod(self.metal, (x, y + 0.002, z), (x, y - 0.002, z), r, 8)
        self.box(self.ink, x, y - 0.0023, z, r * 1.31, 0.0007, r * 0.26)

    def print(self, string, x, y, z, w, h, finish):
        self.texts.append((string, (x, y, z), w, h, finish))

    def inner(self, z):
        # Hose folded small enough to be visible through the glazing margin.
        b = self.box
        b(self.metal, 0, -0.024, z, 0.48, 0.011, 0.76)
        points = []
        for j in range(106):
            t = tau * j / 26
            r = 0.055 + 0.154 * j / 105
            points.append((r * cos(t), -0.105, z + 0.113 + r * sin(t)))
        self.sweep(self.white, points, 0.018, 7)
        self.rod(self.dark, (0, -0.028, z + 0.113), (0, -0.136, z + 0.113), 0.044, 16)
        self.rod(self.red, (0, -0.137, z + 0.113), (0, -0.146, z + 0.113), 0.065, 16)
        # Nozzle, union, valve bonnet and red hand wheel.
        zz = z - 0.245
        self.rod(self.silver, (-0.21, -0.125, zz), (-0.045, -0.125, zz), 0.026)
        self.rod(self.brass, (-0.069, -0.125, zz), (-0.031, -0.125, zz), 0.039, 8, True)
        self.rod(
            self.brass,
            (0.142, -0.125, z - 0.42),
            (0.142, -0.125, zz + 0.034),
            0.041,
            14,
        )
        self.rod(self.brass, (0.142, -0.125, zz), (0.142, -0.188, zz), 0.017)
        self.rod(self.brass, (0.14, -0.125, zz), (0.011, -0.125, zz), 0.031, 10)
        self.rod(self.silver, (0.046, -0.125, zz), (0.007, -0.125, zz), 0.051, 12)
        self.sweep(
            self.red,
            [
                (
                    0.142 + 0.074 * cos(tau * i / 20),
                    -0.184,
                    zz + 0.074 * sin(tau * i / 20),
                )
                for i in range(21)
            ],
            0.007,
            6,
        )
        for i in range(3):
            a = i * tau / 3
            self.rod(
                self.pipe,
                (0.142, -0.184, zz),
                (0.142 + 0.071 * cos(a), -0.184, zz + 0.071 * sin(a)),
                0.005,
                6,
            )

    def door(self, z, w, upper):
        b = self.box
        # Folded shell, frame shadow line, EPDM gasket and recessed pane.
        b(self.dark, 0, -0.009, z, w, 0.018, 0.822, 0.006)
        for side in (-1, 1):
            b(self.red, side * (w / 2 - 0.008), -0.114, z, 0.016, 0.223, 0.819, 0.006)
            b(self.red, 0, -0.114, z + side * 0.403, w - 0.032, 0.223, 0.016)
            b(self.dark, side * (w / 2 - 0.024), -0.224, z, 0.047, 0.018, 0.816)
            b(self.dark, 0, -0.224, z + side * 0.386, w - 0.094, 0.018, 0.046)
            b(
                self.silver,
                side * (w / 2 - 0.0235),
                -0.238,
                z,
                0.041,
                0.016,
                0.809,
                0.003,
            )
            b(self.silver, 0, -0.238, z + side * 0.384, w - 0.088, 0.016, 0.041)
            b(self.ink, side * (w / 2 - 0.047), -0.229, z, 0.009, 0.009, 0.726)
            b(self.ink, 0, -0.229, z + side * 0.36, w - 0.096, 0.009, 0.009)
            for i in (-1, 1):
                self.screw(side * (w / 2 - 0.022), -0.246, z + i * 0.376)
            # The riveted hinge leaves bridge the shell and moving stile.
            zh = z + side * 0.259
            b(self.metal, -w / 2 + 0.016, -0.247, zh, 0.03, 0.003, 0.096, 0.004)
            b(self.metal, -w / 2, -0.23, zh, 0.004, 0.036, 0.093)
            for k in (-1, 1):
                self.screw(-w / 2 + 0.022, -0.249, zh + k * 0.033, 0.003)
            for i in range(3):
                zz = zh + (i - 1) * 0.032
                self.rod(
                    self.metal,
                    (-w / 2 + 0.004, -0.246, zz - 0.014),
                    (-w / 2 + 0.004, -0.246, zz + 0.014),
                    0.008,
                )
        b(self.clear, 0, -0.222, z, w - 0.087, 0.004, 0.728)
        lock = w / 2 - 0.024
        b(self.metal, lock, -0.249, z, 0.034, 0.009, 0.125, 0.007)
        b(self.ink, lock, -0.254, z, 0.026, 0.004, 0.09, 0.005)
        b(self.silver, lock, -0.259, z - 0.011, 0.019, 0.009, 0.066, 0.004)
        self.rod(
            self.silver, (lock, -0.256, z + 0.031), (lock, -0.261, z + 0.031), 0.010
        )
        b(self.ink, lock, -0.2616, z + 0.031, 0.002, 0.001, 0.012)
        # Red silkscreen and inspection card. Omit illegible body copy.
        b(self.paper, 0, -0.226, z + 0.053, 0.349, 0.002, 0.473, 0.006)
        for side in (-1, 1):
            b(self.white, side * 0.165, -0.2274, z + 0.053, 0.002, 0.0006, 0.45)
            b(self.white, 0, -0.2274, z + 0.053 + side * 0.225, 0.33, 0.0006, 0.002)
        self.print("消火栓", 0, -0.228, z + 0.201, 0.244, 0.071, self.white)
        self.print("FIRE HYDRANT", 0, -0.228, z + 0.133, 0.205, 0.024, self.white)
        b(self.white, 0, -0.228, z + 0.105, 0.289, 0.0005, 0.003)
        # Hose pictogram.
        self.sweep(
            self.white,
            [
                (
                    0.065 * cos(tau * i / 24) - 0.065,
                    -0.229,
                    z + 0.065 * sin(tau * i / 24) + 0.014,
                )
                for i in range(25)
            ],
            0.004,
            5,
        )
        self.sweep(
            self.white,
            [
                (
                    0.042 * cos(tau * i / 20) - 0.065,
                    -0.229,
                    z + 0.042 * sin(tau * i / 20) + 0.014,
                )
                for i in range(21)
            ],
            0.004,
            5,
        )
        self.sweep(
            self.white,
            [
                (-0.065, -0.229, z + 0.079),
                (0.025, -0.229, z + 0.079),
                (0.047, -0.229, z + 0.062),
                (0.047, -0.229, z - 0.038),
            ],
            0.004,
            5,
        )
        b(self.white, 0.047, -0.229, z - 0.056, 0.019, 0.002, 0.037)
        b(self.white, 0.098, -0.229, z + 0.005, 0.021, 0.002, 0.11)
        b(self.white, 0.098, -0.229, z + 0.067, 0.056, 0.002, 0.011)
        self.print("119", 0.073, -0.228, z - 0.119, 0.118, 0.055, self.white)
        for i in range(3):
            b(self.white, -0.077, -0.228, z - 0.098 - i * 0.018, 0.118, 0.001, 0.007)
        b(self.white, 0.128, -0.231, z + 0.298, 0.126, 0.003, 0.082)
        b(self.blue, 0.128, -0.233, z + 0.324, 0.119, 0.001, 0.015)
        for j in range(4):
            b(self.metal, 0.128, -0.233, z + 0.311 - j * 0.014, 0.114, 0.0005, 0.001)
            b(self.metal, 0.073 + j * 0.037, -0.233, z + 0.29, 0.001, 0.0005, 0.05)
        if upper:
            b(self.blue, -0.097, -0.227, z - 0.303, 0.108, 0.001, 0.031)
            b(self.silver, -0.097, -0.228, z - 0.303, 0.08, 0.0005, 0.008)

    def riser(self, z, side, upper):
        x = side * (0.451 if upper else 0.387)
        y = 0.13 if upper else 0.192
        # Carry the riser through the ceiling trim to the slab soffit.
        top = 4.505
        branch = z - 0.536
        r = 0.063 if upper else 0.055
        self.rod(self.pipe, (x, y, 0), (x, y, top), r, 16)
        self.rod(self.dark, (x, y, 0), (x, y, 0.035), r + 0.019, 16)
        self.rod(self.red, (x, y, top - 0.054), (x, y, top), r + 0.012, 16)
        self.rod(self.pipe, (x, y, branch - 0.16), (x, y, branch + 0.16), r + 0.006, 16)
        # Saddle straps, backing tabs and nuts on the two bearing ears.
        for level in (0.224, 1.789, 3.32):
            self.box(self.metal, x - side * 0.081, y, level, 0.071, 0.097, 0.041)
            self.rod(
                self.red, (x, y, level - 0.019), (x, y, level + 0.019), r + 0.008, 16
            )
            self.box(self.red, x + side * (r + 0.012), y, level, 0.035, 0.032, 0.038)
            self.rod(
                self.metal,
                (x + side * (r + 0.017), y - 0.024, level),
                (x + side * (r + 0.017), y + 0.023, level),
                0.008,
                6,
                True,
            )
        for level in (branch - 0.129, branch + 0.129):
            for dz in (-0.015, 0.015):
                self.rod(
                    self.red,
                    (x, y, level + dz - 0.012),
                    (x, y, level + dz + 0.012),
                    r + 0.021,
                    16,
                )
            self.rod(
                self.dark, (x, y, level - 0.004), (x, y, level + 0.004), r + 0.016, 16
            )
            for d in (-1, 1):
                u = x + d * (r + 0.022)
                self.box(self.pipe, u, y, level, 0.042, 0.042, 0.052, 0.005)
                self.rod(
                    self.metal,
                    (u, y, level - 0.034),
                    (u, y, level + 0.034),
                    0.011,
                    6,
                    True,
                )
        # Segment tangent to the column, then two swept bends into the base.
        out = -0.116
        bend = 0.083
        u = 0.142

        def quadrant(q):
            return [q(i * pi / 12) for i in range(7)]

        path = [(x, y, branch)]
        path += quadrant(
            lambda a: (
                x - side * bend * (1 - cos(a)),
                out + bend * (1 - sin(a)),
                branch,
            )
        )
        path += quadrant(
            lambda a: (
                u + side * bend * (1 - sin(a)),
                out,
                branch + bend * (1 - cos(a)),
            )
        )
        path.append((u, out, z - 0.39))
        self.sweep(self.pipe, path, 0.048, 14)
        self.rod(self.red, (x, y - 0.047, branch), (x, y - 0.091, branch), 0.057, 14)
        self.rod(self.red, (u, out, z - 0.452), (u, out, z - 0.41), 0.055, 14)
        # Chips in the painted riser, visible next to the union at 06:15.
        if upper:
            for i, ht in enumerate(
                (0.194, 0.426, 0.508, 0.779, 1.07, 1.086, 1.34, 1.881)
            ):
                a = 1.12 * sin(8.47 * i) - pi / 2
                contour = []
                for k in range(7):
                    t = tau * k / 7
                    q = a + (0.10 + 0.04 * cos(4 * t)) * cos(t)
                    contour.append(
                        (
                            x + (r + 0.0007) * cos(q),
                            y + (r + 0.0007) * sin(q),
                            ht + 0.009 * sin(t),
                        )
                    )
                self.surface(self.metal, contour, [tuple(range(7))])

    def case(self):
        b = self.box
        # Stepped folded-metal lid, steel tab, raised sill and two low vents.
        b(self.dark, 0, -0.17, 0.018, 0.49, 0.275, 0.036)
        b(self.pipe, 0, -0.17, 0.255, 0.491, 0.271, 0.455, 0.01)
        b(self.dark, 0, -0.307, 0.254, 0.476, 0.013, 0.431, 0.004)
        b(self.red, 0, -0.316, 0.253, 0.467, 0.008, 0.423, 0.005)
        b(self.dark, 0, -0.171, 0.485, 0.498, 0.296, 0.009)
        b(self.red, 0, -0.171, 0.5, 0.518, 0.312, 0.024, 0.005)
        b(self.metal, 0, -0.324, 0.452, 0.051, 0.008, 0.078, 0.004)
        b(self.ink, 0, -0.329, 0.434, 0.026, 0.002, 0.016, 0.003)
        self.screw(0, -0.329, 0.47, 0.006)
        b(self.blue, -0.161, -0.321, 0.406, 0.101, 0.002, 0.032)
        for i in (-1, 1):
            self.screw(-0.161 + i * 0.043, -0.323, 0.406, 0.003)
            for k in range(3):
                b(
                    self.dark,
                    i * 0.116,
                    -0.322,
                    0.098 + k * 0.021,
                    0.147,
                    0.004,
                    0.01,
                    0.0045,
                )
                b(self.pipe, i * 0.116, -0.325, 0.104 + k * 0.021, 0.148, 0.005, 0.006)
        self.print("灭火器", 0, -0.322, 0.288, 0.32, 0.082, self.white)
        self.print("FIRE EXTINGUISHER", 0, -0.322, 0.213, 0.29, 0.025, self.white)

    def no_smoking(self):
        # 00:50. Red bilingual plaque with a black cigarette and red slash.
        z = 1.52
        b = self.box
        b(self.red, 0, -0.005, z, 0.43, 0.01, 0.166, 0.009)
        b(self.white, 0, -0.011, z, 0.418, 0.003, 0.154, 0.006)
        b(self.paper, 0.076, -0.013, z, 0.263, 0.002, 0.146, 0.003)
        self.print("禁止吸烟", 0.076, -0.015, z + 0.023, 0.228, 0.048, self.white)
        self.print("NO SMOKING", 0.076, -0.015, z - 0.034, 0.225, 0.025, self.white)
        cx = -0.133
        b(self.ink, cx, -0.014, z - 0.016, 0.091, 0.002, 0.014)
        b(self.white, cx + 0.025, -0.0154, z - 0.016, 0.003, 0.001, 0.014)
        for offset in (0, 0.013):
            self.sweep(
                self.ink,
                [
                    (
                        cx - 0.034 + offset + 0.006 * sin(i * 0.93),
                        -0.014,
                        z - 0.004 + i * 0.005,
                    )
                    for i in range(8)
                ],
                0.002,
                5,
            )
        self.sweep(
            self.red,
            [
                (cx + 0.059 * cos(tau * k / 30), -0.017, z + 0.059 * sin(tau * k / 30))
                for k in range(31)
            ],
            0.005,
            6,
        )
        self.rod(
            self.red,
            (cx - 0.042, -0.018, z + 0.042),
            (cx + 0.042, -0.018, z - 0.042),
            0.006,
            6,
        )

    def lobby(self):
        # Return into the rear wall at the left, without a freestanding riser.
        self.sweep(
            self.pipe,
            [
                (-0.266, 0.006, 0.76),
                (-0.266, -0.089, 0.76),
                (-0.249, -0.116, 0.76),
                (-0.225, -0.126, 0.76),
                (0.104, -0.126, 0.76),
                (0.134, -0.126, 0.776),
                (0.142, -0.126, 0.807),
                (0.142, -0.126, 0.862),
            ],
            0.04,
            14,
        )
        self.rod(self.red, (-0.212, -0.126, 0.76), (-0.18, -0.126, 0.76), 0.047, 14)
        self.rod(self.red, (0.142, -0.126, 0.811), (0.142, -0.126, 0.845), 0.05, 14)
        self.box(self.metal, -0.064, -0.006, 2.003, 0.369, 0.012, 0.536)
        self.box(self.white, -0.064, -0.014, 2.003, 0.354, 0.004, 0.522)
        self.box(self.red, -0.064, -0.017, 2.207, 0.34, 0.001, 0.066)
        self.print("消防安全", -0.064, -0.018, 2.207, 0.208, 0.04, self.white)
        for i in range(8):
            self.box(self.metal, -0.064, -0.017, 2.15 - i * 0.044, 0.324, 0.001, 0.002)
        for i in range(5):
            self.box(self.metal, -0.226 + i * 0.081, -0.017, 1.996, 0.001, 0.001, 0.308)
        self.box(self.red, -0.064, -0.017, 1.795, 0.329, 0.001, 0.046)

    def attach(self, name):
        o = mesh(name, self.vertices, self.faces, None)
        data = o.data
        for finish in self.surfaces:
            data.materials.append(finish)
        data.polygons.foreach_set("material_index", self.indices)
        data.polygons.foreach_set("use_smooth", self.smooth)
        # Separate flat text on the glass, in local coordinates. Reuse the
        # same outlines in every instance instead of extruding each letter.
        result = [(o, (0, 0, 0))]
        for string, pos, w, h, finish in self.texts:
            tag = label("消防标识 · " + string, string, pos, w, h, finish, 0.0)
            result.append((tag, pos))
        return result


@lru_cache(maxsize=4)
def _build(kind):
    model = Fittings()
    if kind == "sign":
        model.no_smoking()
        return model.attach("白瓷柱 · 禁止吸烟")
    upper = kind == "upper"
    z = {"upper": 1.44, "lower": 1.128, "lobby": 1.256}[kind]
    model.inner(z)
    model.door(z, 0.626 if upper else 0.554, upper)
    if kind == "lobby":
        model.lobby()
    else:
        model.riser(z, -1 if upper else 1, upper)
    if upper:
        model.case()
    return model.attach("消火栓箱 · " + kind)


def install(kind, x, y, z=0):
    """Anchor on a column facing -Y, z measured at the finished floor."""
    for prototype, offset in _build(kind):
        if prototype.get("mounted"):
            part = obj(prototype.name.split(".")[0], prototype.data)
            part.rotation_euler = prototype.rotation_euler
        else:
            part = prototype
            part["mounted"] = True
        part.location = (x + offset[0], y + offset[1], z + offset[2])

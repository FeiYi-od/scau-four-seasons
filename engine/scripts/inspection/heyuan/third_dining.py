# SPDX-License-Identifier: GPL-3.0-only
"""荷园三楼。06:15–08:00 实拍的餐厅、隔屏、明档与收餐口。

Only the visible side of the kitchen is reconstructed. Repeated modules,
spacing between wings and their positions relative to the atrium are estimates.
Coordinates below are metres above the third floor, not above street level.
"""

from collections import defaultdict
from math import cos, pi, sin, tau
from random import Random

import posters
from common import glass, group, label, mat, mesh, rgb
from hall import area
from mathutils import Vector

BASE = 9.6
SOFFITS = (
    (26.589, 21.773, 4.97, 8.831),
    (-15.112, 17.124, 3.955, 11.216),
    (-4.082, 32.491, 4.36, 10.51),
    (29.646, 40.227, 4.2, 4.2),
)


class Batch:
    """One mesh per finish per zone. Keep seats and food trays inexpensive."""

    def __init__(self, name):
        self.name = name
        group(name)
        self.parts = defaultdict(lambda: ([], []))

    def solid(self, m, points, faces):
        v, f = self.parts[m]
        n = len(v)
        v.extend(points)
        f.extend(tuple(n + i for i in face) for face in faces)

    def block(self, m, x, y, z, w, d, h, angle=0):
        c, s = cos(angle), sin(angle)
        a, b = w / 2, d / 2
        self.solid(
            m,
            [
                (x + u * c - v * s, y + v * c + u * s, z + t)
                for t in (-h / 2, h / 2)
                for u, v in ((-a, -b), (a, -b), (a, b), (-a, b))
            ],
            (
                (3, 2, 1, 0),
                (4, 5, 6, 7),
                (0, 1, 5, 4),
                (1, 2, 6, 5),
                (2, 3, 7, 6),
                (3, 0, 4, 7),
            ),
        )

    def pipe(self, m, a, b, r, n=6):
        axis = Vector(b) - Vector(a)
        p = axis.orthogonal().normalized() * r
        q = axis.normalized().cross(p)
        ring = [p * cos(tau * i / n) + q * sin(tau * i / n) for i in range(n)]
        self.solid(
            m,
            [Vector(t) + v for t in (a, b) for v in ring],
            [(i, (i + 1) % n, (i + 1) % n + n, i + n) for i in range(n)]
            + [tuple(reversed(range(n))), tuple(range(n, n + n))],
        )

    def loft(self, m, rings):
        """Join counterclockwise outlines; rings may change width or lean."""
        n = len(rings[0])
        k = n * (len(rings) - 1)
        self.solid(
            m,
            [v for ring in rings for v in ring],
            [
                (j + i, j + (i + 1) % n, j + n + (i + 1) % n, j + n + i)
                for j in range(0, k, n)
                for i in range(n)
            ]
            + [tuple(reversed(range(n))), tuple(range(k, k + n))],
        )

    def rounded(self, m, x, y, w, d, r, levels, n=2):
        """A rolled edge in plan, with an inset profile for the rim or welt."""
        path = []
        for j, (s, t) in enumerate(((1, 1), (-1, 1), (-1, -1), (1, -1))):
            for i in range(n + 1):
                a = (j + i / n) * pi / 2
                path.append((s * (w / 2 - r), t * (d / 2 - r), cos(a), sin(a)))
        self.loft(
            m,
            [
                [
                    (x + dx + u * (r - inset), y + dy + v * (r - inset), z)
                    for dx, dy, u, v in path
                ]
                for z, inset in levels
            ],
        )

    def lathe(self, m, x, y, profile, n=12):
        points = [
            (x + r * cos(tau * i / n), y + r * sin(tau * i / n), z)
            for z, r in profile
            for i in range(n)
        ]
        faces = [
            (j + i, j + (i + 1) % n, j + n + (i + 1) % n, j + n + i)
            for j in range(0, len(points) - n, n)
            for i in range(n)
        ]
        self.solid(
            m,
            points,
            faces
            + [tuple(reversed(range(n))), tuple(range(len(points) - n, len(points)))],
        )

    def end(self):
        for m, (v, f) in self.parts.items():
            o = mesh(self.name.split("|")[-1].strip() + " · " + m.name, v, f, m)
            o.location.z = BASE


def legend(text, x, y, z, w, h, m, angle=0):
    o = label("三楼 · " + text, text, (x, y, z + BASE), w, h, m, 0.002)
    o.rotation_euler.z = angle


def light(x, y, z, w, d, power, tone=(1, 0.86, 0.67)):
    area("三楼 · 餐区漫射", (x, y, BASE + z), (x, y, BASE), w, d, power, tone)


def hardwood(name, base, scale):
    """Two fibre scales in metres. No bitmap or UV dependency for the finish."""
    m = mat(name, base, 0.36)
    nodes = m.node_tree.nodes
    link = m.node_tree.links.new
    shader = nodes["Principled BSDF"]
    if shader.inputs["Base Color"].is_linked:
        return m
    coords = nodes.new("ShaderNodeTexCoord")
    stretch = nodes.new("ShaderNodeVectorMath")
    stretch.operation = "MULTIPLY"
    stretch.inputs[1].default_value = scale
    link(coords.outputs["Object"], stretch.inputs[0])
    coarse = nodes.new("ShaderNodeTexNoise")
    fine = nodes.new("ShaderNodeTexNoise")
    for noise, frequency, depth, warp in (
        (coarse, 1.0, 2.5, 0.46),
        (fine, 9.0, 1.8, 0.16),
    ):
        link(stretch.outputs[0], noise.inputs["Vector"])
        noise.inputs["Detail"].default_value = depth
        noise.inputs["Scale"].default_value = frequency
        noise.inputs["Distortion"].default_value = warp
    mix = nodes.new("ShaderNodeMixRGB")
    mix.inputs[0].default_value = 0.35
    link(coarse.outputs["Fac"], mix.inputs[1])
    link(fine.outputs["Fac"], mix.inputs[2])
    ramp = nodes.new("ShaderNodeValToRGB")
    link(mix.outputs[0], ramp.inputs[0])
    ramp.color_ramp.interpolation = "EASE"
    tones = ramp.color_ramp.elements
    for stop, t, factor in (
        (tones[0], 0.29, (0.63, 0.48, 0.38)),
        (tones[1], 0.76, (1.22, 1.34, 1.5)),
        (tones.new(0.476), 0.476, (0.96, 0.93, 0.89)),
        (tones.new(0.51), 0.51, (1.027, 1.055, 1.12)),
    ):
        stop.position = t
        stop.color = tuple(min(1, a * b) for a, b in zip(rgb(base), factor)) + (1,)
    link(ramp.outputs[0], shader.inputs["Base Color"])
    bump = nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = 0.14
    bump.inputs["Distance"].default_value = 0.00035
    link(fine.outputs["Fac"], bump.inputs["Height"])
    link(bump.outputs["Normal"], shader.inputs["Normal"])
    shader.inputs["Coat Weight"].default_value = 0.17
    shader.inputs["Coat Roughness"].default_value = 0.31
    return m


class Palette:
    def __init__(self):
        self.oak = hardwood("三楼榉木", "#d8a266", (1.8, 42, 59))
        self.cap = hardwood("曲木横枨", "#e2b378", (2.2, 36, 53))
        self.chair = hardwood("曲木椅", "#dfb784", (45, 50, 2.5))
        self.edging = hardwood("实木封边", "#be8550", (2.7, 37, 57))
        self.feet = mat("脚塞与台垫", "#1f2223", 0.59)
        self.screw = mat("家具锌合金拉钉", "#9e9b91", 0.29, 0.71)
        self.brass = mat("挂灯暗铜", "#a3794b", 0.32, 0.69)
        self.cream = mat("餐具釉面", "#f2efe5", 0.21, 0.06)
        self.rattan = mat("笼纸花印", "#9b4e35", 0.51, 0, 0.045, 0.34)
        self.seat = mat("灰米坐垫", "#ccc4ac", 0.61, 0, 0.11)
        self.pine = mat("格栅樟木", "#ae6737", 0.49, 0, 0.14)
        self.frame = mat("方管烤漆", "#322927", 0.36, 0.23)
        self.ink = mat("檐瓦与水墨", "#423938", 0.6)
        self.black = mat("深灰工业吊顶", "#393c40", 0.74, 0, 0.12)
        self.green = mat("三叶吊扇", "#539682", 0.46, 0.21)
        self.iron = mat("档口不锈钢", "#b5b9b9", 0.28, 0.78, 0.055)
        self.edge = mat("回收台砖", "#696461", 0.56, 0, 0.12)
        self.wall = mat("月门粉墙", "#f5eee1", 0.56, 0, 0.05)
        self.grey = mat("窗口腰线", "#a99c91", 0.41)
        self.red = mat("档口回纹绛红", "#892136", 0.47)
        self.ruby = mat("梅花红", "#ce3441", 0.47)
        self.drip = mat("消防管", "#94232a", 0.43, 0.25)
        self.sky = glass("三楼蓝纱", "#62bdd2", 0.51, 0.39)
        self.shield = glass("防溅板", "#b1ded2", 0.128, 0.16)
        self.yellow = mat("灯笼暖白纸", "#ffcc70", 0.52, 0, 0.055, 2.2)
        self.white = mat("明档吊灯", "#fff8e3", 0.3, 0, 0, 5.5)
        self.blue = mat("收餐筐蓝", "#2981c1")
        self.bin = mat("厨余桶绿", "#538543")
        self.leaf = mat("金边绿萝", "#8bba4f", 0.55)
        self.tray = mat("橙色餐盘", "#ca6331", 0.44)
        self.screen = mat("读卡屏", "#83cee8", 0.33, 0, 0, 0.48)


def chair(B, p, x, y, s, style):
    # Side view: the rear stiles rake back above the cushion. The curved
    # rail and the spindles meet on the same shallow parabola.
    timber = not style
    finish = (p.chair, p.green, p.ruby)[style]
    leg = finish if timber else p.iron
    B.rounded(
        p.seat if timber else finish,
        x,
        y,
        0.434,
        0.411,
        0.044,
        ((0.424, 0.007), (0.453, 0), (0.472, 0.011)),
    )
    for t in (-1, 1):
        for side in (-1, 1):
            a = x + 0.194 * t
            b = y + 0.176 * side
            dx = -0.014 * t
            dy = -0.019 * side
            B.block(p.feet, a, b, 0.009, 0.031, 0.031, 0.018)
            B.loft(
                leg,
                [
                    [
                        (a + dx * k + w * u, b + dy * k + w * v, z)
                        for u, v in ((-1, -1), (1, -1), (1, 1), (-1, 1))
                    ]
                    for z, k, w in ((0.017, 0, 0.014), (0.432, 1, 0.018))
                ],
            )
        a = x + t * 0.18
        B.block(leg, a, y, 0.41, 0.029, 0.337, 0.041)
        B.pipe(leg, (a, y + s * 0.157, 0.424), (a, y + s * 0.191, 0.768), 0.017, 6)
        B.pipe(
            p.screw,
            (a + t * 0.014, y + s * 0.158, 0.416),
            (a + t * 0.021, y + s * 0.158, 0.416),
            0.007,
            6,
        )
    if timber:
        for u in (-0.092, 0, 0.092):
            B.pipe(
                p.chair,
                (x + u, y + s * 0.171, 0.468),
                (x + u, y + s * (0.222 - u * u), 0.766),
                0.009,
                6,
            )
        cross = []
        for k in range(-4, 5):
            u = k * 0.059
            b = y + s * (0.222 - u * u)
            z = 0.781 - 0.214 * u * u
            cross.append(
                [
                    (x + u, b + dy, z + dz)
                    for dy, dz in (
                        (-0.018, -0.028),
                        (0.018, -0.028),
                        (0.018, 0.028),
                        (-0.018, 0.028),
                    )
                ]
            )
        B.loft(p.cap, cross)
    else:
        # Plywood back with an elliptical end profile.
        B.loft(
            finish,
            [
                [
                    (x + u, y + s * (0.206 - u * u * 0.52) + dy, 0.694 + dz * h)
                    for dy, dz in ((-0.014, -1), (0.014, -1), (0.014, 1), (-0.014, 1))
                ]
                for u, h in (
                    (-0.204, 0.027),
                    (-0.181, 0.064),
                    (-0.112, 0.081),
                    (0, 0.088),
                    (0.112, 0.081),
                    (0.181, 0.064),
                    (0.204, 0.027),
                )
            ],
        )


def table(B, p, R, x, y, style=0):
    """06:15 and 07:55. Chamfered top, steel frame, beech chairs, occasional trays."""
    box = B.block
    B.rounded(
        p.edging, x, y, 1.39, 0.73, 0.014, ((0.716, 0.005), (0.721, 0), (0.754, 0)), 2
    )
    B.rounded(
        p.oak, x, y, 1.39, 0.73, 0.014, ((0.754, 0), (0.759, 0.002), (0.761, 0.006)), 2
    )
    for s in (-1, 1):
        box(p.frame, x, y + s * 0.291, 0.679, 1.295, 0.033, 0.072)
        box(p.frame, x + s * 0.627, y, 0.257, 0.036, 0.59, 0.033)
        box(p.frame, x + s * 0.627, y, 0.681, 0.036, 0.59, 0.065)
        for t in (-1, 1):
            a, b = x + s * 0.627, y + t * 0.295
            box(p.frame, a, b, 0.372, 0.043, 0.043, 0.691)
            box(p.feet, a, b, 0.017, 0.046, 0.046, 0.034)
            box(p.screw, a, b, 0.039, 0.044, 0.044, 0.01)
            for h in (0.673, 0.697):
                B.pipe(p.screw, (a + s * 0.02, b, h), (a + s * 0.026, b, h), 0.008, 6)
            a = x + s * 0.331 + R.uniform(-0.026, 0.026)
            b = y + t * R.uniform(0.501, 0.61)
            chair(B, p, a, b, t, style)
    box(p.wall, x + 0.554, y - 0.284, 0.762, 0.136, 0.094, 0.001)
    if R.random() < 0.12:
        tray(B, p, x - 0.3, y + 0.1, 0.762)
        B.lathe(
            p.cream,
            x - 0.3,
            y + 0.1,
            [
                (0.771, 0.056),
                (0.781, 0.058),
                (0.807, 0.084),
                (0.846, 0.103),
                (0.854, 0.105),
                (0.854, 0.097),
                (0.814, 0.076),
                (0.789, 0.043),
            ],
            20,
        )
        for k in (-1, 1):
            B.pipe(
                p.frame,
                (x - 0.159 + k * 0.006, y - 0.004, 0.793),
                (x - 0.176 + k * 0.006, y + 0.204, 0.793),
                0.0035,
                6,
            )


def tray(B, p, x, y, z):
    B.rounded(
        p.tray,
        x,
        y,
        0.397,
        0.274,
        0.027,
        [(z, 0.017), (z + 0.028, 0), (z + 0.028, 0.006), (z + 0.008, 0.022)],
        3,
    )


def lantern(B, p, x, y, z):
    # Flattened silk lantern with six ribs, brass band and tassel.
    profile = [
        (z - 0.165, 0.121),
        (z - 0.11, 0.236),
        (z - 0.013, 0.319),
        (z + 0.084, 0.292),
        (z + 0.149, 0.179),
    ]
    B.pipe(p.frame, (x, y, z + 0.14), (x, y, 4.68), 0.007)
    B.lathe(p.yellow, x, y, profile, 30)
    B.lathe(
        p.brass,
        x,
        y,
        [
            (z - 0.184, 0.121),
            (z - 0.177, 0.138),
            (z - 0.167, 0.137),
            (z - 0.162, 0.118),
        ],
        18,
    )
    B.lathe(
        p.brass,
        x,
        y,
        [
            (z + 0.141, 0.167),
            (z + 0.161, 0.124),
            (z + 0.164, 0.042),
            (z + 0.195, 0.025),
        ],
        18,
    )
    B.lathe(
        p.ruby,
        x,
        y,
        [(z - 0.311, 0.025), (z - 0.229, 0.011), (z - 0.214, 0.021), (z - 0.18, 0.012)],
        10,
    )
    B.pipe(p.brass, (x, y, z - 0.234), (x, y, z - 0.228), 0.016, 10)
    # A stylized blossom on the side of each lit shade.
    for a in (0.74, 3.88):
        u, v = cos(a), sin(a)
        for i in range(5):
            t = tau * i / 5
            h = z - 0.011 + 0.019 * cos(t)
            c = (x + u * 0.317 - v * 0.018 * sin(t), y + v * 0.317 + u * 0.018 * sin(t))
            B.pipe(
                p.rattan,
                (c[0] - 0.014 * u, c[1] - 0.014 * v, h),
                (c[0] + 0.003 * u, c[1] + 0.003 * v, h),
                0.015,
                6,
            )
    for i in range(6):
        a = tau * i / 6
        # Thin strips following the shade rather than dozens of individual rods.
        B.solid(
            p.pine,
            [
                (x + (r + 0.003) * cos(t), y + (r + 0.003) * sin(t), h)
                for h, r in profile
                for t in (a - 0.025, a + 0.025)
            ],
            [(j, j + 1, j + 3, j + 2) for j in range(0, 8, 2)],
        )


def ceiling(B, p, x, y, w, d):
    """Dark exposed grid, ducts, risers, cassettes and three-bladed fans."""
    box = B.block
    box(p.black, x, y, 4.66, w, d, 0.08)
    for j in range(int(d / 3) + 1):
        a = y - d / 2 + 0.12 + j * (d - 0.24) / int(d / 3)
        box(p.black, x, a, 4.415, w, 0.18, 0.41)
    B.pipe(p.drip, (x - w / 2, y + 0.33, 4.12), (x + w / 2, y + 0.33, 4.12), 0.054, 10)
    # Cable trays, pipe hangers and sprinkler heads under the dark open ceiling.
    for s in (-1, 1):
        box(p.edge, x + s * 0.111, y, 4.287, 0.019, d, 0.073)
    for j in range(round(d / 0.52)):
        box(p.edge, x, y - d / 2 + 0.257 + j * 0.52, 4.263, 0.218, 0.031, 0.021)
    for i in range(round(w / 2.8)):
        a = x - w / 2 + 1.3 + i * 2.8
        B.pipe(
            p.drip, (a - 0.041, y + 0.33, 4.12), (a + 0.041, y + 0.33, 4.12), 0.069, 10
        )
        B.pipe(p.iron, (a, y + 0.33, 4.16), (a, y + 0.33, 4.62), 0.009, 6)
        B.pipe(p.drip, (a, y + 0.33, 4.12), (a, y + 0.33, 3.978), 0.017, 8)
        B.pipe(p.brass, (a, y + 0.33, 3.958), (a, y + 0.33, 3.989), 0.029, 10)
    for s in (-1, 1):
        a = x + s * w * 0.27
        box(p.black, a, y, 4.21, 0.74, d, 0.33)
        for k in range(int(d / 1.55)):
            box(p.edge, a, y - d / 2 + 0.28 + k * 1.55, 4.205, 0.76, 0.038, 0.345)
        for t in (-1, 1):
            b = y + t * d * 0.26
            box(p.wall, a, b, 4, 0.95, 0.95, 0.126)
            box(p.edge, a, b, 3.93, 0.815, 0.815, 0.019)
            box(p.wall, a, b, 3.91, 0.67, 0.67, 0.04)
            for i in range(12):
                box(p.grey, a, b - 0.28 + i * 0.051, 3.888, 0.56, 0.018, 0.012)
    for k in range(round(w / 6)):
        a = x - w / 2 + 3 + k * 6
        B.pipe(p.green, (a, y, 3.53), (a, y, 4.63), 0.019)
        B.lathe(
            p.green,
            a,
            y,
            [
                (3.425, 0.061),
                (3.45, 0.097),
                (3.472, 0.14),
                (3.538, 0.146),
                (3.58, 0.085),
            ],
            20,
        )
        B.lathe(p.brass, a, y, [(3.468, 0.141), (3.475, 0.143)], 20)
        B.lathe(p.green, a, y, [(4.517, 0.043), (4.627, 0.097)])
        for j in range(3):
            t = tau * j / 3
            box(
                p.green,
                a + 0.403 * cos(t),
                y + 0.403 * sin(t),
                3.507,
                0.65,
                0.129,
                0.021,
                t,
            )
    for j in range(round(d / 3.45)):
        for i in range(round(w / 3.7)):
            u = x - w / 2 + 1.7 + 3.7 * i
            v = y - d / 2 + 1.62 + j * 3.45
            if any(
                abs(u - cx) < dx / 2 + 0.317 and abs(v - cy) < dy / 2 + 0.317
                for cx, cy, dx, dy in SOFFITS
            ):
                continue
            lantern(B, p, u, v, 3.16 + 0.08 * ((i + j) % 2))
    light(x, y, 3.04, w * 0.82, d * 0.84, 14 * w * d)


def fire(B, p, x, y):
    box = B.block
    box(p.wall, x, y, 2.32, 0.68, 0.68, 4.64)
    box(p.ink, x, y, 0.075, 0.71, 0.71, 0.15)
    box(p.drip, x, y - 0.425, 1.44, 0.648, 0.18, 0.808)
    box(p.ruby, x, y - 0.53, 1.44, 0.592, 0.035, 0.74)
    box(p.drip, x, y - 0.496, 0.232, 0.523, 0.294, 0.464)
    box(p.iron, x + 0.213, y - 0.554, 1.4, 0.044, 0.015, 0.139)
    legend("消火栓", x, y - 0.551, 1.52, 0.341, 0.096, p.wall)
    B.pipe(p.drip, (x - 0.451, y - 0.21, 0), (x - 0.451, y - 0.21, 4.62), 0.072, 12)
    B.pipe(p.drip, (x - 0.451, y - 0.21, 1.25), (x - 0.24, y - 0.437, 1.25), 0.059, 12)
    for z in (0.32, 1.021, 1.709, 2.372, 3.53):
        B.pipe(
            p.drip,
            (x - 0.451, y - 0.21, z),
            (x - 0.451, y - 0.21, z + 0.056),
            0.094,
            10,
        )


def screen(B, p, R, x, y, gate=True):
    """06:40, 07:30 curved openings, fretwork and painted plum branches."""
    box = B.block
    radius = 0.756
    if gate:
        # Join circular reveals to a rectangular plaster panel with a real hole.
        a = x - 0.29
        for t in (-1, 1):
            box(p.wall, a, y, 1.393 + 1.0865 * t, 1.56, 0.132, 0.613)
        box(p.wall, x + 0.854, y, 1.393, 0.728, 0.132, 2.786)
        box(p.wall, x - 1.144, y, 1.393, 0.148, 0.132, 2.786)
        for s in (-1, 1):
            for t in (-1, 1):
                for j in range(10):
                    vals = (pi * j / 20, pi * (j + 1) / 20)
                    path = [
                        (a + s * radius * cos(u), 1.393 + t * radius * sin(u))
                        for u in vals
                    ]
                    outline = []
                    for u in vals:
                        f = 0.78 / max(cos(u), sin(u))
                        outline.append((a + s * f * cos(u), 1.393 + t * f * sin(u)))
                    outer = path + outline[::-1]
                    if s * t > 0:
                        outer.reverse()
                    B.solid(
                        p.wall,
                        [(q, y + dy, z) for dy in (-0.066, 0.066) for q, z in outer],
                        [
                            (0, 1, 2, 3),
                            (4, 7, 6, 5),
                            (0, 4, 5, 1),
                            (1, 5, 6, 2),
                            (2, 6, 7, 3),
                            (3, 7, 4, 0),
                        ],
                    )
                    B.pipe(
                        p.ink,
                        (path[0][0], y, path[0][1]),
                        (path[1][0], y, path[1][1]),
                        0.078,
                        8,
                    )
    else:
        box(p.wall, x + 0.783, y, 1.395, 0.87, 0.15, 2.79)
        box(p.wall, x - 0.435, y, 0.137, 1.57, 0.15, 0.274)
        for i in range(9):
            a = x - 0.435 + i * 0.189 - 0.756
            box(p.oak, a, y, 1.512, 0.034, 0.046, 2.501)
            for z in (0.53, 1.23, 1.98, 2.53):
                if i < 8:
                    box(p.oak, a + 0.0945, y, z + (i % 2) * 0.153, 0.189, 0.038, 0.03)
        box(p.ink, x, y, 0.061, 2.458, 0.181, 0.122)
    box(p.wall, x, y, 2.864, 2.438, 0.204, 0.196)
    # Brushwork uses silhouettes, not traced or embedded photos.
    for sign in (-1, 1):
        b = y + 0.078 * sign
        for i in range(5):
            start = Vector((x + 1.132, b, 0.12))
            for j in range(7):
                end = Vector(
                    (
                        max(
                            x + 0.566,
                            min(x + 1.157, start.x + R.uniform(-0.218, 0.118)),
                        ),
                        b,
                        start.z + R.uniform(0.24, 0.38),
                    )
                )
                B.pipe(p.ink, start, end, 0.039 - 0.0046 * j, 5)
                if j >= 3:
                    for k in range(6):
                        u = end.x + R.uniform(-0.116, 0.116)
                        z = end.z + R.uniform(-0.11, 0.11)
                        B.pipe(
                            R.choice([p.red, p.ruby, p.ruby, p.pine]),
                            (u, b, z),
                            (u, b + sign * 0.008, z),
                            R.uniform(0.015, 0.061),
                            5,
                        )
                start = end


def planter(B, p, R, x, y, n):
    box = B.block
    box(p.wall, x, y, 0.498, n, 0.45, 0.996)
    box(p.ink, x, y, 0.06, n + 0.036, 0.47, 0.12)
    box(p.ink, x, y, 0.995, n - 0.095, 0.36, 0.027)
    for i in range(round(n * 7)):
        a = x - n / 2 + 0.091 + i * 0.142
        for j in range(8):
            t = R.uniform(0, tau)
            u, v = cos(t), sin(t)
            r = R.uniform(0.14, 0.41)
            h = R.uniform(0.12, 0.316)
            z = 1.01 + h
            B.solid(
                p.leaf if j % 3 else p.bin,
                [
                    (a, y, 0.997),
                    (
                        a + 0.52 * r * u + 0.052 * v,
                        y + 0.52 * r * v - 0.052 * u,
                        z - 0.043,
                    ),
                    (a + 0.51 * r * u, y + 0.51 * r * v, z),
                    (
                        a + 0.52 * r * u - 0.052 * v,
                        y + 0.52 * r * v + 0.052 * u,
                        z - 0.043,
                    ),
                    (a + r * u, y + r * v, z - R.uniform(0.032, 0.21)),
                ],
                [(0, 1, 2), (0, 2, 3), (1, 4, 2), (2, 4, 3)],
            )


def pearl_lights(B, p, R, x, y, w):
    B.pipe(p.black, (x - w / 2, y, 3.48), (x + w / 2, y, 3.48), 0.011)
    for i in range(round(w * 6)):
        a = x - w / 2 + i / 6
        end = R.uniform(2.77, 3.36)
        B.pipe(p.grey, (a, y, 3.48), (a, y, end), 0.003, 4)
        for k in range(3):
            z = end + (3.48 - end) * k / 3
            B.pipe(p.yellow, (a, y, z), (a, y, z + 0.034), 0.013, 5)


def pavilion(B, p, x, y):
    # 06:40 distant dark-wood pavilion and raised eaves.
    for i in range(6):
        t = (i + 0.5) * tau / 6
        u, v = cos(t), sin(t)
        B.pipe(
            p.pine,
            (x + u * 1.58, y + v * 1.58, 0),
            (x + u * 1.58, y + v * 1.58, 2.602),
            0.085,
            10,
        )
        for h, r in ((0.26, 0.11), (2.301, 0.128)):
            B.pipe(
                p.ink,
                (x + u * 1.58, y + v * 1.58, h - 0.16),
                (x + u * 1.58, y + v * 1.58, h),
                r,
                10,
            )
        for j in range(9):
            t2 = t + tau / 6

            def eave(k, u=u, v=v, t2=t2):
                return ((1 - k) * u + k * cos(t2), (1 - k) * v + k * sin(t2))

            section = []
            for z, r, up in (
                (2.466, 2.071, 0.207),
                (2.69, 1.46, 0.079),
                (3.203, 0.615, 0.012),
                (3.617, 0.017, 0),
            ):
                for k in (j / 9, (j + 1) / 9):
                    dx, dy = eave(k)
                    section.append((x + r * dx, y + r * dy, z + up * (k * 2 - 1) ** 4))
            B.solid(p.ink, section, [(k, k + 1, k + 3, k + 2) for k in (0, 2, 4)])
            for k in (0, 2, 4):
                B.pipe(p.frame, section[k], section[k + 2], 0.036 if not j else 0.023)
            B.pipe(p.pine, section[0], section[1], 0.06)
    B.lathe(
        p.ink, x, y, [(3.492, 0.13), (3.672, 0.061), (3.744, 0.089), (3.899, 0.018)]
    )


def cart(B, p, x, y):
    for s in (-1, 1):
        for t in (-1, 1):
            a, b = x + s * 0.44, y + t * 0.263
            B.pipe(p.iron, (a, b, 0.095), (a, b, 0.983), 0.019)
            B.pipe(p.frame, (a - 0.023, b, 0.067), (a + 0.023, b, 0.067), 0.067, 10)
    for z in (0.168, 0.767):
        B.block(p.iron, x, y, z, 0.93, 0.602, 0.044)
    B.block(p.blue, x, y, 0.877, 0.824, 0.503, 0.18)
    B.block(p.blue, x, y, 0.976, 0.864, 0.548, 0.024)
    B.block(p.black, x, y, 0.99, 0.784, 0.471, 0.007)


def returns(B, p, x, y):
    box = B.block
    wash(B, p, x, y)
    box(p.wall, x, y, 0.482, 4.68, 0.779, 0.964)
    for j in range(7):
        for i in range(15):
            box(
                p.edge,
                x - 2.236 + i * 0.308 + 0.102 * (j % 2),
                y - 0.399,
                0.072 + 0.127 * j,
                0.295,
                0.026,
                0.117,
            )
    box(p.iron, x, y, 0.988, 4.75, 0.846, 0.049)
    legend("回   收   处", x, y - 0.422, 0.518, 1.563, 0.283, p.ruby)
    box(p.red, x, y, 2.674, 4.88, 0.955, 0.453)
    legend("快乐", x + 1.477, y - 0.483, 2.732, 0.571, 0.211, p.wall)
    legend("happiness", x + 1.477, y - 0.483, 2.573, 0.622, 0.083, p.wall)
    for t in (-1, 1):
        box(p.wall, x + t * 2.271, y, 1.68, 0.174, 0.706, 1.551)
        box(p.iron, x + t * 0.993, y, 1.019, 1.225, 0.533, 0.026)
        box(p.ink, x + t * 0.993, y, 1.035, 1.147, 0.465, 0.011)
    cart(B, p, x + 2.981, y)
    for i, m in enumerate((p.frame, p.bin, p.frame)):
        a = x + 3.995 + 0.702 * i
        box(m, a, y, 0.537, 0.566, 0.576, 0.94)
        box(m, a, y, 0.996, 0.618, 0.624, 0.105)
        box(p.ink, a, y, 1.051, 0.51, 0.513, 0.018)
        for s in (-1, 1):
            B.pipe(
                p.frame,
                (a + 0.312 * s, y + 0.192, 0.104),
                (a + 0.353 * s, y + 0.192, 0.104),
                0.103,
                10,
            )


def till(B, p, x, y, z):
    box = B.block
    B.rounded(p.iron, x, y, 0.123, 0.121, 0.026, ((z - 0.008, 0), (z + 0.019, 0.011)))
    box(p.iron, x, y, z + 0.245, 0.038, 0.039, 0.476)
    B.rounded(
        p.frame,
        x,
        y,
        0.283,
        0.178,
        0.016,
        ((z + 0.350, 0.012), (z + 0.362, 0), (z + 0.55, 0), (z + 0.563, 0.011)),
    )
    for s in (-1, 1):
        box(p.black, x - 0.022, y + s * 0.091, z + 0.47, 0.214, 0.008, 0.136)
        box(p.screen, x - 0.022, y + s * 0.096, z + 0.47, 0.192, 0.007, 0.108)
        box(p.grey, x + 0.106, y + s * 0.092, z + 0.473, 0.027, 0.009, 0.053)
        for j in range(5):
            box(
                p.green if j == 4 else p.grey,
                x - 0.089 + j * 0.033,
                y + s * 0.093,
                z + 0.381,
                0.021,
                0.012,
                0.017,
            )
        for k in (-1, 1):
            B.pipe(
                p.screw,
                (x + k * 0.114, y + s * 0.087, z + 0.544),
                (x + k * 0.114, y + s * 0.092, z + 0.544),
                0.004,
            )
    B.pipe(p.feet, (x + 0.036, y, z + 0.372), (x + 0.049, y, z + 0.218), 0.004)
    B.pipe(p.feet, (x + 0.049, y, z + 0.218), (x + 0.018, y, z + 0.023), 0.004)


def trays(B, p, x, y, z, n):
    for j in range(n):
        tray(B, p, x + 0.003 * cos(j * 1.19), y + 0.003 * sin(j * 1.03), z + 0.015 * j)


def galley(B, p, x, y, i):
    # 07:05, stainless pass, hot wells with empty inserts and a vent hood.
    box = B.block
    box(p.iron, x, y + 0.732, 0.467, 2.342, 0.634, 0.867)
    box(p.iron, x, y + 0.732, 0.925, 2.36, 0.692, 0.067)
    for a in (-0.846, -0.282, 0.282, 0.846):
        B.rounded(
            p.ink, x + a, y + 0.732, 0.511, 0.554, 0.048, ((0.955, 0), (0.971, 0))
        )
        B.rounded(
            p.iron,
            x + a,
            y + 0.732,
            0.495,
            0.537,
            0.048,
            (
                (0.97, 0.017),
                (1.009, 0),
                (1.019, 0.003),
                (1.019, 0.018),
                (1.004, 0.024),
                (0.973, 0.041),
            ),
            3,
        )
    for a in (-0.954, 0.954):
        box(p.iron, x + a, y + 1.026, 1.22, 0.032, 0.024, 0.542)
        box(p.shield, x + a, y + 0.766, 1.254, 0.01, 0.493, 0.451)
        for k in (1.073, 1.433):
            B.pipe(p.screw, (x + a, y + 1.025, k), (x + a, y + 0.995, k), 0.011, 8)
    box(p.shield, x, y + 1.029, 1.26, 1.887, 0.01, 0.437)
    box(p.iron, x, y + 0.738, 1.499, 1.957, 0.667, 0.048)
    box(p.white, x, y + 0.723, 1.472, 1.805, 0.061, 0.012)
    # Rear equipment only in the strip in view of the opening.
    box(p.iron, x, y + 2.718, 0.462, 2.334, 0.886, 0.818)
    box(p.iron, x, y + 2.743, 0.897, 2.346, 0.974, 0.059)
    for a in (-0.56, 0.56):
        box(p.edge, x + a, y + 2.273, 0.457, 1.132, 0.021, 0.749)
        box(p.iron, x + a, y + 2.254, 0.457, 1.106, 0.027, 0.723)
        box(p.frame, x + a, y + 2.215, 0.621, 0.215, 0.047, 0.035)
        for j in range(9):
            box(
                p.edge, x + a + 0.341, y + 2.238, 0.241 + 0.028 * j, 0.221, 0.009, 0.013
            )
        B.pipe(
            p.frame,
            (x + a - 0.437, y + 2.249, 0.678),
            (x + a - 0.437, y + 2.183, 0.678),
            0.046,
            16,
        )
        box(p.iron, x + a - 0.437, y + 2.181, 0.692, 0.006, 0.005, 0.023)
        if i in (2, 3, 4):
            B.lathe(
                p.frame,
                x + a,
                y + 2.656,
                [
                    (0.928, 0.244),
                    (0.986, 0.244),
                    (0.997, 0.162),
                    (1.075, 0.223),
                    (1.168, 0.322),
                    (1.169, 0.302),
                    (1.026, 0.128),
                ],
                28,
            )
            B.pipe(
                p.frame,
                (x + a, y + 2.39, 1.13),
                (x + a + 0.163, y + 2.222, 1.224),
                0.019,
            )
    if i in (2, 3, 4):
        box(p.iron, x, y + 2.71, 2.393, 2.36, 1.23, 0.39)
        box(p.edge, x, y + 2.65, 2.184, 2.095, 0.729, 0.041)
        box(p.iron, x, y + 2.9, 2.913, 1.16, 0.672, 0.739)
        for j in range(22):
            box(p.iron, x - 1 + j * 0.094, y + 2.65, 2.15, 0.036, 0.689, 0.029)
    else:
        box(p.iron, x, y + 2.96, 1.638, 2.275, 0.47, 0.048)
        for s in (-1, 1):
            box(p.iron, x + s * 0.93, y + 3.107, 1.421, 0.041, 0.039, 0.81)
        if i in (5, 6):
            for k in range(3):
                a = x - 0.85 + 0.309 * k
                for j in range(4 + k):
                    z = 1.665 + 0.021 * j
                    B.lathe(
                        p.cream,
                        a,
                        y + 2.917,
                        [
                            (z, 0.069),
                            (z + 0.022, 0.084),
                            (z + 0.079, 0.123),
                            (z + 0.084, 0.119),
                            (z + 0.019, 0.06),
                        ],
                        16,
                    )
            B.lathe(
                p.wall,
                x,
                y + 2.663,
                [
                    (0.929, 0.222),
                    (0.97, 0.243),
                    (1.303, 0.258),
                    (1.36, 0.255),
                    (1.407, 0.206),
                    (1.425, 0.121),
                ],
                28,
            )
            B.lathe(p.iron, x, y + 2.663, [(1.31, 0.263), (1.326, 0.262)], 28)
            box(p.frame, x, y + 2.41, 1.112, 0.153, 0.035, 0.097)
            box(p.ruby, x, y + 2.389, 1.117, 0.058, 0.012, 0.035)
            for s in (-1, 1):
                box(p.frame, x + s * 0.263, y + 2.663, 1.25, 0.093, 0.142, 0.045)
            B.lathe(p.frame, x, y + 2.663, [(1.422, 0.096), (1.463, 0.087)])
    for a in (-0.85, 0.85):
        B.pipe(p.white, (x + a, y + 1.695, 3.17), (x + a, y + 1.695, 3.199), 0.066, 10)


def windows(p):
    """07:05. Only populate signs sufficiently legible in the source."""
    B = Batch("46  |  三楼明档与备餐带")
    box = B.block
    y = 40.25
    titles = ["", "", "特色小炒", "炒粉面饭", "自选小炒", "特色汤饭", "", "", "", ""]
    x0 = -15.5
    pitch = 2.4
    width = pitch * len(titles)
    center = x0 + width / 2
    # On the lower fascia the first two titles share one uninterrupted print.
    # Use the geometry lettering alone when building without the reference crops.
    for key, first, count in (
        ("wokpair", 2, 2),
        ("customwok", 4, 1),
        ("souprice", 5, 1),
    ):
        point = (x0 + (first + count / 2) * pitch, y - 0.209, BASE + 2.323)
        if posters.place(key, point, count * pitch - 0.032, 0.511, glow=0.38):
            titles[first : first + count] = [""] * count
    box(p.wall, center, y + 3.29, 1.645, width, 0.143, 3.29)
    box(p.wall, center, y + 1.6, 3.262, width, 3.3, 0.127)
    box(p.wall, center, y, 0.486, width, 0.719, 0.972)
    box(p.iron, center, y, 0.987, width, 0.816, 0.044)
    for i in range(3):
        box(p.grey, center, y - 0.367, 0.201 + 0.286 * i, width, 0.021, 0.164)
    box(p.ink, center, y - 0.362, 0.046, width, 0.032, 0.089)
    box(p.wall, center, y, 3.348, width, 0.328, 2.618)
    box(p.red, center, y - 0.173, 2.894, width, 0.034, 0.602)
    box(p.ink, center, y - 0.193, 3.31, width + 0.14, 0.414, 0.086)
    for j in range(120):
        box(p.frame, x0 + 0.1 + j * 0.2, y - 0.347, 3.242, 0.077, 0.29, 0.064)
    for h in (2.641, 3.147):
        box(p.wall, center, y - 0.202, h, width, 0.024, 0.031)
    # Interlocking fret below the eave.
    for j in range(60):
        a = x0 + 0.2 + j * 0.4
        for s in (-1, 1):
            box(
                p.wall, a + s * 0.072, y - 0.203, 2.895 + s * 0.116, 0.033, 0.026, 0.234
            )
            box(p.wall, a + s * 0.13, y - 0.203, 2.895, 0.143, 0.025, 0.032)
            box(p.wall, a - s * 0.052, y - 0.203, 2.895 + s * 0.137, 0.216, 0.026, 0.03)
    for i, name in enumerate(titles):
        x = x0 + (i + 0.5) * pitch
        box(p.iron, x + 1.183, y, 1.54, 0.047, 0.116, 1.137)
        box(p.shield, x, y, 1.826, 2.323, 0.019, 0.428)
        box(p.iron, x, y, 1.611, 2.368, 0.028, 0.031)
        box(p.red, x, y - 0.179, 2.323, 2.368, 0.054, 0.511)
        if name:
            legend(name, x - 0.404, y - 0.214, 2.341, 1.378, 0.263, p.wall)
        if i in (3, 5, 7, 9):
            till(B, p, x + 1.06, y - 0.159, 1.015)
        if i in (1, 4, 8):
            trays(B, p, x + 0.419, y - 0.151, 1.014, 21)
        if i in (2, 5):
            for j in range(4):
                B.lathe(
                    p.iron,
                    x - 0.521 + j * 0.132,
                    y - 0.157,
                    [(1.009, 0.051), (1.107, 0.056), (1.108, 0.046), (1.097, 0.044)],
                )
        if i == 5:
            box(p.ruby, x + 1.185, y - 0.079, 1.942, 0.152, 0.04, 0.14)
            legend("11", x + 1.185, y - 0.104, 1.943, 0.111, 0.086, p.wall)
        galley(B, p, x, y, i)
    # A backlit placard and a pump bottle at the till (07:05).
    a = x0 + pitch * 5.5
    box(p.frame, a + 0.584, y - 0.215, 1.184, 0.511, 0.088, 0.356)
    box(p.white, a + 0.584, y - 0.266, 1.184, 0.496, 0.011, 0.331)
    box(p.ruby, a + 0.584, y - 0.274, 1.299, 0.491, 0.008, 0.036)
    B.lathe(
        p.wall,
        a + 0.162,
        y - 0.145,
        [(1.009, 0.044), (1.132, 0.044), (1.151, 0.012), (1.185, 0.012)],
    )
    box(p.grey, a + 0.138, y - 0.145, 1.191, 0.085, 0.018, 0.011)
    a = x0 + pitch * 3.61
    box(p.red, a, y - 0.253, 2.893, 2.558, 0.086, 0.473)
    legend("粤湘小炒", a, y - 0.308, 2.89, 2.294, 0.379, p.wall)
    for x in (x0 - 0.096, x0 + width + 0.096):
        box(p.wall, x, y + 1.451, 2.311, 0.184, 3.741, 4.622)
    # 07:05 — staff door faces along the queue, rather than into the pass.
    a, b = -17.35, 38.806
    box(p.wall, a, b, 3.42, 0.194, 2.07, 2.37)
    box(p.wall, a, b - 1.75, 2.302, 0.194, 1.43, 4.604)
    box(p.wall, a, b + 1.904, 2.302, 0.194, 1.738, 4.604)
    box(p.wall, a + 0.917, y, 2.302, 1.71, 0.212, 4.604)
    box(p.ink, a + 0.108, b - 1.75, 0.068, 0.033, 1.43, 0.136)
    for s in (-1, 1):
        box(p.iron, a + 0.031, b + s * 1.001, 1.123, 0.148, 0.074, 2.246)
        box(p.seat, a + 0.045, b + s * 0.481, 1.115, 0.089, 0.95, 2.22)
        box(p.iron, a + 0.099, b + s * 0.481, 0.107, 0.016, 0.951, 0.172)
        box(p.iron, a + 0.09, b + s * 0.08, 1.019, 0.019, 0.086, 0.271)
        B.pipe(
            p.frame,
            (a + 0.121, b + s * 0.081, 0.986),
            (a + 0.121, b + s * 0.293, 0.986),
            0.016,
            9,
        )
        for j, c in enumerate("厨房重地" if s < 0 else "闲人免进"):
            legend(
                c,
                a + 0.094,
                b + s * 0.431,
                1.822 - j * 0.185,
                0.146,
                0.14,
                p.drip,
                pi / 2,
            )
    box(p.iron, a + 0.024, b, 2.238, 0.154, 2.056, 0.066)
    box(p.black, a + 0.157, b - 1.706, 2.562, 0.125, 0.672, 0.243)
    box(p.green, a + 0.224, b - 1.706, 2.562, 0.012, 0.635, 0.217)
    legend("安全出口", a + 0.235, b - 1.706, 2.56, 0.431, 0.096, p.white, pi / 2)
    box(p.iron, a + 0.143, b - 1.705, 1.162, 0.101, 0.162, 0.234)
    box(p.black, a + 0.2, b - 1.705, 1.168, 0.015, 0.124, 0.19)
    box(p.green, a + 0.209, b - 1.705, 1.237, 0.012, 0.084, 0.016)
    for j in range(4):
        for k in range(3):
            box(
                p.grey,
                a + 0.209,
                b - 1.705 + (k - 1) * 0.034,
                1.187 - j * 0.028,
                0.011,
                0.02,
                0.018,
            )
    light(a + 1.08, b, 3.076, 1.95, 3.286, 421, (0.86, 0.934, 1))
    for k in range(3):
        light(x0 + 4 + 8 * k, y + 1.47, 3.045, 7.1, 1.34, 1250, (0.83, 0.984, 1))
        light(x0 + 4 + 8 * k, y - 2.3, 3.137, 7.6, 2.46, 844, (1, 0.96, 0.87))
    B.end()


def cashier(B, p, x, y):
    """06:15 freestanding till, green instructional panel and fire cabinet."""
    box = B.block
    box(p.frame, x, y, 0.072, 2.705, 0.73, 0.144)
    box(p.chair, x, y, 0.516, 2.784, 0.82, 0.792)
    box(p.wall, x, y, 0.933, 2.874, 0.885, 0.061)
    box(p.bin, x - 0.20, y - 0.422, 0.513, 1.827, 0.022, 0.769)
    box(p.wall, x - 0.2, y - 0.435, 0.436, 1.66, 0.009, 0.456)
    box(p.ruby, x + 0.998, y - 0.427, 0.778, 0.721, 0.021, 0.21)
    legend("结算区", x + 0.998, y - 0.441, 0.779, 0.559, 0.141, p.wall)
    legend("用 餐 指 引", x - 0.2, y - 0.44, 0.776, 1.22, 0.136, p.wall)
    till(B, p, x + 0.145, y, 0.965)
    box(p.iron, x - 0.452, y - 0.11, 0.984, 0.454, 0.33, 0.048)


def curtain(B, p, x, y, w, ang):
    # Translucent pleated blue curtains visible beyond the moon windows.
    c, s = cos(ang), sin(ang)
    box = B.block
    box(p.iron, x, y, 3.514, w, 0.044, 0.048, ang)
    n = round(w * 12)
    v = []
    for i in range(n + 1):
        a = (i / n - 0.5) * w
        b = 0.054 * (-1) ** i
        for z in (0.392 + 0.03 * sin(1.2 * i), 3.49):
            v.append((x + a * c - b * s, y + a * s + b * c, z))
    B.solid(p.sky, v, [(j, j + 2, j + 3, j + 1) for j in range(0, 2 * n, 2)])


def soffit(B, p, x, y, w, d):
    box = B.block
    box(p.wall, x, y, 3.011, w, d, 0.19)
    box(p.wall, x, y, 3.178, w + 0.239, d + 0.197, 0.173)
    for t in (-1, 1):
        box(p.ink, x + (w / 2 - 0.098) * t, y, 2.891, 0.053, d - 0.08, 0.048)
        for j in range(round(d * 6)):
            box(
                p.ink,
                x + (w / 2 - 0.083) * t,
                y - d / 2 + 0.074 + j / 6,
                2.858,
                0.124,
                0.061,
                0.041,
            )
    for t in (-1, 1):
        for j in range(round(d / 1.24)):
            a, b = x + w * 0.235 * t, y - d / 2 + 0.68 + j * 1.24
            B.pipe(p.white, (a, b, 2.902), (a, b, 2.92), 0.057, 10)
    light(x, y, 2.85, w * 0.89, d * 0.82, w * d * 18, (1, 0.94, 0.829))


def east(p, R):
    B = Batch("47  |  三楼临窗木椅与结算区")
    for region in (
        (16, 6.2, 6, 9.4),
        (22.19, 8.35, 6.38, 5.1),
        (22, 18, 18, 14.2),
        (33.14, 20.65, 4.28, 8.9),
    ):
        ceiling(B, p, *region)
    fire(B, p, 13.83, 8.67)
    fire(B, p, 23.194, 17.71)
    cashier(B, p, 16.953, 9.994)
    for j in range(3):
        for a in (15, 16.401, 18.243):
            table(B, p, R, a, 2.49 + 2.419 * j)
    for x in (21.666, 23.07, 25.154):
        for y in (7.16, 9.45):
            table(B, p, R, x, y)
    for x in (15.1, 16.503, 20.46, 21.863, 25.76, 27.163, 29.711):
        for y in (12.191, 14.63, 19.365, 21.849, 24.147):
            table(B, p, R, x, y)
    for x in (32.479, 33.882, 36.012):
        for y in (17.934, 20.448, 22.694):
            table(B, p, R, x, y, 1 + int(y > 21))
    adverts(B, p, 21.16, 15.869)
    for i, x in enumerate((15.805, 21.16, 26.46)):
        screen(B, p, R, x, 16.06, i != 1)
        planter(B, p, R, x, 16.46, 2.867)
    soffit(B, p, *SOFFITS[0])
    pearl_lights(B, p, R, 21.15, 17.174, 11.413)
    for y in (16.33, 20.71):
        curtain(B, p, 32.896 + 0.58 * (y - 11.1), y, 4.132, pi / 3)
    B.end()
    B = Batch("48  |  三楼临窗亭与蓝帘餐区")
    ceiling(B, p, 30.104, 35.03, 16.142, 18.632)
    for x in (23.767, 25.17, 33.363, 34.766, 37.171):
        for j in range(7):
            table(B, p, R, x, 27.267 + j * 2.462, 0 if x < 36 else 1 + j % 2)
    for x in (27.893, 29.296):
        for y in (27.267, 29.729, 32.191, 34.653):
            table(B, p, R, x, y)
    pavilion(B, p, 29.646, 40.227)
    for a in (24.2, 29.8, 35.4):
        curtain(B, p, a, 43.9, 4.612, 0)
    for y in (28.64, 34.34, 40.04):
        curtain(B, p, 39.22, y, 4.5, pi / 2)
    screen(B, p, R, 24.515, 36.327)
    planter(B, p, R, 24.515, 36.621, 3.21)
    fire(B, p, 31.641, 31.219)
    B.end()


def west(p, R):
    B = Batch("49  |  三楼回收处与花窗餐厅")
    ceiling(B, p, -15.262, 5.676, 4.995, 8.746)
    ceiling(B, p, -18.662, 17.124, 12.027, 14.104)
    for a in (-15.974, -14.571):
        for j in range(3):
            table(B, p, R, a, 2.968 + 2.563 * j)
    for a in (-22.891, -21.488, -19.664, -15.835, -14.432):
        for j in range(5):
            table(B, p, R, a, 11.572 + 2.411 * j, 1 + j % 2 if a < -22 else 0)
    for y in (14.028, 16.441, 18.862, 21.276):
        table(B, p, R, -25.717, y, 1)
    screen(B, p, R, -21.514, 15.253)
    screen(B, p, R, -15.088, 15.253, False)
    fire(B, p, -18.289, 19.324)
    soffit(B, p, *SOFFITS[1])
    pearl_lights(B, p, R, -18.611, 12.726, 9.486)
    returns(B, p, -21.112, 24.337)
    for y in (13.8, 18.01, 21.95):
        curtain(
            B, p, -28.731 + 0.31 * abs(16.197 - y), y, 3.29, 2.10 if y < 16 else 1.28
        )
    B.end()


def rear(p, R):
    B = Batch("50  |  三楼花灯与明档前厅")
    ceiling(B, p, -4.121, 33.081, 31.816, 13.782)
    soffit(B, p, *SOFFITS[2])
    for x in (
        -17.478,
        -16.075,
        -12.116,
        -10.713,
        -4.876,
        -3.473,
        1.105,
        2.508,
        7.444,
        8.847,
    ):
        for y in (27.615, 30.052, 32.489, 34.926):
            table(B, p, R, x, y)
    for j, x in enumerate((-14.189, -8.352, -1.217, 5.017, 10.649)):
        screen(B, p, R, x, 35.994, j % 2 == 1)
    adverts(B, p, -14.189, 35.785)
    for x in (-8.319, -1.187, 5.004):
        planter(B, p, R, x, 32.287, 0.782)
    fire(B, p, 10.583, 29.178)
    fire(B, p, -14.242, 32.225)
    pearl_lights(B, p, R, -9.147, 37.231, 12.16)
    pearl_lights(B, p, R, 4.024, 37.231, 11.962)
    cart(B, p, -13.943, 39.187)
    B.end()


def build():
    p = Palette()
    rng = Random(615)
    windows(p)
    east(p, rng)
    west(p, rng)
    rear(p, rng)


def adverts(B, p, x, y):
    """06:40. Keep the three roll-up frames and print colour blocks.
    The menu, QR codes and precise contents are unreadable in this shot."""
    box = B.block
    chartreuse = mat("灯片青柠", "#aadc47", 0.44)
    for j, shade in enumerate((p.ruby, p.leaf, chartreuse)):
        a = x + (j - 1) * 0.816
        box(p.iron, a, y, 0.043, 0.797, 0.398, 0.086)
        box(p.wall, a, y, 0.996, 0.784, 0.045, 1.868)
        box(shade, a, y - 0.024, 1.007, 0.748, 0.009, 1.808)
        box(p.chair if j == 2 else p.oak, a, y - 0.032, 0.204, 0.748, 0.009, 0.174)
        box(p.wall, a, y - 0.033, 1.756, 0.636, 0.008, 0.184)
        for k in (-1, 1):
            u = a + 0.386 * k
            B.pipe(p.iron, (u, y, 0.042), (u, y, 2.023), 0.012)
        B.pipe(p.iron, (a - 0.389, y, 2.023), (a + 0.389, y, 2.023), 0.012)
        for r, m, h in ((0.33, p.wall, 0.038), (0.302, p.chair, 0.041)):
            B.pipe(m, (a, y - h, 1.02), (a, y - h - 0.003, 1.02), r, 20)
    box(p.ruby, x, y, 2.535, 2.487, 0.154, 0.347)
    box(p.wall, x, y - 0.081, 2.535, 2.43, 0.014, 0.297)
    for i in range(4):
        a = x - 0.979 + i * 0.251
        B.pipe(p.red, (a, y - 0.092, 2.53), (a, y - 0.095, 2.53), 0.099, 12)
    box(p.green, x + 0.693, y - 0.092, 2.534, 0.703, 0.01, 0.026)
    B.solid(
        p.green,
        [
            (x + 0.941, y - 0.103, 2.466),
            (x + 1.128, y - 0.103, 2.534),
            (x + 0.941, y - 0.103, 2.602),
        ],
        [(0, 1, 2)],
    )


def wash(B, p, x, y):
    """07:55. Backboard, sorting bins, splash rail and framed notices."""
    box = B.block
    box(p.wall, x, y + 1.563, 1.812, 5.256, 0.183, 3.624)
    box(p.iron, x, y + 1.442, 0.721, 5.254, 0.068, 1.442)
    box(p.iron, x, y + 1.192, 0.444, 4.986, 0.49, 0.856)
    box(p.iron, x, y + 1.14, 0.912, 5.023, 0.608, 0.092)
    for a in (-1.56, 0, 1.56):
        box(p.ink, x + a, y + 1.128, 0.962, 1.275, 0.424, 0.013)
        B.pipe(p.iron, (x + a, y + 1.341, 0.921), (x + a, y + 1.341, 1.243), 0.019)
        B.pipe(p.iron, (x + a, y + 1.341, 1.243), (x + a, y + 1.109, 1.243), 0.019)
        box(p.iron, x + a, y + 1.467, 1.983, 1.496, 0.051, 0.874)
        box(p.wall, x + a, y + 1.437, 1.983, 1.441, 0.011, 0.812)
        box(p.drip, x + a, y + 1.428, 2.304, 1.441, 0.012, 0.079)
        for k in range(6):
            box(
                p.grey,
                x + a,
                y + 1.427,
                2.147 - k * 0.077,
                1.264 - k % 2 * 0.129,
                0.008,
                0.019,
            )
    for a in (-1.615, 1.615):
        box(p.blue, x + a, y + 0.071, 1.113, 0.871, 0.446, 0.184)
        box(p.blue, x + a, y + 0.071, 1.211, 0.902, 0.496, 0.031)
        box(p.black, x + a, y + 0.071, 1.229, 0.818, 0.41, 0.012)
    light(x, y + 0.284, 2.38, 4.087, 0.773, 489, (0.81, 0.918, 1))

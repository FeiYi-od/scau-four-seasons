# SPDX-License-Identifier: GPL-3.0-only
"""Teaching block 2. Four parked cars and a worn shoulder. Blender 5.2, metres and Z up.
Insert apply(w) after forest67.apply(w), only in the lane world. No handlers or image files.
Silhouettes and colours follow the four overlapping profiles at 12:10.5–12:11.3.
No make, plate number, stall count, measured dimension or parking rule is implied.
"""

from math import cos, sin, sqrt, pi, tau, hypot, radians
from random import Random
from dataclasses import dataclass
import numpy as np
import bpy
from mathutils import Matrix as M, Vector as V
from camera66 import Track
from world66 import hit
from surface66 import Graph
import profile67 as k

D = bpy.data
UP = V((0.0, 0.0, 1.0))
TAG = "林荫停靠67 · "
LABEL = TAG + "扬子江路北侧"


def sat(t):
    return min(1.0, max(0.0, t))


def ease(a, b, t):
    t = sat((t - a) / (b - a))
    return t * t * (3.0 - 2.0 * t)


def sequence(points, step):
    out = []
    a = sorted(set(float(x) for x in points))
    for l, r in zip(a, a[1:]):
        if r - l < 0.000025:
            continue
        n = max(1, round((r - l) / step))
        out.extend(l + (r - l) * i / n for i in range(n))
    return [*out, a[-1]]


def interp(ctrl, x):
    # Cubic interpolation limited to avoid overhangs at the deck lid and hood.
    if x <= ctrl[0][0]:
        return ctrl[0][1]
    if x >= ctrl[-1][0]:
        return ctrl[-1][1]
    for i in range(len(ctrl) - 1):
        a, b = ctrl[i], ctrl[i + 1]
        if x > b[0]:
            continue

        def tangent(j):
            if j == 0 or j == len(ctrl) - 1:
                return (b[1] - a[1]) / (b[0] - a[0])
            p, q, t = ctrl[j - 1 : j + 2]
            v = (q[1] - p[1]) / (q[0] - p[0])
            w = (t[1] - q[1]) / (t[0] - q[0])
            return 2.0 * v * w / (v + w) if v * w > 0 else 0.0

        length = b[0] - a[0]
        t = (x - a[0]) / length
        return (
            a[1]
            + (b[1] - a[1]) * t * t * (3 - 2 * t)
            + length * t * (t - 1) * ((t - 1) * tangent(i) + t * tangent(i + 1))
        )


def material(name, rgb, rough=0.43, metal=0.0, coat=0.0, glass=0.0):
    m = D.materials.new(TAG + name)
    m.use_nodes = True
    m.diffuse_color = (*rgb, 1)
    m.metallic = metal
    m.roughness = rough
    nodes = m.node_tree.nodes
    links = m.node_tree.links
    bs = next(n for n in nodes if n.type == "BSDF_PRINCIPLED")
    for name, v in [
        ("Base Color", m.diffuse_color),
        ("Metallic", metal),
        ("Roughness", rough),
        ("Coat Weight", coat),
        ("Coat Roughness", 0.245),
        ("Specular IOR Level", 0.41),
    ]:
        bs.inputs[name].default_value = v
    if glass:
        # Thin, mildly tinted glass, with a specular lobe and a dark cabin behind it.
        out = next(n for n in nodes if n.type == "OUTPUT_MATERIAL")
        out.location = (620, 260)
        trans = nodes.new("ShaderNodeBsdfTransparent")
        trans.location = (-20, -390)
        trans.inputs[0].default_value = (0.694, 0.806, 0.819, 1)
        mix = nodes.new("ShaderNodeMixShader")
        mix.location = (366, 244)
        mix.inputs[0].default_value = glass
        links.new(bs.outputs[0], mix.inputs[1])
        links.new(trans.outputs[0], mix.inputs[2])
        links.new(mix.outputs[0], out.inputs[0])
    return m


def palette():
    mat = material
    return dict(
        tyre=mat("轮胎侧壁", (0.018, 0.017, 0.016), 0.795),
        tread=mat("橡胶胎面", (0.012, 0.013, 0.012), 0.752),
        wheel=mat("缎面轮辐", (0.364, 0.387, 0.393), 0.341, 0.59),
        rim=mat("轮圈暗银", (0.151, 0.159, 0.166), 0.465, 0.57),
        brake=mat("刹车盘", (0.069, 0.066, 0.059), 0.67, 0.4),
        under=mat("底板与轮罩", (0.014, 0.015, 0.017), 0.783),
        seal=mat("车窗胶边", (0.012, 0.014, 0.017), 0.571),
        black=mat("哑光饰板", (0.032, 0.034, 0.038), 0.47, 0.17, 0.092),
        chrome=mat("拉丝亮边", (0.37, 0.388, 0.395), 0.337, 0.62),
        grille=mat("深色进气格栅", (0.015, 0.018, 0.021), 0.592, 0.15),
        glass=mat("灰蓝侧玻璃", (0.015, 0.026, 0.031), 0.212, 0.09, 0.38, 0.41),
        screen=mat("风挡夹层玻璃", (0.014, 0.023, 0.029), 0.196, 0.08, 0.44, 0.53),
        cabin=mat("座椅织物", (0.067, 0.063, 0.058), 0.788),
        trim=mat("内门衬", (0.038, 0.037, 0.036), 0.701),
        red=mat("尾灯红透镜", (0.234, 0.008, 0.009), 0.27, 0.12, 0.4),
        ruby=mat("尾灯暗红", (0.109, 0.005, 0.006), 0.31, 0.1, 0.31),
        head=mat("前灯银罩", (0.305, 0.337, 0.35), 0.272, 0.44, 0.38),
        reflect=mat("倒车灯罩", (0.421, 0.411, 0.387), 0.311, 0.32, 0.25),
        shadow=mat("门缝深灰", (0.053, 0.057, 0.055), 0.62),
        mirror=mat("外后视镜", (0.132, 0.164, 0.178), 0.192, 0.74),
    )


def link(col, name, data, parent=None):
    o = D.objects.new(TAG + name, data)
    col.objects.link(o)
    if parent is not None:
        o.parent = parent
    return o


class Mesh:
    def __init__(self):
        self.v = []
        self.f = []
        self.material = []
        self.idx = []
        self.soft = []

    def add(self, v, f, mat, soft=True):
        n = len(self.v)
        self.v.extend(tuple(p) for p in v)
        for i, row in enumerate(f):
            m = mat[i] if isinstance(mat, list) else mat
            if m not in self.material:
                self.material.append(m)
            self.f.append(tuple(j + n for j in row))
            self.idx.append(self.material.index(m))
            self.soft.append(soft)

    def grid(self, rows, mat, reverse=False, soft=True):
        # Increasing first index crossed with increasing second index.
        v = []
        f = []
        ms = []
        w = len(rows[0])
        for i, row in enumerate(rows):
            v.extend(row)
            if not i:
                continue
            for j in range(w - 1):
                a = (i - 1) * w + j
                q = (a, a + w, a + w + 1, a + 1)
                f.append(q[::-1] if reverse else q)
                ms.append(mat(i - 1, j) if callable(mat) else mat)
        self.add(v, f, ms, soft)

    def rod(self, p, q, r, mat, n=8, end=None):
        p, q = V(p), V(q)
        d = (q - p).normalized()
        if d.length < 0.9:
            return
        u = d.orthogonal().normalized()
        v = d.cross(u)
        end = end if end is not None else r
        vs = [
            o + (cos(tau * i / n) * u + sin(tau * i / n) * v) * h
            for o, h in ((p, r), (q, end))
            for i in range(n)
        ]
        self.add(vs, [(i, (i + 1) % n, (i + 1) % n + n, i + n) for i in range(n)], mat)
        self.add(vs[:n], [tuple(range(n - 1, -1, -1))], mat, False)
        self.add(vs[n:], [tuple(range(n))], mat, False)

    def box(self, p, d, m):
        p = V(p)
        x, y, z = [i * 0.5 for i in d]
        self.add(
            [
                p + V((i * x, j * y, k * z))
                for k in (-1, 1)
                for i, j in ((-1, -1), (1, -1), (1, 1), (-1, 1))
            ],
            [(3, 2, 1, 0), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)],
            m,
            False,
        )

    def oval(self, p, r, m, n=16, k=9):
        # Rounded mirror shells, headrests and seat cushions.
        x, y, z = p
        a, b, c = r
        v = [(x, y, z - c)]
        for j in range(1, k):
            h = pi * (j / k - 0.5)
            v.extend(
                (
                    x + a * cos(h) * cos(tau * i / n),
                    y + b * cos(h) * sin(tau * i / n),
                    z + c * sin(h),
                )
                for i in range(n)
            )
        v.append((x, y, z + c))
        f = []
        for i in range(n):
            j = (i + 1) % n
            f.append((0, 1 + j, 1 + i))
            f.append((len(v) - 1, 1 + (k - 2) * n + i, 1 + (k - 2) * n + j))
            for l in range(k - 2):
                q = 1 + l * n
                f.append((q + i, q + j, q + n + j, q + n + i))
        self.add(v, f, m)

    def finish(self, name):
        me = D.meshes.new(TAG + name)
        me.from_pydata(self.v, [], self.f)
        for m in self.material:
            me.materials.append(m)
        me.polygons.foreach_set("material_index", self.idx)
        me.polygons.foreach_set("use_smooth", self.soft)
        me.update()
        return me


@dataclass(frozen=True)
class Spec:
    name: str
    kind: str
    f: float
    r: float
    yaw: float
    length: float
    width: float
    height: float
    wheelbase: float
    radius: float
    spokes: int
    paint: tuple


CARS = (
    Spec(
        "银白三厢",
        "sedan",
        19.61,
        7.84,
        87.8,
        4.75,
        1.835,
        1.462,
        2.785,
        0.326,
        5,
        (0.563, 0.571, 0.552),
    ),
    Spec(
        "石墨灰掀背",
        "hatch",
        24.64,
        6.65,
        94.2,
        4.40,
        1.806,
        1.533,
        2.652,
        0.325,
        7,
        (0.095, 0.088, 0.078),
    ),
    Spec(
        "靛蓝轿车",
        "fastback",
        30.47,
        5.65,
        -94.5,
        4.58,
        1.819,
        1.435,
        2.704,
        0.319,
        6,
        (0.019, 0.084, 0.226),
    ),
    Spec(
        "浅灰高顶车",
        "wagon",
        34.61,
        6.19,
        -86.3,
        4.62,
        1.893,
        1.751,
        2.721,
        0.353,
        5,
        (0.392, 0.409, 0.401),
    ),
)


def wheel(spec, m):
    """Turned tyre section and open alloy spokes. The outer face points to +Y."""
    g = Mesh()
    r = spec.radius
    b = 0.106 if spec.kind != "wagon" else 0.115
    n = 52

    def lathe(prof, colour):
        rows = [
            [
                (radius * cos(a), offset, max(-r + 0.0032, radius * sin(a)))
                for a in np.linspace(0.0, tau, n + 1)
            ]
            for radius, offset in prof
        ]
        g.grid(rows, colour)

    # Profile runs from the inboard bead outward along tread to the outboard face.
    rings = [
        (0.642 * r, -b * 0.86),
        (0.747 * r, -b * 0.995),
        (0.846 * r, -b),
        (0.955 * r, -b * 0.913),
        (0.992 * r, -b * 0.808),
        (r, -b * 0.67),
        (r, -b * 0.38),
        (r, -b * 0.09),
        (r, b * 0.35),
        (r, b * 0.679),
        (0.992 * r, b * 0.816),
        (0.965 * r, b * 0.937),
        (0.884 * r, b),
        (0.790 * r, b * 1.004),
        (0.691 * r, b * 0.952),
        (0.64 * r, b * 0.918),
    ]
    lathe(rings, lambda i, j: m["tread"] if 4 <= i <= 9 else m["tyre"])
    lathe(
        [
            (0.64 * r, b * 0.918),
            (0.654 * r, b * 1.01),
            (0.64 * r, b * 1.04),
            (0.597 * r, b * 1.016),
            (0.575 * r, b * 0.947),
            (0.57 * r, -b * 0.78),
            (0.647 * r, -b * 0.86),
        ],
        m["wheel"],
    )
    g.rod((0, -0.061, 0), (0, 0.029, 0), r * 0.512, m["brake"], 32)
    g.rod((0, 0.026, 0), (0, b * 0.958, 0), r * 0.194, m["rim"], 24, r * 0.171)
    g.rod((0, b * 0.951, 0), (0, b * 1.004, 0), r * 0.134, m["wheel"], 22, r * 0.12)
    for j in range(spec.spokes):
        a = j * tau / spec.spokes
        for h in (-0.081, 0.081) if spec.spokes == 5 else (0.0,):

            def q(radius, adj, t):
                ang = a + adj
                return V((r * radius * cos(ang), t * b, r * radius * sin(ang)))

            widths = (0.212, 0.12, 0.055) if spec.spokes == 5 else (0.232, 0.147, 0.085)
            vs = [
                q(radius, drift + sign * w, t)
                for radius, w, drift in zip(
                    (0.11, 0.345, 0.616), widths, (0.0, h * 0.65 + 0.064, h + 0.083)
                )
                for t, sign in ((0.58, -1.0), (0.96, -1.0), (0.96, 1.0), (0.58, 1.0))
            ]
            fs = [
                (i + l, i + (l + 1) % 4, i + (l + 1) % 4 + 4, i + l + 4)
                for i in (0, 4)
                for l in range(4)
            ]
            g.add(vs, fs, m["wheel"], False)
    return g.finish(spec.name + " · 轮胎和轮辋")


class Car:
    def __init__(self, spec, m):
        self.spec = spec
        self.m = m
        self.g = Mesh()
        self.cabin = Mesh()
        self.paint = material(spec.name + " · 清漆", spec.paint, 0.328, 0.312, 0.465)
        self.half = spec.length * 0.5
        self.width = spec.width * 0.5
        self.wagon = spec.kind == "wagon"
        self.hatch = spec.kind in ("wagon", "hatch")
        self.wheels = [-0.5 * spec.wheelbase + 0.037, 0.5 * spec.wheelbase + 0.037]
        self.rc = spec.radius
        self.arch = self.rc + 0.053
        self.clearance = 0.207 if self.wagon else 0.157
        self.track = self.width - (0.144 if self.wagon else 0.136)
        # t is the longitudinal fraction from the centre; negative means aft.
        if self.wagon:
            self.breaks = (-0.981, -0.828, 0.229, 0.533)
            self.pillar = -0.102
            profile = [
                (-1.0, 0.982),
                (-0.981, 1.025),
                (-0.92, 1.397),
                (-0.828, 1.664),
                (-0.698, 1.722),
                (-0.096, 1.739),
                (0.117, 1.724),
                (0.229, 1.652),
                (0.42, 1.286),
                (0.533, 1.048),
                (0.727, 0.993),
                (0.93, 0.927),
                (1.0, 0.848),
            ]
        elif self.hatch:
            self.breaks = (-0.969, -0.691, 0.218, 0.533)
            self.pillar = -0.125
            profile = [
                (-1.0, 0.924),
                (-0.969, 0.998),
                (-0.87, 1.19),
                (-0.691, 1.423),
                (-0.596, 1.479),
                (-0.31, 1.523),
                (0.026, 1.512),
                (0.218, 1.427),
                (0.425, 1.106),
                (0.533, 0.943),
                (0.71, 0.88),
                (0.926, 0.774),
                (1.0, 0.699),
            ]
        elif spec.kind == "fastback":
            self.breaks = (-0.763, -0.377, 0.153, 0.484)
            self.pillar = -0.134
            profile = [
                (-1.0, 0.896),
                (-0.924, 0.942),
                (-0.763, 0.987),
                (-0.535, 1.227),
                (-0.377, 1.374),
                (-0.146, 1.425),
                (0.048, 1.394),
                (0.153, 1.341),
                (0.322, 1.113),
                (0.484, 0.883),
                (0.725, 0.819),
                (0.93, 0.738),
                (1.0, 0.664),
            ]
        else:
            self.breaks = (-0.667, -0.36, 0.162, 0.476)
            self.pillar = -0.138
            profile = [
                (-1.0, 0.879),
                (-0.945, 0.939),
                (-0.789, 0.961),
                (-0.667, 0.963),
                (-0.553, 1.109),
                (-0.36, 1.353),
                (-0.219, 1.421),
                (-0.029, 1.448),
                (0.10, 1.428),
                (0.162, 1.385),
                (0.308, 1.141),
                (0.476, 0.901),
                (0.743, 0.85),
                (0.932, 0.78),
                (1.0, 0.693),
            ]
        profile = [(t, z * spec.height / max(q[1] for q in profile)) for t, z in profile]
        self.profile = profile
        self.halfwidth = [
            (-1.0, 0.862 if self.hatch else 0.823),
            (-0.958, 0.943),
            (-0.864, 0.992),
            (-0.627, 1.0),
            (-0.357, 0.986),
            (0.167, 0.981),
            (0.588, 0.994),
            (0.746, 0.989),
            (0.882, 0.942),
            (0.958, 0.865),
            (1.0, 0.739),
        ]
        a, b, c, d = self.breaks
        self.side0 = a + (0.077 if self.hatch else 0.091)
        self.side1 = d - 0.046
        self.quarter = -0.594 if self.wagon else -0.564 if self.hatch else -0.435
        key = [-1.0, 1.0, -0.957, -0.903, -0.786, 0.802, 0.903, 0.951] + [q[0] for q in profile]
        for t in (
            a,
            b,
            c,
            d,
            self.side0,
            self.side1,
            self.pillar - 0.027,
            self.pillar + 0.027,
            self.quarter,
        ):
            key.extend((t - 0.011, t, t + 0.011))
        self.ts = sequence([t for t in key if -1 <= t <= 1], 0.021)
        self.exterior()
        self.interior()
        self.details()

    def section(self, t):
        a, b, c, d = self.breaks
        width = self.width * interp(self.halfwidth, t)
        top = interp(self.profile, t)
        aft = 0.999 if self.wagon else 0.933 if self.hatch else 0.889
        front = 0.972 if self.wagon else 0.846 if self.hatch else 0.807
        deck = aft + (front - aft) * sat((t - a) / (d - a))
        belt = min(top - 0.059, deck)
        light = ease(0.008, 0.49, top - belt - 0.048)
        rail = width * (0.929 - 0.151 * light)
        return width, belt, top, rail

    def skin(self, t, z, side):
        width, belt, top, rail = self.section(t)
        x = t * self.half
        if z <= belt:
            f = sat((z - self.clearance) / (belt - self.clearance))
            bulge = max(1.0 - ((x - q) / 0.61) ** 2 for q in self.wheels)
            y = width * (
                interp(
                    (
                        (0.0, 0.90),
                        (0.10, 0.942),
                        (0.19, 0.958),
                        (0.42, 0.969),
                        (0.73, 0.988),
                        (0.88, 0.993),
                        (1.0, 0.976),
                    ),
                    f,
                )
                + 0.018 * max(0.0, bulge) * sin(f * pi)
            )
        else:
            u = sat((z - belt) / (top - 0.045 - belt))
            y = width * 0.976 + (rail - width * 0.976) * u + 0.012 * sin(pi * u)
        return (x, y * side, z)

    def upper(self, t, s):
        width, belt, top, rail = self.section(t)
        z = top - 0.045 * abs(s) ** 2.7
        if t > self.breaks[3] or t < self.breaks[0]:
            z += (
                0.012
                * max(0.0, 1.0 - abs(abs(s) - 0.68) * 6.1)
                * ease(0.0, 0.085, max(t - self.breaks[3], self.breaks[0] - t))
            )
        return t * self.half, s * rail, z

    def exterior(self):
        g, m = self.g, self.m
        a, b, c, d = self.breaks
        ts = self.ts
        # Curved shoulder and roof. Rubber edges and panes replace sections of the shell.
        ss = sorted(
            set(
                s * j
                for s in (-1.0, 1.0)
                for j in (0.0, 0.21, 0.42, 0.58, 0.675, 0.79, 0.848, 0.891, 0.928, 0.945, 1.0)
            )
        )

        def roofmat(i, j):
            t = 0.5 * (ts[i] + ts[i + 1])
            s = abs(0.5 * (ss[j] + ss[j + 1]))
            if s > 0.928:
                return self.paint
            for l, h in ((a, b), (c, d)):
                if l < t < h:
                    if l + 0.011 < t < h - 0.011 and s < 0.891:
                        return m["screen"]
                    return m["seal"]
            return self.paint

        g.grid([[self.upper(t, s) for s in ss] for t in ts], roofmat)
        for side in (-1, 1):
            glass_s = (0.0, 0.046, 0.083, 0.37, 0.69, 0.919, 0.954, 1.0)

            def greenhouse(i, j):
                t = 0.5 * (ts[i] + ts[i + 1])
                s = 0.5 * (glass_s[j] + glass_s[j + 1])
                if not self.side0 < t < self.side1:
                    return self.paint
                if s < 0.046:
                    return m["chrome"]
                if s > 0.954:
                    return self.paint
                if s < 0.083 or s > 0.919:
                    return m["seal"]
                if abs(t - self.pillar) < 0.027 or abs(t - self.quarter) < 0.011:
                    return m["seal"]
                if t < self.side0 + 0.011 or t > self.side1 - 0.011:
                    return m["black"]
                return m["glass"]

            def cell(t, f):
                width, belt, z, rail = self.section(t)
                return self.skin(t, belt + (z - 0.045 - belt) * f, side)

            g.grid([[cell(t, f) for f in glass_s] for t in ts], greenhouse, side > 0)
            self.body_sides(side)
        self.end(-1)
        self.end(1)
        # The dark belly stays between the wheelhouses; it does not bridge the tyre openings.
        g.box(
            (0, 0, self.clearance + 0.060),
            (self.spec.length - 0.26, self.width * 1.35, 0.11),
            m["under"],
        )

    def body_sides(self, side):
        g, m = self.g, self.m
        ts = self.ts
        arch = self.arch
        h = self.half
        r = self.rc
        low = self.clearance
        points = list(ts)
        for cx in self.wheels:
            points.extend((cx + sign * (arch + 0.024)) / h for sign in (-1, 1))
            points.extend((cx + arch * cos(t)) / h for t in np.linspace(0.0, pi, 30))
        points = sequence(points, 0.025)

        def rocker(t):
            x = t * h
            dist = min(abs(cx - x) for cx in self.wheels)
            base = low + 0.067 * ease(0.84, 1.0, abs(t))
            if dist <= arch + 1.0e-7:
                return r + sqrt(max(0.0, arch * arch - dist * dist))
            return base + (r - base) * ease(arch + 0.024, arch, dist)

        bands = (0.0, 0.042, 0.088, 0.165, 0.245, 0.42, 0.64, 0.78, 0.835, 0.895, 0.946, 1.0)

        def skin(t, f):
            z0 = rocker(t)
            z1 = self.section(t)[1]
            return self.skin(t, z0 + (z1 - z0) * f, side)

        def colour(i, j):
            t = 0.5 * (points[i] + points[i + 1])
            f = (bands[j] + bands[j + 1]) * 0.5
            if t < -0.849 and f > 0.697:
                if f < 0.798 and t < -0.903:
                    return m["reflect"]
                if f > 0.96 and t > -0.952:
                    return self.paint
                return m["ruby"] if f < 0.89 else m["red"]
            if t > 0.845 and f > 0.679:
                return m["head"] if f < 0.96 else m["chrome"]
            if f < 0.042:
                return m["black"] if self.wagon else m["under"]
            if self.wagon and f < 0.13:
                return m["black"]
            return self.paint

        g.grid([[skin(t, q) for q in bands] for t in points], colour, side > 0)
        for l, q in (
            (-h, self.wheels[0] - arch - 0.022),
            (self.wheels[0] + arch + 0.022, self.wheels[1] - arch - 0.022),
            (self.wheels[1] + arch + 0.022, h),
        ):
            run = [t for t in points if l <= t * h <= q]
            g.grid(
                [[skin(t, 0.0), (t * h, side * self.width * 0.645, low + 0.029)] for t in run],
                m["under"],
                side < 0,
            )
        for cx in self.wheels:
            rows = []
            for step in np.linspace(pi, 0.0, 34):
                t = (cx + arch * cos(step)) / h
                z = r + arch * sin(step)
                pos = V(self.skin(t, z, side))
                out = pos + V((0.016 * cos(step), side * 0.004, 0.016 * sin(step)))
                inner = V((pos.x, side * (self.track - 0.152), pos.z))
                rows.append(
                    [out, pos + V((0, side * 0.007, 0)), inner, (pos.x, inner.y, low + 0.04)]
                )
            g.grid(
                rows, lambda i, j: self.paint if j == 0 and not self.wagon else m["under"], side > 0
            )

    def end(self, sgn):
        g, m = self.g, self.m
        w, belt, top, rail = self.section(sgn)
        # Rounded bumper corners and a moulded centre recess without characters or a logo.
        vv = [0.0, 0.042, 0.10, 0.21, 0.268, 0.372, 0.48, 0.58, 0.675, 0.73, 0.805, 0.87, 0.93, 1.0]
        yy = sorted(
            set(
                i * s
                for i in (-1.0, 1.0)
                for s in (0.0, 0.14, 0.271, 0.357, 0.462, 0.546, 0.68, 0.81, 0.924, 1.0)
            )
        )

        def point(f, t):
            z0 = self.clearance + 0.067
            z = z0 + f * (belt - z0)
            width = self.skin(sgn, z, 1)[1]
            bump = (0.035 + 0.071 * sin(pi * f) ** 1.4) * max(0.0, 1.0 - abs(t) ** 2.5)
            delta = (
                0.024 * ease(0.48, 0.32, abs(t)) * ease(0.23, 0.46, f) * (1.0 - ease(0.57, 0.7, f))
            )
            return (sgn * (self.half + bump - delta), t * width, z)

        def mat(i, j):
            v = abs(0.5 * (yy[i] + yy[i + 1]))
            f = 0.5 * (vv[j] + vv[j + 1])
            if f < 0.10:
                return m["black"]
            if sgn > 0:
                if 0.1 < f < 0.48 and v < 0.68:
                    return m["grille"]
                if 0.675 < f < 0.93 and v < 0.545:
                    return m["grille"]
                if f > 0.675 and v > 0.545:
                    return m["head"] if f < 0.93 else m["chrome"]
            else:
                if f > 0.675 and v > 0.545:
                    return m["red"] if f > 0.73 else m["ruby"]
                if 0.372 < f < 0.674 and v < 0.271:
                    return m["black"]
                if 0.21 < f < 0.268 and 0.68 < v < 0.924:
                    return m["ruby"]
            return self.paint

        g.grid([[point(f, t) for f in vv] for t in yy], mat, sgn < 0)

        def cap(t):
            x, y, z = point(1.0, t)
            a, b, c = self.upper(sgn, t)
            return [(x, y, z), (0.35 * a + 0.65 * x, 0.37 * b + 0.63 * y, c - 0.007), (a, b, c)]

        g.grid([cap(t) for t in yy], self.paint, sgn < 0)
        g.grid(
            [
                [
                    point(0.0, t),
                    (sgn * (self.half - 0.16), t * self.width * 0.662, self.clearance + 0.015),
                ]
                for t in yy
            ],
            m["under"],
            sgn > 0,
        )
        # Small integrated lip on the high rear door. Cross section returns into the painted roof.
        if self.hatch and sgn < 0:
            t0 = self.breaks[1]
            rows = []
            for t in np.linspace(-0.94, 0.94, 18):
                p = V(self.upper(t0, float(t)))
                rows.append(
                    [
                        p + V((0.086, 0.0, 0.032)),
                        p + V((-0.094, 0.0, 0.039)),
                        p + V((-0.097, 0.0, 0.011)),
                        p + V((0.028, 0.0, -0.022)),
                    ]
                )
            g.grid(rows, lambda i, j: self.paint if j < 2 else m["black"])

    def interior(self):
        g, m = self.cabin, self.m
        s = self.spec
        z0 = 0.065 if self.wagon else 0
        g.box((-0.073, 0, 0.431 + z0), (2.413, 1.178, 0.294), m["trim"])
        # Front and rear rows are visible through continuous curved glazing.
        for side in (-1, 1):
            for x in (0.012, -0.829):
                sy = side * (0.339 if x < 0 else 0.387)
                g.oval(
                    (x, sy, 0.552 + z0),
                    (0.286, 0.254 if x < 0 else 0.291, 0.126),
                    m["cabin"],
                    15,
                    8,
                )
                g.oval(
                    (x - 0.203, sy, 0.822 + z0),
                    (0.124, 0.246 if x < 0 else 0.266, 0.317),
                    m["cabin"],
                    16,
                    10,
                )
                head_z = min(1.161 + z0, self.section((x - 0.25) / self.half)[2] - 0.18)
                g.oval((x - 0.229, sy, head_z), (0.086, 0.161, 0.106), m["trim"], 14, 8)
            g.box((-0.011, side * 0.734, 0.627 + z0), (1.712, 0.072, 0.324), m["trim"])
        g.oval((0.764, 0, 0.718 + z0), (0.381, 0.745, 0.126), m["trim"], 20, 10)
        g.oval((-1.232, 0, 0.805 + z0), (0.393, 0.704, 0.068), m["trim"], 20, 8)
        g.rod((0.685, 0.387, 0.741 + z0), (0.401, 0.387, 0.893 + z0), 0.042, m["black"], 10)

        def steering(i):
            a = i * tau / 18
            return (0.401 - 0.076 * cos(a), 0.387 + 0.166 * sin(a), 0.893 + z0 + 0.151 * cos(a))

        for i in range(18):
            g.rod(steering(i), steering(i + 1), 0.018, m["black"], 6)
        g.rod(steering(4), steering(13), 0.028, m["black"], 8)

    def details(self):
        g, m = self.g, self.m
        for side in (-1, 1):

            def at(t, h):
                _, belt, _, _ = self.section(t)
                x, y, z = self.skin(t, belt - h, side)
                return V((x, y + 0.006 * side, z))

            # Recessed door breaks, handles, mirror arms and the dark face of the mirror housing.
            for t in (self.pillar, -0.44, 0.414):
                p = at(t, 0.027)
                for i in range(1, 8):
                    shift = (0.165 if t < -0.3 else -0.042 if t > 0 else -0.023) * (i / 7.0) ** 2
                    q = at(t + shift, (0.567 if self.wagon else 0.536) * i / 7.0)
                    g.rod(p, q, 0.0049, m["shadow"], 5)
                    p = q
            for t in (0.018, -0.367):
                p = at(t, 0.114)
                g.oval(p, (0.096, 0.018, 0.021), m["shadow"], 14, 7)
                g.oval(
                    p + V((0.008, 0.009 * side, 0.006)), (0.083, 0.024, 0.018), self.paint, 14, 7
                )
            p = at(0.355, -0.058)
            q = p + V((-0.033, 0.128 * side, 0.046))
            g.rod(p - V((0, side * 0.063, 0.003)), q, 0.029, m["black"], 9, 0.023)
            g.oval(q, (0.082, 0.117, 0.055), self.paint, 14, 8)
            g.oval(q + V((-0.051, 0.009 * side, 0)), (0.038, 0.103, 0.045), m["mirror"], 14, 8)
            if self.wagon:
                rails = []
                for t in (-0.683, -0.48, -0.192, 0.039, 0.167):
                    p = V(self.upper(t, side * 0.793))
                    rails.append(p + V((0, 0, 0.054)))
                    if t in (-0.683, -0.192, 0.167):
                        g.rod(p, rails[-1], 0.022, m["black"], 8)
                for a, b in zip(rails, rails[1:]):
                    g.rod(a, b, 0.019, m["rim"], 9)


def worn():
    g = Graph("扬子江路 · 林下旧地面")
    macro = g.noise(0.62, 4, 0.19)
    patch = g.noise(3.7, 4, 0.28)
    fine = g.noise(53.0, 2, 0.17)
    c = g.col("MIX", (0.057, 0.052, 0.042, 1), (0.163, 0.147, 0.113, 1), g.rem(macro, 0.23, 0.72))
    c = g.col("MIX", c, (0.074, 0.047, 0.026, 1), g.rem(patch, 0.33, 0.76, 0.02, 0.34))
    g.bsdf("Base Color", g.col("MULTIPLY", c, g.rem(fine, 0.18, 0.82, 0.74, 1.21)))
    g.bsdf("Roughness", g.rem(macro, 0.27, 0.71, 0.724, 0.906))
    g.bsdf("Normal", g.normal(fine, 0.0032, 0.211, g.normal(patch, 0.007, 0.15)))
    g.m.diffuse_color = (0.104, 0.093, 0.076, 1)
    return g.m


class Parking:
    def __init__(self, w):
        self.w = w
        self.rng = Random(673223)
        self.m = palette()
        self.col = D.collections.new(LABEL)
        w.extra.children.link(self.col)
        tr = Track(w)
        self.c = tr.at(k.CHAIN)[0]
        a = tr.at(k.CHAIN - 3)[1]
        self.F = V((cos(a), sin(a), 0.0))
        self.R = V((self.F.y, -self.F.x, 0.0))
        self.base = self.xy(27.0, 7.0)
        self.base.z = hit(w.ground, *self.base[:2])
        self.soil = self.terrain()
        self.loose()

    def xy(self, f, r):
        return self.c + self.F * f + self.R * r

    def terrain(self):
        # The border dips under the original earth around the perimeter and around the retained tree.
        # Physical relief follows local ground picks. No changes to the road, OSM or source meshes.
        rows = []
        buf = Mesh()
        for i in range(108):
            q = i / 107.0
            u = 18.085 + 18.75 * q
            row = []
            lo = 3.20 + 0.119 * cos(0.762 * u) + 0.063 * sin(u * 2.44)
            hi = 10.81 + 0.067 * sin(0.8 * u) + 0.052 * cos(2.17 * u)
            for j in range(46):
                a = j / 45.0
                v = lo + (hi - lo) * a
                f = u + 0.058 * sin(2.31 * v + 0.117 * u)
                edge = min(q * 18.75, (1.0 - q) * 18.75, v - lo, hi - v)
                fade = ease(0.065, 0.58, edge) * ease(0.619, 1.23, hypot(f - 26.665, v - 8.562))
                p = self.xy(f, v)
                earth = hit(self.w.ground, *p[:2])
                assert earth is not None and hit(self.w.road, *p[:2]) is None, (f, v)
                p.z = (
                    earth
                    - 0.014
                    + fade
                    * (0.035 + 0.003 * sin(f * 0.84 + v * 0.31) + 0.0018 * cos(v * 0.93 - 0.08 * f))
                )
                row.append(p - self.base)
            rows.append(row)
        buf.grid(rows, worn(), True)
        o = link(self.col, "林下旧地面与树穴", buf.finish("细石硬地"))
        o.location = self.base
        o["范围说明"] = "依据实拍留出林下停靠带，边界与铺装为估计。保留原有树位。"
        bpy.context.view_layer.update()
        return o

    def floor(self, p):
        return max(hit(self.w.ground, *p[:2], -100.0), hit(self.soil, *p[:2], -100.0))

    def loose(self):
        # Diffuse drifts of folded leaves. No painted markings or invented signs.
        rng = self.rng
        r = rng.uniform
        g = Mesh()
        colours = [
            material("路边卷叶 " + str(i + 1), rgb, 0.81)
            for i, rgb in enumerate(
                (
                    (0.108, 0.059, 0.026),
                    (0.156, 0.083, 0.031),
                    (0.23, 0.139, 0.048),
                    (0.102, 0.095, 0.029),
                )
            )
        ]
        for j in range(154):
            f = r(18.41, 36.56)
            v = r(3.37, 4.73) if j % 3 else r(4.64, 10.56)
            for i in range(rng.randint(4, 11)):
                x = f + r(-0.43, 0.43)
                y = v + r(-0.43, 0.43)
                if not (18.13 < x < 36.8 and 3.1 < y < 10.81):
                    continue
                if any(abs(x - q.f) < 1.1 and abs(y - q.r) < 1.83 for q in CARS):
                    continue
                p = self.xy(x, y)
                p.z = self.floor(p) + 0.0011
                a = r(0.0, tau)
                X = V((cos(a), sin(a), 0.0))
                Y = UP.cross(X)
                l = r(0.047, 0.116)
                b = l * r(0.142, 0.243)
                curl = r(0.024, 0.134)
                rows = []
                for t, w in (
                    (-0.5, 0.016),
                    (-0.21, 0.824),
                    (0.084, 1.0),
                    (0.341, 0.58),
                    (0.5, 0.014),
                ):
                    o = p + t * l * X + UP * (t * t * l * curl * 2.69)
                    rows.append(
                        [
                            o + b * w * h * Y + UP * (b * 0.2 * w * (1.0 - abs(h))) - self.base
                            for h in (-1.0, 0.0, 1.0)
                        ]
                    )
                g.grid(rows, rng.choice(colours))
        o = link(self.col, "车旁落叶", g.finish("停靠带榕叶"))
        o.location = self.base

    def place(self, spec):
        c = Car(spec, self.m)
        a = radians(spec.yaw)
        x = cos(a) * self.F + sin(a) * self.R
        y = UP.cross(x)
        origin = self.xy(spec.f, spec.r)
        origin.z = self.floor(origin)
        hubs = [(u, j * c.track) for u in c.wheels for j in (-1, 1)]
        A = np.array([(u, v, 1.0) for u, v in hubs])
        heights = np.array([self.floor(origin + x * u + y * v) - origin.z for u, v in hubs])
        sx, sy, offset = map(float, np.linalg.lstsq(A, heights, rcond=None)[0])
        forward = (x + sx * UP).normalized()
        normal = forward.cross(y + sy * UP).normalized()
        lateral = normal.cross(forward)
        T = M((forward, lateral, normal)).transposed().to_4x4()
        T.translation = origin + UP * offset
        root = link(self.col, spec.name, None)
        root.empty_display_size = 0.18
        root.matrix_world = T
        root["依据"] = (
            "实拍 BV18EcFzPEE3 12:10.5–12:11.3 中可辨的停靠车剪影与配色。车形、尺寸、位置均为造型估计。"
        )
        root["前右坐标"] = [spec.f, spec.r]
        root["停靠角度"] = spec.yaw
        link(self.col, spec.name + " · 钣金与玻璃", c.g.finish(spec.name + " · 外壳"), root)
        link(self.col, spec.name + " · 前后座与内衬", c.cabin.finish(spec.name + " · 内舱"), root)
        tyre = wheel(spec, self.m)
        wheels = []
        gaps = []
        low = [v.co.copy() for v in tyre.vertices if v.co.z < -0.82 * spec.radius]
        for j, (u, v) in enumerate(hubs):
            o = link(
                self.col,
                spec.name + " · " + ("后轮" if u < 0 else "前轮") + ("左" if v > 0 else "右"),
                tyre,
                root,
            )
            o.rotation_euler.z = pi if v < 0 else 0.0
            o.location = (u, v, spec.radius - 0.0032)

            # Fit the real bottom tread, taking width, grade and tyre contact patch into account.
            def gap():
                Q = T @ o.matrix_basis
                return min(p.z - self.floor(p) for p in (Q @ q for q in low))

            for _ in range(2):
                o.location.z -= gap() / normal.z
            err = gap()
            gaps.append(round(float(err) * 1000.0, 4))
            assert abs(err) < 0.00013, (spec.name, j, err)
            wheels.append(round((o.location.z - spec.radius + 0.0032) * 1000.0, 4))
        return dict(
            name=spec.name,
            center_FR=[spec.f, spec.r],
            yaw_deg=spec.yaw,
            ground_z=round(T.translation.z, 5),
            grade=[round(sx, 5), round(sy, 5)],
            wheel_trim_mm=wheels,
            gap_mm=gaps,
        )


def apply(w):
    """Build only the lane insert. The same w can be prepared again without double planting."""
    if w.key != "lane":
        return
    if "distant67" in w.report:
        return w.report["distant67"]
    assert w.extra.children.get(LABEL) is None, "distant67 already in the loaded scene"
    old = set(D.meshes)
    images = len(D.images)
    place = Parking(w)
    cars = [place.place(spec) for spec in CARS]
    bpy.context.view_layer.update()
    meshes = set(D.meshes) - old
    info = w.report["distant67"] = dict(
        cars=cars,
        estimated=True,
        objects=len(place.col.objects),
        meshes=len(meshes),
        unique_triangles=sum(len(me.loop_triangles) for me in meshes),
        new_images=len(D.images) - images,
    )
    return info

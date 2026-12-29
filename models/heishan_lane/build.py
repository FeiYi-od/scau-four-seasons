# SPDX-License-Identifier: GPL-3.0-only
"""Heishan lane. Model units metres. Blender 5.2 background script."""

import argparse
import json
import math
import random
import sys
from math import atan, atan2, ceil, cos, hypot, pi, radians, sin, sqrt, tau
from pathlib import Path

import bpy as b
from mathutils import Matrix
from mathutils import Vector as V

HERE = Path(__file__).resolve().parent
if not b.app.background or b.data.filepath:
    raise RuntimeError("Run in a fresh Blender background session.")
cli = argparse.ArgumentParser(description=__doc__)
cli.add_argument("out", type=Path, help="New output directory")
cli.add_argument(
    "--campus-frame",
    action="store_true",
    help="Place the isolated study in the approximate R74.4 reference frame.",
)

options = cli.parse_args(sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else [])
output_dir = options.out.resolve()
output_dir.mkdir(parents=True, exist_ok=True)
if (output_dir / "candidate.blend").exists():
    raise FileExistsError(output_dir / "candidate.blend")
site = json.loads((HERE / "assembly.json").read_text(encoding="utf8"))

sys.path.insert(0, str(HERE.parent / "house14"))
from geometry import Geometry, cycle, faces

b.ops.wm.read_factory_settings(use_empty=True)
s = b.context.scene
s.unit_settings.system = "METRIC"
s.name = "黑山 12 栋南侧背巷 · 临巷片段"
root = b.data.collections.new("黑山 12 栋南侧背巷 | 独立模型")
s.collection.children.link(root)


def group(name):
    c = b.data.collections.new(name)
    root.children.link(c)
    return c


road = group("01 入口转弯 · 混凝土和石球")
park = group("02 车坪 · 共享电单车")
wall = group("03 宿舍 · 曲阳台与条砖")
service = group("04 空调 · 立管及护套")
bed = group("05 绿篱 · 红叶灌木及落叶")
avenue = group("06 行道树 · 分枝及冠层")
woods = group("07 后坡 · 林地和小路")
banyan = group("08 尽端 · 分杈大树和转弯")
entry = group("09 入口 · 弹性柱与绿棚")
camcoll = group("10 场景相机和光线")
rng = random.Random(7218)
rr = rng.uniform
choose = rng.choice


def rgb(h):
    c = bytes.fromhex(h)
    return tuple((x / 255 / 12.92 if x < 11 else ((x / 255 + 0.055) / 1.055) ** 2.4) for x in c) + (1,)


mats = {}


def mat(name, hexcol, rough=0.76, metal=0, texture=None, leaf=False):
    m = b.data.materials.new(name)
    mats[name] = m
    m.diffuse_color = rgb(hexcol)
    m.use_nodes = True
    T = m.node_tree
    p = T.nodes.get("Principled BSDF")
    P = p.inputs
    P["Base Color"].default_value = rgb(hexcol)
    P["Roughness"].default_value = rough
    P["Metallic"].default_value = metal

    def node(key, x, y, **k):
        n = T.nodes.new("ShaderNode" + key)
        n.location = x, y
        for z, w in k.items():
            n.inputs[z].default_value = w
        return n

    link = T.links.new
    if texture:
        scale, alt, st, grain, xyz = texture
        co = node("TexCoord", -1300, 240)
        a = node("VectorMath", -1060, 240)
        a.operation = "MULTIPLY"
        link(co.outputs["Object"], a.inputs[0])
        a.inputs[1].default_value = xyz
        n = node("TexNoise", -830, 300, Scale=scale, Detail=6, Roughness=0.64)
        link(a.outputs[0], n.inputs[0])
        ramp = node("ValToRGB", -595, 280)
        for e, u, col in zip(ramp.color_ramp.elements, (0.32, 0.681), (hexcol, alt)):
            e.position = u
            e.color = rgb(col)
        link(n.outputs[0], ramp.inputs[0])
        fine = node("TexNoise", -790, -35, Scale=grain, Detail=3)
        link(a.outputs[0], fine.inputs[0])
        mix = node("MixRGB", -300, 235)
        mix.blend_type = "MULTIPLY"
        mix.inputs[0].default_value = 0.47 if name in ("树皮", "深皮") else 0.28
        link(ramp.outputs[0], mix.inputs[1])
        link(fine.outputs[0], mix.inputs[2])
        link(mix.outputs[0], P["Base Color"])
        bump = node("Bump", -260, -40, Strength=st, Distance=0.014)
        link(fine.outputs[0], bump.inputs["Height"])
        link(bump.outputs[0], P["Normal"])
    if leaf:
        P["Specular IOR Level"].default_value = 0.22
        trans = node("BsdfTranslucent", 0, -480, Color=rgb(hexcol))
        mix = node("MixShader", 410, 100)
        mix.inputs[0].default_value = 0.26
        link(p.outputs[0], mix.inputs[1])
        link(trans.outputs[0], mix.inputs[2])
        out = T.nodes.get("Material Output")
        out.location = 670, 100
        link(mix.outputs[0], out.inputs[0])
    return name


one = (1, 1, 1)
for name, col, alt, scale, st, grain, vec in [
    ("水泥", "a69991", "e0d8d2", 1.85, 0.32, 97, (0.563, 1.66, 1)),
    ("石球", "4c4540", "f2ede6", 70, 0.55, 320, one),
    ("石沿", "948c80", "efefe8", 4, 0.32, 93, one),
    ("沥青", "66676a", "a4a1a1", 2, 0.36, 230, one),
    ("桃砖", "c98363", "edb194", 1, 0.13, 120, one),
    ("白砖", "b7bebc", "e1e5df", 1, 0.1, 128, one),
    ("草土", "493b2c", "9aae60", 2, 0.5, 44, one),
    ("远坡", "354d39", "739460", 0.19, 0.42, 5, one),
    ("步砖", "804d44", "ba887e", 2.4, 0.45, 52, one),
    ("坡地", "504930", "9e995a", 1, 0.5, 28, one),
    ("树皮", "29181b", "a98a7e", 9, 0.9, 47, (1.4, 1.4, 0.78)),
    ("深皮", "191319", "825c48", 6, 0.89, 52, (1.8, 1.8, 0.88)),
    ("粉脚", "b2aa8d", "f5f3e8", 3, 0.3, 65, (2, 2, 0.8)),
    ("勒脚", "37322d", "78716b", 3, 0.39, 68, one),
]:
    mat(name, col, texture=(scale, alt, st, grain, vec))
for name, color in zip(
    "灰缝 铜缝 红柱 白漆 锌钢 铁栅 蓝管 阴影 玻璃 玻璃灰 风扇 银灰 水表 管带 青棚 墨棚 青车 鲜黄 墨黑 石墨 银 铅灰 反光 镜片 灯罩 斑线 叶底 枯叶 落叶 茎".split(),
    "90918c 9e6f59 e21d3e e6e4db 797776 645653 167ac4 30292a 334449 68787b 20212b c5c5b9 e5dabe 155389 328852 236035 11bdd8 ffd32e 161821 2c3a49 b2babb 535461 d33326 657b84 edede7 f7cd6b 35401e 825329 be985d 453729".split(),
):
    mat(
        name,
        color,
        0.24 if name in ["玻璃", "玻璃灰", "镜片"] else 0.42,
        0.42 if name in ["银", "锌钢", "铁栅", "银灰"] else 0.04,
    )
for k, co in enumerate(
    "25432d 445f36 526f37 738d46 98ac59 475c35 70874d 939f52 a84534 c56951 315c3d 57804e".split()
):
    mat("叶" + str(k), co, leaf=True)


class G(Geometry):
    def B(self, m, x, y, z, a, d, h, rz=0):
        self.box("", m, (x, y, z), (a, d, h), rz)

    def R(self, m, p, q, r, n=8):
        self.rod("s", m, p, q, r, n)

    def P(self, m, xy, z, h):
        self.poly("", m, xy, z, z + h)

    def tube(self, m, pts, r, n=8, rough=0):
        # parallel transported rings, tapering trunk or elbow
        pts = list(map(V, pts))
        v = []
        f = []
        u = V((0, 1, 0)) if abs((pts[1] - pts[0]).normalized().y) < 0.9 else V((1, 0, 0))
        sh = [rr(1 - rough, 1 + rough) for _ in range(n)] if rough else [1] * n
        for i, p in enumerate(pts):
            d = (pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)]).normalized()
            t = d.cross(u).normalized()
            u = t.cross(d).normalized()
            for j, (x, y) in enumerate(cycle(n)):
                a = r[i] if isinstance(r, list) else r
                v.append(p + (u * x + t * y) * sh[j] * a)
                if i:
                    h = (i - 1) * n + j
                    k = (i - 1) * n + (j + 1) % n
                    f.append((h, k, k + n, h + n))
        f += [tuple(reversed(range(n))), tuple(range(len(v) - n, len(v)))]
        self.mesh("s", m, v, f)

    def ball(self, m, p, r, n=12, q=7):
        x, y, z = p
        a, d, h = (r, r, r) if isinstance(r, (int, float)) else r
        v = [(x, y, z - h)]
        f = []
        for i in range(1, q):
            t = pi * (i / q - 0.5)
            v.extend((x + u * a * cos(t), y + w * d * cos(t), z + h * sin(t)) for u, w in cycle(n))
            for j in range(n):
                k = 1 + (i - 1) * n + j
                l = 1 + (i - 1) * n + (j + 1) % n
                f.append((0, l, k) if i == 1 else (k - n, l - n, l, k))
                if i == q - 1:
                    f.append((k, l, 1 + (q - 1) * n))
        self.mesh("s", m, v + [(x, y, z + h)], f)

    def ME(self, name):
        v = []
        f = []
        ids = []
        smooth = []
        ma = []
        for (typ, m), (vv, ff) in self.buffers.items():
            if m not in ma:
                ma.append(m)
            offset = len(v)
            v.extend(vv)
            f.extend(tuple(offset + i for i in face) for face in ff)
            ids.extend([ma.index(m)] * len(ff))
            smooth.extend([typ == "s"] * len(ff))
        me = b.data.meshes.new(name)
        me.from_pydata(v, [], f)
        for m in ma:
            me.materials.append(mats[m])
        me.polygons.foreach_set("material_index", ids)
        me.polygons.foreach_set("use_smooth", smooth)
        me.update()
        self.buffers.clear()
        return me

    def put(self, c, name, bevel=0):
        ob = place(self.ME(name), c)
        if bevel:
            mod = ob.modifiers.new("边缘磨圆", "BEVEL")
            mod.width = bevel
            mod.segments = 2
            mod.harden_normals = True
        return ob


def place(me, c, p=(0, 0, 0), rz=0, scale=(1, 1, 1), angles=(0, 0)):
    ob = b.data.objects.new(me.name, me)
    c.objects.link(ob)
    ob.location = p
    ob.rotation_euler = (*angles, rz)
    ob.scale = scale
    return ob


def ptxy(x, y, r, a, b, n):
    return [(x + r * cos(a + (b - a) * i / n), y + r * sin(a + (b - a) * i / n)) for i in range(n + 1)]


def kerb(pts):
    for (x, y), (X, Y) in zip(pts, pts[1:]):
        g.B(
            "石沿",
            (x + X) * 0.5,
            (y + Y) * 0.5,
            0.025,
            hypot(X - x, Y - y) - 0.004,
            0.137,
            0.161,
            atan2(Y - y, X - x),
        )


g = G()
# Local Y 0 is the granite bollard at the head of the path.
g.B("沥青", -3, -17.5, -0.12, 43, 9, 0.23)
g.B("水泥", -4, -6.5, -0.101, 33, 13, 0.20)
g.B("水泥", -10.25, 28, -0.1, 24, 56, 0.20)
g.B("水泥", -9.9, 59, -0.105, 23.3, 6, 0.20)
g.B("勒脚", -3, -2, -0.38, 53, 132, 0.41)
for i in range(15):
    y = 1.63 + i * 3.65
    g.B("灰缝", 0, y, 0.0005, 2.76, 0.012, 0.001)
    if i == 0:
        g.B("勒脚", 0, y, 0.001, 2.74, 0.066, 0.002)
        for a in range(66):
            g.B("锌钢", -1.33 + 0.041 * a, y, 0.0024, 0.011, 0.068, 0.002)
for x in [-18, -13, -8, -3, 2]:
    g.B("灰缝", x, -6.51, 0, 0.01, 12.96, 0.002)
g.put(road, "入口、双车坪和分段混凝土")
g.P(
    "草土",
    ptxy(4.45, 0, 3, pi * 1.5, pi, 14)
    + [(1.45, 45), (4.0, 45), (4, 1), (15, 1), (15, -9), (7, -9), (4.45, -3.01)],
    -0.1,
    0.172,
)
g.B("草土", 9, 53, -0.02, 15, 16, 0.17)
g.B("勒脚", 3.63, 24.7, -0.035, 1.2, 46, 0.14)
kerb(ptxy(4.443, 0, 3, pi * 1.5, pi, 12) + [(1.443, i * 0.94) for i in range(1, 59)])
kerb(ptxy(4.443, 0, 3, pi * 1.5, pi * 1.5 + 0.001, 1)[1:] + [(8, -9), (15, -9)])
kerb(ptxy(-2.56, 54.52, 4, 0, pi * 0.5, 15) + [(-6.3, 58.52), (-9.4, 58.52)])
g.put(road, "石缘转角和检修带", 0.009)
for x in [0, -5.9]:
    g.R("石球", (x, 0, 0.002), (x, 0, 0.075), 0.245, 48)
    g.R("石球", (x, 0, 0.075), (x, 0, 0.113), 0.222, 48)
    g.ball("石球", (x, 0, 0.292), 0.228, 36, 24)
g.put(road, "花岗岩球墩 × 2")
for i, (x, y) in enumerate(
    [
        (-12, -17),
        (-10.5, -16.6),
        (-9, -16),
        (-7.5, -15.5),
        (-6.2, -14.8),
        (-5.6, -13.6),
        (-5.2, -12.25),
        (-5.1, -10.8),
    ]
):
    g.tube("红柱", [(x, y, 0), (x, y, 0.024), (x, y, 0.055), (x, y, 0.753)], [0.1, 0.1, 0.045, 0.031], 16)
    for z in [0.56, 0.668]:
        g.R("白漆", (x, y, z), (x, y, z + 0.054), 0.037, 16)
    for u, v in cycle(3):
        g.R("锌钢", (x + u * 0.074, y + v * 0.074, 0.02), (x + u * 0.074, y + v * 0.074, 0.03), 0.008, 6)
for i in range(10):
    g.B("斑线", -4 + i * 0.68, -12.35, 0.002, 0.38, 1.25, 0.004)
g.put(entry, "入口弯道 · 反光弹性柱")
g.B("青棚", 7, -4, 1.24, 4.1, 2.7, 2.32)
for i in range(42):
    g.B("墨棚", 5 + 0.097 * i, -5.36, 1.23, 0.024, 0.026, 2.31)
for i in range(28):
    g.B("墨棚", 4.945, -5.32 + 0.098 * i, 1.23, 0.026, 0.03, 2.31)
g.B("墨棚", 7, -4, 2.4, 4.4, 2.9, 0.085)
g.mesh(
    "",
    "青棚",
    [
        (4.8, -5.45, 2.44),
        (9.2, -5.45, 2.44),
        (9.2, -2.55, 2.44),
        (4.8, -2.55, 2.44),
        (6.35, -4, 2.93),
        (7.65, -4, 2.93),
    ],
    [(0, 1, 5, 4), (1, 2, 5), (2, 3, 4, 5), (3, 0, 4)],
)
g.B("管带", 3.78, 1.7, 0.76, 0.48, 0.58, 1.37)
g.B("铅灰", 3.78, 1.7, 1.47, 0.53, 0.64, 0.081)
g.put(entry, "绿棚与设备箱")


# The two visible facades are modelled. Back and roof terminate in a plain shell.
g = G()
start = 2.75
span = 6.1
baycount = 7
length = span * baycount
end = start + length
H = 3.14
g.B("桃砖", 9.31, (start + end) / 2, 9.46, 9.8, length, 19.02)
g.B("桃砖", 4.201, (start + end) / 2, 1.58, 0.46, length, 3.18)
g.B("勒脚", 4.0, (start + end) / 2, 0.136, 0.13, length, 0.27)
for z in [0.257, 0.545, 0.825, 1.1, 2.8, 3.032]:
    g.B("铜缝", 3.969, (start + end) / 2, z, 0.009, length, 0.011)
g.B("白砖", 9, (start + end) / 2, 19.08, 10.9, length + 0.4, 0.21)
for i in range(6):
    z = i * H
    g.B("白砖", 8.91, start - 0.025, z + 1.85, 7.85, 0.1, 2.54)
    g.B("玻璃", 8.91, start - 0.101, z + 1.96, 6.28, 0.082, 1.58)
    for k in range(8):
        g.B("银灰", 5.783 + k * 0.89, start - 0.152, z + 1.96, 0.045, 0.039, 1.58)
    for u in [1.19, 2.32, 2.72]:
        g.B("银灰", 8.902, start - 0.152, z + u, 6.34, 0.039, 0.048)
    for u in range(16):
        for q in [0, 1]:
            g.B("灰缝", 5.05 + u * 0.053 + q * 6.95, start - 0.078, z + 1.85, 0.004, 0.012, 2.54)
    for u in range(10):
        g.B("铜缝", 4.75, start - 0.004, z + 0.135 + u * 0.3, 0.51, 0.015, 0.009)
    g.B("白砖", 4.514, start - 0.011, z + 1.66, 0.182, 0.061, 2.94)
g.put(wall, "体量、山墙和屋檐", 0.005)


def ac(gg, bottom=False):
    # local wall x=0. mesh shared across floors
    gg.B("白漆", -0.208, 0, 0.322, 0.332, 0.89, 0.60)
    gg.B("银灰", -0.208, 0, 0.626, 0.34, 0.896, 0.03)
    gg.B("银灰", -0.368, 0.31, 0.321, 0.031, 0.176, 0.54)
    gg.B("白漆", -0.39, 0.31, 0.311, 0.022, 0.14, 0.48)
    gg.B("青车", -0.405, 0.315, 0.462, 0.006, 0.096, 0.059)
    gg.B("斑线", -0.405, 0.315, 0.216, 0.006, 0.102, 0.039)
    gg.R("阴影", (-0.391, -0.096, 0.323), (-0.368, -0.096, 0.323), 0.254, 32)
    for j in range(5):
        a = 2 * pi * j / 5
        sh = [
            (-0.394, -0.096 + cos(a + t) * radius, 0.323 + sin(a + t) * radius)
            for t, radius in [(0, 0.043), (0.51, 0.214), (0.94, 0.231), (1.18, 0.129), (0.62, 0.043)]
        ]
        gg.mesh("", "铅灰", sh, [(4, 3, 2, 1, 0)])
    gg.R("锌钢", (-0.412, -0.096, 0.323), (-0.394, -0.096, 0.323), 0.043, 16)
    for j in range(1, 9 if bottom else 4):
        rad = 0.247 * j / (8 if bottom else 3)
        pts = [
            (-0.415, -0.096 + rad * cos(a * tau / 24), 0.323 + rad * sin(a * tau / 24)) for a in range(25)
        ]
        gg.tube("银灰" if bottom else "锌钢", pts, 0.0027 if j < 8 else 0.009, 4)
    for a, u in cycle(10):
        gg.R("锌钢", (-0.417, -0.096, 0.323), (-0.417, -0.096 + 0.25 * a, 0.323 + 0.25 * u), 0.003, 4)
    for u in [-0.32, 0.32]:
        gg.B("铁栅", -0.235, u, 0.012, 0.501, 0.039, 0.043)
        gg.beam("", "铁栅", (-0.433, u, 0.01), (-0.002, u, -0.174), 0.03)
        gg.B("铁栅", 0, u, -0.079, 0.05, 0.041, 0.2)
    gg.tube(
        "灰缝",
        [
            (-0.237, 0.439, 0.13),
            (-0.248, 0.623, 0.05),
            (-0.214, 0.711, 0.05),
            (-0.136, 0.754, 0.11),
            (-0.086, 0.759, 0.33),
            (-0.083, 0.699, 0.52),
            (-0.076, 0.582, 0.58),
            (0.02, 0.54, 0.58),
        ],
        0.024,
    )
    if bottom:
        for j in range(12):
            gg.B("灰缝", -0.2, -0.448, 0.107 + 0.039 * j, 0.271, 0.011, 0.014)
        gg.tube(
            "阴影",
            [
                (-0.327, 0.4, 0.39),
                (-0.359, 0.469, 0.378),
                (-0.37, 0.507, 0.156),
                (-0.305, 0.548, 0.042),
                (-0.032, 0.727, 0.112),
                (0.05, 0.76, 0.157),
            ],
            0.009,
        )
    return gg.ME("空调外机 · " + ("护网托架及冷媒管" if bottom else "阳台侧挂"))


air = ac(g, True)
mini = ac(g)
place(air, service, (4.91, start - 0.02, 3.21), pi / 2)
for j in range(baycount):
    y = start + span * (j + 0.5)
    for q in [-1, 1]:
        y0 = y + q * 1.427
        g.B(choose(["玻璃", "玻璃灰"]), 3.944, y0, 1.906, 0.069, 2.58, 1.86)
        for u in [-1.281, -0.434, 0.434, 1.281]:
            g.B("锌钢", 3.901, y0 + u, 1.91, 0.052, 0.042, 1.87)
        for z in [1.021, 2.34, 2.829]:
            g.B("银灰", 3.9, y0, z, 0.034, 2.58, 0.047)
        for u in range(22):
            g.B("铁栅", 3.827, y0 - 1.271 + 0.121 * u, 1.938, 0.022, 0.019, 1.932)
        for z in [0.971, 1.5, 2.171, 2.277, 2.861]:
            g.B("铁栅", 3.829, y0, z, 0.028, 2.58, 0.021)
        for u in [-1.286, 1.286]:
            g.B("铁栅", 3.885, y0 + u, 1.945, 0.138, 0.031, 1.914)
        g.B("桃砖", 3.912, y0, 0.904, 0.15, 2.66, 0.133)
    g.B("白砖", 3.949, y, 2.953, 0.191, span, 0.318)
    # bowed paired balconies on a common tiled pier
    for i in range(1, 6):
        z = H * i
        g.B("白砖", 4.212, y, z + 1.53, 0.44, 0.334, 3.08)
        for q in [-1, 1]:
            ym = y + q * 1.408
            d0 = 1.297
            g.B("玻璃", 4.383, ym, z + 1.432, 0.134, 2.28, 2.704)
            for u in [-1.137, -0.158, 0.159, 1.137]:
                g.B("银灰", 4.307, ym + u, z + 1.415, 0.079, 0.052, 2.634)
            for h in [1.1, 2.168, 2.762]:
                g.B("银灰", 4.307, ym, z + h, 0.075, 2.33, 0.052)
            arc = [(3.009 + 0.33 * (u / 12) ** 2, ym + d0 * (u / 12)) for u in range(-12, 13)]
            g.P("白砖", arc + [(4.491, ym + d0), (4.491, ym - d0)], z - 0.161, 0.206)
            for h, height, offset, m in [
                (0.044, 0.883, 0, "桃砖"),
                (0.924, 0.127, -0.031, "白砖"),
                (0.295, 0.01, -0.003, "铜缝"),
                (0.598, 0.01, -0.003, "铜缝"),
            ]:
                pts = [(x + offset, a) for x, a in arc]
                g.P(m, pts + [(x + 0.129, a) for x, a in reversed(pts)], z + h, height)
            for u in [-1, 1]:
                g.B("白砖", 3.847, ym + u * d0, z + 0.491, 1.09, 0.132, 0.991)
            for u in range(-18, 19):
                x = 3.007 + 0.33 * (u / 18) ** 2
                cy = ym + d0 * u / 18
                g.B("灰缝", x - 0.03, cy, z + 0.987, 0.007, 0.004, 0.128)
                g.B("灰缝", x, cy, z - 0.061, 0.009, 0.004, 0.201)
            # a handful of small objects at the rail
            if rng.random() < 0.44:
                for _ in range(rng.randint(1, 4)):
                    uu = rr(-0.88, 0.88)
                    p = 3.112 + 0.33 * (uu / d0) ** 2
                    g.R(
                        choose(["青车", "白漆", "银灰", "青棚"]),
                        (p, ym + uu, z + 1.05),
                        (p, ym + uu, z + rr(1.14, 1.24)),
                        0.038,
                        8,
                    )
        for u in [-1, 1]:
            yy = y + u * 2.927
            g.B("白砖", 3.843, yy, z + 1.52, 1.204, 0.25, H)
            for k in range(5):
                g.B("灰缝", 3.238, yy - 0.119 + k * 0.058, z + 1.52, 0.009, 0.004, H)
            for k in range(11):
                g.B("灰缝", 3.238, yy, z + 0.111 + 0.287 * k, 0.009, 0.25, 0.009)
        # unit faces down-lane, visible on the tiled partition
        place(mini, service, (3.861, y + 2.801, z + 1.735), pi / 2)
    g.put(wall, "临巷开间 %02d · 双弧阳台与首层窗栅" % (j + 1))
    place(air, service, (3.818, y - 1.195, 0.691))
    g.B("蓝管", 3.714, y, 9.526, 0.167, 0.125, 18.3)
    for k in range(6):
        g.B("管带", 3.707, y, 0.635 + k * H, 0.193, 0.149, 0.058)
        g.B("锌钢", 3.897, y, 0.635 + k * H, 0.261, 0.038, 0.032)
        if k > 0:
            g.B("蓝管", 3.466, y, k * H + 0.832, 0.57, 0.096, 0.091)
    for q in [-1, 1]:
        cy = y + 0.456 * q
        g.R("蓝管", (3.629, cy, 0.392), (3.629, cy, 1.607), 0.034, 12)
        for k in range(5):
            z = 0.773 + 0.184 * k
            g.tube(
                "蓝管",
                [
                    (3.63, cy, z),
                    (3.596, y + q * 0.211, z),
                    (3.625, y + q * 0.179, z - 0.025),
                    (3.654, y + q * 0.164, z - 0.062),
                    (3.703, y, z - 0.084),
                ],
                0.014,
            )
            yy = y + 0.312 * q
            g.R("锌钢", (3.606, yy - 0.072, z), (3.606, yy + 0.072, z), 0.038, 10)
            g.R("水表", (3.604, yy, z), (3.543, yy, z + 0.033), 0.052, 12)
            g.R("银灰", (3.546, yy, z + 0.032), (3.537, yy, z + 0.037), 0.039, 12)
            g.R("管带", (3.63, cy, z - 0.018), (3.63, cy, z + 0.021), 0.04, 10)
    g.put(service, "蓝色立管与双排表罩 %02d" % (j + 1))
g.tube(
    "蓝管",
    [
        (4.3, 1.97, 0.123),
        (3.733, 1.97, 0.122),
        (3.677, 2.023, 0.117),
        (3.65, 2.092, 0.115),
        (3.65, 2.803, 0.119),
        (3.65, 2.896, 0.187),
        (3.65, 2.9, 0.371),
        (3.65, 2.944, 0.423),
        (3.65, 3.033, 0.442),
        (3.65, end, 0.442),
    ],
    0.053,
    14,
)
for j in range(48):
    y = 3 + 0.88 * j
    g.R("管带", (3.65, y, 0.442), (3.65, y + 0.043, 0.442), 0.064, 12)
    g.B("锌钢", 3.816, y, 0.442, 0.298, 0.025, 0.021)
for k in range(2):
    g.R("水表", (3.876, start, 0.196 + k * 0.053), (3.876, end, 0.196 + k * 0.053), 0.012, 8)
for j in range(59):
    y = start + 0.723 * j
    g.B("灰缝", 3.52, y, 0.036, 0.817, 0.698, 0.018)
    if j % 5 == 0:
        g.B("勒脚", 3.374, y, 0.047, 0.354, 0.508, 0.009)
        for k in range(16):
            g.B("锌钢", 3.374, y - 0.23 + 0.031 * k, 0.058, 0.361, 0.012, 0.016)
g.put(service, "低位总管 · 支架和落水格栅")


def bike(col, k):
    # Local forward is +Y. Full tyre sections, one-piece frame, steering pod, footboard.
    G0 = G()
    r = G0.R
    B = G0.B
    ball = G0.ball
    for y in [-0.526, 0.519]:
        # softer sidewall by lathing a rounded section
        sec = [
            (0.135, 0.034),
            (0.151, 0.05),
            (0.185, 0.054),
            (0.214, 0.033),
            (0.222, 0),
            (0.214, -0.033),
            (0.185, -0.054),
            (0.151, -0.05),
            (0.135, -0.034),
        ]
        vs = [(x, y + rad * sn, 0.222 + rad * cs) for rad, x in sec for cs, sn in cycle(20)]
        ff = []
        for i in range(len(sec)):
            for j in range(20):
                a = 20 * i + j
                z = 20 * i + (j + 1) % 20
                ff.append((a, z, (z + 20) % len(vs), (a + 20) % len(vs)))
        G0.mesh("s", "墨黑", vs, ff)
        r("锌钢", (-0.036, y, 0.222), (0.036, y, 0.222), 0.15, 16)
        for side in [-1, 1]:
            xx = side * 0.037
            r("铅灰", (xx, y, 0.222), (xx * 1.1, y, 0.222), 0.123, 16)
            if k < 4:
                for u, v in cycle(5):
                    r("银灰", (xx * 1.14, y, 0.222), (xx * 1.14, y + 0.115 * u, 0.222 + 0.115 * v), 0.007, 4)
        r("铅灰", (-0.09, y, 0.222), (0.09, y, 0.222), 0.061, 12)
        arc = [(0, y + 0.248 * cos(i * pi / 9), 0.222 + 0.248 * sin(i * pi / 9)) for i in range(11)]
        G0.tube(col, arc, 0.058, 6)
    for q in [-1, 1]:
        x = q * 0.075
        r("银", (x, 0.52, 0.222), (x, 0.425, 0.544), 0.022)
        r("墨黑", (x, 0.48, 0.342), (x, 0.423, 0.558), 0.029)
        r("石墨", (x, -0.526, 0.222), (x, -0.166, 0.287), 0.026)
        r("银灰", (x, -0.531, 0.225), (x, -0.442, 0.552), 0.023)
    B("石墨", 0, -0.013, 0.243, 0.353, 0.702, 0.105)
    B("铅灰", 0, 0.008, 0.308, 0.35, 0.498, 0.052)
    for i in range(6):
        B("墨黑", 0, -0.13 + i * 0.056, 0.339, 0.272, 0.031, 0.012)
    G0.tube(
        "石墨",
        [(0, 0.216, 0.266), (0, 0.36, 0.32), (0, 0.418, 0.552), (0, 0.376, 0.715), (0, 0.291, 0.986)],
        [0.106, 0.114, 0.119, 0.098, 0.052],
        8,
    )
    G0.tube(
        col,
        [(0, 0.342, 0.361), (0, 0.387, 0.461), (0, 0.401, 0.649), (0, 0.354, 0.841)],
        [0.097, 0.156, 0.181, 0.103],
        8,
    )
    B("石墨", 0, -0.326, 0.448, 0.317, 0.378, 0.391)
    ball(col, (0, -0.386, 0.522), (0.219, 0.383, 0.186), 10, 6)
    B("反光", 0, -0.737, 0.536, 0.151, 0.057, 0.059)
    B("白漆", 0, -0.728, 0.427, 0.174, 0.038, 0.085)
    B("墨黑", 0, -0.351, 0.626, 0.315, 0.353, 0.146)
    r("锌钢", (0, -0.312, 0.64), (0, -0.312, 0.746), 0.041)
    ball("墨黑", (0, -0.317, 0.759), (0.188, 0.266, 0.071), 12, 5)
    if k in (1, 3):
        B("铅灰", 0, -0.596, 0.68, 0.326, 0.232, 0.048)
        ball("石墨", (0, -0.628, 0.714), (0.165, 0.147, 0.064), 10, 5)
    elif k == 2:
        B("银灰", 0, -0.648, 0.829, 0.403, 0.354, 0.256)
        B("墨黑", 0, -0.648, 0.936, 0.412, 0.376, 0.033)
    r("锌钢", (-0.295, 0.301, 1.013), (0.295, 0.301, 1.013), 0.019, 8)
    for q in [-1, 1]:
        r("墨黑", (q * 0.177, 0.299, 1.017), (q * 0.319, 0.283, 1.015), 0.024, 8)
        r("银灰", (q * 0.187, 0.299, 1.017), (q * 0.266, 0.35, 0.982), 0.008, 5)
        r("银灰", (q * 0.266, 0.35, 0.982), (q * 0.303, 0.362, 0.974), 0.007, 5)
        if k == 2:
            r("墨黑", (q * 0.161, 0.307, 1.01), (q * 0.233, 0.341, 1.19), 0.008, 5)
            ball("镜片", (q * 0.254, 0.344, 1.202), (0.065, 0.019, 0.043), 8, 4)
    ball(col, (0, 0.298, 1.022), (0.211, 0.096, 0.066), 12, 6)
    ball("灯罩", (0, 0.368, 1.024), (0.117, 0.033, 0.038), 10, 5)
    B("石墨", 0, 0.219, 1.02, 0.168, 0.042, 0.063)
    if k in [0, 2, 4]:
        B("石墨", 0, 0.59, 0.629, 0.35, 0.251, 0.045)
        for z in [0.665, 0.735, 0.82]:
            for u in [-1, 1]:
                r("石墨", (-0.18, 0.591 + 0.125 * u, z), (0.18, 0.591 + 0.125 * u, z), 0.007, 4)
                r("石墨", (0.18 * u, 0.466, z), (0.18 * u, 0.716, z), 0.007, 4)
        for i in range(6):
            for u in [-1, 1]:
                r(
                    "石墨",
                    (-0.175 + i * 0.07, 0.591 + 0.125 * u, 0.627),
                    (-0.175 + i * 0.07, 0.591 + 0.125 * u, 0.82),
                    0.004,
                    4,
                )
    for u in [-1, 1]:
        r("墨黑", (0.126 * u, -0.211, 0.242), (0.197 * u, -0.32, 0.012), 0.012, 6)
    return G0.ME("共享电单车 · %s-%02d" % (col, k))


models = [bike(m, k) for k, m in enumerate(["青车", "青车", "白漆", "鲜黄", "青车", "石墨", "银灰"])]


def parkbike(x, y, rz, k=None):
    ix = choose([0, 0, 0, 1, 1, 1, 1, 3, 3, 4, 4, 4, 4, 4, 5, 6]) if k is None else k
    a = rr(0.93, 1.066)
    tilt = rr(-0.096, 0.073)
    place(models[ix], park, (x, y, 0.004), rz, (a, a, a), (0, tilt))


for j, x in enumerate([-8.29, -10.04, -13.55, -15.35, -18.77, -20.55]):
    for i in range(62):
        if (i in [26, 27, 28, 29] and j < 2) or rng.random() < 0.085:
            continue
        y = 0.55 + i * 0.806
        parkbike(x + rr(-0.112, 0.138), y + rr(-0.052, 0.056), rr(0.98, 1.41) + (j % 2) * pi)
for i in range(9):
    parkbike(-7.38 - 0.784 * i, -0.635 + rr(-0.097, 0.101), rr(-0.35, 0.09), choose([2, 5, 0, 1, 6]))
for i in range(9):
    parkbike(-5.431 + rr(-0.154, 0.109), 2.837 + i * 0.912, rr(1.08, 1.59), choose([2, 5, 0, 6]))
for i in range(16):
    parkbike(-6.501 - 0.783 * i, 54.436 + rr(-0.174, 0.193), rr(-0.45, 0.23))
for x, y, r, k in [
    (-2.144, 49, -0.25, 3),
    (-2.806, 50, 0.74, 3),
    (-4.9, 47, -1.2, 0),
    (3.867, -4.594, 1.1, 2),
]:
    parkbike(x, y, r, k)


def lamp(x, y, height=6.65):
    g.tube(
        "白漆",
        [
            (x, y, 0),
            (x, y, 0.31),
            (x, y, 0.605),
            (x, y, height - 0.54),
            (x + 0.05, y, height - 0.244),
            (x + 0.2, y, height - 0.096),
            (x + 0.956, y, height + 0.136),
        ],
        [0.124, 0.124, 0.082, 0.054, 0.051, 0.047, 0.038],
        12,
    )
    g.B("白漆", x + 1.14, y, height + 0.144, 0.677, 0.301, 0.083)
    g.B("灯罩", x + 1.14, y, height + 0.098, 0.578, 0.261, 0.036)
    g.R("银灰", (x, y, 0), (x, y, 0.054), 0.176, 10)


for x, y in [(-16.8, -2.31), (-4.147, 31.874), (6.84, 57.62)]:
    lamp(x, y)
g.put(park, "车坪灯 · 白色折臂")


# Two irregular parked cars on the fringe of the apron.
def car(col):
    M = G()
    for y in [-1.428, 1.344]:
        for q in [-1, 1]:
            M.R("墨黑", (q * 0.746, y, 0.345), (q * 0.994, y, 0.345), 0.345, 28)
            M.R("银灰", (q * 0.994, y, 0.345), (q * 0.999, y, 0.345), 0.235, 24)
            M.R("铅灰", (q * 0.999, y, 0.345), (q * 1.005, y, 0.345), 0.199, 24)
            for u, v in cycle(10):
                M.R("银灰", (q * 1.015, y, 0.345), (q * 1.015, y + 0.218 * u, 0.345 + 0.218 * v), 0.018, 5)
    profile = [
        (-2.222, 0.402),
        (-2.304, 0.619),
        (-2.231, 1.077),
        (-1.935, 1.58),
        (-1.772, 1.642),
        (-0.604, 1.682),
        (0.061, 1.634),
        (0.361, 1.511),
        (0.996, 1.122),
        (1.823, 1.039),
        (2.214, 0.914),
        (2.312, 0.603),
        (2.198, 0.382),
    ]
    pts = [(x, y, z) for x in [-0.918, 0.918] for y, z in profile]
    M.mesh("", col, pts, faces(len(profile)))
    M.B("墨黑", 0, 2.266, 0.663, 1.28, 0.074, 0.254)
    M.B("银灰", 0, 2.313, 0.436, 1.65, 0.055, 0.053)
    M.B("玻璃", 0, 2.324, 0.645, 0.408, 0.018, 0.115)
    for q in [-1, 1]:
        for y in [-1.974, -1.827]:
            M.B("反光", q * 0.924, y, 1.049, 0.036, 0.163, 0.138)
        M.B("灯罩", q * 0.68, 2.254, 0.847, 0.432, 0.051, 0.094)
        for y in [-1.204, 0.063]:
            M.B("银灰", q * 0.932, y, 0.989, 0.022, 0.208, 0.033)
        M.B("墨黑", q * 0.924, -0.023, 0.38, 0.045, 3.862, 0.111)
        M.ball(col, (q * 1.021, 0.753, 1.186), (0.154, 0.09, 0.074), 12, 5)
        for pts in [
            [(-1.931, 1.118), (-1.76, 1.526), (-0.371, 1.561), (-0.351, 1.104)],
            [(-0.28, 1.102), (-0.31, 1.564), (0.156, 1.558), (0.862, 1.112)],
        ]:
            M.mesh("", "玻璃", [(q * 0.926, y, z) for y, z in pts], [(0, 1, 2, 3)])
    M.mesh(
        "",
        "玻璃",
        [(-0.82, 0.37, 1.52), (0.82, 0.37, 1.52), (0.853, 1.02, 1.13), (-0.853, 1.02, 1.13)],
        [(0, 1, 2, 3)],
    )
    M.mesh(
        "",
        "玻璃",
        [(-0.804, -1.953, 1.58), (0.804, -1.953, 1.58), (0.804, -2.223, 1.152), (-0.804, -2.223, 1.152)],
        [(0, 1, 2, 3)],
    )
    return M.ME("停车坪边 · " + col)


for i, m in enumerate(["白漆", "石墨", "铅灰"]):
    ob = place(car(m), entry, (-11.11 - 2.971 * i, -4.6, 0.002), -0.576 + (pi if i == 1 else 0))
    mod = ob.modifiers.new("车角", "BEVEL")
    mod.width = 0.127
    mod.segments = 3


# Surrounding hillside. Cosine hill + receding bend
def land(x, y):
    return max(0, -x - 22) * 0.185 + max(0, y - 56) * 0.009 - 0.02 + 0.11 * sin(0.3 * x) * cos(0.21 * y)


cols = [-63, -54, -45, -39, -34, -30, -27, -25, -23, -22.28]
rows = list(range(-23, 85, 2))
v = [(x, y, land(x, y)) for y in rows for x in cols]
n = len(cols)
f = [
    (i * n + j, i * n + j + 1, i * n + j + n + 1, i * n + j + n)
    for i in range(len(rows) - 1)
    for j in range(n - 1)
]
g.mesh("", "坡地", v, f)
g.B("草土", -6.97, 73, -0.122, 39.5, 29, 0.221)
g.B("坡地", 29, 43, -0.109, 28, 87, 0.212)
g.B("坡地", 0, 116, -0.157, 137, 82, 0.287)
for i in range(28):
    x = -22.25 - i * 0.82
    y = 51.53 - i * 0.334
    g.mesh(
        "",
        "水泥",
        [
            (u, w, land(u, w) + 0.056)
            for u, w in [
                (x, y - 1.33),
                (x, y + 1.33),
                (x - 0.82, y + 1.33 - 0.334),
                (x - 0.82, y - 1.33 - 0.334),
            ]
        ],
        [(0, 1, 2, 3)],
    )
g.put(woods, "缓坡、林下小路和远景坡地")


def blade(m, o, angle, length, width, dz, droop=0.017):
    dv = V((cos(angle) * length, sin(angle) * length, dz))
    across = V((-sin(angle) * width, cos(angle) * width, rr(-0.47, 0.47) * width))
    mid = o + dv * 0.47
    tip = o + dv
    tip.z -= droop
    g.mesh(
        "",
        m,
        [o, mid - across, tip, mid + across, mid + V((0, 0, width * 0.46))],
        [(0, 1, 4), (1, 2, 4), (2, 3, 4), (3, 0, 4)],
    )


def vec(a, d, h):
    return V((cos(a) * d, sin(a) * d, h))


def leaves(ix):
    dense = ix < 8
    colors = ([0, 0, 1, 1, 2, 3], [1, 1, 2, 3, 4], [0, 0, 10, 10, 11, 2], [1, 2, 2, 3, 3, 6])[ix % 4]
    off = rr(0, tau)
    for j in range(7 if dense else 5):
        a = j * 2.4 + off
        root = V((0, 0, 0))
        end = vec(a, rr(0.43, 0.962), rr(-0.13, 0.44) if j < 5 else rr(0.466, 0.747))
        elbow = end * rr(0.41, 0.63) + vec(a + pi / 2, 0.09, 0.082)
        g.tube("茎", [root, elbow, end], [0.013, 0.007, 0.0035], 4)
        for k in range(5 if dense else 4):
            t = (k + 1) / (5 if dense else 4)
            start = elbow.lerp(end, t)
            ang = a + (-1 if k % 2 else 1) * rr(0.49, 1.43)
            p = start + vec(ang, rr(0.18, 0.337), rr(-0.13, 0.194))
            g.R("茎", start, p, 0.0031, 3)
            for j0 in range(8):
                phi = ang + j0 * 2.4 + rr(-0.33, 0.33)
                length = rr(0.138, 0.212) * (1 if dense else 1.33)
                blade(
                    "叶" + str(choose(colors)),
                    start.lerp(p, (j0 + 0.3) / 8),
                    phi,
                    length,
                    length * rr(0.194, 0.39),
                    rr(-0.13, 0.102),
                    rr(0.025, 0.096),
                )
    return g.ME("复叶枝 · %02d" % ix)


sprays = [leaves(k) for k in range(12)]


def crown(c, p, a, size, idx):
    place(
        sprays[idx],
        c,
        p,
        a,
        (size, size * rr(0.821, 1.271), size * rr(0.766, 1.125)),
        (rr(-0.4, 0.4), rr(-0.43, 0.34)),
    )


def tree(c, x, y, height, radius, base=-0.045, style="row", paint=False, dx=None, dy=None):
    # continuous shaft with taper and varying bark ridges
    o = V((x, y, base))
    dx = rr(-1.55, 1.55) if dx is None else dx
    dy = rr(-1.3, 1.3) if dy is None else dy
    a = rr(0, tau)
    bark = choose(["树皮", "树皮", "深皮"]) if style == "row" else choose(["树皮", "深皮"])
    if style == "row" and x > -5 and y > 12 and y < 29:
        bark = "深皮"
    H = height
    if style == "row":
        a0 = rr(0.303, 0.48)
    elif style == "forest":
        a0 = rr(0.145, 0.35)
    elif style == "far":
        a0 = 0.18
    else:
        a0 = 0.249
    XX = [0, 0.024, 0.063, 0.11, 0.177, 0.237, 0.319, 0.419, 0.529, 0.634, 0.744, 0.837, 0.927, 1.0]
    path = [
        o + V((dx * t + sin(a + 9 * t) * t * 0.477, dy * t + cos(a + 8 * t) * t * 0.391, H * t)) for t in XX
    ]
    rad = [
        radius * s
        for s in [1.71, 1.14, 1.05, 1, 0.955, 0.94, 0.92, 0.854, 0.713, 0.526, 0.347, 0.23, 0.123, 0.04]
    ]
    g.tube(bark, path, rad, 12 if style != "far" else 7, 0.112)
    if paint:
        h = min(0.93 / H, 0.235)
        g.tube(
            "粉脚",
            path[:3] + [path[2].lerp(path[3], min(1, (h - 0.063) / 0.047))],
            [rad[k] * 1.072 for k in range(4)],
            13,
            0.032,
        )
    if style != "far":
        for j in range(6):
            theta = a + j * 1.047
            g.tube(
                "粉脚" if paint else bark,
                [
                    path[2],
                    o + vec(theta, radius * 1.143, 0.197),
                    o + vec(theta + 0.17, radius * rr(2.24, 3.66), 0.025),
                ],
                [radius * 0.6, radius * 0.502, radius * 0.119],
                7,
                0.15,
            )
    # Continuous limbs with secondary and tertiary branchlets
    n = {"row": 15, "forest": 14, "far": 7, "near": 16}[style]
    spread = choose([0, 0, 1, 2, 2, 3])
    fs = rr(0.82, 1.16)
    for j in range(n):
        ph = a + j * 2.3999 + rr(-0.481, 0.54)
        t = a0 + (j + rr(0.15, 0.81)) * (0.94 - a0) / n
        k = next(i for i, v in enumerate(XX) if v >= t)
        start = path[k - 1].lerp(path[k], (t - XX[k - 1]) / (XX[k] - XX[k - 1]))
        length = H * rr(0.162, 0.315) * (1.14 - 0.57 * t)
        up = H * rr(0.087, 0.233)
        b1 = start + vec(ph + 0.27, length * 0.322, up * 0.349)
        b2 = start + vec(ph - 0.073, length * 0.644, up * 0.823)
        tip = start + vec(ph, length, up)
        r = rad[k - 1] * rr(0.26, 0.64)
        g.tube(
            bark, [start, b1, b2, tip], [r, r * 0.75, r * 0.445, r * 0.13], 7 if style != "far" else 5, 0.09
        )
        scale = fs * H * (rr(0.109, 0.154) if style == "row" else rr(0.109, 0.182))
        if style == "far":
            scale = H * 0.287
        for l in range(4 if style in ["row", "near"] else (3 if style == "forest" else 2)):
            if l == 0:
                p = tip
            else:
                A = ph + (-1) ** l * rr(0.43, 1.48)
                st = b1.lerp(b2, (l - 1) * 0.46)
                p = st + vec(A, length * rr(0.351, 0.713), up * rr(0.15, 0.66))
                knot = st.lerp(p, 0.491) + V((rr(-0.17, 0.17), 0, 0.18))
                g.tube(bark, [st, knot, p], [r * 0.31, r * 0.133, 0.006], 5)
            idx = (spread if rng.random() < 0.74 else choose([0, 1, 2, 3])) + (
                8 if style == "far" else 4 * rng.randrange(2)
            )
            crown(c, p, ph + rr(-1, 1), scale * rr(0.8, 1.11), idx)
    g.put(
        c,
        {"row": "斑驳行道树", "near": "入口粉脚树", "forest": "坡地杂木", "far": "远林"}[style]
        + " · 主干与枝杈",
    )


for j, y in enumerate(
    [0.863, 4.328, 7.837, 11.302, 14.77, 17.891, 22.077, 25.95, 29.36, 32.98, 36.337, 39.72, 43.02]
):
    x = -2.895 + rr(-0.13, 0.13)
    tree(
        avenue,
        x,
        y,
        rr(9.62, 12.69),
        rr(0.154, 0.206),
        dx=[-0.59, -1.49, -0.44, 0.178, -1.612, 0.709, -0.09, -0.821, 0.964, 0.23, -1.733, 0.28, 0.5][j],
    )
for x, y, h, r in [
    (3.042, -2.098, 7.36, 0.189),
    (4.363, -2.648, 8.936, 0.138),
    (6.27, -6.697, 8.363, 0.175),
    (9.97, -5.615, 9.632, 0.145),
    (13.402, -10.403, 10.13, 0.149),
    (-18.49, -9.85, 8.85, 0.175),
    (-21.851, -4.377, 8.36, 0.142),
]:
    tree(avenue, x, y, h, r, style="near", paint=True)
for j in range(11):
    tree(
        woods,
        -21.881 + rr(-0.15, 0.103),
        j * 4.46 + 1.1,
        rr(10, 15),
        rr(0.122, 0.253),
        style="row",
        paint=True,
    )
for j in range(11):
    tree(
        woods, rr(-27.6, -24.4), j * 4.511 + 2.2, rr(6.75, 11.4), rr(0.13, 0.334), base=0.35, style="forest"
    )
for i in range(4):
    for j in range(15):
        x = -32.2 - 7 * i + rr(-2.52, 2)
        y = -6 + 5.756 * j + rr(-1.5, 1.5)
        tree(woods, x, y, rr(9.6, 16), rr(0.18, 0.35), land(x, y) - 0.07, "far")
for j in range(6):
    tree(woods, rr(7.384, 11.4), 47.56 + rr(0, 24), rr(6.6, 11.1), rr(0.105, 0.196), style="forest")
for j in range(7):
    x = rr(-18, -10)
    y = 56.9 + j * 2.473
    tree(woods, x, y, rr(6.2, 11.4), rr(0.157, 0.28), style="forest")
for i in range(3):
    for j in range(10):
        x = -24.72 + j * 5.441 + rr(-0.923, 1.744)
        y = 66.999 + i * 8.145 + rr(-3.1, 3.6)
        tree(woods, x, y, rr(7.64, 15.29), rr(0.129, 0.348), style="far")
# Background undergrowth fills the changing gaps below the canopy.
for i in range(2):
    for j in range(25):
        x = rr(-39, -32) - i * 6.15
        y = -8.2 + j * 3.27
        for k in range(7):
            crown(
                woods,
                (x + rr(-1, 1), y + rr(-1, 1), land(x, y) + rr(0.3, 3.87)),
                rr(0, tau),
                rr(1.627, 3.511),
                choose([8, 9, 10, 11]),
            )
for j in range(26):
    x = -28 + j * 2.56
    y = rr(72, 80)
    for k in range(12):
        crown(
            woods,
            (x + rr(-1.4, 1.4), y + rr(-1, 1), rr(0.64, 7.52)),
            rr(0, tau),
            rr(1.491, 2.713),
            choose([8, 9, 10, 11]),
        )
for j in range(21):
    x = rr(-22.3, -13)
    y = rr(54, 64)
    for k in range(6):
        crown(woods, (x, y, rr(0.72, 6.4)), rr(0, tau), rr(1.8, 2.956), choose([8, 9, 10, 11]))
# The prominent terminal tree has a low V-shaped fork and several overlapping, lateral leaders.
O = V((2.42, 56.23, 0.0))


def biglimb(points, radii):
    ps = [O + V(p) for p in points]
    g.tube("深皮", ps, radii, 14, 0.185)
    for i in range(2, len(ps)):
        for j in range(1 if i < 3 else 3):
            phi = rr(0, tau)
            st = ps[i].lerp(ps[i - 1], rr(0, 0.74))
            p1 = st + vec(phi, rr(0.78, 1.85), rr(0.577, 1.92))
            p2 = p1 + vec(phi - 0.31, rr(0.612, 1.43), rr(0.704, 1.822))
            p3 = p2 + vec(phi + 0.427, rr(0.77, 1.16), rr(0.651, 1.575))
            r = radii[i - 1] * 0.476
            g.tube("深皮", [st, p1, p2, p3], [r, r * 0.635, r * 0.26, 0.016], 7, 0.08)
            for k in range(4):
                phi2 = phi + (-1) ** k * rr(0.344, 1.636)
                st2 = p1.lerp(p3, k * 0.299)
                tip = st2 + vec(phi2, rr(0.632, 1.781), rr(0.234, 1.542))
                g.tube(
                    "深皮",
                    [st2, st2.lerp(tip, 0.49) + V((0, 0.251, 0.176)), tip],
                    [r * 0.24, r * 0.128, 0.004],
                    5,
                )
                if tip.z > 5.4:
                    crown(banyan, tip, phi2, rr(0.638, 1.272), choose([1, 3, 5, 6, 7, 9, 11]))
            crown(banyan, p3, phi, rr(0.74, 1.452), choose([0, 1, 3, 5, 7, 9, 11]))


g.tube(
    "深皮",
    [
        O + V(p)
        for p in [(0, 0, 0), (0.03, 0, 0.38), (-0.12, 0, 0.981), (-0.116, 0, 1.383), (-0.321, 0, 2.301)]
    ],
    [1.048, 0.771, 0.62, 0.592, 0.318],
    22,
    0.223,
)
for j in range(14):
    a = j * tau / 14
    g.tube(
        "深皮",
        [
            O + vec(a, 0.38, 1.758),
            O + vec(a - 0.315, 0.598, 0.766),
            O + vec(a, 0.891, 0.244),
            O + vec(a + 0.18, rr(1.29, 2.106), 0.013),
        ],
        [0.141, 0.203, 0.258, 0.039],
        8,
        0.096,
    )
biglimb(
    [
        (-0.174, 0.158, 0.694),
        (-0.612, 0.055, 1.718),
        (-1.273, 0.131, 2.263),
        (-2.914, 0.681, 2.657),
        (-4.073, 0.648, 3.569),
        (-5.602, 0.444, 5.228),
        (-7.292, 1.766, 7.364),
    ],
    [0.437, 0.422, 0.354, 0.28, 0.199, 0.112, 0.044],
)
biglimb(
    [
        (-0.257, 0, 1.485),
        (-1.439, 0.23, 3.459),
        (-2.143, 0.303, 4.319),
        (-4.375, 0.247, 5.026),
        (-6.076, 0.56, 5.388),
        (-8.239, 1.48, 5.607),
    ],
    [0.321, 0.269, 0.175, 0.121, 0.077, 0.026],
)
biglimb(
    [
        (-0.25, -0.254, 0.953),
        (-0.998, -0.484, 2.404),
        (-1.411, -0.553, 3.833),
        (-2.724, -0.799, 5.694),
        (-3.354, -1.109, 7.34),
        (-3.611, -1.131, 9.632),
    ],
    [0.399, 0.342, 0.272, 0.209, 0.114, 0.038],
)
biglimb(
    [
        (0.157, 0.051, 0.569),
        (0.467, -0.1, 1.963),
        (1.423, -0.233, 3.575),
        (1.7, -0.408, 5.171),
        (1.322, -0.878, 7.258),
        (1.495, -0.94, 9.198),
    ],
    [0.423, 0.369, 0.257, 0.191, 0.075, 0.023],
)
biglimb(
    [
        (0.29, 0.017, 1.715),
        (1.689, 0.202, 3.748),
        (3.374, 0.412, 5.087),
        (4.248, 0.762, 6.656),
        (6.987, 1.223, 7.529),
    ],
    [0.278, 0.231, 0.129, 0.086, 0.023],
)
biglimb(
    [
        (-0.637, 0.136, 1.772),
        (-1.432, 1.055, 3.265),
        (-1.917, 1.869, 4.598),
        (-2.452, 3.241, 6.749),
        (-2.352, 2.935, 9.046),
    ],
    [0.307, 0.224, 0.166, 0.107, 0.032],
)
g.put(banyan, "树下转弯 · 低杈横展老树")


# Extend the planted bed radially around the curb, with a view across the bend.
g.P(
    "草土",
    ptxy(-2.56, 54.52, 4.024, 0, pi * 0.5, 15) + [(-9.4, 58.544), (-9.4, 62.1), (2.39, 62.1), (2.39, 54.52)],
    -0.016,
    0.135,
)
g.put(banyan, "林下弯道 · 树池")


# Layered cut hedge. Top mat and perimeter foliage share the same clump meshes.
def hedgecluster(idx):
    for j in range(38):
        x = rr(-0.193, 0.193)
        y = rr(-0.192, 0.192)
        h = rr(0.238, 0.343)
        p = V((x, y, 0))
        a = rr(0, tau)
        q = p + vec(a, rr(0.013, 0.075), h)
        g.R("茎", p, q, 0.0047, 3)
        for k in range(9):
            theta = k * 2.4 + a
            col = (
                choose([1, 2, 2, 5, 6, 6])
                if k < 5
                else choose(
                    ([2, 3, 3, 3, 6, 6, 7], [1, 2, 3, 3, 6, 7, 7], [2, 2, 3, 6, 7], [2, 2, 3, 4, 6, 6])[
                        idx % 4
                    ]
                )
            )
            blade(
                "叶" + str(col),
                p.lerp(q, (k + 1) / 10),
                theta,
                rr(0.048, 0.098),
                rr(0.009, 0.017),
                rr(0.032, 0.093),
                0.008,
            )
    return g.ME("细叶绿篱 · 叶簇 %02d" % idx)


clumps = [hedgecluster(i) for i in range(6)]


def hedge(x0, x1, y0, y1, h=0.437, rounding=0, base=0):
    outline = ptxy(x1 - rounding, y0 + rounding, rounding, -pi * 0.5, 0, 11) if rounding else [(x1, y0)]
    g.P("叶底", [(x0, y0)] + outline + [(x1, y1), (x0, y1)], base - 0.01, 0.49 * h)
    N = ceil((x1 - x0) / 0.345)
    K = ceil((y1 - y0) / 0.329)
    for j in range(K):
        yy = y0 + (y1 - y0) * (j + 0.5) / K
        end = x1 if yy > y0 + rounding else x1 - rounding + sqrt(rounding**2 - (yy - y0 - rounding) ** 2)
        for i in range(N):
            xx = x0 + (end - x0) * (i + 0.5) / N
            edge = i == 0 or i == N - 1 or j == 0 or j == K - 1
            z = h - 0.384 + base + 0.043 + rr(-0.012, 0.023)
            place(
                choose(clumps),
                bed,
                (xx + rr(-0.04, 0.041), yy + rr(-0.036, 0.045), z),
                rr(0, tau),
                (rr(0.96, 1.213), rr(0.973, 1.207), rr(0.951, 1.033)),
            )
            if edge:
                ox = -0.063 if i == 0 else 0.053 if i == N - 1 else 0
                oy = -0.12 if j == 0 else 0.114 if j == K - 1 else 0
                place(
                    choose(clumps),
                    bed,
                    (xx + ox, yy + oy, base + -0.018),
                    0,
                    (1, 1, 0.96),
                    (-oy * 4, ox * 3.6),
                )
    g.put(bed, "绿篱 · 根部暗层")


hedge(-4.38, -1.51, -0.53, 27.521, 0.452, 1.221)
hedge(-4.38, -1.51, 28.851, 48.273, 0.462)
hedge(1.574, 4.28, 46.17, 54.368, 0.493, 0, 0.129)
for x in [-12.214, -17.303]:
    hedge(x - 0.365, x + 0.356, 0.5, 47.177, 0.332)


def shrubs():
    for i in range(9):
        for j in range(11):
            a = j * 2.418
            o = vec(a, rr(0, 0.067), 0)
            len0 = rr(0.122, 0.38)
            h = rr(0.39, 0.776)
            knot = o + vec(a, len0 * 0.58, 0.29)
            tip = o + vec(a, len0, h)
            g.tube("茎", [o, knot, tip], [0.022, 0.013, 0.005], 5)
            for k in range(4):
                phi = a + (-1) ** k * rr(0.17, 1.433)
                p = knot.lerp(tip, k / 4)
                q = p + vec(phi, rr(0.09, 0.203), rr(0.049, 0.22))
                g.R("茎", p, q, 0.0041, 4)
                for l in range(10):
                    ix = (
                        choose([8, 8, 7, 9, 9, 3])
                        if (i % 3 != 0 and q.z > 0.646 and l > 4)
                        else choose([0, 1, 2, 2, 3, 5, 6])
                    )
                    blade(
                        "叶" + str(ix),
                        p.lerp(q, l / 10),
                        phi + l * 2.451,
                        rr(0.075, 0.15),
                        rr(0.014, 0.033),
                        rr(-0.052, 0.064),
                        0.031,
                    )
        yield g.ME("红叶灌木 · %02d" % i)


bush = list(shrubs())
for i in range(37):
    y = 0.028 + i * 1.229
    for j in range(2):
        z = rr(0.771, 1.173)
        place(
            choose(bush),
            bed,
            (2.234 + rr(-0.069, 0.069), y + rr(-0.131, 0.151), 0.072),
            rr(0, tau),
            (rr(0.836, 1.067), rr(0.863, 1.238), z),
        )
for i in range(276):
    x = rr(-32, -22.5)
    y = rr(1, 51)
    scale = rr(0.873, 2.51)
    if abs(y - (51.53 + 0.407 * (x + 22.25))) > 1.7:
        place(choose(bush[::3]), woods, (x, y, land(x, y) - 0.06), rr(0, tau), (scale, scale, scale))
for i in range(85):
    x = rr(-7.64, 14)
    y = rr(58.703, 67.413)
    scale = rr(0.932, 2.094)
    place(choose(bush[::3]), woods, (x, y, -0.035), rr(0, tau), (scale, scale, scale))
for i in range(9):
    x = 8.424 + i * 0.461
    y = -6.141 - 0.46 * sin(i / 4.3)
    place(choose(bush[::3]), entry, (x, y, 0.05), rr(0, tau), (1.53, 1.59, 1.97))
for i in range(13600):
    y = rr(-2.7, 45)
    x = rr(1.566, 3.013)
    if y < 0:
        x += 3 - sqrt(9 - y * y)
        if x > 4.412:
            continue
    o = V((x, y, 0.077))
    if i < 5400 or y < 1.633:
        blade(
            choose(["枯叶", "落叶", "叶底", "茎"]),
            o,
            rr(0, tau),
            rr(0.049, 0.149),
            rr(0.012, 0.035),
            0.009,
            0.009,
        )
    else:
        blade(
            choose(["叶2", "叶3", "叶4", "叶6", "叶7"]),
            o,
            rr(0, tau),
            rr(0.033, 0.089),
            rr(0.007, 0.024),
            rr(0.027, 0.124),
            0.017,
        )
for i in range(790):
    y = rr(0.238, 46.132)
    x = choose([rr(-1.526, -1.237), rr(1.214, 1.375)])
    blade(
        choose(["茎", "枯叶", "落叶", "叶5"]),
        V((x, y, 0.0031)),
        rr(0, tau),
        rr(0.036, 0.125),
        rr(0.011, 0.032),
        0.007,
        0.007,
    )
g.put(bed, "草叶 · 沿石与步道落叶")
# Palm-like understory adjoining the downhill turn.
for x, y, h in [(4.876, 47.755, 5.169), (6.091, 49.298, 6.731), (-20.953, 17.243, 7.454)]:
    pt = V((x, y, h))
    g.tube("树皮", [(x - 0.218, y, 0.033), (x - 0.185, y, h * 0.61), pt], [0.102, 0.077, 0.072], 9)
    for j in range(11):
        a = j * 2.4
        u = rr(0.854, 1.857)
        v = rr(0.213, 1.959)
        p = [pt + vec(a, u * t / 12, v * t / 12 + sin(t * pi / 12) * 0.45) for t in range(13)]
        g.tube("叶6", p, 0.012, 5)
        for k in range(1, 12):
            for q in [-1, 1]:
                blade(
                    choose(["叶1", "叶2", "叶3", "叶6"]),
                    p[k],
                    a + q * 0.811,
                    0.492 - 0.018 * k,
                    0.045,
                    -0.12,
                    0.075,
                )
g.put(avenue, "树下散植 · 棕榈")
# Background terrain and planted return to the entrance, outside the primary camera frusta.
for i in range(22):
    x = -53 + i * 5.46
    X = x + 5.46
    h = lambda t: 11.6 + 4.1 * sin(t * 0.235) + 1.6 * cos(t * 0.337)
    g.mesh("", "远坡", [(x, 82, -0.35), (X, 82, -0.35), (X, 98, h(X)), (x, 98, h(x))], [(0, 1, 2, 3)])
    g.mesh("", "远坡", [(38, x, -0.26), (57, x, h(x)), (57, X, h(X)), (38, X, -0.26)], [(0, 1, 2, 3)])
g.put(woods, "远坡起伏")
for i in range(13):
    x = rr(21, 31)
    y = -5.7 + 2.6 * i
    tree(woods, x, y, rr(8.7, 13.51), rr(0.147, 0.341), -0.033, "forest")
    for j in range(3):
        place(
            choose(bush[::3]),
            woods,
            (x + rr(-0.9, 0.9), y + rr(-2, 2), -0.036),
            rr(0, tau),
            (2.66, 3.14, 3.31),
        )
g.B("水泥", 18.6, -6.6, -0.104, 12.19, 12.8, 0.2)
g.B("沥青", 22, -17.5, -0.12, 7, 9, 0.23)
g.B("步砖", 15.048, -10.988, 0.032, 14.112, 3.978, 0.084)
g.B("草土", 16.575, -4.733, 0.03, 3.182, 8.526, 0.079)
for i in range(37):
    g.B("铜缝", 8.15 + i * 0.382, -11, 0.075, 0.01, 3.9, 0.005)
for i in range(13):
    g.B("铜缝", 15.041, -9.125 - 0.31 * i, 0.075, 13.998, 0.01, 0.005)
kerb([(8 + i * 0.752, -12.951) for i in range(20)])
kerb([(8, -9 - i * 0.76) for i in range(6)])
g.P(
    "步砖",
    [(-24, -12.96), (-13.8, -12.96)]
    + ptxy(-13.8, -10.65, 2.31, -pi / 2 + 0.01, 0, 12)
    + [(-11.49, -9.76), (-24, -9.76)],
    -0.012,
    0.086,
)
kerb(ptxy(-13.8, -10.65, 2.311, -pi / 2, 0, 12))
kerb([(-24 + i * 0.848, -12.96) for i in range(13)])
for i in range(14):
    g.B("灰缝", -17.748 - i * 0.431, -11.28, 0.075, 0.011, 3.11, 0.004)
for y in [-10.13, -10.51, -10.88, -11.26, -11.64, -12.02, -12.41, -12.79]:
    g.B("铜缝", -18.74, y, 0.076, 10.5, 0.008, 0.006)
g.P("草土", [(-23.51, -11.1), (-15.712, -11.1), (-14.476, -9.75), (-23.51, -9.75)], 0.074, 0.043)
pts = ptxy(-13.8, -10.65, 2.671, -pi / 2, 0, 20) + [(-11.129, -9.6)]
g.P("斑线", pts + [(-11.23, -9.6)] + ptxy(-13.8, -10.65, 2.57, 0, -pi / 2, 20), -0.001, 0.004)
g.B("斑线", -19, -13.256, 0.001, 10.4, 0.106, 0.004)
g.put(entry, "人行道、转角石和边线", 0.007)
# Double outdoor bin by the return, no numerals or logos.
for i in range(2):
    x = 10.531 + i * 0.487
    g.B("银灰", x, -11.968, 0.536, 0.482, 0.446, 0.931)
    g.B("阴影", x, -12.2, 0.873, 0.381, 0.03, 0.168)
    g.B(["青棚", "蓝管"][i], x, -12.196, 0.468, 0.391, 0.02, 0.524)
    g.B("锌钢", x, -11.969, 1.02, 0.494, 0.447, 0.066)
    g.B("勒脚", x, -11.959, 0.117, 0.473, 0.429, 0.098)
g.put(entry, "入口侧双桶", 0.021)


def camera(name, p, vanish_x, vanish_y, focal):
    cam = b.data.cameras.new(name)
    o = b.data.objects.new(name, cam)
    camcoll.objects.link(o)
    o.location = p
    cam.lens = 36 * focal / 1920
    cam.sensor_fit = "HORIZONTAL"
    cam.clip_end = 420
    yaw = atan((vanish_x - 960) / focal)
    pitch = atan((vanish_y - 540) / focal)
    o.rotation_euler = (pi / 2 + pitch, 0, yaw)
    return o


s.camera = camera("Match", (1.014, -7.447, 1.648), 1321, 609, 1442)
camera("Side", (0.272, 14.285, 1.324), 1116, 556, 1519)
world = b.data.worlds.new("阴天散射 · 灰白天穹")
s.world = world
world.use_nodes = True
T = world.node_tree
bg = T.nodes.get("Background")
bg.inputs["Strength"].default_value = 1.08
bg.inputs["Color"].default_value = (0.91, 0.955, 1, 1)
path = T.nodes.new("ShaderNodeLightPath")
path.location = (-610, 270)
m = T.nodes.new("ShaderNodeMixRGB")
m.location = (-260, 280)
m.inputs[1].default_value = (0.88, 0.933, 1, 1)
m.inputs[2].default_value = (3.87, 4.021, 4.16, 1)
T.links.new(path.outputs["Is Camera Ray"], m.inputs[0])
T.links.new(m.outputs[0], bg.inputs[0])
sun = b.data.lights.new("薄云太阳", "SUN")
sun.energy = 0.641
sun.angle = radians(32)
sun.color = (1, 0.954, 0.868)
ob = b.data.objects.new("柔和日光", sun)
camcoll.objects.link(ob)
ob.rotation_euler = (0.522, -0.497, -0.83)


# Soft open-sky light in the slot between the canopy and wall.
def fill(name, p, target, w, h, watts):
    D = b.data.lights.new(name, "AREA")
    D.energy = watts
    D.shape = "RECTANGLE"
    D.size = w
    D.size_y = h
    D.color = (0.945, 0.971, 1)
    o = b.data.objects.new(name, D)
    camcoll.objects.link(o)
    o.location = p
    o.rotation_euler = (V(target) - V(p)).to_track_quat("-Z", "Y").to_euler()


fill("天隙反照", (0, 21, 5.445), (0, 21, 0), 5.6, 56, 921)
fill("车坪散射", (-10, 24, 5.72), (-10, 24, 0), 11, 56, 1421)
fill("楼前反射", (-1.22, 21, 2.479), (3, 21, 2.565), 53, 3.8, 762)
fill("尽端背光", (1, 62.2, 4.95), (1, 71, 3.94), 33, 7.8, 2726)
fill("远树侧光", (-1.32, 51.7, 3.126), (1.81, 57.21, 3.962), 13, 3.1, 253)
# Distance-dependent aerial perspective implemented in surface shading to keep leaf silhouettes antialiased.
for M in mats.values():
    t = M.node_tree
    L = t.links.new
    out = t.nodes.get("Material Output")
    src = out.inputs[0].links[0].from_socket
    out.location = (1510, 123)

    def N(key, x, y):
        q = t.nodes.new("ShaderNode" + key)
        q.location = (x, y)
        return q

    mix = N("MixShader", 1260, 103)
    env = N("Emission", 1020, -460)
    env.inputs[0].default_value = (0.478, 0.554, 0.554, 1)
    path = N("LightPath", 704, -240)
    cam = N("CameraData", 0, 528)
    ramp = N("MapRange", 246, 528)
    ramp.inputs[1].default_value = 2.5
    ramp.inputs[2].default_value = 89
    ramp.inputs[3].default_value = 0.002
    ramp.inputs[4].default_value = 0.089
    L(cam.outputs["View Distance"], ramp.inputs[0])
    mul = N("Math", 970, 498)
    mul.operation = "MULTIPLY"
    L(path.outputs["Is Camera Ray"], mul.inputs[1])
    L(ramp.outputs[0], mul.inputs[0])
    L(mul.outputs[0], mix.inputs[0])
    L(src, mix.inputs[1])
    L(env.outputs[0], mix.inputs[2])
    L(mix.outputs[0], out.inputs[0])
s.render.engine = "CYCLES"
s.cycles.samples = 40
s.cycles.max_bounces = 5
s.cycles.diffuse_bounces = 3
s.cycles.glossy_bounces = 2
s.cycles.use_denoising = True
s.render.resolution_x = 1920
s.render.resolution_y = 1080
s.render.resolution_percentage = 100
s.render.image_settings.file_format = "PNG"
s.render.film_transparent = False
s.view_settings.view_transform = "AgX"
s.view_settings.look = "AgX - Medium High Contrast"
s.view_settings.exposure = 1.008
s.render.filepath = "//Match.png"
for tag, loc, rot, lens in [
    ("Entry", (-6.85, -23.8, 1.57), -0.293, 25.6),
    ("Turn", (0, 35.15, 1.47), 0.012, 27.1),
]:
    aux = camera(tag, loc, 960, 540, 1500)
    aux.rotation_euler = (pi / 2 + 0.026, 0, rot)
    aux.data.lens = lens
s["坐标约定"] = "本地米制 Y 正向从石球往尽头，X 正向指向宿舍，原点为主路石球地面中心"
s["镜头"] = "Match ≈ k18-152，Side ≈ k18-157，位置和焦距均为视觉匹配，非测绘。"
s["范围"] = "依据路线、校方图和底图判断为黑山 12 栋南墙，楼牌未直读。未替换宿舍或道路。"
for area in b.context.screen.areas:
    if area.type == "VIEW_3D":
        area.spaces.active.region_3d.view_perspective = "CAMERA"
        area.spaces.active.overlay.show_overlays = False
        area.spaces.active.shading.color_type = "MATERIAL"
b.context.preferences.filepaths.save_version = 0
b.ops.file.pack_all()
print(
    "objects",
    len(s.objects),
    "meshes",
    len(b.data.meshes),
    "materials",
    len(b.data.materials),
    "bikes",
    sum(1 for o in park.objects if o.name.startswith("共享")),
    flush=True,
)

# Rigid reference frame only. These meshes never load, mask, cut or save the host.
b.context.view_layer.update()
scene = b.context.scene
scene["frame"] = "R74.4 reference" if options.campus_frame else "local"
scene["registration"] = json.dumps(site["reference"], ensure_ascii=False)
scene["installed"] = False
if options.campus_frame:
    T = Matrix.Translation(site["reference"]["origin"]) @ Matrix.Rotation(
        math.radians(site["reference"]["yawDeg"]), 4, "Z"
    )
    for obj in scene.objects:
        if obj.parent is None:
            obj.matrix_world = T @ obj.matrix_world
    b.context.view_layer.update()
b.data.texts.new("assembly.json").write(json.dumps(site, indent=2, ensure_ascii=False))
b.data.texts.new("README.md").write((HERE / "README.md").read_text(encoding="utf8"))
b.context.preferences.filepaths.save_version = 0
b.ops.wm.save_as_mainfile(filepath=str(output_dir / "candidate.blend"), compress=True)

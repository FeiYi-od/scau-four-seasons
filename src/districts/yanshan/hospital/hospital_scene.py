# SPDX-License-Identifier: GPL-3.0-only
"""华南农业大学北门校医院. Blender 5.3. Independent site study in metres.
Use build.py to initialize a fresh background scene. See README.md for coordinates and limits."""

import json
import math
import os
import random
import sys
from math import atan2, cos, pi, sin, sqrt, tau
from pathlib import Path

import bpy
from mathutils import Vector

ROOT = Path(__file__).resolve().parent
OUT = ROOT / "out"
args = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []

R = random.Random(199409)
bpy.ops.wm.read_factory_settings(use_empty=True)
s = bpy.context.scene
s.name = "华南农业大学医院 · 竣工外形研究"
s.unit_settings.system = "METRIC"
s.unit_settings.length_unit = "METERS"
s.render.engine = "CYCLES"
s.render.image_settings.file_format = "PNG"
s.render.fps = 24
s.render.resolution_x = 2000
s.render.resolution_y = 1200
s.render.resolution_percentage = 100
s.render.image_settings.color_mode = "RGB"
s.view_settings.view_transform = "AgX"
s.view_settings.look = "AgX - Medium High Contrast"
s.view_settings.exposure = 0.18
s.cycles.samples = 32
s.cycles.max_bounces = 5
s.cycles.diffuse_bounces = 2
s.cycles.transparent_max_bounces = 12
s.cycles.use_denoising = True
s.cycles.adaptive_threshold = 0.04
bpy.context.preferences.filepaths.save_version = 0


def lin(hexcode):
    return tuple(((int(hexcode[i : i + 2], 16) / 255 + 0.055) / 1.055) ** 2.4 for i in (0, 2, 4))


M = {}


def mat(key, code, rough=0.6, metal=0.0, grain=0, emit=0, alpha=1):
    v = (*lin(code), alpha)
    m = M[key] = bpy.data.materials.new(key)
    m.diffuse_color = v
    m.roughness = rough
    m.metallic = metal
    m.use_nodes = True
    nt = m.node_tree
    B = nt.nodes.get("Principled BSDF")
    for k, val in [("Base Color", v), ("Roughness", rough), ("Metallic", metal), ("Alpha", alpha)]:
        B.inputs[k].default_value = val
    if grain:
        tex = nt.nodes.new("ShaderNodeTexCoord")
        n = nt.nodes.new("ShaderNodeTexNoise")
        n.inputs["Scale"].default_value = grain
        bump = nt.nodes.new("ShaderNodeBump")
        bump.inputs["Strength"].default_value = 0.26
        bump.inputs["Distance"].default_value = 0.0075 if grain > 8 else 0.042
        tex.location = (-950, -220)
        n.location = (-750, -220)
        bump.location = (-450, -220)
        for a, sa, b, sb in [
            (tex, "Object", n, "Vector"),
            (n, "Fac", bump, "Height"),
            (bump, "Normal", B, "Normal"),
        ]:
            nt.links.new(a.outputs[sa], b.inputs[sb])
    if emit:
        B.inputs["Emission Color"].default_value = v
        B.inputs["Emission Strength"].default_value = emit
    if alpha < 1:
        m.surface_render_method = "DITHERED"
    return m


for key, code in dict(
    ivory="eeeae0",
    white="f5f5f2",
    shadow="888e92",
    seal="202831",
    grill="424c55",
    frame="27343b",
    black="161f25",
    vent="697780",
    jamb="e4e5de",
    gray="a2a3aa",
    edge="cccdd0",
    inset="343c41",
    floor="dad8d2",
    pearl="dddedb",
    dark="41494c",
    rubber="242626",
    chalk="faf9e9",
    roof="a6adad",
    plinth="bdbab5",
    wall="dbd9d5",
    ground="c1c0b9",
    ochre="c6a062",
    brass="b99653",
    mark="f5c14b",
    asphalt="53575a",
    stripe="fbfbef",
    fern="437132",
    leaf="678439",
    moss="8a9e45",
    lime="b3ba54",
    light="cbd987",
    jade="29543b",
    turn="325c2a",
    trunk="74553c",
    bark="937452",
    stem="97934a",
    lawn="789447",
    green="667d38",
    hedge="537a34",
    pink="ca3458",
    petal="f37787",
    yellow="f2c731",
    water="39a6b8",
    terracotta="a26342",
).items():
    mat(
        key,
        code,
        0.45 if key in ("grill", "frame", "gray", "white", "vent") else 0.76,
        0.36 if key in ("grill", "frame", "gray", "vent") else 0,
        23
        if key in ("white", "wall", "ivory", "asphalt", "floor", "ground", "plinth", "roof")
        else 3
        if key in ("lawn", "green", "hedge", "trunk")
        else 0,
    )
for i, col in enumerate(["dad9d6", "e0deda", "d5d6d4", "e4e2dc", "dbdbd7", "d9d8d5"]):
    mat("stone" + str(i), col, 0.45, 0.02, 52)
mat("steel", "a6b4bf", 0.23, 0.79)
mat("blue", "244876", 0.31, 0.4)
mat("bronze", "64504b", 0.28, 0.6)
mat("red", "d21b2c", 0.28, 0.24, 0, 0.16)
mat("redface", "f3383b", 0.25, 0.18, 0, 0.18)
mat("granite", "444950", 0.25, 0.1, 46)
mat("lapis", "596670", 0.29, 0.66)
mat("tint", "83bbcb", 0.115, 0.36, alpha=0.28)
mat("pane", "72a4b5", 0.11, 0.41, alpha=0.37)
mat("led", "fff4d8", 0.35, emit=5.0)
for i, h in enumerate(("354c5d", "405d6c", "446171", "54687a", "3e5663", "384f61", "5e7380", "6a7d81")):
    mat("glass" + str(i), h, 0.135, 0.50)
G = {}


def group(n):
    if n not in G:
        c = bpy.data.collections.new(n)
        s.collection.children.link(c)
        G[n] = c
    return G[n]


C1 = "01  门诊综合楼 · 主体"
C2 = "02  南立面 · 三层悬框与遮阳"
C3 = "03  二层裙楼 · 九跨石廊"
C4 = "04  顶层与机电"
C5 = "05  发热门诊与连廊"
C6 = "06  设备房与东廊"
C7 = "07  院名与导视"
C8 = "08  总图 · 道路与铺装"
C9 = "09  庭院 · 绿化与街具"
C10 = "10  日光与相机"


class Batch:
    def __init__(self, c, n, bv=0):
        self.c = c
        self.n = n
        self.bv = bv
        self.v = []
        self.f = []
        self.ids = []
        self.m = {}

    def add(self, v, faces, k):
        idx = len(self.v)
        self.v.extend(v)
        self.f.extend([tuple(idx + a for a in f) for f in faces])
        self.ids.extend([self.m.setdefault(k, len(self.m))] * len(faces))

    def quad(self, a, b, c, d, k):
        self.add([a, b, c, d], [(0, 1, 2, 3)], k)

    def box(self, x, y, z, w, d, h, k, r=0):
        a, b = cos(r) * w * 0.5, sin(r) * w * 0.5
        p, q = -sin(r) * d * 0.5, cos(r) * d * 0.5
        xy = [(x - a - p, y - b - q), (x + a - p, y + b - q), (x + a + p, y + b + q), (x - a + p, y - b + q)]
        self.add(
            [(i, j, l) for l in [z - h * 0.5, z + h * 0.5] for i, j in xy],
            [(3, 2, 1, 0), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)],
            k,
        )

    def rod(self, p, q, r, k, n=8, r2=None):
        a, b = Vector(p), Vector(q)
        u = (b - a).normalized()
        v = u.orthogonal().normalized()
        w = u.cross(v)
        ring = [cos(t * tau / n) * v + sin(t * tau / n) * w for t in range(n)]
        self.add(
            [tuple(p + v * f) for p, f in [(a, r), (b, r if r2 == None else r2)] for v in ring],
            [tuple(reversed(range(n))), tuple(range(n, 2 * n))]
            + [(i, (i + 1) % n, (i + 1) % n + n, i + n) for i in range(n)],
            k,
        )

    def build(self):
        if not self.f:
            return None
        name = ("SITE_" if self.c in (C8, C9) else "") + self.n
        me = bpy.data.meshes.new(name)
        me.from_pydata(self.v, [], self.f)
        for k in self.m:
            me.materials.append(M[k])
        me.polygons.foreach_set("material_index", self.ids)
        me.update()
        o = bpy.data.objects.new(name, me)
        group(self.c).objects.link(o)
        if self.bv:
            b = o.modifiers.new("倒角", "BEVEL")
            b.width = self.bv
            b.segments = 2
            b.harden_normals = True
        return o


def tile(a, x, y, z, w, d, h, nx, nz, deep=False):
    # exterior cladding joints, with wrapped returns
    a.box(x, y, z, w - 0.022, d - 0.022, h - 0.009, "shadow")
    n = max(1, round(d / 0.93)) if deep else 1
    for j in range(nz):
        zz = z + h * ((j + 0.5) / nz - 0.5)
        for i in range(nx):
            a.box(
                x + w * ((i + 0.5) / nx - 0.5),
                y,
                zz,
                w / nx - 0.014,
                d,
                h / nz - 0.015,
                "stone" + str(R.randrange(6)),
            )
        if deep:
            for i in range(n):
                for sg in (-1, 1):
                    a.box(
                        x + sg * (w * 0.5 + 0.0005),
                        y + d * ((i + 0.5) / n - 0.5),
                        zz,
                        0.012,
                        d / n - 0.015,
                        h / nz - 0.015,
                        "stone" + str(R.randrange(6)),
                    )


def grid(a, x, y, z, w, h, k="grill", bars=14, ribs=4, sign=-1):
    b = a.box
    b(x, y - sign * 0.069, z, w, 0.052, h, "black")
    for i in range(bars):
        b(x, y, z + h * ((i + 0.5) / bars - 0.5), w, 0.093, h / bars * 0.54, k)
    for i in range(ribs + 1):
        b(x + w * (i / ribs - 0.5), y + sign * 0.031, z, 0.041, 0.092, h, "vent")
    for sg in [-1, 1]:
        b(x, y + sign * 0.015, z + sg * h * 0.5, w + 0.045, 0.13, 0.048, "grill")


def win(a, x, y, z, w, h, sign=-1, style=0):
    b = a.box
    tone = "glass" + str(R.choice([0, 1, 2, 3, 4, 5, 6, 7] if not style else [0, 1, 2, 4, 5]))
    b(x, y, z, w, 0.053, h, tone)
    side = min(w * 0.18, 0.62)
    for d in [-w / 2, -w / 2 + side, w / 2 - side, w / 2]:
        b(x + d, y + sign * 0.045, z, 0.061, 0.106, h, "frame")
    for d in (-h / 2, h / 2 - 0.42, h / 2):
        b(x, y + sign * 0.05, z + d, w, 0.11, 0.062, "frame")
    b(x, y + sign * 0.11, z - h / 2 - 0.051, w + 0.11, 0.28, 0.104, "pearl")
    if R.random() < 0.31:
        dx = R.choice([-1, 1]) * (w - side) * 0.5
        b(x + dx, y + sign * 0.107, z - 0.18, 0.035, 0.026, 0.22, "steel")


def rail(a, x1, y1, x2, y2, z, h=1.06, panel=True):
    l = math.hypot(x2 - x1, y2 - y1)
    r = atan2(y2 - y1, x2 - x1)
    n = max(1, round(l / 1.18))
    b = a.box

    def mid(t):
        return x1 + t * (x2 - x1), y1 + t * (y2 - y1)

    for j in range(n + 1):
        x, y = mid(j / n)
        b(x, y, z + h * 0.5, 0.043, 0.054, h, "grill", r)
        b(x, y, z + 0.038, 0.10, 0.085, 0.076, "steel", r)
        if j < n and panel:
            b(*mid((j + 0.5) / n), z + h * 0.515, l / n - 0.045, 0.021, h - 0.088, "tint", r)
    b(*mid(0.5), z + h, l + 0.06, 0.077, 0.058, "grill" if panel else "steel", r)
    if not panel:
        for frac in [0.25, 0.52, 0.78]:
            b(*mid(0.5), z + h * frac, l, 0.032, 0.029, "steel", r)


def fan(a, x, y, z, w=0.94):
    b = a.box
    b(x, y, z + 0.37, w, 0.42, 0.74, "pearl")
    b(x, y - 0.22, z + 0.37, w * 0.91, 0.04, 0.64, "ivory")
    a.rod((x - 0.08, y - 0.248, z + 0.37), (x - 0.08, y - 0.266, z + 0.37), 0.291, "grill", 24)
    a.rod((x - 0.08, y - 0.27, z + 0.37), (x - 0.08, y - 0.28, z + 0.37), 0.077, "steel", 10)
    for j in range(-6, 7):
        l = sqrt(max(0.279**2 - (j * 0.043) ** 2, 0)) * 2
        b(x - 0.08, y - 0.291, z + 0.37 + j * 0.043, l, 0.013, 0.012, "edge")
    b(x + w * 0.36, y - 0.25, z + 0.62, 0.112, 0.027, 0.043, "blue")
    for sg in (-1, 1):
        b(x + sg * w * 0.29, y, z - 0.045, 0.08, 0.49, 0.09, "vent")


def label(body, x, y, z, w, h, material="red", deep=0.046, c=C7, name=None, spacing=1.07):
    font = font_en if body.isascii() else font_zh
    data = bpy.data.curves.new("导视 · " + body, "FONT")
    data.body = body
    data.font = font
    data.align_x = "CENTER"
    data.align_y = "CENTER"
    data.space_character = spacing
    data.resolution_u = 5
    o = bpy.data.objects.new(name or "字标 · " + body, data)
    group(c).objects.link(o)
    o.rotation_euler = (pi / 2, 0, 0)
    o.location = (x, y, z)
    bpy.context.view_layer.update()
    bounds = [Vector(v) for v in o.bound_box]
    low, high = [Vector([fn(pt[i] for pt in bounds) for i in range(3)]) for fn in [min, max]]
    sx = w / max(high.x - low.x, 0.0001)
    sy = h / max(high.y - low.y, 0.0001)
    o.scale = (sx, sy, 1)
    o.location.x -= (low.x + high.x) * sx / 2
    o.location.z -= (low.y + high.y) * sy / 2
    data.extrude = deep
    data.bevel_depth = 0.0022
    data.bevel_resolution = 1
    data.materials.append(M[material])
    bpy.context.view_layer.update()
    mesh = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    mesh.transform(o.matrix_world)
    ob = bpy.data.objects.new(o.name + " · 立体", mesh)
    group(c).objects.link(ob)
    bpy.data.objects.remove(o, do_unlink=True)
    bpy.data.curves.remove(data)
    return ob


def findfont(names):
    for p in names:
        if p and Path(p).is_file():
            return bpy.data.fonts.load(str(p), check_existing=True)
    raise FileNotFoundError("Set SCAU_FONT or install Noto Sans SC Bold")


font_zh = findfont(
    [
        os.getenv("SCAU_FONT"),
        "C:/Windows/Fonts/Noto Sans SC Bold (TrueType).otf",
        "C:/Windows/Fonts/msyhbd.ttc",
        "/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc",
    ]
)
font_en = findfont(
    [
        os.getenv("SCAU_LATIN"),
        "C:/Windows/Fonts/arialbd.ttf",
        "C:/Windows/Fonts/NotoSans-Bold.ttf",
        "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
        font_zh.filepath,
    ]
)


def tower():
    a = Batch(C1, "六层体量 · 九跨柱网", 0.016)
    b = a.box
    # Clear the upper volumes for floor-specific furnishings and galleries.
    for side in (-1, 1):
        b(side * 35.12, 0.01, 12.84, 0.2, 18.0, 25.10, "wall")
        b(side * 35.12, -12.29, 4.37, 0.20, 6.43, 8.18, "wall")
        b(side * 20.865, -15.36, 4.37, 28.70, 0.16, 8.18, "wall")
        b(side * 20.865, -12.22, 4.525, 28.64, 6.34, 0.23, "plinth")
    b(0, 8.994, 12.78, 70.13, 0.14, 25.1, "wall")
    b(0, -8.783, 16.95, 70.26, 0.155, 16.90, "jamb")
    b(0, -3.16, 0.142, 70.42, 24.60, 0.302, "plinth")
    for j, z in enumerate([4.55, 8.70, 12.45, 16.14, 19.83, 23.52]):
        b(0, 0.56 if not j else 0.065, z, 70.19, 16.81 if not j else 17.73, 0.208, "plinth")
    for side in (-1, 1):
        b(side * 21.23, -8.52, 4.55, 27.75, 1.36, 0.21, "plinth")
    b(0, 0.12, 25.55, 70.65, 18.31, 0.36, "roof")
    b(0, -9.06, 10.09, 70.27, 0.46, 2.80, "wall")
    a.build()
    a = Batch(C2, "南面 · 十八列凹窗与窗扇")
    b = a.box
    l = Batch(C2, "南面 · 三层遮阳百叶与隐藏式外机")
    v = Batch(C2, "南面 · 竖向翼墙及横梁", 0.009)
    for j in range(19):
        x = (j - 9) * 3.90
        v.box(x, -9.38, 18.22, 0.66, 1.24, 13.83, "ivory")
        v.box(x, -9.25, 10.41, 0.51, 0.60, 3.22, "pearl")
    for i in range(18):
        x = (i - 8.5) * 3.9
        win(a, x, -9.37, 10.43, 3.29, 1.98, style=1)
        for j in range(3):
            z = 13.28 + j * 3.69
            win(a, x, -8.908, z + 1.005, 3.22, 1.92, style=1)
            v.box(x, -9.42, z + 0.005, 3.24, 1.16, 0.16, "white")
            v.box(x, -9.42, z + 2.073, 3.24, 1.16, 0.133, "white")
            v.box(x, -9.42, z + 3.62, 3.24, 1.16, 0.13, "white")
            grid(l, x, -9.895, z + 2.84, 3.22, 1.395, bars=12, ribs=4)
            # condenser behind reveals
            xx = x + (-0.84 if i % 2 == 0 else 0.84)
            l.box(xx, -9.39, z + 2.70, 0.94, 0.32, 0.85, "shadow")
            l.rod((xx, -9.56, z + 2.72), (xx, -9.59, z + 2.72), 0.307, "grill", 14)
            l.rod((xx, -9.60, z + 2.72), (xx, -9.61, z + 2.72), 0.09, "vent", 10)
    a.build()
    l.build()
    v.build()
    a = Batch(C2, "银灰色主框 · 左十四跨", 0.023)
    b = a.box
    b(-8.12, -9.89, 25.85, 55.51, 0.74, 1.96, "gray")
    b(-8.12, -9.89, 12.45, 55.51, 0.74, 1.59, "gray")
    for x in [-34.96, 18.72]:
        b(x, -9.89, 19.053, 1.83, 0.74, 11.635, "gray")
    b(27.41, -9.68, 12.45, 15.56, 0.62, 1.59, "white")
    b(35.024, -9.60, 19.23, 1.24, 1.12, 11.96, "white")
    for x in [-35.85, 19.63]:
        b(x, -10.273, 19.148, 0.053, 0.028, 15.29, "edge")
    a.build()
    a = Batch(C2, "西山墙 · 缝隙窗和银灰波纹穿孔板")
    for sg in [-1, 1]:
        x = sg * 35.48
        for y, w in [(-5.49, 9.54), (5.86, 6.80)]:
            a.box(x, y, 19.24, 0.77, w, 15.18, "gray")
            for i in range(1, round(w / 0.89)):
                a.box(x + sg * 0.388, y - w / 2 + i * 0.89, 19.24, 0.009, 0.018, 15.17, "shadow")
        for z in [12.25, 26.05]:
            a.box(x, 0.86, z, 0.77, 3.22, 1.56, "gray")
        for j in range(4):
            z = 13.02 + j * 3.04
            a.box(sg * 35.267, 0.87, z + 1.5, 0.060, 3.16, 2.99, "glass1")
            a.box(sg * 35.54, 0.87, z, 0.59, 3.21, 0.091, "pearl")
            a.box(sg * 35.33, 0.88, z + 1.52, 0.117, 0.092, 3.05, "frame")
        # Non-through, staggered apertures of the side screen, matching the visible wave.
        for i in range(106):
            y = -10.13 + i * 0.182
            if -0.82 < y < 2.52:
                continue
            for j in range(81):
                z = 11.79 + j * 0.186 + 0.031 * sin(y * 0.65 + j * 0.036)
                f = 0.55 + 0.43 * sin(z * 2.065 + 0.76 * sin(0.95 * y + 0.11 * z))
                u = 0.024 + f * 0.058
                X = sg * 35.87
                a.quad(
                    (X, y - sg * u, z - u * 0.46),
                    (X, y + sg * u, z - u * 0.46),
                    (X, y + sg * u, z + u * 0.46),
                    (X, y - sg * u, z + u * 0.46),
                    "vent",
                )
    a.build()
    a = Batch(C1, "背立面 · 柱带及采光窗")
    b = a.box
    for i in range(10):
        b((i - 4.5) * 7.8, 9.44, 13.37, 1.30, 1.09, 26.14, "ivory")
    for j in range(6):
        z = [0.30, 4.55, 8.69, 12.39, 16.08, 19.77][j]
        for i in range(9):
            x = (i - 4) * 7.8
            if j == 0 and i in (1, 4, 7):
                doors(a, x, 9.25, 0.30, 5.2, 1)
            else:
                for off in [-1.62, 1.62]:
                    win(a, x + off, 9.173, z + 1.86, 2.94, 1.89, 1)
            grid(a, x, 9.32, z + 3.252, 6.47, 0.67, "vent", 7, 6, 1)
    b(0, 9.34, 25.11, 70.9, 0.57, 1.93, "white")
    for sg in (-1, 1):
        for y in (-12.32, -6.8, -3.16, 3.50, 6.96):
            for z in (2.22, 6.49, 10.43):
                if y < -10 and z > 8:
                    continue
                b(35.273 * sg, y, z, 0.095, 2.43, 1.96, "glass4")
                for k in (-1, 0, 1):
                    b(35.343 * sg, y + k * 1.20, z, 0.12, 0.058, 2, "frame")
                for k in (-1, 1):
                    b(35.34 * sg, y, z + k * 0.97, 0.164, 2.47, 0.075, "frame")
    a.build()
    # Slightly taller white strip behind right part, set back at roof.
    a = Batch(C4, "高位白框 · 退台与排风带")
    b = a.box
    b(7.78, 1.22, 27.96, 55.56, 15.89, 1.97, "white")
    b(7.78, 1.22, 28.96, 55.68, 16.02, 0.13, "edge")
    b(7.78, -0.5, 26.36, 55.53, 5.51, 1.49, "roof")
    for i in range(15):
        x = -19.28 + i * 3.875
        b(x, -6.39, 26.42, 0.65, 0.81, 3.12, "white")
        if i < 14:
            grid(a, x + 1.9375, -6.8, 27.16, 3.22, 0.915, "grill", 9, 3)
            grid(a, x + 1.9375, 9.23, 27.16, 3.22, 0.915, "grill", 9, 3, 1)
    rail(a, -19.81, -7.06, 35.45, -7.06, 25.61, 0.967, True)
    for i in range(15):
        b(-19.35 + 3.88 * i, -6.76, 29.052, 0.017, 0.064, 0.25, "steel")
    b(7.78, -6.76, 29.153, 55.51, 0.016, 0.018, "steel")
    for j in range(6):
        y = -7.86 + j * 3.24
        b(-27.48, y, 25.743, 15.20, 0.026, 0.018, "shadow")
    for j in range(9):
        b(-35.06 + 1.88 * j, 0.2, 25.744, 0.024, 17.9, 0.019, "shadow")
    for xx in (-35.10, -19.72):
        b(xx, 0.1, 25.885, 0.23, 18.10, 0.356, "white")
    for y in (-8.74, 9.01):
        b(-27.41, y, 25.885, 15.38, 0.24, 0.356, "ivory")
    for x in [-27.7, -23.24, 23.5, 27.6]:
        for y in [1.6, 4.5]:
            z = 25.76 if x < 0 else 29.05
            b(x, y, z + 0.55, 1.91, 1.22, 1.10, "edge")
            for dx in [-0.42, 0.42]:
                a.rod((x + dx, y, z + 1.11), (x + dx, y, z + 1.17), 0.389, "frame", 22)
                for q in range(-4, 5):
                    b(x + dx + q * 0.08, y, z + 1.186, 0.017, 0.44 + 0.32 * (1 - abs(q / 4)), 0.026, "steel")
    for i in range(14):
        b(7.76, -6.2 + i * 1.13, 29.035, 55.11, 0.016, 0.008, "shadow")
    for i in range(37):
        b(-19.1 + i * 1.49, 1.2, 29.036, 0.016, 15.84, 0.008, "shadow")
    for y in [-6.52, 8.98]:
        b(7.78, y, 29.21, 55.58, 0.168, 0.39, "white")
    for x in [-19.91, 35.44]:
        b(x, 1.23, 29.21, 0.17, 15.39, 0.39, "white")
    a.build()
    # 3D sign from the campus photo, red diamond and white equal-arm motif.
    a = Batch(C7, "院名 · 立体灯箱")
    for k in range(3):
        y = -10.36 - 0.079 * k
        size = [1.27, 1.185, 1.123][k]
        mat1 = ["red", "white", "red"][k]

        def pt(x, z, dep):
            return (-33.16 + (x + z) * 0.7071, y + dep, 25.855 + (z - x) * 0.7071)

        q = size / 2
        a.add(
            [pt(x, z, d) for d in (0.04, -0.04) for x, z in [(-q, -q), (q, -q), (q, q), (-q, q)]],
            [(3, 2, 1, 0), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)],
            mat1,
        )
    for w, h in [(0.43, 1.224), (1.224, 0.43)]:
        a.box(-33.16, -10.578 - (0 if h > 1 else 0.001), 25.855, w, 0.057, h, "white")
    a.build()
    label("华南农业大学医院", -25.52, -10.377, 25.86, 12.23, 1.206, "red", 0.095, spacing=1.23)


def doors(a, x, y, z, w, sg=-1, opened=False):
    b = a.box
    for j in range(4):
        xx = x + (j - 1.5) * w / 4
        yy = y
        if j in (1, 2):
            yy += sg * 0.115
            if opened:
                xx += (-1 if j == 1 else 1) * w * 0.227
        b(xx, yy, z + 1.396, w / 4 - 0.045, 0.026, 2.718, "pane" if opened else "glass1")
        for dx in [-w / 8, w / 8]:
            b(xx + dx, yy, z + 1.40, 0.067, 0.11, 2.8, "frame")
        for h in [0.057, 2.758]:
            b(xx, yy, z + h, w / 4, 0.104, 0.095, "frame")
        b(xx, yy + sg * 0.037, z + 1.325, w / 4 - 0.08, 0.018, 0.115, "water")
        b(xx, yy + sg * 0.043, z + 1.428, w / 4 - 0.08, 0.018, 0.021, "chalk")
        b(x + (j - 1.5) * w / 4, y, z + 3.042, w / 4, 0.051, 0.448, "glass1")
        b(x + (j - 2) * w / 4, y + sg * 0.053, z + 3.042, 0.064, 0.109, 0.508, "frame")
    for dz in (2.811, 3.29):
        b(x, y + sg * 0.026, z + dz, w + 0.076, 0.21, 0.109, "frame")
    b(x, y + sg * 0.158, z + 2.876, 0.31, 0.23, 0.12, "black")
    b(x, y + sg * 0.282, z + 2.864, 0.046, 0.012, 0.024, "water")


def podium():
    a = Batch(C3, "裙楼 · 门厅及窗带")
    b = a.box
    # the inner faces stop either side of the door; leave actual interior aperture
    for sg in [-1, 1]:
        b(20.865 * sg, -15.52, 2.21, 28.71, 0.063, 3.82, "wall")
        b(5.05 * sg, -15.4, 2.19, 2.87, 0.20, 3.8, "pearl")
    b(0, -15.40, 6.29, 70.44, 0.164, 4.39, "wall")
    b(0, -14.67, 8.48, 70.64, 11.15, 0.39, "roof")
    b(0, -15.58, 3.95, 70.36, 0.34, 0.66, "pearl")
    for i in range(9):
        x = (i - 4) * 7.8
        if i in (0, 2, 4, 6, 8):
            w = 6.48 if i == 4 else 4.62
            doors(a, x, -15.64, 0.30, w, -1, i == 4)
            if i == 4:
                for sg in [-1, 1]:
                    b(sg * 3.44, -15.58, 1.993, 0.46, 0.26, 3.40, "bronze")
            else:
                for sg in (-1, 1):
                    b(x + sg * 2.744, -15.61, 2.08, 0.66, 0.18, 2.88, "pearl")
        else:
            for dx in [-1.54, 1.54]:
                win(a, x + dx, -15.62, 2.12, 2.89, 1.86)
        if i != 4:
            grid(a, x, -15.76, 4.10, 6.54, 1.055, bars=12, ribs=5)
        else:
            b(0, -15.78, 4.11, 6.51, 0.15, 1.18, "bronze")
        for dx in [-1.59, 1.59]:
            win(a, x + dx, -15.62, 5.87, 3.13, 2.18)
        b(x, -15.61, 7.81, 6.65, 0.18, 1.62, "pearl")
    a.build()
    a = Batch(C3, "花岗岩 · 石板分缝与落地柱脚")
    b = a.box
    for i in range(10):
        x = -35.1 + i * 7.8
        for y, d in [(-19.82, 1), (-15.94, 1.02)]:
            tile(a, x, y, 3.858, 1.145, d, 5.98, 1, 10, True)
            b(x, y, 0.598, 1.28, d + 0.12, 0.566, "ground")
            b(x, y, 0.883, 1.32, d + 0.15, 0.066, "pearl")
            b(x, y, 0.34, 1.38, d + 0.19, 0.08, "ivory")
        if i == 2:
            b(x, -20.367, 2.72, 0.698, 0.091, 3.16, "brass")
            for j, c in enumerate("华南农业大学医院"):
                label(c, x, -20.424, 3.713 - j * 0.302, 0.232, 0.242, "black", 0.008)
    tile(a, 0, -19.84, 7.86, 71.38, 0.96, 2.16, 72, 4)
    for i in range(9):
        x = (i - 4) * 7.8
        b(x, -19.78, 6.781, 6.64, 1.15, 0.131, "plinth")
        b(x, -17.89, 6.926, 6.69, 3.19, 0.209, "shadow")
        for j in range(32):
            b(x - 3.1 + j * 0.20, -17.875, 6.746, 0.093, 2.94, 0.14, "grill")
        for j in (-2, 0, 2):
            b(x + j, -17.88, 6.651, 0.116, 1.41, 0.052, "led")
    for sg in [-1, 1]:
        b(35.10 * sg, -14.64, 7.83, 1.14, 9.31, 2.21, "stone2")
        for j in range(10):
            for k in range(4):
                b(
                    35.69 * sg,
                    -19.82 + j * 1.023,
                    7.06 + k * 0.537,
                    0.045,
                    1.008,
                    0.523,
                    "stone" + str(R.randrange(6)),
                )
    a.build()
    a = Batch(C4, "裙楼露台 · 玻璃栏板与空调机组")
    b = a.box
    rail(a, -35.57, -20.19, 35.57, -20.19, 8.94, 1.055)
    for sg in (-1, 1):
        rail(a, sg * 35.53, -20.19, sg * 35.53, -9.61, 8.94, 1.055)
    for i in range(18):
        x = (i - 8.5) * 3.9
        if i not in (6, 7, 8, 9, 10):
            for j in (-0.58, 0.58):
                if i == 1 and j > 0:
                    continue
                fan(a, x + j, -10.68, 8.89)
            if i in (0, 3, 16, 17):
                fan(a, x - 0.58, -10.68, 9.744)
        else:
            b(x, -12.10, 9.38, 2.34, 1.19, 1.30, "edge")
            grid(a, x, -12.762, 9.38, 2.28, 1.20, "grill", 14, 5)
            for dx in [-0.54, 0.54]:
                a.rod((x + dx, -12.1, 10.031), (x + dx, -12.1, 10.07), 0.423, "frame", 16)
    for i in range(22):
        b(-33.0 + i * 3.14, -14.8, 8.692, 0.024, 9.24, 0.035, "shadow")
    for y in [-14.5, -18.1]:
        b(0, y, 8.785, 68.4, 0.346, 0.153, "vent")
        for i in range(25):
            b(-33.6 + 2.8 * i, y, 8.757, 0.33, 0.57, 0.155, "plinth")
    a.build()
    for x, cn, en, w, enw in [
        (-31.2, "急诊", "EMERGENCY", 1.875, 3.15),
        (0, "门诊", "OUTPATIENT", 1.88, 3.22),
        (31.2, "预防接种门诊", "VACCINATION CLINIC", 5.25, 5.53),
    ]:
        label(cn, x, -20.414, 8.16, w, 0.791, "red", 0.069)
        label(en, x, -20.411, 7.331, enw, 0.405, "red", 0.056)
    a = Batch(C3, "落客区 · 台阶、坡道与扶手")
    b = a.box
    b(0, -17.93, 0.145, 71.87, 4.99, 0.299, "floor")
    for x, w in [(-31.1, 7.38), (0, 9.27), (31.2, 7.78)]:
        for j in range(3):
            b(x, -20.315 - 0.544 * (j + 0.5), 0.257 - 0.098 * j, w, 0.548, 0.094, "pearl")
            b(x, -20.316 - 0.544 * (j + 1), 0.29 - 0.098 * j, w, 0.025, 0.026, "shadow")
        for sg in [-1, 1]:
            px = x + sg * (w / 2 + 0.13)
            b(px, -21.07, 0.167, 0.24, 1.57, 0.36, "plinth")
            b(px, -21.07, 0.36, 0.26, 1.57, 0.06, "stone2")
    for x0, x1 in [(-27.27, -5.1), (5.1, 27.29)]:
        b((x0 + x1) * 0.5, -20.84, 0.139, x1 - x0, 0.80, 0.286, "plinth")
        b((x0 + x1) * 0.5, -20.84, 0.291, x1 - x0, 0.82, 0.046, "pearl")
    # The western passages have rails and continuous gently sloping slabs.
    # East is the open drive below the two connecting roofs.
    for x, y0, y1, z0, z1, w in [
        (-37.13, -11.13, -1.10, 0.044, 0.208, 1.54),
        (-42.69, 4.96, 2.0, 0.044, 0.208, 1.54),
        (-37.13, -23.73, -17.3, 0.044, 0.296, 1.83),
    ]:
        lo = x - w / 2
        hi = x + w / 2
        v = [(lo, y0, z0), (hi, y0, z0), (hi, y1, z1), (lo, y1, z1)]
        if y1 < y0:
            v.reverse()
        a.add(
            [(u, vv, -0.015) for u, vv, z in v] + v,
            [(3, 2, 1, 0), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)],
            "pearl",
        )
        for xx in (lo + 0.033, hi - 0.033):
            n = math.ceil(abs(y0 - y1) / 1.46)
            for j in range(n + 1):
                z = z0 + (z1 - z0) * j / n
                y = y0 + (y1 - y0) * j / n
                a.rod((xx, y, z), (xx, y, z + 0.932), 0.027, "steel")
                a.rod((xx, y, z), (xx, y, z + 0.06), 0.062, "steel", 12)
            for h in [0.1, 0.64, 0.943]:
                a.rod((xx, y0, z0 + h), (xx, y1, z1 + h), 0.030, "steel", 10)
    a.build()


def annex():
    for sg, c, name in [(-1, C5, "发热门诊"), (1, C6, "设备用房")]:
        a = Batch(c, name + " · 首层围护")
        b = a.box
        x0, x1 = (-54.02, -43.98) if sg < 0 else (43.98, 52.23)
        mid = (x0 + x1) / 2
        w = x1 - x0
        if sg > 0:
            b(mid, -3.45, 2.24, w, 25.12, 4.48, "wall")
        else:
            for xx in (x0 + 0.07, x1 - 0.07):
                b(xx, -3.45, 2.24, 0.14, 25.12, 4.48, "wall")
            for yy in (-15.94, 9.02):
                b(mid, yy, 2.24, w, 0.14, 4.48, "wall")
            b(mid, -3.45, 0.083, w, 25.09, 0.168, "ground")
        b(mid, -3.45, 4.49, w + 0.36, 25.41, 0.22, "roof")
        if sg > 0:
            b(57.33, 1.80, 2.24, 10.20, 14.64, 4.48, "pearl")
            b(57.33, 1.80, 4.49, 10.46, 14.97, 0.22, "roof")
            b(43.29, 7.61, 2.28, 1.38, 3.01, 4.56, "pearl")
            for xx in (54.80, 59.86):
                grid(a, xx, -5.66, 2.07, 4.46, 2.94, "vent", 26, 4)
            for yy in [-4, 0, 4, 8]:
                b(62.46, yy, 2.71, 0.048, 1.68, 1.02, "glass4")
                b(62.56, yy, 2.19, 0.26, 1.95, 0.082, "ledge" if "ledge" in M else "edge")
            b(57.39, -5.48, 4.72, 10.47, 0.24, 0.42, "pearl")
            b(62.43, 1.82, 4.72, 0.24, 14.72, 0.42, "pearl")
        for yy in [-12.93, -7.1, -3.53, 4.23, 7.43]:
            for xx, face in [(x0, -1), (x1, 1)]:
                if xx == 52.23 and yy > -5.53:
                    continue
                b(xx + 0.05 * face, yy, 2.14, 0.096, 2.49, 1.87, "glass3")
                for dz in [-0.92, 0.41, 0.92]:
                    b(xx + 0.12 * face, yy, 2.14 + dz, 0.114, 2.48, 0.054, "frame")
                for d in [-1.24, 0, 1.24]:
                    b(xx + 0.12 * face, yy + d, 2.14, 0.113, 0.066, 1.876, "frame")
        for xx in (x0, x1):
            for y in [-15.61, -9, -1, 2, 8.92]:
                b(xx, y, 2.35, 1.02, 0.97, 4.70, "pearl")
        tile(a, mid, -15.98, 4.31, w + 0.83, 0.51, 1.26, 10, 2)
        for i in [-1, 1]:
            b(mid + i * (w / 2 - 0.04), -16.21, 1.868, 0.88, 0.25, 3.74, "stone1")
        if sg < 0:
            doors(a, -46.55, -16.21, 0.176, 3.386)
            win(a, -50.87, -16.11, 2.01, 3.67, 2.1)
        else:
            grid(a, mid, -16.17, 1.96, 6.81, 3.24, "vent", 24, 6)
        for x in [mid - 2.1, mid + 2.1] if sg < 0 else [46.25, 50.1, 54.12, 58.42]:
            win(a, x, 9.22, 2.11, 3.38, 2.1, 1)
            fan(a, x, 6.1, 4.71)
        for x in [mid - 1.92, mid + 0.09, mid + 2.12]:
            fan(a, x, -12.34, 4.73)
            b(x, -11.21, 4.638, 0.082, 1.76, 0.08, "steel")
        for xx in (x0 + 0.11, x1 - 0.11):
            rail(a, xx, -15.94, xx, 9.05, 4.58, 0.99)
        rail(a, x0, -16, x1, -16, 4.94, 0.91)
        rail(a, x0, 9, x1, 9, 4.58, 0.99)
        a.build()
        a = Batch(c, "室外雨廊 · " + name)
        b = a.box
        for y, dep in [(0.45, 3.10), (-17.92, 4.80)]:
            wide = 8.78 if y > 0 else 12.7
            x = sg * (35.62 + wide * 0.5)
            b(x, y, 4.05, wide, dep, 0.42, "wall")
            tile(a, x, y - dep / 2 + 0.20, 4.292, wide, 0.40, 1.216, round(wide), 2)
            b(x, y + dep * 0.5 - 0.1, 4.26, wide, 0.20, 0.987, "pearl")
            rail(a, x - wide / 2, y - dep / 2 + 0.10, x + wide / 2, y - dep / 2 + 0.10, 4.90, 0.994)
            if y > 0:
                rail(a, x - wide / 2, y + dep / 2 - 0.1, x + wide / 2, y + dep / 2 - 0.1, 4.74, 1.01)
                if sg < 0:
                    b(x, y, 0.104, wide, dep, 0.21, "floor")
            else:
                if sg < 0:
                    b(-43.24, y, 0.084, 10.15, dep, 0.18, "floor")
                else:
                    b(45.65, y, 0.084, 5.34, dep, 0.18, "floor")
                for t in [43.99, 47.86]:
                    tile(a, sg * t, -19.87, 1.937, 0.85, 0.91, 3.552, 1, 6, True)
                for t in [-0.8, 0, 0.8]:
                    b(x, y + t, 3.807, wide - 0.83, 0.059, 0.073, "grill")
                for t in [38.32, 42.55, 46.25]:
                    b(sg * t, y, 3.782, 0.16, 2.21, 0.055, "led")
                rail(a, sg * 48.20, -20.27, sg * 48.20, -16.15, 4.82, 1.058)
                b(sg * 48.20, -18.17, 4.31, 0.241, 4.23, 1.16, "stone1")
        a.build()
    label("发热门诊", -46, -20.396, 4.49, 2.32, 0.466, "red", 0.044)
    label("FEVER CLINIC", -46, -20.396, 4.016, 2.36, 0.229, "red", 0.036)


def scene_setup():
    s.world = bpy.data.worlds.new("岭南 · 薄云")
    s.world.use_nodes = True
    nt = s.world.node_tree

    def nod(t, x, y):
        a = nt.nodes.new("ShaderNode" + t)
        a.location = (x, y)
        return a

    def link(a, i, b, j):
        nt.links.new(a.outputs[i], b.inputs[j])

    bg = nt.nodes.get("Background")
    co = nod("TexCoord", -1140, 180)
    sep = nod("SeparateXYZ", -920, 360)
    link(co, "Normal", sep, 0)
    scale = nod("Math", -720, 360)
    scale.operation = "MULTIPLY"
    scale.inputs[1].default_value = -2.85
    link(sep, 2, scale, 0)
    ramp = nod("ValToRGB", -490, 360)
    ramp.color_ramp.elements[0].color = (0.74, 0.848, 0.99, 1)
    ramp.color_ramp.elements[1].color = (0.11, 0.43, 0.90, 1)
    ramp.color_ramp.elements.new(0.35).color = (0.33, 0.649, 1, 1)
    link(scale, 0, ramp, 0)
    noise = nod("TexNoise", -850, 0)
    noise.inputs["Scale"].default_value = 6
    noise.inputs["Detail"].default_value = 5.1
    link(co, "Normal", noise, 0)
    cloud = nod("ValToRGB", -581, 0)
    cloud.color_ramp.elements[0].position = 0.481
    cloud.color_ramp.elements[1].position = 0.695
    link(noise, 0, cloud, 0)
    mix = nod("MixRGB", -210, 200)
    mix.inputs[2].default_value = (1, 1, 1, 1)
    link(cloud, 0, mix, 0)
    link(ramp, 0, mix, 1)
    bg.location = (50, 180)
    nt.nodes.get("World Output").location = (300, 170)
    link(mix, 0, bg, 0)
    ray = nod("LightPath", -410, -400)
    strength = nod("Math", -142, -177)
    strength.operation = "MULTIPLY_ADD"
    strength.inputs[1].default_value = 0.61
    strength.inputs[2].default_value = 0.88
    link(ray, 0, strength, 0)
    link(strength, 0, bg, 1)
    sun = bpy.data.lights.new("午前阳光", "SUN")
    sun.energy = 3.6
    sun.color = (1, 0.922, 0.817)
    sun.angle = 0.12
    ob = bpy.data.objects.new("南向日照", sun)
    group(C10).objects.link(ob)
    ob.rotation_euler = Vector((0.60, 1.2, -1.43)).to_track_quat("-Z", "Y").to_euler()
    for x in [-30, -15, 0, 15, 30]:
        ld = bpy.data.lights.new("廊下补光", "AREA")
        ld.energy = 115
        ld.shape = "RECTANGLE"
        ld.size = 10
        ld.size_y = 1.8
        ld.color = (1, 0.924, 0.781)
        ob = bpy.data.objects.new("雨廊灯带", ld)
        group(C10).objects.link(ob)
        ob.location = (x, -17.71, 6.61)
    views = {
        "overview": ("全景 · 南立面", (-2.95, -90.4, 20.5), (-2.95, 0, 11.2), 24.25),
        "west": ("西南向 · 门诊综合楼", (-56, -88.5, 24.2), (-3, -7.6, 11.63), 28.9),
        "sign": ("院名 · 发热门诊", (-56.85, -37.7, 2.12), (-41.9, -17, 7.72), 22.4),
        "front": ("门诊 · 车道", (-8.4, -38.3, 2.39), (1, -17.52, 5.15), 26),
        "plan": ("总图 · 三栋与连廊", (44, -118, 91), (1, 0, 6), 26),
        "detail": ("急诊 · 退台与百叶", (-49, -46, 12.13), (-24, -13, 15.24), 33.5),
    }
    import clinical

    views.update({k: clinical.views[k] for k in ("hall", "nurse")})
    views.update(
        {
            "roads": ("路网 · 全院正投影", (-13.5, -15.55, 236), (-13.5, -15.55, 0), 32),
            "dropoff": ("门前 · 铺地与落客环岛", (19.3, -54.2, 24.1), (-1.4, -25.8, 2.1), 32),
            "southwest": ("接入口 · 校道与分流岛", (-65, -67, 29.5), (-38, -35, 2.8), 28.9),
            "courtyard": ("东院 · 连廊下车道", (39.43, -30.33, 1.92), (39.52, 1, 3.15), 23),
            "north": ("北院 · 后场与车库", (-30, 52, 38), (-7, 19, 1.1), 22.4),
        }
    )
    views.update(clinical.views)
    (OUT / "interior.json").write_text(
        json.dumps(clinical.views, ensure_ascii=False, indent=1), encoding="utf8"
    )
    for j, (key, (title, p, t, f)) in enumerate(views.items()):
        data = bpy.data.cameras.new(title)
        data.lens = f
        data.sensor_width = 36
        data.clip_end = 650
        data.clip_start = 0.055
        cam = bpy.data.objects.new("%02d " % (j + 1) + title, data)
        group(C10).objects.link(cam)
        cam.location = p
        cam.rotation_euler = (Vector(t) - Vector(p)).to_track_quat("-Z", "Y").to_euler()
        if key == "roads":
            data.type = "ORTHO"
            data.ortho_scale = 253.5
        cam["slug"] = key
        marker = s.timeline_markers.new(title, frame=j + 1)
        marker.camera = cam
        if j == 0:
            s.camera = cam
    s.frame_start = 1
    s.frame_end = len(views)
    s.frame_set(1)
    for screen in bpy.data.screens:
        for area in screen.areas:
            if area.type == "VIEW_3D":
                sp = area.spaces.active
                sp.overlay.show_overlays = False
                sp.shading.color_type = "MATERIAL"
                sp.clip_end = 1500
                sp.region_3d.view_distance = 86
                sp.region_3d.view_location = (0, -4, 9)
                sp.region_3d.view_rotation = s.camera.rotation_euler.to_quaternion()
                sp.region_3d.view_perspective = "CAMERA"
    s["project"] = "华南农业大学北门校医院 / 2024 新院外观与室内空间研究"
    s["building_id"] = "YS-016 / OSM 1154193763"
    s["basis"] = "穗规划资源核实〔2024〕2638号示意图，校方启用照片；不可用于现场导航或工程。"
    s["coordinates"] = "米；原点为六层主楼中轴，X 沿长边，Y 指背立面，校园平面内旋转 -20.8004°。"
    s["estimated"] = (
        "楼高、背面、屋顶、室内进深、场地与绿化为推定。重建有资料可查的室内空间，诊区位置、房间尺度等含推定。"
    )
    bpy.context.view_layer.update()


def main():
    tower()
    podium()
    annex()
    import clinical
    import garden
    import lobby
    import rear

    col = lobby.build()
    for o in tuple(col.objects):
        o.name = "IN1_" + o.name
        if not o.parent:
            o.location += Vector((-17.2, -3.45, 0.30))
    clinical.assemble()
    rear.build()
    garden.build()
    for m in list(bpy.data.materials):
        if m.name.startswith("SITE_院区"):
            v = m.diffuse_color[:]
            r = m.roughness
            t = m.metallic
            m.use_nodes = True
            shader = m.node_tree.nodes.get("Principled BSDF")
            shader.inputs["Base Color"].default_value = v
            shader.inputs["Roughness"].default_value = r
            shader.inputs["Metallic"].default_value = t
    # Cycles detail retained in the editable scene, simplified for the browser.
    for key, base, high, scale in [
        ("lawn", "687f37", "a7ac53", 0.62),
        ("granite", "23232b", "727881", 93),
        ("ground", "b4b0aa", "d0cfca", 9),
        ("asphalt", "2b3137", "565960", 18),
        ("schoolRd", "50545b", "72747a", 14),
        ("brick", "999795", "bcb8ae", 23),
        ("shadow", "747b7b", "a7aa9d", 3.2),
        ("gray", "979ba3", "aeb0b7", 14),
        ("roof", "9b9d9b", "b8bebb", 1.8),
    ]:
        m = M[key]
        nt = m.node_tree
        p = nt.nodes.get("Principled BSDF")
        xyz = nt.nodes.new("ShaderNodeTexCoord")
        xyz.location = (-1220, 460)
        n = nt.nodes.new("ShaderNodeTexNoise")
        n.location = (-890, 460)
        n.inputs["Scale"].default_value = scale
        n.inputs["Detail"].default_value = 6
        n.inputs["Roughness"].default_value = 0.71
        cr = nt.nodes.new("ShaderNodeValToRGB")
        cr.location = (-520, 440)
        for e, v, t in zip(cr.color_ramp.elements, (base, high), (0.26, 0.73)):
            e.color = (*lin(v), 1)
            e.position = t
        nt.links.new(xyz.outputs["Object"], n.inputs["Vector"])
        nt.links.new(n.outputs["Fac"], cr.inputs[0])
        nt.links.new(cr.outputs[0], p.inputs["Base Color"])
    for ob in list(bpy.data.curves):
        if ob.users == 0:
            bpy.data.curves.remove(ob)
    for font in list(bpy.data.fonts):
        if font.filepath and font.filepath != "<builtin>":
            bpy.data.fonts.remove(font, do_unlink=True)
    import materials

    materials.apply()
    scene_setup()
    print("BUILT", len(s.objects), sum(len(o.data.polygons) for o in s.objects if o.type == "MESH"), flush=True)
    out = OUT / "SCAU-Hospital.blend"
    bpy.ops.wm.save_as_mainfile(filepath=str(out), compress=True)
    if "--glb" in args:
        # Materialize a plain PBR approximation for procedural nodes in the GLB only.
        for m in bpy.data.materials:
            nt = m.node_tree
            if not nt:
                continue
            p = nt.nodes.get("Principled BSDF")
            if not p:
                continue
            base = p.inputs["Base Color"]
            if base.is_linked:
                for link in list(base.links):
                    nt.links.remove(link)
                base.default_value = m.diffuse_color[:]
            for link in list(p.inputs["Normal"].links):
                nt.links.remove(link)
        bpy.ops.export_scene.gltf(
            filepath=str(OUT / "SCAU-Hospital.glb"),
            export_format="GLB",
            export_cameras=False,
            export_lights=False,
            export_yup=True,
            export_apply=False,
            export_extras=False,
            export_materials="EXPORT",
        )

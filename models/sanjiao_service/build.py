# SPDX-License-Identifier: GPL-3.0-only
"""三角市 · 便民服务站 | Blender 5.2 | 单位为米 | 正面朝 -Y"""

import argparse
import json
import math
import os
import random
import sys
from math import cos, pi, sin, sqrt
from pathlib import Path

import bpy
from mathutils import Matrix
from mathutils import Vector as V

HERE = Path(__file__).resolve().parent
if not bpy.app.background or bpy.data.filepath:
    raise RuntimeError("Run in a fresh Blender background session.")
cli = argparse.ArgumentParser(description=__doc__)
cli.add_argument("out", type=Path, help="New output directory")
cli.add_argument(
    "--campus-frame",
    action="store_true",
    help="Place the isolated study in the approximate R74.4 reference frame.",
)

cli.add_argument("--font", type=Path, help="Installed Simplified Chinese typeface for lettering")
cli.add_argument("--heavy", type=Path, help="Optional bold Chinese typeface for the cone")

options = cli.parse_args(sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else [])
out = options.out.resolve()
out.mkdir(parents=True, exist_ok=True)
if (out / "candidate.blend").exists():
    raise FileExistsError(out / "candidate.blend")
site = json.loads((HERE / "assembly.json").read_text(encoding="utf8"))


def pick_font(kind):
    family = "simhei.ttf" if kind == "heavy" else "simkai.ttf"
    files = [
        getattr(options, kind),
        options.font,
        Path(os.environ.get("WINDIR", "C:/Windows")) / "Fonts" / family,
        Path("/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc"),
        Path("/System/Library/Fonts/PingFang.ttc"),
    ]
    for file in files:
        if file and file.is_file():
            return file.resolve()
    raise FileNotFoundError("Use --font PATH to provide a local font with Simplified Chinese glyphs.")


font_paths = {k: pick_font(k) for k in ("font", "heavy")}

R = random.Random(872912)
U = R.uniform
pick = R.choice
bpy.ops.wm.read_factory_settings(use_empty=True)
S = bpy.context.scene
S.unit_settings.system = "METRIC"
S.unit_settings.length_unit = "METERS"
S["坐标说明"] = (
    "局部坐标系，非勘测值。原点位于正立面中心投影，朝向 -Y。三角市综合楼南翼东端，古茗东南侧，独立于 SS-087。"
)
S["画面核对"] = "录像 15，443、445～450 秒。Match 对照 445 秒，Side 参考 447 秒。"


def collection(n, parent=None):
    c = bpy.data.collections.new(n)
    (parent or S.collection).children.link(c)
    return c


A = collection("01  便民服务站  |  主体")
B = collection("02  场地  |  环境可整组隐藏")
L = collection("03  摄影机与照明")


def part(n, parent=A):
    global C
    C = collection(n, parent)


def lin(hexstr):
    rgb = [int(hexstr[i : i + 2], 16) / 255 for i in range(0, 6, 2)]
    return tuple(c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4 for c in rgb) + (1,)


def mat(n, color, rough=0.52, metal=0, pal=None, freq=(6, 6, 6), rel=0.04, glow=0):
    m = bpy.data.materials.new(n)
    m.diffuse_color = lin(color)
    m.use_nodes = True
    nodes = m.node_tree.nodes
    bs = nodes.get("Principled BSDF")
    bs.inputs["Base Color"].default_value = lin(color)
    bs.inputs["Roughness"].default_value = rough
    bs.inputs["Metallic"].default_value = metal
    if glow:
        bs.inputs["Emission Color"].default_value = lin(color)
        bs.inputs["Emission Strength"].default_value = glow
    if pal:

        def add(kind, x, y):
            t = nodes.new("ShaderNode" + kind)
            t.location = (x, y)
            return t

        link = m.node_tree.links.new
        coord = add("TexCoord", -1120, 40)
        sc = add("VectorMath", -920, 40)
        sc.operation = "MULTIPLY"
        sc.inputs[1].default_value = freq
        link(coord.outputs["Object"], sc.inputs[0])
        noise = add("TexNoise", -720, 40)
        for key, v in [("Scale", 1), ("Detail", 5.5), ("Roughness", 0.66), ("Distortion", 0.28)]:
            noise.inputs[key].default_value = v
        link(sc.outputs[0], noise.inputs["Vector"])
        ramp = add("ValToRGB", -430, 120)
        for idx, (v, col) in enumerate([(0.26, pal[0]), (0.73, pal[1]), (0.50, color)]):
            e = ramp.color_ramp.elements[idx] if idx < 2 else ramp.color_ramp.elements.new(v)
            e.position = v
            e.color = lin(col)
        link(noise.outputs[0], ramp.inputs[0])
        link(ramp.outputs[0], bs.inputs["Base Color"])
        if rel:
            bump = add("Bump", -380, -130)
            bump.inputs["Strength"].default_value = rel
            bump.inputs["Distance"].default_value = 0.011
            link(noise.outputs[0], bump.inputs["Height"])
            link(bump.outputs[0], bs.inputs["Normal"])
    return m


def grime(n, col, dark, pale, d=7, r=0.12):
    return mat(n, col, 0.78, 0, (dark, pale), (d, d, d), r)


wood = [
    mat("杉木横板 · " + str(i + 1), co, 0.50, 0, ("95432b", "d17b4b"), (1.3, 3, 27), 0.051)
    for i, co in enumerate(["b96139", "bf6640", "bb6138", "c36d41", "b25a34"])
]
post = mat("琥珀色木漆 · 立柱", "cc7b3d", 0.46, 0, ("af622e", "df8e41"), (28, 30, 1.3), 0.034)
beam = mat("桔棕木漆 · 横枋", "cc783f", 0.46, 0, ("ad5d2c", "e29340"), (1.3, 20, 28), 0.04)
gap = mat("拼缝与防腐木", "50291e")
under = mat("深棕瓦底", "5c3328")
terra = grime("墙基 · 风化灰浆", "9b9889", "595849", "dedac7", 9, 0.31)
cement = grime("砂石 · 粗颗粒", "c3bca9", "80796d", "e3dacd", 22, 0.27)
wall = grime("里墙 · 暖白", "ccc4ae", "a59d88", "e5e2d5", 3, 0.06)
tile = [
    mat("黛青瓦 · " + str(i + 1), co, 0.58, 0, ("434e52", "869399"), (16, 18, 8), 0.13)
    for i, co in enumerate(["637178", "606d75", "66757a"])
]
rim = grime("瓦当 · 积尘", "707c80", "485354", "a1a5a1", 34, 0.1)
iron = mat("窗料 · 灰黑烤漆", "39424a", 0.35, 0.42)
chrome = mat("旧不锈钢", "acada8", 0.32, 0.77, ("6f6d63", "d9d9d6"), (24, 24, 16), 0.06)
black = mat("墨黑色橡胶", "202126", 0.72)
rust = grime("镀锌管 · 锈蚀", "79655a", "402d26", "ae9e82", 18, 0.15)
white = mat("米白", "f3f0e5", 0.43)
glass = mat("旧玻璃 · 灰绿", "81918b", 0.14, 0.11, ("737b75", "96a8a7"), (14, 21, 3.5), 0.009)
glass.node_tree.nodes.get("Principled BSDF").inputs["Transmission Weight"].default_value = 0.61
glass.node_tree.nodes.get("Principled BSDF").inputs["Coat Weight"].default_value = 0.48
glass.node_tree.nodes.get("Principled BSDF").inputs["Alpha"].default_value = 0.51
ink = mat("墨迹", "3b3230")
paper = grime("纸张 · 泛黄", "d4cab3", "978768", "ede6d3", 7, 0.08)
red = mat("绯红漆", "b6353b")
blue = mat("湖蓝", "298ca9")
gold = mat("塑料 · 藤黄", "d7a725")


def obj(n, data, p=(0, 0, 0)):
    o = bpy.data.objects.new(n, data)
    C.objects.link(o)
    o.location = p
    return o


def mesh(n, vs, fs, m=None, ix=None, p=(0, 0, 0), smooth=False):
    me = bpy.data.meshes.new(n)
    me.from_pydata(vs, [], fs)
    me.update()
    if m:
        for ma in m if type(m) is list else [m]:
            me.materials.append(ma)
    if ix:
        me.polygons.foreach_set("material_index", ix)
    if smooth:
        me.polygons.foreach_set("use_smooth", [True] * len(fs))
    return obj(n, me, p)


def bevel(o, r):
    if r > 0:
        b = o.modifiers.new("边缘圆角", "BEVEL")
        b.width = r
        b.segments = 2
        b.harden_normals = True
    return o


bv = [(-1, -1, -1), (1, -1, -1), (1, 1, -1), (-1, 1, -1), (-1, -1, 1), (1, -1, 1), (1, 1, 1), (-1, 1, 1)]
bf = [(0, 3, 2, 1), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)]


def box(n, p, d, m, r=0.003, rot=None):
    o = mesh(n, [(x * d[0] * 0.5, y * d[1] * 0.5, z * d[2] * 0.5) for x, y, z in bv], bf, m, p=p)
    if rot:
        o.rotation_euler = rot
    return bevel(o, min(r, 0.38 * min(d)))


def setdir(o, v):
    o.rotation_mode = "QUATERNION"
    o.rotation_quaternion = V((0, 0, 1)).rotation_difference(V(v).normalized())
    return o


def spar(n, a, b, w, m, r=0.003, h=None):
    v = V(b) - V(a)
    return setdir(box(n, (V(a) + V(b)) / 2, (w, h or w, v.length), m, r), v)


def cyl(n, a, b, r, m, k=14, r2=None):
    v = V(b) - V(a)
    h = v.length / 2
    vs = [
        (t * cos(i * 2 * pi / k), t * sin(i * 2 * pi / k), z)
        for z, t in [(-h, r), (h, r if r2 is None else r2)]
        for i in range(k)
    ]
    fs = [(i, (i + 1) % k, (i + 1) % k + k, i + k) for i in range(k)]
    fs += [tuple(reversed(range(k))), tuple(range(k, 2 * k))]
    o = mesh(n, vs, fs, m, p=(V(a) + V(b)) / 2)
    for face in o.data.polygons:
        if face.index < k:
            face.use_smooth = True
    return setdir(o, v)


def zc(n, x, y, z, h, r, m, k=20, r2=None):
    return cyl(n, (x, y, z - h / 2), (x, y, z + h / 2), r, m, k, r2)


def wire(n, pts, r, m, loop=False, res=2):
    c = bpy.data.curves.new(n, "CURVE")
    c.dimensions = "3D"
    c.bevel_depth = r
    c.bevel_resolution = res
    c.use_fill_caps = True
    sp = c.splines.new("POLY")
    sp.points.add(len(pts) - 1)
    for pt, pos in zip(sp.points, pts):
        pt.co = (*pos, 1)
    sp.use_cyclic_u = loop
    c.materials.append(m)
    return obj(n, c)


def ring(n, x, y, z, r, s, m, plane="XZ", k=36):
    pts = []
    for i in range(k):
        a = 2 * pi * i / k
        l, t = r * cos(a), r * sin(a)
        pts.append(
            (x + l, y, z + t) if plane == "XZ" else (x + l, y + t, z) if plane == "XY" else (x, y + l, z + t)
        )
    return wire(n, pts, s, m, True)


def skin(o, t=0.006):
    o.modifiers.new("实体厚度", "SOLIDIFY").thickness = t
    return o


def grid(n, fx, m, nx, ny, index=None, sm=True):
    vs = [fx(i / nx, j / ny) for j in range(ny + 1) for i in range(nx + 1)]
    fs = []
    ix = []
    for j in range(ny):
        for i in range(nx):
            k = i + (nx + 1) * j
            fs.append((k, k + 1, k + nx + 2, k + nx + 1))
            if index:
                ix.append(index((i + 0.5) / nx, (j + 0.5) / ny))
    return mesh(n, vs, fs, m, ix, smooth=sm)


fonts = {}


def label(n, txt, p, w, h, m, font="font", e=0.001, th=0.0002):
    if font not in fonts:
        fonts[font] = bpy.data.fonts.load(str(font_paths[font]))
    cu = bpy.data.curves.new(n, "FONT")
    cu.body = txt
    cu.font = fonts[font]
    cu.align_x = "CENTER"
    cu.align_y = "CENTER"
    cu.resolution_u = 6
    cu.size = 1
    cu.materials.append(m)
    o = obj(n, cu, p)
    o.rotation_euler[0] = pi / 2
    dg = bpy.context.evaluated_depsgraph_get()
    ev = o.evaluated_get(dg)
    bounds = ev.bound_box
    mn = [min(v[j] for v in bounds) for j in (0, 1)]
    mx = [max(v[j] for v in bounds) for j in (0, 1)]
    sx = w / max(0.0001, mx[0] - mn[0])
    sy = h / max(0.0001, mx[1] - mn[1])
    o.scale = (sx, sy, 1)
    o.location.x -= sx * (mx[0] + mn[0]) / 2
    o.location.z -= sy * (mx[1] + mn[1]) / 2
    cu.extrude = e
    cu.offset = th / max(0.001, sy)
    return o


part("01.1  条形基础、门槛与内墙")
x0 = -4.92
x1 = 4.92
dep = 3.04
front = 0.10
box("水泥基座", (0, dep * 0.5 - 0.045, 0.068), (9.88, dep + 0.19, 0.136), terra, 0.012)
box("墙脚踏线", (-2.425, -0.11, 0.050), (5.05, 0.108, 0.100), cement, 0.006)
box("旧木地板", (0, dep * 0.5, 0.164), (9.84, dep + 0.035, 0.058), beam)
box("开敞铺地板前沿", (2.51, -0.068, 0.174), (4.81, 0.147, 0.064), wood[0])
box("门槛加高", (2.51, -0.154, 0.075), (4.83, 0.12, 0.15), terra, 0.007)
box("木门踏步", (-0.677, -0.239, 0.049), (1.105, 0.25, 0.098), cement, 0.005)
box("屋顶内衬", (0, dep * 0.5, 2.607), (9.82, dep, 0.043), under)
box("内墙 · 北", (0, 3, 1.39), (9.82, 0.05, 2.43), wall)
for x in (0.125, 4.86, -4.86):
    box("内墙侧板", (x, dep * 0.5, 1.395), (0.062, dep, 2.44), wall)
box("铺内隔板", (2.26, 1.28, 1.30), (0.06, 2.51, 2.22), wall)
part("01.2  横向杉木挂板、包角与木构架")
z0 = 0.154
pitch = 0.1245
top = z0 + 20 * pitch
wx = -3.49
ww = 1.302
dx = -0.677
dw = 1.056


def wallrun(a, b, z, h):
    box("挂板 · 暗缝", ((a + b) / 2, 0.051, z), (b - a, 0.026, h + 0.0001), gap, 0)
    box("红杉挂板", ((a + b) / 2, U(-0.001, 0.001), z), (b - a, 0.077, h - 0.002), pick(wood), 0.005)


for i in range(20):
    z = z0 + pitch * (i + 0.5)
    spans = [(x0, front)]
    for center, w, first in [(wx, ww, 7), (dx, dw, 0)]:
        if first <= i < 17:
            a, b = spans.pop()
            spans.extend([(a, center - w * 0.5), (center + w * 0.5, b)])
    for a, b in spans:
        wallrun(a, b, z, pitch)
    box("背面挂板", (0, dep + 0.008, z), (9.84, 0.072, pitch - 0.002), pick(wood), 0.004)
    for x in (x0, x1):
        box("山面挂板", (x, dep * 0.5, z), (dep, 0.068, pitch - 0.002), pick(wood), 0.004, (0, 0, pi / 2))
for x in (x0, front, x1):
    box("立柱 · 包角", (x, -0.021, 1.407), (0.124, 0.154, 2.52), post, 0.006)
    box("背面包角", (x, dep, 1.407), (0.118, 0.132, 2.52), post, 0.006)
box("裙边收口", (-2.424, -0.049, 0.169), (4.99, 0.037, 0.064), beam)
for y in (0, dep):
    box("檐枋", (0, y, 2.607), (9.92, 0.18, 0.124), wood[0])
for x in [-4.70, -4.52, -3.92, -1.93, -0.064]:
    for j in range(R.randrange(2, 5)):
        box(
            "漆面小划痕",
            (x + U(-0.051, 0.052), -0.0404, U(1.06, 1.45)),
            (U(0.011, 0.08), 0.004, U(0.0015, 0.006)),
            pick([paper, beam, terra]),
            0,
            (0, U(-0.11, 0.06), 0),
        )
box("撕剩贴纸", (0.099, -0.099, 1.91), (0.061, 0.003, 0.223), paper, 0)
box("残留背胶", (-4.43, -0.041, 1.219), (0.08, 0.004, 0.073), blue)
box("背胶掉色", (-4.453, -0.044, 1.237), (0.03, 0.002, 0.02), white)
part("01.3  双扇格窗、带窗木门与锁具")


def frame(n, x, y, z, w, h, t, d, ma, mb=None):
    for s in (-1, 1):
        box(n + " · 立边", (x + s * (w - t) * 0.5, y, z), (t, d, h), ma)
        box(n + " · 横边", (x, y, z + s * (h - t) * 0.5), (w - 2 * t, d, t), mb or ma)


def bars(x, y, a, b, w, n):
    for j in range(1, n + 1):
        xx = x + (j / (n + 1) - 0.5) * w
        cyl("窗防护竖杆", (xx, y, a), (xx, y, b), 0.008, chrome)
    for f in (0.225, 0.535, 0.833):
        z = a + (b - a) * f
        box("护栏横撑", (x, y + 0.004, z), (w, 0.018, 0.022), chrome)


wa = z0 + pitch * 7
wb = z0 + pitch * 17
frame("木窗套", wx, -0.041, (wa + wb) / 2, ww + 0.056, wb - wa + 0.063, 0.068, 0.114, post, beam)
frame("铝合金压框", wx, -0.038, (wa + wb) / 2, 1.235, 1.17, 0.033, 0.079, iron)
for s in (-1, 1):
    x = wx + s * 0.292
    frame("推拉窗", x, -0.028 + s * 0.014, (wa + wb) / 2, 0.596, 1.114, 0.034, 0.031, iron)
    box("推拉窗玻璃", (x, -0.022 + s * 0.014, (wa + wb) / 2), (0.531, 0.006, 1.046), glass, 0.0008)
    bars(x, -0.057, wa + 0.083, wb - 0.083, 0.536, 4)
    for j in range(3):
        box("窗内红色纸盒", (x - 0.14 + j * 0.143, 0.152, wa + 0.1475), (0.132, 0.136, 0.138), red)
        box("盒面纸签", (x - 0.14 + j * 0.143, 0.083, wa + 0.140), (0.089, 0.003, 0.031), paper, 0)
box("窗内台板", (wx, 0.175, wa + 0.045), (1.208, 0.36, 0.067), beam)
box("窗框扣手", (wx + 0.025, -0.077, 1.56), (0.018, 0.016, 0.093), chrome)
frame("实木门套", dx, -0.037, (wb + z0) * 0.5, dw + 0.052, wb - z0 + 0.082, 0.07, 0.142, post, beam)
frame("木门扇", dx, 0.008, 1.217, 0.942, 2.052, 0.077, 0.067, post, beam)
for i in range(4):
    box("门芯板", (dx - 0.299 + 0.199 * i, 0.007, 0.707), (0.198, 0.049, 0.922), post, 0.004)
box("门中横挡", (dx, -0.005, 1.146), (0.817, 0.071, 0.084), beam)
box("木门上半玻璃", (dx, -0.017, 1.684), (0.799, 0.009, 1.011), glass)
bars(dx, -0.034, 1.187, 2.192, 0.798, 7)
box("把手面板", (dx - 0.432, -0.036, 1.008), (0.036, 0.015, 0.183), chrome)
for z in (0.986, 1.219):
    cyl("门锁芯", (dx - 0.434, -0.027, z), (dx - 0.434, -0.081, z), 0.023, chrome)
    box("锁孔", (dx - 0.434, -0.083, z), (0.004, 0.003, 0.012), black)
wire(
    "门锁压把",
    [(dx - 0.434, -0.043, 1.069), (dx - 0.434, -0.108, 1.069), (dx - 0.31, -0.111, 1.069)],
    0.012,
    chrome,
)
for z in (0.411, 1.948):
    zc("门扇合页", dx + 0.475, -0.047, z, 0.103, 0.009, chrome)
part("01.4  湖蓝招牌与白色立体字")
sign = mat("招牌 · 蓝底渐变", "087da8", 0.47, 0, ("124c7a", "089fd4"), (0.18, 0.18, 0.6), 0.02)
sn = sign.node_tree.nodes
sl = sign.node_tree.links.new
pos = sn.new("ShaderNodeNewGeometry")
pos.location = (-1090, -520)
sep = sn.new("ShaderNodeSeparateXYZ")
sep.location = (-840, -520)
grad = sn.new("ShaderNodeMapRange")
grad.location = (-650, -520)
grad.inputs["From Min"].default_value = -2.42
grad.inputs["From Max"].default_value = 2.42
tone = sn.new("ShaderNodeValToRGB")
tone.location = (-393, -477)
tone.color_ramp.elements[0].color = lin("008cc4")
tone.color_ramp.elements[1].color = lin("345d91")
sl(pos.outputs["Position"], sep.inputs[0])
sl(sep.outputs[0], grad.inputs[0])
grad.inputs["From Min"].default_value = 0.19
grad.inputs["From Max"].default_value = 4.79
sl(grad.outputs[0], tone.inputs[0])
sl(tone.outputs[0], sn.get("Principled BSDF").inputs["Base Color"])
sx = 2.51
box("蓝色灯箱底板", (sx, -0.035, 2.411), (4.761, 0.107, 0.323), sign, 0.004)
for z in (2.223, 2.591):
    box("灯箱收边线", (sx, -0.062, z), (4.78, 0.099, 0.065), beam)
for i, ch in enumerate("便民服务站"):
    label(
        "白色招牌字 · " + ch,
        ch,
        (sx + 0.302 * (i - 2), -0.107, 2.404),
        0.226,
        0.237,
        white,
        e=0.010,
        th=0.004,
    )

part("01.5  山花、筒瓦、滴水与脊饰")
# 双坡屋面和正面小山花相交。以两条斜面交线限定瓦条长度。
y0 = -0.24
y1 = dep + 0.24
mid = dep / 2
ez = 2.676
rise = 0.496
half = 0.94
ex = 5.112


def peak(x):
    return max(0, 1 - abs(x - wx) / half)


def gable(n, x, y, z, w, h, d, m):
    vs = [
        (x + xo, y + yo, z + zo)
        for yo in [-d * 0.5, d * 0.5]
        for xo, zo in [(-w * 0.5, 0), (w * 0.5, 0), (0, h)]
    ]
    return bevel(mesh(n, vs, [(0, 1, 2), (3, 5, 4), (0, 3, 4, 1), (1, 4, 5, 2), (2, 5, 3, 0)], m), 0.002)


gable("山花背板", wx, -0.11, ez - 0.084, 2 * half, 0.56, 0.14, under)
for i in range(5):
    h = 0.111
    a = half * (1 - i * 0.2)
    b = half * (1 - (i + 1) * 0.2)
    vs = [
        (wx + xo, yo, ez - 0.086 + i * h + zo)
        for yo in [-0.204, -0.147]
        for xo, zo in [(-a, 0), (a, 0), (b, h - 0.001), (-b, h - 0.001)]
    ]
    bevel(
        mesh(
            "斜裁山花板",
            vs,
            [(0, 1, 2, 3), (4, 7, 6, 5), (0, 4, 5, 1), (1, 5, 6, 2), (2, 6, 7, 3), (3, 7, 4, 0)],
            pick(wood),
        ),
        0.003,
    )
for x in (x0, x1):
    g = gable("侧面山花", 0, 0, 0, dep + 0.31, 0.515, 0.077, wood[0])
    g.rotation_euler[2] = pi / 2
    g.location = (x, mid, ez - 0.076)
    for j in range(4):
        box(
            "侧面木线",
            (x + (-0.038 if x < 0 else 0.038), mid, ez + 0.012 + 0.115 * j),
            (0.01, 2.77 - 0.71 * j, 0.014),
            gap,
            0.002,
        )
count = 68
sp = 2 * ex / count


def ripple(t):
    return 0.024 * cos(2 * pi * t) + 0.004 * cos(4 * pi * t)


for side in (1, -1):

    def roof(u, v):
        x = ex * (2 * u - 1)
        t = peak(x) if side > 0 else 0
        j = v + (1 - v) * t
        y = mid - side * (mid - y0) * (1 - j)
        z = ez + rise * j
        return x, y, z

    skin(
        grid(
            "坡顶木基层",
            lambda u, v: (lambda x, y, z: (x, y, z - 0.046))(*roof(u, v)),
            under,
            272,
            2,
            sm=False,
        ),
        0.028,
    )
    for j in range(6):

        def tiled(u, v):
            x, y, z = roof(u, (j + v * 1.067) / 6)
            return x, y, z + ripple(u * count) + 0.014 * (1 - v)

        skin(
            grid(
                "青灰琉瓦 · 第" + str(j + 1) + "搭接层",
                tiled,
                tile,
                816,
                4,
                lambda u, v: (int(u * count) * 7 + j * 19) % 3,
            ),
            0.012,
        )
    for i in range(count + 1):
        x = -ex + i * sp
        if side > 0 and abs(x - wx) < half - 0.01:
            continue
        y = mid - side * (mid - y0)
        z = ez + 0.002
        cyl("檐口圆瓦当", (x, y, z), (x, y - side * 0.034, z), 0.048, tile[0], 20)
        if side < 0:
            continue
        ring("瓦当外缘", x, y - 0.035, z, 0.041, 0.003, rim, k=18)
        wire(
            "六瓣瓦纹",
            [
                (
                    x + cos(j * pi / 24) * (0.023 + 0.008 * sin(j * pi / 4)),
                    y - 0.037,
                    z + sin(j * pi / 24) * (0.023 + 0.008 * sin(j * pi / 4)),
                )
                for j in range(48)
            ],
            0.0035,
            rim,
            True,
            1,
        )
        cyl("瓦心", (x, y - 0.031, z), (x, y - 0.041, z), 0.009, rim, 10)
        if i < count:
            outline = [
                (x + 0.075 + xo, y - 0.027, z + zo)
                for xo, zo in [
                    (-0.049, 0.007),
                    (-0.032, 0.002),
                    (0, -0.008),
                    (0.032, 0.002),
                    (0.049, 0.007),
                    (0.037, -0.049),
                    (0, -0.078),
                    (-0.037, -0.049),
                ]
            ]
            skin(mesh("尖叶滴水", outline, [tuple(reversed(range(8)))], tile[1]), 0.017)
            wire("滴水压花", outline[4:] + [outline[0]], 0.003, rim)
            wire(
                "滴水人字纹",
                [
                    (x + 0.055, y - 0.031, z - 0.025),
                    (x + 0.075, y - 0.031, z - 0.044),
                    (x + 0.095, y - 0.031, z - 0.025),
                ],
                0.003,
                rim,
            )
for side in (-1, 1):

    def dormer(u, v):
        return wx + side * half * (1 - u), y0 + (mid - y0) * v * u, ez + rise * u + 0.013

    skin(grid("小山花衬板", dormer, under, 12, 5), 0.05)

    def dtile(u, v):
        x, y, z = dormer(u, v)
        return x, y, z + ripple(u * v * 12) + 0.007

    skin(grid("小山花瓦垄", dtile, tile[1], 55, 151), 0.013)
    for i in range(5):
        x = wx + side * half * (1 - (i + 0.5) / 5)
        z = ez + rise * (i + 0.5) / 5
        box(
            "小山花盖瓦",
            (x, y0 - 0.027, z),
            (0.211, 0.145, 0.119),
            tile[i % 3],
            0.012,
            (0, side * math.atan(rise / half), 0),
        )
        box(
            "压瓦接缝",
            (x + side * 0.092, y0 - 0.029, z - 0.048),
            (0.016, 0.148, 0.122),
            rim,
            0.004,
            (0, side * math.atan(rise / half), 0),
        )
for i in range(35):
    x = -5.11 + i * 0.292
    cyl(
        "正脊盖瓦",
        (x, mid, ez + rise + 0.02),
        (x + 0.297, mid, ez + rise + 0.02),
        0.086,
        tile[i % 3],
        16,
        0.073,
    )
for i in range(6):
    y = y0 - 0.092 + i * 0.319
    cyl("垂脊头瓦", (wx, y, ez + rise + 0.01), (wx, y + 0.33, ez + rise + 0.01), 0.083, tile[1], 16, 0.074)
part("01.6  旧帆布、绑扎绳、撑杆与配重")
tar = grime("篷布 · 蓝黑底", "232934", "0e1727", "36475b", 16, 0.13)
cream = grime("广告布 · 泛黄", "ede6c8", "c6b793", "f9f2e1", 12, 0.11)
scarlet = grime("帆布 · 玫红", "a73850", "722239", "d95661", 13, 0.11)
aqua = grime("帆布 · 蓝绿", "9ad2d1", "6ca6bc", "b9e2e5", 9, 0.08)
lemon = grime("帆布 · 暖黄", "e9d376", "dbaa4e", "fff2be", 10, 0.08)
beige = grime("卷帘 · 帆布", "b0a897", "776e5c", "e5deca", 22, 0.09)
line = mat("尼龙扎绳", "d1cfc1", 0.69)


def tarp(u, v):
    x = 0.176 + 4.66 * u + (0.156 - 0.726 * u) * v + 0.024 * sin(16 * u + 3 * v) * v
    y = -0.12 - v * (1.805 - 0.337 * u + 0.053 * sin(14 * u + v))
    z = (
        2.168
        - v * (0.388 - 0.278 * u)
        - 0.123 * sin(pi * v) * (0.7 + 0.32 * cos(9 * u + v))
        - 0.067 * sin(10 * u + 0.42) * v
    )
    z += (0.01 * sin(55 * u + 5 * v) + 0.006 * cos(101 * u - 4 * v) + 0.007 * sin(34 * v + 12 * u)) * sin(
        pi * v
    ) + 0.013 * sin(24 * u + 8 * v) * v
    return V((x, y, z))


skin(grid("棚面 · 防水里衬", lambda u, v: tarp(u, 1 - v), tar, 170, 60), 0.007)


def patch(u, v):
    a = u * (0.565 + 0.085 * v) + 0.016 * sin(v * 7) * u
    p = tarp(a, v)
    p.z += 0.021 + 0.013 * sin(v * pi) * sin(26 * u) + 0.023 * sin(26 * v) * max(0, 1 - u * 13)
    return p


def printcol(u, v):
    if u < 0.042:
        return 3
    if v > 0.955 or u < 0.1 or (0.108 < u < 0.129 and v < 0.7) or (0.807 < v < 0.837 and u > 0.585):
        return 1
    if (u - 0.81) ** 2 + (0.75 * v - 0.041) ** 2 < 0.022:
        return 3
    if 0.185 < ((u - 0.525) ** 2 + (0.77 * v - 0.355) ** 2) ** 0.5 < 0.238 or 0.67 < v < 0.72:
        return 2
    if ((u - 0.19) * 0.66) ** 2 + (v - 0.763) ** 2 < 0.011:
        return 1
    return 0


skin(
    grid(
        "拼接旧广告布 · 彩边",
        lambda u, v: patch(u, 1 - v),
        [cream, scarlet, lemon, aqua],
        136,
        85,
        lambda u, v: printcol(u, 1 - v),
    ),
    0.004,
)


def flap(u, v):
    p = patch(0, u)
    p.x += 0.028 * sin(pi * v) * sin(4 * pi * u) - 0.015 + 0.008 * sin(29 * u)
    p.z -= 0.717 * (1 - u) ** 1.33 * v
    return p


skin(
    grid(
        "红色三角布帘",
        flap,
        [scarlet, cream],
        80,
        26,
        lambda u, v: (
            1
            if (0.07 < u < 0.335 and 0.45 < v < 0.94 and ((u * 39) % 1 < 0.094 or (v * 10) % 1 < 0.067))
            else 0
        ),
    ),
    0.004,
)
for i in range(9):
    x = 2.84 + i * 0.218
    cyl(
        "卷起的防雨帘",
        (x, -0.15, 2.10),
        (x + 0.24, -0.15, 2.105 + U(-0.013, 0.014)),
        U(0.068, 0.094),
        beige,
        22,
    )
    ring("卷帘绳扣", x + 0.061, -0.15, 2.096, 0.089, 0.007, ink, "YZ")
for v in (0, 1):
    wire("棚口横拉管", [tarp(i / 90, v) - V((0, 0, 0.015)) for i in range(91)], 0.018, iron)
for u in (0, 0.41, 0.773, 1):
    wire("横向加固带", [tarp(u, i / 44) - V((0, 0, 0.009)) for i in range(45)], 0.011, tar)
for i in range(19):
    p = tarp((i + 0.375) / 19, 1)
    ring("扎绳", *p, 0.032, 0.003, line, "YZ", 12)
    wire(
        "绑绳余头",
        [p, p + V((U(-0.032, 0.03), -0.012, 0.039)), p + V((U(-0.033, 0.033), -0.035, U(-0.122, -0.035)))],
        0.0021,
        line,
    )
wire(
    "棚角系带",
    [tarp(0, 1), tarp(0, 1) + V((0.004, -0.011, -0.202)), tarp(0, 1) + V((0.002, -0.021, -0.32))],
    0.004,
    line,
)
for base, tip in [((0.79, -2.03, 0.06), tarp(0.083, 1)), ((4.738, -1.792, 0.057), tarp(0.972, 1))]:
    p = V(base)
    q = tip + V((0, 0, 0.158))
    spar("斜撑镀锌方管", p, q, 0.041, beige)
    spar("杆头锈层", p.lerp(q, 0.816), q, 0.042, rust)
    box("方形配重", (p.x, p.y, 0.136), (0.361, 0.239, 0.142), cement, 0.018, (0, 0, 0.11))
    box("压脚砖", (p.x + 0.025, p.y, 0.0325), (0.43, 0.305, 0.065), terra, 0.011, (0, 0, -0.145))
    wire(
        "棚口固定索",
        [tip - V((0.28, 0.004, 0.04)), tip + V((0, 0.005, 0.033)), tip + V((0.15, 0.02, 0.007))],
        0.006,
        tar,
    )
part("01.7  维修用品、旧电扇、工具、货架")
case = grime("旧铁皮柜", "83847b", "5a5a4e", "aba89c", 13)
carton = grime("牛皮纸箱", "ad8657", "854f37", "d4b177", 8)
green = mat("孔雀绿", "338976")
for x, w in [(0.66, 0.825), (4.467, 0.518)]:
    for j in range(2):
        box("角钢货架侧板", (x + (j - 0.5) * w, 0.45, 0.97075), (0.025, 0.66, 1.5555), case)
    for j in range(5):
        h = 0.22 + 0.378 * j
        box("角钢货架横格", (x, 0.45, h), (w, 0.661, 0.025), case)
        if j < 4:
            for t in (-1, 1):
                box(
                    "置物纸盒",
                    (x + t * w * 0.23, 0.428, h + 0.131),
                    (0.44 * w, 0.482, 0.237),
                    pick([carton, ink, iron, blue]),
                    0.01,
                )
                box("纸盒签条", (x + t * w * 0.23, 0.184, h + 0.167), (0.091, 0.007, 0.039), paper)
for j in range(2):
    box("双层工具柜", (1.793, 0.569, 0.583 + j * 0.780), (0.797, 0.714, 0.78), case, 0.013)
    box("铁柜门", (1.793, 0.195, 0.583 + j * 0.780), (0.772, 0.035, 0.744), beige, 0.01)
    box("柜把", (1.493, 0.162, 0.738 + j * 0.780), (0.025, 0.029, 0.18), iron)
for x in [0.408, 0.657, 0.953]:
    for j in range(3):
        ring(
            "挂盘软管",
            x + U(-0.024, 0.024),
            0.039 - j * 0.008,
            1.42 + U(-0.056, 0.035),
            0.182,
            0.0066,
            pick([black, chrome, rust]),
            k=37,
        )
for i in range(6):
    x = 1.578 + i * 0.097
    z = 1.466 + U(-0.048, 0.06)
    ring("梅花扳手大头", x, 0.156, z, 0.025, 0.007, chrome, k=12)
    cyl("扳手柄", (x, 0.156, z - 0.018), (x, 0.156, z - 0.17), 0.011, chrome, 10)
    ring("梅花扳手小头", x, 0.156, z - 0.181, 0.017, 0.006, chrome, k=12)
fx = 1.977
fz = 1.497
zc("电扇脚座", fx, 0.058, 0.202, 0.018, 0.05, iron)
zc("落地扇立柱", fx, 0.058, 0.824, 1.232, 0.018, iron)
cyl("电扇电机", (fx, -0.065, fz), (fx, 0.127, fz), 0.071, iron, 24)
for i in range(1, 9):
    ring("风扇防护网", fx, -0.102 + 0.031 * (i / 8) ** 2, fz, 0.027 * i, 0.0016, iron, k=54)
ring("外网罩", fx, -0.055, fz, 0.225, 0.007, chrome, k=60)
for i in range(32):
    a = i * pi / 16
    wire(
        "防护辐条",
        [
            (fx, -0.103, fz),
            (fx + 0.213 * cos(a), -0.073, fz + 0.213 * sin(a)),
            (fx + 0.225 * cos(a), -0.05, fz + 0.225 * sin(a)),
            (fx + 0.213 * cos(a), 0.008, fz + 0.213 * sin(a)),
        ],
        0.0019,
        iron,
        res=1,
    )
for i in range(3):
    a = 2 * pi * i / 3
    vs = [
        (fx + u * cos(a) - v * sin(a), -0.035 - 0.168 * v, fz + u * sin(a) + v * cos(a))
        for u, v in [
            (0.008, -0.016),
            (0.128, -0.061),
            (0.182, -0.054),
            (0.198, 0.016),
            (0.154, 0.091),
            (0.081, 0.038),
            (0.018, 0.018),
        ]
    ]
    skin(mesh("扇叶", vs, [tuple(range(len(vs)))], iron), 0.004)
cyl("风扇中盖", (fx, -0.109, fz), (fx, -0.13, fz), 0.041, black, 26)
for x in (1.084, 3.504):
    zc("吊灯电线", x, 0.07, 2.269, 0.62, 0.004, black)
    zc("灯头", x, 0.07, 1.936, 0.068, 0.037, case)
    zc("乳白灯泡", x, 0.07, 1.872, 0.074, 0.043, white)
    zc("灯泡封底", x, 0.07, 1.828, 0.02, 0.032, white, 18, 0.043)
# 柜台、台钳、内胎和气筒
bench = 3.43
box("木质工作台面", (bench, 1.566, 0.956), (1.884, 0.699, 0.072), beam)
for x in [2.59, 4.273]:
    for y in (1.28, 1.81):
        box("方钢桌腿", (x, y, 0.5565), (0.049, 0.049, 0.727), iron)
for i in range(8):
    x = 2.817 + i * 0.186
    zc("维修油罐", x, 1.615, 1.082, 0.18, 0.053, pick([blue, red, white, carton]))
    zc("油罐盖", x, 1.615, 1.1835, 0.023, 0.035, iron)
for i in range(4):
    ring("备用内胎", 2.99 + i * 0.29, 2.815, 1.703 + 0.104 * cos(i * 2.4), 0.259, 0.027, black, k=48)
box("台虎钳底座", (3.62, 1.27, 1.023), (0.241, 0.19, 0.062), iron, 0.015)
for x in (3.56, 3.69):
    box("钳口", (x, 1.26, 1.10), (0.046, 0.166, 0.097), blue)
    box("钳口钢齿", (x, 1.26, 1.156), (0.052, 0.177, 0.021), chrome)
cyl("钳柄", (3.439, 1.18, 1.072), (3.439, 1.281, 0.988), 0.008, chrome)
for x, y in [(2.76, 0.433), (3.89, 0.602)]:
    box("气筒底座", (x, y, 0.216), (0.252, 0.133, 0.046), iron)
    zc("打气筒", x, y, 0.462, 0.484, 0.031, red)
    zc("活塞杆", x, y, 0.764, 0.132, 0.012, chrome)
    cyl("气筒把手", (x - 0.116, y, 0.827), (x + 0.116, y, 0.827), 0.018, black)
    wire(
        "打气软管",
        [(x + 0.12 * sin(j * pi / 34), y - 0.055, 0.24 + 0.432 * sin(j * pi / 34) ** 2) for j in range(35)],
        0.005,
        black,
    )
box("黄色周转筐底", (1.631, -0.008, 0.2275), (0.548, 0.378, 0.043), gold)
for s in (-1, 1):
    for j in range(5):
        box("塑料筐横筋", (1.631, -0.007 + s * 0.19, 0.265 + j * 0.061), (0.549, 0.014, 0.012), gold)
        box("塑料筐横筋", (1.631 + s * 0.267, -0.007, 0.265 + j * 0.061), (0.014, 0.377, 0.012), gold)
    for j in range(16):
        box("塑料筐竖筋", (1.366 + j * 0.035, -0.007 + s * 0.19, 0.379), (0.013, 0.013, 0.29), gold)
    for j in range(11):
        box("塑料筐竖筋", (1.631 + s * 0.267, -0.19 + j * 0.036, 0.379), (0.013, 0.013, 0.29), gold)
for i in range(14):
    x = U(1.459, 1.745)
    y = U(-0.155, 0.127)
    cyl(
        "筐内旧零件",
        (x, y, 0.249),
        (x + U(-0.076, 0.137), y, U(0.515, 0.655)),
        U(0.012, 0.032),
        pick([iron, chrome, black]),
    )
box("周转筐纸牌", (1.593, -0.212, 0.411), (0.252, 0.009, 0.268), paper)
for i, t in enumerate(["电动打气", "更换轮胎", "换控制器", "手动打气"]):
    label("维修项目", t, (1.593, -0.22, 0.501 - i * 0.06), 0.218, 0.046, ink)
box("手写维修立板", (2.337, -0.071, 1.079), (0.346, 0.028, 1.744), paper)
for i, t in enumerate("修车打气"):
    label("竖写维修项目", t, (2.34, -0.091, 1.678 - i * 0.228), 0.173, 0.193, ink)
for j in range(4):
    box(
        "摞放旧纸箱",
        (1.132, 1.178, 0.3235 + 0.261 * j),
        (0.389, 0.51, 0.261),
        carton,
        0.01,
        (0, 0, U(-0.115, 0.11)),
    )

part("01.8  门口坐凳、修补水盆、路锥和手写牌")
mahog = mat("小木凳 · 棕红清漆", "993f26", 0.41, 0, ("6b2d1b", "d97534"), (22, 26, 3), 0.12)
pink = mat("反光带", "d61850", 0.31)
# 低木凳
for x, y in [(4.309, -0.517), (3.43, 0.848)]:
    z = 0.193 if y > 0 else 0.0
    for s in (-1, 1):
        for t in (-1, 1):
            spar(
                "凳脚",
                (x + s * 0.132, y + t * 0.113, z),
                (x + s * 0.121, y + t * 0.097, z + 0.349),
                0.032,
                mahog,
            )
        box("横撑", (x + s * 0.127, y, z + 0.163), (0.026, 0.218, 0.025), mahog)
        box("横撑", (x, y + s * 0.107, z + 0.123), (0.244, 0.026, 0.027), mahog)
        box("座底牙条", (x, y + s * 0.107, z + 0.292), (0.277, 0.026, 0.048), mahog)
    box("木凳坐板", (x, y, z + 0.351), (0.344, 0.309, 0.03), mahog, 0.012)
    box("座垫", (x, y, z + 0.379), (0.343, 0.304, 0.037), ink, 0.014)
for x, y in [(3.587, -0.575), (0.354, -1.204)]:
    zc("圆凳盘座", x, y, 0.027, 0.054, 0.158, iron, 32, 0.052)
    zc("圆凳升降杆", x, y, 0.173, 0.272, 0.026, chrome)
    zc("圆凳杆套", x, y, 0.123, 0.182, 0.032, iron)
    zc("坐垫底板", x, y, 0.305, 0.033, 0.119, black, 32, 0.153)
    zc("圆软坐垫", x, y, 0.342, 0.06, 0.158, black, 32, 0.151)
    ring("圆凳缝线", x, y, 0.35, 0.155, 0.003, iron, "XY")
for x, y in [(0.856, -1.106)]:
    zc("修理转椅中杆", x, y, 0.219, 0.355, 0.025, chrome)
    zc("转椅座垫", x, y, 0.43, 0.062, 0.186, iron, 32)
    for j in range(5):
        u = cos(2 * pi * j / 5)
        v = sin(2 * pi * j / 5)
        cyl("转椅轮架", (x, y, 0.1), (x + 0.222 * u, y + 0.222 * v, 0.065), 0.012, chrome)
        cyl(
            "椅脚滚轮",
            (x + 0.222 * u - 0.016, y + 0.222 * v, 0.035),
            (x + 0.222 * u + 0.016, y + 0.222 * v, 0.035),
            0.035,
            black,
        )
for x, y in [(1.988, -0.451)]:
    box("垫盆碎砖", (x, y, 0.053), (0.347, 0.269, 0.106), terra, 0.017, (0, 0, 0.27))

    def basin(u, v):
        t = 0.109 + 0.103 * v
        return (x + t * cos(2 * pi * u), y + t * sin(2 * pi * u), 0.106 + 0.121 * v * v)

    skin(grid("不锈钢检漏盆", basin, chrome, 45, 7), 0.003)
    zc("盆底", x, y, 0.109, 0.006, 0.112, chrome, 44)
    ring("翻边", x, y, 0.229, 0.211, 0.006, chrome, "XY", 48)
cx = 0.281
cy = -1.803
box("路锥方脚", (cx, cy, 0.035), (0.445, 0.445, 0.07), iron, 0.03)


def cone_r(z):
    return 0.194 - z * 0.188


for z1, z2, m in [
    (0.068, 0.167, iron),
    (0.167, 0.266, white),
    (0.266, 0.336, pink),
    (0.336, 0.414, white),
    (0.414, 0.486, pink),
    (0.486, 0.569, white),
    (0.569, 0.639, pink),
    (0.639, 0.743, iron),
]:
    zc("锥桶反光色带", cx, cy, (z1 + z2) / 2, z2 - z1, cone_r(z1), m, 32, cone_r(z2))
for dxp in [-0.082, 0.082]:
    box("立牌框架", (cx + dxp, cy, 0.894), (0.02, 0.027, 0.513), white)
for z in (0.97, 1.129):
    box("立牌横梁", (cx, cy, z), (0.165, 0.027, 0.021), white)
box("路锥告示", (cx, cy - 0.144, 0.416), (0.145, 0.006, 0.527), paper, 0.003, (-0.184, 0, 0))
for i, t in enumerate("禁止停车"):
    label(
        "路锥字", t, (cx, cy - 0.127 - i * 0.021, 0.539 - 0.109 * i), 0.091, 0.083, pink, "heavy"
    ).rotation_euler[0] -= 0.184
# 手写板不复刻联络号码和收款标识
box("修理立板", (4.74, -1.574, 0.3785), (0.378, 0.038, 0.757), paper, 0.007)
for i, t in enumerate("修理车"):
    label("修理标识", t, (4.79, -1.598, 0.6385 - i * 0.216), 0.177, 0.19, ink)
box("收费小板", (4.605, -2.006, 0.2285), (0.39, 0.041, 0.457), paper, 0.007)
for i, t in enumerate(["电动打气", "2元 换轮胎", "换控制器 转把", "手动打气 0.5元"]):
    label("手写收费", t, (4.607, -2.030, 0.3895 - i * 0.092), 0.341, 0.078 - i * 0.005, ink)
box("小板压脚", (4.519, -2.123, 0.037), (0.153, 0.122, 0.074), cement, 0.014, (0, 0, 0.43))
part("01.9  挂具、收纳、维修耗材")
# 气管、喷罐、扳手与脚踏工具
for j in range(6):
    x = 0.333 + j * 0.104
    zc("护理喷罐", x, 0.186, 1.8395, 0.19, 0.042, pick([chrome, red, blue, gold, black]))
    zc("喷罐盖", x, 0.186, 1.9615, 0.054, 0.039, pick([red, iron, white]))
for j in range(7):
    x = 2.751 + j * 0.19
    hook = V((x, 0.852, 1.939))
    zc("悬挂工具柄", x, 0.852, 1.715, 0.264, 0.018, pick([black, red, blue, chrome]))
    zc("悬挂工具杆", x, 0.852, 1.538, 0.136, 0.01, chrome)
    wire(
        "挂钩",
        [hook, hook + V((0.026, 0, -0.036)), hook + V((0, 0, -0.069)), hook + V((0, 0, -0.135))],
        0.005,
        chrome,
    )
cyl("工具挂杆", (2.265, 0.852, 1.917), (4.855, 0.852, 1.917), 0.012, chrome)
for i in range(3):
    ring("橡胶软管", 2.573 + i * 0.047, 0.83, 1.592, 0.306, 0.013, black)
box("旧纸板下的收纳箱", (0.607, -0.472, 0.1145), (0.632, 0.488, 0.229), case, 0.014)
box("箱体包边", (0.607, -0.472, 0.191), (0.651, 0.499, 0.026), iron, 0.006)
for j in range(7):
    a = U(-0.218, 0.221)
    box("收拢的旧纸板", (0.607, -0.472, 0.252 + 0.046 * j), (0.682, 0.513, 0.046), carton, 0.004, (0, 0, a))
for i in range(3):
    wire(
        "捆扎绳",
        [
            (0.384 + i * 0.231, -0.159, 0.555),
            (0.384 + i * 0.231, -0.787, 0.556),
            (0.384 + i * 0.231, -0.787, 0.223),
            (0.384 + i * 0.231, -0.157, 0.227),
        ],
        0.005,
        beige,
        True,
    )
for i in range(4):
    x = 3.009 + i * 0.254
    ring("轮胎工具挂圈", x, 1.182, 1.348, 0.059, 0.012, iron)
    cyl("轮圈把手", (x, 1.182, 1.311), (x, 1.182, 1.119), 0.016, red)
    wire("挂件绳", [(x, 1.182, 1.414), (x, 1.182, 1.814), (x, 0.852, 1.916)], 0.002, chrome)
for i in range(2):
    box("零件分类纸签", (1.716 + i * 0.205, 0.164, 0.737), (0.182, 0.011, 0.087), paper)
    label("柜门零件分类", ["配件", "工具"][i], (1.716 + i * 0.205, 0.154, 0.737), 0.142, 0.055, ink)
part("02.1  广场防滑方砖、井盖与干叶", B)
grout = grime("砖缝 · 沉积灰", "686456", "404438", "8b836f", 9, 0.19)
pavers = [
    grime("广场砖 · " + str(j + 1), k, "807662", "d1c9b6", 94, 0.28)
    for j, k in enumerate(["948c7d", "978f85", "95877d", "92887d", "a69d8e", "988877"])
]
box("铺装底层", (0, -3.11, -0.07), (34, 23, 0.125), grout, 0)
vs = []
fs = []
ix = []
for j in range(90):
    for i in range(140):
        x = (i - 69.5) * 0.185
        y = (j - 69.5) * 0.185
        if y > 0.1 and abs(x) < 5:
            continue
        a = U(0.0855, 0.0871)
        h = U(-0.0014, 0.0014)
        k = len(vs)
        for w, z in [(a, -0.008), (a, -0.002), (a - 0.0026, h)]:
            vs.extend([(x + u * w, y + v * w, z) for u, v, _ in bv[:4]])
        fs.extend(
            [
                (
                    k + q,
                    k + q + 1 - (4 if q % 4 == 3 else 0),
                    k + q + 5 - (4 if q % 4 == 3 else 0),
                    k + q + 4,
                )
                for q in range(8)
            ]
        )
        fs.append((k + 8, k + 9, k + 10, k + 11))
        ix.extend([pick([0, 0, 1, 1, 2, 3, 4, 5])] * 9)
mesh("方砖 · 185 mm 独立砖缝", vs, fs, pavers, ix)
for x, y in [(-4.388, -3.303), (-4.459, -4.444), (-4.585, -5.773)]:
    zc("圆形检查井盖", x, y, 0.003, 0.011, 0.43, iron, 56)
    for rr in (0.117, 0.324, 0.347, 0.396):
        ring("井盖凸缘", x, y, 0.009, rr, 0.005, case, "XY", 48)
    for i in range(-5, 6):
        d = i * 0.058
        w = sqrt(0.316**2 - d * d) * 2
        for a in (0, 1):
            box(
                "井盖防滑肋",
                (x if a else x + d, y + d if a else y, 0.009),
                (w if a else 0.009, 0.009 if a else w, 0.005),
                case,
                0.001,
            )
leaves = [
    grime("落叶 · " + str(i + 1), c, "654325", "e5bb6c", 42, 0.09)
    for i, c in enumerate(["815733", "ab803d", "927840", "807041"])
]


def fallen(n, roof=False):
    vs = []
    fs = []
    ix = []
    for i in range(n):
        x = U(-5.07, -3.97) if roof else U(-9.18, 9.28)
        y = U(-0.13, 1.546) if roof else U(-9.11, 1.258)
        if roof and peak(x) > (y - y0) / (mid - y0):
            continue
        z = (
            ez + rise * (y - y0) / (mid - y0) + ripple((x + ex) / sp) + 0.027 + U(0, 0.014)
            if roof
            else 0.003
        )
        r = U(0.029, 0.076)
        a = U(0, 2 * pi)
        u = r * cos(a)
        v = r * sin(a)
        k = len(vs)
        vs.extend(
            [
                (x + u * t - v * w, y + u * w + v * t, z + f * r + (0.24 * (u * w + v * t) if roof else 0))
                for t, w, f in [
                    (-0.94, 0, 0.037),
                    (-0.43, -0.32, 0.10),
                    (0.33, -0.28, 0.04),
                    (0.98, 0, 0.17),
                    (0.21, 0.33, 0.094),
                    (-0.4, 0.34, 0.055),
                    (0, 0, 0.01),
                ]
            ]
        )
        fs.extend([(k + q, k + (q + 1) % 6, k + 6) for q in range(6)])
        ix.extend([R.randrange(4)] * 6)
    mesh("瓦面枯叶" if roof else "散落枯叶", vs, fs, leaves, ix)


fallen(606)
fallen(698, True)
part("02.2  挡土墙、树池与绿化", B)
stone = [
    grime("毛石 · " + str(i), c, "464638", "988e70", 6, 0.31)
    for i, c in enumerate(["78745b", "766e58", "827c67", "716c53"])
]
box("挡土墙墙芯", (-5.38, 4.113, 1.502), (18, 0.46, 3.089), grout, 0.038)
for j in range(8):
    x = -14.32 - U(0, 0.44)
    while x < 3.53:
        w = U(0.381, 0.85)
        x += w
        box(
            "毛石砌块",
            (x, 3.83 + U(-0.017, 0.017), 0.179 + j * 0.385),
            (w - 0.012, 0.21, U(0.346, 0.382)),
            pick(stone),
            0.043,
            (0, U(-0.027, 0.029), 0),
        )
box("树池压沿", (10.982, 3.466, 0.196), (10.11, 0.316, 0.145), cement, 0.026)
box("树池侧墙", (10.982, 3.466, 0.089), (10.11, 0.24, 0.168), terra, 0.01)

bark = mat("树皮 · 灰褐", "51483b", 0.83, 0, ("29261c", "95815e"), (14, 14, 2), 0.39)
greens = [
    mat("常绿阔叶 · " + str(j), c, 0.62, 0, glow=0.118)
    for j, c in enumerate(["203720", "2c4929", "4a692f", "334d2b", "677d34", "264829", "425d2d"])
]


def tree(x, y, ht, spread, level):
    vs = []
    fs = []
    ix = []

    def crown(anchor, rad, amount):
        tint = R.randrange(7)
        for j in range(amount):
            a = U(0, 2 * pi)
            s = U(0.02, 1) ** 0.43
            p = anchor + V((rad * s * cos(a), rad * s * sin(a), U(-0.49, 0.64) * rad * sqrt(1 - s * s)))
            b = a + U(-2, 2)
            t = V((cos(b), sin(b), U(-1.08, 0.32))) * U(0.113, 0.24)
            w = V((-sin(b), cos(b), U(-0.63, 0.63))) * U(0.028, 0.058)
            k = len(vs)
            m = p + t * 0.466 + V((0, 0, U(0.018, 0.059)))
            vs.extend([p, m + w, p + t, m - w, m + V((0, 0, 0.011))])
            fs.extend([(k + 1, k, k + 4), (k, k + 3, k + 4), (k + 3, k + 2, k + 4), (k + 2, k + 1, k + 4)])
            ix.extend([tint if R.random() < 0.44 else R.randrange(7)] * 4)

    def limb(p, t, r, level):
        q = p + t
        cyl("树枝", p, q, r, bark, 9, r * 0.609)
        if level == 0:
            crown(q, 0.568 * spread, 98)
            return
        if level == 1:
            crown(q, 0.714 * spread, 163)
        a = U(0, 2 * pi)
        for i in range(3):
            b = a + 2 * pi * i / 3 + U(-0.52, 0.51)
            d = (
                t * U(0.344, 0.67)
                + V((cos(b), sin(b), U(-0.549, 0.392))) * U(0.31, 0.63) * spread * level**0.48
            )
            limb(q, d, r * 0.569, level - 1)

    o = V((x, y, -0.02))
    q = V((x + U(-0.26, 0.34), y + U(-0.37, 0.43), ht * 0.51))
    cyl("树干", o, q, 0.194 * spread, bark, 17, 0.126 * spread)
    if y < 3.12 and ht > 3.21:
        zc("树穴", x, y, 0.003, 0.016, 0.447 * spread, grout, 22)
        for j in range(7):
            a = j * 2 * pi / 7 + 0.06 * x
            p = V((x + 0.12 * spread * cos(a), y + 0.12 * spread * sin(a), 0.42 * spread))
            v = V((x + 0.259 * spread * cos(a + 0.217), y + 0.259 * spread * sin(a + 0.217), 0.104 * spread))
            w = V((x + 0.492 * spread * cos(a + 0.242), y + 0.492 * spread * sin(a + 0.242), 0.006))
            cyl("树干根颈", p, v, 0.058 * spread, bark, 8, 0.103 * spread)
            cyl("露根", v, w, 0.102 * spread, bark, 8, 0.018 * spread)
    for j in range(5):
        b = j * 2 * pi / 5
        t = V((U(0.56, 0.91) * cos(b) * spread, U(0.61, 0.935) * sin(b) * spread, U(0.164, 0.413) * ht))
        limb(q, t, 0.084 * spread, level)
    if x < -8 and -4 < y < -3:
        # 伸往广场上空的枝条，形成树叶投影。
        origin = V((x + 0.12, y, ht * 0.48))
        axis = [
            origin,
            V((-6.84, -3.659, 4.92)),
            V((-5.79, -4.033, 6.38)),
            V((-3.445, -4.168, 7.198)),
            V((-0.901, -4.951, 7.985)),
            V((1.808, -4.868, 8.388)),
        ]
        for j in range(len(axis) - 1):
            t = 0.103 * (1 - j * 0.174)
            cyl("跨广场枝干", axis[j], axis[j + 1], t, bark, 12, t * 0.79)
            for b in (-1, 1):
                p = axis[j].lerp(axis[j + 1], 0.667)
                q = p + V((U(-0.293, 0.814), U(0.639, 1.277) * b, U(0.433, 1.46)))
                cyl("横展副枝", p, q, t * 0.38, bark, 8, 0.011)
                for k in range(5):
                    e = q + V((U(-1.35, 1.341), U(-0.972, 0.953), U(-0.542, 1.063)))
                    cyl("枝梢", q, e, 0.018, bark, 8, 0.006)
                    crown(e, U(0.677, 1.336), R.randrange(48, 159))
    if x == 8.381:
        # 从画面右上探入的浓荫
        p = V((x, y, ht * 0.51))
        q = V((4.4, -1.845, 5.517))
        cyl("广场树枝", p, q, 0.146, bark, 10, 0.064)
        for k in range(14):
            e = q + V((U(-1.99, 1.341), U(-0.972, 1.353), U(-1.24, 0.676)))
            cyl("枝梢", q, e, 0.027, bark, 8, 0.008)
            crown(e, U(0.86, 1.336), R.randrange(236, 539))
    mesh("冠层 · 立体阔叶", vs, fs, greens, ix)


for x, y, h, r, l in [
    (-6.125, 1.439, 4.457, 1.638, 2),
    (-8.98, 2.01, 4.026, 1.27, 2),
    (-4.588, 5.93, 6.28, 1.714, 2),
    (-1.34, 5.019, 5.55, 1.806, 2),
    (2.79, 4.97, 5.827, 1.91, 2),
    (5.66, 2.71, 5.01, 1.145, 2),
    (7.88, 2.46, 4.593, 1.069, 2),
    (10.68, 2.793, 5.803, 1.36, 2),
    (8.381, -3.17, 6.215, 1.79, 2),
    (-8.765, -3.746, 5.663, 1.382, 2),
    (-11.619, -6.245, 8.766, 1.744, 2),
]:
    tree(x, y, h, r, l)
for i in range(14):
    tree(-9.22 + i * 1.91, 8.016 + U(-0.61, 0.719), U(2.024, 4.919), U(1.04, 1.754), 1)
for i in range(7):
    tree(-7.21 + i * 3.12, 9.81 + U(-0.51, 0.43), U(7.672, 8.154), U(1.649, 2.366), 2)
for i in range(9):
    tree(4.52 + i * 1.7, 6.555 + U(-0.43, 0.44), U(0.917, 1.791), U(0.991, 1.551), 1)
box("树后围墙", (12.718, 7.39, 1.045), (18.5, 0.18, 2.098), wall)
part("02.3  林下绿篱与场地远沿", B)
box("东侧广场延续", (18.51, -0.441, -0.104), (13.89, 16.09, 0.143), terra)
for j in range(8):
    tree(15.05 + U(-0.491, 0.983), -4.18 + j * 2.06, U(4.455, 6.717), U(1.186, 1.459), 2)
for j in range(5):
    tree(-5.427 - j * 1.308, 2.831, U(0.514, 1.068), U(0.664, 1.04), 1)
for j in range(13):
    tree(12.373 + U(-0.349, 0.666), -5.8 + j * 0.944, U(0.551, 1.384), U(0.66, 1.039), 1)
for x, y, d in [(14.58, -0.486, 16.61), (17.83, 2.295, 22.57)]:
    box("林后素墙", (x, y, 1.991), (0.143, d, 4.168), wall)
for z in (0.277, 0.725):
    cyl("树池护栏", (11.874, -4.23, z), (11.874, 3.87, z), 0.028, chrome)
for j in range(10):
    zc("护栏立柱", 11.874, -4.23 + j * 0.899, 0.364, 0.728, 0.033, chrome)
part("03.1  日间自然光", L)


def aim(o, a, b, roll=0):
    o.location = a
    rot = (V(b) - V(a)).to_track_quat("-Z", "Y")
    if roll:
        from mathutils import Quaternion

        rot = rot @ Quaternion((0, 0, 1), roll)
    o.rotation_mode = "QUATERNION"
    o.rotation_quaternion = rot
    return o


S.world = bpy.data.worlds.new("华南 · 白昼")
S.world.use_nodes = True
bg = S.world.node_tree.nodes["Background"]
bg.inputs["Color"].default_value = (0.627, 0.779, 1.0, 1)
bg.inputs["Strength"].default_value = 0.617


def lamp(n, kind, a, b, power, size, color):
    d = bpy.data.lights.new(n, kind)
    d.energy = power
    d.color = color
    if kind == "SUN":
        d.angle = size
    else:
        d.shape = "DISK"
        d.size = size
    return aim(obj(n, d), a, b)


lamp("树影主光", "SUN", (-2.6, -6.8, 10.43), (0, 0, 0), 3.978, 0.024, (1, 0.84, 0.646))
lamp("天光漫射", "AREA", (0.51, -5.177, 5.34), (0, 0, 1.6), 283, 7.51, (0.899, 0.943, 1))
lamp("店内漫反光", "AREA", (2.764, 0.618, 2.415), (2.982, 0.8, 0.7), 14, 1.401, (1, 0.882, 0.718))
part("03.2  镜位 · 16 比 9", L)


def cam(n, a, b, f, roll):
    d = bpy.data.cameras.new(n)
    d.lens = f
    d.clip_end = 200
    d.clip_start = 0.032
    return aim(obj(n, d), a, b, roll)


match = cam("Match", (-4.455, -13.541, 1.623), (-0.652, 0, 2.369), 30, 0.042)
side = cam("Side", (-4.315, -7.137, 1.535), (1.564, -0.064, 1.843), 29.7, 0.001)
S.camera = match
cam("Awning", (-2.29, -5.52, 1.45), (2.814, 0, 1.58), 32, 0)
for f, ob in [(445, match), (447, side)]:
    ob["对照帧"] = "k15-" + str(f) + ".jpg"
S.render.engine = "CYCLES"
S.cycles.samples = 64
S.cycles.use_denoising = True
S.cycles.max_bounces = 6
S.render.resolution_x = 1920
S.render.resolution_y = 1080
S.render.resolution_percentage = 100
S.render.image_settings.file_format = "PNG"
S.render.film_transparent = False
S.view_settings.view_transform = "AgX"
S.view_settings.look = "AgX - Medium High Contrast"
S.view_settings.exposure = 0.247
for area in bpy.context.screen.areas:
    if area.type == "VIEW_3D":
        area.spaces.active.region_3d.view_perspective = "CAMERA"
        area.spaces.active.overlay.show_overlays = False
        area.spaces.active.shading.color_type = "MATERIAL"
# 只保留已经排好的可编辑文字几何，字形库不随工程保存。
dg = bpy.context.evaluated_depsgraph_get()
texts = [o for o in list(S.objects) if o.type == "FONT"]
baked = [(o, bpy.data.meshes.new_from_object(o.evaluated_get(dg), depsgraph=dg)) for o in texts]
for o, me in baked:
    n = o.name
    cu = o.data
    glyph = bpy.data.objects.new(n + "·三维字形", me)
    o.users_collection[0].objects.link(glyph)
    glyph.matrix_world = o.matrix_world.copy()
    glyph["原始文字"] = cu.body
    bpy.data.objects.remove(o, do_unlink=True)
    bpy.data.curves.remove(cu)
    glyph.name = n
    me.name = n + "·轮廓网格"
for ft in list(fonts.values()):
    bpy.data.fonts.remove(ft, do_unlink=True)

# Rigid reference frame only. These meshes never load, mask, cut or save the host.
bpy.context.view_layer.update()
scene = bpy.context.scene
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
    bpy.context.view_layer.update()
bpy.data.texts.new("assembly.json").write(json.dumps(site, indent=2, ensure_ascii=False))
bpy.data.texts.new("README.md").write((HERE / "README.md").read_text(encoding="utf8"))
bpy.context.preferences.filepaths.save_version = 0
bpy.ops.wm.save_as_mainfile(filepath=str(out / "candidate.blend"), compress=True)

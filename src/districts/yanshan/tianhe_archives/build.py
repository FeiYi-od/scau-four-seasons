# SPDX-License-Identifier: GPL-3.0-only
"""Tianhe District National Archives. Metres, +Y into building."""

import random
import sys
from math import cos, pi, sin
from pathlib import Path

import bpy

root = Path(__file__).resolve().parent
sys.path.insert(0, str(root))
import parts as L
from parts import Part as P
from parts import word

bpy.ops.wm.read_factory_settings(use_empty=True)
S = bpy.context.scene
L.palette()
L.FACE = L.font()
rng = random.Random(1985)


def group(name):
    c = bpy.data.collections.new(name)
    S.collection.children.link(c)
    L.COL = c


def mat(k, c, r=0.48, m=0, e=0, noise=None):
    L.M[k] = L.material(k, c, r, m, e, noise)


for k, c in {
    "陶红": 0xAD5945,
    "绛": 0x934838,
    "陶缝": 0x753A32,
    "脊": 0x45766F,
    "瓦": 0x365A58,
    "檐": 0xEEE6D4,
    "阴影": 0x1D282D,
    "沥青": 0x595B5F,
    "路缘": 0xB6B4AE,
    "斑马": 0xECE9D7,
    "黄线": 0xF8C650,
    "石": 0xCEC7B9,
    "阶": 0xDEDAD1,
    "芝": 0x65803B,
    "藓": 0x495D30,
    "岸": 0x837C62,
    "林": 0x264D36,
    "树": 0x507537,
    "青": 0x789747,
    "禾": 0x9CAE53,
    "秋": 0xE5A639,
    "干": 0x65513D,
    "砖": 0xB0A497,
    "朱": 0x9D1D25,
    "砂": 0xDAC39B,
    "纸": 0xFFF1D2,
    "绢": 0xEFE8D7,
    "墨": 0x39302C,
    "靛": 0x223D67,
    "橙": 0xBE7236,
    "红棉": 0xD3321C,
    "花": 0xFB673B,
    "松": 0x335143,
    "木": 0x85533E,
    "桃": 0x62382E,
    "绒": 0x772731,
    "亚麻": 0xDFD2BF,
}.items():
    mat(k, c)
for k, c, c2, sc, b in [
    ("沥青", 0x686869, 0x404348, 64, 0.008),
    ("石", 0xDAD7CF, 0xAEA9A3, 12, 0.004),
    ("芝", 0x829541, 0x435928, 4, 0.04),
    ("路缘", 0xC7C2BB, 0xA49D94, 30, 0.005),
    ("干", 0x745F46, 0x40352A, 6, 0.015),
    ("炭岩", 0x545456, 0x27272A, 6, 0.0008),
    ("木", 0x996449, 0x6B402F, 2, 0.0007),
    ("砂", 0xF3D8AB, 0xD5B389, 5, 0.001),
]:
    mat(k, c, 0.28 if k == "炭岩" else 0.67, noise=(c2, (sc, sc, sc if k != "木" else 0.4), b))
for k, c, mortar in [("陶红", 0xBB624B, 0x714035), ("绛", 0x9E4E3E, 0x66372B)]:
    mat(k, c, 0.67)
    nt = L.M[k].node_tree
    n = nt.nodes.new
    lk = nt.links.new
    tc = n("ShaderNodeTexCoord")
    tc.location = (-960, 0)
    split = n("ShaderNodeSeparateXYZ")
    split.location = (-790, 0)
    lk(tc.outputs["Object"], split.inputs[0])
    a = n("ShaderNodeMath")
    a.operation = "ADD"
    a.location = (-630, 0)
    for i in (0, 1):
        lk(split.outputs[i], a.inputs[i])
    v = n("ShaderNodeCombineXYZ")
    v.location = (-480, 0)
    lk(a.outputs[0], v.inputs[0])
    lk(split.outputs[2], v.inputs[1])
    t = n("ShaderNodeTexBrick")
    t.location = (-320, 0)
    lk(v.outputs[0], t.inputs[0])
    for name, val in [
        ("Color1", L.rgb(c)),
        ("Color2", L.rgb(c - 0x180F0B)),
        ("Mortar", L.rgb(mortar)),
        ("Scale", 1.0),
        ("Mortar Size", 0.0035),
        ("Mortar Smooth", 0.16),
        ("Brick Width", 0.24),
        ("Row Height", 0.065),
    ]:
        t.inputs[name].default_value = val
    p = nt.nodes.get("Principled BSDF")
    p.location = (170, 250)
    b = n("ShaderNodeBump")
    b.location = (-50, -200)
    b.inputs["Strength"].default_value = 0.38
    b.inputs["Distance"].default_value = 0.003
    lk(t.outputs[0], p.inputs["Base Color"])
    lk(t.outputs[0], b.inputs["Height"])
    lk(b.outputs[0], p.inputs["Normal"])
for i, col in enumerate([0x157399, 0x1E83A8, 0x257DA2, 0x257B9B, 0x2783A0, 0x14485E]):
    mat("蓝" + str(i), col, 0.203, 0.37)
mat("湖", 0x477A70, 0.19, 0.44)
mat("钛", 0xC6A56C, 0.28, 0.66)
mat("黑钢", 0x262D32, 0.27, 0.63)
mat("匾", 0xFFFAE7, 0.26, 0.37, 0.19)
mat("琥珀", 0xFFE1A2, 0.33, 0.25, 2.6)
mat("玻", 0xA0D1CD, 0.13, 0.1)
g = L.M["玻"]
g.diffuse_color = (*g.diffuse_color[:3], 0.18)
g.node_tree.nodes.get("Principled BSDF").inputs["Alpha"].default_value = 0.18


for i, color in enumerate([0x243F45, 0x325760, 0x68878B, 0x849B9D, 0x66858B, 0x46646B, 0x304750]):
    mat("门窗" + str(i), color, 0.23, 0.21)
mat("门厅深色", 0x122226, 0.27, 0.25)
mat("茶色玻", 0x131F22, 0.16, 0.28)
tint = L.M["茶色玻"]
tint.diffuse_color = (*tint.diffuse_color[:3], 0.74)
tint.node_tree.nodes.get("Principled BSDF").inputs["Alpha"].default_value = 0.74
mat("百叶灰", 0x686962, 0.6)
mat("炉金", 0xB38743, 0.29, 0.68)
mat("吊金", 0xC28A1C, 0.35, 0.65, 0.16)
mat("宣纸灰", 0xEEEDE5, 0.74)
mat("地砖灰", 0x58585A, 0.34, noise=(0x393739, (3, 3, 3), 0.0002))


def seq(a, b, n):
    return [a + (b - a) * i / n for i in range(n + 1)]


def wall(p, x, y, w, d, z, t, k="陶红"):
    p.box(x, y, (t + z) / 2, w, d, t - z, k)


def post(p, x, y, z, t, r, k, n=10):
    p.bar((x, y, z), (x, y, t), r, k, n)


def curtain(p, x, y, z, w, h, n, rows, axis=0, clear=False):
    def local(u, v, a, b, c, d, k):
        p.box(
            x + u * cos(axis) - v * sin(axis),
            y + u * sin(axis) + v * cos(axis),
            a,
            b,
            c,
            d,
            k,
            (0, 0, axis),
        )

    for i in range(n):
        for j in range(rows):
            k = "玻" if clear else "蓝" + str((i * 7 + j // 3) % 3 + 1 if j % 3 else 5)
            if h < 2.1 and not clear:
                k = "蓝2"
            local(
                (i + 0.5 - n / 2) * w / n,
                0,
                z + (j + 0.5) * h / rows,
                w / n - 0.021,
                0.03,
                h / rows - 0.018,
                k,
            )
    for u in seq(-w / 2, w / 2, n):
        local(u, -0.02, z + h / 2, 0.061, 0.108, h, "黑钢")
    for j, a in enumerate(seq(z, z + h, rows)):
        local(0, -0.025, a, w + 0.07, 0.12, 0.12 if j % 3 == 0 else 0.057, "黑钢")


def eave(p, cx, cy, z, w, d, rise):
    # upturned corners, tiled surface and projecting stone profiles
    def pt(i, j, o):
        u, v = 2 * i - 1, 2 * j - 1
        return (
            cx + u * w / 2,
            cy + v * d / 2,
            z + o + rise * (abs(u) ** 8) * (0.44 + 0.56 * abs(v) ** 3) + 0.45 * (1 - abs(v) ** 2),
        )

    for a, b, k in [(-0.54, -0.26, "檐"), (-0.26, -0.17, "石"), (-0.17, -0.1, "檐"), (-0.1, 0, "瓦")]:
        for j in [0, 1]:
            for i in range(48):
                p.add(
                    [
                        pt(u, j, v)
                        for u, v in [(i / 48, a), ((i + 1) / 48, a), ((i + 1) / 48, b), (i / 48, b)]
                    ],
                    [(0, 1, 2, 3) if not j else (3, 2, 1, 0)],
                    k,
                )
        for i in [0, 1]:
            for j in range(10):
                p.add(
                    [
                        pt(i, u, v)
                        for u, v in [(j / 10, a), ((j + 1) / 10, a), ((j + 1) / 10, b), (j / 10, b)]
                    ],
                    [(0, 1, 2, 3) if i else (3, 2, 1, 0)],
                    k,
                )
    for h, k in [(0, "瓦"), (-0.54, "檐")]:
        for i in range(48):
            for j in range(10):
                p.add(
                    [pt((i + u) / 48, (j + v) / 10, h) for u, v in [(0, 0), (1, 0), (1, 1), (0, 1)]],
                    [(0, 1, 2, 3) if not h else (3, 2, 1, 0)],
                    k,
                )
    for i in seq(0, 1, round(w / 0.21)):
        for a in range(10):
            p.bar(pt(i, a / 10, 0.015), pt(i, (a + 1) / 10, 0.015), 0.057, "脊", 6)
    for j in (0, 0.5, 1):
        for i in range(48):
            p.bar(pt(i / 48, j, 0.04), pt((i + 1) / 48, j, 0.04), 0.092, "脊", 8)


group("01  主体 ／ 11 层主楼 · 九层翼楼")
D = (-1, 1)
p = P("中心体 ／ 背立面窗垛", 0)
wall(p, 0, 0.1, 40.8, 25.8, 39.9, 45.35)
wall(p, 0, 12.98, 41, 0.42, 0.45, 40)
for s in D:
    wall(p, s * 20.3, 0, 0.42, 26.45, 0.45, 45.5)
    wall(p, s * 19.05, -13.04, 2.78, 0.41, 0.5, 45.5)
    for i in range(9):
        z = 1 + i * 4.33
        curtain(p, s * 19, -13.36, z, 1.9, 3.1, 2, 3)
    for i in range(2):
        z = 37.6 + i * 4.12
        if s == 1:
            curtain(p, 0, -13.36, z, 35.6, 3.42, 28, 3)
        curtain(p, 20.57 * s, 0, z, 21, 3.38, 16, 3, s * pi / 2)
        for j in range(7):
            wall(p, s * 20.62, (j - 3) * 3.5, 0.34, 0.54, z, z + 3.42)
    for j in range(6):
        wall(p, s * (2 + 3 * j), -13.52, 0.65, 0.59, 38, 45.55)
for i in range(6):
    x = (i - 2.5) * 5.84
    for j in range(11):
        z = [1, 6.45] + [11.8 + 3.9 * n for n in range(9)]
        curtain(p, x, 13.25, z[j], 3.84, 2.62, 4, 3, pi)
    wall(p, x - 2.95, 13.33, 1.96, 0.6, 0.48, 45.5)
wall(p, 17.49, 13.33, 1.96, 0.6, 0.48, 45.5)
for z, w, d, h, k in [
    (37.25, 41.6, 27.1, 0.26, "绛"),
    (45.35, 41.45, 27, 0.4, "绛"),
    (45.69, 42, 27.4, 0.32, "陶红"),
    (46.02, 42.38, 27.8, 0.23, "石"),
]:
    (p.box(0, 0, z, w, d, h, k) if z > 40 else [p.box(0, s * (d / 2 - 0.41), z, w, 0.82, h, k) for s in D])
for i in range(7):
    p.box(0, 0, 11.26 + 3.78 * i, 40.2, 25, 0.22, "石")
p.finish()
for s in D:
    p = P("侧楼 ／ 竖窗 · 冠部", 0)
    x = s * 24.23
    wall(p, s * 27.72, -0.98, 0.35, 24.5, 0.43, 35.95)
    wall(p, x, 11.13, 7.7, 0.4, 0.45, 36)
    wall(p, x, -13, 7.68, 0.43, 0.45, 36)
    for j in range(9):
        z = [0.9, 6.41, 11.85, 15.93, 19.63, 23.33, 27.03, 30.73, 34.18][j]
        for y, ang in [(11.41, pi)] + ([(-13.26, 0)] if j < 3 or j == 8 else []):
            curtain(p, x, y, z, 4.9, 2.4 if j != 8 else 1.76, 5, 3, ang)
        for l in range(5):
            curtain(
                p, 27.98 * s, -0.82 + (l - 2) * 4.03, z, 2.91, 2.36 if j < 8 else 1.73, 3, 3, s * pi / 2
            )
    for l in range(6):
        wall(p, 28 * s, -0.82 + (l - 2.5) * 4.03, 0.55, 1.11, 0.4, 33.38)
    curtain(p, x, -13.29, 15.45, 4.88, 14.05, 5, 12)
    curtain(p, x, -13.29, 30.39, 4.88, 2.26, 5, 2)
    for dx in [-3.18, -0.93, 0.93, 3.18]:
        wall(p, x + dx, -13.55, 1.53 if abs(dx) > 2 else 0.54, 0.7, 0.46, 33.68)
        if abs(dx) < 2:
            wall(p, x + dx, -13.9, 0.137, 0.098, 15.39, 29.55, "檐")
    for dx in [-2.48, 0, 2.48]:
        wall(p, x + dx, -13.4, 0.26, 0.51, 33.92, 36.03, "檐")
    for z, h, d, k in [
        (29.8, 0.58, 0.12, "绛"),
        (33.6, 0.42, 0.38, "绛"),
        (33.92, 0.19, 0.53, "石"),
        (36.35, 1, 0.32, "檐"),
    ]:
        p.box(x, -1, z, 7.7 + d, 24.98 + d, h, k)
    eave(p, x, -1, 37.17, 11.04, 28.3, 1.09)
    p.finish()
p = P("正楼 ／ 四柱 · 三重套框 · 退台", 0)
for s in D:
    wall(p, s * 17.55, -17.6, 0.46, 8.85, 11.2, 39.8)
    wall(p, s * 20, -17.6, 4.7, 8.85, 11.35, 15.1)
    wall(p, s * 22.1, -17.6, 0.52, 9, 0.56, 11.5)
    for i in range(6):
        curtain(p, s * 17.81, -17.6, 16 + i * 3.86, 6.6, 2.8, 5, 3, s * pi / 2)
    wall(p, s * 15.41, -21.8, 4.81, 0.91, 14.06, 39.83)
    wall(p, s * 10.12, -22.05, 2.43, 1.35, 12.6, 33.93)
    wall(p, s * 10.87, -22.79, 0.92, 0.43, 14, 34.19)
    # Closure below the cornice and a brick return at the open edge of each bay.
    wall(p, s * 9.3, -21.59, 0.24, 0.92, 14.1, 31.79, "绛")
    wall(p, s * 6.1, -21.85, 1.03, 1.49, 11.17, 12.66)
    for a in [1.91, 5.73]:
        wall(p, s * a, -21.83, 1.09, 1.58, 12, 31.8)
        for dx in D:
            wall(p, s * a + dx * 0.557, -22.58, 0.108, 0.19, 12, 31.9, "檐")
        p.box(s * a, -21.95, 31.71, 1.42, 1.84, 0.27, "绛")
curtain(p, 0, -21.09, 11.46, 26.6, 23.6, 28, 18)
wall(p, 0, -22.04, 22.46, 1.39, 31.75, 34.23)
wall(p, 0, -22.81, 22.64, 0.4, 33.56, 34.36)
wall(p, 0, -21.78, 35.51, 1.1, 35.09, 35.79)
curtain(p, 0, -21.4, 35.66, 26.85, 2.31, 24, 3)
for x in seq(-10.35, 10.35, 5):
    wall(p, x, -21.99, 0.99, 1.1, 35.63, 38.24)
    p.box(x, -22.18, 37.73, 1.36, 1.15, 0.19, "石")
for z, d, h, k in [
    (35.61, 1.22, 0.21, "绛"),
    (38.64, 1.07, 1.51, "陶红"),
    (39.39, 1.47, 0.2, "绛"),
    (39.87, 1.63, 0.73, "陶红"),
]:
    p.box(0, -21.87, z, 35.6 if z > 36 else 26.37, d, h, k)
p.box(0, -17.2, 39.44, 35.63, 9.59, 0.47, "陶红")
eave(p, 0, -17.1, 40.38, 36.96, 10.48, 0.64)
p.finish()
group("02  南立面 ／ 柱廊 · 四级踏步 · 无障碍坡道")
p = P("两翼裙楼 ／ 五柱 · 通花栏", 0.009)
for s in D:
    x = s * 14.65
    curtain(p, x, -21.61, 0.6, 12.38, 9.84, 13, 9)
    for a, w in [(7.56, 2.2), (21.48, 1.73)]:
        wall(p, s * a, -22, w, 1.55, 0.57, 15.17)
    for a in seq(10.55, 18.79, 4):
        wall(p, s * a, -22.1, 0.89, 1.36, 0.55, 10.35)
        for u in D:
            wall(p, s * a + 0.47 * u, -22.72, 0.089, 0.17, 0.57, 10.38, "檐")
        for z, w, h, k in [(10.29, 1.17, 0.21, "绛"), (0.95, 1.13, 0.72, "石"), (1.35, 1.21, 0.13, "阶")]:
            p.box(s * a, -22.13, z, w, 1.51, h, k)
    wall(p, x, -21.36, 12.56, 0.3, 11.24, 13.77, "阴影")
    for a in seq(10.49, 18.84, 4):
        for z, w, h in [
            (12.58, 0.54, 1.55),
            (11.89, 0.85, 0.17),
            (13.34, 0.85, 0.19),
            (12.05, 0.68, 0.15),
            (13.16, 0.68, 0.15),
        ]:
            p.box(s * a, -22.24, z, w, 0.84, h, "檐")
    for z, d, h, k in [
        (10.44, 1.7, 0.2, "百叶灰"),
        (11.16, 1.54, 1.31, "陶红"),
        (11.86, 1.61, 0.12, "绛"),
        (13.49, 1.6, 0.25, "绛"),
        (13.97, 1.6, 0.82, "陶红"),
        (14.43, 1.97, 0.2, "绛"),
        (14.89, 1.86, 0.81, "陶红"),
        (15.35, 2.03, 0.16, "绛"),
    ]:
        p.box(s * 14.42, -21.91, z, 16.05, d, h, k)
    p.box(s * 20.1, -17.8, 15.25, 4.81, 9.6, 0.23, "陶红")
p.finish()
p = P("门廊 ／ 方柱叠涩 · 仿铜壁灯", 0.012)
for s in D:
    x = 5.29 * s
    wall(p, x, -28.03, 0.85, 0.86, 0.51, 7.03)
    wall(p, x, -22.35, 1.52, 1.29, 0.55, 8.64)
    wall(p, s * 6.25, -22.34, 1.04, 1.38, 0.56, 10.89)
    for z, w, h in [
        (0.77, 1.41, 0.35),
        (1.15, 1.17, 0.43),
        (1.4, 1.29, 0.14),
        (1.5, 1.39, 0.095),
        (3.87, 0.99, 0.116),
        (4.02, 1.09, 0.21),
        (4.15, 1.24, 0.09),
        (4.27, 1.15, 0.18),
        (4.4, 1.11, 0.1),
        (6.61, 1.07, 0.16),
        (6.73, 1.27, 0.11),
    ]:
        p.box(x, -28.03, z, w, w, h, "檐")
    p.box(x, -28.58, 3.17, 0.28, 0.18, 1.06, "钛")
    p.box(x, -28.69, 3.17, 0.238, 0.092, 0.89, "琥珀")
    for a in [-0.124, -0.04, 0.04, 0.124]:
        p.box(x + a, -28.748, 3.17, 0.015, 0.03, 1, "黑钢")
    for z in [2.66, 2.75, 3.57, 3.69]:
        p.box(x, -28.67, z, 0.31, 0.21, 0.048, "黑钢")
    p.box(x, -25.1, 6.94, 1.21, 6.72, 0.42, "檐")
p.box(0, -25.34, 7.29, 11.9, 6.46, 0.22, "檐")
for x in seq(-4.5, 4.5, 9):
    p.box(x, -25.25, 7.02, 0.103, 6.39, 0.34, "檐")
for y in seq(-27.84, -22.14, 6):
    p.box(0, y, 7, 0.19 + 9.6, 0.097, 0.27, "檐")
for x in range(-4, 5, 2):
    for y in [-27.37, -25.47, -23.57]:
        post(p, x, y, 6.872, 7.19, 0.091, "钛")
        post(p, x, y, 6.866, 6.88, 0.061, "led")
for z, w, d, h, k in [
    (6.95, 11.94, 6.7, 0.26, "檐"),
    (7.14, 12.13, 6.84, 0.15, "路缘"),
    (7.98, 11.42, 6.48, 1.57, "陶红"),
    (8.79, 11.93, 6.78, 0.17, "石"),
    (10.59, 12.14, 6.86, 0.31, "檐"),
]:
    if z != 6.95:
        p.box(0, -25.36, z, w, d, h, k)
    else:
        p.box(0, -28.24, z, w, 0.92, h, k)
for z, y, w in [(7.145, -28.797, 12.13), (8.79, -28.757, 11.93)]:
    for x in seq(-w / 2, w / 2, round(w / 0.069)):
        p.box(x, y, z, 0.008, 0.013, 0.146, "百叶灰")
    p.box(0, y - 0.012, z - 0.084, w, 0.035, 0.029, "edge")
curtain(p, 0, -28.47, 8.89, 11.35, 1.57, 12, 1)
for x in seq(-5.26, 5.26, 3):
    p.box(x, -28.57, 9.66, 0.25, 0.31, 1.73, "檐")
for s in D:
    curtain(p, s * 5.63, -25.29, 8.89, 6.37, 1.57, 6, 1, s * pi / 2)
p.finish()
p = P("青瓦 ／ 反翘檐口 · 筒瓦", 0)
eave(p, 0, -25.49, 11.18, 14.75, 8.19, 0.95)
p.finish()
word("天 河 区 国 家 档 案 馆", 0, -28.645, 7.99, 7.48, 0.536, "匾", 0.067)
p = P("查档入口 ／ 灰石门套 · 半透玻璃", 0.003)
for s in D:
    # 6 central and 4 side panes on either side. Header cuts through the middle row.
    for x in [2.22, 2.88, 3.54, 4.20]:
        for i in range(7):
            z = 0.61 + i * 0.916
            p.box(s * x, -21.906, z + 0.458, 0.65, 0.054, 0.916, "门窗" + str(i))
    for x in seq(1.89, 4.53, 4):
        wall(p, x * s, -21.96, 0.071, 0.147, 0.61, 7.035, "黑钢")
    for x in seq(0.63, 1.26, 1):
        wall(p, x * s, -21.96, 0.071, 0.147, 3.29, 7.035, "黑钢")
    wall(p, s * 2.08, -22.04, 0.34, 0.51, 0.598, 3.36, "炭岩")
    for x in [0.88, 1.82]:
        wall(p, s * x, -22.15, 0.062, 0.127, 0.61, 3.02, "钛")
    wall(p, s * 1.35, -22.12, 0.9, 0.055, 0.61, 3.02, "门厅深色")
    for y in [-22.98, -22.12]:
        wall(p, s * 0.86, y, 0.055, 0.094, 0.61, 3.01, "钛")
    wall(p, s * 0.86, -22.53, 0.031, 0.83, 0.61, 3.01, "玻")
    for h in [0.66, 2.97]:
        p.box(s * 0.86, -22.55, h, 0.067, 0.883, 0.073, "钛")
        p.box(s * 1.35, -22.14, h, 0.98, 0.135, 0.068, "钛")
    post(p, s * 0.8, -22.84, 1.49, 2.04, 0.026, "钛")
    for h in [1.5, 2.03]:
        p.bar((s * 0.8, -22.84, h), (s * 0.865, -22.84, h), 0.019, "钛")
    # short return wall and a horizontal band of protruding brick headers
    wall(p, s * 4.71, -22.62, 0.31, 1.29, 0.61, 6.86)
    for k in range(22):
        p.box(s * (4.88 + k * 0.061), -23.006, 4.23, 0.055, 0.023, 0.147, "绛")
    wall(p, s * 6.08, -22.4, 0.55, 0.78, 7, 10.57)
    p.box(s * 6.21, -22.51, 8.39, 0.36, 0.98, 3.92, "陶红")
wall(p, 0, -21.974, 0.065, 0.137, 3.31, 7.06, "黑钢")
for j in range(3, 7):
    z = 0.61 + j * 0.916
    p.box(0, -21.906, z + 0.458, 3.78, 0.054, 0.916, "门窗" + str(j))
for j in range(8):
    z = 0.61 + j * 0.916
    if j < 4:
        for s in D:
            p.box(s * 3.38, -21.967, z, 2.37, 0.13, 0.072, "黑钢")
    else:
        p.box(0, -21.967, z, 9.12, 0.144, 0.068, "黑钢")
p.box(0, -22.04, 3.19, 4.49, 0.517, 0.395, "炭岩")
p.box(0, -22.18, 3.0, 3.82, 0.144, 0.044, "钛")
p.box(0, -21.99, 9.28, 13, 0.46, 4.5, "绛")
# Vestibule glass baffles keep the lit desk from filling the view outside.
for s in D:
    wall(p, s * 1.25, -20.78, 1.55, 0.065, 0.615, 3.38, "茶色玻")
    wall(p, s * 0.24, -20.78, 0.48, 0.065, 0.615, 3.38, "茶色玻")
    post(p, s * 0.022, -20.825, 0.615, 3.41, 0.022, "黑钢")
    post(p, s * 0.98, -20.825, 0.615, 3.41, 0.022, "黑钢")
    wall(p, s * 2.02, -21.34, 0.064, 1.18, 0.615, 3.42, "玻")
p.box(0, -21.26, 3.47, 4.22, 1.55, 0.18, "dark")
p.box(0, -21.415, 0.632, 3.9, 1.54, 0.034, "mesh")
p.box(-5.2, -23.114, 3.24, 0.55, 0.053, 0.33, "bg")
word("华农紫薇路", -5.2, -23.15, 3.323, 0.456, 0.078, "white")
word("1 号", -5.2, -23.15, 3.18, 0.231, 0.124, "white")
p.box(-5.2, -23.116, 2.76, 0.525, 0.05, 0.328, "warm")
for j in range(2):
    p.box(-5.2, -23.145, 2.79 - j * 0.106, 0.323 - j * 0.161, 0.009, 0.019, "edge")
p.box(-5.2, -23.119, 1.562, 0.182, 0.055, 0.204, "alu")
p.box(-5.59, -28.483, 2.351, 0.333, 0.051, 0.215, "bg")
word("1 号", -5.59, -28.514, 2.36, 0.231, 0.091, "white")
p.box(2.099, -22.317, 1.79, 0.264, 0.044, 2.39, "pale")
for i, c in enumerate("天河区国家档案馆"):
    word(c, 2.099, -22.345, 2.759 - i * 0.258, 0.151, 0.168, "墨")
p.box(2.57, -22.08, 2.42, 0.399, 0.075, 0.941, "黑钢")
for i in range(7):
    p.box(2.57, -22.12, 2.77 - i * 0.09, 0.267 if i else 0.343, 0.012, 0.014, "pale")
p.finish()
p = P("台阶 ／ 防滑槽 · 侧坡 · 扶手", 0.004)
p.box(0, -25.43, 0.363, 12.19, 6.88, 0.5, "石")
for i in range(4):
    p.box(0, -29.035 - 0.34 * i, 0.36 - i * 0.062, 12.25, 0.356, 0.49 - i * 0.124, "阶")
    p.box(0, -29.21 - 0.34 * i, 0.593 - i * 0.124, 12.28, 0.064, 0.034, "路缘")
    for d in [0, 0.035]:
        p.box(0, -29.16 - 0.34 * i + d, 0.606 - i * 0.124, 12.18, 0.014, 0.002, "edge")
for s in D:
    p.box(s * 6.88, -22.81, 0.35, 1.57, 1.59, 0.515, "石")
    p.box(s * 14.9, -23.1, 0.36, 15.16, 1.69, 0.49, "石")
    p.box(s * 6.88, -26.94, 0.313, 1.55, 6.72, 0.13, "石", (0.069, 0, 0))
    for a in [6.14, 7.61]:
        x = s * a
        v = [
            (x + dx, y, z)
            for dx in [-0.047, 0.047]
            for y, z in [(-30.29, 0.115), (-23.58, 0.115), (-23.58, 0.624), (-30.29, 0.152)]
        ]
        p.add(v, [(3, 2, 1, 0), (4, 5, 6, 7), (0, 1, 5, 4), (3, 7, 6, 2), (0, 4, 7, 3), (1, 2, 6, 5)], "石")
    for k in range(19):
        p.box(s * 6.88, -30.03 + k * 0.337, 0.167 + 0.0233 * k, 1.42, 0.011, 0.003, "edge")
    for x in [6.14, 7.61]:
        p.bar((s * x, -30.27, 1.03), (s * x, -23.58, 1.525), 0.032, "桃")
    for a in [6.14, 7.61]:
        x = s * a
        for z in [0.13, 0.69, 0.91]:
            p.bar((x, -30.27, 0.12 + z), (x, -23.58, 0.615 + z), 0.018 if z > 0.8 else 0.019, "metal")
        for i in range(34):
            z = 0.118 + i * 0.015
            post(p, x, -30.26 + i * 0.202, z, z + 0.91, 0.021 if i % 4 == 0 else 0.011, "metal", 7)
    for i in range(46):
        post(p, (7.61 + i * 0.327) * s, -23.96, 0.61, 1.55, 0.016, "metal", 7)
    for z in [0.77, 1.4, 1.55]:
        p.bar((s * 7.61, -23.96, z), (s * 22.37, -23.96, z), 0.027, "metal")
p.finish()
group("08  屋面 ／ 示意铺装 · 压顶")
p = P("屋面 ／ 女儿墙与格缝", 0)
for s in D:
    for z, h, w, k in [(46.51, 0.84, 0.31, "陶红"), (46.97, 0.13, 0.49, "石")]:
        p.box(0, s * 13.41, z, 41.45, w, h, k)
        p.box(s * 20.6, 0, z, w, 26.83, h, k)
for i in range(20):
    for j in range(13):
        p.box((i - 9.5) * 2.024, (j - 6) * 2.007, 46.18, 2.002, 1.982, 0.086, "路缘")
p.box(0, 3.12, 46.78, 13.4, 6.19, 1.28, "绛")
p.box(0, 3.12, 47.48, 13.89, 6.53, 0.18, "石")
for s in D:
    for i in range(9):
        p.box(4.41 * s, -0.025, 46.38 + i * 0.097, 2.32, 0.091, 0.054, "黑钢")
    for j in range(3):
        p.box(s * 13.19, 2 + j * 2.96, 46.68, 2.76, 2.22, 0.92, "alu")
        for u in D:
            a = s * 13.19 + u * 0.65
            post(p, a, 2 + j * 2.96, 47.13, 47.19, 0.54, "dark", 20)
            for l in range(10):
                p.box(a, 2 + j * 2.96, 47.21, 1.07, 0.022, 0.026, "metal", (0, 0, l * pi / 10))
p.finish()
import site_model

site_model.build(L, group, post, seq, curtain, rng, D, root)
import inside

inside.build(L, group, wall, post, seq, rng, D)
import scene

scene.build(L, group, S, root)

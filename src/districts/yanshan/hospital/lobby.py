# SPDX-License-Identifier: GPL-3.0-only
"""SCAU north hospital, nurse station study. Blender 5.x, metres.

Reference: https://www.scau.edu.cn/2024/1018/c17646a389332/page.htm
The first pair of interior photos shows the high/low desk, bilingual fascia,
visitor chair, light grid, hanging display, rear clock, sliding window, cabinets,
ticket machine and floor inlay. Photos are not embedded. Dimensions, circulation,
waiting area, doors, screen contents and lighting are interpretations.
"""

import os
import random
from math import cos, pi, sin, tau
from pathlib import Path

import bpy
from mathutils import Euler, Vector

VIEWS = {
    "hall": ((0, 0.51, 1.48), (0, 8.72, 1.50), 20.5),
    "nurse": ((-5.798, 4.620, 1.307), (-1.632, 8.938, 1.269), 33.5),
}
CREDIT = "https://www.scau.edu.cn/2024/1018/c17646a389332/page.htm"


def rgb(value):
    def f(v):
        v /= 255.0
        return v / 12.92 if v < 0.04045 else ((v + 0.055) / 1.055) ** 2.4

    return tuple(f((value >> n) & 255) for n in (16, 8, 0)) + (1,)


def material(label, color, rough=0.42, metal=0.0, emit=0.0, noise=None):
    m = bpy.data.materials.new("门诊 · " + label)
    m.use_nodes = True
    m.diffuse_color = rgb(color)
    m.roughness, m.metallic = rough, metal
    nt = m.node_tree
    p = nt.nodes.get("Principled BSDF")
    for key, val in [("Base Color", rgb(color)), ("Metallic", metal), ("Roughness", rough)]:
        p.inputs[key].default_value = val
    if emit:
        p.inputs["Emission Color"].default_value = rgb(color)
        p.inputs["Emission Strength"].default_value = emit
    if noise:
        other, scale, bump = noise
        new, link = nt.nodes.new, nt.links.new
        xyz = new("ShaderNodeTexCoord")
        xyz.location = (-1030, 100)
        uv = new("ShaderNodeVectorMath")
        uv.operation = "MULTIPLY"
        uv.inputs[1].default_value = scale
        uv.location = (-830, 100)
        grain = new("ShaderNodeTexNoise")
        grain.location = (-630, 100)
        grain.inputs["Scale"].default_value = 1.0
        grain.inputs["Detail"].default_value = 5.0
        grain.inputs["Roughness"].default_value = 0.64
        ramp = new("ShaderNodeValToRGB")
        ramp.location = (-390, 100)
        for s, v, t in zip(ramp.color_ramp.elements, [other, color], [0.23, 0.77]):
            s.color, s.position = rgb(v), t
        link(xyz.outputs["Object"], uv.inputs[0])
        link(uv.outputs[0], grain.inputs["Vector"])
        link(grain.outputs["Fac"], ramp.inputs["Fac"])
        link(ramp.outputs[0], p.inputs["Base Color"])
        if bump:
            n = new("ShaderNodeBump")
            n.location = (-340, -195)
            n.inputs["Strength"].default_value = 0.25
            n.inputs["Distance"].default_value = bump
            link(grain.outputs["Fac"], n.inputs["Height"])
            link(n.outputs["Normal"], p.inputs["Normal"])
    return m


def palette():
    global M
    m = material
    M = {
        "shell": m("米白墙板", 0xF3EBDC, 0.48, noise=(0xE9DECC, (0.7, 1.0, 2), 0.00035)),
        "pale": m("柔光烤漆", 0xFBFAF7, 0.35),
        "oak": m("白蜡木饰面", 0xDFC3A1, 0.38, noise=(0xAA8260, (49, 22, 1.6), 0.0006)),
        "sand": m("收纳柜", 0xE0CFBB, 0.45),
        "warm": m("人造石", 0xFAF8F4, 0.25, noise=(0xECEAE6, (32, 32, 32), 0.00015)),
        "bone": m("米黄大理石", 0xEDE3D5, 0.24, noise=(0xD3C7B7, (2.7, 1.1, 3), 0.0003)),
        "band": m("咖啡啡网纹", 0x897368, 0.24, noise=(0x4D423D, (4.5, 7.5, 1), 0.0004)),
        "edge": m("分缝", 0x716761, 0.56),
        "green": m("导医标识", 0x006367, 0.24, 0.18),
        "teal": m("湖绿高柜", 0x327C81, 0.4, 0.05),
        "metal": m("不锈钢", 0xC3C7C9, 0.26, 0.83),
        "alu": m("阳极铝", 0x8B9395, 0.32, 0.54),
        "dark": m("黑色铝合金", 0x323438, 0.34, 0.18),
        "char": m("哑黑格栅", 0x242327, 0.48),
        "frost": m("磨砂窗", 0x94A5A8, 0.35, 0.08),
        "black": m("电子设备", 0x222931, 0.37),
        "white": m("白色树脂", 0xF5F6F8, 0.32),
        "blue": m("蓝色座垫", 0x2E5497, 0.52, noise=(0x113C84, (145, 145, 145), 0.0006)),
        "grey": m("椅背", 0xA6ACB5, 0.41),
        "mesh": m("座椅网布", 0x44474B, 0.66, noise=(0x1C2225, (145, 145, 145), 0.0005)),
        "leaf": m("绿萝", 0x668B3C, 0.45),
        "fern": m("嫩叶", 0x94AA39, 0.4),
        "stem": m("叶脉", 0x486337, 0.43),
        "red": m("红色提示牌", 0xBD3530, 0.42),
        "gold": m("提示牌字", 0xFFDD88, 0.4, emit=0.16),
        "led": m("暖白灯带", 0xFFF2DF, 0.4, emit=6.0),
        "light": m("顶灯", 0xFFFBF3, 0.4, emit=4.8),
        "lcd": m("液晶显示", 0x7EC8F1, 0.35, emit=0.68),
        "bg": m("显示底板", 0x125890, 0.36, emit=0.42),
        "ink": m("数字", 0x0B3F68, 0.34, emit=0.22),
    }


class Part:
    """One editable piece of furniture or finish with material slots."""

    def __init__(self, label, bevel=0.002):
        self.label, self.bevel = label, bevel
        self.vertices, self.faces, self.indices, self.slots = [], [], [], {}

    def add(self, pts, faces, m):
        k = len(self.vertices)
        self.vertices.extend(pts)
        for face in faces:
            self.faces.append(tuple(i + k for i in face))
            self.indices.append(self.slots.setdefault(m, len(self.slots)))

    def box(self, x, y, z, w, d, h, m, rot=None):
        r = Euler(rot).to_matrix() if rot else None
        c = Vector((x, y, z))
        p = []
        for t in [-1, 1]:
            for a, b in [(-1, -1), (1, -1), (1, 1), (-1, 1)]:
                u = Vector((a * w * 0.5, b * d * 0.5, t * h * 0.5))
                p.append(c + (r @ u if r else u))
        self.add(p, [(3, 2, 1, 0), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)], m)

    def bar(self, a, b, r, m, n=10, r2=None):
        a, b = Vector(a), Vector(b)
        w = (b - a).normalized()
        u = w.orthogonal().normalized()
        v = w.cross(u).normalized()
        pts = [
            c + (u * cos(i * tau / n) + v * sin(i * tau / n)) * s
            for c, s in [(a, r), (b, r if r2 is None else r2)]
            for i in range(n)
        ]
        faces = [tuple(reversed(range(n))), tuple(range(n, n + n))]
        faces += [(j, (j + 1) % n, (j + 1) % n + n, j + n) for j in range(n)]
        self.add(pts, faces, m)

    def pad(self, x, y, z, w, d, h, r, m, rot=None):
        c = Vector((x, y, z))
        R = Euler(rot).to_matrix() if rot else None
        curve = []
        for j, (a, b) in enumerate([(1, 1), (-1, 1), (-1, -1), (1, -1)]):
            for k in range(5):
                t = j * pi / 2 + k * pi / 8
                curve.append((a * (w * 0.5 - r) + r * cos(t), b * (d * 0.5 - r) + r * sin(t)))
        n = len(curve)
        points = []
        for zz in [-h * 0.5, h * 0.5]:
            for xx, yy in curve:
                p = Vector((xx, yy, zz))
                points.append(c + (R @ p if R else p))
        self.add(
            points,
            [tuple(reversed(range(n))), tuple(range(n, n + n))]
            + [(i, (i + 1) % n, (i + 1) % n + n, i + n) for i in range(n)],
            m,
        )

    def finish(self):
        name = self.label
        data = bpy.data.meshes.new(name)
        data.from_pydata(self.vertices, [], self.faces)
        for key in self.slots:
            data.materials.append(M[key])
        data.polygons.foreach_set("material_index", self.indices)
        data.update()
        obj = bpy.data.objects.new(name, data)
        COL.objects.link(obj)
        if self.bevel:
            b = obj.modifiers.new("倒角", "BEVEL")
            b.width = self.bevel
            b.segments = 2
            b.use_clamp_overlap = True
            b.harden_normals = True
            b.angle_limit = 0.66
        return obj


def font():
    paths = [
        os.environ.get("SCAU_CJK_FONT", ""),
        "C:/Windows/Fonts/Noto Sans SC Bold (TrueType).otf",
        "C:/Windows/Fonts/Dengb.ttf",
        "C:/Windows/Fonts/msyhbd.ttc",
        "/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc",
        "/System/Library/Fonts/PingFang.ttc",
    ]
    for name in paths:
        if name and Path(name).is_file():
            return bpy.data.fonts.load(name, check_existing=True)
    print("SCAU_CJK_FONT is missing. Set SCAU_CJK_FONT to a Chinese typeface.")
    return bpy.data.fonts[0]


def word(text, x, y, z, w, h, m, depth=0.006, rot=0):
    """Outline the text into its own mesh. No installed font needed to open it."""
    t = bpy.data.curves.new("guide-type", "FONT")
    t.body = text
    t.font = FACE
    t.align_x = "CENTER"
    t.align_y = "CENTER"
    t.resolution_u = 4
    t.extrude = 0.012
    q = bpy.data.objects.new("门诊文字", t)
    COL.objects.link(q)
    dg = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(q.evaluated_get(dg), depsgraph=dg)
    bpy.data.objects.remove(q, do_unlink=True)
    bpy.data.curves.remove(t)
    if not me.vertices:
        bpy.data.meshes.remove(me)
        return
    bounds = [(min(v.co[i] for v in me.vertices), max(v.co[i] for v in me.vertices)) for i in range(3)]
    for v in me.vertices:
        for i, dim in enumerate([w, h, depth]):
            a, b = bounds[i]
            v.co[i] = (v.co[i] - (a + b) * 0.5) * dim / max(1e-7, b - a)
    me.update()
    me.materials.append(M[m])
    me.name = "铭字 / " + text
    o = bpy.data.objects.new(me.name, me)
    COL.objects.link(o)
    o.location = (x, y, z)
    o.rotation_euler = (pi / 2 + rot, 0, 0)
    return o


def lamp(name, xyz, watts, size, span=None, color=(1, 0.935, 0.845), aim=None):
    d = bpy.data.lights.new("导医厅 / " + name, "AREA")
    d.energy = watts
    d.color = color
    d.size = size
    d.shape = "RECTANGLE"
    d.size_y = span or size
    o = bpy.data.objects.new(d.name, d)
    COL.objects.link(o)
    o.location = xyz
    if aim:
        o.rotation_euler = (Vector(aim) - Vector(xyz)).to_track_quat("-Z", "Y").to_euler()
    return o


def room():
    p = Part("米黄石材 / 砖缝与深色嵌带", 0.0007)
    B = p.box
    B(0, 6, -0.035, 12.998, 11.997, 0.048, "edge")
    for j in range(12):
        for i in range(13):
            B(i - 6, j + 0.5, -0.006, 0.9987, 0.9987, 0.012, "bone")
    for y in (8.31, 8.753):
        B(-0.37, y, 0.001, 9.8, 0.128, 0.002, "band")
    for x in (-5.202, 4.462):
        B(x, 9.56, 0.001, 0.128, 1.93, 0.002, "band")
    p.finish()
    p = Part("浅色墙裙与暗缝", 0.0018)
    B = p.box
    B(0, 11.979, 1.8, 12.99, 0.039, 3.6, "edge")
    for i in range(13):
        B(i - 6, 11.92, 1.856, 0.994, 0.08, 3.483, "shell")
    B(0, 11.903, 0.064, 12.991, 0.068, 0.128, "band")
    for sign in (-1, 1):
        B(sign * 6.48, 6, 1.8, 0.04, 11.999, 3.60, "edge")
        for i in range(12):
            B(sign * 6.433, i + 0.5, 1.852, 0.064, 0.994, 3.49, "shell")
        B(sign * 6.418, 6, 0.063, 0.078, 11.994, 0.126, "band")
        B(sign * 6.392, 6, 0.134, 0.036, 11.996, 0.017, "metal")
        B(sign * 6.383, 6, 0.905, 0.042, 11.95, 0.177, "sand")
        B(sign * 6.361, 6, 0.998, 0.032, 11.95, 0.027, "oak")
    p.finish()
    for j, x in enumerate((1.16, 5.225)):
        p = Part("木门与通视窗 %d" % (j + 1), 0.0025)
        B = p.box
        B(x, 11.819, 1.427, 1.347, 0.119, 2.851, "oak")
        B(x, 11.751, 1.137, 1.153, 0.022, 2.272, "edge")
        B(x, 11.73, 1.132, 1.12, 0.044, 2.237, "oak")
        B(x, 11.712, 0.143, 1.119, 0.018, 0.228, "alu")
        for a in [-1, 1]:
            B(x + a * 0.625, 11.708, 1.15, 0.092, 0.097, 2.30, "oak")
        B(x, 11.698, 2.335, 1.34, 0.096, 0.088, "oak")
        B(x + 0.247, 11.69, 1.59, 0.207, 0.045, 0.83, "alu")
        B(x + 0.247, 11.66, 1.59, 0.164, 0.024, 0.793, "frost")
        for k in (0, 0.04, 0.08):
            B(x + 0.247, 11.647, 1.27 + k, 0.164, 0.003, 0.013, "pale")
        B(x + 0.397, 11.688, 0.938, 0.07, 0.056, 0.182, "metal")
        p.bar((x + 0.397, 11.676, 0.96), (x + 0.397, 11.591, 0.96), 0.016, "metal")
        p.bar((x + 0.397, 11.591, 0.96), (x + 0.214, 11.591, 0.96), 0.014, "metal")
        B(x - 0.846, 11.8, 1.684, 0.284, 0.138, 0.21, "oak")
        B(x - 0.846, 11.719, 1.684, 0.25, 0.049, 0.161, "teal")
        p.finish()
        word("0" + str(j + 1), x - 0.846, 11.69, 1.684, 0.083, 0.073, "white", 0.004)
    p = Part("黑框内窗和玻璃", 0.003)
    B = p.box
    B(-1.025, 11.769, 1.48, 1.242, 0.198, 1.39, "dark")
    for k in range(2):
        x = -1.327 + k * 0.606
        B(x, 11.66, 1.496, 0.596, 0.065, 1.280, "alu")
        B(x, 11.611, 1.496, 0.555, 0.042, 1.246, "frost")
        B(x, 11.589, 1.994, 0.465, 0.004, 0.026, "white")
        B(x - 0.229, 11.582, 1.408, 0.018, 0.024, 0.193, "dark")
    p.finish()
    p = Part("嵌墙储物柜与把手", 0.002)
    B = p.box
    B(-3.516, 11.557, 0.401, 5.28, 0.573, 0.803, "edge")
    B(-3.516, 11.526, 0.839, 5.32, 0.643, 0.081, "warm")
    B(-3.516, 11.814, 0.923, 5.31, 0.057, 0.151, "warm")
    for i in range(11):
        x = -5.916 + i * 0.48
        B(x, 11.253, 0.104, 0.476, 0.045, 0.161, "sand")
        for k in range(3):
            z = 0.278 + k * 0.208
            B(x, 11.227, z, 0.473, 0.065, 0.201, "shell")
            B(x, 11.19, z + 0.053, 0.167, 0.037, 0.018, "metal")
            p.bar((x + 0.163, 11.174, z + 0.046), (x + 0.163, 11.201, z + 0.046), 0.02, "dark", 12)
            p.bar((x + 0.163, 11.167, z + 0.046), (x + 0.163, 11.177, z + 0.046), 0.015, "metal", 12)
        if i < 7:
            B(x, 11.706, 1.773, 0.477, 0.339, 0.684, "teal")
            B(x, 11.513, 1.777, 0.473, 0.041, 0.676, "teal")
            B(x, 11.46, 1.528, 0.181, 0.023, 0.014, "metal")
            for s in [-1, 1]:
                B(x + s * 0.083, 11.48, 1.53, 0.014, 0.03, 0.014, "metal")
    p.finish()
    p = Part("护士站 / 壁钟", 0.0004)
    x, y, z = -2.437, 11.784, 2.245
    p.bar((x, y, z), (x, y + 0.092, z), 0.191, "char", 64)
    p.bar((x, y - 0.009, z), (x, y + 0.003, z), 0.179, "white", 64)
    for i in range(60):
        t = i * tau / 60
        p.bar(
            (x + 0.163 * sin(t), y - 0.012, z + 0.163 * cos(t)),
            (
                x + (0.139 if i % 5 == 0 else 0.155) * sin(t),
                y - 0.012,
                z + (0.139 if i % 5 == 0 else 0.155) * cos(t),
            ),
            0.0035 if i % 5 == 0 else 0.0013,
            "dark",
            6,
        )
    for i, (v, r, l) in enumerate(
        [(10.13 / 12, 0.0064, 0.094), (8 / 60, 0.0045, 0.136), (34 / 60, 0.0018, 0.148)]
    ):
        dy = y - 0.014 - i * 0.006
        p.bar((x, dy, z), (x + l * sin(v * tau), dy, z + l * cos(v * tau)), r, "dark" if i != 2 else "red")
    p.bar((x, y - 0.042, z), (x, y - 0.017, z), 0.011, "dark", 12)
    p.finish()


def ceiling(lighting):
    p = Part("轻钢龙骨 / 候诊区顶棚", 0.0008)
    B = p.box
    B(0, 6, 3.634, 13, 12, 0.068, "edge")
    for i in range(13):
        for j in range(8):
            B(i - 6, 0.467 + j * 0.937, 3.571, 0.998, 0.935, 0.055, "pale")
    for x in (-4.81, -1.60, 1.6, 4.81):
        for y in (1.5, 4.28, 6.69):
            B(x, y, 3.521, 0.961, 0.341, 0.066, "alu")
            B(x, y, 3.492, 0.927, 0.317, 0.033, "light")
    B(0, 8.191, 3.543, 12.938, 1.494, 0.083, "char")
    for i in range(75):
        B((i - 37) * 0.172, 8.168, 3.373, 0.069, 1.412, 0.252, "dark")
    for x in (-4.68, -1.57, 1.57, 4.68):
        B(x, 8.123, 3.241, 1.23, 0.257, 0.024, "light")
    p.finish()
    p = Part("灯箱 / 护士站木楣", 0.0011)
    B = p.box
    B(0, 9.28, 3.304, 12.866, 0.772, 0.529, "pale")
    B(0, 9.213, 2.903, 12.842, 0.744, 0.304, "oak")
    B(0, 9.207, 2.719, 12.815, 0.734, 0.065, "led")
    B(0, 9.071, 2.686, 12.816, 0.017, 0.009, "metal")
    for j in range(15):
        B((j - 7) * 0.845, 8.84, 2.901, 0.002, 0.003, 0.298, "edge")
    B(3.691, 10.64, 2.693, 4.618, 0.582, 0.278, "oak")
    B(3.691, 10.64, 2.544, 4.57, 0.577, 0.026, "led")
    p.finish()
    word("护士站", -1.065, 8.823, 2.91, 0.578, 0.189, "green", 0.022)
    word("NURSE STATION", -0.142, 8.821, 2.899, 1.126, 0.128, "green", 0.021)
    p = Part("护士站 / 导医图标", 0.0003)
    x0 = -1.52

    def line(a, b, t=0.006):
        p.bar((x0 + a[0], 8.819, 2.904 + a[1]), (x0 + b[0], 8.819, 2.904 + b[1]), t, "green", 8)

    for loop in [
        [(-0.098, -0.098), (-0.098, 0.098), (0.098, 0.098), (0.098, -0.098), (-0.098, -0.098)],
        [
            (-0.059, -0.067),
            (-0.055, -0.039),
            (-0.021, -0.018),
            (0, -0.04),
            (0.021, -0.018),
            (0.055, -0.039),
            (0.059, -0.067),
            (-0.059, -0.067),
        ],
        [(-0.028, 0.031), (-0.043, 0.066), (0.043, 0.066), (0.028, 0.031), (-0.028, 0.031)],
    ]:
        for a, b in zip(loop, loop[1:]):
            line(a, b)
    for j in range(12):
        a = j * tau / 12
        b = (j + 1) * tau / 12
        line((0.027 * cos(a), 0.009 + 0.027 * sin(a)), (0.027 * cos(b), 0.009 + 0.027 * sin(b)), 0.0045)
    p.finish()
    p = Part("方格吊顶、风口和嵌灯", 0.0007)
    B = p.box
    B(0, 10.77, 2.937, 12.918, 2.44, 0.083, "edge")
    for i in range(133):
        B((i - 66) * 0.097, 10.776, 2.873, 0.013, 2.396, 0.051, "pale")
    for i in range(25):
        B(0, 9.602 + i * 0.097, 2.868, 12.887, 0.012, 0.053, "pale")
    for i in range(-3, 4):
        x = i * 1.668
        B(x, 10.616, 2.836, 0.848, 0.85, 0.061, "pale")
        if i % 2:
            B(x, 10.616, 2.803, 0.631, 0.631, 0.033, "light")
        else:
            for j in range(7):
                a = 0.737 - j * 0.058
                B(x, 10.616, 2.803 - j * 0.005, a, a, 0.014, "grey" if j % 2 == 0 else "white")
            B(x, 10.616, 2.766, 0.362, 0.362, 0.031, "pale")
    p.finish()
    if lighting:
        for x in (-4.4, 0, 4.4):
            lamp("候诊区", (x, 4.02, 3.429), 98, 3.15, 5.0)
            lamp("护士站", (x, 10.519, 2.731), 46, 1.44, 0.97)
            lamp("照明槽", (x, 9.12, 2.651), 21, 4.0, 0.48, (1, 0.874, 0.746))
            lamp("格栅灯", (x, 8, 3.193), 47, 2.46, 0.62)


def furnishings():
    p = Part("人造石高低导医台", 0.0045)
    B = p.box
    # The desk is open on the staff side, with a stepped visitor surface.
    B(-0.52, 9.085, 0.057, 9.11, 0.156, 0.110, "band")
    B(-0.52, 9.11, 0.42, 9.13, 0.193, 0.674, "sand")
    B(-0.52, 9.363, 0.77, 9.15, 0.823, 0.049, "warm")
    B(-3.692, 8.962, 0.36, 2.83, 0.082, 0.72, "shell")
    B(-3.70, 9.337, 0.769, 2.844, 0.922, 0.071, "warm")
    B(0.842, 8.987, 0.168, 6.308, 0.112, 0.117, "shell")
    B(0.842, 8.968, 0.227, 6.304, 0.123, 0.021, "metal")
    B(0.842, 8.955, 0.716, 6.32, 0.175, 0.958, "warm")
    B(0.842, 8.993, 1.191, 6.324, 0.264, 0.035, "pale")
    for x in (-5.04, -3.9, -2.279, -0.48, 1.48, 3.938):
        B(x, 9.432, 0.374, 0.055, 0.659, 0.735, "sand")
    for x in (-2.278, 3.932):
        B(x, 9.02, 0.979, 0.073, 0.337, 0.425, "warm")
    for x in (-3.23, -3.55):
        B(x, 9.082, 0.806, 0.253, 0.293, 0.002, "white", (0, 0, 0.07))
    B(-3.31, 9.071, 0.81, 0.186, 0.014, 0.014, "ink", (0, 0, -0.43))
    B(-0.093, 8.995, 1.293, 0.364, 0.013, 0.166, "red", (-0.163, 0, 0))
    B(-0.093, 9.051, 1.292, 0.364, 0.011, 0.17, "red", (0.42, 0, 0))
    p.finish()
    word("导 医 台", 1.06, 8.849, 0.752, 1.209, 0.346, "green", 0.031)
    word("温 馨 提 示", -0.093, 8.977, 1.312, 0.267, 0.055, "gold", 0.0016, -0.163)
    word("请有序排队", -0.093, 8.969, 1.253, 0.189, 0.032, "gold", 0.0016, -0.163)
    for idx, x in enumerate((-1.48, -0.107, 1.931)):
        p = Part("接诊终端 %d" % (idx + 1), 0.002)
        B = p.box
        B(x, 9.279, 1.114, 0.55, 0.047, 0.336, "dark")
        B(x, 9.249, 1.112, 0.324, 0.038, 0.178, "black")
        B(x, 9.305, 1.115, 0.506, 0.012, 0.303, "bg")
        B(x, 9.237, 0.993, 0.061, 0.041, 0.394, "black")
        B(x, 9.283, 0.802, 0.327, 0.246, 0.018, "dark")
        B(x, 9.606, 0.812, 0.439, 0.142, 0.023, "char")
        for j in range(5):
            for i in range(17):
                B(x + 0.024 * (i - 8), 9.60 + 0.025 * (j - 2), 0.827, 0.021, 0.023, 0.009, "dark")
        p.pad(x - 0.333, 9.575, 0.812, 0.059, 0.098, 0.033, 0.024, "black")
        p.finish()
    for idx, x in enumerate((-3.244, -1.48, -0.10, 1.93)):
        p = Part("值班椅 %d" % (idx + 1), 0.004)
        y = 10.132
        p.bar((x, y, 0.081), (x, y, 0.441), 0.032, "alu")
        p.bar((x, y, 0.187), (x, y, 0.384), 0.047, "dark")
        for j in range(5):
            t = j * tau / 5
            a, b = x + 0.274 * cos(t), y + 0.274 * sin(t)
            p.bar((x, y, 0.112), (a, b, 0.076), 0.016, "dark")
            p.bar((a, b, 0.032), (a, b, 0.071), 0.028, "char")
        p.pad(x, y, 0.459, 0.498, 0.471, 0.092, 0.065, "mesh")
        p.pad(x, y + 0.223, 0.831, 0.486, 0.548, 0.036, 0.072, "black", (1.437, 0, 0))
        p.pad(x, y + 0.201, 0.837, 0.443, 0.488, 0.024, 0.064, "mesh", (1.437, 0, 0))
        for sign in (-1, 1):
            a = x + sign * 0.257
            p.bar((a, y, 0.434), (a, y, 0.678), 0.021, "alu")
            p.bar((a, y - 0.159, 0.678), (a, y + 0.135, 0.678), 0.025, "dark")
            p.bar((x + sign * 0.184, y + 0.181, 0.448), (x + sign * 0.184, y + 0.202, 0.704), 0.018, "dark")
        p.finish()


def terminal():
    x, y = 4.233, 8.722
    p = Part("自助取号机", 0.002)
    B = p.box
    p.pad(x, y, 0.037, 0.492, 0.516, 0.058, 0.042, "metal")
    B(x, y, 0.542, 0.283, 0.299, 0.991, "white")
    B(x, y - 0.018, 1.081, 0.306, 0.376, 0.158, "white")
    B(x, y - 0.215, 1.101, 0.216, 0.012, 0.032, "char")
    B(x, y - 0.197, 0.989, 0.212, 0.108, 0.011, "alu")
    B(x, y, 0.396, 0.242, 0.309, 0.538, "pale")
    B(x, y - 0.161, 0.559, 0.038, 0.021, 0.032, "metal")
    p.bar((x, y - 0.178, 0.559), (x, y - 0.167, 0.559), 0.007, "black")
    for i in range(8):
        B(x, y - 0.158, 0.287 + i * 0.012, 0.15, 0.004, 0.004, "grey")
    B(x, y + 0.12, 1.42, 0.244, 0.11, 0.588, "white")
    B(x, y + 0.019, 1.443, 0.359, 0.089, 0.665, "white", (-0.312, 0, 0))
    B(x, y - 0.029, 1.446, 0.313, 0.029, 0.546, "black", (-0.312, 0, 0))
    B(x, y - 0.045, 1.453, 0.273, 0.016, 0.448, "lcd", (-0.312, 0, 0))
    for j in range(4):
        B(x, y - 0.059 + (j - 1.5) * 0.025, 1.43 + (j - 1.5) * 0.077, 0.221, 0.01, 0.048, "bg", (-0.312, 0, 0))
    p.finish()
    p = Part("电子叫号屏 / 安装杆", 0.001)
    x, y = 4.225, 8.504
    B = p.box
    p.bar((x, y + 0.079, 2.488), (x, y + 0.079, 3.313), 0.024, "metal")
    B(x, y + 0.079, 3.226, 0.172, 0.14, 0.033, "alu")
    B(x, y, 2.43, 0.781, 0.077, 0.951, "char")
    B(x, y - 0.041, 2.43, 0.738, 0.014, 0.902, "lcd")
    B(x, y - 0.055, 2.796, 0.74, 0.007, 0.147, "bg")
    for i in range(7):
        B(x, y - 0.055, 2.679 - i * 0.10, 0.677, 0.006, 0.0038, "white")
        for j in range(3):
            if j == 1:
                B(x, y - 0.057, 2.634 - i * 0.10, 0.13 - (i % 3) * 0.023, 0.006, 0.013, "ink")
                continue
            # Synthetic queue entries. Keep names and patient information off the display.
            bars = ["abcdef", "bc", "abdeg", "abcdg", "bcfg", "acdfg", "acdefg", "abc", "abcdefg", "abcdfg"]
            for n, numeral in enumerate(((i + 1) // 4, i + 1 if j == 0 else (i + 2) % 6)):
                xx = x - 0.236 + j * 0.238 + (n - 0.5) * 0.037
                zz = 2.634 - i * 0.10
                for k, (a, b) in enumerate(
                    [(0, 1), (1, 0.5), (1, -0.5), (0, -1), (-1, -0.5), (-1, 0.5), (0, 0)]
                ):
                    if "abcdefg"[k] in bars[numeral]:
                        B(
                            xx + a * 0.012,
                            y - 0.057,
                            zz + b * 0.022,
                            0.024 if not a else 0.004,
                            0.004,
                            0.022 if a else 0.004,
                            "ink",
                        )
    p.bar((x + 0.438, y - 0.007, 2.878), (x + 0.438, y - 0.137, 2.858), 0.051, "pale", 20)
    p.bar((x + 0.438, y - 0.133, 2.861), (x + 0.438, y - 0.154, 2.858), 0.037, "black", 20)
    B(x + 0.394, y + 0.005, 2.887, 0.108, 0.039, 0.029, "metal")
    # Angle display toward the centre aisle.
    c = Vector((x, y, 2.43))
    r = Euler((0.097, 0, -0.185)).to_matrix()
    p.vertices = [c + r @ (v - c) for v in p.vertices]
    p.finish()
    o = word("门诊服务", x, y - 0.066, 2.789, 0.386, 0.075, "white", 0.004)
    if o:
        o.location = c + r @ (o.location - c)
        o.rotation_euler = (pi / 2 + 0.097, 0, -0.185)


def seating():
    p = Part("导医台访客椅", 0.004)
    x, y = -3.02, 8.265
    for sign in (-1, 1):
        a = x + sign * 0.201
        for dy in [-1, 1]:
            p.bar((a, y + dy * 0.241, 0.026), (a, y + dy * 0.099, 0.405), 0.017, "alu", 12)
            p.bar((a, y + dy * 0.241, 0.005), (a, y + dy * 0.241, 0.027), 0.021, "dark", 12)
        p.bar((a, y - 0.11, 0.413), (a, y + 0.11, 0.413), 0.017, "alu")
        p.bar((a, y - 0.131, 0.408), (a, y - 0.212, 0.671), 0.015, "alu")
    p.bar((x - 0.205, y - 0.141, 0.384), (x + 0.205, y - 0.141, 0.384), 0.012, "alu")
    p.pad(x, y, 0.438, 0.457, 0.407, 0.062, 0.072, "blue")
    p.pad(x, y - 0.207, 0.701, 0.481, 0.256, 0.037, 0.046, "grey", (1.439, 0, 0))
    p.pad(x, y - 0.187, 0.705, 0.471, 0.241, 0.041, 0.041, "blue", (1.439, 0, 0))
    p.finish()
    for s in (-1, 1):
        for j in range(2):
            p = Part("联排候诊椅 %d" % (2 * (s > 0) + j + 1), 0.003)
            x, y = s * 3.428, 2.332 + j * 1.633
            p.bar((x - 1.244, y, 0.335), (x + 1.244, y, 0.335), 0.051, "metal", 12)
            for sign in [-1, 1]:
                a = x + sign * 0.926
                p.bar((a, y, 0.079), (a, y, 0.36), 0.041, "metal")
                p.bar((a, y - 0.26, 0.046), (a, y + 0.26, 0.046), 0.039, "alu", 10)
                for dx in (-1, 1):
                    p.bar((a, y + 0.221 * dx, 0.002), (a, y + 0.221 * dx, 0.027), 0.038, "char")
            for i in range(4):
                a = x + (i - 1.5) * 0.607
                p.pad(a, y, 0.396, 0.539, 0.469, 0.045, 0.061, "alu")
                p.pad(a, y, 0.429, 0.519, 0.439, 0.049, 0.059, "blue")
                p.pad(a, y - 0.235, 0.69, 0.537, 0.447, 0.056, 0.062, "grey", (1.38, 0, 0))
                p.pad(a, y - 0.211, 0.691, 0.519, 0.423, 0.038, 0.051, "blue", (1.38, 0, 0))
                for sign in (-1, 1):
                    p.bar(
                        (a + sign * 0.175, y - 0.134, 0.367),
                        (a + sign * 0.175, y - 0.253, 0.708),
                        0.012,
                        "metal",
                    )
            for i in (-2, 0, 2):
                a = x + i * 0.607
                p.bar((a, y, 0.369), (a, y - 0.02, 0.61), 0.018, "alu")
                p.bar((a, y - 0.137, 0.601), (a, y + 0.191, 0.601), 0.025, "dark", 12)
            p.finish()


def plants():
    r = random.Random(722)
    for i, (x, y, z, s) in enumerate(
        [(3.626, 8.995, 1.21, 0.176), (-5.64, 1.196, 0, 0.639), (5.64, 1.196, 0, 0.639)]
    ):
        p = Part("绿萝盆栽 %d" % (i + 1), 0)
        p.bar((x, y, z), (x, y, z + s * 0.72), s * 0.312, "oak" if not i else "pale", 24, s * 0.453)
        p.bar((x, y, z + s * 0.708), (x, y, z + s * 0.763), s * 0.47, "alu", 24)
        p.bar((x, y, z + s * 0.741), (x, y, z + s * 0.771), s * 0.426, "edge", 24)
        for j in range(35):
            t = r.uniform(0, tau)
            d = r.uniform(0.19, 1.13)
            off = Vector((cos(t), sin(t), 0))
            side = Vector((-sin(t), cos(t), 0))
            H = Vector((0, 0, 1))
            base = Vector((x, y, z)) + off * (s * 0.13) + H * (s * 0.747)
            tip = base + H * (s * r.uniform(0.81, 1.32) * (1.322 - 0.62 * d)) + off * (d * s)
            b = base.lerp(tip, 0.43) + H * (0.182 * s)
            p.bar(base, b, 0.012 * s, "stem", 5)
            c = b.lerp(tip, 0.5) + H * (0.111 * s)
            a = c - side * 0.152 * s - H * 0.06 * s
            e = c + side * 0.152 * s - H * 0.06 * s
            p.add(
                [b, a, c, e, tip],
                [(0, 1, 2), (2, 1, 4), (0, 2, 3), (3, 2, 4)],
                r.choice(["fern", "leaf", "leaf", "stem"]),
            )
        p.finish()


def build(lighting=True):
    """Build at the origin, x=±6.5, y=0..12. Front (−Y) is left open."""
    global COL, FACE
    COL = bpy.data.collections.new("首层 · 护士站与候诊")
    bpy.context.scene.collection.children.link(COL)
    COL["参考"] = CREDIT
    COL["范围"] = "按照片重建护士站与设备，座椅区、平面、位置和尺寸为推定。"
    FACE = font()
    palette()
    room()
    ceiling(lighting)
    furnishings()
    terminal()
    seating()
    plants()
    return COL

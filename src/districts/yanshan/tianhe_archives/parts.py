# SPDX-License-Identifier: GPL-3.0-only
import os
from math import cos, pi, sin, tau
from pathlib import Path

import bpy
from mathutils import Euler, Vector


COL = FACE = None


def rgb(value):
    def f(v):
        v /= 255.0
        return v / 12.92 if v < 0.04045 else ((v + 0.055) / 1.055) ** 2.4

    return tuple(f((value >> n) & 255) for n in (16, 8, 0)) + (1,)


def material(label, color, rough=0.42, metal=0.0, emit=0.0, noise=None):
    m = bpy.data.materials.new("天河档案 · " + label)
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
    q = bpy.data.objects.new("天河档案文字", t)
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
    d = bpy.data.lights.new("天河档案 / " + name, "AREA")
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

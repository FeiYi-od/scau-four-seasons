# SPDX-License-Identifier: GPL-3.0-only
"""启林 37 · M3 桌面电子设备与线缆精细建模模块。

在只读基线 Wushan-Zhanguan-Sofa.blend 上原位精修 35 个独占电子与线缆部件：
- 两台喷砂铝合金轻薄笔记本（78 颗圆角塑料键帽、内嵌字符遮罩、下沉式玻璃触控板、阻尼转轴和侧接口）
- 4 只人体工学流线鼠标与 3.5 mm 包边鼠标垫
- 国标新五孔插线板（含船型总控开关与微光点）、GaN 快充头、旗舰手机与拉丝铝嵌入式理线口
- 7 条平滑贴桌/立柱样条线缆（含两端模压接头、SR 防折弯网尾护套及壁挂卡扣）
- 4 个验收特写机位（第 58–61 帧）
"""

import argparse
from math import cos, pi, radians, sin, tau
from pathlib import Path
import sys

import blf
import bpy
import imbuf
from mathutils import Euler, Matrix, Vector
from mathutils.geometry import delaunay_2d_cdt
import numpy as np

PATH_KEY = "部件路径"
MAT_PREFIX = "电子 · "

# 桌面高程常量（米）
Z_ISLAND = 0.750
Z_BLUE_MAT = 0.755
Z_REPAIR = 0.760
Z_MOUSEPAD_TOP = 0.7635
Z_RECEPT_PAPER = 0.8785

# 78 键紧凑布局。负宽度表示上下两个半高键共用一列。
_KEY_ROWS = [
    # 第 0 行：功能键区（14 键，高度较窄）
    (10.2, [1.15, 0.98, 0.98, 0.98, 0.98, 0.98, 0.98, 0.98, 0.98, 0.98, 0.98, 0.98, 0.98, 1.15]),
    # 第 1 行：数字键区（14 键）
    (15.2, [1.0, 1.0, 1.0, 1.0, 1.0, 1.0, 1.0, 1.0, 1.0, 1.0, 1.0, 1.0, 1.0, 1.6]),
    # 第 2 行：QWERTY 区（14 键）
    (15.2, [1.45, 1.0, 1.0, 1.0, 1.0, 1.0, 1.0, 1.0, 1.0, 1.0, 1.0, 1.0, 1.0, 1.15]),
    # 第 3 行：ASDF 区（13 键）
    (15.2, [1.75, 1.0, 1.0, 1.0, 1.0, 1.0, 1.0, 1.0, 1.0, 1.0, 1.0, 1.0, 1.85]),
    # 第 4 行：ZXCV 区（12 键）
    (15.2, [2.25, 1.0, 1.0, 1.0, 1.0, 1.0, 1.0, 1.0, 1.0, 1.0, 1.0, 2.35]),
    # 第 5 行：底行含空格与半高方向键（11 键，其中倒 T 上下键拆为双半高）
    (15.8, [1.05, 1.05, 1.05, 1.25, 5.20, 1.25, 1.05, 0.90, -0.90, 0.90]),
]

_LEGENDS = (
    "Esc F1 F2 F3 F4 F5 F6 F7 F8 F9 F10 F11 F12 ⏻".split(),
    [*"`1234567890-=", "Delete"],
    ["Tab", *"QWERTYUIOP[]\\"],
    ["Caps", *"ASDFGHJKL;'", "Enter"],
    ["Shift", *"ZXCVBNM,./", "Shift"],
    ["Fn", "Ctrl", "Alt", "Meta", "", "Alt", "Ctrl", "←", "↑", "↓", "→"],
)


# ---------------------------------------------------------------------------
# 材质构建工具（统一以 "电子 · " 为前缀，不修改任何既有 "启林 37 · *" 节点组）
# ---------------------------------------------------------------------------


def _set_input(bsdf, name, value):
    if name in bsdf.inputs:
        bsdf.inputs[name].default_value = value


def _make_material(
    label,
    color,
    roughness=0.35,
    metallic=0.0,
    coat=0.0,
    coat_rough=0.08,
    ior=1.48,
    emission=None,
    emission_strength=0.0,
    noise_scale=0.0,
    noise_amp=0.0,
    anisotropic=0.0,
    brushed_axis=None,
    grain_depth=0.0,
    grain_contrast=0.0,
):
    name = MAT_PREFIX + label
    mat = bpy.data.materials.get(name)
    if mat is None:
        mat = bpy.data.materials.new(name)
    if not mat.node_tree:
        mat.use_nodes = True
    mat.diffuse_color = (*color, 1.0)
    mat.metallic = metallic
    mat.roughness = roughness
    tree = mat.node_tree
    tree.nodes.clear()

    out = tree.nodes.new("ShaderNodeOutputMaterial")
    out.location = (420, 0)
    bsdf = tree.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.location = (120, 0)
    tree.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])

    _set_input(bsdf, "Base Color", (*color, 1.0))
    _set_input(bsdf, "Metallic", metallic)
    _set_input(bsdf, "Roughness", roughness)
    _set_input(bsdf, "IOR", ior)
    _set_input(bsdf, "Coat Weight", coat)
    _set_input(bsdf, "Coat Roughness", coat_rough)
    if anisotropic > 0.0:
        _set_input(bsdf, "Anisotropic", anisotropic)
    if emission is not None and emission_strength > 0.0:
        _set_input(bsdf, "Emission Color", (*emission, 1.0))
        _set_input(bsdf, "Emission Strength", emission_strength)

    if noise_scale > 0.0 and noise_amp > 0.0:
        tc = tree.nodes.new("ShaderNodeTexCoord")
        tc.location = (-720, -120)
        vec_out = tc.outputs["Object"]
        if brushed_axis is not None:
            vm = tree.nodes.new("ShaderNodeVectorMath")
            vm.operation = "MULTIPLY"
            vm.location = (-520, -120)
            vm.inputs[1].default_value = brushed_axis
            tree.links.new(vec_out, vm.inputs[0])
            vec_out = vm.outputs["Vector"]
        noise = tree.nodes.new("ShaderNodeTexNoise")
        noise.location = (-320, -120)
        noise.inputs["Scale"].default_value = noise_scale
        noise.inputs["Detail"].default_value = 4.0
        noise.inputs["Roughness"].default_value = 0.55
        tree.links.new(vec_out, noise.inputs["Vector"])

        mr = tree.nodes.new("ShaderNodeMapRange")
        mr.location = (-100, -120)
        mr.inputs["From Min"].default_value = 0.25
        mr.inputs["From Max"].default_value = 0.75
        mr.inputs["To Min"].default_value = max(0.02, roughness - noise_amp)
        mr.inputs["To Max"].default_value = min(0.98, roughness + noise_amp)
        tree.links.new(noise.outputs["Fac"], mr.inputs["Value"])
        tree.links.new(mr.outputs["Result"], bsdf.inputs["Roughness"])

        if grain_depth:
            # 沿用米制物体坐标，细纹随部件一起移动。
            noise.inputs["Detail"].default_value = 1.5
            bump = tree.nodes.new("ShaderNodeBump")
            bump.location = (-100, -430)
            bump.inputs["Strength"].default_value = 0.35
            bump.inputs["Distance"].default_value = grain_depth
            tree.links.new(noise.outputs["Fac"], bump.inputs["Height"])
            tree.links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])

            if grain_contrast:
                # 金属的反射率也随砂粒轻微变化，近看经降噪仍能分辨纹理。
                tint = tree.nodes.new("ShaderNodeMixRGB")
                tint.location = (-100, 160)
                tint.inputs[1].default_value = tuple(c * (1 - grain_contrast) for c in color) + (1.0,)
                tint.inputs[2].default_value = tuple(c * (1 + grain_contrast) for c in color) + (1.0,)
                tree.links.new(noise.outputs["Fac"], tint.inputs[0])
                tree.links.new(tint.outputs[0], bsdf.inputs["Base Color"])

    return mat


def _clone_print_material(source_mat, new_label, coat=0.0, coat_rough=0.04, roughness=None, emission_strength=None):
    """克隆保留原 prints.png 与只读共享节点组的图面材质，命名为 '电子 · ...'。"""
    name = MAT_PREFIX + new_label
    existing = bpy.data.materials.get(name)
    if existing is not None:
        bpy.data.materials.remove(existing)
    mat = source_mat.copy()
    mat.name = name
    tree = mat.node_tree
    if tree:
        bsdf = next((n for n in tree.nodes if n.type == "BSDF_PRINCIPLED"), None)
        if bsdf is not None:
            if coat > 0.0:
                _set_input(bsdf, "Coat Weight", coat)
                _set_input(bsdf, "Coat Roughness", coat_rough)
            if roughness is not None and not bsdf.inputs["Roughness"].is_linked:
                _set_input(bsdf, "Roughness", roughness)
            if emission_strength is not None:
                _set_input(bsdf, "Emission Strength", emission_strength)
    return mat


def _laptop_alloy(label, color):
    return _make_material(
        label, color, roughness=0.412, metallic=0.92,
        noise_scale=2450.0, noise_amp=0.04, grain_depth=0.000024, grain_contrast=0.20,
    )


def _build_palette():
    return {
        "alu_silver": _laptop_alloy("阳极氧化银铝", (0.585, 0.615, 0.66)),
        "alu_space": _laptop_alloy("阳极氧化深灰铝", (0.275, 0.30, 0.34)),
        "alu_cut": _make_material("铝壳切削亮边", (0.73, 0.76, 0.80), roughness=0.245, metallic=0.96),
        "lid_bezel": _make_material("屏幕深色边框", (0.018, 0.020, 0.024), roughness=0.14, coat=0.75, coat_rough=0.05),
        "keycap": _make_material(
            "哑黑键帽", (0.028, 0.031, 0.037), roughness=0.49, ior=1.50,
            noise_scale=1750.0, noise_amp=0.062, grain_depth=0.000040,
        ),
        "key_well": _make_material("键盘凹槽底板", (0.009, 0.010, 0.013), roughness=0.62),
        "trackpad": _make_material(
            "玻璃触控板", (0.455, 0.48, 0.52), roughness=0.32, coat=0.22, coat_rough=0.24
        ),
        "trackpad_dark": _make_material(
            "深灰玻璃触控板", (0.185, 0.205, 0.235), roughness=0.32, coat=0.22, coat_rough=0.24
        ),
        "hinge_metal": _make_material(
            "转轴拉丝金属", (0.12, 0.13, 0.15), roughness=0.30, metallic=0.82, brushed_axis=(12.0, 260.0, 260.0), noise_scale=1.0, noise_amp=0.04
        ),
        "port_metal": _make_material("接口金属护圈", (0.58, 0.60, 0.63), roughness=0.22, metallic=0.95),
        "port_cavity": _make_material("接口内腔", (0.010, 0.011, 0.014), roughness=0.72),
        "port_blue": _make_material("USB蓝色舌片", (0.04, 0.19, 0.55), roughness=0.36),
        "emblem": _make_material("抛光背标", (0.78, 0.80, 0.84), roughness=0.10, metallic=0.98),
        "rubber_foot": _make_material("橡胶防滑垫", (0.025, 0.026, 0.028), roughness=0.78),
        "cam_lens": _make_material("光学镜片", (0.012, 0.018, 0.032), roughness=0.03, coat=1.0, coat_rough=0.01, ior=1.55),
        "mouse_black": _make_material(
            "哑黑鼠标壳", (0.042, 0.045, 0.050), roughness=0.40, noise_scale=420.0, noise_amp=0.04
        ),
        "mouse_graphite": _make_material(
            "深灰鼠标壳", (0.115, 0.122, 0.132), roughness=0.38, noise_scale=420.0, noise_amp=0.04
        ),
        "mouse_silver": _make_material(
            "浅灰维修鼠标壳", (0.42, 0.44, 0.47), roughness=0.34, noise_scale=360.0, noise_amp=0.035
        ),
        "mouse_wheel": _make_material("滚轮防滑橡胶", (0.028, 0.030, 0.033), roughness=0.68),
        "ptfe": _make_material("特氟龙脚贴", (0.06, 0.065, 0.072), roughness=0.22),
        "pad_cloth": _make_material(
            "鼠标垫布面", (0.052, 0.056, 0.064), roughness=0.84, noise_scale=720.0, noise_amp=0.06
        ),
        "pad_edge": _make_material("鼠标垫包边", (0.038, 0.041, 0.046), roughness=0.78),
        "strip_white": _make_material(
            "插线板磨砂白壳", (0.86, 0.86, 0.84), roughness=0.34, coat=0.15, coat_rough=0.22, noise_scale=340.0, noise_amp=0.03
        ),
        "socket_shutter": _make_material("插孔安全门", (0.035, 0.037, 0.040), roughness=0.65),
        "socket_rim": _make_material("插孔面板白", (0.80, 0.80, 0.78), roughness=0.38),
        "switch_red": _make_material("总控红色翘板", (0.62, 0.06, 0.05), roughness=0.26, coat=0.35, coat_rough=0.10),
        "led_red": _make_material(
            "电源微光点", (0.95, 0.22, 0.08), roughness=0.12, emission=(1.0, 0.24, 0.08), emission_strength=3.2
        ),
        "gan_dark": _make_material(
            "炭黑GaN快充壳", (0.045, 0.048, 0.054), roughness=0.34, coat=0.18, coat_rough=0.16, noise_scale=460.0, noise_amp=0.035
        ),
        "gan_white": _make_material(
            "象牙白GaN快充壳", (0.88, 0.87, 0.84), roughness=0.26, coat=0.28, coat_rough=0.12
        ),
        "gan_grey": _make_material(
            "浅灰快充壳", (0.56, 0.58, 0.61), roughness=0.32, coat=0.20, coat_rough=0.15
        ),
        "prong_chrome": _make_material("插脚镀铬金属", (0.82, 0.83, 0.85), roughness=0.14, metallic=0.98),
        "phone_frame": _make_material("手机铝合金中框", (0.46, 0.49, 0.54), roughness=0.22, metallic=0.90),
        "phone_glass": _make_material("手机黑玻璃屏", (0.012, 0.014, 0.018), roughness=0.04, coat=1.0, coat_rough=0.02),
        "phone_back": _make_material("手机磨砂背玻", (0.14, 0.16, 0.20), roughness=0.28, coat=0.45, coat_rough=0.08),
        "grommet_alu": _make_material(
            "理线口拉丝铝", (0.58, 0.60, 0.63), roughness=0.30, metallic=0.86, brushed_axis=(16.0, 320.0, 20.0), noise_scale=1.0, noise_amp=0.045
        ),
        "grommet_brush": _make_material("理线口尼龙毛刷", (0.022, 0.024, 0.027), roughness=0.90),
        "cable_black": _make_material("黑胶线缆皮", (0.032, 0.034, 0.038), roughness=0.52, noise_scale=300.0, noise_amp=0.04),
        "cable_white": _make_material("灰白充电线皮", (0.80, 0.80, 0.79), roughness=0.46, noise_scale=300.0, noise_amp=0.035),
        "cable_ivory": _make_material("象牙白电源线", (0.88, 0.87, 0.83), roughness=0.44),
        "plug_boot": _make_material("模压接头护套", (0.062, 0.066, 0.074), roughness=0.42),
        "plug_boot_white": _make_material("白色模压接头", (0.84, 0.84, 0.82), roughness=0.36),
        "wall_clip": _make_material("壁挂走线卡扣", (0.85, 0.85, 0.83), roughness=0.38),
    }


# ---------------------------------------------------------------------------
# 通用网格累加器与几何原语（严格无零面积面、自动法向一致）
# ---------------------------------------------------------------------------


class MeshBuilder:
    """支持多材质槽、逐面平滑标志与可选 UV 写入的精简网格构建器。"""

    def __init__(self):
        self.verts = []
        self.faces = []
        self.mat_ids = []
        self.smooths = []
        self.slots = []
        self.face_uvs = {}

    def slot(self, mat):
        if mat not in self.slots:
            self.slots.append(mat)
        return self.slots.index(mat)

    def add_mesh(self, pts, faces, mat, smooth=True, uvs=None):
        base = len(self.verts)
        self.verts.extend((float(p[0]), float(p[1]), float(p[2])) for p in pts)
        self.add_faces((tuple(base + i for i in f) for f in faces), mat, smooth, uvs)

    def add_faces(self, faces, mat, smooth=False, uvs=None):
        """复用已有顶点索引，允许不同材质沿同一圈边相接。"""
        s = self.slot(mat)
        for fi, f in enumerate(faces):
            idx = len(self.faces)
            self.faces.append(f)
            self.mat_ids.append(s)
            self.smooths.append(smooth)
            if uvs is not None and fi < len(uvs):
                self.face_uvs[idx] = uvs[fi]

    def add_box(self, center, size, mat, rot=None, smooth=False):
        cx, cy, cz = center
        hx, hy, hz = size[0] * 0.5, size[1] * 0.5, size[2] * 0.5
        local = [
            (-hx, -hy, -hz), (hx, -hy, -hz), (hx, hy, -hz), (-hx, hy, -hz),
            (-hx, -hy, hz), (hx, -hy, hz), (hx, hy, hz), (-hx, hy, hz),
        ]
        if rot is not None:
            pts = [tuple(Vector(center) + rot @ Vector(p)) for p in local]
        else:
            pts = [(cx + p[0], cy + p[1], cz + p[2]) for p in local]
        faces = [
            (0, 3, 2, 1), (4, 5, 6, 7),
            (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7),
        ]
        self.add_mesh(pts, faces, mat, smooth=smooth)

    def add_bevel_box(self, center, size, bevel, mat, rot=None, seg=2, smooth=True):
        """生成圆角倒角长方体（使用 3 圈 Z 截面放样，保证水密闭合且无零面积面）。"""
        hx, hy, hz = size[0] * 0.5, size[1] * 0.5, size[2] * 0.5
        r_xy = min(bevel, hx * 0.48, hy * 0.48)
        r_z = min(bevel, hz * 0.45)
        if r_z < 1e-5 or r_xy < 1e-5:
            self.add_box(center, size, mat, rot=rot, smooth=False)
            return
        z_levels = []
        for i in range(seg + 1):
            ang = pi * 0.5 * (i / seg)
            dz = r_z * (1.0 - cos(ang))
            ins = r_z * (1.0 - sin(ang))
            z_levels.append((-hz + dz, ins))
        for i in range(seg, -1, -1):
            ang = pi * 0.5 * (i / seg)
            dz = r_z * (1.0 - cos(ang))
            ins = r_z * (1.0 - sin(ang))
            z_levels.append((hz - dz, ins))
        # 剔除可能相邻重合的高度层
        filtered = []
        for z, ins in z_levels:
            if not filtered or abs(z - filtered[-1][0]) > 1e-6 or abs(ins - filtered[-1][1]) > 1e-6:
                filtered.append((z, ins))
        rings = []
        for z, ins in filtered:
            rx = max(1e-4, hx - ins)
            ry = max(1e-4, hy - ins)
            rr = min(max(1e-4, r_xy - ins * 0.7), rx * 0.9, ry * 0.9)
            xy = _rounded_rect_ring(rx, ry, rr, corner_seg=max(3, seg + 2))
            ring = [(x, y, z) for x, y in xy]
            rings.append(ring)
        self.add_loft(rings, mat, cap_bottom=True, cap_top=True, offset=center, rot=rot, smooth=smooth)

    def add_loft(self, rings, mat, cap_bottom=True, cap_top=True, offset=(0.0, 0.0, 0.0), rot=None, smooth=True):
        """沿闭合截面环放样，上下端面用中心极点三角扇封口。"""
        n_ring = len(rings[0])
        ox, oy, oz = offset
        all_pts = []
        for ring in rings:
            for p in ring:
                if rot is not None:
                    v = Vector(offset) + rot @ Vector(p)
                    all_pts.append((v.x, v.y, v.z))
                else:
                    all_pts.append((p[0] + ox, p[1] + oy, p[2] + oz))
        faces = []
        for ri in range(len(rings) - 1):
            a0 = ri * n_ring
            b0 = (ri + 1) * n_ring
            for j in range(n_ring):
                jn = (j + 1) % n_ring
                faces.append((a0 + j, a0 + jn, b0 + jn, b0 + j))
        if cap_bottom:
            c_idx = len(all_pts)
            r0 = all_pts[:n_ring]
            cx = sum(p[0] for p in r0) / n_ring
            cy = sum(p[1] for p in r0) / n_ring
            cz = sum(p[2] for p in r0) / n_ring
            all_pts.append((cx, cy, cz))
            for j in range(n_ring):
                jn = (j + 1) % n_ring
                faces.append((c_idx, jn, j))
        if cap_top:
            c_idx = len(all_pts)
            top0 = (len(rings) - 1) * n_ring
            rt = all_pts[top0 : top0 + n_ring]
            cx = sum(p[0] for p in rt) / n_ring
            cy = sum(p[1] for p in rt) / n_ring
            cz = sum(p[2] for p in rt) / n_ring
            all_pts.append((cx, cy, cz))
            for j in range(n_ring):
                jn = (j + 1) % n_ring
                faces.append((c_idx, top0 + j, top0 + jn))
        self.add_mesh(all_pts, faces, mat, smooth=smooth)

    def add_cylinder(self, p0, p1, r0, r1=None, mat=None, seg=16, cap0=True, cap1=True, smooth=True):
        if r1 is None:
            r1 = r0
        a = Vector(p0)
        b = Vector(p1)
        axis = b - a
        if axis.length < 1e-6:
            return
        t = axis.normalized()
        ref = Vector((0.0, 0.0, 1.0)) if abs(t.z) < 0.9 else Vector((1.0, 0.0, 0.0))
        u = t.cross(ref).normalized()
        v = t.cross(u).normalized()
        ring0, ring1 = [], []
        for k in range(seg):
            ang = k * tau / seg
            ca, sa = cos(ang), sin(ang)
            d = u * ca + v * sa
            ring0.append(tuple(a + d * r0))
            ring1.append(tuple(b + d * r1))
        self.add_loft([ring0, ring1], mat, cap_bottom=cap0, cap_top=cap1, smooth=smooth)

    def commit_to(self, obj, uv_name=None):
        data = obj.data
        data.clear_geometry()
        data.materials.clear()
        for mat in self.slots:
            data.materials.append(mat)
        data.from_pydata(self.verts, [], self.faces)
        if self.faces:
            data.polygons.foreach_set("material_index", self.mat_ids)
            data.polygons.foreach_set("use_smooth", self.smooths)
        if uv_name is not None and self.face_uvs:
            uv_layer = data.uv_layers.get(uv_name) or data.uv_layers.new(name=uv_name)
            for poly in data.polygons:
                uvs = self.face_uvs.get(poly.index)
                if uvs is not None and len(uvs) == poly.loop_total:
                    for li, uv in zip(poly.loop_indices, uvs):
                        uv_layer.data[li].uv = uv
        data.update()


def _rounded_rect_ring(hx, hy, r, corner_seg=4):
    """生成逆时针圆角矩形 XY 顶点列表（无重复点）。"""
    r = min(r, hx * 0.95, hy * 0.95)
    corners = [
        (hx - r, hy - r, 0.0, pi * 0.5),
        (-hx + r, hy - r, pi * 0.5, pi),
        (-hx + r, -hy + r, pi, pi * 1.5),
        (hx - r, -hy + r, pi * 1.5, tau),
    ]
    pts = []
    for cx, cy, a0, a1 in corners:
        ang = np.linspace(a0, a1, corner_seg + 1)  # 线性均匀采样圆角弧段角度张量
        xs = cx + r * np.cos(ang)  # 计算圆角弧段 X 坐标向量
        ys = cy + r * np.sin(ang)  # 计算圆角弧段 Y 坐标向量
        for x, y in zip(xs.tolist(), ys.tolist()):
            if not pts or abs(x - pts[-1][0]) > 1e-6 or abs(y - pts[-1][1]) > 1e-6:
                pts.append((x, y))
    if len(pts) > 1 and abs(pts[0][0] - pts[-1][0]) < 1e-6 and abs(pts[0][1] - pts[-1][1]) < 1e-6:
        pts.pop()
    return pts


def _catmull_rom(ctrl_pts, subdiv=10):
    """对三维控制点列执行向心 Catmull-Rom 样条插值，返回平滑轨迹数组 (N, 3)。"""
    p = np.asarray(ctrl_pts, dtype=np.float64)  # 将控制点列表转为 (M, 3) 浮点坐标张量
    if len(p) < 2:
        return p
    ext = np.vstack([2.0 * p[0] - p[1], p, 2.0 * p[-1] - p[-2]])  # 在首尾线性镜像外推幽灵端点以保证切线自然
    out = []
    for i in range(len(p) - 1):
        p0, p1, p2, p3 = ext[i], ext[i + 1], ext[i + 2], ext[i + 3]
        t = np.linspace(0.0, 1.0, subdiv, endpoint=(i == len(p) - 2))[:, None]  # 生成段内参数列向量 (S, 1)
        t2 = t * t
        t3 = t2 * t
        seg = 0.5 * (
            (2.0 * p1)
            + (-p0 + p2) * t
            + (2.0 * p0 - 5.0 * p1 + 4.0 * p2 - p3) * t2
            + (-p0 + 3.0 * p1 - 3.0 * p2 + p3) * t3
        )
        out.append(seg)
    return np.vstack(out)  # 按行拼接全部样条分段形成连续三维路径张量


def _sweep_cable(mb, path_pts, radius, mat, seg=14, cap0=True, cap1=True):
    """采用平行传输标架（Rotation Minimizing Frame）沿样条路径扫掠圆管，消除扭曲。"""
    pts = np.asarray(path_pts, dtype=np.float64)  # 转为 (N, 3) 路径点矩阵
    # 剔除过近重复点防止切向退化
    keep = [0]
    for i in range(1, len(pts)):
        if float(np.linalg.norm(pts[i] - pts[keep[-1]])) > 1e-5:  # 计算相邻采样点欧氏步长并过滤重合点
            keep.append(i)
    pts = pts[keep]
    if len(pts) < 2:
        return

    n = len(pts)
    tangents = np.zeros_like(pts)  # 分配单位切向量缓存矩阵 (N, 3)
    tangents[0] = pts[1] - pts[0]
    tangents[-1] = pts[-1] - pts[-2]
    if n > 2:
        tangents[1:-1] = pts[2:] - pts[:-2]
    norms = np.linalg.norm(tangents, axis=1, keepdims=True)  # 计算各点切向量模长用于单位化
    tangents = tangents / np.maximum(norms, 1e-9)  # 逐行归一化获得单位切向量场

    # 初始法向标架
    t0 = tangents[0]
    ref = np.array([0.0, 0.0, 1.0]) if abs(t0[2]) < 0.9 else np.array([1.0, 0.0, 0.0])  # 选择不共线参考轴向量
    u = np.cross(t0, ref)  # 叉乘计算初始截面正交基向量 u
    u = u / max(float(np.linalg.norm(u)), 1e-9)  # 单位化初始截面基向量 u

    ang = np.linspace(0.0, tau, seg, endpoint=False)  # 生成圆截面周向角度采样向量 (seg,)
    ca = np.cos(ang)[:, None]  # 截面余弦权重列向量 (seg, 1)
    sa = np.sin(ang)[:, None]  # 截面正弦权重列向量 (seg, 1)

    rings = []
    for i in range(n):
        ti = tangents[i]
        if i > 0:
            # 平行传输：将上一帧法向投影到当前法平面
            u = u - float(np.dot(u, ti)) * ti  # Gram-Schmidt 正交化消除切向分量
            un = float(np.linalg.norm(u))  # 计算投影后法向量长度
            if un < 1e-6:
                alt = np.array([0.0, 0.0, 1.0]) if abs(ti[2]) < 0.9 else np.array([1.0, 0.0, 0.0])  # 退化时切换参考轴
                u = np.cross(ti, alt)  # 叉乘重建正交法向量
                un = float(np.linalg.norm(u))  # 重新计算法向量模长
            u = u / max(un, 1e-9)
        v = np.cross(ti, u)  # 叉乘得到右手系副法向量 v
        ring_arr = pts[i][None, :] + radius * (ca * u[None, :] + sa * v[None, :])  # 广播合成当前圆截面三维顶点矩阵 (seg, 3)
        rings.append([tuple(row) for row in ring_arr.tolist()])
    mb.add_loft(rings, mat, cap_bottom=cap0, cap_top=cap1, smooth=True)


def _add_sr_connector(mb, tip_pos, exit_dir, body_size, boot_len, cable_r, mat_body, mat_metal=None, plug_len=0.0):
    """在电缆端点添加真实模压接头本体、金属插头舌片及多节防弯折 SR 网尾护套。"""
    d = Vector(exit_dir).normalized()
    ref = Vector((0.0, 0.0, 1.0)) if abs(d.z) < 0.9 else Vector((1.0, 0.0, 0.0))
    u = d.cross(ref).normalized()
    v = d.cross(u).normalized()
    rot = Matrix((u, v, d)).transposed().to_3x3()

    p_tip = Vector(tip_pos)
    bw, bh, bl = body_size
    if mat_metal is not None and plug_len > 1e-4:
        # 金属插入段（深入端口或平齐对接）
        p_metal = p_tip - d * (plug_len * 0.5)
        mb.add_bevel_box(p_metal, (bw * 0.72, bh * 0.62, plug_len), min(bh * 0.28, 0.0012), mat_metal, rot=rot, seg=2)

    # 模压主体外壳
    p_body = p_tip + d * (bl * 0.5)
    mb.add_bevel_box(p_body, (bw, bh, bl), min(bh * 0.32, 0.0018), mat_body, rot=rot, seg=2)

    # 阶梯式防折弯 SR 护套（3 节锥形过渡圈）
    s0 = p_tip + d * bl
    for k in range(3):
        t0 = k / 3.0
        t1 = (k + 1) / 3.0
        r_a = (min(bw, bh) * 0.44) * (1.0 - 0.35 * t0) + cable_r * 1.15 * (0.35 * t0)
        r_b = (min(bw, bh) * 0.44) * (1.0 - 0.35 * t1) + cable_r * 1.15 * (0.35 * t1)
        mb.add_cylinder(
            s0 + d * (boot_len * t0),
            s0 + d * (boot_len * (t1 - 0.05)),
            r_a,
            r_b,
            mat_body,
            seg=12,
        )


# ---------------------------------------------------------------------------
# 1. 笔记本电脑精细建模（共 2 台 × 7 对象 = 14 对象）
# ---------------------------------------------------------------------------


def _profile(mb, rings, bands, bottom=None, top=None, smooth_top=False):
    """每个截面带独立指定材质和平滑方式。默认平面封口不参与边缘平滑。"""
    n = len(rings[0])
    if len(bands) != len(rings) - 1 or any(len(ring) != n for ring in rings):
        raise ValueError("截面带数量或轮廓顶点数不匹配")
    base = len(mb.verts)
    for ring in rings:
        mb.verts.extend(ring)
    if bottom:
        mb.add_faces([tuple(reversed(range(base, base + n)))], bottom)
    for i, (mat, smooth) in enumerate(bands):
        start = base + i * n
        faces = []
        for j in range(n):
            a, b = start + j, start + (j + 1) % n
            faces.append((a, b, b + n, a + n))
        mb.add_faces(faces, mat, smooth)
    last = base + (len(rings) - 1) * n
    if top:
        mb.add_faces([tuple(range(last, last + n))], top, smooth=smooth_top)
    return base, last


def _deck_ring(hx, hy, radius, y, z):
    return [(x, y + dy, z) for x, dy in _rounded_rect_ring(hx, hy, radius, corner_seg=6)]


def _add_laptop_shell(mb, alu, pal):
    """从底面放样至掌托，键盘和触控板从掌托向下放样，共用开孔边界。"""
    cut = pal["alu_cut"]
    rings = []
    # 高度、轮廓内缩、圆角、前缘指槽的内缩量和高度偏移。
    for z, inset, radius, dy, dz in (
        (0.0014, 0.0100, 0.0140, 0, 0),
        (0.0022, 0.0050, 0.0120, 0, 0),
        (0.0042, 0.0015, 0.0105, 0, 0),
        (0.0082, 0.0000, 0.0100, 0, 0),
        (0.0136, 0.0000, 0.0100, 0, -0.0019),
        (0.01395, 0.00005, 0.00995, 0.0001, -0.0019),
        (0.01435, 0.00025, 0.00975, 0.0032, 0),
        (0.0148, 0.00070, 0.00930, 0.0032, 0),
    ):
        ring = _deck_ring(0.168 - inset, 0.118 - inset, radius, 0.0, z)
        if 0.002 <= z < 0.006:
            # 保留前缘收薄，底面仍与四个脚垫接触。
            ring = [(x, y, z + 0.001 * max(0.0, -y / 0.118)) for x, y, z in ring]
        # 原圆角轮廓在前缘只有两端顶点，补入中段后才能铣出开盖指槽。
        front = min(y for x, y, h in ring)
        index = next(i for i, (x, y, h) in enumerate(ring) if y == front and x > 0)
        scoop = []
        for step in range(-20, 21):
            t = min(1.0, (20 - abs(step)) / 8)
            f = t * t * (3 - 2 * t)
            scoop.append((step * 0.002, front + dy * f, ring[index][2] + dz * f))
        ring[index:index] = scoop
        rings.append(ring)
    _, outer = _profile(mb, rings, [(alu, True)] * 6 + [(cut, False)], bottom=alu)
    contours = [range(outer, outer + len(rings[-1]))]

    def opening(rings, bands, floor_mat):
        start, _ = _profile(mb, rings, bands, top=floor_mat)
        contours.append(range(start, start + len(rings[0])))

    well = pal["key_well"]
    for y, hx, hy, radius, floor in (
        (0.035, 0.1470, 0.0570, 0.0046, 0.01415),
        (-0.069, 0.0554, 0.0364, 0.0042, 0.01400),
    ):
        recess = [
            _deck_ring(hx, hy, radius, y, 0.0148),
            _deck_ring(hx - 0.00035, hy - 0.00035, radius - 0.00035, y, 0.01448),
            _deck_ring(hx - 0.00035, hy - 0.00035, radius - 0.00035, y, floor),
        ]
        opening(recess, [(cut, False), (well, True)], well)

    # 两侧各四列扬声器微孔。孔壁和底面与掌托连为一体。
    circle = [(0.00039 * cos(a * tau / 8), 0.00039 * sin(a * tau / 8)) for a in range(8)]
    for sx in (-1.0, 1.0):
        for col in range(4):
            x = sx * (0.1526 + col * 0.0016)
            for k in range(-32, 33):
                y = 0.035 + k * 0.0016
                hole = [[(x + u, y + v, z) for u, v in circle] for z in (0.0148, 0.0144)]
                opening(hole, [(well, True)], pal["port_cavity"])

    # 成排微孔有大量共线顶点。约束三角剖分后只保留属于外轮廓且不在孔内的面。
    indices, loops = [], []
    for contour in contours:
        loops.append(list(range(len(indices), len(indices) + len(contour))))
        indices.extend(contour)
    xy = [Vector(mb.verts[i][:2]) for i in indices]
    _, _, triangles, origins, _, regions = delaunay_2d_cdt(xy, [], loops, 1, 1e-8)
    ids = [indices[src[0]] for src in origins]
    deck = (tuple(ids[i] for i in tri) for tri, region in zip(triangles, regions, strict=True) if region == [0])
    mb.add_faces(deck, alu)


def _build_laptop_chassis(obj, pal, is_dark=False):
    """构建 CNC 倒角楔形铝合金底座、4 条底脚垫（严贴 z=0）、下沉键盘槽、触控板框与双侧接口凹槽。"""
    mb = MeshBuilder()
    mat_alu = pal["alu_space"] if is_dark else pal["alu_silver"]
    mat_foot = pal["rubber_foot"]
    mat_cav = pal["port_cavity"]

    # 1) 4 条橡胶防滑脚垫（局部 z=0.0000..0.0016，严贴世界 z=0.7500）
    for sx in (-1.0, 1.0):
        for sy in (-1.0, 1.0):
            mb.add_bevel_box((sx * 0.130, sy * 0.088, 0.0008), (0.036, 0.011, 0.0016), 0.0006, mat_foot, seg=2)

    # 2) 铝壳、键盘槽、触控板槽与扬声器
    _add_laptop_shell(mb, mat_alu, pal)

    # 3) 底部散热进风条栅（位于底面后半区，贴合底壳）
    for k in range(12):
        xk = -0.088 + k * 0.016
        mb.add_box((xk, 0.068, 0.00155), (0.010, 0.022, 0.0004), mat_cav)

    # 4) 两侧 I/O 接口暗腔（配合转轴和接口中的金属内套）
    # 左侧接口（x = -0.1678）：2× USB-C + 1× 3.5mm 音频口
    for yp in (-0.010, 0.028, 0.056):
        mb.add_bevel_box((-0.1676, yp, 0.0080), (0.0024, 0.0092, 0.0036), 0.0010, mat_cav, seg=2)
    mb.add_cylinder((-0.1684, -0.042, 0.0080), (-0.1658, -0.042, 0.0080), 0.0019, 0.0019, mat_cav, seg=12)
    # 右侧接口（x = +0.1678）：HDMI + USB-A + 2× USB-C
    mb.add_bevel_box((0.1676, -0.024, 0.0080), (0.0024, 0.0145, 0.0050), 0.0008, mat_cav, seg=1)
    mb.add_bevel_box((0.1676, 0.014, 0.0080), (0.0024, 0.0135, 0.0056), 0.0006, mat_cav, seg=1)
    for yp in (0.048, 0.080):
        mb.add_bevel_box((0.1676, yp, 0.0080), (0.0024, 0.0092, 0.0036), 0.0010, mat_cav, seg=2)

    mb.commit_to(obj)


def _key_layout():
    """产出局部中心、宽高和键名，键帽与印字共用布局，避免宽键拉伸。"""
    gap = 0.0020
    scale_y = (0.106 - (len(_KEY_ROWS) - 1) * gap) / sum(h for h, _ in _KEY_ROWS)
    y = 0.053
    for (rh_mm, widths), labels in zip(_KEY_ROWS, _LEGENDS, strict=True):
        height = rh_mm * scale_y
        unit = (0.288 - (len(widths) - 1) * gap) / sum(abs(w) for w in widths)
        x = -0.144
        cells = []
        for w in widths:
            width = abs(w) * unit
            if w < 0:
                half = (height - 0.0014) / 2
                cells.append((x + width / 2, y - half / 2, width, half))
                cells.append((x + width / 2, y - height + half / 2, width, half))
            else:
                cells.append((x + width / 2, y - height / 2, width, height))
            x += width + gap
        for cell, label in zip(cells, labels, strict=True):
            yield (*cell, label)
        y -= height + gap


# 8 像素/mm，键盘四周留有空白，避免远景采样串色。
_KEY_MASK = (2400, 960)
_PX_PER_M = 8000


def _print_key_legends(mat, layout):
    """用 Blender 内置字体生成共享遮罩。只改变塑料底色，保留键面细纹和高光。"""
    width, height = _KEY_MASK
    buffer = imbuf.new(_KEY_MASK)
    with blf.bind_imbuf(0, buffer):
        blf.color(0, 1.0, 1.0, 1.0, 1.0)
        for x, y, _, h, label in layout:
            if not label:
                continue
            blf.size(0, 42 if len(label) == 1 and h > 0.012 else 29)
            tw, _ = blf.dimensions(0, label)
            _, th = blf.dimensions(0, "H")
            blf.position(0, (width - tw) / 2 + x * _PX_PER_M, (height - th) / 2 + y * _PX_PER_M, 0)
            blf.draw_buffer(0, label)
    image = bpy.data.images.new("laptop_legends.png", width=width, height=height, alpha=False)
    image.colorspace_settings.name = "Non-Color"
    with buffer.with_buffer() as pixels:
        mask = np.asarray(pixels)[:, :, 3:4].astype(np.float32) / 255
        rgba = np.repeat(mask, 4, axis=2)
        rgba[:, :, 3] = 1.0
        image.pixels.foreach_set(rgba.ravel())
    image.filepath_raw = "//" + image.name
    image.file_format = "PNG"
    image.pack()

    tree = mat.node_tree
    bsdf = next(n for n in tree.nodes if n.type == "BSDF_PRINCIPLED")
    tex = tree.nodes.new("ShaderNodeTexImage")
    tex.location = (-460, 340)
    tex.image = image
    mix = tree.nodes.new("ShaderNodeMixRGB")
    mix.location = (-100, 320)
    mix.inputs[1].default_value = mat.diffuse_color
    mix.inputs[2].default_value = (0.72, 0.74, 0.75, 1.0)
    tree.links.new(tex.outputs["Color"], mix.inputs[0])
    tree.links.new(mix.outputs[0], bsdf.inputs["Base Color"])


def _build_laptop_keys(obj, pal, layout):
    """独立闭合键帽，裙边等距内收，肩部圆滑过渡到微凹指面。"""
    mb = MeshBuilder()
    mat = pal["keycap"]
    for cx, cy, kw, kh, label in layout:
        hx, hy = kw / 2, kh / 2
        r = min(0.0021, hy * 0.42)
        rings = []
        for inset, z in (
            (0.0, -0.00035), (0.00018, 0.00105), (0.00028, 0.00140),
            (0.00048, 0.00162), (0.00078, 0.00173), (0.00125, 0.00174),
        ):
            xy = _rounded_rect_ring(hx - inset, hy - inset, r - inset, corner_seg=3)
            rings.append([(x + cx, y + cy, z) for x, y in xy])
        # 空格键略拱，其余键面向中心下凹约 0.12 mm。
        z = 0.00186 if not label else 0.00162
        xy = _rounded_rect_ring(hx * 0.62, hy * 0.55, 0.0012, corner_seg=3)
        rings.append([(x + cx, y + cy, z) for x, y in xy])
        _profile(mb, rings, [(mat, True)] * (len(rings) - 1), bottom=mat, top=mat, smooth_top=True)

    for i, face in enumerate(mb.faces):
        if not mb.smooths[i]:  # 键帽底面不印字
            continue
        mb.face_uvs[i] = [
            (0.5 + mb.verts[j][0] * _PX_PER_M / _KEY_MASK[0],
             0.5 + mb.verts[j][1] * _PX_PER_M / _KEY_MASK[1]) for j in face
        ]
    mb.commit_to(obj, uv_name="印刷版面")
    return len(layout)


def _build_laptop_trackpad(obj, pal, is_dark=False):
    mb = MeshBuilder()
    mat = pal["trackpad_dark"] if is_dark else pal["trackpad"]
    rings = [
        _deck_ring(0.0545, 0.0355, 0.0033, 0, -0.00045),
        _deck_ring(0.0545, 0.0355, 0.0033, 0, 0.00005),
        _deck_ring(0.0543, 0.0353, 0.0031, 0, 0.00020),
    ]
    _profile(mb, rings, [(mat, True), (mat, False)], bottom=mat, top=mat)
    mb.commit_to(obj)


def _build_laptop_hinge_and_ports(obj, pal):
    """构建阻尼圆柱转轴筒、双侧机械连接臂及左右金属端口护圈与内部舌片（局部原点在转轴中心）。"""
    mb = MeshBuilder()
    mat_hinge = pal["hinge_metal"]
    mat_port = pal["port_metal"]
    mat_cav = pal["port_cavity"]
    mat_blue = pal["port_blue"]

    # 1) 中央阻尼转轴筒（绕 X 轴延伸，位于 y=0, z=0）
    mb.add_cylinder((-0.112, 0.0, 0.0), (0.112, 0.0, 0.0), 0.0050, 0.0050, mat_hinge, seg=20)
    # 左右独立双阻尼套环与连接臂
    for sx in (-1.0, 1.0):
        mb.add_cylinder((sx * 0.112, 0.0, 0.0), (sx * 0.128, 0.0, 0.0), 0.0054, 0.0054, mat_port, seg=20)
        mb.add_bevel_box((sx * 0.120, -0.0045, -0.0022), (0.012, 0.011, 0.0052), 0.0010, mat_hinge, seg=1)

    # 2) 左侧端口金属护圈与 USB-C 中心舌片（注意本对象位于 base 的 (0, 0.118, 0.015)）
    # 相对本对象：base (x, y, z) -> (x, y - 0.118, z - 0.015)
    for yp in (-0.010, 0.028, 0.056):
        ly = yp - 0.118
        lz = 0.0080 - 0.015
        # 金属外环上下唇
        mb.add_box((-0.1681, ly, lz + 0.0017), (0.0014, 0.0094, 0.0006), mat_port)
        mb.add_box((-0.1681, ly, lz - 0.0017), (0.0014, 0.0094, 0.0006), mat_port)
        # USB-C 中央舌片
        mb.add_box((-0.1674, ly, lz), (0.0020, 0.0068, 0.0008), mat_cav)
    # 3.5mm 音频口金属外圈
    mb.add_cylinder((-0.1686, -0.042 - 0.118, 0.0080 - 0.015), (-0.1676, -0.042 - 0.118, 0.0080 - 0.015), 0.0026, 0.0026, mat_port, seg=16)

    # 3) 右侧端口：HDMI、USB-A（蓝舌片）、2× USB-C
    # HDMI 护圈与舌片
    ly_h = -0.024 - 0.118
    lz_p = 0.0080 - 0.015
    mb.add_box((0.1681, ly_h, lz_p + 0.0024), (0.0014, 0.0148, 0.0006), mat_port)
    mb.add_box((0.1681, ly_h, lz_p - 0.0024), (0.0014, 0.0124, 0.0006), mat_port)
    mb.add_box((0.1674, ly_h, lz_p), (0.0020, 0.0105, 0.0010), mat_cav)
    # USB-A 金属框 + 蓝色 USB3 舌片
    ly_a = 0.014 - 0.118
    mb.add_box((0.1681, ly_a, lz_p + 0.0028), (0.0014, 0.0138, 0.0006), mat_port)
    mb.add_box((0.1681, ly_a, lz_p - 0.0028), (0.0014, 0.0138, 0.0006), mat_port)
    mb.add_box((0.1673, ly_a, lz_p + 0.0009), (0.0022, 0.0114, 0.0014), mat_blue)
    # 2× USB-C
    for yp in (0.048, 0.080):
        ly = yp - 0.118
        mb.add_box((0.1681, ly, lz_p + 0.0017), (0.0014, 0.0094, 0.0006), mat_port)
        mb.add_box((0.1681, ly, lz_p - 0.0017), (0.0014, 0.0094, 0.0006), mat_port)
        mb.add_box((0.1674, ly, lz_p), (0.0020, 0.0068, 0.0008), mat_cav)

    mb.commit_to(obj)


def _build_laptop_lid(obj, pal, is_dark=False):
    """构建薄倒角铝合金屏盖（原点严格位于转轴轴心 y=0, z=0，绕局部 X 轴自由开合）。"""
    mb = MeshBuilder()
    mat_alu = pal["alu_space"] if is_dark else pal["alu_silver"]
    mat_bezel = pal["lid_bezel"]
    mat_rub = pal["rubber_foot"]
    mat_lens = pal["cam_lens"]

    # 1) CNC 薄铝合金屏壳（局部 z ∈ [0.003, 0.209]，避让下方转轴筒，绕 X 轴旋转无自穿）
    hx, hz = 0.168, 0.103
    zc = 0.106
    # 沿屏幕法向（Y 轴）放样，末端增加相切的截面，平顺过渡到背盖。
    y_profile = [
        (-0.0022, 0.0010, 0.0010, 0.0090),
        (-0.0016, 0.0002, 0.0002, 0.0096),
        (0.0018, 0.0, 0.0, 0.0098),
        (0.0030, 0.0014, 0.0014, 0.0090),
        (0.0035, 0.0030, 0.0030, 0.0084),
        (0.0036, 0.0040, 0.0040, 0.0080),
        (0.0036, 0.0045, 0.0045, 0.0075),
    ]
    rings = []
    for y_val, ix, iz, cr in y_profile:
        xz = _rounded_rect_ring(hx - ix, hz - iz, cr, corner_seg=5)
        # 放样沿 +Y，确保外法向朝外（在 XZ 平面逆时针则沿 +Y 放样需反向绕序）
        rings.append([(x, y_val, zc + z) for x, z in reversed(xz)])
    _profile(mb, rings, [(pal["alu_cut"], False)] + [(mat_alu, True)] * 5, bottom=mat_alu, top=mat_alu)

    # 2) 内侧深色窄边框玻璃基底（位于 y = -0.0024）
    mb.add_bevel_box((0.0, -0.00235, zc), (0.329, 0.0008, 0.199), 0.0003, mat_bezel, seg=1)

    # 3) 屏幕四周橡胶缓冲细圈（上、左、右三边细条）
    mb.add_box((0.0, -0.00285, 0.2060), (0.326, 0.0006, 0.0014), mat_rub)
    for sx in (-1.0, 1.0):
        mb.add_box((sx * 0.1642, -0.00285, zc), (0.0014, 0.0006, 0.197), mat_rub)

    # 4) 顶部居中摄像头微孔与指示灯小点
    mb.add_cylinder((0.0, -0.0030, 0.2005), (0.0, -0.0025, 0.2005), 0.0018, 0.0018, mat_lens, seg=14)
    mb.add_cylinder((0.0065, -0.0029, 0.2005), (0.0065, -0.0026, 0.2005), 0.0006, 0.0006, pal["port_metal"], seg=8)

    mb.commit_to(obj)


def _build_laptop_screen_face(obj, screen_mat):
    """保留原 monitor 比例 (0.319×0.184) 与印刷版面 UV，叠加高光保护玻璃清漆。"""
    mb = MeshBuilder()
    hx, hz = 0.1595, 0.0920
    # 面向 -Y（朝向使用者），顶点按面向 -Y 的逆时针顺序排列
    pts = [(-hx, 0.0, -hz), (hx, 0.0, -hz), (hx, 0.0, hz), (-hx, 0.0, hz)]
    uvs = [[(0.3943, 0.2280), (0.5188, 0.2280), (0.5188, 0.2854), (0.3943, 0.2854)]]
    mb.add_mesh(pts, [(0, 1, 2, 3)], screen_mat, smooth=False, uvs=uvs)
    mb.commit_to(obj, uv_name="印刷版面")


def _build_laptop_emblem(obj, pal):
    """极简几何抛光金属铭片（非商业 Logo）。"""
    mb = MeshBuilder()
    mb.add_bevel_box((0.0, 0.0, 0.0), (0.030, 0.0008, 0.0095), 0.0003, pal["emblem"], seg=2)
    mb.commit_to(obj)


def _refine_laptop(idx, pal, layout):
    prefix = f"笔记本电脑 {idx:02d}"
    base = bpy.data.objects[prefix]
    keys_obj = bpy.data.objects[f"{prefix} · 图面"]
    track_obj = bpy.data.objects[f"{prefix} · 触控板"]
    hinge_obj = bpy.data.objects[f"{prefix} · 转轴和接口"]
    lid_obj = bpy.data.objects[f"{prefix} · 屏盖"]
    scr_obj = bpy.data.objects[f"{prefix} · 屏盖 · 图面"]
    emb_obj = bpy.data.objects[f"{prefix} · 屏盖 · 背标"]

    is_dark = (idx == 2)

    # 严格接地：保持原 XY 与朝向，将底座原点 Z 锁死在桌面 z = 0.7500
    base.location.z = Z_ISLAND
    base.scale = (1.0, 1.0, 1.0)

    # 屏幕保留原有 prints.png 图面及其节点组。
    orig_scr_mat = scr_obj.data.materials[0]
    scr_mat = _clone_print_material(
        orig_scr_mat, f"屏幕图面 {idx:02d}", coat=0.85, coat_rough=0.04, roughness=0.08, emission_strength=0.82
    )

    # 子件局部原点对齐（保持屏盖原点严格落在转轴中心轴上，支持 R-X-X 绕局部轴开合）
    keys_obj.location = (0.0, 0.035, 0.0145)
    keys_obj.rotation_euler = (0.0, 0.0, 0.0)
    track_obj.location = (0.0, -0.069, 0.01445)
    track_obj.rotation_euler = (0.0, 0.0, 0.0)
    hinge_obj.location = (0.0, 0.118, 0.0150)
    hinge_obj.rotation_euler = (0.0, 0.0, 0.0)

    lid_obj.location = (0.0, 0.118, 0.0150)
    lid_obj.rotation_euler = (0.0, 0.0, 0.0)  # 保留原工程开合角，原点位于转轴中心
    scr_obj.location = (0.0, -0.00295, 0.1055)
    scr_obj.rotation_euler = (0.0, 0.0, 0.0)
    emb_obj.location = (0.0, 0.0038, 0.108)
    emb_obj.rotation_euler = (0.0, 0.0, 0.0)

    _build_laptop_chassis(base, pal, is_dark=is_dark)
    n_keys = _build_laptop_keys(keys_obj, pal, layout)
    _build_laptop_trackpad(track_obj, pal, is_dark=is_dark)
    _build_laptop_hinge_and_ports(hinge_obj, pal)
    _build_laptop_lid(lid_obj, pal, is_dark=is_dark)
    _build_laptop_screen_face(scr_obj, scr_mat)
    _build_laptop_emblem(emb_obj, pal)
    return n_keys


# ---------------------------------------------------------------------------
# 2. 人体工学鼠标（4 只）与包边鼠标垫
# ---------------------------------------------------------------------------


def _build_ergo_mouse(obj, pal, shell_mat_key, world_loc, rot_z_deg=0.0):
    """构建流线拱背人体工学无线鼠标：光滑放样外壳、左右键分缝、立体滚轮防滑纹环、特氟龙脚贴（z_min=0）。"""
    mb = MeshBuilder()
    mat_shell = pal[shell_mat_key]
    mat_gap = pal["port_cavity"]
    mat_wheel = pal["mouse_wheel"]
    mat_metal = pal["port_metal"]
    mat_ptfe = pal["ptfe"]

    # 1) 底部特氟龙脚贴（局部 z=0.0000..0.0008，严贴支撑面）
    mb.add_bevel_box((0.0, 0.033, 0.0004), (0.034, 0.011, 0.0008), 0.0003, mat_ptfe, seg=2)
    mb.add_bevel_box((0.0, -0.036, 0.0004), (0.038, 0.012, 0.0008), 0.0003, mat_ptfe, seg=2)

    # 2) 光滑流线拱背外壳（沿长度 Y 从 -0.054 到 +0.054 放样 25 圈椭圆拱面）
    length = 0.106
    half_l = length * 0.5
    n_u = 24  # 沿长度采样圈数
    n_v = 28  # 每圈截面点数
    theta = np.linspace(0.0, tau, n_v, endpoint=False)  # 生成截面周向角度采样向量 (n_v,)
    ct = np.cos(theta)  # 截面横向余弦基 (n_v,)
    st = np.sin(theta)  # 截面垂向正弦基 (n_v,)

    rings = []
    for i in range(1, n_u):
        s = i / n_u  # 0=尾(-Y), 1=头(+Y)
        y = -half_l + s * length
        # 平面轮廓宽：尾部丰满、腰部微收、前部略窄（典型人体工学轮廓）
        end_env = (sin(pi * s)) ** 0.52
        w_mod = 1.0 - 0.09 * sin(pi * (s - 0.25)) ** 2 - 0.06 * s
        rx = 0.0315 * end_env * w_mod
        # 拱背高度：峰值偏中后部（s≈0.40），前部按键区优雅俯冲
        h_arch = 0.0345 * (sin(pi * (s ** 0.78))) ** 0.65 * (1.0 - 0.16 * max(0.0, s - 0.45))
        z_base = 0.0008 + 0.0028 * (1.0 - end_env)

        xs = rx * ct  # 计算当前截面 X 坐标向量
        # 上半拱（st >= 0）饱满拱起，下半底腹（st < 0）平顺贴底
        st_pos = np.maximum(st, 0.0)  # 截断负半轴正弦分量避免分数次幂产生 NaN
        zs = np.where(st >= 0.0, z_base + h_arch * (st_pos ** 0.82), z_base + 0.0012 * st)  # 构造非对称拱背与平底截面 Z 坐标
        # 限制底部绝对不低于 0.0006（保证脚贴为唯一触地最低点）
        zs = np.maximum(zs, 0.0007)  # 截断底壳 Z 下限避免穿透脚贴接地平面

        # 在按键区（s > 0.56）沿中线微压按键分缝凹槽
        if s > 0.56:
            seam_w = np.exp(-((xs / 0.0014) ** 2))  # 计算中线左右键分缝的高斯凹槽权重
            zs = np.where(st > 0.35, zs - 0.0010 * seam_w * min(1.0, (s - 0.56) * 6.0), zs)  # 沿顶面中线压出分缝凹痕

        ring = [(float(x), float(y), float(z)) for x, z in zip(xs.tolist(), zs.tolist())]
        rings.append(ring)

    # 放样沿 +Y，需将每圈绕序反转使外法向朝外
    rings_rev = [list(reversed(r)) for r in rings]
    mb.add_loft(rings_rev, mat_shell, cap_bottom=True, cap_top=True, smooth=True)

    # 3) 滚轮槽暗腔 + 立体防滑纹滚轮（含金属边环与 20 条橡胶防滑凸筋）
    wy, wz = 0.029, 0.0225
    mb.add_bevel_box((0.0, wy, wz + 0.0035), (0.0095, 0.022, 0.0065), 0.0012, mat_gap, seg=1)
    # 滚轮主体与双侧金属细环
    mb.add_cylinder((-0.0034, wy, wz), (0.0034, wy, wz), 0.0086, 0.0086, mat_wheel, seg=24)
    for sx in (-1.0, 1.0):
        mb.add_cylinder((sx * 0.0033, wy, wz), (sx * 0.0039, wy, wz), 0.0082, 0.0082, mat_metal, seg=24)
    # 20 条径向橡胶防滑棱纹
    for k in range(20):
        ang = k * tau / 20.0
        ry = wy + 0.0086 * cos(ang)
        rz = wz + 0.0086 * sin(ang)
        rot_x = Matrix.Rotation(ang, 3, "X")
        mb.add_box((0.0, ry, rz), (0.0062, 0.0009, 0.0009), mat_wheel, rot=rot_x)

    # 4) 滚轮后方 DPI 微动按键粒与侧键
    mb.add_bevel_box((0.0, 0.011, 0.0322), (0.0046, 0.0082, 0.0022), 0.0006, mat_metal, seg=1)
    for dy in (-0.005, 0.011):
        mb.add_bevel_box((-0.0295, dy, 0.0165), (0.0024, 0.0115, 0.0042), 0.0007, mat_gap, seg=1)

    obj.location = world_loc
    obj.rotation_euler = (0.0, 0.0, radians(rot_z_deg))
    obj.scale = (1.0, 1.0, 1.0)
    mb.commit_to(obj)


def _build_mousepad(obj, pal):
    """构建 3.5 mm 厚大圆角细包边橡胶底布面鼠标垫（严贴维修台 z=0.7600）。"""
    mb = MeshBuilder()
    hx, hy = 0.096, 0.146
    r_c = 0.016

    # 1) 橡胶底与布面顶双层主体（z=0.0000..0.0035）
    xy_outer = _rounded_rect_ring(hx, hy, r_c, corner_seg=7)
    xy_in = _rounded_rect_ring(hx - 0.0015, hy - 0.0015, r_c - 0.001, corner_seg=7)
    base_rings = [
        [(x, y, 0.0000) for x, y in xy_in],
        [(x, y, 0.0004) for x, y in xy_outer],
        [(x, y, 0.0022) for x, y in xy_outer],
    ]
    mb.add_loft(base_rings, pal["rubber_foot"], cap_bottom=True, cap_top=False, smooth=True)

    top_rings = [
        [(x, y, 0.0022) for x, y in xy_outer],
        [(x, y, 0.0033) for x, y in xy_outer],
        [(x, y, 0.0035) for x, y in xy_in],
    ]
    mb.add_loft(top_rings, pal["pad_cloth"], cap_bottom=False, cap_top=True, smooth=True)

    # 2) 周圈锁边细包边滚条（z 范围 0.0001..0.0036，略微包裹侧边）
    loop_pts = [(x, y, 0.00185) for x, y in xy_outer] + [(xy_outer[0][0], xy_outer[0][1], 0.00185)]
    _sweep_cable(mb, loop_pts, 0.00175, pal["pad_edge"], seg=10, cap0=False, cap1=False)

    obj.location = (-3.134, 3.935, Z_REPAIR)
    obj.rotation_euler = (0.0, 0.0, 0.018)
    obj.scale = (1.0, 1.0, 1.0)
    mb.commit_to(obj)


# ---------------------------------------------------------------------------
# 3. 插线板、充电器、手机与嵌入式理线口
# ---------------------------------------------------------------------------


def _build_power_strip(pal):
    """构建大圆角磨砂白阻燃 ABS 插线板、3 组国标新五孔凹陷安全门插孔与模压插头。"""
    strip = bpy.data.objects["插线板"]
    sockets = bpy.data.objects["插线板 · 插孔"]
    plug = bpy.data.objects["插线板 · 插头"]

    strip.location = (-1.68, 5.59, Z_ISLAND)
    strip.rotation_euler = (0.0, 0.0, 0.0)
    strip.scale = (1.0, 1.0, 1.0)

    # --- 插线板主体 ---
    mb = MeshBuilder()
    # 4 颗橡胶底脚（局部 z=0.0000..0.0012，严贴桌面 z=0.7500）
    for sx in (-1.0, 1.0):
        for sy in (-1.0, 1.0):
            mb.add_cylinder((sx * 0.100, sy * 0.026, 0.0), (sx * 0.100, sy * 0.026, 0.0012), 0.0055, 0.0055, pal["rubber_foot"], seg=14)

    # 大圆角磨砂白 ABS 壳体（局部 x ∈ [-0.122, 0.132], y ∈ [-0.039, 0.039], z ∈ [0.0010, 0.0280]）
    # 分上下两壳保留极细合模装饰缝（z=0.011）
    mb.add_bevel_box((0.005, 0.0, 0.0062), (0.252, 0.077, 0.0104), 0.0042, pal["strip_white"], seg=3)
    mb.add_bevel_box((0.005, 0.0, 0.0196), (0.254, 0.078, 0.0168), 0.0055, pal["strip_white"], seg=3)

    # 独立船型总控开关（右端 x=+0.111，与充电器 02 留足间距）+ 红色电源微光点
    mb.add_bevel_box((0.111, 0.0, 0.0281), (0.016, 0.024, 0.0016), 0.0006, pal["socket_rim"], seg=1)
    mb.add_bevel_box((0.111, 0.0, 0.0294), (0.0115, 0.0185, 0.0028), 0.0008, pal["switch_red"], rot=Matrix.Rotation(radians(8.0), 3, "X"), seg=2)
    mb.add_cylinder((0.111, -0.017, 0.0278), (0.111, -0.017, 0.0286), 0.0016, 0.0016, pal["led_red"], seg=12)

    # 尾部防折弯橡胶护套（位于 +Y 侧 x=+0.080，世界 (-1.600, 5.629, 0.7580)，自然衔接插线板电缆且底缘严高于桌面）
    for k in range(4):
        yk = 0.039 + k * 0.0048
        ra = 0.0066 - k * 0.0006
        rb = 0.0060 - k * 0.0006
        mb.add_cylinder((0.080, yk, 0.0080), (0.080, yk + 0.0038, 0.0080), ra, rb, pal["rubber_foot"], seg=14)
    mb.commit_to(strip)

    # --- 3 组国标新五孔凹陷安全门插孔（子件，局部原点在顶面中心） ---
    sockets.location = (0.0, 0.0, 0.0280)
    sockets.rotation_euler = (0.0, 0.0, 0.0)
    sockets.scale = (1.0, 1.0, 1.0)
    ms = MeshBuilder()
    for lx in (-0.077, -0.003, 0.072):
        # 微凸分格装饰面板框
        ms.add_bevel_box((lx, 0.0, 0.0003), (0.045, 0.050, 0.0008), 0.0003, pal["socket_rim"], seg=1)
        # 上部国标二扁孔（带安全门暗槽）
        for dx in (-0.0064, 0.0064):
            ms.add_box((lx + dx, 0.011, 0.00065), (0.0024, 0.0072, 0.0006), pal["socket_shutter"])
        # 下部国标三扁孔（顶地线竖孔 + 左右 ±30° 斜孔）
        ms.add_box((lx, -0.0025, 0.00065), (0.0024, 0.0072, 0.0006), pal["socket_shutter"])
        for sign in (-1.0, 1.0):
            rot_s = Matrix.Rotation(radians(sign * 30.0), 3, "Z")
            ms.add_box((lx + sign * 0.0085, -0.0125, 0.00065), (0.0024, 0.0076, 0.0006), pal["socket_shutter"], rot=rot_s)
    ms.commit_to(sockets)

    # --- 1 号位三孔模压插头（子件，严贴插线板顶面 z=0.0280，金属插脚探入插孔） ---
    plug.location = (-0.077, 0.0, 0.0280)
    plug.rotation_euler = (0.0, 0.0, 0.0)
    plug.scale = (1.0, 1.0, 1.0)
    mp = MeshBuilder()
    # 金属插脚（底部探入面板 1 mm，严密插合零悬空）
    for dx in (-0.0082, 0.0082):
        mp.add_box((dx, -0.006, 0.0005), (0.0018, 0.0062, 0.0030), pal["prong_chrome"])
    mp.add_box((0.0, 0.006, 0.0005), (0.0018, 0.0062, 0.0030), pal["prong_chrome"])
    # 模压主体外壳（人体工学防滑握位 + 倒角顶盖，z=0.0..0.044）
    mp.add_bevel_box((0.0, 0.0, 0.0220), (0.046, 0.039, 0.0440), 0.0045, pal["gan_dark"], seg=2)
    # 两侧防滑凹棱装饰条
    for sx in (-1.0, 1.0):
        for k in range(3):
            mp.add_box((sx * 0.0231, -0.006 + k * 0.006, 0.023), (0.0008, 0.0020, 0.022), pal["plug_boot"])
    # 顶部出线防折弯网尾（朝向 -X，衔接信号线 01）
    for k in range(3):
        xk = -0.022 - k * 0.0042
        mp.add_cylinder((xk, 0.0, 0.036), (xk - 0.0032, 0.0, 0.036), 0.0056 - k * 0.0006, 0.0050 - k * 0.0006, pal["plug_boot"], seg=12)
    mp.commit_to(plug)


def _build_gan_charger(obj, pal, loc, size, body_mat_key, top_port_offset=(0.0, 0.0)):
    """构建圆角倒角 GaN 快充头（严贴插线板顶面 z=0.7780，含插脚与顶部 USB-C/A 输出凹口）。"""
    mb = MeshBuilder()
    w, d, h = size
    mat_body = pal[body_mat_key]

    # 金属插脚（底部深入插孔 1.2 mm，本体底面严贴 z=0.0000）
    for dx in (-0.0064, 0.0064):
        mb.add_box((dx, 0.0, -0.0004), (0.0016, 0.0062, 0.0022), pal["prong_chrome"])

    # 主壳体（分色装饰环 + 倒角磨砂主壳）
    mb.add_bevel_box((0.0, 0.0, h * 0.48), (w, d, h * 0.96), 0.0048, mat_body, seg=3)
    # 顶部输出面板微凹框
    mb.add_bevel_box((0.0, 0.0, h - 0.0014), (w - 0.006, d - 0.006, 0.0028), 0.0012, pal["port_metal"] if body_mat_key == "gan_dark" else pal["socket_rim"], seg=1)

    # 顶部 USB-C 主输出口 + 副输出口
    px, py = top_port_offset
    mb.add_bevel_box((px, py, h + 0.0001), (0.0092, 0.0036, 0.0012), 0.0010, pal["port_cavity"], seg=2)
    mb.add_box((px, py, h + 0.0002), (0.0066, 0.0008, 0.0008), pal["port_metal"])
    # 第二个副输出口（若高度足够，模拟双口/三口 GaN）
    if h > 0.055:
        mb.add_bevel_box((px, py - 0.013, h + 0.0001), (0.0092, 0.0036, 0.0012), 0.0010, pal["port_cavity"], seg=2)
        mb.add_bevel_box((px, py - 0.025, h + 0.0001), (0.0132, 0.0056, 0.0012), 0.0006, pal["port_cavity"], seg=1)
        mb.add_box((px, py - 0.024, h + 0.0002), (0.0110, 0.0014, 0.0008), pal["port_blue"])

    obj.location = loc
    obj.rotation_euler = (0.0, 0.0, 0.0)
    obj.scale = (1.0, 1.0, 1.0)
    mb.commit_to(obj)


def _build_reception_charger(obj, pal):
    """构建接待台文件箱纸张顶面（z=0.8785）上的三联桌面快充头组，自然衔接接待电源线。"""
    mb = MeshBuilder()
    # 薄白色桌面底座母排（局部 z=0.0000..0.010，严贴文件箱纸张顶面 z=0.8785）
    mb.add_bevel_box((0.0, 0.0, 0.0050), (0.130, 0.045, 0.0100), 0.0030, pal["strip_white"], seg=2)
    # 3 只并排圆角快充头（白、浅灰、白，与原工程布局及实拍照片一致）
    specs = [
        (-0.044, 0.036, 0.042, 0.044, "gan_white"),
        (0.000, 0.036, 0.042, 0.047, "gan_grey"),
        (0.044, 0.036, 0.042, 0.044, "gan_white"),
    ]
    for lx, w, d, h, mkey in specs:
        mb.add_bevel_box((lx, 0.0, 0.010 + h * 0.5), (w, d, h), 0.0040, pal[mkey], seg=2)
        # 顶面 USB-C/A 输出凹口
        mb.add_bevel_box((lx, 0.006, 0.010 + h + 0.0001), (0.0090, 0.0034, 0.0010), 0.0008, pal["port_cavity"], seg=1)
        mb.add_bevel_box((lx, -0.007, 0.010 + h + 0.0001), (0.0125, 0.0052, 0.0010), 0.0005, pal["port_cavity"], seg=1)
        mb.add_box((lx, -0.006, 0.010 + h + 0.0002), (0.0102, 0.0012, 0.0008), pal["port_blue"])
    # 东侧（+X）出线防弯折护套，衔接接待电源线
    for k in range(3):
        xk = 0.065 + k * 0.0040
        mb.add_cylinder((xk, -0.005, 0.022), (xk + 0.0032, -0.005, 0.022), 0.0054 - k * 0.0005, 0.0048 - k * 0.0005, pal["plug_boot_white"], seg=12)

    obj.location = (-0.502, 2.64, Z_RECEPT_PAPER)
    obj.rotation_euler = (0.0, 0.0, 0.0)
    obj.scale = (1.0, 1.0, 1.0)
    mb.commit_to(obj)


def _build_smartphone(obj, pal):
    """构建旗舰智能手机（圆角铝合金中框、前黑玻璃屏、背部双摄圆角相机岛金属环+镜片、侧键，严贴 z=0.7500）。"""
    mb = MeshBuilder()
    w, l, t = 0.075, 0.156, 0.0084
    z_lift = 0.0012  # 为背部双摄相机岛留出真实凸起高度，使相机岛与底边共同严贴 z=0.0000

    # 1) 圆角铝合金中框（z ∈ [0.0012, 0.0096]）
    mb.add_bevel_box((0.0, 0.0, z_lift + t * 0.5), (w, l, t), 0.0024, pal["phone_frame"], seg=3)

    # 2) 前黑玻璃屏（略高于中框 0.2 mm，极光洁清漆）
    mb.add_bevel_box((0.0, 0.0, z_lift + t - 0.0001), (w - 0.0032, l - 0.0032, 0.0008), 0.0003, pal["phone_glass"], seg=2)
    # 听筒微缝与前摄极小开孔
    mb.add_box((0.0, -0.0735, z_lift + t + 0.00035), (0.014, 0.0012, 0.0003), pal["port_cavity"])
    mb.add_cylinder((0.0, -0.0685, z_lift + t + 0.0002), (0.0, -0.0685, z_lift + t + 0.00045), 0.0016, 0.0016, pal["cam_lens"], seg=14)

    # 3) 磨砂玻璃背板 + 背部双摄圆角相机岛（金属装饰环 + 蓝宝石镜片 + 闪光灯，岛底 z=0.0000 严贴桌面）
    mb.add_bevel_box((0.0, 0.0, z_lift + 0.0002), (w - 0.0036, l - 0.0036, 0.0006), 0.0002, pal["phone_back"], seg=1)
    # 相机岛（位于背面上左区）
    mb.add_bevel_box((-0.017, -0.052, 0.00075), (0.031, 0.036, 0.0011), 0.0005, pal["phone_frame"], seg=2)
    # 两颗立体金属相机环 + 光学镜片（底面 z=0.0000 接触桌面）
    for cy_cam in (-0.043, -0.061):
        mb.add_cylinder((-0.021, cy_cam, 0.0000), (-0.021, cy_cam, 0.0010), 0.0068, 0.0068, pal["port_metal"], seg=20)
        mb.add_cylinder((-0.021, cy_cam, 0.00005), (-0.021, cy_cam, 0.0009), 0.0046, 0.0046, pal["cam_lens"], seg=18)
    # 闪光灯小圆点
    mb.add_cylinder((-0.008, -0.052, 0.00015), (-0.008, -0.052, 0.0009), 0.0022, 0.0022, pal["gan_white"], seg=12)
    # 下端平衡微小支点（隐匿背底橡胶保护点，确保无视觉翘起）
    mb.add_cylinder((0.0, 0.062, 0.0000), (0.0, 0.062, 0.0012), 0.0030, 0.0030, pal["phone_back"], seg=10)

    # 4) 右侧音量键与电源键 + 顶部（+Y，衔接充电线 01）USB-C 接口凹口
    mb.add_bevel_box((w * 0.5 + 0.0004, -0.022, z_lift + t * 0.5), (0.0012, 0.019, 0.0024), 0.0004, pal["port_metal"], seg=1)
    mb.add_bevel_box((w * 0.5 + 0.0004, 0.004, z_lift + t * 0.5), (0.0012, 0.011, 0.0024), 0.0004, pal["port_metal"], seg=1)
    mb.add_bevel_box((0.0, l * 0.5 - 0.0003, z_lift + t * 0.5), (0.0092, 0.0016, 0.0034), 0.0008, pal["port_cavity"], seg=1)

    obj.location = (-1.225, 5.69, Z_ISLAND)
    obj.rotation_euler = (0.0, 0.0, 0.29)
    obj.scale = (1.0, 1.0, 1.0)
    mb.commit_to(obj)


def _build_grommet(obj, pal, loc):
    """构建嵌入式拉丝铝翻盖桌面穿线盒（法兰边、毛刷缝、倒角翻盖，严贴桌面 z=0.7500 零穿桌）。"""
    mb = MeshBuilder()
    mat_alu = pal["grommet_alu"]
    mat_brush = pal["grommet_brush"]
    mat_cav = pal["port_cavity"]

    # 1) 外圈拉丝铝倒角法兰（87 × 230 mm，高度 2.2 mm，z_min=0.0000 严格贴桌）
    # 分四边条拼成中空外框，平直拉丝面关闭跨边平滑以消除对角三角阴影渐变
    mb.add_bevel_box((-0.0365, 0.0, 0.0011), (0.014, 0.230, 0.0022), 0.0007, mat_alu, seg=2, smooth=False)
    mb.add_bevel_box((0.0365, 0.0, 0.0011), (0.014, 0.230, 0.0022), 0.0007, mat_alu, seg=2, smooth=False)
    mb.add_bevel_box((0.0, -0.1075, 0.0011), (0.060, 0.015, 0.0022), 0.0007, mat_alu, seg=2, smooth=False)
    mb.add_bevel_box((0.0, 0.1075, 0.0011), (0.060, 0.015, 0.0022), 0.0007, mat_alu, seg=2, smooth=False)

    # 2) 中央暗腔底板（z=0.0001..0.0005，呈现视觉深槽同时零穿入下方桌面）
    mb.add_box((0.0, 0.0, 0.0003), (0.060, 0.202, 0.0004), mat_cav)

    # 3) 右侧倒角拉丝铝翻盖板（覆盖约 66% 开口，平整硬边拉丝着色）
    mb.add_bevel_box((0.0095, 0.0, 0.0018), (0.041, 0.198, 0.0016), 0.0005, mat_alu, seg=2, smooth=False)
    # 翻盖铰链微缝高光条
    mb.add_box((0.0295, 0.0, 0.0025), (0.0016, 0.192, 0.0004), mat_cav)

    # 4) 左侧黑色尼龙防尘毛刷条（双排细密刷毛，自然夹持穿出线缆）
    mb.add_bevel_box((-0.0255, 0.0, 0.0013), (0.0075, 0.198, 0.0014), 0.0004, mat_brush, seg=1)
    mb.add_bevel_box((-0.0135, 0.0, 0.0013), (0.0055, 0.198, 0.0014), 0.0004, mat_brush, seg=1)
    for k in range(28):
        yk = -0.094 + k * (0.188 / 27.0)
        mb.add_box((-0.0195, yk, 0.0016), (0.0075, 0.0020, 0.0008), mat_brush)

    obj.location = loc
    obj.rotation_euler = (0.0, 0.0, 0.0)
    obj.scale = (1.0, 1.0, 1.0)
    mb.commit_to(obj)


# ---------------------------------------------------------------------------
# 4. 7 条平滑贴合桌面/立柱线缆（含两端模压接头与防弯折 SR 护套）
# ---------------------------------------------------------------------------


def _laptop_port_world(laptop_name, local_pt):
    obj = bpy.data.objects[laptop_name]
    mat = Matrix.Translation(obj.location) @ obj.rotation_euler.to_matrix().to_4x4()
    w_pt = mat @ Vector(local_pt)
    w_dir = (mat.to_3x3() @ Vector((1.0 if local_pt[0] > 0 else -1.0, 0.0, 0.0))).normalized()
    return w_pt, w_dir


def _build_all_cables(pal):
    """在世界坐标系构建 7 条线缆（对象原点置零避免偏移），所有桌面段严格满足 z_bottom >= Z_ISLAND。"""

    def commit_world_cable(name, mb):
        obj = bpy.data.objects[name]
        obj.location = (0.0, 0.0, 0.0)
        obj.rotation_euler = (0.0, 0.0, 0.0)
        obj.scale = (1.0, 1.0, 1.0)
        mb.commit_to(obj)

    def clamp_table_z(pts, r, start_free=4, end_free=4, floor_z=Z_ISLAND):
        """确保样条中段光滑贴合桌面，底缘绝不穿桌且不异常悬空。"""
        out = pts.copy()  # 复制路径点张量用于安全高程钳制
        z_min = floor_z + r
        for i in range(start_free, max(start_free, len(out) - end_free)):
            if out[i, 2] < z_min:
                out[i, 2] = z_min
        return out

    # 计算笔记本侧端口精确世界坐标与法向
    lap1_r1_pos, lap1_r1_dir = _laptop_port_world("笔记本电脑 01", (0.168, 0.048, 0.0080))
    lap1_r2_pos, lap1_r2_dir = _laptop_port_world("笔记本电脑 01", (0.168, 0.080, 0.0080))
    lap1_l1_pos, lap1_l1_dir = _laptop_port_world("笔记本电脑 01", (-0.168, -0.010, 0.0080))
    lap2_l1_pos, lap2_l1_dir = _laptop_port_world("笔记本电脑 02", (-0.168, -0.045, 0.0080))

    # 1) 信号线 01：插线板 1 号插头 -> 笔记本电脑 01 右侧 USB-C 1 号口
    r1 = 0.0025
    p1_start = Vector((-1.788, 5.590, 0.814))
    p1_end = lap1_r1_pos + lap1_r1_dir * 0.022
    ctrl1 = [
        tuple(p1_start),
        (-1.825, 5.588, 0.800),
        (-1.872, 5.545, 0.766),
        (-1.908, 5.455, Z_ISLAND + r1),
        (-1.862, 5.360, Z_ISLAND + r1),
        (-1.762, 5.285, Z_ISLAND + r1),
        (-1.692, 5.175, Z_ISLAND + r1),
        (-1.695, 5.025, Z_ISLAND + r1),
        tuple(lap1_r1_pos + lap1_r1_dir * 0.048),
        tuple(p1_end),
    ]
    pts1 = clamp_table_z(_catmull_rom(ctrl1, subdiv=9), r1, start_free=12, end_free=10)
    mb1 = MeshBuilder()
    _sweep_cable(mb1, pts1, r1, pal["cable_black"], seg=14)
    _add_sr_connector(mb1, lap1_r1_pos, lap1_r1_dir, (0.011, 0.0064, 0.015), 0.010, r1, pal["plug_boot"], pal["port_metal"], plug_len=0.0025)
    commit_world_cable("信号线 01", mb1)

    # 2) 信号线 02：理线口 01 毛刷缝 -> 笔记本电脑 01 左侧 USB-C 口（绕开登记本 02 与蓝色维修垫）
    r2 = 0.0023
    p2_start = Vector((-1.619, 4.520, 0.7525))
    p2_end = lap1_l1_pos + lap1_l1_dir * 0.022
    ctrl2 = [
        tuple(p2_start),
        (-1.680, 4.530, Z_ISLAND + r2),
        (-1.820, 4.555, Z_ISLAND + r2),
        (-1.960, 4.620, Z_ISLAND + r2),
        (-2.125, 4.685, Z_ISLAND + r2),
        (-2.178, 4.785, Z_ISLAND + r2),
        (-2.168, 4.900, Z_ISLAND + r2),
        tuple(lap1_l1_pos + lap1_l1_dir * 0.052),
        tuple(p2_end),
    ]
    pts2 = clamp_table_z(_catmull_rom(ctrl2, subdiv=9), r2, start_free=2, end_free=9)
    mb2 = MeshBuilder()
    _sweep_cable(mb2, pts2, r2, pal["cable_black"], seg=14)
    _add_sr_connector(mb2, lap1_l1_pos, lap1_l1_dir, (0.011, 0.0062, 0.015), 0.010, r2, pal["plug_boot"], pal["port_metal"], plug_len=0.0025)
    commit_world_cable("信号线 02", mb2)

    # 3) 信号线 03：无线鼠标 02 前端出线 -> 笔记本电脑 02 左侧端口
    r3 = 0.0020
    m2_obj = bpy.data.objects["无线鼠标 02"]
    m2_mat = Matrix.Translation(m2_obj.location) @ m2_obj.rotation_euler.to_matrix().to_4x4()
    m2_nose = m2_mat @ Vector((0.0, 0.053, 0.0065))
    m2_fwd = (m2_mat.to_3x3() @ Vector((0.0, 1.0, 0.0))).normalized()
    p3_start = m2_nose + m2_fwd * 0.010
    p3_end = lap2_l1_pos + lap2_l1_dir * 0.022
    ctrl3 = [
        tuple(p3_start),
        tuple(m2_nose + m2_fwd * 0.036),
        (-1.178, 6.425, Z_ISLAND + r3),
        (-1.158, 6.345, Z_ISLAND + r3),
        (-1.186, 6.258, Z_ISLAND + r3),
        tuple(lap2_l1_pos + lap2_l1_dir * 0.048),
        tuple(p3_end),
    ]
    pts3 = clamp_table_z(_catmull_rom(ctrl3, subdiv=9), r3, start_free=6, end_free=8)
    mb3 = MeshBuilder()
    _sweep_cable(mb3, pts3, r3, pal["cable_black"], seg=14)
    _add_sr_connector(mb3, m2_nose, m2_fwd, (0.0065, 0.0055, 0.006), 0.007, r3, pal["plug_boot"])
    _add_sr_connector(mb3, lap2_l1_pos, lap2_l1_dir, (0.011, 0.0062, 0.015), 0.010, r3, pal["plug_boot"], pal["port_metal"], plug_len=0.0025)
    commit_world_cable("信号线 03", mb3)

    # 4) 充电线 01：充电器 01 顶部 USB-C 口 -> 手机顶部 USB-C 接口
    r4 = 0.0021
    c1_port = Vector((-1.683, 5.602, 0.855))
    c1_dir = Vector((0.0, 0.0, 1.0))
    phone = bpy.data.objects["手机"]
    ph_mat = Matrix.Translation(phone.location) @ phone.rotation_euler.to_matrix().to_4x4()
    ph_port = ph_mat @ Vector((0.0, 0.078, 0.0054))
    ph_dir = (ph_mat.to_3x3() @ Vector((0.0, 1.0, 0.0))).normalized()
    ctrl4 = [
        tuple(c1_port + c1_dir * 0.022),
        (-1.676, 5.635, 0.896),
        (-1.622, 5.668, 0.852),
        (-1.542, 5.660, 0.774),
        (-1.498, 5.565, Z_ISLAND + r4),
        (-1.535, 5.492, Z_ISLAND + r4),
        (-1.448, 5.518, Z_ISLAND + r4),
        (-1.430, 5.665, Z_ISLAND + r4),
        (-1.355, 5.792, Z_ISLAND + r4),
        (-1.280, 5.815, Z_ISLAND + r4),
        tuple(ph_port + ph_dir * 0.044),
        tuple(ph_port + ph_dir * 0.021),
    ]
    pts4 = clamp_table_z(_catmull_rom(ctrl4, subdiv=9), r4, start_free=24, end_free=9)
    mb4 = MeshBuilder()
    _sweep_cable(mb4, pts4, r4, pal["cable_black"], seg=14)
    _add_sr_connector(mb4, c1_port, c1_dir, (0.011, 0.0062, 0.014), 0.009, r4, pal["plug_boot"], pal["port_metal"], plug_len=0.0020)
    _add_sr_connector(mb4, ph_port, ph_dir, (0.0105, 0.0058, 0.014), 0.009, r4, pal["plug_boot"], pal["port_metal"], plug_len=0.0020)
    commit_world_cable("充电线 01", mb4)

    # 5) 充电线 02：充电器 02 顶部 USB-C 口 -> 笔记本电脑 01 右侧 2 号 USB-C 口（灰白快充线）
    r5 = 0.0021
    c2_port = Vector((-1.608, 5.590, 0.820))
    c2_dir = Vector((0.0, 0.0, 1.0))
    p5_end = lap1_r2_pos + lap1_r2_dir * 0.022
    ctrl5 = [
        tuple(c2_port + c2_dir * 0.021),
        (-1.588, 5.565, 0.850),
        (-1.525, 5.505, 0.798),
        (-1.468, 5.415, Z_ISLAND + r5),
        (-1.535, 5.345, Z_ISLAND + r5),
        (-1.462, 5.265, Z_ISLAND + r5),
        (-1.555, 5.165, Z_ISLAND + r5),
        (-1.635, 5.060, Z_ISLAND + r5),
        tuple(lap1_r2_pos + lap1_r2_dir * 0.052),
        tuple(p5_end),
    ]
    pts5 = clamp_table_z(_catmull_rom(ctrl5, subdiv=9), r5, start_free=20, end_free=9)
    mb5 = MeshBuilder()
    _sweep_cable(mb5, pts5, r5, pal["cable_white"], seg=14)
    _add_sr_connector(mb5, c2_port, c2_dir, (0.0105, 0.0060, 0.014), 0.009, r5, pal["plug_boot_white"], pal["port_metal"], plug_len=0.0020)
    _add_sr_connector(mb5, lap1_r2_pos, lap1_r2_dir, (0.0105, 0.0060, 0.014), 0.009, r5, pal["plug_boot_white"], pal["port_metal"], plug_len=0.0020)
    commit_world_cable("充电线 02", mb5)

    # 6) 插线板电缆：从插线板尾部防折弯护套沿桌面中缝净空通道平滑接入理线口 02 毛刷缝（绕开笔记本电脑 02）
    r6 = 0.0036
    ctrl6 = [
        (-1.600, 5.644, 0.7580),
        (-1.608, 5.695, Z_ISLAND + r6),
        (-1.662, 5.790, Z_ISLAND + r6),
        (-1.716, 5.950, Z_ISLAND + r6),
        (-1.732, 6.180, Z_ISLAND + r6),
        (-1.718, 6.440, Z_ISLAND + r6),
        (-1.668, 6.640, Z_ISLAND + r6),
        (-1.622, 6.740, 0.7538),
    ]
    pts6 = clamp_table_z(_catmull_rom(ctrl6, subdiv=9), r6, start_free=2, end_free=2)
    mb6 = MeshBuilder()
    _sweep_cable(mb6, pts6, r6, pal["cable_black"], seg=16)
    commit_world_cable("插线板电缆", mb6)

    # 7) 接待电源线：从接待充电头东侧护套平滑折向立柱 A 前表面，垂直上行并配 3 只壁挂卡扣
    r7 = 0.0032
    ctrl7 = [
        (-0.427, 2.635, 0.9005),
        (-0.365, 2.570, 0.901),
        (-0.275, 2.468, 0.938),
        (-0.212, 2.423, 1.035),
        (-0.195, 2.4165, 1.240),
        (-0.195, 2.4165, 1.680),
        (-0.195, 2.4165, 2.160),
        (-0.195, 2.4165, 2.650),
    ]
    pts7 = _catmull_rom(ctrl7, subdiv=10)
    mb7 = MeshBuilder()
    _sweep_cable(mb7, pts7, r7, pal["cable_ivory"], seg=14)
    # 3 只贴壁 U 型白色走线卡扣（严格贴于立柱 A 前表面 y=2.4105 向 +Y 延伸，零穿柱零碰告示）
    for z_clip in (1.495, 1.960, 2.380):
        mb7.add_bevel_box((-0.195, 2.4175, z_clip), (0.014, 0.013, 0.016), 0.0018, pal["wall_clip"], seg=2)
    commit_world_cable("接待电源线", mb7)


# ---------------------------------------------------------------------------
# 5. 第 58–61 帧专属特写机位
# ---------------------------------------------------------------------------


def _add_cameras(scene):
    shots = [
        (58, "58 · 笔记本与鼠标近景", (-1.38, 4.42, 1.06), (-1.86, 4.92, 0.80), 42.0, 11.0),
        (59, "59 · 插线板充电器与线缆特写", (-1.26, 5.20, 1.02), (-1.66, 5.58, 0.78), 54.0, 11.0),
        (60, "60 · 工作岛双笔记本与手机", (-1.02, 5.76, 1.24), (-1.64, 5.50, 0.80), 28.0, 11.0),
        (61, "61 · 笔记本转轴与侧接口细节", (-1.58, 5.72, 0.94), (-1.42, 6.16, 0.81), 58.0, 10.0),
    ]
    scene.frame_end = max(scene.frame_end, 61)
    cam_col = scene.camera.users_collection[0] if scene.camera and scene.camera.users_collection else scene.collection
    added = 0
    for frame, title, eye, aim, lens, fstop in shots:
        cam_obj = bpy.data.objects.get(title)
        if cam_obj is None:
            cam_data = bpy.data.cameras.new(title)
            cam_obj = bpy.data.objects.new(title, cam_data)
            cam_col.objects.link(cam_obj)
            added += 1
        else:
            cam_data = cam_obj.data
        cam_obj.location = eye
        ray = Vector(aim) - Vector(eye)
        cam_obj.rotation_euler = ray.to_track_quat("-Z", "Y").to_euler()
        cam_data.lens = lens
        cam_data.clip_start = 0.01
        cam_data.sensor_fit = "HORIZONTAL"
        cam_data.dof.use_dof = True
        cam_data.dof.aperture_fstop = fstop
        cam_data.dof.focus_distance = ray.length

        marker = next((m for m in scene.timeline_markers if m.frame == frame), None)
        if marker is None:
            marker = scene.timeline_markers.new(title, frame=frame)
        else:
            marker.name = title
        marker.camera = cam_obj
    return added


# ---------------------------------------------------------------------------
# 对外主入口 apply() 与独立 CLI main()
# ---------------------------------------------------------------------------


def apply(scene, maps_dir=None, add_cameras=True):
    """在当前场景原地精修 35 个桌面电子设备与线缆部件，返回精简统计字典。"""
    _ = maps_dir  # 键盘遮罩在内存生成并打包，不额外落盘贴图。
    pal = _build_palette()

    # 1. 两台轻薄铝合金笔记本电脑
    layout = list(_key_layout())
    _print_key_legends(pal["keycap"], layout)
    keys_01 = _refine_laptop(1, pal, layout)
    keys_02 = _refine_laptop(2, pal, layout)

    # 2. 4 只流线人体工学鼠标与 3.5 mm 包边鼠标垫
    _build_ergo_mouse(bpy.data.objects["无线鼠标 01"], pal, "mouse_black", (-1.43, 4.83, Z_BLUE_MAT), rot_z_deg=-12.0)
    _build_ergo_mouse(bpy.data.objects["无线鼠标 02"], pal, "mouse_graphite", (-1.236, 6.51, Z_ISLAND), rot_z_deg=170.0)
    _build_ergo_mouse(bpy.data.objects["无线鼠标 03"], pal, "mouse_black", (-2.23, 6.52, Z_ISLAND), rot_z_deg=14.0)
    _build_mousepad(bpy.data.objects["鼠标垫"], pal)
    _build_ergo_mouse(bpy.data.objects["维修鼠标"], pal, "mouse_silver", (-3.144, 3.92, Z_MOUSEPAD_TOP), rot_z_deg=-84.0)

    # 3. 插线板、GaN 充电头、手机与双理线口
    _build_power_strip(pal)
    _build_gan_charger(bpy.data.objects["充电器 01"], pal, (-1.683, 5.59, 0.7780), (0.042, 0.050, 0.078), "gan_dark", (0.0, 0.012))
    _build_gan_charger(bpy.data.objects["充电器 02"], pal, (-1.608, 5.59, 0.7780), (0.040, 0.048, 0.043), "gan_white", (0.0, 0.0))
    _build_reception_charger(bpy.data.objects["接待充电头"], pal)
    _build_smartphone(bpy.data.objects["手机"], pal)
    _build_grommet(bpy.data.objects["理线口 01"], pal, (-1.60, 4.48, Z_ISLAND))
    _build_grommet(bpy.data.objects["理线口 02"], pal, (-1.60, 6.81, Z_ISLAND))

    # 4. 7 条平滑样条线缆（必须在笔记本、鼠标、插线板、充电头、手机就位后构建以精准对接端口）
    _build_all_cables(pal)

    # 5. 第 58–61 帧特写机位
    cams_added = _add_cameras(scene) if add_cameras else 0

    scene["桌面电子版"] = True
    bpy.context.view_layer.update()

    # 统计独占对象几何量
    target_objs = [
        o for o in scene.objects
        if o.type == "MESH" and (
            o.get(PATH_KEY, "").startswith("桌面电子/")
            or o.name in {"维修鼠标", "鼠标垫", "接待充电头", "接待电源线"}
        )
    ]
    return {
        "objects_refined": len(target_objs),
        "total_verts": sum(len(o.data.vertices) for o in target_objs),
        "total_polys": sum(len(o.data.polygons) for o in target_objs),
        "laptop_keys": [keys_01, keys_02],
        "cameras_added": cams_added,
        "materials_created": sum(1 for m in bpy.data.materials if m.name.startswith(MAT_PREFIX)),
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--out", type=Path, required=True, help="输出目录（绝不覆盖已有工程）")
    args = parser.parse_args(sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else [])

    scene = bpy.context.scene
    if scene.get("桌面电子版"):
        parser.error("当前工程已应用桌面电子版，请使用只读基线 Wushan-Zhanguan-Sofa.blend")

    out_dir = args.out.resolve()
    target = out_dir / "Wushan-Zhanguan-Electronics.blend"
    if target.exists():
        parser.error(f"目标文件已存在，拒绝覆盖: {target}")

    stats = apply(scene, maps_dir=None, add_cameras=True)
    out_dir.mkdir(parents=True, exist_ok=True)
    bpy.ops.wm.save_as_mainfile(filepath=str(target), compress=True)
    print(f"[electronics] 已保存: {target} | 统计: {stats}", flush=True)


if __name__ == "__main__":
    main()

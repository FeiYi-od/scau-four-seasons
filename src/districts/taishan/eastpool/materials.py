# SPDX-License-Identifier: GPL-3.0-only
"""泰山 TS-009/TS-010 东区游泳场与更衣室看台纯程序化 PBR 材质库（Round 2 精细校准，零外部贴图）。"""
from __future__ import annotations
import bpy


def srgb_to_linear(hex_str: str) -> tuple[float, float, float, float]:
    h = hex_str.lstrip("#")
    vals = []
    for i in (0, 2, 4):
        c = int(h[i:i + 2], 16) / 255.0
        vals.append(c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4)
    return (vals[0], vals[1], vals[2], 1.0)


def _new_mat(name: str) -> tuple[bpy.types.Material, bpy.types.NodeTree, bpy.types.Node]:
    mat = bpy.data.materials.get(name)
    if mat is None:
        mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    out.location = (960, 0)
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.location = (620, 0)
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    return mat, nt, bsdf


def _build_simple(
    name: str,
    hex_color: str,
    roughness: float = 0.55,
    metallic: float = 0.0,
    specular: float = 0.35,
    noise_scale: float = 0.0,
    noise_spread: float = 0.10,
    bump_strength: float = 0.0,
) -> bpy.types.Material:
    mat, nt, bsdf = _new_mat(name)
    base = srgb_to_linear(hex_color)
    bsdf.inputs["Base Color"].default_value = base
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic
    if "Specular IOR Level" in bsdf.inputs:
        bsdf.inputs["Specular IOR Level"].default_value = specular

    if noise_scale > 0.0:
        tc = nt.nodes.new("ShaderNodeTexCoord")
        n = nt.nodes.new("ShaderNodeTexNoise")
        n.inputs["Scale"].default_value = noise_scale
        n.inputs["Detail"].default_value = 4.5
        n.inputs["Roughness"].default_value = 0.65
        nt.links.new(tc.outputs["Object"], n.inputs["Vector"])

        ramp = nt.nodes.new("ShaderNodeValToRGB")
        a, b = ramp.color_ramp.elements
        a.position, b.position = 0.22, 0.80
        a.color = (base[0] * (1.0 - noise_spread), base[1] * (1.0 - noise_spread), base[2] * (1.0 - noise_spread), 1.0)
        b.color = (min(1.0, base[0] * (1.0 + noise_spread)), min(1.0, base[1] * (1.0 + noise_spread)), min(1.0, base[2] * (1.0 + noise_spread)), 1.0)
        nt.links.new(n.outputs["Fac"], ramp.inputs["Fac"])
        nt.links.new(ramp.outputs["Color"], bsdf.inputs["Base Color"])

        if bump_strength > 0.0:
            bump = nt.nodes.new("ShaderNodeBump")
            bump.inputs["Strength"].default_value = bump_strength
            bump.inputs["Distance"].default_value = 0.006
            nt.links.new(n.outputs["Fac"], bump.inputs["Height"])
            nt.links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])
    return mat


def _build_pool_water() -> bpy.types.Material:
    """清澈露天泳池物理折射水体（IOR 1.333 + 双尺度微风波纹 + 饱和天青折射色调，还原 271.jpg 夏日蔚蓝泳池）。"""
    mat, nt, bsdf = _new_mat("TS_Pool · 泳池折射水体")
    bsdf.inputs["Base Color"].default_value = srgb_to_linear("#7FD9F6")
    bsdf.inputs["Roughness"].default_value = 0.036
    bsdf.inputs["IOR"].default_value = 1.333
    if "Transmission Weight" in bsdf.inputs:
        bsdf.inputs["Transmission Weight"].default_value = 0.90
    if "Specular IOR Level" in bsdf.inputs:
        bsdf.inputs["Specular IOR Level"].default_value = 0.48
    if "Coat Weight" in bsdf.inputs:
        bsdf.inputs["Coat Weight"].default_value = 0.28
        bsdf.inputs["Coat Roughness"].default_value = 0.025

    tc = nt.nodes.new("ShaderNodeTexCoord")
    n1 = nt.nodes.new("ShaderNodeTexNoise")
    n1.inputs["Scale"].default_value = 2.0
    n1.inputs["Detail"].default_value = 4.0
    n1.inputs["Roughness"].default_value = 0.45
    nt.links.new(tc.outputs["Object"], n1.inputs["Vector"])

    n2 = nt.nodes.new("ShaderNodeTexNoise")
    n2.inputs["Scale"].default_value = 7.2
    n2.inputs["Detail"].default_value = 3.0
    n2.inputs["Roughness"].default_value = 0.52
    nt.links.new(tc.outputs["Object"], n2.inputs["Vector"])

    mix_h = nt.nodes.new("ShaderNodeMath")
    mix_h.operation = "MULTIPLY_ADD"
    mix_h.inputs[1].default_value = 0.65
    nt.links.new(n1.outputs["Fac"], mix_h.inputs[0])

    s2 = nt.nodes.new("ShaderNodeMath")
    s2.operation = "MULTIPLY"
    s2.inputs[1].default_value = 0.35
    nt.links.new(n2.outputs["Fac"], s2.inputs[0])
    nt.links.new(s2.outputs[0], mix_h.inputs[2])

    bump = nt.nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = 0.16
    bump.inputs["Distance"].default_value = 0.016
    nt.links.new(mix_h.outputs[0], bump.inputs["Height"])
    nt.links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])
    return mat


def _build_pool_mosaic(name: str, hex_a: str, hex_b: str, hex_grout: str) -> bpy.types.Material:
    """水下 25 cm 泳池瓷砖（深化钴蓝/天青饱和度 + 微妙焦散明暗，避免强日光洗白）。"""
    mat, nt, bsdf = _new_mat(name)
    tc = nt.nodes.new("ShaderNodeTexCoord")

    brick = nt.nodes.new("ShaderNodeTexBrick")
    brick.offset = 0.0
    brick.inputs["Color1"].default_value = srgb_to_linear(hex_a)
    brick.inputs["Color2"].default_value = srgb_to_linear(hex_b)
    brick.inputs["Mortar"].default_value = srgb_to_linear(hex_grout)
    brick.inputs["Scale"].default_value = 1.0
    brick.inputs["Mortar Size"].default_value = 0.009
    brick.inputs["Mortar Smooth"].default_value = 0.15
    brick.inputs["Brick Width"].default_value = 0.25
    brick.inputs["Row Height"].default_value = 0.25
    nt.links.new(tc.outputs["Object"], brick.inputs["Vector"])

    vor = nt.nodes.new("ShaderNodeTexVoronoi")
    vor.feature = "DISTANCE_TO_EDGE"
    vor.inputs["Scale"].default_value = 1.25
    nt.links.new(tc.outputs["Object"], vor.inputs["Vector"])

    caustic_map = nt.nodes.new("ShaderNodeMapRange")
    caustic_map.clamp = True
    caustic_map.inputs["From Min"].default_value = 0.0
    caustic_map.inputs["From Max"].default_value = 0.16
    caustic_map.inputs["To Min"].default_value = 0.16
    caustic_map.inputs["To Max"].default_value = 0.0
    nt.links.new(vor.outputs["Distance"], caustic_map.inputs["Value"])

    mix = nt.nodes.new("ShaderNodeMix")
    mix.data_type = "RGBA"
    mix.blend_type = "ADD"
    mix.inputs["B"].default_value = srgb_to_linear("#35C4F8")
    nt.links.new(caustic_map.outputs["Result"], mix.inputs["Factor"])
    nt.links.new(brick.outputs["Color"], mix.inputs["A"])
    nt.links.new(mix.outputs["Result"], bsdf.inputs["Base Color"])

    bsdf.inputs["Roughness"].default_value = 0.26
    bump = nt.nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = 0.14
    bump.inputs["Distance"].default_value = 0.003
    nt.links.new(brick.outputs["Fac"], bump.inputs["Height"])
    nt.links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])
    return mat


def _build_deck_paver() -> bpy.types.Material:
    """对照 271_zoom_southpool.jpg 的标志性大格防滑池岸地砖：2.0 m 暖灰方砖 + 0.26 m 浅米框带 + 细砾防滑凹凸。"""
    mat, nt, bsdf = _new_mat("TS_Pool · 池岸大格防滑地砖")
    tc = nt.nodes.new("ShaderNodeTexCoord")

    grid_big = nt.nodes.new("ShaderNodeTexBrick")
    grid_big.offset = 0.0
    grid_big.inputs["Color1"].default_value = srgb_to_linear("#938B81")
    grid_big.inputs["Color2"].default_value = srgb_to_linear("#9D958A")
    grid_big.inputs["Mortar"].default_value = srgb_to_linear("#CBC3B6")
    grid_big.inputs["Scale"].default_value = 1.0
    grid_big.inputs["Mortar Size"].default_value = 0.24
    grid_big.inputs["Mortar Smooth"].default_value = 0.06
    grid_big.inputs["Brick Width"].default_value = 2.00
    grid_big.inputs["Row Height"].default_value = 2.00
    nt.links.new(tc.outputs["Object"], grid_big.inputs["Vector"])

    grid_sub = nt.nodes.new("ShaderNodeTexBrick")
    grid_sub.offset = 0.0
    grid_sub.inputs["Color1"].default_value = (1.0, 1.0, 1.0, 1.0)
    grid_sub.inputs["Color2"].default_value = (0.95, 0.95, 0.95, 1.0)
    grid_sub.inputs["Mortar"].default_value = (0.76, 0.75, 0.73, 1.0)
    grid_sub.inputs["Scale"].default_value = 1.0
    grid_sub.inputs["Mortar Size"].default_value = 0.015
    grid_sub.inputs["Mortar Smooth"].default_value = 0.10
    grid_sub.inputs["Brick Width"].default_value = 0.50
    grid_sub.inputs["Row Height"].default_value = 0.50
    nt.links.new(tc.outputs["Object"], grid_sub.inputs["Vector"])

    n_wear = nt.nodes.new("ShaderNodeTexNoise")
    n_wear.inputs["Scale"].default_value = 0.24
    n_wear.inputs["Detail"].default_value = 5.0
    n_wear.inputs["Roughness"].default_value = 0.65
    nt.links.new(tc.outputs["Object"], n_wear.inputs["Vector"])

    mul_sub = nt.nodes.new("ShaderNodeMix")
    mul_sub.data_type = "RGBA"
    mul_sub.blend_type = "MULTIPLY"
    mul_sub.inputs["Factor"].default_value = 0.52
    nt.links.new(grid_big.outputs["Color"], mul_sub.inputs["A"])
    nt.links.new(grid_sub.outputs["Color"], mul_sub.inputs["B"])

    w_map = nt.nodes.new("ShaderNodeMapRange")
    w_map.clamp = True
    w_map.inputs["From Min"].default_value = 0.34
    w_map.inputs["From Max"].default_value = 0.72
    w_map.inputs["To Min"].default_value = 0.0
    w_map.inputs["To Max"].default_value = 0.24
    nt.links.new(n_wear.outputs["Fac"], w_map.inputs["Value"])

    mul_wear = nt.nodes.new("ShaderNodeMix")
    mul_wear.data_type = "RGBA"
    mul_wear.blend_type = "MULTIPLY"
    mul_wear.inputs["B"].default_value = srgb_to_linear("#6A635A")
    nt.links.new(w_map.outputs["Result"], mul_wear.inputs["Factor"])
    nt.links.new(mul_sub.outputs["Result"], mul_wear.inputs["A"])
    nt.links.new(mul_wear.outputs["Result"], bsdf.inputs["Base Color"])

    bsdf.inputs["Roughness"].default_value = 0.78
    if "Specular IOR Level" in bsdf.inputs:
        bsdf.inputs["Specular IOR Level"].default_value = 0.24

    bump = nt.nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = 0.26
    bump.inputs["Distance"].default_value = 0.005
    nt.links.new(grid_sub.outputs["Fac"], bump.inputs["Height"])
    nt.links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])
    return mat


def _build_bleacher_concrete() -> bpy.types.Material:
    """对照 271_grandstand_crop.jpg 的华南露天风化混凝土坐阶：暖灰泛白晒痕 + 深灰青苔雨渍斑块（避免死黑）。"""
    mat, nt, bsdf = _new_mat("TS_Pool · 看台风化混凝土坐阶")
    tc = nt.nodes.new("ShaderNodeTexCoord")

    # 沿看台坡向与长向的非均匀日晒雨淋斑块
    v_str = nt.nodes.new("ShaderNodeVectorMath")
    v_str.operation = "MULTIPLY"
    v_str.inputs[1].default_value = (0.65, 0.28, 1.15)
    nt.links.new(tc.outputs["Object"], v_str.inputs[0])

    n_macro = nt.nodes.new("ShaderNodeTexNoise")
    n_macro.inputs["Scale"].default_value = 0.45
    n_macro.inputs["Detail"].default_value = 6.5
    n_macro.inputs["Roughness"].default_value = 0.72
    nt.links.new(v_str.outputs["Vector"], n_macro.inputs["Vector"])

    n_streak = nt.nodes.new("ShaderNodeTexNoise")
    n_streak.inputs["Scale"].default_value = 2.6
    n_streak.inputs["Detail"].default_value = 4.0
    n_streak.inputs["Roughness"].default_value = 0.65
    nt.links.new(tc.outputs["Object"], n_streak.inputs["Vector"])

    n_fine = nt.nodes.new("ShaderNodeTexNoise")
    n_fine.inputs["Scale"].default_value = 18.0
    n_fine.inputs["Detail"].default_value = 5.0
    n_fine.inputs["Roughness"].default_value = 0.76
    nt.links.new(tc.outputs["Object"], n_fine.inputs["Vector"])

    # 混合宏观斑块与细碎雨痕
    comb_fac = nt.nodes.new("ShaderNodeMath")
    comb_fac.operation = "MULTIPLY_ADD"
    comb_fac.inputs[1].default_value = 0.72
    nt.links.new(n_macro.outputs["Fac"], comb_fac.inputs[0])

    s_part = nt.nodes.new("ShaderNodeMath")
    s_part.operation = "MULTIPLY"
    s_part.inputs[1].default_value = 0.28
    nt.links.new(n_streak.outputs["Fac"], s_part.inputs[0])
    nt.links.new(s_part.outputs[0], comb_fac.inputs[2])

    ramp = nt.nodes.new("ShaderNodeValToRGB")
    e0, e1 = ramp.color_ramp.elements
    e0.position = 0.30
    e0.color = srgb_to_linear("#56564E")  # 深灰暗青苔雨渍
    e1.position = 0.74
    e1.color = srgb_to_linear("#99958A")  # 日晒风化浅暖灰水泥
    em = ramp.color_ramp.elements.new(0.52)
    em.color = srgb_to_linear("#76746A")  # 中灰风化面
    nt.links.new(comb_fac.outputs[0], ramp.inputs["Fac"])
    nt.links.new(ramp.outputs["Color"], bsdf.inputs["Base Color"])

    bsdf.inputs["Roughness"].default_value = 0.90
    if "Specular IOR Level" in bsdf.inputs:
        bsdf.inputs["Specular IOR Level"].default_value = 0.16

    bump = nt.nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = 0.34
    bump.inputs["Distance"].default_value = 0.008
    nt.links.new(n_fine.outputs["Fac"], bump.inputs["Height"])
    nt.links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])
    return mat


def _build_white_plaster() -> bpy.types.Material:
    """看台端墙、通道箱与后女儿墙白色抹灰混凝土（适度压暗高光并加入岭南竖向雨渍与建筑分格缝）。"""
    mat, nt, bsdf = _new_mat("TS_Pool · 看台白色抹灰墙")
    tc = nt.nodes.new("ShaderNodeTexCoord")

    v_rain = nt.nodes.new("ShaderNodeVectorMath")
    v_rain.operation = "MULTIPLY"
    v_rain.inputs[1].default_value = (1.5, 1.5, 0.22)
    nt.links.new(tc.outputs["Object"], v_rain.inputs[0])

    n_rain = nt.nodes.new("ShaderNodeTexNoise")
    n_rain.inputs["Scale"].default_value = 0.35
    n_rain.inputs["Detail"].default_value = 5.5
    n_rain.inputs["Roughness"].default_value = 0.68
    nt.links.new(v_rain.outputs["Vector"], n_rain.inputs["Vector"])

    n_grit = nt.nodes.new("ShaderNodeTexNoise")
    n_grit.inputs["Scale"].default_value = 28.0
    n_grit.inputs["Detail"].default_value = 4.0
    nt.links.new(tc.outputs["Object"], n_grit.inputs["Vector"])

    ramp = nt.nodes.new("ShaderNodeValToRGB")
    e0, e1 = ramp.color_ramp.elements
    e0.position = 0.28
    e0.color = srgb_to_linear("#A7A9A1")
    e1.position = 0.76
    e1.color = srgb_to_linear("#CFCFC8")
    nt.links.new(n_rain.outputs["Fac"], ramp.inputs["Fac"])
    nt.links.new(ramp.outputs["Color"], bsdf.inputs["Base Color"])

    bsdf.inputs["Roughness"].default_value = 0.84
    if "Specular IOR Level" in bsdf.inputs:
        bsdf.inputs["Specular IOR Level"].default_value = 0.16

    bump = nt.nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = 0.22
    bump.inputs["Distance"].default_value = 0.004
    nt.links.new(n_grit.outputs["Fac"], bump.inputs["Height"])
    nt.links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])
    return mat


def _build_rubble_stone() -> bpy.types.Material:
    """对照 271_north_pool_crop.jpg 与 sheet-01.jpg 的真实花岗岩乱毛石砌挡土墙（噪声扭曲 + 水平扁石块 + 粗粒凹凸）。"""
    mat, nt, bsdf = _new_mat("TS_Pool · 块石毛石挡土墙")
    tc = nt.nodes.new("ShaderNodeTexCoord")
    sep = nt.nodes.new("ShaderNodeSeparateXYZ")
    nt.links.new(tc.outputs["Object"], sep.inputs["Vector"])

    add_xy = nt.nodes.new("ShaderNodeMath")
    add_xy.operation = "ADD"
    nt.links.new(sep.outputs["X"], add_xy.inputs[0])
    nt.links.new(sep.outputs["Y"], add_xy.inputs[1])

    # 水平略拉宽（0.72）使毛石呈自然卧砌分层感，绝无竖向拉伸
    sx = nt.nodes.new("ShaderNodeMath")
    sx.operation = "MULTIPLY"
    sx.inputs[1].default_value = 0.72
    nt.links.new(add_xy.outputs[0], sx.inputs[0])

    sz = nt.nodes.new("ShaderNodeMath")
    sz.operation = "MULTIPLY"
    sz.inputs[1].default_value = 1.35
    nt.links.new(sep.outputs["Z"], sz.inputs[0])

    comb = nt.nodes.new("ShaderNodeCombineXYZ")
    nt.links.new(sx.outputs[0], comb.inputs["X"])
    nt.links.new(sz.outputs[0], comb.inputs["Y"])

    # 噪声微扭曲坐标，打破几何多边形生硬感
    n_warp = nt.nodes.new("ShaderNodeTexNoise")
    n_warp.inputs["Scale"].default_value = 2.6
    n_warp.inputs["Detail"].default_value = 4.0
    nt.links.new(comb.outputs["Vector"], n_warp.inputs["Vector"])

    mix_vec = nt.nodes.new("ShaderNodeMix")
    mix_vec.data_type = "VECTOR"
    mix_vec.inputs["Factor"].default_value = 0.085
    nt.links.new(comb.outputs["Vector"], mix_vec.inputs["A"])
    nt.links.new(n_warp.outputs["Color"], mix_vec.inputs["B"])

    vor_col = nt.nodes.new("ShaderNodeTexVoronoi")
    vor_col.feature = "F1"
    vor_col.inputs["Scale"].default_value = 3.6
    vor_col.inputs["Randomness"].default_value = 0.85
    nt.links.new(mix_vec.outputs["Result"], vor_col.inputs["Vector"])

    vor_edge = nt.nodes.new("ShaderNodeTexVoronoi")
    vor_edge.feature = "DISTANCE_TO_EDGE"
    vor_edge.inputs["Scale"].default_value = 3.6
    vor_edge.inputs["Randomness"].default_value = 0.85
    nt.links.new(mix_vec.outputs["Result"], vor_edge.inputs["Vector"])

    # 细碎花岗岩矿粒肌理
    n_grain = nt.nodes.new("ShaderNodeTexNoise")
    n_grain.inputs["Scale"].default_value = 24.0
    n_grain.inputs["Detail"].default_value = 6.0
    n_grain.inputs["Roughness"].default_value = 0.72
    nt.links.new(tc.outputs["Object"], n_grain.inputs["Vector"])

    stone_ramp = nt.nodes.new("ShaderNodeValToRGB")
    a, b = stone_ramp.color_ramp.elements
    a.position, a.color = 0.12, srgb_to_linear("#4D4C47")
    b.position, b.color = 0.88, srgb_to_linear("#898377")
    mid = stone_ramp.color_ramp.elements.new(0.50)
    mid.color = srgb_to_linear("#6B675E")
    nt.links.new(vor_col.outputs["Color"], stone_ramp.inputs["Fac"])

    mul_grain = nt.nodes.new("ShaderNodeMix")
    mul_grain.data_type = "RGBA"
    mul_grain.blend_type = "MULTIPLY"
    mul_grain.inputs["Factor"].default_value = 0.34
    nt.links.new(stone_ramp.outputs["Color"], mul_grain.inputs["A"])
    nt.links.new(n_grain.outputs["Color"], mul_grain.inputs["B"])

    mortar_mask = nt.nodes.new("ShaderNodeMapRange")
    mortar_mask.clamp = True
    mortar_mask.inputs["From Min"].default_value = 0.018
    mortar_mask.inputs["From Max"].default_value = 0.060
    mortar_mask.inputs["To Min"].default_value = 0.0
    mortar_mask.inputs["To Max"].default_value = 1.0
    nt.links.new(vor_edge.outputs["Distance"], mortar_mask.inputs["Value"])

    mix = nt.nodes.new("ShaderNodeMix")
    mix.data_type = "RGBA"
    mix.inputs["A"].default_value = srgb_to_linear("#4B4A45")
    nt.links.new(mortar_mask.outputs["Result"], mix.inputs["Factor"])
    nt.links.new(mul_grain.outputs["Result"], mix.inputs["B"])
    nt.links.new(mix.outputs["Result"], bsdf.inputs["Base Color"])

    bsdf.inputs["Roughness"].default_value = 0.90
    if "Specular IOR Level" in bsdf.inputs:
        bsdf.inputs["Specular IOR Level"].default_value = 0.18

    h_comb = nt.nodes.new("ShaderNodeMath")
    h_comb.operation = "MULTIPLY_ADD"
    h_comb.inputs[1].default_value = 0.72
    nt.links.new(mortar_mask.outputs["Result"], h_comb.inputs[0])
    g_part = nt.nodes.new("ShaderNodeMath")
    g_part.operation = "MULTIPLY"
    g_part.inputs[1].default_value = 0.28
    nt.links.new(n_grain.outputs["Fac"], g_part.inputs[0])
    nt.links.new(g_part.outputs[0], h_comb.inputs[2])

    bump = nt.nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = 0.58
    bump.inputs["Distance"].default_value = 0.022
    nt.links.new(h_comb.outputs[0], bump.inputs["Height"])
    nt.links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])
    return mat


def _build_teal_tile() -> bpy.types.Material:
    """对照 271_zoom_center.jpg 更衣室入池门廊青蓝釉面墙砖（30×15 cm 细缝瓷砖）。"""
    mat, nt, bsdf = _new_mat("TS_Pool · 更衣室青蓝釉面瓷砖")
    tc = nt.nodes.new("ShaderNodeTexCoord")
    sep = nt.nodes.new("ShaderNodeSeparateXYZ")
    nt.links.new(tc.outputs["Object"], sep.inputs["Vector"])
    add_xy = nt.nodes.new("ShaderNodeMath")
    add_xy.operation = "ADD"
    nt.links.new(sep.outputs["X"], add_xy.inputs[0])
    nt.links.new(sep.outputs["Y"], add_xy.inputs[1])
    comb = nt.nodes.new("ShaderNodeCombineXYZ")
    nt.links.new(add_xy.outputs[0], comb.inputs["X"])
    nt.links.new(sep.outputs["Z"], comb.inputs["Y"])

    brick = nt.nodes.new("ShaderNodeTexBrick")
    brick.offset = 0.0
    brick.inputs["Color1"].default_value = srgb_to_linear("#167678")
    brick.inputs["Color2"].default_value = srgb_to_linear("#1C8587")
    brick.inputs["Mortar"].default_value = srgb_to_linear("#A6C4C4")
    brick.inputs["Scale"].default_value = 1.0
    brick.inputs["Mortar Size"].default_value = 0.005
    brick.inputs["Mortar Smooth"].default_value = 0.10
    brick.inputs["Brick Width"].default_value = 0.30
    brick.inputs["Row Height"].default_value = 0.15
    nt.links.new(comb.outputs["Vector"], brick.inputs["Vector"])

    nt.links.new(brick.outputs["Color"], bsdf.inputs["Base Color"])
    bsdf.inputs["Roughness"].default_value = 0.22
    if "Specular IOR Level" in bsdf.inputs:
        bsdf.inputs["Specular IOR Level"].default_value = 0.50
    bump = nt.nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = 0.16
    bump.inputs["Distance"].default_value = 0.003
    nt.links.new(brick.outputs["Fac"], bump.inputs["Height"])
    nt.links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])
    return mat


def _build_fence_mesh() -> bpy.types.Material:
    """对照 sheet02_frames12/34.jpg 的精细体育场黑色细丝围网（细丝 4 mm、网孔 60 mm，轻盈通透不挡视野）。"""
    mat, nt, bsdf = _new_mat("TS_Pool · 黑色钢丝围网")
    tc = nt.nodes.new("ShaderNodeTexCoord")
    sep = nt.nodes.new("ShaderNodeSeparateXYZ")
    nt.links.new(tc.outputs["Object"], sep.inputs["Vector"])

    add_xy = nt.nodes.new("ShaderNodeMath")
    add_xy.operation = "ADD"
    nt.links.new(sep.outputs["X"], add_xy.inputs[0])
    nt.links.new(sep.outputs["Y"], add_xy.inputs[1])

    comb = nt.nodes.new("ShaderNodeCombineXYZ")
    nt.links.new(add_xy.outputs[0], comb.inputs["X"])
    nt.links.new(sep.outputs["Z"], comb.inputs["Y"])

    brick = nt.nodes.new("ShaderNodeTexBrick")
    brick.offset = 0.0
    brick.inputs["Color1"].default_value = (0.0, 0.0, 0.0, 1.0)
    brick.inputs["Color2"].default_value = (0.0, 0.0, 0.0, 1.0)
    brick.inputs["Mortar"].default_value = (1.0, 1.0, 1.0, 1.0)
    brick.inputs["Scale"].default_value = 1.0
    brick.inputs["Mortar Size"].default_value = 0.0042
    brick.inputs["Mortar Smooth"].default_value = 0.008
    brick.inputs["Brick Width"].default_value = 0.062
    brick.inputs["Row Height"].default_value = 0.062
    nt.links.new(comb.outputs["Vector"], brick.inputs["Vector"])

    bsdf.inputs["Base Color"].default_value = srgb_to_linear("#23292D")
    bsdf.inputs["Metallic"].default_value = 0.55
    bsdf.inputs["Roughness"].default_value = 0.48
    nt.links.new(brick.outputs["Fac"], bsdf.inputs["Alpha"])
    return mat


def _build_shade_green() -> bpy.types.Material:
    """对照 sheet02_frames12.jpg 紫荆路侧围网下段深翠绿半透遮阳防窥网。"""
    mat, nt, bsdf = _new_mat("TS_Pool · 临街深绿防窥网")
    bsdf.inputs["Base Color"].default_value = srgb_to_linear("#196B50")
    bsdf.inputs["Roughness"].default_value = 0.78
    bsdf.inputs["Alpha"].default_value = 0.74
    if "Specular IOR Level" in bsdf.inputs:
        bsdf.inputs["Specular IOR Level"].default_value = 0.12
    return mat


def _build_glass() -> bpy.types.Material:
    """更衣室大门与高窗清透钢化玻璃（菲涅耳适度反射，透见内部青蓝门厅）。"""
    mat, nt, bsdf = _new_mat("TS_Pool · 门厅钢化玻璃")
    bsdf.inputs["Base Color"].default_value = srgb_to_linear("#C8E0E4")
    bsdf.inputs["Roughness"].default_value = 0.045
    bsdf.inputs["IOR"].default_value = 1.50
    if "Transmission Weight" in bsdf.inputs:
        bsdf.inputs["Transmission Weight"].default_value = 0.80
    bsdf.inputs["Alpha"].default_value = 0.34
    return mat


def _build_emissive(name: str, hex_color: str, strength: float = 1.8) -> bpy.types.Material:
    mat, nt, bsdf = _new_mat(name)
    c = srgb_to_linear(hex_color)
    bsdf.inputs["Base Color"].default_value = c
    bsdf.inputs["Roughness"].default_value = 0.22
    if "Emission Color" in bsdf.inputs:
        bsdf.inputs["Emission Color"].default_value = c
        bsdf.inputs["Emission Strength"].default_value = strength
    return mat


def build_palette() -> dict[str, bpy.types.Material]:
    return {
        "pool_water": _build_pool_water(),
        "pool_tile_blue": _build_pool_mosaic("TS_Pool · 主池蓝砖马赛克", "#086DC6", "#0F7ED6", "#64BDE8"),
        "pool_tile_shallow": _build_pool_mosaic("TS_Pool · 浅池青蓝砖马赛克", "#128BC8", "#1CA0DA", "#7CCFED"),
        "pool_lane_dark": _build_simple("TS_Pool · 水底深蓝泳道标志线", "#072B54", roughness=0.28),
        "deck_paver": _build_deck_paver(),
        "pool_coping": _build_simple("TS_Pool · 池边米砂岩压顶", "#D2C3A9", roughness=0.72, noise_scale=3.2, noise_spread=0.07, bump_strength=0.18),
        "gutter_grate": _build_simple("TS_Pool · 溢流槽防滑格栅", "#888C8F", roughness=0.60, noise_scale=24.0, noise_spread=0.12, bump_strength=0.25),
        "bleacher_concrete": _build_bleacher_concrete(),
        "wall_white_plaster": _build_white_plaster(),
        "concrete_trim": _build_simple("TS_Pool · 混凝土压顶与踏步", "#AEABA1", roughness=0.80, noise_scale=4.0, noise_spread=0.10, bump_strength=0.22),
        "concrete_dark": _build_simple("TS_Pool · 深灰混凝土基座", "#575853", roughness=0.86, noise_scale=3.5, noise_spread=0.12, bump_strength=0.28),
        "rubble_stone": _build_rubble_stone(),
        "teal_tile": _build_teal_tile(),
        "interior_dark": _build_simple("TS_Pool · 更衣室室内暗影墙", "#242E30", roughness=0.86),
        "block_blue": _build_simple("TS_Pool · 出发台深蓝座体", "#1657A0", roughness=0.40, specular=0.30),
        "block_top": _build_simple("TS_Pool · 出发台防滑白面", "#DCDFE3", roughness=0.62, noise_scale=28.0, noise_spread=0.05, bump_strength=0.14),
        "digit_white": _build_simple("TS_Pool · 出发台白色立体道号", "#ECEFF2", roughness=0.55, specular=0.15),
        "rope_yellow": _build_simple("TS_Pool · 泳道线黄色浮标", "#E8C426", roughness=0.42),
        "rope_blue": _build_simple("TS_Pool · 泳道线蓝色浮标", "#1260BC", roughness=0.42),
        "rope_red": _build_simple("TS_Pool · 泳道线红色5米浮标", "#CC3428", roughness=0.42),
        "rope_white": _build_simple("TS_Pool · 泳道线白色浮标", "#E6E9EC", roughness=0.42),
        "steel_white": _build_simple("TS_Pool · 白色烤漆钢管与灯杆", "#D4D8DB", roughness=0.38, metallic=0.32),
        "steel_dark": _build_simple("TS_Pool · 深灰围网立柱与门框", "#262D32", roughness=0.44, metallic=0.48),
        "stainless": _build_simple("TS_Pool · 泳池不锈钢扶梯", "#CED3D6", roughness=0.20, metallic=0.90),
        "fence_mesh": _build_fence_mesh(),
        "shade_green": _build_shade_green(),
        "lifebuoy_orange": _build_simple("TS_Pool · 橙红救生圈", "#E04E20", roughness=0.42),
        "drain_iron": _build_simple("TS_Pool · 铸铁圆形地漏盖", "#2B2D2F", roughness=0.78, metallic=0.35, specular=0.18),
        "glass_clear": _build_glass(),
        "lamp_glass": _build_emissive("TS_Pool · 高杆投光灯发光面", "#FFFDF5", strength=1.2),
        "interior_led": _build_emissive("TS_Pool · 更衣室门厅暖白灯", "#FFF6E6", strength=2.4),
    }

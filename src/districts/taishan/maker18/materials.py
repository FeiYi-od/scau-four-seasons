# SPDX-License-Identifier: GPL-3.0-only
"""泰山 TS-012（泰山区 18 栋 · 创新创业学院 / 创客空间）纯程序化 PBR 建筑材质库。
全部基于建筑局部米制程序节点生成（含细长水平条纹面砖、塔楼灰面肌理、雨水微风化、
花岗岩块石挡墙、地面拼缝与菲涅耳透反玻璃），不使用任何外部照片贴图。
"""
from __future__ import annotations
import bpy


def srgb_to_linear(hex_str: str) -> tuple[float, float, float, float]:
    h = hex_str.lstrip("#")
    vals = []
    for i in (0, 2, 4):
        c = int(h[i:i + 2], 16) / 255.0
        vals.append(c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4)
    return (vals[0], vals[1], vals[2], 1.0)


def _new_mat(name: str) -> bpy.types.Material:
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
    return mat


def _build_tiled_wall(
    name: str,
    hex_a: str,
    hex_b: str,
    hex_mortar: str,
    brick_w: float = 0.28,
    brick_h: float = 0.072,
    mortar_size: float = 0.011,
    rough_base: float = 0.62,
    bump_strength: float = 0.34,
    weather_hex: str = "#5A4638",
    weather_amt: float = 0.24,
) -> bpy.types.Material:
    """带水平细长条纹面砖 + 微弱砖差 + 垂直雨水微风化的程序化外墙材质（四面立面均水平成行）。"""
    mat = _new_mat(name)
    nt = mat.node_tree
    bsdf = next(n for n in nt.nodes if n.type == "BSDF_PRINCIPLED")

    tc = nt.nodes.new("ShaderNodeTexCoord")
    tc.location = (-1040, 0)

    sep = nt.nodes.new("ShaderNodeSeparateXYZ")
    sep.location = (-820, 140)
    nt.links.new(tc.outputs["Object"], sep.inputs["Vector"])

    # (x + y, z) 投射保证西、南、北、东斜四个立面全部呈水平长条砖行，绝无竖向拉伸
    add_xy = nt.nodes.new("ShaderNodeMath")
    add_xy.operation = "ADD"
    add_xy.location = (-600, 220)
    nt.links.new(sep.outputs["X"], add_xy.inputs[0])
    nt.links.new(sep.outputs["Y"], add_xy.inputs[1])

    comb = nt.nodes.new("ShaderNodeCombineXYZ")
    comb.location = (-380, 200)
    nt.links.new(add_xy.outputs[0], comb.inputs["X"])
    nt.links.new(sep.outputs["Z"], comb.inputs["Y"])

    brick = nt.nodes.new("ShaderNodeTexBrick")
    brick.location = (-140, 220)
    brick.offset = 0.5
    brick.offset_frequency = 2
    brick.squash = 1.0
    brick.inputs["Color1"].default_value = srgb_to_linear(hex_a)
    brick.inputs["Color2"].default_value = srgb_to_linear(hex_b)
    brick.inputs["Mortar"].default_value = srgb_to_linear(hex_mortar)
    brick.inputs["Scale"].default_value = 1.0
    brick.inputs["Mortar Size"].default_value = mortar_size
    brick.inputs["Mortar Smooth"].default_value = 0.20
    brick.inputs["Bias"].default_value = 0.0
    brick.inputs["Brick Width"].default_value = brick_w
    brick.inputs["Row Height"].default_value = brick_h
    nt.links.new(comb.outputs["Vector"], brick.inputs["Vector"])

    # 垂直雨水微渍与大尺度色温微变
    vec_mul = nt.nodes.new("ShaderNodeVectorMath")
    vec_mul.operation = "MULTIPLY"
    vec_mul.location = (-800, -140)
    vec_mul.inputs[1].default_value = (1.5, 1.5, 0.30)
    nt.links.new(tc.outputs["Object"], vec_mul.inputs[0])

    n_broad = nt.nodes.new("ShaderNodeTexNoise")
    n_broad.location = (-580, -140)
    n_broad.inputs["Scale"].default_value = 0.26
    n_broad.inputs["Detail"].default_value = 5.0
    n_broad.inputs["Roughness"].default_value = 0.65
    nt.links.new(vec_mul.outputs["Vector"], n_broad.inputs["Vector"])

    n_fine = nt.nodes.new("ShaderNodeTexNoise")
    n_fine.location = (-580, -360)
    n_fine.inputs["Scale"].default_value = 32.0
    n_fine.inputs["Detail"].default_value = 3.5
    nt.links.new(tc.outputs["Object"], n_fine.inputs["Vector"])

    ramp = nt.nodes.new("ShaderNodeMapRange")
    ramp.location = (-340, -140)
    ramp.clamp = True
    ramp.inputs["From Min"].default_value = 0.34
    ramp.inputs["From Max"].default_value = 0.70
    ramp.inputs["To Min"].default_value = 0.0
    ramp.inputs["To Max"].default_value = weather_amt
    nt.links.new(n_broad.outputs["Fac"], ramp.inputs["Value"])

    mix_col = nt.nodes.new("ShaderNodeMix")
    mix_col.data_type = "RGBA"
    mix_col.blend_type = "MULTIPLY"
    mix_col.location = (200, 180)
    mix_col.inputs["B"].default_value = srgb_to_linear(weather_hex)
    nt.links.new(ramp.outputs["Result"], mix_col.inputs["Factor"])
    nt.links.new(brick.outputs["Color"], mix_col.inputs["A"])
    nt.links.new(mix_col.outputs["Result"], bsdf.inputs["Base Color"])

    r_map = nt.nodes.new("ShaderNodeMapRange")
    r_map.location = (200, -40)
    r_map.clamp = True
    r_map.inputs["From Min"].default_value = 0.25
    r_map.inputs["From Max"].default_value = 0.75
    r_map.inputs["To Min"].default_value = max(0.30, rough_base - 0.10)
    r_map.inputs["To Max"].default_value = min(0.92, rough_base + 0.14)
    nt.links.new(n_fine.outputs["Fac"], r_map.inputs["Value"])
    nt.links.new(r_map.outputs["Result"], bsdf.inputs["Roughness"])

    h_mix = nt.nodes.new("ShaderNodeMath")
    h_mix.operation = "MULTIPLY_ADD"
    h_mix.location = (60, -260)
    h_mix.inputs[1].default_value = 0.78
    nt.links.new(brick.outputs["Fac"], h_mix.inputs[0])

    f_scale = nt.nodes.new("ShaderNodeMath")
    f_scale.operation = "MULTIPLY"
    f_scale.location = (-160, -340)
    f_scale.inputs[1].default_value = 0.22
    nt.links.new(n_fine.outputs["Fac"], f_scale.inputs[0])
    nt.links.new(f_scale.outputs[0], h_mix.inputs[2])

    bump = nt.nodes.new("ShaderNodeBump")
    bump.location = (340, -240)
    bump.inputs["Strength"].default_value = bump_strength
    bump.inputs["Distance"].default_value = 0.005
    nt.links.new(h_mix.outputs[0], bump.inputs["Height"])
    nt.links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])
    return mat


def _build_stone(
    name: str,
    hex_base: str,
    hex_dark: str,
    tile_w: float = 0.60,
    tile_h: float = 0.60,
    rough: float = 0.68,
    bump_s: float = 0.28,
    use_grid: bool = True,
    vertical_wall: bool = False,
) -> bpy.types.Material:
    """水平铺装或竖向挡土块石程序材质。vertical_wall=True 时按 (x+y, z) 投射杜绝竖向拉伸。"""
    mat = _new_mat(name)
    nt = mat.node_tree
    bsdf = next(n for n in nt.nodes if n.type == "BSDF_PRINCIPLED")

    tc = nt.nodes.new("ShaderNodeTexCoord")
    tc.location = (-980, 0)

    n1 = nt.nodes.new("ShaderNodeTexNoise")
    n1.location = (-620, 160)
    n1.inputs["Scale"].default_value = 1.4
    n1.inputs["Detail"].default_value = 5.5
    n1.inputs["Roughness"].default_value = 0.65
    nt.links.new(tc.outputs["Object"], n1.inputs["Vector"])

    n2 = nt.nodes.new("ShaderNodeTexNoise")
    n2.location = (-620, -140)
    n2.inputs["Scale"].default_value = 36.0
    n2.inputs["Detail"].default_value = 4.0
    nt.links.new(tc.outputs["Object"], n2.inputs["Vector"])

    c_mix = nt.nodes.new("ShaderNodeMix")
    c_mix.data_type = "RGBA"
    c_mix.location = (-260, 180)
    c_mix.inputs["A"].default_value = srgb_to_linear(hex_base)
    c_mix.inputs["B"].default_value = srgb_to_linear(hex_dark)
    nt.links.new(n1.outputs["Fac"], c_mix.inputs["Factor"])

    if use_grid:
        if vertical_wall:
            sep = nt.nodes.new("ShaderNodeSeparateXYZ")
            sep.location = (-780, -340)
            nt.links.new(tc.outputs["Object"], sep.inputs["Vector"])
            add_xy = nt.nodes.new("ShaderNodeMath")
            add_xy.operation = "ADD"
            add_xy.location = (-600, -340)
            nt.links.new(sep.outputs["X"], add_xy.inputs[0])
            nt.links.new(sep.outputs["Y"], add_xy.inputs[1])
            comb = nt.nodes.new("ShaderNodeCombineXYZ")
            comb.location = (-420, -340)
            nt.links.new(add_xy.outputs[0], comb.inputs["X"])
            nt.links.new(sep.outputs["Z"], comb.inputs["Y"])
            grid_vec = comb.outputs["Vector"]
        else:
            grid_vec = tc.outputs["Object"]

        br = nt.nodes.new("ShaderNodeTexBrick")
        br.location = (-220, -160)
        br.offset = 0.5 if vertical_wall else 0.0
        br.inputs["Color1"].default_value = (1.0, 1.0, 1.0, 1.0)
        br.inputs["Color2"].default_value = (0.91, 0.91, 0.90, 1.0)
        br.inputs["Mortar"].default_value = (0.45, 0.44, 0.42, 1.0)
        br.inputs["Scale"].default_value = 1.0
        br.inputs["Brick Width"].default_value = tile_w
        br.inputs["Row Height"].default_value = tile_h
        br.inputs["Mortar Size"].default_value = 0.012 if vertical_wall else 0.009
        nt.links.new(grid_vec, br.inputs["Vector"])

        mul = nt.nodes.new("ShaderNodeMix")
        mul.data_type = "RGBA"
        mul.blend_type = "MULTIPLY"
        mul.location = (100, 160)
        mul.inputs["Factor"].default_value = 0.78
        nt.links.new(c_mix.outputs["Result"], mul.inputs["A"])
        nt.links.new(br.outputs["Color"], mul.inputs["B"])

        # 竖向挡土墙增加底部靠近草地与路缘的潮湿积尘压暗
        if vertical_wall:
            sep_z = nt.nodes.new("ShaderNodeSeparateXYZ")
            sep_z.location = (-220, 360)
            nt.links.new(tc.outputs["Object"], sep_z.inputs["Vector"])
            damp = nt.nodes.new("ShaderNodeMapRange")
            damp.location = (20, 360)
            damp.clamp = True
            damp.inputs["From Min"].default_value = -5.2
            damp.inputs["From Max"].default_value = -2.2
            damp.inputs["To Min"].default_value = 0.34
            damp.inputs["To Max"].default_value = 0.0
            nt.links.new(sep_z.outputs["Z"], damp.inputs["Value"])
            mix_d = nt.nodes.new("ShaderNodeMix")
            mix_d.data_type = "RGBA"
            mix_d.blend_type = "MULTIPLY"
            mix_d.location = (320, 180)
            mix_d.inputs["B"].default_value = srgb_to_linear("#4E5146")
            nt.links.new(damp.outputs["Result"], mix_d.inputs["Factor"])
            nt.links.new(mul.outputs["Result"], mix_d.inputs["A"])
            nt.links.new(mix_d.outputs["Result"], bsdf.inputs["Base Color"])
        else:
            nt.links.new(mul.outputs["Result"], bsdf.inputs["Base Color"])

        h_mix = nt.nodes.new("ShaderNodeMath")
        h_mix.operation = "MULTIPLY_ADD"
        h_mix.location = (80, -220)
        h_mix.inputs[1].default_value = 0.68
        nt.links.new(br.outputs["Fac"], h_mix.inputs[0])
        h_s2 = nt.nodes.new("ShaderNodeMath")
        h_s2.operation = "MULTIPLY"
        h_s2.location = (-120, -320)
        h_s2.inputs[1].default_value = 0.32
        nt.links.new(n2.outputs["Fac"], h_s2.inputs[0])
        nt.links.new(h_s2.outputs[0], h_mix.inputs[2])
        h_src = h_mix.outputs[0]
    else:
        nt.links.new(c_mix.outputs["Result"], bsdf.inputs["Base Color"])
        h_src = n2.outputs["Fac"]

    bsdf.inputs["Roughness"].default_value = rough
    bump = nt.nodes.new("ShaderNodeBump")
    bump.location = (340, -180)
    bump.inputs["Strength"].default_value = bump_s
    bump.inputs["Distance"].default_value = 0.006
    nt.links.new(h_src, bump.inputs["Height"])
    nt.links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])
    return mat


def _build_metal(name: str, hex_col: str, metal: float = 0.80, rough: float = 0.34) -> bpy.types.Material:
    mat = _new_mat(name)
    nt = mat.node_tree
    bsdf = next(n for n in nt.nodes if n.type == "BSDF_PRINCIPLED")
    bsdf.inputs["Base Color"].default_value = srgb_to_linear(hex_col)
    bsdf.inputs["Metallic"].default_value = metal
    bsdf.inputs["Roughness"].default_value = rough
    tc = nt.nodes.new("ShaderNodeTexCoord")
    tc.location = (-500, -180)
    n = nt.nodes.new("ShaderNodeTexNoise")
    n.location = (-260, -180)
    n.inputs["Scale"].default_value = 20.0
    n.inputs["Detail"].default_value = 3.0
    nt.links.new(tc.outputs["Object"], n.inputs["Vector"])
    bump = nt.nodes.new("ShaderNodeBump")
    bump.location = (180, -180)
    bump.inputs["Strength"].default_value = 0.06
    bump.inputs["Distance"].default_value = 0.0015
    nt.links.new(n.outputs["Fac"], bump.inputs["Height"])
    nt.links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])
    return mat


def _build_glass(
    name: str,
    tint_hex: str = "#8EB2BA",
    trans: float = 0.82,
    rough: float = 0.035,
) -> bpy.types.Material:
    mat = _new_mat(name)
    nt = mat.node_tree
    nt.nodes.clear()

    out = nt.nodes.new("ShaderNodeOutputMaterial")
    out.location = (820, 0)

    lw = nt.nodes.new("ShaderNodeLayerWeight")
    lw.location = (-260, 220)
    lw.inputs["Blend"].default_value = 0.22

    map_f = nt.nodes.new("ShaderNodeMapRange")
    map_f.location = (-40, 220)
    map_f.clamp = True
    map_f.inputs["From Min"].default_value = 0.0
    map_f.inputs["From Max"].default_value = 1.0
    map_f.inputs["To Min"].default_value = 1.0 - trans * 0.78
    map_f.inputs["To Max"].default_value = 0.84
    nt.links.new(lw.outputs["Facing"], map_f.inputs["Value"])

    tr = nt.nodes.new("ShaderNodeBsdfTransparent")
    tr.location = (180, -80)
    tr.inputs["Color"].default_value = srgb_to_linear(tint_hex)

    gl = nt.nodes.new("ShaderNodeBsdfGlossy")
    gl.location = (180, 120)
    gl.inputs["Color"].default_value = (0.88, 0.94, 1.0, 1.0)
    gl.inputs["Roughness"].default_value = rough

    mix = nt.nodes.new("ShaderNodeMixShader")
    mix.location = (520, 40)
    nt.links.new(map_f.outputs["Result"], mix.inputs["Fac"])
    nt.links.new(tr.outputs["BSDF"], mix.inputs[1])
    nt.links.new(gl.outputs["BSDF"], mix.inputs[2])
    nt.links.new(mix.outputs["Shader"], out.inputs["Surface"])
    return mat


def _build_simple(
    name: str,
    hex_col: str,
    rough: float = 0.65,
    metal: float = 0.0,
    emission: float = 0.0,
    spec_level: float = 0.5,
) -> bpy.types.Material:
    mat = _new_mat(name)
    bsdf = next(n for n in mat.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    col = srgb_to_linear(hex_col)
    bsdf.inputs["Base Color"].default_value = col
    bsdf.inputs["Roughness"].default_value = rough
    bsdf.inputs["Metallic"].default_value = metal
    if "Specular IOR Level" in bsdf.inputs:
        bsdf.inputs["Specular IOR Level"].default_value = spec_level
    if emission > 0.0:
        bsdf.inputs["Emission Color"].default_value = col
        bsdf.inputs["Emission Strength"].default_value = emission
    return mat


def _build_wax_stone(name: str) -> bpy.types.Material:
    mat = _new_mat(name)
    nt = mat.node_tree
    bsdf = next(n for n in nt.nodes if n.type == "BSDF_PRINCIPLED")
    tc = nt.nodes.new("ShaderNodeTexCoord")
    tc.location = (-860, 0)
    n1 = nt.nodes.new("ShaderNodeTexNoise")
    n1.location = (-600, 120)
    n1.inputs["Scale"].default_value = 1.9
    n1.inputs["Detail"].default_value = 6.0
    n1.inputs["Distortion"].default_value = 1.2
    nt.links.new(tc.outputs["Object"], n1.inputs["Vector"])

    ramp = nt.nodes.new("ShaderNodeValToRGB")
    ramp.location = (-280, 120)
    cr = ramp.color_ramp
    cr.elements[0].position = 0.24
    cr.elements[0].color = srgb_to_linear("#996C34")
    cr.elements[1].position = 0.72
    cr.elements[1].color = srgb_to_linear("#D6B170")
    e_mid = cr.elements.new(0.48)
    e_mid.color = srgb_to_linear("#BD8F4C")
    nt.links.new(n1.outputs["Fac"], ramp.inputs["Fac"])
    nt.links.new(ramp.outputs["Color"], bsdf.inputs["Base Color"])
    bsdf.inputs["Roughness"].default_value = 0.42

    bump = nt.nodes.new("ShaderNodeBump")
    bump.location = (220, -160)
    bump.inputs["Strength"].default_value = 0.36
    bump.inputs["Distance"].default_value = 0.014
    nt.links.new(n1.outputs["Fac"], bump.inputs["Height"])
    nt.links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])
    return mat


def _build_leaf(name: str, hex_a: str, hex_b: str) -> bpy.types.Material:
    """实体叶片双色微变 + 轻微半透光材质。"""
    mat = _new_mat(name)
    nt = mat.node_tree
    bsdf = next(n for n in nt.nodes if n.type == "BSDF_PRINCIPLED")
    tc = nt.nodes.new("ShaderNodeTexCoord")
    tc.location = (-640, 120)
    n = nt.nodes.new("ShaderNodeTexNoise")
    n.location = (-400, 120)
    n.inputs["Scale"].default_value = 6.5
    n.inputs["Detail"].default_value = 3.0
    nt.links.new(tc.outputs["Object"], n.inputs["Vector"])
    mix = nt.nodes.new("ShaderNodeMix")
    mix.data_type = "RGBA"
    mix.location = (-120, 120)
    mix.inputs["A"].default_value = srgb_to_linear(hex_a)
    mix.inputs["B"].default_value = srgb_to_linear(hex_b)
    nt.links.new(n.outputs["Fac"], mix.inputs["Factor"])
    nt.links.new(mix.outputs["Result"], bsdf.inputs["Base Color"])
    bsdf.inputs["Roughness"].default_value = 0.48
    if "Subsurface Weight" in bsdf.inputs:
        bsdf.inputs["Subsurface Weight"].default_value = 0.18
    return mat


def build_palette() -> dict[str, bpy.types.Material]:
    """构建 TS-012 全部命名材质并返回字典（Round 2 实景日光校准版）。"""
    p = {}
    # 1. 西主立面暖陶土橘橙水平长条面砖（Round 3 压实西晒饱和度与水平砖缝对比，贴近 extra_4 / paper_215 / guide4）
    p["orange_tile"] = _build_tiled_wall(
        "M18 · 西主立面暖橙水平面砖",
        hex_a="#BF7349", hex_b="#AE653D", hex_mortar="#92735E",
        brick_w=0.30, brick_h=0.072, mortar_size=0.012,
        rough_base=0.68, bump_strength=0.36, weather_hex="#5A4535", weather_amt=0.20,
    )
    # 2. 西北核心塔楼沉稳蓝灰水平面砖（Round 3 略压深，精准复现 extra_4.jpg 灰塔与白校徽/红字的明暗反差）
    p["tower_grey"] = _build_tiled_wall(
        "M18 · 西塔楼中灰肌理面砖",
        hex_a="#57636E", hex_b="#4D5964", hex_mortar="#3F4952",
        brick_w=0.36, brick_h=0.092, mortar_size=0.011,
        rough_base=0.70, bump_strength=0.30, weather_hex="#363D44", weather_amt=0.22,
    )
    # 3. 南/东/北立面浅灰白外墙面砖
    p["side_white"] = _build_tiled_wall(
        "M18 · 侧立面浅灰白面砖",
        hex_a="#B5BDC4", hex_b="#A8B1B8", hex_mortar="#88929B",
        brick_w=0.28, brick_h=0.076, mortar_size=0.010,
        rough_base=0.64, bump_strength=0.26, weather_hex="#525B63", weather_amt=0.20,
    )
    # 4. 檐口/腰线浅灰石漆
    p["concrete_trim"] = _build_stone(
        "M18 · 檐口与腰线浅灰石漆", "#9FA4A8", "#878D92",
        tile_w=1.2, tile_h=0.6, rough=0.70, bump_s=0.18, use_grid=False,
    )
    # 5. 坡地挡土基座花岗岩块石（Round 2 修复：vertical_wall=True 杜绝竖条拉伸，增底部潮暗）
    p["plinth_stone"] = _build_stone(
        "M18 · 坡地台基灰花岗岩", "#868984", "#6B6E69",
        tile_w=0.90, tile_h=0.42, rough=0.78, bump_s=0.36, use_grid=True, vertical_wall=True,
    )
    # 6. 门前平台与台阶火烧面浅灰花岗岩
    p["granite_step"] = _build_stone(
        "M18 · 入口平台与花岗岩台阶", "#A7AAA6", "#8B8F8B",
        tile_w=0.60, tile_h=0.60, rough=0.66, bump_s=0.26, use_grid=True, vertical_wall=False,
    )
    # 7. 坡脚红灰广场拼砖
    p["plaza_red"] = _build_stone(
        "M18 · 入口坡脚红灰广场砖", "#9B5947", "#7F4536",
        tile_w=0.25, tile_h=0.25, rough=0.74, bump_s=0.28, use_grid=True, vertical_wall=False,
    )
    # 8. 黑色防滑入口地垫
    p["entry_mat"] = _build_stone(
        "M18 · 入口黑色防滑地垫", "#202327", "#15171A",
        tile_w=0.12, tile_h=0.12, rough=0.90, bump_s=0.42, use_grid=False,
    )
    # 9. 深灰钢架门廊 / 铝窗框 / 金属格栅
    p["dark_steel"] = _build_metal("M18 · 门廊深灰喷涂钢构", "#263038", metal=0.68, rough=0.38)
    p["window_frame"] = _build_metal("M18 · 铝合金深灰窗框", "#3D464E", metal=0.74, rough=0.32)
    p["silver_alu"] = _build_metal("M18 · 银灰铝合金及不锈钢", "#AEB6BC", metal=0.86, rough=0.26)
    p["blue_frame"] = _build_metal("M18 · 蓝框与设备护架", "#1E4B85", metal=0.55, rough=0.36)
    p["teal_banner"] = _build_simple("M18 · 南立面青蓝挑檐牌", "#206F7D", rough=0.45, metal=0.12)
    # 10. 玻璃（普通窗、浅蓝反光膜窗、门厅高透无框玻璃门）
    p["glass_clear"] = _build_glass("M18 · 建筑透明窗玻璃", "#9AB8C2", trans=0.82, rough=0.035)
    p["glass_blue"] = _build_glass("M18 · 蓝膜反射窗玻璃", "#3B7EB0", trans=0.62, rough=0.045)
    p["glass_door"] = _build_glass("M18 · 门厅高透玻璃门", "#C8DEE2", trans=0.90, rough=0.02)
    # 11. 窗内竖百叶与金属竖帘
    p["blind_white"] = _build_simple("M18 · 室内浅白竖百叶帘", "#D8DDE0", rough=0.80)
    p["blind_mint"] = _build_simple("M18 · 室内淡绿百叶帘", "#B6CCB5", rough=0.78)
    p["shutter_grey"] = _build_metal("M18 · 一楼四跨金属竖帘", "#54687A", metal=0.50, rough=0.46)
    # 12. 室内空间（门厅地砖、暖木饰条、背景墙、接待台、楼板、展框与灯带）
    p["lobby_floor"] = _build_stone(
        "M18 · 门厅抛光浅灰地砖", "#C2C5C5", "#ADB1B2",
        tile_w=0.80, tile_h=0.80, rough=0.22, bump_s=0.06, use_grid=True,
    )
    p["lobby_wall"] = _build_simple("M18 · 室内乳胶漆墙面", "#DFDFDC", rough=0.78)
    p["lobby_accent"] = _build_simple("M18 · 门厅迎宾深青背景墙", "#1B3F3B", rough=0.52)
    p["lobby_wood"] = _build_stone("M18 · 门厅暖木饰面格栅", "#8E6342", "#724C30", rough=0.54, bump_s=0.14, use_grid=False)
    p["lobby_desk"] = _build_simple("M18 · 门厅迎宾台浅石面", "#D3D5D2", rough=0.34)
    p["lobby_gold"] = _build_metal("M18 · 门厅香槟金饰线", "#B99A63", metal=0.84, rough=0.28)
    p["interior_dark"] = _build_simple("M18 · 室内楼板与隔墙", "#8F9498", rough=0.82)
    p["ceiling_led"] = _build_simple("M18 · 室内照明灯带", "#FFF5E2", rough=0.20, emission=4.2)
    # 13. 招牌立体字与校徽（Round 3 哑光低镜反压深实色，彻底消除强西晒下部分笔画反白泛灰问题）
    p["sign_red_front"] = _build_simple("M18 · 创新创业学院红字面", "#941117", rough=0.62, metal=0.0, spec_level=0.18)
    p["sign_red_side"] = _build_metal("M18 · 红字深黑金属侧壁", "#171A1E", metal=0.65, rough=0.42)
    p["sign_green_front"] = _build_simple("M18 · 屋顶创客孵化器绿字面", "#125E36", rough=0.62, metal=0.0, spec_level=0.18)
    p["sign_green_side"] = _build_metal("M18 · 屋顶绿字金属背架", "#384046", metal=0.65, rough=0.46)
    p["sign_maker_front"] = _build_simple("M18 · 创客空间墨绿艺术字", "#123C38", rough=0.60, metal=0.0, spec_level=0.16)
    p["sign_maker_en"] = _build_simple("M18 · MAKER SPACE 浅灰标牌", "#D8DFE2", rough=0.52, metal=0.05, spec_level=0.25)
    p["emblem_white"] = _build_simple("M18 · 华农校徽白瓷盘底", "#ECEEF0", rough=0.45, spec_level=0.28)
    p["emblem_green"] = _build_simple("M18 · 华农校徽翠绿浮雕", "#145A38", rough=0.55, spec_level=0.20)
    # 14. 空调外机 / 屋顶泛褐分格防水层 / 景观黄蜡石 / 真实叶片与枝干
    p["ac_body"] = _build_simple("M18 · 空调外机浅灰白壳", "#CFD3D6", rough=0.44, metal=0.18)
    p["ac_grille"] = _build_metal("M18 · 空调格栅深灰", "#262B2F", metal=0.50, rough=0.48)
    p["roof_deck"] = _build_stone(
        "M18 · 屋面泛褐防水卷材", "#8D8378", "#6F665D",
        tile_w=2.4, tile_h=2.4, rough=0.84, bump_s=0.32, use_grid=True, vertical_wall=False,
    )
    p["wax_stone"] = _build_wax_stone("M18 · 景观黄蜡石碑")
    p["shrub_dark"] = _build_leaf("M18 · 门前常绿矮灌木叶", "#1D3B1B", "#2D5226")
    p["shrub_bright"] = _build_leaf("M18 · 门前嫩绿景石配植叶", "#315D28", "#487B36")
    p["wood_branch"] = _build_simple("M18 · 灌木暗褐枝干", "#3C2E24", rough=0.86)
    p["soil_dark"] = _build_stone("M18 · 花槽腐殖土", "#3B2F25", "#271E17", rough=0.92, bump_s=0.45, use_grid=False)
    return p

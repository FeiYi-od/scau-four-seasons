# SPDX-License-Identifier: GPL-3.0-only
"""泰山 TS-008（东区运动场西看台 / 主席台）纯程序化 PBR 建筑材质库（Round 2 精细校准，零外部贴图）。

色调校准基于 2024–2026 官方翻新实拍（s66_aerial.jpg、s66_open.jpg、s66_highjump.jpg、
s66_crowd.jpg、cem2026_1/2.jpg）并参考 proposal.pdf 图 3-44/3-47 的混凝土地面、模板缝与柱廊质感。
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
    noise_spread: float = 0.08,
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
        a.position, b.position = 0.24, 0.78
        a.color = (base[0] * (1.0 - noise_spread), base[1] * (1.0 - noise_spread), base[2] * (1.0 - noise_spread), 1.0)
        b.color = (min(1.0, base[0] * (1.0 + noise_spread)), min(1.0, base[1] * (1.0 + noise_spread)), min(1.0, base[2] * (1.0 + noise_spread)), 1.0)
        nt.links.new(n.outputs["Fac"], ramp.inputs["Fac"])
        nt.links.new(ramp.outputs["Color"], bsdf.inputs["Base Color"])

        if bump_strength > 0.0:
            bump = nt.nodes.new("ShaderNodeBump")
            bump.inputs["Strength"].default_value = bump_strength
            bump.inputs["Distance"].default_value = 0.008
            nt.links.new(n.outputs["Fac"], bump.inputs["Height"])
            nt.links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])
    return mat


def _build_painted_tier(name: str, hex_tread: str, hex_riser: str) -> bpy.types.Material:
    """看台五色室外涂料混凝土阶梯（Round 2：利用法向 Z 分量区分受光浅踏面与略深踢面，每一级阶梯清晰可读）。"""
    mat, nt, bsdf = _new_mat(name)
    tc = nt.nodes.new("ShaderNodeTexCoord")
    geom = nt.nodes.new("ShaderNodeNewGeometry")

    # 区分水平踏面（Normal.Z > 0.6）与竖直踢面（Normal.Z <= 0.6），强化逐排阶梯可读性
    sep_n = nt.nodes.new("ShaderNodeSeparateXYZ")
    nt.links.new(geom.outputs["Normal"], sep_n.inputs["Vector"])

    step_fac = nt.nodes.new("ShaderNodeMapRange")
    step_fac.clamp = True
    step_fac.inputs["From Min"].default_value = 0.35
    step_fac.inputs["From Max"].default_value = 0.75
    step_fac.inputs["To Min"].default_value = 0.0
    step_fac.inputs["To Max"].default_value = 1.0
    nt.links.new(sep_n.outputs["Z"], step_fac.inputs["Value"])

    # 温和日晒色斑与细磨砂肌理
    n_macro = nt.nodes.new("ShaderNodeTexNoise")
    n_macro.inputs["Scale"].default_value = 0.28
    n_macro.inputs["Detail"].default_value = 4.0
    n_macro.inputs["Roughness"].default_value = 0.62
    nt.links.new(tc.outputs["Object"], n_macro.inputs["Vector"])

    n_grain = nt.nodes.new("ShaderNodeTexNoise")
    n_grain.inputs["Scale"].default_value = 9.5
    n_grain.inputs["Detail"].default_value = 5.5
    n_grain.inputs["Roughness"].default_value = 0.70
    nt.links.new(tc.outputs["Object"], n_grain.inputs["Vector"])

    mix_face = nt.nodes.new("ShaderNodeMix")
    mix_face.data_type = "RGBA"
    mix_face.inputs["A"].default_value = srgb_to_linear(hex_riser)
    mix_face.inputs["B"].default_value = srgb_to_linear(hex_tread)
    nt.links.new(step_fac.outputs["Result"], mix_face.inputs["Factor"])

    # 叠加轻微风化变色（±8%）
    wear_ramp = nt.nodes.new("ShaderNodeValToRGB")
    e0, e1 = wear_ramp.color_ramp.elements
    e0.position, e1.position = 0.22, 0.80
    e0.color = (0.88, 0.88, 0.88, 1.0)
    e1.color = (1.04, 1.04, 1.04, 1.0)
    nt.links.new(n_macro.outputs["Fac"], wear_ramp.inputs["Fac"])

    mix_wear = nt.nodes.new("ShaderNodeMix")
    mix_wear.data_type = "RGBA"
    mix_wear.blend_type = "MULTIPLY"
    mix_wear.inputs["Factor"].default_value = 0.70
    nt.links.new(mix_face.outputs["Result"], mix_wear.inputs["A"])
    nt.links.new(wear_ramp.outputs["Color"], mix_wear.inputs["B"])

    # Round 3：叠加微尺度环境光遮蔽（AO 0.36 m），令 22 排阶梯阴角与挑唇线条在任意光线下都清晰立体
    ao = nt.nodes.new("ShaderNodeAmbientOcclusion")
    ao.samples = 8
    ao.inputs["Distance"].default_value = 0.36
    nt.links.new(mix_wear.outputs["Result"], ao.inputs["Color"])

    ao_ramp = nt.nodes.new("ShaderNodeValToRGB")
    ae0, ae1 = ao_ramp.color_ramp.elements
    ae0.position, ae1.position = 0.15, 0.92
    ae0.color = (0.58, 0.58, 0.58, 1.0)
    ae1.color = (1.0, 1.0, 1.0, 1.0)
    nt.links.new(ao.outputs["AO"], ao_ramp.inputs["Fac"])

    mix_ao = nt.nodes.new("ShaderNodeMix")
    mix_ao.data_type = "RGBA"
    mix_ao.blend_type = "MULTIPLY"
    mix_ao.inputs["Factor"].default_value = 0.62
    nt.links.new(mix_wear.outputs["Result"], mix_ao.inputs["A"])
    nt.links.new(ao_ramp.outputs["Color"], mix_ao.inputs["B"])
    nt.links.new(mix_ao.outputs["Result"], bsdf.inputs["Base Color"])

    bsdf.inputs["Roughness"].default_value = 0.80
    if "Specular IOR Level" in bsdf.inputs:
        bsdf.inputs["Specular IOR Level"].default_value = 0.22

    bump = nt.nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = 0.08
    bump.inputs["Distance"].default_value = 0.005
    nt.links.new(n_grain.outputs["Fac"], bump.inputs["Height"])
    nt.links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])
    return mat


def _build_rear_concrete() -> bpy.types.Material:
    """西侧弧形外墙风化现浇混凝土（Round 2：压暗抗西晒反白，清晰呈现 fig-001/002 水平模板缝与竖向雨渍）。"""
    mat, nt, bsdf = _new_mat("TS08 · 弧形背墙风化混凝土")
    tc = nt.nodes.new("ShaderNodeTexCoord")

    sep = nt.nodes.new("ShaderNodeSeparateXYZ")
    nt.links.new(tc.outputs["Object"], sep.inputs["Vector"])

    # (x+y, z) 投射避免弧墙拉伸
    add_xy = nt.nodes.new("ShaderNodeMath")
    add_xy.operation = "ADD"
    nt.links.new(sep.outputs["X"], add_xy.inputs[0])
    nt.links.new(sep.outputs["Y"], add_xy.inputs[1])

    comb = nt.nodes.new("ShaderNodeCombineXYZ")
    nt.links.new(add_xy.outputs["Value"], comb.inputs["X"])
    nt.links.new(sep.outputs["Z"], comb.inputs["Y"])

    # 水平模板缝（1.5 m 一道）
    brick = nt.nodes.new("ShaderNodeTexBrick")
    brick.offset = 0.0
    brick.inputs["Color1"].default_value = srgb_to_linear("#B7B5AD")
    brick.inputs["Color2"].default_value = srgb_to_linear("#AEACA4")
    brick.inputs["Mortar"].default_value = srgb_to_linear("#787770")
    brick.inputs["Scale"].default_value = 1.0
    brick.inputs["Mortar Size"].default_value = 0.025
    brick.inputs["Mortar Smooth"].default_value = 0.25
    brick.inputs["Brick Width"].default_value = 4.60
    brick.inputs["Row Height"].default_value = 1.50
    nt.links.new(comb.outputs["Vector"], brick.inputs["Vector"])

    # 竖向拉伸雨渍噪声（模拟 fig-001/002 的华南亚热带混凝土潮渍与水痕）
    map_rain = nt.nodes.new("ShaderNodeMapping")
    map_rain.inputs["Scale"].default_value = (1.6, 1.6, 0.35)
    nt.links.new(tc.outputs["Object"], map_rain.inputs["Vector"])

    n_stain = nt.nodes.new("ShaderNodeTexNoise")
    n_stain.inputs["Scale"].default_value = 0.28
    n_stain.inputs["Detail"].default_value = 5.5
    n_stain.inputs["Roughness"].default_value = 0.72
    nt.links.new(map_rain.outputs["Vector"], n_stain.inputs["Vector"])

    ramp_s = nt.nodes.new("ShaderNodeValToRGB")
    e0, e1 = ramp_s.color_ramp.elements
    e0.position, e1.position = 0.28, 0.74
    e0.color = srgb_to_linear("#76746C")
    e1.color = (1.0, 1.0, 1.0, 1.0)
    nt.links.new(n_stain.outputs["Fac"], ramp_s.inputs["Fac"])

    mix = nt.nodes.new("ShaderNodeMix")
    mix.data_type = "RGBA"
    mix.blend_type = "MULTIPLY"
    mix.inputs["Factor"].default_value = 0.52
    nt.links.new(brick.outputs["Color"], mix.inputs["A"])
    nt.links.new(ramp_s.outputs["Color"], mix.inputs["B"])
    nt.links.new(mix.outputs["Result"], bsdf.inputs["Base Color"])

    bsdf.inputs["Roughness"].default_value = 0.88
    if "Specular IOR Level" in bsdf.inputs:
        bsdf.inputs["Specular IOR Level"].default_value = 0.18

    bump = nt.nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = 0.18
    bump.inputs["Distance"].default_value = 0.010
    nt.links.new(brick.outputs["Fac"], bump.inputs["Height"])
    nt.links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])
    return mat


def _build_ptfe_membrane() -> bpy.types.Material:
    """张拉白色 PTFE 建筑膜材（对标 s66_highjump.jpg / s66_crowd.jpg / s66_aerial.jpg）。"""
    mat = bpy.data.materials.get("TS08 · 白色张拉PTFE膜材")
    if mat is None:
        mat = bpy.data.materials.new("TS08 · 白色张拉PTFE膜材")
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()

    out = nt.nodes.new("ShaderNodeOutputMaterial")
    out.location = (1050, 0)

    tc = nt.nodes.new("ShaderNodeTexCoord")
    wave = nt.nodes.new("ShaderNodeTexWave")
    wave.wave_type = "BANDS"
    wave.bands_direction = "X"
    wave.inputs["Scale"].default_value = 0.36
    wave.inputs["Distortion"].default_value = 0.0
    nt.links.new(tc.outputs["Object"], wave.inputs["Vector"])

    seam_ramp = nt.nodes.new("ShaderNodeValToRGB")
    e0, e1 = seam_ramp.color_ramp.elements
    e0.position, e1.position = 0.0, 0.07
    e0.color = srgb_to_linear("#D9D4C8")
    e1.color = srgb_to_linear("#F2EEE4")
    nt.links.new(wave.outputs["Fac"], seam_ramp.inputs["Fac"])

    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.location = (450, 120)
    nt.links.new(seam_ramp.outputs["Color"], bsdf.inputs["Base Color"])
    bsdf.inputs["Roughness"].default_value = 0.44
    if "Specular IOR Level" in bsdf.inputs:
        bsdf.inputs["Specular IOR Level"].default_value = 0.34
    if "Coat Weight" in bsdf.inputs:
        bsdf.inputs["Coat Weight"].default_value = 0.14
        bsdf.inputs["Coat Roughness"].default_value = 0.32

    trans = nt.nodes.new("ShaderNodeBsdfTranslucent")
    trans.location = (450, -160)
    trans.inputs["Color"].default_value = srgb_to_linear("#F6E4C1")

    mix_sh = nt.nodes.new("ShaderNodeMixShader")
    mix_sh.location = (780, 0)
    mix_sh.inputs["Fac"].default_value = 0.28
    nt.links.new(bsdf.outputs["BSDF"], mix_sh.inputs[1])
    nt.links.new(trans.outputs["BSDF"], mix_sh.inputs[2])
    nt.links.new(mix_sh.outputs["Shader"], out.inputs["Surface"])

    bump = nt.nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = 0.04
    bump.inputs["Distance"].default_value = 0.004
    nt.links.new(wave.outputs["Fac"], bump.inputs["Height"])
    nt.links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])
    return mat


def _build_window_glass() -> bpy.types.Material:
    """底层功能房高窗深色反射玻璃（核对 fig-003.png）。"""
    mat, nt, bsdf = _new_mat("TS08 · 底层功能房玻璃")
    bsdf.inputs["Base Color"].default_value = srgb_to_linear("#1E2C33")
    bsdf.inputs["Roughness"].default_value = 0.06
    bsdf.inputs["Metallic"].default_value = 0.16
    if "Specular IOR Level" in bsdf.inputs:
        bsdf.inputs["Specular IOR Level"].default_value = 0.72
    if "Coat Weight" in bsdf.inputs:
        bsdf.inputs["Coat Weight"].default_value = 0.65
        bsdf.inputs["Coat Roughness"].default_value = 0.04
    return mat


def build_palette() -> dict[str, bpy.types.Material]:
    return {
        # 结构混凝土与装饰面
        "concrete_white": _build_simple("TS08 · 建筑白漆混凝土", "#E2E0D9", roughness=0.76, specular=0.22, noise_scale=0.65, noise_spread=0.05, bump_strength=0.06),
        "concrete_aisle": _build_simple("TS08 · 看台浅灰白踏步", "#D2D0C8", roughness=0.80, specular=0.20, noise_scale=1.2, noise_spread=0.06, bump_strength=0.08),
        "concrete_rear": _build_rear_concrete(),
        "concrete_dark": _build_simple("TS08 · 一层柱廊深灰地坪", "#585855", roughness=0.84, specular=0.20, noise_scale=0.9, noise_spread=0.10, bump_strength=0.10),
        "apron_paver": _build_simple("TS08 · 场边灰白防滑铺装", "#BCB8AF", roughness=0.84, specular=0.18, noise_scale=1.8, noise_spread=0.07, bump_strength=0.10),
        "plinth_black": _build_simple("TS08 · 柱廊黑色勒脚踢脚", "#26282A", roughness=0.58, specular=0.35, noise_scale=2.0, noise_spread=0.06),

        # 五色看台涂装（Round 3：受光浅踏面 + 略深踢面 + AO 阴角立体阶线，精准对标 s66_aerial.jpg / s66_open.jpg / cem2026_2.jpg）
        "tier_green": _build_painted_tier("TS08 · 看台南区薄荷绿", "#68B683", "#44865B"),
        "tier_yellow": _build_painted_tier("TS08 · 看台南中暖金黄", "#EFC656", "#C49326"),
        "tier_coral": _build_painted_tier("TS08 · 主席台珊瑚砖红", "#EB8376", "#B6433A"),
        "tier_blue": _build_painted_tier("TS08 · 看台北中天际蓝", "#4CA4DF", "#2677B3"),
        "tier_grey": _build_painted_tier("TS08 · 看台北区冷灰阶", "#C2C8CE", "#9198A0"),

        # 钢结构、栏杆、膜材与灯具
        "steel_white": _build_simple("TS08 · 主拱与桁架白漆钢管", "#ECEAE3", roughness=0.36, metallic=0.18, specular=0.48, noise_scale=1.8, noise_spread=0.03),
        "steel_anchor": _build_simple("TS08 · 钢支座暗灰底板", "#4D5258", roughness=0.48, metallic=0.72, specular=0.50),
        "stainless": _build_simple("TS08 · 拉丝不锈钢栏杆", "#D4D9DE", roughness=0.24, metallic=0.90, specular=0.60),
        "ptfe_membrane": _build_ptfe_membrane(),
        "cable_steel": _build_simple("TS08 · 膜缘张拉钢索", "#9EA5AC", roughness=0.32, metallic=0.85, specular=0.55),

        # 顶拱投光灯具
        "floodlight_body": _build_simple("TS08 · 体育场投光灯黑壳", "#282C30", roughness=0.40, metallic=0.65, specular=0.45),
        "floodlight_lens": _build_simple("TS08 · 投光灯反光玻璃面", "#E8EEF2", roughness=0.12, metallic=0.25, specular=0.80),

        # 一层架空服务房与门窗（fig-003.png / fig-007.png）
        "gallery_wall": _build_simple("TS08 · 一层内墙微灰白", "#D0CEC7", roughness=0.84, specular=0.18, noise_scale=0.8, noise_spread=0.08, bump_strength=0.07),
        "recess_wall": _build_simple("TS08 · 底层备场退台灰墙", "#585A58", roughness=0.88, specular=0.14, noise_scale=0.9, noise_spread=0.10, bump_strength=0.08),
        "door_steel_dark": _build_simple("TS08 · 底层防盗栅格门", "#363B40", roughness=0.46, metallic=0.58, specular=0.42),
        "alu_frame": _build_simple("TS08 · 铝合金高窗框", "#787E84", roughness=0.38, metallic=0.72, specular=0.45),
        "window_glass": _build_window_glass(),
        "interior_dark": _build_simple("TS08 · 底层通道深阴影", "#242628", roughness=0.92, specular=0.10),
    }

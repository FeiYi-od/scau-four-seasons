# SPDX-License-Identifier: GPL-3.0-only
"""华山 12、13 栋与庭院。单位为米，仅供 build.py 在空场景执行。"""

import math
import random
from contextlib import contextmanager
from math import atan2, cos, hypot, pi, radians, sin, sqrt

import bpy
from mathutils import Vector

scene = bpy.context.scene
scene.unit_settings.system = "METRIC"


# ----------------------------------------------------------------------------
# 写实级程序化材质
# ----------------------------------------------------------------------------
def srgb(h):
    return tuple(((int(h[k : k + 2], 16) / 255 + 0.055) / 1.055) ** 2.4 for k in (0, 2, 4)) + (1.0,)


MAT_SPEC = {
    # 建筑砖石与瓷砖（对照实拍白天照片估计色调：暖砖红/粉陶红面砖 + 淡灰绿腰线砖 + 暖白釉条砖）
    # 照片 300、386、394。单位 m，含缝模数，立面为竖铺齐缝。
    "red_brick": dict(
        kind="brick",
        c1="C78170",
        c2="B97466",
        mortar="BAA69B",
        bw=0.05,
        rh=0.10,
        rough=0.36,
        bump=0.26,
        coat=0.14,
        ao=0.24,
        mortar_sz=0.0016,
    ),
    "white_tile": dict(
        kind="brick",
        c1="F5F4EE",
        c2="E5E6DF",
        mortar="777773",
        bw=0.05,
        rh=0.10,
        rough=0.24,
        bump=0.28,
        coat=0.3,
        ao=0.22,
        mortar_sz=0.0018,
    ),
    "white_mosaic": dict(
        kind="brick",
        c1="E8E6DF",
        c2="D8D9D3",
        mortar="736F66",
        bw=0.05,
        rh=0.05,
        rough=0.28,
        bump=0.25,
        coat=0.3,
        ao=0.22,
        mortar_sz=0.0016,
    ),
    "sage_tile": dict(
        kind="brick",
        c1="AEC3B9",
        c2="98B2AC",
        mortar="787F7D",
        bw=0.05,
        rh=0.10,
        rough=0.26,
        bump=0.26,
        coat=0.25,
        ao=0.25,
        mortar_sz=0.0017,
    ),
    "court_band": dict(
        kind="brick",
        c1="C29963",
        c2="AC8453",
        mortar="6A5647",
        bw=0.1,
        rh=0.1,
        rough=0.64,
        bump=0.4,
        mortar_sz=0.003,
    ),
    "fin": dict(kind="metal", c="323338", metal=0.55, rough=0.52),
    "fan": dict(kind="metal", c="616268", metal=0.42, rough=0.46),
    "rubber": dict(kind="plain", c="262525", rough=0.75),
    "ochre": dict(kind="plain", c="BC9B5D", rough=0.6),
    "terracotta": dict(kind="plain", c="A9604D", rough=0.72),
    "crown": dict(kind="plain", c="566136", rough=0.75),
    "crown_lt": dict(kind="plain", c="89954F", rough=0.72),
    "crown_dk": dict(kind="plain", c="354323", rough=0.79),
    "crown_mid": dict(kind="plain", c="606F3A", rough=0.8),
    "court_brick": dict(
        kind="brick",
        c1="B2664F",
        c2="884936",
        mortar="523C34",
        bw=0.20,
        rh=0.10,
        rough=0.58,
        bump=0.41,
        coat=0.08,
        ao=0.22,
        mortar_sz=0.0028,
    ),
    "plaza_tile": dict(
        kind="brick",
        c1="CCC7BE",
        c2="B8B1A8",
        mortar="6E6962",
        bw=0.10,
        rh=0.10,
        rough=0.52,
        bump=0.38,
        coat=0.08,
        ao=0.34,
    ),
    "plaza_red": dict(
        kind="brick",
        c1="B2756B",
        c2="A36460",
        mortar="6E625B",
        bw=0.10,
        rh=0.10,
        rough=0.52,
        bump=0.38,
        coat=0.08,
        ao=0.34,
    ),
    "amber_glass": dict(kind="glass", c="B89A52", rough=0.32, trans=0.68),
    "floor_tile": dict(
        kind="wet_tile",
        c1="D6D1C2",
        c2="C9C3B3",
        mortar="605F5A",
        bw=0.60,
        rh=0.60,
        rough=0.35,
        bump=0.22,
        coat=0.24,
        ao=0.24,
        wet=0.32,
        mortar_sz=0.0026,
    ),
    "floor_grey": dict(
        kind="wet_tile",
        c1="C8C6BE",
        c2="BAB8AF",
        mortar="7A7870",
        bw=0.50,
        rh=0.50,
        rough=0.34,
        bump=0.22,
        coat=0.20,
        ao=0.30,
        wet=0.30,
    ),
    "room_floor": dict(
        kind="brick",
        c1="D6D1C2",
        c2="CBC6B5",
        mortar="847E70",
        bw=0.60,
        rh=0.60,
        rough=0.28,
        bump=0.18,
        ao=0.25,
    ),
    "bath_tile": dict(
        kind="brick",
        c1="E4E0D2",
        c2="D8D3C2",
        mortar="8A8678",
        bw=0.15,
        rh=0.15,
        rough=0.22,
        bump=0.30,
        coat=0.30,
    ),
    "bath_floor": dict(
        kind="brick", c1="B5AF9E", c2="A59F8E", mortar="746E60", bw=0.10, rh=0.10, rough=0.42, bump=0.30
    ),
    "terrazzo": dict(kind="terrazzo", c="CEC4AE", rough=0.20, bump=0.10, ao=0.30),
    "plaster": dict(kind="plain", c="ECEAE2", rough=0.80, bump=0.14, ao=0.36),
    "plaster_old": dict(kind="plain", c="E8E5DC", rough=0.84, bump=0.16, dirt=True, ao=0.38),
    "ceiling": dict(kind="plain", c="EEEDE6", rough=0.85, bump=0.10, ao=0.34),
    "concrete": dict(kind="plain", c="ACA9A1", rough=0.86, bump=0.25, dirt=True, ao=0.42),
    "paving": dict(
        kind="wet_paver",
        c1="8E8980",
        c2="7A756D",
        mortar="524E49",
        bw=0.20,
        rh=0.10,
        rough=0.55,
        bump=0.40,
        ao=0.35,
    ),
    "asphalt": dict(kind="wet_asphalt", c="383A3E", rough=0.55, bump=0.35),
    "grass": dict(kind="plain", c="687047", rough=0.90, bump=0.5, dirt=True, ao=0.3),
    # 植被：提亮叶色 + 次表面透光（阴天漫射下树冠不再黑成一团）层次：暗芯→正叶→亮叶
    "foliage": dict(
        kind="plain", c="3E6C2F", rough=0.80, bump=0.65, dirt=True, ao=0.24, sss=0.30, sss_scale=0.06
    ),
    "foliage_lt": dict(
        kind="plain", c="5B8A3A", rough=0.78, bump=0.65, dirt=False, ao=0.18, sss=0.40, sss_scale=0.07
    ),
    "foliage_dk": dict(
        kind="plain", c="2B5024", rough=0.84, bump=0.65, dirt=True, ao=0.28, sss=0.16, sss_scale=0.05
    ),
    "foliage_hi": dict(
        kind="plain", c="74A04A", rough=0.76, bump=0.65, dirt=False, ao=0.15, sss=0.46, sss_scale=0.08
    ),
    "bark": dict(kind="plain", c="524335", rough=0.92, bump=0.45),
    "bark_white": dict(kind="plain", c="DCDAD2", rough=0.88, bump=0.38, dirt=True),
    # 金属与栏杆
    "rail_dark": dict(kind="metal", c="272B2E", rough=0.36, metal=0.68),
    "galvanized": dict(kind="galvanized", c="B0B5B8", rough=0.34, metal=0.88),
    "metal_white": dict(kind="metal", c="DFDDD4", rough=0.38, metal=0.22),
    "pvc_white": dict(kind="plain", c="E4E2D8", rough=0.32, bump=0.05, dirt=True, ao=0.35),
    "aluminium": dict(kind="metal", c="D6D7D0", rough=0.28, metal=0.78),
    "steel": dict(kind="metal", c="C4C8CB", rough=0.20, metal=0.94),
    "fire_pipe": dict(kind="plain", c="A63434", rough=0.42, bump=0.12, dirt=True, ao=0.35),
    "mirror": dict(kind="metal", c="D8DCDE", rough=0.03, metal=1.0),
    # 玻璃
    "glass": dict(kind="glass", c="D6E6E8", rough=0.015, trans=1.0),
    "glass_room": dict(kind="glass", c="8FA6AA", rough=0.04, trans=0.65),
    "glass_frosted": dict(kind="glass", c="DCE4E2", rough=0.38, trans=0.86),
    "glass_dark": dict(kind="glass", c="3A4B52", rough=0.05, trans=0.42),
    # 门窗与木塑家具
    "door_white": dict(kind="plain", c="E0DDD3", rough=0.48, bump=0.08, ao=0.30),
    "door_cream": dict(kind="plain", c="E2DCD0", rough=0.4, bump=0.12, dirt=True, ao=0.24),
    "door_wood": dict(kind="plain", c="D5BF96", rough=0.44, bump=0.14),
    "wood": dict(kind="plain", c="BC966A", rough=0.50, bump=0.18),
    "wood_dark": dict(kind="plain", c="826342", rough=0.52),
    "drawer_blue": dict(kind="plain", c="78A2C2", rough=0.42),
    "bed_white": dict(kind="metal", c="E2E0D8", rough=0.38, metal=0.2),
    "fabric_blue": dict(kind="plain", c="4E7CA8", rough=0.9),
    "fabric_grey": dict(kind="plain", c="B8BCC0", rough=0.9),
    "fabric_white": dict(kind="plain", c="E6E4DC", rough=0.9),
    "fabric_dark": dict(kind="plain", c="2E3A48", rough=0.9),
    "fabric_green": dict(kind="plain", c="2E9E7A", rough=0.9),
    "fabric_rose": dict(kind="plain", c="C77F8B", rough=0.9),
    "fabric_navy": dict(kind="plain", c="2A3A5C", rough=0.9),
    "fabric_olive": dict(kind="plain", c="6E7448", rough=0.9),
    "mattress": dict(kind="plain", c="DCD8CC", rough=0.9),
    # 发光材质
    "emit_warm": dict(kind="emit", c="FFE8C2", strength=28),
    "emit_cool": dict(kind="emit", c="ECF4FF", strength=20),
    "emit_lobby": dict(kind="emit", c="F5F9FF", strength=21),
    "emit_green": dict(kind="emit", c="53B17C", strength=2.5),
    "emit_shed": dict(kind="emit", c="F4FFF7", strength=26),
    "emit_bg_win": dict(kind="emit", c="FFE0B2", strength=4.5),
    # 标识与海报
    "sign_red": dict(kind="plain", c="B2222C", rough=0.38),
    "sign_white": dict(kind="plain", c="EFECE4", rough=0.40),
    "sign_blue": dict(kind="plain", c="1C569C", rough=0.38),
    "sign_yellow": dict(kind="plain", c="DFBE42", rough=0.42),
    "sign_green": dict(kind="plain", c="337D4C", rough=0.42),
    "planter_blue": dict(kind="plain", c="52668A", rough=0.52, bump=0.14, dirt=True),
    "poster_mix": dict(kind="poster", c="EAE4D8", rough=0.22),
    "poster_pink": dict(kind="plain", c="DFB8C0", rough=0.28, dirt=True),
    "blue_plastic": dict(kind="glass", c="4695D4", rough=0.12, trans=0.72),
    "red_plastic": dict(kind="plain", c="BD261C", rough=0.34, dirt=True),
    "green_shed": dict(kind="corrugated", c="268E52", rough=0.38),
    "appliance": dict(kind="plain", c="C8CCCE", rough=0.32, bump=0.05),
    "black": dict(kind="plain", c="16181A", rough=0.55),
    "tire": dict(kind="plain", c="141517", rough=0.78, bump=0.25),
    "tv_black": dict(kind="plain", c="101214", rough=0.12),
    "curtain": dict(kind="curtain", c1="D8C2C2", c2="B9999C", rough=0.88),
    "screen": dict(kind="plain", c="2B3138", rough=0.18),
}

_mats = {}


def _node(nodes, links, kind, x, y, **kw):
    n = nodes.new(kind)
    n.location = (x, y)
    for k, v in kw.items():
        if k in n.inputs:
            n.inputs[k].default_value = v
    return n


def _apply_ao(nodes, links, bsdf, col_out, ao_amt=0.35, ao_dist=0.45):
    if ao_amt <= 0:
        links.new(col_out, bsdf.inputs["Base Color"])
        return
    ao = _node(nodes, links, "ShaderNodeAmbientOcclusion", -220, 320)
    ao.samples = 8
    ao.inputs["Distance"].default_value = ao_dist
    ramp = _node(nodes, links, "ShaderNodeValToRGB", -40, 320)
    ramp.color_ramp.elements[0].position = 0.15
    ramp.color_ramp.elements[0].color = (1.0 - ao_amt, 1.0 - ao_amt * 1.05, 1.0 - ao_amt * 1.08, 1)
    ramp.color_ramp.elements[1].position = 0.92
    ramp.color_ramp.elements[1].color = (1, 1, 1, 1)
    links.new(ao.outputs["AO"], ramp.inputs["Fac"])
    mix_ao = _node(nodes, links, "ShaderNodeMixRGB", 140, 180)
    mix_ao.blend_type = "MULTIPLY"
    mix_ao.inputs["Fac"].default_value = 1.0
    links.new(col_out, mix_ao.inputs["Color1"])
    links.new(ramp.outputs["Color"], mix_ao.inputs["Color2"])
    links.new(mix_ao.outputs["Color"], bsdf.inputs["Base Color"])


def mat(name):
    if name in _mats:
        return _mats[name]
    spec = MAT_SPEC[name]
    m = bpy.data.materials.new("HS|" + name)
    m.use_nodes = True
    nt = m.node_tree
    nodes, links = nt.nodes, nt.links
    bsdf = next(n for n in nodes if n.type == "BSDF_PRINCIPLED")
    kind = spec["kind"]
    c = srgb(spec["c"]) if "c" in spec else srgb(spec["c1"])
    m.diffuse_color = c
    bsdf.inputs["Base Color"].default_value = c
    bsdf.inputs["Roughness"].default_value = spec.get("rough", 0.5)
    bsdf.inputs["Metallic"].default_value = spec.get("metal", 0.0)

    if kind == "emit":
        bsdf.inputs["Emission Color"].default_value = c
        bsdf.inputs["Emission Strength"].default_value = spec.get("strength", 5)
        _mats[name] = m
        return m

    tc = _node(nodes, links, "ShaderNodeTexCoord", -1400, 0)
    uvn = tc.outputs["UV"]
    obj = tc.outputs["Object"]

    if kind in ("brick", "wet_tile", "wet_paver"):
        br = _node(nodes, links, "ShaderNodeTexBrick", -920, 220)
        br.offset = 0.5 if name == "paving" else 0.0
        br.inputs["Scale"].default_value = 1.0
        br.inputs["Brick Width"].default_value = spec["bw"]
        br.inputs["Row Height"].default_value = spec["rh"]
        br.inputs["Mortar Size"].default_value = spec.get("mortar_sz", 0.0026)
        br.inputs["Mortar Smooth"].default_value = 0.28
        br.inputs["Bias"].default_value = 0.0
        br.inputs["Color1"].default_value = srgb(spec["c1"])
        br.inputs["Color2"].default_value = srgb(spec["c2"])
        br.inputs["Mortar"].default_value = srgb(spec["mortar"])
        links.new(uvn, br.inputs["Vector"])

        # 宏观脏污/水渍噪波
        nz = _node(nodes, links, "ShaderNodeTexNoise", -920, -240)
        nz.inputs["Scale"].default_value = 0.45 if kind == "wet_paver" else 0.72
        nz.inputs["Detail"].default_value = 7.0
        nz.inputs["Roughness"].default_value = 0.62
        links.new(obj, nz.inputs["Vector"])

        # 细微表面质感噪波
        nz2 = _node(nodes, links, "ShaderNodeTexNoise", -920, -480)
        nz2.inputs["Scale"].default_value = 6.5
        nz2.inputs["Detail"].default_value = 6.0
        links.new(uvn, nz2.inputs["Vector"])

        ramp = _node(nodes, links, "ShaderNodeValToRGB", -650, -220)
        ramp.color_ramp.elements[0].position = 0.30
        ramp.color_ramp.elements[0].color = srgb("62584F")
        ramp.color_ramp.elements[1].position = 0.68
        ramp.color_ramp.elements[1].color = (1, 1, 1, 1)
        links.new(nz.outputs["Fac"], ramp.inputs["Fac"])

        mix = _node(nodes, links, "ShaderNodeMixRGB", -400, 140)
        mix.blend_type = "MULTIPLY"
        mix.inputs["Fac"].default_value = (
            0.65
            if name in ("plaza_tile", "plaza_red", "court_brick")
            else (0.36 if kind == "wet_tile" else 0.22)
        )
        links.new(br.outputs["Color"], mix.inputs["Color1"])
        links.new(ramp.outputs["Color"], mix.inputs["Color2"])

        if kind == "wet_paver":
            # 雨后积水处略深且压暗色泽
            pud_ramp = _node(nodes, links, "ShaderNodeValToRGB", -650, -480)
            pud_ramp.color_ramp.elements[0].position = 0.44
            pud_ramp.color_ramp.elements[0].color = (1, 1, 1, 1)
            pud_ramp.color_ramp.elements[1].position = 0.56
            pud_ramp.color_ramp.elements[1].color = (0.62, 0.62, 0.64, 1)
            links.new(nz.outputs["Fac"], pud_ramp.inputs["Fac"])
            mix_p = _node(nodes, links, "ShaderNodeMixRGB", -280, 140)
            mix_p.blend_type = "MULTIPLY"
            mix_p.inputs["Fac"].default_value = 0.85
            links.new(mix.outputs["Color"], mix_p.inputs["Color1"])
            links.new(pud_ramp.outputs["Color"], mix_p.inputs["Color2"])
            col_final = mix_p.outputs["Color"]
        else:
            col_final = mix.outputs["Color"]

        if name in ("white_tile", "red_brick", "plaza_tile", "plaza_red", "court_brick", "sage_tile"):
            # 使用物体坐标保持同一面墙跨构件连续，细长噪声塑造局部雨渍。
            ext = name in ("white_tile", "red_brick", "sage_tile")
            stretch = _node(nodes, links, "ShaderNodeVectorMath", -1090, -830)
            stretch.operation = "MULTIPLY"
            stretch.inputs[1].default_value = (3.0, 3.0, 0.46) if ext else (1.2, 1.2, 1.2)
            links.new(obj, stretch.inputs[0])
            noise = _node(nodes, links, "ShaderNodeTexNoise", -865, -830)
            noise.inputs["Scale"].default_value = 2.1
            noise.inputs["Detail"].default_value = 7.0
            noise.inputs["Roughness"].default_value = 0.72
            links.new(stretch.outputs[0], noise.inputs[0])
            gr = _node(nodes, links, "ShaderNodeValToRGB", -650, -830)
            gr.color_ramp.elements[0].position = 0.30
            gr.color_ramp.elements[0].color = srgb("5C5042" if ext else "413A2F")
            gr.color_ramp.elements[1].position = 0.49
            links.new(noise.outputs[0], gr.inputs[0])
            film = _node(nodes, links, "ShaderNodeMixRGB", -270, -820)
            film.blend_type = "MULTIPLY"
            film.inputs[0].default_value = 0.31 if ext else 0.62
            links.new(col_final, film.inputs[1])
            links.new(gr.outputs[0], film.inputs[2])
            col_final = film.outputs[0]
        _apply_ao(nodes, links, bsdf, col_final, spec.get("ao", 0.25), 0.45)

        # 砖缝凹凸 + 积水区域压平法线
        inv = _node(nodes, links, "ShaderNodeMath", -660, 480)
        inv.operation = "SUBTRACT"
        inv.inputs[0].default_value = 1.0
        links.new(br.outputs["Fac"], inv.inputs[1])

        _node(nodes, links, "ShaderNodeMath", -440, 480)
        if kind == "wet_paver":
            # 积水区域平整无砖缝凹凸
            bp_ramp = _node(nodes, links, "ShaderNodeMapRange", -660, 340)
            bp_ramp.inputs["From Min"].default_value = 0.44
            bp_ramp.inputs["From Max"].default_value = 0.56
            bp_ramp.inputs["To Min"].default_value = spec.get("bump", 0.35)
            bp_ramp.inputs["To Max"].default_value = 0.02
            links.new(nz.outputs["Fac"], bp_ramp.inputs["Value"])
            bp = _node(nodes, links, "ShaderNodeBump", -220, 460)
            bp.inputs["Distance"].default_value = 0.005
            links.new(bp_ramp.outputs["Result"], bp.inputs["Strength"])
        else:
            bp = _node(nodes, links, "ShaderNodeBump", -220, 460)
            bp.inputs["Strength"].default_value = spec.get("bump", 0.3)
            bp.inputs["Distance"].default_value = 0.004
        links.new(inv.outputs[0], bp.inputs["Height"])
        links.new(bp.outputs["Normal"], bsdf.inputs["Normal"])

        # 粗糙度（wet_tile / wet_paver 含水渍高光变化）
        rr = _node(nodes, links, "ShaderNodeMapRange", -440, -480)
        if kind == "wet_paver":
            rr.inputs["From Min"].default_value = 0.42
            rr.inputs["From Max"].default_value = 0.56
            rr.inputs["To Min"].default_value = spec.get("rough", 0.58)
            rr.inputs["To Max"].default_value = 0.025
            links.new(nz.outputs["Fac"], rr.inputs["Value"])
            cw = _node(nodes, links, "ShaderNodeMapRange", -440, -680)
            cw.inputs["From Min"].default_value = 0.42
            cw.inputs["From Max"].default_value = 0.56
            cw.inputs["To Min"].default_value = 0.08
            cw.inputs["To Max"].default_value = 0.85
            links.new(nz.outputs["Fac"], cw.inputs["Value"])
            links.new(cw.outputs["Result"], bsdf.inputs["Coat Weight"])
            bsdf.inputs["Coat Roughness"].default_value = 0.03
        elif kind == "wet_tile":
            # 潮湿鞋印/拖把水渍（结合宏观与细微噪波）
            wet_mix = _node(nodes, links, "ShaderNodeMath", -640, -340)
            wet_mix.operation = "MULTIPLY"
            links.new(nz.outputs["Fac"], wet_mix.inputs[0])
            links.new(nz2.outputs["Fac"], wet_mix.inputs[1])
            rr.inputs["From Min"].default_value = 0.14
            rr.inputs["From Max"].default_value = 0.42
            rr.inputs["To Min"].default_value = spec.get("rough", 0.30) + 0.08
            rr.inputs["To Max"].default_value = 0.135
            links.new(wet_mix.outputs[0], rr.inputs["Value"])
            cw = _node(nodes, links, "ShaderNodeMapRange", -440, -680)
            cw.inputs["From Min"].default_value = 0.16
            cw.inputs["From Max"].default_value = 0.42
            cw.inputs["To Min"].default_value = 0.15
            cw.inputs["To Max"].default_value = 0.4
            links.new(wet_mix.outputs[0], cw.inputs["Value"])
            links.new(cw.outputs["Result"], bsdf.inputs["Coat Weight"])
            bsdf.inputs["Coat Roughness"].default_value = 0.05
        else:
            rr.inputs["From Min"].default_value = 0.2
            rr.inputs["From Max"].default_value = 0.8
            rr.inputs["To Min"].default_value = max(0.03, spec.get("rough", 0.4) - 0.06)
            rr.inputs["To Max"].default_value = spec.get("rough", 0.4) + 0.10
            links.new(nz.outputs["Fac"], rr.inputs["Value"])
            if spec.get("coat", 0) > 0:
                bsdf.inputs["Coat Weight"].default_value = spec["coat"]
                bsdf.inputs["Coat Roughness"].default_value = 0.08
        links.new(rr.outputs["Result"], bsdf.inputs["Roughness"])

    elif kind == "terrazzo":
        vor = _node(nodes, links, "ShaderNodeTexVoronoi", -720, 120)
        vor.inputs["Scale"].default_value = 158.0 if name == "quartz_8" else 48.0
        links.new(uvn, vor.inputs["Vector"])
        ramp = _node(nodes, links, "ShaderNodeValToRGB", -480, 120)
        ramp.color_ramp.elements[0].position = 0.15
        ramp.color_ramp.elements[0].color = srgb("B6B2A6" if name == "quartz_8" else "A89F8B")
        ramp.color_ramp.elements[1].position = 0.45
        ramp.color_ramp.elements[1].color = c
        links.new(vor.outputs["Distance"], ramp.inputs["Fac"])
        _apply_ao(nodes, links, bsdf, ramp.outputs["Color"], spec.get("ao", 0.3), 0.45)
        nz = _node(nodes, links, "ShaderNodeTexNoise", -720, -160)
        nz.inputs["Scale"].default_value = 2.0
        links.new(uvn, nz.inputs["Vector"])
        rr = _node(nodes, links, "ShaderNodeMapRange", -440, -160)
        rr.inputs["To Min"].default_value = 0.14
        rr.inputs["To Max"].default_value = 0.28
        links.new(nz.outputs["Fac"], rr.inputs["Value"])
        links.new(rr.outputs["Result"], bsdf.inputs["Roughness"])
        bsdf.inputs["Coat Weight"].default_value = 0.25
        bsdf.inputs["Coat Roughness"].default_value = 0.14

    elif kind == "wet_asphalt":
        nz_big = _node(nodes, links, "ShaderNodeTexNoise", -720, -120)
        nz_big.inputs["Scale"].default_value = 0.22
        nz_big.inputs["Detail"].default_value = 6.0
        links.new(obj, nz_big.inputs["Vector"])
        nz_fine = _node(nodes, links, "ShaderNodeTexNoise", -720, 140)
        nz_fine.inputs["Scale"].default_value = 35.0
        nz_fine.inputs["Detail"].default_value = 8.0
        links.new(obj, nz_fine.inputs["Vector"])
        rr = _node(nodes, links, "ShaderNodeMapRange", -420, -120)
        rr.inputs["From Min"].default_value = 0.40
        rr.inputs["From Max"].default_value = 0.62
        rr.inputs["To Min"].default_value = 0.68
        rr.inputs["To Max"].default_value = 0.05
        links.new(nz_big.outputs["Fac"], rr.inputs["Value"])
        links.new(rr.outputs["Result"], bsdf.inputs["Roughness"])
        bp = _node(nodes, links, "ShaderNodeBump", -220, 200)
        bp.inputs["Strength"].default_value = 0.25
        bp.inputs["Distance"].default_value = 0.004
        links.new(nz_fine.outputs["Fac"], bp.inputs["Height"])
        links.new(bp.outputs["Normal"], bsdf.inputs["Normal"])
        bsdf.inputs["Coat Weight"].default_value = 0.35
        bsdf.inputs["Coat Roughness"].default_value = 0.08

    elif kind == "plain":
        nz = _node(nodes, links, "ShaderNodeTexNoise", -720, -100)
        nz.inputs["Scale"].default_value = {"grass": 18, "bark": 8, "door_cream": 7}.get(
            name, 5.5 if spec.get("dirt") else 1.8
        )
        nz.inputs["Detail"].default_value = 6.0
        if name in ("bark", "door_cream"):
            grain = _node(nodes, links, "ShaderNodeVectorMath", -1090, -170)
            grain.operation = "MULTIPLY"
            grain.inputs[1].default_value = (4, 4, 0.31)
            links.new(obj, grain.inputs[0])
            links.new(grain.outputs[0], nz.inputs["Vector"])
        else:
            links.new(uvn, nz.inputs["Vector"])
        ramp = _node(nodes, links, "ShaderNodeValToRGB", -440, -100)
        if spec.get("dirt"):
            ramp.color_ramp.elements[0].position = 0.25
            ramp.color_ramp.elements[0].color = srgb("CCC6BA")
            ramp.color_ramp.elements[1].position = 0.72
            ramp.color_ramp.elements[1].color = (1, 1, 1, 1)
        else:
            ramp.color_ramp.elements[0].position = 0.30
            ramp.color_ramp.elements[0].color = (0.90, 0.90, 0.90, 1)
            ramp.color_ramp.elements[1].position = 0.70
            ramp.color_ramp.elements[1].color = (1, 1, 1, 1)
        links.new(nz.outputs["Fac"], ramp.inputs["Fac"])
        if name in ("grass", "bark"):
            ramp.color_ramp.elements[0].color = srgb("372F20")
            ramp.color_ramp.elements[0].position = 0.37
            ramp.color_ramp.elements[1].position = 0.63
        mix = _node(nodes, links, "ShaderNodeMixRGB", -240, 80)
        mix.blend_type = "MULTIPLY"
        mix.inputs["Fac"].default_value = (
            0.86 if name in ("grass", "bark") else 0.31 if spec.get("dirt") else 0.16
        )
        mix.inputs["Color1"].default_value = c
        links.new(ramp.outputs["Color"], mix.inputs["Color2"])
        _apply_ao(nodes, links, bsdf, mix.outputs["Color"], spec.get("ao", 0.0), 0.55)
        if spec.get("bump", 0) > 0:
            bp = _node(nodes, links, "ShaderNodeBump", -200, 350)
            bp.inputs["Strength"].default_value = spec["bump"]
            bp.inputs["Distance"].default_value = 0.003
            links.new(nz.outputs["Fac"], bp.inputs["Height"])
            links.new(bp.outputs["Normal"], bsdf.inputs["Normal"])
        if spec.get("sss", 0) > 0:
            # 叶片/草皮薄层透光（次表面），阴天漫射光下树冠明暗层次更接近实拍
            try:
                bsdf.inputs["Subsurface Weight"].default_value = spec["sss"]
                bsdf.inputs["Subsurface Radius"].default_value = (0.08, 0.14, 0.04)
                if "Subsurface Scale" in bsdf.inputs:
                    bsdf.inputs["Subsurface Scale"].default_value = spec.get("sss_scale", 0.06)
            except Exception as e:
                print("sss setup skipped:", e)

    elif name == "mirror9":
        noise = _node(nodes, links, "ShaderNodeTexNoise", -670, -150)
        links.new(uvn, noise.inputs["Vector"])
        noise.inputs["Scale"].default_value = 215.0
        noise.inputs["Detail"].default_value = 3.0
        ramp = _node(nodes, links, "ShaderNodeValToRGB", -410, -110)
        ramp.color_ramp.elements[0].position = 0.54
        ramp.color_ramp.elements[0].color = (0.023, 0.023, 0.023, 1.0)
        ramp.color_ramp.elements[1].position = 0.69
        ramp.color_ramp.elements[1].color = (0.21, 0.21, 0.21, 1.0)
        links.new(noise.outputs["Fac"], ramp.inputs["Fac"])
        links.new(ramp.outputs["Color"], bsdf.inputs["Roughness"])
    elif kind == "metal":
        nz = _node(nodes, links, "ShaderNodeTexNoise", -700, -100)
        nz.inputs["Scale"].default_value = 6.0
        links.new(uvn, nz.inputs["Vector"])
        rr = _node(nodes, links, "ShaderNodeMapRange", -420, -100)
        rr.inputs["To Min"].default_value = max(0.05, spec.get("rough", 0.4) - 0.06)
        rr.inputs["To Max"].default_value = spec.get("rough", 0.4) + 0.12
        links.new(nz.outputs["Fac"], rr.inputs["Value"])
        links.new(rr.outputs["Result"], bsdf.inputs["Roughness"])

    elif kind == "galvanized":
        vor = _node(nodes, links, "ShaderNodeTexVoronoi", -700, 80)
        vor.inputs["Scale"].default_value = 26.0
        links.new(uvn, vor.inputs["Vector"])
        ramp = _node(nodes, links, "ShaderNodeValToRGB", -440, 80)
        ramp.color_ramp.elements[0].color = srgb("8A9094")
        ramp.color_ramp.elements[1].color = srgb("C6CBCF")
        links.new(vor.outputs["Color"], ramp.inputs["Fac"])
        _apply_ao(nodes, links, bsdf, ramp.outputs["Color"], 0.35, 0.35)
        rr = _node(nodes, links, "ShaderNodeMapRange", -440, -160)
        rr.inputs["To Min"].default_value = 0.24
        rr.inputs["To Max"].default_value = 0.46
        links.new(vor.outputs["Distance"], rr.inputs["Value"])
        links.new(rr.outputs["Result"], bsdf.inputs["Roughness"])

    elif kind == "corrugated":
        wv = _node(nodes, links, "ShaderNodeTexWave", -700, 120)
        wv.wave_type = "BANDS"
        wv.inputs["Scale"].default_value = 6.0
        links.new(uvn, wv.inputs["Vector"])
        bp = _node(nodes, links, "ShaderNodeBump", -300, 220)
        bp.inputs["Strength"].default_value = 0.55
        bp.inputs["Distance"].default_value = 0.015
        links.new(wv.outputs["Fac"], bp.inputs["Height"])
        links.new(bp.outputs["Normal"], bsdf.inputs["Normal"])
        rgb = _node(nodes, links, "ShaderNodeRGB", -300, 80)
        rgb.outputs[0].default_value = c
        _apply_ao(nodes, links, bsdf, rgb.outputs[0], 0.35, 0.5)

    elif kind == "poster":
        br = _node(nodes, links, "ShaderNodeTexBrick", -720, 120)
        br.inputs["Scale"].default_value = 1.0
        br.inputs["Brick Width"].default_value = 0.38
        br.inputs["Row Height"].default_value = 0.22
        br.inputs["Mortar Size"].default_value = 0.012
        br.inputs["Color1"].default_value = c
        br.inputs["Color2"].default_value = srgb("F0ECE4")
        br.inputs["Mortar"].default_value = srgb("486488")
        links.new(uvn, br.inputs["Vector"])
        links.new(br.outputs["Color"], bsdf.inputs["Base Color"])
        bsdf.inputs["Coat Weight"].default_value = 0.72
        bsdf.inputs["Coat Roughness"].default_value = 0.04

    elif kind == "glass":
        bsdf.inputs["Transmission Weight"].default_value = spec.get("trans", 1.0)
        bsdf.inputs["IOR"].default_value = 1.48
        bsdf.inputs["Coat Weight"].default_value = 0.55
        bsdf.inputs["Coat Roughness"].default_value = 0.025

    elif kind == "curtain":
        wv = _node(nodes, links, "ShaderNodeTexWave", -700, 100)
        wv.inputs["Scale"].default_value = 3.5
        wv.inputs["Distortion"].default_value = 2.0
        wv.inputs["Detail"].default_value = 2.0
        links.new(uvn, wv.inputs["Vector"])
        ramp = _node(nodes, links, "ShaderNodeValToRGB", -420, 100)
        ramp.color_ramp.elements[0].color = srgb(spec["c2"])
        ramp.color_ramp.elements[1].color = srgb(spec["c1"])
        links.new(wv.outputs["Fac"], ramp.inputs["Fac"])
        links.new(ramp.outputs["Color"], bsdf.inputs["Base Color"])
        bsdf.inputs["Transmission Weight"].default_value = 0.14
        bsdf.inputs["Roughness"].default_value = spec.get("rough", 0.85)

    _mats[name] = m
    return m


# ----------------------------------------------------------------------------
# 网格构建器
# ----------------------------------------------------------------------------
class Kit:
    """网格构建器 v5（解耦版）
    - 作用域 self.scope = (楼栋, 楼层…)：同一专业组在不同作用域下各自生成独立网格对象；
    - finish() 按作用域路径自动建立嵌套集合（12栋 → 12栋·3F → 各专业对象），便于单独编辑/导出/替换；
    - SEG_DETAIL 统一加密所有曲面分段（圆柱/圆管/圆弧/胶囊/叶簇），提升面数与轮廓精度。
    """

    SEG_DETAIL = 1.5  # 曲面分段细化系数（v4 等效值 = 1.0）

    def __init__(self):
        self.groups = {}
        self.scope = ()  # 当前作用域路径，如 ('12栋', '3F')
        self._colls = {}  # 作用域路径 → bpy collection
        self.top_coll = None

    # ---------------- 作用域 / 集合 ----------------
    def set_scope(self, *names):
        self.scope = tuple(n for n in names if n)

    @contextmanager
    def at(self, *names):
        old = self.scope
        self.set_scope(*names)
        try:
            yield
        finally:
            self.scope = old

    def coll(self, path):
        """按作用域路径取/建嵌套集合（'12栋·3F' 之类，挂在上一级集合下）。"""
        path = tuple(path)
        if not path:
            return self.top_coll
        if path in self._colls:
            return self._colls[path]
        parent = self.coll(path[:-1]) if len(path) > 1 else self.top_coll
        c = bpy.data.collections.new("·".join(path))
        parent.children.link(c)
        self._colls[path] = c
        return c

    def g(self, name):
        key = (self.scope, name)
        G = self.groups.get(key)
        if G is None:
            G = self.groups[key] = dict(
                verts=[], faces=[], uvs=[], mats=[], smooth=[], matmap={}, scope=self.scope, part=name
            )
        return G

    def seg(self, n, mn=8):
        return max(mn, int(round(n * self.SEG_DETAIL)))

    def face(self, grp, pts, matname, uvs=None, smooth=False):
        G = self.g(grp)
        base = len(G["verts"])
        G["verts"].extend((float(p[0]), float(p[1]), float(p[2])) for p in pts)
        G["faces"].append(tuple(range(base, base + len(pts))))
        G["uvs"].append(uvs if uvs is not None else self._auto_uv(pts))
        G["mats"].append(G["matmap"].setdefault(matname, len(G["matmap"])))
        G["smooth"].append(smooth)

    @staticmethod
    def _auto_uv(pts):
        n = Vector((0, 0, 0))
        for i in range(len(pts)):
            a = Vector(pts[i])
            b = Vector(pts[(i + 1) % len(pts)])
            n.x += (a.y - b.y) * (a.z + b.z)
            n.y += (a.z - b.z) * (a.x + b.x)
            n.z += (a.x - b.x) * (a.y + b.y)
        if n.length == 0:
            return [(p[0], p[1]) for p in pts]
        n.normalize()
        if abs(n.z) > 0.7:
            return [(p[0], p[1]) for p in pts]
        tx, ty = -n.y, n.x
        l = hypot(tx, ty) or 1.0
        tx, ty = tx / l, ty / l
        return [(p[0] * tx + p[1] * ty, p[2]) for p in pts]

    def box(self, grp, cx, cy, z0, w, d, h, matname, ang=0.0):
        if w <= 0 or d <= 0 or h <= 0:
            return
        hw, hd = w / 2, d / 2
        if ang:
            c, s = cos(ang), sin(ang)
            P = lambda a, b: (cx + a * c - b * s, cy + a * s + b * c)
        else:
            P = lambda a, b: (cx + a, cy + b)
        ring = [P(-hw, -hd), P(hw, -hd), P(hw, hd), P(-hw, hd)]
        lo = [(x, y, z0) for x, y in ring]
        hi = [(x, y, z0 + h) for x, y in ring]
        self.face(grp, lo[::-1], matname)
        self.face(grp, hi, matname)
        for i in range(4):
            j = (i + 1) % 4
            self.face(grp, [lo[i], lo[j], hi[j], hi[i]], matname)

    def cyl(
        self, grp, cx, cy, z0, r, h, matname, segs=32, cap=True, smooth=True, r_top=None, a0=0.0, a1=2 * pi
    ):
        r2 = r if r_top is None else r_top
        n = self.seg(segs, 8)
        for i in range(n):
            b0 = a0 + (a1 - a0) * i / n
            b1 = a0 + (a1 - a0) * (i + 1) / n
            c0, s0, c1, s1 = cos(b0), sin(b0), cos(b1), sin(b1)
            p = [
                (cx + r * c0, cy + r * s0, z0),
                (cx + r * c1, cy + r * s1, z0),
                (cx + r2 * c1, cy + r2 * s1, z0 + h),
                (cx + r2 * c0, cy + r2 * s0, z0 + h),
            ]
            u0, u1 = b0 * r, b1 * r
            self.face(grp, p, matname, [(u0, z0), (u1, z0), (u1, z0 + h), (u0, z0 + h)], smooth)
        if cap:
            if r2 > 1e-5:
                ring = [
                    (cx + r2 * cos(a0 + (a1 - a0) * i / n), cy + r2 * sin(a0 + (a1 - a0) * i / n), z0 + h)
                    for i in range(n)
                ]
                self.face(grp, ring, matname, [(p[0], p[1]) for p in ring])
            ring = [
                (cx + r * cos(a0 + (a1 - a0) * i / n), cy + r * sin(a0 + (a1 - a0) * i / n), z0)
                for i in range(n)
            ]
            self.face(grp, ring[::-1], matname, [(p[0], p[1]) for p in ring[::-1]])

    def arc_solid(
        self,
        grp,
        cx,
        cy,
        r_in,
        r_out,
        z0,
        z1,
        a0,
        a1,
        matname,
        segs=48,
        top_mat=None,
        bot_mat=None,
        smooth=True,
    ):
        n = max(self.seg(segs, 6), math.ceil(abs(a1 - a0) * r_out / 0.105))
        for i in range(n):
            b0 = a0 + (a1 - a0) * i / n
            b1 = a0 + (a1 - a0) * (i + 1) / n
            c0, s0, c1, s1 = cos(b0), sin(b0), cos(b1), sin(b1)
            p = [
                (cx + r_out * c0, cy + r_out * s0, z0),
                (cx + r_out * c1, cy + r_out * s1, z0),
                (cx + r_out * c1, cy + r_out * s1, z1),
                (cx + r_out * c0, cy + r_out * s0, z1),
            ]
            u0, u1 = b0 * r_out, b1 * r_out
            self.face(grp, p, matname, [(u0, z0), (u1, z0), (u1, z1), (u0, z1)], smooth)
            p = [
                (cx + r_in * c1, cy + r_in * s1, z0),
                (cx + r_in * c0, cy + r_in * s0, z0),
                (cx + r_in * c0, cy + r_in * s0, z1),
                (cx + r_in * c1, cy + r_in * s1, z1),
            ]
            u0, u1 = b0 * r_in, b1 * r_in
            if r_in > 1e-6:
                self.face(grp, p, matname, [(u1, z0), (u0, z0), (u0, z1), (u1, z1)], smooth)
            tm = top_mat or matname
            bm = bot_mat or matname
            p = [
                (cx + r_in * c0, cy + r_in * s0, z1),
                (cx + r_out * c0, cy + r_out * s0, z1),
                (cx + r_out * c1, cy + r_out * s1, z1),
                (cx + r_in * c1, cy + r_in * s1, z1),
            ]
            # 实心扇形必须显式生成三角扇，否则去重时零内径四边形被过滤。
            if r_in <= 1e-6:
                p.pop()
            self.face(grp, p, tm, [(x, y) for x, y, _ in p])
            p = [
                (cx + r_in * c0, cy + r_in * s0, z0),
                (cx + r_in * c1, cy + r_in * s1, z0),
                (cx + r_out * c1, cy + r_out * s1, z0),
                (cx + r_out * c0, cy + r_out * s0, z0),
            ]
            if r_in <= 1e-6:
                p.pop(1)
            self.face(grp, p, bm, [(x, y) for x, y, _ in p])
        if abs(a1 - a0 - 2 * pi) < 1e-6:
            return
        for a, flip in ((a0, False), (a1, True)):
            c, s = cos(a), sin(a)
            p = [
                (cx + r_in * c, cy + r_in * s, z0),
                (cx + r_out * c, cy + r_out * s, z0),
                (cx + r_out * c, cy + r_out * s, z1),
                (cx + r_in * c, cy + r_in * s, z1),
            ]
            self.face(grp, p[::-1] if flip else p, matname)

    def tube(self, grp, p0, p1, r, matname, segs=10, smooth=True, caps=True):
        a, b = Vector(p0), Vector(p1)
        v = b - a
        if v.length < 1e-6:
            return
        segs = self.seg(segs, 6)
        v.normalize()
        u = v.orthogonal().normalized()
        w = v.cross(u)
        ring = [u * cos(2 * pi * i / segs) + w * sin(2 * pi * i / segs) for i in range(segs)]
        for i in range(segs):
            j = (i + 1) % segs
            p = [
                tuple(a + ring[i] * r),
                tuple(a + ring[j] * r),
                tuple(b + ring[j] * r),
                tuple(b + ring[i] * r),
            ]
            self.face(grp, p, matname, None, smooth)
        if caps:
            self.face(grp, [tuple(a + q * r) for q in ring][::-1], matname)
            self.face(grp, [tuple(b + q * r) for q in ring], matname)

    def quad(self, grp, p0, p1, p2, p3, matname, uvs=None, smooth=False):
        self.face(grp, [p0, p1, p2, p3], matname, uvs, smooth)

    def disc(self, grp, cx, cy, z, r, matname, segs=48):
        segs = self.seg(segs, 8)
        ring = [(cx + r * cos(2 * pi * i / segs), cy + r * sin(2 * pi * i / segs), z) for i in range(segs)]
        self.face(grp, ring, matname, [(p[0], p[1]) for p in ring])

    def sphere(self, grp, cx, cy, cz, r, matname, u=16, v=10, sz=1.0, sx=1.0, sy=1.0, smooth=True):
        """高分段平滑球/椭球（花盆、球状灌木、灯球、树根瘤等）"""
        u = self.seg(u, 8)
        v = self.seg(v, 5)
        rings = []
        for iv in range(1, v):
            phi = pi * iv / v
            sp, cp = sin(phi), cos(phi)
            rings.append(
                [
                    (
                        cx + r * sx * sp * cos(2 * pi * iu / u),
                        cy + r * sy * sp * sin(2 * pi * iu / u),
                        cz + r * sz * cp,
                    )
                    for iu in range(u)
                ]
            )
        top = (cx, cy, cz + r * sz)
        bot = (cx, cy, cz - r * sz)
        for iu in range(u):
            j = (iu + 1) % u
            self.face(
                grp,
                [top, rings[0][iu], rings[0][j]],
                matname,
                [(0.5, 1), (iu / u, 0.5), (j / u, 0.5)],
                smooth,
            )
            self.face(
                grp,
                [bot, rings[-1][j], rings[-1][iu]],
                matname,
                [(0.5, 0), (j / u, 0.5), (iu / u, 0.5)],
                smooth,
            )
        for iv in range(len(rings) - 1):
            for iu in range(u):
                j = (iu + 1) % u
                self.face(
                    grp,
                    [rings[iv][iu], rings[iv + 1][iu], rings[iv + 1][j], rings[iv][j]],
                    matname,
                    [(iu / u, iv / v), (iu / u, (iv + 1) / v), (j / u, (iv + 1) / v), (j / u, iv / v)],
                    smooth,
                )

    def tube_chain(self, grp, pts, r, matname, segs=10, r_end=None, joints=False, smooth=True):
        """多段折线圆管（弯曲枝干、气生根、软管）：r→r_end 线性收尖，joints=True 时拐点加球铰掩盖折角"""
        n = len(pts) - 1
        for i in range(n):
            ra = r + ((r_end if r_end is not None else r) - r) * (i / max(1, n))
            rb = r + ((r_end if r_end is not None else r) - r) * ((i + 1) / max(1, n))
            self.tube(grp, pts[i], pts[i + 1], (ra + rb) / 2, matname, segs, smooth=smooth)
            if joints and 0 < i:
                self.sphere(
                    grp, pts[i][0], pts[i][1], pts[i][2], rb * 1.04, matname, u=segs, v=max(6, segs // 2 + 2)
                )

    def puff(self, grp, cx, cy, cz, rx, ry, rz, matname, u_segs=12, v_segs=8, seed=0, lump=0.115):
        """平滑有机的柔润叶簇 v5：用低频连续起伏替代逐顶点随机抖动（随机抖动会让平滑着色仍显出硬棱面），
        轮廓呈不规则叶团，高分段法线连续过渡，光照下像蓬松树叶而不是多边形球。"""
        u_segs = self.seg(u_segs, 10)
        v_segs = self.seg(v_segs, 6)
        ph_s = (seed % 97) * 0.37 + 0.7

        def mod(th, phi, lp=lump, ps=ph_s):
            return 1.0 + lp * (
                sin(2.0 * th + ps) * sin(2.2 * phi + ps * 1.7)
                + 0.62 * sin(3.0 * th + ps * 2.3) * sin(3.4 * phi + ps * 0.6)
                + 0.46 * sin(5.0 * th + ps * 0.9) * sin(1.7 * phi + ps * 2.9)
            )

        rings = []
        for iv in range(1, v_segs):
            phi = pi * iv / v_segs
            sp, cp = sin(phi), cos(phi)
            row = []
            for iu in range(u_segs):
                th = 2 * pi * iu / u_segs
                m = mod(th, phi)
                row.append((cx + rx * sp * cos(th) * m, cy + ry * sp * sin(th) * m, cz + rz * cp * m))
            rings.append(row)
        top = (cx, cy, cz + rz * mod(0.3, 0.02))
        bot = (cx, cy, cz - rz * mod(0.3, pi - 0.02))
        for iu in range(u_segs):
            j = (iu + 1) % u_segs
            self.face(grp, [top, rings[0][iu], rings[0][j]], matname, [(0, 1), (0, 0), (1, 0)], True)
            self.face(grp, [bot, rings[-1][j], rings[-1][iu]], matname, [(0, 0), (1, 1), (0, 1)], True)
        for iv in range(len(rings) - 1):
            for iu in range(u_segs):
                j = (iu + 1) % u_segs
                self.face(
                    grp,
                    [rings[iv][iu], rings[iv + 1][iu], rings[iv + 1][j], rings[iv][j]],
                    matname,
                    [(0, 0), (0, 1), (1, 1), (1, 0)],
                    True,
                )

    @staticmethod
    def _stadium_pts(cx_w, cx_e, cy, r, segs=24):
        pts = []
        # 东半圆（-pi/2 -> +pi/2）
        for i in range(segs + 1):
            a = -pi / 2 + pi * i / segs
            pts.append((cx_e + r * cos(a), cy + r * sin(a)))
        # 西半圆（+pi/2 -> 3*pi/2）
        for i in range(segs + 1):
            a = pi / 2 + pi * i / segs
            pts.append((cx_w + r * cos(a), cy + r * sin(a)))
        return pts

    def stadium_solid(
        self, grp, cx_w, cx_e, cy, r, z0, z1, matname, top_mat=None, bot_mat=None, segs=24, smooth=True
    ):
        segs = self.seg(segs, 8)
        ring = self._stadium_pts(cx_w, cx_e, cy, r, segs)
        n = len(ring)
        u = 0.0
        for i in range(n):
            x0, y0 = ring[i]
            x1, y1 = ring[(i + 1) % n]
            du = hypot(x1 - x0, y1 - y0)
            if du < 1e-6:
                continue
            p = [(x0, y0, z0), (x1, y1, z0), (x1, y1, z1), (x0, y0, z1)]
            self.face(grp, p, matname, [(u, z0), (u + du, z0), (u + du, z1), (u, z1)], smooth)
            u += du
        tm = top_mat or matname
        bm = bot_mat or matname
        top_pts = [(x, y, z1) for x, y in ring]
        bot_pts = [(x, y, z0) for x, y in ring][::-1]
        self.face(grp, top_pts, tm, [(x, y) for x, y, _ in top_pts])
        self.face(grp, bot_pts, bm, [(x, y) for x, y, _ in bot_pts])

    def stadium_ring(
        self,
        grp,
        cx_w,
        cx_e,
        cy,
        r_in,
        r_out,
        z0,
        z1,
        matname,
        top_mat=None,
        bot_mat=None,
        segs=24,
        smooth=True,
    ):
        segs = self.seg(segs, 8)
        ro = self._stadium_pts(cx_w, cx_e, cy, r_out, segs)
        ri = self._stadium_pts(cx_w, cx_e, cy, r_in, segs)
        n = len(ro)
        uo = ui = 0.0
        tm = top_mat or matname
        bm = bot_mat or matname
        for i in range(n):
            j = (i + 1) % n
            xo0, yo0 = ro[i]
            xo1, yo1 = ro[j]
            xi0, yi0 = ri[i]
            xi1, yi1 = ri[j]
            duo = hypot(xo1 - xo0, yo1 - yo0)
            dui = hypot(xi1 - xi0, yi1 - yi0)
            if duo < 1e-6:
                continue
            self.face(
                grp,
                [(xo0, yo0, z0), (xo1, yo1, z0), (xo1, yo1, z1), (xo0, yo0, z1)],
                matname,
                [(uo, z0), (uo + duo, z0), (uo + duo, z1), (uo, z1)],
                smooth,
            )
            self.face(
                grp,
                [(xi1, yi1, z0), (xi0, yi0, z0), (xi0, yi0, z1), (xi1, yi1, z1)],
                matname,
                [(ui + dui, z0), (ui, z0), (ui, z1), (ui + dui, z1)],
                smooth,
            )
            p_top = [(xi0, yi0, z1), (xo0, yo0, z1), (xo1, yo1, z1), (xi1, yi1, z1)]
            p_bot = [(xi0, yi0, z0), (xi1, yi1, z0), (xo1, yo1, z0), (xo0, yo0, z0)]
            self.face(grp, p_top, tm, [(x, y) for x, y, _ in p_top])
            self.face(grp, p_bot, bm, [(x, y) for x, y, _ in p_bot])
            uo += duo
            ui += dui

    def finish(self, collection):
        """把每个 (作用域, 专业组) 写成独立对象，并挂到层级集合：华山12-13栋 / 12栋 / 12栋·3F / HS_12栋_3F_01_结构"""
        self.top_coll = collection
        obs = []
        for (scope, part), G in self.groups.items():
            if not G["verts"]:
                continue
            # 焊接重合顶点（原 v4 每面独立顶点 → 平滑法线实际不生效，曲面全是硬棱面焊接后 smooth=True 才真正平滑）
            key_to_new = {}
            new_verts = []
            remap = [0] * len(G["verts"])
            for vi, (x, y, z) in enumerate(G["verts"]):
                k = (round(x, 5), round(y, 5), round(z, 5))
                j = key_to_new.get(k)
                if j is None:
                    j = len(new_verts)
                    key_to_new[k] = j
                    new_verts.append((x, y, z))
                remap[vi] = j
            new_faces = []
            keep = []
            for fi, f in enumerate(G["faces"]):
                nf = tuple(remap[i] for i in f)
                if len(set(nf)) == len(nf) and len(nf) >= 3:
                    new_faces.append(nf)
                    keep.append(fi)
            G_faces = [G["faces"][i] for i in keep]
            G_uvs = [G["uvs"][i] for i in keep]
            G_mats = [G["mats"][i] for i in keep]
            G_smooth = [G["smooth"][i] for i in keep]
            me = bpy.data.meshes.new("ME_" + "_".join(tuple(scope) + (part,)))
            me.from_pydata(new_verts, [], new_faces)
            inv = {v: k for k, v in G["matmap"].items()}
            for i in range(len(G["matmap"])):
                me.materials.append(mat(inv[i]))
            me.polygons.foreach_set("material_index", G_mats)
            me.polygons.foreach_set("use_smooth", G_smooth)
            uvl = me.uv_layers.new(name="UVMap")
            li = 0
            for f, uv in zip(G_faces, G_uvs):
                for k in range(len(f)):
                    uvl.data[li].uv = uv[k]
                    li += 1
            me.update()
            oname = "HS_" + "_".join(tuple(scope) + (part,))
            ob = bpy.data.objects.new(oname, me)
            self.coll(scope).objects.link(ob)
            ob["scope"] = "/".join(scope)
            ob["part"] = part
            if part in ("01_结构", "02_立面", "03_室内", "05_陈设"):
                bev = ob.modifiers.new("Bevel", "BEVEL")
                bev.width = 0.005
                bev.segments = 2
                bev.limit_method = "ANGLE"
                bev.angle_limit = radians(38)
                bev.harden_normals = False
            obs.append(ob)
        return obs


K = Kit()

# ----------------------------------------------------------------------------
# 尺寸常量（对照白天实拍图精确校正：东广场 1F z=0，内院低一层 B1 z=-3.6；
# 最高两层西端呈【二级错落阶梯退台】：4F 退 3 开间，5F 在 4F 基础上再退 3 开间共退 6 开间）
# ----------------------------------------------------------------------------
NBAY = 19
BAY = 78.0 / NBAY
STEP_BAY_4F = 3  # 次高层（4F）西端退台缩进 3 个开间（约 12.3m）
STEP_BAY_5F = 6  # 最高层（5F）西端再退 3 个开间，共缩进 6 个开间（约 24.6m）
DEPTH = 11.0
CORR = 2.0
ROOM_V0 = 3.4
ROOM_V1 = 8.5
BALC_V1 = 10.8
G_H = 3.8
F_H = 3.5
B_H = 3.6
Z = [-3.6, 0.0, 3.8, 7.3, 10.8, 14.3]  # B1(-3.6), 1F(0.0), 2F(3.8), 3F(7.3), 4F(10.8), 5F(14.3)
Z_ROOF_3F = 10.8  # 一级退台屋面（3F 顶，bays 0..2）
Z_ROOF_4F = 14.3  # 二级退台屋面（4F 顶，bays 3..5）
Z_ROOF = 17.8  # 主屋顶（5F 顶，bays 6..18，12 栋、圆塔、13 栋齐平）
TC = (71.0, 8.0)
TC_W, TC_E = (71.0, 8.0), (78.0, 8.0)  # 劈成两半的圆塔：西半圆心 x=71，东半圆心贴齐 13 栋东端尖角 x=78
R_OUT, R_CORE, R_COL = (
    8.0,
    5.75,
    7.45,
)  # R_OUT=8.0 相切两栋，R_CORE=5.75 使环绕圆塔走廊宽 2.25m 与 2.0m 宿舍走廊等宽
PARA_H = 1.08

BLOCKS = [
    # 12 栋北侧全长均为外走廊，西楼梯位于 bay 6（直通 5F 顶层），1F 仅东广场段（14..18）用玻璃封闭
    dict(
        name="12",
        x0=20.0,
        x1=98.0,
        y_out=0.0,
        sgn=+1.0,
        stairs={6: "in", 13: "in"},
        modeA=set(range(NBAY)),
        glass1f={14, 15, 16, 17, 18},
    ),
    # 13 栋东段（15..18）南侧走廊连通圆塔，西/中段（0..14）南侧面朝内院为宿舍阳台、北侧为外走廊；西楼梯位于 bay 6
    dict(
        name="13",
        x0=0.0,
        x1=78.0,
        y_out=16.0,
        sgn=-1.0,
        stairs={6: "out", 14: "in"},
        modeA={15, 16, 17, 18},
        glass1f=set(),
    ),
]


def bay_start_for_level(lv):
    if lv == 3:
        return STEP_BAY_4F
    if lv >= 4:
        return STEP_BAY_5F
    return 0


def flabel(lv):
    """楼层标签：-1→B1，0→1F … 4→5F"""
    return "B1" if lv < 0 else "%dF" % (lv + 1)


def wy(b, v):
    return b["y_out"] - b["sgn"] * v


LEVELS = [(-1, Z[0], B_H, False), (0, Z[1], G_H, False)] + [(i, Z[i + 1], F_H, True) for i in range(1, 5)]


# ----------------------------------------------------------------------------
# 构件函数
# ----------------------------------------------------------------------------
def window_unit(
    grp,
    cx,
    cy,
    z,
    w,
    h,
    ang,
    frame_mat="aluminium",
    glass_mat="glass",
    sill=True,
    depth=0.07,
    grid=(2, 1),
    open_deg=0.0,
):
    c, s = cos(ang), sin(ang)

    def P(a, b):
        return cx + a * c - b * s, cy + a * s + b * c

    fw = 0.048
    for a in (-w / 2 + fw / 2, w / 2 - fw / 2):
        x, y = P(a, 0)
        K.box(grp, x, y, z, fw, depth, h, frame_mat, ang)
    for zz in (z, z + h - fw):
        x, y = P(0, 0)
        K.box(grp, x, y, zz, w, depth, fw, frame_mat, ang)
    # 若带开启扇角度，整体向走廊外侧倾开
    if abs(open_deg) > 1.0:
        oa = radians(open_deg)
        # 绕左侧或顶部铰链旋转的简化平开窗扇
        hx, hy = P(-w / 2 + fw, 0)
        vx = Vector((c, s, 0))
        vn = Vector((-s, c, 0))
        ld = vx * cos(oa) + vn * sin(oa)
        la = atan2(ld.y, ld.x)
        sw = w - 2 * fw
        lx, ly = hx + ld.x * sw / 2, hy + ld.y * sw / 2
        K.box(grp, lx, ly, z + fw, sw, 0.032, 0.035, frame_mat, la)
        K.box(grp, lx, ly, z + h - fw - 0.035, sw, 0.032, 0.035, frame_mat, la)
        K.box(grp, hx + ld.x * sw, hy + ld.y * sw, z + fw, 0.035, 0.032, h - 2 * fw, frame_mat, la)
        K.quad(
            grp,
            (hx, hy, z + fw),
            (hx + ld.x * sw, hy + ld.y * sw, z + fw),
            (hx + ld.x * sw, hy + ld.y * sw, z + h - fw),
            (hx, hy, z + h - fw),
            glass_mat,
            [(0, 0), (sw, 0), (sw, h), (0, h)],
        )
    else:
        nx, ny = grid
        for k in range(1, nx):
            x, y = P(-w / 2 + w * k / nx, 0)
            K.box(grp, x, y, z, 0.036, depth * 0.85, h, frame_mat, ang)
        for k in range(1, ny):
            x, y = P(0, 0)
            K.box(grp, x, y, z + h * k / ny - 0.018, w, depth * 0.85, 0.036, frame_mat, ang)
        x, y = P(0, 0)
        K.quad(
            grp,
            (x - c * w / 2, y - s * w / 2, z),
            (x + c * w / 2, y + s * w / 2, z),
            (x + c * w / 2, y + s * w / 2, z + h),
            (x - c * w / 2, y - s * w / 2, z + h),
            glass_mat,
            [(0, 0), (w, 0), (w, h), (0, h)],
        )
    if sill:
        x, y = P(0, depth * 0.75)
        K.box(grp, x, y, z - 0.045, w + 0.12, depth * 1.7, 0.045, "white_tile", ang)


# 标准阳台的分户、门窗与盥洗设施。长度单位均为米。
MAT_SPEC.update(
    {
        "porcelain_8": dict(kind="plain", c="FCFBF4", rough=0.16, bump=0.015),
        "quartz_8": dict(kind="terrazzo", c="DFDED4", rough=0.28, bump=0.055, ao=0.19),
        "tap_8": dict(kind="metal", c="D4DFE0", rough=0.11, metal=0.96),
        "soap_8": dict(kind="plain", c="639A99", rough=0.29),
        "glazing_8": dict(kind="glass", c="ACBEBB", rough=0.09, trans=0.83),
    }
)


def balcony_bank(b, lv):
    # 同向连排内两两配对，楼梯、退台及阳台转向处断开。奇数排的端头单独收口。
    spans = []
    for i in range(bay_start_for_level(lv), NBAY):
        if i in b["stairs"]:
            continue
        if not spans or i != spans[-1][-1] + 1 or ((i in b["modeA"]) != (i - 1 in b["modeA"])):
            spans.append([])
        spans[-1].append(i)
    sides = {}
    for span in spans:
        if len(span) % 2:
            if span[0] % 2:
                sides[span.pop(0)] = -1
            else:
                sides[span.pop()] = 1
        for a, c in zip(span[::2], span[1::2]):
            sides[a], sides[c] = 1, -1
    return sides


def balcony_leaf(m):
    # 局部原点在阳台一侧的合页轴。所有五金随同一片门扇旋转。
    g = "门扇"

    def B(x, y, z, w, d, h, mt="metal_white"):
        m.box(g, x, y, z, w, d, h, mt)

    for x in (0.041, 0.835):
        B(x, -0.024, 0.035, 0.076, 0.042, 2.02)
    for h, t in ((0.035, 0.105), (0.854, 0.096), (1.982, 0.073)):
        B(0.438, -0.024, h, 0.720, 0.042, t)
    B(0.438, -0.024, 0.14, 0.721, 0.022, 0.714, "door_white")
    B(0.438, -0.024, 0.95, 0.721, 0.009, 1.032, "glass_frosted")
    for s in (-1, 1):
        for x in (0.086, 0.79):
            B(x, -0.024 + s * 0.014, 0.95, 0.013, 0.01, 1.032, "aluminium")
        for h in (0.951, 1.968):
            B(0.438, -0.024 + s * 0.014, h, 0.704, 0.012, 0.014, "aluminium")
        B(0.83, -0.024 + s * 0.025, 0.858, 0.045, 0.01, 0.187, "rail_dark")
        m.tube(g, (0.83, -0.024 + s * 0.028, 0.992), (0.83, -0.024 + s * 0.077, 0.992), 0.014, "steel", 12)
        m.tube(
            g, (0.83, -0.024 + s * 0.077, 0.992), (0.705, -0.024 + s * 0.077, 0.992), 0.012, "rail_dark", 12
        )
        m.tube(g, (0.83, -0.024 + s * 0.028, 0.918), (0.83, -0.024 + s * 0.034, 0.918), 0.010, "tap_8", 12)
    for h in (0.26, 1.10, 1.85):
        m.cyl(g, 0, 0, h, 0.012, 0.094, "steel", 20)
        B(0.019, -0.002, h + 0.03, 0.034, 0.004, 0.034, "steel")


# 近景补图：瓷砖洗台，靠墙直接落水。局部 +X 指向栏板，+Y 从分户墙指向使用者。
for key, c, r in [
    ("ivory9", "EDE7DB", 0.23),
    ("ivoryB9", "E3DBCD", 0.28),
    ("grout9", "6D6258", 0.73),
    ("moss9", "494521", 0.83),
    ("dirt9", "372F28", 0.75),
    ("pink9", "F299AF", 0.27),
    ("coral9", "F69178", 0.29),
    ("aqua9", "529BCD", 0.32),
    ("teal9", "82C9CA", 0.28),
    ("navy9", "193372", 0.38),
    ("cream9", "E1CAA0", 0.39),
    ("braid9", "EFE5CF", 0.53),
    ("glasslid9", "1C2530", 0.105),
    ("lid9", "3F4446", 0.24),
    ("gasket9", "35332F", 0.61),
    ("label9", "DBDFD7", 0.42),
]:
    MAT_SPEC[key] = dict(
        kind="plain", c=c, rough=r, bump=0.09, dirt=key in ("ivory9", "ivoryB9", "grout9", "braid9", "lid9")
    )
MAT_SPEC["floor9"] = dict(
    MAT_SPEC["floor_grey"], bw=0.10, rh=0.10, mortar_sz=0.00145, c1="BBB1A1", c2="A9998B", rough=0.48
)
MAT_SPEC["mirror9"] = dict(kind="metal", c="D2D6CF", rough=0.047, metal=1.0)


def wet_tools(m, g):
    def B(x, y, z, w, d, h, mt):
        m.box(g, x, y, z, w, d, h, mt)

    def T(a, b, r, mt="tap_8", seg=16):
        m.tube(g, a, b, r, mt, seg)

    def C(x, y, z, r, h, mt="tap_8", rt=None, n=20):
        m.cyl(g, x, y, z, r, h, mt, n, r_top=rt)

    def pipe(path, r, mt="tap_8", n=12):
        # Catmull-Rom 曲线扫掠，截面沿软管平行移动
        ps = [Vector(p) for p in path]
        pts = []
        for i in range(len(ps) - 1):
            a, b, c, d = ps[max(i - 1, 0)], ps[i], ps[i + 1], ps[min(len(ps) - 1, i + 2)]
            for j in range(6):
                t = j / 6
                pts.append(
                    0.5
                    * (
                        2 * b
                        + (c - a) * t
                        + (2 * a - 5 * b + 4 * c - d) * t * t
                        + (-a + 3 * b - 3 * c + d) * t * t * t
                    )
                )
        pts.append(ps[-1])
        u = Vector((1.0, 0, 0))
        last = None
        for i, p in enumerate(pts):
            axis = (pts[min(i + 1, len(pts) - 1)] - pts[max(0, i - 1)]).normalized()
            if abs(u.dot(axis)) > 0.998:
                u = Vector((0, 1, 0))
            u = (u - axis * u.dot(axis)).normalized()
            v = axis.cross(u)
            ring = [p + (u * cos(k * 2 * pi / n) + v * sin(k * 2 * pi / n)) * r for k in range(n)]
            if last:
                for k in range(n):
                    m.face(g, [last[k - 1], last[k], ring[k], ring[k - 1]], mt, smooth=True)
            last = ring

    def rect(x, y, w, d, r, n=6):
        return [
            (x + sx * (w / 2 - r) + r * cos(a), y + sy * (d / 2 - r) + r * sin(a))
            for j, (sx, sy) in enumerate(((1, 1), (-1, 1), (-1, -1), (1, -1)))
            for k in range(n)
            for a in [(j + k / (n - 1)) * pi / 2]
        ]

    return B, T, C, pipe, rect


def washbench(m, L, H):
    g = "平洗台"
    B, T, C, pipe, rect = wet_tools(m, g)
    a = L / 2
    z = 0.81
    D = 0.578
    r = 0.045
    dy = 0.121

    # 一体砂浆板，近墙低 6 mm，台面排水孔贯通至板底。
    def height(y):
        return z + 0.010 * (y - dy)

    n = 64

    def rim(radius, offset):
        return [
            (
                radius * cos(i * pi / 32),
                dy + radius * sin(i * pi / 32),
                height(dy + radius * sin(i * pi / 32)) + offset,
            )
            for i in range(n)
        ]

    def boundary(offset):
        chain = []
        for p, q in [((a, 0), (a, D)), ((a, D), (-a, D)), ((-a, D), (-a, 0)), ((-a, 0), (a, 0))]:
            for i in range(16):
                y = p[1] + i * (q[1] - p[1]) / 16
                chain.append((p[0] + i * (q[0] - p[0]) / 16, y, height(y) + offset))
        return chain[8:] + chain[:8]

    paths = [boundary(-0.09), boundary(0), rim(0.046, 0), rim(0.044, -0.09)]
    for j in range(4):
        q, s = paths[j], paths[(j + 1) % 4]
        for i in range(n):
            m.face(g, [q[i - 1], q[i], s[i], s[i - 1]], "ivory9" if j != 3 else "ivoryB9")

    # 台面瓷砖缝，圆形滤网替换缝线交点
    def seam(x0, y0, x1, y1, mt="grout9"):
        m.face(g, [(x, y, height(y) + 0.0007) for x, y in ((x0, y0), (x1, y0), (x1, y1), (x0, y1))], mt)

    for x in [-a / 2, 0, a / 2] if L < 1.5 else [L * j / 6 for j in range(-2, 3)]:
        if x == 0:
            seam(-0.001, 0, 0.001, dy - r)
            seam(-0.001, dy + r, 0.001, D)
        else:
            seam(x - 0.001, 0, x + 0.001, D)
        B(x, D + 0.0003, height(D) - 0.09, 0.002, 0.001, 0.09, "grout9")
    for y in (dy, 0.355, 0.553):
        if y == dy:
            seam(-a, y - 0.001, -r, y + 0.001)
            seam(r, y - 0.001, a, y + 0.001)
        else:
            seam(-a, y - 0.001, a, y + 0.001)
    B(0, D + 0.0006, height(D) - 0.0055, L, 0.001, 0.0016, "ivoryB9")

    def drain(x, y, h, scale):
        C(x, y, h - 0.011, 0.0465 * scale, 0.011, "dirt9", n=40)
        for ra, rb in ((0.036, 0.041), (0.013, 0.018)):
            m.arc_solid(g, x, y, ra * scale, rb * scale, h, h + 0.002, 0, 2 * pi, "ivoryB9", 44)
        for k in range(16):
            t = k * pi / 8
            m.box(
                g,
                x + 0.027 * scale * cos(t),
                y + 0.027 * scale * sin(t),
                h,
                0.02 * scale,
                0.004 * scale,
                0.00199,
                "ivory9",
                t,
            )

    drain(0, dy, z + 0.0009, 1)
    B(0, 0.289, 0.001, L, 0.576, 0.008, "floor9")
    drain(a - 0.22, 0.239, 0.011, 0.89)
    # 局部返潮与台面收边
    rg = random.Random(9)
    for j in range(325):
        x = rg.uniform(-a + 0.02, a - 0.02)
        w = rg.uniform(0.001, 0.007)
        h = rg.uniform(0.001, 0.009) * (0.35 + max(0, cos(x * 8)))
        m.face(
            g,
            [
                (x - w, 0.004, z - 0.002),
                (x + w, 0.004, z - 0.002),
                (x + w * 0.54, 0.004, z + h * 0.65),
                (x - w * 0.3, 0.004, z + h),
            ],
            rg.choice(("moss9", "grout9", "dirt9")),
        )
        y = rg.uniform(0.003, 0.014) * (0.30 + max(0, cos(x * 9)))
        if abs(x) < 0.031:
            y += rg.uniform(0.001, 0.02)
        m.face(
            g,
            [
                (x - w, 0.002, z + 0.0001),
                (x + w, 0.002, z + 0.0001),
                (x + w * 0.32, y, height(y) + 0.0004),
                (x - w * 0.7, y * 0.57, height(y * 0.57) + 0.0004),
            ],
            rg.choice(("moss9", "grout9", "moss9")),
        )
    for i in range(385):
        x = rg.gauss(0, 0.055)
        y = rg.uniform(0.001, 0.114) * math.exp(-abs(x) * 10)
        q = rg.uniform(0.0003, 0.002)
        if hypot(x, y - dy) < 0.047:
            continue
        mt = rg.choice(("grout9", "moss9", "grout9", "moss9"))
        seam(x - q, y - q, x + q, y + q, mt)
    B(0, 0.002, z, L, 0.005, 0.004, "grout9")
    # 回墙排水短管，台下悬空
    C(0, dy, 0.62, 0.032, 0.114, "pvc_white")
    C(0, dy, 0.684, 0.043, 0.039, "pvc_white")
    pipe(
        [(0, dy, 0.64), (0, dy, 0.599), (0, 0.10, 0.57), (0, 0.057, 0.565), (0, -0.006, 0.565)],
        0.031,
        "pvc_white",
    )
    # 外侧栏板内白釉面收口、细长明管和右侧排水立管
    B(a - 0.079, 0.003, 0, 0.158, 0.008, H, "white_tile")
    B(a + 0.01, 0.287, 0, 0.02, 0.574, 1.047, "white_tile")
    B(a + 0.034, 0.289, 1.046, 0.09, 0.578, 0.039, "white_tile")
    xp = -a + 0.064
    for zz, hh in ((0, z - 0.089), (z, H - z)):
        C(xp, 0.073, zz, 0.052, hh, "pvc_white", n=32)
    for h in (0.39, z + 0.177, z + 0.205, 2.31):
        C(xp, 0.073, h, 0.057, 0.025, "pvc_white", n=32)
    C(xp + 0.098, 0.027, z, 0.010, H - z, "pvc_white")
    for h in (z + 0.062, z + 0.395, z + 1.16, 2.65):
        B(xp + 0.098, 0.022, h, 0.031, 0.044, 0.014, "metal_white")
    # 薄圆角镜，正反面及深色封边
    W = min(0.846, L - 0.266)
    X = 0.034
    frame = rect(X, z + 0.732, W, 0.676, 0.025, 10)
    for y in (0.009, 0.018):
        m.face(
            g,
            [(x, y, h) for x, h in (frame[::-1] if y > 0.01 else frame)],
            "mirror9" if y > 0.01 else "gasket9",
        )
    for i, (x, h) in enumerate(frame):
        u, v = frame[i - 1]
        m.face(g, [(u, 0.009, v), (u, 0.018, v), (x, 0.018, h), (x, 0.009, h)], "gasket9")
    B(X, 0.012, z + 0.393, W - 0.05, 0.013, 0.003, "gasket9")
    # 墙装双出水龙头，一路朝下，一路接洗衣机
    t = z + 0.225
    T((0.09, -0.008, t), (0.09, 0.025, t), 0.031, "b1_gray", 24)
    T((0.09, 0.021, t), (0.09, 0.103, t), 0.016)
    T((0.09, 0.083, t), (-0.003, 0.083, t), 0.015)
    for u in (0.058, 0.078):
        T((u, 0.083, t), (u + 0.009, 0.083, t), 0.019, "b1_gray", 6)
    C(0.09, 0.103, t - 0.05, 0.013, 0.072)
    C(0.09, 0.103, t - 0.064, 0.011, 0.016)
    C(0.09, 0.103, t - 0.05, 0.016, 0.012)
    pipe(
        [(0.020, 0.083, t), (-0.001, 0.083, t), (-0.009, 0.109, t - 0.006), (-0.009, 0.12, t - 0.021)], 0.014
    )
    C(0.024, 0.083, t, 0.016, 0.036, "b1_gray", 0.011)
    C(0.024, 0.083, t + 0.031, 0.009, 0.012)
    T((0.024, 0.083, t + 0.036), (0.018, 0.073, t + 0.067), 0.004)
    C(-0.009, 0.12, t - 0.039, 0.016, 0.019, "pvc_white")
    C(-0.009, 0.12, t - 0.061, 0.010, 0.021, "galvanized")
    # 金属夹箍与垂直入墙段
    T((0.09, 0.105, t + 0.021), (0.089, 0.105, t + 0.03), 0.012)
    C(0.09, 0.106, t + 0.03, 0.008, 0.003, "navy9")


def laundry9(m, L, variation):
    g = "洗衣机与洗涤剂"
    B, T, C, pipe, rect = wet_tools(m, g)
    a = L / 2
    z = 0.81
    x = -a + 0.372
    y = 0.899
    A = "appliance"

    def loft(rows, mt):
        last = None
        for xc, yc, h, w, d, rr in rows:
            ring = [(u, v, h) for u, v in rect(xc, yc, w, d, rr)]
            if last:
                for j in range(len(ring)):
                    m.face(g, [last[j - 1], last[j], ring[j], ring[j - 1]], mt, smooth=True)
            else:
                m.face(g, ring[::-1], mt)
            last = ring
        m.face(g, last, mt)

    def shell(x, y, h, w, d, t, r, mt):
        loft([(x, y, h, w, d, r), (x, y, h + t, w, d, r)], mt)

    # 滚边上开盖、烟灰观察窗、接头、控制板和底脚
    for u in (-0.217, 0.217):
        for v in (-0.218, 0.218):
            C(x + u, y + v, 0, 0.038, 0.053, "rubber")
    shell(x, y, 0.042, 0.554, 0.558, 0.755, 0.024, A)
    shell(x, y, 0.783, 0.575, 0.582, 0.087, 0.034, "b1_gray")
    shell(x, y, 0.849, 0.572, 0.581, 0.055, 0.035, "lid9")
    shell(x, y + 0.018, 0.903, 0.523, 0.473, 0.008, 0.022, "gasket9")
    shell(x, y + 0.022, 0.911, 0.49, 0.437, 0.007, 0.017, "glasslid9")
    B(x, y + 0.199, 0.918, 0.212, 0.023, 0.009, "lid9")
    B(x, y + 0.263, 0.905, 0.496, 0.044, 0.008, "rail_dark")
    for j in range(8):
        C(x - 0.206 + j * 0.058, y + 0.262, 0.913, 0.012, 0.003, "label9" if j < 7 else "coral9")
    C(x - 0.135, 0.643, 0.901, 0.022, 0.039, "pvc_white")
    # 发白的软管从龙头向右绕行，再贴台面接到洗衣机
    pipe(
        [
            (-0.009, 0.12, z + 0.169),
            (-0.014, 0.124, z + 0.144),
            (-0.061, 0.131, z + 0.114),
            (-0.183, 0.161, z + 0.135),
            (-0.226, 0.238, z + 0.119),
            (-0.083, 0.332, z + 0.055),
            (-0.088, 0.515, z + 0.017),
            (x - 0.13, 0.54, z + 0.041),
            (x - 0.135, 0.57, z + 0.124),
            (x - 0.135, 0.613, 0.96),
            (x - 0.135, 0.643, 0.942),
        ],
        0.0087,
        "braid9",
    )
    C(x - 0.135, 0.643, 0.935, 0.016, 0.014, "metal_white")
    pipe(
        [
            (x + 0.18, 0.649, 0.16),
            (x + 0.216, 0.56, 0.054),
            (0.024, 0.452, 0.033),
            (0.11, 0.23, 0.032),
            (a - 0.22, 0.24, 0.037),
        ],
        0.018,
        "b1_gray",
    )

    # 洗涤剂瓶，肩部收口、开孔把手、螺纹盖和印刷色块
    def jug(cx, cy, h, color, cap, flip, seed):
        s = h / 0.31
        bot = z + 0.010 * (cy - 0.121)
        rows = [
            (cx + off * s * flip, cy, bot + dz * s, w * s, d * s, rad * s)
            for dz, w, d, rad, off in (
                (0, 0.123, 0.091, 0.019, 0),
                (0.011, 0.14, 0.105, 0.025, 0),
                (0.044, 0.14, 0.106, 0.026, 0),
                (0.184, 0.126, 0.10, 0.023, -0.006),
                (0.224, 0.116, 0.091, 0.024, -0.006),
                (0.252, 0.084, 0.072, 0.023, -0.001),
                (0.26, 0.05, 0.055, 0.018, 0.009),
            )
        ]
        loft(rows, color)

        def p(u, v, h):
            return (cx + flip * s * u, cy + s * v, bot + s * h)

        pipe(
            [
                p(0.045, 0, 0.026),
                p(0.081, 0, 0.043),
                p(0.104, 0, 0.092),
                p(0.105, 0, 0.172),
                p(0.082, 0, 0.218),
                p(0.031, 0, 0.238),
            ],
            0.0135 * s,
            color,
            8,
        )
        C(*p(0.009, 0, 0.256), 0.029 * s, 0.014 * s, color)
        C(*p(0.009, 0, 0.27), 0.026 * s, 0.041 * s, cap, n=16)
        for j in range(12):
            ang = j * pi / 6
            C(*p(0.009 + 0.026 * cos(ang), 0.026 * sin(ang), 0.273), 0.0012 * s, 0.035 * s, cap, n=4)
        B(*p(-0.014, 0.053, 0.045), 0.082 * s, 0.002 * s, 0.126 * s, "label9")
        B(*p(-0.014, 0.0545, 0.143), 0.072 * s, 0.0014 * s, 0.019 * s, cap)
        for k in range(7):
            B(
                *p(-0.014, 0.0545, 0.056 + 0.011 * k),
                (0.042 + 0.019 * abs(cos(k + seed))) * s,
                0.001 * s,
                0.0024 * s,
                "b1_gray",
            )

    jug(a - 0.114, 0.113, 0.292, "cream9", "fin", 1, 1)
    jug(a - 0.261, 0.192, 0.296, "ivory9", "teal9", 1, 3)
    jug(a - 0.12, 0.322, 0.228, "aqua9", "metal_white", 1, 4)
    jug(-a + 0.136, 0.193, 0.317, "ivory9", "navy9", 1, 8)
    jug(-a + 0.126, 0.335, 0.357, "coral9", "ivoryB9", 1, 5)
    jug(-a + 0.294, 0.413, 0.197, "pink9", "pink9", 1, 6)


def door_unit(grp, cx, cy, z, ang, mat_leaf="door_cream", w=0.92, h=2.02, open_deg=0.0):
    c, s = cos(ang), sin(ang)

    def P(a, b):
        return cx + a * c - b * s, cy + a * s + b * c

    for a in (-w / 2 - 0.035, w / 2 + 0.035):
        x, y = P(a, 0)
        K.box(grp, x, y, z, 0.07, 0.22, h + 0.07, "door_cream", ang)
    x, y = P(0, 0)
    K.box(grp, x, y, z + h, w + 0.14, 0.22, 0.07, "door_cream", ang)
    oa = radians(open_deg)
    hx, hy = P(-w / 2, 0)
    vx = Vector((c, s, 0))
    vn = Vector((-s, c, 0))
    leaf_dir = vx * cos(oa) + vn * sin(oa)
    la = atan2(leaf_dir.y, leaf_dir.x)
    lx, ly = hx + leaf_dir.x * w / 2, hy + leaf_dir.y * w / 2
    K.box(grp, lx, ly, z + 0.01, w - 0.02, 0.045, h - 0.03, mat_leaf, la)
    # 奶白轻纹门板，外侧锁盒、转轴、压把与门底包边
    normal = Vector((-sin(la), cos(la), 0))

    def fit(a, b, h, dx, dy, dz, mt):
        x, y, _ = Vector((hx, hy, 0)) + leaf_dir * a + normal * b
        K.box(grp, x, y, z + h, dx, dy, dz, mt, la)

    fit(w / 2, 0.026, 0.02, w - 0.03, 0.01, 0.065, "appliance")
    fit(0.105, 0.032, 0.89, 0.064, 0.024, 0.235, "rail_dark")
    fit(0.105, 0.068, 1.025, 0.035, 0.078, 0.036, "steel")
    fit(0.16, 0.103, 1.028, 0.15, 0.029, 0.024, "rail_dark")
    fit(0.105, 0.048, 0.93, 0.018, 0.009, 0.034, "black")
    for hh in (0.28, 1.0, 1.73):
        fit(w - 0.014, 0.034, hh, 0.022, 0.022, 0.102, "steel")


def anchor_foot(m):
    for x in (-0.032, 0.032):
        for y in (-0.032, 0.032):
            m.cyl("地脚", x, y, 0.0118, 0.0099, 0.0021, "galvanized", 12)
            m.cyl("地脚", x, y, 0.0138, 0.0073, 0.005, "steel", 6)
    m.box("地脚", 0, 0, 0.012, 0.049, 0.049, 0.018, "steel")


def railing(grp, p0, p1, z, h=PARA_H, post_step=1.0, matname="steel"):
    """横向不锈钢圆管栏杆"""
    x0, y0 = p0
    x1, y1 = p1
    dx, dy = x1 - x0, y1 - y0
    L = hypot(dx, dy)
    if L < 0.05:
        return
    ang = atan2(dy, dx)
    n = max(1, int(round(L / post_step)))
    for i in range(n + 1):
        t = i / n
        px, py = x0 + dx * t, y0 + dy * t
        K.box(grp, px, py, z, 0.042, 0.042, h, matname, ang)
        K.box(grp, px, py, z, 0.094, 0.094, 0.012, matname, ang)  # 柱脚方形法兰底座
        instance("地脚螺栓", anchor_foot, (px, py, z), ang)
        K.cyl(grp, px, py, z + h, 0.032, 0.022, matname, segs=10)  # 圆管柱帽
    for frac in (0.95, 0.77, 0.57, 0.37, 0.17):
        K.tube(
            grp,
            (x0, y0, z + h * frac),
            (x1, y1, z + h * frac),
            0.018 if frac < 0.9 else 0.022,
            matname,
            segs=18,
        )


def arc_railing(grp, cx, cy, r, a0, a1, z, h=PARA_H, step=1.1, matname="steel"):
    n = max(1, int(round((a1 - a0) * r / step)))
    for i in range(n + 1):
        a = a0 + (a1 - a0) * i / n
        px, py = cx + r * cos(a), cy + r * sin(a)
        K.box(grp, px, py, z, 0.045, 0.045, h, matname, a)
        K.box(grp, px, py, z, 0.098, 0.098, 0.012, matname, a)  # 柱脚方形法兰底座
        instance("地脚螺栓", anchor_foot, (px, py, z), a)
        K.cyl(grp, px, py, z + h, 0.034, 0.022, matname, segs=10)  # 圆管柱帽
    # 实拍中的圆截面弧管，环向平滑法线
    for frac in (0.95, 0.77, 0.57, 0.37, 0.17):
        last = None
        for k in range(n * 6 + 1):
            t = a0 + (a1 - a0) * k / (n * 6)
            d = 0.024 if frac > 0.9 else 0.014
            ring = [
                ((r + d * cos(q)) * cos(t) + cx, (r + d * cos(q)) * sin(t) + cy, z + h * frac + d * sin(q))
                for q in [pi * j / 6 for j in range(12)]
            ]
            if last:
                for j in range(12):
                    K.face(grp, [last[j - 1], ring[j - 1], ring[j], last[j]], matname, smooth=True)
            last = ring


# 模块仅建一次。各实例仍归入其所在楼层，选中后可单独移动。
masters = {}


def instance(label, make, loc, ang, size=(1, 1, 1), tilt=0):
    if label not in masters:
        kit = Kit()
        make(kit)
        temp = kit.finish(K.top_coll)[0]
        masters[label] = temp.data
        temp.data.name = "共享_" + label
        bpy.data.objects.remove(temp, do_unlink=True)
    o = bpy.data.objects.new("HS_" + "_".join(K.scope) + "_" + label, masters[label])
    o.location = loc
    o.rotation_euler = (0, tilt, ang)
    o.scale = size
    o["part"] = label
    o["scope"] = "/".join(K.scope)
    K.coll(K.scope).objects.link(o)
    return o


def condenser(m):
    g = "外机"

    def B(x, y, z, w, d, h, mt="metal_white"):
        m.box(g, x, y, z, w, d, h, mt)

    def T(a, b, r, mt="galvanized", seg=7):
        m.tube(g, a, b, r, mt, seg)

    B(0, 0, 0.014, 0.842, 0.334, 0.566)
    B(0, 0, 0.58, 0.862, 0.35, 0.024)
    B(0, 0, 0, 0.852, 0.348, 0.025, "appliance")
    B(-0.306, 0.173, 0.038, 0.006, 0.013, 0.51, "appliance")
    B(-0.351, 0.173, 0.45, 0.069, 0.011, 0.045, "sign_blue")
    B(-0.351, 0.174, 0.397, 0.081, 0.012, 0.032, "poster_mix")
    for j in range(6):
        B(-0.351, 0.174, 0.24 + j * 0.018, 0.074, 0.012, 0.006, "fan")
    for i in range(18):
        B(-0.423, 0, 0.09 + i * 0.024, 0.007, 0.23, 0.011, "fin")
    for x in (-0.285, 0.285):
        B(x, -0.067, -0.064, 0.043, 0.52, 0.042, "galvanized")
        B(x, -0.313, -0.044, 0.05, 0.035, 0.43, "galvanized")
        T((x, -0.297, 0.294), (x, 0.145, -0.03), 0.014)
        for y in (-0.125, 0.128):
            B(x, y, -0.043, 0.055, 0.06, 0.043, "rubber")
    cx, cz = 0.099, 0.302
    T((cx, 0.167, cz), (cx, 0.179, cz), 0.254, "fin", 40)

    def radial(t, r, d):
        return (cx + r * cos(t), d, cz + r * sin(t))

    for i in range(5):
        a = i * 2 * pi / 5
        m.face(
            g,
            [
                radial(a + da, r, 0.181)
                for da, r in ((0, 0.04), (-0.22, 0.16), (0.03, 0.234), (0.64, 0.22), (0.38, 0.05))
            ],
            "fan",
        )
    for i in range(22):
        r = 0.043 + i * 0.00995
        w = 0.00144 if i < 21 else 0.0054
        for j in range(72):
            a = j * pi / 36
            b = a + pi / 36
            for k in range(6):
                m.face(
                    g,
                    [
                        radial(t, r + w * cos(q), 0.191 + w * sin(q))
                        for t, q in (
                            (a, k * pi / 3),
                            (a, (k + 1) * pi / 3),
                            (b, (k + 1) * pi / 3),
                            (b, k * pi / 3),
                        )
                    ],
                    "galvanized",
                    smooth=True,
                )
    for x in (-0.4, -0.283, 0.395):
        for z in (0.058, 0.554):
            T((x, 0.167, z), (x, 0.174, z), 0.006, "steel", 10)
            B(x, 0.174, z - 0.0006, 0.008, 0.0015, 0.0012, "fin")
    for j in range(24):
        B(0.422, 0, 0.06 + j * 0.02, 0.005, 0.244, 0.012, "fin")
    for x in (-0.285, 0.285):
        for z in (0.084, 0.317):
            T((x, -0.326, z), (x, -0.282, z), 0.01, "steel", 6)
    for j in range(12):
        a = j * pi / 6
        T(radial(a, 0.03, 0.193), radial(a, 0.258, 0.193), 0.003, "galvanized", 4)
    T((cx, 0.18, cz), (cx, 0.198, cz), 0.044, "appliance", 16)
    for d in (-0.07, 0.012):
        pts = [
            (0.42, d, 0.132),
            (0.478, d, 0.145),
            (0.51, d, 0.258),
            (0.51, d - 0.106, 0.656),
            (0.44, -0.255, 0.732 + d),
            (0.25, -0.307, 0.768 + d),
            (0.11, -0.411, 0.756 + d),
        ]
        for a, b in zip(pts, pts[1:]):
            T(a, b, 0.019, "pvc_white")


def ac_unit(grp, cx, cy, z, ang):
    instance("空调外机", condenser, (cx, cy, z), ang)


def garment(m, seed):
    # 衣架平面沿局部 X，布料按肩线、袖口、垂褶与波浪下摆放样。
    rng = random.Random(seed)
    g = "晾衣"
    mt = (
        "fabric_dark",
        "fabric_white",
        "fabric_grey",
        "fabric_navy",
        "fabric_dark",
        "fabric_olive",
        "fabric_blue",
        "fabric_grey",
        "fabric_white",
        "fabric_dark",
        "fabric_rose",
        "fabric_dark",
    )[seed % 12]
    pts = [
        (-0.19, 0, -0.14),
        (0, 0, -0.064),
        (0, 0, -0.026),
        (-0.022, 0, 0.007),
        (0, 0, 0.03),
        (0.028, 0, 0.009),
    ]
    for a, b in zip(pts, pts[1:]):
        m.tube(g, a, b, 0.004, "steel", 4)
    m.tube(g, (0, 0, -0.064), (0.19, 0, -0.14), 0.004, "steel", 4)
    length = rng.uniform(0.63, 1.05)
    if seed in (0, 3, 5, 7, 9, 12, 15, 20, 23):
        # 长短裤，分腿与腰口
        length = 0.53 if seed in (5, 20) else 1.06
        for s in (-1, 1):
            last = None
            for t in (0, 0.012, 0.09, 0.20, 0.26, 0.34, 0.43, 0.52, 0.62, 0.71, 0.795, 0.88, 0.98, 1):
                row = []
                for j in range(26):
                    a = j * pi / 13
                    w = (
                        0.105
                        - 0.044 * t
                        + 0.009 * sin(6 * a + t)
                        + 0.004 * sin(11 * a + t * 12)
                        + (0.003 if t > 0.975 else 0)
                    )
                    row.append(
                        (
                            s * (0.077 + 0.046 * t) + w * cos(a),
                            (0.044 + 0.009 * cos(5 * a + 3 * t)) * sin(a) + 0.022 * sin(5 * t + seed + s),
                            -0.13 - length * t + 0.01 * t * cos(3 * a),
                        )
                    )
                if last:
                    for j in range(26):
                        m.face(g, [last[j - 1], row[j - 1], row[j], last[j]], mt, smooth=True)
                last = row
        return
    phase = rng.random() * pi
    rings = []
    for t, w in (
        (0, 0.078),
        (0.012, 0.10),
        (0.05, 0.18),
        (0.07, 0.215),
        (0.14, 0.259),
        (0.21, 0.282),
        (0.30, 0.267),
        (0.32, 0.265),
        (0.33, 0.192),
        (0.4, 0.196),
        (0.48, 0.191),
        (0.57, 0.197),
        (0.68, 0.204),
        (0.78, 0.210),
        (0.89, 0.215),
        (0.975, 0.221),
        (1, 0.22),
    ):
        ring = []
        for j in range(40):
            a = j * pi / 20
            f = sin(phase + 9 * a + 1.2 * t) + 0.28 * cos(17 * a + 7 * t + phase) + 0.21 * sin(9 * t - 4 * a)
            x = (w + 0.014 * f * t) * cos(a) + 0.048 * t * t * sin(seed)
            y = (0.041 + 0.021 * f + 0.008 * cos(a * 5 - 2 * t)) * sin(a) + 0.018 * sin(4 * t + phase)
            ring.append((x, y, -0.093 - t * length + 0.023 * t * t * cos(3 * a + phase)))
        if rings:
            for j in range(40):
                m.face(g, [rings[-1][j - 1], ring[j - 1], ring[j], rings[-1][j]], mt, smooth=True)
        rings.append(ring)
    for j in range(40):
        for row in (rings[0], rings[-1]):

            def fold(p):
                return (p[0] * 0.984, p[1] * 0.958, p[2] + (0.008 if row == rings[-1] else -0.006))

            m.face(g, [row[j - 1], row[j], fold(row[j]), fold(row[j - 1])], mt, smooth=True)


def tube_pipe(grp, pts, r, matname, segs=8):
    for a, b in zip(pts, pts[1:]):
        K.tube(grp, a, b, r, matname, segs)


def ceiling_dome_light(grp, x, y, z_ceil, mat_emit="emit_cool"):
    """实拍走廊/圆塔标配圆形吸顶灯"""
    K.cyl(grp, x, y, z_ceil - 0.035, 0.16, 0.035, "metal_white", segs=18)
    K.cyl(grp, x, y, z_ceil - 0.060, 0.135, 0.025, mat_emit, segs=18)


def cable_tray_run(grp, p0, p1, z_tray, z_ceil, w=0.26):
    """镀锌钢制电缆桥架 + 细吊杆"""
    x0, y0 = p0
    x1, y1 = p1
    dx, dy = x1 - x0, y1 - y0
    L = hypot(dx, dy)
    if L < 0.1:
        return
    ang = atan2(dy, dx)
    cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
    # 底板与两侧立边（U 型槽）
    K.box(grp, cx, cy, z_tray, L, w, 0.012, "galvanized", ang)
    nx, ny = -sin(ang), cos(ang)
    for s in (-1, 1):
        K.box(
            grp,
            cx + nx * s * (w / 2 - 0.008),
            cy + ny * s * (w / 2 - 0.008),
            z_tray,
            L,
            0.014,
            0.065,
            "galvanized",
            ang,
        )
    # 吊杆与横担每隔 2.4m 一组
    n = max(1, int(L / 2.4))
    max(0.05, z_ceil - z_tray)
    for i in range(n + 1):
        t = (i + 0.5) / (n + 1)
        px, py = x0 + dx * t, y0 + dy * t
        K.box(grp, px, py, z_tray - 0.018, 0.03, w + 0.07, 0.018, "rail_dark", ang)
        for s in (-1, 1):
            K.tube(
                grp,
                (px + nx * s * (w / 2 + 0.02), py + ny * s * (w / 2 + 0.02), z_tray - 0.01),
                (px + nx * s * (w / 2 + 0.02), py + ny * s * (w / 2 + 0.02), z_ceil),
                0.006,
                "steel",
                6,
            )


def fire_hydrant_box(grp, x, y, z, facing, recessed=False):
    """消火栓箱"""
    th = facing
    T = (sin(th), -cos(th))
    N = (cos(th), sin(th))
    ang = th - pi / 2

    def P(a, b):
        return x + a * T[0] + b * N[0], y + a * T[1] + b * N[1]

    bx, by = P(0, 0.05 if not recessed else 0.02)
    K.box(grp, bx, by, z, 0.72, 0.14, 0.88, "aluminium", ang)
    px, py = P(0, 0.12 if not recessed else 0.09)
    K.box(grp, px, py, z + 0.05, 0.64, 0.015, 0.78, "sign_white", ang)
    rx, ry = P(0, 0.128 if not recessed else 0.098)
    K.box(grp, rx, ry, z + 0.56, 0.60, 0.012, 0.22, "sign_red", ang)
    tx, ty = P(0, 0.138 if not recessed else 0.108)


def pot_plant(grp, x, y, z, scale=1.0, seed=0, pot_mat="red_plastic"):
    """阳台 / 走廊盆栽（对照实拍阳台绿植）：收口花盆 + 托盘 + 盆土 + 4~6 簇高分段叶球"""
    rng_p = random.Random(seed * 7 + int(x * 13) + int(y * 5))
    pr = 0.115 * scale
    K.cyl(grp, x, y, z, pr * 0.72, 0.035 * scale, pot_mat, segs=16)
    K.cyl(grp, x, y, z + 0.035 * scale, pr * 0.78, 0.20 * scale, pot_mat, segs=16, r_top=pr)
    K.cyl(grp, x, y, z + 0.235 * scale, pr * 1.08, 0.03 * scale, pot_mat, segs=16)
    K.cyl(grp, x, y, z + 0.20 * scale, pr * 0.86, 0.02 * scale, "bark", segs=12)
    n_l = 4 + (seed % 3)
    for k in range(n_l):
        a = k * 2.39996 + rng_p.uniform(-0.3, 0.3)
        rr = rng_p.uniform(0.02, 0.12) * scale
        lz = (0.34 + 0.13 * (k % 3) + rng_p.uniform(-0.03, 0.05)) * scale
        lr = rng_p.uniform(0.12, 0.19) * scale
        K.puff(
            grp,
            x + rr * cos(a),
            y + rr * sin(a),
            z + lz,
            lr,
            lr,
            lr * rng_p.uniform(0.80, 1.05),
            ("foliage_lt", "foliage", "foliage_lt", "foliage_dk")[k % 4],
            u_segs=9,
            v_segs=6,
            seed=seed * 31 + k,
        )


def shrub_ball(grp, x, y, z, r=0.6, seed=0, mat_mix=("foliage", "foliage_lt", "foliage_dk")):
    """修剪成球状的灌木（对照实拍 40）：内芯椭球 + 外圈 7~10 簇小叶片球，表面起伏自然"""
    rng_s = random.Random(seed * 13 + int(x * 7) + int(y * 3))
    K.sphere(grp, x, y, z + r * 0.86, r * 0.86, mat_mix[0], u=14, v=9, sz=0.92)
    n_s = 7 + (seed % 4)
    for k in range(n_s):
        a = k * 2.39996 + rng_s.uniform(-0.35, 0.35)
        ph = rng_s.uniform(0.22, 1.18)
        rr = r * 0.78
        px = x + rr * cos(a) * sin(ph)
        py = y + rr * sin(a) * sin(ph)
        pz = z + r * 0.86 + rr * 0.82 * cos(ph)
        sr = r * rng_s.uniform(0.34, 0.50)
        K.puff(
            grp,
            px,
            py,
            pz,
            sr,
            sr,
            sr * rng_s.uniform(0.82, 1.0),
            mat_mix[(k + 1) % 3],
            u_segs=10,
            v_segs=7,
            seed=seed * 17 + k,
        )


# ----------------------------------------------------------------------------
def poster_board(cx, cy, z, facing, w=1.7, h=1.05, title=None, seed=0):
    G = "05_陈设"
    th = facing
    T = (sin(th), -cos(th))
    N = (cos(th), sin(th))
    ang = th - pi / 2

    def P(a, b):
        return cx + a * T[0] + b * N[0], cy + a * T[1] + b * N[1]

    x, y = P(0, 0.025)
    K.box(G, x, y, z, w + 0.09, 0.055, h + 0.09, "aluminium", ang)
    x, y = P(0, 0.058)
    K.box(G, x, y, z + 0.045, w, 0.015, h, "sign_white", ang)
    if title:
        hx, hy = P(0, 0.04)
        K.box(G, hx, hy, z + h + 0.11, w + 0.09, 0.04, 0.22, "sign_white", ang)
        K.box(G, hx, hy, z + h + 0.10, w + 0.10, 0.045, 0.02, "aluminium", ang)
        K.box(G, hx, hy, z + h + 0.32, w + 0.10, 0.045, 0.02, "aluminium", ang)
        tx, ty = P(0, 0.068)
    cols = [
        "poster_mix",
        "sign_blue",
        "sign_green",
        "sign_yellow",
        "poster_pink",
        "sign_white",
        "poster_mix",
        "sign_red",
    ]
    n = 4
    pw = (w - 0.12) / n
    for row in range(2):
        for i in range(n):
            px = -w / 2 + 0.06 + (i + 0.5) * pw
            ph = (h - 0.16) * 0.46
            pz = z + 0.08 + row * (ph + 0.06)
            m = cols[(i + row * 3 + seed) % len(cols)]
            x, y = P(px, 0.072)
            K.box(G, x, y, pz, pw - 0.06, 0.008, ph, m, ang)
            x, y = P(px, 0.078)
            K.box(G, x, y, pz + ph * 0.62, pw - 0.11, 0.004, ph * 0.22, "sign_white", ang)
    # 外层亚克力反光罩
    gx, gy = P(0, 0.086)
    K.box(G, gx, gy, z + 0.045, w, 0.004, h, "glass", ang)


# ----------------------------------------------------------------------------
# 一栋长楼
def bicycle(m):
    g = "自行车"

    def tube(a, b, r=0.019, mt="rail_dark"):
        m.tube(g, a, b, r, mt, 6)

    for x in (-0.51, 0.51):
        center = Vector((x, 0, 0.339))
        for k in range(32):
            a = k * pi / 16
            b = a + pi / 16
            p = center + Vector((0.316 * cos(a), 0, 0.316 * sin(a)))
            q = center + Vector((0.316 * cos(b), 0, 0.316 * sin(b)))
            tube(p, q, 0.022, "tire")
            tube(p, center, 0.0019, "steel")
        tube((x, -0.055, 0.339), (x, 0.055, 0.339), 0.025, "steel")
    for pts in (
        ((-0.51, 0, 0.34), (-0.18, 0, 0.80), (-0.10, 0, 0.32), (-0.51, 0, 0.34)),
        ((-0.1, 0, 0.32), (0.31, 0, 0.73), (0.51, 0, 0.34)),
        ((-0.18, 0, 0.8), (0.31, 0, 0.73), (0.29, 0, 1.02)),
    ):
        for a, b in zip(pts, pts[1:]):
            tube(a, b, 0.019, "fin")
    tube((-0.18, 0, 0.8), (-0.2, 0, 0.91), 0.015, "steel")
    tube((0.29, -0.28, 1.02), (0.29, 0.28, 1.02), 0.015, "steel")
    m.sphere(g, -0.2, 0, 0.91, 0.088, "rubber", u=9, v=6, sx=1.48, sz=0.41)
    tube((-0.10, -0.16, 0.32), (-0.10, 0.16, 0.32), 0.018, "steel")
    for s in (-1, 1):
        m.box(g, -0.10, s * 0.16, 0.29, 0.12, 0.079, 0.04, "rubber")
    tube((-0.24, 0, 0.34), (-0.34, 0.19, 0.015), 0.009, "steel")


def build_block(b):
    x0, x1 = b["x0"], b["x1"]
    _y_out, sgn, tag = b["y_out"], b["sgn"], b["name"]
    G_STR, G_FAC, G_INT, G_GLASS, G_PROP = "01_结构", "02_立面", "03_室内", "04_玻璃", "05_陈设"
    v = lambda vv: wy(b, vv)
    face_ang = 0.0 if sgn > 0 else pi
    fa_in = face_ang
    fa_out = face_ang + pi
    random.Random(1213 + int(tag))
    bname = tag + "栋"
    K.set_scope(bname)

    def rb_wall(xc_, w_, z_, h_, vv_, room_dir=+1):
        K.box(G_FAC, xc_, v(vv_ - room_dir * 0.0445), z_, w_, 0.111, h_, "red_brick")
        K.box(G_INT, xc_, v(vv_ + room_dir * 0.066), z_, w_, 0.11, h_, "plaster")

    def ext_wall(xc_, w_, z_, h_, vv_, room_dir=+1):
        K.box(G_FAC, xc_, v(vv_ - room_dir * 0.1), z_, w_, 0.2, h_, "red_brick")
        K.box(G_INT, xc_, v(vv_ + room_dir * 0.112), z_, w_, 0.022, h_, "plaster")

    def guard(bx, z, vv_edge, rail_mat="steel", amber=False):
        """外廊护墙：红砖栏板占 62% + 白釉砖压顶/底脚/端头包边 + 窄段不锈钢横栏"""
        rail_w = 1.26
        # 嵌在砖垛端面的横杆，没有多余中柱。
        for j, hh in enumerate((0.16, 0.35, 0.54, 0.73, 0.92)):
            rr = 0.026 if j == 4 else 0.016
            K.tube(G_FAC, (bx, v(vv_edge), z + hh), (bx + rail_w, v(vv_edge), z + hh), rr, rail_mat, 18)
            for xx in (bx, bx + rail_w):
                K.tube(
                    G_FAC,
                    (xx - 0.018, v(vv_edge), z + hh),
                    (xx + 0.018, v(vv_edge), z + hh),
                    rr + 0.018,
                    "galvanized",
                    16,
                )
        for xx in (bx + 0.02, bx + rail_w - 0.02):
            K.box(G_FAC, xx, v(vv_edge), z, 0.035, 0.04, 0.92, rail_mat)
            K.box(G_FAC, xx, v(vv_edge), z, 0.094, 0.094, 0.012, rail_mat)
            instance("地脚螺栓", anchor_foot, (xx, v(vv_edge), z), 0)
        if amber:
            K.box(
                G_GLASS,
                bx + rail_w / 2,
                v(vv_edge),
                z + 0.14,
                rail_w - 0.06,
                0.02,
                PARA_H - 0.18,
                "amber_glass",
            )
        pw = BAY - rail_w
        pcx = bx + rail_w + pw / 2
        K.box(G_FAC, pcx, v(vv_edge), z + 0.90, pw + 0.045, 0.234, 0.20, "white_tile")
        K.box(G_FAC, pcx, v(vv_edge), z + 0.10, pw, 0.172, 0.8, "red_brick")
        # 内侧釉砖，外侧陶红面砖
        K.box(
            G_FAC,
            pcx,
            v(vv_edge + (0.092 if vv_edge < 5 else -0.092)),
            z + 0.10,
            pw - 0.10,
            0.014,
            0.80,
            "white_tile",
        )
        K.box(G_FAC, pcx, v(vv_edge), z, pw, 0.20, 0.10, "white_tile")

    def dorm_balcony_front(bx, z, fh, vv_edge, fa_balc, bay_idx, lv, is_amber_end=False):
        """每开间一户。管井、栏板和外机均布置在边界，单间中部不设柱。"""
        xc_b = bx + BAY / 2
        sign = 1 if vv_edge > 5 else -1
        court = tag == "13" and sign == -1

        def adjacent(i):
            return (
                bay_start_for_level(lv) <= i < NBAY
                and i not in b["stairs"]
                and ((i in b["modeA"]) == (sign > 0))
            )

        sides = balcony_bank(b, lv)

        def infill(i):
            return sides.get(i - 1) == 1 and sides.get(i) == -1

        # 独立阳台的房间侧，中央净宽 0.88 m 单扇平开门与左右窗。
        deep = sign > 0
        back = ROOM_V1 if deep else 1.50
        out = 1 if v(vv_edge) > v(back) else -1
        yc = v(back)

        def pier(a, c, z0=0, z1=fh - 0.18):
            rb_wall(xc_b + (a + c) / 2, c - a, z + z0, z1 - z0, back, -sign)

        pier(-BAY / 2, BAY / 2, 2.38)
        pier(-BAY / 2, -1.74, 0, 2.38)
        pier(1.74, BAY / 2, 0, 2.38)
        pier(-0.68, -0.50, 0, 2.38)
        pier(0.50, 0.68, 0, 2.38)
        for s in (-1, 1):
            dx = s * 1.21
            pier(dx - 0.53, dx + 0.53, 0, 0.94)
            window_unit(
                G_GLASS,
                xc_b + dx,
                yc,
                z + 0.94,
                1.06,
                1.44,
                fa_balc,
                frame_mat="metal_white",
                glass_mat="glazing_8",
                depth=0.117,
                sill=False,
                grid=(2, 1),
            )
            K.box(G_FAC, xc_b + dx, yc + out * 0.105, z + 0.90, 1.137, 0.126, 0.04, "white_tile")
            K.box(G_GLASS, xc_b + dx, yc, z + 2.055, 1.0, 0.096, 0.042, "metal_white")
            K.box(
                G_GLASS, xc_b + dx + s * 0.027, yc + out * 0.068, z + 1.413, 0.022, 0.03, 0.105, "rail_dark"
            )
            K.box(G_FAC, xc_b + s * 0.47, yc, z + 0.016, 0.060, 0.262, 2.36, "metal_white")
        K.box(G_FAC, xc_b, yc, z + 0.012, 0.881, 0.282, 0.018, "terrazzo")
        K.box(G_FAC, xc_b, yc + out * 0.042, z + 0.024, 0.882, 0.035, 0.009, "aluminium")
        K.box(G_FAC, xc_b, yc, z + 2.06, 0.88, 0.258, 0.06, "metal_white")
        window_unit(
            G_GLASS,
            xc_b,
            yc,
            z + 2.12,
            0.882,
            0.26,
            fa_balc,
            frame_mat="metal_white",
            glass_mat="glass_frosted",
            depth=0.12,
            sill=False,
            grid=(1, 1),
        )
        for dh in (0.26, 1.10, 1.85):
            hx = xc_b - 0.44 * out
            for dz in (0, 0.066):
                K.box(G_FAC, hx - 0.0283 * out, yc + 0.137 * out, z + dh + dz, 0.032, 0.014, 0.028, "steel")
        key = f"{tag}/{lv + 1}F/{bay_idx}"
        # 门的局部 +Y 朝阳台，转轴在阳台一侧。+90° 完全向外开启。
        angle = 42 if key == "13/2F/13" else 62 if key == "12/3F/7" else 0
        with K.at(bname, flabel(lv), "阳台门与洗手台"):
            ob = instance(
                "阳台单扇门", balcony_leaf, (xc_b - 0.44 * out, yc + 0.144 * out, z), fa_balc + radians(angle)
            )
            ob["bay"] = key
            ob["closed_angle"] = fa_balc
            ob["open_degrees"] = angle
            ob["role"] = "hinged_door"
            ob["direction"] = "向阳台外开"
            ob["open_rotation_z"] = fa_balc + pi / 2
            side = sides[bay_idx]
            edge = bay_idx + (1 if side == 1 else 0)
            face = 0.06 if infill(edge) else 0.09
            px = x0 + edge * BAY - side * face
            py = yc + out * (1.11 if deep else 0.67)
            length = 1.96 if deep else 1.07
            # 台面有两种长度。局部 X 轴保持由房内指向天井或外院。
            anchor = (px, py, z + 0.024)
            mirror = (side * out, 1, 1)
            label = ("长" if deep else "短") + ("_首层" if lv == 0 else "")
            basin = instance(
                "悬空瓷砖洗台_" + label,
                lambda m: washbench(m, length, fh - 0.204),
                anchor,
                side * pi / 2,
                mirror,
            )
            if (bay_idx + lv * 2 + int(tag)) % 4 != 0 or key in ("13/2F/13", "12/3F/7"):
                equip = instance(
                    "洗衣机与软管_" + ("长" if deep else "短"),
                    lambda m: laundry9(m, length, 0),
                    anchor,
                    side * pi / 2,
                    mirror,
                )
                equip["role"] = "laundry"
                equip["bay"] = key
            basin["role"] = "washbench"
            basin["bay"] = key
            basin["edge"] = edge
            basin["side"] = side
            basin["paired"] = infill(edge)
            basin["length_m"] = length
        for j in (bay_idx, bay_idx + 1):
            if j != bay_idx and adjacent(j):
                continue
            x = x0 + j * BAY
            panel = infill(j)
            width = 0.27 if panel else 0.46
            K.box(G_STR, x, v(vv_edge), z, width, 0.36, fh - 0.55, "white_tile")
            K.box(
                G_FAC,
                x,
                v((back + vv_edge) / 2),
                z,
                0.12 if panel else 0.18,
                abs(back - vv_edge),
                fh - 0.18,
                "red_brick",
            )

            if not (adjacent(j - 1) and adjacent(j)):
                continue
            if panel:
                for dz, h, th, finish in (
                    (0, 0.1, 0.17, "white_tile"),
                    (0.1, 0.87, 0.14, "red_brick"),
                    (0.97, 0.11, 0.21, "white_tile"),
                ):
                    K.box(G_FAC, x, v(vv_edge + 0.13 * sign), z + dz, 1.20, th, h, finish)
                if j in (13, 7, 3) and (j + lv) % 4 != 1:
                    ac_unit(G_PROP, x, v(vv_edge + sign * 0.515), z + 0.27, fa_balc)
            else:
                # 双机托架的背板贴分界柱，冷媒管沿柱侧入户
                for dz in (0.26, 1.08):
                    K.box(G_PROP, x, v(vv_edge + sign * 0.19), z + dz, 0.64, 0.045, 0.37, "galvanized")
                    ac_unit(G_PROP, x, v(vv_edge + sign * 0.52), z + dz, fa_balc)
                K.tube(
                    G_PROP,
                    (x + 0.28, v(vv_edge), z),
                    (x + 0.28, v(vv_edge), z + fh - 0.55),
                    0.039,
                    "pvc_white",
                )
        left = bx + (0.59 if infill(bay_idx) else 0.21)
        right = bx + BAY - (0.59 if infill(bay_idx + 1) else (0.67 if is_amber_end else 0.21))
        yr = v(vv_edge + 0.115 * sign)
        railing(G_FAC, (left, yr), (right, yr), z, PARA_H, post_step=(right - left) / 3, matname="steel")

        rngb = random.Random(7900 * int(tag) + bay_idx * 80 + lv)
        yt = v(vv_edge - 0.58 * sign)
        rod = z + fh - 0.55
        K.tube(G_PROP, (bx + 0.045, yt, rod), (bx + BAY - 0.045, yt, rod), 0.017, "steel")
        for xx in (bx + 0.38, bx + BAY - 0.38):
            K.tube(G_PROP, (xx, yt, rod), (xx, yt, z + fh - 0.18), 0.012, "galvanized")
        count = rngb.randint(16, 25) if court else rngb.randint(6, 13)
        with K.at(bname, flabel(lv), "阳台晾晒"):
            for j in range(count):
                xx = bx + 0.38 + 3.32 * (j + rngb.uniform(0.15, 0.85)) / count
                # 给中门上方留出晾衣间隙，展示户的衣物收在外侧。
                if not deep and abs(xx - xc_b) < 0.86:
                    continue
                if key in ("13/2F/12", "13/2F/13", "12/3F/7") and abs(xx - xc_b) < 1.06:
                    continue
                if key == "13/2F/13" and xx < xc_b:
                    continue
                idx = rngb.randrange(24)
                instance(
                    "衣物%02d" % idx,
                    lambda m: garment(m, idx),
                    (xx, yt, rod),
                    pi / 2 + rngb.uniform(-0.82, 0.82),
                    (rngb.uniform(0.78, 1.02), 1, rngb.uniform(0.80, 1.41)),
                )
        if court and bay_idx % 2 == 0:
            for k in range(3):
                px, py = xc_b - side * (1.03 + k * 0.236), v(vv_edge - 0.37 * sign)
                mt = ("fabric_white", "blue_plastic", "red_plastic", "fabric_grey")[(bay_idx + k + lv) % 4]
                height = 0.18 + 0.044 * k
                K.cyl(G_PROP, px, py, z + 0.025, 0.082, height, mt, 18, r_top=0.096)
                K.arc_solid(
                    G_PROP, px, py, 0.089, 0.102, z + height + 0.019, z + height + 0.039, 0, 2 * pi, mt, 20
                )
                K.cyl(G_PROP, px, py, z + 0.025 + height, 0.087, 0.003, "b1_gray", 18)
        if court and (lv * 2 + bay_idx) % 5 in (0, 1):
            # 披在横栏上的毛巾，沿圆管翻折，悬垂侧留出褶皱
            for n in range(1 + (bay_idx % 2)):
                mx = left + 0.63 + 0.56 * n
                mt = rngb.choice(("fabric_white", "fabric_navy", "fabric_grey", "fabric_blue"))
                last = None
                for t, (off, h) in enumerate(
                    (
                        (-0.081, -0.27),
                        (-0.049, -0.12),
                        (-0.031, 0.0),
                        (-0.019, 0.024),
                        (0, 0.032),
                        (0.021, 0.022),
                        (0.031, 0),
                        (0.05, -0.18),
                        (0.083, -0.36),
                        (0.077, -0.47),
                    )
                ):
                    row = [
                        (
                            mx + 0.38 * (k / 16 - 0.5) + 0.02 * sin(t),
                            yr - off - 0.019 * sin(1.44 * k + t * 0.28) * abs(h) * 2,
                            z + PARA_H * 0.95 + h + 0.018 * cos(k * 0.5) * abs(h),
                        )
                        for k in range(17)
                    ]
                    if last:
                        for k in range(16):
                            K.face(G_PROP, [last[k], last[k + 1], row[k + 1], row[k]], mt, smooth=True)
                    last = row

        # 端头琥珀色磨砂隔板
        if is_amber_end:
            K.box(G_GLASS, bx + BAY - 0.47, v(vv_edge + 0.02), z + 0.05, 0.42, 0.03, fh - 0.52, "amber_glass")
            for k in range(9):
                K.box(
                    G_FAC,
                    bx + BAY - 0.47,
                    v(vv_edge),
                    z + 0.05 + (fh - 0.52) * k / 8,
                    0.43,
                    0.035,
                    0.014,
                    "ochre",
                )

    def door_and_window(bx, z, fh, vv_, fa_, bay_idx, lv, room_dir):
        """走廊墙上的米白门 + 亮子 + 门左右两扇方形磨砂高窗+ 门牌贴纸"""
        wy_ = v(vv_)
        u_w1, u_door, u_w2 = 1.48, 2.48, 3.52
        door_unit(G_FAC, bx + u_door, wy_, z, fa_, mat_leaf="door_cream", open_deg=0)
        K.box(G_FAC, bx + u_door, wy_, z + 2.02, 1.00, 0.16, 0.04, "door_cream")
        K.box(G_FAC, bx + u_door, wy_, z + 2.42, 1.00, 0.16, 0.04, "door_cream")
        K.box(G_FAC, bx + u_door - 0.48, wy_, z + 2.06, 0.04, 0.16, 0.36, "door_cream")
        K.box(G_FAC, bx + u_door + 0.48, wy_, z + 2.06, 0.04, 0.16, 0.36, "door_cream")
        # 300、394：上悬窗绕上框外翻。
        ysign = sgn * room_dir
        yc = wy_ + 0.075 * ysign
        drop = 0.31
        yo = yc + ysign * (0.145 if (bay_idx + lv) % 3 else 0.008)
        xa, xb = bx + u_door - 0.447, bx + u_door + 0.447
        top = z + 2.404
        bottom = top - sqrt(drop**2 - (yo - yc) ** 2)
        K.quad(G_GLASS, (xa, yo, bottom), (xb, yo, bottom), (xb, yc, top), (xa, yc, top), "glass_frosted")
        for xx in (xa, xb):
            K.tube(G_FAC, (xx, yo, bottom), (xx, yc, top), 0.019, "metal_white", 6)
        for yy, hh in ((yo, bottom), (yc, top)):
            K.box(G_FAC, bx + u_door, yy, hh - 0.016, 0.925, 0.038, 0.032, "door_cream")
        K.box(G_PROP, bx + u_door, wy_ + 0.025 * ysign, z + 1.617, 0.15, 0.008, 0.072, "sign_white")
        # 左右两扇方形磨砂高窗（右侧高窗随机微开，还原实拍）
        window_unit(
            G_GLASS,
            bx + u_w1,
            wy_,
            z + 1.82,
            0.62,
            0.62,
            fa_,
            glass_mat="glass_frosted",
            sill=False,
            depth=0.12,
            grid=(1, 1),
            open_deg=0.0,
        )
        open_win = 38.0 if ((bay_idx + lv) % 3 == 1) else 0.0
        window_unit(
            G_GLASS,
            bx + u_w2,
            wy_,
            z + 1.82,
            0.64,
            0.62,
            fa_,
            glass_mat="glass_frosted",
            sill=False,
            depth=0.12,
            grid=(1, 1),
            open_deg=open_win,
        )
        wy_tag = v(vv_ - room_dir * 0.108)
        K.box(G_PROP, bx + u_door - 0.62, wy_tag, z + 1.56, 0.18, 0.008, 0.09, "sign_green")
        K.box(G_PROP, bx + u_door - 0.62, wy_tag, z + 1.40, 0.22, 0.008, 0.14, "sign_white")

    # ============ 各层（二级错落退台：B1-3F 全长 0..18，4F 退 3 开间 3..18，5F 再退 3 开间 6..18） ============
    x_step4 = x0 + STEP_BAY_4F * BAY
    x_step5 = x0 + STEP_BAY_5F * BAY
    for lv, z, fh, std in LEVELS:
        K.set_scope(bname, flabel(lv))
        zt = z + fh
        is_base = lv == -1
        is_ground = lv == 0
        bay_start = bay_start_for_level(lv)
        xs = x0 + bay_start * BAY
        span_x = x1 - xs
        xm = (xs + x1) / 2

        if is_base:
            K.box(G_STR, xm, v(DEPTH / 2), z - 0.18, span_x, DEPTH, 0.18, "concrete")
        # 楼板按楼梯井拆成连续板带。5F 以上为封闭屋面，退台段没有楼梯井。
        cursor = xs

        def slab(xa, xb, va, vb):
            if xb - xa > 1.0e-5:
                K.box(G_STR, (xa + xb) / 2, v((va + vb) / 2), zt - 0.18, xb - xa, vb - va, 0.18, "plaster")

        if lv < 4:
            for stair, side in sorted(b["stairs"].items()):
                if stair < bay_start:
                    continue
                l = x0 + stair * BAY + 0.12
                r = x0 + (stair + 1) * BAY - 0.12
                right = -b["sgn"] if side == "in" else b["sgn"]
                if right > 0:
                    l = x0 + stair * BAY + 2.06
                else:
                    r = x0 + (stair + 1) * BAY - 2.06
                a, d = 2.2, 8.8
                slab(cursor, l, -0.2, DEPTH)
                slab(l, r, -0.2, a)
                slab(l, r, d, DEPTH)
                cursor = r
        slab(cursor, x1, -0.2, DEPTH)
        # 楼板边梁：白釉条砖 + 淡灰绿瓷砖腰线（外表面精准贴合边梁外缘，还原白天实拍图）
        for vv_edge, off in ((0.0, -0.06), (DEPTH, 0.06)):
            K.box(G_STR, xm, v(vv_edge + off), zt - 0.60, span_x, 0.36, 0.42, "plaster")
            out_dir = -1.0 if off < 0 else 1.0
            # 白色双层出挑线脚，两道之间为内凹青灰腰线。
            for dz, h, reach, finish in (
                (-0.60, 0.20, 0.215, "white_tile"),
                (-0.40, 0.12, 0.187, "sage_tile"),
                (-0.28, 0.28, 0.215, "white_tile"),
            ):
                K.box(G_FAC, xm, v(vv_edge + off + out_dir * reach), zt + dz, span_x, 0.07, h, finish)
            K.box(
                G_FAC, xm, v(vv_edge + off + out_dir * 0.223), zt - 0.606, span_x, 0.032, 0.006, "plaster_old"
            )

        for i in range(bay_start, NBAY + 1):
            x = x0 + i * BAY
            if is_base:
                if tag == "13":
                    K.box(G_STR, x, v(0), z, 0.44, 0.44, fh, "white_tile")
                K.box(G_STR, x, v(DEPTH), z, 0.44, 0.44, fh, "white_tile")
            # 标准层阳台柱由 dorm_balcony_front 按分户边界统一生成。

            # 退台端角白砖柱（承托 4F/5F 悬挑圆角屋檐）
            if lv >= 3 and i == bay_start:
                vv_c = 2.0 if tag == "12" else 9.0
                K.box(G_STR, x + 0.12, v(vv_c), z, 0.44, 0.44, fh, "white_tile")

        for i in range(max(1, bay_start + 1), NBAY):
            if (is_base and tag == "12") or i in b["stairs"] or i - 1 in b["stairs"]:
                continue
            va = 2.1 if i in b["modeA"] else 1.5
            vb = 8.5 if i in b["modeA"] else 8.9
            if is_base and tag == "13":
                vb = 7.7
            K.box(G_INT, x0 + i * BAY, v((va + vb) / 2), z, 0.12, vb - va, fh, "plaster")

        # 走廊顶桥架与水管
        if std or is_ground:
            if tag == "12":
                cable_tray_run(G_PROP, (xs + 0.4, v(0.72)), (x1 - 0.4, v(0.72)), zt - 0.38, zt - 0.18, w=0.26)
            else:
                cable_tray_run(
                    G_PROP, (xs + 0.4, v(10.28)), (x0 + 14 * BAY, v(10.28)), zt - 0.38, zt - 0.18, w=0.26
                )
                cable_tray_run(
                    G_PROP, (x0 + 15 * BAY, v(0.72)), (x1 - 0.4, v(0.72)), zt - 0.38, zt - 0.18, w=0.26
                )

        for i in range(bay_start, NBAY):
            bx = x0 + i * BAY
            xc = bx + BAY / 2
            if i in b["stairs"]:
                build_stair_bay(b, bx, lv, z, fh, b["stairs"][i], lv)
                continue
            if is_base:
                if tag == "12":
                    # 内院侧统一建底廊及非标准开口，空出楼梯间。
                    K.box(G_STR, xc, v(1), z, BAY, CORR, 0.015, "floor_grey")
                    if i == 0:
                        service_front()

                    ext_wall(xc, BAY, z, 1.6, DEPTH - 0.1, -1)
                    ext_wall(xc, BAY, z + 2.6, fh - 2.6, DEPTH - 0.1, -1)
                    window_unit(
                        G_GLASS,
                        xc,
                        v(DEPTH - 0.1),
                        z + 1.6,
                        2.2,
                        1.0,
                        fa_out,
                        glass_mat="glass_dark",
                        sill=False,
                        depth=0.10,
                    )
                else:
                    # 13 栋 B1：南侧面朝内院为红砖墙 + 白色防盗格栅双开门，北侧为架空层停放自行车
                    if i < 14:
                        w = 0.84 if i in (4, 9) else 1.36
                        dx = 0.48 if i % 3 == 1 else -0.22 if i % 3 == 0 else 0.12
                        doorx = xc + dx
                        for xw, ww in ((bx, (BAY - w) / 2 + dx), (doorx + w / 2, (BAY - w) / 2 - dx)):
                            K.box(G_FAC, xw + ww / 2, v(0.12), z, ww, 0.22, fh - 0.18, "red_brick")
                        K.box(G_FAC, doorx, v(0.12), z + 2.48, w, 0.22, fh - 2.66, "red_brick")
                        K.box(G_FAC, doorx, v(0.065), z, w, 0.03, 2.48, "b1_gray")
                        count = round(w / 0.079)
                        for k in range(count + 1):
                            K.box(
                                G_FAC,
                                doorx - w / 2 + k * w / count,
                                v(-0.015),
                                z,
                                0.040,
                                0.052,
                                2.48,
                                "metal_white",
                            )
                        for dz in (0.08, 0.87, 1.65, 2.15, 2.44):
                            K.box(G_FAC, doorx, v(-0.027), z + dz, w + 0.04, 0.05, 0.057, "metal_white")
                        K.box(G_FAC, doorx, v(-0.04), z + 0.92, w, 0.032, 0.71, "metal_white")
                        if w > 1:
                            K.box(G_FAC, doorx, v(-0.07), z, 0.017, 0.02, 2.48, "b1_gray")
                            for dd in (-0.31, 0.31):
                                K.box(
                                    G_FAC,
                                    doorx + dd,
                                    v(-0.06),
                                    z + 1.13,
                                    0.27,
                                    0.009,
                                    0.18,
                                    "sign_blue" if dd < 0 else "sign_yellow",
                                )
                                K.box(G_FAC, doorx + dd, v(-0.07), z + 1.26, 0.25, 0.01, 0.022, "metal_white")
                        K.box(G_FAC, doorx, v(-0.092), z + 1, 0.19, 0.037, 0.029, "fin")
                        if i % 2 == 0:
                            K.cyl(G_PROP, bx + 0.32, v(-0.105), z, 0.051, 3.39, "galvanized", 12)
                            for hh in (0.08, 1.3, 2.5):
                                K.cyl(G_PROP, bx + 0.32, v(-0.105), z + hh, 0.066, 0.053, "rubber", 10)

                    else:
                        # 靠近圆塔一侧为架空通廊
                        K.box(G_STR, xc, v(4.0), z, BAY, 8.0, 0.02, "floor_grey")
                    # 北侧架空层地坪
                    K.box(G_STR, xc, v(9.5), z, BAY, 3, 0.02, "floor_grey")
                    if i < 14:
                        K.box(G_FAC, xc, v(7.76), z, BAY, 0.14, fh, "plaster_old")
                        K.tube(G_PROP, (bx + 0.31, v(10.88), z), (bx + 0.31, v(10.88), zt), 0.06, "pvc_white")
                        for hh in (0.66, 2.4):
                            K.cyl(G_PROP, bx + 0.31, v(10.88), z + hh, 0.083, 0.075, "pvc_white", 10)
                        if i % 4 == 2:
                            fire_hydrant_box(G_PROP, bx, v(11.22), z + 0.5, pi / 2)
                        for j in range((i * 7 + 1) % 4):
                            instance(
                                "自行车",
                                bicycle,
                                (bx + 1.0 + j * 0.92, v(9.38), z + 0.025),
                                pi / 2 + 0.18 * sin(i + j),
                            )
                continue

            # 部分宿舍亮灯
            room_lit = (
                std and not (tag == "12" and i == 7 and lv == 2) and (((i * 7 + lv * 13 + int(tag)) % 10) < 6)
            )
            if room_lit:
                K.box(
                    G_PROP,
                    xc,
                    v(5.0),
                    z + fh - 0.18,
                    1.0,
                    0.06,
                    0.03,
                    "emit_warm" if (i + lv) % 2 else "emit_cool",
                )

            if i in b["modeA"]:
                K.box(G_STR, xc, v(1.0), z, BAY, CORR, 0.015, "floor_tile")
                # 仅直接连通大堂门厅的开间（13 栋 bay 17..18、12 栋 bay 13）敞开无护墙；面向低一层内院的 bay（13 栋 15..16、12 栋 0..12）必须保留护栏防坠落
                is_rotunda_join = (tag == "13" and i in (17, 18)) or (tag == "12" and i == 13)
                is_lobby_open_1f = is_ground and (
                    (tag == "12" and i == 13) or (tag == "13" and i in (17, 18))
                )
                if is_ground and (i in b.get("glass1f", set())):
                    # 12 栋东广场一楼封闭玻璃走廊：底部白砖踢脚（落到低 0.28m 的东广场）+红砖矮墙，上方通长连续铝合金防盗窗顶到二楼楼板底
                    K.box(G_FAC, xc, v(0.0), z - 0.30, BAY, 0.16, 0.48, "white_tile")
                    K.box(G_FAC, xc, v(0.0), z + 0.18, BAY, 0.16, 0.92, "red_brick")
                    win_w = BAY - (0.24 if i == NBAY - 1 else 0.0)
                    win_xc = xc - (0.12 if i == NBAY - 1 else 0.0)
                    # 主窗体（z=1.10..2.54）+ 紧贴二层板底的亮子窗（z=2.54..3.22）
                    window_unit(
                        G_GLASS,
                        win_xc,
                        v(0.0),
                        z + 1.10,
                        win_w,
                        1.44,
                        fa_in,
                        glass_mat="glass",
                        sill=True,
                        depth=0.10,
                        grid=(4, 1),
                    )
                    window_unit(
                        G_GLASS,
                        win_xc,
                        v(0.0),
                        z + 2.54,
                        win_w,
                        0.68,
                        fa_in,
                        glass_mat="glass",
                        sill=False,
                        depth=0.10,
                        grid=(4, 1),
                    )
                    for j in range(16):
                        K.box(
                            G_FAC,
                            bx + 0.14 + j * ((win_w - 0.28) / 15),
                            v(-0.07),
                            z + 1.10,
                            0.016,
                            0.016,
                            2.12,
                            "steel",
                        )
                    for hz_b in (1.58, 2.06, 2.88):
                        K.box(G_FAC, win_xc, v(-0.07), z + hz_b, win_w - 0.10, 0.016, 0.016, "steel")
                    ceiling_dome_light(G_PROP, xc, v(1.10), zt - 0.18, "emit_warm")
                    if i == NBAY - 1 and tag == "12":
                        K.box(G_FAC, x1 - 0.06, v(1.0), z, 0.12, 2.0, fh, "red_brick")
                else:
                    if tag == "12" and i == 12:
                        # 12 栋 bay 12（x=69.26..73.37）护栏在圆塔切点大圆柱 x=71.0 处精确收口，东侧敞开通往圆塔
                        railing(
                            G_FAC,
                            (bx - 0.02, v(0.0)),
                            (TC_W[0] - 0.34, v(0.0)),
                            z,
                            PARA_H,
                            post_step=0.80,
                            matname="steel",
                        )
                    elif not is_rotunda_join and not is_lobby_open_1f:
                        is_amber_2f = tag == "12" and lv == 1 and i in (15, 16, 17)
                        guard(bx, z, 0.0, rail_mat="rail_dark" if is_amber_2f else "steel", amber=is_amber_2f)
                        # 13 栋 bay 16（x=65.68..69.79）向东补一段直栏杆精确接进圆塔交汇处大圆柱 (71.0, 16.0)
                        if tag == "13" and i == 16:
                            railing(
                                G_FAC,
                                (bx + BAY - 0.02, v(0.0)),
                                (TC_W[0] - 0.34, v(0.0)),
                                z,
                                PARA_H,
                                post_step=0.60,
                                matname="steel",
                            )
                    if is_ground:
                        ceiling_dome_light(G_PROP, xc, v(1.10), zt - 0.18, "emit_warm")
                # 13 栋一楼最东端（bay 18）红砖墙补齐实拍消火栓箱 + 红立管 + 灭火器箱
                if is_ground and tag == "13" and i == 18:
                    K.tube(
                        G_PROP, (x1 - 0.18, v(1.98), z), (x1 - 0.18, v(1.98), z + fh), 0.045, "fire_pipe", 10
                    )
                    fire_hydrant_box(G_PROP, x1 - 0.72, v(1.98), z + 0.78, fa_in + pi / 2, recessed=True)
                if is_ground and tag == "13" and i == 16:
                    K.box(G_PROP, bx + 1.4, v(1.82), z, 0.48, 0.24, 0.56, "red_plastic")
                rb_wall(bx + 0.58, 1.16, z, fh, 2.1, +1)
                rb_wall(bx + 1.48, 0.66, z, 1.82, 2.1, +1)
                rb_wall(bx + 1.48, 0.66, z + 2.44, fh - 2.44, 2.1, +1)
                rb_wall(bx + 1.89, 0.18, z, fh, 2.1, +1)
                rb_wall(bx + 2.48, 0.98, z + 2.46, fh - 2.46, 2.1, +1)
                rb_wall(bx + 3.09, 0.22, z, fh, 2.1, +1)
                rb_wall(bx + 3.52, 0.68, z, 1.82, 2.1, +1)
                rb_wall(bx + 3.52, 0.68, z + 2.44, fh - 2.44, 2.1, +1)
                rb_wall(bx + 3.98, 0.26, z, fh, 2.1, +1)
                door_and_window(bx, z, fh, 2.1, fa_in, i, lv, +1)
                K.box(G_STR, xc, v((2.0 + DEPTH - 0.2) / 2), z, BAY - 0.14, DEPTH - 2.2, 0.012, "room_floor")

                K.box(
                    G_STR,
                    xc,
                    v((ROOM_V1 + BALC_V1) / 2),
                    z + 0.012,
                    BAY - 0.2,
                    BALC_V1 - ROOM_V1 - 0.1,
                    0.012,
                    "floor_grey",
                )
                dorm_balcony_front(bx, z, fh, BALC_V1, fa_out, i, lv, is_amber_end=(i == NBAY - 1))
                K.box(G_STR, xc, v(BALC_V1), zt - 0.55, BAY, 0.24, 0.40, "plaster")
                if not is_ground and i % 2 == 0:
                    ceiling_dome_light(G_PROP, xc, v(1.15), zt - 0.18, "emit_cool" if lv % 2 else "emit_warm")
                K.box(G_STR, bx + 0.1, v(0.95), zt - 0.36, 0.20, 2.05, 0.18, "plaster")

            else:
                # modeB（13 栋西/中段）：南侧面朝内院为宿舍阳台，北侧为外走廊
                dorm_balcony_front(bx, z, fh, 0.08, fa_in, i, lv, is_amber_end=(i == 13))

                K.box(G_STR, xc, v(0.75), z + 0.012, BAY - 0.18, 1.40, 0.012, "floor_grey")
                K.box(G_STR, xc, v((1.5 + 8.8) / 2), z, BAY - 0.14, 8.8 - 1.5 - 0.1, 0.012, "room_floor")
                K.box(G_STR, xc, v(10.0), z, BAY, CORR, 0.015, "floor_tile")
                guard(bx, z, DEPTH)
                rb_wall(bx + 0.58, 1.16, z, fh, 8.9, -1)
                rb_wall(bx + 1.48, 0.66, z, 1.82, 8.9, -1)
                rb_wall(bx + 1.48, 0.66, z + 2.44, fh - 2.44, 8.9, -1)
                rb_wall(bx + 1.89, 0.18, z, fh, 8.9, -1)
                rb_wall(bx + 2.48, 0.98, z + 2.46, fh - 2.46, 8.9, -1)
                rb_wall(bx + 3.09, 0.22, z, fh, 8.9, -1)
                rb_wall(bx + 3.52, 0.68, z, 1.82, 8.9, -1)
                rb_wall(bx + 3.52, 0.68, z + 2.44, fh - 2.44, 8.9, -1)
                rb_wall(bx + 3.98, 0.26, z, fh, 8.9, -1)
                door_and_window(bx, z, fh, 8.9, fa_out, i, lv, -1)
                if i % 2 == 0:
                    ceiling_dome_light(G_PROP, xc, v(9.85), zt - 0.18, "emit_cool" if lv % 2 else "emit_warm")
                K.box(G_STR, bx + 0.1, v(10.05), zt - 0.36, 0.2, 2.05, 0.18, "plaster")

        # 走廊顶 PVC 管线 + 白色带检查口竖立管
        if std or is_ground:
            p_sides = (1.92,) if tag == "12" else (1.92, 9.08)
            for vv_p in p_sides:
                pa = xs + 0.4 if (tag == "12" or vv_p > 5) else x0 + 15 * BAY
                pb = x1 - 0.4 if (tag == "12" or vv_p < 5) else x0 + 14 * BAY
                if pb > pa + 0.5:
                    tube_pipe(
                        G_PROP, [(pa, v(vv_p), zt - 0.28), (pb, v(vv_p), zt - 0.28)], 0.030, "pvc_white"
                    )
                    tube_pipe(
                        G_PROP,
                        [
                            (pa, v(vv_p + (0.08 if vv_p < 5 else -0.08)), zt - 0.20),
                            (pb, v(vv_p + (0.08 if vv_p < 5 else -0.08)), zt - 0.20),
                        ],
                        0.018,
                        "pvc_white",
                    )
            for i in range(max(1, bay_start), NBAY, 2):
                x = x0 + i * BAY + 0.28
                vv_list = (1.94,) if (i in b["modeA"]) else (9.06,)
                for vv_ in vv_list:
                    K.tube(G_PROP, (x, v(vv_), z), (x, v(vv_), zt - 0.05), 0.052, "pvc_white", 10)
                    K.cyl(
                        G_PROP,
                        x,
                        v(vv_ + (-0.06 if (vv_ < 5) == (sgn > 0) else 0.06)),
                        z + 0.72,
                        0.042,
                        0.08,
                        "pvc_white",
                        segs=10,
                    )
                    K.box(G_PROP, x, v(vv_), z + 1.10, 0.14, 0.14, 0.025, "steel")
                    K.box(G_PROP, x, v(vv_), z + 2.45, 0.14, 0.14, 0.025, "steel")

    # ============ 端墙（含西端 B1 格栅大窗、二级错落退台西端墙、东端墙与淡灰绿+白瓷砖腰线） ============
    for lv, z, fh, std in LEVELS:
        K.set_scope(bname, flabel(lv))
        xw = x0 + bay_start_for_level(lv) * BAY
        # 西端墙（12 栋 B1 西端为青灰基座 + 通长方格窗；其余楼层为红砖墙+走廊端敞开）
        if tag == "12" and lv == -1:
            K.box(G_FAC, xw - 0.10, v((DEPTH + 2) / 2), z, 0.20, DEPTH - 2, 0.95, "sage_tile")
            K.box(G_FAC, xw - 0.10, v((DEPTH + 2) / 2), z + 3.05, 0.20, DEPTH - 2, fh - 3.05, "white_tile")
            window_unit(
                G_GLASS,
                xw - 0.10,
                v((DEPTH + 2) / 2),
                z + 0.95,
                DEPTH - 3.2,
                2.10,
                pi / 2,
                glass_mat="glass_dark",
                sill=False,
                depth=0.10,
                grid=(6, 3),
            )

        else:
            if tag == "12" and lv >= 0:
                K.box(G_FAC, xw - 0.10, v((2.0 + DEPTH) / 2), z, 0.20, DEPTH - 2.0, fh, "red_brick")
                K.box(
                    G_FAC,
                    xw - 0.205,
                    v((2.0 + DEPTH) / 2),
                    z + fh - 0.45,
                    0.02,
                    DEPTH - 2.0,
                    0.40,
                    "white_tile",
                )
                K.box(
                    G_FAC,
                    xw - 0.205,
                    v((2.0 + DEPTH) / 2),
                    z + fh - 0.27,
                    0.03,
                    DEPTH - 2.0,
                    0.09,
                    "sage_tile",
                )
                K.box(G_FAC, xw - 0.205, v(DEPTH - 0.30), z, 0.03, 0.60, fh, "white_tile")
                # 4F/5F 退台端角白砖柱外侧收口 + 白色落水管
                if lv >= 3:
                    K.box(G_FAC, xw - 0.06, v(2.05), z, 0.32, 0.32, fh, "white_tile")
                    K.tube(
                        G_PROP, (xw - 0.24, v(1.90), z), (xw - 0.24, v(1.90), z + fh), 0.052, "pvc_white", 8
                    )
            elif tag == "13" and lv >= 0:
                K.box(G_FAC, xw - 0.10, v((DEPTH - 2.0) / 2), z, 0.20, DEPTH - 2.0, fh, "red_brick")
                K.box(
                    G_FAC,
                    xw - 0.205,
                    v((DEPTH - 2.0) / 2),
                    z + fh - 0.45,
                    0.02,
                    DEPTH - 2.0,
                    0.40,
                    "white_tile",
                )
                K.box(
                    G_FAC,
                    xw - 0.205,
                    v((DEPTH - 2.0) / 2),
                    z + fh - 0.27,
                    0.03,
                    DEPTH - 2.0,
                    0.09,
                    "sage_tile",
                )
                K.box(G_FAC, xw - 0.205, v(0.30), z, 0.03, 0.60, fh, "white_tile")
                if lv >= 3:
                    K.box(G_FAC, xw - 0.06, v(DEPTH - 2.05), z, 0.32, 0.32, fh, "white_tile")
                    K.tube(
                        G_PROP,
                        (xw - 0.24, v(DEPTH - 1.90), z),
                        (xw - 0.24, v(DEPTH - 1.90), z + fh),
                        0.052,
                        "pvc_white",
                        8,
                    )
            else:
                K.box(G_FAC, xw - 0.10, v(DEPTH / 2), z, 0.20, DEPTH, fh, "red_brick")

        # 东端墙
        if tag == "13" and lv >= 1:
            d_end = 27.0 - 19.30
            ym_end = 19.30 + d_end / 2
            K.box(G_FAC, x1 + 0.10, ym_end, z, 0.20, d_end, fh, "red_brick")
            K.box(G_FAC, x1 + 0.205, ym_end, z + fh - 0.45, 0.02, d_end, 0.40, "white_tile")
            K.box(G_FAC, x1 + 0.205, ym_end, z + fh - 0.27, 0.03, d_end, 0.09, "sage_tile")
            K.box(G_FAC, x1 + 0.205, v(DEPTH - 0.30), z, 0.03, 0.60, fh, "white_tile")
            K.box(G_FAC, x1 + 0.10, 18.65, z, 0.20, 1.30, fh, "white_tile")
            K.tube(G_PROP, (x1 + 0.26, 18.75, z), (x1 + 0.26, 18.75, z + fh), 0.055, "pvc_white", 10)
            K.box(G_FAC, x1 + 0.10, 17.0, z + 2.45, 0.20, 2.00, fh - 2.45, "white_tile")
        elif tag == "13" and lv == 0:
            K.box(G_FAC, x1 + 0.10, 22.50, z, 0.20, 9.00, fh, "red_brick")
            K.box(G_FAC, x1 + 0.205, 23.15, z + fh - 0.45, 0.02, 7.70, 0.40, "white_tile")
            K.box(G_FAC, x1 + 0.205, 23.15, z + fh - 0.27, 0.03, 7.70, 0.09, "sage_tile")
            K.box(G_FAC, x1 + 0.205, v(DEPTH - 0.30), z, 0.03, 0.60, fh, "white_tile")
            K.box(G_FAC, x1 + 0.08, 17.20, z, 0.18, 1.70, 0.95, "red_brick")
            K.box(G_FAC, x1 + 0.08, 17.20, z + 2.65, 0.18, 1.70, fh - 2.65, "red_brick")
            window_unit(
                G_GLASS,
                x1 + 0.08,
                17.20,
                z + 0.95,
                1.50,
                1.70,
                pi / 2,
                glass_mat="glass",
                sill=True,
                depth=0.10,
                grid=(2, 2),
            )
            for j in range(8):
                K.box(G_FAC, x1 + 0.17, 16.52 + j * 0.195, z + 0.95, 0.018, 0.018, 1.70, "steel")
            for hz in (1.42, 1.92, 2.25):
                K.box(G_FAC, x1 + 0.17, 17.20, z + hz, 0.018, 1.50, 0.018, "steel")
            K.tube(G_PROP, (x1 + 0.26, 18.75, z), (x1 + 0.26, 18.75, z + fh), 0.055, "pvc_white", 10)
        elif tag == "12" and lv >= 1:
            # 12 栋东端 2F-5F：北侧 y=0..-2 敞开通往东端半圆挑出阳台，其余为红砖东端墙
            K.box(G_FAC, x1 + 0.10, v((2.0 + DEPTH) / 2), z, 0.20, DEPTH - 2.0, fh, "red_brick")
            K.box(
                G_FAC, x1 + 0.205, v((2.0 + DEPTH) / 2), z + fh - 0.45, 0.02, DEPTH - 2.0, 0.40, "white_tile"
            )
            K.box(
                G_FAC, x1 + 0.205, v((2.0 + DEPTH) / 2), z + fh - 0.27, 0.03, DEPTH - 2.0, 0.09, "sage_tile"
            )
            K.box(G_FAC, x1 + 0.205, v(DEPTH - 0.30), z, 0.03, 0.60, fh, "white_tile")
        else:
            K.box(G_FAC, x1 + 0.10, v(DEPTH / 2), z, 0.20, DEPTH, fh, "red_brick")
            if lv >= 0:
                K.box(G_FAC, x1 + 0.205, v(DEPTH / 2), z + fh - 0.45, 0.02, DEPTH, 0.40, "white_tile")
                K.box(G_FAC, x1 + 0.205, v(DEPTH / 2), z + fh - 0.27, 0.03, DEPTH, 0.09, "sage_tile")
                K.box(G_FAC, x1 + 0.205, v(DEPTH - 0.30), z, 0.03, 0.60, fh, "white_tile")

    # 直走廊栏杆与圆塔弧栏杆交汇顶端唯一大圆柱（精确落于切点 TC_W[0]=71.0, y=16.0 / 0.0，无重柱无露头栏杆）
    K.set_scope(bname)  # 贯通全高的结构柱归「楼栋」本级，不随楼层拆分
    if tag == "13":
        K.cyl(G_STR, TC_W[0], v(0.0), 0.0, 0.36, Z_ROOF, "white_mosaic", segs=24)
    else:
        K.cyl(G_STR, TC_W[0], v(0.0), 0.0, 0.36, Z_ROOF, "white_mosaic", segs=24)

    # ============ 走廊尽头悬挑半圆看台 / 圆角阳台（东端 + 西端 + 最高两层退台转角） ============
    def add_round_balcony(cx_b, cy_b, r_b, a0, a1, z_b, fh_b, rail_mat="steel", with_light=True):
        zt_b = z_b + fh_b
        K.arc_solid(G_STR, cx_b, cy_b, 0.0, r_b, z_b - 0.16, z_b, a0, a1, "concrete", 24, bot_mat="ceiling")
        K.arc_solid(G_STR, cx_b, cy_b, 0.0, r_b - 0.14, z_b, z_b + 0.015, a0, a1, "floor_tile", 24)
        for dz, h, reach, finish in (
            (-0.60, 0.20, 0.31, "white_tile"),
            (-0.40, 0.12, 0.282, "sage_tile"),
            (-0.28, 0.28, 0.31, "white_tile"),
        ):
            K.arc_solid(
                G_FAC, cx_b, cy_b, r_b - 0.05, r_b + reach, z_b + dz, z_b + dz + h, a0, a1, finish, 44
            )

        K.arc_solid(G_FAC, cx_b, cy_b, r_b - 0.16, r_b, z_b, z_b + 0.12, a0, a1, "white_tile", 24)
        arc_railing(G_FAC, cx_b, cy_b, r_b - 0.08, a0, a1, z_b, PARA_H, step=0.78, matname=rail_mat)
        if with_light:
            am = (a0 + a1) / 2
            ceiling_dome_light(
                G_PROP, cx_b + r_b * 0.55 * cos(am), cy_b + r_b * 0.55 * sin(am), zt_b - 0.18, "emit_warm"
            )
        # 阳台盆栽（靠外缘内侧对称摆放，避开中央晾衣与通行区）
        if r_b >= 1.55 and cx_b != 20:
            for pk, (fa_, psc) in enumerate(((0.20, 1.0), (0.80, 0.86))):
                ap = a0 + (a1 - a0) * fa_
                pot_plant(
                    G_PROP,
                    cx_b + (r_b - 0.32) * cos(ap),
                    cy_b + (r_b - 0.32) * sin(ap),
                    z_b + 0.016,
                    psc,
                    seed=int(abs(cx_b * 5 + cy_b * 7 + z_b * 3))
                    + pk
                    + (12 if rail_mat == "rail_dark" else 0),
                )

    def add_round_roof_cap(cx_b, cy_b, r_b, a0, a1, z_top, h_para=1.10):
        K.arc_solid(
            G_STR, cx_b, cy_b, 0.0, r_b + 0.02, z_top - 0.18, z_top, a0, a1, "concrete", 24, bot_mat="ceiling"
        )
        K.arc_solid(
            G_FAC, cx_b, cy_b, r_b - 0.06, r_b + 0.03, z_top - 0.46, z_top - 0.18, a0, a1, "white_tile", 24
        )
        K.arc_solid(
            G_FAC, cx_b, cy_b, r_b - 0.04, r_b + 0.04, z_top - 0.36, z_top - 0.26, a0, a1, "sage_tile", 24
        )
        K.arc_solid(G_FAC, cx_b, cy_b, r_b - 0.20, r_b + 0.02, z_top, z_top + h_para, a0, a1, "red_brick", 24)
        K.arc_solid(
            G_FAC,
            cx_b,
            cy_b,
            r_b - 0.24,
            r_b + 0.05,
            z_top + h_para,
            z_top + h_para + 0.10,
            a0,
            a1,
            "white_tile",
            24,
        )

    if tag == "13":
        # 13 栋东端半圆看台（2F-5F 共 4 层看台 + 屋顶红砖弧帽，ty_e=17.65, r_t=1.65 与圆塔精确相切）
        tx_e, ty_e, r_t = x1, 17.65, 1.65
        K.cyl(G_STR, x1 + 0.12, 16.22, 0.0, 0.28, Z_ROOF, "white_mosaic", segs=24)
        for lv, z, fh, std in LEVELS:
            if lv >= 1:
                K.set_scope(bname, flabel(lv))
                add_round_balcony(tx_e, ty_e, r_t, -pi / 2, pi / 2, z, fh, "steel", with_light=True)
        K.set_scope(bname, "屋面")
        add_round_roof_cap(tx_e, ty_e, r_t, -pi / 2, pi / 2, Z_ROOF, 0.95)
        # 13 栋西端北角（1F-3F 全长西端圆角阳台，r=1.80 精确相切北廊边 y=27.0，无突兀凸块）
        r_w13 = 1.80
        ty_w13 = v(DEPTH - r_w13)
        for lv, z, fh, std in LEVELS:
            if lv in (0, 1, 2):
                K.set_scope(bname, flabel(lv))
                add_round_balcony(x0, ty_w13, r_w13, pi / 2, 3 * pi / 2, z, fh, "steel", with_light=False)
        K.set_scope(bname, "屋面")
        add_round_roof_cap(x0, ty_w13, r_w13, pi / 2, 3 * pi / 2, Z_ROOF_3F, 1.12)
        # 13 栋二级错落退台屋檐圆角（4F 在 x_step4 顶收弧帽，5F 在 x_step5 顶收弧帽）
        add_round_roof_cap(x_step4, ty_w13, r_w13, pi / 2, 3 * pi / 2, Z_ROOF_4F, 1.08)
        add_round_roof_cap(x_step5, ty_w13, r_w13, pi / 2, 3 * pi / 2, Z_ROOF, 1.05)
    else:
        # 12 栋东端北角（2F-5F 共 4 层半圆挑出阳台，r=1.85 精确相切北廊边 y=0.0 左侧）
        r_e12 = 1.85
        ty_e12 = v(r_e12)
        for lv, z, fh, std in LEVELS:
            if lv >= 1:
                K.set_scope(bname, flabel(lv))
                add_round_balcony(
                    x1,
                    ty_e12,
                    r_e12,
                    -pi / 2,
                    pi / 2,
                    z,
                    fh,
                    "rail_dark" if lv == 1 else "steel",
                    with_light=False,
                )
        K.set_scope(bname, "屋面")
        add_round_roof_cap(x1, ty_e12, r_e12, -pi / 2, pi / 2, Z_ROOF, 1.05)
        # 12 栋西端北角（1F-3F 全长西端圆弧阳台，r=1.90 精确相切北廊边 y=0.0）
        r_w12 = 1.90
        ty_w12 = v(r_w12)
        for lv, z, fh, std in LEVELS:
            if lv in (0, 1, 2):
                K.set_scope(bname, flabel(lv))
                add_round_balcony(x0, ty_w12, r_w12, pi / 2, 3 * pi / 2, z, fh, "steel", with_light=False)
        K.set_scope(bname, "屋面")
        add_round_roof_cap(x0, ty_w12, r_w12, pi / 2, 3 * pi / 2, Z_ROOF_3F, 1.12)
        # 12 栋二级错落退台悬挑圆角屋檐（4F 顶在 x_step4 悬挑圆弧檐帽，5F 顶在 x_step5 悬挑圆弧檐帽）
        add_round_roof_cap(x_step4, ty_w12, r_w12, pi / 2, 3 * pi / 2, Z_ROOF_4F, 1.08)
        add_round_roof_cap(x_step5, ty_w12, r_w12, pi / 2, 3 * pi / 2, Z_ROOF, 1.05)

    # ============ 三级阶梯屋面：3F 顶西退台（0..2）+ 4F 顶中退台（3..5）+ 5F 主屋顶（6..18） ============
    K.set_scope(bname, "屋面")

    def add_roof_section(xa, xb, z_r, h_p, with_west_para=True, with_east_para=False, b_start=0, b_end=0):
        w_r = xb - xa
        xm_r = (xa + xb) / 2
        # 各层楼板已封顶，避免重复叠加同位置屋面板。
        K.box(G_STR, xm_r, v(DEPTH / 2 - 0.1), z_r, w_r - 0.3, DEPTH - 0.2, 0.02, "paving")
        for vv_edge in (0.0, DEPTH):
            K.box(G_FAC, xm_r, v(vv_edge), z_r, w_r, 0.22, h_p, "red_brick")
            K.box(G_FAC, xm_r, v(vv_edge), z_r + h_p, w_r, 0.28, 0.10, "white_tile")
        # 13 栋南侧内院屋顶女儿墙上立柱白砖分段
        if tag == "13":
            for bi in range(b_start, b_end + 1):
                if bi <= 14:
                    K.box(G_FAC, x0 + bi * BAY, v(0.06), z_r, 0.46, 0.28, h_p + 0.10, "white_tile")
        if with_west_para:
            K.box(G_FAC, xa + 0.05, v(DEPTH / 2), z_r, 0.22, DEPTH, h_p, "red_brick")
            K.box(G_FAC, xa + 0.05, v(DEPTH / 2), z_r + h_p, 0.28, DEPTH, 0.10, "white_tile")
        if with_east_para:
            K.box(G_FAC, xb - 0.05, v(DEPTH / 2), z_r, 0.24, DEPTH, h_p, "red_brick")
            K.box(G_FAC, xb - 0.05, v(DEPTH / 2), z_r + h_p, 0.30, DEPTH, 0.10, "white_tile")

    # 1) 一级西退台屋面（bays 0..2, z = Z_ROOF_3F = 10.8）
    add_roof_section(
        x0, x_step4, Z_ROOF_3F, 1.12, with_west_para=True, with_east_para=False, b_start=0, b_end=STEP_BAY_4F
    )
    # 2) 二级中退台屋面（bays 3..5, z = Z_ROOF_4F = 14.3）
    add_roof_section(
        x_step4,
        x_step5,
        Z_ROOF_4F,
        1.08,
        with_west_para=True,
        with_east_para=False,
        b_start=STEP_BAY_4F,
        b_end=STEP_BAY_5F,
    )
    # 3) 主屋顶（bays 6..18, z = Z_ROOF = 17.8）
    add_roof_section(
        x_step5, x1, Z_ROOF, 1.05, with_west_para=True, with_east_para=True, b_start=STEP_BAY_5F, b_end=NBAY
    )
    if tag == "13":
        K.box(G_STR, x_step5 + 4.5, v(5.0), Z_ROOF, 4.0, 3.0, 2.2, "plaster_old")
        K.box(G_STR, x_step5 + 4.5, v(5.0), Z_ROOF + 2.2, 4.3, 3.3, 0.14, "concrete")
        K.cyl(G_STR, x_step5 + 11.5, v(5.0), Z_ROOF, 1.1, 1.6, "steel", segs=20)
        K.box(G_STR, x_step5 + 11.5, v(5.0), Z_ROOF + 1.6, 2.4, 2.4, 0.08, "steel")
    for i in (7, 11, 15):
        x = x0 + i * BAY
        K.tube(G_PROP, (x, v(DEPTH + 0.10), Z[0]), (x, v(DEPTH + 0.10), Z_ROOF), 0.06, "pvc_white", 8)


def build_stair_bay(b, bx, lv, z, fh, side, floor_num):
    # 384、294、295。站在入口面向梯段，局部横轴朝右，纵轴朝远端。
    right = -b["sgn"] if side == "in" else b["sgn"]
    Y = lambda t: wy(b, t if side == "in" else DEPTH - t)
    X = lambda u: bx + BAY * 0.5 + right * (u - BAY * 0.5)
    A, F, I, P = "01_结构", "02_立面", "03_室内", "05_陈设"

    def box(g, u, t, h, w, d, e, m):
        K.box(g, X(u), Y(t), z + h, w, d, e, m)

    def pt(u, t, h):
        return (X(u), Y(t), z + h)

    def rod(g, a, c, r, m="steel"):
        K.tube(g, pt(*a), pt(*c), r, m, 14)

    def slab(u, w, t1, t2, h1, h2, depth, m):
        a = [pt(u - w / 2, t, h) for t, h in [(t1, h1), (t2, h2), (t2, h2 - depth), (t1, h1 - depth)]]
        c = [(X(u + w / 2), p[1], p[2]) for p in a]
        K.face(I, a, m)
        K.face(I, c[::-1], m)
        for j in range(4):
            K.face(I, [a[j - 1], c[j - 1], c[j], a[j]], m)

    # A continuous flat passage beside the stair, linking the two ends.
    for t in (1.1, 9.9):
        box(A, BAY / 2, t, 0, BAY, 2.2, 0.015, "floor_tile")
    box(A, 1.03, 5.5, 0, 2.06, 6.6, 0.015, "floor_tile")
    if lv == -1:
        box(A, (BAY + 2.06) / 2, 5.5, 0, BAY - 2.06, 6.6, 0.015, "floor_tile")
    for u in (0.06, BAY - 0.06):
        box(I, u, 5.5, 0, 0.12, 6.9, fh, "plaster")
        box(I, u + (0.067 if u < 1 else -0.067), 5.5, 0.015, 0.014, 6.92, 0.106, "terrazzo")
        for t in (2.01, 8.99):
            box(F, u, t, 0, 0.20, 0.22, fh, "red_brick")
    # No masonry crossing either mouth. Open guard only on exposed edges.
    tower = b["name"] == "12" and abs(bx - 20 - 13 * BAY) < 0.05
    for t in (0, 11):
        if (t == 0 and tower) or lv < 0:
            continue
        railing(F, (X(0.03), Y(t)), (X(BAY - 0.03), Y(t)), z + 0.015, 1.06, 1.0, "steel")
    # Both flights rise away from the entrance. Lower flight ends at a 1.2 m rest.
    width = BAY - 0.12 - 2.06
    ctr = 2.06 + width / 2
    if lv < 4:
        rise = fh / 20
        for i in range(2):
            a = 2.2 + 3.9 * i
            h = 0.015 + i * fh / 2
            slab(ctr, width, a, a + 2.7, h, h + fh / 2, 0.17, "plaster")
            for j in range(10):
                t = a + 0.27 * j
                top = h + rise * (j + 1)
                box(I, ctr, t + 0.135, top - rise, width, 0.27, rise - 0.006, "terrazzo")
                box(I, ctr, t + 0.13, top - 0.006, width, 0.28, 0.006, "terrazzo")
                for d in (0.019, 0.039, 0.059):
                    box(I, ctr, t + d, top - 0.001, width - 0.18, 0.005, 0.0013, "floor_grey")
                box(I, ctr, t - 0.001, top - rise, 0.003, 0.002, rise - 0.006, "grout9")
            slab(2.107, 0.094, a, a + 2.7, h + rise + 0.065, h + fh / 2 + 0.065, rise + 0.094, "terrazzo")
        box(I, ctr, 5.5, fh / 2 - 0.165, width, 1.2, 0.18, "terrazzo")
        box(I, 2.107, 5.5, fh / 2 + 0.015, 0.094, 1.2, 0.065, "terrazzo")
        # Black H uprights, continuous rounded stainless handrail and return.
        top = [
            (2.107, 2.2, 0.015 + rise + 0.96),
            (2.107, 4.9, 0.015 + fh / 2 + 0.96),
            (2.107, 6.1, 0.015 + fh / 2 + rise + 0.96),
            (2.107, 8.8, 0.015 + fh + 0.96),
        ]
        for n, (pa, pb) in enumerate(zip(top, top[1:])):
            count = 6 if n == 1 else 14
            rod(I, pa, pb, 0.031)
            for k in range(count + int(n == 2)):
                t = pa[1] + (pb[1] - pa[1]) * k / count
                h = pa[2] + (pb[2] - pa[2]) * k / count
                foot = h - 0.925 if n != 1 else fh / 2 + 0.055
                box(I, 2.107, t, foot, 0.024, 0.023, h - foot, "rail_dark")
                if k < count:
                    d = (pb[1] - pa[1]) / count
                    box(I, 2.107, t + d / 2, h - 0.47, 0.018, d, 0.052, "rail_dark")
        for p, delta in [(top[0], -0.16), (top[-1], 0.16)]:
            q = (p[0], p[1] + delta, p[2])
            rod(I, p, q, 0.031)
            rod(I, q, (q[0], q[1], q[2] - 0.126), 0.031)
    # Left edge of the stair void overlooks the descending flight on every upper level.
    if lv >= 0:
        railing(I, pt(2.014, 2.23, 0)[:2], pt(2.014, 8.79, 0)[:2], z + 0.015, 1.01, 1.09, "rail_dark")
        rod(I, (2.014, 2.23, 1.046), (2.014, 8.79, 1.046), 0.028)
        cable_tray_run(P, (X(0.345), Y(2.13)), (X(0.345), Y(8.95)), z + fh - 0.48, z + fh - 0.35, w=0.24)
        for u in (0.16, 0.238):
            rod(P, (u, 2.17, fh - 0.55), (u, 8.89, fh - 0.55), 0.024, "galvanized")
        for k in range(5):
            t = 2.52 + 1.41 * k
            box(P, 0.317, t, fh - 0.525, 0.38, 0.03, 0.04, "rail_dark")
            rod(P, (0.479, t, fh - 0.51), (0.479, t, fh - 0.18), 0.007, "steel")
        rod(P, (0.21, 7.93, 0.018), (0.21, 7.93, fh - 0.18), 0.046, "fire_pipe")
        box(P, 0.176, 7.18, 0.85, 0.112, 0.68, 0.95, "fire_pipe")
        box(P, 0.238, 7.18, 0.878, 0.016, 0.613, 0.89, "sign_white")
        box(P, 0.25, 7.18, 1.618, 0.013, 0.57, 0.12, "fire_pipe")
        for j in range(0 if tower else 3):
            box(P, BAY - 0.132, 3.2 + j * 0.56, 1.54 + 0.34 * j, 0.023, 0.404, 0.56, "aluminium")
            box(P, BAY - 0.149, 3.2 + j * 0.56, 1.56 + 0.34 * j, 0.012, 0.363, 0.51, "poster_mix")
        if lv > 0:
            box(P, 1.0, 8.89, fh - 0.52, 0.245, 0.081, 0.255, "sign_white")
    ceiling_dome_light(P, X(1.1), Y(5.5), z + fh - 0.18, "emit_warm")
    for u in (0.81, 1.12):
        rod(P, (u, 1.88, fh - 0.48), (u, 1.88, fh - 0.18), 0.006)
    box(P, 0.965, 1.88, fh - 0.626, 0.49, 0.05, 0.17, "rail_dark")
    box(P, 0.965, 1.88, fh - 0.607, 0.421, 0.052, 0.132, "emit_green")


# 圆塔（连接两栋的门厅 / 房间 / 三楼晾衣平台 —— 无中心楼梯）
# ----------------------------------------------------------------------------
def build_tower():
    """劈成两半的圆塔（体育场/胶囊平面）：
    - 东半圆圆心 TC_E=(78.0, 8.0)，直径线贴齐 13 栋东端尖角 x=78.0 并向外凸出至 x=86.4；
    - 中间直段 x=71.0..78.0，南北两侧完全敞开，无缝水平连通 12 栋（y=0）与 13 栋（y=16）各层走廊；
    - 西半圆圆心 TC_W=(71.0, 8.0)，朝向内院；
    - 1F 为大堂（东门直进、左右直通两栋），4F-5F 为开敞通廊，2F 为红砖核心房间，3F 为开阔晾衣大平台（无中心楼梯）。"""
    cx_w, cy = TC_W
    cx_e, _ = TC_E
    cx_m = (cx_w + cx_e) / 2
    G_STR, G_FAC, G_INT, G_GLASS, G_PROP = "01_结构", "02_立面", "03_室内", "04_玻璃", "05_陈设"
    R_LOBBY = 7.0
    R_WALL_IN, R_WALL_OUT = R_LOBBY - 0.14, R_LOBBY
    R_WALL_MID = R_LOBBY - 0.06
    K.set_scope("圆塔", "B1")

    # ---------------- B1 负一层圆塔架空底廊（面向红砖内院 z=-3.6，东侧为东广场挡土基座） ----------------
    ZB = Z[0]
    EAST_COL_ANGS = (-radians(72), -radians(30), radians(30), radians(72))
    WEST_COL_ANGS = (radians(126), radians(162), radians(198), radians(234))
    R_COL_1F = 7.56  # 1F 外圈矩形大柱中心半径（径向 1.04m 往外撑至 R=8.08 齐平上层弧檐，宽 0.62m）
    R_COL_UP = 7.62  # 2F-5F 径向长方大柱中心半径（径向 0.90m 往外撑至 R=8.07 贯穿弧檐，宽 0.54m）
    K.stadium_solid(G_STR, cx_w, cx_e, cy, R_OUT, ZB - 0.18, ZB, "concrete", segs=24)
    K.stadium_solid(G_STR, cx_w, cx_e, cy, R_OUT - 0.16, ZB, ZB + 0.02, "floor_grey", segs=24)
    # 西半圆底廊白釉方柱与白马赛克圆柱（与上层 WEST_COL_ANGS 垂直对齐）
    for a in WEST_COL_ANGS:
        K.box(G_STR, cx_w + R_COL_UP * cos(a), cy + R_COL_UP * sin(a), ZB, 0.90, 0.54, B_H, "white_tile", a)
    for px, py in ((cx_w + 0.3, cy - R_LOBBY + 0.3), (cx_w + 0.3, cy + R_LOBBY - 0.3)):
        K.cyl(G_INT, px, py, ZB, 0.25, B_H, "white_mosaic", segs=20)
    # 东半圆挡土基墙（封堵东广场下方土体，顶标高严格压在东广场 Z_PLAZA=-0.28 以下，绝不穿出地面斜坡）
    K.arc_solid(G_STR, cx_e, cy, R_OUT - 0.45, R_OUT, ZB, -0.32, -pi / 2, pi / 2, "concrete", 24)
    K.box(G_STR, cx_m + 1.2, cy, ZB, 0.35, 2 * R_LOBBY - 1.2, B_H, "plaster_old")
    drying_arc()
    # ---------------- 1F 首层地面、柱网与门厅 ----------------
    K.set_scope("圆塔", "1F")
    # 1F 东半圆地面严格收在室内弧墙 R_WALL_OUT=7.0 内（消除左右窗外突出的假弧形台阶仅西半圆与中间直段到 R_OUT=8.0）
    K.arc_solid(
        G_STR, cx_w, cy, 0.0, R_OUT, -0.18, 0.0, pi / 2, 3 * pi / 2, "concrete", 24, bot_mat="ceiling"
    )
    K.box(G_STR, cx_m, cy, -0.18, cx_e - cx_w, 2 * R_OUT, 0.18, "concrete")
    K.arc_solid(G_STR, cx_e, cy, 0.0, R_WALL_MID, -0.18, 0.0, -pi / 2, pi / 2, "concrete", 24)
    # 两侧宽大过道铺略深米灰地砖（y<3.2 与 y>12.8），中央大堂铺浅米白地砖（y=3.2..12.8）
    K.arc_solid(G_STR, cx_w, cy, 0.0, R_OUT, 0.0, 0.055, pi / 2, 3 * pi / 2, "floor_grey", 24)
    K.box(G_STR, cx_m, cy, 0.0, cx_e - cx_w, 2 * R_OUT, 0.055, "floor_grey")
    K.arc_solid(G_STR, cx_e, cy, 0.0, R_WALL_MID, 0.0, 0.055, -pi / 2, pi / 2, "floor_grey", 24)
    K.box(G_STR, cx_m, cy, 0.055, cx_e - cx_w, 9.60, 0.008, "floor_tile")
    K.arc_solid(G_STR, cx_e, cy, 0.0, R_WALL_IN, 0.055, 0.063, -pi / 2, pi / 2, "floor_tile", 24)
    # 1F 西半圆（面向内院）楼板边梁白砖 + 淡灰绿腰线
    K.arc_solid(
        G_FAC, cx_w, cy, R_OUT - 0.02, R_OUT + 0.02, -0.46, -0.16, pi / 2, 3 * pi / 2, "white_tile", 28
    )
    K.arc_solid(
        G_FAC, cx_w, cy, R_OUT - 0.01, R_OUT + 0.03, -0.36, -0.26, pi / 2, 3 * pi / 2, "sage_tile", 28
    )

    # 外圈往外撑的径向白釉砖大柱（东半圆 ±30°/±72° 4 根粗大柱落至东广场 z=-0.28 + 西半圆 4 根远离交汇圆角柱）
    for a in EAST_COL_ANGS:
        K.box(
            G_STR,
            cx_e + R_COL_1F * cos(a),
            cy + R_COL_1F * sin(a),
            -0.30,
            1.04,
            0.62,
            G_H + 0.30,
            "white_tile",
            a,
        )
    for a in WEST_COL_ANGS:
        K.box(G_STR, cx_w + R_COL_UP * cos(a), cy + R_COL_UP * sin(a), 0.0, 0.90, 0.54, G_H, "white_tile", a)
    # 东端左右通往 12 / 13 栋通道口处的 2 根白马赛克圆柱
    for px, py in ((cx_e - 0.3, cy - R_LOBBY + 0.3), (cx_e - 0.3, cy + R_LOBBY - 0.3)):
        K.cyl(G_INT, px, py, 0.06, 0.25, G_H - 0.06, "white_mosaic", segs=24)

    def wall_arc(cx_, a0, a1, z0, z1, ext_mat="white_tile"):
        if a1 <= a0 + 0.005:
            return
        segs = max(2, int((a1 - a0) * 26))
        K.arc_solid(G_INT, cx_, cy, R_WALL_IN, R_WALL_MID, z0, z1, a0, a1, "plaster_old", segs)
        K.arc_solid(G_FAC, cx_, cy, R_WALL_MID, R_WALL_OUT, z0, z1, a0, a1, ext_mat, segs)
        if z0 < 0.15:
            K.arc_solid(
                G_INT, cx_, cy, R_WALL_IN - 0.01, R_WALL_IN + 0.01, 0.06, 0.18, a0, a1, "white_tile", segs
            )

    def add_lobby_win(cx_, wa, with_posters=False):
        # 每扇沿弧的弦安放，覆盖整个 0.70 rad 洞口。
        for j in range(6):
            half = 0.35 / 6
            a = wa - 0.35 + (2 * j + 1) * half
            rad = R_WALL_MID * cos(half)
            window_unit(
                G_GLASS,
                cx_ + rad * cos(a),
                cy + rad * sin(a),
                0.92,
                2 * R_WALL_MID * sin(half),
                1.65,
                a - pi / 2,
                glass_mat="glass",
                sill=False,
                depth=0.09,
                grid=(1, 2),
            )
        for j in range(29):
            aa = wa - 0.31 + 0.62 * j / 28
            K.box(
                G_FAC,
                cx_ + (R_WALL_IN + 0.14) * cos(aa),
                cy + (R_WALL_IN + 0.14) * sin(aa),
                0.92,
                0.018,
                0.018,
                1.65,
                "steel",
                aa,
            )
        K.arc_solid(
            G_FAC, cx_, cy, R_WALL_IN + 0.12, R_WALL_IN + 0.17, 0.90, 0.93, wa - 0.32, wa + 0.32, "steel", 10
        )
        K.arc_solid(
            G_FAC, cx_, cy, R_WALL_IN + 0.12, R_WALL_IN + 0.17, 2.55, 2.58, wa - 0.32, wa + 0.32, "steel", 10
        )
        if with_posters:
            for k in range(3):
                ap = wa - 0.14 + k * 0.14
                K.box(
                    G_PROP,
                    cx_ + (R_WALL_IN - 0.03) * cos(ap),
                    cy + (R_WALL_IN - 0.03) * sin(ap),
                    0.96,
                    0.54,
                    0.01,
                    1.12,
                    "poster_pink",
                    ap + pi / 2,
                )

    # 1F 东半圆弧墙（TC_E）：正东开宽大门洞（±0.50 贴合外扩的前大柱 ±30°），两侧连续红砖墙 + 宽格防盗窗（±1.00），并无缝连向 12/13 栋
    door_half = 0.50
    wall_arc(cx_e, -door_half, door_half, 2.74, G_H, ext_mat="red_brick")
    for s0, s1, wa in ((door_half, pi / 2, 1.00), (-pi / 2, -door_half, -1.00)):
        wall_arc(cx_e, s0, s1, 2.62, G_H, ext_mat="red_brick")
        wa0, wa1 = wa - 0.35, wa + 0.35
        wall_arc(cx_e, s0, wa0, 0.0, 2.62, ext_mat="red_brick")
        wall_arc(cx_e, wa0, wa1, 0.0, 0.92, ext_mat="red_brick")
        wall_arc(cx_e, wa0, wa1, 2.57, 2.62, ext_mat="red_brick")
        wall_arc(cx_e, wa1, s1, 0.0, 2.62, ext_mat="red_brick")
        add_lobby_win(cx_e, wa, with_posters=False)
    # 1F 东半圆北端 (x=78.0, y=15.0) 直接向北延伸至圆角柱 y=16.25 的带窗连接墙
    K.box(G_FAC, cx_e + 0.02, 15.62, 0.0, 0.18, 1.45, 0.95, "red_brick")
    K.box(G_FAC, cx_e + 0.02, 15.62, 2.65, 0.18, 1.45, G_H - 2.65, "red_brick")
    window_unit(
        G_GLASS,
        cx_e + 0.02,
        15.58,
        0.95,
        1.25,
        1.70,
        pi / 2,
        glass_mat="glass",
        sill=True,
        depth=0.10,
        grid=(2, 2),
    )
    for j in range(7):
        K.box(G_FAC, cx_e + 0.11, 15.02 + j * 0.19, 0.95, 0.018, 0.018, 1.70, "steel")
    for hz in (1.42, 1.92, 2.25):
        K.box(G_FAC, cx_e + 0.11, 15.58, hz, 0.018, 1.25, 0.018, "steel")
    # 1F 东半圆南端 (x=78.0, y=1.0) 向南封接至 12 栋首层玻璃走廊 (y=0.0)，同用红褐面砖墙
    K.box(G_FAC, cx_e + 0.02, 0.50, 0.0, 0.18, 1.15, 0.95, "red_brick")
    K.box(G_FAC, cx_e + 0.02, 0.50, 2.65, 0.18, 1.15, G_H - 2.65, "red_brick")
    window_unit(
        G_GLASS,
        cx_e + 0.02,
        0.50,
        0.95,
        0.95,
        1.70,
        pi / 2,
        glass_mat="glass",
        sill=True,
        depth=0.10,
        grid=(2, 2),
    )

    # 1F 西半圆宿管室背弧墙（宿管室整体前移至 x=74.8，背弧围绕 TC_W=(71.0,8.0) 半径 R_WDN=5.70 -> 外圈绕圆走廊宽 2.3m 与 2.0m 宿舍走廊等宽）
    wx_f = 74.80
    R_WDN = 5.70

    def warden_arc(a0, a1, z0, z1):
        segs = max(2, int((a1 - a0) * 22))
        K.arc_solid(G_INT, cx_w, cy, R_WDN - 0.14, R_WDN - 0.06, z0, z1, a0, a1, "plaster_old", segs)
        K.arc_solid(G_FAC, cx_w, cy, R_WDN - 0.06, R_WDN, z0, z1, a0, a1, "red_brick", segs)

    warden_arc(pi / 2, 3 * pi / 2, 2.45, G_H)
    prev = pi / 2
    for wa in (2.38, 3.90):
        wa0, wa1 = wa - 0.25, wa + 0.25
        warden_arc(prev, wa0, 0.0, 2.45)
        warden_arc(wa0, wa1, 0.0, 0.88)
        warden_arc(wa0, wa1, 2.30, 2.45)
        wx_w, wy_w = cx_w + (R_WDN - 0.08) * cos(wa), cy + (R_WDN - 0.08) * sin(wa)
        window_unit(
            G_GLASS,
            wx_w,
            wy_w,
            0.88,
            1.65,
            1.42,
            wa + pi / 2,
            glass_mat="glass_room",
            sill=True,
            depth=0.10,
            grid=(3, 1),
        )
        prev = wa1
    warden_arc(prev, 3 * pi / 2, 0.0, 2.45)
    # 宿管室两侧直墙（x=71.0..74.8，由西半圆 y=2.30/13.70 斜收至门厅平墙两端圆柱 y=3.20/12.80，封闭宿管室并形成自然走廊过渡）
    for y_w, y_e in ((2.30, 3.20), (13.70, 12.80)):
        ang_s = atan2(y_e - y_w, wx_f - cx_w)
        L_s = hypot(wx_f - cx_w, y_e - y_w)
        K.box(G_FAC, (cx_w + wx_f) / 2, (y_w + y_e) / 2, 0.06, L_s, 0.16, G_H - 0.06, "red_brick", ang_s)
    # 宿管室左右后方次排白马赛克圆柱（沿宽走廊向西延续 左中远柱）
    for py_c2 in (2.25, 13.75):
        K.cyl(G_INT, cx_w, py_c2, 0.06, 0.28, G_H - 0.06, "white_mosaic", segs=24)
    # 首层圆塔西半圆外缘（面对低一层红砖内院）补齐完整防坠护栏：精确起自交汇大圆柱西侧 (pi/2+0.048) 至 (3*pi/2-0.048)，绝不露头
    wc0, wc1, wc2, wc3 = WEST_COL_ANGS
    for pa0, pa1 in (
        (pi / 2 + 0.048, wc0 - 0.036),
        (wc0 + 0.036, wc1 - 0.036),
        (wc1 + 0.036, wc2 - 0.036),
        (wc2 + 0.036, wc3 - 0.036),
        (wc3 + 0.036, 3 * pi / 2 - 0.048),
    ):
        arc_railing(G_FAC, cx_w, cy, R_OUT - 0.08, pa0, pa1, 0.06, PARA_H, step=0.9, matname="steel")

    # 1F 中间直段（x=71..78）南北两侧 0..2.95 完全敞开通往 12 / 13 栋，仅上方做过梁 2.95..G_H
    for ys in (cy - R_LOBBY + 0.07, cy + R_LOBBY - 0.07):
        K.box(G_STR, cx_m, ys, 2.95, cx_e - cx_w, 0.16, G_H - 2.95, "plaster")

    # 1F 正前方平直宿管室白墙（前移至 x=74.80，宽 9.6m：y=3.20..12.80，左右通廊宽约 3.2m 进深、5.3m 净宽）
    # 左右白马赛克圆柱紧贴平墙两端（y=3.20 与 y=12.80）并缠绕红色“禁止电动车”告示带
    for py_c in (3.20, 12.80):
        K.cyl(G_INT, wx_f + 0.12, py_c, 0.06, 0.27, G_H - 0.06, "white_mosaic", segs=24)
        K.arc_solid(
            G_PROP, wx_f + 0.12, py_c, 0.272, 0.282, 1.32, 1.72, -pi * 0.45, pi * 0.45, "sign_red", 12
        )
    # 平墙本体（y=3.20..12.80，宽 9.60m，在 y=4.20..6.35 与 y=8.20..10.55 留出左右两扇宿管大窗口）
    K.box(G_INT, wx_f, 8.0, 0.06, 0.18, 9.60, 1.02, "plaster_old")
    K.box(G_INT, wx_f + 0.095, 8.0, 0.06, 0.015, 9.60, 0.14, "white_tile")
    K.box(G_INT, wx_f, 8.0, 2.52, 0.18, 9.60, G_H - 2.52, "plaster_old")
    K.box(G_INT, wx_f, 3.70, 1.08, 0.18, 1.00, 1.44, "plaster_old")
    K.box(G_INT, wx_f, 7.275, 1.08, 0.18, 1.85, 1.44, "plaster_old")
    K.box(G_INT, wx_f + 0.12, 7.12, 0.06, 0.12, 0.46, G_H - 0.06, "plaster_old")
    K.box(G_INT, wx_f, 11.675, 1.08, 0.18, 2.25, 1.44, "plaster_old")
    for yw0, yw1 in ((4.20, 6.35), (8.20, 10.55)):
        ym_w = (yw0 + yw1) / 2
        ww_w = yw1 - yw0
        window_unit(
            G_GLASS,
            wx_f + 0.02,
            ym_w,
            1.08,
            ww_w,
            1.44,
            pi / 2,
            frame_mat="aluminium",
            glass_mat="glass_room",
            sill=True,
            depth=0.10,
            grid=(4, 2),
        )
        pw_p = (ww_w - 0.16) / 4
        for pk in range(4):
            yp = yw0 + 0.08 + (pk + 0.5) * pw_p
            K.box(G_PROP, wx_f + 0.082, yp, 1.13, 0.008, pw_p - 0.04, 0.88, "poster_pink")
            K.box(G_PROP, wx_f + 0.089, yp, 1.29, 0.004, pw_p - 0.058, 0.65, "sign_white")
            K.box(G_PROP, wx_f + 0.092, yp, 1.78, 0.004, 0.29, 0.07, "terracotta")
            K.box(G_PROP, wx_f + 0.092, yp, 1.45, 0.004, 0.23, 0.19, "poster_mix")
            for line in range(8):
                K.box(
                    G_PROP,
                    wx_f + 0.094,
                    yp,
                    1.32 + line * 0.018,
                    0.003,
                    0.23 + 0.055 * sin(line),
                    0.007,
                    "fan",
                )

    # 入口对称 6 扇式铝合金玻璃大门（内退至 ex=83.90 留出 2.0m 进深大台子，两侧带红木竖对联牌与窄窗无缝接入 R=7.0 弧墙）
    ex, ey = 83.90, cy
    for dy in (-2.65, -2.25, -1.50, -0.75, 0.75, 1.50, 2.25, 2.65):
        K.box(G_FAC, ex, ey + dy, 0.06, 0.08, 0.07, 2.68, "aluminium")
    K.box(G_FAC, ex, ey, 2.70, 0.10, 5.38, 0.07, "aluminium")
    K.box(G_FAC, ex, ey, 2.16, 0.09, 5.38, 0.06, "aluminium")
    K.box(G_GLASS, ex, ey, 2.22, 0.02, 5.30, 0.48, "glass")
    # 居中亮子补一根竖梃，使顶格均匀分段
    K.box(G_FAC, ex, ey, 2.20, 0.06, 0.05, 0.52, "aluminium")
    # 门框外侧宽红砖垛 + 两侧红木竖对联牌 + 外侧窄玻璃亮窗（精确封接至 ±0.50 弧墙端头 y=cy±3.35）
    for s_side in (-1.0, 1.0):
        K.box(G_FAC, ex, ey + s_side * 2.95, 0.06, 0.22, 0.56, G_H - 0.06, "red_brick")
        K.box(G_PROP, ex + 0.12, ey + s_side * 2.95, 0.85, 0.03, 0.28, 1.75, "wood_dark")
        K.box(G_FAC, ex + 0.08, ey + s_side * 3.30, 0.06, 0.16, 0.30, 0.92, "white_tile")
        K.box(G_GLASS, ex + 0.08, ey + s_side * 3.30, 0.98, 0.03, 0.30, 1.68, "glass")
        K.box(G_FAC, ex + 0.08, ey + s_side * 3.30, 2.66, 0.16, 0.30, G_H - 2.66, "red_brick")
    # 门框正上方平墙补红砖门楣（2.74..G_H），封死弧墙与内退平门间的三角形顶缝
    K.box(G_FAC, ex + 0.18, ey, 2.74, 0.45, 5.45, G_H - 2.74, "red_brick")
    # 左右各两扇对称闭合玻璃门（下段 0.84m 白金属踢脚板 + 上段透明玻璃 + 中缝竖拉手）
    for ya, yb in ((-2.25, -1.50), (-1.50, -0.75), (0.75, 1.50), (1.50, 2.25)):
        ym, ww = (ya + yb) / 2, (yb - ya) - 0.05
        K.box(G_FAC, ex, ey + ym, 0.07, 0.045, ww, 0.84, "metal_white")
        K.box(G_FAC, ex, ey + ym, 0.91, 0.055, ww, 0.055, "aluminium")
        K.box(G_FAC, ex, ey + ym, 2.10, 0.055, ww, 0.055, "aluminium")
        K.box(G_GLASS, ex, ey + ym, 0.96, 0.02, ww - 0.04, 1.14, "glass")
    # 对称门拉手（分别在左双门合缝 -1.50 和右双门合缝 +1.50）
    for hy_h in (-1.56, -1.44, 1.44, 1.56):
        K.tube(G_PROP, (ex + 0.045, ey + hy_h, 0.96), (ex + 0.045, ey + hy_h, 1.24), 0.012, "steel", 8)
    # 最左/最右两条窄侧窗（-2.65..-2.25 与 +2.25..+2.65）
    for ya, yb in ((-2.65, -2.25), (2.25, 2.65)):
        ym, ww = (ya + yb) / 2, (yb - ya) - 0.04
        K.box(G_FAC, ex, ey + ym, 0.07, 0.045, ww, 0.84, "red_brick")
        K.box(G_GLASS, ex, ey + ym, 0.91, 0.02, ww, 1.25, "glass")
    # 居中宽大通道（-0.75..+0.75），两扇门页 90° 笔直向内平开贴边
    for hy in (-0.72, 0.72):
        leaf_w = 0.74
        lx = ex - leaf_w / 2 - 0.04
        ly = ey + hy
        K.box(G_FAC, lx, ly, 0.07, leaf_w, 0.045, 0.84, "metal_white")
        K.box(G_FAC, lx, ly, 0.91, leaf_w, 0.055, 0.05, "aluminium")
        K.box(G_FAC, lx, ly, 2.10, leaf_w, 0.055, 0.05, "aluminium")
        K.box(G_FAC, ex - leaf_w - 0.04, ly, 0.07, 0.05, 0.055, 2.08, "aluminium")
        K.box(G_GLASS, lx, ly, 0.96, leaf_w - 0.05, 0.018, 1.14, "glass")
    # 门楣正中紧凑蓝色门牌
    K.box(G_PROP, ex + 0.42, ey, 2.78, 0.04, 0.84, 0.22, "sign_blue")
    # 左前大白柱外侧面深灰小铭牌
    K.box(
        G_PROP,
        cx_e + (R_COL_1F + 0.54) * cos(-radians(30)),
        cy + (R_COL_1F + 0.54) * sin(-radians(30)),
        1.48,
        0.03,
        0.34,
        0.42,
        "rail_dark",
        -radians(30),
    )

    # ==================== 圆弧入户大台子 + 齐平弧顶边界的左右宽大斜坡（柱脚无缝收口，右斜坡平滑衔接停车区） ====================
    Z_PLAZA = -0.28
    R_PORCH = R_OUT + 0.05  # 与上方 2F-5F 外挑圆弧楼板同心同半径（x_front = 78.0 + 8.05 = 86.05）
    X_RAMP_FRONT = cx_e + R_PORCH  # 86.05：斜坡主体前沿齐平圆弧最前端边界
    X_COL_TOE = 84.88  # 两根外撑前大柱外角前沿位置，斜坡柱脚齐平于此消除突兀三角竖坎
    a_porch = radians(29.8)  # 精确收口于 ±30° 前大柱内部，绝不往柱外探出多余边沿
    # 1) 圆弧入户大台子（同心于 TC_E，横向完整拉通两根前大柱之间，外缘与上方圆弧一致，高出东广场 0.34m）
    K.arc_solid(G_STR, cx_e, cy, 5.50, R_PORCH, Z_PLAZA, 0.04, -a_porch, a_porch, "concrete", 28)
    K.arc_solid(G_STR, cx_e, cy, 5.50, R_PORCH - 0.02, 0.04, 0.062, -a_porch, a_porch, "floor_tile", 28)
    K.arc_solid(
        G_FAC, cx_e, cy, R_PORCH - 0.02, R_PORCH + 0.02, Z_PLAZA, 0.03, -a_porch, a_porch, "red_brick", 28
    )
    K.arc_solid(
        G_STR, cx_e, cy, R_PORCH - 0.04, R_PORCH + 0.04, 0.025, 0.064, -a_porch, a_porch, "white_tile", 28
    )
    # 东半圆弧墙下方基座延伸至东广场 z=-0.28（绝不悬空）
    K.arc_solid(G_FAC, cx_e, cy, R_WALL_MID, R_WALL_OUT, Z_PLAZA, 0.0, -pi / 2, pi / 2, "red_brick", 28)

    # 2) 左侧宽大斜坡（y=0.0..3.95：贴左前柱处前沿平滑收至柱前角 X_COL_TOE=84.88 零凸坎，外侧齐平圆弧前端 X_RAMP_FRONT=86.05）
    nx_l, ny_l = 8, 8
    x_min_l, x_hi_l = 78.0, 81.2
    ya_l, yb_l, z_hi_l = 0.0, 3.95, 0.05

    def left_toe_x(yy):
        t = max(0.0, min(1.0, (yy - 2.10) / (yb_l - 2.10)))
        w = t * t * (3.0 - 2.0 * t)
        return X_RAMP_FRONT * (1.0 - w) + X_COL_TOE * w

    def ramp_l_pt(ix, iy):
        yy = ya_l + (yb_l - ya_l) * iy / ny_l
        x_toe = left_toe_x(yy)
        u = ix / nx_l
        xx = x_min_l + (x_toe - x_min_l) * u
        tx = max(0.0, min(1.0, (xx - x_hi_l) / max(0.1, x_toe - x_hi_l)))
        s = tx * tx * (3.0 - 2.0 * tx)
        zz = z_hi_l * (1.0 - s) + Z_PLAZA * s
        return (xx, yy, zz)

    for ix in range(nx_l):
        for iy in range(ny_l):
            K.face(
                G_STR,
                [ramp_l_pt(ix, iy), ramp_l_pt(ix + 1, iy), ramp_l_pt(ix + 1, iy + 1), ramp_l_pt(ix, iy + 1)],
                "concrete",
                smooth=True,
            )
    # 封闭左侧靠 12 栋墙边立面
    for ix in range(nx_l):
        p0, p1 = ramp_l_pt(ix, 0), ramp_l_pt(ix + 1, 0)
        if max(p0[2], p1[2]) > Z_PLAZA + 1e-4:
            K.face(G_STR, [(p0[0], ya_l, Z_PLAZA), (p1[0], ya_l, Z_PLAZA), p1, p0], "concrete")

    # 3) 右侧宽大平滑过渡斜坡（y=12.05..19.50：
    #    - 贴右前柱处前沿平滑收至柱前角 X_COL_TOE=84.88（零三角竖坎）；
    #    - 中段前沿齐平圆弧最前端 X_RAMP_FRONT=86.05；
    #    - 靠右相接停车区 y=19.50 处平滑抬升至停车区标高 plat_top=+0.28，并把高台肩部拉到 x=85.5 再顺滑落回广场，彻底消除生硬路缘缝隙）
    plat_top_r = 0.28
    nx_r, ny_r = 12, 14
    x_min_r = 78.0
    y_min_r, y_blend0, y_max_r = 12.05, 14.50, 19.50

    def right_hi_x(yy):
        t = max(0.0, min(1.0, (yy - 15.60) / (y_max_r - 15.60)))
        w = t * t * (3.0 - 2.0 * t)
        return 81.2 * (1.0 - w) + 85.4 * w

    def right_toe_x(yy):
        if yy < 13.80:
            t = max(0.0, min(1.0, (yy - y_min_r) / (13.80 - y_min_r)))
            w = t * t * (3.0 - 2.0 * t)
            return X_COL_TOE * (1.0 - w) + X_RAMP_FRONT * w
        elif yy <= 16.40:
            return X_RAMP_FRONT
        else:
            t = max(0.0, min(1.0, (yy - 16.40) / (y_max_r - 16.40)))
            w = t * t * (3.0 - 2.0 * t)
            return X_RAMP_FRONT * (1.0 - w) + 87.8 * w

    def ramp_r_pt(ix, iy):
        yy = y_min_r + (y_max_r - y_min_r) * iy / ny_r
        x_hi = right_hi_x(yy)
        x_toe = right_toe_x(yy)
        u = ix / nx_r
        xx = x_min_r + (x_toe - x_min_r) * u
        sy = max(0.0, min(1.0, (yy - y_blend0) / (y_max_r - y_blend0)))
        wy_s = sy * sy * (3.0 - 2.0 * sy)
        z_top = 0.05 * (1.0 - wy_s) + plat_top_r * wy_s
        tx = max(0.0, min(1.0, (xx - x_hi) / max(0.1, x_toe - x_hi)))
        sx_s = tx * tx * (3.0 - 2.0 * tx)
        zz = z_top * (1.0 - sx_s) + Z_PLAZA * sx_s
        return (xx, yy, zz)

    for ix in range(nx_r):
        for iy in range(ny_r):
            K.face(
                G_STR,
                [ramp_r_pt(ix, iy), ramp_r_pt(ix + 1, iy), ramp_r_pt(ix + 1, iy + 1), ramp_r_pt(ix, iy + 1)],
                "concrete",
                smooth=True,
            )
    # 封闭右侧接停车区边缘极小过渡三角（x=85.4..87.8）
    for ix in range(nx_r):
        p0, p1 = ramp_r_pt(ix, ny_r), ramp_r_pt(ix + 1, ny_r)
        if max(p0[2], p1[2]) > Z_PLAZA + 1e-4:
            K.face(G_STR, [(p1[0], y_max_r, Z_PLAZA), (p0[0], y_max_r, Z_PLAZA), p0, p1], "concrete")

    # 门厅顶棚井字主梁、横贯镀锌桥架与整齐日光灯管（随宿管墙前移至 x=74.8 紧凑排布）
    K.box(G_STR, 79.8, cy, G_H - 0.44, 10.2, 0.34, 0.44, "plaster")  # 正中纵梁
    for by_l in (3.20, 12.80):
        K.box(G_STR, 78.6, by_l, G_H - 0.44, 8.0, 0.34, 0.44, "plaster")  # 两侧纵梁对准宿管墙两圆柱
    for bx_b in (74.9, 78.6, 81.8):
        K.box(G_STR, bx_b, cy, G_H - 0.44, 0.36, 2 * R_LOBBY - 0.8, 0.44, "plaster")
    cable_tray_run(G_PROP, (76.25, cy - 9.2), (76.25, cy + 9.2), G_H - 0.68, G_H - 0.18, w=0.26)
    for lx, ly, la in (
        (80.2, cy - 2.3, pi / 2),
        (80.2, cy + 2.3, pi / 2),
        (76.8, cy - 2.3, pi / 2),
        (76.8, cy + 2.3, pi / 2),
        (83.0, cy - 2.3, pi / 2),
        (83.0, cy + 2.3, pi / 2),
    ):
        K.box(G_PROP, lx, ly, G_H - 0.22, 1.32, 0.124, 0.04, "metal_white", la)
        for shift in (-0.032, 0.032):
            K.tube(
                G_PROP,
                (lx - shift, ly - 0.605, G_H - 0.245),
                (lx - shift, ly + 0.605, G_H - 0.245),
                0.018,
                "emit_lobby",
                10,
            )

    # ---------------- 2F - 5F 劈开圆塔标准层（对照白天正/背面照片：2F 有红砖核心房间，3F-5F 中央开阔通透见天见树） ----------------
    def build_half_parapet(cx_, z, a0, a1, is_front_big=False, is_front_side=False):
        da = a1 - a0
        r0, r1 = R_OUT - 0.15, R_OUT - 0.01
        mat_body = "red_brick"
        if is_front_big:
            p1a, p1b = a0 + da * 0.12, a0 + da * 0.36
            p2a, p2b = a0 + da * 0.64, a0 + da * 0.88
            for sa, sb in ((p1a, p1b), (p2a, p2b)):
                K.arc_solid(G_FAC, cx_, cy, r0, r1, z, z + 0.13, sa, sb, "white_tile", 6)
                K.arc_solid(
                    G_FAC, cx_, cy, r0 + 0.01, r1 - 0.01, z + 0.13, z + PARA_H - 0.11, sa, sb, mat_body, 6
                )
                K.arc_solid(
                    G_FAC,
                    cx_,
                    cy,
                    r0 - 0.02,
                    r1 + 0.02,
                    z + PARA_H - 0.11,
                    z + PARA_H,
                    sa,
                    sb,
                    "white_tile",
                    6,
                )
            arc_railing(G_FAC, cx_, cy, R_OUT - 0.08, a0, p1a + 0.008, z, PARA_H, step=0.9, matname="steel")
            arc_railing(
                G_FAC, cx_, cy, R_OUT - 0.08, p1b - 0.008, p2a + 0.008, z, PARA_H, step=0.9, matname="steel"
            )
            arc_railing(G_FAC, cx_, cy, R_OUT - 0.08, p2b - 0.008, a1, z, PARA_H, step=0.9, matname="steel")
        else:
            pa, pb = a0 + da * 0.24, a0 + da * 0.76
            K.arc_solid(G_FAC, cx_, cy, r0, r1, z, z + 0.13, pa, pb, "white_tile", 8)
            K.arc_solid(
                G_FAC, cx_, cy, r0 + 0.01, r1 - 0.01, z + 0.13, z + PARA_H - 0.11, pa, pb, mat_body, 8
            )
            K.arc_solid(
                G_FAC, cx_, cy, r0 - 0.02, r1 + 0.02, z + PARA_H - 0.11, z + PARA_H, pa, pb, "white_tile", 8
            )
            arc_railing(G_FAC, cx_, cy, R_OUT - 0.08, a0, pa + 0.008, z, PARA_H, step=0.9, matname="steel")
            arc_railing(G_FAC, cx_, cy, R_OUT - 0.08, pb - 0.008, a1, z, PARA_H, step=0.9, matname="steel")

    for lv in range(1, 5):
        K.set_scope("圆塔", flabel(lv))
        z = Z[lv + 1]
        zt = z + F_H
        # 单片完整体育场形楼板与地砖（零重面、零闪烁）
        K.stadium_solid(G_STR, cx_w, cx_e, cy, R_OUT, z - 0.16, z, "concrete", bot_mat="ceiling", segs=24)
        K.stadium_solid(G_STR, cx_w, cx_e, cy, R_OUT - 0.18, z, z + 0.015, "floor_tile", segs=24)
        # 外缘白釉砖楼板边梁 + 淡灰绿水平腰线带
        for cx_, a_start, a_end in ((cx_e, -pi / 2, pi / 2), (cx_w, pi / 2, 3 * pi / 2)):
            K.arc_solid(
                G_STR, cx_, cy, R_OUT - 0.30, R_OUT, z - 0.48, z - 0.16, a_start, a_end, "plaster", 28
            )
            K.arc_solid(
                G_FAC,
                cx_,
                cy,
                R_OUT - 0.02,
                R_OUT + 0.02,
                z - 0.46,
                z - 0.16,
                a_start,
                a_end,
                "white_tile",
                28,
            )
            K.arc_solid(
                G_FAC,
                cx_,
                cy,
                R_OUT - 0.01,
                R_OUT + 0.03,
                z - 0.36,
                z - 0.26,
                a_start,
                a_end,
                "sage_tile",
                28,
            )
            for low, high in ((-0.5, -0.36), (-0.26, 0.002)):
                K.arc_solid(
                    G_FAC,
                    cx_,
                    cy,
                    R_OUT + 0.014,
                    R_OUT + 0.071,
                    z + low,
                    z + high,
                    a_start,
                    a_end,
                    "white_tile",
                    48,
                )

        if lv == 1:
            # 2F（lv=1, z=3.8）：红砖劈圆核心房间（正东双大窗 + 正西双大窗 + 侧面白色双开设备门与平开窗）
            # 2F 逐段留洞。弦上的铝框与弧墙端部交接，两条直墙分别留门窗。
            for center, base, angles, ww in (
                (cx_e, -pi / 2, (-62, -18, 18, 62), 1.75),
                (cx_w, pi / 2, (160, 200), 1.85),
            ):
                rad = R_CORE - 0.075
                half = math.asin(0.5 * ww / rad)

                def panel(a, b, h1, h2):
                    for group, ri, ro, mt in (
                        (G_INT, R_CORE - 0.15, R_CORE - 0.12, "plaster"),
                        (G_FAC, R_CORE - 0.12, R_CORE, "red_brick"),
                    ):
                        K.arc_solid(group, center, cy, ri, ro, z + h1, z + h2, a, b, mt, 12)

                last = base
                for angle in angles:
                    wa = radians(angle)
                    panel(last, wa - half, 0, F_H - 0.16)
                    panel(wa - half, wa + half, 0, 0.88)
                    panel(wa - half, wa + half, 2.43, F_H - 0.16)
                    window_unit(
                        G_GLASS,
                        center + rad * cos(half) * cos(wa),
                        cy + rad * cos(half) * sin(wa),
                        z + 0.88,
                        ww,
                        1.55,
                        wa - pi / 2,
                        glass_mat="glass_room",
                        depth=0.135,
                        grid=(3, 2),
                    )
                    last = wa + half
                panel(last, base + pi, 0, F_H - 0.16)
            for side, gaps in (
                (1, [(-1.2, 1.55, 0.90, 2.35), (1.2, 1.48, 0, 2.22)]),
                (-1, [(0, 1.8, 0.9, 2.38)]),
            ):
                last = cx_w

                def straight(xa, xb, low, high):
                    K.box(
                        G_FAC,
                        (xa + xb) / 2,
                        cy + side * (R_CORE - 0.075),
                        z + low,
                        xb - xa,
                        0.15,
                        high - low,
                        "red_brick",
                    )

                for dx, w, low, high in gaps:
                    a = cx_m + dx - w / 2
                    straight(last, a, 0, F_H - 0.16)
                    straight(a, a + w, 0, low)
                    straight(a, a + w, high, F_H - 0.16)
                    last = a + w
                straight(last, cx_e, 0, F_H - 0.16)
            # 侧面白色双开设备门+ 平开窗
            K.box(G_FAC, cx_m + 1.2, cy + R_CORE + 0.02, z, 1.48, 0.08, 2.22, "door_white")
            K.box(G_PROP, cx_m + 1.2, cy + R_CORE + 0.07, z + 1.35, 0.22, 0.01, 0.28, "sign_yellow")
            window_unit(
                G_GLASS,
                cx_m - 1.2,
                cy + R_CORE,
                z + 0.90,
                1.55,
                1.45,
                0.0,
                frame_mat="aluminium",
                glass_mat="glass_room",
                sill=True,
                depth=0.10,
                grid=(2, 2),
                open_deg=45.0,
            )
            window_unit(
                G_GLASS,
                cx_m,
                cy - R_CORE,
                z + 0.90,
                1.80,
                1.48,
                pi,
                frame_mat="aluminium",
                glass_mat="glass_room",
                sill=True,
                depth=0.10,
                grid=(3, 2),
            )
            for ca in (radians(42), radians(-42)):
                K.cyl(
                    G_STR,
                    cx_e + (R_CORE + 0.32) * cos(ca),
                    cy + (R_CORE + 0.32) * sin(ca),
                    z,
                    0.24,
                    F_H,
                    "white_mosaic",
                    segs=20,
                )
            for ca in (radians(138), radians(-138)):
                K.cyl(
                    G_STR,
                    cx_w + (R_CORE + 0.32) * cos(ca),
                    cy + (R_CORE + 0.32) * sin(ca),
                    z,
                    0.24,
                    F_H,
                    "white_mosaic",
                    segs=20,
                )
            for a in (radians(50), radians(-50)):
                ac_unit(
                    G_PROP,
                    cx_e + (R_CORE + 0.32) * cos(a),
                    cy + (R_CORE + 0.32) * sin(a),
                    z + 1.45,
                    a - pi / 2,
                )
        else:
            # 3F / 4F / 5F（lv=2,3,4）：开阔大平台 / 空中连廊（无中心实墙阻挡，正看能透见内院大树与天空）
            for bx_c in (cx_w, cx_m, cx_e):
                for by_c in (cy - 4.2, cy + 4.2):
                    K.cyl(G_STR, bx_c, by_c, z, 0.24, F_H, "white_mosaic", segs=20)
            if lv == 2:
                # 3F 晾衣大平台：5 排不锈钢晾衣架与衣物
                for rk, rx in enumerate((cx_w - 2.0, cx_w + 0.5, cx_m, cx_e - 0.5, cx_e + 2.0)):
                    for ry_p in (cy - 2.6, cy + 2.6):
                        K.tube(G_PROP, (rx, ry_p, z), (rx, ry_p, z + 1.75), 0.022, "steel", 8)
                    K.tube(G_PROP, (rx, cy - 2.6, z + 1.72), (rx, cy + 2.6, z + 1.72), 0.020, "steel", 8)
                    K.tube(G_PROP, (rx, cy - 2.6, z + 1.40), (rx, cy + 2.6, z + 1.40), 0.016, "steel", 8)
                    for ck in range(9):
                        cy_c = cy - 2.08 + ck * 0.52
                        idx = (ck + rk * 3) % 24
                        instance(
                            "衣物%02d" % idx,
                            lambda m: garment(m, idx),
                            (rx, cy_c, z + 1.72),
                            pi * 0.37 + 0.12 * sin(ck),
                        )

        # 外圈往外撑的径向白釉砖大柱与护墙栏杆（东半圆 ±30°/±72°，西半圆 126°/162°/198°/234°，与 1F 严丝合缝且远离交汇大圆柱）
        for a in EAST_COL_ANGS:
            K.box(
                G_STR,
                cx_e + R_COL_UP * cos(a),
                cy + R_COL_UP * sin(a),
                z - 0.16,
                0.90,
                0.54,
                F_H + 0.16,
                "white_tile",
                a,
            )
        for a in WEST_COL_ANGS:
            K.box(
                G_STR,
                cx_w + R_COL_UP * cos(a),
                cy + R_COL_UP * sin(a),
                z - 0.16,
                0.90,
                0.54,
                F_H + 0.16,
                "white_tile",
                a,
            )

        ea0, ea1, ea2, ea3 = EAST_COL_ANGS
        build_half_parapet(cx_e, z, ea1 + 0.036, ea2 - 0.036, is_front_big=True)
        build_half_parapet(cx_e, z, ea2 + 0.036, ea3 - 0.036, is_front_side=True)
        build_half_parapet(cx_e, z, ea0 + 0.036, ea1 - 0.036, is_front_side=True)
        arc_railing(G_FAC, cx_e, cy, R_OUT - 0.08, ea3 + 0.032, pi / 2, z, PARA_H, step=0.9, matname="steel")
        arc_railing(G_FAC, cx_e, cy, R_OUT - 0.08, -pi / 2, ea0 - 0.032, z, PARA_H, step=0.9, matname="steel")

        build_half_parapet(cx_w, z, wc1 + 0.036, wc2 - 0.036, is_front_big=True)
        build_half_parapet(cx_w, z, wc0 + 0.036, wc1 - 0.036, is_front_side=True)
        build_half_parapet(cx_w, z, wc2 + 0.036, wc3 - 0.036, is_front_side=True)
        # 西半圆北/南首段护栏精确起自交汇大圆柱 (71.0, 16.0)/(71.0, 0.0) 西侧，绝不向东露头
        arc_railing(
            G_FAC, cx_w, cy, R_OUT - 0.08, pi / 2 + 0.048, wc0 - 0.036, z, PARA_H, step=0.9, matname="steel"
        )
        arc_railing(
            G_FAC,
            cx_w,
            cy,
            R_OUT - 0.08,
            wc3 + 0.036,
            3 * pi / 2 - 0.048,
            z,
            PARA_H,
            step=0.9,
            matname="steel",
        )

        for lx, ly in ((cx_e + 6.8, cy), (cx_w - 6.8, cy), (cx_m, cy + 6.8), (cx_m, cy - 6.8)):
            ceiling_dome_light(G_PROP, lx, ly, zt - 0.16, "emit_cool")

    # ---------------- 屋顶（与 12/13 栋齐平 Z_ROOF=17.8，红砖环女儿墙 + 白砖/淡灰绿檐口） ----------------
    K.set_scope("圆塔", "屋面")
    K.stadium_solid(
        G_STR, cx_w, cx_e, cy, R_OUT, Z_ROOF - 0.18, Z_ROOF, "concrete", bot_mat="ceiling", segs=24
    )
    K.stadium_solid(G_STR, cx_w, cx_e, cy, R_OUT - 0.24, Z_ROOF, Z_ROOF + 0.02, "paving", segs=24)
    for cx_, a_start, a_end in ((cx_e, -pi / 2, pi / 2), (cx_w, pi / 2, 3 * pi / 2)):
        K.arc_solid(
            G_FAC,
            cx_,
            cy,
            R_OUT - 0.02,
            R_OUT + 0.02,
            Z_ROOF - 0.46,
            Z_ROOF - 0.16,
            a_start,
            a_end,
            "white_tile",
            28,
        )
        K.arc_solid(
            G_FAC,
            cx_,
            cy,
            R_OUT - 0.01,
            R_OUT + 0.03,
            Z_ROOF - 0.36,
            Z_ROOF - 0.26,
            a_start,
            a_end,
            "sage_tile",
            28,
        )
    K.stadium_ring(G_FAC, cx_w, cx_e, cy, R_OUT - 0.22, R_OUT, Z_ROOF, Z_ROOF + 1.05, "red_brick", segs=24)
    K.stadium_ring(
        G_FAC, cx_w, cx_e, cy, R_OUT - 0.26, R_OUT + 0.04, Z_ROOF + 1.05, Z_ROOF + 1.15, "white_tile", segs=24
    )


# ----------------------------------------------------------------------------
# 首层门厅陈设
# ----------------------------------------------------------------------------
def lobby_props():
    """首层门厅陈设（依现场照片示意）：
    - 正前方平直宿管白墙（x=74.8）：左窗前蓝立牌+壁挂黑电视+竖绿公示牌，中墩挂钟+电箱管线+红牌“非本栋人员不得入内”+小冰柜，右窗前绿边米白宿管值班台+蓝椅，右侧空白银框+双监控摄像头；
    - 左后方（入户后左手南东弧墙 TC_E -1.35..-0.50）：学生社区文化宣传栏 + 24 桶两层码放蓝色桶装水；
    - 右后方（入户后右手北东弧墙 TC_E +0.50..+1.35）：学生社区文化宣传栏（纯海报宣传栏，无水桶）。"""
    G = "05_陈设"
    K.set_scope("圆塔", "1F")
    cx_w, cy = TC_W
    cx_e, _ = TC_E
    R = 7.0 - 0.24
    wx = 74.80 + 0.10  # 平直宿管白墙前表面（同步前移至 x=74.80）

    def place_e(a, r=R):
        return cx_e + r * cos(a), cy + r * sin(a)

    # ==================== 1) 正前方宿管平墙（x=74.8, y=3.20..12.80 宽 9.6m） ====================
    # 左柱旁小彩页海报（蓝/黄红）与地面小蓝牌
    K.box(G, wx + 0.01, 3.60, 1.48, 0.015, 0.32, 0.52, "sign_blue")
    K.box(G, wx + 0.01, 3.96, 1.48, 0.015, 0.32, 0.52, "sign_yellow")
    K.box(G, wx + 0.015, 3.96, 1.48, 0.01, 0.24, 0.28, "sign_red")
    K.box(G, wx + 0.35, 3.55, 0.06, 0.20, 0.28, 0.38, "sign_blue")

    # 左窗前蓝色立式告示牌（y=5.42）
    K.box(G, wx + 1.05, 5.42, 0.06, 0.36, 0.44, 0.03, "rail_dark")
    for sy_p in (-0.14, 0.14):
        K.box(G, wx + 1.05, 5.42 + sy_p, 0.09, 0.03, 0.03, 0.90, "rail_dark")
    K.box(G, wx + 1.05, 5.42, 0.94, 0.04, 0.56, 0.84, "sign_blue")
    K.box(G, wx + 1.08, 5.42, 1.06, 0.01, 0.46, 0.56, "drawer_blue")

    # 左窗右上：白色配电箱 + 壁挂黑电视 + 银灰小机箱
    K.box(G, wx + 0.10, 5.58, 2.52, 0.16, 0.36, 0.52, "plaster_old")
    K.box(G, wx + 0.08, 6.20, 2.58, 0.08, 0.92, 0.54, "tv_black")
    K.box(G, wx + 0.10, 6.88, 2.74, 0.14, 0.44, 0.32, "appliance")

    # 竖长白底绿边宿舍公示栏（左窗与中墩之间 y=6.62）
    K.box(G, wx + 0.02, 6.62, 0.72, 0.03, 0.32, 1.54, "sign_green")
    K.box(G, wx + 0.035, 6.62, 0.78, 0.015, 0.24, 1.42, "sign_white")

    # 中墩区域（y=7.0..8.1）：竖向金属线管 + 圆形挂钟 + 电表箱 + 红牌“非本栋人员不得入内” + 小饮料冰柜
    K.tube(G, (wx + 0.05, 7.90, 2.05), (wx + 0.05, 7.90, G_H - 0.55), 0.022, "galvanized", 8)
    K.tube(G, (wx + 0.05, 7.90, G_H - 0.55), (wx + 0.05, 7.35, G_H - 0.55), 0.022, "galvanized", 8)
    K.box(G, wx + 0.06, 7.98, 1.85, 0.11, 0.22, 0.32, "rail_dark")
    K.tube(G, (wx + 0.03, 7.72, 2.49), (wx + 0.087, 7.72, 2.49), 0.159, "ochre", 20)
    K.tube(G, (wx + 0.085, 7.72, 2.49), (wx + 0.092, 7.72, 2.49), 0.142, "sign_white", 20)
    for i in range(12):
        a = i * pi / 6
        K.box(G, wx + 0.096, 7.72 + 0.118 * sin(a), 2.486 + 0.118 * cos(a), 0.005, 0.01, 0.01, "black")
    for dy, dz in ((0.09, 0.05), (-0.05, 0.06)):
        K.tube(G, (wx + 0.10, 7.72, 2.49), (wx + 0.10, 7.72 + dy, 2.49 + dz), 0.006, "black", 5)
    K.box(G, wx + 0.34, 7.55, 0.06, 0.54, 0.56, 1.06, "metal_white")
    K.box(G, wx + 0.615, 7.55, 0.20, 0.02, 0.44, 0.80, "glass_dark")
    for rz in (0.32, 0.56, 0.80):
        K.box(G, wx + 0.59, 7.55, rz, 0.02, 0.38, 0.08, "sign_green" if rz < 0.5 else "sign_red")
    K.box(G, wx + 0.14, 7.55, 1.24, 0.04, 0.48, 0.42, "sign_red")

    # 右窗前米白绿边宿管值班台（y=9.08, 宽 1.72m × 深 0.60m × 高 0.92m）
    K.box(G, wx + 0.56, 9.08, 0.06, 0.58, 1.72, 0.88, "plaster_old")
    K.box(G, wx + 0.86, 9.08, 0.06, 0.025, 1.74, 0.15, "sign_green")
    K.box(G, wx + 0.86, 9.08, 0.80, 0.025, 1.74, 0.14, "sign_green")
    K.box(G, wx + 0.86, 9.08, 0.32, 0.015, 1.28, 0.36, "sign_white")
    K.box(G, wx + 0.56, 9.08, 0.94, 0.64, 1.76, 0.04, "wood")
    for j in range(3):
        K.box(G, wx + 0.46 + j * 0.13, 9.55, 0.985, 0.106, 0.15, 0.045, "poster_mix")
    for j in range(9):
        K.box(G, wx + 1.09, 5.42, 1.12 + j * 0.054, 0.009, 0.34 + 0.04 * sin(j), 0.013, "sign_blue")
    K.box(G, wx + 0.60, 10.30, 0.46, 0.40, 0.40, 0.04, "drawer_blue")
    K.box(G, wx + 0.40, 10.30, 0.46, 0.04, 0.40, 0.44, "drawer_blue")
    for dx_c in (-0.17, 0.17):
        for dy_c in (-0.17, 0.17):
            K.box(G, wx + 0.60 + dx_c, 10.30 + dy_c, 0.06, 0.025, 0.025, 0.40, "steel")

    # 右窗右侧空白银框公告牌（y=11.45）+ 右柱顶部白色监控摄像头（y=12.25）
    K.box(G, wx + 0.02, 11.45, 1.38, 0.03, 0.54, 0.78, "aluminium")
    K.box(G, wx + 0.035, 11.45, 1.42, 0.015, 0.46, 0.70, "sign_white")
    K.cyl(G, wx + 0.18, 12.25, 3.06, 0.09, 0.10, "sign_white", segs=14)
    K.box(G, wx + 0.24, 12.50, 3.04, 0.20, 0.10, 0.10, "sign_white")

    # ==================== 2) 左后方（南东弧墙 TC_E -1.35..-0.55）：海报宣传栏 + 桶装水 ====================
    for a, seed, ttl in ((-0.88, 0, "学生社区文化宣传栏"), (-1.26, 3, None)):
        x, y = place_e(a, R)
        poster_board(x, y, 0.95, a + pi, 1.55, 1.08, ttl, seed)
    # 24 桶蓝色桶装水整齐两层码放在左后方海报栏下方（并延伸到左前柱脚）
    for row, z_b, n_cnt in ((0, 0.06, 14), (1, 0.43, 10)):
        for k in range(n_cnt):
            ak = -1.48 + (k + row * 0.5) * 0.052
            rk = R - 0.18 - row * 0.10
            wx_w, wy_w = place_e(ak, rk)
            K.cyl(G, wx_w, wy_w, z_b, 0.135, 0.37, "blue_plastic", segs=14)
            K.cyl(G, wx_w, wy_w, z_b + 0.37, 0.05, 0.05, "sign_blue", segs=10)
    # 左前方靠通道口额外码放 3 桶水
    for bx_w, by_w in ((79.6, 2.35), (79.95, 2.35), (79.78, 2.68)):
        K.cyl(G, bx_w, by_w, 0.06, 0.135, 0.37, "blue_plastic", segs=14)
        K.cyl(G, bx_w, by_w, 0.43, 0.05, 0.05, "sign_blue", segs=10)

    # ==================== 3) 右后方（北东弧墙 TC_E +0.55..+1.35）：纯海报宣传栏（无水桶） ====================
    for a, seed, ttl in ((0.88, 2, "学生社区文化宣传栏"), (1.26, 5, None)):
        x, y = place_e(a, R)
        poster_board(x, y, 0.95, a + pi, 1.55, 1.08, ttl, seed)

    # 红色入门脚垫（紧贴东半圆正门内侧）
    K.box(G, cx_e + R - 0.55, cy, 0.062, 1.1, 2.4, 0.012, "sign_red")


def corridor_props(b):
    x0, _x1 = b["x0"], b["x1"]
    sgn = b["sgn"]
    G = "05_陈设"
    v = lambda vv: wy(b, vv)
    fa_in = 0.0 if sgn > 0 else pi
    fa_out = fa_in + pi
    for lv in range(0, 5):
        K.set_scope(b["name"] + "栋", flabel(lv))
        z = Z[lv + 1]
        bay_start = bay_start_for_level(lv)
        for i in range(bay_start, NBAY):
            bx = x0 + i * BAY
            if i in b["stairs"] or (lv == 0 and i >= 14):
                continue
            modeA = i in b["modeA"]
            if modeA:
                wy_ = v(2.0)
                fa = fa_in
                vc = 1.0
            else:
                wy_ = v(9.0)
                fa = fa_out
                vc = 10.0

            # 消火栓箱 + 红立管（每层 2 处）
            if i in (2, 10):
                fx = bx + 0.8
                fire_hydrant_box(G, fx, wy_, z + 0.9, fa + pi / 2, recessed=False)
                py = wy_ + (0.08 if modeA == (sgn > 0) else -0.08)
                K.tube(G, (fx + 0.30, py, z), (fx + 0.30, py, z + F_H), 0.042, "fire_pipe", 10)
            # 红色警铃 + 手动报警按钮
            if i in (7, 16):
                ax = bx + 0.32
                ay = wy_ + (0.06 if modeA == (sgn > 0) else -0.06)
                K.box(G, ax, ay, z + 1.35, 0.09, 0.04, 0.09, "sign_red")
                K.cyl(G, ax, ay, z + 2.35, 0.07, 0.05, "sign_red", segs=14)
            # 宣传栏（1、3 层）
            if lv in (1, 3) and i == (2 if modeA else 8):
                poster_board(bx + 0.91, wy_, z + 0.78, fa + pi / 2, 1.05, 0.88, None, lv + i)
            # 红色灭火器箱（靠墙地面）
            if i in (3, 11, 17):
                xc = bx + 3.4
                n = 1 if modeA == (sgn > 0) else -1
                K.box(G, xc, wy_ + n * 0.14, z + 0.016, 0.48, 0.24, 0.60, "red_plastic")
            # 桶装水（2、4 层走廊靠墙）
            if lv in (2, 4) and i in (5, 16):
                xc = bx + 1.5
                for row in range(2):
                    for k in range(5):
                        if row == 1 and k in (0, 4):
                            continue
                        yv = v(vc - 0.55 - row * 0.28 if modeA else vc + 0.55 + row * 0.28)
                        K.cyl(G, xc + (k - 2) * 0.30, yv, z, 0.135, 0.39, "blue_plastic", segs=14)
                        K.cyl(G, xc + (k - 2) * 0.30, yv, z + 0.39, 0.05, 0.06, "sign_blue", segs=10)
            # 靠墙倾斜晾放的白色折叠伞（贴地靠墙，不挡过道）
            if lv == 3 and i == 15 and b["name"] == "12":
                ux, uy = bx + 1.4, v(vc - 0.72 if modeA else vc + 0.72)
                K.tube(
                    G, (ux, uy, z + 0.02), (ux, uy + (0.28 if modeA else -0.28), z + 0.42), 0.015, "steel", 6
                )
                K.cyl(
                    G,
                    ux,
                    uy + (0.14 if modeA else -0.14),
                    z + 0.02,
                    0.32,
                    0.22,
                    "fabric_white",
                    segs=10,
                    r_top=0.04,
                )


def corridor_life(b):
    """走廊生活细节（对照实拍 40 / 20）：门旁墙钩挂晒外套/毛巾、墙脚塑料桶与叠放脸盆、斜靠拖把、三层折叠晾衣架。
    每开间按 (开间号, 楼层, 楼栋) 的确定性散列分布，避开消火栓/警铃/灭火器/桶装水点位，不挡 2.0m 宽通行带。"""
    x0 = b["x0"]
    tag = b["name"]
    sgn = b["sgn"]
    G = "05_陈设"
    v = lambda vv: wy(b, vv)
    fa_in = 0.0 if sgn > 0 else pi
    fa_in + pi
    towels = ("fabric_white", "fabric_rose", "fabric_grey", "fabric_white", "fabric_green")
    buckets = ("blue_plastic", "red_plastic", "blue_plastic", "fabric_white")
    for lv in range(0, 5):
        K.set_scope(tag + "栋", flabel(lv))
        z = Z[lv + 1]
        bay_start = bay_start_for_level(lv)
        for i in range(bay_start, NBAY):
            bx = x0 + i * BAY
            if i in b["stairs"] or (lv == 0 and i >= 14):
                continue
            modeA = i in b["modeA"]
            if modeA:
                wv, inw = 2.0, -1.0
            else:
                wv, inw = 9.0, 1.0

            def VV(d, wv=wv, inw=inw):
                return v(wv + inw * d)

            h = (i * 13 + lv * 7 + (5 if tag == "13" else 0)) % 14
            # ---- 墙钩 + 挂晒外套 / 毛巾 ----
            if h in (0, 3, 6, 9, 12) and i not in (2, 7, 10, 16):
                hx0, hx1 = bx + 0.20, bx + 0.92
                K.tube(G, (hx0, VV(0.028), z + 2.16), (hx1, VV(0.028), z + 2.16), 0.011, "steel", 8)
                for k in range(4):
                    hk = hx0 + 0.06 + k * 0.22
                    K.tube(G, (hk, VV(0.028), z + 2.16), (hk, VV(0.052), z + 2.135), 0.006, "steel", 6)
                idx = (i * 7 + lv) % 12
                instance(
                    "衣物%02d" % idx,
                    lambda m: garment(m, idx),
                    (bx + 0.5, VV(0.154), z + 2.16),
                    0,
                    (1.04, 0.91, 1.14),
                )
                K.tube(G, (bx + 0.5, VV(0.035), z + 2.16), (bx + 0.5, VV(0.155), z + 2.16), 0.012, "steel")
                if h in (3, 9):
                    tx_ = bx + 0.74
                    tm = towels[(i + 2 * lv) % len(towels)]
                    K.box(G, tx_, VV(0.045), z + 1.50, 0.28, 0.028, 0.66, tm)
                    K.box(G, tx_, VV(0.066), z + 1.80, 0.30, 0.022, 0.07, tm)
                    K.box(G, tx_, VV(0.072), z + 1.42, 0.035, 0.014, 0.56, tm)
            # ---- 墙脚塑料桶 / 叠放脸盆 ----
            if h in (1, 5, 8, 11) and i not in (2, 10):
                cx_b = bx + 0.62
                bm = buckets[(i + lv) % len(buckets)]
                r_b = 0.155
                K.cyl(G, cx_b, VV(0.21), z + 0.012, r_b * 0.82, 0.30, bm, segs=18, r_top=r_b)
                K.cyl(G, cx_b, VV(0.21), z + 0.312, r_b * 1.05, 0.035, bm, segs=18)
                K.tube(
                    G, (cx_b - r_b * 0.95, VV(0.21), z + 0.30), (cx_b, VV(0.21), z + 0.40), 0.008, "steel", 6
                )
                K.tube(
                    G, (cx_b, VV(0.21), z + 0.40), (cx_b + r_b * 0.95, VV(0.21), z + 0.30), 0.008, "steel", 6
                )
                if h in (5, 11):
                    K.cyl(G, bx + 0.94, VV(0.17), z + 0.012, 0.15, 0.085, "sign_white", segs=18, r_top=0.20)
                    K.cyl(G, bx + 0.94, VV(0.17), z + 0.100, 0.165, 0.06, "sign_white", segs=18, r_top=0.205)
            # ---- 拖把斜靠墙 ----
            if h in (2, 7, 13) and i not in (2, 10, 16):
                mx = bx + 1.62
                K.tube(G, (mx, VV(0.26), z + 0.02), (mx + 0.05, VV(0.05), z + 1.26), 0.013, "aluminium", 8)
                K.cyl(G, mx, VV(0.26), z + 0.012, 0.115, 0.14, "fabric_grey", segs=14, r_top=0.045)
                K.cyl(G, mx, VV(0.26), z + 0.15, 0.05, 0.05, "drawer_blue", segs=12)
            # ---- 三层折叠晾衣架 + 小件衣物 ----
            if h == 4 and i not in (2, 10, 16):
                rx = bx + 0.55
                for sgn_x in (0, 0.62):
                    K.tube(
                        G,
                        (rx + sgn_x, VV(0.30), z + 0.012),
                        (rx + sgn_x, VV(0.30), z + 1.18),
                        0.011,
                        "steel",
                        8,
                    )
                    K.tube(
                        G,
                        (rx + sgn_x, VV(0.30), z + 0.012),
                        (rx + sgn_x, VV(0.42), z + 1.18),
                        0.011,
                        "steel",
                        8,
                    )
                for hz in (0.42, 0.78, 1.14):
                    K.tube(G, (rx, VV(0.30), z + hz), (rx + 0.62, VV(0.30), z + hz), 0.010, "steel", 8)
                for ck, (cz_, cm) in enumerate(
                    (
                        (0.46, "fabric_white"),
                        (0.82, "fabric_rose"),
                        (0.86, "fabric_blue"),
                        (1.18, "fabric_white"),
                    )
                ):
                    cx_ = rx + 0.15 + (ck % 2) * 0.30
                    K.box(G, cx_, VV(0.30), z + cz_, 0.24, 0.03, 0.26, cm)


def ground_props():
    """室外广场陈设：绿色波纹钢板垃圾分类亭及右侧高台"""
    G = "05_陈设"
    K.set_scope("场地", "广场")

    # 绿色垃圾分类亭与右侧超大架高电动车停放台子（从东广场 z=-0.28 抬高 0.56m 至 z=+0.28，一直延伸到路边人行道 x=126.0）
    Z_PLAZA = -0.28
    sx, sy = 79.45, 24.4
    plat_top = 0.28
    plat_h = plat_top - Z_PLAZA  # 0.56m 明显高台，白釉砖立面路缘极清晰
    # 1) 右侧连续大停车区高台（x=78.2..126.0, y=19.5..35.0，高出东广场 0.56m 至 z=+0.28；西端 x=78.2..85.4 与右侧平滑斜坡完全齐平零落差）
    K.box("06_场地", 102.1, 27.25, Z_PLAZA, 47.8, 15.5, plat_h, "white_tile")
    K.box("06_场地", 102.1, 27.25, plat_top, 47.7, 15.4, 0.025, "plaza_tile")
    # 路缘压顶仅从斜坡完全落回广场之后（x=87.8..126.0）开始铺设，彻底消除斜坡上方悬挑暗缝
    K.box("06_场地", 106.9, 19.54, plat_top - 0.04, 38.2, 0.16, 0.06, "concrete")
    K.set_scope("场地", "广场设施")
    K.box(G, sx, sy, plat_top, 2.3, 4.8, 2.55, "green_shed")
    K.box(G, sx, sy, plat_top + 2.55, 2.6, 5.1, 0.16, "green_shed")
    K.box(G, sx, sy, plat_top + 2.71, 2.5, 2.9, 0.24, "green_shed")
    K.box(G, sx + 1.24, sy, plat_top + 2.50, 0.06, 4.8, 0.06, "emit_shed")
    K.box(G, sx + 1.25, sy, plat_top + 2.70, 0.04, 3.8, 0.34, "sign_green")
    K.box(G, sx + 1.17, sy - 1.72, plat_top + 0.02, 0.04, 0.82, 1.95, "aluminium")
    K.box(G, sx + 1.19, sy - 1.72, plat_top + 0.98, 0.02, 0.64, 0.80, "glass_dark")
    for k in range(4):
        yk = sy - 0.68 + k * 0.86
        K.box(G, sx + 1.17, yk, plat_top + 0.33, 0.03, 0.72, 1.45, "sign_green")
        K.box(G, sx + 1.19, yk, plat_top + 0.73, 0.02, 0.42, 0.42, "sign_white")


def build_site():
    """场地与红砖内院：
    - 东广场（z=0.0）：白红条纹方砖铺装 + 12 栋南侧下沉护栏；
    - 红砖内院（低一层 z=-3.6）：红砖人字铺装 + 浅黄格线 + 中央圆角红砖大花坛 + 刷白树干高大乔木 + 5 座半圆形白马赛克长凳 + 12 栋侧波浪花池；
    - 西端宽大白红条纹露天大台阶（z=-3.87 降至 -5.4）+ 两侧斜坡草地花坛"""
    G = "06_场地"
    ZB = Z[0]
    K.set_scope("场地", "广场")
    # 1) 东广场上层平台（标高 Z_PLAZA=-0.28，使大堂门廊自然抬高 0.34m 形成清晰台阶台子，两侧接大斜坡）
    Z_PLAZA = -0.28
    K.box(G, 102.0, 17.5, ZB - 0.30, 48.0, 35.0, (Z_PLAZA - ZB) + 0.25, "concrete")
    K.box(G, 102.0, 17.5, Z_PLAZA - 0.05, 48.0, 35.0, 0.045, "plaza_tile")
    for k in range(11):
        K.box(G, 80 + k * 4.2, 17.5, Z_PLAZA - 0.005, 0.40, 35, 0.003, "plaza_red")
    for k in range(9):
        K.box(G, 102, 1.7 + k * 3.8, Z_PLAZA - 0.005, 48, 0.40, 0.004, "plaza_red")
    for gy in (4.6, 11.4):
        K.box(G, 105.8, gy, Z_PLAZA - 0.005, 39.6, 0.3, 0.009, "court_band")
    for gy in (2.2, 13.6):
        for gx in (87, 93, 99, 105, 111):
            K.box(G, gx, gy, Z_PLAZA - 0.004, 0.36, 0.36, 0.011, "rubber")
            for j in range(8):
                K.box(G, gx - 0.15 + j * 0.043, gy, Z_PLAZA + 0.007, 0.014, 0.36, 0.008, "galvanized")
    # 东广场南缘（12 栋东端角外侧 y=0.0, x=98..112）下沉护栏（白色三横杆栏杆 + 混凝土矮缘，落在 Z_PLAZA）
    K.box(G, 105.0, 0.15, Z_PLAZA, 14.0, 0.30, 0.16, "concrete")
    railing(G, (98.0, 0.15), (112.0, 0.15), Z_PLAZA + 0.16, 0.98, post_step=2.8, matname="metal_white")

    # 2) 红砖内院，平台比底廊低约 27 cm
    K.set_scope("场地", "内院")
    ZB = Z[0] - 0.27
    K.box(G, 50, 8, ZB - 0.30, 52, 16, 0.30, "concrete")
    K.box(G, 46.5, 15.86, ZB, 45, 0.28, 0.27, "sage_tile")
    K.box(G, 46.5, 15.86, Z[0], 45, 0.28, 0.014, "floor_grey")
    K.box(G, 46.5, 15.56, ZB, 45, 0.32, 0.14, "floor_grey")
    # 人字铺装。两种朝向按格点余数交替，边界裁切贴合地坪。
    a = 0.10
    for i in range(240, 760):
        for j in range(160):
            mode = (i - j) % 4
            if mode not in (0, 3):
                continue
            x, y = i * a, j * a
            w, h = (0.2, 0.1) if mode == 0 else (0.1, 0.2)
            w, h = min(76 - x, w), min(16 - y, h)
            dx, dy = i * 0.2, j * 0.1
            uv = (
                [(dx, dy), (dx + w, dy), (dx + w, dy + h), (dx, dy + h)]
                if mode == 0
                else [(dx, dy), (dx, dy + w), (dx + h, dy + w), (dx + h, dy)]
            )
            # 顶面按每块砖给出独立 UV 和毫米级高差，边缘在后续网格处理中收口
            u = ((i * 271 + j * 11) % 37) * 0.2
            v = ((i * 23 + j * 73) % 31) * 0.1
            uv = [(u + du - dx, v + dv - dy) for du, dv in uv]
            K.face(
                G,
                [
                    (x, y, ZB + 0.002),
                    (x + w, y, ZB + 0.002),
                    (x + w, y + h, ZB + 0.002),
                    (x, y + h, ZB + 0.002),
                ],
                "court_brick",
                uv,
            )
    for gx in range(28, 70, 6):
        K.box(G, gx, 8, ZB + 0.003, 0.14, 15.8, 0.004, "court_band")
    for gy in (3.2, 12.8):
        K.box(G, 47, gy, ZB + 0.004, 46, 0.14, 0.004, "court_band")
    for mx, my in (
        (27, 12.6),
        (29, 11.4),
        (54, 12.65),
        (57.4, 11.6),
        (60, 12.9),
        (39, 3.7),
        (26.9, 2.5),
        (26.2, 4.1),
    ):
        K.cyl(G, mx, my, ZB + 0.009, 0.32, 0.014, "galvanized", segs=32)
        K.cyl(G, mx, my, ZB + 0.023, 0.292, 0.009, "fin", segs=32)
        for j in range(-4, 5):
            K.box(
                G,
                mx,
                my + j * 0.052,
                ZB + 0.032,
                2 * sqrt(0.265**2 - (j * 0.052) ** 2),
                0.011,
                0.004,
                "rail_dark",
            )
        if mx == 26.2:
            continue
        K.box(G, mx + 0.65, my, ZB + 0.009, 0.32, 0.48, 0.009, "rubber")
        for j in range(9):
            K.box(G, mx + 0.65, my - 0.22 + j * 0.055, ZB + 0.018, 0.30, 0.016, 0.01, "galvanized")

    def bed(x, y, L, W, r, mt):
        # 连续圆角压顶，种植面低于收边
        def outline(inset):
            return [
                (x + sx * (L / 2 - r) + (r - inset) * cos(a), y + sy * (W / 2 - r) + (r - inset) * sin(a))
                for k, (sx, sy) in enumerate(((1, 1), (-1, 1), (-1, -1), (1, -1)))
                for j in range(13)
                for a in [(k + j / 12) * pi / 2]
            ]

        out = outline(0)
        inn = outline(0.20)

        def p(ring, k, h):
            return (*ring[k], ZB + h)

        for j in range(len(out)):
            K.face(G, [p(out, j - 1, 0.004), p(out, j, 0.004), p(out, j, 0.36), p(out, j - 1, 0.36)], mt)
            K.face(G, [p(out, j - 1, 0.36), p(out, j, 0.36), p(inn, j, 0.36), p(inn, j - 1, 0.36)], mt)
            K.face(G, [p(inn, j, 0.21), p(inn, j - 1, 0.21), p(inn, j - 1, 0.36), p(inn, j, 0.36)], mt)
        K.face(G, [p(inn, j, 0.24) for j in range(len(inn))], "grass")

    bed(46, 8, 30, 5.2, 0.97, "red_brick")
    for bk in range(5):
        bx_b = 33.5 + bk * 6.15
        K.arc_solid(G, bx_b, 12.4, 0.855, 1.305, ZB, ZB + 0.415, 0, pi, "white_mosaic", 84)
        K.arc_solid(G, bx_b, 12.4, 0.83, 1.33, ZB + 0.415, ZB + 0.455, 0, pi, "white_mosaic", 84)
        K.arc_solid(G, bx_b, 12.4, 0.877, 1.287, ZB + 0.455, ZB + 0.459, 0, pi, "white_mosaic", 84)
    for i in range(3):
        bed(34 + 11 * i, 1.47, 10.28, 2.37, 1.03, "white_mosaic")
    # 庭院井盖压圈、铸铁螺钉、格栅和落叶
    for mx, my in (
        (27, 12.6),
        (29, 11.4),
        (54, 12.65),
        (57.4, 11.6),
        (60, 12.9),
        (39, 3.7),
        (26.9, 2.5),
        (26.2, 4.1),
    ):
        K.arc_solid(G, mx, my, 0.278, 0.299, ZB + 0.025, ZB + 0.036, 0, 2 * pi, "rail_dark", 56)
        for k in range(8):
            a = k * pi / 4
            K.cyl(G, mx + 0.288 * cos(a), my + 0.288 * sin(a), ZB + 0.036, 0.008, 0.003, "fan", 6)
        if mx != 26.2:
            for u in (-0.145, 0, 0.145):
                K.box(G, mx + 0.65 + u, my, ZB + 0.027, 0.01, 0.477, 0.005, "fin")
    rnd = random.Random(6365)
    for k in range(11800):
        xx = rnd.uniform(24, 63)
        yy = rnd.uniform(0.35, 15.2)
        if k % 3 == 0:
            yy = rnd.choice([5.35, 10.65, 12.53]) + rnd.gauss(0, 0.31)
        if (31 < xx < 61 and 5.4 < yy < 10.6) or (yy < 2.7 and xx > 29):
            continue
        aa = rnd.random() * 2 * pi
        ll = rnd.uniform(0.025, 0.113)
        p = Vector((xx, yy, ZB + 0.006))
        d = Vector((cos(aa), sin(aa), 0)) * ll
        w = Vector((-sin(aa), cos(aa), 0)) * ll * 0.177
        mid = p + d * 0.48
        ridge = mid + Vector((0, 0, rnd.uniform(0.002, 0.012)))
        mt = rnd.choice(["bark", "wood", "wood_dark", "crown", "terracotta"])
        for side in (-1, 1):
            K.face(G, [p, mid + w * side, ridge], mt)
            K.face(G, [ridge, mid + w * side, p + d], mt)

    K.set_scope("场地", "西端台阶")
    Z_WEST = -5.40
    west_steps(G, ZB, Z_WEST)
    K.box(G, -4, 14, Z_WEST - 0.30, 40, 52, 0.3, "plaza_tile")
    ZB = Z[0]

    K.box(G, 112, -5.5, ZB - 0.31, 28, 11, 0.31, "grass")
    # 374、394：13栋北侧为低处绿带及高位道路，两者以挡墙和钢栏分隔。
    K.box(G, 38.9, 30, ZB - 0.12, 78.1, 5.94, 0.22, "grass")
    K.box(G, 38.9, 32.94, ZB, 0.28 + 77.8, 0.30, 3.58, "concrete")
    K.box(G, 38.9, 36.1, ZB - 0.08, 78.1, 6, 3.54, "concrete")
    K.box(G, 38.9, 36.1, -0.14, 78.1, 6, 0.12, "asphalt")
    K.box(G, 38.9, 33.88, -0.02, 78.1, 1.58, 0.04, "plaza_red")
    for k in range(40):
        xx = k * 2
        K.cyl(G, xx, 33.17, 0.022, 0.042, 1.1, "steel", 8)
        K.cyl(G, xx, 33.17, 0.018, 0.082, 0.036, "steel", 10)
        if k < 39:
            for j in range(1, 12):
                K.cyl(G, xx + j / 6, 33.17, 0.17, 0.013, 0.79, "steel", 5)
    for h in (0.17, 0.96, 1.12):
        K.tube(G, (0, 33.17, h), (78, 33.17, h), 0.038 if h > 1 else 0.021, "steel", 10)
    K.box(G, 16, -5.5, Z_WEST - 0.23, 8, 11, 0.34, "grass")
    K.box(G, 22, -5.52, Z_WEST, 4, 11, 1.625, "sage_tile")
    K.box(G, 59, -6.5, Z_WEST - 0.3, 102, 9, 0.30, "asphalt")
    K.box(G, 10, -5.5, Z_WEST - 0.15, 3.3, 11, 0.165, "plaza_tile")
    K.box(G, 7, -8, Z_WEST - 0.8, 130, 120, 0.39, "grass")
    K.box(G, 45, -30, Z_WEST - 0.32, 150, 38, ZB - Z_WEST + 0.32, "asphalt")
    K.box(G, 14.25, -11.12, Z_WEST, 11.5, 0.23, ZB - Z_WEST, "sage_tile")
    K.box(G, 14.78, 2.41, Z_WEST, 2.18, 4.82, 0.095, "grass")
    K.box(G, 13.62, 2.41, Z_WEST, 0.15, 4.82, 0.19, "red_brick")
    K.box(G, 14.77, 4.79, Z_WEST, 2.38, 0.16, 0.19, "red_brick")
    K.box(G, 18, -0.08, Z_WEST, 4, 0.16, 0.20, "white_mosaic")
    K.box(G, 45.0, 46.0, ZB - 0.3, 150.0, 38.0, 0.3, "asphalt")
    for ya, yb in ((-11.0, -10.7), (27.0, 27.3)):
        for xa, xb in ((-20.0, 0.0), (98.0, 126.0)):
            K.box(G, (xa + xb) / 2, (ya + yb) / 2, ZB, xb - xa, 0.3, -ZB, "concrete")

    # 381、388：细叶、水平分层的主枝，林下保留视线。
    K.set_scope("场地", "绿化")

    def bough(m, seed):
        rg = random.Random(131 + seed)
        g = "枝叶"
        base = Vector((0, 0, 0))
        tip = Vector((1.9, 0.04, 0.34))

        def stick(a, b, r):
            m.tube(g, a, b, r, "bark", 4, caps=False)

        stick(base, tip, 0.018)
        for i in range(12):
            p = base.lerp(tip, 0.1 + 0.070 * i)
            side = 1 if i % 2 else -1
            q = p + Vector((rg.uniform(0.33, 0.7), side * rg.uniform(0.37, 0.75), rg.uniform(-0.06, 0.25)))
            stick(p, q, 0.008)
            for j in range(7):
                a = p.lerp(q, 0.18 + j * 0.126)
                b = a + Vector(
                    (rg.uniform(-0.18, 0.31), side * rg.uniform(0.11, 0.39), rg.uniform(-0.09, 0.18))
                )
                stick(a, b, 0.0036)
                for k in range(11):
                    pt = a.lerp(b, 0.16 + 0.084 * k)
                    u = rg.uniform(0, 2 * pi)
                    l = rg.uniform(0.058, 0.129)
                    d = Vector((cos(u), sin(u), rg.uniform(-0.85, 0.52))) * l
                    w = Vector((-sin(u), cos(u), rg.uniform(-0.88, 0.88))) * l * rg.uniform(0.13, 0.25)
                    mid = pt + d * 0.46
                    mt = rg.choice(("crown", "crown", "crown_lt", "crown_dk", "crown_mid"))
                    ridge = mid + Vector((0, 0, 0.061 * l))
                    end = pt + d - Vector((0, 0, l * 0.12))
                    for sign in (-1, 1):
                        m.face(g, [pt, mid + w * sign, ridge], mt)
                        m.face(g, [ridge, mid + w * sign, end], mt)

    def tree(x, y, z0, H, R, seed, levels=7):
        rg = random.Random(812 + seed)
        with K.at("场地", "绿化", "乔木%02d" % seed):
            b = 0.013 * H
            curve = Vector((rg.uniform(-0.8, 0.8), rg.uniform(-0.56, 0.56), 0))

            def spine(t):
                return Vector((x + 0.12 * sin(t * 7), y + 0.10 * sin(12 * t), z0 + t * H)) + curve * t

            white = min(1.22 / H, 0.13)
            K.tube(G, spine(0), spine(white), b * 1.1, "bark_white", 14)
            for j in range(7):
                a = j * 2 * pi / 7 + rg.uniform(-0.35, 0.35)
                K.tube_chain(
                    G,
                    [
                        spine(0.035),
                        Vector((x + 0.46 * cos(a), y + 0.46 * sin(a), z0 + 0.12)),
                        Vector((x + 0.96 * cos(a), y + 0.96 * sin(a), z0)),
                    ],
                    b * rg.uniform(0.28, 0.49),
                    "bark",
                    7,
                    r_end=0.022,
                )
            for k in range(16):
                t = white + (0.98 - white) * k / 16
                K.tube(G, spine(t), spine(t + (0.98 - white) / 16), b * (1.04 - t), "bark", 10)
            for j in range(levels):
                lo = 0.64 if seed == 31 else (0.39 if seed == 2 else 0.26)
                t = lo + (0.89 - lo) * j / (levels - 1)
                radius = R * (1 - 0.42 * (j / levels) ** 3) * rg.uniform(0.83, 1.04)
                for i in range(5):
                    angle = 2 * pi * i / 5 + j * 2.4 + rg.uniform(-0.38, 0.38)
                    f = Vector((cos(angle), sin(angle), 0))
                    start = spine(t + rg.uniform(-0.036, 0.036))
                    scale = radius * rg.uniform(0.75, 1.04)
                    mid = start + f * scale * 0.27 + Vector((0, 0, rg.uniform(0.18, 0.70)))
                    tip = mid + f * scale * 0.36 + Vector((0, 0, rg.uniform(-0.18, 0.36)))
                    K.tube_chain(G, [start, mid, tip], b * (0.38 - 0.18 * t), "bark", 7, r_end=0.019)
                    for u, yaw in ((0.15, -0.75), (0.54, 0.72), (0.92, 0.02)):
                        origin = mid.lerp(tip, u)
                        sz = scale * rg.uniform(0.172, 0.229)
                        idx = rg.randrange(6)
                        instance(
                            "细枝%02d" % idx,
                            lambda m: bough(m, idx),
                            origin,
                            angle + yaw,
                            (sz, sz, sz),
                            rg.uniform(-0.24, 0.21),
                        )

    def palm(x, y, z, h, seed):
        rg = random.Random(seed)
        K.cyl(G, x, y, z, 0.12, h, "bark", 10, r_top=0.075)
        for j in range(44):
            a = j * 2.4
            run = rg.uniform(0.46, 1.56)
            f = Vector((cos(a), sin(a), 0))
            w = Vector((-sin(a), cos(a), 0)) * 0.072
            p = Vector((x, y, z + h - rg.uniform(0, 0.34)))
            q = p + f * run * 0.53 + Vector((0, 0, 1.4 - run * 0.67))
            r = p + f * run + Vector((0, 0, 2.45 - 1.97 * run))
            mt = rg.choice(("foliage", "crown", "crown_mid", "foliage_dk"))
            # 弧垂剑叶两面折线和渐窄叶尖
            last = None
            for k in range(8):
                t = k / 7
                mid = p * (1 - t) ** 2 + 2 * (1 - t) * t * (2 * q - 0.5 * (p + r)) + r * t * t
                spread = w * (0.15 + 0.77 * sin(pi * t**0.65)) * (1 - 0.88 * t**6)
                row = [mid - spread, mid + Vector((0, 0, 0.018 * sin(t * pi))), mid + spread]
                if last:
                    for j in range(2):
                        K.face(G, [last[j], row[j], row[j + 1], last[j + 1]], mt, smooth=True)
                last = row

    ZB = Z[0] - 0.27

    def specimen(x, y, H, R, seed, tiers):
        rg = random.Random(3997 + seed)
        with K.at("场地", "绿化", "实拍乔木%02d" % seed):

            def stem(t):
                return Vector(
                    (
                        x + (0.63 if seed == 1 else 1.32) * t + 0.10 * sin(7 * t),
                        y - 0.32 * t + 0.09 * sin(13 * t),
                        -3.635 + H * t,
                    )
                )

            b = 0.302 if seed == 1 else 0.204

            def wood(path, radii, mt="bark", n=9):
                last = None
                for j, (p, r) in enumerate(zip(path, radii)):
                    f = (path[min(j + 1, len(path) - 1)] - path[max(0, j - 1)]).normalized()
                    if j == 0:
                        side = f.cross(Vector((0, 1, 0))).normalized()
                    up = f.cross(side).normalized()
                    side = up.cross(f).normalized()
                    ring = [
                        p
                        + (side * cos(a) + up * sin(a))
                        * r
                        * (1 + 0.061 * cos(a * 5 + j * 0.32) + 0.031 * sin(a * 3))
                        for a in [2 * pi * k / n for k in range(n)]
                    ]
                    if last:
                        for k in range(n):
                            K.face(G, [last[k - 1], last[k], ring[k], ring[k - 1]], mt, smooth=True)
                    last = ring

            wood(
                [stem(t) for t in [0, 0.009, 0.024, 0.058]],
                [b * 1.5, b * 1.28, b * 1.09, b],
                "bark_white",
                19,
            )
            wood(
                [stem(0.058 + 0.942 * j / 32) for j in range(33)],
                [b * (1 - 0.968 * (j / 32) ** 1.54) for j in range(33)],
                n=19,
            )
            for j in range(9):
                a = j * 2.4
                f = Vector((cos(a), sin(a), 0))
                wood(
                    [stem(0.041), stem(0.009) + 0.38 * f, stem(-0.002) + 0.98 * f],
                    [b * 0.53, b * 0.42, 0.014],
                    "bark_white",
                )
            for j, (t, scale) in enumerate(tiers):
                for k in range(rg.randrange(3, 6)):
                    a = 2.4 * j + 1.39 * k + rg.uniform(-0.27, 0.28)
                    d = Vector((cos(a), sin(a), 0))
                    s = Vector((-sin(a), cos(a), 0))
                    p = stem(t + rg.uniform(-0.017, 0.017))
                    run = R * scale * rg.uniform(0.75, 1.08)
                    path = [p] + [
                        p
                        + d * run * q
                        + s * rg.uniform(-0.27, 0.27)
                        + Vector((0, 0, 0.6 * sin(q * 3) + q * rg.uniform(0.34, 1.08)))
                        for q in (0.19, 0.35, 0.53, 0.76, 0.94)
                    ]
                    r = b * (1 - t * 0.77) * rg.uniform(0.37, 0.69)
                    wood(path, [r, r * 0.83, r * 0.62, r * 0.48, r * 0.23, 0.009])
                    for m in range(2, 6):
                        sign = (-1) ** (j + k + m)
                        start = path[m]
                        end = (
                            start
                            + (0.14 * d + sign * s * rg.uniform(0.14, 0.31)) * run
                            + Vector((0, 0, rg.uniform(-0.36, 0.56)))
                        )
                        q = (start + end) * 0.5 + Vector((0, 0, 0.16))
                        wood([start, q, end], [r * (0.59 - m * 0.08), 0.019, 0.006], n=6)
                        for o in range(3 if seed == 1 else 2):
                            origin = (start, q, end)[o] if seed == 1 else (q, end)[o]
                            idx = rg.randrange(6)
                            sz = rg.uniform(0.58, 0.93) * (1 if seed == 1 else 1.04)
                            branch = instance(
                                "细枝%02d" % idx,
                                lambda kit: bough(kit, idx),
                                origin,
                                a + sign * rg.uniform(0.12, 1.53),
                                (sz, sz * rg.uniform(0.76, 1.14), sz),
                                rg.uniform(-0.29, 0.26),
                            )
                            branch.rotation_euler.x = rg.uniform(-0.45, 0.45)
                    if seed == 1 and j >= 3 and k % 3 == 0:
                        for u in range(7):
                            p = path[2].lerp(path[3], rg.random() * 0.63)
                            l = rg.uniform(0.29, 1.79)
                            wood(
                                [p, p + Vector((0.03, 0.035, -l * 0.5)), p + Vector((0.019, 0.05, -l))],
                                [0.009, 0.005, 0.001],
                                n=4,
                            )

    specimen(
        33.05,
        6.94,
        20.1,
        5.84,
        1,
        [
            (0.216, 0.43),
            (0.275, 0.67),
            (0.321, 0.68),
            (0.375, 0.64),
            (0.437, 0.87),
            (0.478, 0.9),
            (0.56, 0.97),
            (0.68, 1),
            (0.762, 0.965),
            (0.852, 0.8),
            (0.92, 0.73),
            (0.968, 0.55),
        ],
    )
    specimen(
        49.26,
        8.1,
        20.95,
        5.45,
        2,
        [(0.587, 0.9), (0.665, 0.99), (0.717, 0.93), (0.83, 1), (0.88, 0.89), (0.964, 0.63)],
    )
    tree(37.52, 9.15, ZB + 0.23, 18.4, 3.4, 31, 6)

    tree(30.95, 1.64, ZB + 0.235, 13.8, 3.51, 74, 8)
    tree(78, -16.5, ZB, 16.7, 5.4, 75, 7)
    for n in range(5):
        tree(-1.2, 3.9 * n - 1.8, Z_WEST, 14 + cos(n) * 2, 4.63, 81 + n, 6)

    tree(58.8, 8.0, ZB + 0.23, 16.2, 3.55, 3, 6)
    for j in range(23):
        palm(
            37.6 + j * 0.66,
            8.0 + sin(j * 4) * 1.74,
            ZB + 0.26,
            1.0 + 3.7 * (0.5 + 0.5 * cos(j * 2.52)),
            40 + j,
        )
    for n in range(7):
        shrub_ball(
            G, 14.29 + 0.39 * sin(3 * n), 0.41 + 0.60 * n, Z_WEST + 0.098, 0.33 + 0.12 * cos(n), 131 + n
        )
    for n in range(4):
        tree(9.65 + 2.9 * n, -13.9 + 0.9 * cos(n), Z[0], 12 + 1.8 * sin(n), 3.0, n + 191, 5)
    for n in range(8):
        palm(14.3 + 1.5 * cos(n * 1.8), -1.15 - n * 1.25, Z_WEST + 0.11, 4.6 + 1.87 * sin(n * 2.4), 220 + n)
    for n in range(6):
        palm(15.29 - 0.22 * n, 1.19 + n * 0.62, Z_WEST + 0.095, 0.9 + 0.82 * abs(cos(n * 5)), 260 + n)
    for n in range(4):
        palm(59.72 + n * 0.26, 7.01 + 0.62 * n, ZB + 0.24, 1.12 + 0.53 * sin(n), 300 + n)
    ZB = Z[0]
    for j in range(9):
        tree(-6 + j * 9.6, 40.5 + 1.25 * sin(j * 3.7), ZB, 18.5 + 3 * cos(j * 6.9), 6.3, 10 + j, 6)
    for n, (x, y, z, h, r) in enumerate(
        (
            (104.4, -4.04, ZB, 20, 7.0),
            (104, 24.82, 0.30, 16, 6.7),
            (93, 26, 0.30, 16, 5.4),
            (114, 32, 0.30, 13, 6),
            (9, 14, Z_WEST, 15, 5),
            (10, 1, Z_WEST, 18, 6),
            (52, -18, ZB, 15, 6),
            (32, -20, ZB, 17, 6),
            (75, -21, ZB, 13, 5),
            (5, -10, Z_WEST, 16, 6),
        )
    ):
        tree(x, y, z, h, r, 31 + n, 6)
    for j in range(14):
        shrub_ball(G, 3.2 + 5.1 * j, 29.5, ZB + 0.12, 0.51, 914 + j)
    for j in range(15):
        palm(30.4 + 11 * (j // 5) + (j % 5) * 1.72, 1.17, ZB - 0.03, 0.08 + 0.11 * abs(sin(j)), 100 + j)
    for n in range(6):
        tree(-8.5, 2 + n * 7, Z_WEST, 14 + 3 * cos(n), 5, 61 + n, 5)

    def cover(m):
        rg = random.Random(44)
        for k in range(680):
            x = rg.uniform(-0.51, 0.51)
            y = rg.uniform(-0.51, 0.51)
            a = rg.random() * 2 * pi
            h = rg.uniform(0.035, 0.15)
            L = rg.uniform(0.05, 0.105)
            p = Vector((x, y, 0))
            mid = p + Vector((L * cos(a), L * sin(a), h))
            u = Vector((-0.026 * sin(a), 0.026 * cos(a), 0))
            m.face(
                "地被",
                [p, mid - u, mid * 1.4 - p * 0.4 - Vector((0, 0, 0.03)), mid + u],
                rg.choice(("crown", "crown_dk", "crown_lt", "crown_mid")),
            )

    with K.at("场地", "绿化", "地被"):
        for n in range(8):
            for h in (0.65, 1.54):
                x = 16.5 + n
                instance("地被", cover, (x, h, west_grade(x) - 0.03), 0, (1.01, 0.90, 1.45))
        for n in range(8):
            for j in range(10):
                instance("地被", cover, (12.5 + n, -0.56 - j * 1.06, Z_WEST + 0.10), 0, (1.0, 1.06, 0.69))
        for n in range(29):
            for y in (6.5, 7.5, 8.5, 9.5):
                instance("地被", cover, (32 + n, y, ZB - 0.03), n * pi / 2)
        for i in range(3):
            for j in range(9):
                for y in (0.95, 1.9):
                    instance("地被", cover, (30.0 + 11 * i + j, y, ZB - 0.03), 0, (1.0, 0.89, 0.74))
        for n in range(73):
            for y in (28.2, 29.75, 31.3):
                instance("地被", cover, (0.95 + n * 1.04, y, ZB + 0.10), pi * (n % 2), (1.05, 1.55, 1))
    # 落叶与少量碎叶色斑
    rngc = random.Random(49)
    for k in range(2500):
        x = rngc.uniform(24, 61)
        y = rngc.uniform(0.5, 15.5)
        z = ZB - 0.258
        a = rngc.uniform(0, 2 * pi)
        p = Vector((x, y, z))
        l = Vector((cos(a), sin(a), 0.015)) * rngc.uniform(0.042, 0.10)
        w = Vector((-sin(a), cos(a), 0.22)) * 0.026
        K.face(G, [p - l, p - w, p + l, p + w], rngc.choice(("ochre", "crown", "bark", "terracotta")))
    # 远景校园配景楼群（加白釉水平腰线与暗窗格，白天更自然）
    K.set_scope("场地", "远景配景")
    for bx_bg, by_bg, bw_bg, bd_bg, bh_bg in (
        (-23.0, 46.0, 42.0, 12.0, 19.0),
        (45.0, 60.0, 48.0, 12.0, 19.0),
        (138.0, 38.0, 24.0, 14.0, 20.0),
        (58.0, -72.0, 64.0, 12.0, 18.0),
    ):
        K.box(G, bx_bg, by_bg, ZB, bw_bg, bd_bg, bh_bg, "red_brick")
        for fl in range(1, 6):
            K.box(G, bx_bg, by_bg, ZB + fl * 3.4, bw_bg + 0.16, bd_bg + 0.16, 0.36, "white_tile")
            for wk in range(int(bw_bg // 3.6)):
                xx = bx_bg - bw_bg / 2 + 2.1 + wk * 3.6
                for side in (-1, 1):
                    yy = by_bg + side * (bd_bg / 2 + 0.04)
                    K.box(G, xx, yy, ZB + fl * 3.4 - 2.34, 1.84, 0.09, 1.52, "metal_white")
                    for d in (-0.42, 0.42):
                        K.box(
                            G,
                            xx + d,
                            yy + side * 0.055,
                            ZB + fl * 3.4 - 2.26,
                            0.79,
                            0.04,
                            1.32,
                            "glass_dark" if (wk + fl) % 3 else "emit_bg_win",
                        )

    # 内院路灯（置于 ZB）与东广场双球复古路灯（垃圾亭前 右下）
    K.set_scope("场地", "道路设施")

    K.cyl(G, 85.8, 20.8, 0.28, 0.075, 4.2, "aluminium", segs=10)
    for y, z_l in ((20.3, 4.38), (21.3, 3.78)):
        K.tube(G, (85.8, 20.8, z_l - 0.40), (85.8, y, z_l - 0.23), 0.031, "aluminium")
        K.cyl(G, 85.8, y, z_l - 0.25, 0.094, 0.074, "rail_dark", 12)
        K.sphere(G, 85.8, y, z_l, 0.215, "sign_yellow", u=20, v=12)

    # 南侧道路标线与蓝色花箱
    for k in range(8):
        K.box(G, 24.0 + k * 10.0, -21.0, ZB + 0.01, 4.0, 0.22, 0.02, "sign_yellow")
    for k in range(6):
        px = 30.0 + k * 8.0
        K.box(G, px, -26.0, ZB, 2.2, 0.75, 0.75, "planter_blue")
        K.cyl(G, px, -26.0, ZB + 0.75, 0.65, 0.95, "foliage", segs=10, r_top=0.45)


# ----------------------------------------------------------------------------
# 构建

# 新增近景构件，按两处底廊分组
for key, color, rough in [
    ("b1_enamel", "BD9D75", 0.58),
    ("b1_gray", "8B8981", 0.48),
    ("b1_jar", "432826", 0.18),
    ("b1_pink", "E6919E", 0.33),
    ("b1_hose", "315C46", 0.63),
    ("b1_crate", "EFAD13", 0.38),
    ("b1_box", "2850A7", 0.33),
    ("b1_maroon", "9D2C3C", 0.43),
    ("b1_moss", "514E37", 0.85),
    ("b1_clay", "77604D", 0.82),
]:
    MAT_SPEC[key] = dict(kind="plain", c=color, rough=rough, dirt=True, bump=0.16)
MAT_SPEC["b1_ceramic"] = dict(MAT_SPEC["white_mosaic"], c1="DBD3C8", c2="C9BFB1", bw=0.4, rh=0.4, rough=0.42)


def crate(g, x, y, z, h):
    m = "b1_crate"
    K.box(g, x, y, z, 0.50, 0.355, 0.028, m)
    for i in range(7):
        t = z + 0.027 + i * (h - 0.04) / 6
        for s in (-1, 1):
            K.box(g, x, y + 0.174 * s, t, 0.51, 0.019, 0.012 if i < 6 else 0.023, m)
            K.box(g, x + 0.244 * s, y, t, 0.019, 0.345, 0.012 if i < 6 else 0.023, m)
    for s in (-1, 1):
        for j in range(13):
            K.box(g, x - 0.24 + 0.04 * j, y + s * 0.17, z, 0.014, 0.019, h, m)
        for j in range(7):
            K.box(g, x + s * 0.244, y - 0.132 + j * 0.044, z, 0.018, 0.015, h, m)


def pot(g, x, y, z, r, h, seed, mt, leaves=True):
    rng = random.Random(800 + seed)
    K.cyl(g, x, y, z, r * 0.73, h * 0.91, mt, 24, r_top=r * 0.97)
    K.arc_solid(g, x, y, r * 0.84, r, z + h * 0.89, z + h, 0, 2 * pi, mt, 24)
    K.cyl(g, x, y, z + h * 0.9, r * 0.84, h * 0.04, "bark", 20)
    for i in range(1, 5):
        K.cyl(g, x, y, z + h * 0.18 * i, r * (0.793 + i * 0.045), 0.008, mt, 24)
    if not leaves:
        return
    origin = Vector((x, y, z + h * 0.95))
    for j in range(6):
        a = j * 2.4 + seed
        tip = origin + Vector((cos(a) * 0.74, sin(a) * 0.74, rng.uniform(1.35, 3.6))) * r
        K.tube(g, origin, tip, 0.006, "bark", 5)
        for q in range(3):
            p = tip.lerp(origin, 0.26 * q)
            for k in range(6):
                b = k * pi / 3 + a + q
                length = r * rng.uniform(0.51, 1.04)
                D = Vector((cos(b), sin(b), rng.uniform(-0.22, 0.77))) * length
                side = Vector((-sin(b), cos(b), 0)) * length * 0.20
                mid = p + D * 0.61 + Vector((0, 0, 0.23 * length))
                color = rng.choice(("crown_mid", "crown_lt", "crown_dk", "crown"))
                for s in (-1, 1):
                    K.face(g, [p, mid + side * s, p + D, mid + Vector((0, 0, 0.04 * length))], color)


def rack(g, x, y, z, L, h, ang, seed, n):
    rng = random.Random(1200 + seed)

    def pt(u, v, d):
        return (x + cos(ang) * u - sin(ang) * v, y + sin(ang) * u + cos(ang) * v, z + d)

    def rod(a, b, r=0.012, m="steel"):
        K.tube(g, pt(*a), pt(*b), r, m, 10)

    for u in (-L * 0.5, L * 0.5):
        rod((u, -0.31, 0.025), (u, 0.31, 0.025), 0.016)
        rod((u, 0, 0.03), (u, 0, h), 0.016)
        for v in (-0.27, 0.27):
            rod((u, v, 0.0), (u, v, 0.035), 0.021, "rubber")
            rod((u, v, 0.035), (u, 0, 0.32), 0.007)
        K.sphere(g, *pt(u, 0, h), 0.022, "galvanized")
    rod((-L * 0.5, 0, h), (L * 0.5, 0, h), 0.016)
    for j in range(n):
        idx = rng.choice([0, 1, 5, 7, 9, 11, 12, 13, 15, 18, 20, 22, 23])
        u = (L - 0.26) * ((j + rng.uniform(0.25, 0.75)) / n - 0.5)
        sc = rng.uniform(0.77, 1.1) if j != 1 else 0.56
        instance(
            "衣物%02d" % idx,
            lambda m: garment(m, idx),
            pt(u, 0, h),
            ang + 1.57 + rng.uniform(-0.60, 0.52),
            (sc, 1, sc * rng.uniform(0.8, 1.29)),
        )


def drying_arc():
    with K.at("圆塔", "B1", "架空晾晒区"):
        g = "05_陈设"
        z = Z[0] + 0.02
        K.arc_solid(g, 71, 8, 7.837, 8.01, z - 0.20, z, 1.63, 4.65, "b1_ceramic", 120)
        K.arc_solid(g, 71, 8, 7.97, 8.32, z - 0.29, z - 0.145, 1.87, 4.41, "b1_ceramic", 116)
        for y in (10.14, 6.06):
            K.cyl(g, 64.91, y, z, 0.30, 3.4, "plaster_old", 36)
            K.cyl(g, 64.91, y, z, 0.312, 0.14, "b1_ceramic", 36)
        for x in (63.65, 63.80):
            K.cyl(g, x, 10.75, z, 0.054, 3.38, "galvanized", 14)
            for d in (0.45, 2.5):
                K.cyl(g, x, 10.75, z + d, 0.062, 0.06, "galvanized", 14)
        K.box(g, 63.72, 10.75, z + 2.10, 0.33, 0.19, 0.42, "b1_gray")
        for j, (x, y, L, h, a, n) in enumerate(
            (
                (64.12, 8.49, 1.87, 1.39, 1.38, 10),
                (65.98, 8.32, 2.07, 1.83, 1.68, 12),
                (65.58, 11.37, 1.88, 1.73, 0.81, 9),
                (65.64, 4.99, 1.96, 1.57, 2.41, 10),
                (67.36, 7.5, 2.5, 1.84, 0.53, 11),
            )
        ):
            rack(g, x, y, z, L, h, a, 70 + j, n)
        K.tube(g, (63.74, 10.3, z + 2.14), (66.2, 5.9, z + 2.14), 0.025, "b1_enamel", 12)
        K.tube(g, (66.2, 5.9, z + 2.14), (66.2, 5.9, -0.16), 0.009, "steel")
        for i in range(5):
            idx = [10, 3, 11, 6, 9][i]
            instance(
                "衣物%02d" % idx,
                lambda m: garment(m, idx),
                (64.41 + i * 0.145, 9.10 - i * 0.26, z + 2.14),
                0.46 + 0.34 * sin(i),
            )
        x, y = 63.37, 9.93
        K.box(g, x, y, z, 0.60, 0.46, 0.37, "b1_box")
        K.box(g, x, y, z + 0.36, 0.625, 0.473, 0.04, "metal_white")
        K.box(g, x + 0.28, y, z + 0.40, 0.055, 0.45, 0.52, "b1_box")
        for v in (-0.079, 0.079):
            K.box(g, x - 0.322, y + v, z + 0.145, 0.028, 0.02, 0.098, "metal_white")
        for d in (0.14, 0.24):
            K.box(g, x - 0.322, y, z + d, 0.028, 0.18, 0.02, "metal_white")
        crate(g, x - 0.03, y, z + 0.40, 0.31)
        for j in range(10):
            a = 3.14 - (j % 5) * 0.046
            rad = 7.78 if j < 5 else 8.16
            pot(
                g,
                71 + rad * cos(a),
                8 + rad * sin(a),
                z - (0.145 if j >= 5 else 0),
                0.152,
                0.217,
                j,
                "b1_clay",
                j not in (2, 7),
            )
        pot(g, 63.38, 11.22, z - 0.145, 0.19, 0.51, 33, "metal_white")
        pot(g, 63.01, 10.76, z - 0.287, 0.24, 0.44, 4, "b1_jar", False)


def service_front():
    with K.at("12栋", "B1", "内院底廊"):
        g = "05_陈设"
        wall = "02_立面"
        z = Z[0] + 0.015

        def B(x, y, h, w, d, t, m):
            K.box(g, x, y, z + h, w, d, t, m)

        def P(x, y, h):
            return (x, y, z + h)

        def soft_path(pts):
            points = [Vector(P(*p)) for p in pts]
            if len(points) < 3 or len(points) > 16:
                return points
            for _ in range(3):
                points = (
                    [points[0]]
                    + [a.lerp(b, t) for a, b in zip(points, points[1:]) for t in (0.18, 0.82)]
                    + [points[-1]]
                )
            return points

        def pipe(pts, r, m):
            K.tube_chain(g, soft_path(pts), r, m, 12, joints=True)

        # 两扇实拍开口及零散推定的深处门洞，避让楼梯
        sections = [(20, 20 + 6 * BAY), (20 + 7 * BAY, 20 + 13 * BAY), (20 + 14 * BAY, 98)]
        doors = [
            (23.94, 1.44),
            (28.95, 1.39),
            (36.4, 1.36),
            (41.7, 1.52),
            (53.2, 1.4),
            (61.5, 1.46),
            (70.5, 1.42),
            (84.6, 1.36),
            (93, 1.52),
        ]
        for start, end in sections:
            cur = start
            for x, w in doors + [(end, 0)]:
                if not start < x <= end:
                    continue
                r = x - w / 2
                K.box(wall, (cur + r) / 2, -2.11, Z[0], r - cur, 0.22, 3.42, "red_brick")
                cur = x + w / 2
                if not w:
                    continue
                K.box(wall, x, -2.11, z + 2.32, w, 0.22, 1.085, "red_brick")
                for s in (-1, 1):
                    B(x + s * (w / 2 - 0.026), -2.012, 0, 0.052, 0.126, 2.32, "b1_gray")
                for t in (0.01, 2.265):
                    B(x, -2.009, t, w, 0.134, 0.055, "b1_gray")
                B(x, -2.135, 0.054, w - 0.1, 0.032, 2.22, "rubber")
                if x == 28.95:
                    B(x - 0.45, -2.036, 0.065, 0.39, 0.07, 2.2, "b1_gray")
                    B(x + 0.194, -2.036, 1.12, 0.889, 0.07, 1.14, "b1_gray")
                    for i in range(16):
                        B(x - 0.24 + i * 0.058, -2.005, 0.066, 0.016, 0.044, 1.07, "galvanized")
                    for i in range(15):
                        B(x + 0.194, -2, 0.1 + i * 0.073, 0.89, 0.02, 0.011, "b1_gray")
                    B(x - 0.37, -1.983, 0.94, 0.15, 0.04, 0.032, "fin")
                else:
                    for s in (-1, 1):
                        B(
                            x + s * (w / 4 - 0.021),
                            -2.04,
                            0.066,
                            w / 2 - 0.061,
                            0.072,
                            2.193,
                            "b1_enamel" if x == 23.94 else "b1_gray",
                        )
                        for h in (0.35, 1.98):
                            B(x + s * (w / 2 - 0.06), -1.994, h, 0.045, 0.037, 0.1, "fin")
                    B(x, -1.99, 1.10, 0.34, 0.045, 0.029, "fin")
                    for i in range(4):
                        K.tube(
                            g,
                            P(x + 0.064, -2.01, 0.84 + 0.064 * i),
                            P(x + 0.064, -1.98, 0.84 + 0.064 * i),
                            0.017,
                            "fin",
                            12,
                        )
        for x in (20.32, 26.41, 33.17, 39.98, 49.1, 56.65, 64.83, 72.41):
            B(x, -1.985, 0, 0.65, 0.17, 3.402, "white_tile")
            pipe([(x, -1.809, 0), (x, -1.809, 3.39)], 0.060, "pvc_white" if x > 21 else "galvanized")
            for d in (0.025, 0.98, 1.18, 2.32, 3.16):
                K.cyl(g, *P(x, -1.809, d), 0.072, 0.059, "pvc_white" if d > 0.05 else "galvanized", 16)
            K.tube(g, P(x, -1.81, 1.12), P(x, -1.72, 1.12), 0.044, "pvc_white", 16)
            K.tube(g, P(x, -1.72, 1.12), P(x, -1.704, 1.12), 0.053, "b1_gray", 8)
        B(22.08, -1.915, 0, 1.83, 0.2, 2.10, "b1_gray")
        for x in (23.15, 24.72):
            B(x, -1.977, 1.11, 0.117, 0.018, 0.86, "b1_maroon")
        # 立管阀轮及软管
        fire_hydrant_box(g, 20.82, -1.95, 0.21 + z, pi / 2)
        for j in range(3):
            for i in range(2):
                B(20.65 + 0.31 * i, -1.803, 0.317 + j * 0.083, 0.197, 0.008, 0.05, "fabric_blue")
        for x in (20.67, 20.98):
            B(x, -1.813, 0.25, 0.11, 0.019, 0.012, "fin")
        pipe([(20.32, -1.81, 0.57), (20.32, -1.53, 0.57)], 0.047, "fin")
        arc = [(20.32 + 0.12 * cos(a * pi / 16), -1.51, 0.57 + 0.12 * sin(a * pi / 16)) for a in range(33)]
        pipe(arc, 0.012, "fin")
        for j in range(0, 32, 8):
            pipe([(20.32, -1.51, 0.57), arc[j]], 0.01, "fin")
        pipe(
            [
                (20.39, -1.72, 0.6),
                (20.52, -1.56, 0.1),
                (20.78, -1.46, 0.014),
                (21.3, -1.16, 0.014),
                (21.49, -0.78, 0.014),
                (21.39, -0.37, 0.014),
                (21.09, -0.03, 0.014),
            ],
            0.012,
            "b1_box",
        )
        B(25.66, -1.76, 0.014, 0.61, 0.37, 0.51, "b1_maroon")
        B(25.66, -1.755, 0.52, 0.642, 0.39, 0.042, "b1_maroon")
        pipe([(25.03, -1.55, 0.064), (24.87, -1.93, 1.39)], 0.014, "b1_enamel")
        for j in range(9):
            a = 2 * pi * j / 9
            K.tube(
                g,
                P(25.12, -1.59, 0.03),
                P(25.32 + 0.085 * cos(a), -1.92 + 0.067 * sin(a), 0.72 + 0.017 * cos(3 * a)),
                0.013,
                "fabric_navy",
            )
        B(25.03, -1.55, 0.018, 0.28, 0.082, 0.095, "b1_maroon")
        for j in range(13):
            B(24.91 + 0.02 * j, -1.545, 0, 0.015, 0.08, 0.044, "red_plastic")
        K.tube(g, P(25.12, -1.59, 0.02), P(25.32, -1.92, 0.77), 0.077, "b1_box")
        pipe([(30.56, -2, 1.09), (30.56, -1.81, 1.09), (30.56, -1.81, 1.0)], 0.023, "galvanized")
        pipe(
            [
                (30.56, -1.81, 1.03),
                (30.51, -1.72, 0.43),
                (30.2, -1.49, 0.023),
                (29.8, -1.33, 0.011),
                (29.18, -0.64, 0.011),
                (28.61, -0.17, 0.011),
                (28.25, 0.06, -0.19),
            ],
            0.014,
            "b1_hose",
        )
        crate(g, 30.93, -1.72, z, 0.167)
        for x, y, m in [(28.52, -0.27, "b1_pink"), (22.49, -1.13, "b1_enamel")]:
            K.cyl(g, *P(x, y, 0), 0.137, 0.116, m, 32, cap=False, r_top=0.18)
            K.cyl(g, *P(x, y, 0.006), 0.14, 0.013, m, 32)
            K.arc_solid(g, x, y, 0.168, 0.19, z + 0.11, z + 0.129, 0, 2 * pi, m, 36)
        for j in range(3):
            x = 28.62 + 0.156 * j if j < 2 else 27.41
            K.cyl(g, *P(x, -0.107, 0), 0.062, 0.235, "b1_crate" if j < 2 else "b1_box", 12, r_top=0.05)
            K.cyl(g, *P(x, -0.107, 0.234), 0.024, 0.045, "red_plastic", 12)
            K.cyl(g, *P(x, -0.107, 0.055), 0.062, 0.098, "fabric_blue", 12, r_top=0.058)
        for j in range(6):
            pot(
                g,
                30.4 + j * 0.29,
                -0.157,
                z,
                0.12,
                0.139,
                62 + j,
                ("b1_clay", "metal_white", "b1_hose")[j % 3],
            )
        for x, m in ((22.87, "rubber"), (27.14, "b1_enamel"), (27.71, "rubber")):
            for dx in (-0.061, 0.061):
                K.sphere(g, *P(x + dx, -1.57, 0.018), 0.052, m, sx=1, sy=2.32, sz=0.34)
                K.sphere(g, *P(x + dx, -1.62, 0.045), 0.052, m, sx=1, sy=1.16, sz=0.74)
        for x in (21.31, 22.83):
            pipe([(x, -1.41, 2.02), (x, -1.41, 3.41)], 0.012, "steel")
        pipe([(21.31, -1.41, 2.02), (22.83, -1.41, 2.02)], 0.018, "steel")
        for j, idx in enumerate((0, 3, 11, 5, 13, 6)):
            instance(
                "衣物%02d" % idx,
                lambda m: garment(m, idx),
                P(21.46 + 0.217 * j, -1.41, 2.02),
                1.4 + 0.31 * sin(j),
                (1, 1, 1.43 if j % 2 else 1.16),
            )
        for x in (20.33, 25.94, 34.3):
            K.cyl(g, *P(x, -0.29, 0), 0.099, 0.004, "fin", 20)
            for i in range(-3, 4):
                B(x, -0.29 + i * 0.022, 0.004, 0.18, 0.011, 0.005, "galvanized")
        B(45.50, 0.005, -0.285, 51, 0.039, 0.285, "sage_tile")
        B(22.0, -0.10, -1.855, 4, 0.246, 1.58, "sage_tile")
        for i in range(2):
            x = 20.22 + 0.38 * i
            h = -0.49 - 0.138 * i
            pipe(
                [
                    (23.85, 0.108, h),
                    (x + 0.32, 0.108, h),
                    (x + 0.16, 0.108, h),
                    (x + 0.04, 0.108, h - 0.04),
                    (x, 0.108, h - 0.16),
                    (x, 0.108, h - 0.32),
                    (x, 0.108, -1.71),
                ],
                0.055,
                "galvanized" if not i else "pvc_white",
            )
        for x in (24.49, 28.36):
            B(x, 0.297, -0.204, 0.69, 0.64, 0.061, "concrete")
            for s in [-1, 1]:
                B(x + s * 0.254, 0.297, -0.285, 0.083, 0.57, 0.081, "b1_moss")
        B(28.48, 1.40, -0.28, 0.5, 1.66, 0.04, "b1_moss")
        for x in (28.21, 28.75):
            B(x, 1.40, -0.28, 0.05, 1.66, 0.084, "b1_moss")


def west_grade(x):
    return -5.32 + min(1, max(0, (x - 19.65) / 4.35)) * 1.53


def west_steps(g, top, low):
    # 向西下行，分两跑，中间短平台。瓷砖随高差落在踏面和踢面上。
    n = 12
    rise = (top - low) / n
    runs = [0.30] * 6 + [1.02] + [0.30] * 6 + [3.38]
    x = 24.0
    for j, run in enumerate(runs):
        t = top - rise * min(12, j + 1 - (j >= 6))
        for ya, yb, m in (
            (2.3, 2.54, "plaza_red"),
            (2.54, 5.28, "white_mosaic"),
            (5.28, 5.58, "plaza_red"),
            (5.58, 8.49, "white_mosaic"),
            (8.49, 8.79, "plaza_red"),
            (8.79, 11.7, "white_mosaic"),
            (11.7, 12.0, "plaza_red"),
            (12.0, 13.7, "white_mosaic"),
        ):
            K.box(g, x - run / 2, (ya + yb) / 2, low - 0.18, run, yb - ya, t - low + 0.18, m)
        if j in (6, 13):
            for u in [0.66] if j == 6 else [0.28, 2.1]:
                K.box(g, x - u, 8, t, 0.21, 11.4, 0.006, "plaza_red")
        x -= run
    for y in (0, 13.7):
        for a, b in (
            (16, 16.15),
            (16.15, 18),
            (18, 19.65),
            (19.65, 20),
            (20, 21),
            (21, 22),
            (22, 23),
            (23, 23.85),
            (23.85, 24),
        ):
            for c, d in ((y, y + 0.15), (y + 0.15, y + 2.15), (y + 2.15, y + 2.30)):
                green = c > y and d < y + 2.3 and a > 16 and b < 24
                mt = "grass" if green else "white_mosaic"

                def grade(t):
                    if green:
                        return west_grade(t)
                    if c == 0 and t <= 22:
                        return west_grade(t) + 0.04
                    return west_grade(t) + 0.19

                points = [(a, c, grade(a)), (b, c, grade(b)), (b, d, grade(b)), (a, d, grade(a))]
                K.face(g, points, mt)
                for p, q in zip(points, points[1:] + points[:1]):
                    if (p[0] == q[0] and p[0] not in (16, 24, 16.15, 23.85)) or green:
                        continue
                    K.face(g, [(p[0], p[1], low - 0.1), (q[0], q[1], low - 0.1), q, p], mt)
    for x, y in ((16.62, 3.13), (17.1, 3.52), (16.85, 12.54)):
        K.cyl(g, x, y, low + 0.008, 0.19, 0.009, "fin", 32)
        for i in range(-3, 4):
            K.box(g, x, y + 0.036 * i, low + 0.017, 0.29, 0.007, 0.004, "galvanized")


coll = bpy.data.collections.new("华山12-13栋")
scene.collection.children.link(coll)
K.top_coll = coll
for b in BLOCKS:
    build_block(b)
    corridor_props(b)
    corridor_life(b)
build_tower()
lobby_props()
ground_props()
build_site()
K.finish(coll)

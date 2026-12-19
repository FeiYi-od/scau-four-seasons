# SPDX-License-Identifier: GPL-3.0-only
"""泰山 TS-012（泰山区 18 栋 · 创新创业学院 / 创客空间）立体标识、校徽、景石与门前精致植物小品。
所有立体中英文字形来自同目录 glyphs.json（提取自 Blender 5.2 内置 Noto Sans CJK Regular，
SIL Open Font License 1.1），零外部贴图、零二进制字体依赖。
"""
from __future__ import annotations
import json
import math
import random
from pathlib import Path
from mathutils import Vector
import config as C
from geom import Builder

HERE = Path(__file__).resolve().parent


def _load_glyphs() -> dict:
    data = json.loads((HERE / "glyphs.json").read_text(encoding="utf-8"))
    return data["chars"]


def _build_scau_emblem(b: Builder, grp: str, u: float, v: float, z: float, radius: float = 0.72):
    """西塔楼顶部华南农业大学圆形立体浮雕校徽（纯 3D 几何分层，远近景均清晰可读）。"""
    name = "TS18 · 西塔楼圆形校徽"
    # 深黑金属外包边
    b.cylinder(grp, name, (u - 0.09, v, z), (u + 0.01, v, z), radius + 0.055, "sign_red_side", 36)
    # 白色搪瓷圆底盘
    b.cylinder(grp, name, (u - 0.105, v, z), (u - 0.01, v, z), radius, "emblem_white", 36)
    # 翠绿立体双环（加宽加厚保证远景锐利可见）
    for r_in, r_out in ((radius * 0.76, radius * 0.88), (radius * 0.48, radius * 0.56)):
        segs = 32
        for i in range(segs):
            a0 = i * math.tau / segs
            a1 = (i + 1) * math.tau / segs
            rm = 0.5 * (r_in + r_out)
            p0 = (u - 0.125, v - math.cos(a0) * rm, z + math.sin(a0) * rm)
            p1 = (u - 0.125, v - math.cos(a1) * rm, z + math.sin(a1) * rm)
            b.beam(grp, name, p0, p1, r_out - r_in, 0.042, "emblem_green")
    # 中心农大双人字屋檐 + 禾苗芽心浮雕
    b.beam(grp, name, (u - 0.128, v, z + radius * 0.38), (u - 0.128, v + radius * 0.32, z - radius * 0.08), 0.082, 0.045, "emblem_green")
    b.beam(grp, name, (u - 0.128, v, z + radius * 0.38), (u - 0.128, v - radius * 0.32, z - radius * 0.08), 0.082, 0.045, "emblem_green")
    b.beam(grp, name, (u - 0.128, v, z + radius * 0.14), (u - 0.128, v + radius * 0.23, z - radius * 0.22), 0.068, 0.042, "emblem_green")
    b.beam(grp, name, (u - 0.128, v, z + radius * 0.14), (u - 0.128, v - radius * 0.23, z - radius * 0.22), 0.068, 0.042, "emblem_green")
    b.cylinder(grp, name, (u - 0.132, v, z - radius * 0.24), (u - 0.09, v, z - radius * 0.24), radius * 0.13, "emblem_green", 14)


def _add_real_shrub(b: Builder, grp: str, su: float, sv: float, z0: float, rx: float, ry: float, rz: float, seed: int, bright: bool = False):
    """精细可编辑灌木丛：多根暗褐木质枝干 + 120 片朝向各异的实体小叶片（彻底取代低模球）。"""
    rng = random.Random(seed)
    leaf_mat = "shrub_bright" if bright else "shrub_dark"
    alt_mat = "shrub_dark" if bright else "shrub_bright"
    # 7 根主分枝
    for bi in range(7):
        ang = bi * math.tau / 7.0 + rng.uniform(-0.25, 0.25)
        rad = rng.uniform(0.35, 0.72)
        h_tip = rng.uniform(0.55, 0.92) * rz
        p0 = (su + rng.uniform(-0.04, 0.04), sv + rng.uniform(-0.04, 0.04), z0)
        p1 = (su + math.cos(ang) * rx * rad, sv + math.sin(ang) * ry * rad, z0 + h_tip)
        b.cylinder(grp, "TS18 · 门前灌木枝干", p0, p1, 0.018, "wood_branch", 6)
    # 125 片立体小叶片构成蓬松有机的灌木冠层（内外双层深浅绿，光照层次真实）
    n_leaves = 125
    for i in range(n_leaves):
        # 斐波那契球面分布 + 随机扰动
        t = (i + 0.5) / n_leaves
        phi = math.acos(1.0 - 0.86 * t)  # 上半球占主，底部收拢
        theta = i * 2.3999632 + rng.uniform(-0.25, 0.25)
        r_shell = rng.uniform(0.58, 1.04)
        lx = math.sin(phi) * math.cos(theta) * rx * r_shell
        ly = math.sin(phi) * math.sin(theta) * ry * r_shell
        lz = max(0.06, math.cos(phi) * rz * r_shell * 0.82 + 0.30 * rz)
        # 叶片外展向量
        dir_v = Vector((lx + rng.uniform(-0.12, 0.12), ly + rng.uniform(-0.12, 0.12), lz * 0.65 + rng.uniform(-0.10, 0.18)))
        if dir_v.length < 1e-4:
            dir_v = Vector((0, 0, 1))
        dir_v.normalize()
        llen = rng.uniform(0.11, 0.18)
        lw = rng.uniform(0.055, 0.095)
        p_a = (su + lx - dir_v.x * 0.25 * llen, sv + ly - dir_v.y * 0.25 * llen, z0 + lz - dir_v.z * 0.25 * llen)
        p_b = (su + lx + dir_v.x * 0.75 * llen, sv + ly + dir_v.y * 0.75 * llen, z0 + lz + dir_v.z * 0.75 * llen)
        mat = leaf_mat if (lz > 0.45 * rz or rng.random() > 0.35) else alt_mat
        b.beam(grp, "TS18 · 门前灌木叶片", p_a, p_b, lw, 0.012, mat)


def _add_palm_tuft(b: Builder, grp: str, su: float, sv: float, z0: float, height: float = 1.45, seed: int = 99):
    """黄蜡石旁热带观赏羽状棕榈/散尾葵小丛（对照 crop_ex4_stone.jpg 景石左侧大叶绿丛，细密羽叶无折纸感）。"""
    rng = random.Random(seed)
    n_fronds = 18
    for i in range(n_fronds):
        ang = i * math.tau / n_fronds + rng.uniform(-0.18, 0.18)
        reach = rng.uniform(0.50, 0.92)
        arch_h = rng.uniform(0.62, 1.04) * height
        p0 = (su + rng.uniform(-0.07, 0.07), sv + rng.uniform(-0.07, 0.07), z0)
        p1 = (su + math.cos(ang) * reach * 0.48, sv + math.sin(ang) * reach * 0.48, z0 + arch_h)
        p2 = (su + math.cos(ang) * reach, sv + math.sin(ang) * reach, z0 + arch_h * 0.72)
        b.cylinder(grp, "TS18 · 景石旁绿植叶柄", p0, p1, 0.011, "shrub_dark", 6)
        b.cylinder(grp, "TS18 · 景石旁绿植叶柄", p1, p2, 0.007, "shrub_dark", 6)
        side_dir = Vector((-math.sin(ang), math.cos(ang), 0.0))
        fwd_dir = Vector((math.cos(ang), math.sin(ang), -0.40)).normalized()
        # 沿中上部叶柄生成 9 对纤细羽状小叶
        for s_idx in range(1, 10):
            t = s_idx / 10.0
            pm = Vector(p0).lerp(Vector(p1), 0.55 + 0.45 * t) if t < 0.35 else Vector(p1).lerp(Vector(p2), (t - 0.35) / 0.65)
            for side in (-1, 1):
                ldir = (side_dir * side * 0.72 + fwd_dir * 0.55 + Vector((0, 0, -0.26))).normalized()
                llen = 0.24 * math.sin(math.pi * (0.15 + 0.80 * t))
                pe = pm + ldir * llen
                b.beam(grp, "TS18 · 景石旁绿植叶片", tuple(pm), tuple(pe), 0.024, 0.007, "shrub_bright" if s_idx % 2 == 0 else "shrub_dark")


def _add_planter_bed(b: Builder, grp: str, u0: float, u1: float, v0: float, v1: float, h: float = 0.18, wall: float = 0.10):
    """带四边花岗岩围石、真实凹槽腐殖土与低矮地被草带的可编辑种植花槽。"""
    b.box(grp, "TS18 · 门前绿化花槽", u0, u0 + wall, v0, v1, 0.0, h, "granite_step")
    b.box(grp, "TS18 · 门前绿化花槽", u1 - wall, u1, v0, v1, 0.0, h, "granite_step")
    b.box(grp, "TS18 · 门前绿化花槽", u0 + wall, u1 - wall, v0, v0 + wall, 0.0, h, "granite_step")
    b.box(grp, "TS18 · 门前绿化花槽", u0 + wall, u1 - wall, v1 - wall, v1, 0.0, h, "granite_step")
    b.box(grp, "TS18 · 门前绿化花槽", u0 + wall, u1 - wall, v0 + wall, v1 - wall, 0.01, h - 0.04, "soil_dark")
    b.box(grp, "TS18 · 门前绿化地被", u0 + wall + 0.04, u1 - wall - 0.04, v0 + wall + 0.04, v1 - wall - 0.04, h - 0.045, h - 0.015, "shrub_dark")


def build_signage_and_props(b: Builder):
    """构建 TS-012 全部 4 组立体文字招牌、校徽、支架、黄蜡石碑、园区灯柱与精致绿化。"""
    glyphs = _load_glyphs()
    grp_sign = "06 · 招牌立体字与校徽"

    # =========================================================================
    # 1. 西塔楼：华农圆形校徽 + 红色竖排立体大字「创新创业学院」
    #    实证：extra_4.jpg / crop_ex4_tower.jpg / guide4.jpg
    # =========================================================================
    tower_vc = 0.5 * (C.TOWER_V0 + C.TOWER_V1)  # 30.862 m
    _build_scau_emblem(b, grp_sign, C.TOWER_U0, tower_vc, 15.88, radius=0.72)

    # 6 个鲜红黑边立体大字，自上而下均匀排布（字高 0.96 m，厚 0.13 m）
    for idx, ch in enumerate("创新创业学院"):
        cz = 14.22 - idx * 1.18
        b.extruded_glyph(
            grp_sign,
            f"TS18 · 塔楼立字 · {ch}",
            glyphs[ch],
            (C.TOWER_U0, tower_vc, cz),
            height=0.96,
            depth=0.13,
            front_mat="sign_red_front",
            side_mat="sign_red_side",
            facing="WEST",
            width_scale=1.02,
        )

    # =========================================================================
    # 2. 屋顶女儿墙上方：12 个绿色立体发光大字「华农科创大学生创业孵化器」+ 后置金属钢龙骨支架
    #    实证：extra_4.jpg & paper_215.jpg（2019–2022 完整官方正立面口径）
    # =========================================================================
    roof_text = "华农科创大学生创业孵化器"
    n_roof = len(roof_text)
    rv_left = C.TOWER_V0 - 0.55
    rv_right = 5.45
    rz_base = C.PARAPET_TOP_Z + 0.14
    r_h = 1.14
    ru_face = 0.06
    # 双排后置深色钢龙骨（退在字背面 10 cm，细劲克制不抢绿色笔画）
    b.box(grp_sign, "TS18 · 屋顶字金属支架", ru_face + 0.09, ru_face + 0.14, rv_right - 0.24, rv_left + 0.24, rz_base + 0.24, rz_base + 0.29, "dark_steel")
    b.box(grp_sign, "TS18 · 屋顶字金属支架", ru_face + 0.09, ru_face + 0.14, rv_right - 0.24, rv_left + 0.24, rz_base + 0.80, rz_base + 0.85, "dark_steel")
    for idx, ch in enumerate(roof_text):
        vc = rv_left - (rv_left - rv_right) * idx / (n_roof - 1)
        b.extruded_glyph(
            grp_sign,
            f"TS18 · 屋顶立字 · {ch}",
            glyphs[ch],
            (ru_face, vc, rz_base + 0.56),
            height=r_h,
            depth=0.15,
            front_mat="sign_green_front",
            side_mat="sign_green_side",
            facing="WEST",
            width_scale=0.96,
        )
        if idx % 2 == 0 or idx == n_roof - 1:
            b.box(grp_sign, "TS18 · 屋顶字金属支架", ru_face + 0.10, ru_face + 0.15, vc - 0.028, vc + 0.028, C.PARAPET_TOP_Z - 0.05, rz_base + 0.90, "dark_steel")
            b.beam(grp_sign, "TS18 · 屋顶字金属支架", (ru_face + 0.12, vc, rz_base + 0.86), (ru_face + 1.15, vc, C.FLOOR_ZS[4] + 0.08), 0.036, 0.036, "dark_steel")

    # =========================================================================
    # 3. 主入口门廊上方：墨绿立体大字「创客空间」+ 英文「MAKER SPACE」+ 隐藏式背面钢支架与双斜拉杆
    #    实证：extra_4.jpg / crop_ex4_entry.jpg（Round 2 修正：横梁藏于字背不压字头，加细斜钢拉杆！）
    # =========================================================================
    evc = C.ENTRY_VC
    mu_face = -C.CANOPY_DEPTH + 0.24
    mz_top = C.CANOPY_TOP_Z + 0.08
    # 背面隐藏式双细横梁（退在字背后 u = mu_face + 0.09，仅厚 4 cm，正面观感清爽通透！）
    b.box(grp_sign, "TS18 · 门廊招牌钢支架", mu_face + 0.09, mu_face + 0.13, evc - 2.32, evc + 2.32, mz_top + 0.24, mz_top + 0.28, "dark_steel")
    b.box(grp_sign, "TS18 · 门廊招牌钢支架", mu_face + 0.09, mu_face + 0.13, evc - 2.32, evc + 2.32, mz_top + 0.76, mz_top + 0.80, "dark_steel")
    # 4 根底撑小竖脚 + 背后斜撑（锚在门廊顶板）
    for sv in (-2.20, -0.75, 0.75, 2.20):
        b.cylinder(grp_sign, "TS18 · 门廊招牌钢支架", (mu_face + 0.11, evc + sv, mz_top - 0.04), (mu_face + 0.11, evc + sv, mz_top + 0.80), 0.018, "dark_steel", 8)
        b.beam(grp_sign, "TS18 · 门廊招牌钢支架", (mu_face + 0.11, evc + sv, mz_top + 0.76), (mu_face + 1.15, evc + sv, C.CANOPY_TOP_Z + 0.02), 0.026, 0.026, "dark_steel")
    # 对照 crop_ex4_entry.jpg 字后两道标志性斜向细钢拉杆
    b.beam(grp_sign, "TS18 · 门廊招牌钢支架", (mu_face + 0.07, evc + 1.28, mz_top + 0.88), (mu_face + 0.07, evc + 0.42, mz_top - 0.02), 0.020, 0.020, "dark_steel")
    b.beam(grp_sign, "TS18 · 门廊招牌钢支架", (mu_face + 0.07, evc - 0.56, mz_top + 0.88), (mu_face + 0.07, evc - 1.15, mz_top - 0.02), 0.020, 0.020, "dark_steel")

    maker_layout = [
        ("创", evc + 1.98, mz_top + 0.64, 1.06, 1.08),
        ("客", evc + 0.58, mz_top + 0.64, 1.06, 1.08),
        ("空", evc - 0.82, mz_top + 0.82, 0.76, 1.05),
        ("间", evc - 1.98, mz_top + 0.82, 0.76, 1.05),
    ]
    for ch, vc, zc, hh, ws in maker_layout:
        b.extruded_glyph(
            grp_sign,
            f"TS18 · 门廊立字 · {ch}",
            glyphs[ch],
            (mu_face, vc, zc),
            height=hh,
            depth=0.13,
            front_mat="sign_maker_front",
            side_mat="sign_red_side",
            facing="WEST",
            width_scale=ws,
        )
    # 下方精致深边浅灰标牌条「MAKER SPACE」
    b.box(grp_sign, "TS18 · 门廊英文标牌底条", mu_face - 0.01, mu_face + 0.07, evc - 2.48, evc - 0.34, mz_top + 0.10, mz_top + 0.37, "dark_steel")
    b.box(grp_sign, "TS18 · 门廊英文标牌底条", mu_face - 0.02, mu_face + 0.06, evc - 2.44, evc - 0.38, mz_top + 0.13, mz_top + 0.34, "sign_maker_en")
    en_str = "MAKER SPACE"
    en_v_start = evc - 0.49
    en_step = 0.175
    for i, ch in enumerate(en_str):
        if ch == " ":
            continue
        b.extruded_glyph(
            grp_sign,
            "TS18 · 门廊立字 · MAKER SPACE",
            glyphs[ch],
            (mu_face - 0.02, en_v_start - i * en_step, mz_top + 0.235),
            height=0.155,
            depth=0.030,
            front_mat="sign_maker_front",
            side_mat="sign_red_side",
            facing="WEST",
            width_scale=0.92,
        )

    # =========================================================================
    # 4. 西南角天然黄蜡石景观碑石 + 红色竖刻「创新创业学院」+ 阔叶绿丛（实证见 crop_ex4_stone.jpg）
    # =========================================================================
    grp_props = "07 · 景观景石灯柱与门前小品"
    stone_u, stone_v = -1.05, 1.15

    def wax_deform(p: Vector) -> Vector:
        t_h = max(0.0, min(1.0, (p.z + 1.25) / 2.50))
        taper = 1.0 - 0.36 * (t_h ** 1.4)
        nx = p.x * taper
        ny = p.y * taper
        if nx < -0.25:
            nx = -0.25 + (nx + 0.25) * 0.26
        wobble = 0.042 * math.sin(p.y * 4.3 + p.z * 3.1) + 0.028 * math.cos(p.z * 5.7 - p.x * 4.2)
        nz = max(-1.12, p.z)
        return Vector((nx + wobble * 0.5, ny + wobble, nz))

    b.icosphere(grp_props, "TS18 · 西南角黄蜡石景石", (stone_u, stone_v, 1.12), (0.46, 0.66, 1.24), "wax_stone", subdivisions=3, deform_fn=wax_deform)
    # 景石基座凹槽种植花池（四边花岗岩围石 + 真实腐殖土与矮地被，内收于平台切角内）
    _add_planter_bed(b, grp_props, -1.72, -0.10, 0.45, 6.20)

    for idx, ch in enumerate("创新创业学院"):
        cz = 1.92 - idx * 0.27
        b.extruded_glyph(
            grp_props,
            f"TS18 · 景石刻字 · {ch}",
            glyphs[ch],
            (stone_u - 0.27, stone_v - 0.03, cz),
            height=0.22,
            depth=0.045,
            front_mat="sign_red_front",
            side_mat="sign_red_front",
            facing="WEST",
            width_scale=0.95,
        )

    # 黄蜡石北侧观赏热带阔叶绿植丛（实拍见 crop_ex4_stone.jpg）
    _add_palm_tuft(b, grp_props, -0.92, 2.35, 0.15, height=1.35, seed=1801)

    # =========================================================================
    # 5. 门前两侧绿化花槽、多枝百叶精细灌木丛与两根白色园区路灯杆（对照 extra_4.jpg）
    # =========================================================================
    _add_planter_bed(b, grp_props, -1.78, -0.24, C.ENTRY_V1 + 0.65, C.WEST_WIDTH - 0.35)
    # 第 3 跨矮花槽（入口南侧至第 4 跨之间）
    _add_planter_bed(b, grp_props, -1.78, -0.24, 7.60, C.ENTRY_V0 - 0.65)

    shrubs = [
        (-0.98, 3.65, 0.46, 0.56, 0.56, False),
        (-1.02, 5.20, 0.48, 0.54, 0.52, True),
        (-1.00, 8.60, 0.50, 0.58, 0.56, False),
        (-0.98, 11.40, 0.56, 0.64, 0.72, True),
        (-0.98, 13.05, 0.52, 0.58, 0.64, False),
        (-0.98, 22.15, 0.54, 0.62, 0.68, False),
        (-1.00, 23.60, 0.52, 0.60, 0.60, True),
        (-1.02, 26.80, 0.48, 0.56, 0.54, False),
        (-1.00, 29.80, 0.54, 0.62, 0.58, False),
        (-1.00, 31.85, 0.50, 0.58, 0.56, True),
    ]
    for si, (su, sv, rx, ry, rz, is_bright) in enumerate(shrubs):
        _add_real_shrub(b, grp_props, su, sv, 0.15, rx, ry, rz, seed=20550 + si, bright=is_bright)

    # 门前 2 根简洁白色校园路灯杆（对照 extra_4.jpg 第 1 跨和第 3 跨外缘细白灯柱）
    for lv in (9.65, 24.45):
        lu = -2.02
        b.cylinder(grp_props, "TS18 · 门前白色灯柱", (lu, lv, 0.0), (lu, lv, 0.24), 0.11, "granite_step", 12)
        b.cylinder(grp_props, "TS18 · 门前白色灯柱", (lu, lv, 0.24), (lu, lv, 4.95), 0.052, "emblem_white", 12)
        b.beam(grp_props, "TS18 · 门前白色灯柱", (lu, lv, 4.78), (lu - 0.68, lv, 5.15), 0.048, 0.048, "emblem_white")
        b.box(grp_props, "TS18 · 门前白色灯柱", lu - 0.88, lu - 0.52, lv - 0.12, lv + 0.12, 5.10, 5.18, "dark_steel")
        b.box(grp_props, "TS18 · 门前白色灯柱", lu - 0.84, lu - 0.56, lv - 0.09, lv + 0.09, 5.08, 5.11, "ceiling_led")

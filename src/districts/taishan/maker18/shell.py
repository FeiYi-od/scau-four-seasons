# SPDX-License-Identifier: GPL-3.0-only
"""泰山 TS-012（泰山区 18 栋 · 创新创业学院 / 创客空间，轮廓 205502513）主体与精细立面构造。"""
from __future__ import annotations
import math
import random
import config as C
from geom import Builder


def _add_ac_unit(b: Builder, group: str, name: str, u: float, v: float, z: float, facing: str = "WEST"):
    """精细分体式空调外机（外壳、风扇圆形格栅、百叶侧口、双角钢托架与冷媒管）。"""
    w, d, h = 0.86, 0.34, 0.62
    if facing == "WEST":
        # 靠墙 u，向西凸出至 u - d
        b.box(group, name, u - d, u - 0.02, v - 0.5 * w, v + 0.5 * w, z, z + h, "ac_body")
        # 风扇圆形深灰凹框与护网（偏左 +v 侧）
        b.cylinder(
            group, name,
            (u - d - 0.015, v + 0.12, z + 0.31),
            (u - d + 0.01, v + 0.12, z + 0.31),
            0.22, "ac_grille", segments=16,
        )
        # 水平百叶护条
        for k in range(-3, 4):
            bz = z + 0.31 + k * 0.055
            b.box(group, name, u - d - 0.022, u - d - 0.008, v - 0.10, v + 0.34, bz - 0.008, bz + 0.008, "window_frame")
        # 右侧散热铭牌区
        b.box(group, name, u - d - 0.008, u - d + 0.005, v - 0.38, v - 0.16, z + 0.10, z + 0.52, "window_frame")
        # 双三角角钢支架
        for dv in (-0.30, 0.30):
            b.box(group, name, u - d - 0.04, u + 0.02, v + dv - 0.02, v + dv + 0.02, z - 0.04, z, "dark_steel")
            b.box(group, name, u - 0.04, u + 0.02, v + dv - 0.02, v + dv + 0.02, z - 0.34, z, "dark_steel")
            b.beam(group, name, (u - d + 0.02, v + dv, z - 0.02), (u - 0.02, v + dv, z - 0.30), 0.03, 0.03, "dark_steel")
    elif facing == "SOUTH":
        # 靠南墙 v=0，向南凸出至 v - d
        b.box(group, name, u - 0.5 * w, u + 0.5 * w, v - d, v - 0.02, z, z + h, "ac_body")
        b.cylinder(
            group, name,
            (u - 0.12, v - d - 0.015, z + 0.31),
            (u - 0.12, v - d + 0.01, z + 0.31),
            0.22, "ac_grille", segments=16,
        )
        for du in (-0.30, 0.30):
            b.box(group, name, u + du - 0.02, u + du + 0.02, v - d - 0.04, v + 0.02, z - 0.04, z, "dark_steel")
            b.beam(group, name, (u + du, v - d + 0.02, z - 0.02), (u + du, v - 0.02, z - 0.28), 0.03, 0.03, "dark_steel")


def _add_west_window_bay(
    b: Builder,
    floor_idx: int,
    bay_n2s_idx: int,
    v0: float,
    v1: float,
    z_floor: float,
    rng: random.Random,
):
    """西正立面 2–4 层标准 6 格大型铝框组合窗（含上部气窗、微错位推拉扇、窗台板、室内竖百叶与防盗栅）。
    bay_n2s_idx: 0=北起第1跨(紧挨灰塔楼), 1=第2跨(入口正上), 2=第3跨, 3=第4跨(最南)。
    """
    grp = "02 · 西正立面与窗墙"
    obj_f = f"TS18 · 西立面{floor_idx + 1}层窗框"
    obj_g = f"TS18 · 西立面{floor_idx + 1}层玻璃"
    obj_b = f"TS18 · 西立面{floor_idx + 1}层室内百叶与灯槽"

    z0 = z_floor + C.WIN_SILL_H
    z1 = z0 + C.WIN_HEIGHT
    zt = z1 - C.WIN_TRANSOM_H  # 中横梃标高（上方为亮窗气窗带，下方为大推拉窗扇）
    u_face = 0.0
    u_frame = 0.16  # 窗框深凹入墙面 16 cm，产生立体建筑阴影
    fw = 0.055      # 外框宽
    mw = 0.042      # 竖梃/中横梃宽

    # 窗台微出挑石材/混凝土滴水线
    b.box(grp, f"TS18 · 西立面窗台挑板", u_face - 0.06, u_frame + 0.10, v0 - 0.04, v1 + 0.04, z0 - 0.055, z0, "concrete_trim")
    # 窗顶过梁阴影折边
    b.box(grp, obj_f, u_frame - 0.04, u_frame + 0.08, v0, v1, z1 - fw, z1, "window_frame")
    b.box(grp, obj_f, u_frame - 0.04, u_frame + 0.08, v0, v1, z0, z0 + fw, "window_frame")
    b.box(grp, obj_f, u_frame - 0.04, u_frame + 0.08, v0, v0 + fw, z0, z1, "window_frame")
    b.box(grp, obj_f, u_frame - 0.04, u_frame + 0.08, v1 - fw, v1, z0, z1, "window_frame")
    # 水平中横梃（气窗与下部大扇分界）
    b.box(grp, obj_f, u_frame - 0.045, u_frame + 0.075, v0 + fw, v1 - fw, zt - 0.5 * mw, zt + 0.5 * mw, "window_frame")

    # 6 等分竖梃（对照 extra_4.jpg 每跨清晰 6 竖格）
    n_cols = 6
    inner_v0 = v0 + fw
    inner_v1 = v1 - fw
    col_w = (inner_v1 - inner_v0) / n_cols
    for i in range(1, n_cols):
        vm = inner_v0 + i * col_w
        # 每 2 格一道粗立柱，中间一道细梃
        thick_v = 0.052 if i in (2, 4) else 0.032
        b.box(grp, obj_f, u_frame - 0.035, u_frame + 0.065, vm - 0.5 * thick_v, vm + 0.5 * thick_v, z0 + fw, z1 - fw, "window_frame")

    # 推拉窗扇副框（让每格窗框有双层阶梯层次，反光真实）
    for i in range(n_cols):
        cv0 = inner_v0 + i * col_w + 0.022
        cv1 = inner_v0 + (i + 1) * col_w - 0.022
        # 偶奇格微前后错位 2.5 cm 模拟真实双轨推拉窗
        u_sash = u_frame + (0.015 if i % 2 == 0 else -0.012)
        b.box(grp, obj_f, u_sash - 0.015, u_sash + 0.015, cv0, cv1, z0 + fw, z0 + fw + 0.032, "silver_alu")
        b.box(grp, obj_f, u_sash - 0.015, u_sash + 0.015, cv0, cv1, zt - 0.5 * mw - 0.032, zt - 0.5 * mw, "silver_alu")

    # 玻璃面（对照 paper_215.jpg & extra_4.jpg：3 层左侧两跨略带蓝反光膜，其余为清透玻璃）
    glass_mat = "glass_blue" if (floor_idx == 2 and bay_n2s_idx in (0, 1)) else "glass_clear"
    b.box(grp, obj_g, u_frame + 0.012, u_frame + 0.024, inner_v0, inner_v1, z0 + fw, zt - 0.5 * mw, glass_mat)
    b.box(grp, obj_g, u_frame + 0.010, u_frame + 0.022, inner_v0, inner_v1, zt + 0.5 * mw, z1 - fw, glass_mat)

    # 4 层最左（紧靠塔楼，bay_n2s_idx == 0）最北 2 格加细竖防盗网栅（实证见 crop_ex4_tower.jpg）
    if floor_idx == 3 and bay_n2s_idx == 0:
        gv0 = inner_v1 - 2.0 * col_w + 0.03
        gv1 = inner_v1 - 0.03
        for k in range(12):
            vv = gv0 + (gv1 - gv0) * k / 11.0
            b.cylinder(grp, obj_f, (u_frame - 0.03, vv, z0 + fw), (u_frame - 0.03, vv, z1 - fw), 0.008, "silver_alu", 8)
        for zh in (z0 + 0.65, z0 + 1.30, zt + 0.30):
            b.cylinder(grp, obj_f, (u_frame - 0.03, gv0, zh), (u_frame - 0.03, gv1, zh), 0.008, "silver_alu", 8)

    # 窗内竖向百叶/布艺窗帘（按每跨不同拉合比例错落布置，完全对照 extra_4.jpg 的真实生活感）
    # (floor_idx 1=2F, 2=3F, 3=4F)
    blind_patterns = {
        (1, 0): (0.15, 0.85, "blind_white"),
        (1, 1): (0.08, 0.92, "blind_white"),
        (1, 2): (0.06, 0.96, "blind_white"),
        (1, 3): (0.04, 0.96, "blind_white"),
        (2, 0): (0.12, 0.90, "blind_white"),
        (2, 1): (0.10, 0.82, "blind_white"),
        (2, 2): (0.05, 0.95, "blind_mint"),
        (2, 3): (0.05, 0.95, "blind_mint"),
        (3, 0): (0.28, 0.72, "blind_white"),
        (3, 1): (0.35, 0.65, "blind_white"),
        (3, 2): (0.18, 0.80, "blind_white"),
        (3, 3): (0.40, 0.78, "blind_white"),
    }
    p0, p1, bmat = blind_patterns.get((floor_idx, bay_n2s_idx), (0.15, 0.85, "blind_white"))
    bv0 = inner_v0 + (inner_v1 - inner_v0) * p0
    bv1 = inner_v0 + (inner_v1 - inner_v0) * p1
    n_slats = max(8, int((bv1 - bv0) / 0.16))
    for s in range(n_slats):
        sv = bv0 + (bv1 - bv0) * (s + 0.5) / n_slats
        # 微微摆动叶片深度，产生柔和布帘褶皱阴影
        du = 0.035 * math.sin(s * 1.45 + floor_idx + bay_n2s_idx)
        b.box(grp, obj_b, u_frame + 0.22 + du, u_frame + 0.25 + du, sv - 0.058, sv + 0.058, z0 + 0.06, z1 - 0.06, bmat)

    # 窗内顶部浅凹室内日光灯管（透过高透玻璃隐约可见明亮室内顶棚）
    for dv in (0.28, 0.72):
        lv = inner_v0 + (inner_v1 - inner_v0) * dv
        b.box(grp, obj_b, 1.35, 2.55, lv - 0.14, lv + 0.14, z_floor + 3.46, z_floor + 3.52, "ceiling_led")


def _add_side_window_band(
    b: Builder,
    grp: str,
    obj_prefix: str,
    p0: tuple[float, float],
    p1: tuple[float, float],
    z0: float,
    z1: float,
    n_panes: int,
    inward_side: float,
    mat_glass: str = "glass_clear",
):
    """沿任意边 p0 -> p1 构造带深凹外框、中横梃、竖梃与室内帘幕的精细窗带。"""
    dx, dy = p1[0] - p0[0], p1[1] - p0[1]
    length = math.hypot(dx, dy)
    if length < 0.4:
        return
    tx, ty = dx / length, dy / length
    nx, ny = (-dy / length) * inward_side, (dx / length) * inward_side

    def pt(s: float, d_in: float) -> tuple[float, float]:
        return (p0[0] + tx * s + nx * d_in, p0[1] + ty * s + ny * d_in)

    d_f = 0.14
    fw = 0.05
    zt = z1 - 0.62
    # 窗台微出挑石条
    b.quad_wall(grp, obj_prefix + "窗台", pt(-0.04, -0.05), pt(length + 0.04, -0.05), 0.24, z0 - 0.05, z0, "concrete_trim", inward_side)
    # 顶/底/中横框
    b.quad_wall(grp, obj_prefix + "窗框", pt(0, d_f), pt(length, d_f), 0.08, z0, z0 + fw, "window_frame", inward_side)
    b.quad_wall(grp, obj_prefix + "窗框", pt(0, d_f), pt(length, d_f), 0.08, z1 - fw, z1, "window_frame", inward_side)
    b.quad_wall(grp, obj_prefix + "窗框", pt(0, d_f), pt(length, d_f), 0.08, zt - 0.02, zt + 0.02, "window_frame", inward_side)
    # 竖梃
    for i in range(n_panes + 1):
        s = length * i / n_panes
        w_m = 0.045 if i in (0, n_panes) else 0.032
        b.quad_wall(grp, obj_prefix + "窗框", pt(s - 0.5 * w_m, d_f), pt(s + 0.5 * w_m, d_f), 0.08, z0, z1, "window_frame", inward_side)
    # 玻璃与内侧百叶背衬
    b.quad_wall(grp, obj_prefix + "玻璃", pt(fw, d_f + 0.035), pt(length - fw, d_f + 0.035), 0.014, z0 + fw, z1 - fw, mat_glass, inward_side)
    b.quad_wall(grp, obj_prefix + "窗帘", pt(fw + 0.15, d_f + 0.22), pt(length * 0.72, d_f + 0.22), 0.03, z0 + 0.10, z1 - 0.10, "blind_white", inward_side)


def build_architecture(b: Builder):
    """构建 TS-012 泰山区 18 栋完整主体建筑、入口门廊、可透视门厅、四面立面、屋顶与接地台基。"""
    rng = random.Random(205502513)

    # =========================================================================
    # 1. 四层实体楼板、柱网、内墙与平屋面结构板（严格直角梯形轮廓）
    # =========================================================================
    grp_core = "01 · 主体楼板与内构"
    poly_inner = [
        (C.WALL_THICK, C.WALL_THICK),
        (C.L_SOUTH - C.WALL_THICK, C.WALL_THICK),
        (C.L_NORTH - C.WALL_THICK, C.WEST_WIDTH - C.WALL_THICK),
        (C.WALL_THICK, C.WEST_WIDTH - C.WALL_THICK),
    ]
    for fi, zf in enumerate(C.FLOOR_ZS):
        if fi == 0:
            # 1 层室内地坪（门厅处为 LOBBY_FLOOR_Z = +0.45 m，其余部分整体抬高齐平）
            b.prism(grp_core, "TS18 · 首层室内地坪", poly_inner, -0.30, C.LOBBY_FLOOR_Z, "lobby_floor")
        elif fi < 4:
            b.prism(grp_core, f"TS18 · {fi + 1}层楼板", poly_inner, zf - 0.22, zf, "interior_dark")
        else:
            # 屋顶结构楼板 + 泛褐防水面层
            b.prism(grp_core, "TS18 · 屋顶结构楼板", poly_inner, zf - 0.26, zf, "interior_dark")
            b.prism(grp_core, "TS18 · 屋面防水面层", poly_inner, zf, zf + 0.06, "roof_deck")

    # 2–4 层内廊隔墙（离西墙 6.2 m，保证透过西面所有大窗看到真实室内进深，绝不透视穿墙看到室外天空）
    for fi in (1, 2, 3):
        zf = C.FLOOR_ZS[fi]
        zn = C.FLOOR_ZS[fi + 1] - 0.22
        b.box(grp_core, "TS18 · 室内隔墙与结构柱", 6.20, 6.42, 0.40, C.WEST_WIDTH - 0.40, zf, zn, "lobby_wall")
        # 沿南/北/东内侧设退后 5.5m 的内衬隔墙，防高角度穿帮
        b.box(grp_core, "TS18 · 室内隔墙与结构柱", 6.42, C.L_SOUTH - 5.5, 5.40, 5.62, zf, zn, "lobby_wall")
        b.box(grp_core, "TS18 · 室内隔墙与结构柱", 6.42, C.L_NORTH - 8.0, C.WEST_WIDTH - 5.62, C.WEST_WIDTH - 5.40, zf, zn, "lobby_wall")
        # 房间分户隔墙（对齐西立面柱网）
        for _, v_end in C.BAYS_S2N[:-1]:
            vc = v_end + 0.5 * C.PIER_MID_W
            b.box(grp_core, "TS18 · 室内隔墙与结构柱", 0.34, 6.20, vc - 0.11, vc + 0.11, zf, zn, "lobby_wall")

    # =========================================================================
    # 2. 西北灰色核心塔楼（左端灰墙、3层微挑折台、顶机房、4根通信天线、底部6台空调外机）
    # =========================================================================
    grp_west = "02 · 西正立面与窗墙"
    # 下段（z = 0 .. 8.30，对应 1–2 层，略微内收 0.18 m 在北边缘处形成 crop_ex4_tower.jpg 可见的左廓阶梯转折！）
    b.box(grp_west, "TS18 · 西北灰色核心塔楼", C.TOWER_U0, C.TOWER_U1, C.TOWER_V0, C.TOWER_V1 - 0.26, 0.0, 8.30, "tower_grey")
    # 上段（z = 8.30 .. TOWER_FACE_TOP_Z，北端外挑齐至 TOWER_V1 = 33.604 m，精确复原照片中左侧 3 层折角！）
    b.box(grp_west, "TS18 · 西北灰色核心塔楼", C.TOWER_U0, C.TOWER_U1, C.TOWER_V0, C.TOWER_V1, 8.30, C.TOWER_FACE_TOP_Z, "tower_grey")
    # 塔楼顶浅灰金属压顶盖板
    b.box(grp_west, "TS18 · 西塔楼顶压顶", C.TOWER_U0 - 0.04, C.TOWER_U1 + 0.04, C.TOWER_V0 - 0.02, C.TOWER_V1 + 0.04, C.TOWER_FACE_TOP_Z, C.TOWER_FACE_TOP_Z + 0.12, "concrete_trim")
    # 塔楼后段高出屋顶的电梯/楼梯出顶机房（对照 crop_guide4_bldg.jpg 和 crop_215_bldg.jpg）
    b.box(grp_west, "TS18 · 西塔楼出顶机房", 0.90, C.TOWER_U1 - 0.20, C.TOWER_V0 + 0.25, C.TOWER_V1 - 0.15, C.TOWER_FACE_TOP_Z, C.TOWER_PENT_TOP_Z, "tower_grey")
    b.box(grp_west, "TS18 · 西塔楼顶压顶", 0.84, C.TOWER_U1 - 0.14, C.TOWER_V0 + 0.19, C.TOWER_V1 - 0.09, C.TOWER_PENT_TOP_Z, C.TOWER_PENT_TOP_Z + 0.12, "concrete_trim")
    # 屋顶 4 根金属通信天线抱杆与基座（对照 crop_guide4_bldg.jpg 和 crop_215_bldg.jpg）
    for au, av, ah in [
        (1.65, C.TOWER_V1 - 0.85, 2.75),
        (2.45, C.TOWER_V1 - 2.35, 3.10),
        (2.65, C.TOWER_V1 - 3.90, 2.85),
        (4.10, C.TOWER_V1 - 1.50, 2.40),
    ]:
        b.cylinder(grp_west, "TS18 · 塔楼屋顶通信天线", (au, av, C.TOWER_PENT_TOP_Z), (au, av, C.TOWER_PENT_TOP_Z + ah), 0.042, "silver_alu", 10)
        # 天线收发振子板
        b.box(grp_west, "TS18 · 塔楼屋顶通信天线", au - 0.10, au + 0.10, av - 0.14, av + 0.14, C.TOWER_PENT_TOP_Z + ah - 0.85, C.TOWER_PENT_TOP_Z + ah - 0.15, "ac_body")

    # 塔楼西面底部 2 排 × 3 列共 6 台空调外机群（实拍铁证见 crop_guide4_bldg.jpg 与 crop_215_bldg.jpg 左下角！）
    for row_z in (0.65, 1.48):
        for col_v in (C.TOWER_V0 + 1.05, C.TOWER_V0 + 2.25, C.TOWER_V0 + 3.45):
            _add_ac_unit(b, grp_west, "TS18 · 塔楼底部空调外机群", C.TOWER_U0, col_v, row_z, facing="WEST")

    # =========================================================================
    # 3. 西正立面暖陶土橙色水平条纹面砖主框架（4 大跨 × 4 层，严格扣洞实体墙！）
    # =========================================================================
    # 5 根全高竖向宽结构柱墩（v 区间在各窗洞之间）
    pier_spans = [
        (0.0, C.BAYS_S2N[0][0]),
        (C.BAYS_S2N[0][1], C.BAYS_S2N[1][0]),
        (C.BAYS_S2N[1][1], C.BAYS_S2N[2][0]),
        (C.BAYS_S2N[2][1], C.BAYS_S2N[3][0]),
        (C.BAYS_S2N[3][1], C.TOWER_V0),
    ]
    for pv0, pv1 in pier_spans:
        b.box(grp_west, "TS18 · 西主立面暖橙砖墙体", 0.0, C.WALL_THICK, pv0, pv1, 0.0, C.PARAPET_TOP_Z, "orange_tile")

    # 各跨层间横墙带（2–4 层窗下实墙 + 窗上梁实墙 + 顶女儿墙）
    for v0, v1 in C.BAYS_S2N:
        # 1 层顶梁带（z = 3.70 .. 4.50 + WIN_SILL_H）
        b.box(grp_west, "TS18 · 西主立面暖橙砖墙体", 0.0, C.WALL_THICK, v0, v1, 3.68, C.FLOOR_ZS[1] + C.WIN_SILL_H, "orange_tile")
        # 2–3 层窗间横墙带
        for fi in (1, 2):
            win_top = C.FLOOR_ZS[fi] + C.WIN_SILL_H + C.WIN_HEIGHT
            next_sill = C.FLOOR_ZS[fi + 1] + C.WIN_SILL_H
            b.box(grp_west, "TS18 · 西主立面暖橙砖墙体", 0.0, C.WALL_THICK, v0, v1, win_top, next_sill, "orange_tile")
        # 4 层窗上至女儿墙顶（14.88 .. 17.30）
        top_win = C.FLOOR_ZS[3] + C.WIN_SILL_H + C.WIN_HEIGHT
        b.box(grp_west, "TS18 · 西主立面暖橙砖墙体", 0.0, C.WALL_THICK, v0, v1, top_win, C.PARAPET_TOP_Z, "orange_tile")

    # 橙色主立面顶女儿墙浅灰金属压顶（加微前挑滴水）
    b.box(grp_west, "TS18 · 主立面女儿墙压顶", -0.05, 0.42, -0.04, C.TOWER_V0 + 0.02, C.PARAPET_TOP_Z, C.PARAPET_TOP_Z + 0.10, "concrete_trim")
    # 西南转角橙色包边折向南立面 0.78 m（从 u = WALL_THICK 起无缝衔接西端柱墩，杜绝共面 Z-fighting）
    b.box(grp_west, "TS18 · 西主立面暖橙砖墙体", C.WALL_THICK, 0.78, 0.0, C.WALL_THICK, 0.0, C.PARAPET_TOP_Z, "orange_tile")

    # 2–4 层全部 12 组大型组合窗
    for fi in (1, 2, 3):
        zf = C.FLOOR_ZS[fi]
        for idx_n2s, (v0, v1) in enumerate(C.BAYS_N2S):
            _add_west_window_bay(b, fi, idx_n2s, v0, v1, zf, rng)

    # =========================================================================
    # 4. 一楼西立面 4 大跨 + 深灰钢架悬挑门廊 + 可透视门厅大厅
    # =========================================================================
    grp_entry = "03 · 主入口门廊与首层门厅"

    # --- 4.1 第 1 跨（北起最左，靠近塔楼）：深灰框大玻璃落地窗 ---
    b1_v0, b1_v1 = C.BAYS_N2S[0]
    b.box(grp_entry, "TS18 · 首层西幕墙外框", 0.08, 0.22, b1_v0, b1_v1, 0.0, 0.45, "plinth_stone")
    b.box(grp_entry, "TS18 · 首层西幕墙外框", 0.10, 0.20, b1_v0, b1_v1, 0.45, 0.52, "dark_steel")
    b.box(grp_entry, "TS18 · 首层西幕墙外框", 0.10, 0.20, b1_v0, b1_v1, 3.60, 3.68, "dark_steel")
    b.box(grp_entry, "TS18 · 首层西幕墙外框", 0.10, 0.20, b1_v0, b1_v1, 2.95, 3.01, "dark_steel")
    for k in range(4):
        vv = b1_v0 + (b1_v1 - b1_v0) * k / 3.0
        b.box(grp_entry, "TS18 · 首层西幕墙外框", 0.10, 0.20, vv - 0.035, vv + 0.035, 0.45, 3.68, "dark_steel")
    b.box(grp_entry, "TS18 · 首层西幕墙玻璃", 0.14, 0.155, b1_v0 + 0.04, b1_v1 - 0.04, 0.52, 3.60, "glass_clear")
    b.box(grp_entry, "TS18 · 首层室内隔墙", 3.60, 3.82, b1_v0 - 0.20, b1_v1 + 0.20, C.LOBBY_FLOOR_Z, 4.28, "lobby_wall")

    # --- 4.2 第 2 跨（主入口！）：深灰钢架悬挑门廊 + 3 级石阶 + 黑色地垫 + 自动玻璃大门 + 可透视门厅 ---
    ev0, ev1 = C.ENTRY_V0, C.ENTRY_V1
    evc = C.ENTRY_VC
    cv0, cv1 = evc - 0.5 * C.CANOPY_W, evc + 0.5 * C.CANOPY_W
    # 悬挑深灰钢架雨棚顶（叠级线脚，对照 crop_ex4_entry.jpg）
    b.box(grp_entry, "TS18 · 主入口深灰钢架雨棚", -C.CANOPY_DEPTH, 0.06, cv0, cv1, C.CANOPY_SOFFIT_Z, C.CANOPY_TOP_Z, "dark_steel")
    b.box(grp_entry, "TS18 · 主入口深灰钢架雨棚", -C.CANOPY_DEPTH - 0.10, 0.06, cv0 - 0.08, cv1 + 0.08, C.CANOPY_TOP_Z - 0.12, C.CANOPY_TOP_Z + 0.06, "dark_steel")
    # 雨棚底面深灰铝格栅装饰条与 3 盏暖白嵌入式筒灯
    for gu in (-2.05, -1.65, -1.25, -0.85, -0.45):
        b.box(grp_entry, "TS18 · 门廊吊顶格栅", gu - 0.025, gu + 0.025, cv0 + 0.18, cv1 - 0.18, C.CANOPY_SOFFIT_Z - 0.05, C.CANOPY_SOFFIT_Z, "window_frame")
    for dv in (-1.8, 0.0, 1.8):
        b.cylinder(grp_entry, "TS18 · 门廊吊顶筒灯", (-1.15, evc + dv, C.CANOPY_SOFFIT_Z - 0.03), (-1.15, evc + dv, C.CANOPY_SOFFIT_Z + 0.01), 0.11, "ceiling_led", 14)

    # 门廊左右两侧各 4 根成排深灰方钢格栅立柱（精准还原 crop_ex4_entry.jpg 两侧竖列深灰钢柱序列！）
    for side in (-1, 1):
        pv = cv0 + 0.10 if side == -1 else cv1 - 0.10
        for pi in range(4):
            pu = -C.CANOPY_DEPTH + 0.12 + pi * 0.58
            b.box(grp_entry, "TS18 · 门廊深灰格栅立柱", pu - 0.075, pu + 0.075, pv - 0.075, pv + 0.075, 0.0, C.CANOPY_SOFFIT_Z, "dark_steel")
            # 柱脚钢板与螺栓底垫
            b.box(grp_entry, "TS18 · 门廊深灰格栅立柱", pu - 0.11, pu + 0.11, pv - 0.11, pv + 0.11, 0.0, 0.04, "window_frame")
        # 柱列顶部连系纵梁
        b.box(grp_entry, "TS18 · 门廊深灰格栅立柱", -C.CANOPY_DEPTH + 0.04, 0.02, pv - 0.08, pv + 0.08, C.CANOPY_SOFFIT_Z - 0.14, C.CANOPY_SOFFIT_Z, "dark_steel")

    # 门前 3 级花岗岩入口台阶 + 中央黑色防滑地垫（严格对照 crop_ex4_entry.jpg）
    step_v0, step_v1 = cv0 + 0.22, cv1 - 0.22
    step_d = 0.38
    for si in range(C.ENTRY_STEPS):
        sz0 = 0.0
        sz1 = (si + 1) * C.STEP_RISE
        su0 = -C.CANOPY_DEPTH + 0.25 + si * step_d
        su1 = 0.28
        b.box(grp_entry, "TS18 · 入口花岗岩三阶踏步", su0, su1, step_v0, step_v1, sz0, sz1, "granite_step")
        # 中央黑色防滑地垫逐级贴覆（宽 2.55 m，微高出石面 8 mm）
        b.box(grp_entry, "TS18 · 入口黑色防滑地垫", su0 + 0.01, su0 + step_d + (0.95 if si == 2 else 0.02), evc - 1.28, evc + 1.28, sz1, sz1 + 0.012, "entry_mat")

    # 主入口内缩橙砖门套 + 大面积高透自动玻璃大门（净宽 3.60 m，左右对称固定侧玻 + 上部亮窗）
    door_u = 0.18
    # 两侧门框立梃与门楣横框
    b.box(grp_entry, "TS18 · 主入口玻璃门框", door_u - 0.06, door_u + 0.08, ev0, ev1, C.LOBBY_FLOOR_Z + C.DOOR_CLEAR_H, 3.68, "dark_steel")
    b.box(grp_entry, "TS18 · 主入口玻璃门框", door_u - 0.06, door_u + 0.08, ev0, ev0 + 0.08, C.LOBBY_FLOOR_Z, 3.68, "dark_steel")
    b.box(grp_entry, "TS18 · 主入口玻璃门框", door_u - 0.06, door_u + 0.08, ev1 - 0.08, ev1, C.LOBBY_FLOOR_Z, 3.68, "dark_steel")
    # 两侧固定玻璃幕墙（ev0..evc-1.80, evc+1.80..ev1）
    for sv0, sv1 in ((ev0 + 0.08, evc - 0.5 * C.DOOR_CLEAR_W), (evc + 0.5 * C.DOOR_CLEAR_W, ev1 - 0.08)):
        b.box(grp_entry, "TS18 · 主入口玻璃门框", door_u - 0.04, door_u + 0.06, sv0, sv1, C.LOBBY_FLOOR_Z, C.LOBBY_FLOOR_Z + 0.10, "silver_alu")
        b.box(grp_entry, "TS18 · 主入口玻璃门框", door_u - 0.04, door_u + 0.06, sv0, sv1, C.LOBBY_FLOOR_Z + C.DOOR_CLEAR_H - 0.08, C.LOBBY_FLOOR_Z + C.DOOR_CLEAR_H, "silver_alu")
        b.box(grp_entry, "TS18 · 主入口玻璃门扇", door_u, door_u + 0.016, sv0, sv1, C.LOBBY_FLOOR_Z + 0.10, C.LOBBY_FLOOR_Z + C.DOOR_CLEAR_H - 0.08, "glass_door")
    # 上部高亮气窗玻璃（4 格）
    for k in range(4):
        tv0 = ev0 + 0.08 + (ev1 - ev0 - 0.16) * k / 4.0
        tv1 = ev0 + 0.08 + (ev1 - ev0 - 0.16) * (k + 1) / 4.0
        if k > 0:
            b.box(grp_entry, "TS18 · 主入口玻璃门框", door_u - 0.04, door_u + 0.06, tv0 - 0.025, tv0 + 0.025, C.LOBBY_FLOOR_Z + C.DOOR_CLEAR_H, 3.68, "dark_steel")
        b.box(grp_entry, "TS18 · 主入口玻璃门扇", door_u, door_u + 0.016, tv0 + 0.02, tv1 - 0.02, C.LOBBY_FLOOR_Z + C.DOOR_CLEAR_H, 3.62, "glass_door")
    # 双开无框玻璃大门（略微外开启 12 cm 留出中心迎宾感，配金属门夹与不锈钢圆管拉手！）
    # 注：保持主入口步行中心净宽 >= 3.2 m，这里将双扇移门设为感应滑开至两侧，方便室内透视与无障碍步行检验！
    for side in (-1, 1):
        dv0 = evc + side * (0.5 * C.DOOR_CLEAR_W - 0.18) - (0.90 if side == 1 else 0.0)
        dv1 = dv0 + 0.90
        # 实际把感应移门停在全开位（滑入固定侧玻外侧 4cm），露出 3.24 m 净空迎宾通道！
        leaf_v0 = (evc - 0.5 * C.DOOR_CLEAR_W - 0.82) if side == -1 else (evc + 0.5 * C.DOOR_CLEAR_W - 0.08)
        leaf_v1 = leaf_v0 + 0.90
        lu = door_u + 0.06
        b.box(grp_entry, "TS18 · 主入口玻璃门扇", lu, lu + 0.015, leaf_v0, leaf_v1, C.LOBBY_FLOOR_Z + 0.02, C.LOBBY_FLOOR_Z + C.DOOR_CLEAR_H - 0.08, "glass_door")
        b.box(grp_entry, "TS18 · 主入口玻璃门框", lu - 0.01, lu + 0.025, leaf_v0, leaf_v1, C.LOBBY_FLOOR_Z + 0.02, C.LOBBY_FLOOR_Z + 0.12, "silver_alu")
        b.box(grp_entry, "TS18 · 主入口玻璃门框", lu - 0.01, lu + 0.025, leaf_v0, leaf_v1, C.LOBBY_FLOOR_Z + C.DOOR_CLEAR_H - 0.16, C.LOBBY_FLOOR_Z + C.DOOR_CLEAR_H - 0.08, "silver_alu")
        # 竖向不锈钢拉手
        hv = leaf_v1 - 0.10 if side == -1 else leaf_v0 + 0.10
        b.cylinder(grp_entry, "TS18 · 主入口玻璃门框", (lu - 0.05, hv, C.LOBBY_FLOOR_Z + 0.85), (lu - 0.05, hv, C.LOBBY_FLOOR_Z + 1.55), 0.016, "silver_alu", 10)
        # 防撞腰带白线
        b.box(grp_entry, "TS18 · 主入口玻璃门框", lu - 0.004, lu + 0.018, leaf_v0 + 0.02, leaf_v1 - 0.02, C.LOBBY_FLOOR_Z + 1.15, C.LOBBY_FLOOR_Z + 1.21, "emblem_white")

    # --- 4.3 可透视一楼创客门厅大厅（纵深 u = 0.34 .. 9.60，Round 2 精装升级：暖木格栅、香槟金饰框、接待电脑与展厅陈设） ---
    lz0 = C.LOBBY_FLOOR_Z
    lz1 = 4.22
    # 两侧门厅墙体（留出后段穿廊开口）
    b.box(grp_entry, "TS18 · 首层室内隔墙", 0.34, 9.60, ev0 - 0.65, ev0 - 0.45, lz0, lz1, "lobby_wall")
    b.box(grp_entry, "TS18 · 首层室内隔墙", 0.34, 9.60, ev1 + 0.45, ev1 + 0.65, lz0, lz1, "lobby_wall")
    # 两侧文化展板灯箱框与暗金线条（抽象双创几何饰面，不臆造看不清的小字）
    for side in (-1, 1):
        wy = ev0 - 0.44 if side == -1 else ev1 + 0.44
        dy = 0.04 if side == -1 else -0.04
        for xu in (1.45, 3.65, 5.85):
            b.box(grp_entry, "TS18 · 门厅展示框与格栅", xu - 0.68, xu + 0.68, min(wy, wy + dy), max(wy, wy + dy), lz0 + 1.05, lz0 + 2.45, "dark_steel")
            b.box(grp_entry, "TS18 · 门厅展示框与格栅", xu - 0.62, xu + 0.62, min(wy + 0.5 * dy, wy + 1.2 * dy), max(wy + 0.5 * dy, wy + 1.2 * dy), lz0 + 1.11, lz0 + 2.39, "lobby_desk")
            # 等候区暖木长凳
            b.box(grp_entry, "TS18 · 门厅等候长凳", xu - 0.58, xu + 0.58, min(wy, wy + 10.5 * dy), max(wy, wy + 10.5 * dy), lz0 + 0.40, lz0 + 0.46, "lobby_wood")
            for dx in (-0.46, 0.46):
                b.box(grp_entry, "TS18 · 门厅等候长凳", xu + dx - 0.03, xu + dx + 0.03, min(wy, wy + 9.5 * dy), max(wy, wy + 9.5 * dy), lz0, lz0 + 0.40, "dark_steel")

    # 迎宾形象背景墙（距大门 5.8 m，深青绿护墙板 + 两侧暖木竖向木格栅 + 香槟金框线 + 洗墙顶灯槽）
    b.box(grp_entry, "TS18 · 门厅迎宾背景墙", 5.80, 6.08, evc - 2.35, evc + 2.35, lz0, lz1 - 0.12, "lobby_accent")
    b.box(grp_entry, "TS18 · 门厅迎宾背景墙", 5.76, 5.82, evc - 2.35, evc + 2.35, lz0, lz0 + 0.16, "silver_alu")
    # 背景墙左右暖木格栅装饰带（各 7 根竖木条）
    for side in (-1, 1):
        for k in range(7):
            gv = evc + side * (1.58 + k * 0.115)
            b.box(grp_entry, "TS18 · 门厅展示框与格栅", 5.74, 5.80, gv - 0.028, gv + 0.028, lz0 + 0.16, lz1 - 0.16, "lobby_wood")
    # 背景墙中央精致香槟金矩形饰框与上方暗藏洗墙灯带
    b.box(grp_entry, "TS18 · 门厅迎宾背景墙", 5.76, 5.80, evc - 1.32, evc + 1.32, lz0 + 1.45, lz0 + 1.49, "lobby_gold")
    b.box(grp_entry, "TS18 · 门厅迎宾背景墙", 5.76, 5.80, evc - 1.32, evc + 1.32, lz0 + 2.75, lz0 + 2.79, "lobby_gold")
    b.box(grp_entry, "TS18 · 门厅迎宾背景墙", 5.76, 5.80, evc - 1.32, evc - 1.28, lz0 + 1.45, lz0 + 2.79, "lobby_gold")
    b.box(grp_entry, "TS18 · 门厅迎宾背景墙", 5.76, 5.80, evc + 1.28, evc + 1.32, lz0 + 1.45, lz0 + 2.79, "lobby_gold")
    b.box(grp_entry, "TS18 · 门厅吊顶灯带", 5.56, 5.76, evc - 2.20, evc + 2.20, lz1 - 0.16, lz1 - 0.10, "ceiling_led")

    # 迎宾接待台（距大门 4.1 m，灰石台体 + 正面暖木镶板 + 悬浮踢脚暖光 + 台面显示器与折页架）
    b.box(grp_entry, "TS18 · 门厅迎宾接待台", 4.15, 4.88, evc - 1.60, evc + 1.60, lz0 + 0.12, lz0 + 0.98, "lobby_desk")
    b.box(grp_entry, "TS18 · 门厅迎宾接待台", 4.24, 4.88, evc - 1.54, evc + 1.54, lz0, lz0 + 0.12, "dark_steel")
    b.box(grp_entry, "TS18 · 门厅迎宾接待台", 4.10, 4.16, evc - 1.35, evc + 1.35, lz0 + 0.24, lz0 + 0.86, "lobby_wood")
    b.box(grp_entry, "TS18 · 门厅迎宾接待台", 4.06, 4.92, evc - 1.64, evc + 1.64, lz0 + 0.98, lz0 + 1.06, "granite_step")
    b.box(grp_entry, "TS18 · 门厅迎宾接待台", 4.14, 4.22, evc - 1.52, evc + 1.52, lz0 + 0.08, lz0 + 0.12, "ceiling_led")
    # 接待台面双电脑屏与桌面资料架
    for mv in (evc - 0.52, evc + 0.48):
        b.box(grp_entry, "TS18 · 门厅迎宾接待台", 4.54, 4.60, mv - 0.24, mv + 0.24, lz0 + 1.18, lz0 + 1.48, "dark_steel")
        b.box(grp_entry, "TS18 · 门厅迎宾接待台", 4.52, 4.62, mv - 0.06, mv + 0.06, lz0 + 1.06, lz0 + 1.18, "silver_alu")
    # 接待台两侧室内陶瓷花盆与绿植
    for side in (-1, 1):
        pv = evc + side * 2.02
        b.cylinder(grp_entry, "TS18 · 门厅迎宾接待台", (4.55, pv, lz0), (4.55, pv, lz0 + 0.46), 0.19, "emblem_white", 14)
        for lk in range(10):
            ang = lk * math.tau / 10.0
            b.beam(
                grp_entry, "TS18 · 门厅室内绿植",
                (4.55, pv, lz0 + 0.44),
                (4.55 + 0.24 * math.cos(ang), pv + 0.24 * math.sin(ang), lz0 + 0.88 + 0.10 * (lk % 2)),
                0.085, 0.015, "shrub_bright",
            )

    # 门厅左右对称结构方柱（带香槟金柱脚踢脚线）
    for side in (-1, 1):
        for cu in (2.55, 7.80):
            b.box(grp_entry, "TS18 · 门厅室内方柱", cu, cu + 0.48, evc + side * 2.55 - 0.24, evc + side * 2.55 + 0.24, lz0, lz1, "lobby_wall")
            b.box(grp_entry, "TS18 · 门厅室内方柱", cu - 0.01, cu + 0.49, evc + side * 2.55 - 0.25, evc + side * 2.55 + 0.25, lz0, lz0 + 0.14, "dark_steel")
    # 门厅深处后墙（封底防穿帮）
    b.box(grp_entry, "TS18 · 首层室内隔墙", 9.60, 9.85, ev0 - 0.65, ev1 + 0.65, lz0, lz1, "lobby_wall")
    # 门厅深灰铝方通格栅吊顶与均匀发光条形灯带
    for lu in (1.10, 2.05, 3.00, 3.95, 4.90, 6.60, 7.80):
        b.box(grp_entry, "TS18 · 门厅吊顶灯带", lu - 0.04, lu + 0.04, ev0 - 0.42, ev1 + 0.42, lz1 - 0.12, lz1 - 0.02, "dark_steel")
    for lu in (1.55, 3.45, 5.30, 7.20):
        b.box(grp_entry, "TS18 · 门厅吊顶灯带", lu - 0.14, lu + 0.14, evc - 2.10, evc + 2.10, lz1 - 0.07, lz1, "ceiling_led")

    # --- 4.4 第 3 跨（入口右侧）：大面通透落地玻璃幕墙 + 白色室内展墙 ---
    b3_v0, b3_v1 = C.BAYS_N2S[2]
    b.box(grp_entry, "TS18 · 首层西幕墙外框", 0.08, 0.22, b3_v0, b3_v1, 0.0, 0.42, "plinth_stone")
    b.box(grp_entry, "TS18 · 首层西幕墙外框", 0.10, 0.20, b3_v0, b3_v1, 0.42, 0.48, "dark_steel")
    b.box(grp_entry, "TS18 · 首层西幕墙外框", 0.10, 0.20, b3_v0, b3_v1, 3.60, 3.68, "dark_steel")
    b.box(grp_entry, "TS18 · 首层西幕墙外框", 0.10, 0.20, b3_v0, b3_v1, 2.95, 3.01, "dark_steel")
    for k in range(4):
        vv = b3_v0 + (b3_v1 - b3_v0) * k / 3.0
        b.box(grp_entry, "TS18 · 首层西幕墙外框", 0.10, 0.20, vv - 0.035, vv + 0.035, 0.42, 3.68, "dark_steel")
    b.box(grp_entry, "TS18 · 首层西幕墙玻璃", 0.14, 0.155, b3_v0 + 0.04, b3_v1 - 0.04, 0.48, 3.60, "glass_clear")
    # 窗内偏右侧可见大片亮白展板墙（实拍见 extra_4.jpg 一楼第 3 跨）
    b.box(grp_entry, "TS18 · 首层室内隔墙", 0.95, 1.15, b3_v0 + 0.20, b3_v1 - 0.85, C.LOBBY_FLOOR_Z, 3.95, "lobby_wall")

    # --- 4.5 第 4 跨（最南端，黄蜡石背后）：竖向百叶/金属格栅幕墙 + 右缘深蓝框架（对照 crop_ex4_stone.jpg） ---
    b4_v0, b4_v1 = C.BAYS_N2S[3]
    b.box(grp_entry, "TS18 · 首层四跨金属竖帘", 0.10, 0.22, b4_v0, b4_v1, 0.12, 3.68, "dark_steel")
    # 30 道细密蓝灰竖向金属帘片（复原 crop_ex4_stone.jpg 清晰竖条纹）
    n_ribs = 28
    for r in range(n_ribs):
        rv = b4_v0 + 0.08 + (b4_v1 - b4_v0 - 0.16) * (r + 0.5) / n_ribs
        b.box(grp_entry, "TS18 · 首层四跨金属竖帘", 0.08, 0.16, rv - 0.045, rv + 0.045, 0.18, 3.60, "shutter_grey")
    # 右端深蓝饰框（对照 crop_ex4_stone.jpg 右边清晰蓝色线条框）
    b.box(grp_entry, "TS18 · 四跨右缘蓝框", -0.04, 0.06, -0.02, 0.08, 0.0, 4.18, "blue_frame")
    b.box(grp_entry, "TS18 · 四跨右缘蓝框", -0.04, 0.06, 0.0, 1.04, 4.10, 4.20, "blue_frame")

    # =========================================================================
    # 5. 南立面（66.29 m 浅灰白色长立面，实证见 paper_215.jpg / crop_215_bldg.jpg）
    # =========================================================================
    grp_side = "04 · 南东北三面外墙与屋顶"
    # 南墙从 u = 0.78 到 L_SOUTH = 66.289，分为 10 大跨（每跨约 6.55 m）
    south_u0 = 0.78
    south_u1 = C.L_SOUTH
    n_south_bays = 10
    s_pier_w = 0.88
    s_bay_w = (south_u1 - south_u0 - (n_south_bays + 1) * s_pier_w) / n_south_bays

    # 南立面 11 根通高浅灰白柱墩
    for i in range(n_south_bays + 1):
        pu0 = south_u0 + i * (s_bay_w + s_pier_w)
        pu1 = pu0 + s_pier_w
        b.box(grp_side, "TS18 · 南立面浅灰白墙体", pu0, pu1, 0.0, C.WALL_THICK, 0.0, C.PARAPET_TOP_Z, "side_white")

    # 南立面各跨层间实墙 + 4 层横向窗带 + 层间挑檐腰线
    for i in range(n_south_bays):
        bu0 = south_u0 + s_pier_w + i * (s_bay_w + s_pier_w)
        bu1 = bu0 + s_bay_w
        # 首层窗下实墙
        b.box(grp_side, "TS18 · 南立面浅灰白墙体", bu0, bu1, 0.0, C.WALL_THICK, 0.0, 1.15, "side_white")
        # 1 层窗带 (1.15 .. 3.65)
        _add_side_window_band(b, grp_side, "TS18 · 南立面", (bu0, 0.0), (bu1, 0.0), 1.15, 3.65, 4, inward_side=1.0)
        b.box(grp_side, "TS18 · 南立面浅灰白墙体", bu0, bu1, 0.0, C.WALL_THICK, 3.65, C.FLOOR_ZS[1] + C.WIN_SILL_H, "side_white")
        for fi in (1, 2, 3):
            zf = C.FLOOR_ZS[fi]
            wz0 = zf + C.WIN_SILL_H
            wz1 = wz0 + C.WIN_HEIGHT
            _add_side_window_band(b, grp_side, "TS18 · 南立面", (bu0, 0.0), (bu1, 0.0), wz0, wz1, 5, inward_side=1.0)
            z_next = C.FLOOR_ZS[fi + 1] + C.WIN_SILL_H if fi < 3 else C.PARAPET_TOP_Z
            b.box(grp_side, "TS18 · 南立面浅灰白墙体", bu0, bu1, 0.0, C.WALL_THICK, wz1, z_next, "side_white")

    # 南立面连续水平灰白压顶与层间挑线（强化 crop_215_bldg.jpg 清晰横向线条）
    for lz in (4.35, 8.15, 11.95, 15.80):
        b.box(grp_side, "TS18 · 侧立面层间腰线", south_u0, south_u1 + 0.05, -0.07, 0.06, lz, lz + 0.14, "concrete_trim")
    b.box(grp_side, "TS18 · 侧立面女儿墙压顶", south_u0 - 0.04, south_u1 + 0.06, -0.06, 0.42, C.PARAPET_TOP_Z, C.PARAPET_TOP_Z + 0.10, "concrete_trim")

    # 南立面西起第 3 跨 2/3 层间青蓝色挑檐标识块（对照 crop_215_bldg.jpg 右侧外墙可见青蓝横条！）
    tb_u0 = south_u0 + s_pier_w + 2 * (s_bay_w + s_pier_w)
    b.box(grp_side, "TS18 · 南立面青蓝挑檐牌", tb_u0 - 0.15, tb_u0 + s_bay_w + 0.15, -0.22, 0.02, 7.65, 8.65, "teal_banner")
    # 南立面外墙穿插几台空调外机（贴合真实使用面貌）
    for ac_bay, ac_fi in ((1, 1), (4, 2), (6, 1), (8, 2)):
        au = south_u0 + s_pier_w + ac_bay * (s_bay_w + s_pier_w) + 0.5 * s_bay_w
        _add_ac_unit(b, grp_side, "TS18 · 南立面空调外机", au, 0.0, C.FLOOR_ZS[ac_fi] + 0.12, facing="SOUTH")

    # =========================================================================
    # 6. 北立面（84.71 m，面向 14 栋）与东斜立面（38.31 m，沿 -118.04° 斜切）
    #    说明：未有近景正拍，严格沿用南立面已证实的浅灰白框架与连续窗带模数，不臆造招牌或入口。
    # =========================================================================
    # 6.1 北立面（u = TOWER_U1 .. L_NORTH，v = WEST_WIDTH）
    north_u0 = C.TOWER_U1
    north_u1 = C.L_NORTH
    n_north_bays = 12
    n_pier_w = 0.88
    n_bay_w = (north_u1 - north_u0 - (n_north_bays + 1) * n_pier_w) / n_north_bays
    vn = C.WEST_WIDTH
    for i in range(n_north_bays + 1):
        pu0 = north_u0 + i * (n_bay_w + n_pier_w)
        pu1 = pu0 + n_pier_w
        b.box(grp_side, "TS18 · 北立面浅灰白墙体", pu0, pu1, vn - C.WALL_THICK, vn, 0.0, C.PARAPET_TOP_Z, "side_white")
    for i in range(n_north_bays):
        bu0 = north_u0 + n_pier_w + i * (n_bay_w + n_pier_w)
        bu1 = bu0 + n_bay_w
        b.box(grp_side, "TS18 · 北立面浅灰白墙体", bu0, bu1, vn - C.WALL_THICK, vn, 0.0, 1.15, "side_white")
        _add_side_window_band(b, grp_side, "TS18 · 北立面", (bu1, vn), (bu0, vn), 1.15, 3.65, 4, inward_side=1.0)
        b.box(grp_side, "TS18 · 北立面浅灰白墙体", bu0, bu1, vn - C.WALL_THICK, vn, 3.65, C.FLOOR_ZS[1] + C.WIN_SILL_H, "side_white")
        for fi in (1, 2, 3):
            zf = C.FLOOR_ZS[fi]
            wz0, wz1 = zf + C.WIN_SILL_H, zf + C.WIN_SILL_H + C.WIN_HEIGHT
            _add_side_window_band(b, grp_side, "TS18 · 北立面", (bu1, vn), (bu0, vn), wz0, wz1, 5, inward_side=1.0)
            z_next = C.FLOOR_ZS[fi + 1] + C.WIN_SILL_H if fi < 3 else C.PARAPET_TOP_Z
            b.box(grp_side, "TS18 · 北立面浅灰白墙体", bu0, bu1, vn - C.WALL_THICK, vn, wz1, z_next, "side_white")
    for lz in (4.35, 8.15, 11.95, 15.80):
        b.box(grp_side, "TS18 · 侧立面层间腰线", north_u0, north_u1 + 0.04, vn - 0.06, vn + 0.07, lz, lz + 0.14, "concrete_trim")
    b.box(grp_side, "TS18 · 侧立面女儿墙压顶", north_u0 - 0.04, north_u1 + 0.06, vn - 0.42, vn + 0.06, C.PARAPET_TOP_Z, C.PARAPET_TOP_Z + 0.10, "concrete_trim")

    # 6.2 东斜立面（SE -> NE，长 38.310 m，分 6 跨）
    p_se = (C.L_SOUTH, 0.0)
    p_ne = (C.L_NORTH, C.WEST_WIDTH)
    e_len = math.hypot(p_ne[0] - p_se[0], p_ne[1] - p_se[1])
    etx, ety = (p_ne[0] - p_se[0]) / e_len, (p_ne[1] - p_se[1]) / e_len

    def ept(s: float) -> tuple[float, float]:
        return (p_se[0] + etx * s, p_se[1] + ety * s)

    n_ebays = 6
    e_pier_w = 0.92
    e_bay_w = (e_len - (n_ebays + 1) * e_pier_w) / n_ebays
    for i in range(n_ebays + 1):
        s0 = i * (e_bay_w + e_pier_w)
        b.quad_wall(grp_side, "TS18 · 东斜立面浅灰白墙体", ept(s0), ept(s0 + e_pier_w), C.WALL_THICK, 0.0, C.PARAPET_TOP_Z, "side_white", inward_side=1.0)
    for i in range(n_ebays):
        s0 = e_pier_w + i * (e_bay_w + e_pier_w)
        s1 = s0 + e_bay_w
        b.quad_wall(grp_side, "TS18 · 东斜立面浅灰白墙体", ept(s0), ept(s1), C.WALL_THICK, 0.0, 1.15, "side_white", inward_side=1.0)
        _add_side_window_band(b, grp_side, "TS18 · 东斜立面", ept(s0), ept(s1), 1.15, 3.65, 4, inward_side=1.0)
        b.quad_wall(grp_side, "TS18 · 东斜立面浅灰白墙体", ept(s0), ept(s1), C.WALL_THICK, 3.65, C.FLOOR_ZS[1] + C.WIN_SILL_H, "side_white", inward_side=1.0)
        for fi in (1, 2, 3):
            zf = C.FLOOR_ZS[fi]
            wz0, wz1 = zf + C.WIN_SILL_H, zf + C.WIN_SILL_H + C.WIN_HEIGHT
            _add_side_window_band(b, grp_side, "TS18 · 东斜立面", ept(s0), ept(s1), wz0, wz1, 5, inward_side=1.0)
            z_next = C.FLOOR_ZS[fi + 1] + C.WIN_SILL_H if fi < 3 else C.PARAPET_TOP_Z
            b.quad_wall(grp_side, "TS18 · 东斜立面浅灰白墙体", ept(s0), ept(s1), C.WALL_THICK, wz1, z_next, "side_white", inward_side=1.0)
    b.quad_wall(grp_side, "TS18 · 侧立面女儿墙压顶", ept(-0.05), ept(e_len + 0.05), 0.48, C.PARAPET_TOP_Z, C.PARAPET_TOP_Z + 0.10, "concrete_trim", inward_side=1.0)

    # 屋顶东侧辅助楼梯出顶间（带检修门、百叶窗与檐口压顶）+ 屋面泛水、检修步道与克制空调机群（对照 paper_267.jpg）
    rz = C.FLOOR_ZS[4] + 0.06
    b.box(grp_side, "TS18 · 屋顶东侧梯间", 56.0, 62.5, 14.5, 19.8, C.FLOOR_ZS[4], C.FLOOR_ZS[4] + 2.65, "side_white")
    b.box(grp_side, "TS18 · 屋顶东侧梯间", 55.85, 62.65, 14.35, 19.95, C.FLOOR_ZS[4] + 2.65, C.FLOOR_ZS[4] + 2.80, "concrete_trim")
    # 梯间西侧防火检修门与百叶窗
    b.box(grp_side, "TS18 · 屋顶东侧梯间", 55.90, 56.06, 16.45, 17.65, rz, rz + 2.08, "dark_steel")
    b.box(grp_side, "TS18 · 屋顶东侧梯间", 57.60, 60.80, 14.42, 14.58, rz + 1.30, rz + 2.15, "window_frame")
    # 屋顶横向防水卷材分格压条与屋面检修石板步道
    for wu in range(10, 68, 8):
        ev_max = C.WEST_WIDTH - 0.55
        b.box(grp_side, "TS18 · 屋面泛水与检修道", wu - 0.08, wu + 0.08, 0.55, ev_max, rz, rz + 0.05, "concrete_trim")
    # 屋面检修走道（连接西塔楼至东侧梯间）
    b.box(grp_side, "TS18 · 屋面泛水与检修道", C.TOWER_U1, 56.0, 16.20, 17.90, rz, rz + 0.07, "granite_step")
    b.box(grp_side, "TS18 · 屋面泛水与检修道", 11.0, 12.6, 17.90, C.TOWER_V0 + 2.5, rz, rz + 0.07, "granite_step")
    # 屋面克制设备（4 座通风帽 + 2 组室外多联机空调主机，带减震底座）
    for vu, vv in ((22.0, 12.5), (34.0, 12.5), (46.0, 12.5), (46.0, 22.0)):
        b.box(grp_side, "TS18 · 屋顶通风帽与机组", vu - 0.42, vu + 0.42, vv - 0.42, vv + 0.42, rz, rz + 0.58, "concrete_trim")
        b.box(grp_side, "TS18 · 屋顶通风帽与机组", vu - 0.54, vu + 0.54, vv - 0.54, vv + 0.54, rz + 0.58, rz + 0.72, "silver_alu")
    for mu in (26.5, 29.5, 39.5, 42.5):
        b.box(grp_side, "TS18 · 屋顶通风帽与机组", mu - 0.65, mu + 0.65, 23.0, 24.4, rz, rz + 0.14, "concrete_trim")
        b.box(grp_side, "TS18 · 屋顶通风帽与机组", mu - 0.58, mu + 0.58, 23.1, 24.3, rz + 0.14, rz + 1.55, "ac_body")
        b.box(grp_side, "TS18 · 屋顶通风帽与机组", mu - 0.48, mu + 0.48, 23.2, 24.2, rz + 1.55, rz + 1.62, "ac_grille")
    # 屋面落水管（四角立管落地）
    for du, dv in ((0.45, -0.08), (C.L_SOUTH - 0.5, -0.08), (C.TOWER_U1 + 0.4, C.WEST_WIDTH + 0.08), (C.L_NORTH - 0.8, C.WEST_WIDTH + 0.08)):
        b.cylinder(grp_side, "TS18 · 外墙排水立管", (du, dv, -3.2), (du, dv, C.PARAPET_TOP_Z - 0.2), 0.055, "silver_alu", 10)

    # =========================================================================
    # 7. 全周界坡地接地台基、入口西平台与沿墙衔接石阶（严格消化 R74.4 高差，零悬空/零侵占校道）
    # =========================================================================
    grp_site = "05 · 接地台基与西侧衔接石阶"
    Z_DEEP = -5.60  # 局部 -5.60 m = 世界 -1.07 m，低于四周全部 R74.4 地形（最低 -0.85 m）

    # 7.1 整栋建筑下方实体坡地基座（严密扎入 R74.4 地形）
    poly_plinth = [
        (-0.26, -0.16),
        (C.L_SOUTH + 0.16, -0.16),
        (C.L_NORTH + 0.16, C.WEST_WIDTH + 0.16),
        (-0.26, C.WEST_WIDTH + 0.16),
    ]
    b.prism(grp_site, "TS18 · 主体坡地挡土基座", poly_plinth, Z_DEEP, 0.0, "plinth_stone")
    # 勒脚压顶石沿
    b.prism(
        grp_site, "TS18 · 台基压顶石边",
        [(-0.34, -0.24), (C.L_SOUTH + 0.24, -0.24), (C.L_NORTH + 0.24, C.WEST_WIDTH + 0.24), (-0.34, C.WEST_WIDTH + 0.24)],
        -0.18, 0.0, "granite_step",
    )

    # 7.2 西正立面门前宽平台（u = -2.45 .. 0.00，v = 0.45 .. 33.40；南端切角退让避开 SW 既有树干 (1052.18, -685.51) >= 1.25 m！）
    plat_u0 = -2.45
    plat_poly = [
        (-1.85, 0.35),
        (0.02, 0.35),
        (0.02, C.WEST_WIDTH - 0.15),
        (plat_u0, C.WEST_WIDTH - 0.15),
        (plat_u0, 1.85),
    ]
    plat_cap = [
        (-1.91, 0.29),
        (0.05, 0.29),
        (0.05, C.WEST_WIDTH - 0.09),
        (plat_u0 - 0.06, C.WEST_WIDTH - 0.09),
        (plat_u0 - 0.06, 1.80),
    ]
    b.prism(grp_site, "TS18 · 西门前入口平台基座", plat_poly, Z_DEEP, -0.14, "plinth_stone")
    b.prism(grp_site, "TS18 · 西门前花岗岩平台面", plat_cap, -0.14, 0.0, "granite_step")

    # 平台临边不锈钢护栏（除主入口向西侧阶梯开口段外，均设安全护栏，高度 1.05 m）
    def add_railing(v_start: float, v_end: float, u_pos: float, z_lvl: float = 0.0):
        if v_end <= v_start + 0.4:
            return
        n_posts = max(2, int(round((v_end - v_start) / 1.45)) + 1)
        for k in range(n_posts):
            vv = v_start + (v_end - v_start) * k / (n_posts - 1)
            b.cylinder(grp_site, "TS18 · 平台不锈钢护栏", (u_pos, vv, z_lvl), (u_pos, vv, z_lvl + 1.05), 0.024, "silver_alu", 10)
            b.box(grp_site, "TS18 · 平台不锈钢护栏", u_pos - 0.055, u_pos + 0.055, vv - 0.055, vv + 0.055, z_lvl, z_lvl + 0.025, "dark_steel")
        for rh, rr in ((1.05, 0.030), (0.62, 0.016), (0.28, 0.016)):
            b.cylinder(grp_site, "TS18 · 平台不锈钢护栏", (u_pos, v_start, z_lvl + rh), (u_pos, v_end, z_lvl + rh), rr, "silver_alu", 10)

    # 沿墙双跑对称衔接室外石阶：
    # 位置在 u ∈ [-4.95, -2.75]（宽 2.20 m，距西侧校道东缘 u = -5.85 保持 >= 0.90 m 退让！绝不侵入校道与原有 R57 停车位！）
    # 主入口平台向外延伸一个中间出发平台 v ∈ [14.80, 20.30] (正对入口中心 ENTRY_VC = 17.56)，
    # 向北（v: 20.30 -> 28.80）和向南（v: 14.80 -> 6.30）对称各降 28 级花岗岩踏步，
    # 每级高 0.172 m，总降 4.816 m，从 z = 0.00 (世界 4.530 m) 精准平稳降至 z = -4.816 m (世界 -0.286 m，正接西侧草带与道路东缘标高！)
    # 同时南段止于 v = 6.30（离 SW 树干 v = -0.16 超过 6.4 米，100% 避开树干！）
    st_u0, st_u1 = -4.95, plat_u0
    mid_v0, mid_v1 = C.ENTRY_VC - 2.75, C.ENTRY_VC + 2.75  # 14.81 .. 20.31
    # 出发休息平台
    b.box(grp_site, "TS18 · 西侧阶梯台基", st_u0, st_u1 + 0.04, mid_v0, mid_v1, Z_DEEP, -0.14, "plinth_stone")
    b.box(grp_site, "TS18 · 西侧衔接石阶", st_u0 - 0.05, st_u1 + 0.04, mid_v0 - 0.05, mid_v1 + 0.05, -0.14, 0.0, "granite_step")
    add_railing(mid_v0, mid_v1, st_u0 + 0.08, 0.0)
    # 主平台左右侧外沿护栏（南段起自 v=1.95 避让切角）
    add_railing(1.95, mid_v0 - 0.08, plat_u0 + 0.08, 0.0)
    add_railing(mid_v1 + 0.08, C.WEST_WIDTH - 0.30, plat_u0 + 0.08, 0.0)

    # 南、北两翼下行花岗岩室外台阶（Round 3 精准平接既有西侧白色人行道顶标高：
    # 南端 Y≈-678 处人行道顶约 +0.32 m -> 24 级 (z = -4.104 m, 世界 +0.426 m，一步顺接路缘不积水)；
    # 北端 Y≈-656 处人行道顶约 -0.42 m -> 29 级 (z = -4.959 m, 世界 -0.429 m，平齐人行道！)）
    tread = 0.30
    rise = 0.171
    for direction, n_steps in ((-1, 24), (1, 29)):
        # direction = -1 向南(v 减小)，+1 向北(v 增大)
        v_start = mid_v0 if direction == -1 else mid_v1
        for si in range(n_steps):
            zt = -(si + 1) * rise
            va = v_start + direction * (si * tread)
            vb = v_start + direction * ((si + 1) * tread)
            vv0, vv1 = min(va, vb), max(va, vb)
            b.box(grp_site, "TS18 · 西侧阶梯台基", st_u0 + 0.04, st_u1, vv0, vv1, Z_DEEP, zt - 0.08, "plinth_stone")
            b.box(grp_site, "TS18 · 西侧衔接石阶", st_u0, st_u1 + 0.02, vv0, vv1 + (0.02 if direction == -1 else 0.0), zt - 0.08, zt, "granite_step")
        # 底部落地平台（红灰拼砖带花岗岩收边，精准顺接西侧人行道，绝不伸出路牙）
        v_end = v_start + direction * (n_steps * tread)
        z_bot = -n_steps * rise
        lv0, lv1 = sorted((v_end, v_end + direction * 1.65))
        b.box(grp_site, "TS18 · 西侧阶梯台基", st_u0 - 0.65, st_u1, lv0, lv1, Z_DEEP, z_bot - 0.10, "plinth_stone")
        b.box(grp_site, "TS18 · 西侧衔接石阶", st_u0 - 0.70, st_u1 + 0.02, lv0, lv1, z_bot - 0.10, z_bot, "plaza_red")
        # 落地平台外端花岗岩挡土小侧沿（收住斜草坡边缘，避免草皮直切砖面）
        curb_v0, curb_v1 = (lv0, lv0 + 0.16) if direction == -1 else (lv1 - 0.16, lv1)
        b.box(grp_site, "TS18 · 西侧衔接石阶", st_u0 - 0.70, st_u1 + 0.02, curb_v0, curb_v1, z_bot, z_bot + 0.22, "granite_step")
        # 外侧倾斜栏杆扶手：在末级台阶精准设收口立柱并垂直落地，杜绝悬空伸出！
        v_top_r = v_start
        v_bot_r = v_end
        b.cylinder(grp_site, "TS18 · 阶梯不锈钢扶手", (st_u0 + 0.08, v_top_r, 1.05), (st_u0 + 0.08, v_bot_r, z_bot + 1.05), 0.030, "silver_alu", 10)
        b.cylinder(grp_site, "TS18 · 阶梯不锈钢扶手", (st_u0 + 0.08, v_top_r, 0.58), (st_u0 + 0.08, v_bot_r, z_bot + 0.58), 0.016, "silver_alu", 10)
        post_steps = list(range(0, n_steps, 5)) + [n_steps]
        for k in post_steps:
            vv = v_start + direction * (k * tread)
            zz = -k * rise
            b.cylinder(grp_site, "TS18 · 阶梯不锈钢扶手", (st_u0 + 0.08, vv, zz), (st_u0 + 0.08, vv, zz + 1.05), 0.022, "silver_alu", 10)
            b.box(grp_site, "TS18 · 阶梯不锈钢扶手", st_u0 + 0.03, st_u0 + 0.13, vv - 0.05, vv + 0.05, zz, zz + 0.025, "dark_steel")

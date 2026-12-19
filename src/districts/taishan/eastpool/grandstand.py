# SPDX-License-Identifier: GPL-3.0-only
"""泰山 TS-010（东区游泳池更衣室与西侧三段阶梯看台，表列 2,620 m²）可编辑建筑构建（Round 2 精细返修版）。

建筑形体与构造核对自澎湃 2022 华农导览图 271（271_grandstand_crop / 271_zoom_center / 271_sw_entry_crop）
及校园建设整体提升工程项目建议书表 3-8 第 164 项（2005 年建，2,620.00 m²）。
"""
from __future__ import annotations
import math
import config as C
from geom import Builder


def _add_tubular_railing(
    b: Builder,
    grp: str,
    name: str,
    p0: tuple[float, float, float],
    p1: tuple[float, float, float],
    height: float = 0.92,
    post_step: float = 1.90,
    mat: str = "steel_white",
):
    """三横杆白色烤漆钢管看台安全护栏（带实心底板与立柱）。"""
    dx, dy, dz = p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]
    horiz = math.hypot(dx, dy)
    if horiz < 0.05:
        return
    n_seg = max(1, int(round(horiz / post_step)))
    for frac, r in ((1.00, 0.024), (0.64, 0.015), (0.32, 0.015)):
        a = (p0[0], p0[1], p0[2] + height * frac)
        c = (p1[0], p1[1], p1[2] + height * frac)
        b.cylinder(grp, name, a, c, r, mat, segments=8)
    for i in range(n_seg + 1):
        t = i / n_seg
        px = p0[0] + dx * t
        py = p0[1] + dy * t
        pz = p0[2] + dz * t
        b.cylinder(grp, name, (px, py, pz), (px, py, pz + height), 0.020, mat, segments=8)
        b.box(grp, name, px - 0.045, px + 0.045, py - 0.045, py + 0.045, pz - 0.01, pz + 0.02, mat)


def _build_lower_changing_rooms(b: Builder):
    """底层更衣室核心结构、临池退进柱廊、高侧百叶通气窗与中央青蓝瓷砖入池门厅。"""
    grp = "01 · TS010 更衣室底层与门厅"

    # 1. 底层核心封底与防潮基座（深埋至 FOOTING_BOTTOM_Z = -0.85，世界 Z = 2.20 m）
    b.box(
        grp, "TS10 · 更衣室结构底座与封底",
        C.GS_U_BACK, C.GS_U_FRONT - 0.15, C.GS_V0, C.GS_V1,
        C.FOOTING_BOTTOM_Z, 0.04, "concrete_dark",
    )

    # 2. 更衣室实墙体壳（藏于看台斜板下方，u ∈ [0.60, 14.35]，留出中央门厅宽洞口）
    b.box(grp, "TS10 · 更衣室主体墙体", 0.60, 14.40, C.GS_V0 + 0.25, C.PORTAL_V0 + 0.30, 0.04, 2.48, "wall_white_plaster")
    b.box(grp, "TS10 · 更衣室主体墙体", 0.60, 14.40, C.PORTAL_V1 - 0.30, C.GS_V1 - 0.25, 0.04, 2.48, "wall_white_plaster")
    b.box(grp, "TS10 · 更衣室主体墙体", 0.60, 12.10, C.PORTAL_V0 + 0.30, C.PORTAL_V1 - 0.30, 0.04, 2.48, "wall_white_plaster")

    # 3. 临池底层凹廊柱列与防潮墙脚（勒脚退入 u=14.40..14.62，使前方白色结构方柱与通廊阴影真实可读！）
    for v_start, v_end in ((C.GS_V0 + 0.4, C.PORTAL_V0 - 0.2), (C.PORTAL_V1 + 0.2, C.GS_V1 - 0.4)):
        b.box(grp, "TS10 · 底层防潮勒脚", 14.38, 14.62, v_start, v_end, 0.0, 0.72, "concrete_dark")
        # 凹廊阴影内侧池岸走道暗地面（略退于临池大砖）
        b.box(grp, "TS10 · 底层凹廊地坪", 14.60, 16.08, v_start, v_end, 0.0, 0.04, "concrete_trim")
        # 临池柱列（每 ~4.6 m 一根白方柱承托下看台悬挑前梁，在 271 图中清晰可见柱间深阴影）
        n_cols = max(2, int((v_end - v_start) / 4.6))
        for i in range(n_cols + 1):
            vc = v_start + (v_end - v_start) * i / n_cols
            b.box(grp, "TS10 · 临池结构柱列", 15.65, 16.06, vc - 0.20, vc + 0.20, 0.0, 1.35, "wall_white_plaster")
            # 柱脚防潮石靴
            b.box(grp, "TS10 · 临池结构柱列", 15.63, 16.08, vc - 0.22, vc + 0.22, 0.0, 0.14, "concrete_dark")

    # 4. 中央更衣室入池门厅（对照 271_zoom_center.jpg：白色凸出门框 + 平檐雨棚 + 青蓝釉面砖门廊 + 敞开双玻门与推拉把手）
    pv0, pv1, pvc = C.PORTAL_V0, C.PORTAL_V1, C.PORTAL_VC
    b.box(grp, "TS10 · 中央更衣室入池门框", 15.30, 17.05, pv0, pv0 + 0.72, 0.0, 2.98, "wall_white_plaster")
    b.box(grp, "TS10 · 中央更衣室入池门框", 15.30, 17.05, pv1 - 0.72, pv1, 0.0, 2.98, "wall_white_plaster")
    b.box(grp, "TS10 · 中央更衣室入池门框", 14.40, 17.12, pv0, pv1, 2.50, 2.98, "wall_white_plaster")
    # 门顶压边线条与凸出平雨棚（底净高 2.38 m 无障碍）
    b.box(grp, "TS10 · 中央门厅雨棚眉檐", 17.05, 17.85, pv0 + 0.50, pv1 - 0.50, 2.38, 2.56, "wall_white_plaster")
    b.box(grp, "TS10 · 中央门厅雨棚眉檐", 14.40, 17.18, pv0 - 0.05, pv1 + 0.05, 2.95, 3.05, "concrete_trim")
    # 门框两侧阶梯状收口短墙
    b.box(grp, "TS10 · 中央更衣室入池门框", 16.05, 16.50, pv0 - 0.45, pv0, 0.0, 1.95, "wall_white_plaster")
    b.box(grp, "TS10 · 中央更衣室入池门框", 16.05, 16.50, pv1, pv1 + 0.45, 0.0, 1.95, "wall_white_plaster")

    # 青蓝釉面瓷砖门廊内壁（带细腻砖缝）
    iv0, iv1 = pv0 + 0.72, pv1 - 0.72
    b.box(grp, "TS10 · 门厅青蓝瓷砖内壁", 12.10, 16.45, iv0, iv0 + 0.14, 0.04, 2.48, "teal_tile")
    b.box(grp, "TS10 · 门厅青蓝瓷砖内壁", 12.10, 16.45, iv1 - 0.14, iv1, 0.04, 2.48, "teal_tile")
    b.box(grp, "TS10 · 门厅青蓝瓷砖内壁", 12.10, 12.28, iv0, iv1, 0.04, 2.48, "teal_tile")
    # 门厅浅灰防滑地砖与洗脚浸池浅蓝槽
    b.box(grp, "TS10 · 门厅地面与洗脚槽", 12.28, 17.40, iv0, iv1, 0.0, 0.05, "concrete_trim")
    b.box(grp, "TS10 · 门厅地面与洗脚槽", 15.85, 16.75, iv0 + 0.80, iv1 - 0.80, 0.04, 0.055, "pool_tile_shallow")
    # 门厅顶棚发光灯带
    b.box(grp, "TS10 · 门厅顶棚灯带", 13.40, 16.20, pvc - 1.80, pvc + 1.80, 2.45, 2.49, "interior_led")

    # 玻璃隔断与敞开双扇入池大门（中央净宽 3.20 m × 净高 2.38 m 无障碍通行）
    door_half = 1.60
    for sv0, sv1 in ((iv0 + 0.14, pvc - door_half), (pvc + door_half, iv1 - 0.14)):
        b.box(grp, "TS10 · 门厅金属门框", 15.40, 15.52, sv0, sv1, 0.05, 0.13, "steel_dark")
        b.box(grp, "TS10 · 门厅金属门框", 15.40, 15.52, sv0, sv1, 2.38, 2.48, "steel_dark")
        b.box(grp, "TS10 · 门厅金属门框", 15.40, 15.52, sv0, sv0 + 0.06, 0.05, 2.48, "steel_dark")
        b.box(grp, "TS10 · 门厅金属门框", 15.40, 15.52, sv1 - 0.06, sv1, 0.05, 2.48, "steel_dark")
        # 水平防撞中腰铝条
        b.box(grp, "TS10 · 门厅金属门框", 15.42, 15.50, sv0 + 0.06, sv1 - 0.06, 1.05, 1.11, "stainless")
        b.box(grp, "TS10 · 门厅钢化玻璃", 15.45, 15.48, sv0 + 0.06, sv1 - 0.06, 0.13, 2.38, "glass_clear")

    # 两扇向外侧开启 90° 的玻璃门扇 + 不锈钢立式拉手（位于净空 3.20 m 外缘）
    for side_v in (pvc - door_half, pvc + door_half):
        sgn = -1.0 if side_v < pvc else 1.0
        dv0, dv1 = (side_v + sgn * 0.02, side_v + sgn * 0.06) if sgn > 0 else (side_v + sgn * 0.06, side_v + sgn * 0.02)
        b.box(grp, "TS10 · 门厅钢化玻璃", 15.52, 16.42, dv0, dv1, 0.08, 2.35, "glass_clear")
        b.box(grp, "TS10 · 门厅金属门框", 15.50, 16.44, dv0 - 0.01, dv1 + 0.01, 0.07, 0.14, "steel_dark")
        b.box(grp, "TS10 · 门厅金属门框", 15.50, 16.44, dv0 - 0.01, dv1 + 0.01, 2.30, 2.37, "steel_dark")
        # 竖向不锈钢门拉手
        hv = dv1 + 0.045 if sgn < 0 else dv0 - 0.045
        b.cylinder(grp, "TS10 · 门厅金属门框", (16.26, hv, 0.92), (16.26, hv, 1.48), 0.015, "stainless", 8)
        for hz in (0.98, 1.42):
            b.cylinder(grp, "TS10 · 门厅金属门框", (16.26, 0.5 * (dv0 + dv1), hz), (16.26, hv, hz), 0.011, "stainless", 6)

    # 门厅深处更衣室检票服务台、不锈钢导流栏与左右更衣通道暗门
    b.box(grp, "TS10 · 门厅室内检票台", 12.80, 13.55, pvc - 1.45, pvc + 1.45, 0.05, 1.02, "wall_white_plaster")
    b.box(grp, "TS10 · 门厅室内检票台", 12.76, 13.62, pvc - 1.49, pvc + 1.49, 1.02, 1.08, "teal_tile")
    b.box(grp, "TS10 · 门厅室内检票台", 13.52, 13.58, pvc - 1.45, pvc + 1.45, 0.05, 0.14, "concrete_dark")
    # 两侧导流不锈钢矮栏（贴门厅内侧，不影响中央通行）
    for gv in (pvc - 1.75, pvc + 1.75):
        b.cylinder(grp, "TS10 · 门厅导流栏杆", (13.70, gv, 0.05), (13.70, gv, 0.88), 0.022, "stainless", 8)
        b.cylinder(grp, "TS10 · 门厅导流栏杆", (14.35, gv, 0.05), (14.35, gv, 0.88), 0.022, "stainless", 8)
        b.cylinder(grp, "TS10 · 门厅导流栏杆", (13.70, gv, 0.86), (14.35, gv, 0.86), 0.022, "stainless", 8)
    for dv in (pvc - 2.40, pvc + 2.40):
        b.box(grp, "TS10 · 更衣室内部暗门", 12.26, 12.34, dv - 0.65, dv + 0.65, 0.05, 2.15, "interior_dark")


def _build_bleacher_bowl(b: Builder):
    """下段 4 级看台 + 中部通廊与双控制箱 + 上段 3 跨 7 级看台 + 两座带真实内阶的白色内凹通道箱 + 西侧背墙。"""
    grp = "02 · TS010 三段阶梯看台"

    # 1. 下段看台临池白色悬挑前梁与 4 排风化混凝土坐阶
    lower_wings = [
        (C.GS_V0 + 0.35, C.PORTAL_V0 - 0.45),
        (C.PORTAL_V1 + 0.45, C.GS_V1 - 0.35),
    ]
    for v0, v1 in lower_wings:
        b.box(grp, "TS10 · 看台前缘白色挡墙", 16.05, C.GS_U_FRONT, v0, v1, 0.72, 1.42, "wall_white_plaster")
        b.box(grp, "TS10 · 看台前缘白色挡墙", 16.02, C.GS_U_FRONT + 0.04, v0, v1, 1.40, 1.47, "concrete_trim")
        _add_tubular_railing(
            b, "03 · TS010 看台栏杆与外阶", "TS10 · 看台临池钢管护栏",
            (C.GS_U_FRONT - 0.14, v0 + 0.10, 1.47),
            (C.GS_U_FRONT - 0.14, v1 - 0.10, 1.47),
            height=0.72, post_step=1.85,
        )
        for i in range(C.LOWER_TIERS):
            u_hi = C.LOWER_START_U - i * C.LOWER_TREAD
            u_lo = u_hi - C.LOWER_TREAD - 0.04
            z_top = C.LOWER_Z0 + i * C.LOWER_RISE
            b.box(grp, "TS10 · 下段风化混凝土坐阶", u_lo, u_hi, v0, v1, z_top - 0.45, z_top, "bleacher_concrete")
            b.box(grp, "TS10 · 坐阶浅灰边条", u_hi - 0.06, u_hi + 0.005, v0, v1, z_top - 0.035, z_top + 0.004, "concrete_trim")

    b.box(grp, "TS10 · 下段风化混凝土坐阶", C.MID_WALK_U1, 15.30, C.PORTAL_V0, C.PORTAL_V1, 2.35, 2.50, "bleacher_concrete")

    # 2. 中部贯通横廊（u = 11.45 .. 12.65, z = 2.50 m）+ 两座凸出混凝土方箱
    b.box(
        grp, "TS10 · 中部贯通走道板",
        C.MID_WALK_U0, C.MID_WALK_U1 + 0.06, C.GS_V0 + 0.35, C.GS_V1 - 0.35,
        2.15, C.MID_WALK_Z, "bleacher_concrete",
    )
    for bv0, bv1 in ((C.BOX1_V0, C.BOX1_V1), (C.BOX2_V0, C.BOX2_V1)):
        b.box(grp, "TS10 · 中部凸出方箱", 11.70, 13.55, bv0, bv1, 2.15, 3.32, "bleacher_concrete")
        b.box(grp, "TS10 · 中部凸出方箱", 11.68, 13.58, bv0 - 0.03, bv1 + 0.03, 3.30, 3.38, "concrete_trim")
        _add_tubular_railing(
            b, "03 · TS010 看台栏杆与外阶", "TS10 · 中部方箱顶栏杆",
            (13.45, bv0 + 0.08, 3.38), (13.45, bv1 - 0.08, 3.38),
            height=0.58, post_step=1.2,
        )

    # 3. 上段 3 跨 7 排阶梯看台
    upper_bays = [
        (C.GS_V0 + 0.35, C.VOM1_V0),
        (C.VOM1_V1, C.VOM2_V0),
        (C.VOM2_V1, C.GS_V1 - 0.35),
    ]
    for b_idx, (v0, v1) in enumerate(upper_bays):
        for i in range(C.UPPER_TIERS):
            u_hi = C.MID_WALK_U0 - i * C.UPPER_TREAD
            u_lo = u_hi - C.UPPER_TREAD - 0.04
            z_top = C.MID_WALK_Z + (i + 1) * C.UPPER_RISE
            b.box(grp, "TS10 · 上段风化混凝土坐阶", u_lo, u_hi, v0, v1, z_top - 0.65, z_top, "bleacher_concrete")
            b.box(grp, "TS10 · 坐阶浅灰边条", u_hi - 0.06, u_hi + 0.005, v0, v1, z_top - 0.035, z_top + 0.004, "concrete_trim")
        b.prism_uz(
            grp, "TS10 · 上段看台斜向底板",
            [
                (C.GS_U_BACK + 0.40, 2.40),
                (C.MID_WALK_U0, 2.40),
                (C.MID_WALK_U0, C.MID_WALK_Z),
                (C.UPPER_TOP_U, C.UPPER_TOP_Z - 0.15),
                (C.GS_U_BACK + 0.40, C.UPPER_TOP_Z - 0.15),
            ],
            v0, v1, "concrete_dark",
        )
        if b_idx in (0, 2):
            vm = 0.5 * (v0 + v1)
            for i in range(C.UPPER_TIERS):
                u_hi = C.MID_WALK_U0 - i * C.UPPER_TREAD
                z_lo = C.MID_WALK_Z + i * C.UPPER_RISE
                b.box(grp, "TS10 · 看台人行梯道踏步", u_hi - 0.42, u_hi + 0.02, vm - 0.55, vm + 0.55, z_lo, z_lo + 0.20, "concrete_trim")
                b.box(grp, "TS10 · 看台人行梯道踏步", u_hi - C.UPPER_TREAD, u_hi - 0.40, vm - 0.55, vm + 0.55, z_lo + 0.20, z_lo + 0.405, "concrete_trim")

    # 4. 两座带真实凹进楼梯间洞口的白色内凹通道箱（Vomitories，对照 271_zoom_center.jpg）
    for vv0, vv1 in ((C.VOM1_V0, C.VOM1_V1), (C.VOM2_V0, C.VOM2_V1)):
        vm = 0.5 * (vv0 + vv1)
        # 内凹底板（z = 2.50 m）
        b.box(grp, "TS10 · 白色内凹通道箱", C.UPPER_TOP_U - 0.20, C.MID_WALK_U0 + 0.05, vv0, vv1, 2.15, C.MID_WALK_Z, "wall_white_plaster")
        # 后墙拆成左右门垛 + 顶梁，留出宽 3.2 m × 高 2.25 m 真实凹进楼梯间（非平面黑贴片！）
        dw = 1.60
        b.box(grp, "TS10 · 白色内凹通道箱", C.UPPER_TOP_U - 0.42, C.UPPER_TOP_U, vv0, vm - dw, C.MID_WALK_Z, C.UPPER_TOP_Z + 0.45, "wall_white_plaster")
        b.box(grp, "TS10 · 白色内凹通道箱", C.UPPER_TOP_U - 0.42, C.UPPER_TOP_U, vm + dw, vv1, C.MID_WALK_Z, C.UPPER_TOP_Z + 0.45, "wall_white_plaster")
        b.box(grp, "TS10 · 白色内凹通道箱", C.UPPER_TOP_U - 0.42, C.UPPER_TOP_U, vm - dw, vm + dw, C.MID_WALK_Z + 2.25, C.UPPER_TOP_Z + 0.45, "wall_white_plaster")
        b.box(grp, "TS10 · 白色内凹通道箱", C.UPPER_TOP_U - 0.45, C.UPPER_TOP_U + 0.04, vv0 - 0.04, vv1 + 0.04, C.UPPER_TOP_Z + 0.42, C.UPPER_TOP_Z + 0.50, "concrete_trim")
        # 凹进门洞过梁挑边与内部阶梯景深（进深 2.4 m，含 6 级向下踏步 + 中央扶手 + 顶灯条）
        b.box(grp, "TS10 · 通道箱门框过梁", C.UPPER_TOP_U - 0.04, C.UPPER_TOP_U + 0.10, vm - dw - 0.12, vm + dw + 0.12, C.MID_WALK_Z + 2.20, C.MID_WALK_Z + 2.32, "concrete_trim")
        b.box(grp, "TS10 · 通道箱内部暗壁", C.UPPER_TOP_U - 2.60, C.UPPER_TOP_U - 2.45, vm - dw - 0.10, vm + dw + 0.10, C.MID_WALK_Z - 1.0, C.MID_WALK_Z + 2.30, "interior_dark")
        b.box(grp, "TS10 · 通道箱内部暗壁", C.UPPER_TOP_U - 2.60, C.UPPER_TOP_U - 0.40, vm - dw - 0.12, vm - dw, C.MID_WALK_Z - 1.0, C.MID_WALK_Z + 2.30, "wall_white_plaster")
        b.box(grp, "TS10 · 通道箱内部暗壁", C.UPPER_TOP_U - 2.60, C.UPPER_TOP_U - 0.40, vm + dw, vm + dw + 0.12, C.MID_WALK_Z - 1.0, C.MID_WALK_Z + 2.30, "wall_white_plaster")
        b.box(grp, "TS10 · 通道箱内部暗壁", C.UPPER_TOP_U - 2.60, C.UPPER_TOP_U - 0.40, vm - dw, vm + dw, C.MID_WALK_Z + 2.22, C.MID_WALK_Z + 2.32, "wall_white_plaster")
        for sk in range(6):
            su = C.UPPER_TOP_U - 0.40 - sk * 0.32
            sz = C.MID_WALK_Z - sk * 0.16
            b.box(grp, "TS10 · 通道箱内部踏步", su - 0.34, su, vm - dw, vm + dw, sz - 0.20, sz, "concrete_trim")
        b.cylinder(grp, "TS10 · 通道箱金属护栏", (C.UPPER_TOP_U - 0.40, vm, C.MID_WALK_Z + 0.88), (C.UPPER_TOP_U - 2.15, vm, C.MID_WALK_Z + 0.05), 0.020, "stainless", 8)
        b.box(grp, "TS10 · 通道箱门框过梁", C.UPPER_TOP_U - 1.60, C.UPPER_TOP_U - 0.90, vm - 0.70, vm + 0.70, C.MID_WALK_Z + 2.18, C.MID_WALK_Z + 2.22, "interior_led")

        # 通道箱前低扶手分隔栏与顶墙防坠护栏
        _add_tubular_railing(
            b, "03 · TS010 看台栏杆与外阶", "TS10 · 通道箱金属护栏",
            (C.MID_WALK_U0 - 0.30, vv0 + 0.65, C.MID_WALK_Z),
            (C.MID_WALK_U0 - 0.30, vv1 - 0.65, C.MID_WALK_Z),
            height=0.82, post_step=1.6,
        )
        _add_tubular_railing(
            b, "03 · TS010 看台栏杆与外阶", "TS10 · 通道箱金属护栏",
            (C.UPPER_TOP_U - 0.18, vv0 + 0.15, C.UPPER_TOP_Z + 0.50),
            (C.UPPER_TOP_U - 0.18, vv1 - 0.15, C.UPPER_TOP_Z + 0.50),
            height=0.82, post_step=1.5,
        )
        # 左右斜向白翼墙
        cheek_uz = [
            (C.MID_WALK_U0 + 0.08, C.MID_WALK_Z),
            (C.MID_WALK_U0 + 0.08, C.MID_WALK_Z + 0.92),
            (C.UPPER_TOP_U - 0.42, C.UPPER_TOP_Z + 0.95),
            (C.UPPER_TOP_U - 0.42, C.MID_WALK_Z),
        ]
        b.prism_uz(grp, "TS10 · 通道箱斜向白翼墙", cheek_uz, vv0 - 0.02, vv0 + 0.34, "wall_white_plaster")
        b.prism_uz(grp, "TS10 · 通道箱斜向白翼墙", cheek_uz, vv1 - 0.34, vv1 + 0.02, "wall_white_plaster")
        b.beam(
            grp, "TS10 · 通道箱斜向白翼墙",
            (C.MID_WALK_U0 + 0.08, vv0 + 0.16, C.MID_WALK_Z + 0.94),
            (C.UPPER_TOP_U - 0.42, vv0 + 0.16, C.UPPER_TOP_Z + 0.97),
            0.40, 0.08, "concrete_trim",
        )
        b.beam(
            grp, "TS10 · 通道箱斜向白翼墙",
            (C.MID_WALK_U0 + 0.08, vv1 - 0.16, C.MID_WALK_Z + 0.94),
            (C.UPPER_TOP_U - 0.42, vv1 - 0.16, C.UPPER_TOP_Z + 0.97),
            0.40, 0.08, "concrete_trim",
        )

    # 5. 顶层后廊平台（35 cm 实心屋面板连续通长，下方实心体按两座内凹通道箱精准让空，露出真实凹进楼梯间！）
    b.box(
        grp, "TS10 · 顶层后廊平台与实心基体",
        C.GS_U_BACK + 0.42, C.UPPER_TOP_U + 0.04, C.GS_V0 + 0.35, C.GS_V1 - 0.35,
        4.95, C.UPPER_TOP_Z, "concrete_trim",
    )
    # 通道箱之外三跨的下部封背实心体
    for fv0, fv1 in ((C.GS_V0 + 0.35, C.VOM1_V0), (C.VOM1_V1, C.VOM2_V0), (C.VOM2_V1, C.GS_V1 - 0.35)):
        b.box(grp, "TS10 · 顶层后廊平台与实心基体", C.GS_U_BACK + 0.42, C.UPPER_TOP_U - 0.04, fv0, fv1, 2.40, 4.95, "concrete_dark")
    # 两座通道箱深腔后侧（u <= UPPER_TOP_U - 2.60）的实心封背
    for vv0, vv1 in ((C.VOM1_V0, C.VOM1_V1), (C.VOM2_V0, C.VOM2_V1)):
        b.box(grp, "TS10 · 顶层后廊平台与实心基体", C.GS_U_BACK + 0.42, C.UPPER_TOP_U - 2.60, vv0, vv1, 2.40, 4.95, "concrete_dark")
    # 将西侧背墙在竖向拆分为下墙（1.40..4.55）与上女儿墙（5.32..6.55），中间留出 77 cm 真凹进通风百叶窗带！
    b.box(grp, "TS10 · 西侧背立面与后女儿墙", C.GS_U_BACK, C.GS_U_BACK + 0.44, C.GS_V0, C.GS_V1, 1.40, 4.55, "wall_white_plaster")
    b.box(grp, "TS10 · 西侧背立面与后女儿墙", C.GS_U_BACK, C.GS_U_BACK + 0.44, C.GS_V0, C.GS_V1, 5.32, C.BACK_PARAPET_Z, "wall_white_plaster")
    # 连续浅灰混凝土顶压顶与窗台/过梁水平线条（简洁稳重，完全契合 271_grandstand_crop.jpg）
    b.box(
        grp, "TS10 · 西侧背立面与后女儿墙",
        C.GS_U_BACK - 0.06, C.GS_U_BACK + 0.50, C.GS_V0 - 0.04, C.GS_V1 + 0.04,
        C.BACK_PARAPET_Z - 0.06, C.BACK_PARAPET_Z + 0.09, "concrete_trim",
    )
    b.box(grp, "TS10 · 西侧背立面与后女儿墙", C.GS_U_BACK - 0.05, C.GS_U_BACK + 0.38, C.GS_V0, C.GS_V1, 4.48, 4.56, "concrete_trim")
    b.box(grp, "TS10 · 西侧背立面与后女儿墙", C.GS_U_BACK - 0.05, C.GS_U_BACK + 0.38, C.GS_V0, C.GS_V1, 5.31, 5.39, "concrete_trim")

    # 西侧贴坡块石挡土裙座（随西侧校道坡度顺滑过渡，深埋至 z = -0.85）
    n_west_seg = 12
    for i in range(n_west_seg):
        va = C.GS_V0 + (C.GS_V1 - C.GS_V0) * i / n_west_seg
        vb = C.GS_V0 + (C.GS_V1 - C.GS_V0) * (i + 1) / n_west_seg
        t = (i + 0.5) / n_west_seg
        z_plinth = 3.25 * (1.0 - t) + 1.55 * t
        b.box(grp, "TS10 · 西侧贴坡块石裙座", -0.16, C.GS_U_BACK + 0.04, va, vb, C.FOOTING_BOTTOM_Z, z_plinth, "rubble_stone")
        b.box(grp, "TS10 · 西侧贴坡块石裙座", -0.20, C.GS_U_BACK + 0.05, va, vb, z_plinth - 0.04, z_plinth + 0.08, "concrete_trim")

    # 西侧 12 跨节律壁柱与真凹深百叶通风高窗
    n_pil = 12
    for i in range(n_pil + 1):
        vp = C.GS_V0 + (C.GS_V1 - C.GS_V0) * i / n_pil
        b.box(grp, "TS10 · 西侧背墙壁柱", C.GS_U_BACK - 0.12, C.GS_U_BACK + 0.44, vp - 0.24, vp + 0.24, 1.40, C.BACK_PARAPET_Z, "wall_white_plaster")
    for i in range(n_pil):
        va = C.GS_V0 + (C.GS_V1 - C.GS_V0) * i / n_pil + 0.24
        vb = C.GS_V0 + (C.GS_V1 - C.GS_V0) * (i + 1) / n_pil - 0.24
        # 窗洞两侧小实墙
        wa, wb = va + 0.55, vb - 0.55
        b.box(grp, "TS10 · 西侧背立面与后女儿墙", C.GS_U_BACK, C.GS_U_BACK + 0.44, va, wa, 4.55, 5.32, "wall_white_plaster")
        b.box(grp, "TS10 · 西侧背立面与后女儿墙", C.GS_U_BACK, C.GS_U_BACK + 0.44, wb, vb, 4.55, 5.32, "wall_white_plaster")
        # 窗内暗影深腔（退入 28 cm）+ 金属框 + 5 道水平防雨铝百叶叶片
        b.box(grp, "TS10 · 西侧高侧通风窗", C.GS_U_BACK + 0.34, C.GS_U_BACK + 0.44, wa, wb, 4.55, 5.32, "interior_dark")
        b.box(grp, "TS10 · 西侧高侧通风窗", C.GS_U_BACK + 0.08, C.GS_U_BACK + 0.18, wa, wb, 4.56, 4.62, "steel_dark")
        b.box(grp, "TS10 · 西侧高侧通风窗", C.GS_U_BACK + 0.08, C.GS_U_BACK + 0.18, wa, wb, 5.25, 5.31, "steel_dark")
        for k in range(5):
            vm = wa + (wb - wa) * k / 4.0
            b.box(grp, "TS10 · 西侧高侧通风窗", C.GS_U_BACK + 0.08, C.GS_U_BACK + 0.18, vm - 0.025, vm + 0.025, 4.56, 5.31, "steel_dark")
        # 5 道倾斜水平百叶条
        for lk in range(5):
            lz = 4.68 + lk * 0.125
            b.box(grp, "TS10 · 西侧高侧通风窗", C.GS_U_BACK + 0.11, C.GS_U_BACK + 0.24, wa + 0.04, wb - 0.04, lz, lz + 0.028, "concrete_trim")

    # 6. 南北两端斜向白色山墙翼墙（对照 271_sw_entry_crop.jpg）
    end_cheek_uz = [
        (C.GS_U_BACK, 0.0),
        (C.GS_U_FRONT, 0.0),
        (C.GS_U_FRONT, 1.45),
        (C.MID_WALK_U0, C.MID_WALK_Z + 0.85),
        (C.UPPER_TOP_U, C.UPPER_TOP_Z + 1.20),
        (C.GS_U_BACK, C.BACK_PARAPET_Z),
    ]
    b.prism_uz(grp, "TS10 · 南北端斜向白色山墙", end_cheek_uz, C.GS_V0, C.GS_V0 + 0.36, "wall_white_plaster")
    b.prism_uz(grp, "TS10 · 南北端斜向白色山墙", end_cheek_uz, C.GS_V1 - 0.36, C.GS_V1, "wall_white_plaster")
    for vc in (C.GS_V0 + 0.18, C.GS_V1 - 0.18):
        b.beam(grp, "TS10 · 南北端斜向白色山墙", (C.GS_U_FRONT, vc, 1.47), (C.MID_WALK_U0, vc, C.MID_WALK_Z + 0.87), 0.44, 0.08, "concrete_trim")
        b.beam(grp, "TS10 · 南北端斜向白色山墙", (C.MID_WALK_U0, vc, C.MID_WALK_Z + 0.87), (C.UPPER_TOP_U, vc, C.UPPER_TOP_Z + 1.22), 0.44, 0.08, "concrete_trim")
        b.beam(grp, "TS10 · 南北端斜向白色山墙", (C.UPPER_TOP_U, vc, C.UPPER_TOP_Z + 1.22), (C.GS_U_BACK, vc, C.BACK_PARAPET_Z + 0.02), 0.44, 0.08, "concrete_trim")


def _build_balconies_and_stairs(b: Builder):
    """南北两端悬挑观景阳台 + 西南宽大入口石阶与街头衔接平台 + 北端衔接踏步。"""
    grp = "03 · TS010 看台栏杆与外阶"

    # 1. 南端与北端悬挑观景平台
    balconies = [
        ("南悬挑阳台", 2.90, C.GS_V0, 3.15),
        ("北悬挑阳台", C.GS_V1, 79.10, 78.85),
    ]
    for label, bv0, bv1, col_v in balconies:
        bu0, bu1 = 11.45, C.GS_U_FRONT
        bz = C.MID_WALK_Z
        b.box(grp, f"TS10 · {label}", bu0, bu1, bv0, bv1, bz - 0.24, bz, "concrete_trim")
        b.box(grp, f"TS10 · {label}", bu0, bu1 + 0.05, bv0 - 0.04, bv1 + 0.04, bz - 0.30, bz + 0.16, "wall_white_plaster")
        b.box(grp, f"TS10 · {label}", bu0 + 0.15, bu1 - 0.15, bv0 + 0.15, bv1 - 0.15, bz - 0.01, bz + 0.02, "bleacher_concrete")
        b.box(grp, f"TS10 · {label}承托方柱", bu1 - 0.48, bu1 - 0.08, col_v - 0.20, col_v + 0.20, 0.0, bz - 0.24, "wall_white_plaster")
        b.box(grp, f"TS10 · {label}承托方柱", bu0 + 0.12, bu0 + 0.52, col_v - 0.20, col_v + 0.20, 0.0, bz - 0.24, "wall_white_plaster")
        outer_v = bv0 + 0.08 if bv0 < C.GS_V0 else bv1 - 0.08
        _add_tubular_railing(b, grp, f"TS10 · {label}护栏", (bu0 + 0.10, outer_v, bz + 0.16), (bu1 - 0.08, outer_v, bz + 0.16), 0.90, 1.5)
        _add_tubular_railing(b, grp, f"TS10 · {label}护栏", (bu1 - 0.08, bv0 + 0.08, bz + 0.16), (bu1 - 0.08, bv1 - 0.08, bz + 0.16), 0.90, 1.5)
        _add_tubular_railing(b, grp, f"TS10 · {label}护栏", (bu0 + 0.10, bv0 + 0.08, bz + 0.16), (bu0 + 0.10, bv1 - 0.08, bz + 0.16), 0.90, 1.5)

    # 2. 西南角宽大室外入口石阶 + 街头顺接大平台（消除西南切坡沟槽，同时严守紫荆路护栏与西路净距！）
    sv0, sv1 = 0.85, 5.25
    z_top = 3.10
    # 上部入口前坪（向南略延至 v=-0.70 覆盖草坡上沿，仍距 R74 落差护栏 2.2 m，深埋底座零悬空）
    b.box(grp, "TS10 · 西南入口室外宽阶", -0.15, 1.85, -0.75, sv1 + 0.35, C.FOOTING_BOTTOM_Z, z_top, "concrete_trim")
    # 沿阶梯南侧补毛石挡土翼墙覆盖紫荆路切坡空隙，与南侧紫荆路挡墙 (zw=2.68, cap=2.78, fence_top=5.10) 毫米级齐平顺接
    b.box(grp, "TS10 · 西南入口台阶挡坡墙", 1.85, 10.95, -0.45, sv0, C.FOOTING_BOTTOM_Z, 2.68, "rubble_stone")
    b.box(grp, "TS10 · 西南入口台阶挡坡墙", 1.85, 10.95, -0.50, sv0 + 0.05, 2.64, 2.78, "concrete_trim")
    # 南侧挡坡墙顶接出黑色钢丝护栏与南围网精准齐平（z = 2.78 .. 5.10）
    b.box(grp, "TS10 · 西南入口台阶侧栏", 1.85, 10.95, -0.08, -0.02, 2.78, 2.84, "steel_dark")
    b.box(grp, "TS10 · 西南入口台阶侧栏", 1.85, 10.95, -0.08, -0.02, 3.92, 3.97, "steel_dark")
    b.box(grp, "TS10 · 西南入口台阶侧栏", 1.85, 10.95, -0.08, -0.02, 5.05, 5.10, "steel_dark")
    for k in range(4):
        pu = 1.85 + (10.95 - 1.85) * k / 3.0
        b.box(grp, "TS10 · 西南入口台阶侧栏", pu - 0.03, pu + 0.03, -0.08, -0.02, 2.78, 5.10, "steel_dark")
    b.quad_face(
        grp, "TS09 · 四周黑色钢丝围网",
        [(1.85, -0.048, 2.82), (10.95, -0.048, 2.82), (10.95, -0.048, 5.07), (1.85, -0.048, 5.07)],
        "fence_mesh",
    )
    b.quad_face(
        grp, "TS09 · 临紫荆路深绿防窥网",
        [(1.88, -0.062, 2.84), (10.92, -0.062, 2.84), (10.92, -0.062, 3.92), (1.88, -0.062, 3.92)],
        "shade_green",
    )

    # 上跑 10 级 + 中部休息平台 + 下跑 10 级
    for k in range(10):
        ua = 1.85 + k * 0.38
        ub = ua + 0.40
        zk = z_top - (k + 1) * 0.155
        b.box(grp, "TS10 · 西南入口室外宽阶", ua, ub, sv0, sv1, C.FOOTING_BOTTOM_Z, zk, "bleacher_concrete")
        b.box(grp, "TS10 · 西南入口室外宽阶", ub - 0.06, ub, sv0, sv1, zk - 0.025, zk + 0.004, "concrete_trim")
    b.box(grp, "TS10 · 西南入口室外宽阶", 5.65, 7.05, sv0, sv1, C.FOOTING_BOTTOM_Z, 1.55, "concrete_trim")
    for k in range(10):
        ua = 7.05 + k * 0.38
        ub = ua + 0.40
        zk = 1.55 - (k + 1) * 0.155
        if zk > 0.01:
            b.box(grp, "TS10 · 西南入口室外宽阶", ua, ub, sv0, sv1, C.FOOTING_BOTTOM_Z, zk, "bleacher_concrete")
            b.box(grp, "TS10 · 西南入口室外宽阶", ub - 0.06, ub, sv0, sv1, zk - 0.025, zk + 0.004, "concrete_trim")

    for ry in (sv0 + 0.15, 0.5 * (sv0 + sv1), sv1 - 0.15):
        _add_tubular_railing(b, grp, "TS10 · 西南入口台阶扶手", (1.85, ry, z_top), (5.65, ry, 1.55), 0.90, 1.9, mat="stainless")
        _add_tubular_railing(b, grp, "TS10 · 西南入口台阶扶手", (5.65, ry, 1.55), (7.05, ry, 1.55), 0.90, 1.4, mat="stainless")
        _add_tubular_railing(b, grp, "TS10 · 西南入口台阶扶手", (7.05, ry, 1.55), (10.85, ry, 0.0), 0.90, 1.9, mat="stainless")

    # 3. 北端衔接室外踏步
    nv0, nv1 = 76.75, 80.20
    z_ntop = 1.44
    b.box(grp, "TS10 · 北端衔接石阶", 0.20, 2.20, nv0, nv1, C.FOOTING_BOTTOM_Z, z_ntop, "concrete_trim")
    for k in range(9):
        ua = 2.20 + k * 0.36
        ub = ua + 0.38
        zk = z_ntop - (k + 1) * 0.16
        if zk > 0.01:
            b.box(grp, "TS10 · 北端衔接石阶", ua, ub, nv0, nv1, C.FOOTING_BOTTOM_Z, zk, "bleacher_concrete")
    for ry in (nv0 + 0.14, nv1 - 0.14):
        _add_tubular_railing(b, grp, "TS10 · 北端石阶扶手", (2.20, ry, z_ntop), (5.44, ry, 0.0), 0.90, 1.6, mat="stainless")


def build_grandstand(b: Builder):
    """构建完整 TS-010 东区游泳池更衣室与西侧阶梯看台。"""
    _build_lower_changing_rooms(b)
    _build_bleacher_bowl(b)
    _build_balconies_and_stairs(b)

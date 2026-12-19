# SPDX-License-Identifier: GPL-3.0-only
"""泰山 TS-008（东区运动场西看台 / 主席台）看台主体、底层架空柱廊、五色坐阶、主席台、双内凹通道箱与弧形背墙。

Round 2 精细返修：
  - 临跑道铺装延至 u=+3.05 m 紧贴跑道外缘（消除草缝，仍零侵入跑道）；
  - 修复 1F 铝合金高窗四框镂空显露深色反射玻璃与凹槽阴影，并丰富中央主席台下方备场退台细节；
  - 收缩两座内凹通道箱为 5 排紧凑洞口，深化踏步与暗门洞；
  - 为西侧弧形背墙增设 11 道结构壁柱分节，并在弧形外绕步道补齐 CAD 图 3-43 的 4 处衔接短梯与护栏。
"""
from __future__ import annotations
import math
import config as C
from geom import Builder


def _subtract_intervals(base: tuple[float, float], cuts: list[tuple[float, float]]) -> list[tuple[float, float]]:
    segs = [base]
    for c0, c1 in cuts:
        nxt = []
        for a, b in segs:
            if c1 <= a + 1e-4 or c0 >= b - 1e-4:
                nxt.append((a, b))
            else:
                if c0 > a + 1e-4:
                    nxt.append((a, c0))
                if c1 < b - 1e-4:
                    nxt.append((c1, b))
        segs = nxt
    return segs


def _build_ground_apron_and_colonnade(b: Builder):
    """底层基础裙座、场边防滑铺装、1F 架空柱廊、临跑道白色挑檐与底层服务房立面（核对 fig-003.png / fig-007.png）。"""
    g = "01 · 底层柱廊与基础"

    # 1. 全平面埋地基础台基（埋深至 z = FOOTING_Z = -0.65 m，零悬空）
    arc_n = 44
    poly_base = [(1.40, -C.BOWL_HALF_L - 1.2), (1.40, C.BOWL_HALF_L + 1.2)]
    for i in range(arc_n + 1):
        v = C.BOWL_HALF_L - (2.0 * C.BOWL_HALF_L) * (i / arc_n)
        poly_base.append((C.u_back_wall(v) - 0.10, v))
    b.prism_uv(g, "TS08 · 埋地基础台基", poly_base, C.FOOTING_Z, 0.02, "concrete_dark")

    # 2. 临跑道前坪灰白防滑铺装带（主体延至 u=+3.05 m 紧贴跑道白路牙，端头避让南北高杆灯 u=+4.51/v=±59.0）
    b.box(g, "TS08 · 临跑道前坪铺装", -0.10, 3.05, -56.2, 56.2, -0.25, 0.04, "apron_paver")
    b.box(g, "TS08 · 临跑道前坪铺装", -0.10, 2.20, -C.ABUT_V_OUTER - 0.5, -56.2, -0.25, 0.04, "apron_paver")
    b.box(g, "TS08 · 临跑道前坪铺装", -0.10, 2.20, 56.2, C.ABUT_V_OUTER + 0.5, -0.25, 0.04, "apron_paver")

    # 底层柱廊深灰地坪
    poly_floor = [(0.02, -C.BOWL_HALF_L + 1.0), (0.02, C.BOWL_HALF_L - 1.0)]
    for i in range(29):
        v = (C.BOWL_HALF_L - 1.0) - (2.0 * (C.BOWL_HALF_L - 1.0)) * (i / 28)
        u_in = max(C.COLONNADE_U0 - 2.2, C.u_back_wall(v) + 0.45)
        poly_floor.append((u_in, v))
    b.prism_uv(g, "TS08 · 一层柱廊深灰地坪", poly_floor, -0.05, 0.05, "concrete_dark")

    # 3. 临跑道一层白色结构方柱列（18 根，跨中留 9.0 m 礼仪跨，配黑色踢脚勒脚）
    col_vs = [
        -53.4, -48.6, -43.0, -37.2, -31.0, -24.5, -17.8, -11.2, -4.5,
        4.5, 11.2, 17.8, 24.5, 31.0, 37.2, 43.0, 48.6, 53.4,
    ]
    for v in col_vs:
        b.box(g, "TS08 · 一层架空白色方柱", -0.62, -0.14, v - 0.24, v + 0.24, 0.30, C.CONCOURSE_Z - 0.25, "concrete_white")
        b.box(g, "TS08 · 一层方柱黑色勒脚", -0.64, -0.12, v - 0.26, v + 0.26, 0.00, 0.32, "plinth_black")
        if C.u_back_wall(v) < -5.2:
            b.box(g, "TS08 · 一层内排结构方柱", -4.25, -3.80, v - 0.24, v + 0.24, 0.30, C.CONCOURSE_Z + 0.90, "concrete_white")
            b.box(g, "TS08 · 一层方柱黑色勒脚", -4.27, -3.78, v - 0.26, v + 0.26, 0.00, 0.32, "plinth_black")
            b.beam(g, "TS08 · 一层柱廊承托斜梁", (-0.38, v, C.COL_CLEAR_H - 0.05), (-4.05, v, C.COL_CLEAR_H + 0.72), 0.34, 0.42, "concrete_white")

    # 4. 临跑道连续白色挑檐主梁与滴水凹槽（整长 108.8 m）
    b.box(g, "TS08 · 临跑道白色挑檐立面", -0.35, 0.05, -C.BOWL_HALF_L, C.BOWL_HALF_L, C.FASCIA_BOT_Z, C.FASCIA_TOP_Z, "concrete_white")
    poly_ceil = [(-0.20, -C.BOWL_HALF_L), (-0.20, C.BOWL_HALF_L)]
    for i in range(37):
        v = C.BOWL_HALF_L - (2.0 * C.BOWL_HALF_L) * (i / 36)
        u_c = max(-4.40, C.u_back_wall(v) + 0.40)
        poly_ceil.append((u_c, v))
    b.prism_uv(g, "TS08 · 二层前通廊结构楼板", poly_ceil, C.COL_CLEAR_H, C.CONCOURSE_Z, "concrete_white")
    b.box(g, "TS08 · 挑檐下口深色滴水线", -0.42, 0.02, -C.BOWL_HALF_L + 0.1, C.BOWL_HALF_L - 0.1, C.FASCIA_BOT_Z - 0.04, C.FASCIA_BOT_Z + 0.02, "concrete_dark")

    # 5. 一层功能房与中央敞开退台内墙（核对 fig-003.png & fig-007.png）
    # 5a. 中央主席台正下方（v ∈ [-17.8, +17.8]）：3 跨深阴影备场退台，配内壁柱、踢脚与双器材暗门
    b.box(g, "TS08 · 底层主席台退台背墙", -6.55, -6.20, -18.0, 18.0, 0.24, C.COL_CLEAR_H + 1.5, "recess_wall")
    b.box(g, "TS08 · 底层内墙黑色踢脚", -6.22, -6.16, -18.0, 18.0, 0.04, 0.26, "plinth_black")
    b.box(g, "TS08 · 底层主席台退台底地坪", -6.25, -4.00, -18.0, 18.0, 0.00, 0.05, "concrete_dark")
    # 退台内壁柱与双侧安全器材门（增强 fig-007.png 层次感，不再死黑一片）
    for v_pil in (-14.5, -7.8, 0.0, 7.8, 14.5):
        b.box(g, "TS08 · 底层退台分隔墙墩", -6.25, -5.95, v_pil - 0.24, v_pil + 0.24, 0.24, C.COL_CLEAR_H + 1.1, "gallery_wall")
        b.box(g, "TS08 · 底层内墙黑色踢脚", -6.26, -5.94, v_pil - 0.26, v_pil + 0.26, 0.04, 0.26, "plinth_black")
    for dm in (-14.5 + 3.2, 14.5 - 3.2):
        b.box(g, "TS08 · 底层防盗栅格门", -6.22, -6.10, dm - 0.72, dm + 0.72, 0.05, 2.24, "door_steel_dark")
        b.box(g, "TS08 · 底层防盗门框", -6.12, -6.04, dm - 0.78, dm - 0.70, 0.05, 2.28, "alu_frame")
        b.box(g, "TS08 · 底层防盗门框", -6.12, -6.04, dm + 0.70, dm + 0.78, 0.05, 2.28, "alu_frame")
        b.box(g, "TS08 · 底层防盗门框", -6.12, -6.04, dm - 0.78, dm + 0.78, 2.22, 2.30, "alu_frame")

    for v_pier in (-17.8, -11.2, 11.2, 17.8):
        b.box(g, "TS08 · 底层退台分隔墙墩", -6.35, -4.05, v_pier - 0.35, v_pier + 0.35, 0.24, C.COL_CLEAR_H + 1.2, "gallery_wall")
        b.box(g, "TS08 · 底层内墙黑色踢脚", -6.36, -4.04, v_pier - 0.37, v_pier + 0.37, 0.04, 0.25, "plinth_black")

    # 5b. 两侧功能房 / 厕所 / 器材室墙体（v ∈ [-43.5, -17.8] 与 [+17.8, +43.5]，核对 fig-003.png）
    for side in (-1, 1):
        v_a = 17.8 if side > 0 else -43.5
        v_b = 43.5 if side > 0 else -17.8
        b.box(g, "TS08 · 一层功能房外墙", -4.45, -4.10, v_a, v_b, 0.24, C.COL_CLEAR_H + 1.15, "gallery_wall")
        b.box(g, "TS08 · 底层内墙黑色踢脚", -4.46, -4.08, v_a, v_b, 0.04, 0.25, "plinth_black")

        bay_centers = [side * x for x in (21.2, 27.8, 34.2, 40.2)]
        for idx, vc in enumerate(bay_centers):
            # Round 2 修复：四框镂空铝合金推拉高窗，真实显露深色反射玻璃与凹口（宽 1.68 m × 高 0.96 m）
            w0, w1 = vc - 0.84, vc + 0.84
            z0, z1 = 1.92, 2.88
            # 窗洞背衬玻璃置于外墙前侧微凹槽，四边铝框前突 6 cm 包边
            b.box(g, "TS08 · 底层功能房玻璃", -4.11, -4.06, w0 + 0.05, w1 - 0.05, z0 + 0.05, z1 - 0.05, "window_glass")
            b.box(g, "TS08 · 底层功能房窗框", -4.11, -4.01, w0, w1, z0, z0 + 0.06, "alu_frame")  # 下框
            b.box(g, "TS08 · 底层功能房窗框", -4.11, -4.01, w0, w1, z1 - 0.06, z1, "alu_frame")  # 上框
            b.box(g, "TS08 · 底层功能房窗框", -4.11, -4.01, w0, w0 + 0.06, z0, z1, "alu_frame")  # 左框
            b.box(g, "TS08 · 底层功能房窗框", -4.11, -4.01, w1 - 0.06, w1, z0, z1, "alu_frame")  # 右框
            b.box(g, "TS08 · 底层功能房窗框", -4.08, -4.02, vc - 0.03, vc + 0.03, z0 + 0.05, z1 - 0.05, "alu_frame")  # 中梃

            if idx % 2 == 0:
                dm = vc + side * 2.10
                b.box(g, "TS08 · 底层防盗栅格门", -4.12, -4.05, dm - 0.60, dm + 0.60, 0.05, 2.22, "door_steel_dark")
                b.box(g, "TS08 · 底层防盗门框", -4.12, -4.00, dm - 0.66, dm - 0.58, 0.05, 2.26, "alu_frame")
                b.box(g, "TS08 · 底层防盗门框", -4.12, -4.00, dm + 0.58, dm + 0.66, 0.05, 2.26, "alu_frame")
                b.box(g, "TS08 · 底层防盗门框", -4.12, -4.00, dm - 0.66, dm + 0.66, 2.20, 2.28, "alu_frame")
                for k in range(5):
                    zk = 0.42 + k * 0.38
                    b.box(g, "TS08 · 底层防盗门栅条", -4.05, -4.01, dm - 0.58, dm + 0.58, zk, zk + 0.035, "alu_frame")

    # 6. 南北两端临跑道外置白色混凝土入口楼梯（内收至 v = ±52.6 爬升至 ±45.4，与端头敞开钢拱腿彻底拉开距离）
    for side in (-1, 1):
        n_steps = 18
        v_bot = side * 52.60
        v_top = side * 45.40
        u0, u1 = 0.04, 1.66
        for k in range(n_steps):
            t0 = k / n_steps
            t1 = (k + 1) / n_steps
            va = v_bot + (v_top - v_bot) * t0
            vb = v_bot + (v_top - v_bot) * t1
            v_lo, v_hi = min(va, vb), max(va, vb)
            zk = 0.04 + (C.CONCOURSE_Z - 0.04) * t1
            b.box(g, "TS08 · 南北端入口室外楼梯", u0, u1, v_lo, v_hi, -0.05, zk, "concrete_aisle")
        vp_lo, vp_hi = sorted((side * 45.40, side * 43.50))
        b.box(g, "TS08 · 南北端入口室外楼梯", -0.05, u1, vp_lo, vp_hi, C.CONCOURSE_Z - 0.35, C.CONCOURSE_Z, "concrete_white")
        b.box(g, "TS08 · 南北端外梯承托柱", u1 - 0.36, u1 - 0.04, vp_lo + 0.06, vp_lo + 0.38, -0.15, C.CONCOURSE_Z - 0.30, "concrete_white")
        b.box(g, "TS08 · 南北端外梯承托柱", u1 - 0.36, u1 - 0.04, vp_hi - 0.38, vp_hi - 0.06, -0.15, C.CONCOURSE_Z - 0.30, "concrete_white")
        vz_cheek = [
            (v_bot, -0.05),
            (v_top, -0.05),
            (v_top, C.CONCOURSE_Z + 0.25),
            (v_bot, 0.28),
        ]
        b.prism_vz(g, "TS08 · 南北端外梯白墙帮", vz_cheek, u1 - 0.14, u1 + 0.04, "concrete_white")
        for h_off in (0.98, 0.64, 0.34):
            rad = 0.025 if h_off > 0.90 else 0.014
            b.cylinder(g, "TS08 · 外梯不锈钢扶手", (u1 - 0.05, v_bot, 0.15 + h_off), (u1 - 0.05, v_top, C.CONCOURSE_Z + h_off), rad, "stainless", segments=6)
        for k in range(6):
            tk = k / 5.0
            vk = v_bot + (v_top - v_bot) * tk
            zk = 0.15 + (C.CONCOURSE_Z - 0.15) * tk
            b.cylinder(g, "TS08 · 外梯不锈钢扶手", (u1 - 0.05, vk, zk), (u1 - 0.05, vk, zk + 0.98), 0.020, "stainless", segments=6)


def _build_front_concourse_and_railing(b: Builder):
    """二层前部通廊与标志性 4 横杆拉丝不锈钢安全栏杆（核对 s66_crowd.jpg / fig-007.png / cem2026_1.jpg）。"""
    g = "02 · 前通廊与五色看台"

    rail_spans = [
        (-C.BOWL_HALF_L + 0.15, -45.45),
        (-43.45, 43.45),
        (45.45, C.BOWL_HALF_L - 0.15),
    ]
    z_base = C.FASCIA_TOP_Z
    u_rail = -0.14
    for v0, v1 in rail_spans:
        for z_off, rad in ((1.06, 0.032), (0.76, 0.015), (0.48, 0.015), (0.20, 0.015)):
            b.cylinder(g, "TS08 · 前通廊不锈钢栏杆", (u_rail, v0, z_base + z_off), (u_rail, v1, z_base + z_off), rad, "stainless", segments=6)
        n_posts = max(2, int(round((v1 - v0) / 1.95)) + 1)
        for k in range(n_posts):
            vk = v0 + (v1 - v0) * (k / (n_posts - 1))
            b.cylinder(g, "TS08 · 前通廊不锈钢栏杆", (u_rail, vk, z_base - 0.02), (u_rail, vk, z_base + 1.06), 0.023, "stainless", segments=6)

    for side in (-1, 1):
        vp_lo, vp_hi = sorted((side * 45.40, side * 43.50))
        u_out = 1.61
        for z_off, rad in ((1.06, 0.026), (0.72, 0.014), (0.38, 0.014)):
            b.cylinder(g, "TS08 · 前通廊不锈钢栏杆", (u_out, vp_lo, C.CONCOURSE_Z + z_off), (u_out, vp_hi, C.CONCOURSE_Z + z_off), rad, "stainless", segments=6)
            v_end = side * 43.50
            b.cylinder(g, "TS08 · 前通廊不锈钢栏杆", (u_rail, v_end, C.CONCOURSE_Z + z_off), (u_out, v_end, C.CONCOURSE_Z + z_off), rad, "stainless", segments=6)
        for vk in (vp_lo, 0.5 * (vp_lo + vp_hi), vp_hi):
            b.cylinder(g, "TS08 · 前通廊不锈钢栏杆", (u_out, vk, C.CONCOURSE_Z), (u_out, vk, C.CONCOURSE_Z + 1.06), 0.020, "stainless", segments=6)


def _build_tiered_bowl_and_vip(b: Builder):
    """22 排五色弧背阶梯看台、中央主席台礼仪退台与翼墙、4 条白色径向楼梯、2 座紧凑真掏空内凹通道口。"""
    g = "02 · 前通廊与五色看台"

    vom_cuts = [(vc - C.VOMITORY_HALF_V, vc + C.VOMITORY_HALF_V) for vc in C.VOMITORY_CENTERS]
    aisle_cuts = [(ac - C.AISLE_HALF_W, ac + C.AISLE_HALF_W) for ac in C.AISLE_CENTERS]
    vip_wall_cuts = [(-C.VIP_HALF_V - 0.22, -C.VIP_HALF_V + 0.22), (C.VIP_HALF_V - 0.22, C.VIP_HALF_V + 0.22)]

    for r in range(C.NUM_TIERS):
        u_f = C.FRONT_WALK_U - r * C.TIER_TREAD
        u_b = u_f - C.TIER_TREAD
        z_top = C.CONCOURSE_Z + (r + 1) * C.TIER_RISE
        z_bot = max(C.CONCOURSE_Z - 0.35, z_top - C.TIER_RISE - 0.48)

        u_need = u_f - 0.12
        dx = C.BACK_ARC_UC - (u_need - 0.42)
        if dx >= C.BACK_ARC_R:
            continue
        v_lim = min(C.BOWL_HALF_L - 0.25, math.sqrt(max(0.0, C.BACK_ARC_R ** 2 - dx ** 2)))
        if v_lim < 1.0:
            continue

        cuts = list(aisle_cuts) + list(vip_wall_cuts)
        if C.VOMITORY_ROW_START <= r <= C.VOMITORY_ROW_END:
            cuts.extend(vom_cuts)
        if r <= 5:
            cuts.append((-C.VIP_HALF_V + 0.20, C.VIP_HALF_V - 0.20))

        for z_idx in range(len(C.ZONE_MATS)):
            za = max(-v_lim, C.ZONE_SPLITS[z_idx])
            zb = min(v_lim, C.ZONE_SPLITS[z_idx + 1])
            if zb <= za + 0.05:
                continue
            mat_key = C.ZONE_MATS[z_idx]
            obj_name = f"TS08 · 看台坐阶 · {['南绿区', '南中黄区', '中央红主席台', '北中蓝区', '北灰区'][z_idx]}"
            for sa, sb in _subtract_intervals((za, zb), cuts):
                # 仅在贴近弧形背墙的区段才细分，直线段直接整段成块，既光滑又省面！
                ub_a = C.u_back_wall(sa) + 0.40
                ub_b = C.u_back_wall(sb) + 0.40
                n_sub = 1 if (ub_a <= u_b and ub_b <= u_b) else max(2, int(math.ceil((sb - sa) / 2.6)))
                for k in range(n_sub):
                    v0 = sa + (sb - sa) * (k / n_sub)
                    v1 = sa + (sb - sa) * ((k + 1) / n_sub)
                    ub0 = max(u_b, C.u_back_wall(v0) + 0.40)
                    ub1 = max(u_b, C.u_back_wall(v1) + 0.40)
                    if ub0 >= u_f - 0.04 and ub1 >= u_f - 0.04:
                        continue
                    ub0 = min(ub0, u_f - 0.04)
                    ub1 = min(ub1, u_f - 0.04)
                    # 主体踏阶（略退 0.025 m 留出前缘挑唇阴角，使 22 排阶梯线条在远近景均锋利可读）
                    poly_body = [(u_f - 0.025, v0), (u_f - 0.025, v1), (ub1, v1), (ub0, v0)]
                    b.prism_uv(g, obj_name, poly_body, z_bot, z_top - 0.055, mat_key)
                    # 5.5 cm 厚前挑 2.5 cm 的混凝土坐板顶面唇口
                    poly_lip = [(u_f, v0), (u_f, v1), (ub1, v1), (ub0, v0)]
                    b.prism_uv(g, obj_name, poly_lip, z_top - 0.055, z_top, mat_key)

        for ac in C.AISLE_CENTERS:
            a0, a1 = ac - C.AISLE_HALF_W, ac + C.AISLE_HALF_W
            if abs(abs(ac) - C.VIP_HALF_V) < 0.5:
                continue
            if a1 < -v_lim or a0 > v_lim:
                continue
            ub_a = max(u_b, C.u_back_wall(ac) + 0.40)
            if ub_a >= u_f - 0.06:
                continue
            u_mid = 0.5 * (u_f + ub_a)
            z_mid = z_top - 0.5 * C.TIER_RISE
            b.box(g, "TS08 · 看台白色径向阶梯", u_mid, u_f, a0, a1, z_bot, z_mid, "concrete_aisle")
            b.box(g, "TS08 · 看台白色径向阶梯", ub_a, u_mid, a0, a1, z_bot, z_top, "concrete_aisle")

    # 2. 顶部靠背墙环通走道
    n_top = 36
    for i in range(n_top):
        v0 = -C.BOWL_HALF_L + (2.0 * C.BOWL_HALF_L) * (i / n_top)
        v1 = -C.BOWL_HALF_L + (2.0 * C.BOWL_HALF_L) * ((i + 1) / n_top)
        u_w0 = C.u_back_wall(v0) + 0.40
        u_w1 = C.u_back_wall(v1) + 0.40
        r_max = 0
        for r in range(C.NUM_TIERS):
            u_f = C.FRONT_WALK_U - r * C.TIER_TREAD
            if max(u_w0, u_w1) < u_f - 0.18:
                r_max = r
        u_top_front = max(C.FRONT_WALK_U - (r_max + 1) * C.TIER_TREAD, min(u_w0, u_w1) + 0.08)
        z_top_walk = C.CONCOURSE_Z + (r_max + 1) * C.TIER_RISE
        if u_top_front > max(u_w0, u_w1) + 0.06:
            poly = [(u_top_front, v0), (u_top_front, v1), (u_w1, v1), (u_w0, v0)]
            b.prism_uv(g, "TS08 · 看台顶部环通走道", poly, z_top_walk - 0.42, z_top_walk, "concrete_aisle")

    # 3. 看台后下腹腔承托箱体
    for i in range(32):
        v0 = -C.BOWL_HALF_L + 1.0 + (2.0 * (C.BOWL_HALF_L - 1.0)) * (i / 32)
        v1 = -C.BOWL_HALF_L + 1.0 + (2.0 * (C.BOWL_HALF_L - 1.0)) * ((i + 1) / 32)
        vm = 0.5 * (v0 + v1)
        u_w0 = C.u_back_wall(v0) + 0.35
        u_w1 = C.u_back_wall(v1) + 0.35
        u_front_core = -4.35 if abs(vm) > 17.8 else -6.30
        if max(u_w0, u_w1) >= u_front_core - 0.25:
            continue
        z_hi = C.CONCOURSE_Z + 1.0
        if any(abs(vm - vc) < C.VOMITORY_HALF_V + 0.4 for vc in C.VOMITORY_CENTERS):
            z_hi = C.CONCOURSE_Z - 0.20
        poly = [(u_front_core, v0), (u_front_core, v1), (u_w1, v1), (u_w0, v0)]
        b.prism_uv("01 · 底层柱廊与基础", "TS08 · 看台下层承托箱体", poly, C.FOOTING_Z, z_hi, "concrete_rear")

    # 4. 中央主席台礼仪退台（VIP Rostrum，4 级宽踏面礼仪台 + 后缘白色分隔矮墙与不锈钢扶手）
    vip_v0, vip_v1 = -C.VIP_HALF_V + 1.15, C.VIP_HALF_V - 1.15
    vip_tread = (6 * C.TIER_TREAD) / 4.0
    for k in range(4):
        uf = C.FRONT_WALK_U - k * vip_tread
        ub = uf - vip_tread
        zk = C.CONCOURSE_Z + 0.36 + k * 0.44
        b.box(g, "TS08 · 中央主席台礼仪阶梯", ub, uf - 0.025, vip_v0, vip_v1, C.CONCOURSE_Z - 0.35, zk - 0.055, "tier_coral")
        b.box(g, "TS08 · 中央主席台礼仪阶梯", ub, uf, vip_v0, vip_v1, zk - 0.055, zk, "tier_coral")
    u_vip_back = C.FRONT_WALK_U - 4 * vip_tread
    z_vip_top = C.CONCOURSE_Z + 0.36 + 3 * 0.44
    b.box(g, "TS08 · 主席台后缘分隔矮墙", u_vip_back - 0.24, u_vip_back + 0.04, vip_v0, vip_v1, z_vip_top - 0.20, z_vip_top + 0.58, "concrete_white")
    b.cylinder(g, "TS08 · 主席台不锈钢扶手", (u_vip_back - 0.10, vip_v0, z_vip_top + 0.96), (u_vip_back - 0.10, vip_v1, z_vip_top + 0.96), 0.026, "stainless", segments=6)
    for k in range(13):
        vk = vip_v0 + (vip_v1 - vip_v0) * (k / 12.0)
        b.cylinder(g, "TS08 · 主席台不锈钢扶手", (u_vip_back - 0.10, vk, z_vip_top + 0.56), (u_vip_back - 0.10, vk, z_vip_top + 0.96), 0.017, "stainless", segments=6)

    for side in (-1, 1):
        vw = side * C.VIP_HALF_V
        u_end_w = C.FRONT_WALK_U - 16 * C.TIER_TREAD
        z_end_w = C.CONCOURSE_Z + 16 * C.TIER_RISE
        poly_uz = [
            (C.FRONT_WALK_U + 0.05, C.CONCOURSE_Z - 0.25),
            (u_end_w, z_end_w - 0.35),
            (u_end_w, z_end_w + 0.90),
            (C.FRONT_WALK_U + 0.05, C.CONCOURSE_Z + 1.02),
        ]
        b.prism_uz(g, "TS08 · 中央主席台白色翼墙", poly_uz, vw - 0.19, vw + 0.19, "concrete_white")
        b.cylinder(g, "TS08 · 主席台不锈钢扶手", (C.FRONT_WALK_U + 0.02, vw, C.CONCOURSE_Z + 1.18), (u_end_w, vw, z_end_w + 1.06), 0.022, "stainless", segments=6)

        va_s, vb_s = sorted((vw - side * 0.20, vw - side * 1.15))
        for r in range(6):
            uf = C.FRONT_WALK_U - r * C.TIER_TREAD
            ub = uf - C.TIER_TREAD
            zt = C.CONCOURSE_Z + (r + 1) * C.TIER_RISE
            zm = zt - 0.5 * C.TIER_RISE
            um = 0.5 * (uf + ub)
            b.box(g, "TS08 · 看台白色径向阶梯", um, uf, va_s, vb_s, C.CONCOURSE_Z - 0.35, zm, "concrete_aisle")
            b.box(g, "TS08 · 看台白色径向阶梯", ub, um, va_s, vb_s, C.CONCOURSE_Z - 0.35, zt, "concrete_aisle")

    # 5. 两座紧凑真掏空内凹楼梯通道口（5 排深 = 4.2 m，核对 271.jpg x=415 与 s66_aerial.jpg）
    for vc in C.VOMITORY_CENTERS:
        v0 = vc - C.VOMITORY_HALF_V
        v1 = vc + C.VOMITORY_HALF_V
        u_front_v = C.FRONT_WALK_U - C.VOMITORY_ROW_START * C.TIER_TREAD
        u_back_v = C.FRONT_WALK_U - (C.VOMITORY_ROW_END + 1) * C.TIER_TREAD
        z_front_v = C.CONCOURSE_Z + C.VOMITORY_ROW_START * C.TIER_RISE
        z_back_v = C.CONCOURSE_Z + (C.VOMITORY_ROW_END + 1) * C.TIER_RISE

        z_well_bot = C.CONCOURSE_Z - 0.45
        b.box(g, "TS08 · 通道箱深阴影内底", u_back_v - 0.20, u_front_v + 0.20, v0 - 0.04, v1 + 0.04, z_well_bot - 0.25, z_well_bot, "interior_dark")
        # 通道前口下方深幽阴影门洞（从上方清晰看出楼梯穿入看台腹腔）
        b.box(g, "TS08 · 通道箱内部暗门洞", u_front_v - 0.30, u_front_v + 0.12, v0 + 0.18, v1 - 0.18, z_well_bot, z_front_v + 0.15, "interior_dark")
        n_vsteps = 9
        for k in range(n_vsteps):
            tk0 = k / n_vsteps
            tk1 = (k + 1) / n_vsteps
            ua = u_back_v + (u_front_v - u_back_v - 0.65) * tk0
            ub = u_back_v + (u_front_v - u_back_v - 0.65) * tk1
            zk = z_back_v - (z_back_v - (z_well_bot + 0.25)) * tk0
            b.box(g, "TS08 · 通道箱下行内阶", ua, ub, v0 + 0.18, v1 - 0.18, z_well_bot, zk, "concrete_aisle")

        # 紧凑白色矮挡墙（比邻侧坐阶高 0.72 m，加不锈钢扶手后总高 ~0.98 m，不再笨重突兀）
        poly_side = [
            (u_front_v + 0.08, z_well_bot),
            (u_back_v - 0.14, z_well_bot),
            (u_back_v - 0.14, z_back_v + 0.72),
            (u_front_v + 0.08, z_front_v + 0.72),
        ]
        b.prism_uz(g, "TS08 · 白色内凹通道箱围壁", poly_side, v0 - 0.02, v0 + 0.18, "concrete_white")
        b.prism_uz(g, "TS08 · 白色内凹通道箱围壁", poly_side, v1 - 0.18, v1 + 0.02, "concrete_white")
        b.box(g, "TS08 · 白色内凹通道箱围壁", u_front_v - 0.10, u_front_v + 0.08, v0, v1, z_front_v - 0.20, z_front_v + 0.72, "concrete_white")
        # 顶缘不锈钢栏杆与中央下行扶手
        b.cylinder(g, "TS08 · 通道箱不锈钢栏杆", (u_front_v, v0 + 0.08, z_front_v + 0.96), (u_back_v - 0.06, v0 + 0.08, z_back_v + 0.96), 0.020, "stainless", segments=6)
        b.cylinder(g, "TS08 · 通道箱不锈钢栏杆", (u_front_v, v1 - 0.08, z_front_v + 0.96), (u_back_v - 0.06, v1 - 0.08, z_back_v + 0.96), 0.020, "stainless", segments=6)
        b.cylinder(g, "TS08 · 通道箱不锈钢栏杆", (u_front_v, v0 + 0.08, z_front_v + 0.96), (u_front_v, v1 - 0.08, z_front_v + 0.96), 0.022, "stainless", segments=6)
        b.cylinder(g, "TS08 · 通道箱不锈钢栏杆", (u_back_v, vc, z_back_v + 0.84), (u_front_v - 0.70, vc, z_well_bot + 1.15), 0.022, "stainless", segments=6)


def _build_curved_rear_wall_and_walkway(b: Builder):
    """西侧平滑圆弧混凝土背墙、11 道结构壁柱、白色压顶、端头收口墙及 CAD 图 3-43 外绕步道与 4 处衔接短梯。"""
    g = "03 · 弧形背墙与外绕步梯"

    n_seg = 40
    wall_thick = 0.44
    for i in range(n_seg):
        v0 = -C.BOWL_HALF_L + (2.0 * C.BOWL_HALF_L) * (i / n_seg)
        v1 = -C.BOWL_HALF_L + (2.0 * C.BOWL_HALF_L) * ((i + 1) / n_seg)
        uo0, uo1 = C.u_back_wall(v0), C.u_back_wall(v1)
        ui0, ui1 = uo0 + wall_thick, uo1 + wall_thick
        zt0, zt1 = C.back_wall_top_z(v0), C.back_wall_top_z(v1)

        bot4 = [(uo0, v0, C.FOOTING_Z), (ui0, v0, C.FOOTING_Z), (ui1, v1, C.FOOTING_Z), (uo1, v1, C.FOOTING_Z)]
        top4 = [(uo0, v0, zt0), (ui0, v0, zt0), (ui1, v1, zt1), (uo1, v1, zt1)]
        b.hex_solid(g, "TS08 · 西侧弧形混凝土背墙", bot4, top4, "concrete_rear")

        c_bot = [(uo0 - 0.09, v0, zt0 - 0.02), (ui0 + 0.09, v0, zt0 - 0.02), (ui1 + 0.09, v1, zt1 - 0.02), (uo1 - 0.09, v1, zt1 - 0.02)]
        c_top = [(uo0 - 0.09, v0, zt0 + 0.16), (ui0 + 0.09, v0, zt0 + 0.16), (ui1 + 0.09, v1, zt1 + 0.16), (uo1 - 0.09, v1, zt1 + 0.16)]
        b.hex_solid(g, "TS08 · 弧形背墙白色压顶", c_bot, c_top, "concrete_white")

    # Round 2 新增：与 11 榀屋面 V 型钢支座对齐的西侧外立面结构壁柱与底部防潮勒脚（克制建筑构造，不臆造门牌窗洞）
    for i in range(C.NUM_RADIAL_BAYS + 1):
        f = -1.0 + 2.0 * (i / C.NUM_RADIAL_BAYS)
        v_p = max(-C.BOWL_HALF_L + 1.2, min(C.BOWL_HALF_L - 1.2, f * C.CANOPY_HALF_V * 0.965))
        va, vb = v_p - 0.24, v_p + 0.24
        ua, ub = C.u_back_wall(va), C.u_back_wall(vb)
        zta, ztb = C.back_wall_top_z(va), C.back_wall_top_z(vb)
        p_bot = [(ua - 0.22, va, C.FOOTING_Z), (ua + 0.06, va, C.FOOTING_Z), (ub + 0.06, vb, C.FOOTING_Z), (ub - 0.22, vb, C.FOOTING_Z)]
        p_top = [(ua - 0.22, va, zta), (ua + 0.06, va, zta), (ub + 0.06, vb, ztb), (ub - 0.22, vb, ztb)]
        b.hex_solid(g, "TS08 · 弧形背墙竖向结构壁柱", p_bot, p_top, "concrete_white")

    # 南北两端尖角斜墙封口与顶缘微挑压顶帽
    for side in (-1, 1):
        ve = side * C.BOWL_HALF_L
        u_end_back = C.u_back_wall(ve)
        zt_end = C.back_wall_top_z(ve)
        va, vb = (ve - 0.36, ve) if side > 0 else (ve, ve + 0.36)
        poly_end = [
            (0.05, C.FOOTING_Z),
            (u_end_back, C.FOOTING_Z),
            (u_end_back, zt_end + 0.16),
            (0.05, C.FASCIA_TOP_Z + 0.92),
        ]
        b.prism_uz(g, "TS08 · 南北端头白色收口墙", poly_end, va, vb, "concrete_white")
        # 端墙斜顶微挑 6 cm 压顶帽
        cap_end = [
            (0.10, C.FASCIA_TOP_Z + 0.88),
            (u_end_back - 0.08, zt_end + 0.12),
            (u_end_back - 0.08, zt_end + 0.24),
            (0.10, C.FASCIA_TOP_Z + 1.00),
        ]
        b.prism_uz(g, "TS08 · 弧形背墙白色压顶", cap_end, va - 0.06, vb + 0.06, "concrete_white")

    # CAD 图 3-43 证实的西侧弧形外绕步道 + 4 处对应 CAD 符号的分级踏步与金属栏杆
    walk_w = 1.55
    # 4 处 CAD 步梯区间（对称位于外段 ±44 m 与内段 ±22 m，抬升中央平缓环台至 z=0.68 m）
    def walk_z(v: float) -> float:
        av = abs(v)
        if av >= 47.0:
            return 0.08
        if av >= 41.0:
            return 0.08 + 0.30 * (47.0 - av) / 6.0
        if av >= 26.0:
            return 0.38
        if av >= 20.0:
            return 0.38 + 0.30 * (26.0 - av) / 6.0
        return 0.68

    for i in range(n_seg):
        v0 = -C.BOWL_HALF_L + (2.0 * C.BOWL_HALF_L) * (i / n_seg)
        v1 = -C.BOWL_HALF_L + (2.0 * C.BOWL_HALF_L) * ((i + 1) / n_seg)
        ui0, ui1 = C.u_back_wall(v0) - 0.02, C.u_back_wall(v1) - 0.02
        uo0, uo1 = ui0 - walk_w, ui1 - walk_w
        z0, z1 = walk_z(v0), walk_z(v1)
        bot4 = [(uo0, v0, C.FOOTING_Z + 0.20), (ui0, v0, C.FOOTING_Z + 0.20), (ui1, v1, C.FOOTING_Z + 0.20), (uo1, v1, C.FOOTING_Z + 0.20)]
        top4 = [(uo0, v0, z0), (ui0, v0, z0), (ui1, v1, z1), (uo1, v1, z1)]
        b.hex_solid(g, "TS08 · 西侧弧形外绕步道", bot4, top4, "apron_paver")
        k_bot = [(uo0 - 0.14, v0, C.FOOTING_Z + 0.20), (uo0, v0, C.FOOTING_Z + 0.20), (uo1, v1, C.FOOTING_Z + 0.20), (uo1 - 0.14, v1, C.FOOTING_Z + 0.20)]
        k_top = [(uo0 - 0.14, v0, z0 + 0.10), (uo0, v0, z0 + 0.10), (uo1, v1, z1 + 0.10), (uo1 - 0.14, v1, z1 + 0.10)]
        b.hex_solid(g, "TS08 · 西侧步道混凝土路牙", k_bot, k_top, "concrete_white")

    # 4 处 CAD 外绕短梯细化踏步（每处 4 级明晰台阶）
    for side in (-1, 1):
        for va_r, vb_r, za_r, zb_r in ((47.0, 41.0, 0.08, 0.38), (26.0, 20.0, 0.38, 0.68)):
            n_st = 4
            for k in range(n_st):
                t0, t1 = k / n_st, (k + 1) / n_st
                s0 = side * (va_r + (vb_r - va_r) * t0)
                s1 = side * (va_r + (vb_r - va_r) * t1)
                v_lo, v_hi = min(s0, s1), max(s0, s1)
                zk = za_r + (zb_r - za_r) * t1
                ui0, ui1 = C.u_back_wall(v_lo) - 0.02, C.u_back_wall(v_hi) - 0.02
                uo0, uo1 = ui0 - walk_w, ui1 - walk_w
                bot4 = [(uo0, v_lo, C.FOOTING_Z + 0.25), (ui0, v_lo, C.FOOTING_Z + 0.25), (ui1, v_hi, C.FOOTING_Z + 0.25), (uo1, v_hi, C.FOOTING_Z + 0.25)]
                top4 = [(uo0, v_lo, zk), (ui0, v_lo, zk), (ui1, v_hi, zk), (uo1, v_hi, zk)]
                b.hex_solid(g, "TS08 · 西侧外绕步道短梯", bot4, top4, "concrete_aisle")


def build_bowl(b: Builder):
    """构建完整看台底层柱廊、五色阶梯碗体、主席台、双内凹通道箱与弧形背墙。"""
    _build_ground_apron_and_colonnade(b)
    _build_front_concourse_and_railing(b)
    _build_tiered_bowl_and_vip(b)
    _build_curved_rear_wall_and_walkway(b)

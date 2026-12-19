# SPDX-License-Identifier: GPL-3.0-only
"""泰山 TS-008（东区运动场西看台 / 主席台）129 m 三弦空间管桁架主拱、双拱座、放射状三角屋面桁架、
V 型后支座、弧形檩条、白色张拉 PTFE 膜结构与拱下投光灯群。

Round 2 精细返修：
  - 彻底修正南北混凝土拱座外形与锚固钢套筒深度，保证 3 根主弦管与暗灰钢支座板严丝合缝锚入内斜面，背面零穿出；
  - 提升主拱饱满拱肩曲率并与两端看台收口墙彻底拉开畅亮三角天缝（复现 s66_aerial.jpg & 271.jpg）；
  - 优化管件与膜面网格分段数，在增强节点细节的同时将总三角面控制在 6 万面轻量参考预算内。
"""
from __future__ import annotations
import math
import config as C
from geom import Builder


def _v_add(a, b):
    return (a[0] + b[0], a[1] + b[1], a[2] + b[2])


def _v_sub(a, b):
    return (a[0] - b[0], a[1] - b[1], a[2] - b[2])


def _v_scale(a, k: float):
    return (a[0] * k, a[1] * k, a[2] * k)


def _v_lerp(a, b, t: float):
    return (a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t)


def _build_abutments(b: Builder):
    """南北两端白色宽顶梯形混凝土拱座及内斜面暗灰钢锚固底板（零背穿，核对 271.jpg & s66_aerial.jpg）。"""
    g = "04 · 拱座与129m空间管桁架主拱"
    u0 = C.ABUT_U_CENTER - 1.50   # -0.85 m
    u1 = C.ABUT_U_CENTER + 1.50   # +2.15 m（距外跑道 u=+3.30 留 1.15 m，距高杆灯 u=+4.51 留 2.36 m）

    for side in (-1, 1):
        # Round 3：宽顶梯形混凝土拱座，内迎拱面斜交承接 3 根主弦管与外露暗灰钢锚固法兰靴，背面绝对零穿出
        v_in = side * C.ABUT_V_INNER
        v_pin = side * (C.ABUT_V_INNER + 1.45)
        v_pout = side * (C.ABUT_V_PEAK + 0.15)
        v_out = side * C.ABUT_V_OUTER
        vz_main = [
            (v_in, C.FOOTING_Z),
            (v_out, C.FOOTING_Z),
            (v_out, 0.55),
            (v_pout, 3.48),
            (v_pin, 3.48),
            (v_in, 2.25),
        ]
        b.prism_vz(g, "TS08 · 南北主拱混凝土拱座", vz_main, u0, u1, "concrete_white")

        # 底座外扩基础台脚（稳固压实地面，埋深至 FOOTING_Z）
        v_lo, v_hi = sorted((v_in - side * 0.35, v_out + side * 0.40))
        b.box(g, "TS08 · 拱座外扩基础台脚", u0 - 0.28, u1 + 0.28, v_lo, v_hi, C.FOOTING_Z, 0.24, "concrete_aisle")

        # 拱座迎拱斜面上的外露暗灰钢锚固底板与套筒（3 根主弦管清晰落于法兰靴，严丝合缝且绝不穿出背面）
        cf, crt, crb = C.arch_chords(side * 0.992)
        t_vec, _, _ = C.arch_frame(side * 0.992)
        for ch_pt in (cf, crt, crb):
            p_in = _v_add(ch_pt, _v_scale(t_vec, side * 0.22))
            p_out = _v_sub(ch_pt, _v_scale(t_vec, side * 0.55))
            b.cylinder(g, "TS08 · 拱脚钢锚固底板与套筒", p_in, p_out, 0.22, "steel_anchor", segments=8)
            # 紧贴迎拱面的六角钢法兰法兰环
            p_f0 = _v_sub(ch_pt, _v_scale(t_vec, side * 0.08))
            p_f1 = _v_sub(ch_pt, _v_scale(t_vec, side * 0.24))
            b.cylinder(g, "TS08 · 拱脚钢锚固底板与套筒", p_f0, p_f1, 0.32, "steel_anchor", segments=8)


def _build_mega_arch(b: Builder):
    """129 m 跨度三弦倒三角白色空间管桁架主拱（36 节全三角腹杆与横环，核对 s66_highjump.jpg & s66_aerial.jpg）。"""
    g = "04 · 拱座与129m空间管桁架主拱"
    n = C.ARCH_SEGMENTS
    stations_f, stations_rt, stations_rb, radii_chord = [], [], [], []

    for i in range(n + 1):
        s = -1.0 + 2.0 * (i / n)
        cf, crt, crb = C.arch_chords(s)
        stations_f.append(cf)
        stations_rt.append(crt)
        stations_rb.append(crb)
        r = 0.125 + 0.028 * (1.0 - s * s)
        radii_chord.append(r)

    # 1. 三根连续光滑主弦管
    b.tube_polyline(g, "TS08 · 主拱三弦白漆主钢管", stations_f, radii_chord, "steel_white", segments=8)
    b.tube_polyline(g, "TS08 · 主拱三弦白漆主钢管", stations_rt, radii_chord, "steel_white", segments=8)
    b.tube_polyline(g, "TS08 · 主拱三弦白漆主钢管", stations_rb, radii_chord, "steel_white", segments=8)
    b.mark_smooth(g, "TS08 · 主拱三弦白漆主钢管")

    # 2. 逐节三角横环杆与三面交错斜腹杆
    r_ring = 0.062
    r_diag = 0.052
    for i in range(n + 1):
        b.cylinder(g, "TS08 · 主拱三角横环与斜腹杆", stations_f[i], stations_rt[i], r_ring, "steel_white", segments=6)
        b.cylinder(g, "TS08 · 主拱三角横环与斜腹杆", stations_f[i], stations_rb[i], r_ring, "steel_white", segments=6)
        b.cylinder(g, "TS08 · 主拱三角横环与斜腹杆", stations_rt[i], stations_rb[i], r_ring, "steel_white", segments=6)

        if i < n:
            if i % 2 == 0:
                b.cylinder(g, "TS08 · 主拱三角横环与斜腹杆", stations_f[i], stations_rt[i + 1], r_diag, "steel_white", segments=6)
                b.cylinder(g, "TS08 · 主拱三角横环与斜腹杆", stations_f[i], stations_rb[i + 1], r_diag, "steel_white", segments=6)
                b.cylinder(g, "TS08 · 主拱三角横环与斜腹杆", stations_rt[i], stations_rb[i + 1], r_diag, "steel_white", segments=6)
            else:
                b.cylinder(g, "TS08 · 主拱三角横环与斜腹杆", stations_rt[i], stations_f[i + 1], r_diag, "steel_white", segments=6)
                b.cylinder(g, "TS08 · 主拱三角横环与斜腹杆", stations_rb[i], stations_f[i + 1], r_diag, "steel_white", segments=6)
                b.cylinder(g, "TS08 · 主拱三角横环与斜腹杆", stations_rb[i], stations_rt[i + 1], r_diag, "steel_white", segments=6)

    # 3. 主拱中段下挂 6 组体育场 LED 投光灯群
    g_light = "06 · 主拱投光灯群"
    for s_l in (-0.50, -0.30, -0.10, 0.10, 0.30, 0.50):
        _cf, _crt, crb = C.arch_chords(s_l)
        t_vec, n_vec, _p_vec = C.arch_frame(s_l)
        base_pt = _v_add(crb, _v_scale(n_vec, -0.46))
        bar_a = _v_add(base_pt, _v_scale(t_vec, -1.25))
        bar_b = _v_add(base_pt, _v_scale(t_vec, 1.25))
        b.cylinder(g_light, "TS08 · 拱下投光灯钢支架", bar_a, bar_b, 0.040, "steel_white", segments=6)
        for k_s in (-0.85, 0.85):
            pt_bar = _v_add(base_pt, _v_scale(t_vec, k_s))
            pt_up = _v_add(crb, _v_scale(t_vec, k_s))
            b.cylinder(g_light, "TS08 · 拱下投光灯钢支架", pt_bar, pt_up, 0.032, "steel_white", segments=6)

        for k_f in (-0.90, -0.30, 0.30, 0.90):
            lp = _v_add(base_pt, _v_scale(t_vec, k_f))
            aim_dir = (0.78, 0.0, -0.62)
            p_back = _v_sub(lp, _v_scale(aim_dir, 0.12))
            p_front = _v_add(lp, _v_scale(aim_dir, 0.14))
            p_lens = _v_add(lp, _v_scale(aim_dir, 0.165))
            b.beam(g_light, "TS08 · 体育场LED投光灯壳", p_back, p_front, 0.44, 0.32, "floodlight_body")
            b.beam(g_light, "TS08 · 体育场LED投光灯面", p_front, p_lens, 0.38, 0.26, "floodlight_lens")


def _radial_rib_points(rib_idx: int, nu: int = 10):
    """计算第 rib_idx 榀放射状弧形屋面桁架的上下弦曲线点列。"""
    f = -1.0 + 2.0 * (rib_idx / C.NUM_RADIAL_BAYS)
    v_front = f * C.CANOPY_HALF_V
    s_arch = v_front / C.ARCH_HALF_SPAN
    _cf, crt, crb = C.arch_chords(s_arch)

    v_rear = max(-C.BOWL_HALF_L + 1.2, min(C.BOWL_HALF_L - 1.2, v_front * 0.965))
    u_rear = C.u_back_wall(v_rear) + 0.22
    z_wall_top = C.back_wall_top_z(v_rear) + 0.16

    v_strut_h = 0.72 + 0.96 * max(0.0, 1.0 - f * f)
    p_rear_top = (u_rear, v_rear, z_wall_top + v_strut_h)
    p_rear_bot = (u_rear, v_rear, z_wall_top + v_strut_h - 0.54)
    rear_wall_anchor = (u_rear, v_rear, z_wall_top)

    span_u = crt[0] - p_rear_top[0]
    span_v = crt[1] - p_rear_top[1]
    sl = math.hypot(span_u, span_v)
    lat_u, lat_v = -span_v / sl, span_u / sl

    camber = 0.50 + 0.95 * max(0.0, 1.0 - f * f)
    half_w = 0.34

    top_l, top_r, bot_c, center_top = [], [], [], []
    for k in range(nu + 1):
        t = k / nu
        arch_lift = camber * math.sin(math.pi * t)
        pt = _v_lerp(p_rear_top, crt, t)
        pt = (pt[0], pt[1], pt[2] + arch_lift)

        pb = _v_lerp(p_rear_bot, crb, t)
        depth_bulge = 0.24 * math.sin(math.pi * t)
        pb = (pb[0], pb[1], pb[2] + arch_lift - depth_bulge)

        center_top.append(pt)
        top_l.append((pt[0] - half_w * lat_u, pt[1] - half_w * lat_v, pt[2]))
        top_r.append((pt[0] + half_w * lat_u, pt[1] + half_w * lat_v, pt[2]))
        bot_c.append(pb)

    return center_top, top_l, top_r, bot_c, rear_wall_anchor, s_arch


def _build_radial_trusses_purlins_and_membrane(b: Builder):
    """11 榀放射状弧形三角管桁架、背墙 V 型支座、5 道弧形纵向檩条与 10 跨白色张拉 PTFE 膜结构屋面。"""
    g_truss = "05 · 屋面放射桁架与张拉膜"
    nu = 10
    ribs = [_radial_rib_points(i, nu=nu) for i in range(C.NUM_RADIAL_BAYS + 1)]

    for ct, tl, tr, bc, anchor, _sa in ribs:
        b.tube_polyline(g_truss, "TS08 · 屋面放射三角管桁架", tl, 0.068, "steel_white", segments=6)
        b.tube_polyline(g_truss, "TS08 · 屋面放射三角管桁架", tr, 0.068, "steel_white", segments=6)
        b.tube_polyline(g_truss, "TS08 · 屋面放射三角管桁架", bc, 0.075, "steel_white", segments=6)

        for k in range(nu + 1):
            b.cylinder(g_truss, "TS08 · 屋面放射桁架腹杆", tl[k], tr[k], 0.036, "steel_white", segments=5)
            b.cylinder(g_truss, "TS08 · 屋面放射桁架腹杆", tl[k], bc[k], 0.036, "steel_white", segments=5)
            b.cylinder(g_truss, "TS08 · 屋面放射桁架腹杆", tr[k], bc[k], 0.036, "steel_white", segments=5)
            if k < nu:
                if k % 2 == 0:
                    b.cylinder(g_truss, "TS08 · 屋面放射桁架腹杆", tl[k], bc[k + 1], 0.030, "steel_white", segments=5)
                    b.cylinder(g_truss, "TS08 · 屋面放射桁架腹杆", tr[k], bc[k + 1], 0.030, "steel_white", segments=5)
                    b.cylinder(g_truss, "TS08 · 屋面放射桁架腹杆", tl[k], tr[k + 1], 0.028, "steel_white", segments=5)
                else:
                    b.cylinder(g_truss, "TS08 · 屋面放射桁架腹杆", bc[k], tl[k + 1], 0.030, "steel_white", segments=5)
                    b.cylinder(g_truss, "TS08 · 屋面放射桁架腹杆", bc[k], tr[k + 1], 0.030, "steel_white", segments=5)
                    b.cylinder(g_truss, "TS08 · 屋面放射桁架腹杆", tr[k], tl[k + 1], 0.028, "steel_white", segments=5)

        au, av, az = anchor
        p_foot_s = (au, av - 0.62, az - 0.02)
        p_foot_n = (au, av + 0.62, az - 0.02)
        b.box(g_truss, "TS08 · 背墙支座锚固钢板", au - 0.24, au + 0.24, av - 0.85, av + 0.85, az - 0.02, az + 0.06, "steel_anchor")
        b.cylinder(g_truss, "TS08 · 背墙V型钢支座", p_foot_s, tl[0], 0.065, "steel_white", segments=6)
        b.cylinder(g_truss, "TS08 · 背墙V型钢支座", p_foot_n, tr[0], 0.065, "steel_white", segments=6)
        b.cylinder(g_truss, "TS08 · 背墙V型钢支座", (au, av, az), bc[0], 0.075, "steel_white", segments=6)
        b.cylinder(g_truss, "TS08 · 背墙V型钢支座", (au, av, az + 0.04), bc[1], 0.062, "steel_white", segments=6)

    for k_p in (2, 4, 6, 8):
        pts_purlin = [(ribs[i][0][k_p][0], ribs[i][0][k_p][1], ribs[i][0][k_p][2] - 0.04) for i in range(C.NUM_RADIAL_BAYS + 1)]
        b.tube_polyline(g_truss, "TS08 · 屋面弧形纵向钢檩条", pts_purlin, 0.052, "steel_white", segments=6)

    nv_bay = 8
    for bay in range(C.NUM_RADIAL_BAYS):
        ct0 = ribs[bay][0]
        ct1 = ribs[bay + 1][0]
        grid = []
        front_edge_pts = []
        for ku in range(nu + 1):
            t_u = ku / nu
            p0 = ct0[ku]
            p1 = ct1[ku]
            row = []
            for kv in range(nv_bay + 1):
                t_v = kv / nv_bay
                p = _v_lerp(p0, p1, t_v)
                sin_v = math.sin(math.pi * t_v)
                sag_z = -0.24 * sin_v * (0.25 + 0.75 * math.sin(math.pi * t_u))
                scallop_u = -0.58 * sin_v * (t_u ** 3.2)
                pt_m = (p[0] + scallop_u, p[1], p[2] + 0.11 + sag_z)
                row.append(pt_m)
                if ku == nu:
                    front_edge_pts.append(pt_m)
            grid.append(row)

        b.thick_grid(g_truss, "TS08 · 白色张拉PTFE膜屋面", grid, 0.055, "ptfe_membrane")
        b.tube_polyline(g_truss, "TS08 · 膜缘张拉钢索与夹具", front_edge_pts, 0.026, "cable_steel", segments=6)
        s0, s1 = ribs[bay][5], ribs[bay + 1][5]
        for kv_c in (2, 4, 6):
            t_v = kv_c / nv_bay
            s_mid = s0 + (s1 - s0) * t_v
            _cf, crt_m, _crb = C.arch_chords(s_mid)
            b.cylinder(g_truss, "TS08 · 膜缘张拉钢索与夹具", front_edge_pts[kv_c], crt_m, 0.022, "cable_steel", segments=5)

    b.mark_smooth(g_truss, "TS08 · 白色张拉PTFE膜屋面")


def build_canopy(b: Builder):
    """构建完整南北拱座、129 m 空间管桁架主拱、11 榀放射屋面桁架、V 型支座、檩条、PTFE 膜顶与投光灯群。"""
    _build_abutments(b)
    _build_mega_arch(b)
    _build_radial_trusses_purlins_and_membrane(b)

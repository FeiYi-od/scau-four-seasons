# SPDX-License-Identifier: GPL-3.0-only
"""泰山 TS-009（东区游泳场：50 m 10 道标准竞赛池、25 m 浅水训练池、出发台、高杆灯与四周围护）构建。

完全纠偏 R74 通用脚本中因 OSM covered=yes 误加的 50 m 池铁皮遮棚与错误 8 泳道，
严格对照澎湃 2022 导览图 271 与 Bilibili 骑行实拍 BV18EcFzPEE3 还原真实露天双池、10 道出发台、
标志性 2.0 m 暖灰大格池岸地砖、6 灯三角高杆灯、毛石挡土墙及临紫荆路黑色钢丝围网与下段翠绿防窥网。
"""
from __future__ import annotations
import json
import math
from pathlib import Path
import config as C
from geom import Builder

HERE = Path(__file__).resolve().parent


def _load_digits() -> dict:
    return json.loads((HERE / "digits.json").read_text(encoding="utf-8"))["chars"]


def _build_deck_slab(b: Builder):
    """带双池真实挖空的池岸大格防滑铺装（顶面 z = 0.0，全周实心裙座深埋至 z = -0.85 m）。"""
    grp = "04 · TS009 双泳池与池岸地坪"
    name = "TS09 · 池岸大格防滑铺装"
    z0, z1 = C.FOOTING_BOTTOM_Z, 0.0

    # 将 DECK [0, 50.65] × [0, 82.05] 沿 V 轴划分为 5 条带，精准避开 50m 池与 25m 池内部挖空
    # 1. 南池岸带（v = 0.0 .. POOL50_V0）
    b.box(grp, name, C.DECK_U0, C.DECK_U1, C.DECK_V0, C.POOL50_V0, z0, z1, "deck_paver")
    # 2. 50m 池左右两岸（西岸 u=0..POOL50_U0，东岸 u=POOL50_U1..DECK_U1）
    b.box(grp, name, C.DECK_U0, C.POOL50_U0, C.POOL50_V0, C.POOL50_V1, z0, z1, "deck_paver")
    b.box(grp, name, C.POOL50_U1, C.DECK_U1, C.POOL50_V0, C.POOL50_V1, z0, z1, "deck_paver")
    # 3. 双池之间中通道（v = POOL50_V1 .. POOL25_V0）
    b.box(grp, name, C.DECK_U0, C.DECK_U1, C.POOL50_V1, C.POOL25_V0, z0, z1, "deck_paver")
    # 4. 25m 浅水池左右两岸
    b.box(grp, name, C.DECK_U0, C.POOL25_U0, C.POOL25_V0, C.POOL25_V1, z0, z1, "deck_paver")
    b.box(grp, name, C.POOL25_U1, C.DECK_U1, C.POOL25_V0, C.POOL25_V1, z0, z1, "deck_paver")
    # 5. 北池岸带（v = POOL25_V1 .. DECK_V1）
    b.box(grp, name, C.DECK_U0, C.DECK_U1, C.POOL25_V1, C.DECK_V1, z0, z1, "deck_paver")

    # 池岸规则布置的铸铁圆形地漏盖（对照 271_zoom_southpool.jpg 西岸与南岸一排圆盖）
    drain_pts = [
        (18.2, 8.5), (18.2, 16.5), (18.2, 24.5), (18.2, 32.5),
        (18.2, 43.5), (18.2, 51.5), (18.2, 60.0), (18.2, 69.0),
        (25.0, 2.8), (33.0, 2.8), (41.0, 2.8), (47.5, 2.8),
        (26.0, 58.8), (36.0, 58.8), (45.0, 58.8),
    ]
    for du, dv in drain_pts:
        # 铸铁地漏外环 + 暗色多孔滤槽心（避免强反光呈亮灰圆饼）
        b.cylinder(grp, "TS09 · 池岸铸铁地漏盖", (du, dv, -0.01), (du, dv, 0.012), 0.27, "drain_iron", segments=18)
        b.cylinder(grp, "TS09 · 池岸铸铁地漏盖", (du, dv, 0.008), (du, dv, 0.016), 0.21, "interior_dark", segments=18)
        for s_off in (-0.11, -0.04, 0.04, 0.11):
            b.box(grp, "TS09 · 池岸铸铁地漏盖", du - 0.15, du + 0.15, dv + s_off - 0.012, dv + s_off + 0.012, 0.013, 0.018, "drain_iron")


def _build_recessed_basin(
    b: Builder,
    label: str,
    u0: float,
    u1: float,
    v0: float,
    v1: float,
    floor_z: float,
    tile_mat: str,
    n_lanes: int,
    lanes_along_v: bool = True,
):
    """构建真下凹泳池盆体（水底蓝砖 + 竖向池壁 + 池底深蓝 T 字泳道线 + 溢流槽格栅 + 米砂岩压顶 + 折射水面）。"""
    grp = "04 · TS009 双泳池与池岸地坪"
    cw = C.COPING_W
    gw = C.GUTTER_W
    cz = C.COPING_TOP_Z

    # 1. 水池底部结构板（顶面 floor_z = -0.40/-0.37 m，严格高于 R74.4 地表 2.586 m，底面埋深 -0.85 m）
    b.box(grp, f"TS09 · {label}水底马赛克", u0, u1, v0, v1, C.FOOTING_BOTTOM_Z, floor_z, tile_mat)

    # 2. 四周竖向池壁（带浅色池岸上口溢流槽与米砂岩防滑压顶）
    wall_t = 0.16
    b.box(grp, f"TS09 · {label}竖向池壁", u0 - wall_t, u0, v0 - wall_t, v1 + wall_t, floor_z, 0.01, tile_mat)
    b.box(grp, f"TS09 · {label}竖向池壁", u1, u1 + wall_t, v0 - wall_t, v1 + wall_t, floor_z, 0.01, tile_mat)
    b.box(grp, f"TS09 · {label}竖向池壁", u0, u1, v0 - wall_t, v0, floor_z, 0.01, tile_mat)
    b.box(grp, f"TS09 · {label}竖向池壁", u0, u1, v1, v1 + wall_t, floor_z, 0.01, tile_mat)

    # 溢流排水槽格栅（紧贴池边外圈一圈 24 cm 宽，略低于压顶面）
    b.box(grp, f"TS09 · {label}溢流格栅", u0 - gw, u0, v0 - gw, v1 + gw, -0.02, 0.028, "gutter_grate")
    b.box(grp, f"TS09 · {label}溢流格栅", u1, u1 + gw, v0 - gw, v1 + gw, -0.02, 0.028, "gutter_grate")
    b.box(grp, f"TS09 · {label}溢流格栅", u0, u1, v0 - gw, v0, -0.02, 0.028, "gutter_grate")
    b.box(grp, f"TS09 · {label}溢流格栅", u0, u1, v1, v1 + gw, -0.02, 0.028, "gutter_grate")

    # 外圈暖米砂岩压顶带（宽 0.52 m，厚 0.065 m，对照 271_zoom_southpool.jpg 池边暖黄压顶框）
    co_in = gw
    co_out = gw + cw
    b.box(grp, f"TS09 · {label}砂岩压顶", u0 - co_out, u0 - co_in, v0 - co_out, v1 + co_out, 0.0, cz, "pool_coping")
    b.box(grp, f"TS09 · {label}砂岩压顶", u1 + co_in, u1 + co_out, v0 - co_out, v1 + co_out, 0.0, cz, "pool_coping")
    b.box(grp, f"TS09 · {label}砂岩压顶", u0 - co_in, u1 + co_in, v0 - co_out, v0 - co_in, 0.0, cz, "pool_coping")
    b.box(grp, f"TS09 · {label}砂岩压顶", u0 - co_in, u1 + co_in, v1 + co_in, v1 + co_out, 0.0, cz, "pool_coping")

    # 3. 池底深蓝 T 字泳道标志线（高于水底 8 mm 防共面闪烁）
    lz0, lz1 = floor_z + 0.002, floor_z + 0.012
    if lanes_along_v:
        lane_w = (u1 - u0) / n_lanes
        for i in range(n_lanes):
            uc = u0 + (i + 0.5) * lane_w
            # 中轴长条（距两端各留 2.0 m）
            b.box(grp, f"TS09 · {label}水底泳道线", uc - 0.125, uc + 0.125, v0 + 2.0, v1 - 2.0, lz0, lz1, "pool_lane_dark")
            # 两端 T 字横杠（宽 1.0 m，厚 0.25 m）
            b.box(grp, f"TS09 · {label}水底泳道线", uc - 0.50, uc + 0.50, v0 + 1.88, v0 + 2.13, lz0, lz1, "pool_lane_dark")
            b.box(grp, f"TS09 · {label}水底泳道线", uc - 0.50, uc + 0.50, v1 - 2.13, v1 - 1.88, lz0, lz1, "pool_lane_dark")
            # 端壁触壁十字标
            b.box(grp, f"TS09 · {label}水底泳道线", uc - 0.35, uc + 0.35, v0 + 0.005, v0 + 0.025, floor_z + 0.10, C.WATER_Z - 0.04, "pool_lane_dark")
            b.box(grp, f"TS09 · {label}水底泳道线", uc - 0.35, uc + 0.35, v1 - 0.025, v1 - 0.005, floor_z + 0.10, C.WATER_Z - 0.04, "pool_lane_dark")
    else:
        # 浅水池横向 6 道标志线（对照 271_north_pool_crop.jpg 沿东西短轴排布）
        lane_w = (v1 - v0) / n_lanes
        for i in range(n_lanes):
            vc = v0 + (i + 0.5) * lane_w
            b.box(grp, f"TS09 · {label}水底泳道线", u0 + 1.6, u1 - 1.6, vc - 0.09, vc + 0.09, lz0, lz1, "pool_lane_dark")
            b.box(grp, f"TS09 · {label}水底泳道线", u0 + 1.50, u0 + 1.72, vc - 0.35, vc + 0.35, lz0, lz1, "pool_lane_dark")
            b.box(grp, f"TS09 · {label}水底泳道线", u1 - 1.72, u1 - 1.50, vc - 0.35, vc + 0.35, lz0, lz1, "pool_lane_dark")

    # 4. 物理折射水体顶面（分格 8×16 使波纹着色连续无大面插值误差）
    nx, ny = 8, (16 if lanes_along_v else 6)
    for ix in range(nx):
        xa = u0 + (u1 - u0) * ix / nx
        xb = u0 + (u1 - u0) * (ix + 1) / nx
        for iy in range(ny):
            ya = v0 + (v1 - v0) * iy / ny
            yb = v0 + (v1 - v0) * (iy + 1) / ny
            b.quad_face(
                grp, f"TS09 · {label}水体",
                [(xa, ya, C.WATER_Z), (xb, ya, C.WATER_Z), (xb, yb, C.WATER_Z), (xa, yb, C.WATER_Z)],
                "pool_water",
            )


def _build_lane_ropes(b: Builder):
    """50 m 主池 9 条分段式抗波浪泳道线（对照 271_pools_crop.jpg：两端 5m 蓝红 + 10m 亮黄 + 中段 20m 蓝 + 25m 红标）。"""
    grp = "05 · TS009 泳道线、出发台与救生设施"
    u0, u1 = C.POOL50_U0, C.POOL50_U1
    v0, v1 = C.POOL50_V0, C.POOL50_V1
    L = v1 - v0
    lane_w = (u1 - u0) / C.POOL50_LANES
    rz = C.WATER_Z + 0.012

    for i in range(1, C.POOL50_LANES):
        ux = u0 + i * lane_w
        # 两端挂钩拉紧绳
        b.cylinder(grp, "TS09 · 50m池泳道浮标线", (ux, v0, rz), (ux, v0 + 0.35, rz), 0.012, "stainless", 6)
        b.cylinder(grp, "TS09 · 50m池泳道浮标线", (ux, v1 - 0.35, rz), (ux, v1, rz), 0.012, "stainless", 6)

        # 按 1.0 m 分段串联浮标鼓（兼顾真实分段色彩与轻量面数）
        n_seg = int(round(L - 0.8))
        seg_len = (L - 0.8) / n_seg
        for k in range(n_seg):
            va = v0 + 0.4 + k * seg_len
            vb = va + seg_len - 0.06
            dist_end = min(va - v0, v1 - vb)
            dist_mid = abs(0.5 * (va + vb) - 0.5 * (v0 + v1))
            if dist_mid < 0.6:
                mat = "rope_red"
            elif dist_end < 4.8:
                mat = "rope_blue" if k % 2 == 0 else "rope_white"
            elif dist_end < 5.4:
                mat = "rope_red"
            elif dist_end < 15.0:
                mat = "rope_yellow"
            elif dist_end < 15.6:
                mat = "rope_red"
            else:
                mat = "rope_blue"
            b.cylinder(grp, "TS09 · 50m池泳道浮标线", (ux, va, rz), (ux, vb, rz), 0.058, mat, segments=8)


def _build_starting_blocks(b: Builder):
    """50 m 主池南北两端共 20 座竞赛出发台（蓝座 + 斜面防滑白台面 + 不锈钢抓手 + 1–10 白色立体道号，对照 sheet02_frames34.jpg）。"""
    grp = "05 · TS009 泳道线、出发台与救生设施"
    digits = _load_digits()
    u0, u1 = C.POOL50_U0, C.POOL50_U1
    lane_w = (u1 - u0) / C.POOL50_LANES
    z_base = C.COPING_TOP_Z

    for end_name, v_edge, sgn in (("南端", C.POOL50_V0, -1.0), ("北端", C.POOL50_V1, 1.0)):
        # 出发台中心落于压顶外沿
        vc = v_edge + sgn * (C.GUTTER_W + 0.30)
        for lane_idx in range(C.POOL50_LANES):
            lane_no = lane_idx + 1  # 西起 1 至 10 道（符合 sheet02_frames34.jpg 东侧见 4/5/6 道）
            uc = u0 + (lane_idx + 0.5) * lane_w
            bw = 0.54
            bd = 0.58

            # 1. 底座法兰与斜向前倾蓝色玻璃钢台身
            b.box(grp, f"TS09 · {end_name}出发台座体", uc - 0.22, uc + 0.22, vc - 0.24, vc + 0.24, z_base, z_base + 0.06, "stainless")
            # 台身 VZ 梯形断面（朝泳池一侧微微前倾）
            v_back = vc + sgn * 0.22
            v_front = vc - sgn * 0.24
            poly_body = [
                (v_back, z_base + 0.06),
                (v_front + sgn * 0.06, z_base + 0.06),
                (v_front, z_base + 0.56),
                (v_back, z_base + 0.64),
            ]
            b.prism_vz(grp, f"TS09 · {end_name}出发台座体", poly_body, uc - 0.24, uc + 0.24, "block_blue")

            # 2. 顶部防滑白斜台面（向泳池方向微倾 10°）
            poly_top = [
                (vc + sgn * (0.5 * bd), z_base + 0.64),
                (vc - sgn * (0.5 * bd), z_base + 0.54),
                (vc - sgn * (0.5 * bd), z_base + 0.60),
                (vc + sgn * (0.5 * bd), z_base + 0.70),
            ]
            b.prism_vz(grp, f"TS09 · {end_name}出发台顶面", poly_top, uc - 0.5 * bw, uc + 0.5 * bw, "block_top")

            # 3. 仰泳出发双不锈钢抓杆（朝向池壁一侧）
            vg = v_front - sgn * 0.02
            b.cylinder(grp, f"TS09 · {end_name}出发台抓手", (uc - 0.20, vg, z_base + 0.34), (uc + 0.20, vg, z_base + 0.34), 0.015, "stainless", 8)
            for du in (-0.20, 0.20):
                b.cylinder(grp, f"TS09 · {end_name}出发台抓手", (uc + du, vg, z_base + 0.34), (uc + du, vg + sgn * 0.08, z_base + 0.34), 0.014, "stainless", 6)

            # 4. 背向/朝向紫荆路的白色 3D 立体道号（1–10，对照 sheet02_frames34.jpg 醒目白字蓝牌）
            label_str = str(lane_no)
            facing = "SOUTH" if sgn < 0 else "NORTH"
            v_face = v_back + sgn * 0.004
            char_h = 0.22 if len(label_str) == 1 else 0.18
            spacing = 0.135
            for ci, ch in enumerate(label_str):
                offset_u = (ci - 0.5 * (len(label_str) - 1)) * spacing * (1.0 if facing == "SOUTH" else -1.0)
                b.extruded_digit(
                    grp, f"TS09 · {end_name}出发台道号",
                    digits[ch],
                    (uc + offset_u, v_face, z_base + 0.22),
                    height=char_h,
                    depth=0.014,
                    mat_key="digit_white",
                    facing=facing,
                )


def _build_ladders_and_lifeguard_props(b: Builder):
    """不锈钢池壁扶梯、救生圈与 2 座池岸白色救生高椅。"""
    grp = "05 · TS009 泳道线、出发台与救生设施"

    def add_ladder(u_wall: float, v_pos: float, into_pool_dir: float, floor_z: float):
        # 双管拱形不锈钢扶梯 + 3 级防滑踏板
        for dv in (-0.24, 0.24):
            vv = v_pos + dv
            u_deck = u_wall - into_pool_dir * (C.GUTTER_W + 0.32)
            u_in = u_wall + into_pool_dir * 0.12
            b.cylinder(grp, "TS09 · 不锈钢泳池扶梯", (u_deck, vv, C.COPING_TOP_Z), (u_deck, vv, 0.84), 0.022, "stainless", 10)
            b.cylinder(grp, "TS09 · 不锈钢泳池扶梯", (u_deck, vv, 0.84), (u_in, vv, 0.84), 0.022, "stainless", 10)
            b.cylinder(grp, "TS09 · 不锈钢泳池扶梯", (u_in, vv, 0.84), (u_in, vv, floor_z + 0.04), 0.022, "stainless", 10)
        for rz in (-0.30, -0.08, 0.14):
            if rz > floor_z + 0.05:
                u_in = u_wall + into_pool_dir * 0.12
                b.box(grp, "TS09 · 不锈钢泳池扶梯", u_in - 0.045, u_in + 0.045, v_pos - 0.24, v_pos + 0.24, rz - 0.015, rz + 0.015, "stainless")

    # 50m 池 4 座扶梯（西壁 2 座、东壁 2 座）
    for vp in (C.POOL50_V0 + 3.2, C.POOL50_V1 - 3.2):
        add_ladder(C.POOL50_U0, vp, +1.0, C.POOL50_FLOOR_Z)
        add_ladder(C.POOL50_U1, vp, -1.0, C.POOL50_FLOOR_Z)
    # 25m 浅水池 2 座扶梯
    add_ladder(C.POOL25_U0, 0.5 * (C.POOL25_V0 + C.POOL25_V1), +1.0, C.POOL25_FLOOR_Z)
    add_ladder(C.POOL25_U1, 0.5 * (C.POOL25_V0 + C.POOL25_V1), -1.0, C.POOL25_FLOOR_Z)

    # 3 只橙红救生圈（对照 271_zoom_southpool.jpg 西岸与东岸放置点位）
    for bu, bv in ((20.6, 13.5), (20.6, 31.0), (48.9, 49.5)):
        b.torus_ring(grp, "TS09 · 池岸橙红救生圈", (bu, bv, 0.065), 0.34, 0.065, "lifebuoy_orange", 18, 8)

    # 2 座白色钢管救生员观望高椅（位于西岸 50m 池南/北中段，面朝泳池）
    for lv in (19.0, 46.5):
        lu = 20.10
        # 四脚支腿
        for du, dv in ((-0.38, -0.34), (0.38, -0.34), (-0.38, 0.34), (0.38, 0.34)):
            b.cylinder(grp, "TS09 · 池岸救生高椅", (lu + du * 1.15, lv + dv * 1.15, 0.0), (lu + du * 0.85, lv + dv * 0.85, 1.65), 0.022, "steel_white", 8)
        # 脚踏板、横撑与座椅
        b.box(grp, "TS09 · 池岸救生高椅", lu - 0.36, lu + 0.44, lv - 0.34, lv + 0.34, 1.12, 1.17, "steel_white")
        b.box(grp, "TS09 · 池岸救生高椅", lu - 0.34, lu + 0.32, lv - 0.32, lv + 0.32, 1.64, 1.70, "block_top")
        b.box(grp, "TS09 · 池岸救生高椅", lu - 0.36, lu - 0.28, lv - 0.32, lv + 0.32, 1.68, 2.18, "block_top")
        for sz in (0.42, 0.80, 1.16):
            b.cylinder(grp, "TS09 · 池岸救生高椅", (lu - 0.40, lv - 0.34, sz), (lu - 0.40, lv + 0.34, sz), 0.016, "steel_white", 6)


def _build_floodlight_masts(b: Builder):
    """两座 10.5 m 高白色高杆投光灯（对照 271_zoom_southpool.jpg 与 sheet02_frames34.jpg 的 1-2-3 六圆灯三角阵）。"""
    grp = "06 · TS009 高杆灯与四周围护"

    masts = [
        ("主池东岸高杆灯", 48.85, 29.50, -1.0),   # 位于 50m 池东岸中段，灯头朝西照射泳池
        ("浅池东北高杆灯", 47.70, 69.20, -1.0),   # 位于 25m 浅池东北角
    ]
    for label, mu, mv, face_u in masts:
        h_pole = 10.40
        # 混凝土方墩基础 + 法兰盘
        b.box(grp, f"TS09 · {label}", mu - 0.36, mu + 0.36, mv - 0.36, mv + 0.36, 0.0, 0.42, "concrete_trim")
        b.cylinder(grp, f"TS09 · {label}", (mu, mv, 0.42), (mu, mv, 0.48), 0.24, "steel_white", 12)
        # 变截面圆锥白色烤漆灯杆
        b.cylinder(grp, f"TS09 · {label}", (mu, mv, 0.48), (mu, mv, h_pole), 0.135, "steel_white", 14, r2=0.072)

        # 三角形钢架灯盘 + 1-2-3 共 6 盏圆形深罩体育场投光灯（精确复刻 271_zoom_southpool.jpg 造型）
        # 灯排分布：(dv_offset, dz_offset)
        lamp_offsets = [
            (0.00, 1.15),              # 顶排 1 盏
            (-0.46, 0.52), (0.46, 0.52),   # 中排 2 盏
            (-0.92, -0.10), (0.00, -0.10), (0.92, -0.10),  # 底排 3 盏
        ]
        # 三角支架杆件
        p_top = (mu, mv, h_pole + 1.15)
        p_bl = (mu, mv - 0.96, h_pole - 0.12)
        p_br = (mu, mv + 0.96, h_pole - 0.12)
        b.cylinder(grp, f"TS09 · {label}", p_top, p_bl, 0.028, "steel_white", 8)
        b.cylinder(grp, f"TS09 · {label}", p_top, p_br, 0.028, "steel_white", 8)
        b.cylinder(grp, f"TS09 · {label}", p_bl, p_br, 0.028, "steel_white", 8)
        b.cylinder(grp, f"TS09 · {label}", (mu, mv - 0.50, h_pole + 0.52), (mu, mv + 0.50, h_pole + 0.52), 0.024, "steel_white", 8)
        b.cylinder(grp, f"TS09 · {label}", (mu, mv, h_pole - 0.12), p_top, 0.032, "steel_white", 8)

        for dv, dz in lamp_offsets:
            lc_u = mu + face_u * 0.14
            lc_v = mv + dv
            lc_z = h_pole + dz
            # 灯壳后端至前端朝泳池俯倾 ~28°
            p_back = (lc_u - face_u * 0.22, lc_v, lc_z + 0.10)
            p_front = (lc_u + face_u * 0.16, lc_v, lc_z - 0.09)
            b.cylinder(grp, f"TS09 · {label}", p_back, p_front, 0.11, "steel_dark", 14, r2=0.23)
            # 发光玻璃镜面
            p_lens = (lc_u + face_u * 0.17, lc_v, lc_z - 0.095)
            b.cylinder(grp, f"TS09 · {label}", p_front, p_lens, 0.21, "lamp_glass", 14)


def _build_perimeter_walls_and_fences(b: Builder):
    """北侧毛石挡土墙、南侧临紫荆路挡墙与黑色钢丝围网（含下段深绿防窥网）、东侧临芷园收口挡墙与围网。"""
    grp = "06 · TS009 高杆灯与四周围护"

    # 1. 北侧顺滑斜坡毛石挡土墙（对照 271_north_pool_crop.jpg，位于 v = 81.55 .. 82.25，严格南退北侧 R57 车辆 >= 4 m）
    nu0, nu1 = 0.20, C.DECK_U1
    zn0, zn1 = 1.62, 0.48
    b.prism_uz(
        grp, "TS09 · 北侧毛石挡土墙",
        [(nu0, C.FOOTING_BOTTOM_Z), (nu1, C.FOOTING_BOTTOM_Z), (nu1, zn1), (nu0, zn0)],
        81.55, 82.25, "rubble_stone",
    )
    b.prism_uz(
        grp, "TS09 · 北侧毛石挡土墙",
        [(nu0, zn0 - 0.03), (nu1, zn1 - 0.03), (nu1, zn1 + 0.09), (nu0, zn0 + 0.09)],
        81.50, 82.30, "concrete_trim",
    )
    n_north = 12
    for i in range(n_north):
        t0, t1 = i / n_north, (i + 1) / n_north
        ua = nu0 + (nu1 - nu0) * t0
        ub = nu0 + (nu1 - nu0) * t1
        za = zn0 + (zn1 - zn0) * t0 + 0.09
        zb = zn0 + (zn1 - zn0) * t1 + 0.09
        hf = 1.85
        b.box(grp, "TS09 · 北侧护栏立柱", ua, ua + 0.06, 81.86, 81.92, za, za + hf, "steel_dark")
        if i == n_north - 1:
            b.box(grp, "TS09 · 北侧护栏立柱", ub - 0.06, ub, 81.86, 81.92, zb, zb + hf, "steel_dark")
        for dh in (0.04, 0.94, hf - 0.03):
            b.beam(grp, "TS09 · 北侧护栏立柱", (ua, 81.89, za + dh), (ub, 81.89, zb + dh), 0.042, 0.042, "steel_dark")
        b.quad_face(
            grp, "TS09 · 四周黑色钢丝围网",
            [(ua, 81.89, za + 0.04), (ub, 81.89, zb + 0.04), (ub, 81.89, zb + hf - 0.03), (ua, 81.89, za + hf - 0.03)],
            "fence_mesh",
        )

    # 2. 南侧临紫荆路连续斜坡毛石挡墙 + 2.35 m 细丝黑色钢丝围网 + 下段深绿防窥网（平滑贴合紫荆路缓坡，无锯齿台阶）
    su_start, su_end = 10.95, C.DECK_U1
    zw_s0, zw_s1 = 2.68, 2.02
    # 用 prism_uz 做连续顺滑斜坡毛石挡墙与混凝土压顶
    b.prism_uz(
        grp, "TS09 · 南侧紫荆路毛石挡墙",
        [(su_start, C.FOOTING_BOTTOM_Z), (su_end, C.FOOTING_BOTTOM_Z), (su_end, zw_s1), (su_start, zw_s0)],
        -0.45, 0.32, "rubble_stone",
    )
    b.prism_uz(
        grp, "TS09 · 南侧紫荆路毛石挡墙",
        [(su_start, zw_s0 - 0.04), (su_end, zw_s1 - 0.04), (su_end, zw_s1 + 0.10), (su_start, zw_s0 + 0.10)],
        -0.50, 0.36, "concrete_trim",
    )
    n_south = 14
    for i in range(n_south):
        t0, t1 = i / n_south, (i + 1) / n_south
        ua = su_start + (su_end - su_start) * t0
        ub = su_start + (su_end - su_start) * t1
        za = zw_s0 + (zw_s1 - zw_s0) * t0 + 0.10
        zb = zw_s0 + (zw_s1 - zw_s0) * t1 + 0.10
        h_f = 2.32
        b.box(grp, "TS09 · 南侧黑色围网钢架", ua, ua + 0.06, -0.08, -0.02, za, za + h_f, "steel_dark")
        if i == n_south - 1:
            b.box(grp, "TS09 · 南侧黑色围网钢架", ub - 0.06, ub, -0.08, -0.02, zb, zb + h_f, "steel_dark")
        for dh in (0.04, 1.16, h_f - 0.03):
            b.beam(grp, "TS09 · 南侧黑色围网钢架", (ua, -0.05, za + dh), (ub, -0.05, zb + dh), 0.045, 0.045, "steel_dark")
        b.quad_face(
            grp, "TS09 · 四周黑色钢丝围网",
            [(ua, -0.048, za + 0.04), (ub, -0.048, zb + 0.04), (ub, -0.048, zb + h_f - 0.03), (ua, -0.048, za + h_f - 0.03)],
            "fence_mesh",
        )
        b.quad_face(
            grp, "TS09 · 临紫荆路深绿防窥网",
            [(ua + 0.02, -0.062, za + 0.06), (ub - 0.02, -0.062, zb + 0.06), (ub - 0.02, -0.062, zb + 1.14), (ua + 0.02, -0.062, za + 1.14)],
            "shade_green",
        )

    # 3. 东侧临芷园顺滑斜坡收口挡墙与细丝围网（u = 50.30 .. 51.00，世界 X <= 735.2，距 R57 东侧车辆 >= 2.9 m）
    ev_start, ev_mid, ev_end = 0.25, 52.0, C.DECK_V1 - 0.25
    ze0, zem, ze1 = 1.98, 0.45, 0.45
    b.prism_vz(
        grp, "TS09 · 东侧收口挡墙",
        [(ev_start, C.FOOTING_BOTTOM_Z), (ev_end, C.FOOTING_BOTTOM_Z), (ev_end, ze1), (ev_mid, zem), (ev_start, ze0)],
        50.30, 51.00, "rubble_stone",
    )
    b.prism_vz(
        grp, "TS09 · 东侧收口挡墙",
        [(ev_start, ze0 - 0.03), (ev_mid, zem - 0.03), (ev_end, ze1 - 0.03), (ev_end, ze1 + 0.09), (ev_mid, zem + 0.09), (ev_start, ze0 + 0.09)],
        50.26, 51.04, "concrete_trim",
    )

    def _east_z(v_val: float) -> float:
        if v_val <= ev_mid:
            tt = (v_val - ev_start) / (ev_mid - ev_start)
            return ze0 + (zem - ze0) * tt + 0.09
        return zem + 0.09

    n_east = 24
    for i in range(n_east):
        va = ev_start + (ev_end - ev_start) * i / n_east
        vb = ev_start + (ev_end - ev_start) * (i + 1) / n_east
        za, zb = _east_z(va), _east_z(vb)
        h_f = 2.32
        b.box(grp, "TS09 · 东侧黑色围网钢架", 50.62, 50.68, va, va + 0.06, za, za + h_f, "steel_dark")
        if i == n_east - 1:
            b.box(grp, "TS09 · 东侧黑色围网钢架", 50.62, 50.68, vb - 0.06, vb, zb, zb + h_f, "steel_dark")
        for dh in (0.04, 1.16, h_f - 0.03):
            b.beam(grp, "TS09 · 东侧黑色围网钢架", (50.65, va, za + dh), (50.65, vb, zb + dh), 0.045, 0.045, "steel_dark")
        b.quad_face(
            grp, "TS09 · 四周黑色钢丝围网",
            [(50.652, va, za + 0.04), (50.652, vb, zb + 0.04), (50.652, vb, zb + h_f - 0.03), (50.652, va, za + h_f - 0.03)],
            "fence_mesh",
        )


def build_pools_and_site(b: Builder):
    """构建完整 TS-009 东区游泳场（双下凹水池、泳道线、20 出发台、扶梯救生椅、高杆灯与围护挡墙）。"""
    _build_deck_slab(b)
    _build_recessed_basin(
        b, "50m主池",
        C.POOL50_U0, C.POOL50_U1, C.POOL50_V0, C.POOL50_V1,
        C.POOL50_FLOOR_Z, "pool_tile_blue", C.POOL50_LANES, lanes_along_v=True,
    )
    _build_recessed_basin(
        b, "25m浅水池",
        C.POOL25_U0, C.POOL25_U1, C.POOL25_V0, C.POOL25_V1,
        C.POOL25_FLOOR_Z, "pool_tile_shallow", C.POOL25_LANES, lanes_along_v=False,
    )
    _build_lane_ropes(b)
    _build_starting_blocks(b)
    _build_ladders_and_lifeguard_props(b)
    _build_floodlight_masts(b)
    _build_perimeter_walls_and_fences(b)

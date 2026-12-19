# SPDX-License-Identifier: GPL-3.0-only
"""泰山 TS-008（东区运动场西看台 / 主席台，OSM 205495150，表列 3,138 m²）坐标基准、几何参数与核验机位。

坐标系约定：
  - 原点 (ORIGIN_X, ORIGIN_Y, Z_BASE) 位于西看台直边前缘中心，高度对齐既有东区田径场标高基准 Z = 6.350 m。
  - +U 轴朝东偏北（垂直看台直边指向百米直道与足球场），+V 轴朝北偏西（沿百米直道纵向），+Z 轴竖直向上。
  - 旋角 YAW 精确匹配 R74/R78 `泰山 · 八道田径场与足球场` 与旧 `泰山 · 西看台` 直边朝向（约 +0.00549 rad）。
"""
from __future__ import annotations
import math

# ---------------------------------------------------------------------------
# 1. 五山世界坐标刚体基准（对齐既有跑道与 OSM 205495150）
# ---------------------------------------------------------------------------
ORIGIN_X = 567.500
ORIGIN_Y = -363.450
Z_BASE = 6.350          # 东区运动场场坪/跑道基面（R74.4 地表 Z = 6.290 m，跑道面 Z = 6.475~6.487 m）
TERRAIN_PAD_Z = 6.290   # R74.4 平整场坪实测高程
FOOTING_Z = -0.650      # 局部埋深（世界 Z = 5.700 m，深入地表下 0.59 m 杜绝悬空）

# 田径场直道沿北偏西约 0.315°（dx/dy = -0.0054909）
YAW = 0.005491
U_AXIS = (math.cos(YAW), math.sin(YAW))      # (+0.999985, +0.005491) 朝东向跑道
V_AXIS = (-math.sin(YAW), math.cos(YAW))     # (-0.005491, +0.999985) 朝北沿直道

# ---------------------------------------------------------------------------
# 2. D 形弧背看台平面与剖面尺寸（Round 2 精校：核对 CAD 图 3-43、271.jpg、s66_aerial.jpg）
# ---------------------------------------------------------------------------
BOWL_HALF_L = 54.40     # 阶梯看台主碗直边半长（总长 108.8 m，两端外留 ~6.5 m 敞开钢拱腿至双拱座）
BACK_MAX_DEPTH = 22.40  # 中央最大进深（u = 0 至 u = -22.40 m，对应世界 X ≈ 545.1 m）
END_STUB_DEPTH = 2.10   # 南北两端尖角处的最小收口进深（u = -2.10 m）

# 圆弧背墙参数：通过 (u=-22.40, v=0) 与 (u=-2.10, v=±54.40)
_SAG = BACK_MAX_DEPTH - END_STUB_DEPTH
BACK_ARC_R = (BOWL_HALF_L ** 2 + _SAG ** 2) / (2.0 * _SAG)
BACK_ARC_UC = -BACK_MAX_DEPTH + BACK_ARC_R  # 圆心 U 坐标（在东侧）


def u_back_wall(v: float) -> float:
    """给定局部纵向坐标 v ∈ [-BOWL_HALF_L, +BOWL_HALF_L]，返回弧形背墙外皮局部 U 坐标（负值）。"""
    vc = max(-BOWL_HALF_L, min(BOWL_HALF_L, v))
    radicand = max(0.0, BACK_ARC_R * BACK_ARC_R - vc * vc)
    return BACK_ARC_UC - math.sqrt(radicand)


def back_wall_top_z(v: float) -> float:
    """弧形背墙顶标高：随有效看台排数从中央高点平滑跌落至南北两端，与膜顶后缘精准贴合。"""
    u_inner = u_back_wall(v) + 0.50
    avail_depth = max(0.0, FRONT_WALK_U - u_inner - TOP_WALK_DEPTH)
    eff_rows = min(NUM_TIERS, max(2.0, avail_depth / TIER_TREAD))
    return CONCOURSE_Z + eff_rows * TIER_RISE + 1.28


# 底层柱廊与前部通廊尺寸（核对 fig-003.png、fig-007.png、s66_crowd.jpg）
COL_CLEAR_H = 3.20      # 一层架空柱廊净高（z = 0.0 至 3.20 m）
CONCOURSE_Z = 3.55      # 二层前部通廊完成面高程（含 0.35 m 梁板厚）
FASCIA_BOT_Z = 2.65     # 临跑道白色挑檐立面底标高
FASCIA_TOP_Z = 3.72     # 临跑道白色挑檐/矮挡水顶标高
COLONNADE_U0 = -4.20    # 一层功能房/厕所外墙退进位置
FRONT_WALK_U = -1.65    # 前部通廊西缘（第 0 排坐阶起步线）
TOP_WALK_DEPTH = 1.25   # 顶部靠弧形背墙的环通走道宽

# 阶梯坐席参数（22 排，踏面 0.84 m，踏高 0.36 m -> 顶排 z = 11.47 m）
NUM_TIERS = 22
TIER_TREAD = 0.84
TIER_RISE = 0.36

# 五色看台分区（2024–2026 翻新后官图实证：南绿 / 南中黄 / 中央红主席台 / 北中蓝 / 北灰）
ZONE_SPLITS = (-54.40, -33.20, -13.50, 13.50, 33.20, 54.40)
ZONE_MATS = ("tier_green", "tier_yellow", "tier_coral", "tier_blue", "tier_grey")

# 4 条白色径向人行阶梯通道（分别位于分区交界）
AISLE_CENTERS = (-33.20, -13.50, 13.50, 33.20)
AISLE_HALF_W = 0.72

# 中央主席台（VIP Rostrum）及两侧紧凑内凹楼梯通道口（Vomitories，Round 2 缩至 5 排深还原 271.jpg）
VIP_HALF_V = 13.50
VOMITORY_CENTERS = (-23.40, 23.40)
VOMITORY_HALF_V = 1.38
VOMITORY_ROW_START = 5
VOMITORY_ROW_END = 9

# ---------------------------------------------------------------------------
# 3. 129 m 弧形空间管桁架主拱、双拱座与张拉膜雨棚（Round 2 精校饱满拱肩与端头净空）
# ---------------------------------------------------------------------------
ARCH_HALF_SPAN = 61.20  # 钢主拱起拱锚固点半跨（v = ±61.20 m，跨度 122.4 m）
ABUT_V_INNER = 60.00    # 南北混凝土拱座迎拱内缘
ABUT_V_PEAK = 62.55     # 南北混凝土拱座宽顶平台外缘（完整包裹锚固钢板，零穿出）
ABUT_V_OUTER = 65.20    # 南北混凝土拱座外踵（世界总长 130.4 m，吻合 OSM 205495150）
ABUT_U_CENTER = 0.65    # 拱座中心 U（东缘 u=+2.20 m，避让外跑道 u=+3.30 m 与高杆灯 u=+4.51 m）

ARCH_BASE_U = 0.75      # 主拱起拱点中心 U（前于碗体端墙，端头零碰擦）
ARCH_CROWN_U = 2.75     # 主拱跨中前倾悬挑 U（相对前直边前探 2.75 m）
ARCH_BASE_Z = 2.25      # 主拱锚固于混凝土拱座斜面的起拱高程
ARCH_CROWN_Z = 20.80    # 拱轴跨中局部高程（饱满拱肩，两侧翼高耸畅亮，对标 s66_aerial.jpg）
ARCH_CROWN_H = 1.90     # 跨中三角空间管桁架径向截面高
ARCH_BASE_H = 1.25      # 拱脚处三角截面高
ARCH_CROWN_W = 1.95     # 跨中三角空间管桁架东西向底宽
ARCH_BASE_W = 1.32      # 拱脚处三角底宽
ARCH_SEGMENTS = 36      # 主拱管桁架分段数

# 11 榀弧形放射状屋面三角管桁架（划分 10 个张拉膜单元跨，核对 s66_highjump.jpg 与 fig-007.png）
NUM_RADIAL_BAYS = 10
CANOPY_HALF_V = 52.00   # 最外侧端肋在主拱上的纵向位置（v = ±52.00 m，端头留出敞开钢拱腿）


def arch_spine(s: float) -> tuple[float, float, float]:
    """主拱中心轴线参数方程，s ∈ [-1.0, +1.0]（-1 南拱脚，0 跨中，+1 北拱脚）。

    采用抛物线与椭圆弧的 0.55/0.45 混合饱满拱形，既保持两端干脆利落插入拱座，
    又在绿区/灰区上方形成高耸舒展的圆润拱肩（对标 s66_aerial.jpg 与 271.jpg）。
    """
    v = s * ARCH_HALF_SPAN
    s2 = min(1.0, s * s)
    f_para = 1.0 - s2
    f_circ = math.sqrt(max(0.0, 1.0 - s2))
    arch_f = 0.62 * f_para + 0.38 * f_circ
    u = ARCH_BASE_U + (ARCH_CROWN_U - ARCH_BASE_U) * arch_f
    z = ARCH_BASE_Z + (ARCH_CROWN_Z - ARCH_BASE_Z) * arch_f
    return (u, v, z)


def arch_frame(s: float) -> tuple[tuple[float, float, float], tuple[float, float, float], tuple[float, float, float]]:
    """返回主拱在参数 s 处的局部正交标架 (tangent, normal_up_out, binormal_east_in)。"""
    ds = 1e-4
    s0 = max(-1.0, s - ds)
    s1 = min(1.0, s + ds)
    p0 = arch_spine(s0)
    p1 = arch_spine(s1)
    tx, ty, tz = p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]
    tl = math.hypot(tx, ty, tz)
    t_vec = (tx / tl, ty / tl, tz / tl)

    du = ARCH_CROWN_U - ARCH_BASE_U
    dz = ARCH_CROWN_Z - ARCH_BASE_Z
    pl = math.hypot(du, dz)
    px, py, pz = dz / pl, 0.0, -du / pl

    nx = t_vec[1] * pz - t_vec[2] * py
    ny = t_vec[2] * px - t_vec[0] * pz
    nz = t_vec[0] * py - t_vec[1] * px
    nl = math.hypot(nx, ny, nz)
    n_vec = (nx / nl, ny / nl, nz / nl)
    if n_vec[2] < 0.0:
        n_vec = (-n_vec[0], -n_vec[1], -n_vec[2])
    return t_vec, n_vec, (px, py, pz)


def arch_chords(s: float) -> tuple[tuple[float, float, float], tuple[float, float, float], tuple[float, float, float]]:
    """返回主拱 3 根主弦管中心坐标：(front_outer, rear_top, rear_bot)。"""
    c = arch_spine(s)
    _t, n_vec, p_vec = arch_frame(s)
    f = 1.0 - abs(s) ** 2.0
    h = ARCH_BASE_H + (ARCH_CROWN_H - ARCH_BASE_H) * f
    w = ARCH_BASE_W + (ARCH_CROWN_W - ARCH_BASE_W) * f

    c_front = (
        c[0] + 0.58 * w * p_vec[0] + 0.18 * h * n_vec[0],
        c[1] + 0.58 * w * p_vec[1] + 0.18 * h * n_vec[1],
        c[2] + 0.58 * w * p_vec[2] + 0.18 * h * n_vec[2],
    )
    c_rtop = (
        c[0] - 0.42 * w * p_vec[0] + 0.52 * h * n_vec[0],
        c[1] - 0.42 * w * p_vec[1] + 0.52 * h * n_vec[1],
        c[2] - 0.42 * w * p_vec[2] + 0.52 * h * n_vec[2],
    )
    c_rbot = (
        c[0] - 0.42 * w * p_vec[0] - 0.48 * h * n_vec[0],
        c[1] - 0.42 * w * p_vec[1] - 0.48 * h * n_vec[1],
        c[2] - 0.42 * w * p_vec[2] - 0.48 * h * n_vec[2],
    )
    return c_front, c_rtop, c_rbot


# ---------------------------------------------------------------------------
# 4. 周边实测控制点（绝对禁止碰撞或覆盖既有场馆、高杆灯、篮球场、乔木与车行道）
# ---------------------------------------------------------------------------
EXISTING_MASTS_WORLD = (
    (572.333, -422.456),  # 西南高杆灯
    (571.681, -304.457),  # 西北高杆灯
)
SOUTH_BASKETBALL_MAX_Y = -433.115
NW_TREE_WORLD = (538.336, -307.911)

# ---------------------------------------------------------------------------
# 5. 10 组多视角核验机位（前 3 组与 before_*.png 逐像素同机位）
# ---------------------------------------------------------------------------
CAMERAS: dict[str, tuple[tuple[float, float, float], tuple[float, float, float], float]] = {
    "se_aerial": ((665.0, -455.0, 44.0), (558.0, -364.5, 13.5), 28.0),
    "ne_aerial": ((668.0, -278.0, 42.0), (558.0, -364.5, 13.5), 28.0),
    "track_front": ((622.0, -364.5, 8.2), (558.0, -364.5, 14.5), 20.0),
    "hero_271": ((695.0, -468.0, 48.0), (560.0, -363.5, 14.0), 34.0),
    "vip_close": ((596.0, -356.0, 12.2), (556.0, -363.5, 12.0), 26.0),
    "arch_underside": ((584.0, -386.0, 9.0), (559.0, -356.0, 21.0), 24.0),
    "south_abutment": ((598.0, -445.0, 14.0), (566.0, -418.0, 10.5), 28.0),
    "north_abutment": ((596.0, -282.0, 14.5), (565.0, -308.0, 10.5), 28.0),
    "colonnade_1f": ((574.2, -396.0, 8.05), (564.8, -364.0, 8.8), 26.0),
    "west_back": ((512.0, -392.0, 24.0), (555.0, -356.0, 13.0), 26.0),
}

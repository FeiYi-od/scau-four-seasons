# SPDX-License-Identifier: GPL-3.0-only
"""泰山 TS-012（泰山区 18 栋 · 创新创业学院 / 创客空间，轮廓 205502513）几何参数与机位。"""
from __future__ import annotations
import math

# 轮廓 205502513 精确四顶点（来自 src/campus/terrain74/inputs/terrain74/blocks.json，五山局部米制）
FOOTPRINT_WORLD = {
    "NW": (1055.099, -651.708),
    "NE": (1139.804, -650.689),
    "SE": (1121.792, -684.501),
    "SW": (1055.508, -685.310),
}

# 局部坐标系原点取 SW 角，局部 +V 沿西正立面指向 NW，局部 +U 垂直西立面向东深入建筑
ORIGIN_X, ORIGIN_Y = FOOTPRINT_WORLD["SW"]
Z_BASE = 4.530  # R74.4 相对地坪高程（与 footprints.csv 及东/中/北场坪 4.16~4.49 m 一致）

_dx_v = FOOTPRINT_WORLD["NW"][0] - ORIGIN_X
_dy_v = FOOTPRINT_WORLD["NW"][1] - ORIGIN_Y
WEST_WIDTH = math.hypot(_dx_v, _dy_v)  # 33.604 m
V_AXIS = (_dx_v / WEST_WIDTH, _dy_v / WEST_WIDTH)  # (-0.012171, +0.999926)
# 顺时针旋转 90° 得到 +U（大致向东）
U_AXIS = (V_AXIS[1], -V_AXIS[0])  # (+0.999926, +0.012171)
YAW = math.atan2(U_AXIS[1], U_AXIS[0])  # +0.01217 rad (+0.697 deg)

# 建筑局部四角 (u, v)
def world_to_local_xy(x: float, y: float) -> tuple[float, float]:
    dx, dy = x - ORIGIN_X, y - ORIGIN_Y
    return dx * U_AXIS[0] + dy * U_AXIS[1], dx * V_AXIS[0] + dy * V_AXIS[1]


def local_to_world(u: float, v: float, z: float) -> tuple[float, float, float]:
    return (
        ORIGIN_X + u * U_AXIS[0] + v * V_AXIS[0],
        ORIGIN_Y + u * U_AXIS[1] + v * V_AXIS[1],
        Z_BASE + z,
    )


LOCAL_CORNERS = {k: world_to_local_xy(*pt) for k, pt in FOOTPRINT_WORLD.items()}
L_SOUTH = LOCAL_CORNERS["SE"][0]  # ~66.289 m
L_NORTH = LOCAL_CORNERS["NE"][0]  # ~84.711 m


def east_u_at_v(v: float) -> float:
    """东斜墙在给定 v (0..WEST_WIDTH) 处的局部 u 深度。"""
    t = max(0.0, min(1.0, v / WEST_WIDTH))
    return L_SOUTH + (L_NORTH - L_SOUTH) * t


# 立面分跨与垂直标高（对照 cxcyxy.scau.edu.cn 正立面照、澎湃 2022 导览 215/267 及国教院 2026 照测量）
TOWER_V0 = 28.12  # 西北灰色竖向核心塔楼南边沿
TOWER_V1 = WEST_WIDTH  # 33.604 m（塔楼宽 5.484 m，占总宽 16.3%）
TOWER_U0 = -0.22  # 塔楼略凸出西主墙面 0.22 m
TOWER_U1 = 7.80   # 塔楼纵深

# 橙色主立面四跨（v = 0 .. 28.12）
PIER_END_W = 1.04
PIER_MID_W = 0.96
BAY_W = (TOWER_V0 - 2 * PIER_END_W - 3 * PIER_MID_W) / 4.0  # 5.79 m
# 从南（右）到北（左）：bay 0 = 最右(4跨/黄蜡石侧), bay 1 = 3跨, bay 2 = 2跨(主入口!), bay 3 = 1跨(靠塔楼)
# 方便阅读，同时提供从北到南顺序 BAYS_N2S（面向西立面时从左到右：第1跨..第4跨）
BAYS_S2N = []
_cur = PIER_END_W
for _i in range(4):
    BAYS_S2N.append((_cur, _cur + BAY_W))
    _cur += BAY_W + (PIER_MID_W if _i < 3 else PIER_END_W)
BAYS_N2S = list(reversed(BAYS_S2N))  # [bay1(近塔楼), bay2(主入口), bay3, bay4(最南/黄蜡石)]

# 垂直层高（z = 0.0 为室外入口平台面，对应世界 Z = 4.530 m）
ENTRY_STEPS = 3
STEP_RISE = 0.15
LOBBY_FLOOR_Z = ENTRY_STEPS * STEP_RISE  # +0.45 m
FLOOR_ZS = [0.0, 4.50, 8.30, 12.10, 15.90]  # 1F(4.5m), 2F(3.8m), 3F(3.8m), 4F(3.8m), 屋面结构面
PARAPET_TOP_Z = 17.30  # 主楼橙色女儿墙顶（总宽/总高 = 33.604/17.30 = 1.942，吻合正立面照 1.926）
TOWER_FACE_TOP_Z = 17.42  # 灰色塔楼正面略高于主楼女儿墙
TOWER_PENT_TOP_Z = 18.85  # 塔楼后段出顶电梯/楼梯机房顶

# 2–4 层窗洞竖向参数（相对该层楼板面）
WIN_SILL_H = 0.56
WIN_HEIGHT = 2.52
WIN_TRANSOM_H = 0.70  # 上部气窗高度
WALL_THICK = 0.34     # 外墙真实厚度

# 主入口门廊（位于面向西正立面从左数第 2 跨，即 BAYS_N2S[1]）
ENTRY_V0, ENTRY_V1 = BAYS_N2S[1]
ENTRY_VC = 0.5 * (ENTRY_V0 + ENTRY_V1)  # ~17.56 m
CANOPY_W = 6.76          # 门廊外宽（包住左右两组槽钢格栅立柱）
CANOPY_DEPTH = 2.28      # 门廊向西挑出深度（u = -2.28 .. 0.0）
CANOPY_TOP_Z = 4.02      # 雨棚顶标高
CANOPY_SOFFIT_Z = 3.58   # 雨棚吊顶底标高
DOOR_CLEAR_W = 3.60      # 玻璃大门净宽（含开启扇）
DOOR_CLEAR_H = 2.88      # 玻璃大门净高（从室内地坪 0.45 起）

# 既有场地控制点（世界坐标，供 verify.py 核验零侵入）
WEST_ROAD_EAST_X = 1049.2   # 西侧校道东缘安全红线（新构件不得越西于此线）
EXISTING_SW_TREE = (1052.18, -685.51)  # 既有乔木树干点（避让半径 >= 1.1 m）
EXISTING_WEST_CARS = [
    (1042.91, -654.63), (1042.93, -656.43), (1042.96, -658.27),
    (1043.19, -679.56), (1043.10, -681.31), (1043.23, -683.11),
]

# 核验与同机位对比相机（世界坐标 eye, target, lens_mm）
CAMERAS = {
    # 与 before_front 完全同机位（正立面全局，对标 cxcyxy 正立面照）
    "front": ((1022.0, -668.5, 4.5), (1055.3, -668.5, 11.8), 26.0),
    # 避开道路中央行道树树冠的清晰正立面全景（广场内侧略抬视角，直对 extra_4 构图）
    "front_clear": ((1031.5, -668.5, 9.2), (1055.3, -668.5, 13.0), 22.0),
    # 与 before_sw_aerial 完全同机位（西南高视角，对标澎湃 2022 导览 215.jpg）
    "sw_aerial": ((1006.0, -716.0, 12.0), (1076.0, -670.0, 10.0), 28.0),
    # 主入口门廊、「创客空间 MAKER SPACE」立体字与可透视门厅近景（立于中央出发平台内侧，无护栏遮挡）
    "entry_close": ((1050.7, -667.8, 6.25), (1056.0, -667.8, 6.85), 22.0),
    # 西北塔楼校徽、「创新创业学院」红字、底部6台空调外机与1跨立面近景（避开前景树枝遮挡）
    "tower_close": ((1042.5, -663.5, 8.2), (1055.4, -654.8, 13.4), 24.0),
    # 西南角天然黄蜡石刻字景石、4跨金属竖帘与西南橙灰折角特写（略北移避开西南乔木枝叶）
    "stone_close": ((1048.8, -679.8, 6.15), (1055.2, -683.4, 6.05), 30.0),
    # 南侧浅灰白长立面、青蓝挑檐牌与南侧校道衔接（移至南侧道路无遮挡处）
    "south_facade": ((1058.0, -692.2, 4.6), (1096.0, -684.5, 11.8), 24.0),
    # 西侧接坡台阶、花岗岩块石挡墙与西侧道路/原有共享单车衔接检查（人视 1.6 m）
    "west_grade": ((1044.8, -682.5, 1.8), (1054.5, -668.0, 4.8), 26.0),
    # 东南/东斜立面与屋顶鸟瞰（对标澎湃 267 航拍 + 检查梯形斜墙与屋顶设施）
    "east_roof": ((1158.0, -706.0, 26.0), (1095.0, -667.0, 12.0), 28.0),
    # 北侧立面与 14 栋之间通道检查（穿出乔木树冠缝隙看清北立面与接地）
    "north_back": ((1112.0, -634.5, 10.5), (1092.0, -651.5, 11.0), 24.0),
}

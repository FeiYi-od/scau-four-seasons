# SPDX-License-Identifier: GPL-3.0-only
"""泰山 TS-009（东区游泳场）与 TS-010（东区游泳池更衣室与西侧看台）几何参数与核验机位。

空间基准来自 OpenStreetMap 体育面 853584767（泰山游泳场）、205495155（50 m 竞赛池）、
205495148（25 m 浅水训练池）与项目底图 base.json（© OpenStreetMap 贡献者，ODbL 1.0）。
建筑形体与池面构造核对自澎湃 2022 华农导览图 271 与 Bilibili 骑行实拍 BV18EcFzPEE3 紫荆路路段。
"""
from __future__ import annotations
import math

# OSM 853584767 泰山游泳场外框四顶点（五山局部米制）
COMPOUND_WORLD = {
    "NW": (684.124, -388.157),
    "SW": (683.387, -470.211),
    "SE": (734.034, -470.665),
    "NE": (734.781, -388.600),
}

# 局部坐标系：原点在 SW 角，+V 沿西边朝北指向 NW，+U 顺时针 90° 朝东指向 SE
ORIGIN_X, ORIGIN_Y = COMPOUND_WORLD["SW"]
# R74.4 场坪内平底地貌实测为 Z = 2.586 m；
# 将池边完成面定于 Z_BASE = 3.050 m，使双池水底 Z = 2.650 m 严格高于 R74.4 地表 (+0.064 m)
# 同时保持 0.335 m 真实物理水深与全周挡土裙座深埋至 Z = 2.20 m（零悬空、零改公共地形）。
Z_BASE = 3.050
TERRAIN_BASIN_Z = 2.586

_dx_v = COMPOUND_WORLD["NW"][0] - ORIGIN_X
_dy_v = COMPOUND_WORLD["NW"][1] - ORIGIN_Y
LENGTH_V = math.hypot(_dx_v, _dy_v)  # 82.057 m
V_AXIS = (_dx_v / LENGTH_V, _dy_v / LENGTH_V)  # (+0.008982, +0.999960)
U_AXIS = (V_AXIS[1], -V_AXIS[0])               # (+0.999960, -0.008982)
YAW = math.atan2(U_AXIS[1], U_AXIS[0])         # -0.008982 rad (-0.515 deg)


def world_to_local_xy(x: float, y: float) -> tuple[float, float]:
    dx, dy = x - ORIGIN_X, y - ORIGIN_Y
    return dx * U_AXIS[0] + dy * U_AXIS[1], dx * V_AXIS[0] + dy * V_AXIS[1]


def local_to_world(u: float, v: float, z: float) -> tuple[float, float, float]:
    return (
        ORIGIN_X + u * U_AXIS[0] + v * V_AXIS[0],
        ORIGIN_Y + u * U_AXIS[1] + v * V_AXIS[1],
        Z_BASE + z,
    )


LOCAL_CORNERS = {k: world_to_local_xy(*pt) for k, pt in COMPOUND_WORLD.items()}
WIDTH_U = 0.5 * (LOCAL_CORNERS["SE"][0] + LOCAL_CORNERS["NE"][0])  # ~50.65 m

# 场地外边界安全收缩范围（局部 UV），严守四周车行道、路灯杆与 R57 停放车净距
DECK_U0, DECK_U1 = 0.0, 50.65
DECK_V0, DECK_V1 = 0.0, 82.05
FOOTING_BOTTOM_Z = -0.85  # 对应世界 Z = 2.200 m，深埋于 R74.4 地表 2.586 m 以下

# 50 m 竞赛池（205495155：25.15 m × 49.47 m，10 泳道，对照 271.jpg）
POOL50_U0, POOL50_U1 = 22.48, 47.63
POOL50_V0, POOL50_V1 = 5.97, 55.44
POOL50_LANES = 10

# 25 m 浅水训练池（205495148：24.24 m × 11.65 m，6 道底线，对照 271.jpg）
POOL25_U0, POOL25_U1 = 21.86, 46.10
POOL25_V0, POOL25_V1 = 62.96, 74.61
POOL25_LANES = 6

# 水池剖面高程（相对 Z_BASE = 3.050 m）
COPING_TOP_Z = 0.065       # 池边暖灰/米砂岩防滑压顶（宽 0.52 m）
COPING_W = 0.52
GUTTER_W = 0.24            # 内凹溢流排水槽宽
WATER_Z = -0.065           # 水面标高（世界 2.985 m）
POOL50_FLOOR_Z = -0.400    # 主池池底（世界 2.650 m，高于地形 2.586 m 达 6.4 cm）
POOL25_FLOOR_Z = -0.370    # 浅水池池底（世界 2.680 m）

# TS-010 西侧游泳池更衣室与三段阶梯看台（表列 2,620 m²，实占 u ∈ [0.15, 16.45], v ∈ [5.60, 76.40]）
GS_U_BACK = 0.20           # 西侧靠东区运动场道路一侧外墙面
GS_U_FRONT = 16.45         # 东侧临池看台前缘压顶线（距 50m 池边留 6.03 m 宽池岸通道，约 3 块大砖格）
GS_V0 = 5.60               # 南端看台侧墙外皮（与 50m 池南端齐平）
GS_V1 = 76.40              # 北端看台侧墙外皮（略超出 25m 池北端）

# 看台纵向三段与两座内凹入场通道箱（对照 271_zoom_center.jpg）
VOM1_V0, VOM1_V1 = 24.40, 31.20  # 南中内凹通道箱
VOM2_V0, VOM2_V1 = 44.80, 51.60  # 北中内凹通道箱
PORTAL_V0, PORTAL_V1 = 33.80, 42.20  # 底层中央更衣室入池门厅（宽 8.40 m）
PORTAL_VC = 0.5 * (PORTAL_V0 + PORTAL_V1)  # 38.00 m
# 中段走廊前方两座小控制/楼梯出入口方箱（对照 271_zoom_center.jpg）
BOX1_V0, BOX1_V1 = 21.80, 24.40
BOX2_V0, BOX2_V1 = 51.60, 54.20

# 看台阶梯断面（底层更衣室 + 下段 4 级 + 中部通道 + 上段 7 级 + 后部顶廊）
LOWER_START_U = 15.85
LOWER_TIERS = 4
LOWER_TREAD = 0.80
LOWER_RISE = 0.40
LOWER_Z0 = 0.90            # 首排坐面起高（下方为临池挡墙与内退更衣室外廊）
MID_WALK_Z = LOWER_Z0 + LOWER_TIERS * LOWER_RISE  # +2.50 m
MID_WALK_U1 = LOWER_START_U - LOWER_TIERS * LOWER_TREAD  # 12.65 m
MID_WALK_U0 = 11.45        # 中部横廊宽 1.20 m

UPPER_TIERS = 7
UPPER_TREAD = 0.84
UPPER_RISE = 0.40
UPPER_TOP_U = MID_WALK_U0 - UPPER_TIERS * UPPER_TREAD    # 5.57 m
UPPER_TOP_Z = MID_WALK_Z + UPPER_TIERS * UPPER_RISE      # +5.30 m
BACK_PARAPET_Z = 6.55      # 看台西侧后女儿墙顶（世界 Z = 9.60 m，高于西侧道路 4.5~6.1 m）

# 既有场地周边控制点（世界坐标，供 verify.py 逐项断言零侵占）
STREET_LAMPS_WORLD = [
    (681.6, -455.2),
    (681.7, -426.2),
    (681.9, -397.2),
    (705.6, -473.3),
    (736.6, -473.1),
]
R57_PARKED_CARS_WORLD = [
    (738.156, -461.302), (738.168, -459.519), (738.168, -457.740),
    (738.177, -411.689), (738.180, -409.926), (738.179, -408.140),
    (706.708, -382.553), (708.502, -382.557), (710.279, -382.562),
]

# 10 组多视角核验机位（世界坐标 eye, target, lens_mm）
CAMERAS = {
    # 1. 与 before_se_aerial 完全同机位（对标澎湃 271.jpg 东南高位全景）
    "se_aerial": ((758.0, -492.0, 32.0), (706.0, -428.0, 4.5), 26.0),
    # 2. 与 before_ne_aerial 完全同机位（东北俯瞰浅池+主池+东实背景）
    "ne_aerial": ((755.0, -372.0, 26.0), (702.0, -432.0, 4.5), 26.0),
    # 3. 紫荆路骑行 1.8m 人视（对标 BV18EcFzPEE3 sheet02_frames12/34.jpg）
    "zijing_street": ((693.0, -481.2, 8.0), (722.0, -445.0, 5.2), 24.0),
    # 4. 西看台与双内凹通道箱 + 中央更衣室门厅正斜视（对标 271_zoom_center.jpg）
    "grandstand_hero": ((730.5, -458.0, 15.0), (694.0, -426.0, 5.5), 28.0),
    # 5. 中央更衣室入池门厅、青蓝磁砖门廊与池岸方砖特写（1.7m 人视）
    "portal_close": ((710.0, -432.5, 4.75), (699.2, -432.5, 4.60), 24.0),
    # 6. 50 m 主池南端 10 道出发台（含 1-10 立体道号）、溢流槽、泳道线与折射水体特写
    "south_blocks": ((726.0, -468.2, 5.2), (713.5, -456.0, 3.1), 28.0),
    # 7. 西南街角入口宽阶、悬挑南阳台与紫荆路挡墙衔接检查
    "sw_stair": ((708.0, -479.5, 9.2), (690.0, -465.5, 5.2), 26.0),
    # 8. 25 m 浅水训练池、北侧毛石挡墙、6 灯高杆灯与北悬挑阳台特写
    "north_pool": ((733.0, -412.0, 9.5), (708.0, -396.0, 4.2), 26.0),
    # 9. 西侧校道（东区运动场一侧）回看更衣室背墙、高窗与既有路灯/道路接地
    "west_back": ((671.0, -468.0, 8.2), (684.5, -428.0, 6.8), 26.0),
    # 10. 东侧巷道（泳池与芷园之间）检查围网、收口挡墙与既有 R57 车辆净距
    "east_fence": ((740.5, -472.0, 7.2), (733.5, -426.0, 4.2), 28.0),
}

# SPDX-License-Identifier: MIT
"""启林南 36 栋（1159609640）与 36-34 东西双跨楼连廊。见 dorm36.md。"""

import json
import math
from pathlib import Path

GRADES = json.loads(Path(__file__).with_name('grades36.json').read_text(encoding='utf-8'))

# 米。五山局部坐标，依次为西南、东南、西北角。
# 依据 2007 高清实拍（qln2007.jpg）与 2022 航拍（qln247.jpg）双图透视配准：
# 36 栋西山墙与 34 栋西山墙（X=876.37）齐平，东山墙与 35 栋东山墙（X=983.53）齐平，
# 南北沿 OSM way 1159609640 轴线，实长 107.16 m、进深 10.28 m（OSM 原轮廓西端多画约 9.5 m 树冠阴影）。
B36 = ((876.370, 216.159), (983.530, 215.871), (876.398, 226.438))
PAD36 = -1.872020
PAD34 = 1.0165150821854283
# 36 栋北侧路坪较 34 栋南院场坪低 2.8885 m；双图配准证实 36 与 34 栋上部楼层及屋面完全齐平，
# 故以 2.8885 m 坡地台基层吸收高差，其上 1F（3.42 m）与 2F–9F（8 × 3.04 m）与 34 栋 0.000 m 对齐。
Z_SHIFT = PAD34 - PAD36
COURTYARD_Z = Z_SHIFT
UPPER = tuple(Z_SHIFT + 3.42 + k * 3.04 for k in range(8))
ROOF = Z_SHIFT + 3.42 + 8 * 3.04

WALL = '#a5b4c5'
FRAME_BLUE = '#96a8b9'
PALE = '#d5dce0'
SKY = '#bdc9d5'
BAND = '#889cb1'
SLAB = '#ced1cd'
EDGE = '#eeeae0'
GRAY = '#707e89'
SILL = '#afbfca'
WATER = '#6c90ae'
SHADOW = '#465261'
DEEP = '#36424b'
RAIL = '#c3ccd2'
PLINTH = '#716e6b'
PODIUM = '#8c8a84'
BRICK = '#995e53'
ACCENT_RED = '#8a3d33'
SLATE = ('#a9a9a1', '#b6b2a9', '#b4b0a6', '#aca89f', '#b3aca0', '#b1ada6')

BAYS = 33
LEFT_MARGIN = 3.50
NOTCH_W = 1.35

# 南外廊（面向 34 栋庭院西段）实做开洞参数：10 跨 × 8 层 = 80 间。
SOUTH_OPEN_START = 5.45
SOUTH_OPEN_STEP = 3.70
SOUTH_OPEN_COUNT = 10

# 屋面 8 只圆柱形保温水罐（航拍 247 实见：西四东四，位于南半幅屋面）。
TANK_XS = (17.0, 26.0, 35.0, 44.0, 70.0, 79.0, 88.0, 97.0)

# 36-34 双连廊局部 x 范围（西连廊与 34 栋西山墙齐平，东连廊与 34 栋东端齐平）。
W_BRIDGE_X0, W_BRIDGE_X1 = 0.00, 4.55
E_BRIDGE_X0, E_BRIDGE_X1 = 43.30, 48.14


class Local:
    """36 栋立面局部坐标：x 沿南墙向东，y 向北（入楼并朝向启林南东西主干道），z 高于 36 栋地坪。"""

    def __init__(self, m, corners=B36):
        self.m = m
        sw, se, nw = corners
        self.x, self.y = sw
        self.length = math.dist(sw, se)
        self.depth = math.dist(sw, nw)
        self.yaw = math.atan2(se[1] - sw[1], se[0] - sw[0])
        self.c, self.s = math.cos(self.yaw), math.sin(self.yaw)
        self.pitch = (self.length - 2.0 * LEFT_MARGIN) / BAYS

    def pt(self, x, y, z):
        return (
            self.x + x * self.c - y * self.s,
            self.y + x * self.s + y * self.c,
            z,
        )

    def box(self, name, x, y, z, width, depth, height, color):
        self.m.box(name, self.pt(x, y, z), (width, depth, height), color, yaw=self.yaw)

    def beam(self, name, a, b, width, depth, color):
        self.m.beam(name, self.pt(*a), self.pt(*b), width, depth, color)

    def tube(self, name, a, b, r, color, n=8):
        self.m.cylinder(name, self.pt(*a), self.pt(*b), r, color, sides=n)


def grade(f, x, y):
    """按 R74.4 原始 2 米地形三角网格插值相对 36 栋地坪的高差（米）。"""
    u, v, _ = f.pt(x, y, 0.0)
    data = GRADES['36']
    x0, y0 = data['origin']
    step = float(data['step'])
    gx = (u - x0) / step
    gy = (v - y0) / step
    h = data['relative01mm']
    i = max(0, min(len(h[0]) - 2, math.floor(gx)))
    j = max(0, min(len(h) - 2, math.floor(gy)))
    a = max(0.0, min(1.0, gx - i))
    b = max(0.0, min(1.0, gy - j))
    sw, se = h[j][i], h[j][i + 1]
    nw, ne = h[j + 1][i], h[j + 1][i + 1]
    val = ((1.0 - a) * sw + (a - b) * se + b * ne) if a > b else ((1.0 - b) * sw + (b - a) * nw + a * ne)
    return val * 0.0001


def cut_slab(f, name, quad, top, depth, material):
    upper = [(x, y, top(x, y)) for x, y in quad]
    lower = [(x, y, z - depth) for x, y, z in upper]
    points = [f.pt(*p) for p in lower + upper]
    f.m.mesh(
        name,
        points,
        [
            (2, 1, 0), (3, 2, 0), (4, 5, 6), (4, 6, 7),
            (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7),
        ],
        material,
    )


def slab_grid(f, name, p0, p1, p2, p3, nu, nv, profile, palette, seed=0):
    def xy(u, v):
        return tuple(
            (1.0 - u) * (1.0 - v) * a + u * (1.0 - v) * b + u * v * c + (1.0 - u) * v * d
            for a, b, c, d in zip(p0, p1, p2, p3)
        )

    def bed(x, y):
        return profile(x, y) - 0.015

    for i in range(nu):
        for j in range(nv):
            def corners(gap):
                return [
                    xy((i + u) / nu, (j + v) / nv)
                    for u, v in ((gap, gap), (1.0 - gap, gap), (1.0 - gap, 1.0 - gap), (gap, 1.0 - gap))
                ]

            cut_slab(f, name + '灰缝及垫层', corners(0.0), bed, 0.42, '#807c73')
            col = palette[(i * 47 + 11 * j + j * i * 37 + seed + (i + j * j) % 7) % len(palette)]
            cut_slab(f, name, corners(0.0045), profile, 0.024, col)


def band(f, name, a, b, width, top, block, color):
    x0, y0 = a
    x1, y1 = b
    dist = math.hypot(x1 - x0, y1 - y0)
    n = max(1, math.ceil(dist / block))
    dx, dy = (x1 - x0) / dist, (y1 - y0) / dist

    def pt(d, s):
        return x0 + d * dx - s * width * dy, y0 + d * dy + s * width * dx

    for i in range(n):
        l = dist * i / n + 0.002
        r = dist * (i + 1) / n - 0.002
        cut_slab(f, name, [pt(l, -0.5), pt(r, -0.5), pt(r, 0.5), pt(l, 0.5)], top, 0.42, color)


def glazed(f, x0, x1, y, z0, z1, seed, k='推拉玻璃', move=True, flip_y=False):
    """双轨推拉窗或固定高窗。flip_y=True 表示窗面朝北（+y），False 表示朝南（-y）。"""
    b = f.box
    cx, cz = (x0 + x1) * 0.5, (z0 + z1) * 0.5
    w, h = x1 - x0, z1 - z0
    rim = 0.035 if h > 0.48 else 0.025
    ny = 1.0 if flip_y else -1.0
    for s in (-1, 1):
        b('窗洞铝合金侧框', cx + s * (w - rim) * 0.5, y, cz, rim, 0.114, h, '#d7dcd9')
        b('窗洞铝合金横框', cx, y, cz + s * (h - rim) * 0.5, w - 2 * rim, 0.115, rim, RAIL)
        b('铝轨胶条', cx, y + ny * 0.047, cz + s * (h * 0.5 - rim), w - 2 * rim - 0.004, 0.012, 0.008, '#434f54')
    if not move:
        b(k, cx, y - ny * 0.006, cz, w - 2 * rim, 0.007, h - 2 * rim, '#adc0bf')
        return
    tw = w * 0.5 - rim + 0.015
    th = h - 2 * rim - 0.006
    for i in (0, 1):
        gap = (0.0, 0.34, 0.0, 0.19, 0.08, 0.25, 0.02, 0.0, 0.52, 0.71, 0.0, 0.14, 0.59)[seed % 13]
        u = x0 + rim + tw * 0.5 + min(gap * tw, tw - 0.071) if i == 0 else x1 - rim - tw * 0.5
        v = y - ny * 0.022 if i == 0 else y + ny * 0.023
        for sign in (-1, 1):
            b('推扇铝侧框', u + sign * (tw * 0.5 - 0.013), v, cz, 0.026, 0.032, th, '#a9b4b6')
            b('推扇铝横框', u, v, cz + sign * (th * 0.5 - 0.012), tw - 0.052, 0.031, 0.024, '#adb8b9')
        b(k, u, v - ny * 0.002, cz, tw - 0.052, 0.006, th - 0.048, '#bfcfd0')
        b('推窗执手', u + (0.5 - i) * (tw - 0.023), v + ny * 0.023, cz - 0.07, 0.017, 0.013, 0.104, '#515e60')


def main_structure(f):
    """36 栋深埋坡地台基、与 34 栋齐平的首层砖体、核心墙及东西山墙。"""
    b = f.box
    w, d = f.length, f.depth

    # 1. 深埋勒脚与坡地台基（埋至 -3.80 m，覆盖东端启林南路侧 -4.95 m 陡坡，消除浮边）。
    b('深灰勒脚', w * 0.5, d * 0.5, -1.90, w + 0.08, d + 0.08, 3.80, PLINTH)
    # 坡地架空基座（z = 0.00 .. COURTYARD_Z = 2.89 m），带水平石材压顶腰线区分台基与 1F 红褐砖层。
    b('坡地台基体', w * 0.5, d * 0.5, COURTYARD_Z * 0.5 - 0.06, w - 0.02, d - 0.04, COURTYARD_Z + 0.12, PODIUM)
    b('台基压顶线', w * 0.5, d * 0.5, COURTYARD_Z - 0.03, w + 0.18, d + 0.18, 0.14, SLAB)
    # 台基北面节奏扶壁柱与通气格栅（估算构造，缓解长立面大台基单调感）。
    for j in range(18):
        px = 2.6 + j * (w - 5.2) / 17.0
        b('台基扶壁柱', px, d - 0.02, COURTYARD_Z * 0.5, 0.44, 0.24, COURTYARD_Z - 0.12, PLINTH)
        if j < 17:
            gx = px + (w - 5.2) / 34.0
            b('台基通气口', gx, d - 0.01, COURTYARD_Z * 0.55, 1.45, 0.08, 0.72, DEEP)
            for s in (-0.22, 0.0, 0.22):
                b('台基格栅条', gx, d + 0.015, COURTYARD_Z * 0.55 + s, 1.40, 0.04, 0.04, GRAY)

    # 2. 主首层（1F，z = COURTYARD_Z .. UPPER[0]，净高 3.42 m，与 34 栋首层完全齐平）。
    g_mid = (COURTYARD_Z + UPPER[0] - 0.16) * 0.5
    g_h = UPPER[0] - COURTYARD_Z - 0.16
    south_g = 2.02
    north_g = d - 1.62
    b('首层承重体', w * 0.5, (south_g + north_g) * 0.5, g_mid, w - 0.02, north_g - south_g, g_h, BRICK)

    # 3. 上部核心分墙：隔离北侧靠窗首段（y=5.40..8.68）与南侧外廊靠窗首段（y=2.04..5.10）。
    core_y0, core_y1 = 5.08, 5.40
    upper_mid = (ROOF + UPPER[0] - 0.18) * 0.5
    upper_h = ROOF - UPPER[0] + 0.18
    b('浅蓝灰墙身', w * 0.5, (core_y0 + core_y1) * 0.5, upper_mid, w - 0.04, core_y1 - core_y0, upper_h, WALL)

    # 北侧室内近窗收口灰泥与深色踢脚（33 跨通长）。
    span_w = f.pitch * BAYS + 0.08
    for z in UPPER:
        b('室内浅灰泥收口', w * 0.5, core_y1 + 0.012, z + 1.423, span_w, 0.024, 2.862, '#c3c1b5')
        b('内墙深色踢脚', w * 0.5, core_y1 + 0.029, z + 0.059, span_w - 0.002, 0.012, 0.119, '#71675c')

    # 4. 东西山墙全高封闭段（qln2007.jpg 清晰可见洁净浅灰白抹灰山墙 + 逐层水平凹槽分缝）。
    gable_y0, gable_y1 = 1.32, d - 1.35  # 留出西南角外挑小阳台（0..1.32）与西北角内凹阳台（8.93..10.28）
    gable_cy = (gable_y0 + gable_y1) * 0.5
    gable_d = gable_y1 - gable_y0
    for u in (0.16, w - 0.16):
        b('侧向山墙', u, gable_cy, (ROOF + COURTYARD_Z) * 0.5, 0.32, gable_d, ROOF - COURTYARD_Z, PALE)
    # 东西山墙整面饰层（贯通首层至屋面，消除首层山墙竖向拼缝）与逐层水平凹槽分缝（与 qln2007.jpg 一致）。
    for gx, sgn in ((-0.012, -1.0), (w + 0.012, 1.0)):
        b('东西山墙整面饰层', gx, gable_cy, (ROOF + COURTYARD_Z) * 0.5, 0.024, gable_d - 0.02, ROOF - COURTYARD_Z, PALE)
        for z in UPPER:
            b('山墙水平分缝槽', gx + sgn * 0.014, gable_cy, z - 0.04, 0.014, gable_d - 0.06, 0.045, '#9eaab2')
        b('山墙水平分缝槽', gx + sgn * 0.014, gable_cy, ROOF - 0.08, 0.014, gable_d - 0.06, 0.045, '#9eaab2')

    # 东西端部宽墙体（连接山墙至首/末开间，位于北向阳台之后）。
    for sign in (-1.0, 1.0):
        ex = w * 0.5 + sign * (w - LEFT_MARGIN) * 0.5
        b('端部接墙', ex, 7.04, upper_mid, LEFT_MARGIN - 0.24, 3.28, upper_h, SKY)

    # 东西北角首层砖面角柱（稳固承托二层西北/东北角凹阳台，消除悬空观感）。
    for cx_corner in (0.24, w - 0.24):
        b('底层砖面柱', cx_corner, d - 0.24, g_mid, 0.40, 0.40, g_h, BRICK)
        b('底层柱座', cx_corner, d - 0.24, COURTYARD_Z + 0.22, 0.46, 0.46, 0.42, PLINTH)

    # 5. 西南角竖列外挑小阳台（qln2007.jpg 清晰可见：紧邻西山墙南侧，每层白色实心方栏板 + 顶挑檐）。
    sw_y0, sw_y1 = 0.06, 1.30
    sw_cy = (sw_y0 + sw_y1) * 0.5
    sw_d = sw_y1 - sw_y0
    b('西南小阳台背墙', 0.55, sw_cy, upper_mid, 0.22, sw_d, upper_h, SHADOW)
    for z in UPPER:
        b('西南小阳台底板', 0.06, sw_cy, z - 0.08, 0.96, sw_d + 0.04, 0.16, SLAB)
        b('西南小阳台白栏板', -0.34, sw_cy, z + 0.48, 0.16, sw_d + 0.06, 0.98, PALE)
        b('西南小阳台压顶', -0.34, sw_cy, z + 0.99, 0.20, sw_d + 0.08, 0.05, EDGE)
        b('西南小阳台侧栏', 0.06, sw_y0 + 0.07, z + 0.48, 0.72, 0.14, 0.96, PALE)
        b('西南小阳台遮阳挑板', -0.18, sw_cy, z + 2.52, 0.62, sw_d + 0.10, 0.09, EDGE)
        b('西南小阳台门窗暗洞', 0.40, sw_cy, z + 1.32, 0.10, sw_d - 0.24, 2.28, DEEP)

    # 6. 西北/东北角内凹阳台列（qln2007.jpg 北立面右缘清晰可见：位于山墙与蓝灰边框之间）。
    nw_y0, nw_y1 = d - 1.35, d - 0.04
    nw_cy = (nw_y0 + nw_y1) * 0.5
    nw_d = nw_y1 - nw_y0
    for is_west in (True, False):
        nx0 = 0.18 if is_west else w - NOTCH_W
        nx1 = NOTCH_W if is_west else w - 0.18
        ncx = (nx0 + nx1) * 0.5
        nw = nx1 - nx0
        b('角部凹阳台背墙', ncx, nw_y0 + 0.10, upper_mid, nw, 0.20, upper_h, SHADOW)
        for z in UPPER:
            b('角部凹阳台板', ncx, nw_cy, z - 0.08, nw + 0.06, nw_d + 0.08, 0.16, SLAB)
            b('角部凹阳台矮裙', ncx, d - 0.06, z + 0.16, nw, 0.14, 0.34, PALE)
            for dz in (0.56, 0.82, 1.08):
                b('角部凹阳台栏杆', ncx, d - 0.06, z + dz, nw, 0.042, 0.042, RAIL)
            for q in (-0.32, 0.0, 0.32):
                b('角部凹阳台立杆', ncx + q * nw, d - 0.06, z + 0.70, 0.032, 0.036, 0.76, RAIL)


def opening36_north(f, x, z, i, k):
    """北侧单间阳台背墙、门窗、铝晾杆、防潮灯与铺砖排水口（面向 +y 启林南主干道）。"""
    b = f.box
    d = f.depth
    wy = d - 1.60  # 8.679 m（阳台进深 1.60 m，门窗面面向 +y）
    # 左右镜像：面向北（+y）时，门在东侧或西侧均可，保持与 34/32 栋同尺度。
    left = x - 0.955
    for u in (left - 0.027, x - 0.022):
        b('阳台门铝框', u, wy, z + 1.113, 0.060, 0.187, 2.226, '#d6dcd7')
    b('铝门套横框', x - 0.489, wy - 0.002, z + 2.226, 0.988, 0.188, 0.052, '#c4d0d0')
    b('阳台门下石坎', x - 0.491, wy - 0.004, z + 0.009, 0.910, 0.221, 0.012, GRAY)
    glazed(f, left - 0.056, x + 0.007, wy - 0.003, z + 2.252, z + 2.561, 0, '高侧玻璃', False, flip_y=True)

    b('阳台下窗墙', x + 0.470, wy - 0.011, z + 0.412, 0.916, 0.188, 0.824, '#d7dad1')
    b('阳台窗台压石', x + 0.464, wy + 0.102, z + 0.851, 0.966, 0.437, 0.054, PALE)
    b('阳台中窗铝梃', x + 0.457, wy - 0.008, z + 2.204, 0.916, 0.116, 0.026, RAIL)
    seed = 59 * k + 37 * i + 19 * i * k + 7 * i
    glazed(f, x + 0.012, x + 0.928, wy - 0.005, z + 0.878, z + 2.191, seed, flip_y=True)
    glazed(f, x + 0.012, x + 0.928, wy - 0.005, z + 2.217, z + 2.561, 0, '高侧玻璃', False, flip_y=True)

    b('阳台门头墙', x - 0.036, wy - 0.011, z + 2.711, 1.946, 0.191, 0.30, '#c8d0cd')
    for s in (-1, 1):
        u = x + (-1.265 if s < 0 else 1.228)
        b('背墙侧肢', u, wy - 0.011, z + 1.427, 0.500 if s < 0 else 0.580, 0.188, 2.854, SKY)

    # 阳台内侧晾杆与防潮顶灯。
    rod_y = d - 0.62
    for s in (-1, 1):
        u = x + s * 0.835
        b('晾杆托片', u, rod_y, z + 2.823, 0.120, 0.079, 0.032, '#939ea1')
        f.tube('晾杆吊管', (u, rod_y, z + 2.345), (u, rod_y, z + 2.83), 0.011, '#a0aaaa', 10)
        f.tube('晾杆钢套', (u, rod_y, z + 2.321), (u, rod_y, z + 2.373), 0.019, '#647377', 10)
    f.tube('铝合金晾杆', (x - 0.945, rod_y, z + 2.347), (x + 0.945, rod_y, z + 2.347), 0.017, '#a5b2b2', 12)
    b('阳台照明底座', x, d - 1.18, z + 2.802, 0.244, 0.136, 0.048, '#acb7b7')
    b('防潮灯罩', x, d - 1.18, z + 2.767, 0.188, 0.098, 0.029, '#e4e5d8')

    # 阳台防滑地砖与雨水口。
    b('阳台防滑面', x, d - 0.84, z + 0.004, 2.04, 1.38, 0.008, '#a1a29b')
    for q in (-2, -1, 0, 1, 2):
        b('阳台地缝', x + q * 0.34, d - 0.84, z + 0.008, 0.004, 1.36, 0.0012, '#74746f')
    sign = 1 if i % 2 == 0 else -1
    b('雨水口钢板', x + 0.76 * sign, d - 0.24, z + 0.009, 0.119, 0.122, 0.004, RAIL)


def north_facade(f):
    """36 栋北向 8 排 × 33 跨阳台立面、蓝灰大边框、16 道百叶井 + 16 道实墙、2022 外机挑板与首层褐砖列柱。"""
    b = f.box
    w, d = f.length, f.depth
    n = BAYS
    pitch = f.pitch
    left = LEFT_MARGIN
    upper_mid = (ROOF + UPPER[0] - 0.18) * 0.5
    upper_h = ROOF - UPPER[0] + 0.18

    # 33 跨室内分户隔墙（北侧靠窗首段 y = 5.40 .. 8.68）。
    for i in range(n + 1):
        b('窗内分户墙', left + pitch * i, 7.04, upper_mid, 0.124, 3.24, upper_h - 0.02, '#c5c9bc')

    # qln2007.jpg 标志性北立面蓝灰大边框（东西宽框肢 + 顶部整通横楣，与屋檐架空棚清晰分层）。
    frame_top = ROOF + 0.72
    frame_bot = UPPER[0] - 0.22
    frame_mid = (frame_top + frame_bot) * 0.5
    frame_h = frame_top - frame_bot
    for bx in ((NOTCH_W + left) * 0.5, w - (NOTCH_W + left) * 0.5):
        b('北立面蓝灰边框肢', bx, d - 0.72, frame_mid, left - NOTCH_W, 1.72, frame_h, FRAME_BLUE)
    b('北边框顶横梁', w * 0.5, d - 0.08, ROOF + 0.30, w - 2.0 * NOTCH_W + 0.04, 0.44, 0.86, FRAME_BLUE)
    b('北边框顶压边', w * 0.5, d + 0.14, ROOF + 0.73, w - 2.0 * NOTCH_W + 0.08, 0.14, 0.08, EDGE)

    # 32 道竖向分隔（对照 zoom_36_north.png：奇数 1,3,5... 为较窄蓝灰百叶通风井，偶数 2,4,6... 为较宽浅灰实体分墙）。
    for i in range(1, n):
        x = left + pitch * i
        if i % 2 == 0:
            b('阳台实体分墙', x, d - 0.76, (ROOF + UPPER[0] - 0.24) * 0.5,
              0.96, 1.66, ROOF - UPPER[0] + 0.22, SKY)
        else:
            b('竖向通风井', x, d - 0.94, (ROOF + UPPER[0] - 0.24) * 0.5,
              0.84, 1.30, ROOF - UPPER[0] + 0.22, GRAY)
            for u in (x - 0.405, x + 0.405):
                b('百叶边框', u, d - 0.11, (ROOF + UPPER[0] - 0.22) * 0.5,
                  0.064, 0.44, ROOF - UPPER[0] + 0.22, FRAME_BLUE)
            for z in UPPER:
                for j in range(20):
                    zz = z + 0.072 + j * 0.149
                    f.beam('灰铝百叶', (x, d + 0.06, zz - 0.032), (x, d - 0.14, zz + 0.037),
                           0.76, 0.024, '#9aaab6')
                    b('百叶铝折边', x, d + 0.062, zz - 0.032, 0.765, 0.016, 0.022, '#b0bfc8')
                b('百叶中肋', x, d - 0.18, z + 1.429, 0.022, 0.22, 2.98, '#6e7e88')
                b('百叶格横框', x, d - 0.03, z - 0.019, 0.74, 0.14, 0.038, RAIL)

    # 8 层 × 33 跨北向阳台板、矮裙、三道开放金属栏杆、2022 空调挑板与雨水管。
    for k, z in enumerate(UPPER):
        b('阳台后室内楼板', w * 0.5, 7.04, z - 0.0975, pitch * n + 0.08, 3.28, 0.191, '#cacbc1')
        b('阳台板', w * 0.5, d - 0.76, z - 0.097, pitch * n + 0.36, 1.66, 0.194, SLAB)
        b('层间挑边', w * 0.5, d + 0.085, z - 0.074, pitch * n + 0.32, 0.090, 0.132, EDGE)
        for i in range(n):
            x = left + pitch * (i + 0.5)
            side = -1 if i % 2 == 0 else 1
            opening36_north(f, x, z, i, k)
            # zoom_36_north.png 可见北阳台矮墙略低，其上为明亮开敞三道金属横栏与竖杆。
            b('阳台矮墙', x, d - 0.055, z + 0.22, 2.18, 0.16, 0.44, PALE)
            b('栏板压石', x, d - 0.043, z + 0.455, 2.185, 0.195, 0.055, EDGE)
            b('阳台扶手', x, d - 0.042, z + 1.095, 2.185, 0.062, 0.066, RAIL)
            for dz in (0.67, 0.88):
                b('阳台横档', x, d - 0.042, z + dz, 2.17, 0.034, 0.032, RAIL)
            for u in (-0.80, -0.40, 0.0, 0.40, 0.80):
                b('阳台栏杆', x + u, d - 0.046, z + 0.785, 0.030, 0.038, 0.62, RAIL)
            for j_foot in (-1, 1):
                b('扶手立脚', x + j_foot * 0.80, d - 0.040, z + 0.490, 0.064, 0.064, 0.018, GRAY)
            # 2022 空调改造悬挑托板（置于靠近实体分墙侧，与 34/32 栋同制式）。
            xc = x + 0.515 * side
            b('外机承托挑板', xc, d + 0.283, z + 0.196, 0.915, 0.537, 0.063, '#9aa3a3')
            b('外机托板外沿', xc, d + 0.552, z + 0.205, 0.916, 0.021, 0.052, RAIL)
            for q in (-1, 1):
                b('空调支架垫片', xc + 0.315 * q, d + 0.051, z + 0.164, 0.089, 0.077, 0.312, '#929c9d')
            if i % 2 == 1 and i < n - 1:
                u = x + 1.115
                f.tube('外墙排水管', (u, d + 0.181, z - 0.19), (u, d + 0.181, z + 2.85), 0.050, '#aeb3ab', 10)
                for a in (0.12, 1.98):
                    f.tube('排水管箍', (u, d + 0.181, z + a), (u, d + 0.181, z + a + 0.050), 0.058, RAIL, 12)
                    b('排水管卡', u, d + 0.117, z + a + 0.025, 0.032, 0.115, 0.036, GRAY)

    # 主首层（1F，COURTYARD_Z..UPPER[0]）北侧褐砖列柱与退进砖墙（树冠遮挡，无店招臆测）。
    g_h = UPPER[0] - COURTYARD_Z - 0.16
    g_mid = COURTYARD_Z + g_h * 0.5 + 0.04
    for i in range(n + 1):
        x = left + i * pitch
        b('底层砖面柱', x, d - 0.78, g_mid, 0.37, 1.58, g_h, BRICK)
        b('底层柱座', x, d - 0.78, COURTYARD_Z + 0.22, 0.42, 1.66, 0.42, PLINTH)
        b('柱身压顶', x, d - 0.78, UPPER[0] - 0.22, 0.42, 1.62, 0.085, '#8f5e53')
    edge = 0.0
    for i in (1, 4, 8, 12, 16, 20, 24, 28, 31):
        x = left + pitch * (i + 0.5)
        x0, x1 = x - 0.39, x + 0.39
        b('首层褐砖外贴层', (edge + x0) * 0.5, d - 1.66, g_mid, x0 - edge, 0.24, g_h, BRICK)
        b('首层窄窗窗裙', x, d - 1.66, COURTYARD_Z + 0.38, 0.78, 0.22, 0.56, BRICK)
        b('首层窄窗上楣', x, d - 1.66, UPPER[0] - 0.32, 0.78, 0.22, 0.46, BRICK)
        b('首层窄窗横梃', x, d - 1.64, COURTYARD_Z + 1.56, 0.78, 0.12, 0.055, RAIL)
        glazed(f, x0, x1, d - 1.645, COURTYARD_Z + 0.67, COURTYARD_Z + 1.53, i, '背窗玻璃', False, flip_y=True)
        glazed(f, x0, x1, d - 1.645, COURTYARD_Z + 1.59, UPPER[0] - 0.56, i + 3, '微开气窗', flip_y=True)
        b('首层窗台石', x, d - 1.58, COURTYARD_Z + 0.64, 0.83, 0.30, 0.052, PALE)
        edge = x1
    b('首层褐砖外贴层', (edge + w) * 0.5, d - 1.66, g_mid, w - edge, 0.24, g_h, BRICK)


def south_opening(f, door, z, seed):
    """36 栋南外廊西庭院段入户门套、高窗、推拉窗与线盒（面向 -y 34-36 中庭）。"""
    b = f.box
    wy = 2.06
    for s in (-1, 1):
        b('宿舍门套', door + s * 0.505, wy, z + 1.084, 0.071, 0.216, 2.168, '#9babb2')
        b('门套止口', door + s * 0.475, wy - 0.034, z + 1.064, 0.022, 0.038, 2.123, '#748182')
    b('门套铝横框', door, wy, z + 2.156, 1.086, 0.217, 0.053, RAIL)
    b('门下石坎', door, wy, z + 0.009, 0.936, 0.238, 0.014, GRAY)
    glazed(f, door - 0.541, door + 0.541, wy - 0.014, z + 2.182, z + 2.534, seed, '高侧玻璃', False)
    for k in (-1, 0, 1):
        b('高窗护条', door + k * 0.239, wy - 0.074, z + 2.353, 0.017, 0.018, 0.299, GRAY)
    wx = door + 1.20
    glazed(f, wx - 0.57, wx + 0.57, wy - 0.005, z + 1.444, z + 2.534, seed, '推拉玻璃')
    b('外廊窗台压石', wx, wy - 0.058, z + 1.417, 1.22, 0.305, 0.054, PALE)
    b('外廊窗下滴水边', wx, wy - 0.202, z + 1.388, 1.17, 0.015, 0.013, GRAY)
    b('门廊铝槽', door - 0.68, wy - 0.15, z + 2.334, 0.045, 0.101, 1.024, RAIL)
    b('门侧线盒', door - 0.68, wy - 0.165, z + 1.714, 0.200, 0.106, 0.228, '#d3d9d6')


def south_corridor(f):
    """36 栋南侧通长开放外廊（朝向 34 与 35 栋庭院，西段 10 跨做真实开洞与近窗进深）。"""
    b = f.box
    w = f.length
    wy = 2.06
    bay_start = SOUTH_OPEN_START
    bay_step = SOUTH_OPEN_STEP
    n_open = SOUTH_OPEN_COUNT
    open_end = bay_start + n_open * bay_step  # 42.45 m
    upper_mid = (ROOF + UPPER[0] - 0.16) * 0.5
    upper_h = ROOF - UPPER[0] + 0.16

    # 东端外廊端墙（西端直接通入 36-34 西连廊）。
    b('南廊端墙', w - 0.17, 1.02, (ROOF + COURTYARD_Z) * 0.5, 0.34, 2.04, ROOF - COURTYARD_Z, SKY)

    # 西段 10 跨（面向 34 栋庭院，x = 5.45 .. 42.45）做实洞、室内近段楼板、隔墙与廊灯。
    for k, z in enumerate(UPPER):
        b('南段室内楼板', (bay_start + open_end) * 0.5, 3.57, z - 0.094,
          open_end - bay_start + 0.8, 3.04, 0.188, '#c7c7bd')
        b('南室内灰泥收口', (bay_start + open_end) * 0.5, 5.068, z + 1.423,
          open_end - bay_start + 0.4, 0.024, 2.862, '#c3c1b5')
        for j in range(n_open + 1):
            u = bay_start + j * bay_step
            b('南段分隔墙', u, 3.57, z + 1.428, 0.137, 2.96, 2.871, '#c5cac4')
        x0 = W_BRIDGE_X1
        for j in range(n_open):
            door = bay_start + 1.28 + j * bay_step
            left = door - 0.541
            right = door + 1.77
            for start, end, z0, z1 in (
                (x0, left, 0.0, 2.856),
                (door + 0.541, door + 0.63, 0.0, 2.856),
                (door + 0.63, right, 0.0, 1.39),
                (left, door + 0.541, 2.534, 2.856),
                (door + 0.63, right, 2.534, 2.856),
            ):
                b('南段外廊墙', (start + end) * 0.5, wy, z + (z0 + z1) * 0.5, end - start, 0.204, z1 - z0, SKY)
                if z0 == 0.0:
                    b('南外廊踢脚', (start + end) * 0.5, wy - 0.115, z + 0.068, end - start - 0.004, 0.028, 0.132, PLINTH)
            x0 = right
            south_opening(f, door, z, (j * 47 + k * 53) % 17)
        b('南段外廊墙', (E_BRIDGE_X0 + x0) * 0.5, wy, z + 1.426, E_BRIDGE_X0 - x0, 0.204, 2.852, SKY)
        # 走廊防滑地砖分缝与顶灯。
        for side in (-1, 1):
            b('南走廊侧收边', (bay_start + open_end) * 0.5, 1.02 + side * 0.84, z + 0.003,
              open_end - bay_start + 0.6, 0.080, 0.009, '#9b9c92')
        for si in range(int((open_end - bay_start) / 0.62)):
            b('南外廊石缝', bay_start + 0.30 + 0.62 * si, 1.02, z + 0.0006, 0.004, 1.60, 0.0026, '#878a81')
        for j in range(n_open):
            lx = bay_start + 1.85 + j * bay_step
            b('南廊灯座', lx, 1.02, z + 2.806, 0.72, 0.152, 0.050, '#909b9c')
            b('南廊灯罩', lx, 1.02, z + 2.774, 0.65, 0.105, 0.024, '#e9ebe5')

    # 东段（x = E_BRIDGE_X0 .. w - 0.34，面向未改造 35 栋庭院）保留实体后墙与通长外廊。
    b('南外廊东段素墙', (E_BRIDGE_X0 + w - 0.34) * 0.5, 3.57, upper_mid,
      (w - 0.34) - E_BRIDGE_X0, 3.04, upper_h, WALL)
    # 航拍 zoom247_36east.png 在 34-35 栋中央通道北端（36 栋南面偏中 x ≈ 50.5..55.5）可见外挑深砖红立面块体（位于南外廊外侧，零侵入过道）。
    b('中段红褐体量', 53.0, -0.78, UPPER[6] + 1.25, 4.80, 1.36, 4.10, ACCENT_RED)
    b('中段红褐压顶', 53.0, -0.78, UPPER[6] + 3.34, 4.92, 1.48, 0.10, SLAB)

    # 通长南外廊板与蓝灰矮栏 + 金属三道横杆（在西连廊口 0..4.55、东连廊口 43.30..48.14 留通口）。
    spans = ((W_BRIDGE_X1, E_BRIDGE_X0), (E_BRIDGE_X1, w - 0.32))
    for z in UPPER:
        b('南通长外廊板', w * 0.5, 1.02, z - 0.106, w - 0.40, 2.16, 0.211, '#969b98')
        for a, end in spans:
            width = end - a
            cx = (a + end) * 0.5
            b('南蓝色栏板', cx, 0.038, z + 0.127, width, 0.159, 0.502, WATER)
            b('南蓝栏压檐', cx, 0.018, z + 0.389, width + 0.02, 0.195, 0.068, SILL)
            b('南挑边暗缝', cx, -0.097, z - 0.166, width, 0.090, 0.088, BAND)
            for dz in (0.649, 0.846, 1.078):
                b('南外廊横杆', cx, 0.065, z + dz, width, 0.056, 0.059 if dz > 1.0 else 0.032, RAIL)
            nc = math.ceil(width / 1.52)
            for j in range(nc + 1):
                u = a + j * width / nc
                b('南外廊钢脚套', u, 0.054, z + 0.446, 0.089, 0.087, 0.053, '#9fa8a9')
                b('南外廊扶手柱', u, 0.054, z + 0.732, 0.055, 0.064, 0.719, RAIL)

    # 首层南廊列柱与檐梁（z = COURTYARD_Z .. UPPER[0]）。
    g_h = UPPER[0] - COURTYARD_Z - 0.18
    g_mid = COURTYARD_Z + g_h * 0.5 + 0.06
    b('南廊檐梁', w * 0.5, 0.17, UPPER[0] - 0.24, w - 0.6, 0.34, 0.24, '#9aaebd')
    for j in range(1, 28):
        x = w * j / 28.0
        if (x < W_BRIDGE_X1 + 0.3) or (E_BRIDGE_X0 - 0.3 < x < E_BRIDGE_X1 + 0.3):
            continue
        b('首层南廊柱', x, 0.19, g_mid, 0.31, 0.36, g_h, SKY)
        b('首层南柱脚', x, 0.19, COURTYARD_Z + 0.22, 0.36, 0.40, 0.44, PLINTH)


def bridge_stairs(f, x0):
    """36-34 西连廊错层白实心栏板后的双跑楼梯（2 跑 × 9 级/层，含防滑条与双道钢扶手）。"""
    b = f.box
    levels = (COURTYARD_Z,) + UPPER[:-1]
    for k, z in enumerate(levels):
        rise = (UPPER[k] - z) / 18.0
        for run in (0, 1):
            sign = -1.0 if run == 0 else 1.0
            u = x0 + 0.96 + run * 1.28
            start = -4.20 if run == 0 else -7.40
            z0 = z + 9 * run * rise
            for j in range(9):
                y = start + sign * (j + 0.5) * 0.355
                top = z0 + (j + 1) * rise
                z1, z2 = top - rise - 0.145, top - 0.145
                if sign < 0:
                    z1, z2 = z2, z1
                pts = [
                    f.pt(u + dx, y + dy, zz)
                    for zzs in ((z1, z2), (top, top))
                    for dx, dy, zz in (
                        (-0.60, -0.177, zzs[0]), (0.60, -0.177, zzs[0]),
                        (0.60, 0.177, zzs[1]), (-0.60, 0.177, zzs[1]),
                    )
                ]
                f.m.mesh(
                    '连廊楼梯踏板',
                    pts,
                    [(3, 2, 1, 0), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)],
                    '#c1c5bd',
                )
                b('踏步防滑带', u, y - sign * 0.115, top + 0.001, 1.12, 0.030, 0.004, GRAY)
            for j in range(5):
                y = start + sign * (j * 2 + 0.42) * 0.355
                h = z0 + (j * 2 + 1) * rise
                xx = u - 0.56 * sign
                f.tube('楼梯钢立杆', (xx, y, h - 0.015), (xx, y, h + 0.85), 0.014, RAIL, 8)
            for dh in (0.52, 0.95):
                f.tube(
                    '楼梯钢扶手',
                    (u - 0.56 * sign, start, z0 + dh),
                    (u - 0.56 * sign, start + sign * 3.195, z0 + 9 * rise + dh),
                    0.022,
                    RAIL,
                    10,
                )
        b('西连廊错层平台', x0 + 1.56, -8.25, z + 9 * rise - 0.085, 2.86, 1.65, 0.168, SLAB)
        b('西连廊错层护栏', x0 + 1.56, -9.02, z + 9 * rise + 0.45, 2.82, 0.10, 0.90, PALE)


def west_bridge_34(f):
    """36-34 西跨楼连廊（完整对照 qln2007.jpg 与 zoom247_36west.png：白实心栏板、双圆立柱、青灰雨棚与屋顶斜集热板）。"""
    b = f.box
    x0, x1 = W_BRIDGE_X0, W_BRIDGE_X1  # 0.00 .. 4.55 m
    cx = (x0 + x1) * 0.5
    bw = x1 - x0  # 4.55 m
    # 34 栋北墙位于世界 Y = 202.052，36 栋南墙位于 Y = 216.159，净距 14.107 m；
    # 连廊止于 y = -13.94（世界 Y = 202.22，留 0.17 m 净缝避开 34 栋墙体与压顶挑板，零穿模）。
    y0, y1 = -13.94, 0.02
    cy = (y0 + y1) * 0.5
    blen = y1 - y0  # 13.96 m

    # 1. 顺坡基座与首层承托柱墩（沿 34 栋 +0.95 m 降至 36 栋 -1.94 m 的连续坡地可靠接地）。
    b('西连廊基座', cx, cy, COURTYARD_Z * 0.5 - 0.95, bw - 0.04, blen - 0.10, COURTYARD_Z + 1.90, PODIUM)
    b('西连廊东侧墙', x1 - 0.09, cy, (ROOF + COURTYARD_Z) * 0.5, 0.18, blen - 0.06, ROOF - COURTYARD_Z, SKY)
    # 首层红褐砖收口段（与 34/36 栋首层齐平）。
    for ya, yb in ((-13.60, -9.40), (-3.80, -0.20)):
        b('西连廊首层砖墙', x0 + 0.38, (ya + yb) * 0.5, (COURTYARD_Z + UPPER[0] - 0.12) * 0.5,
          0.20, yb - ya, UPPER[0] - COURTYARD_Z - 0.12, BRICK)

    # 2. qln2007.jpg 最醒目的西立面双圆立柱（贴合白实心栏板南缘立于西面，两柱清晰并列贯通至长檐）+ 两端方柱。
    for ry in (-9.28, -10.78):
        f.tube('西连廊圆立柱', (x0 + 0.12, ry, -0.80), (x0 + 0.12, ry, ROOF + 2.16), 0.185, PALE, 16)
    for sy in (-0.20, -3.95, -13.62):
        b('西连廊方柱', x0 + 0.15, sy, (ROOF + 2.16 + COURTYARD_Z) * 0.5, 0.25, 0.25, ROOF + 2.16 - COURTYARD_Z, SKY)

    # 3. 错层双跑楼梯。
    bridge_stairs(f, x0)

    # 4. 二至九层完全齐平的连廊楼板、标志性白色实心栏板、南北开放蓝裙护栏与金属三道横杆。
    for z in UPPER:
        # 东侧通长过道板 + 南北两段平台板。
        b('西连廊东过道板', x0 + 3.72, cy, z - 0.105, 1.66, blen, 0.21, SLAB)
        b('西连廊北平台板', x0 + 1.48, -2.05, z - 0.105, 2.96, 4.14, 0.21, SLAB)
        b('西连廊南平台板', x0 + 1.48, -11.50, z - 0.105, 2.96, 4.86, 0.21, SLAB)
        # 标志性居中白实心栏板（zoom_36_bridge.png 清晰可见，略外挑于西面，与南缘双圆立柱齐整衔接）。
        b('西连廊白实心栏板', x0 - 0.04, -6.50, z + 0.78, 0.22, 4.86, 1.32, PALE)
        b('西连廊白栏压顶', x0 - 0.05, -6.50, z + 1.46, 0.26, 4.94, 0.075, EDGE)
        # 两侧蓝裙墙 + 三道金属横杆。
        for ya, yb in ((-3.95, -0.18), (-13.60, -9.28)):
            ym = (ya + yb) * 0.5
            ys = yb - ya
            b('西连廊蓝裙墙', x0 + 0.08, ym, z + 0.18, 0.14, ys, 0.42, WATER)
            b('西连廊蓝裙压顶', x0 + 0.08, ym, z + 0.41, 0.18, ys + 0.02, 0.055, SILL)
            for dz in (0.68, 0.89, 1.10):
                b('西连廊金属扶手', x0 + 0.06, ym, z + dz, 0.055, ys, 0.048, RAIL)
            n_post = max(2, round(ys / 1.35))
            for jp in range(n_post + 1):
                py = ya + jp * ys / n_post
                b('西连廊立杆', x0 + 0.07, py, z + 0.74, 0.042, 0.048, 0.68, RAIL)
    # 九层屋面顶白实心栏板（zoom_36_bridge.png 屋檐正下方可见额外一道顶层白实板）。
    b('西连廊顶白栏板', x0 - 0.04, -6.50, ROOF + 0.78, 0.22, 4.86, 1.24, PALE)
    b('西连廊顶蓝裙墙', x0 + 0.08, -2.05, ROOF + 0.25, 0.14, 3.70, 0.44, WATER)

    # 5. 西连廊屋顶板、长檐挑梁、架空格栅与航拍 zoom247_36west.png 清晰可见的连廊斜置集热板！
    b('西连廊顶板', cx, cy, ROOF - 0.09, bw + 0.36, blen - 0.10, 0.24, PALE)
    b('西连廊西长檐', x0 + 0.22, cy + 0.12, ROOF + 2.16, 0.78, blen - 0.54, 0.22, EDGE)
    b('西连廊东长檐', x1 - 0.18, cy + 0.12, ROOF + 2.16, 0.60, blen - 0.54, 0.22, EDGE)
    # 架空阴影格栅条。
    for j in range(11):
        gy = y0 + 1.0 + j * 1.18
        b('西连廊屋顶格栅', cx, gy, ROOF + 1.98, bw - 0.30, 0.08, 0.12, PALE)
    # 航拍 zoom247_36west.png 可见西连廊顶高出檐框的大片斜置集热板（3 联，朝南倾置）。
    for bi in range(3):
        by0 = -12.4 + bi * 3.85
        by1 = by0 + 3.55
        lo, hi = ROOF + 1.96, ROOF + 2.52
        b('连廊集热架脚', cx - 1.45, by0 + 0.1, (ROOF + lo) * 0.5, 0.11, 0.11, lo - ROOF, RAIL)
        b('连廊集热架脚', cx + 1.45, by0 + 0.1, (ROOF + lo) * 0.5, 0.11, 0.11, lo - ROOF, RAIL)
        b('连廊集热架脚', cx - 1.45, by1 - 0.1, (ROOF + hi) * 0.5, 0.11, 0.11, hi - ROOF, RAIL)
        b('连廊集热架脚', cx + 1.45, by1 - 0.1, (ROOF + hi) * 0.5, 0.11, 0.11, hi - ROOF, RAIL)
        f.beam('西连廊斜集热板', (cx, by0, lo), (cx, by1, hi), bw - 0.35, 0.10, ('#4f5e6d', '#566575', '#5d6b7a')[bi % 3])
        for u in (-1.85, -0.62, 0.62, 1.85):
            f.beam('连廊集热压条', (cx + u, by0, lo + 0.053), (cx + u, by1, hi + 0.053), 0.038, 0.038, RAIL)

    # 6. 航拍 zoom247_36west.png 底部可见的西连廊入口青灰雨棚（钢柱加锚板与深埋柱墩，可靠埋入 R74.4 地形以下）。
    can_x = x0 - 2.95
    can_y0, can_y1 = -11.0, -3.2
    can_cy = (can_y0 + can_y1) * 0.5
    can_len = can_y1 - can_y0
    can_z_hi = COURTYARD_Z + 3.05
    can_z_lo = COURTYARD_Z + 2.78
    for y_col in (-10.8, -8.3, -5.8, -3.4):
        g = grade(f, can_x, y_col)
        b('西连廊棚柱墩', can_x, y_col, g - 0.22, 0.38, 0.38, 0.78, PLINTH)
        b('西连廊棚柱脚法兰', can_x, y_col, g + 0.18, 0.26, 0.26, 0.032, GRAY)
        b('西连廊棚钢柱', can_x, y_col, (g + can_z_lo) * 0.5, 0.13, 0.13, can_z_lo - g + 0.06, DEEP)
        f.beam('西连廊棚横梁', (x0 + 0.04, y_col, can_z_hi), (can_x - 0.04, y_col, can_z_lo), 0.11, 0.14, GRAY)
        f.beam('西连廊棚斜撑', (can_x, y_col, can_z_lo - 0.65), (can_x + 0.72, y_col, can_z_lo - 0.05), 0.08, 0.08, GRAY)
    b('西连廊棚檐沟', can_x - 0.05, can_cy, can_z_lo - 0.04, 0.14, can_len + 0.20, 0.16, DEEP)
    for i in range(7):
        py = can_y0 + (i + 0.5) * can_len / 7.0
        f.beam('西连廊青灰棚面', (x0 + 0.05, py, can_z_hi + 0.06), (can_x - 0.08, py, can_z_lo + 0.06),
               can_len / 7.0 - 0.04, 0.065, '#466877' if i % 2 else '#3f5f6d')


def east_bridge_34(f):
    """36-34 东跨楼连廊（对应 verify247_36fit.png 橙色框及 zoom247_36east.png 左缘白边平顶连廊，闭合 34-36 庭院）。"""
    b = f.box
    x0, x1 = E_BRIDGE_X0, E_BRIDGE_X1  # 43.30 .. 48.14 m（与 34 栋东山墙齐平）
    cx = (x0 + x1) * 0.5
    bw = x1 - x0  # 4.84 m
    # 34 栋东北角位于世界 Y = 202.218，36 栋南墙在此处 Y = 216.03，净距 13.81 m；止于 y = -13.64（留 0.17 m 净缝）。
    y0, y1 = -13.64, 0.02
    cy = (y0 + y1) * 0.5
    blen = y1 - y0  # 13.66 m

    # 首层架空通道立柱与深埋柱墩（埋入 R74.4 地形以下至少 0.45 m）。
    for x in (x0 + 0.24, x1 - 0.24):
        for y in (y0 + 0.65, y0 + 4.95, y0 + 9.25, y1 - 0.65):
            g = grade(f, x, y)
            b('东连廊首层柱墩', x, y, g - 0.25, 0.54, 0.54, 0.96, PLINTH)
            b('东连廊首层柱', x, y, (g + UPPER[0]) * 0.5, 0.40, 0.40, UPPER[0] - g + 0.10, SKY)

    # 二至九层通透连廊立柱、楼板、东西双侧蓝裙墙与三道金属横杆。
    for x in (x0 + 0.18, x1 - 0.18):
        for y in (y0 + 0.65, y0 + 4.95, y0 + 9.25, y1 - 0.65):
            b('东连廊立柱', x, y, (ROOF + UPPER[0] + 0.6) * 0.5, 0.26, 0.26, ROOF - UPPER[0] + 0.72, SKY)
    for z in UPPER:
        b('东连廊楼板', cx, cy, z - 0.105, bw, blen, 0.21, SLAB)
        for sx in (x0 + 0.08, x1 - 0.08):
            b('东连廊蓝裙墙', sx, cy, z + 0.21, 0.13, blen - 0.30, 0.44, WATER)
            b('东连廊压顶', sx, cy, z + 0.45, 0.17, blen - 0.28, 0.055, SILL)
            for dz in (0.72, 1.075):
                b('东连廊扶手', sx, cy, z + dz, 0.06, blen - 0.28, 0.055, RAIL)
            for j in range(9):
                b('东连廊立杆', sx, y0 + 0.80 + j * 1.50, z + 0.74, 0.045, 0.055, 0.66, RAIL)

    # 航拍 zoom247_36east.png 左缘可见的白色宽女儿墙平屋面（与 36/34 屋面齐平，无突兀机房）。
    b('东连廊顶板', cx, cy, ROOF - 0.09, bw + 0.34, blen - 0.08, 0.24, '#7a7870')
    for sx in (x0 + 0.12, x1 - 0.12):
        b('东连廊女儿墙', sx, cy, ROOF + 0.42, 0.24, blen - 0.12, 0.84, PALE)
        b('东连廊女儿压顶', sx, cy, ROOF + 0.87, 0.32, blen - 0.06, 0.09, EDGE)


def roof_elements(f):
    """36 栋屋面敞口架空棚、密排阴影格栅、两列斜置集热板与航拍实见八只高位保温水罐。"""
    b = f.box
    w, d = f.length, f.depth

    # 压顶挑板与屋顶四向敞口架空长檐（对照 zoom_36_north.png：宽白长檐 + 每两跨一根立柱 + 密排横向遮阳格栅）。
    b('压顶挑板', w * 0.5, d * 0.5, ROOF - 0.105, w + 0.26, d + 0.26, 0.25, SLAB)
    for y in (0.12, d - 0.12):
        b('女儿墙脚', w * 0.5, y, ROOF + 0.335, w + 0.06, 0.23, 0.65, SKY)
        b('长檐', w * 0.5, y, ROOF + 2.16, w + 0.92, 0.84, 0.22, EDGE)
        b('檐口滴水边', w * 0.5, y, ROOF + 2.02, w + 0.62, 0.56, 0.10, GRAY)
    # 北侧架空短柱严格按每两跨（6.07 m）对齐 zoom_36_north.png，南侧同节奏。
    for j in range(18):
        px = LEFT_MARGIN + j * 2 * f.pitch
        if px > w - 1.0:
            break
        b('架空短柱', px, d - 0.14, ROOF + 1.38, 0.19, 0.19, 1.50, PALE)
        b('架空短柱', px, 0.14, ROOF + 1.38, 0.19, 0.19, 1.50, PALE)
    # 屋顶两端架空端梁与端栏。
    for x in (0.14, w - 0.14):
        b('架空端梁', x, d * 0.5, ROOF + 2.155, 0.92, d - 0.88, 0.20, EDGE)
        b('屋顶端栏', x, d * 0.5, ROOF + 0.35, 0.24, d - 0.38, 0.655, SKY)
        for y in (0.16, d * 0.5, d - 0.16):
            b('端部短柱', x, y, ROOF + 1.36, 0.20, 0.20, 1.52, PALE)
    # 北檐内侧密排水平遮阳格栅条（zoom_36_north.png 清晰可见阳光穿透的细密横栅）。
    for s_y in (d - 0.72, d - 1.18, d - 1.64):
        b('屋顶架空格栅', w * 0.5, s_y, ROOF + 1.96, w - 0.80, 0.08, 0.12, PALE)

    # 1. 北半幅通长斜置太阳能集热板（航拍 verify247_36fit.png 实见 24 联通长布置）。
    n_north = 24
    y0_n, y1_n = d - 4.35, d - 0.75
    for y, z in ((y0_n + 0.10, ROOF + 1.64), (y1_n - 0.10, ROOF + 2.18)):
        b('集热架通梁', w * 0.5, y, z, w - 1.60, 0.115, 0.15, GRAY)
        for k in range(n_north + 1):
            x = 1.00 + k * (w - 2.00) / n_north
            b('集热架脚', x, y, (z + ROOF) * 0.5, 0.115, 0.12, z - ROOF, RAIL)
    pitch_n = (w - 1.80) / n_north
    for i in range(n_north):
        x = 0.90 + pitch_n * (i + 0.5)
        lo, hi = ROOF + 1.74, ROOF + 2.28
        f.beam('屋顶斜集热板', (x, y0_n, lo), (x, y1_n, hi), pitch_n - 0.14,
               0.10, ('#4f5e6d', '#566575', '#5d6b7a')[i % 3])
        for u in (-0.48, -0.16, 0.16, 0.48):
            xx = x + pitch_n * u
            f.beam('集热板压条', (xx, y0_n, lo + 0.053), (xx, y1_n, hi + 0.053), 0.040, 0.040, RAIL)

    # 2. 南半幅无水罐区段的第二列斜置集热板（西端 0.9..13.0、中段 48.5..65.5、东端 100.5..106.2）。
    y0_s, y1_s = 0.72, 4.12
    for seg_a, seg_b, n_seg in ((0.90, 13.00, 3), (48.50, 65.50, 4), (100.50, 106.20, 2)):
        for y, z in ((y0_s + 0.10, ROOF + 1.64), (y1_s - 0.10, ROOF + 2.18)):
            b('集热架通梁', (seg_a + seg_b) * 0.5, y, z, seg_b - seg_a - 0.20, 0.115, 0.15, GRAY)
            for k in range(n_seg + 1):
                x = seg_a + 0.15 + k * (seg_b - seg_a - 0.30) / n_seg
                b('集热架脚', x, y, (z + ROOF) * 0.5, 0.115, 0.12, z - ROOF, RAIL)
        ps = (seg_b - seg_a) / n_seg
        for i in range(n_seg):
            x = seg_a + ps * (i + 0.5)
            lo, hi = ROOF + 1.74, ROOF + 2.28
            f.beam('屋顶斜集热板', (x, y0_s, lo), (x, y1_s, hi), ps - 0.14,
                   0.10, ('#4f5e6d', '#566575', '#5d6b7a')[(i + 1) % 3])
            for u in (-0.48, -0.16, 0.16, 0.48):
                xx = x + ps * u
                f.beam('集热板压条', (xx, y0_s, lo + 0.053), (xx, y1_s, hi + 0.053), 0.040, 0.040, RAIL)

    # 3. 屋面南半幅 8 只高位圆柱形保温水罐（verify247_36fit.png 实见西四东四，突出屋檐）。
    tank_y = 2.38
    b('屋面水管', w * 0.5, tank_y + 1.35, ROOF + 0.42, w - 2.0, 0.145, 0.14, GRAY)
    for tx in TANK_XS:
        b('罐座', tx, tank_y, ROOF + 0.30, 1.88, 1.94, 0.60, GRAY)
        f.tube('银色罐身', (tx, tank_y, ROOF + 0.58), (tx, tank_y, ROOF + 3.65), 0.96, '#dadcd8', 16)
        for dz in (0.82, 2.04, 3.52):
            f.tube('罐体箍带', (tx, tank_y, ROOF + dz), (tx, tank_y, ROOF + dz + 0.09), 0.98, RAIL, 16)
        for s in (-1, 1):
            b('罐顶护框', tx + s * 0.62, tank_y, ROOF + 3.77, 0.055, 1.24, 0.26, RAIL)
            b('罐顶护框', tx, tank_y + s * 0.62, ROOF + 3.77, 1.24, 0.055, 0.26, RAIL)


def courtyard_ground(f):
    """北向主干道侧、西山墙与西连廊棚下及南庭院墙脚顺坡散水（严格贴合 R74.4 地形，不外扩无依据道路）。"""
    w, d = f.length, f.depth

    def skirt(x, y):
        return grade(f, x, y) + 0.042

    def rim(x, y):
        return skirt(x, y) + 0.016

    def soil(x, y):
        return grade(f, x, y) + 0.018

    # 1. 北向沿街墙脚顺坡窄散水（宽 1.15 m，完全位于红线内，不触及 Y=235 校道）。
    slab_grid(f, '北墙散水', (0.0, d), (w, d), (w, d + 1.15), (0.0, d + 1.15), 72, 2, skirt, SLATE, seed=3)
    band(f, '北墙散水牙', (0.0, d + 1.21), (w, d + 1.21), 0.11, rim, 0.85, '#959187')
    band(f, '北墙土缘', (0.0, d + 1.33), (w, d + 1.33), 0.12, soil, 0.70, '#6c5c4a')

    # 2. 西山墙脚与西连廊青灰雨棚下顺坡硬地。
    slab_grid(f, '西墙散水', (-1.15, 0.0), (0.0, 0.0), (0.0, d + 1.15), (-1.15, d + 1.15), 2, 12, skirt, SLATE, seed=7)
    band(f, '西墙散水牙', (-1.21, 0.0), (-1.21, d + 1.21), 0.11, rim, 0.76, '#959187')
    band(f, '西墙土缘', (-1.33, 0.0), (-1.33, d + 1.33), 0.12, soil, 0.62, '#6c5c4a')
    slab_grid(f, '西连廊棚下硬地', (-3.25, -11.4), (0.0, -11.4), (0.0, -2.8), (-3.25, -2.8), 5, 11, skirt, SLATE, seed=11)
    band(f, '西连廊棚护坡牙', (-3.31, -11.4), (-3.31, -2.8), 0.11, rim, 0.76, '#959187')
    band(f, '西连廊棚土缘', (-3.43, -11.4), (-3.43, -2.8), 0.12, soil, 0.62, '#6c5c4a')

    # 3. 南庭院侧墙脚顺坡散水（34-36 庭院段与东段，东端收于 w-0.30 避开东陡坡外突角）。
    for a, end, sd in ((W_BRIDGE_X1, E_BRIDGE_X0, 15), (E_BRIDGE_X1, w - 0.30, 19)):
        nu = max(6, round((end - a) / 1.10))
        slab_grid(f, '南廊散水', (a, -1.10), (end, -1.10), (end, 0.0), (a, 0.0), nu, 2, skirt, SLATE, seed=sd)
        band(f, '南廊散水牙', (a, -1.16), (end, -1.16), 0.11, rim, 0.80, '#959187')
        band(f, '南廊土缘', (a, -1.28), (end, -1.28), 0.12, soil, 0.65, '#6c5c4a')


def dorm36(m):
    m.site(
        'qilin-south-36',
        '启林南 36 栋 · 北向阳台、南外廊与 36-34 双跨楼连廊',
        (929.95, 221.15),
        pad='1159609640',
    )
    f = Local(m, B36)
    main_structure(f)
    north_facade(f)
    south_corridor(f)
    west_bridge_34(f)
    east_bridge_34(f)
    roof_elements(f)
    courtyard_ground(f)


def build(m):
    dorm36(m)

# SPDX-License-Identifier: MIT
"""启林南 35 栋（1159609635）与 36-35 东西双跨楼连廊。见 dorm35.md。"""

import json
import math
from pathlib import Path

GRADES = json.loads(Path(__file__).with_name('grades35.json').read_text(encoding='utf-8'))

# 米。五山局部坐标，依次为西南、东南、西北角（OSM way 1159609635）。
# 与 34 栋（48.15 m × 11.35 m）为同型双翼（48.14 m × 11.34 m），东山墙与 36 栋东山墙（X=983.53）齐平。
B35 = ((935.434, 191.398), (983.572, 191.553), (935.393, 202.739))
PAD35 = -0.842062
PAD34 = 1.0165150821854283
# 35 栋场坪较 34 栋低 1.8586 m；航拍 qln247.jpg 证实 34、35、36 三栋上部楼层与屋面完全齐平，
# 故以 1.8586 m 坡地台基层吸收高差，其上 1F（3.42 m）与 2F–9F（8 × 3.04 m）与 34/36 栋 0.000 m 对齐。
Z_SHIFT = PAD34 - PAD35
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
SLATE = ('#a9a9a1', '#b6b2a9', '#b4b0a6', '#aca89f', '#b3aca0', '#b1ada6')

# 南立面 13 跨阳台（与 34 栋同节距 3.125 m，对照 qln247.jpg 逐跨核验）。
BAYS = 13
PITCH = 3.125

# 北外廊（面向 35-36 庭院）实做开洞参数：10 跨 × 8 层 = 80 间。
NORTH_OPEN_START = 5.05
NORTH_OPEN_STEP = 3.75
NORTH_OPEN_COUNT = 10

# 屋面北半幅 4 只圆柱形保温水罐（航拍 qln247.jpg 实见，与 36 栋东半幅四罐隔中庭相对）。
TANK_XS = (10.5, 20.0, 29.5, 39.0)

# 35-36 东西双连廊局部 x 范围（西连廊与 35 栋西山墙齐平，东连廊与 35/36 栋东山墙齐平）。
W_BRIDGE_X0, W_BRIDGE_X1 = 0.00, 4.55
E_BRIDGE_W = 4.55


class Local:
    """35 栋立面局部坐标：x 沿南墙向东，y 向北（入楼并朝向 35-36 中庭），z 高于 35 栋地坪。"""

    def __init__(self, m, corners=B35):
        self.m = m
        sw, se, nw = corners
        self.x, self.y = sw
        self.length = math.dist(sw, se)
        self.depth = math.dist(sw, nw)
        self.yaw = math.atan2(se[1] - sw[1], se[0] - sw[0])
        self.c, self.s = math.cos(self.yaw), math.sin(self.yaw)
        self.left = (self.length - BAYS * PITCH) * 0.5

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
    """按 R74.4 原始 2 米地形三角网格插值相对 35 栋地坪的高差（米）。"""
    u, v, _ = f.pt(x, y, 0.0)
    data = GRADES['35']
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
    """双轨推拉窗或固定高窗。flip_y=False 朝南（-y），flip_y=True 朝北（+y）。"""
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
        gap = (0.0, 0.36, 0.0, 0.21, 0.08, 0.27, 0.02, 0.0, 0.54, 0.72, 0.0, 0.13, 0.61)[seed % 13]
        u = x0 + rim + tw * 0.5 + min(gap * tw, tw - 0.071) if i == 0 else x1 - rim - tw * 0.5
        v = y - ny * 0.022 if i == 0 else y + ny * 0.023
        for sign in (-1, 1):
            b('推扇铝侧框', u + sign * (tw * 0.5 - 0.013), v, cz, 0.026, 0.032, th, '#a9b4b6')
            b('推扇铝横框', u, v, cz + sign * (th * 0.5 - 0.012), tw - 0.052, 0.031, 0.024, '#adb8b9')
        b(k, u, v - ny * 0.002, cz, tw - 0.052, 0.006, th - 0.048, '#bfcfd0')
        b('推窗执手', u + (0.5 - i) * (tw - 0.023), v + ny * 0.023, cz - 0.07, 0.017, 0.013, 0.104, '#515e60')


def main_structure(f):
    """35 栋深埋坡地台基、与 34/36 栋齐平的首层砖体、核心墙及东西山墙（含西北/东北凹槽）。"""
    b = f.box
    w, d = f.length, f.depth
    left = f.left

    # 1. 深埋勒脚与坡地台基（埋至局部 -2.20 m / 世界 -3.04 m，可靠覆罩东端跌坡）。
    b('深灰勒脚', w * 0.5, d * 0.5, -1.05, w + 0.08, d + 0.08, 2.30, PLINTH)
    b('坡地台基体', w * 0.5, d * 0.5, COURTYARD_Z * 0.5 - 0.05, w - 0.02, d - 0.04, COURTYARD_Z + 0.10, PODIUM)
    b('台基压顶线', w * 0.5, d * 0.5, COURTYARD_Z - 0.03, w + 0.18, d + 0.18, 0.14, SLAB)
    # 沿南北两侧台基扶壁柱（与 36 栋坡地台基制式统一，估算构造）。
    for i in range(BAYS + 1):
        px = left + i * PITCH
        b('台基扶壁柱', px, 0.04, COURTYARD_Z * 0.5 - 0.10, 0.36, 0.22, COURTYARD_Z, PLINTH)
        b('台基扶壁柱', px, d - 0.04, COURTYARD_Z * 0.5 - 0.10, 0.36, 0.22, COURTYARD_Z, PLINTH)

    # 2. 首层承重核心（z = COURTYARD_Z .. UPPER[0]；南侧退进 1.65 m，北侧退进 2.04 m 留廊道；
    # 首层受 33 栋屋顶遮挡，按同区制式做洁净红褐砖饰面与列柱，不凭空臆造商铺招牌与门牌）。
    g_h = UPPER[0] - COURTYARD_Z - 0.16
    g_mid = COURTYARD_Z + g_h * 0.5 + 0.06
    b('首层承重体', w * 0.5, (1.65 + (d - 2.04)) * 0.5, g_mid, w - 0.004, (d - 2.04) - 1.65, g_h, BRICK)

    # 3. 二至九层中央实体核心墙（隔开南侧 13 跨阳台首段 y=1.73..5.074 与北外廊首段 y=6.20..9.30）。
    core_y0, core_y1 = 5.074, 6.20
    upper_h = ROOF - UPPER[0] + 0.18
    upper_mid = (ROOF + UPPER[0] - 0.18) * 0.5
    b('浅蓝灰墙身', w * 0.5, (core_y0 + core_y1) * 0.5, upper_mid, w, core_y1 - core_y0, upper_h, WALL)

    # 南侧 13 跨 & 北侧 10 跨室内靠窗/靠廊首段浅灰泥收口与踢脚。
    south_span = BAYS * PITCH + 0.08
    north_span = NORTH_OPEN_COUNT * NORTH_OPEN_STEP + 0.08
    north_cx = NORTH_OPEN_START + NORTH_OPEN_COUNT * NORTH_OPEN_STEP * 0.5
    for z in UPPER:
        b('室内浅灰泥收口', w * 0.5, core_y0 - 0.012, z + 1.423, south_span, 0.024, 2.862, '#c3c1b5')
        b('内墙深色踢脚', w * 0.5, core_y0 - 0.029, z + 0.059, south_span - 0.002, 0.012, 0.119, '#71675c')
        b('北段室内浅灰泥收口', north_cx, core_y1 + 0.012, z + 1.423, north_span, 0.024, 2.862, '#c3c1b5')
        b('北段内墙踢脚', north_cx, core_y1 + 0.029, z + 0.059, north_span - 0.002, 0.012, 0.119, '#71675c')

    # 4. 东西山墙全高封闭段（中段实墙 y=1.64..d-2.06，避开西南/东南角阴槽与西北/东北角回廊叠槽）。
    gable_y0, gable_y1 = 1.64, d - 2.06
    gable_cy = (gable_y0 + gable_y1) * 0.5
    gable_d = gable_y1 - gable_y0
    full_h = ROOF - COURTYARD_Z + 0.10
    full_mid = (ROOF + COURTYARD_Z) * 0.5 - 0.04
    for u in (0.148, w - 0.148):
        b('侧向山墙', u, gable_cy, full_mid, 0.296, gable_d, full_h, WALL)
    # 整面连续山墙外饰层（直抵台基压顶线，消除拼缝）与逐层水平分缝槽。
    for gx in (-0.016, w + 0.016):
        b('东西山墙整面饰层', gx, gable_cy, full_mid, 0.022, gable_d - 0.02, full_h - 0.04, WALL)
        for z in UPPER:
            b('山墙水平分缝槽', gx + (-0.010 if gx < 0 else 0.010), gable_cy, z - 0.06, 0.012, gable_d - 0.04, 0.045, GRAY)
    # 端部接墙（连接南阳台外缘至核心墙，与 34 栋同构造）。
    for sign in (-1, 1):
        b('端部接墙', w * 0.5 + sign * (w - left) * 0.5, 3.368, upper_mid,
          left - 0.212, 3.429, upper_h, SKY)

    # 5. 西北角与东北角 8 层叠落凹槽（对照 cmp_35_west_bridge_4x.png：西山墙北缘可见 8 层外挑白挑板 + 矮栏与金属栏杆叠槽）。
    nw_y0, nw_y1 = d - 2.06, d - 0.10
    nw_cy = (nw_y0 + nw_y1) * 0.5
    nw_d = nw_y1 - nw_y0
    for x_end, sgn in ((0.0, 1.0), (w, -1.0)):
        b('北角阴槽背墙', x_end + sgn * 0.88, nw_cy, full_mid, 0.18, nw_d, full_h, SHADOW)
        b('北角外端墙肢', x_end + sgn * 0.20, d - 0.12, full_mid, 0.40, 0.24, full_h, WALL)
        for z in UPPER:
            b('北角凹槽挑板', x_end + sgn * 0.38, nw_cy, z - 0.09, 1.04, nw_d + 0.04, 0.18, EDGE)
            b('北角凹槽护栏', x_end - sgn * 0.04, nw_cy, z + 0.24, 0.12, nw_d - 0.10, 0.48, PALE)
            b('北角护栏压顶', x_end - sgn * 0.05, nw_cy, z + 0.50, 0.16, nw_d - 0.06, 0.055, EDGE)
            for dz in (0.76, 1.02):
                b('北角栏杆横杆', x_end - sgn * 0.04, nw_cy, z + dz, 0.045, nw_d - 0.12, 0.042, RAIL)


def opening35_south(f, x, z, i, k):
    """35 栋南立面单跨阳台门窗、晾杆、防潮灯、地砖与雨水口（与 34 栋完全同构）。"""
    b = f.box
    left = x - 0.981
    for u in (left - 0.027, x - 0.022):
        b('阳台门铝框', u, 1.719, z + 1.113, 0.061, 0.187, 2.226, '#d6dcd7')
    b('铝门套横框', x - 0.502, 1.721, z + 2.226, 1.014, 0.188, 0.052, '#c4d0d0')
    b('阳台门下石坎', x - 0.504, 1.723, z + 0.009, 0.934, 0.221, 0.012, GRAY)
    glazed(f, left - 0.057, x + 0.008, 1.722, z + 2.252, z + 2.561, 0, '高侧玻璃', False, False)

    b('阳台下窗墙', x + 0.483, 1.73, z + 0.412, 0.942, 0.188, 0.824, '#d7dad1')
    b('阳台窗台压石', x + 0.476, 1.617, z + 0.851, 0.992, 0.437, 0.054, PALE)
    b('阳台中窗铝梃', x + 0.469, 1.727, z + 2.204, 0.942, 0.116, 0.026, RAIL)
    seed = 59 * k + 43 * i + 17 * i * k + 11 * i
    glazed(f, x + 0.012, x + 0.954, 1.724, z + 0.878, z + 2.191, seed, '推拉玻璃', True, False)
    glazed(f, x + 0.012, x + 0.954, 1.724, z + 2.217, z + 2.561, 0, '高侧玻璃', False, False)

    b('阳台门头墙', x - 0.039, 1.73, z + 2.711, 1.994, 0.191, 0.30, '#c8d0cd')
    for s in (-1, 1):
        u = x + (-1.297 if s < 0 else 1.258)
        b('背墙侧肢', u, 1.73, z + 1.427, 0.517 if s < 0 else 0.606, 0.188, 2.854, SKY)

    # 阳台通长铝晾杆与防潮灯。
    for s in (-1, 1):
        u = x + s * 0.863
        b('晾杆托片', u, 0.646, z + 2.823, 0.122, 0.079, 0.032, '#939ea1')
        f.tube('晾杆吊管', (u, 0.646, z + 2.345), (u, 0.646, z + 2.83), 0.011, '#a0aaaa', 10)
        f.tube('晾杆钢套', (u, 0.646, z + 2.321), (u, 0.646, z + 2.373), 0.019, '#647377', 10)
    f.tube('铝合金晾杆', (x - 0.973, 0.646, z + 2.347), (x + 0.973, 0.646, z + 2.347), 0.017, '#a5b2b2', 12)
    b('阳台照明底座', x, 1.246, z + 2.802, 0.248, 0.136, 0.048, '#acb7b7')
    b('防潮灯罩', x, 1.245, z + 2.767, 0.192, 0.098, 0.029, '#e4e5d8')

    b('阳台防滑面', x, 0.877, z + 0.004, 2.111, 1.474, 0.008, '#a1a29b')
    for q in (-2, -1, 0, 1, 2):
        b('阳台地缝', x + q * 0.347, 0.887, z + 0.008, 0.004, 1.465, 0.0012, '#74746f')
    for q in range(4):
        b('阳台砖横缝', x, 0.326 + q * 0.346, z + 0.0082, 2.095, 0.004, 0.0009, '#737574')
    sign = 1 if i % 2 == 0 else -1
    b('雨水口钢板', x + 0.783 * sign, 0.251, z + 0.009, 0.119, 0.122, 0.004, RAIL)
    for q in range(5):
        b('雨水口细槽', x + 0.783 * sign + 0.017 * (q - 2), 0.251, z + 0.011, 0.007, 0.084, 0.0019, DEEP)


def south_facade(f):
    """35 栋南立面 8 排 × 13 跨凹阳台、6 实墙 / 6 折边铝百叶井、两端深竖槽与首层褐砖列柱。"""
    b = f.box
    w = f.length
    n = BAYS
    pitch = PITCH
    left = f.left
    upper_h = ROOF - UPPER[0] + 0.18
    upper_mid = (ROOF + UPPER[0] - 0.18) * 0.5
    full_h = ROOF - COURTYARD_Z - 0.06
    full_mid = (ROOF + COURTYARD_Z - 0.06) * 0.5

    # 1. 13 跨室内分户隔墙。
    for i in range(n + 1):
        b('窗内分户墙', left + pitch * i, 3.437, upper_mid, 0.124, 3.253, upper_h, '#c5c9bc')

    # 2. 西南、东南两端山墙翻边、深竖阴槽（8 层角部小阳台）与宽蓝灰边框墙肢（对照 cmp_35_facade_4x.png）。
    for x in (0.0, w):
        sign = 1.0 if x == 0.0 else -1.0
        b('山墙翻边', x + sign * 0.243, 0.795, full_mid, 0.492, 1.641, full_h, WALL)
        b('山墙阴槽', x + sign * 1.07, 1.60, full_mid + 0.04, 1.24, 0.11, full_h - 0.20, SHADOW)
        b('端部宽墙肢', x + sign * (left + 2.11) * 0.5, 0.796, full_mid,
          left - 1.204, 1.735, full_h, FRAME_BLUE)
        for z in UPPER:
            b('端部凹窗台', x + sign * 1.064, 0.75, z + 0.26, 1.164, 1.82, 0.20, BAND)
            b('端部格挡', x + sign * 1.064, 0.11, z + 0.73, 1.162, 0.132, 0.76, '#778693')
            b('端部小外机托板', x + sign * 1.064, -0.22, z + 0.22, 0.88, 0.52, 0.060, '#9aa3a3')
            b('端部外机托板沿', x + sign * 1.064, -0.48, z + 0.23, 0.88, 0.020, 0.048, RAIL)

    # 3. 12 道内部竖向分隔：6 道浅灰实体分墙（奇数）与 6 道 20 片/层折边斜铝百叶通风井（偶数）。
    for i in range(1, n):
        x = left + pitch * i
        if i % 2:
            b('阳台实体分墙', x, 0.787, upper_mid, 1.073, 1.769, upper_h, SKY)
        else:
            b('竖向通风井', x, 0.99, upper_mid, 0.947, 1.364, upper_h, GRAY)
            for u in (x - 0.46, x + 0.46):
                b('百叶边框', u, 0.11, upper_mid, 0.068, 0.46, upper_h, SILL)
            for z in UPPER:
                for j in range(20):
                    zz = z + 0.069 + j * 0.151
                    f.beam('灰铝百叶', (x, -0.07, zz - 0.032), (x, 0.141, zz + 0.037),
                           0.887, 0.026, '#a1afb0')
                    b('百叶铝折边', x, -0.071, zz - 0.032, 0.891, 0.017, 0.023, '#b4c1c0')
                b('百叶中肋', x, 0.183, z + 1.429, 0.023, 0.23, 2.994, '#75838a')
                b('百叶格横框', x, 0.033, z - 0.019, 0.853, 0.143, 0.039, RAIL)

    # 4. 二至九层通长阳台板、矮墙、金属护栏、外机挑板、排水立管与单跨背墙开洞。
    for k, z in enumerate(UPPER):
        b('阳台后室内楼板', w * 0.5, 3.361, z - 0.0975, pitch * n + 0.088, 3.459, 0.191, '#cacbc1')
        b('阳台板', w * 0.5, 0.790, z - 0.097, pitch * n + 0.38, 1.75, 0.194, SLAB)
        b('层间挑边', w * 0.5, -0.089, z - 0.074, pitch * n + 0.34, 0.092, 0.132, EDGE)
        for i in range(n):
            x = left + pitch * (i + 0.5)
            side = 1 if i % 2 == 0 else -1
            opening35_south(f, x, z, i, k)
            b('阳台矮墙', x, 0.055, z + 0.273, 2.263, 0.17, 0.546, SKY)
            b('栏板压石', x, 0.043, z + 0.558, 2.267, 0.207, 0.063, EDGE)
            b('阳台扶手', x, 0.042, z + 1.092, 2.267, 0.064, 0.069, RAIL)
            b('阳台横档', x, 0.042, z + 0.819, 2.252, 0.037, 0.034, RAIL)
            for u in (-0.815, -0.405, 0.0, 0.405, 0.815):
                b('阳台栏杆', x + u, 0.046, z + 0.825, 0.032, 0.041, 0.526, RAIL)
            xc = x + 0.537 * side
            b('外机承托挑板', xc, -0.283, z + 0.196, 0.937, 0.537, 0.063, '#9aa3a3')
            b('外机托板外沿', xc, -0.552, z + 0.205, 0.938, 0.021, 0.052, RAIL)
            for q in (-1, 1):
                b('空调支架垫片', xc + 0.325 * q, -0.051, z + 0.164, 0.089, 0.077, 0.312, '#929c9d')
            if i % 2 == 0 and i < 12:
                u = x + 1.158
                f.tube('外墙排水管', (u, -0.181, z - 0.19), (u, -0.181, z + 2.85), 0.053, '#aeb3ab', 14)
                for a in (0.097, 1.967):
                    f.tube('排水管箍', (u, -0.181, z + a), (u, -0.181, z + a + 0.051), 0.0615, RAIL, 16)
                    b('排水管卡', u, -0.117, z + a + 0.026, 0.033, 0.118, 0.038, GRAY)
            for j in (-1, 1):
                b('扶手立脚', x + j * 0.813, 0.036, z + 0.593, 0.068, 0.069, 0.018, GRAY)

    # 5. 首层南侧褐砖列柱与退进墙面（因 247 航拍南侧首层被 33 栋屋顶遮挡，不做无依据的商铺门头与招牌）。
    g_h = UPPER[0] - COURTYARD_Z - 0.16
    g_mid = COURTYARD_Z + g_h * 0.5 + 0.06
    b('首层南檐梁', w * 0.5, 0.18, UPPER[0] - 0.24, w - 0.4, 0.34, 0.24, '#9aaebd')
    for i in range(n + 1):
        x = left + i * pitch
        b('底层砖面柱', x, 0.805, g_mid, 0.377, 1.654, g_h, BRICK)
        b('底层柱座', x, 0.788, COURTYARD_Z + 0.22, 0.424, 1.766, 0.427, PLINTH)
        b('柱身压顶', x, 0.799, UPPER[0] - 0.34, 0.423, 1.692, 0.086, '#8f5e53')


def opening35_north(f, door_x, z, seed):
    """35 栋北外廊单间入户门套、高侧窗、推拉窗与线盒（朝北 +y，面向 35-36 中庭）。"""
    b = f.box
    wy = f.depth - 2.04  # 9.301 m
    for s in (-1, 1):
        b('宿舍门套', door_x + s * 0.505, wy, z + 1.084, 0.071, 0.216, 2.168, '#9babb2')
        b('门套止口', door_x + s * 0.475, wy + 0.034, z + 1.064, 0.022, 0.038, 2.123, '#748182')
    b('门套铝横框', door_x, wy, z + 2.156, 1.086, 0.217, 0.053, RAIL)
    b('门下石坎', door_x, wy, z + 0.009, 0.936, 0.238, 0.014, GRAY)
    glazed(f, door_x - 0.541, door_x + 0.541, wy + 0.014, z + 2.182, z + 2.534, seed, '高侧玻璃', False, True)
    for k in (-1, 0, 1):
        b('高窗护条', door_x + k * 0.239, wy + 0.075, z + 2.353, 0.017, 0.018, 0.299, GRAY)
    wx = door_x + 1.207
    glazed(f, wx - 0.579, wx + 0.579, wy + 0.005, z + 1.444, z + 2.534, seed, '推拉玻璃', True, True)
    b('外廊窗台压石', wx, wy + 0.060, z + 1.417, 1.239, 0.309, 0.054, PALE)
    b('外廊窗下滴水边', wx, wy + 0.204, z + 1.388, 1.189, 0.015, 0.013, GRAY)
    b('门廊铝槽', door_x - 0.688, wy + 0.153, z + 2.334, 0.045, 0.101, 1.024, RAIL)
    b('门侧线盒', door_x - 0.688, wy + 0.170, z + 1.714, 0.202, 0.108, 0.231, '#d3d9d6')
    for i in range(3):
        b('线盒进风槽', door_x - 0.688, wy + 0.242, z + 1.69 + i * 0.029, 0.099, 0.009, 0.009, '#4e5659')


def north_corridor(f):
    """35 栋北向 8 层通长外廊（面向 35-36 中庭，10 跨实做门窗与近廊进深，两端连通东西跨楼连廊）。"""
    b = f.box
    w, d = f.length, f.depth
    wy = d - 2.04  # 9.301 m
    e_bridge_x0 = w - E_BRIDGE_W
    upper_h = ROOF - UPPER[0] + 0.18
    upper_mid = (ROOF + UPPER[0] - 0.18) * 0.5

    # 东西两端在连廊接口后方的实体封墙。
    b('北廊西段实墙', (0.97 + NORTH_OPEN_START) * 0.5, (6.20 + wy) * 0.5, upper_mid,
      NORTH_OPEN_START - 0.97, wy - 6.20, upper_h, WALL)
    open_end = NORTH_OPEN_START + NORTH_OPEN_COUNT * NORTH_OPEN_STEP
    b('北廊东段实墙', (open_end + w - 0.97) * 0.5, (6.20 + wy) * 0.5, upper_mid,
      (w - 0.97) - open_end, wy - 6.20, upper_h, WALL)

    # 中段 10 跨（x = 5.05..42.55）实做外廊门窗、近廊室内楼板与分户墙。
    span_w = NORTH_OPEN_COUNT * NORTH_OPEN_STEP
    span_cx = NORTH_OPEN_START + span_w * 0.5
    for k, z in enumerate(UPPER):
        b('北段室内楼板', span_cx, (6.20 + wy) * 0.5, z - 0.094, span_w + 0.06, wy - 6.20, 0.188, '#c7c7bd')
        for j in range(NORTH_OPEN_COUNT + 1):
            ux = NORTH_OPEN_START + j * NORTH_OPEN_STEP
            b('北段分隔墙', ux, (6.20 + wy) * 0.5, z + 1.428, 0.137, wy - 6.24, 2.871, '#c5cac4')
            b('北段墙脚', ux + 0.072, (6.20 + wy) * 0.5, z + 0.061, 0.021, wy - 6.26, 0.12, PLINTH)
        x0 = NORTH_OPEN_START
        for j in range(NORTH_OPEN_COUNT):
            door_x = NORTH_OPEN_START + 1.28 + j * NORTH_OPEN_STEP
            left_o = door_x - 0.541
            right_o = door_x + 1.786
            for start, end, z0, z1 in (
                (x0, left_o, 0.0, 2.856),
                (door_x + 0.541, door_x + 0.628, 0.0, 2.856),
                (door_x + 0.628, right_o, 0.0, 1.39),
                (left_o, door_x + 0.541, 2.534, 2.856),
                (door_x + 0.628, right_o, 2.534, 2.856),
            ):
                b('北段外廊墙', (start + end) * 0.5, wy, z + (z0 + z1) * 0.5, end - start, 0.204, z1 - z0, SKY)
                if z0 == 0.0:
                    b('北外廊踢脚', (start + end) * 0.5, wy + 0.116, z + 0.068, end - start - 0.004, 0.029, 0.133, PLINTH)
            x0 = right_o
            opening35_north(f, door_x, z, (j * 43 + k * 59) % 17)
        if open_end > x0:
            b('北段外廊墙', (open_end + x0) * 0.5, wy, z + 1.426, open_end - x0, 0.204, 2.852, SKY)
        # 北外廊地砖分缝与廊顶照明灯具。
        for i in range(6):
            lx = NORTH_OPEN_START + 2.4 + i * 6.4
            b('廊灯灯座', lx, d - 1.02, z + 2.806, 0.72, 0.153, 0.051, '#909b9c')
            b('廊灯罩', lx, d - 1.02, z + 2.774, 0.66, 0.106, 0.024, '#e9ebe5')
        for u in (d - 0.72, d - 1.32):
            b('北廊分缝', span_cx, u, z + 0.001, span_w, 0.004, 0.0025, '#8e948f')

    # 通长北外廊板与蓝灰矮栏 + 金属三道横杆（在西连廊 0..4.55、东连廊 w-4.55..w 留净通口）。
    cor_w = e_bridge_x0 - W_BRIDGE_X1
    cor_cx = (W_BRIDGE_X1 + e_bridge_x0) * 0.5
    for z in UPPER:
        b('北通长外廊板', w * 0.5, d - 1.04, z - 0.106, w - 0.90, 2.12, 0.211, '#969b98')
        b('北蓝色栏板', cor_cx, d - 0.038, z + 0.127, cor_w, 0.159, 0.502, WATER)
        b('北蓝栏压檐', cor_cx, d - 0.018, z + 0.389, cor_w + 0.02, 0.195, 0.068, SILL)
        b('北挑边暗缝', cor_cx, d + 0.097, z - 0.166, cor_w, 0.090, 0.088, BAND)
        for dz in (0.649, 0.846, 1.078):
            b('北外廊横杆', cor_cx, d - 0.065, z + dz, cor_w, 0.056, 0.059 if dz > 1.0 else 0.032, RAIL)
        nc = math.ceil(cor_w / 1.52)
        for j in range(nc + 1):
            u = W_BRIDGE_X1 + j * cor_w / nc
            b('北外廊钢脚套', u, d - 0.054, z + 0.446, 0.089, 0.087, 0.053, '#9fa8a9')
            b('北外廊扶手柱', u, d - 0.054, z + 0.732, 0.055, 0.064, 0.719, RAIL)

    # 首层北廊列柱与檐梁（避开东西连廊端头）。
    g_h = UPPER[0] - COURTYARD_Z - 0.18
    g_mid = COURTYARD_Z + g_h * 0.5 + 0.06
    b('北廊檐梁', cor_cx, d - 0.17, UPPER[0] - 0.24, cor_w + 0.4, 0.34, 0.24, '#9aaebd')
    for j in range(1, 13):
        x = W_BRIDGE_X1 + cor_w * j / 13.0
        b('首层北廊柱', x, d - 0.19, g_mid, 0.31, 0.36, g_h, SKY)
        b('首层北柱脚', x, d - 0.19, COURTYARD_Z + 0.22, 0.36, 0.40, 0.44, PLINTH)


def west_bridge_36(f):
    """35-36 西跨楼连廊（对照 cmp_35_west_bridge_4x.png：南半幅整面蓝灰实体井筒墙 + 北半幅 8 层蓝裙开敞连廊 + 白色长檐平屋面）。"""
    b = f.box
    d = f.depth
    x0, x1 = W_BRIDGE_X0, W_BRIDGE_X1  # 0.00 .. 4.55 m
    cx = (x0 + x1) * 0.5
    bw = x1 - x0  # 4.55 m
    # 36 栋南墙在 X=937.67 处世界 Y=215.994，35 栋北墙在 Y=202.746，净距 13.248 m。
    # 上部连廊止于 y = d + 13.00（世界 Y=215.75，避开 36 栋南外廊挑边暗缝），首层柱墩止于 y <= d + 11.45（避开 36 栋南廊散水）。
    y0 = d - 0.02
    y_split = d + 5.75
    y1 = d + 13.00
    cy = (y0 + y1) * 0.5
    blen = y1 - y0

    # 1. 南半幅实体井筒墙体与深埋台基（对应 cmp_35_west_bridge_4x.png 紧邻 35 栋西北角的整面浅蓝灰实体墙，略退于西北角叠槽后形成清晰竖阴影缝）。
    shaft_cy = (y0 + y_split) * 0.5
    shaft_len = y_split - y0
    b('西连廊井筒基座', cx, shaft_cy, COURTYARD_Z * 0.5 - 0.90, bw - 0.04, shaft_len - 0.06, COURTYARD_Z + 1.80, PODIUM)
    b('西连廊西实墙', x0 + 0.24, shaft_cy, (ROOF + COURTYARD_Z) * 0.5, 0.30, shaft_len, ROOF - COURTYARD_Z + 0.06, WALL)
    # 井筒北端转折封墙（隔开井筒与开敞过道）。
    b('西连廊井筒北壁', x0 + 1.45, y_split - 0.12, (ROOF + COURTYARD_Z) * 0.5, 2.60, 0.24, ROOF - COURTYARD_Z, SKY)

    # 2. 北半幅首层架空立柱与深埋混凝土柱墩（避开 36 栋南廊散水，全部埋入 R74.4 地形以下 > 0.50 m）。
    for x in (x0 + 0.24, x1 - 0.24):
        for y in (y_split + 0.30, y_split + 2.95, y_split + 5.60):
            g = grade(f, x, y)
            b('西连廊首层柱墩', x, y, g - 0.25, 0.52, 0.52, 0.96, PLINTH)
            b('西连廊首层柱', x, y, (g + UPPER[0]) * 0.5, 0.38, 0.38, UPPER[0] - g + 0.10, SKY)
    # 东（中庭）侧南段首层立柱与柱墩。
    for y in (y0 + 0.70, y0 + 3.20):
        g = grade(f, x1 - 0.24, y)
        b('西连廊首层柱墩', x1 - 0.24, y, g - 0.25, 0.52, 0.52, 0.96, PLINTH)
        b('西连廊首层柱', x1 - 0.24, y, (g + UPPER[0]) * 0.5, 0.38, 0.38, UPPER[0] - g + 0.10, SKY)

    # 3. 二至九层通透连廊楼板、立柱、蓝裙墙与三道金属横杆。
    for x in (x0 + 0.18, x1 - 0.18):
        for y in (y_split + 0.30, y_split + 3.65, y1 - 0.35):
            b('西连廊立柱', x, y, (ROOF + UPPER[0] + 0.7) * 0.5, 0.26, 0.26, ROOF - UPPER[0] + 0.80, SKY)
    for y in (y0 + 0.70, y0 + 3.20):
        b('西连廊立柱', x1 - 0.18, y, (ROOF + UPPER[0] + 0.7) * 0.5, 0.26, 0.26, ROOF - UPPER[0] + 0.80, SKY)

    open_n_cy = (y_split + y1) * 0.5
    open_n_len = y1 - y_split
    for z in UPPER:
        b('西连廊楼板', cx, cy, z - 0.105, bw, blen, 0.21, SLAB)
        # 西面北半幅开敞蓝裙护栏（清晰对应 cmp_35_west_bridge_4x.png 中蓝灰横条连廊）。
        b('西连廊蓝裙墙', x0 + 0.08, open_n_cy, z + 0.21, 0.13, open_n_len - 0.22, 0.44, WATER)
        b('西连廊蓝裙压顶', x0 + 0.08, open_n_cy, z + 0.45, 0.17, open_n_len - 0.20, 0.055, SILL)
        for dz in (0.68, 0.89, 1.09):
            b('西连廊金属扶手', x0 + 0.07, open_n_cy, z + dz, 0.055, open_n_len - 0.20, 0.048, RAIL)
        for j in range(6):
            b('西连廊立杆', x0 + 0.07, y_split + 0.45 + j * 1.28, z + 0.74, 0.042, 0.050, 0.66, RAIL)
        # 东（中庭）侧通长蓝裙护栏。
        b('西连廊蓝裙墙', x1 - 0.08, cy, z + 0.21, 0.13, blen - 0.28, 0.44, WATER)
        b('西连廊蓝裙压顶', x1 - 0.08, cy, z + 0.45, 0.17, blen - 0.26, 0.055, SILL)
        for dz in (0.68, 0.89, 1.09):
            b('西连廊金属扶手', x1 - 0.07, cy, z + dz, 0.055, blen - 0.26, 0.048, RAIL)
        for j in range(9):
            b('西连廊立杆', x1 - 0.07, y0 + 0.65 + j * 1.46, z + 0.74, 0.042, 0.050, 0.66, RAIL)

    # 4. 航拍 cmp_35_west_bridge_4x.png 清晰的白色宽女儿墙平屋面与悬挑白色长檐（无集热板，北端止于 y1-0.30 避开 36 长檐）。
    b('西连廊顶板', cx, cy - 0.04, ROOF - 0.09, bw + 0.30, blen - 0.16, 0.24, '#7a7870')
    for sx in (x0 + 0.14, x1 - 0.14):
        b('西连廊女儿墙', sx, cy - 0.06, ROOF + 0.42, 0.24, blen - 0.24, 0.84, PALE)
        b('西连廊女儿压顶', sx, cy - 0.06, ROOF + 0.87, 0.32, blen - 0.18, 0.09, EDGE)
    # 沿西侧贯通的白色宽长檐（对照 cmp_35_west_bridge_4x.png 顶角醒目白边）。
    eave_y0, eave_y1 = d + 0.42, y1 - 0.36
    b('西连廊长檐', x0 + 0.18, (eave_y0 + eave_y1) * 0.5, ROOF + 2.16, 0.82, eave_y1 - eave_y0, 0.22, EDGE)
    b('西连廊长檐', x1 - 0.18, (eave_y0 + eave_y1) * 0.5, ROOF + 2.16, 0.60, eave_y1 - eave_y0, 0.22, EDGE)
    for py in (d + 1.2, d + 4.4, d + 7.6, d + 10.8):
        for sx in (x0 + 0.16, x1 - 0.16):
            b('西连廊屋顶短柱', sx, py, ROOF + 1.48, 0.19, 0.19, 1.30, PALE)


def bridge_stairs_east(f, x0):
    """35-36 东连廊双跑错层楼梯（2 跑 × 9 级/层，含防滑条与双道钢扶手，与 36-34 西连廊镜像对应）。"""
    b = f.box
    d = f.depth
    levels = (COURTYARD_Z,) + UPPER[:-1]
    for k, z in enumerate(levels):
        rise = (UPPER[k] - z) / 18.0
        for run in (0, 1):
            sign = 1.0 if run == 0 else -1.0
            u = x0 + 1.98 + run * 1.28
            start = d + 3.60 if run == 0 else d + 6.80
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
                xx = u + 0.56 * sign
                f.tube('楼梯钢立杆', (xx, y, h - 0.015), (xx, y, h + 0.85), 0.014, RAIL, 8)
            for dh in (0.52, 0.95):
                f.tube(
                    '楼梯钢扶手',
                    (u + 0.56 * sign, start, z0 + dh),
                    (u + 0.56 * sign, start + sign * 3.195, z0 + 9 * rise + dh),
                    0.022,
                    RAIL,
                    10,
                )
        b('东连廊错层平台', x0 + 2.62, d + 7.65, z + 9 * rise - 0.085, 2.86, 1.65, 0.168, SLAB)
        b('东连廊错层护栏', x0 + 2.62, d + 8.42, z + 9 * rise + 0.45, 2.82, 0.10, 0.90, PALE)


def east_bridge_36(f):
    """35-36 东跨楼连廊（对照 cmp_35_east_bridge_4x.png：中庭侧楼梯间高围墙、东立面错层白实板与屋顶 3 联斜集热板）。"""
    b = f.box
    w, d = f.length, f.depth
    x0, x1 = w - E_BRIDGE_W, w  # 43.59 .. 48.14 m
    cx = (x0 + x1) * 0.5
    bw = x1 - x0  # 4.55 m
    # 36 栋南墙在 X=981.26 处世界 Y=215.877，35 栋北墙在 Y=202.887，净距 12.990 m。
    # 上部连廊止于 y = d + 12.74（世界 Y=215.63，避开 36 栋南外廊暗缝），首层柱墩止于 y <= d + 11.20（避开 36 栋南廊散水）。
    y0 = d - 0.02
    y1 = d + 12.74
    cy = (y0 + y1) * 0.5
    blen = y1 - y0

    # 1. 首层深埋柱墩与顺坡基座（与上部东连廊方柱轴线严格对齐：d+0.35, d+3.45, d+8.65, d+11.20，埋深 > 0.50 m）。
    col_ys = (d + 0.35, d + 3.45, d + 8.65, d + 11.20)
    for x in (x0 + 0.20, x1 - 0.18):
        for y in col_ys:
            g = grade(f, x, y)
            b('东连廊首层柱墩', x, y, g - 0.22, 0.54, 0.54, 1.12, PLINTH)
            b('东连廊首层柱', x, y, (g + UPPER[0]) * 0.5, 0.34, 0.34, UPPER[0] - g + 0.10, SKY)
    # 东立面首层顺坡台基（收于主楼梯间投影内，避开 36 栋南廊散水与底层通道）。
    b('东连廊基座', cx, d + 6.05, COURTYARD_Z * 0.5 - 1.15, bw - 0.36, 5.20, COURTYARD_Z + 2.30, PODIUM)

    # 2. 中庭（西）侧实体楼梯间围墙（首层红褐砖收口 + 上部浅蓝灰饰面与层间分缝槽 + 屋面高女儿墙，对照 cmp_35_east_bridge_4x.png）。
    g_h = UPPER[0] - COURTYARD_Z - 0.14
    g_mid = COURTYARD_Z + g_h * 0.5 + 0.05
    b('东连廊西侧首层砖墙', x0 + 0.12, d + 6.05, g_mid, 0.24, 5.20, g_h, BRICK)
    b('东连廊西侧墙', x0 + 0.12, d + 6.05, (ROOF + UPPER[0]) * 0.5, 0.24, 5.20, ROOF - UPPER[0] + 0.12, SKY)
    for z in UPPER:
        b('东连廊西墙分缝', x0 - 0.01, d + 6.05, z - 0.06, 0.014, 5.16, 0.042, GRAY)
    b('东连廊中庭高女儿墙', x0 + 0.14, d + 6.20, ROOF + 1.05, 0.28, 7.60, 2.10, WALL)
    b('东连廊中庭压顶', x0 + 0.14, d + 6.20, ROOF + 2.14, 0.36, 7.70, 0.10, EDGE)

    # 3. 东立面结构柱（与首层柱墩同轴贯通至屋顶长檐，北悬挑端配边柱）与双跑错层楼梯。
    for sy in col_ys + (y1 - 0.30,):
        z_bot = UPPER[0] - 0.18 if sy > d + 11.5 else COURTYARD_Z
        b('东连廊方柱', x1 - 0.18, sy, (ROOF + 2.16 + z_bot) * 0.5, 0.26, 0.26, ROOF + 2.16 - z_bot, SKY)
    bridge_stairs_east(f, x0)

    # 4. 二至九层连廊楼板、东面居中白实心栏板与南北开敞蓝裙护栏。
    for z in UPPER:
        b('东连廊西过道板', x0 + 0.85, cy, z - 0.105, 1.66, blen, 0.21, SLAB)
        b('东连廊南平台板', x0 + 3.05, d + 1.85, z - 0.105, 2.96, 3.74, 0.21, SLAB)
        b('东连廊北平台板', x0 + 3.05, d + 10.65, z - 0.105, 2.96, 4.22, 0.21, SLAB)
        b('东连廊白实心栏板', x1 + 0.04, d + 6.05, z + 0.78, 0.22, 4.86, 1.32, PALE)
        b('东连廊白栏压顶', x1 + 0.05, d + 6.05, z + 1.46, 0.26, 4.94, 0.075, EDGE)
        for ya, yb in ((d + 0.35, d + 3.45), (d + 8.65, y1 - 0.30)):
            ym = (ya + yb) * 0.5
            ys = yb - ya
            b('东连廊蓝裙墙', x1 - 0.08, ym, z + 0.18, 0.14, ys, 0.42, WATER)
            b('东连廊蓝裙压顶', x1 - 0.08, ym, z + 0.41, 0.18, ys + 0.02, 0.055, SILL)
            for dz in (0.68, 0.89, 1.10):
                b('东连廊金属扶手', x1 - 0.06, ym, z + dz, 0.055, ys, 0.048, RAIL)
            n_post = max(2, round(ys / 1.35))
            for jp in range(n_post + 1):
                py = ya + jp * ys / n_post
                b('东连廊立杆', x1 - 0.07, py, z + 0.74, 0.042, 0.048, 0.68, RAIL)
    # 屋面层东立面顶白实心栏板（与 36-34 西连廊同制式）。
    b('东连廊顶白栏板', x1 + 0.04, d + 6.05, ROOF + 0.78, 0.22, 4.86, 1.24, PALE)
    b('东连廊顶蓝裙墙', x1 - 0.08, d + 1.90, ROOF + 0.25, 0.14, 3.00, 0.44, WATER)

    # 5. 东连廊屋顶板、长檐框架与航拍 cmp_35_east_bridge_4x.png 清晰的 3 联斜置太阳能集热板！
    b('东连廊顶板', cx, cy - 0.04, ROOF - 0.09, bw + 0.30, blen - 0.16, 0.24, PALE)
    eave_y0, eave_y1 = d + 0.42, y1 - 0.34
    b('东连廊东长檐', x1 - 0.20, (eave_y0 + eave_y1) * 0.5, ROOF + 2.16, 0.78, eave_y1 - eave_y0, 0.22, EDGE)
    b('东连廊西长檐', x0 + 0.18, (eave_y0 + eave_y1) * 0.5, ROOF + 2.16, 0.58, eave_y1 - eave_y0, 0.22, EDGE)
    for j in range(10):
        gy = d + 1.0 + j * 1.12
        b('东连廊屋顶格栅', cx, gy, ROOF + 1.98, bw - 0.30, 0.08, 0.12, PALE)
    # 航拍 cmp_35_east_bridge_4x.png 屋顶 3 联斜集热板（位于东连廊上方，略高出长檐）。
    for bi in range(3):
        by0 = d + 1.05 + bi * 3.65
        by1 = by0 + 3.35
        lo, hi = ROOF + 1.94, ROOF + 2.50
        for ux in (-1.45, 1.45):
            b('连廊集热架脚', cx + ux, by0 + 0.10, (ROOF + lo) * 0.5, 0.11, 0.11, lo - ROOF, RAIL)
            b('连廊集热架脚', cx + ux, by1 - 0.10, (ROOF + hi) * 0.5, 0.11, 0.11, hi - ROOF, RAIL)
        f.beam('东连廊斜集热板', (cx, by0, lo), (cx, by1, hi), bw - 0.38, 0.10, ('#4f5e6d', '#566575', '#5d6b7a')[bi % 3])
        for u in (-1.80, -0.60, 0.60, 1.80):
            f.beam('连廊集热压条', (cx + u, by0, lo + 0.053), (cx + u, by1, hi + 0.053), 0.038, 0.038, RAIL)


def roof_elements(f):
    """35 栋屋面敞口架空棚、南半幅通长斜集热板与北半幅 4 只圆柱保温水罐（完全对照 d35_roof_bridges.png）。"""
    b = f.box
    w, d = f.length, f.depth

    # 压顶挑板与四向敞口架空长檐（与 34/36 栋 0.000 m 齐平）。
    b('压顶挑板', w * 0.5, d * 0.5, ROOF - 0.105, w + 0.26, d + 0.26, 0.25, SLAB)
    for y in (0.12, d - 0.12):
        b('女儿墙脚', w * 0.5, y, ROOF + 0.335, w + 0.06, 0.23, 0.65, SKY)
        b('长檐', w * 0.5, y, ROOF + 2.16, w + 0.88, 0.81, 0.21, EDGE)
        b('檐口滴水边', w * 0.5, y, ROOF + 2.02, w + 0.58, 0.54, 0.10, GRAY)
        n = round(w / 3.48)
        for j in range(1, n):
            b('架空短柱', w * j / n, y, ROOF + 1.35, 0.17, 0.17, 1.48, PALE)
    for x in (0.12, w - 0.12):
        b('架空端梁', x, d * 0.5, ROOF + 2.155, 0.89, d - 0.91, 0.19, EDGE)
        b('屋顶端栏', x, d * 0.5, ROOF + 0.35, 0.24, d - 0.38, 0.655, SKY)
        for y in (0.14, d * 0.5, d - 0.14):
            b('端部短柱', x, y, ROOF + 1.34, 0.19, 0.19, 1.50, PALE)

    # 1. 南侧双列斜置太阳能集热板（对照 d35_roof_bridges.png：宽幅两列满覆南半至中段，东南角留出浅色检修带，北侧留出四罐检修道）。
    n_groups = 11
    x_start, x_end = 0.85, 45.40
    ps = (x_end - x_start) / n_groups
    for rj, (y0_s, y1_s) in enumerate(((0.56, 3.68), (4.06, 7.18))):
        for y, z in ((y0_s + 0.10, ROOF + 1.64), (y1_s - 0.10, ROOF + 2.18)):
            b('集热架通梁', (x_start + x_end) * 0.5, y, z, x_end - x_start - 0.20, 0.115, 0.15, GRAY)
            for k in range(n_groups + 1):
                x = x_start + 0.15 + k * (x_end - x_start - 0.30) / n_groups
                b('集热架脚', x, y, (z + ROOF) * 0.5, 0.115, 0.12, z - ROOF, RAIL)
        for i in range(n_groups):
            x = x_start + ps * (i + 0.5)
            lo, hi = ROOF + 1.74, ROOF + 2.28
            f.beam('屋顶斜集热板', (x, y0_s, lo), (x, y1_s, hi), ps - 0.12,
                   0.10, ('#4f5e6d', '#566575', '#5d6b7a')[(i + rj) % 3])
            for u in (-0.48, -0.16, 0.16, 0.48):
                xx = x + ps * u
                f.beam('集热板压条', (xx, y0_s, lo + 0.053), (xx, y1_s, hi + 0.053), 0.040, 0.040, RAIL)

    # 2. 北半幅 4 只银白色圆柱形保温水罐（d35_roof_bridges.png 实见 4 只沿北廊一字排开，与 36 栋四罐相对）。
    tank_y = d - 1.95  # 9.39 m
    b('屋面水管', w * 0.5, tank_y - 1.25, ROOF + 0.42, w - 2.0, 0.145, 0.14, GRAY)
    for tx in TANK_XS:
        b('罐座', tx, tank_y, ROOF + 0.30, 1.84, 1.88, 0.60, GRAY)
        f.tube('银色罐身', (tx, tank_y, ROOF + 0.58), (tx, tank_y, ROOF + 3.60), 0.92, '#dadcd8', 16)
        for dz in (0.82, 2.00, 3.48):
            f.tube('罐体箍带', (tx, tank_y, ROOF + dz), (tx, tank_y, ROOF + dz + 0.09), 0.94, RAIL, 16)
        for s in (-1, 1):
            b('罐顶护框', tx + s * 0.58, tank_y, ROOF + 3.72, 0.055, 1.16, 0.26, RAIL)
            b('罐顶护框', tx, tank_y + s * 0.58, ROOF + 3.72, 1.16, 0.055, 0.26, RAIL)


def courtyard_ground(f):
    """35 栋四周顺坡散水（严格贴合 R74.4 地形，不外扩无依据的南院步道或商铺广场）。"""
    w, d = f.length, f.depth
    e_bridge_x0 = w - E_BRIDGE_W

    def skirt(x, y):
        return grade(f, x, y) + 0.042

    def rim(x, y):
        return skirt(x, y) + 0.016

    def soil(x, y):
        return grade(f, x, y) + 0.018

    # 1. 南墙顺坡散水（宽 1.15 m，东端收于 w - 0.25 避开东坡外角）。
    slab_grid(f, '南墙散水', (0.0, -1.15), (w - 0.25, -1.15), (w - 0.25, 0.0), (0.0, 0.0), 34, 2, skirt, SLATE, seed=5)
    band(f, '南墙散水牙', (0.0, -1.21), (w - 0.25, -1.21), 0.11, rim, 0.80, '#959187')
    band(f, '南墙土缘', (0.0, -1.33), (w - 0.25, -1.33), 0.12, soil, 0.65, '#6c5c4a')

    # 2. 西山墙顺坡散水（面向 34-35 栋中央绿化通道）。
    slab_grid(f, '西墙散水', (-1.15, 0.0), (0.0, 0.0), (0.0, d), (-1.15, d), 2, 10, skirt, SLATE, seed=9)
    band(f, '西墙散水牙', (-1.21, 0.0), (-1.21, d), 0.11, rim, 0.76, '#959187')
    band(f, '西墙土缘', (-1.33, 0.0), (-1.33, d), 0.12, soil, 0.62, '#6c5c4a')

    # 3. 东山墙顺坡散水（沿东坡收窄至 0.95 m 贴坡埋深，消除悬空）。
    slab_grid(f, '东墙散水', (w, 0.20), (w + 0.95, 0.20), (w + 0.95, d - 0.20), (w, d - 0.20), 2, 10, skirt, SLATE, seed=13)
    band(f, '东墙散水牙', (w + 1.01, 0.20), (w + 1.01, d - 0.20), 0.11, rim, 0.76, '#959187')
    band(f, '东墙土缘', (w + 1.13, 0.20), (w + 1.13, d - 0.20), 0.12, soil, 0.62, '#6c5c4a')

    # 4. 北廊中庭侧顺坡散水（位于东西双连廊之间）。
    slab_grid(f, '北廊散水', (W_BRIDGE_X1, d), (e_bridge_x0, d), (e_bridge_x0, d + 1.10), (W_BRIDGE_X1, d + 1.10),
              28, 2, skirt, SLATE, seed=17)
    band(f, '北廊散水牙', (W_BRIDGE_X1, d + 1.16), (e_bridge_x0, d + 1.16), 0.11, rim, 0.80, '#959187')
    band(f, '北廊土缘', (W_BRIDGE_X1, d + 1.28), (e_bridge_x0, d + 1.28), 0.12, soil, 0.65, '#6c5c4a')


def dorm35(m):
    m.site(
        'qilin-south-35',
        '启林南 35 栋 · 南向阳台、北外廊与 36-35 双跨楼连廊',
        (959.48663, 197.14879),
        pad='1159609635',
    )
    f = Local(m, B35)
    main_structure(f)
    south_facade(f)
    north_corridor(f)
    west_bridge_36(f)
    east_bridge_36(f)
    roof_elements(f)
    courtyard_ground(f)


def build(m):
    dorm35(m)

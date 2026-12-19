# SPDX-License-Identifier: MIT
"""启林南 32 栋（1159609637）与 33-32 跨楼连廊、中庭核心筒。见 dorm32.md。"""

import json
import math
from pathlib import Path

GRADES = json.loads(Path(__file__).with_name('grades32.json').read_text(encoding='utf-8'))

# 米。五山局部坐标，依次为西南、东南、西北角（OSM way 1159609637）。
B32 = ((911.698, 119.377), (983.040, 119.699), (911.636, 130.962))
PAD32 = -2.474873
PAD33 = -2.3729547557117883
# 首层吸收 32 与 33 栋间 0.102 m 场坪高差，使二至九层及屋面与 33 栋完全齐平。
Z_SHIFT = PAD33 - PAD32
UPPER = tuple(3.42 + Z_SHIFT + k * 3.04 for k in range(8))
ROOF = 3.42 + Z_SHIFT + 8 * 3.04

WALL = '#a5b4c5'
PALE = '#d1d8dd'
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
BRICK = '#995e53'
TERRACOTTA = ('#b57e58', '#bd8660', '#ae7753', '#c28d67')
SLATE = ('#a9a9a1', '#b6b2a9', '#b4b0a6', '#aca89f', '#b3aca0', '#b1ada6')

BAYS = 21
LEFT_MARGIN = 3.76


class Local:
    """32 栋立面局部坐标：x 沿南墙向东，y 向北（入楼并朝向 33-32 中庭），z 高于 32 栋地坪。"""

    def __init__(self, m, corners=B32):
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
    """按 R74.4 原始 2 米地形三角网格插值相对 32 栋地坪的高差（米）。"""
    u, v, _ = f.pt(x, y, 0.0)
    data = GRADES['32']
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

            cut_slab(f, name + '灰缝及垫层', corners(0.0), bed, 0.24, '#807c73')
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
        cut_slab(f, name, [pt(l, -0.5), pt(r, -0.5), pt(r, 0.5), pt(l, 0.5)], top, 0.24, color)


def glazed(f, x0, x1, y, z0, z1, seed, k='推拉玻璃', move=True, flip_y=False):
    """双轨推拉窗或固定高窗。flip_y=True 用于朝北（+y）的外廊窗面。"""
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
    """32 栋主楼壳体、深勒脚、南侧近窗进深核心墙及屋面架空层、集热板与五只水罐。"""
    b = f.box
    w, d = f.length, f.depth
    # 勒脚深埋至 -1.40 m，覆盖全周 R74.4 场坪坡差。
    b('深灰勒脚', w * 0.5, d * 0.5, -0.52, w + 0.06, d + 0.06, 1.76, PLINTH)
    # 首层实心承重核心（南北各退进廊道与骑楼列柱）。
    south_g = 1.65
    north_g = d - 2.02
    b('首层承重体', w * 0.5, (south_g + north_g) * 0.5, UPPER[0] * 0.5, w - 0.004, north_g - south_g, UPPER[0] - 0.16, BRICK)

    # 上部核心实墙：介于南侧靠窗首段（y=1.72..5.07）与北侧外廊靠窗首段（y=6.20..9.52）之间。
    core_y0, core_y1 = 5.074, 6.22
    b('浅蓝灰墙身', w * 0.5, (core_y0 + core_y1) * 0.5, (ROOF + UPPER[0] - 0.18) * 0.5,
      w, core_y1 - core_y0, ROOF - UPPER[0] + 0.18, WALL)
    # 南侧室内近窗收口灰泥与深色踢脚（21 跨通长）。
    span_w = f.pitch * BAYS + 0.08
    for z in UPPER:
        b('室内浅灰泥收口', w * 0.5, core_y0 - 0.012, z + 1.423, span_w, 0.024, 2.862, '#c3c1b5')
        b('内墙深色踢脚', w * 0.5, core_y0 - 0.029, z + 0.059, span_w - 0.002, 0.012, 0.119, '#71675c')

    # 东西山墙全高外侧封闭段（中部核心之外）及整面连续饰层（消除山墙竖向拼缝）。
    for u in (0.148, w - 0.148):
        b('侧向山墙', u, 3.36, (ROOF + UPPER[0] - 0.18) * 0.5, 0.296, 3.45, ROOF - UPPER[0] + 0.18, WALL)
        b('北段侧山墙', u, 7.87, (ROOF + UPPER[0] - 0.18) * 0.5, 0.296, 3.32, ROOF - UPPER[0] + 0.18, WALL)
    for gx in (-0.016, w + 0.016):
        b('东西山墙整面饰层', gx, d * 0.5, (ROOF + UPPER[0] - 0.16) * 0.5, 0.022, d - 0.04, ROOF - UPPER[0] + 0.16, WALL)
    for sign in (-1, 1):
        b('端部接墙', w * 0.5 + sign * (w - LEFT_MARGIN) * 0.5, 3.368,
          (ROOF + UPPER[0] - 0.18) * 0.5, LEFT_MARGIN - 0.212, 3.429, ROOF - UPPER[0] + 0.18, SKY)

    # 压顶挑板与屋顶敞口架空框架（与 33、34 栋同制式）。
    b('压顶挑板', w * 0.5, d * 0.5, ROOF - 0.105, w + 0.26, d + 0.26, 0.25, SLAB)
    for y in (0.10, d - 0.10):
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

    # 屋面两列斜置太阳能集热板（航拍 247 号图可见四组×四联 = 16 联/列，整体位于北侧五只水罐之南）。
    n_groups = 16
    for j in range(2):
        y0 = 0.52 if j == 0 else 4.55
        y1 = y0 + 3.55
        for y, z in ((y0 + 0.10, ROOF + 1.60), (y1 - 0.10, ROOF + 2.12)):
            b('集热架通梁', w * 0.5, y, z, w - 1.10, 0.115, 0.15, GRAY)
            for k in range(n_groups + 1):
                x = 0.95 + k * (w - 1.90) / n_groups
                b('集热架脚', x, y, (z + ROOF) * 0.5, 0.115, 0.12, z - ROOF, RAIL)
        pitch_s = (w - 1.40) / n_groups
        for i in range(n_groups):
            x = 0.70 + pitch_s * (i + 0.5)
            lo, hi = ROOF + 1.70, ROOF + 2.24
            f.beam('屋顶斜集热板', (x, y0, lo), (x, y1, hi), pitch_s - 0.14,
                   0.10, ('#4f5e6d', '#566575', '#5d6b7a')[(i + j) % 3])
            for u in (-0.48, -0.16, 0.16, 0.48):
                xx = x + pitch_s * u
                f.beam('集热板压条', (xx, y0, lo + 0.053), (xx, y1, hi + 0.053),
                       0.040, 0.040, RAIL)

    # 屋面北侧五只圆柱形保温水罐（航拍 247 号图实见：西二东三，矗立于北廊上方且高出屋檐）。
    tank_y = d - 1.65
    b('屋面水管', w * 0.5, tank_y - 1.15, ROOF + 0.42, w - 1.4, 0.145, 0.14, GRAY)
    for tx in (14.5, 22.5, 39.5, 47.5, 55.5):
        b('罐座', tx, tank_y, ROOF + 0.30, 1.72, 1.78, 0.60, GRAY)
        f.tube('银色罐身', (tx, tank_y, ROOF + 0.58), (tx, tank_y, ROOF + 3.36), 0.88, '#dadcd8', 16)
        for dz in (0.78, 1.88, 3.24):
            f.tube('罐体箍带', (tx, tank_y, ROOF + dz), (tx, tank_y, ROOF + dz + 0.09), 0.90, RAIL, 16)
        for s in (-1, 1):
            b('罐顶护框', tx + s * 0.56, tank_y, ROOF + 3.48, 0.055, 1.12, 0.26, RAIL)
            b('罐顶护框', tx, tank_y + s * 0.56, ROOF + 3.48, 1.12, 0.055, 0.26, RAIL)


def opening32_south(f, x, z, i, k):
    """南侧单间阳台背墙、门窗、铝晾杆、防潮灯与铺砖排水口。"""
    b = f.box
    left = x - 0.955
    for u in (left - 0.027, x - 0.022):
        b('阳台门铝框', u, 1.719, z + 1.113, 0.060, 0.187, 2.226, '#d6dcd7')
    b('铝门套横框', x - 0.489, 1.721, z + 2.226, 0.988, 0.188, 0.052, '#c4d0d0')
    b('阳台门下石坎', x - 0.491, 1.723, z + 0.009, 0.910, 0.221, 0.012, GRAY)
    glazed(f, left - 0.056, x + 0.007, 1.722, z + 2.252, z + 2.561, 0, '高侧玻璃', False)

    b('阳台下窗墙', x + 0.470, 1.73, z + 0.412, 0.916, 0.188, 0.824, '#d7dad1')
    b('阳台窗台压石', x + 0.464, 1.617, z + 0.851, 0.966, 0.437, 0.054, PALE)
    b('阳台中窗铝梃', x + 0.457, 1.727, z + 2.204, 0.916, 0.116, 0.026, RAIL)
    seed = 53 * k + 41 * i + 17 * i * k + 11 * i
    glazed(f, x + 0.012, x + 0.928, 1.724, z + 0.878, z + 2.191, seed)
    glazed(f, x + 0.012, x + 0.928, 1.724, z + 2.217, z + 2.561, 0, '高侧玻璃', False)

    b('阳台门头墙', x - 0.036, 1.73, z + 2.711, 1.946, 0.191, 0.30, '#c8d0cd')
    for s in (-1, 1):
        u = x + (-1.265 if s < 0 else 1.228)
        b('背墙侧肢', u, 1.73, z + 1.427, 0.500 if s < 0 else 0.580, 0.188, 2.854, SKY)

    for s in (-1, 1):
        u = x + s * 0.835
        b('晾杆托片', u, 0.646, z + 2.823, 0.120, 0.079, 0.032, '#939ea1')
        f.tube('晾杆吊管', (u, 0.646, z + 2.345), (u, 0.646, z + 2.83), 0.011, '#a0aaaa', 10)
        f.tube('晾杆钢套', (u, 0.646, z + 2.321), (u, 0.646, z + 2.373), 0.019, '#647377', 10)
    f.tube('铝合金晾杆', (x - 0.945, 0.646, z + 2.347), (x + 0.945, 0.646, z + 2.347), 0.017, '#a5b2b2', 12)
    b('阳台照明底座', x, 1.246, z + 2.802, 0.244, 0.136, 0.048, '#acb7b7')
    b('防潮灯罩', x, 1.245, z + 2.767, 0.188, 0.098, 0.029, '#e4e5d8')

    b('阳台防滑面', x, 0.877, z + 0.004, 2.04, 1.474, 0.008, '#a1a29b')
    for q in (-2, -1, 0, 1, 2):
        b('阳台地缝', x + q * 0.34, 0.887, z + 0.008, 0.004, 1.465, 0.0012, '#74746f')
    for q in range(4):
        b('阳台砖横缝', x, 0.326 + q * 0.346, z + 0.0082, 2.02, 0.004, 0.0009, '#737574')
    sign = 1 if i % 2 == 0 else -1
    b('雨水口钢板', x + 0.76 * sign, 0.251, z + 0.009, 0.119, 0.122, 0.004, RAIL)


def south_facade(f):
    """32 栋南向 8 排 × 21 跨阳台立面、10 道实墙、10 道灰铝百叶井、外机挑板与首层褐砖列柱。"""
    b = f.box
    w = f.length
    n = BAYS
    pitch = f.pitch
    left = LEFT_MARGIN

    # 21 跨室内分户隔墙。
    for i in range(n + 1):
        b('窗内分户墙', left + pitch * i, 3.437, (ROOF + UPPER[0] - 0.18) * 0.5,
          0.124, 3.253, ROOF - UPPER[0] + 0.16, '#c5c9bc')

    # 东西端部山墙翻边、阴槽与宽墙肢。
    for x in (0.0, w):
        sign = 1.0 if x == 0.0 else -1.0
        b('山墙翻边', x + sign * 0.243, 0.795, (ROOF - 0.058) * 0.5, 0.492, 1.641, ROOF - 0.058, WALL)
        b('山墙阴槽', x + sign * 1.07, 1.60, (ROOF + 0.107) * 0.5, 1.24, 0.11, ROOF - 0.273, SHADOW)
        b('端部宽墙肢', x + sign * (left + 2.11) * 0.5, 0.796, (ROOF - 0.069) * 0.5,
          left - 1.204, 1.735, ROOF - 0.069, WALL)
        for z in UPPER:
            b('端部凹窗台', x + sign * 1.064, 0.75, z + 0.26, 1.164, 1.82, 0.20, BAND)
            b('端部格挡', x + sign * 1.064, 0.11, z + 0.73, 1.162, 0.132, 0.76, '#778693')

    # 20 道竖分隔：10 道浅灰实墙（奇数）与 10 道斜铝百叶通风井（偶数）交替。
    for i in range(1, n):
        x = left + pitch * i
        if i % 2:
            b('阳台实体分墙', x, 0.787, (ROOF + UPPER[0] - 0.26) * 0.5,
              0.985, 1.769, ROOF - UPPER[0] + 0.22, SKY)
        else:
            b('竖向通风井', x, 0.99, (ROOF + UPPER[0] - 0.26) * 0.5,
              0.895, 1.364, ROOF - UPPER[0] + 0.22, GRAY)
            for u in (x - 0.435, x + 0.435):
                b('百叶边框', u, 0.11, (ROOF + UPPER[0] - 0.24) * 0.5,
                  0.066, 0.46, ROOF - UPPER[0] + 0.22, SILL)
            for z in UPPER:
                for j in range(18):
                    zz = z + 0.075 + j * 0.166
                    f.beam('灰铝百叶', (x, -0.07, zz - 0.032), (x, 0.141, zz + 0.037),
                           0.835, 0.026, '#a1afb0')
                    b('百叶铝折边', x, -0.071, zz - 0.032, 0.840, 0.017, 0.023, '#b4c1c0')
                b('百叶中肋', x, 0.183, z + 1.429, 0.023, 0.23, 2.994, '#75838a')
                b('百叶格横框', x, 0.033, z - 0.019, 0.810, 0.143, 0.039, RAIL)

    # 8 层 × 21 跨阳台板、矮墙、金属栏杆、空调挑板与雨水管。
    for k, z in enumerate(UPPER):
        b('阳台后室内楼板', w * 0.5, 3.361, z - 0.0975, pitch * n + 0.088, 3.459, 0.191, '#cacbc1')
        b('阳台板', w * 0.5, 0.790, z - 0.097, pitch * n + 0.38, 1.75, 0.194, SLAB)
        b('层间挑边', w * 0.5, -0.089, z - 0.074, pitch * n + 0.34, 0.092, 0.132, EDGE)
        for i in range(n):
            x = left + pitch * (i + 0.5)
            side = 1 if i % 2 == 0 else -1
            opening32_south(f, x, z, i, k)
            b('阳台矮墙', x, 0.055, z + 0.273, 2.16, 0.17, 0.546, SKY)
            b('栏板压石', x, 0.043, z + 0.558, 2.165, 0.207, 0.063, EDGE)
            b('阳台扶手', x, 0.042, z + 1.092, 2.165, 0.064, 0.069, RAIL)
            b('阳台横档', x, 0.042, z + 0.819, 2.15, 0.037, 0.034, RAIL)
            for u in (-0.78, -0.39, 0.0, 0.39, 0.78):
                b('阳台栏杆', x + u, 0.046, z + 0.825, 0.032, 0.041, 0.526, RAIL)
            xc = x + 0.515 * side
            b('外机承托挑板', xc, -0.283, z + 0.196, 0.915, 0.537, 0.063, '#9aa3a3')
            b('外机托板外沿', xc, -0.552, z + 0.205, 0.916, 0.021, 0.052, RAIL)
            for q in (-1, 1):
                b('空调支架垫片', xc + 0.315 * q, -0.051, z + 0.164, 0.089, 0.077, 0.312, '#929c9d')
            if i % 2 == 0 and i < n - 1:
                u = x + 1.115
                f.tube('外墙排水管', (u, -0.181, z - 0.19), (u, -0.181, z + 2.85), 0.052, '#aeb3ab', 12)
                for a in (0.097, 1.967):
                    f.tube('排水管箍', (u, -0.181, z + a), (u, -0.181, z + a + 0.051), 0.060, RAIL, 14)
                    b('排水管卡', u, -0.117, z + a + 0.026, 0.033, 0.118, 0.038, GRAY)
            for j in (-1, 1):
                b('扶手立脚', x + j * 0.78, 0.036, z + 0.593, 0.068, 0.069, 0.018, GRAY)

    # 首层南侧褐砖列柱与退进砖墙（树冠遮挡严重，不臆测商铺招牌和门店入口）。
    g_h = UPPER[0] - 0.20
    for i in range(n + 1):
        x = left + i * pitch
        b('底层砖面柱', x, 0.805, g_h * 0.5 + 0.10, 0.377, 1.654, g_h, BRICK)
        b('底层柱座', x, 0.788, 0.34, 0.424, 1.766, 0.44, PLINTH)
        b('柱身压顶', x, 0.799, UPPER[0] - 0.24, 0.423, 1.692, 0.086, '#8f5e53')
        b('柱脚钢压边', x, 0.797, 0.55, 0.430, 1.759, 0.032, '#797f7d')
    # 沿可辨构架节奏留窄高窗（构造推定，无店招）。
    edge = 0.0
    for i in (0, 2, 4, 7, 10, 13, 16, 19):
        x = left + pitch * (i + 0.5)
        x0, x1 = x - 0.39, x + 0.39
        b('首层褐砖外贴层', (edge + x0) * 0.5, 1.74, g_h * 0.5 + 0.10, x0 - edge, 0.24, g_h, BRICK)
        b('首层窄窗窗裙', x, 1.74, 0.44, 0.78, 0.22, 0.58, BRICK)
        b('首层窄窗上楣', x, 1.74, UPPER[0] - 0.34, 0.78, 0.22, 0.48, BRICK)
        b('首层窄窗横梃', x, 1.72, 1.62, 0.78, 0.12, 0.055, RAIL)
        glazed(f, x0, x1, 1.725, 0.73, 1.59, i, '背窗玻璃', False)
        glazed(f, x0, x1, 1.725, 1.65, UPPER[0] - 0.58, i + 3, '微开气窗')
        b('首层窗台石', x, 1.66, 0.70, 0.83, 0.30, 0.052, PALE)
        edge = x1
    b('首层褐砖外贴层', (edge + w) * 0.5, 1.74, g_h * 0.5 + 0.10, w - edge, 0.24, g_h, BRICK)


def north_opening(f, door, z, seed):
    """32 栋北外廊单间入户门套、高窗、推拉窗与线盒（面向 +y 中庭）。"""
    b = f.box
    wy = f.depth - 2.08
    for s in (-1, 1):
        b('宿舍门套', door + s * 0.505, wy, z + 1.084, 0.071, 0.216, 2.168, '#9babb2')
        b('门套止口', door + s * 0.475, wy + 0.034, z + 1.064, 0.022, 0.038, 2.123, '#748182')
    b('门套铝横框', door, wy, z + 2.156, 1.086, 0.217, 0.053, RAIL)
    b('门下石坎', door, wy, z + 0.009, 0.936, 0.238, 0.014, GRAY)
    glazed(f, door - 0.541, door + 0.541, wy + 0.014, z + 2.182, z + 2.534, seed, '高侧玻璃', False, flip_y=True)
    for k in (-1, 0, 1):
        b('高窗护条', door + k * 0.239, wy + 0.074, z + 2.353, 0.017, 0.018, 0.299, GRAY)
    wx = door + 1.18
    glazed(f, wx - 0.56, wx + 0.56, wy + 0.005, z + 1.444, z + 2.534, seed, '推拉玻璃', True, flip_y=True)
    b('外廊窗台压石', wx, wy + 0.058, z + 1.417, 1.20, 0.305, 0.054, PALE)
    b('外廊窗下滴水边', wx, wy + 0.202, z + 1.388, 1.15, 0.015, 0.013, GRAY)
    b('门廊铝槽', door - 0.67, wy + 0.15, z + 2.334, 0.045, 0.101, 1.024, RAIL)
    b('门侧线盒', door - 0.67, wy + 0.165, z + 1.714, 0.200, 0.106, 0.228, '#d3d9d6')


def north_corridor(f):
    """32 栋北侧通长开放外廊（朝向 33-32 中庭，与 33 栋南外廊对望）。"""
    b = f.box
    w, d = f.length, f.depth
    wy = d - 2.08  # 9.505 m
    # 西段 10 跨（x=4.7..40.4，西连廊至中庭核心筒之间）做真实开洞、近窗进深与廊灯。
    bay_start = 5.45
    bay_step = 3.50
    n_open = 10
    open_end = bay_start + n_open * bay_step  # 40.45 m

    # 北侧端墙（东西两头包边）。
    for x in (0.169, w - 0.169):
        b('北廊端墙', x, d - 1.02, (ROOF + 0.10) * 0.5, 0.338, 2.04, ROOF - 0.10, SKY)

    # 中庭开洞段室内楼板、隔墙与外廊后墙。
    for k, z in enumerate(UPPER):
        b('北段室内楼板', (bay_start + open_end) * 0.5, 7.86, z - 0.094,
          open_end - bay_start + 0.8, 3.28, 0.188, '#c7c7bd')
        b('北室内灰泥收口', (bay_start + open_end) * 0.5, 6.232, z + 1.423,
          open_end - bay_start + 0.4, 0.024, 2.862, '#c3c1b5')
        for j in range(n_open + 1):
            u = bay_start + j * bay_step
            b('北段分隔墙', u, 7.86, z + 1.428, 0.137, 3.16, 2.871, '#c5cac4')
        x0 = 0.34
        for j in range(n_open):
            door = bay_start + 1.25 + j * bay_step
            left = door - 0.541
            right = door + 1.74
            for start, end, z0, z1 in (
                (x0, left, 0.0, 2.856),
                (door + 0.541, door + 0.62, 0.0, 2.856),
                (door + 0.62, right, 0.0, 1.39),
                (left, door + 0.541, 2.534, 2.856),
                (door + 0.62, right, 2.534, 2.856),
            ):
                b('北段外廊墙', (start + end) * 0.5, wy, z + (z0 + z1) * 0.5, end - start, 0.204, z1 - z0, SKY)
                if z0 == 0.0:
                    b('北外廊踢脚', (start + end) * 0.5, wy + 0.115, z + 0.068, end - start - 0.004, 0.028, 0.132, PLINTH)
            x0 = right
            north_opening(f, door, z, (j * 43 + k * 59) % 17)
        b('北段外廊墙', (open_end + 0.4 + x0) * 0.5, wy, z + 1.426, open_end + 0.4 - x0, 0.204, 2.852, SKY)
        # 走廊顶灯与防滑地砖分缝（对齐 33 栋南外廊细部标准）。
        for side in (-1, 1):
            b('北走廊侧收边', (bay_start + open_end) * 0.5, d - 1.02 + side * 0.84, z + 0.003,
              open_end - bay_start + 0.6, 0.080, 0.009, '#9b9c92')
        for si in range(int((open_end - bay_start) / 0.60)):
            b('北外廊石缝', bay_start + 0.30 + 0.60 * si, d - 1.02, z + 0.0006, 0.004, 1.60, 0.0026, '#878a81')
        for u_line in (d - 1.32, d - 0.72):
            b('北廊道分缝', (bay_start + open_end) * 0.5, u_line, z + 0.0009, open_end - bay_start + 0.4, 0.004, 0.0025, '#8e948f')
        for j in range(n_open):
            lx = bay_start + 1.75 + j * bay_step
            b('北廊灯座', lx, d - 1.02, z + 2.806, 0.72, 0.152, 0.050, '#909b9c')
            b('北廊灯罩', lx, d - 1.02, z + 2.774, 0.65, 0.105, 0.024, '#e9ebe5')

    # 东段（核心筒之后至东连廊，x=40.85..w-0.34）保留实体后墙与通长外廊。
    b('北外廊东段素墙', (open_end + 0.4 + w - 0.34) * 0.5, 7.86, (ROOF + UPPER[0] - 0.16) * 0.5,
      w - 0.34 - (open_end + 0.4), 3.28, ROOF - UPPER[0] + 0.16, WALL)

    # 通长北外廊板与蓝灰矮栏 + 金属三道横杆（在西连廊口 0.3..4.6、核心筒口 41.0..48.6、东连廊口 65.5..71.0 留通口）。
    spans = ((4.62, 40.98), (48.62, 65.48))
    for z in UPPER:
        b('北通长外廊板', w * 0.5, d - 1.00, z - 0.106, w - 0.52, 2.18, 0.211, '#969b98')
        for a, end in spans:
            width = end - a
            cx = (a + end) * 0.5
            b('北蓝色栏板', cx, d - 0.038, z + 0.127, width, 0.159, 0.502, WATER)
            b('北蓝栏压檐', cx, d - 0.018, z + 0.389, width + 0.02, 0.195, 0.068, SILL)
            b('北挑边暗缝', cx, d + 0.097, z - 0.166, width, 0.090, 0.088, BAND)
            for dz in (0.649, 0.846, 1.078):
                b('北外廊横杆', cx, d - 0.065, z + dz, width, 0.056, 0.059 if dz > 1.0 else 0.032, RAIL)
            nc = math.ceil(width / 1.48)
            for j in range(nc + 1):
                u = a + j * width / nc
                b('北外廊钢脚套', u, d - 0.054, z + 0.446, 0.089, 0.087, 0.053, '#9fa8a9')
                b('北外廊扶手柱', u, d - 0.054, z + 0.732, 0.055, 0.064, 0.719, RAIL)

    # 首层北廊列柱与线槽、地面。
    g_h = UPPER[0] - 0.18
    b('北廊檐梁', w * 0.5, d - 0.17, UPPER[0] - 0.24, w - 0.6, 0.34, 0.24, '#9aaebd')
    for j in range(1, 20):
        x = w * j / 20
        if (0.2 < x < 4.7) or (40.9 < x < 48.7) or (65.4 < x < 71.1):
            continue
        b('首层北廊柱', x, d - 0.19, g_h * 0.5 + 0.08, 0.31, 0.36, g_h, SKY)
        b('首层北柱脚', x, d - 0.19, 0.36, 0.36, 0.40, 0.46, PLINTH)
        b('首层北柱脚压石', x, d - 0.19, 0.61, 0.38, 0.41, 0.064, '#828988')


def west_terrace_wing(f):
    """32 栋西山墙北半段外挑退台楼梯/阳台翼（航拍 247 号图清晰可见：八层实体+九层陶土露台+屋檐挑柱）。"""
    b = f.box
    d = f.depth
    x0, x1 = -1.95, 0.04
    y0, y1 = 6.20, d - 0.15  # 6.20 .. 11.435 (宽 5.235 m，精干外挑 1.95 m，与航拍比例一致)
    cx = (x0 + x1) * 0.5
    cy = (y0 + y1) * 0.5
    ww = x1 - x0  # 1.99 m
    top_z = UPPER[7]  # 九层楼面（24.80 m，比主屋面低一层，形成开放露台）

    # 接地深基座（埋入西侧地形）。
    b('西翼基座', cx, cy, -0.52, ww + 0.06, (y1 - y0) + 0.06, 1.76, PLINTH)

    # 首层（1F）褐砖基座段。
    b('西翼首层砖体', cx, cy, UPPER[0] * 0.5, ww - 0.04, (y1 - y0) - 0.04, UPPER[0] - 0.10, BRICK)

    # 二至八层主体实体西墙（y=5.55..10.52）与北缘竖向暗槽（y=10.52..11.58，含逐层白色外挑短板）。
    wall_y0, wall_y1 = y0 + 1.45, y1 - 1.02  # 7.00 .. 10.565
    b('西翼西侧白墙', x0 + 0.14, (wall_y0 + wall_y1) * 0.5, (top_z + UPPER[0] - 0.12) * 0.5,
      0.28, wall_y1 - wall_y0, top_z - UPPER[0] + 0.12, PALE)
    # 内部楼梯/通道核墙（退后于南向开敞阳台）。
    b('西翼内墙体', (x0 + 0.28 + x1) * 0.5, (wall_y0 + wall_y1) * 0.5, (top_z + UPPER[0] - 0.12) * 0.5,
      ww - 0.28, wall_y1 - wall_y0, top_z - UPPER[0] + 0.12, WALL)
    # 西侧竖向楼层装饰线槽。
    for z in UPPER[:7]:
        b('西翼层间线', x0 - 0.015, (wall_y0 + wall_y1) * 0.5, z - 0.06, 0.04, wall_y1 - wall_y0 + 0.04, 0.11, EDGE)

    # 北缘竖向暗槽（x=x0..x1, y=10.565..11.585）+ 每层一块白色外挑小栏板（航拍 247 清晰可见）。
    slot_cy = (wall_y1 + y1) * 0.5
    slot_d = y1 - wall_y1  # 1.02 m
    b('西翼北槽背墙', x0 + 0.85, slot_cy, (top_z + UPPER[0] - 0.12) * 0.5,
      0.22, slot_d - 0.06, top_z - UPPER[0] + 0.12, SHADOW)
    for z in UPPER[:7]:
        b('西翼北槽挑板', x0 + 0.34, slot_cy, z - 0.08, 0.92, slot_d + 0.04, 0.16, SLAB)
        b('西翼北槽白栏板', x0 + 0.04, slot_cy, z + 0.44, 0.14, slot_d + 0.06, 0.92, PALE)
        b('西翼北槽压顶', x0 + 0.04, slot_cy, z + 0.92, 0.18, slot_d + 0.08, 0.05, EDGE)

    # 南向开敞叠层小阳台（y=6.20..7.65，栏板退于角柱东侧，完全消除共面斑纹）。
    bal_cy = (y0 + wall_y0) * 0.5
    bal_d = wall_y0 - y0  # 1.45 m
    rail_x0 = x0 + 0.285
    rail_w = x1 - rail_x0
    rail_cx = (rail_x0 + x1) * 0.5
    for z in UPPER[:7]:
        b('西翼南向阳台板', cx, bal_cy, z - 0.09, ww, bal_d + 0.06, 0.18, SLAB)
        b('西翼南向栏板', rail_cx, y0 + 0.08, z + 0.48, rail_w, 0.16, 0.96, PALE)
        b('西翼南栏压顶', rail_cx, y0 + 0.08, z + 0.98, rail_w + 0.02, 0.20, 0.055, EDGE)
        b('西翼南向扶手', rail_cx, y0 + 0.08, z + 1.16, rail_w - 0.02, 0.05, 0.045, RAIL)
        b('西翼角柱', x0 + 0.14, y0 + 0.14, z + 1.425, 0.28, 0.28, 2.85, PALE)
        # 阳台内侧底面暖色抹灰及后墙门洞暗影。
        b('西翼阳台门洞', cx + 0.15, wall_y0 - 0.03, z + 1.12, 1.02, 0.08, 2.18, DEEP)

    # 九层开放陶土色屋顶露台（z = top_z = 24.80 m）。
    b('西翼露台底板', cx, cy, top_z - 0.11, ww + 0.12, (y1 - y0) + 0.12, 0.22, SLAB)
    # 铺贴暖陶土防水砖（5 × 9 格）。
    nx, ny = 5, 9
    for ix in range(nx):
        for iy in range(ny):
            tx = x0 + 0.18 + (ww - 0.32) * (ix + 0.5) / nx
            ty = y0 + 0.18 + (y1 - y0 - 0.36) * (iy + 0.5) / ny
            tw = (ww - 0.32) / nx - 0.015
            td = (y1 - y0 - 0.36) / ny - 0.015
            b('露台陶土砖', tx, ty, top_z + 0.014, tw, td, 0.024, TERRACOTTA[(ix * 3 + iy * 5) % len(TERRACOTTA)])
    # 露台三向白女儿墙 + 金属护栏。
    b('露台女儿墙', x0 + 0.10, cy, top_z + 0.34, 0.20, y1 - y0 + 0.04, 0.68, PALE)
    b('露台女儿墙', cx, y0 + 0.10, top_z + 0.34, ww, 0.20, 0.68, PALE)
    b('露台女儿墙', cx, y1 - 0.10, top_z + 0.34, ww, 0.20, 0.68, PALE)
    b('露台栏杆', x0 + 0.10, cy, top_z + 0.96, 0.05, y1 - y0 - 0.10, 0.05, RAIL)
    b('露台栏杆', cx, y0 + 0.10, top_z + 0.96, ww - 0.10, 0.05, 0.05, RAIL)
    b('露台栏杆', cx, y1 - 0.10, top_z + 0.96, ww - 0.10, 0.05, 0.05, RAIL)
    for dy in (y0 + 0.2, y0 + 2.1, y0 + 4.0, y1 - 0.2):
        b('露台栏立柱', x0 + 0.10, dy, top_z + 0.82, 0.045, 0.045, 0.32, RAIL)

    # 露台上方向上延伸至主屋檐（ROOF + 2.16）的转角白柱与联系梁（航拍 247 可见）。
    beam_z = ROOF + 2.16
    for cy_col in (y0 + 0.22, y1 - 0.22):
        b('露台挑檐柱', x0 + 0.22, cy_col, (top_z + beam_z) * 0.5, 0.26, 0.26, beam_z - top_z, PALE)
    b('露台挑檐横梁', cx, y1 - 0.22, beam_z, ww + 0.36, 0.42, 0.24, EDGE)
    b('露台挑檐纵梁', x0 + 0.22, cy, beam_z, 0.42, y1 - y0 + 0.20, 0.24, EDGE)


def west_bridge_closure(f):
    """闭合 33 栋西端横廊（止于世界 Y=133.90）与 32 栋北壁（Y=130.96）之间 2.94 米缺口。"""
    b = f.box
    d = f.depth
    # 33 栋 cross_gallery 位于世界 X=911.935..916.305，对应 32 栋局部 x ≈ 0.30..4.67。
    x0, x1 = 0.29, 4.65
    cx = (x0 + x1) * 0.5
    bw = x1 - x0  # 4.36 m
    y0, y1 = d - 0.02, d + 2.84  # 精确留 6 mm 变形缝贴合 33 栋跨廊南端支座（Y=133.871），零共面
    cy = (y0 + y1) * 0.5
    blen = y1 - y0  # 2.86 m

    # 接地基座 + 首层架空柱与地面砖墙收口。
    b('连廊接驳基座', cx, cy, -0.52, bw + 0.06, blen, 1.76, PLINTH)
    b('连廊东侧墙', x1 - 0.086, cy, (ROOF + 0.34) * 0.5, 0.172, blen - 0.02, ROOF - 0.34, SKY)
    b('连廊首层西砖墙', x0 + 0.36, cy, UPPER[0] * 0.5, 0.20, blen - 0.10, UPPER[0] - 0.16, BRICK)

    # 两侧贯通结构柱。
    for y in (y0 + 0.14, y1 - 0.14):
        b('连廊接驳柱', x0 + 0.11, y, (ROOF + 2.26) * 0.5, 0.236, 0.246, ROOF + 1.78, SKY)

    # 二至九层完全齐平的连廊楼板、西侧蓝裙墙与扶手。
    for z in UPPER:
        b('连廊接驳板', cx, cy, z - 0.105, bw, blen + 0.04, 0.210, SLAB)
        b('连廊接驳蓝裙墙', x0 + 0.06, cy, z + 0.208, 0.123, blen - 0.12, 0.437, WATER)
        b('连廊蓝裙压顶', x0 + 0.06, cy, z + 0.445, 0.16, blen - 0.10, 0.055, SILL)
        for dz in (0.72, 1.075):
            b('连廊接驳扶手', x0 + 0.04, cy, z + dz, 0.064, blen - 0.10, 0.056, RAIL)
        for dy in (y0 + 0.85, y0 + 2.05):
            b('连廊接驳立杆', x0 + 0.06, dy, z + 0.74, 0.047, 0.060, 0.66, RAIL)

    # 顶板与镂空四边长檐框无缝衔接 33 栋横廊屋面与 32 栋北檐（航拍可见中部深灰防水屋面）。
    b('连廊接驳顶板', cx, cy - 0.04, ROOF - 0.08, bw + 0.44, blen - 0.04, 0.24, '#6b6a64')
    b('连廊接驳西檐梁', x0 + 0.08, cy + 0.14, ROOF + 2.15, 0.46, blen + 0.34, 0.22, EDGE)
    b('连廊接驳东檐梁', x1 - 0.08, cy + 0.14, ROOF + 2.15, 0.46, blen + 0.34, 0.22, EDGE)
    b('连廊接驳横檐梁', cx, y0 + 0.10, ROOF + 2.15, bw + 0.20, 0.46, 0.22, EDGE)
    # 航拍 247 可见西横廊西南角屋顶有两根白色立管（33 栋已建 1 根于 y=-10.79，此处补靠 32 栋侧第 2 根）。
    px, py = x0 + 1.58, y0 + 0.78
    b('连廊屋顶立管座', px, py, ROOF + 0.16, 0.70, 0.70, 0.26, SLAB)
    f.tube('连廊屋面立管', (px, py, ROOF + 0.25), (px, py, ROOF + 5.64), 0.30, PALE, 12)
    f.tube('连廊立管压箍', (px, py, ROOF + 5.36), (px, py, ROOF + 5.46), 0.32, RAIL, 12)


def courtyard_core_tower(f):
    """33-32 中庭电梯楼梯核心筒（航拍 247 清晰可见：紧贴 32 栋北廊、西立面竖窗槽 + 3×3 方格洞、高出屋面）。"""
    b = f.box
    d = f.depth
    # 世界 X ≈ 952.7..960.3（距乔木 1665 约 4.5 m），Y ≈ 131.1..137.5。
    x0, x1 = 41.0, 48.6
    y0, y1 = d - 0.04, d + 6.40  # 11.545 .. 17.985（突入 14.9 m 中庭 6.4 m）
    cx, cy = (x0 + x1) * 0.5, (y0 + y1) * 0.5
    tw, td = x1 - x0, y1 - y0  # 7.6 m × 6.44 m
    top_z = ROOF + 4.35  # 32.19 m（高出主屋面约 4.35 m，世界 Z ≈ 29.72 m，与航拍配准一致）

    # 接地深基座与首层褐砖勒脚。
    b('核心筒基座', cx, cy, -0.55, tw + 0.08, td + 0.08, 1.80, PLINTH)
    b('核心筒首层砖墙', cx, cy, UPPER[0] * 0.5, tw - 0.02, td - 0.02, UPPER[0] - 0.12, BRICK)
    # 首层西向与北向入户门框（估算构造，不加牌匾）。
    b('核心筒首层门框', x0 - 0.02, y0 + 2.20, 1.45, 0.18, 1.95, 2.55, PALE)
    b('核心筒首层门洞', x0 + 0.04, y0 + 2.20, 1.38, 0.12, 1.70, 2.38, DEEP)

    # 核心筒实心内芯（退离西立面 0.35 m，确保竖窗槽与 3×3 方格洞有真实暗凹深度）。
    b('核心筒主体', cx + 0.18, cy, (top_z + UPPER[0] - 0.14) * 0.5,
      tw - 0.36, td - 0.08, top_z - UPPER[0] + 0.14, WALL)

    # 西立面（x = x0，面向 247 号航拍相机与中庭西侧）：
    # 北段竖向楼梯长窗槽（y = y1-1.95 .. y1-0.65）+ 南中段 3×3 方格通风洞（y = y0+1.15 .. y0+3.55）。
    slit_y0, slit_y1 = y1 - 1.95, y1 - 0.65
    grid_y0, grid_y1 = y0 + 1.15, y0 + 3.55
    # 西墙三大实墙肢（南端、中肋、北端）。
    for ya, yb in ((y0, grid_y0), (grid_y1, slit_y0), (slit_y1, y1)):
        b('核心筒西实墙', x0 + 0.12, (ya + yb) * 0.5, (top_z + UPPER[0] - 0.14) * 0.5,
          0.24, yb - ya, top_z - UPPER[0] + 0.14, SKY)
    # 竖窗槽逐层横梁与深蓝灰玻璃。
    for k, z in enumerate(UPPER):
        b('核心筒竖窗横梁', x0 + 0.12, (slit_y0 + slit_y1) * 0.5, z + 0.18, 0.24, slit_y1 - slit_y0, 0.56, SKY)
        b('核心筒竖窗玻璃', x0 + 0.20, (slit_y0 + slit_y1) * 0.5, z + 1.66, 0.04, slit_y1 - slit_y0 - 0.12, 2.32, '#5a707a')
        for s in (-1, 1):
            b('核心筒窗铝框', x0 + 0.18, (slit_y0 + slit_y1) * 0.5 + s * ((slit_y1 - slit_y0) * 0.5 - 0.04),
              z + 1.66, 0.08, 0.06, 2.38, RAIL)
        b('核心筒窗中梃', x0 + 0.18, (slit_y0 + slit_y1) * 0.5, z + 1.66, 0.07, 0.05, 2.38, RAIL)
    b('核心筒竖窗顶墙', x0 + 0.12, (slit_y0 + slit_y1) * 0.5, (ROOF + top_z) * 0.5,
      0.24, slit_y1 - slit_y0, top_z - ROOF, SKY)

    # 启林南标志性 3×3 方格通风洞（与 37 栋、32-31 东塔同构，每层 3 列 × 3 排真实凹洞）。
    cell_w = (grid_y1 - grid_y0) / 3.0
    for k, z in enumerate(UPPER):
        # 下部实墙裙 + 上部实墙楣。
        b('核心筒方格墙裙', x0 + 0.12, (grid_y0 + grid_y1) * 0.5, z + 0.34, 0.24, grid_y1 - grid_y0, 0.68, SKY)
        b('核心筒方格墙楣', x0 + 0.12, (grid_y0 + grid_y1) * 0.5, z + 2.74, 0.24, grid_y1 - grid_y0, 0.60, SKY)
        # 3 排方格间横向实筋（4 条横梁）+ 4 条竖向实筋，留出 3×3 真实凹口。
        row_h = 0.58
        hole_h = 0.34
        hole_w = 0.36
        for r in range(3):
            zc = z + 0.68 + (r + 0.5) * row_h
            # 上下横实带。
            b('核心筒方格横筋', x0 + 0.12, (grid_y0 + grid_y1) * 0.5, zc - row_h * 0.5 + 0.06,
              0.24, grid_y1 - grid_y0, 0.12, SKY)
            b('核心筒方格横筋', x0 + 0.12, (grid_y0 + grid_y1) * 0.5, zc + row_h * 0.5 - 0.06,
              0.24, grid_y1 - grid_y0, 0.12, SKY)
            # 竖实带（含两端）。
            for c_i in range(4):
                yb_c = grid_y0 + c_i * cell_w
                w_bar = (cell_w - hole_w) * (0.5 if c_i in (0, 3) else 1.0)
                y_bar = yb_c + (w_bar * 0.5 if c_i == 0 else (-w_bar * 0.5 if c_i == 3 else 0.0))
                b('核心筒方格竖筋', x0 + 0.12, y_bar, zc, 0.24, w_bar, hole_h + 0.02, SKY)
            # 3 个暗凹内衬。
            for c_i in range(3):
                yc = grid_y0 + (c_i + 0.5) * cell_w
                b('核心筒方格暗腔', x0 + 0.26, yc, zc, 0.08, hole_w, hole_h, DEEP)
    b('核心筒方格顶墙', x0 + 0.12, (grid_y0 + grid_y1) * 0.5, (ROOF + top_z) * 0.5,
      0.24, grid_y1 - grid_y0, top_z - ROOF, SKY)

    # 北立面（朝向 33 栋南外廊）：简洁电梯厅竖条采光带与楼层横腰线。
    for z in UPPER:
        b('核心筒北腰线', cx, y1 + 0.02, z - 0.06, tw + 0.06, 0.08, 0.14, EDGE)
        b('核心筒北窗框', cx, y1 - 0.02, z + 1.55, 1.85, 0.14, 1.45, RAIL)
        b('核心筒北窗玻璃', cx, y1 - 0.04, z + 1.55, 1.68, 0.06, 1.28, '#5a707a')

    # 屋顶下凹防水屋面与四周女儿墙压顶（航拍 247 清晰可见灰褐平顶 + 浅灰压边）。
    b('核心筒屋面防水层', cx, cy, top_z - 0.08, tw - 0.42, td - 0.42, 0.16, '#65625b')
    ph = 0.72
    for x in (x0 + 0.12, x1 - 0.12):
        b('核心筒女儿墙', x, cy, top_z + ph * 0.5, 0.24, td + 0.04, ph, PALE)
        b('核心筒压顶', x, cy, top_z + ph + 0.04, 0.30, td + 0.10, 0.08, EDGE)
    for y in (y0 + 0.12, y1 - 0.12):
        b('核心筒女儿墙', cx, y, top_z + ph * 0.5, tw - 0.48, 0.24, ph, PALE)
        b('核心筒压顶', cx, y, top_z + ph + 0.04, tw - 0.44, 0.30, 0.08, EDGE)


def east_bridge(f):
    """33-32 东端跨庭连廊与屋顶白色电梯机房（航拍 247 右上清晰可见）。"""
    b = f.box
    w, d = f.length, f.depth
    # 局部 x = 65.5..71.0（世界 X ≈ 977.1..982.6），y = d..d+14.54（留 19 mm 变形缝贴近 33 栋南壁 Y=146.079）。
    x0, x1 = 65.5, w - 0.32  # 65.5 .. 71.02
    y0, y1 = d - 0.02, d + 14.54  # 11.565 .. 26.125
    cx, cy = (x0 + x1) * 0.5, (y0 + y1) * 0.5
    bw, blen = x1 - x0, y1 - y0  # 5.52 m × 14.56 m

    # 首层留开敞架空通道（四组立柱根部埋入 R74.4 地形）。
    for x in (x0 + 0.24, x1 - 0.24):
        for y in (y0 + 0.6, y0 + 5.2, y0 + 9.8, y1 - 0.6):
            g = grade(f, x, y)
            b('东连廊首层柱墩', x, y, g - 0.25, 0.54, 0.54, 0.90, PLINTH)
            b('东连廊首层柱', x, y, (g + UPPER[0]) * 0.5, 0.42, 0.42, UPPER[0] - g + 0.10, SKY)

    # 二至九层通透连廊楼板、东西双侧蓝裙墙与三道金属横杆、边柱。
    for x in (x0 + 0.18, x1 - 0.18):
        for y in (y0 + 0.6, y0 + 5.2, y0 + 9.8, y1 - 0.6):
            b('东连廊立柱', x, y, (ROOF + UPPER[0] + 2.0) * 0.5, 0.26, 0.26, ROOF - UPPER[0] + 2.15, SKY)
    for z in UPPER:
        b('东连廊楼板', cx, cy, z - 0.105, bw, blen, 0.21, SLAB)
        for sx in (x0 + 0.08, x1 - 0.08):
            b('东连廊蓝裙墙', sx, cy, z + 0.21, 0.13, blen - 0.30, 0.44, WATER)
            b('东连廊压顶', sx, cy, z + 0.45, 0.17, blen - 0.28, 0.055, SILL)
            for dz in (0.72, 1.075):
                b('东连廊扶手', sx, cy, z + dz, 0.06, blen - 0.28, 0.055, RAIL)
            for j in range(10):
                b('东连廊立杆', sx, y0 + 0.75 + j * 1.46, z + 0.74, 0.045, 0.055, 0.66, RAIL)

    # 东连廊屋面、长檐及航拍清晰可见的白色电梯机房与立管。
    b('东连廊顶板', cx, cy, ROOF - 0.09, bw + 0.44, blen + 0.08, 0.24, PALE)
    b('东连廊长檐', cx, cy, ROOF + 2.15, bw + 0.56, blen + 0.14, 0.22, EDGE)
    # 白色屋顶机房（靠中庭偏南半段）。
    mr_y = y0 + 6.4
    b('东连廊屋顶机房', cx, mr_y, ROOF + 1.55, bw - 0.55, 7.2, 3.10, '#e8eae6')
    b('东连廊机房压顶', cx, mr_y, ROOF + 3.14, bw - 0.25, 7.5, 0.14, EDGE)
    b('东连廊机房百叶', x0 + 0.24, mr_y, ROOF + 2.05, 0.10, 1.60, 0.75, GRAY)
    # 东连廊屋面四根白色立管（与航拍右上一致）。
    for px, py in ((x0 + 0.85, y0 + 1.6), (x0 + 0.85, y1 - 1.5), (x1 - 0.90, y0 + 1.8), (x1 - 0.90, y1 - 1.6)):
        b('东屋顶立管座', px, py, ROOF + 2.33, 0.68, 0.68, 0.17, SLAB)
        f.tube('东屋面立管', (px, py, ROOF + 2.40), (px, py, ROOF + 5.55), 0.28, PALE, 12)
        f.tube('东立管压箍', (px, py, ROOF + 5.28), (px, py, ROOF + 5.38), 0.30, RAIL, 12)


def courtyard_ground(f):
    """西山墙脚、西连廊下与北中庭墙脚顺坡散水（严格贴合 R74.4 地形，不外扩无依据道路）。"""
    d = f.depth
    w = f.length

    def skirt(x, y):
        return grade(f, x, y) + 0.042

    def rim(x, y):
        return skirt(x, y) + 0.016

    def soil(x, y):
        return grade(f, x, y) + 0.018

    # 1. 西山墙南半段窄散水（x=-1.05..0.0, y=0.0..6.20）与西翼南向折返散水（闭合转角草缝）。
    slab_grid(f, '西墙散水', (-1.05, 0.0), (0.0, 0.0), (0.0, 6.20), (-1.05, 6.20), 2, 10, skirt, SLATE, seed=3)
    band(f, '西墙散水牙', (-1.11, 0.0), (-1.11, 5.15), 0.11, rim, 0.72, '#959187')
    band(f, '西墙土缘', (-1.23, 0.0), (-1.23, 5.05), 0.12, soil, 0.58, '#6c5c4a')
    slab_grid(f, '西翼南折返散水', (-2.95, 5.15), (-1.05, 5.15), (-1.05, 6.20), (-2.95, 6.20), 3, 2, skirt, SLATE, seed=5)
    band(f, '西翼南散水牙', (-3.01, 5.09), (-1.05, 5.09), 0.11, rim, 0.72, '#959187')
    band(f, '西翼南土缘', (-3.13, 4.97), (-1.15, 4.97), 0.12, soil, 0.58, '#6c5c4a')

    # 2. 西翼外挑楼脚散水（x=-2.95..-1.95, y=6.20..11.44）。
    slab_grid(f, '西翼散水', (-2.95, 6.20), (-1.95, 6.20), (-1.95, d - 0.15), (-2.95, d - 0.15), 2, 9, skirt, SLATE, seed=7)
    band(f, '西翼散水牙', (-3.01, 5.15), (-3.01, d - 0.15), 0.11, rim, 0.72, '#959187')
    band(f, '西翼土缘', (-3.13, 5.05), (-3.13, d - 0.15), 0.12, soil, 0.58, '#6c5c4a')

    # 3. 北外廊中庭侧顺坡散水（x=4.65..40.95 和 48.65..65.45，宽 1.10 m）。
    for a, end, sd in ((4.65, 40.95, 11), (48.65, 65.45, 17)):
        nu = max(4, round((end - a) / 0.85))
        slab_grid(f, '北廊散水', (a, d), (end, d), (end, d + 1.10), (a, d + 1.10), nu, 2, skirt, SLATE, seed=sd)
        band(f, '北廊散水牙', (a, d + 1.16), (end, d + 1.16), 0.11, rim, 0.75, '#959187')
        band(f, '北廊土缘', (a, d + 1.28), (end, d + 1.28), 0.12, soil, 0.60, '#6c5c4a')

    # 4. 32 栋西连廊南接驳下方的顺坡铺装（与 33 栋 yard33 东缘自然相接，无重叠）。
    slab_grid(f, '西连廊接驳铺地', (-1.95, d - 0.15), (0.29, d - 0.15), (0.29, d + 2.82), (-1.95, d + 2.82), 4, 5, skirt, SLATE, seed=21)


def dorm32(m):
    m.site(
        'qilin-south-32',
        '启林南 32 栋 · 南向阳台、西退台翼、北中庭外廊与 33-32 连廊核心筒',
        (947.34585, 125.33317),
        pad='1159609637',
    )
    f = Local(m, B32)
    main_structure(f)
    south_facade(f)
    north_corridor(f)
    west_terrace_wing(f)
    west_bridge_closure(f)
    courtyard_core_tower(f)
    east_bridge(f)
    courtyard_ground(f)


def build(m):
    dorm32(m)

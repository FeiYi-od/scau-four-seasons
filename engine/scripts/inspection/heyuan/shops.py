# SPDX-License-Identifier: GPL-3.0-only
"""荷园首层门厅所见档口。以视频秒数归档，正面尺寸按柜台和门高估算。"""

from itertools import pairwise
from math import cos, pi, sin
from random import Random

import fire_cabinet
import menu_art
import posters
from common import box, glass, label, mat, mesh, rod
from hall import area


class _Front:
    """Local +u is right when facing a counter. +v goes into the counter."""

    def __init__(self, x, y, angle):
        self.x, self.y = x, y
        self.c, self.s = round(cos(angle)), round(sin(angle))
        self.angle = angle

    def p(self, u, v, z):
        return (self.x + self.c * u - self.s * v, self.y + self.s * u + self.c * v, z)

    def b(self, name, u, v, z, w, d, h, m, bevel=0):
        box(name, self.p(u, v, z), (w, d, h), m, bevel, (0, 0, self.angle))

    def pipe(self, name, start, end, r, m, n=12):
        rod(name, self.p(*start), self.p(*end), r, m, n)

    def sign(self, string, u, v, z, w, h, m):
        obj = label("档口字 · " + string, string, self.p(u, v, z), w, h, m, 0.0015)
        obj.rotation_euler.z += self.angle

    def print(self, name, u, v, z, pts, m):
        # Printed colour separations, facing outward. No footage is embedded.
        verts = [self.p(u + x, v, z + y) for x, y in pts]
        mesh(name, verts, [tuple(range(len(pts)))], m)

    def dot(self, u, v, z, w, h, m, n=20):
        self.print(
            "灯箱彩印",
            u,
            v,
            z,
            [(w * cos(i * 2 * pi / n), h * sin(i * 2 * pi / n)) for i in range(n)],
            m,
        )

    def number(self, u, v, z, digits, p):
        self.dot(u, v, z, 0.110, 0.110, p.white)
        self.dot(u, v - 0.001, z, 0.101, 0.101, p.green)
        self.sign(digits, u, v - 0.004, z, 0.061 * len(digits), 0.13, p.white)


class _Palette:
    def __init__(self):
        self.steel = mat("柜台拉丝钢", "#b2aea7", 0.28, 0.82, 0.06)
        self.edge = mat("档口镀铬", "#e3e3de", 0.18, 0.93)
        self.dark = mat("台脚与胶轮", "#282322", 0.54)
        self.white = mat("门厅白搪瓷", "#f5f4eb", 0.39)
        self.light = mat("餐厅灯箱", "#f8f4eb", 0.41, glow=0.72)
        self.blue = mat("冷柜背光", "#a9cefa", 0.38, glow=0.48)
        self.hot = mat("饮料柜灯槽", "#fbfcfb", 0.26, glow=2.9)
        self.glass = glass("门厅档口玻璃", "#91adac", 0.13, 0.12)
        self.amber = mat("收纳柜米杏", "#e3b288", 0.48, noise=0.04)
        self.cream = mat("台面浅木纹", "#e2d5c2", 0.45, noise=0.07)
        self.green = mat("窗口编号", "#177057", 0.48)
        self.red = mat("饮料柜烤漆", "#a5222c", 0.27, 0.18)
        self.tea = mat("冰柜橙红", "#cb5d2c", 0.32)
        self.rose = mat("菜单莓果", "#ba284c")
        self.peach = mat("果茶覆盆子", "#eb969a")
        self.lemon = mat("果茶与甜筒", "#f5cc2a")
        self.caramel = mat("蛋卷印刷线", "#ba771d")
        self.grape = mat("茶饮紫", "#553e6e")
        self.waffle = mat("煎蛋与酥皮", "#efb359")
        self.lettuce = mat("菜心", "#86a64d")
        self.soup = mat("深炒色", "#76311c")
        self.garnish = [self.lettuce, self.soup, self.waffle, self.tea, self.red]


def _plate(f, p, u, v, z, r, rng):
    """Printed dishes are modelled as a few concentric layers."""
    f.dot(u, v, z, r, r * 0.84, p.white)
    f.dot(u, v - 0.001, z, r * 0.86, r * 0.72, rng.choice(p.garnish))
    for i in range(11):
        a = i * 2.4
        s = i**0.5 * r * 0.19
        f.dot(
            u + cos(a) * s,
            v - 0.0013 - i * 0.00011,
            z + sin(a) * s * 0.81,
            r * rng.uniform(0.10, 0.30),
            r * rng.uniform(0.10, 0.24),
            rng.choice(p.garnish),
            7,
        )


def _cooler(f, p, u, v, shell, full):
    # 00:25, 00:30 and 10:15. Two door jambs, compressor, shelves and LEDs.
    f.b("冷柜背板", u, v + 0.612, 1.08, 1.13, 0.068, 1.99, shell, 0.012)
    f.b("冷柜背光", u, v + 0.57, 1.08, 1.03, 0.015, 1.54, p.blue)
    for side in (-1, 1):
        x = u + side * 0.54
        f.b("冷柜侧板", x, v + 0.28, 1.074, 0.051, 0.634, 1.99, shell, 0.006)
        f.b("柜内竖灯", x - side * 0.035, v + 0.044, 1.062, 0.014, 0.018, 1.54, p.hot)
        for y in (0.065, 0.539):
            f.pipe("柜脚", (x, v + y, 0), (x, v + y, 0.078), 0.023, p.dark)
        f.b("冷柜玻璃", u + side * 0.26, v, 1.06, 0.483, 0.012, 1.524, p.glass)
        f.b(
            "冷柜门挺",
            u + side * 0.014,
            v - 0.007,
            1.06,
            0.026,
            0.046,
            1.55,
            p.steel,
            0.003,
        )
        f.b(
            "冷柜拉手",
            u + side * 0.043,
            v - 0.048,
            1.12,
            0.021,
            0.036,
            0.45,
            p.edge,
            0.006,
        )
    f.b("压缩机仓", u, v + 0.27, 0.188, 1.07, 0.62, 0.224, shell, 0.01)
    for k in range(5):
        f.b("压缩机散热槽", u, v - 0.042, 0.13 + k * 0.024, 0.91, 0.005, 0.006, p.dark)
    f.b("冷柜灯箱", u, v + 0.28, 1.95, 1.07, 0.64, 0.236, shell, 0.008)
    f.b(
        "冷柜灯箱面",
        u,
        v - 0.042,
        1.95,
        1.024,
        0.006,
        0.192,
        p.blue if not full else shell,
    )
    if shell == p.tea:
        f.sign("潮流茶饮", u, v - 0.053, 1.95, 0.69, 0.112, p.hot)
    for i in range(5):
        z = 0.35 + 0.288 * i
        f.b("层架", u, v + 0.296, z, 1.026, 0.492, 0.015, p.white)
        if not full:
            continue
        # Only the first row is visible through the doors.
        rows = [p.green, p.rose, p.grape, p.lemon, p.tea]
        for j in range(10):
            x = u + (j - 4.5) * 0.097
            f.pipe(
                "冷饮",
                (x, v + 0.132, z + 0.008),
                (x, v + 0.132, z + 0.179),
                0.038,
                rows[(i + j // 5) % 5],
                10,
            )
            f.pipe(
                "瓶肩",
                (x, v + 0.132, z + 0.179),
                (x, v + 0.132, z + 0.209),
                0.018,
                p.white,
                8,
            )
            f.pipe(
                "瓶身横标",
                (x, v + 0.132, z + 0.066),
                (x, v + 0.132, z + 0.11),
                0.039,
                p.white,
                10,
            )


def _shop_right(p):
    # 00:23–26. The shop signs span separate closed windows 10 and 9.
    f = _Front(5.23, 5.20, -pi / 2)
    f.b("饮品柜踢脚", 0, 0.49, 0.07, 7.05, 0.72, 0.14, p.dark)
    f.b("饮品柜米色面", 0, 0.445, 0.424, 7.06, 0.85, 0.57, p.cream, 0.009)
    f.b("吧台侧板", 0, 0.35, 0.77, 7.08, 0.835, 0.235, p.cream, 0.007)
    f.b("饮品柜不锈钢台", 0, 0.38, 0.903, 7.11, 1.02, 0.044, p.edge, 0.009)
    f.b("饮品柜背墙", 0, 1.44, 1.86, 7.1, 0.08, 3.72, p.cream)
    for u in (-3.54, 0, 3.54):
        f.b("档口竖梃", u, 0.033, 1.82, 0.065, 0.107, 3.64, p.steel, 0.002)
    f.b("饮品窗口", 0, 0.111, 1.718, 7.018, 0.017, 0.49, p.glass)
    for i in range(8):
        x = (i - 3.5) * 0.879
        f.b("台面不锈钢柜扇", x, 0.076, 1.2, 0.868, 0.041, 0.549, p.steel, 0.004)
        # A pull handle near the central seam of each leaf pair.
        u = x + (0.298 if i % 2 == 0 else -0.298)
        for z in (1.144, 1.251):
            f.pipe("门把耳", (u, 0.056, z), (u, 0.016, z), 0.008, p.edge)
        f.pipe("门把", (u, 0.016, 1.144), (u, 0.016, 1.251), 0.009, p.edge)
    f.b("饮品窗口横梃", 0, 0.06, 1.49, 7.08, 0.06, 0.048, p.edge)
    f.number(-2.86, 0.012, 1.73, "10", p)
    f.number(-0.57, 0.012, 1.73, "9", p)
    f.b("饮品牌龙骨", 0, 0.31, 2.83, 7.13, 0.673, 1.75, p.steel, 0.017)
    for z in (2.225, 2.775):
        f.b("果饮灯片", 0, -0.033, z, 7.093, 0.017, 0.523, p.light)
    rng = Random(25)
    if posters.redraw_menu():
        menu_art.drink_bar(f, p)
    else:
        posters.place("fresh", f.p(-1.72, 0.016, 1.73), 1.38, 0.354, angle=f.angle)
        f.b("饮品窗口横画", 1.97, 0.026, 1.713, 1.92, 0.013, 0.36, p.soup)
        if not posters.place(
            "chicken", f.p(1.97, 0.018, 1.713), 1.916, 0.354, angle=f.angle
        ):
            f.sign("炸鸡", 2.45, 0.014, 1.705, 0.75, 0.288, p.waffle)
        if not posters.place(
            "drinks", f.p(0, -0.043, 2.775), 7.085, 0.518, angle=f.angle, glow=0.4
        ):
            f.sign("新起點", -0.04, -0.055, 2.77, 1.32, 0.342, p.dark)
            f.sign("水果奶茶", -1.438, -0.054, 2.795, 0.612, 0.159, p.rose)
        if not posters.place(
            "cups", f.p(0, -0.043, 2.225), 7.085, 0.518, angle=f.angle, glow=0.4
        ):
            f.sign("新起點", 3.081, -0.054, 2.299, 0.487, 0.119, p.dark)
            for j, x in enumerate(
                (-3.19, -2.95, -2.314, -2.08, -1.287, -0.82, 0.048, 0.663, 1.19, 2.055)
            ):
                ink = (p.waffle, p.rose, p.red, p.peach, p.caramel)[j % 5]
                k = rng.uniform(0.077, 0.152)
                f.print(
                    "果饮侧影",
                    x,
                    -0.047,
                    2.21,
                    [(-k, 0.184), (-k * 0.62, -0.18), (k * 0.62, -0.18), (k, 0.184)],
                    ink,
                )
                f.dot(x, -0.049, 2.395, k, 0.022, p.white)
                f.dot(x + 0.042, -0.051, 2.405, 0.038, 0.044, p.lemon)
            for x in (-3.11, -2.57, 2.77, 3.147):
                _plate(f, p, x, -0.045, 2.78, 0.208, rng)
    for i in range(4):
        u = (i - 1.5) * 1.78
        f.b(
            "横幅底色",
            u,
            -0.071,
            3.39,
            1.78,
            0.084,
            0.65,
            p.soup if i % 2 == 0 else p.dark,
        )
        if posters.place(
            ("cola_left", "combo", "cola_right", "plates")[i],
            f.p(u, -0.114, 3.39),
            1.775,
            0.645,
            angle=f.angle,
            glow=0.21,
        ):
            continue
        if i % 2 == 0:
            f.sign("可乐", u, -0.126, 3.442, 0.62, 0.261, p.white)
            for j in range(3):
                _plate(f, p, u + (j - 1) * 0.47, -0.12, 3.186, 0.127, rng)
        else:
            for j in range(8):
                _plate(
                    f,
                    p,
                    u + (j % 4 - 1.5) * 0.418,
                    -0.12,
                    3.24 + 0.295 * (j // 4),
                    rng.uniform(0.136, 0.18),
                    rng,
                )
    _cooler(f, p, 2.966, -0.817, p.white, False)


def _shop_left(p):
    # 00:28–33, 02:25, 10:15. Glass frontage at the left of the stair axis.
    f = _Front(-4.25, 6.49, pi / 2)
    clear = glass("冰店净透玻璃", "#89bfb9", 0.053, 0.045)
    decal = mat("橱窗白墨", "#fffef7", 0.32, glow=0.65)
    enamel = mat("冰店红台", "#ed2045", 0.29, glow=0.21)
    frost = mat("乳霜白墨", "#f8ffff", 0.45, glow=0.37)
    strip = mat("橱窗冷白光", "#e9f9ff", 0.23, glow=4.5)
    mint = mat("橱窗水绿", "#73b6a2", 0.38)
    cone = mat("蛋卷亮黄", "#ffdb21", 0.49, glow=0.26)
    for v in (0.32, 1.79):
        f.b("冷光横灯", 0.03, v, 2.30, 3.94, 0.071, 0.036, strip)
        area(
            "冰店照明",
            f.p(0.03, v, 2.24),
            f.p(0.03, v, 0.3),
            3.8,
            0.4,
            168,
            (0.87, 0.98, 1),
        )
    for u in (-1.99, 2.04):
        f.b("橱窗灯槽", u, 0.086, 1.20, 0.038, 0.022, 2.11, p.edge)
        f.b("橱窗灯带", u, 0.070, 1.20, 0.018, 0.009, 2.09, strip)
    for z in (0.052, 2.29):
        f.b("冰店横框", 0, 0, z, 4.22, 0.099, 0.103, p.steel, 0.003)
        f.b("冰店返回横框", 2.105, 1.816, z, 0.099, 3.56, 0.103, p.steel, 0.003)
    for u in (-2.05, -0.81, 0.39, 2.1):
        f.b("冰店镜钢边柱", u, 0, 1.174, 0.083, 0.086, 2.154, p.steel, 0.003)
    for u, span in ((-1.43, 1.15), (-0.21, 1.11), (1.245, 1.625)):
        f.b("橱窗玻璃", u, 0.006, 1.17, span, 0.011, 2.13, clear)
    for v in (0.91, 2.646):
        f.b("橱窗侧透", 2.098, v, 1.17, 0.012, 1.713, 2.13, clear)
        f.b("冰店返回立框", 2.108, v + 0.868, 1.172, 0.082, 0.049, 2.154, p.edge)
    for z in (1.01, 1.49):
        f.pipe("玻璃门拉手座", (-0.747, -0.027, z), (-0.747, -0.135, z), 0.013, p.edge)
    f.pipe("玻璃门拉手", (-0.747, -0.135, 0.96), (-0.747, -0.135, 1.54), 0.017, p.edge)
    f.number(-0.556, -0.012, 1.991, "11", p)
    # Large printed cone. Preserve the silhouette and lattice, omit people on the return panel.
    f.sign("NISSEI", 0.93, -0.015, 2.122, 0.465, 0.086, decal)
    f.sign("下课", 0.938, -0.021, 1.91, 0.635, 0.251, decal)
    f.sign("就要来一支", 1.635, -0.022, 1.962, 0.707, 0.123, decal)
    f.sign("冰淇淋", 1.635, -0.022, 1.801, 0.637, 0.15, decal)
    # 00:30 shows green film behind the lower right hand corner of the cone.
    f.print(
        "橱窗底膜",
        0.448,
        -0.007,
        0.111,
        [(0, 0), (1.564, 0), (1.564, 0.818), (0, 0.784)],
        mint,
    )
    for x, z in ((0.70, 1.54), (1.812, 0.991)):
        f.print(
            "橱窗星芒",
            x,
            -0.023,
            z,
            [
                (0, -0.123),
                (0.043, -0.04),
                (0.104, 0.015),
                (0.04, 0.055),
                (0.0, 0.143),
                (-0.038, 0.054),
                (-0.105, -0.01),
                (-0.04, -0.044),
            ],
            cone,
        )
    f.print(
        "橱窗乳白底",
        0.448,
        -0.011,
        0.115,
        [
            (0, 0),
            (1.02, 0.01),
            (1.18, 0.13),
            (1.402, 0.181),
            (1.333, 0.488),
            (1.485, 0.796),
            (1.271, 0.758),
            (0.47, 1.32),
            (0.29, 1.204),
            (0, 1.234),
        ],
        frost,
    )
    for i in range(3):
        f.dot(
            1.21,
            -0.014 - i * 0.0005,
            1.047 + 0.171 * i,
            0.526 - i * 0.105,
            0.211,
            frost,
            36,
        )
    f.print(
        "软冰尖",
        1.23,
        -0.017,
        1.451,
        [
            (-0.22, 0),
            (0.173, 0),
            (0.088, 0.084),
            (0.195, 0.178),
            (0.038, 0.162),
            (-0.103, 0.117),
        ],
        frost,
    )
    f.print(
        "蛋筒外轮廓",
        1.19,
        -0.020,
        0.313,
        [(-0.204, 0), (0.204, 0), (0.431, 0.708), (-0.431, 0.708)],
        p.caramel,
    )
    f.print(
        "蛋筒",
        1.19,
        -0.021,
        0.333,
        [(-0.185, 0), (0.185, 0), (0.402, 0.668), (-0.402, 0.668)],
        cone,
    )
    for i in range(4):
        for side in (-1, 1):
            x0 = 0.175 + i * 0.032
            x1 = 0.208 + i * 0.032
            f.pipe(
                "蛋筒压纹",
                (1.19 - side * x0, -0.023, 0.334 + i * 0.103),
                (1.19 + side * x1, -0.023, 0.437 + i * 0.103),
                0.006,
                p.caramel,
                8,
            )
    f.dot(1.19, -0.024, 1.012, 0.44, 0.037, p.caramel)
    f.dot(1.19, -0.025, 1.018, 0.42, 0.024, cone)
    f.dot(1.19, -0.024, 0.776, 0.349, 0.032, p.caramel)
    f.dot(1.19, -0.025, 0.782, 0.335, 0.023, cone)
    f.sign("NISSEI", 1.19, -0.031, 0.9, 0.607, 0.116, p.caramel)
    for z in (0.347, 0.528):
        f.dot(1.837, -0.014, z, 0.13, 0.063, decal)
        f.dot(1.837, -0.015, z, 0.082, 0.037, mint if z > 0.4 else p.waffle)
    f.b("饮料店背墙", 0.107, 3.485, 1.1875, 4.06, 0.099, 2.375, p.white)
    f.b("入口侧短墙", -2.05, 1.722, 1.17, 0.09, 3.454, 2.34, p.cream)
    for u in (-0.696, 0.518):
        _cooler(f, p, u, 2.681, p.red, True)
    f.b("甜品台", -1.389, 0.993, 0.452, 1.022, 1.494, 0.904, p.white, 0.015)
    f.b("甜品台钢边", -1.389, 0.993, 0.93, 1.062, 1.53, 0.055, p.steel, 0.012)
    # 00:19 and 00:30. From the main doors the red till is seen through
    # the clear panel, to the left of the large printed ice cream cone.
    f.b("收银台", -0.096, 0.682, 0.477, 1.132, 0.813, 0.954, enamel, 0.018)
    f.b("操作台面", -0.096, 0.682, 0.978, 1.154, 0.846, 0.048, p.edge, 0.009)
    f.b("收银红面", -0.096, 0.269, 0.683, 1.09, 0.013, 0.438, enamel, 0.003)
    f.b("收银台标牌", -0.096, 0.265, 0.301, 1.037, 0.009, 0.391, p.peach)
    for i in range(4):
        u = -0.479 + i * 0.25
        f.print(
            "冷饮杯",
            u,
            0.256,
            0.268,
            [(-0.059, -0.109), (0.059, -0.109), (0.081, 0.094), (-0.081, 0.094)],
            (p.rose, p.grape, p.white, p.lemon)[i],
        )
        f.dot(u, 0.254, 0.367, 0.085, 0.023, p.white)
    f.b("收银屏座", 0.175, 0.437, 1.075, 0.041, 0.056, 0.149, p.dark)
    f.b("收银屏", 0.175, 0.419, 1.187, 0.251, 0.055, 0.177, p.dark, 0.015)
    f.b("收银显示", 0.175, 0.389, 1.187, 0.222, 0.006, 0.147, p.blue)
    # The machine to the left has a narrow steel shelf below its nozzles.
    f.b("冰淇淋机", -1.42, 0.654, 1.463, 0.843, 0.685, 1.01, p.white, 0.01)
    f.b("制冷器面", -1.42, 0.299, 1.573, 0.546, 0.028, 0.355, p.dark, 0.009)
    for u in (-1.58, -1.42, -1.26):
        f.pipe("出料口", (u, 0.216, 1.416), (u, 0.216, 1.535), 0.029, p.steel)
        f.pipe("出料柄", (u, 0.21, 1.523), (u, 0.233, 1.724), 0.019, p.dark)
        f.pipe("出料座", (u, 0.215, 1.523), (u, 0.304, 1.523), 0.039, p.steel)
    f.b("沥水盘", -1.42, 0.238, 1.091, 0.702, 0.26, 0.044, p.steel, 0.007)
    for j in range(8):
        f.b("沥水槽", -1.42, 0.137 + j * 0.027, 1.114, 0.641, 0.011, 0.002, p.dark)
    # Stacked drinks, visible behind the till in the 00:30 lateral view.
    for row in range(3):
        z = 0.05 + 0.298 * row
        f.b("易拉罐托架", -0.16, 1.699, z, 0.95, 0.532, 0.055, p.white, 0.006)
        for i in range(8):
            u = -0.510 + i * 0.100
            f.pipe(
                "冰店罐饮",
                (u, 1.518, z + 0.028),
                (u, 1.518, z + 0.27),
                0.048,
                enamel if row != 1 else p.green,
            )
            f.pipe("罐标", (u, 1.518, z + 0.122), (u, 1.518, z + 0.173), 0.049, p.white)
    for u in (-0.58, 0.26):
        f.b("罐饮架脚", u, 1.664, 0.442, 0.031, 0.382, 0.884, p.steel)
    _cooler(f, p, -2.781, -0.609, p.tea, True)
    for u in (1.48, 1.982):
        for v in (-0.583, -0.139):
            f.pipe("小桌细腿", (u, v, 0), (u, v, 0.808), 0.014, p.steel)
        f.pipe("小桌拉杆", (u, -0.583, 0.191), (u, -0.139, 0.191), 0.011, p.steel)
    f.b("小桌面", 1.733, -0.368, 0.83, 0.578, 0.548, 0.044, p.steel, 0.008)
    f.b("记录册", 1.669, -0.489, 0.87, 0.283, 0.198, 0.034, p.white, 0.004)
    f.pipe("瓶", (1.84, -0.261, 0.854), (1.84, -0.261, 1.023), 0.034, mint)
    f.b("记录夹", 1.598, -0.392, 0.854, 0.326, 0.216, 0.004, p.grape)
    f.pipe("按压嘴", (1.84, -0.261, 1.073), (1.84, -0.323, 1.073), 0.009, p.white)
    f.pipe("泵头", (1.84, -0.261, 1.023), (1.84, -0.261, 1.071), 0.012, p.white)


def _cart(p):
    # 00:17, 00:27, 02:25. Tubular steel frame with two folded sheet trays.
    x, y = 4.53, 9.50
    wheel = mat("推车浅黄轮胎", "#f9e88a", 0.5, glow=0.17)
    tray = mat("推车冲压板", "#847e77", 0.31, 0.76, 0.045)
    for i in (-1, 1):
        u = x + i * 0.572
        for j in (-1, 1):
            v = y + j * 0.273
            rod(
                "推车竖管",
                (u, v, 0.12),
                (u, v, 0.937 if i == 1 else 0.659),
                0.016,
                p.steel,
            )
            rod("推车万向座", (u, v, 0.084), (u, v, 0.145), 0.031, p.steel)
            rod(
                "滚轮",
                (u - 0.031, v - 0.021, 0.052),
                (u - 0.031, v + 0.021, 0.052),
                0.052,
                wheel,
                28,
            )
            rod(
                "轮毂",
                (u - 0.031, v - 0.026, 0.052),
                (u - 0.031, v + 0.026, 0.052),
                0.022,
                p.steel,
            )
            for side in (-1, 1):
                a = v + 0.029 * side
                rod("叉片", (u, a, 0.102), (u - 0.031, a, 0.052), 0.011, p.edge)
            rod(
                "轮轴",
                (u - 0.031, v - 0.043, 0.052),
                (u - 0.031, v + 0.043, 0.052),
                0.007,
                p.steel,
            )
        if i == 1:
            box("推手", (u, y, 0.943), (0.043, 0.589, 0.024), p.steel, 0.008)
            for side in (-1, 1):
                v = y + side * 0.273
                rod("推手护圈", (u, v, 0.61), (u, v, 0.633), 0.018, p.dark, 16)
    for z in (0.144, 0.578):
        box("推车盛盘", (x, y, z), (1.152, 0.547, 0.014), tray, 0.004)
        for side in (-1, 1):
            box(
                "推车盘底筋",
                (x, y + 0.166 * side, z - 0.016),
                (1.107, 0.014, 0.021),
                tray,
                0.003,
            )
            for end in (-1, 1):
                rod(
                    "推车紧固件",
                    (x + 0.572 * side, y + 0.273 * end, z - 0.009),
                    (x + 0.572 * side, y + 0.273 * end, z + 0.04),
                    0.021,
                    p.steel,
                )
        for s in (-1, 1):
            box(
                "盘沿",
                (x, y + s * 0.266, z + 0.024),
                (1.134, 0.011, 0.044),
                p.steel,
                0.002,
            )
            box(
                "盘沿",
                (x + s * 0.566, y, z + 0.024),
                (0.011, 0.52, 0.044),
                p.steel,
                0.002,
            )


def _planter(p):
    # Painted three-panel cabinet and folding table, 00:17 and 02:20–25.
    box("花柜黑脚", (4.61, 13.26, 0.04), (3.83, 0.442, 0.08), p.dark)
    for i in range(3):
        box(
            "花柜",
            (3.30 + i * 1.31, 13.26, 0.491),
            (1.304, 0.562, 0.854),
            p.amber,
            0.004,
        )
    box("花柜白边", (4.61, 13.26, 1.01), (3.946, 0.574, 0.196), p.white, 0.005)
    box("花土", (4.61, 13.26, 1.11), (3.849, 0.502, 0.025), p.dark)
    rng = Random(140)
    for color in ("#427435", "#73913e", "#376531", "#799c3c", "#b8ba5b"):
        verts, faces = [], []
        for i in range(113):
            u, v = rng.uniform(2.73, 6.48), rng.uniform(13.06, 13.46)
            a, d, h = (
                rng.uniform(0, 2 * pi),
                rng.uniform(0.064, 0.184),
                rng.uniform(0.087, 0.267),
            )
            x, y = cos(a), sin(a)
            w = rng.uniform(0.017, 0.044)
            k = len(verts)
            for t, r, q in (
                (0, 0, 0),
                (0.45, -w, 0.87),
                (0.46, 0, 0.78),
                (0.45, w, 0.87),
                (1, 0, 0.56),
            ):
                verts.append(
                    (u + t * d * x - r * y, v + t * d * y + r * x, 1.113 + h * q)
                )
            faces.extend([(k, k + 1, k + 4, k + 2), (k, k + 2, k + 4, k + 3)])
        mesh("花柜绿植", verts, faces, mat("花柜叶" + color, color, 0.5, noise=0.11))
    box("折叠桌", (3.22, 12.526, 0.799), (1.138, 0.61, 0.045), p.cream, 0.005)
    for x in (2.777, 3.663):
        for s in (-1, 1):
            pts = [
                (x, 12.526 + s * v, z)
                for v, z in (
                    (0.209, 0),
                    (0.209, 0.088),
                    (0.016, 0.356),
                    (0.016, 0.568),
                    (0.214, 0.781),
                )
            ]
            for a, b in pairwise(pts):
                rod("桌脚", a, b, 0.015, p.steel)
    for x in (2.90, 3.51):
        rod("汤桶", (x, 12.494, 0.822), (x, 12.494, 1.171), 0.137, p.steel, 32)
        rod("盖沿", (x, 12.494, 1.171), (x, 12.494, 1.194), 0.144, p.edge, 32)
        box("桶把", (x, 12.494, 1.209), (0.082, 0.032, 0.031), p.dark, 0.008)
    box("桌卡", (3.198, 12.253, 0.957), (0.238, 0.019, 0.268), p.peach, 0.002)


def _reader(f, p, x):
    """The dark screens in 00:32 hang from the sill, leaving the counter clear."""
    polymer = mat("自选读卡器 · 哑光外壳", "#21252c", 0.36, 0.07, 0.046)
    lcd = mat("自选读卡器 · 蓝灰屏", "#50678b", 0.231, 0.19, glow=0.098)
    glassface = mat("自选读卡器 · 镜框", "#101720", 0.171, 0.262)
    f.b("悬架底板", x, 0.017, 1.367, 0.226, 0.102, 0.016, p.steel)
    f.b("悬架短颈", x, 0.021, 1.309, 0.049, 0.045, 0.117, p.steel)
    f.b("读卡机壳", x, -0.041, 1.259, 0.246, 0.085, 0.171, polymer, 0.007)
    f.b("读卡机框", x, -0.085, 1.26, 0.231, 0.006, 0.159, glassface, 0.002)
    f.b("自选读卡屏", x - 0.018, -0.089, 1.275, 0.165, 0.005, 0.092, lcd, 0.002)
    f.b("刷卡凹口", x - 0.018, -0.089, 1.205, 0.167, 0.004, 0.009, polymer)
    f.b("读卡指示", x + 0.089, -0.09, 1.305, 0.019, 0.005, 0.008, p.lettuce)
    for j in range(2):
        f.b(
            "侧键",
            x + 0.089,
            -0.09,
            1.275 - 0.023 * j,
            0.022,
            0.006,
            0.013,
            p.steel,
            0.001,
        )


def _rear_base(f, p, x):
    # 00:32–33. Narrow foot joint, white tiled face and projecting black nosing.
    grout = mat("门厅档口 · 瓷缝", "#c9c8c0", 0.51)
    stone = mat("门厅档口 · 黑台板", "#221f21", 0.247, 0.069, 0.112)
    f.b("后档口矮墙", x, 0.302, 0.421, 4.58, 0.664, 0.842, grout)
    for j in range(8):
        for k in range(2):
            f.b(
                "前墙釉砖",
                x + (j - 3.5) * 0.571,
                -0.035,
                0.209 + k * 0.415,
                0.568,
                0.01,
                0.412,
                p.white,
                0.001,
            )
    f.b("前墙底缝", x, -0.04, 0.009, 4.576, 0.005, 0.017, p.steel)
    f.b("后档口台板", x, 0.245, 0.904, 4.624, 0.886, 0.124, stone, 0.009)
    f.b("台板下沿", x, -0.181, 0.849, 4.597, 0.034, 0.023, p.dark, 0.002)
    f.b("内缘挡水", x, 0.631, 0.998, 4.565, 0.034, 0.063, stone, 0.003)
    if x > -8:
        # Three white lines bend around the left corner below the self-service sill.
        for j in range(3):
            h = 0.715 + 0.041 * j
            pts = [
                (x - 2.252 + 0.03 * j, -0.06, 1.94),
                (x - 2.252 + 0.03 * j, -0.06, h + 0.046),
                (x - 2.239 + 0.03 * j, -0.06, h + 0.014),
                (x - 2.209 + 0.03 * j, -0.06, h),
                (x - 1.31, -0.06, h + 0.015),
                (x + 2.232, -0.06, h),
            ]
            for a, b in pairwise(pts):
                f.pipe("墙面线管", a, b, 0.012, p.white, 8)
        for dx in (-1.93, -0.66, 0.66, 1.94):
            f.b("管束扣", x + dx, -0.061, 0.765, 0.023, 0.049, 0.142, p.steel, 0.002)


def _rear_frames(f, p, x):
    # Four shuttered noodle sections, then three wider self-service bays.
    n = 4 if x < -8 else 3
    pitch = 4.438 / n
    frame = mat("后档口 · 阳极铝", "#b3b8b4", 0.318, 0.47, 0.034)
    shutter = mat("后档口 · 不锈钢滑板", "#a5aaa5", 0.37, 0.55, 0.086)
    seal = mat("后档口 · 压条", "#465052", 0.56)
    for j in range(n + 1):
        a = x - 2.219 + j * pitch
        f.b("后档口竖梃", a, 0.073, 1.428, 0.05, 0.135, 0.924, frame, 0.003)
        f.b("玻璃胶缝", a, 0.002, 1.649, 0.019, 0.009, 0.459, seal)
    f.b("后档口横梁", x, 0.032, 1.389, 4.478, 0.101, 0.055, frame, 0.003)
    f.b("梁底压线", x, -0.018, 1.369, 4.474, 0.009, 0.008, p.edge)
    f.b("内槽上框", x, 0.032, 1.872, 4.478, 0.098, 0.037, frame)
    for i in range(n):
        u = x + (i - (n - 1) / 2) * pitch
        f.b("后档口玻璃", u, 0.062, 1.635, pitch - 0.05, 0.013, 0.437, p.glass)
        f.b("玻璃槽", u, 0.058, 1.421, pitch - 0.05, 0.022, 0.01, seal)
        if n == 4:
            f.b("滑道下框", u, 0.019, 0.974, pitch - 0.05, 0.05, 0.016, frame)
            for s in (-1, 1):
                a = u + s * 0.251 * pitch
                f.b(
                    "闭合挡板",
                    a,
                    0.012,
                    1.169,
                    pitch * 0.5 - 0.035,
                    0.025,
                    0.38,
                    shutter,
                    0.003,
                )
                f.b(
                    "挡板折边",
                    a,
                    0.001,
                    0.996,
                    pitch * 0.5 - 0.047,
                    0.012,
                    0.012,
                    p.edge,
                )
                f.b("挡板拉片", a, -0.028, 1.298, 0.109, 0.014, 0.012, p.edge, 0.002)
                for d in (-0.047, 0.047):
                    f.b("拉片端脚", a + d, -0.012, 1.298, 0.011, 0.029, 0.012, p.steel)
        else:
            for s in (-1, 1):
                _reader(f, p, u + s * (pitch / 2 - 0.166))
            if i < 2:
                f.number(u, -0.011, 1.665, str(5 + i), p)
            # Only the two clearly visible labels and shallow metal pan rims.
            for d in (-0.32, 0.32):
                f.b("自选餐盆", u + d, 0.358, 0.99, 0.533, 0.425, 0.047, shutter, 0.004)
                f.b(
                    "自选餐盆折边",
                    u + d,
                    0.358,
                    1.017,
                    0.546,
                    0.44,
                    0.01,
                    p.edge,
                    0.002,
                )
                f.b("自选餐盆内沿", u + d, 0.358, 1.023, 0.512, 0.399, 0.003, shutter)
        # Neutral stock cards on the inside of the glass, no invented pricing.
        f.b("窗内纸卡", u + 0.323, 0.097, 1.521, 0.164, 0.009, 0.206, p.white)
        f.b(
            "纸卡题条",
            u + 0.323,
            0.091,
            1.578,
            0.139,
            0.004,
            0.031,
            p.peach if n == 4 else p.steel,
        )
        f.b("纸卡底夹", u + 0.323, 0.105, 1.423, 0.18, 0.068, 0.013, frame)


def _rear(p):
    # Visible between stair flights at 00:18, backed by views at 00:31–33.
    f = _Front(0, 23.8, 0)
    rng = Random(33)
    for x, title in ((-11.64, "重庆小面"), (-6.47, "精品自选")):
        f.b("后档口墙", x, 0.744, 1.798, 4.58, 0.122, 3.596, p.white)
        _rear_base(f, p, x)
        f.b("后档口吊楣", x, 0.297, 2.652, 4.58, 0.687, 1.528, p.white, 0.009)
        f.b("后档口背光", x, -0.076, 2.23, 4.564, 0.078, 0.597, p.light)
        if posters.redraw_menu():
            menu_art.rear_counter(f, p, x)
        real = posters.redraw_menu() or posters.place(
            "buffet" if x > -8 else "noodles",
            f.p(x, -0.116, 2.23),
            4.557,
            0.596,
            glow=0.36,
        )
        if x > -8 and not real:
            f.sign(title, x - 0.62, -0.126, 2.22, 2.297, 0.374, p.rose)
            for i in range(6):
                _plate(
                    f,
                    p,
                    x + 1.013 + 0.424 * (i % 3),
                    -0.12,
                    2.10 + 0.259 * (i // 3),
                    0.138,
                    rng,
                )
        elif x <= -8:
            for j, dish in enumerate(("肠粉", "汤粉面", title, "鲜肉云吞")):
                if not real:
                    f.sign(
                        dish,
                        x + (j - 1.5) * 1.1,
                        -0.126,
                        2.22,
                        0.22 * len(dish),
                        0.252,
                        p.rose,
                    )
                if not posters.redraw_menu():
                    _plate(f, p, x + (j - 1.5) * 1.1, -0.118, 2.989, 0.29, rng)
                f.number(x + (j - 1.5) * 1.1, -0.011, 1.665, str(j + 1), p)
        _rear_frames(f, p, x)
    # 00:18, 00:30. The nearer column hides a cabinet in the rear plane.
    # Mount it to the front of the column and leave the masonry between stalls.
    f.b("后档口间墙", -9.055, 0.288, 1.98, 0.59, 0.744, 3.96, p.white)
    for x in (-9.32, 9.32):
        fire_cabinet.install("lobby", x, 19.805)
    _rear_service(p)


def _fan(p):
    # 00:18. The visible fan underneath the stair is mounted high on the wall.
    f = _Front(7.1, 23.79, 0)
    wire = mat("风扇钢丝", "#4a4b45", 0.31, 0.76)
    f.b("扇座", 0, -0.065, 2.334, 0.175, 0.123, 0.33, p.dark, 0.013)
    f.pipe("摇头轴", (0, -0.10, 2.431), (0, -0.32, 2.633), 0.047, p.steel)
    f.pipe("风扇电机", (0, -0.32, 2.643), (0, -0.524, 2.643), 0.121, p.dark, 24)
    f.pipe("落线", (0, -0.01, 2.319), (0, -0.01, 1.544), 0.006, p.dark)
    f.b("风扇开关", 0, -0.031, 1.47, 0.197, 0.062, 0.16, p.white, 0.009)
    f.b("风速旋钮", 0, -0.065, 1.47, 0.114, 0.027, 0.08, p.dark, 0.008)
    for i in range(3):
        t = i * 2 * pi / 3 + 0.32
        blade = [
            (0.033, -0.023),
            (0.192, -0.09),
            (0.303, -0.081),
            (0.333, 0),
            (0.301, 0.083),
            (0.183, 0.083),
            (0.042, 0.033),
        ]
        f.print(
            "扇叶",
            0,
            -0.494,
            2.643,
            [(a * cos(t) - b * sin(t), a * sin(t) + b * cos(t)) for a, b in blade],
            p.dark,
        )

    def grille(t, r, v):
        return (r * cos(t), v, 2.643 + r * sin(t))

    for r, v in ((0.36, -0.427), (0.36, -0.552), (0.246, -0.581), (0.124, -0.595)):
        for i in range(28):
            f.pipe(
                "扇罩环",
                grille(i * pi / 14, r, v),
                grille((i + 1) * pi / 14, r, v),
                0.006,
                wire,
                6,
            )
    for i in range(24):
        t = i * pi / 12
        f.pipe(
            "扇罩丝", grille(t, 0.066, -0.603), grille(t, 0.36, -0.552), 0.0035, wire, 6
        )
        f.pipe(
            "扇罩边", grille(t, 0.36, -0.552), grille(t, 0.36, -0.427), 0.0035, wire, 6
        )
    f.pipe("扇罩心", (0, -0.591, 2.643), (0, -0.616, 2.643), 0.083, p.dark, 20)


def _rear_service(p):
    # The right counter is closer than the row of shutters on the left.
    # Its green shelf and bright amber header remain visible past the planter.
    _fan(p)
    gray = mat("立柜冷灰", "#898f96", 0.42, 0.25, 0.041)
    lime = mat("后档黄柜", "#efd127", 0.37, glow=0.12)
    header = mat("黄柜灯眉", "#ffb630", 0.28, glow=1.23)
    black = mat("小屏", "#263140", 0.27, 0.23)
    wall = _Front(0, 23.8, 0)
    wall.b("挂扇背墙", 7.23, 0.108, 2.015, 5.62, 0.212, 4.03, p.white)
    wall.b("不锈钢储藏柜", 9.126, -0.415, 1.013, 1.374, 0.824, 2.021, p.steel, 0.013)
    wall.b("柜门", 9.126, -0.833, 1.039, 1.307, 0.026, 1.937, gray, 0.005)
    wall.b("红色提示牌", 8.974, -0.852, 1.464, 0.531, 0.009, 0.213, p.red)
    wall.b("金属立柜拉手", 9.653, -0.872, 1.161, 0.026, 0.049, 0.278, p.edge, 0.004)
    f = _Front(11.918, 21.54, 0)
    f.b("黄柜背墙", 0.754, 0.876, 1.798, 4.27, 0.206, 3.596, p.white)
    f.b("黄柜配电箱", -0.545, 0.637, 3.151, 0.907, 0.258, 0.636, gray, 0.012)
    f.b("黄柜上柜", 0.36, 0.651, 3.05, 0.873, 0.21, 0.406, black, 0.015)
    f.pipe("后柜配线管", (-0.558, 0.63, 3.47), (-0.558, 0.63, 3.59), 0.041, p.white)
    f.b("柜台地脚", 0, 0.314, 0.053, 2.51, 0.627, 0.10, p.dark)
    f.b("黄柜基座", 0, 0.315, 0.512, 2.595, 0.644, 0.827, lime, 0.013)
    f.b("黄柜台板", 0, 0.29, 0.949, 2.66, 0.816, 0.061, p.edge, 0.009)
    f.b("柜面百叶", 0.349, -0.016, 0.519, 1.328, 0.028, 0.598, p.white, 0.003)
    for i in range(5):
        f.b("柜面散热孔", 0.646, -0.036, 0.304 + 0.077 * i, 0.503, 0.013, 0.015, gray)
    f.b("黄柜玻璃柜框", 0, 0.414, 1.973, 2.718, 0.553, 1.25, p.steel, 0.014)
    f.b("柜内绿衬", 0, 0.125, 1.841, 2.56, 0.037, 0.858, p.green)
    f.b("黄柜灯眉", 0, 0.112, 2.405, 2.614, 0.077, 0.214, header, 0.006)
    f.b("柜下灯条", 0, 0.09, 1.413, 2.594, 0.044, 0.068, lime)
    # Letterforms are too distant to resolve. Preserve the coloured blocks only.
    for i in range(3):
        f.b(
            "灯眉色块",
            (i - 1) * 0.67,
            0.069,
            2.405,
            0.515,
            0.005,
            0.108,
            p.red if i == 1 else p.soup,
        )
    for i in range(3):
        z = 1.584 + i * 0.23
        f.b("后档置物架", 0, 0.01, z, 2.552, 0.185, 0.023, p.steel)
        for j in range(20):
            u = (j - 9.5) * 0.123
            f.pipe(
                "柜内饮品",
                (u, 0.021, z + 0.012),
                (u, 0.021, z + 0.161),
                0.043,
                (p.tea, p.waffle, p.lemon)[(i + j // 6) % 3],
                10,
            )
            f.pipe(
                "柜内瓶盖",
                (u, 0.021, z + 0.161),
                (u, 0.021, z + 0.186),
                0.031,
                p.red,
                8,
            )
    f.b("后档亮窗", 0, -0.092, 1.871, 2.55, 0.009, 0.806, p.glass)
    f.b("后档灯带", 0, 0.0, 2.263, 2.56, 0.17, 0.026, p.hot)
    area(
        "后档冷柜灯",
        f.p(0, -0.064, 2.243),
        f.p(0, 0.013, 1.5),
        2.25,
        0.093,
        58,
        (1, 0.82, 0.61),
    )
    # 00:18, 00:25. Adjacent tall grey unit, two small screens on the left.
    f.b("金属立柜", 2.226, 0.237, 1.222, 1.351, 0.951, 2.438, gray, 0.014)
    f.b("立柜内门", 2.226, -0.253, 1.231, 1.226, 0.032, 2.264, p.steel, 0.008)
    f.b("立柜视口", 2.454, -0.274, 1.804, 0.342, 0.019, 0.51, black, 0.002)
    f.b("柜门拉手", 1.741, -0.293, 1.135, 0.037, 0.063, 0.287, p.edge, 0.006)
    f.b("立柜铭牌", 1.858, -0.274, 1.923, 0.162, 0.01, 0.112, p.red)
    for z in (2.795, 3.322):
        f.b("后墙小屏幕", -1.923, 0.733, z, 0.931, 0.081, 0.498, p.dark, 0.016)
        f.b("后墙屏幕玻璃", -1.923, 0.684, z, 0.879, 0.023, 0.443, black)
    f.b("小屏背板", -1.924, 0.873, 2.78, 1.082, 0.2, 1.632, p.white)


def build():
    palette = _Palette()
    _shop_left(palette)
    _shop_right(palette)
    _cart(palette)
    _planter(palette)
    _rear(palette)

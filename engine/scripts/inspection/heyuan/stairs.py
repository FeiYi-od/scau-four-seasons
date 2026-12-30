# SPDX-License-Identifier: GPL-3.0-only
"""荷园中庭。坐标单位米，入口地坪为零，+Y 沿入口轴走向楼梯。

00:16–28 立面、02:25–30 首段踏步、05:00–50 转向和栏杆、
09:35–10:00 上层平台。米数依现场人高、踏步与栏间距估算。
"""

import itertools
from math import atan2, cos, hypot, pi, sin
from random import Random

import menu_art
import posters
from common import box, label, mat, mesh, rod

LEVEL = 4.80
HALF = LEVEL / 2
COUNT = 15
STEP = HALF / COUNT
RUN = 4.20
GO = RUN / COUNT
MID = 2.40
INNER = 17.00
FRONT = 14.20
BACK = 19.80
OUTER = MID + RUN


class _Batch:
    """同一部位同一材质的瓷砖嵌缝、铜线与细小接头合批。"""

    def __init__(self):
        self.items = {}

    def add(self, name, m, points, faces):
        verts, polys = self.items.setdefault((name, m), ([], []))
        start = len(verts)
        verts.extend(points)
        polys.extend(tuple(start + i for i in f) for f in faces)

    def brick(self, name, m, x, y, z, dx, dy, dz, slope=0.0):
        points = [
            (x + a * dx / 2, y + b * dy / 2, z + c * dz / 2 + a * slope * dx / 2)
            for c in (-1, 1)
            for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1))
        ]
        self.add(
            name,
            m,
            points,
            [
                (0, 3, 2, 1),
                (4, 5, 6, 7),
                (0, 1, 5, 4),
                (1, 2, 6, 5),
                (2, 3, 7, 6),
                (3, 0, 4, 7),
            ],
        )

    def finish(self):
        for (name, m), (verts, faces) in self.items.items():
            mesh(name, verts, faces, m)


def _flight(batch, p, origin, sign):
    # 00:18 共十五级，第七级后有白柱内收。首段朝 +Y，侧段沿 ±X。
    x, y, z = origin
    width = 2.80 if sign else 4.80
    half = width / 2
    cross_section = [(0, -0.37)]
    for i in range(COUNT):
        cross_section.extend(
            [(i * GO, (i + 1) * STEP - 0.024), ((i + 1) * GO, (i + 1) * STEP - 0.024)]
        )
    cross_section.append((RUN, HALF - 0.37))

    def world(s, t, h):
        return (x + sign * s, y + sign * t, z + h) if sign else (x - t, y + s, z + h)

    def dims(length, breadth, height):
        return (length, breadth, height) if sign else (breadth, length, height)

    coords = [world(s, t, h) for t in (-half, half) for s, h in cross_section]
    k = len(cross_section)
    faces = [tuple(reversed(range(k))), tuple(range(k, k * 2))]
    for i in range(k):
        j = (i + 1) % k
        faces.append((i, j, k + j, k + i))
    mesh("折返梯 · 梯板", coords, faces, p["porcelain"])
    for i in range(COUNT):
        d = i * GO
        top = (i + 1) * STEP
        box(
            "防滑踏面",
            world(d + GO / 2 - 0.004, 0, top - 0.012),
            dims(GO + 0.007, width, 0.024),
            p["steps"][i % 3],
            0.002,
        )
        for delta in (0.009, 0.019, 0.029):
            batch.brick(
                "踏面三道防滑槽",
                p["groove"],
                *world(d + delta, 0, top + 0.0002),
                *dims(0.0038, width - 0.028, 0.00065),
            )
        batch.brick(
            "踏鼻灰缝",
            p["groove"],
            *world(d - 0.0083, 0, top - 0.019),
            *dims(0.001, width - 0.008, 0.005),
        )
        for j in range(-3 if not sign else -1, 4 if not sign else 2):
            off = j * 0.64
            batch.brick(
                "踏步砖竖缝",
                p["joint"],
                *world(d - 0.0004, off, top - 0.091),
                *dims(0.001, 0.003, STEP - 0.024),
            )
            batch.brick(
                "踏步砖平缝",
                p["joint"],
                *world(d + GO / 2, off, top + 0.0003),
                *dims(GO, 0.003, 0.0007),
            )


def _tile_pad(batch, p, x, y, z, w, d, nx, ny):
    box("平台 · 白砖包边", (x, y, z - 0.255), (w, d, 0.51), p["porcelain"], 0.008)
    for j in range(1, nx):
        batch.brick(
            "平台浅灰缝",
            p["joint"],
            x - w / 2 + j * w / nx,
            y,
            z + 0.0001,
            0.003,
            d,
            0.0006,
        )
    for j in range(1, ny):
        batch.brick(
            "平台浅灰缝",
            p["joint"],
            x,
            y - d / 2 + j * d / ny,
            z + 0.0001,
            w,
            0.003,
            0.0006,
        )


def _slope(name, a, b, width, height, material, bevel=0.004):
    x, y, z = a
    u, v, h = b
    length = hypot(u - x, v - y)
    box(
        name,
        ((x + u) / 2, (y + v) / 2, (z + h) / 2),
        (hypot(length, h - z), width, height),
        material,
        bevel,
        (0, -atan2(h - z, length), atan2(v - y, u - x)),
    )


def _rail(p, points):
    # 05:00，横档是粉白色方管，转折连续，有深色踢脚。
    for i, (a, b) in enumerate(itertools.pairwise(points)):
        x, y, z = a
        u, v, h = b
        n = max(1, round(hypot(u - x, v - y) / 1.35))
        for j in range(n + int(i == len(points) - 2)):
            t = j / n
            xx, yy, zz = x + t * (u - x), y + t * (v - y), z + t * (h - z)
            box(
                "栏杆 · 方管立柱",
                (xx, yy, zz + 0.557),
                (0.040, 0.040, 1.024),
                p["pipe"],
                0.004,
            )
            box(
                "栏杆 · 法兰",
                (xx, yy, zz + 0.093),
                (0.078, 0.078, 0.016),
                p["pipe"],
                0.002,
            )
        for offset, thickness in ((0.44, 0.026), (0.755, 0.026), (1.073, 0.051)):
            _slope(
                "回转横栏",
                (x, y, z + offset),
                (u, v, h + offset),
                thickness,
                thickness,
                p["pipe"],
            )
        _slope("栏下收边", (x, y, z + 0.032), (u, v, h + 0.032), 0.14, 0.11, p["skirt"])
        _slope(
            "栏下米色侧梁",
            (x, y, z - 0.23),
            (u, v, h - 0.23),
            0.144,
            0.507,
            p["porcelain"],
        )


def _spandrel(p, a, b):
    # 02:30 和 00:28 可见粉色实心栏板，带浅浮雕山形线和近白色压顶。
    x, y, z = a
    u, v, h = b
    for base, top, width, name, material in (
        (-0.46, 0.085, 0.164, "实心梯梁", p["porcelain"]),
        (0.085, 0.18, 0.164, "深色踢脚", p["skirt"]),
        (0.18, 1.016, 0.114, "粉色栏板", p["rose"]),
        (1.016, 1.082, 0.165, "栏板瓷帽", p["pipe"]),
    ):

        def xy(t, side, dz):
            return (
                x + t * (u - x) + (side if u == x else 0),
                y + t * (v - y) + (side if u != x else 0),
                z + t * (h - z) + dz,
            )

        coords = [
            xy(t, s, dz)
            for dz in (base, top)
            for t, s in (
                (0, -width / 2),
                (1, -width / 2),
                (1, width / 2),
                (0, width / 2),
            )
        ]
        faces = [
            (0, 3, 2, 1),
            (4, 5, 6, 7),
            (0, 1, 5, 4),
            (1, 2, 6, 5),
            (2, 3, 7, 6),
            (3, 0, 4, 7),
        ]
        if u < x or v > y:
            faces = [tuple(reversed(f)) for f in faces]
        mesh(name, coords, faces, material, 0.003)
    for k in range(2):

        def trace(t, k=k):
            return xy(
                t,
                -0.058 if u != x or x > 0 else 0.058,
                0.43 + 0.09 * k + 0.085 * sin(2 * pi * t * 1.65 + k * 0.62),
            )

        for j in range(20):
            rod(
                "栏板浅浮雕",
                trace(j / 20),
                trace((j + 1) / 20),
                0.003,
                p["rose_line"],
                6,
            )


def _lamp(batch, p, x, y, z, on):
    # 00:18。每翼平台三盏，斜段五盏；有几盏未亮。
    rod("灯笼挂线", (x, y, z), (x, y, z - 0.16), 0.004, p["joint"], 7)
    rod("灯笼顶座", (x, y, z - 0.16), (x, y, z - 0.13), 0.053, p["metal"], 14)
    center = z - 0.234
    verts, faces = [], []
    for i in range(9):
        theta = -1.30 + i * 0.325
        for j in range(36):
            angle = j * pi / 18
            radial = 0.148 * cos(theta) * (0.93 if j % 3 == 0 else 1)
            verts.append(
                (
                    x + radial * cos(angle),
                    y + radial * sin(angle),
                    center + 0.091 * sin(theta),
                )
            )
            if i:
                a = (i - 1) * 36 + j
                b = (i - 1) * 36 + (j + 1) % 36
                faces.append((a, b, b + 36, a + 36))
    faces.extend((tuple(reversed(range(36))), tuple(range(288, 324))))
    batch.add("琥珀灯笼", p["gold" if on else "unlit"], verts, faces)
    for i in range(3):
        zz = center - 0.105 - i * 0.025
        rod(
            "灯笼分层下座",
            (x, y, zz),
            (x, y, zz + 0.019),
            0.081 - 0.011 * i,
            p["lit" if on else "metal"],
            16,
        )
    rod(
        "灯笼穗带",
        (x, y, center - 0.155),
        (x, y, center - 0.227),
        0.004,
        p["tassel"],
        6,
    )
    rod(
        "灯笼垂穗",
        (x, y, center - 0.227),
        (x, y, center - 0.362),
        0.009,
        p["tassel"],
        8,
    )


def _menu(batch, p):
    # Optional print layouts share the original lightbox and freestanding frame.
    ink = mat("餐牌 · 印墨", "#4C413D", 0.58)
    sheet = mat("餐牌 · 灯箱白", "#F6F9FC", 0.45, glow=0.64)
    colors = [
        mat("餐牌 · 色块" + str(i), code, 0.58, glow=0.24)
        for i, code in enumerate(
            (
                "#92432B",
                "#BD5127",
                "#802527",
                "#E9A63B",
                "#C38B37",
                "#8BA040",
                "#58833C",
                "#ECD9AF",
                "#FFF2C5",
                "#ACBACB",
            )
        )
    ]
    rng = Random(18)

    def disc(x, y, z, w, h, m, n=14):
        vertices = [
            (x + w * cos(2 * pi * i / n), y, z + h * sin(2 * pi * i / n))
            for i in range(n)
        ]
        order = tuple(reversed(range(n))) if y < 15 else tuple(range(n))
        batch.add("餐牌图案", m, vertices, [order])

    def dish(x, y, z, r, palette):
        dy = 1 if y < 15 else -1
        disc(x, y, z, r, r * 0.72, ink, 27)
        disc(x, y + dy * 0.001, z, r * 0.94, r * 0.686, colors[9], 27)
        disc(x, y + dy * 0.002, z, r * 0.875, r * 0.640, colors[7], 20)
        for i in range(37):
            theta = rng.random() * 2 * pi
            d = rng.random() ** 0.5 * r * 0.75
            disc(
                x + d * cos(theta),
                y + dy * (0.003 + i * 0.00011),
                z + 0.7 * d * sin(theta),
                rng.uniform(0.07, 0.20) * r,
                rng.uniform(0.04, 0.17) * r,
                colors[rng.choice(palette)],
                7,
            )

    box("半层 · 灯箱衬板", (0, 19.704, 4.547), (4.79, 0.158, 4.28), p["backing"], 0.006)
    for x in (-2.2, 0, 2.2):
        box("半层 · 龙骨", (x, 19.593, 4.552), (0.066, 0.085, 4.30), p["pipe"], 0.003)
    box("二楼菜单 · 框", (0, 19.512, 4.95), (3.78, 0.115, 2.97), p["metal"], 0.014)
    box("二楼菜单 · 灯箱", (0, 19.449, 4.95), (3.74, 0.016, 2.924), sheet, 0.003)
    palettes = [
        (0, 5, 7, 8),
        (3, 4, 4, 1),
        (3, 5, 6, 8),
        (0, 1, 2, 0),
        (3, 4, 7, 4),
        (6, 2, 7, 8),
    ]
    if posters.redraw_menu():
        menu_art.stair_board()
    elif posters.place("stairmenu", (0, 19.439, 5.308), 3.736, 2.201, glow=0.63):
        posters.place("lotus", (-1.477, 19.439, 3.849), 0.782, 0.71, glow=0.63)
        posters.place("lower", (0.772, 19.439, 3.849), 2.192, 0.71, glow=0.63)
    else:
        for row, (z, xs) in enumerate(
            [
                (6.136, [-1.39, -0.84, -0.28, 0.28, 0.84, 1.39]),
                (5.43, [-1.39, -0.84, -0.28, 0.28, 0.84, 1.39]),
                (4.72, [-1.33, -0.69, 0, 0.68, 1.32]),
                (4.02, [0.625, 1.36]),
            ]
        ):
            for k, x in enumerate(xs):
                dish(x, 19.438, z, 0.204, palettes[(k + 2 * row) % 6])
                word = menu_art.ROWS[row][k]
                label(
                    "楼梯餐牌 · " + word,
                    word,
                    (x, 19.433, z - 0.257),
                    0.085 * len(word),
                    0.079,
                    ink,
                    0.0008,
                )
        label("二楼推荐 · 左", "二楼", (-1.322, 19.435, 3.91), 0.49, 0.226, p["tassel"])
        label("二楼推荐 · 右", "推荐", (-0.156, 19.435, 3.91), 0.52, 0.226, p["tassel"])
    # 02:30 半层左侧的窄展架，遮住了灯箱标题中间两字。
    for xx in (-1.08, -0.37):
        rod("餐牌展架", (xx, 19.23, HALF), (xx, 19.23, 4.124), 0.013, p["metal"])
        box("展架脚", (xx, 19.23, HALF + 0.014), (0.06, 0.30, 0.028), p["metal"], 0.005)
    box("米线展板", (-0.725, 19.227, 3.218), (0.699, 0.016, 1.613), p["pipe"], 0.006)
    if posters.redraw_menu():
        menu_art.rice_stand()
    elif not posters.place("rice", (-0.725, 19.218, 3.218), 0.695, 1.607, glow=0.17):
        box("米线碗底色", (-0.725, 19.215, 2.93), (0.689, 0.006, 0.849), ink)
        dish(-0.725, 19.209, 2.94, 0.325, (1, 0, 1, 2, 5, 7))
        label("米线牌一", "最新推出", (-0.725, 19.212, 3.85), 0.509, 0.097, p["tassel"])
        label("米线牌二", "云南小锅米线", (-0.725, 19.212, 3.676), 0.605, 0.084, ink)
    # 09:35 上半层，前侧展板的白色背板朝入口。
    for i, color in enumerate((2, 0, 1, 4, 2)):
        x = (i - 2) * 0.847
        box("上层展架底脚", (x, 14.55, 7.22), (0.772, 0.41, 0.04), p["metal"], 0.008)
        box("上层展架背板", (x, 14.55, 8.076), (0.762, 0.026, 1.672), p["pipe"], 0.004)
        box("上层展架画芯", (x, 14.566, 8.076), (0.745, 0.005, 1.653), colors[color])
        dish(x, 14.580, 8.019, 0.345, palettes[i])


def build():
    p = {
        "porcelain": mat("楼梯 · 暖白墙砖", "#E7E5D9", 0.44, noise=0.033),
        "steps": [
            mat("踏步 · 缎面砖" + str(i), color, 0.327, noise=0.039)
            for i, color in enumerate(("#E7E5D7", "#E8E6D8", "#E6E4D5"))
        ],
        "joint": mat("楼梯 · 灰泥", "#80756B", 0.67),
        "groove": mat("踏鼻 · 暗槽", "#776D63", 0.43),
        "skirt": mat("楼梯 · 黑棕踢脚", "#493E3E", 0.41, noise=0.064),
        "rose": mat("楼梯 · 藕色", "#D6ABA4", 0.56, noise=0.053),
        "rose_line": mat("楼梯 · 浅色蚀刻", "#E4C2AE", 0.45),
        "pipe": mat("楼梯 · 暖白烤漆", "#EBE8E1", 0.32, 0.42, noise=0.02),
        "metal": mat("楼梯 · 不锈钢", "#BCBDBB", 0.315, 0.83),
        "gold": mat("楼梯 · 透光黄绸", "#FFBB0C", 0.50, glow=2.6),
        "unlit": mat("楼梯 · 熄灯黄绸", "#C89A36", 0.57),
        "lit": mat("楼梯 · 灯笼白光", "#FFE8BA", 0.23, glow=4.1),
        "tassel": mat("楼梯 · 胭脂红", "#B43439", 0.53),
        "backing": mat("楼梯 · 灰背板", "#BDB5AE", 0.57, noise=0.046),
    }
    batch = _Batch()
    _flight(batch, p, (0, 12.80, 0.0), 0)
    _tile_pad(batch, p, 0, 18.40, HALF, 4.8, 2.8, 8, 5)
    _tile_pad(batch, p, 0, 17.00, LEVEL + HALF, 4.8, 5.6, 8, 10)
    _rail(p, [(-MID, FRONT, 7.2), (MID, FRONT, 7.2)])
    _rail(p, [(-MID, BACK, 7.2), (MID, BACK, 7.2)])
    for side in (-1, 1):
        a, b, end = side * MID, side * OUTER, side * 9.0
        _flight(batch, p, (a, 18.40, HALF), side)
        _flight(batch, p, (b, 15.60, LEVEL), -side)
        _flight(batch, p, (a, 18.40, LEVEL + HALF), side)
        _tile_pad(batch, p, 7.80 * side, 17, LEVEL, 2.40, 5.60, 4, 10)
        _tile_pad(batch, p, 7.80 * side, 18.40, LEVEL * 2, 2.40, 2.80, 4, 5)
        for height, along in ((4.80, 17.00), (9.60, 18.40)):
            box(
                "平台 · 黑石收边",
                (side * 8.908, along, height + 0.001),
                (0.18, 5.60 if height == LEVEL else 2.80, 0.003),
                p["skirt"],
                0.001,
            )
        _spandrel(p, (side * 2.46, 12.99, 0.1086), (side * 2.46, 14.76, 1.12))
        box(
            "楼梯 · 起始端脚",
            (side * 2.46, 12.895, 0.15),
            (0.164, 0.19, 0.30),
            p["porcelain"],
            0.004,
        )
        _spandrel(p, (side * 2.18, 15.07, 1.297), (side * 2.18, 17.0, HALF))
        _spandrel(p, (a, 17.052, HALF), (b, 17.052, LEVEL))
        _spandrel(p, (a, 19.753, HALF), (b, 19.753, LEVEL))
        # 白柱从首层梯段内侧升至横跨两柱的 LED 屏。
        box(
            "梯柱",
            (side * 2.207, 14.92, 3.86),
            (0.448, 0.466, 5.90),
            p["porcelain"],
            0.008,
        )
        box(
            "梯柱包脚",
            (side * 2.207, 14.92, 1.209),
            (0.463, 0.48, 0.168),
            p["skirt"],
            0.003,
        )
        _rail(p, [(a, FRONT, 7.2), (b, FRONT, 4.8), (end, FRONT, 4.8)])
        _rail(p, [(b, BACK, 4.8), (end, BACK, 4.8)])
        _rail(p, [(a, BACK, 7.2), (b, BACK, 9.6), (end, BACK, 9.6)])
        _rail(p, [(a, 16.944, 7.2), (b, 16.944, 4.8)])
        _rail(p, [(a, 17.064, 7.2), (b, 17.064, 9.6), (end, 17.064, 9.6)])
        for i, x in enumerate((2.96, 3.70, 4.44, 5.18, 5.92, 6.85, 7.62, 8.39)):
            z = max(4.8, 7.2 - (x - MID) * HALF / RUN)
            _lamp(
                batch,
                p,
                x * side,
                FRONT + 0.144,
                z - (0.51 if x > OUTER else 0.37),
                on=(i not in (1, 3, 4) if side < 0 else i != 3),
            )
        # 长条照明管，位于后梯段内缘之下。
        _slope("梯下线灯", (a, 17.36, 2.01), (b, 17.36, 4.41), 0.044, 0.044, p["lit"])

    screen = mat("楼梯 · 显示背板", "#202328", 0.54, 0.075, noise=0.009)
    screen["display_id"] = "heyuanAtrium"
    bezel = mat("大屏黑铝包边", "#16191c", 0.28, 0.62)
    lamp = mat("大屏待机灯", "#62b789", 0.3, glow=1.15)
    box("中庭 · 大屏框", (0, 14.103, 5.615), (4.78, 0.151, 2.101), p["pipe"], 0.017)
    box("中庭 · 黑屏", (0, 14.019, 5.615), (4.666, 0.023, 1.991), screen, 0.006)
    for sign in (-1, 1):
        box(
            "大屏框边",
            (0, 14.005, 5.615 + sign * 0.985),
            (4.666, 0.015, 0.023),
            bezel,
            0.003,
        )
        box(
            "大屏框边",
            (2.32 * sign, 14.005, 5.615),
            (0.025, 0.015, 1.965),
            bezel,
            0.003,
        )
        for i in range(6):
            rod(
                "屏体螺丝",
                (-2.29 + i * 0.916, 14.005, 5.615 + sign * 1.021),
                (-2.29 + i * 0.916, 14.015, 5.615 + sign * 1.021),
                0.006,
                p["metal"],
            )
    box("屏幕指示灯", (2.247, 14.008, 4.593), (0.036, 0.009, 0.009), lamp)
    posters.place("atrium", (0, 14.002, 5.615), 4.606, 1.94, glow=1.12)
    for s in (-1, 1):
        for z in (4.75, 6.36):
            box(
                "大屏后支架",
                (2.206 * s, 14.44, z),
                (0.09, 0.55, 0.101),
                p["metal"],
                0.006,
            )
    _menu(batch, p)
    batch.finish()

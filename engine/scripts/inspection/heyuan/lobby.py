# SPDX-License-Identifier: GPL-3.0-only
"""01:25–02:15. Food-sample fridge, 17/18, public information and lobby."""

from math import cos, pi, sin
from random import Random

import posters
from common import ball, box, glass, group, mat, mesh, rod
from hall import area
from wings import Bay


def cold_case():
    # The small boxes and contents are illustrative, not dated inspection records.
    group("22  |  一楼食品留样柜")
    f = Bay((37.4, 33), (37.4, 30))
    p = f.slab
    steel = mat("留样柜拉丝钢", "#b3b7b5", 0.33, 0.74, 0.095)
    frame = mat("留样柜门封", "#242528", 0.42)
    white = mat("留样标签", "#f2f4eb", 0.45)
    ink = mat("标签墨绿", "#12524d", 0.46)
    green = mat("留样柜绿标", "#16694e", 0.41, glow=0.16)
    light = mat("柜灯", "#ebfaff", 0.38, glow=3)
    screen = mat("制冷红灯", "#ff4435", 0.41, glow=1)
    pane = glass("留样柜双层玻璃", "#9fc2cf", 0.115, 0.19)
    for a, b, cold in ((-1, 1, True), (1.065, 2.88, False)):
        center = (a + b) * 0.5
        for x in (a + 0.092, b - 0.092):
            for y in (0.11, 0.74):
                f.pipe(
                    "脚轮轴",
                    (x - 0.034, y, 0.07),
                    (x + 0.034, y, 0.07),
                    0.067,
                    frame,
                    20,
                )
                p(
                    "脚轮架",
                    x - 0.045,
                    x + 0.045,
                    y - 0.042,
                    y + 0.042,
                    0.081,
                    0.14,
                    steel,
                )
        p("柜底", a, b, 0.012, 0.846, 0.114, 0.73, steel, 0.012)
        for x in (a + 0.116, b - 0.116):
            for i in range(8):
                for j in range(6):
                    u = x + (j - 2.5) * 0.025
                    z = 0.228 + 0.022 * i
                    p("散热孔", u - 0.006, u + 0.006, 0.006, 0.013, z, z + 0.009, frame)
        for u in (a + 0.23, center, b - 0.23):
            p("不锈钢接缝", u - 0.006, u + 0.006, 0.003, 0.013, 0.125, 0.72, frame)
        for u in (center - 0.085, center + 0.085):
            p(
                "柜下扣手",
                u - 0.038,
                u + 0.038,
                -0.018,
                0.012,
                0.604,
                0.688,
                frame,
                0.006,
            )
            p("扣手盖", u - 0.034, u + 0.034, -0.019, -0.018, 0.664, 0.686, steel)
        p("温控器", a + 0.019, a + 0.214, -0.015, 0.014, 0.469, 0.569, frame, 0.009)
        for k in range(3):
            p(
                "状态灯",
                a + 0.043 + 0.044 * k,
                a + 0.063 + 0.044 * k,
                -0.018,
                -0.015,
                0.49,
                0.51,
                screen,
            )
        top = 2.14 if cold else 1.87
        p("柜内背板", a, b, 0.78, 0.844, 0.724, top, steel)
        for x in (a + 0.022, b - 0.022):
            p("制冷立边", x - 0.022, x + 0.022, 0.01, 0.79, 0.72, top, steel, 0.005)
        p("柜头", a, b, -0.004, 0.84, top - 0.152, top, steel, 0.009)
        p("顶照明", a + 0.08, b - 0.08, 0.18, 0.21, top - 0.162, top - 0.151, light)
        for i in range(4):
            z = 0.77 + 0.295 * i
            p("冷藏搁板", a + 0.039, b - 0.039, 0.083, 0.78, z, z + 0.018, steel)
            p("搁板挡边", a + 0.039, b - 0.039, 0.066, 0.095, z, z + 0.046, steel)
            if not cold:
                for j in range(4):
                    p(
                        "货架插槽",
                        a + 0.135 + j * 0.419,
                        a + 0.24 + j * 0.419,
                        0.06,
                        0.067,
                        z + 0.012,
                        z + 0.037,
                        green,
                    )
                continue
            for j in range(6):
                if (i, j) in [(0, 0), (0, 5), (1, 3), (2, 1), (2, 2), (3, 5)]:
                    continue
                u = a + 0.236 + j * 0.302
                # Transparent lidded containers, distinct colour families only.
                k = (j + i * 5) % 4
                content = mat(
                    "留样内容" + str(k),
                    ("#e2cf99", "#7f9f4e", "#a16e40", "#d8934a")[k],
                    0.74,
                    noise=0.34,
                )
                p(
                    "留样食品",
                    u - 0.109,
                    u + 0.109,
                    0.169,
                    0.477,
                    z + 0.034,
                    z + 0.12 + 0.009 * k,
                    content,
                    0.019,
                )
                p(
                    "密封盒",
                    u - 0.116,
                    u + 0.116,
                    0.158,
                    0.484,
                    z + 0.024,
                    z + 0.166,
                    glass("食品级透明盒", "#eaf6ee", 0.28, 0.24),
                    0.014,
                )
                p(
                    "密封盒盖",
                    u - 0.125,
                    u + 0.125,
                    0.147,
                    0.495,
                    z + 0.166,
                    z + 0.192,
                    mat("留样盒淡蓝盖", "#93bfca", 0.42),
                    0.009,
                )
                p(
                    "盒标",
                    u - 0.089,
                    u + 0.089,
                    0.154,
                    0.157,
                    z + 0.064,
                    z + 0.128,
                    white,
                    0.001,
                )
                f.sign(
                    "留样盒贴", "留样食品", u, 0.15, z + 0.096, 0.147, 0.036, ink, 0.001
                )
        if cold:
            for x in [a, center, b]:
                p(
                    "推拉门框",
                    x - 0.019,
                    x + 0.019,
                    -0.018,
                    0.036,
                    0.709,
                    top - 0.141,
                    frame,
                    0.005,
                )
            for h in (0.727, top - 0.159):
                p("推拉门框", a, b, -0.019, 0.037, h - 0.021, h + 0.021, frame)
            for j in (-1, 1):
                x = center + j * 0.495
                p(
                    "留样柜移门",
                    x - 0.474,
                    x + 0.474,
                    0.008,
                    0.019,
                    0.747,
                    top - 0.18,
                    pane,
                )
                u = center + j * 0.091
                p(
                    "移门扣",
                    u - 0.022,
                    u + 0.022,
                    -0.041,
                    0.014,
                    1.22,
                    1.56,
                    steel,
                    0.007,
                )
            p(
                "留样标牌",
                a + 0.066,
                b - 0.066,
                -0.015,
                -0.006,
                top - 0.141,
                top - 0.009,
                green,
                0.004,
            )
            f.sign(
                "食品留样牌",
                "食品留样",
                center,
                -0.019,
                top - 0.075,
                0.531,
                0.103,
                white,
                0.002,
            )
            area(
                "冷藏柜灯",
                f.point(0, 0.116, top - 0.185),
                f.point(0, 0.4, 0.75),
                1.68,
                0.12,
                42,
                (0.88, 0.96, 1),
            )
        else:
            p(
                "冷柜绿眉",
                a + 0.04,
                b - 0.04,
                -0.013,
                -0.007,
                top - 0.128,
                top - 0.032,
                green,
            )
            for x in (a + 0.051, b - 0.051):
                p(
                    "立架玻璃",
                    x - 0.007,
                    x + 0.007,
                    0.027,
                    0.75,
                    0.715,
                    top - 0.15,
                    pane,
                )


def soup():
    group("23  |  麻辣烫 17、18 口与备餐面")
    f = Bay((39.65, 27.43), (33.45, 27.43))
    p = f.slab
    steel = mat("档口白钢", "#b9bcb9", 0.28, 0.76, 0.14)
    chrome = mat("台板边条", "#dedfdb", 0.25, 0.76)
    white = mat("麻辣烫灯布", "#fffdf2", 0.45, glow=0.86)
    wall = mat("窗口白瓷", "#e3e5dd", 0.41, noise=0.05)
    black = mat("麻辣烫黑", "#241e20", 0.5)
    red = mat("香辣红", "#c62f20", 0.44)
    palm = mat("号码绿", "#209362", 0.46)
    p("售餐背板", -3.1, 3.1, 1.65, 1.82, 0, 4.53, wall)
    for u in (-3.12, 3.12):
        p("窗口边墙", u - 0.06, u + 0.06, 0.0, 1.79, 0, 4.53, wall)
    p("白钢前挡", -3.08, 3.08, -0.23, 0.15, 0.04, 1.14, steel, 0.008)
    p("操作台", -3.1, 3.1, -0.57, 1.6, 0.879, 0.922, steel, 0.009)
    p("台板折边", -3.1, 3.1, -0.58, -0.57, 0.848, 0.922, chrome)
    p("挡水板", -3.1, 3.1, -0.071, 0.01, 1.1, 1.36, steel)
    p("横档", -3.1, 3.1, -0.076, 0.02, 1.355, 1.384, chrome)
    p(
        "防溅玻璃",
        -3.1,
        3.1,
        0.029,
        0.043,
        1.77,
        2.36,
        glass("麻辣烫透窗", "#a7bdbb", 0.16),
    )
    for x in (-3.07, 0, 3.07):
        p("窗口竖料", x - 0.037, x + 0.037, -0.065, 0.07, 1.36, 2.45, chrome)
    p("灯箱上墙", -3.1, 3.1, 0, 0.18, 2.4, 4.49, wall)
    p("麻辣烫灯箱边框", -3.14, 3.14, -0.171, 0.12, 2.31, 3.13, steel, 0.013)
    p("麻辣烫发光面", -3.097, 3.097, -0.177, -0.171, 2.36, 3.085, white)
    if posters.place(
        "mala", f.point(0, -0.181, 2.723), 6.188, 0.721, angle=f.a, glow=0.61
    ):
        posters.place(
            "mix", f.point(0.41, -0.09, 1.879), 0.613, 0.857, angle=f.a, glow=0.085
        )
    else:
        f.sign("窗口菜名", "麻辣烫", -0.935, -0.19, 2.72, 2.36, 0.524, black)
        f.sign("正宗字", "正宗", 1.475, -0.19, 2.91, 0.414, 0.225, red)
        rng = Random(48)
        for x, z, r in [(2.19, 2.71, 0.351), (0.473, 1.893, 0.14)]:
            f.pipe("灯箱瓷碗", (x, -0.19, z), (x, -0.202, z), r, black, 40)
            f.pipe("汤面", (x, -0.203, z), (x, -0.207, z), r * 0.89, red, 40)
            for i in range(64):
                a = i * 2.399
                d = r * 0.8 * rng.random() ** 0.5
                u = x + cos(a) * d
                h = z + sin(a) * d
                f.pipe(
                    "灯箱图案",
                    (u, -0.208 - i * 0.0001, h),
                    (u, -0.209 - i * 0.0001, h),
                    r * rng.uniform(0.058, 0.163),
                    rng.choice((palm, wall, red, white)),
                    8,
                )
    for x, num in ((-1.56, "18"), (1.56, "17")):
        f.pipe("窗口号码牌", (x, -0.081, 2.067), (x, -0.10, 2.067), 0.177, palm, 36)
        f.sign("号牌", num, x, -0.11, 2.067, 0.207, 0.19, white)
        p("窗口终端", x + 0.39, x + 0.73, -0.105, 0.025, 1.4, 1.61, black, 0.021)
        p("终端视窗", x + 0.42, x + 0.69, -0.107, -0.104, 1.44, 1.57, chrome)
        for k in range(3):
            h = 1.15 + k * 0.031
            f.pipe("叠碗", (x, 0.53, h), (x, 0.53, h + 0.033), 0.168, wall, 24)
    for x in (-2.3, 2.2):
        p("钢台前脚", x - 0.024, x + 0.024, -0.53, -0.48, 0.0, 0.856, steel)
    p("备餐架后挡", -3.07, 3.07, 1.59, 1.65, 0.93, 2.25, steel)
    area(
        "麻辣烫灯箱补光",
        (36.6, 27.68, 2.24),
        (36.6, 26.9, 1.1),
        5.8,
        0.34,
        410,
        (1, 0.92, 0.82),
    )


def exhibition():
    group("24  |  饮食风采与食品安全宣传廊")
    wall = mat("宣传廊墙", "#f4f0e7", 0.7, noise=0.062)
    navy = mat("信息板蓝", "#18608e", 0.51)
    ink = mat("铜色立体字", "#946246", 0.36, 0.53)
    gray = mat("细边框", "#babbb4", 0.42, 0.58)
    base = mat("展墙踢脚线", "#34312d", 0.44)
    glow = mat("灯带", "#fff0cd", 0.4, glow=4.6)
    rng = Random(85)
    # Abstract colour fields mark photographs, without recreating faces or names.
    accents = [
        mat("图版色" + k, k, 0.48, noise=0.17)
        for k in ("#755750", "#9caab9", "#525961", "#994a47", "#a99180", "#667c88")
    ]
    for floor in (0, 9.6):
        f = (
            Bay((30.25, 29), (30.25, 38.84))
            if not floor
            else Bay((13.81, 35.74), (13.81, 27.08))
        )
        r = f.width / 2
        f.slab("展陈墙", -r, r, 0, 0.16, floor, floor + 4.46, wall)
        f.slab("展墙收边", -r, r, -0.03, 0, floor, floor + 0.16, base)
        if floor:
            f.sign("展头", "精 准 农 业", 0, -0.064, 12.07, 1.93, 0.206, wall, 0.005)
            f.slab("蓝色展头", -r, r, -0.056, -0.008, floor + 2.3, floor + 2.64, navy)
        else:
            for i, s in enumerate("饮食风采"):
                f.sign(
                    "竖排标题",
                    s,
                    -3.74,
                    -0.064,
                    2.75 - i * 0.338,
                    0.246,
                    0.291,
                    ink,
                    0.013,
                )
            f.sign(
                "展陈标题", "食品安全检查", 1.35, -0.062, 2.45, 1.405, 0.234, ink, 0.012
            )
            f.sign(
                "技能培训", "技能培训", -2.29, -0.066, 2.45, 1.057, 0.216, ink, 0.007
            )
            for u in (-4.77, -4.47):
                f.slab("暖色背光", u, u + 0.239, -0.115, 0.0, 0.2, 3.58, ink)
                f.slab("透光槽", u + 0.239, u + 0.268, -0.087, 0, 0.2, 3.56, glow)
        for i in range(6):
            u = -r + 1.75 + i * (2 * r - 2.52) / 5
            for j in range(2):
                z = floor + (
                    0.93 + j * 0.57 if floor else 1.08 + j * 0.618 + (i % 2) * 0.09
                )
                f.slab("展板框", u - 0.509, u + 0.509, -0.041, 0, z, z + 0.465, gray)
                f.slab(
                    "展板纸",
                    u - 0.491,
                    u + 0.491,
                    -0.05,
                    -0.039,
                    z + 0.016,
                    z + 0.452,
                    wall,
                )
                # Alternate full and paired pictures. Keep the inset aspect ratio
                # by trimming the vertical margins via UV, never the source file.
                if "dining4" in posters.loaded:
                    base_index = 8 if floor else 0
                    pair = (i + j) % 3 == 0
                    for part in range(2 if pair else 1):
                        idx = (i + j * 5 + part * 3) % 8
                        offset = (part - 0.5) * 0.469 if pair else 0
                        posters.place(
                            "board" + str(base_index + idx),
                            f.point(u + offset, -0.054, z + 0.234),
                            0.447 if pair else 0.913,
                            0.301 if pair else 0.37,
                            angle=f.a,
                            section=(0, 0, 1, 1) if pair else (0, 0.19, 1, 0.81),
                        )
                    continue
                for k in range(3):
                    a = u - 0.449 + k * 0.305
                    for t in range(3):
                        x = a + 0.092 * t
                        f.slab(
                            "展照色块",
                            x,
                            x + 0.093,
                            -0.053,
                            -0.051,
                            z + 0.1,
                            z + 0.321 + 0.035 * (k % 2),
                            rng.choice(accents),
                        )
                    f.slab(
                        "展照注释",
                        a + 0.027,
                        a + 0.256,
                        -0.055,
                        -0.053,
                        z + 0.046,
                        z + 0.061,
                        ink,
                    )
        for i in range(5):
            u = -r + 0.94 + i * (2 * r - 1.88) / 4
            f.pipe(
                "展板射灯",
                (u, -0.68, floor + 3.61),
                (u, -0.68, floor + 3.48),
                0.066,
                wall,
            )
            area(
                "洗墙灯",
                f.point(u, -0.65, floor + 3.41),
                f.point(u, 0, floor + 1.7),
                0.43,
                0.26,
                110,
                (1, 0.89, 0.74),
            )
    leaves = [
        mat("展墙绿植" + str(j), c, 0.54, noise=0.18)
        for j, c in enumerate(("#39643a", "#9cad5d", "#719144", "#38543d"))
    ]
    for i in range(8):
        x = 30.6
        y = 29.99 + i * 0.678
        box("植槽", (x, y, 0.118), (0.49, 0.64, 0.236), base, 0.019)
        for j in range(17):
            a = j * 2.4
            xy = x + 0.19 * sin(a), y + 0.24 * cos(a)
            h = rng.uniform(0.32, 0.61)
            rod("叶茎", (x, y, 0.18), (*xy, h), 0.006, leaves[0], 6)
            ob = ball("叶片", (*xy, h), (0.094, 0.03, 0.153), rng.choice(leaves))
            ob.rotation_euler = (0.73, 0.11, a)
    for j in range(3):
        box("吊线灯", (32 + 3 * j, 33.5, 3.72), (0.102, 6.7, 0.077), glow)
        for y in (30.9, 36.1):
            rod("吊杆", (32 + 3 * j, y, 3.75), (32 + 3 * j, y, 4.55), 0.008, gray, 8)
        area(
            "东厅柔光",
            (32 + 3 * j, 33.5, 3.61),
            (32 + 3 * j, 33.5, 0),
            3.6,
            7,
            1480,
            (1, 0.978, 0.932),
        )
    for y in (30.4, 34.5, 38.6):
        area("联廊补光", (25.4, y, 3.9), (25.4, y, 0.17), 7, 5, 1470, (1, 0.96, 0.9))


def detail():
    from lower_dining import Palette, table_set

    group("25  |  取餐台、展板和桌椅")
    p = Palette()
    f = Bay((39.65, 27.43), (33.45, 27.43))
    b = f.slab
    steel = mat("横拉丝银面", "#d5d5cd", 0.23, 0.82, 0.066)
    steel2 = mat("银色细条", "#adada9", 0.34, 0.69, 0.093)
    leaf = mat("台签墨色", "#303737", 0.38)
    paper = mat("传单纸", "#f2eee7", 0.58)
    red = mat("托盘朱红", "#b43133", 0.34)
    green = mat("菜筐绿", "#27833f", 0.37)
    white = mat("保温箱白", "#e9ebe7", 0.48, noise=0.061)
    for k in range(4):
        u = (k - 1.5) * 1.54
        b("独立挡板", u - 0.762, u + 0.762, -0.249, -0.23, 0.933, 1.398, steel, 0.008)
        for x in (u - 0.116, u + 0.116):
            f.pipe("把手脚", (x, -0.249, 1.198), (x, -0.311, 1.198), 0.009, steel)
        f.pipe(
            "抽拉把手",
            (u - 0.116, -0.311, 1.198),
            (u + 0.116, -0.311, 1.198),
            0.011,
            steel,
        )
        for j in range(4):
            h = 0.683 + j * 0.028
            b("操作台通气口", u - 0.63, u - 0.28, -0.234, -0.231, h, h + 0.013, leaf)
    b("取餐小桌", -0.925, 1.491, -0.973, -0.592, 0.791, 0.84, steel, 0.007)
    for x in (-0.867, 1.418):
        for y in (-0.941, -0.624):
            b(
                "小桌细腿",
                x - 0.017,
                x + 0.017,
                y - 0.017,
                y + 0.017,
                0.018,
                0.80,
                steel,
                0.004,
            )
            b(
                "桌腿套",
                x - 0.018,
                x + 0.018,
                y - 0.018,
                y + 0.018,
                0,
                0.036,
                leaf,
                0.004,
            )
        b(
            "桌脚侧横撑",
            x - 0.014,
            x + 0.014,
            -0.935,
            -0.612,
            0.217,
            0.245,
            steel,
            0.002,
        )
    b("桌脚后横撑", -0.878, 1.422, -0.636, -0.606, 0.217, 0.245, steel, 0.002)
    b("滑槽上沿", -3.08, 3.08, -0.262, -0.06, 1.396, 1.438, steel, 0.005)
    for j in range(12):
        u = -0.33
        h = 1.44 + j * 0.016
        b("叠放取餐盘", u - 0.157, u + 0.157, -0.16, 0.146, h, h + 0.013, red, 0.006)
    b("取餐处小牌", -0.72, -0.28, -0.188, -0.167, 1.44, 1.605, paper, 0.004)
    # Frame 089 shows a yellow star tag but the wording is illegible.
    for scale, y, color in [
        (1, -0.16, red),
        (0.9, -0.17, mat("星签黄", "#f3c735", 0.42)),
    ]:
        pts = []
        for j in range(24):
            a = j * pi / 12
            r = (1 if j % 2 else 0.75) * scale
            pts.append(
                f.point(-0.637 + 0.234 * r * cos(a), y, 1.766 + 0.153 * r * sin(a))
            )
        mesh("取餐星签", pts, [tuple(range(len(pts)))], color)
    f.sign("取餐处", "取餐处", -0.5, -0.19, 1.52, 0.314, 0.091, leaf, 0.002)
    f.sign(
        "手写标记",
        "2",
        0.193,
        -0.261,
        1.198,
        0.159,
        0.159,
        mat("记号笔蓝", "#1e657a", 0.48),
        0.001,
    )
    posters.place(
        "mala_front", f.point(1.952, -0.242, 0.467), 2.232, 0.785, angle=f.a, glow=0.14
    )
    b("白色保温箱", -0.99, -0.55, 0.09, 0.49, 1.417, 1.714, white, 0.018)
    b("圆角保温盖", -0.995, -0.54, 0.087, 0.495, 1.705, 1.749, paper, 0.015)
    b("取餐提示框", 0.80, 1.148, -0.096, -0.078, 1.69, 2.19, red, 0.003)
    b("取餐提示纸", 0.811, 1.137, -0.099, -0.096, 1.704, 2.177, paper)
    for j in range(6):
        b(
            "提示栏",
            0.87,
            1.075,
            -0.101,
            -0.099,
            1.77 + 0.059 * j,
            1.781 + 0.059 * j,
            red if j == 5 else steel2,
        )
    # A metallic backsplash and exhaust slats seen through the glazing.
    for j in range(7):
        b(
            "备餐区水平百叶",
            -3.01,
            3.01,
            1.48,
            1.58,
            1.456 + j * 0.113,
            1.49 + j * 0.113,
            steel,
        )
    for x in (-2.28, 2.42):
        for j in range(5):
            f.pipe(
                "备餐大碗",
                (x, 0.756, 1.365 + j * 0.031),
                (x, 0.756, 1.404 + j * 0.031),
                0.145,
                white,
                28,
            )
    c = Bay((37.4, 33), (37.4, 30))
    for k in range(3):
        for j in range(5):
            u = 1.24 + j * 0.348
            z = 0.817 + 0.295 * k
            c.slab(
                "红色价签夹",
                u - 0.036,
                u + 0.036,
                0.045,
                0.075,
                z - 0.034,
                z + 0.009,
                red,
                0.003,
            )
    for k in range(2):
        x = 1.354 + 0.36 * k
        c.slab(
            "叠放收纳筐",
            x - 0.14,
            x + 0.14,
            0.149,
            0.59,
            1.091,
            1.214,
            red if not k else green,
            0.016,
        )
        c.slab(
            "筐翻边",
            x - 0.148,
            x + 0.148,
            0.125,
            0.607,
            1.192,
            1.218,
            red if not k else green,
            0.004,
        )
    c.sign("陈列柜字", "Green Freezer", 1.96, -0.018, 1.79, 0.732, 0.062, paper, 0.002)
    for x in (32.04, 33.28, 37.52, 38.76):
        ob = table_set(p, 1)
        ob.location = (x, 37.703, 0)
    for y in (36.33, 37.572):
        ob = table_set(p, 1)
        ob.location = (31.069, y, 0)
        ob.rotation_euler.z = pi / 2
    blue = mat("公示栏蓝", "#466f85", 0.42)
    mint = mat("公示栏绿", "#9bd2c6", 0.46)
    pink = mat("公示栏粉", "#ddabac", 0.43)
    f = Bay((30.4, 38.77), (33.9, 38.77))
    for i in range(3):
        u = (i - 1) * 1.04
        for row in range(2):
            z = 1.1 + 1.012 * row
            b = f.slab
            b(
                "公告栏细框",
                u - 0.503,
                u + 0.503,
                -0.05,
                0.011,
                z,
                z + 0.967,
                steel2,
                0.007,
            )
            b(
                "公告栏内页",
                u - 0.481,
                u + 0.481,
                -0.065,
                -0.051,
                z + 0.018,
                z + 0.946,
                paper,
            )
            b(
                "页眉",
                u - 0.48,
                u + 0.48,
                -0.077,
                -0.065,
                z + 0.813,
                z + 0.94,
                blue if row else mint,
            )
            for j in range(2):
                x = u - 0.44 + j * 0.456
                b(
                    "栏目",
                    x,
                    x + 0.423,
                    -0.071,
                    -0.067,
                    z + 0.7,
                    z + 0.772,
                    pink if i == 1 else mint,
                )
                for k in range(13):
                    h = z + 0.101 + 0.044 * k
                    b(
                        "信息栏格线",
                        x,
                        x + 0.34 + 0.019 * ((k + i) % 5),
                        -0.072,
                        -0.067,
                        h,
                        h + 0.008,
                        steel2,
                    )
    for i in range(10):
        x = 32.92 + i * 0.051
        box("导向地砖肋", (x, 32.91, 0.002), (0.011, 6.91, 0.004), steel2)
    box("展墙旁红柜", (30.83, 29.21, 0.291), (0.484, 0.63, 0.581), red, 0.014)
    for h in (2.95, 3.049):
        rod(
            "悬吊轨道",
            (30.98, 29.27, h + 0.696),
            (30.98, 38.45, h + 0.696),
            0.018,
            steel2,
        )
    for y in (31, 36.04):
        rod("风扇吊杆", (34.17, y, 3.35), (34.17, y, 4.54), 0.026, steel)
        rod("风扇电机", (34.17, y, 3.17), (34.17, y, 3.36), 0.127, paper, 32)
        for a in (0, 2 * pi / 3, 4 * pi / 3):
            box(
                "白风扇叶",
                (34.17 + 0.438 * cos(a), y + 0.438 * sin(a), 3.224),
                (0.702, 0.122, 0.017),
                paper,
                0.008,
                (0.112, 0, a),
            )


def build():
    cold_case()
    soup()
    exhibition()
    detail()
    for z in (0, 4.8):
        for x, y in (
            (-20, 18),
            (-18, 41),
            (0, 37),
            (30, 19),
            (30, 34) if z else (17, 16),
        ):
            area(
                "翼厅漫射", (x, y, z + 3.38), (x, y, z), 13, 15, 6900, (1, 0.993, 0.97)
            )
    area(
        "楼梯展廊",
        (12.1, 31.24, 13.43),
        (12.2, 31.24, 10.03),
        2.05,
        6.8,
        1440,
        (1, 0.96, 0.91),
    )
    area(
        "小门口照明",
        (17.3, 25.67, 13.43),
        (17.3, 26.72, 10.39),
        5.7,
        3,
        970,
        (1, 0.97, 0.91),
    )

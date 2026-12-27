# SPDX-License-Identifier: GPL-3.0-only
"""Observed entrance bay and landings only. No speculative upper dining floors."""

from random import Random

import bpy
from common import box, glass, group, mat, mesh, obj, rod
from mathutils import Vector


def area(name, at, to, w, h, watts, col):
    data = bpy.data.lights.new(name, "AREA")
    data.shape = "RECTANGLE"
    data.size = w
    data.size_y = h
    data.energy = watts * 0.08
    data.color = col
    ob = obj(name, data)
    ob.visible_glossy = False
    ob.location = at
    ob.rotation_euler = (Vector(to) - Vector(at)).to_track_quat("-Z", "Y").to_euler()
    return ob


def floor(name, x, y, nx, ny, dx, dy, z, materials, gap=0.003):
    rng = Random(1309)
    buffers = [([], []) for m in materials]
    for i in range(nx):
        for j in range(ny):
            a = x + i * dx + gap * 0.5
            u = a + dx - gap
            b = y + j * dy + gap * 0.5
            w = b + dy - gap
            v, f = buffers[rng.randrange(len(buffers))]
            k = len(v)
            for c in [z - 0.020, z]:
                v.extend([(a, b, c), (u, b, c), (u, w, c), (a, w, c)])
            f.extend([(k + 4, k + 5, k + 6, k + 7), (k + 3, k + 2, k + 1, k)])
            f.extend(
                (k + s, k + (s + 1) % 4, k + (s + 1) % 4 + 4, k + 4 + s)
                for s in range(4)
            )
    for (v, f), m in zip(buffers, materials):
        if v:
            mesh(name, v, f, m, 0.0013)


def build():
    group("11  |  挑空门厅与二三层回廊")
    white = mat("门厅乳胶漆", "#eae8e3", 0.68, 0, 0.06)
    pale = mat("瓷砖白", "#e4e2d7", 0.41, 0, 0.10)
    steel = mat("回廊白钢", "#dbdede", 0.26, 0.68, 0.04)
    sk = mat("踢脚线", "#463835", 0.32, 0.1, 0.16)
    tile = [
        mat(c, c, 0.243, 0.068, 0.09)
        for c in ("#bdbbb3", "#c3c1b9", "#c0bfb8", "#bdbbb8")
    ]
    # 10:12: paired ribbed strips run parallel to the central stairs.
    box("铺地基层", (0, 13, -0.069), (31, 27, 0.094), mat("瓷砖嵌缝", "#777369"))
    floor("灰瓷地砖", -15, 0, 50, 44, 0.60, 0.60, 0, tile)
    for s in (-1, 1):
        for i in range(10):
            x = (1.36 + i * 0.052) * s
            rod("导向肋", (x, 1.35, 0.001), (x, 12.73, 0.001), 0.006, tile[0], 8)
    for s in (-1, 1):
        x = s * 9.0
        box("侧厅尽端", (15 * s, 13.3, 7.14), (0.23, 26, 14.28), white)
        for h in (4.8, 9.6):
            box(
                "两侧楼板", (s * 12.0, 13.18, h - 0.218), (6, 25.8, 0.436), white, 0.015
            )
            box(
                "回廊边梁",
                (s * 9.19, 12.9, h - 0.378),
                (0.394, 25.25, 0.756),
                pale,
                0.012,
            )
            for lo, hi in ((0.47, 17 if h == 9.6 else 14.2), (19.8, 21.6)):
                for z, r in ((1.07, 0.035), (0.68, 0.021), (0.29, 0.022)):
                    rod("回廊栏管", (x, lo, h + z), (x, hi, h + z), r, steel)
                n = round((hi - lo) / 1.38)
                for i in range(n + 1):
                    y = lo + (hi - lo) * i / n
                    rod("回廊立杆", (x, y, h), (x, y, h + 1.065), 0.024, steel)
            if h == 9.6:
                curtain = glass("三楼隔帘", "#b39987", 0.51, 0.39)
                for i in range(60):
                    y = 0.6 + 0.22 * i
                    box(
                        "三楼透帘",
                        (x + s * 0.12, y, h + 1.41),
                        (0.012, 0.226, 2.82),
                        curtain,
                    )
                box(
                    "上层帘楣", (x + s * 0.12, 7.1, h + 3.04), (0.39, 13.2, 0.48), white
                )
                box(
                    "隔帘横贴",
                    (x + s * 0.102, 7.1, h + 1.3),
                    (0.014, 13.21, 0.42),
                    mat("上层暗红", "#a73320", 0.47),
                )
            box("过廊裙边", (x + s * 0.014, 7.0, h + 0.048), (0.045, 13, 0.096), sk)
        for y in (2.94, 8.94, 14.0, 20.12, 25.4):
            box("厅侧框柱", (x + s * 0.32, y, 7.18), (0.63, 0.63, 14.36), pale, 0.013)
            box("柱脚包边", (x + s * 0.32, y, 0.097), (0.663, 0.663, 0.194), sk, 0.008)
    for h in (4.8, 9.6):
        box("后廊楼板", (0, 23.92, h - 0.236), (18.0, 4.64, 0.472), white, 0.012)
        box("后廊梁", (0, 21.88, h - 0.365), (18, 0.56, 0.73), white, 0.011)
        for z in (1.07, 0.68, 0.29):
            rod("后廊栏管", (-9.0, 21.69, h + z), (9.0, 21.69, h + z), 0.029, steel)
        for i in range(-6, 7):
            rod(
                "后廊望柱",
                (1.45 * i, 21.69, h),
                (1.45 * i, 21.69, h + 1.07),
                0.023,
                steel,
            )
        box("后廊背衬", (0, 26, h + 2.4), (30.0, 0.27, 4.8), pale)
    for x in (-8.62, 0, 8.62):
        box("后廊上层立柱", (x, 22.21, 9.56), (0.60, 0.60, 9.58), pale)
    box("首层后墙", (0, 25.69, 2.38), (30.0, 0.32, 4.76), white)
    box("厅顶板", (0, 13.3, 14.52), (30.0, 26, 0.35), white)
    for i in range(-3, 4):
        box("井字顶纵梁", (i * 2.96, 13.20, 13.95), (0.271, 25.79, 0.87), white, 0.011)
    for i in range(10):
        box("井字顶横梁", (0, 1.22 + i * 2.73, 13.95), (18.1, 0.273, 0.85), white, 0.01)
    # 00:18, 00:22 & 05:00, painted services below left and right galleries.
    group("12  |  吊灯与外露管道")
    pipe = mat("消防管", "#94232a", 0.43, 0.25)
    duct = mat("镀锌风管", "#919c9c", 0.58, 0.38, 0.14)
    diff = mat("冷白灯管", "#fffcf6", 0.37, 0, 0.0, 6)
    for z in (0, 4.8, 9.6):
        for s in (-1, 1):
            for x in (10.3, 11.6, 13.82):
                x *= s
                rod("消防管", (x, 0.6, z + 3.881), (x, 25.4, z + 3.881), 0.054, pipe)
                for j in range(7):
                    y = 2.7 + j * 3.36
                    box("吊灯外框", (x, y, z + 3.693), (0.21, 2.17, 0.108), duct, 0.012)
                    box("灯管", (x, y, z + 3.63), (0.17, 2.11, 0.024), diff, 0.006)
                    for t in (-0.92, 0.92):
                        rod(
                            "吊筋",
                            (x, y + t, z + 3.7),
                            (x, y + t, z + 4.36),
                            0.008,
                            steel,
                            8,
                        )
            box(
                "矩形风管", (12.7 * s, 13.09, z + 3.98), (0.81, 25.3, 0.49), duct, 0.025
            )
        for x in (-6.5, 0, 6.5):
            box("后档灯槽", (x, 22.96, z + 3.82), (5.3, 0.18, 0.12), diff, 0.011)
    group("81  |  室内补光")
    for z in (0, 4.8, 9.6):
        for s in (-1, 1):
            area(
                "回廊灯",
                (11.45 * s, 12, z + 3.48),
                (8.85 * s, 12, z),
                4.3,
                21,
                615,
                (0.88, 0.938, 1.0),
            )
        area(
            "后廊灯",
            (0, 22.6, z + 3.68),
            (0, 22.6, z),
            15.0,
            1.3,
            490,
            (0.73, 0.834, 1),
        )
    area("中庭天光", (0, 11, 13.38), (0, 10, 0.8), 14, 16, 1770, (0.94, 0.96, 1))
    area("入口散射", (0, 1.86, 6.11), (0, 15.3, 3.2), 12, 9, 1350, (1.0, 0.97, 0.91))

    area("梯前散射", (0, 10.4, 3.63), (0, 15, 1.35), 5, 2, 1280, (0.90, 0.99, 1))
    area("档口冷光", (-5.4, 20.8, 3.2), (-5.4, 19, 0.1), 5, 1.2, 560, (0.68, 0.84, 1))
    area("走廊灯池", (5.1, 20, 3.82), (6.4, 17, 0.2), 4, 2.7, 520, (0.75, 0.86, 1))
    area("门侧补光", (-1, -5.3, 4.6), (1, 0, 1.8), 9.0, 5, 2170, (0.97, 0.98, 1))
    group("15  |  两翼井道与桥下管道")
    # White towers at the two sides of the atrium, 00:21 / 00:24.
    for s in (-1, 1):
        box("中庭白竖井", (s * 7.15, 6.33, 9.07), (3.67, 3.31, 10.45), white, 0.008)
        box("井壁底梁", (s * 7.13, 6.33, 3.95), (3.78, 3.42, 0.43), pale, 0.02)
        if s < 0:
            box("左铺过顶", (s * 6.64, 6.76, 2.57), (4.9, 4.63, 0.39), duct, 0.016)
            box("店上方镶板", (s * 6.31, 5.25, 3.08), (4.09, 0.26, 0.98), white)
            for y in (4.61, 6.23, 8.53):
                box("柜前灯管", (-4.28, y, 2.359), (0.071, 1.1, 0.021), diff)
        for z in (0, 4.8):
            for j in range(3):
                y = 12.15 + j * 0.17
                h = 3.888 + 0.02 * j + z
                rod(
                    "横向管网",
                    (s * 9.16, y, h),
                    (s * 14.83, y, h),
                    0.049,
                    pipe if j == 0 else duct,
                )
        for j in range(3):
            x = s * (10.72 + 1.53 * j)
            box(
                "吊顶阴影板",
                (x, 12.5, 4.316),
                (1.52, 23.7, 0.025),
                mat("顶棚蓝灰", "#576673", 0.73),
            )

    # 00:22 and 05:25. Deep fascia across the top of the upper gallery.
    fascia = mat("高侧窗凹槽", "#716c5c", 0.79, 0, 0.17)
    for sign in (-1, 1):
        box("挑空侧上槛", (9.29 * sign, 12.72, 13.012), (0.57, 22.18, 1.35), fascia)
        box("顶层边梁", (9.19 * sign, 12.72, 12.18), (0.436, 22.16, 0.38), pale, 0.012)
        for i in range(5):
            x = 9.083 * sign
            box("光带", (x, 8.41 + i * 2.04, 11.83), (0.072, 1.36, 0.03), diff, 0.004)
        for h in (4.8, 9.6):
            for y in (8.48, 13.45):
                box(
                    "廊灯壳",
                    (sign * 8.914, y, h - 0.26),
                    (0.144, 0.397, 0.22),
                    sk,
                    0.012,
                )
                box(
                    "廊灯透镜",
                    (sign * 8.837, y, h - 0.26),
                    (0.015, 0.332, 0.178),
                    diff,
                    0.01,
                )
    box("顶层横梁", (0, 21.89, 12.18), (18.22, 0.66, 0.44), pale, 0.011)
    box("顶层后上槛", (0, 21.96, 13.032), (18.0, 0.44, 1.35), fascia)
    # Freestanding poster backs above the inactive display, visible in 00:22.
    for i, x in enumerate((-1.42, -0.55, 0.43, 1.42)):
        box(
            "楼梯展架背板",
            (x, 15.04, 8.132),
            (0.843, 0.048, 1.82),
            mat("展架背板" + str(i), ("#cfcdd7", "#d7cbab", "#cdc7d0", "#dcd9df")[i]),
            0.011,
        )
        for u in (-0.38, 0.38):
            box("展架支脚", (x + u, 15.1, 7.229), (0.033, 0.51, 0.053), steel)
            box("展架铝边", (x + u, 15.063, 8.12), (0.024, 0.03, 1.834), steel)

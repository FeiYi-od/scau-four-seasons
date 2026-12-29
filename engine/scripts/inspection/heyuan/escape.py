# SPDX-License-Identifier: GPL-3.0-only
"""Separate enclosed escape routes. The flights are illustrative, not a survey."""

import itertools
from math import atan2, cos, hypot, pi, sin

from common import box, glass, group, label, mat, rod
from hall import area
from wings import LEVELS


def build():
    group("18  |  疏散楼梯间 · 示意")
    white = mat("楼梯间墙漆", "#f1eee8", 0.79, noise=0.065)
    tile = mat("疏散踏砖", "#dedbd2", 0.34, 0.07, 0.12)
    kick = mat("黑踢脚", "#3a322f", 0.41)
    steel = mat("疏散扶手", "#b9bec1", 0.24, 0.72, 0.07)
    glow = mat("安全标示白", "#effff9", 0.44, glow=2)
    led = mat("疏散标识绿", "#168553", 0.42, glow=0.64)
    lamp = mat("应急灯", "#f4f6ff", 0.41, glow=5)
    red = mat("窗花红", "#dc0d39", 0.46, glow=0.2)

    def exit_sign(x, y, z):
        box("出口灯箱", (x, y, z), (0.89, 0.068, 0.26), led, 0.014)
        label("出口指示", "安全出口", (x, y - 0.038, z), 0.66, 0.164, glow, 0.002)

    def flight(x, y, z, n, step, rise, width):
        # Positive step faces +Y. Each return run is built in the opposite direction.
        pitch = atan2(rise, step)
        if step < 0:
            pitch -= pi
        box(
            "疏散梯底板",
            (x, y + step * n / 2, z + rise * n / 2 - 0.115),
            (width, hypot(step * n, rise * n), 0.195),
            white,
            0.004,
            (pitch, 0, 0),
        )
        for i in range(n):
            h = z + (i + 1) * rise
            yy = y + (i + 0.5) * step
            box("疏散梯级", (x, yy, h - 0.109), (width, abs(step), 0.218), tile, 0.003)
            for off in (0.031, 0.05, 0.069):
                box(
                    "梯级压纹",
                    (x, yy - step / 2 + off * (1 if step > 0 else -1), h + 0.001),
                    (width - 0.14, 0.007, 0.002),
                    steel,
                )
            if i % 3 == 0 or i == n - 1:
                for s in (-1, 1):
                    xx = x + s * (width / 2 - 0.084)
                    rod("梯栏立杆", (xx, yy, h), (xx, yy, h + 0.947), 0.022, steel)
                    rod("梯栏座", (xx, yy, h), (xx, yy, h + 0.043), 0.048, steel)
        for s in (-1, 1):
            xx = x + s * (width / 2 - 0.084)
            for h in (0.36, 0.65, 0.95):
                rod(
                    "疏散栏杆",
                    (xx, y, z + h + 0.5 * rise),
                    (xx, y + n * step, z + h + rise * (n + 0.5)),
                    0.033 if h > 0.9 else 0.016,
                    steel,
                )

    # The landing behind the small glazed door (08:45) has no outdoor gap.
    for x in (13.88, 20.12):
        box("封闭楼梯侧墙", (x, 31.3, 8.55), (0.24, 9.2, 11.5), white)
        if x < 15:
            box("一楼侧出口上沿", (x, 32.32, 1.4), (0.24, 7.16, 2.8), white)
        else:
            box("一楼楼梯间右墙", (x, 31.3, 1.4), (0.24, 9.2, 2.8), white)
    box("封闭楼梯后墙", (17, 35.85, 7.2), (6.4, 0.24, 14.4), white)
    for z in LEVELS:
        for a, b in ((14, 17.31), (19.35, 20)):
            box("小门边墙", ((a + b) / 2, 26.78, z + 2.23), (b - a, 0.18, 4.46), white)
            box(
                "门侧踢脚", ((a + b) / 2, 26.67, z + 0.078), (b - a, 0.056, 0.156), kick
            )
        box("门上短墙", (18.33, 26.78, z + 3.45), (2.04, 0.18, 2.04), white)
        for x in (17.31, 19.35):
            box("楼梯门框", (x, 26.76, z + 1.215), (0.09, 0.25, 2.43), kick, 0.01)
        box("楼梯门楣", (18.33, 26.76, z + 2.43), (2.12, 0.25, 0.095), kick, 0.006)
        exit_sign(18.33, 26.636, z + 2.69)
        for x in (14.025, 19.975):
            if z or x > 15:
                box("梯壁脚线", (x, 27.84, z + 0.079), (0.039, 2.1, 0.158), kick)
        if z > 0:
            for s in (-1, 1):
                x = 18.33 + 0.493 * s
                box(
                    "应急门玻璃",
                    (x, 26.78, z + 1.21),
                    (0.974, 0.018, 2.35),
                    glass("楼梯玻璃", "#89a8ab", 0.18),
                )
                box(
                    "安全磨砂带",
                    (x, 26.76, z + 1.02),
                    (0.976, 0.008, 0.282),
                    glass("乳白条", "#d8ddd8", 0.66, 0.39),
                )
                u = 18.33 + s * 0.145
                for r in (-1, 1):
                    box(
                        "小门拉手",
                        (u, 26.78 + r * 0.077, z + 1.12),
                        (0.048, 0.05, 1.13),
                        steel,
                        0.005,
                    )
                for h in (0.67, 1.58):
                    rod(
                        "拉手连接柱",
                        (u, 26.695, z + h),
                        (u, 26.865, z + h),
                        0.021,
                        steel,
                    )
                for h in (0.049, 2.36):
                    box("玻璃夹", (x, 26.78, z + h), (0.96, 0.041, 0.078), steel)
            box("门禁底盒", (17, 26.628, z + 1.42), (0.157, 0.08, 0.246), kick, 0.012)
            for i in range(12):
                box(
                    "门禁数字键",
                    (16.961 + i % 3 * 0.038, 26.58, z + 1.357 + i // 3 * 0.04),
                    (0.026, 0.021, 0.026),
                    steel,
                    0.003,
                )
        if z > 9:
            # Red year and two stylised curled-horn cutouts on the observed glass.
            label(
                "新春窗花", "2027", (17.71, 26.75, z + 1.95), 0.324, 0.134, red, 0.003
            )
            for i, ch in enumerate("新年好"):
                label(
                    "门贴",
                    ch,
                    (18.19 + i * 0.146, 26.748, z + 1.85 - i * 0.198),
                    0.126,
                    0.131,
                    red,
                    0.003,
                )
            for x, h in ((17.88, z + 1.57), (18.87, z + 1.95)):
                for xc, zc, rx, rz in [
                    (x, h, 0.203, 0.162),
                    (x - 0.179, h + 0.083, 0.063, 0.068),
                    (x + 0.179, h + 0.083, 0.063, 0.068),
                    (x - 0.074, h, 0.014, 0.024),
                    (x + 0.074, h, 0.014, 0.024),
                    (x, h - 0.056, 0.031, 0.016),
                ]:
                    pts = [
                        (xc + rx * cos(i * pi / 12), 26.745, zc + rz * sin(i * pi / 12))
                        for i in range(25)
                    ]
                    for a, b in itertools.pairwise(pts):
                        rod("剪纸羊纹", a, b, 0.008, red, 6)
        for y in (27.75, 34.7):
            h = z + 4.15
            box("应急照明", (17, y, h), (1.18, 0.19, 0.075), lamp, 0.009)
            area(
                "楼梯天光",
                (17, y, h - 0.11),
                (17, y, z),
                3.7,
                2.15,
                760,
                (1, 0.97, 0.9),
            )
        if z < 9:
            flight(15.465, 28.9, z, 15, 0.3, 0.16, 2.93)
            flight(18.535, 33.4, z + 2.4, 15, -0.3, 0.16, 2.93)
            box("疏散中平台", (17, 34.565, z + 2.29), (6, 2.33, 0.22), tile)
            for y, h in ((28.91, z + 0.96), (33.39, z + 3.36)):
                rod("井口封头", (16.84, y, h), (17.16, y, h), 0.039, steel)
        else:
            for i in range(4):
                rod(
                    "顶层洞口栏杆",
                    (14, 28.84, z + 0.31 + i * 0.25),
                    (17.07, 28.84, z + 0.31 + i * 0.25),
                    0.022,
                    steel,
                )
            for i in range(5):
                x = 14.04 + 0.75 * i
                rod("顶层立柱", (x, 28.84, z), (x, 28.84, z + 1.064), 0.025, steel)
    # At the foot of the stair the passage leaves the building through the
    # unfinished rear elevation. Its location and length are diagrammatic.
    box("首层疏散转弯", (12.85, 26.78, 1.54), (2.36, 0.19, 3.08), white)
    box("首层疏散短廊", (11.67, 32.61, 1.54), (0.22, 11.85, 3.08), white)
    box("首层疏散弯道", (12.64, 38.42, 1.54), (2.02, 0.22, 3.08), white)
    box("首层疏散边墙", (13.47, 46.86, 1.54), (0.22, 16.9, 3.08), white)
    box("首层疏散里墙", (16.33, 44.91, 1.54), (0.22, 18.2, 3.08), white)
    for y in (28, 32, 36):
        area("疏散灯", (12.82, y, 3), (12.82, y, 0), 1.6, 3.8, 470, (1, 0.98, 0.95))
    for i in range(10):
        box(
            "后出口外阶",
            (14.9, 55.45 + i * 0.315, -0.82 - 0.082 * i),
            (2.84, 0.315, 1.64 - 0.164 * i),
            tile,
        )
    box("后出口外平台", (14.9, 54.49, -0.826), (2.87, 1.64, 1.64), tile)
    for i in range(4):
        y = 37.1 + 4.72 * i
        box("出口灯带", (14.9, y, 2.944), (1.1, 0.17, 0.046), lamp)
        area("出口引导灯", (14.9, y, 2.86), (14.9, y, 0), 2, 3.8, 485, (0.97, 1, 0.97))
    box("后通道顶盖", (14.9, 45.41, 3.06), (2.89, 20.24, 0.17), white)
    exit_sign(14.9, 53.31, 2.64)
    # Side lobby doorway (01:25), a distinct short stair down to lower grade.
    for x in (33.89, 36.51):
        box("侧梯墙", (x, 42.4, 1.52), (0.22, 7.25, 5.92), white)
    for a, b in [(30.25, 34), (36.4, 40.23)]:
        box("楼梯间前墙", ((a + b) / 2, 38.89, 2.27), (b - a, 0.22, 4.54), white)
        box("内墙踢脚", ((a + b) / 2, 38.76, 0.083), (b - a, 0.044, 0.166), kick)
    box("侧门梁", (35.2, 38.89, 3.455), (2.4, 0.22, 2.09), white)
    exit_sign(35.2, 38.74, 2.73)
    for x in (34.045, 36.355):
        box(
            "敞开防火门",
            (x, 38.27, 1.19),
            (0.072, 1.11, 2.38),
            mat("防火门", "#bdb7a8", 0.36, 0.29),
            0.008,
        )
        box(
            "防火门压杠",
            (x + (0.067 if x < 35 else -0.067), 38.25, 0.95),
            (0.052, 0.92, 0.054),
            steel,
            0.01,
        )
    for x in (34.019, 36.381):
        for i in range(10):
            box(
                "侧梯踏脚线",
                (x, 40.16 + 0.32 * i, 0.05 - 0.164 * i),
                (0.034, 0.32, 0.146),
                kick,
            )
        box("侧梯脚线", (x, 44.4, -1.569), (0.033, 2.4, 0.143), kick)
    for x in (34.068, 36.315):
        box("疏散外框", (x, 45.64, 0.042), (0.119, 0.189, 3.364), steel, 0.004)
    box("疏散外梁", (35.2, 45.69, 2.47), (2.4, 0.24, 1.68), white)
    exit_sign(35.2, 45.53, 1.88)
    flight(35.2, 43.2, -1.64, 10, -0.32, 0.164, 2.4)
    box("下层出口平台", (35.2, 46, -1.72), (2.4, 5.6, 0.16), tile)
    area(
        "梯底照明", (35.2, 42.2, 3.78), (35.2, 42.2, -1.1), 2, 3.7, 490, (1, 0.95, 0.87)
    )

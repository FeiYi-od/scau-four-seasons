# SPDX-License-Identifier: GPL-3.0-only
"""The traffic-side public entrance, 01:25–02:05. Not the escape stair."""

from math import cos, pi, sin

import outer_yard
from common import glass, group, mat, mesh, rod
from mathutils import Vector
from wings import RIM, Bay


def build():
    group("16  |  荷园食堂 · 临车道入口")
    f = Bay(RIM[2], RIM[1])
    panel, line = f.slab, f.pipe
    w = f.width / 2
    tile = mat("门侧孔雀青", "#759995", 0.54, noise=0.125)
    joint = mat("釉砖浅缝", "#96b1ac", 0.67, noise=0.08)
    porcelain = mat("雨檐白", "#e4e3da", 0.55, noise=0.07)
    rail = mat("柱银", "#c6cbca", 0.31, 0.64, 0.09)
    black = mat("金属缝", "#42474a", 0.47, 0.2)
    dark = mat("窗框铁灰", "#485254", 0.32, 0.56)
    pane = glass("另一入口窗玻璃", "#485e66", 0.55)
    bronze = mat("荷园食堂 · 金字", "#fbc954", 0.24, 0.73, 0.05, 0.24)

    def brick(a, b, h, z, v=0):
        panel("小方砖墙", a, b, v, v + 0.30, h, z, tile)
        # Narrow recessed-looking grid with continuous alignment between panels.
        vtx, fac = [], []

        def face(x, y, top, bottom):
            k = len(vtx)
            vtx.extend(
                f.point(i, v - 0.0015, j)
                for i, j in [(x, bottom), (y, bottom), (y, top), (x, top)]
            )
            fac.append((k, k + 1, k + 2, k + 3))

        for i in range(int(a * 10) + 1, int(b * 10)):
            face(0.1 * i - 0.0013, 0.1 * i + 0.0013, z, h)
        for i in range(int(h * 10) + 1, int(z * 10)):
            face(a, b, 0.1 * i + 0.0013, 0.1 * i - 0.0013)
        if fac:
            mesh("百毫米釉砖缝", vtx, fac, joint)

    for a, b in [(-w, -9.06), (-2.57, -1.57), (5.22, 6.2), (9.26, w)]:
        brick(a, b, -0.42, 15.52)
    brick(-1.57, -0.61, -0.42, 2.52)
    brick(4.41, 5.22, -0.42, 2.52)
    brick(-1.57, 5.22, 2.52, 4.52)
    brick(-9.06, -2.57, -0.42, 0.31)
    brick(5.2, 6.2, -0.42, 17.65, -1.83)
    panel("凸出翼墙", 5.2, 6.2, -1.54, 0.21, -0.42, 17.65, tile)
    panel("翼墙外侧", 6.2, 9.26, 0, 0.25, -0.42, 4.52, porcelain)
    for h in (2.82, 3.74, 4.35, 8.03, 8.8, 12.93, 14.39):
        panel("东侧凸横边", 6.18, 9.29, -0.19, 0.07, h, h + 0.115, tile, 0.006)
    for a, b, h0, num in [
        (-9.06, -2.57, 0.31, 7),
        (-1.57, 5.22, 4.52, 7),
        (6.2, 9.26, 4.52, 3),
    ]:
        for j, (lo, hi) in enumerate(
            [(0.31, 3.98), (4.52, 7.62), (8.16, 11.06), (11.6, 14.6)]
        ):
            if lo < h0:
                continue
            brick(a, b, hi, hi + 0.54)
            step = (b - a) / num
            for k in range(num + 1):
                x = a + k * step
                panel(
                    "大窗竖梃", x - 0.035, x + 0.035, 0.037, 0.19, lo, hi, dark, 0.004
                )
            for z in [lo, lo + 0.64, hi - 0.92, hi]:
                panel("大窗横料", a, b, 0.036, 0.18, z - 0.033, z + 0.033, dark, 0.003)
            for k in range(num):
                x = a + k * step
                for row, (bottom, top) in enumerate(
                    [(lo, lo + 0.64), (lo + 0.64, hi - 0.92), (hi - 0.92, hi)]
                ):
                    if row == 1 and k in (1, 2, 5):
                        panel(
                            "小窗竖挺",
                            x + step / 2 - 0.027,
                            x + step / 2 + 0.027,
                            0.04,
                            0.18,
                            bottom,
                            top,
                            dark,
                        )
                    if row == 1 and j > 0 and k == (j + 1) % num:
                        drop = (top - bottom) * 0.19
                        pts = [
                            f.point(u, v, z)
                            for u, v, z in [
                                (x, -drop, bottom),
                                (x + step, -drop, bottom),
                                (x + step, 0.115, top),
                                (x, 0.115, top),
                            ]
                        ]
                        mesh("外推玻璃", pts, [(0, 1, 2, 3)], pane)
                        for l, r in zip(pts, pts[1:] + pts[:1]):
                            rod("外推扇边", l, r, 0.032, dark)
                    else:
                        panel(
                            "大窗玻璃",
                            x + 0.025,
                            x + step - 0.025,
                            0.118,
                            0.14,
                            bottom,
                            top,
                            pane,
                        )
    panel("顶层窗眉", -w, w, -0.06, 0.31, 15.11, 15.53, tile)
    panel("窗顶挑檐封口", -w, w, -0.13, 0.38, 15.52, 15.68, porcelain)
    for i, ch in enumerate("荷园食堂"):
        u = 1.9 + (i - 1.5) * 1.02
        f.sign("背面金字", ch, u, -0.077, 3.47, 0.505, 0.53, bronze, 0.057)
    # Hanger rods, clevis plates, glass roof and seam clamps.
    for i in range(4):
        u = -1.49 + i * 1.695
        panel(
            "雨棚玻璃",
            u + 0.012,
            u + 1.68,
            -1.74,
            0.016,
            4.22,
            4.253,
            glass("浅绿雨篷", "#7ba9a3", 0.32),
        )
    for i in range(5):
        u = -1.49 + i * 1.695
        panel("平挑方钢", u - 0.037, u + 0.037, -1.85, 0.01, 4.13, 4.222, rail, 0.006)
        for v in (-0.31, -1.43):
            panel(
                "夹胶点爪",
                u - 0.085,
                u + 0.085,
                v - 0.047,
                v + 0.047,
                4.255,
                4.28,
                rail,
                0.006,
            )
        if i in (1, 3):
            line("斜拉钢索", (u, -1.57, 4.25), (u, -0.058, 5.02), 0.025, rail)
            line("墙端锚头", (u, 0, 5.02), (u, -0.12, 5.02), 0.076, dark)
    panel("滴水边", -1.64, 5.38, -1.75, -1.68, 4.16, 4.24, rail)
    panel("帘头罩壳", -0.72, 4.51, -0.27, 0.33, 2.48, 2.66, rail, 0.012)
    vinyl = glass("软帘乳白", "#c3c3b6", 0.39, 0.33)
    hem = mat("门帘压边", "#9b9d97", 0.42, 0.49)
    for i in range(11):
        a = -0.61 + i * 5.02 / 11
        pts = []
        for j in range(7):
            t = j / 6
            for k in (0, 1):
                pts.append(
                    f.point(
                        a + k * 0.455,
                        -0.15 + t * (0.038 * cos(i + k) + 0.095 * sin(i * 1.1 + k)),
                        2.49 - 2.434 * t + 0.022 * sin(i + k) * t,
                    )
                )
        mesh(
            "入口摆帘",
            pts,
            [(j, j + 2, j + 3, j + 1) for j in range(0, 12, 2)],
            vinyl,
            smooth=True,
        )
        rod("帘脚坠条", pts[-2], pts[-1], 0.018, rail)
        rod("帘边筋", pts[0], pts[-2], 0.007, hem, 8)
    inner = glass("玻璃内扇", "#8fcac1", 0.16)
    for s in (-1, 1):
        u = 1.9 + s * 1.875
        panel("玻璃门侧片", u - 0.625, u + 0.625, 0.39, 0.407, 0.025, 2.48, inner)
        u = 1.9 + s * 1.242
        panel("敞开内门", u - 0.008, u + 0.008, 0.40, 1.63, 0.024, 2.48, inner)
        for z in (0.07, 1.037, 1.102, 2.43):
            panel("门贴横带", u - 0.014, u + 0.014, 0.40, 1.63, z, z + 0.025, rail)
        for d in (-1, 1):
            line(
                "竖门把手",
                (u + 0.057 * d, 1.48, 0.78),
                (u + 0.057 * d, 1.48, 1.76),
                0.019,
                dark,
            )
        for z in (0.86, 1.66):
            line("把手座", (u - 0.062, 1.48, z), (u + 0.062, 1.48, z), 0.014, rail)
    panel("风幕机", -0.62, 4.42, 0.31, 0.58, 2.5, 2.83, porcelain, 0.02)
    for k in range(97):
        u = -0.52 + 0.05 * k
        panel("风幕出风缝", u, u + 0.019, 0.58, 0.59, 2.56, 2.77, dark)
    for i, u in enumerate((-1.1, 4.88)):
        panel(
            "洗石花池",
            u - 0.51,
            u + 0.51,
            -1.36,
            -0.32,
            0.0,
            0.54,
            mat("洗石米灰", "#b9afa0", 0.69, noise=0.54),
            0.013,
        )
        panel(
            "花池土",
            u - 0.473,
            u + 0.473,
            -1.32,
            -0.35,
            0.54,
            0.556,
            mat("花土", "#493925", noise=0.4),
        )
        x, y, z = f.point(u, -0.84, 0.556)
        cycad(x, y, z)
    # Canopy with a real skylight slot, segmented metal columns and stairs down.
    for a, b, c, d in [
        (-10, 10, -7.8, -4.1),
        (-10, 10, -1.75, 0.35),
        (-10, -6, -4.1, -1.75),
        (2.8, 10, -4.1, -1.75),
    ]:
        panel("高檐天井边", a, b, c, d, 17.47, 17.9, porcelain, 0.018)
    for x in (-8.3, -4, 0, 4.1, 8.3):
        panel("屋檐肋梁", x - 0.105, x + 0.105, -7.74, 0.32, 17.13, 17.48, porcelain)
    for u in (-6.96, 5.74):
        line("立柱背缝", (u, -6.4, 0), (u, -6.4, 17.47), 0.547, black, 56)
        for j in range(14):
            line(
                "大堂外银柱",
                (u, -6.4, j * 1.25 + 0.011),
                (u, -6.4, (j + 1) * 1.25 - 0.009),
                0.56,
                rail,
                64,
            )
        for j in range(4):
            a = j * pi / 2
            uv = (u + 0.56 * sin(a), -6.4 + 0.56 * cos(a))
            line("竖向嵌缝", (*uv, 0), (*uv, 17.48), 0.007, black, 8)
    granite = mat("东门平台石", "#c1bfba", 0.63, noise=0.28)
    panel("临路平台", -11, 11, -9.3, 0.18, -1.62, -0.004, granite)
    for j in range(23):
        u = -11 + j
        panel("平台分缝", u, u + 0.006, -9.3, -0.003, -0.004, -0.003, joint)
    for j in range(9):
        v = -9.29 + j
        panel("平台横缝", -11, 11, v, v + 0.005, -0.004, -0.003, joint)
    for i in range(10):
        v = -9.3 - 0.34 * i
        z = -0.164 * (i + 1)
        panel("车道下行台阶", -6.3, 6.3, v - 0.34, v, -1.74, z, granite)
        panel("台阶防滑", -6.3, 6.3, v - 0.322, v - 0.29, z, z + 0.004, black)
    for a, b in [(-10.9, -6.34), (6.34, 10.9)]:
        for i in range(5):
            u = a + i * (b - a) / 4
            line("平台栏杆", (u, -9.18, 0), (u, -9.18, 1.1), 0.032, rail)
        for h in (0.18, 0.54, 0.86, 1.1):
            line("平台水平杆", (a, -9.18, h), (b, -9.18, h), 0.029, rail)
    group("17  |  路锥与坡下止车桩")
    red = mat("路锥红", "#c42522", 0.41)
    for j in range(4):
        u = -5.46 + j * 1.38
        panel("路锥胶座", u - 0.17, u + 0.17, -5.15, -4.81, 0, 0.038, black, 0.011)
        for i in range(19):
            z = 0.038 + 0.032 * i
            line(
                "锥体",
                (u, -4.98, z),
                (u, -4.98, z + 0.032),
                0.147 - i * 0.0065,
                red if i // 3 % 2 == 0 else porcelain,
                20,
            )
    for i in range(10):
        u = (i - 4.5) * 1.34
        for j in range(6):
            line(
                "黄黑止车桩",
                (u, -13.15, -1.64 + j * 0.106),
                (u, -13.15, -1.534 + j * 0.106),
                0.067,
                black if j % 2 == 0 else bronze,
            )

    # 01:38. Sloped verge, yellow crossing, staggered scooter row.
    asphalt = mat("临路沥青", "#696963", 0.82, noise=0.37)
    warning = mat("路面标黄", "#ddc77d", 0.74, noise=0.19)
    ground = mat("路缘人行砖", "#ad9c8c", 0.73, noise=0.31)
    grass = mat("路旁绿地", "#5d743c", 0.81, noise=0.42)
    panel("车道", -30, 30, -29.7, -16, -1.76, -1.633, asphalt)
    panel("平台外铺装", -17, 17, -16.1, -12.72, -1.76, -1.625, ground)
    panel("对侧绿化", -31, 30, -43.5, -29.7, -1.762, -1.44, grass)
    for k in range(9):
        v = -24.65 + k * 0.64
        panel("路口斑马线", -2.13, 2.5, v, v + 0.326, -1.638, -1.628, warning)
    for k in range(31):
        u = -16 + k * 1.06
        panel("路缘石", u, u + 1.046, -16.12, -15.84, -1.695, -1.589, granite, 0.011)
    for i in (-1, 1):
        u = i * 8.78
        panel("平台侧绿带", u - 2.41, u + 2.41, -14, -9.31, -1.76, -1.448, grass)
    for x in (-7.43, 6.23):
        for z in (1.22, 1.28):
            line(
                "柱脚黄带",
                (x + (0.47 if x < 0 else -0.49), -6.4, z),
                (x + (0.47 if x < 0 else -0.49), -6.4, z + 0.05),
                0.563,
                warning,
                52,
            )
    # Louver over the small rust coloured wall outlet at the right edge.
    for i in range(12):
        a = i * pi / 24
        x = 7.535 + 0.63 * sin(a)
        h = 2.26 - 0.61 * (1 - cos(a))
        panel(
            "弧形罩",
            x - 0.054,
            x + 0.054,
            -0.43,
            0.018,
            h - 0.047,
            h + 0.047,
            mat("红锈雨罩", "#98513b", 0.57, 0.26, 0.24),
        )
    panel("侧面出风口", 7.36, 8.19, -0.026, 0, 1.42, 2.16, dark)
    for i in range(9):
        panel(
            "排风百叶",
            7.38,
            8.18,
            -0.119,
            -0.01,
            1.47 + 0.068 * i,
            1.5 + 0.068 * i,
            rail,
        )
    bikes = outer_yard.Parts("66  |  临路散停车辆", outer_yard.palette())
    for j, u in enumerate((-8.9, -7.35, -4.41, -2.97, 3.2, 4.27, 5.51, 7.91, 9.55)):
        at = f.point(u, -14.74, 0)
        end = f.point(u + 0.44 * cos(j), -13.71, 0)
        frame = outer_yard.Bay(bikes, at[:2], end[:2])
        frame.start.z = -1.62
        outer_yard.moped(frame, ("cream", "dark", "mint")[j % 3], j % 4 == 0)
    bikes.finish("坡下停车")


def cycad(x, y, z):
    # Cycad fronds have two rows of leaflets and bow at their free tips.
    bark = mat("苏铁鳞茎", "#584430", 0.78, noise=0.38)
    rod("苏铁茎", (x, y, z), (x, y, z + 0.47), 0.114, bark, 16)
    for i in range(9):
        rod(
            "残叶痕",
            (x, y, z + i * 0.05),
            (x, y, z + 0.035 + i * 0.05),
            0.127,
            bark,
            16,
        )
    for j, col in enumerate(("#51632b", "#455b26", "#677839", "#364e22")):
        leaf = mat("羽叶" + str(j), col, 0.51, noise=0.16)
        verts = []
        faces = []
        for i in range(j, 41, 4):
            a = i * 2.399
            way = Vector((cos(a), sin(a), 0))
            out = Vector((-sin(a), cos(a), 0))
            origin = Vector((x, y, z + 0.432))

            def spine(t, i=i, origin=origin, way=way):
                return (
                    origin
                    + way * t * (0.76 - 0.013 * i)
                    + Vector((0, 0, (0.96 + 0.01 * i) * t - (1.17 - 0.021 * i) * t * t))
                )

            for k in range(7):
                rod("苏铁叶脉", spine(k / 7), spine((k + 1) / 7), 0.0055, leaf, 5)
            for k in range(1, 24):
                t = k / 24
                for sign in (-1, 1):
                    tip = spine(t + 0.096) + sign * out * (0.036 + 0.084 * sin(t * pi))
                    q = len(verts)
                    verts.extend((spine(t), tip, tip + way * 0.014, spine(t + 0.028)))
                    faces.append((q, q + 1, q + 2, q + 3))
        mesh("羽状小叶", verts, faces, leaf)

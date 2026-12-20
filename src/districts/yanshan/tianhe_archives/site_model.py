# SPDX-License-Identifier: GPL-3.0-only
import json
from math import atan2, cos, pi, sin, tau

import bpy
from mathutils import Vector

from parts import Part as P
from parts import word


def build(L, group, post, seq, curtain, rng, D, root):
    group("03  路网 ／ 现状边线 · 校道 · 院落")

    def xy(u, v):
        a = atan2(18, 399)
        x = (u - 790) / 9.74
        y = (465 - v) / 9.74
        return (x * cos(a) - y * sin(a), x * sin(a) + y * cos(a))

    p = P("基底与道路铺装", 0)
    p.box(0, 0, -0.43, 850, 850, 0.86, "芝")
    for name, z, key, faces, sides, edge in json.loads((root / "site.json").read_text()):
        for f in faces:
            a, b, c = [Vector((v[0], v[1], v[2] if len(v) == 3 else z)) for v in f]
            if (b - a).cross(c - a).z < 0:
                b, c = c, b
            p.add([a, b, c], [(0, 1, 2)], key)
        for s in sides:
            for a, b in zip(s, s[1:]):
                p.add([(*a, z), (*b, z), (*b, 0), (*a, 0)], [(0, 1, 2, 3)], edge)
    p.finish()
    p = P("入口广场 ／ 火烧面花岗岩", 0)
    for i in range(-10, 10):
        for j in range(15):
            # A flush stone crossing replaces the raised podium across the lane.
            y = -30.59 - 0.6 * j
            h = 0.142 if j < 3 else 0.021
            if j >= 3 and abs(i + 0.5) > 9:
                continue
            if j == 3:
                p.box(0.8 * (i + 0.5), y, 0.064, 0.797, 0.608, 0.027, "石", (0.199, 0, 0))
            elif j < 3:
                p.box(0.8 * (i + 0.5), y, h - 0.009, 0.797, 0.597, 0.018, "阶")
            elif j <= 14:
                p.box(
                    0.8 * (i + 0.5), y, h - 0.003, 0.797, 0.597, 0.006, "石" if i not in [-9, 8] else "路缘"
                )
    p.box(0, -11, 0.277, 44.56, 22.5, 0.55, "石")
    p.box(0, -1, 0.277, 55.9, 24.55, 0.55, "石")
    p.box(0, 11, 0.277, 41, 4.4, 0.55, "石")
    p.finish()
    p = P("院墙 ／ 黑钢 · 花岗岩压顶", 0)

    def fence(a, b):
        a, b = Vector(a), Vector(b)
        v = b - a
        l = v.length
        t = atan2(v.y, v.x)
        c = (a + b) / 2
        for h, size, k in [
            (0.102, 0.203, "炭岩"),
            (0.219, 0.052, "炭岩"),
            (0.56, 0.046, "黑钢"),
            (1.84, 0.045, "黑钢"),
            (2.02, 0.05, "黑钢"),
        ]:
            p.box(*c, h, l, 0.31 if h < 0.5 else 0.054, size, k, (0, 0, t))
        for i in range(round(l / 0.18) + 1):
            x, y = a + v * i / round(l / 0.18)
            p.box(x, y, 1.159, 0.033, 0.034, 1.85, "黑钢")
            p.bar((x, y, 2.08), (x, y, 2.18), 0.042, "黑钢", 4, 0.003)
        for i in seq(0, 1, round(l / 3)):
            x, y = a + v * i
            p.box(x, y, 1.26, 0.123, 0.123, 1.99, "黑钢")
            p.box(x, y, 2.24, 0.175, 0.175, 0.092, "黑钢")
            post(p, x, y, 2.28, 2.4, 0.067, "黑钢")

    for chain in [
        [
            (-4.65, -44.92),
            xy(674, 896),
            xy(318, 735),
            xy(378, 420),
            xy(382, 130),
            xy(1411, 227),
            xy(992, 960),
            xy(923, 960),
            (8.2, -44.92),
        ]
    ]:
        for a, b in zip(chain, chain[1:]):
            fence(a, b)
    for i in range(20):
        x = -4.59 + i * 0.385
        for s in D:
            post(p, x, -44.9 + 0.13 * s, 0.088, 1.77, 0.031, "黑钢")
            p.bar((x, -44.9 + 0.13 * s, 0.29), (x + 0.385, -44.9 + 0.13 * s, 1.086), 0.021, "黑钢", 6)
            p.bar((x, -44.9 + 0.13 * s, 1.086), (x + 0.385, -44.9 + 0.13 * s, 0.29), 0.021, "黑钢", 6)
            p.bar(
                (x - 0.048, -44.9 + 0.13 * s, 0.106),
                (x + 0.048, -44.9 + 0.13 * s, 0.106),
                0.094,
                "黑钢",
                10,
            )
        p.bar((x + 0.1925, -45.045, 0.688), (x + 0.1925, -45.079, 0.688), 0.026, "alu", 8)
        p.bar((x, -45.03, 1.741), (x, -44.77, 1.741), 0.032, "黑钢")
    p.box(3.17, -44.91, 0.946, 0.59, 0.69, 1.635, "黑钢")
    p.box(3.17, -45.268, 0.96, 0.39, 0.03, 0.84, "alu")
    p.box(3.17, -45.28, 1.557, 0.42, 0.05, 0.164, "red")
    for x in [2.99, 3.35]:
        p.bar((x, -45.08, 0.112), (x, -44.74, 0.112), 0.1, "黑钢")
    for x in [3.55, 4.52]:
        post(p, x, -44.9, 0.02, 1.77, 0.038, "黑钢")
    for h in [0.18, 1.66]:
        p.bar((3.55, -44.9, h), (4.52, -44.9, h), 0.027, "黑钢")
    for x in seq(3.71, 4.36, 4):
        post(p, x, -44.9, 0.19, 1.66, 0.013, "黑钢")
    for x in [-4.68, 4.7]:
        p.box(x, -44.92, 1.18, 0.18, 0.19, 2.23, "黑钢")
    p.finish()
    p = P("值班亭 ／ 玻璃窗 · 压边", 0.005)
    for z, w, d, h, k in [
        (0.574, 3.29, 2.79, 1.07, "黑钢"),
        (1.109, 3.35, 2.88, 0.076, "alu"),
        (2.45, 3.46, 3.01, 0.15, "黑钢"),
        (2.57, 3.85, 3.25, 0.14, "alu"),
        (2.71, 3.92, 3.29, 0.14, "黑钢"),
    ]:
        p.box(6.46, -43.46, z, w, d, h, k)
    for s in D:
        curtain(p, 6.46, -43.46 + 1.32 * s, 1.11, 3.2, 1.31, 5, 1, 0, True)
        curtain(p, 6.46 + s * 1.56, -43.46, 1.11, 2.63, 1.31, 3, 1, pi / 2, True)
        for j in D:
            p.box(6.46 + s * 1.56, -43.46 + j * 1.32, 1.84, 0.13, 0.13, 1.74, "黑钢")
    p.box(6.54, -44.21, 1.401, 0.51, 0.07, 0.36, "black")
    p.box(6.46, -43.46, 0.068, 3.31, 2.82, 0.119, "炭岩")
    p.box(6.54, -44.36, 1.18, 2.76, 0.67, 0.077, "木")
    p.box(6.46, -44.648, 2.219, 3.23, 0.057, 0.082, "黑钢")
    for i in range(9):
        p.box(6.47, -44.36 + i * 0.25, 2.36, 3.025, 0.143, 0.074, "百叶灰")
    p.box(6.46, -42.2, 1.747, 3.17, 0.04, 1.31, "门厅深色")
    x, y = 12.5, -47.9
    p.pad(x, y, 0.062, 0.369, 0.4, 0.08, 0.056, "黑钢")
    p.bar((x, y, 0.094), (x, y, 0.867), 0.159, "blue", 12, 0.053)
    p.bar((x, y, 0.545), (x, y, 0.614), 0.101, "white", 12, 0.089)
    p.bar((x, y, 0.857), (x, y, 0.928), 0.064, "blue", 10)
    p.finish()
    p = P("道路附属 ／ 灯杆 · 路牌 · 隔车柱", 0.002)
    for u, v in [
        (406, 1015),
        (1321, 1014),
        (1794, 1012),
        (169, 814),
        (274, 369),
        (787, 1308),
        (1096, 844),
        (405, 647),
        (1043, 207),
        (507, 182),
    ]:
        x, y = xy(u, v)
        post(p, x, y, 0.1, 0.8, 0.14, "炭岩")
        p.bar((x, y, 0.78), (x, y, 6.3), 0.083, "alu", 10, 0.045)
        p.bar((x, y, 5.76), (x, y - 1.41, 6.35), 0.04, "alu")
        p.bar((x, y, 6.28), (x, y - 1.7, 6.35), 0.045, "alu")
        p.pad(x, y - 1.57, 6.37, 0.29, 0.79, 0.098, 0.095, "dark")
        p.box(x, y - 1.59, 6.302, 0.22, 0.6, 0.044, "light")
    for u, v, name in [(660, 1016, "华农紫薇路"), (956, 1160, "华农玉泉南路")]:
        x, y = xy(u, v)
        post(p, x, y, 0.1, 2.89, 0.044, "alu")
        p.box(x, y, 2.67, 1.92, 0.11, 0.49, "pale")
        p.box(x, y - 0.055, 2.67, 1.88, 0.023, 0.447, "ink")
        word(name, x, y - 0.071, 2.68, 1.38, 0.223, "pale")
    p.finish()
    group("04  植被 ／ 校园林荫与院内庭树")

    def canopy(p, c, r, k):
        # small angular sprays with a darker interior
        c = Vector(c)

        def unit():
            a = rng.uniform(0, tau)
            b = rng.uniform(-1, 1)
            v = (1 - b * b) ** 0.5
            return Vector((v * cos(a), v * sin(a), b))

        for i in range(125):
            u = unit()
            a = c + u * r * rng.uniform(0.38, 1.13)
            m = rng.choice([k, k, "青", "树"] if k != "秋" else ["秋", "秋", "禾"])
            for j in range(4):
                v = unit() * (r * rng.uniform(0.11, 0.28))
                w = unit() * (r * rng.uniform(0.08, 0.2))
                b = a + 0.16 * r * unit()
                p.add([b - v, b + w, b + v, b - w + Vector((0, 0, 0.075))], [(0, 1, 2), (2, 3, 0)], m)
        ring = [
            c + Vector((cos(t) * r * 0.63, sin(t) * r * 0.63, rng.uniform(-0.23, 0.22) * r))
            for t in seq(0, tau, 7)[:-1]
        ]
        p.add(
            ring + [c + Vector((0, 0, r * 0.59)), c - Vector((0, 0, r * 0.6))],
            [(i, (i + 1) % 7, 7) for i in range(7)] + [((i + 1) % 7, i, 8) for i in range(7)],
            k,
        )

    def sapling(j):
        p = P("榕樟树形 " + str(j), 0)
        p.bar((0, 0, 0), (0.22, 0.07, 4.8), 0.21, "干", 9, 0.076)
        for i in range(9):
            t = i * 2.4 + j
            a = Vector((0.14, 0.04, 2.25 + i * 0.24))
            r = (2.1 - i * 0.147) * rng.uniform(0.7, 1.3)
            c = Vector((r * cos(t), r * sin(t), 4.2 + i * 0.43))
            b = a.lerp(c, 0.63) - Vector((0, 0, 0.43))
            p.bar(a, b, 0.106, "干", 7, 0.058)
            p.bar(b, c, 0.064, "干", 6, 0.019)
            for t2 in [t - 0.7, t + 0.7]:
                h = c + Vector((cos(t2) * 0.83, sin(t2) * 0.83, 0.16))
                p.bar(b, h, 0.043, "干", 6, 0.012)
                canopy(
                    p,
                    h,
                    rng.uniform(1.12, 1.73),
                    "秋"
                    if j == 3
                    else rng.choice(["林", "树", "树", "青"] if i < 6 else ["青", "禾", "树"]),
                )
        return p.finish()

    trees = [sapling(i) for i in range(4)]

    def tree(u, v, s, typ=None):
        # Keep trunks off the asphalt and out of the pond.
        pt = xy(u, v)
        for a, b, c in protected:
            side = [
                (w[0] - z[0]) * (pt[1] - z[1]) - (w[1] - z[1]) * (pt[0] - z[0])
                for z, w in ((a, b), (b, c), (c, a))
            ]
            if min(side) >= 0 or max(side) <= 0:
                return
        t = trees[rng.randrange(3) if typ is None else typ]
        o = t.copy()
        o.data = t.data
        L.COL.objects.link(o)
        o.location = (*xy(u, v), 0.02)
        o.scale = (s, s, s * rng.uniform(0.92, 1.16))
        o.rotation_euler.z = rng.random() * tau

    protected = [
        f
        for name, z, k, fs, _, _ in json.loads((root / "site.json").read_text())
        if k in ("湖", "沥青")
        for f in fs
    ]
    for u, v, s, j in [
        (517, 855, 1.32, 0),
        (400, 878, 1.73, 0),
        (556, 923, 0.68, 2),
        (592, 880, 0.47, 2),
        (669, 884, 0.54, 1),
        (904, 872, 0.61, 3),
        (973, 930, 0.68, 2),
        (1030, 952, 0.95, 1),
        (1242, 942, 1.38, 0),
        (458, 1182, 0.88, 2),
    ]:
        tree(u, v, s, j)
    for u in range(372, 2022, 72):
        if u > 1090:
            tree(u, 973 + rng.uniform(-11, 10), rng.uniform(0.87, 1.53))
        if u < 689 or u > 1230:
            tree(u, 1190, rng.uniform(0.83, 1.36))
    for i in range(11):
        tree(350 + 30 * sin(i / 4), 150 + i * 50, rng.uniform(0.71, 1))
        tree(472 + i * 58, 146 + i * 4, rng.uniform(0.64, 0.97))
        tree(1360 - 25 * i, 308 + 52 * i, rng.uniform(0.52, 0.9))
    for i in range(28):
        tree(rng.uniform(1430, 2130), rng.uniform(-245, 931), rng.uniform(0.84, 1.86))
        tree(rng.uniform(-608, -242), rng.uniform(-452, 1762), rng.uniform(1.29, 2.39))
        tree(rng.uniform(395, 1560), rng.uniform(-615, -144), rng.uniform(1.16, 1.8))
    for i in range(18):
        tree(66 - i * i * 0.9, 90 + i * 72, rng.uniform(0.87, 1.37))
    for s in D:
        for i in range(8):
            tree(
                778 + s * (112 + i * 14),
                754 + i * 0.78,
                rng.uniform(0.34, 0.55),
                3 if i in [3, 6] else i % 3,
            )
    for ob in trees:
        bpy.data.objects.remove(ob, do_unlink=True)
    p = P("南侧矮绿篱", 0)
    for s in D:
        for i in range(36):
            x = s * (9.44 + i * 0.34)
            y = -25.27
            canopy(p, (x, y, 0.56), 0.55, "树")
        for i in range(19):
            x = s * ((6 if s < 0 else 9.71) + i * 0.375)
            y = -43.17 if s > 0 else -43.1 + i * 0.136
            canopy(p, (x, y, 0.54), 0.61, "林")
    p.finish()

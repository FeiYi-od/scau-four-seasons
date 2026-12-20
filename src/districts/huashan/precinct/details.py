# SPDX-License-Identifier: GPL-3.0-only
"""Huashan photo studies, in survey metres. All coordinates use the local ground."""

from math import cos, sin, atan2, tau, pi, hypot
from random import Random
from mathutils import Vector
import parts as L
from parts import Part as P

rng = Random(613986242)


def surfaces(mat):
    for name, c in [
        ("莲", 0xBC3B72),
        ("藏蓝", 0x173A51),
        ("深砖", 0x894C42),
        ("淡砖", 0xC37E6D),
        ("水泥", 0xA59D8F),
        ("晴蓝", 0x3280A8),
        ("栏", 0x444C51),
        ("白釉", 0xECE8DB),
        ("木地", 0xCE9C70),
        ("帘", 0x761821),
        ("舞台", 0x27212A),
        ("蓝屏", 0x146690),
    ]:
        mat(name, c, 0.56)
    mat("白条砖", 0xD3CDBC, 0.69, noise=(0x948E84, (4, 3, 24), 0.009))
    mat("红方砖", 0xB47869, 0.64, noise=(0x9F5D54, (21, 23, 26), 0.003))
    mat("暖窗", 0xFFEBB6, 0.22, 0, 2.05)
    mat("冷窗", 0xD9EEFF, 0.24, 0, 2.82)
    mat("场灯", 0xFFF9DA, 0.23, 0, 15.0)
    mat("清玻", 0x567482, 0.17, 0.34)
    mat("反光", 0x88B5BF, 0.21, 0.26)
    mat("文化墙", 0xEEE6D4, 0.62, noise=(0xD3BE9C, (43, 50, 44), 0.002))
    mat("筒瓦", 0x815043, 0.69, noise=(0x673F39, (15, 4, 1), 0.006))


def beam(p, a, b, w, d, k):
    v = Vector(b) - Vector(a)
    p.box(*((Vector(a) + Vector(b)) / 2), v.length, w, d, k, v.to_track_quat("X", "Z").to_euler())


def lake(group, place, transform, geo):
    group("西湖 · 石拱桥与护岸")
    r = next(r for r in geo["roads"] if r["id"] == 613986242)
    a, b = map(Vector, r["xy"])
    A = (a + b) / 2
    H = (a - b).length / 2
    W = r["width_m"] / 2
    T = transform(*A, atan2(b.y - a.y, b.x - a.x))
    p = P("西湖人行桥 613986242", 0.006)

    # Stone arch, solid abutments and two strings of hanging chain.
    def z(u):
        return 0.015 + 1.69 * max(0, 1 - (u / 10) ** 2) ** 1.45

    def lower(u):
        return -0.23 + 1.36 * max(0, 1 - (u / 8.25) ** 2) ** 0.77

    for i in range(96):
        u = H * (i / 48 - 1)
        v = u + H / 48
        pts = [(t, y, h(t)) for y in [-W, W] for t, h in [(u, lower), (v, lower), (v, z), (u, z)]]
        p.add(
            pts,
            [(0, 1, 2, 3), (4, 7, 6, 5), (0, 4, 5, 1), (2, 6, 7, 3), (0, 3, 7, 4), (1, 5, 6, 2)],
            "水泥",
        )
        beam(p, (u, 0, z(u)), (v, 0, z(v)), W * 2 + 0.13, 0.092, "石")
        for sign in (-1, 1):
            q = sign * (W + 0.03)
            beam(
                p,
                (u, q, lower(u) + 0.129),
                (v, q, lower(v) + 0.129),
                0.097,
                0.266,
                "青石" if i % 3 else "水泥",
            )
    for s in [-1, 1]:
        p.box(s * 12.41, 0, -0.266, 6.02, 2 * W + 0.44, 0.525, "岸")
        y = s * (W - 0.036)
        for i in range(21):
            u = (i - 10) * H / 10
            p.bar((u, y, z(u)), (u, y, z(u) + 0.99), 0.094, "石", 8, 0.084)
            p.bar((u, y, z(u) + 0.99), (u, y, z(u) + 1.062), 0.086, "石", 8, 0.056)
            if i == 20:
                continue
            for h in [0.49, 0.9]:

                def link(t):
                    return (u + t * H / 10, y, z(u) * (1 - t) + z(u + H / 10) * t + h - 0.55 * t * (1 - t))

                for j in range(8):
                    p.bar(link(j / 8), link((j + 1) / 8), 0.017, "栏", 6)
        for j in range(5):
            x = s * (10.3 + j)
            p.box(x, y * s - 0.04, 0.215, 0.96, 0.4, 0.353, "岸")
            for k in range(12):
                p.box(
                    x + rng.uniform(-0.5, 0.5),
                    y * s + rng.uniform(-0.18, 0.18),
                    rng.uniform(0.41, 0.64),
                    0.17,
                    0.14,
                    0.16,
                    rng.choice(["莲", "禾", "林", "朱"]),
                    (0, 0.4, k),
                )
    for s in [-1, 1]:
        L.lamp("桥边暖光", (s * 11, 1.2, 3.8), 102, 1.8, 1.5, (1, 0.548, 0.21), aim=(s * 9.8, 0, 0.22))
    p.finish()
    place(T)
    p = P("湖畔 · 花带和砌石矮墙", 0)
    ring = next(r["xy"] for r in geo["water"] if r["id"] == 613986283)
    for a, b in zip(ring, ring[1:]):
        a, b = Vector(a), Vector(b)
        if (a - b).length < 0.05:
            continue
        n = int((b - a).length / 0.85) + 1
        for i in range(n):
            x, y = a.lerp(b, (i + 0.5) / n)
            if abs(x + 1223.42) < 9:
                continue
            rot = (0, 0, atan2(b.y - a.y, b.x - a.x))
            p.box(x, y, 0.047, (b - a).length / n, 0.36, 0.275, "岸", rot)
            if x < -1275 or y > 358:
                p.box(x, y, 0.254, 0.88, 0.41, 0.239, "树", rot)
                for j in range(3):
                    p.box(
                        x + rng.uniform(-0.31, 0.31),
                        y + rng.uniform(-0.16, 0.16),
                        0.421,
                        0.206,
                        0.199,
                        0.169,
                        rng.choice(["莲", "朱", "花"]),
                        (0.46, 0.12, j),
                    )
    p.finish()


def stadium(group, place, transform, track):
    group("田径场西侧 · 实拍三栋配楼")
    T = transform(*track)
    # Looking west, north is on the right. The roof ridges run east-west.
    for idx, (x, y, w, d, h) in enumerate(
        [(-60.7, -23.8, 12.95, 17, 4.77), (-61, -7.85, 18.34, 18.4, 4.58), (-61.8, 16.65, 28.14, 20, 8.31)]
    ):
        p = P(["西看台南侧 · 赭红坡顶房", "西看台中段 · 浅灰坡顶房", "西看台北侧 · 平顶二层楼"][idx], 0.016)
        front = x + d / 2
        p.box(x, y, h / 2 - 0.088, d, w, h + 0.3, "白条砖" if idx != 1 else "檐")
        for z in [0.21, h - 0.08] + ([4.26] if idx == 2 else []):
            p.box(x, y, z, d + 0.2, w + 0.2, 0.21, "水泥")
        if idx < 2:
            for s in [-1, 1]:
                f = x + d / 2 * s
                p.add(
                    [(f, y - w / 2, h), (f, y + w / 2, h), (f, y, h + 2.39)],
                    [(0, 1, 2) if s == 1 else (2, 1, 0)],
                    "白条砖",
                )
                k = "筒瓦" if idx == 0 else "路缘"
                beam(p, (x, y, h + 2.42), (x, y + s * (w / 2 + 0.42), h - 0.1), d + 0.92, 0.14, k)
                for j in range(int(d * 4) + 1):
                    u = x - d / 2 + j * 0.25
                    p.bar((u, y, h + 2.52), (u, y + s * (w / 2 + 0.42), h - 0.026), 0.028, k, 6)
            p.bar((x - d / 2 - 0.5, y, h + 2.51), (front + 0.5, y, h + 2.51), 0.101, "石", 10)
        else:
            for s in [-1, 1]:
                p.box(x + s * (d / 2 - 0.12), y, h + 0.32, 0.23, w, 0.72, "白条砖")
                p.box(x, y + s * (w / 2 - 0.12), h + 0.32, d, 0.23, 0.72, "白条砖")
            for i in range(7):
                p.box(front - 1.6, y - 10 + i * 3.24, h + 0.66, 1.15, 1.44, 1.31, "阶")
                p.bar(
                    (front - 1.6, y - 10 + i * 3.24, h + 1.294),
                    (front - 1.6, y - 10 + i * 3.24, h + 1.369),
                    0.43,
                    "栏",
                    12,
                )
            for t in [y - w / 2 + 0.8, y - 3.6, y + 4.8, y + w / 2 - 0.67]:
                p.bar((front + 0.15, t, 0.14), (front + 0.15, t, h + 0.29), 0.067, "石", 9)
        for floor in range(2 if idx == 2 else 1):
            for i in range(6 if idx == 2 else 3):
                u = y + w * ((i + 0.5) / (6 if idx == 2 else 3) - 0.5)
                z = 2.12 + floor * 4.14
                door = not floor and i == 1
                p.box(front + 0.099, u, 1.48 if door else z, 0.16, 1.8, 2.96 if door else 1.64, "石")
                p.box(
                    front + 0.189,
                    u,
                    1.46 if door else z,
                    0.055,
                    1.57,
                    2.87 if door else 1.4,
                    "清玻" if (i + idx) % 3 else "阴影",
                )
                p.box(front + 0.227, u, 1.46 if door else z, 0.068, 0.044, 2.87 if door else 1.42, "白釉")
                p.box(front + 0.227, u, z + 0.33, 0.073, 1.6, 0.061, "白釉")
                if i % 2 == 0:
                    p.box(front + 0.31, u + 1.48, z + 0.54, 0.465, 0.829, 0.674, "阶")
                    p.bar(
                        (front + 0.55, u + 1.48, z + 0.54),
                        (front + 0.58, u + 1.48, z + 0.54),
                        0.24,
                        "栏",
                        16,
                    )
        if idx == 2:
            for u in [y - 6, y - 4.98, y + 6.3]:
                for j in range(3):
                    p.box(front + 0.452, u, 1.08 + j * 0.96, 0.718, 0.967, 0.908, "石")
                    p.bar(
                        (front + 0.811, u, 1.08 + j * 0.96),
                        (front + 0.85, u, 1.08 + j * 0.96),
                        0.33,
                        "dark",
                        14,
                    )
        p.finish()
    p = P("西看台 · 连续雨棚、栏杆与防护网", 0)
    for i in range(6):
        u = -12.4 + i * 4.96
        p.box(-49.56, u, 3.62, 0.129, 0.129, 5.49, "石")
        beam(p, (-49.56, u, 5.32), (-45.3, u, 6.31), 0.109, 0.129, "石")
        p.box(-47.35, u, 6.34, 5.15, 0.105, 0.143, "阶")
        if i < 5:
            p.box(-47.32, u + 2.48, 6.451, 5.26, 4.93, 0.093, "砖", (0.014, 0, 0))
    for i in range(35):
        u = -34 + i * 2
        p.box(-50.2, u, 2, 0.068, 0.068, 4.05, "栏")
    for z in [2.35, 3.16, 4.02]:
        p.box(-50.2, 0, z, 0.051, 68, 0.054, "栏")
    for y in [-33, -12.23, 9.76, 32]:
        for s in [-1, 1]:
            for j in range(6):
                x = -45.06 - j * 0.75
                p.bar((x, y + s * 0.61, 0.44 + j * 0.33), (x, y + s * 0.61, 1.41 + j * 0.33), 0.032, "阶")
            p.bar((-45.06, y + s * 0.61, 1.41), (-48.81, y + s * 0.61, 3.06), 0.05, "阶")
    for x in [-48, 46]:
        for y in [-37, 0, 37]:
            p.bar((x, y, -0.15), (x, y, 18.4), 0.186, "alu", 12, 0.104)
            p.box(x, y, 18, 0.231, 3.53, 0.28, "dark")
            for j in range(6):
                p.box(x, y - 1.5 + j * 0.6, 18.39, 0.411, 0.52, 0.71, "dark")
                p.box(x - 0.19 * (1 if x > 0 else -1), y - 1.5 + j * 0.6, 18.27, 0.236, 0.45, 0.53, "场灯")
            L.lamp("跑道投光", (x, y, 17.9), 6800, 5, 1.8, (0.91, 0.974, 1), aim=(x * 0.35, y, 0))
    for y in [-22, -6, 11, 24]:
        L.lamp("看台墙面", (-34, y, 14), 2800, 9, 5, (1, 0.915, 0.784), aim=(-54, y, 4))
    p.finish()
    place(T)


def activity(group, place, transform, geo, desk, wall):
    # Local origin at the rotunda. East entrance leads towards the studio wing.
    T = transform(-995.51, 200.49, 0)
    group("AC1 新学活 · 圆厅、舞台和招聘会")
    p = P("新学活 · 华山学生活动中心 36 号楼", 0)

    def polar(a, r, h):
        return (r * cos(a), r * sin(a), h)

    def arc(a, r, z, w, d, h, k):
        p.box(*polar(a, r, z), w, d, h, k, (0, 0, a + pi / 2))

    p.bar((0, 0, -0.18), (0, 0, 0.34), 18.54, "青石", 96)
    p.bar((0, 0, 0.34), (0, 0, 0.39), 18.14, "木地", 96)
    for i in range(48):
        a = (i + 0.5) * tau / 48
        t = i * tau / 48
        door = i in [47, 0, 35, 36]
        arc(t, 18.21, 5.43, 0.247, 0.575, 10.69, "深砖" if i % 4 == 0 else "红方砖")
        if i % 4 == 0:
            arc(t, 18.55, 5.57, 0.113, 0.132, 10.96, "白条砖")
            arc(t, 17.78, 5.26, 0.482, 0.514, 9.83, "白釉")
        for z, h, r, k in [
            (0.452, 0.204, 18.4, "水泥"),
            (3.54, 0.202, 18.39, "阶"),
            (3.74, 0.16, 18.34, "青石"),
            (9.11, 0.196, 18.36, "阶"),
            (10.46, 0.382, 18.56, "檐"),
            (10.75, 0.089, 18.757, "青石"),
        ]:
            if not door or z > 1:
                arc(a, r, z, 2.48, 0.228, h, k)
        if not door:
            arc(a, 18.11, 1.87, 2.384, 0.346, 3.035, "红方砖")
            if i % 4 in [1, 2]:
                for depth in (17.916, 18.3):
                    arc(a, depth, 1.957, 2.11, 0.049, 2.427, "清玻")
                    for n in range(14):
                        arc(
                            a,
                            depth + (0.034 if depth > 18 else -0.034),
                            0.847 + n * 0.169,
                            2.11,
                            0.041,
                            0.038,
                            "阶",
                        )
        else:
            for d in [-1, 1]:
                arc(a + d * 0.058, 18.043, 1.923, 0.096, 0.324, 3.21, "杉")
            for u in range(3):
                arc(a, 18.83 + u * 0.35, 0.282 - u * 0.12, 2.56, 0.44, 0.144, "阶")
        arc(a, 18.11, 6.237, 2.391, 0.36, 5.727, "红方砖")
        arc(a, 17.921, 5.72, 2.357, 0.06, 6.27, "文化墙")
        for j in range(8):
            arc(a, 17.877, 3.39 + j * 0.746, 2.365, 0.036, 0.021, "亚麻")
        for s in [-1, 1]:
            arc(a + s * 0.031, 17.877, 6.16, 0.017, 0.031, 5.71, "亚麻")
        if i % 4 in [1, 2]:
            for r in (17.818, 18.318):
                arc(a, r, 6.423, 0.988, 0.152, 1.987, "阶")
                arc(a, r + (0.082 if r > 18 else -0.082), 6.423, 0.796, 0.036, 1.823, "窗")
        arc(a, 18.143, 9.706, 2.4, 0.136, 1.061, "清玻")
        for s in [-1, 0, 1]:
            arc(a + s * 0.041, 18.222, 9.71, 0.05, 0.067, 1.07, "栏")
    # Proscenium and drapery on the closed portion of the drum.
    p.box(-13.17, 0, 0.812, 5.696, 16.78, 0.922, "木")
    for i in range(5):
        for y in [-7.73, 7.73]:
            p.box(-8.999 - i * 0.287, y, 0.486 + i * 0.172, 0.31, 1.415, 0.18, "木地")
    p.box(-15.04, 0, 4.53, 0.324, 16.82, 7.68, "舞台")
    p.box(-14.826, 0, 4.603, 0.124, 11.981, 5.602, "藏蓝")
    p.box(-14.731, 0, 4.6, 0.112, 11.789, 5.408, "蓝屏")
    for i in range(17):
        p.box(-14.66, -5.57 + i * 0.681, 2.116, 0.026, 0.512, 0.064, "反光")
    o = L.word("华南农业大学", -14.639, 0, 5.21, 6.73, 0.79, "白釉")
    o.rotation_euler.z = pi / 2
    o = L.word("工科类行业招聘会", -14.639, 0, 3.847, 6.57, 0.599, "纸")
    o.rotation_euler.z = pi / 2
    for s in [-1, 1]:
        for k in range(18):
            y = s * (6.18 + k * 0.161)
            p.bar(
                (-12.72 + 0.087 * (k % 2), y, 1.25),
                (-12.72 + 0.087 * (k % 2), y, 8.23),
                0.132,
                "帘" if k % 2 else "绒",
                9,
            )
        for k in range(6):
            p.box(-11.497, s * 8.328, 5.506 + k * 0.339, 0.615, 0.562, 0.315, "char")
    for k in range(62):
        p.bar((-12.73, k * 0.29 - 8.824, 7.72), (-12.73, k * 0.29 - 8.824, 8.98), 0.193, "帘", 8)
    for x in [-7.55, -3.23, 2.026, 6.344, 10.65]:
        for i in range(-5, 6):
            y = i * 2.027
            if i == 0 or x * x + y * y > 219:
                continue
            p.box(x, y, 0.796, 0.84, 1.853, 0.802, "朱")
            p.box(x, y, 1.206, 0.893, 1.892, 0.05, "红棉")
            for n in range(8):
                p.box(x + 0.425, y - 0.83 + n * 0.23, 0.788, 0.038, 0.055, 0.751, "绒")
            for u in [-0.469, 0.469]:
                p.box(x - 0.78, y + u, 0.85, 0.468, 0.456, 0.071, "char")
                p.box(x - 0.982, y + u, 1.113, 0.073, 0.474, 0.443, "dark")
                for j in [-1, 1]:
                    for t in [-1, 1]:
                        p.box(x - 0.78 + t * 0.187, y + u + j * 0.19, 0.606, 0.026, 0.026, 0.442, "alu")
            p.box(x + 0.11, y + 0.31, 1.241, 0.279, 0.379, 0.024, "纸", (0, 0, 0.11))
            p.box(x - 0.216, y - 0.39, 1.315, 0.112, 0.424, 0.171, "纸")
            p.box(x - 0.121, y - 0.39, 1.319, 0.012, 0.336, 0.064, "蓝屏")
            p.box(x - 0.698, y + 0.925, 1.832, 0.042, 0.056, 2.869, "alu")
            p.box(x - 0.698, y, 2.768, 0.042, 1.85, 0.93, "蓝屏")
            for j in range(3):
                p.box(x - 0.671, y, 2.593 + j * 0.174, 0.014, 1.278 - j * 0.184, 0.029, "纸")
    for x in [-9, 0, 9]:
        for y in [-8, 0, 8]:
            L.lamp("圆厅面光", (x, y, 9.331), 960, 5, 4)
    L.lamp("台口", (-5, 0, 7.71), 1450, 6, 2, aim=(-13, 0, 4))
    p.finish()
    place(T)
    group("ACX 新学活 · 环形网架和屋面")
    p = P("环梁、辐射屋架和顶部采光", 0)
    for i in range(72):
        a = i * tau / 72
        b = (i + 1) * tau / 72
        for r, z, u, h in [(2.46, 13.21, 9.9, 12.49), (9.9, 12.49, 18.84, 10.92)]:
            p.add([polar(a, r, z), polar(a, u, h), polar(b, u, h), polar(b, r, z)], [(0, 1, 2, 3)], "路缘")
            if i % 2 == 0:
                beam(p, polar(a, r, z + 0.042), polar(a, u, h + 0.042), 0.083, 0.1, "阶")
                beam(p, polar(a, r, z - 0.52), polar(a, u, h - 0.52), 0.128, 0.166, "石")
                beam(p, polar(a, r, z - 0.52), polar(a, u, h - 0.06), 0.068, 0.093, "阶")
        for r, z in [(2.42, 12.64), (9.9, 11.91), (16.42, 10.61)]:
            beam(p, polar(a, r, z), polar(b, r, z), 0.182, 0.174, "石")
            if i % 4 == 0:
                p.bar(polar(a, r, z - 0.16), polar(a, r, z - 0.07), 0.199, "light", 10)
    p.bar((0, 0, 12.99), (0, 0, 13.7), 2.516, "窗", 36)
    p.bar((0, 0, 13.695), (0, 0, 13.8), 2.62, "阶", 36)
    p.finish()
    place(T)
    group("新学活 · 折形侧翼、连廊及外阶")
    p = P("就业服务侧翼与转角楼梯", 0.003)
    # Use the actual angled east footprint instead of a rectangular cap.
    r = next(r for r in geo["buildings"] if r["id"] == 614119144)
    pts = [(u + 995.51, v - 200.49) for u, v in r["xy"][28:]]
    from mathutils.geometry import tessellate_polygon

    for z in [0.446, 4.168, 7.89, 11.612, 15.334]:
        ring = [Vector((x, y, z)) for x, y in pts]
        faces = tessellate_polygon([ring])
        p.add(ring, faces, "石")
        p.add([v - Vector((0, 0, 0.174)) for v in ring], [tuple(reversed(f)) for f in faces], "檐")
    for i, (a, b) in enumerate(zip(pts, pts[1:] + pts[:1])):
        U = Vector(b) - Vector(a)
        w = U.length
        if w < 0.12:
            continue
        d = U.normalized()
        n = Vector((d.y, -d.x))
        yaw = atan2(d.y, d.x)

        def B(u, v, z, W, D, H, k):
            q = Vector(a) + d * u + n * v
            p.box(q.x, q.y, z, W, D, H, k, (0, 0, yaw))

        count = max(1, round(w / 3.84))
        for j in range(4):
            z = 0.446 + j * 3.722
            B(w / 2, 0, z + 3.429, w + 0.04, 0.328, 0.591, "红方砖")
            B(w / 2, 0.093, z + 3.213, w + 0.08, 0.427, 0.14, "白釉")
            for k in range(count):
                u = (k + 0.5) * w / count
                W = w / count
                if not j and i == 0 and k in [1, 3, 5]:
                    B(u, 0, z + 2.941, W, 0.189, 0.387, "清玻")
                    for side in [-1, 1]:
                        B(u + side * (W / 2 - 0.284), 0, z + 1.368, 0.569, 0.375, 2.747, "檐")
                    continue
                B(u, 0, z + 1.558, W + 0.025, 0.229, 3.185, "红方砖")
                if W < 2:
                    continue
                for side in [-1, 1]:
                    B(u, 0.146 * side, z + 1.933, W * 0.751, 0.063, 1.909, "清玻")
                    for t in [-1, 0, 1]:
                        B(u + t * W * 0.342, 0.193 * side, z + 1.939, 0.06, 0.061, 1.92, "檐")
                    B(u, 0.19 * side, z + 2.462, W * 0.753, 0.071, 0.055, "檐")
                    B(u, 0.19 * side, z + 0.978, W * 0.803, 0.216, 0.109, "石")
        B(w / 2, 0, 15.623, w + 0.049, 0.27, 0.623, "绛")
        B(w / 2, 0, 15.956, w + 0.125, 0.326, 0.082, "檐")
    # Entrance flight facing the square. Locations of the three doors are inferred.
    for i in range(4):
        p.box(31.044, 5.64 - 0.368 * i, 0.379 - i * 0.147, 26.21, 0.416, 0.149, "阶")
    for x in [19.24, 23.16, 27.07, 30.95, 34.84, 38.75, 42.66]:
        p.bar((x, 4.65, 0.454), (x, 4.65, 3.785), 0.246, "白釉", 20)
    p.box(30.97, 5.209, 3.829, 25.88, 2.785, 0.275, "砂")
    p.box(30.97, 3.788, 3.826, 25.91, 0.075, 0.317, "陶红")
    for i in range(2):
        z = 0.44 + 3.72 * i
        for j in range(21):
            p.box(34.92 + j * 0.291, 23.36, z + 0.175 * (j + 0.44), 0.31, 1.882, 0.181, "阶")
        beam(p, (34.84, 24.25, z + 0.97), (40.83, 24.25, z + 4.5), 0.131, 0.121, "石")
        p.box(42.4, 23.36, z + 3.604, 3, 1.88, 0.201, "石")
    for k in range(3):
        p.box(40.12, 14.86, 15.97 + k * 0.36, 5.94 - k * 0.4, 4.46, 0.39, "砖")
    p.bar((48.11, 14, 15.31), (48.11, 14, 16.84), 4.4, "檐", 32)
    p.bar((48.11, 14, 16.84), (48.11, 14, 16.99), 4.63, "路缘", 32)
    p.finish()
    place(T)
    group("新学活 · 107 宣讲、109 业问与服务空间")
    p = P("首层内装与自助终端", 0.005)
    for x in [18.2, 29.45, 39.78]:
        wall(p, 6.1, 17.57, x, 0.446, 3.54, side=True)
    wall(p, 18.1, 44.6, 17.58, 0.446, 3.54, doors=[(23.48, 1.75), (35.49, 1.7)])
    for x, label in [(23.44, "107"), (35.06, "109")]:
        p.box(x, 5.773, 3.431, 1.023, 0.09, 0.316, "藏蓝")
        L.word(label, x, 5.718, 3.43, 0.617, 0.209, "白釉")
        L.lamp("侧翼室内", (x, 11.782, 3.75), 685, 5.5, 5)
    for n in range(5):
        for i in range(8):
            x = 20.3 + i * 0.91
            y = 8.23 + 1.17 * n
            p.box(x, y, 0.847, 0.596, 0.55, 0.087, "blue")
            p.box(x, y - 0.24, 1.177, 0.612, 0.104, 0.604, "blue")
            p.bar((x, y, 0.445), (x, y, 0.818), 0.069, "栏")
    p.box(23.795, 17.38, 2.26, 5.789, 0.157, 2.444, "舞台")
    p.box(23.795, 17.281, 2.26, 5.54, 0.053, 2.291, "蓝屏")
    p.box(26.8, 15.5, 1.031, 0.868, 0.763, 1.24, "木")
    p.box(26.8, 15.5, 1.674, 1.091, 0.79, 0.081, "oak")
    p.box(34.633, 17.446, 2.198, 9.974, 0.154, 3.419, "pale")
    p.pad(34.59, 17.349, 2.205, 8.535, 0.086, 2.872, 0.036, "shell")
    L.word("业问", 34.51, 17.28, 2.72, 1.9, 0.792, "green")
    L.word("智慧就业服务大厅", 34.59, 17.28, 1.905, 3.495, 0.323, "杉")
    for i in range(3):
        x = (30.68, 32.433, 38.241)[i]
        p.box(x, 14.45, 1.474, 1.456, 0.533, 2.082, "pale")
        p.box(x, 14.164, 1.822, 1.264, 0.079, 1.129, "black")
        p.box(x, 14.114, 1.822, 1.19, 0.027, 0.979, "bg")
        for j in range(4):
            p.box(x - 0.176, 14.09, 1.53 + j * 0.131, 0.596, 0.016, 0.049, "绢")
        p.box(x, 13.98, 1.229, 1.39, 0.443, 0.063, "pale")
    for w, d in [(6.62, 5.85), (5.4, 4.63)]:
        for s in [-1, 1]:
            p.box(34.57, 11.61 + s * d / 2, 3.817, w, 0.059, 0.045, "led")
            p.box(34.57 + s * w / 2, 11.61, 3.817, 0.059, d, 0.045, "led")
    p.box(29.619, 11, 2.21, 0.086, 4.664, 2.524, "char")
    p.box(29.682, 11, 2.21, 0.064, 4.53, 2.397, "lcd")
    for x in [24, 28, 32, 36, 40]:
        desk(p, x, 12.77, 7.89)
    p.finish()
    place(T)
    group("新学活 · 广场和花坛")
    p = P("南侧广场与北侧弧形花坛", 0)
    p.box(33.91, -5.11, -0.053, 26.22, 18.29, 0.096, "砖")
    for i in range(19):
        p.box(33.91, -13.4 + i * 0.922, 0.002, 26.19, 0.016, 0.011, "路缘")
    for i in range(26):
        p.box(21.37 + i * 0.995, -5.11, 0.002, 0.016, 18.29, 0.012, "石")
    for y in [-9.71, -4.13, 1.46]:
        for x in [22.3, 45.34]:
            p.bar((x, y, 0), (x, y, 0.423), 1.233, "石", 22)
            p.bar((x, y, 0.421), (x, y, 0.923), 1.152, "树", 22, 0.926)
    for i in range(26):
        a = (i + 4) * tau / 72
        arc(a, 19.352, 0.327, 1.76, 0.985, 0.618, "石")
        arc(a, 19.36, 0.994, 1.779, 1.04, 0.764, "树")
    p.finish()
    place(T)


def scooter(p, x, y, z, angle, k):
    def pos(u, v, h):
        return (x + u * cos(angle) - v * sin(angle), y + u * sin(angle) + v * cos(angle), z + h)

    def box(u, v, h, w, d, t, m):
        p.box(*pos(u, v, h), w, d, t, m, (0, 0, angle))

    for u in [-0.552, 0.559]:
        p.bar(pos(u, -0.062, 0.251), pos(u, 0.062, 0.251), 0.249, "char", 12)
        p.bar(pos(u, -0.069, 0.251), pos(u, 0.069, 0.251), 0.148, "alu", 10)
        p.bar(pos(u, -0.076, 0.251), pos(u, 0.076, 0.251), 0.076, "dark", 8)
        p.bar(pos(u, 0, 0.22), pos(u * 0.75, 0, 0.675), 0.043, k, 6)
    box(-0.38, 0, 0.538, 0.642, 0.379, 0.369, k)
    box(-0.369, 0, 0.75, 0.705, 0.41, 0.117, "char")
    box(0.012, 0, 0.298, 0.748, 0.354, 0.094, k)
    p.bar(pos(0.37, 0, 0.32), pos(0.394, 0, 0.95), 0.084, k, 7)
    p.bar(pos(0.39, -0.326, 0.969), pos(0.39, 0.326, 0.969), 0.032, "dark", 6)
    box(0.573, 0, 0.811, 0.274, 0.334, 0.184, "dark")
    box(0.714, 0, 0.843, 0.026, 0.13, 0.075, "白釉")
    box(-0.719, 0, 0.572, 0.05, 0.24, 0.084, "朱")


def residences(group, place, transform, geo):
    group("西湖宿舍 · 弧廊、机位和生活阳台")
    p = P("湖畔宿舍 2、3 栋 · 楼端及晾晒", 0)
    for side, number, X, Y in [(-1, 2, -1184.76, 321.404), (1, 3, -1157.27, 323.777)]:
        for j in range(5):
            h = 0.433 + j * 3.15
            p.bar((X, Y, h - 0.18), (X, Y, h + 0.01), 2.527, "阶", 28)
            for k in range(18):

                def rail(f, z, r=2.405):
                    t = pi * (f / 18 - 0.5)
                    return X - side * r * cos(t), Y + r * sin(t), h + z

                for z in [0.07, 0.922, 1.049]:
                    p.bar(rail(k, z), rail(k + 1, z), 0.031, "栏", 6)
                p.bar(rail(k, 0.018), rail(k, 1.05), 0.025, "栏", 6)
                for z in [0.273, 0.747]:
                    p.bar(rail(k + 0.16, z), rail(k + 0.84, z), 0.018, "栏", 5)
                for u in [0.16, 0.84]:
                    p.bar(rail(k + u, 0.27), rail(k + u, 0.75), 0.017, "栏", 5)
        for n in range(4):
            for s in range(5):
                if n >= 3 and s == 0:
                    continue
                t = -0.061 if side < 0 else -0.052
                h = 0.44 + n * 3.15
                x = (-1185.75 if side < 0 else -1155.49) + side * (2.03 + s * 4.08)
                y = (310.93 if side < 0 else 315) + t * side * (2.03 + s * 4.08) - 1.421
                if side < 0 and s == 4:
                    continue
                p.box(
                    x,
                    y + 0.51,
                    h + 1.695,
                    2.83,
                    0.095,
                    2.29,
                    rng.choice(["冷窗", "清玻", "暖窗"]),
                    (0, 0, t),
                )
                p.box(x, y - 0.118, h + 2.652, 3.615, 0.038, 0.038, "alu", (0, 0, t))
                for l in range(6):
                    u = x - 1.45 + l * 0.432
                    k = rng.choice(["绢", "纸", "蓝屏", "墨", "靛", "朱", "grey"])
                    length = rng.uniform(0.59, 1.083)
                    p.bar((u, y - 0.144, h + 2.62), (u, y - 0.144, h + 2.49), 0.012, "alu", 6)
                    p.box(
                        u,
                        y - 0.162,
                        h + 2.515 - length / 2,
                        0.343,
                        0.048,
                        length,
                        k,
                        (0.027, 0.02, t + 0.19 * l),
                    )
                    p.box(u, y - 0.161, h + 2.36, 0.435, 0.055, 0.239, k, (0.027, 0.02, t + 0.19 * l))
                p.box(x + 1.35, y - 0.29, h + 0.512, 0.873, 0.488, 0.641, "石")
                p.bar((x + 1.203, y - 0.54, h + 0.54), (x + 1.203, y - 0.57, h + 0.54), 0.249, "栏", 14)
                for m in range(6):
                    p.box(x + 1.203, y - 0.579, h + 0.36 + 0.068 * m, 0.419, 0.008, 0.021, "alu")
                for j in range(4):
                    p.box(x, y - 0.302, h + 0.23 + j * 0.234, 4.093, 0.046, 0.041, "栏", (0, 0, t))
                p.box(x - 1.84, y - 0.305, h + 0.539, 0.054, 0.068, 1.006, "栏")
        for j in range(4):
            z = 0.442 + j * 3.15
            x = X + side * 0.76
            y = 315.416 if side < 0 else 318.09
            p.box(x, y, z + 1.46, 0.26, 7.19, 2.994, "红方砖", (0, 0, -0.075 if side < 0 else 0.279))
            p.box(x, y, z + 2.96, 0.343, 7.19, 0.366, "阶", (0, 0, -0.075 if side < 0 else 0.279))
    p.finish()
    group("湖畔广场 · 双排停车位、骑行和路灯")
    p = P("弧线停车区和路缘", 0)
    p.box(-1171.6, 315.651, -0.083, 20.768, 24.34, 0.19, "砖")
    p.box(-1170.4, 320.63, -0.091, 25.893, 12.286, 0.171, "砖")
    for j in range(26):
        x = -1181.5 + j * 0.812
        p.box(x, 315.651, 0.017, 0.017, 24.25, 0.012, "岸")
    for i in range(30):
        p.box(-1171.6, 303.94 + i * 0.781, 0.017, 20.74, 0.021, 0.011, "岸")
    for x in [-1176, -1171, -1166]:
        for y in [307.7, 311.2]:
            p.bar((x, y, 0.014), (x, y, 0.04), 0.342, "栏", 16)
    for r in (6.64, 8.69, 10.382, 12.54):

        def arc(t):
            return (-1171.41 + r * cos(t), 327.04 + r * sin(t) * 0.564, 0.044)

        for i in range(39):
            beam(p, arc(3.685 + i * 0.052), arc(3.685 + (i + 1) * 0.052), 0.104, 0.016, "黄线")
        if r in (6.64, 10.382):
            for i in range(20 if r < 8 else 27):
                t = 3.774 + i * (0.099 if r < 8 else 0.071)
                x, y, z = arc(t)
                scooter(
                    p,
                    x + 0.79 * cos(t),
                    y + 0.71 * sin(t),
                    z,
                    t + rng.uniform(-0.28, 0.28),
                    rng.choice(["晴蓝", "晴蓝", "墨", "青", "绢"]),
                )
    p.bar((-1171.44, 324.975, 0.021), (-1171.44, 324.975, 0.291), 1.49, "青石", 20)
    for x, y in [(-1180.85, 326), (-1161.71, 326.786), (-1171, 337.362), (-1189, 338.2), (-1144, 337.49)]:
        p.bar((x, y, 0.0), (x, y, 5.731), 0.074, "石", 9)
        p.box(x, y, 5.75, 0.672, 0.377, 0.115, "场灯")
        L.lamp("湖畔路灯", (x, y, 5.637), 407, 1.006, 1.2, (0.98, 1, 0.863))
    for x in [-1195, -1149]:
        L.lamp("宿舍窗光", (x, 306.22, 12.4), 503, 9, 5, (0.923, 0.966, 1), aim=(x, 315.23, 6.6))
    p.finish()
    group("西园饭堂 · 临湖带窗和屋面")
    p = P("西园南面窗带", 0)
    rec = next(r for r in geo["buildings"] if r["id"] == 317102401)
    for a, b in zip(rec["xy"][:5], rec["xy"][1:6]):
        t = atan2(b[1] - a[1], b[0] - a[0])
        n = round(hypot(b[0] - a[0], b[1] - a[1]) / 1.88)
        for i in range(n):
            x, y = Vector(a).lerp(Vector(b), (i + 0.5) / n)
            for j in range(3):
                p.box(
                    x + 0.291 * sin(t),
                    y - 0.291 * cos(t),
                    1.81 + j * 3.3,
                    1.783,
                    0.088,
                    2.28,
                    "暖窗" if j == 1 or i % 4 else "清玻",
                    (0, 0, t),
                )
                p.box(
                    x + 0.38 * sin(t),
                    y - 0.38 * cos(t),
                    1.81 + j * 3.3,
                    0.049,
                    0.095,
                    2.29,
                    "alu",
                    (0, 0, t),
                )
                p.box(
                    x + 0.426 * sin(t),
                    y - 0.426 * cos(t),
                    2.37 + j * 3.3,
                    1.799,
                    0.064,
                    0.062,
                    "栏",
                    (0, 0, t),
                )
            p.box(x, y, 9.97, 2, 1.514, 0.359, "檐", (0, 0, t))
    p.box(-1163, 431, 10.242, 24, 12, 0.406, "石")
    for i in range(6):
        p.box(-1173 + 3.37 * i, 426, 11.089, 2.46, 1.741, 1.697, "白釉")
    p.finish()
    group("华山路 · 宿舍东广场和分类驿站")
    p = P("分类驿站 · 车架、分色桶和路缘黄线", 0)
    # East end of the 12/13 tower, with the existing green kiosk at (79.45,24.4).
    for i in range(4):
        x, y = -1031.66, 398.58 + (i - 1.5) * 0.79
        p.box(x, y, 0.962, 0.89, 0.712, 1.081, ["晴蓝", "林", "朱", "栏"][i])
        p.box(x, y, 1.53, 0.996, 0.777, 0.132, "green")
        p.box(x + 0.476, y, 1.159, 0.051, 0.311, 0.33, "白釉")
    p.box(-1031.92, 399.14, 2.918, 0.21, 4.628, 0.425, "林")
    o = L.word("生活垃圾分类驿站", -1031.791, 399.138, 2.94, 3.977, 0.314, "白釉")
    o.rotation_euler.z = pi / 2
    for k in range(32):
        y = 376.54 + k * 0.882
        x = -1009.83 - 0.59 * (y - 383.018) if y > 383.018 else -1009.37 - 0.226 * (y - 383.018)
        t = 0.534 if y > 383.018 else 0.221
        p.box(x, y, -0.021, 2.46, 1.02, 0.166, "石", (0, 0, t))
        p.box(x + 1.08 * cos(t), y + 1.08 * sin(t), 0.011, 0.233, 1.02, 0.17, "青石", (0, 0, t))
    p.box(-1021.43, 384.96, -0.024, 14.84, 13.79, 0.136, "路缘")
    for n, x in enumerate([-1027.36, -1024.47, -1021.61, -1018.91, -1016.25, -1013.55]):
        for i in range(11):
            y = 393.09 + i * 1.043 + (0.12 if n % 2 else 0)
            if x + 1.02 > -1011.44 - 0.59 * (y - 383.018):
                continue
            scooter(
                p,
                x,
                y,
                0.446,
                rng.uniform(-0.34, 0.39),
                rng.choice(["dark", "杉", "栏", "朱", "檐", "藏蓝"]),
            )
    for i in range(12):
        scooter(
            p,
            -1024.56 + i * 0.913,
            389,
            0.054,
            1.48 + rng.uniform(-0.12, 0.21),
            rng.choice(["dark", "杉", "grey", "藏蓝"]),
        )
    for road in geo["roads"]:
        if road["id"] not in [613986269, 1062376768]:
            continue
        for a, b in zip(road["xy"], road["xy"][1:]):
            if max(a[1], b[1]) < 300:
                continue
            v = (Vector(b) - Vector(a)).normalized()
            for s in (-1, 1):
                dx, dy = s * 1.88 * v.y, -s * 1.88 * v.x
                beam(p, (a[0] + dx, a[1] + dy, -0.068), (b[0] + dx, b[1] + dy, -0.068), 0.116, 0.01, "黄线")
    p.finish()

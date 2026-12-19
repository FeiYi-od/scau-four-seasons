# SPDX-License-Identifier: GPL-3.0-only
"""Local site geometry in metres. The asphalt crown is Z=0."""

import math
from math import atan2, cos, pi, sin, sqrt

from mathutils import Vector
from mathutils.geometry import tessellate_polygon

from garden import R, net
from hospital_scene import C8, C9, Batch, M, lin, mat


def plate(a, coords, h, k):
    p = [Vector((x, y, h)) for x, y in coords]
    f = tessellate_polygon([p])
    a.add(
        p,
        [
            tuple(tri) if (p[tri[1]] - p[tri[0]]).cross(p[tri[2]] - p[tri[0]]).z > 0 else tuple(reversed(tri))
            for tri in f
        ],
        k,
    )


def strip(a, p, q, w, z, k, h=0.014):
    x, y = p
    u, v = q
    a.box((x + u) * 0.5, (y + v) * 0.5, z, math.hypot(u - x, v - y) + 0.006, w, h, k, atan2(v - y, u - x))


def topSurface(key, name, z, finish):
    d = net["surface"][key]
    a = Batch(C8, name)
    a.add([(x, y, z) for x, y in d["xy"]], d["faces"], finish)
    o = a.build()
    o["source"] = "穗规划资源核实〔2024〕2638号示意图 / 根据照片和图界补全"
    o["key"] = key


def ribbon(a, p, q, w, z, k):
    x, y = p
    u, v = q
    t = math.hypot(x - u, y - v)
    if t < 0.001:
        return
    dx = (v - y) * w / (2 * t)
    dy = (x - u) * w / (2 * t)
    a.quad((x + dx, y + dy, z), (u + dx, v + dy, z), (u - dx, v - dy, z), (x - dx, y - dy, z), k)


def split(p, q, n):
    x, y = p
    u, v = q
    return [(x + (u - x) * i / n, y + (v - y) * i / n) for i in range(n + 1)]


def interval(seq):
    return zip(seq, seq[1:])


def seams():
    a = Batch(C8, "花岗岩分缝 · 门前、园路与后院")
    for k, z in dict(court=0.043, walks=0.058, back=0.068, east=0.067, westwalk=0.063).items():
        for line in net["grooves"][k]:
            for p, q in interval(line):
                ribbon(a, p, q, 0.013 if k == "court" else 0.016, z, "courtJoint")
    a.build()
    for title, keys in [
        ("路缘石 · 环路与分流岛", ["curb", "islands"]),
        ("路缘石 · 校道及小径", ["outerCurb", "walkCurb", "westwalk", "rear", "cycles"]),
    ]:
        a = Batch(C8, title)
        for k in keys:
            for seq in net["lines"].get(k, []):
                for p, q in interval(seq):
                    length = math.dist(p, q)
                    if length < 0.015:
                        continue
                    z = {"islands": 0.166, "outerCurb": 0.105, "curb": 0.094, "rear": 0.089}.get(k, 0.071)
                    if k == "curb" and p[1] < -20:
                        z = 0.062
                    w = 0.163 if k not in ("walkCurb", "cycles", "rear") else 0.092
                    n = max(1, round(length / 0.922))
                    for u, v in interval(split(p, q, n)):
                        x, y = u
                        X, Y = v
                        a.box(
                            0.5 * (x + X),
                            0.5 * (y + Y),
                            (z - 0.04) * 0.5,
                            length / n - 0.009,
                            w,
                            z + 0.04,
                            R.choice(
                                ["stone0", "stone2", "stone4", "plinth"]
                                if k != "walkCurb"
                                else ["ground", "shadow", "setts"]
                            ),
                            atan2(Y - y, X - x),
                        )
        a.build()
    a = Batch(C8, "热熔白边线 · 路口留空")
    for k in ["white", "islePaint"]:
        for seq in net["lines"][k]:
            for p, q in interval(seq):
                ribbon(a, p, q, 0.11, 0.007, "stripe")
    a.build()
    # End caps on the cut frame and retaining wall along the external drive.
    a = Batch(C8, "北门校道 · 围墙与压顶")
    for k in ("wall", "gateWing"):
        for p, q in interval(net["lines"][k][0]):
            h = 2.02 if k == "wall" else 1.94
            strip(a, p, q, 0.29, h * 0.5 - 0.012, "ground" if k == "wall" else "wall", h + 0.025)
            strip(a, p, q, 0.34, 0.204, "shadow", 0.42)
            strip(a, p, q, 0.395, h, "plinth", 0.081)
            strip(a, p, q, 0.32, h - 0.171, "shadow", 0.041)
            for x, y in split(p, q, max(1, round(math.dist(p, q) / 3.32)))[:-1]:
                t = atan2(q[1] - p[1], q[0] - p[0])
                a.box(x, y, h * 0.5, 0.37, 0.422, h + 0.13, "stone2", t)
                a.box(x, y, h + 0.111, 0.49, 0.55, 0.094, "shadow", t)
    a.build()


def arrow(a, x, y, theta, sz=1):
    def xy(dir, lat):
        return (x + sz * (dir * cos(theta) - lat * sin(theta)), y + sz * (dir * sin(theta) + lat * cos(theta)))

    plate(
        a,
        [
            xy(d, w)
            for d, w in [
                (-1.38, -0.095),
                (0.292, -0.095),
                (0.19, -0.374),
                (1.38, 0),
                (0.19, 0.374),
                (0.292, 0.095),
                (-1.38, 0.095),
            ]
        ],
        0.009,
        "stripe",
    )


def yellowBox(a, x1, y1, x2, y2):
    for x in (x1, x2):
        ribbon(a, (x, y1), (x, y2), 0.127, 0.01, "mark")
    for y in (y1, y2):
        ribbon(a, (x1, y), (x2, y), 0.117, 0.01, "mark")
    for i in range(-2, 14):
        for sg in (-1, 1):
            d = x1 + i * 1.824
            start = max(x1, d)
            end = min(x2, d + y2 - y1)
            if end <= start:
                continue
            y = y1 if sg == 1 else y2
            ribbon(
                a, (start, y + sg * (start - d)), (end, y + sg * (end - d)), 0.086, 0.011 + 0.0007 * sg, "mark"
            )


def markings():
    a = Batch(C8, "急救黄网、出租泊位、斑马线与导向")
    yellowBox(a, -30.37, -29.19, -16.12, -26.44)
    yellowBox(a, 15.83, -29.08, 20.84, -25.88)
    yellowBox(a, 21.12, -29.07, 26.16, -27.07)
    for x in [-12.95, 12.95]:
        for j in range(8):
            ribbon(a, (x - 1.54, -29.69 - 0.742 * j), (x + 1.54, -29.69 - 0.742 * j), 0.335, 0.009, "stripe")
        for y in [-35.42, -29.08]:
            a.box(x, y, 0.012, 3.41, 0.59, 0.039, "ground")
            ribbon(a, (x - 1.64, y), (x + 1.64, y), 0.185, 0.033, "stone1")
    for i in range(6):
        for sg in (-1, 1):
            x = sg * (14.7 + i * 3.45)
            ribbon(a, (x - 0.762, -32.23), (x + 0.762, -32.23), 0.122, 0.009, "mark")
    for i in range(11):
        y = -19.3 + 3.74 * i
        ribbon(a, (39.67, y), (39.67, y + 1.704), 0.111, 0.009, "mark")
    for x, y, t in [
        (-29.22, -30.72, pi),
        (-30.1, -33.86, 0),
        (-51.02, -25.01, 2.287),
        (-40.72, -35.48, -1.68),
        (-34.16, -39.37, 0.694),
    ]:
        arrow(a, x, y, t, 0.96)
    a.build()


def access():
    a = Batch(C8, "门廊 · 入户平坡与盲道")
    for x, width in [(0, 9.19), (-31.19, 6.51)]:
        # Flared stone approach. The slope meets the landing at the first riser.
        y = -22.94
        a.quad(
            (x - width / 2, y, 0.046),
            (x + width / 2, y, 0.046),
            (x + width / 2, -21.944, 0.114),
            (x - width / 2, -21.944, 0.114),
            "pearl",
        )
        for i in range(-2, 3):
            u = x + i * width / 5
            a.quad(
                (u - 0.009, y, 0.047),
                (u + 0.009, y, 0.047),
                (u + 0.009, -21.944, 0.115),
                (u - 0.009, -21.944, 0.115),
                "ground",
            )
        for d in range(3):
            a.box(x, -23.44 + d * 0.092, 0.058, width, 0.031, 0.027, "shadow")
    for x in (-12.95, 12.95):
        for y in (-28.6, -35.97):
            z = 0.046 if y > -30 else 0.06
            a.box(x, y, z, 2.94, 0.409, 0.016, "blind")
            for i in range(41):
                for j in range(5):
                    a.rod(
                        (x + (i - 20) * 0.07, y + (j - 2) * 0.075, z + 0.008),
                        (x + (i - 20) * 0.07, y + (j - 2) * 0.075, z + 0.018),
                        0.019,
                        "ochre",
                        6,
                        0.015,
                    )
        for j in range(6):
            ribbon(a, (x + (j - 2.5) * 0.069, -28.37), (x + (j - 2.5) * 0.069, -23.5), 0.029, 0.051, "blind")
    a.build()
    a = Batch(C9, "三根旗杆 · 基座与升旗绳")
    for j in range(3):
        a.box(0, -41.81, 0.098 + j * 0.128, 7.03 - j * 0.41, 3.25 - j * 0.41, 0.16, "stone2")
        a.box(0, -41.81, 0.184 + j * 0.128, 7.06 - j * 0.41, 3.28 - j * 0.41, 0.023, "pearl")
    for x in [-2, 0, 2]:
        H = 10.38 if x else 11.22
        a.rod((x, -42, 0.37), (x, -42, 0.74), 0.168, "steel", 16, 0.113)
        a.rod((x, -42, 0.68), (x, -42, H), 0.081, "steel", 16, 0.04)
        a.rod((x, -42, H), (x, -42, H + 0.092), 0.082, "brass", 12, 0.052)
        a.rod((x + 0.132, -42, 1.21), (x + 0.063, -42, H - 0.106), 0.009, "pearl")
        a.box(x, -42.065, 1.25, 0.114, 0.041, 0.182, "frame")
    a.build()


def gate_arm():
    a = Batch(C8, "西南门 · 分道台、感应柱和起落杆")
    # Two through lanes, central plinth. Axis from the two real curb tangencies.
    x, y = -41.996, -43.845
    angle = atan2(0.652, 0.758)

    def P(d, l=0, z=0):
        return x + d * cos(angle) - l * sin(angle), y + d * sin(angle) + l * cos(angle), z

    def B(d, l, z, w, h, u, k):
        a.box(*P(d, l, z), w, h, u, k, angle)

    def T(d, l, z, hh, r, k, n=10):
        a.rod(P(d, l, z), P(d, l, hh), r, k, n)

    for z, w, k in [(0.006, 0.664, "stripe"), (0.069, 0.497, "pearl"), (0.135, 0.464, "ground")]:
        h = 0.009 if k == "stripe" else 0.128 if k == "pearl" else 0.015
        B(1.83, 0, z, 3.11, w * 2, h, k)
        for d in [0.275, 3.385]:
            a.rod(P(d, 0, z - h * 0.5), P(d, 0, z + h * 0.5), w, k, 18)
    for d, sg in [(3.03, 1), (0.63, -1)]:
        # Registration reader, light panel, loop detector and raised boom.
        t = -sg
        B(d, 0.212 * sg, 0.825, 0.253, 0.226, 1.402, "frame")
        B(d, 0.212 * sg, 1.376, 0.264, 0.234, 0.303, "grill")
        B(d - 0.138 * t, 0.212 * sg, 1.39, 0.028, 0.172, 0.141, "black")
        a.rod(P(d - 0.15 * t, 0.212 * sg, 1.392), P(d - 0.17 * t, 0.212 * sg, 1.392), 0.045, "blue", 12)
        for z, c in [(1.58, "led"), (1.088, "signal")]:
            B(d - 0.139 * t, 0.212 * sg, z, 0.035, 0.184, 0.043, c)
        B(d + 0.57 * t, 0.27 * sg, 0.653, 0.32, 0.274, 1.08, "frame")
        B(d + 0.57 * t, 0.27 * sg, 1.10, 0.328, 0.286, 0.072, "mark")
        B(d + 0.57 * t, 0.27 * sg, 1.229, 0.362, 0.289, 0.142, "grill")
        for j in range(9):
            B(
                d + 0.57 * t,
                (0.456 + 0.037 * j) * sg,
                1.33 + j * 0.32,
                0.061,
                0.086,
                0.325,
                "stripe" if j % 2 == 0 else "red",
            )
        B(d + 0.57 * t, 0.27 * sg, 0.688, 0.226, 0.301, 0.636, "black")
        B(d + 0.57 * t, 0.27 * sg, 0.735, 0.152, 0.306, 0.026, "signal")
        for j in range(3):
            B(d + 0.57 * t, 0.27 * sg, 0.522 + 0.044 * j, 0.138, 0.306, 0.014, "steel")
        for off in [-1, 1]:
            B(d + 0.57 * t + 0.92 * off, 2.375 * sg, 0.005, 0.038, 2.443, 0.007, "shadow")
            B(d + 0.57 * t, (2.375 + 1.22 * off) * sg, 0.005, 1.88, 0.039, 0.007, "shadow")
    T(1.86, 0, 0.14, 4.38, 0.071, "pearl")
    T(1.86, 0, 0.15, 0.681, 0.161, "ground")
    B(1.86, 0, 4.31, 0.15, 2.39, 0.121, "stone2")
    for sg in (-1, 1):
        T(1.86, 1.03 * sg, 4, 4.32, 0.058, "pearl")
        B(1.86, 1.03 * sg, 4.03, 0.298, 0.184, 0.153, "wall")
        B(1.86 + 0.156 * sg, 1.03 * sg, 4.03, 0.066, 0.154, 0.123, "frame")
    a.build()


def streetFurniture():
    a = Batch(C9, "慢行设施 · 庭前隔离柱与分区提示牌")
    for x in [-5.25, -3.74, 3.74, 5.25, 29.96, 31.62, 33.21]:
        y = -22.72
        for z, h, r, k in [
            (0.041, 0.103, 0.118, "grill"),
            (0.103, 0.834, 0.049, "steel"),
            (0.66, 0.731, 0.052, "red"),
            (0.83, 0.87, 0.063, "steel"),
        ]:
            a.rod((x, y, z), (x, y, h), r, k, 10)
    for x, y in [(-25.87, -26.02), (21.19, -25.43), (-42.77, -24.13)]:
        # Portable prohibition board with ring, crossed bicycle and folding legs.
        for sg in (-1, 1):
            for d in (-1, 1):
                a.rod((x + 0.263 * sg, y + 0.193 * d, 0.052), (x + 0.263 * sg, y, 1.014), 0.019, "frame")
        a.box(x, y - 0.093, 0.575, 0.57, 0.042, 0.843, "white")
        a.box(x, y - 0.119, 0.308, 0.551, 0.015, 0.246, "red")
        for j in range(2):
            a.box(x, y - 0.129, 0.278 + j * 0.068, 0.298 - 0.071 * j, 0.009, 0.031, "pearl")
        for r, k, Y in [(0.216, "red", -0.129), (0.185, "white", -0.136)]:
            a.rod((x, y + Y, 0.718), (x, y + Y + 0.014, 0.718), r, k, 22)
        for sg in (-1, 1):
            for r, k, Y in [(0.055, "frame", -0.141), (0.035, "white", -0.144)]:
                a.rod((x + sg * 0.086, y + Y, 0.702), (x + sg * 0.086, y + Y + 0.007, 0.702), r, k, 10)
        a.rod((x - 0.07, y - 0.146, 0.732), (x + 0.117, y - 0.146, 0.768), 0.022, "frame")
        a.rod((x - 0.14, y - 0.167, 0.848), (x + 0.14, y - 0.167, 0.586), 0.017, "red")
    for x, y, rot in [(-63.02, -5.1, -0.848), (45, 16.14, 1.58)]:
        a.rod((x, y, 0.002), (x, y, 2.31), 0.039, "steel", 10)
        a.box(x, y, 2.146, 0.775, 0.081, 0.78, "white", rot)
        a.box(x, y, 2.146, 0.708, 0.082, 0.71, "blue", rot)

        def H(u, z, w, h):
            a.box(
                x + u * cos(rot) + 0.049 * sin(rot),
                y + u * sin(rot) - 0.049 * cos(rot),
                z,
                w,
                0.017,
                h,
                "stripe",
                rot,
            )

        H(-0.111, 2.138, 0.081, 0.497)
        H(0.021, 2.351, 0.257, 0.069)
        H(0.021, 2.126, 0.262, 0.069)
        H(0.122, 2.232, 0.074, 0.218)
    for x, y in [(-13.2, -38.16), (13, -37.8), (-51, -20.42), (43.65, -21.6)]:
        a.rod((x, y, -0.038), (x, y, 2.792), 0.047, "steel", 12)
        a.box(x, y, 2.641, 0.63, 0.089, 0.624, "stone0")
        a.box(x, y, 2.641, 0.556, 0.094, 0.551, "blue")
        for j in range(-2, 3):
            a.box(x + j * 0.08, y - 0.054, 2.541, 0.05, 0.009, 0.146, "white")
        for u in [-1, 1]:
            a.rod((x, y - 0.056, 2.711), (x + 0.115 * u, y - 0.056, 2.583), 0.021, "pearl")
        a.rod((x, y - 0.055, 2.701), (x, y - 0.055, 2.795), 0.033, "stripe")
    a.build()
    a = Batch(C8, "排水 · 雨箅、路面检查井与切缝")
    for x, y, t in (
        [(x, -35.023, 0) for x in [-21.9, -15.78, 15.76, 24.9]]
        + [(x, -29.567, 0) for x in [-33.9, -11.04, 11.04, 29.84]]
        + [(x, y, pi / 2) for y in [-19.5, -8.9, 3.93, 12] for x in (37, 42.32)]
        + [(-76.4, 31.94, 0.59), (-83.35, 18, pi / 2), (-53.54, -25.03, -0.865)]
    ):
        a.box(x, y, 0.004, 0.806, 0.334, 0.006, "grill", t)
        a.box(x, y, 0.008, 0.748, 0.282, 0.005, "black", t)
        a.box(x, y, 0.012, 0.756, 0.025, 0.005, "vent", t)
        for j in range(-7, 8):
            a.box(x + j * 0.049 * cos(t), y + j * 0.049 * sin(t), 0.011, 0.019, 0.296, 0.006, "vent", t)
    for x, y in [
        (-38.8, -30.56),
        (-13.8, -33.86),
        (25.68, -30.12),
        (40.92, -12.41),
        (38.27, 20.56),
        (-80, 12),
        (-54.67, -41.98),
        (-91.4, 2.13),
    ]:
        for z, r, k in [
            (0.004, 0.376, "inset"),
            (0.006, 0.343, "vent"),
            (0.008, 0.321, "frame"),
            (0.01, 0.254, "grill"),
        ]:
            a.rod((x, y, 0.001), (x, y, z), r, k, 24)
        for j in range(-4, 5):
            a.box(x + 0.048 * j, y, 0.012, 0.016, 2 * sqrt(0.248**2 - (0.048 * j) ** 2), 0.003, "vent")
        for sg in (-1, 1):
            a.box(x + 0.27 * sg, y, 0.012, 0.026, 0.073, 0.005, "black")
    a.build()


def build():
    mat("schoolRd", "62686d", 0.91, 0, 24)
    mat("brick", "b3afa5", 0.81, 0, 27)
    mat("setts", "999997", 0.87, 0, 32)
    mat("rut", "383d43", 0.84, 0, 23)
    mat("courtJoint", "908f8b", 0.92)
    mat("blind", "c8af87", 0.8, 0, 30)
    mat("ochreLeaf", "b1ad42", 0.82)
    mat("signal", "23c5a7", 0.36, 0, 0, 1.5)
    M["asphalt"].diffuse_color = (*lin("44484f"), 1)
    for entry in [
        ("land", "校园基底", -0.028, "lawn"),
        ("road", "机动车环路", 0, "asphalt"),
        ("campus", "北门校道", 0, "schoolRd"),
        ("westwalk", "西外侧步道", 0.061, "brick"),
        ("court", "正门石材广场", 0.039, "floor"),
        ("bands", "正门铺装分带", 0.041, "setts"),
        ("equipment", "设备用房散水", 0.065, "ground"),
        ("bikes", "东西非机动车场", 0, "setts"),
        ("ramp", "车库口基面", 0, "rut"),
        ("walks", "沿街与东南园径", 0.056, "brick"),
        ("rear", "北院铺地", 0.066, "ground"),
        ("islands", "四处分隔绿地", 0.112, "green"),
        ("gutters", "排水边沟", 0.002, "rut"),
        ("campusWalk", "围墙根部石板", 0.033, "setts"),
        ("campusEdge", "校道收边", 0.003, "shadow"),
    ]:
        topSurface(*entry)
    seams()
    markings()
    access()
    gate_arm()
    streetFurniture()

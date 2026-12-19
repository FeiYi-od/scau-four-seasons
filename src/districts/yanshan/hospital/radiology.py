# SPDX-License-Identifier: GPL-3.0-only
"""Generic CT suite. Equipment family confirmed, layout/model not surveyed.
x +/-4.4 m, y 0..10 m. Local entry camera looks along +Y.
"""

from math import cos, pi, sin, tau

import bpy

import lobby
from lobby import Part, lamp, word

REFERENCES = (
    "https://xyy.scau.edu.cn/2017/0929/c34a54432/page.htm",
    "https://xyy.scau.edu.cn/2026/0127/c44a427720/page.htm",
    "https://landing1.gehealthcare.com/rs/005-SHS-767/images/GEHC%20Revolution%20Maxima%20Brochure%20v5.pdf",
)
VIEWS = {
    "ct": ((2.52, 1.10, 1.54), (-0.20, 5.85, 1.11), 28),
    "front": ((0, 0.67, 1.39), (0, 6.28, 1.1), 29),
}


def materials():
    m = lobby.material
    lobby.M.update(
        {
            "ctwall": m("影像 / 冷白抗菌板", 0xE8EFED, 0.49),
            "ctpvc": m("影像 / 浅灰卷材", 0xC1D5D5, 0.39, noise=(0xABC0C1, (65.0, 75.0, 1.0), 0.00026)),
            "ctborder": m("影像 / 静蓝包边", 0x638D99, 0.43),
            "ctglass": m("影像 / 蓝灰观察窗", 0x29474E, 0.17, 0.32),
            "ctlens": m("影像 / 窗内反光", 0x476168, 0.18, 0.23),
            "ctwhite": m("影像 / 象牙白机壳", 0xF6F9FC, 0.26),
            "ctsilver": m("影像 / 珍珠灰罩", 0xB6C1CB, 0.32, 0.22),
            "ctnavy": m("影像 / 深蓝灰饰线", 0x344453, 0.35, 0.21),
            "ctpad": m("影像 / 床垫", 0x546782, 0.47, noise=(0x435879, (78.0, 82.0, 65.0), 0.00018)),
            "ctcyan": m("影像 / 青色灯环", 0x68E5EE, 0.27, emit=2.1),
            "ctback": m("影像 / 控制面板", 0x082B45, 0.34, emit=0.23),
            "ctbeam": m("影像 / 灯箱", 0xF3FCFF, 0.45, emit=3.7),
        }
    )


def gantry():
    p = Part("环形扫描架 / 一体外罩", 0)
    # Continuous wrap, including the full open bore and rounded shoulders.
    # Each successive section is defined by depth, half width, height,
    # shape exponent and the material joining it to the previous section.
    profile = [
        (5.766, 0.366, 0.366, 2, "ctsilver"),
        (5.736, 0.379, 0.379, 2, "ctwhite"),
        (5.727, 0.413, 0.413, 2, "ctwhite"),
        (5.725, 0.419, 0.419, 2, "ctcyan"),
        (5.72, 0.442, 0.442, 2, "ctnavy"),
        (5.705, 0.476, 0.476, 2, "ctnavy"),
        (5.71, 0.485, 0.485, 2, "ctcyan"),
        (5.734, 0.502, 0.502, 2, "ctsilver"),
        (5.75, 0.535, 0.535, 2, "ctwhite"),
        (5.773, 0.61, 0.61, 2, "ctwhite"),
        (5.777, 0.975, 0.898, 2.65, "ctwhite"),
        (5.797, 1.036, 0.947, 2.7, "ctwhite"),
        (5.826, 1.07, 0.978, 2.68, "ctwhite"),
        (5.874, 1.09, 1.0, 2.67, "ctwhite"),
        (5.927, 1.104, 1.013, 2.65, "ctsilver"),
        (6.016, 1.114, 1.022, 2.65, "ctsilver"),
        (6.027, 1.116, 1.024, 2.65, "ctnavy"),
        (6.041, 1.116, 1.024, 2.65, "ctsilver"),
        (6.462, 1.116, 1.024, 2.65, "ctwhite"),
        (6.481, 1.114, 1.022, 2.65, "ctnavy"),
        (6.599, 1.109, 1.017, 2.65, "ctsilver"),
        (6.69, 1.061, 0.973, 2.65, "ctwhite"),
        (6.749, 0.978, 0.909, 2.62, "ctwhite"),
        (6.78, 0.461, 0.461, 2, "ctwhite"),
        (6.762, 0.389, 0.389, 2, "ctsilver"),
        (6.708, 0.362, 0.362, 2, "ctwhite"),
        (6.335, 0.36, 0.36, 2, "ctwhite"),
        (6.309, 0.36, 0.36, 2, "ctsilver"),
        (6.205, 0.36, 0.36, 2, "pale"),
        (6.189, 0.36, 0.36, 2, "ctsilver"),
        (5.835, 0.36, 0.36, 2, "ctwhite"),
    ]
    n = 96
    rings = []
    for y, rx, rz, q, _ in profile:
        pts = []
        for i in range(n):
            a = i * tau / n
            factor = (abs(cos(a)) ** q + abs(sin(a)) ** q) ** (-1 / q)
            pts.append((rx * factor * cos(a), y, 1.11 + rz * factor * sin(a)))
        rings.append(pts)
    p.vertices.extend(v for points in rings for v in points)
    for j, (*_, m) in enumerate(profile):
        a = (j - 1) % len(profile) * n
        b = j * n
        for i in range(n):
            k = (i + 1) % n
            p.faces.append((a + i, b + i, b + k, a + k))
            p.indices.append(p.slots.setdefault(m, len(p.slots)))
    o = p.finish()
    for f in o.data.polygons:
        f.use_smooth = True

    p = Part("扫描架基座与侧格栅", 0.004)
    p.pad(0, 6.25, 0.072, 1.74, 1.1, 0.14, 0.185, "ctnavy")
    p.pad(0, 6.25, 0.212, 1.709, 1.046, 0.229, 0.175, "ctsilver")
    p.pad(0, 6.25, 0.324, 1.63, 1.014, 0.219, 0.153, "ctwhite")
    p.pad(0, 6.25, 0.422, 1.495, 0.987, 0.107, 0.145, "ctwhite")
    p.finish()
    p = Part("双侧触控与实体旋钮", 0)
    for s in (-1, 1):
        x = 0.742 * s
        p.pad(x, 5.748, 1.19, 0.283, 0.458, 0.09, 0.061, "ctsilver", (pi / 2, 0, 0))
        p.pad(x, 5.695, 1.19, 0.26, 0.433, 0.036, 0.05, "ctnavy", (pi / 2, 0, 0))
        p.pad(x, 5.673, 1.245, 0.216, 0.244, 0.016, 0.013, "ctback", (pi / 2, 0, 0))
        for j in range(4):
            p.box(x - 0.043, 5.661, 1.329 - j * 0.056, 0.087, 0.006, 0.008, "lcd")
            p.box(x + 0.055, 5.66, 1.331 - j * 0.056, 0.046, 0.006, 0.023, "bg")
        for u in (-1, 0, 1):
            p.bar(
                (x + u * 0.069, 5.682, 1.057),
                (x + u * 0.069, 5.651, 1.057),
                0.022,
                ["ctsilver", "ctcyan", "ctsilver"][u + 1],
                16,
            )
        p.bar((s * 0.87, 5.825, 0.87), (s * 0.87, 5.743, 0.87), 0.052, "ctsilver", 24)
        p.bar((s * 0.87, 5.746, 0.87), (s * 0.87, 5.714, 0.87), 0.035, "red", 20)
        for j in range(16):
            z = 0.975 + j * 0.015
            p.box(1.116 * s, 6.24, z, 0.004, 0.316, 0.005, "alu")
    p.pad(0, 5.749, 1.785, 0.396, 0.145, 0.059, 0.049, "ctnavy", (pi / 2, 0, 0))
    for x in (-0.142, -0.113, -0.084):
        p.bar((x, 5.715, 1.787), (x, 5.73, 1.787), 0.008, "ctcyan", 12)
    p.finish()
    word("CT", 0.036, 5.709, 1.786, 0.099, 0.057, "white", 0.003)


def couch():
    p = Part("电动检查床 / 升降底座", 0.004)
    pad = p.pad
    pad(0, 4.33, 0.056, 0.839, 2.02, 0.109, 0.155, "ctnavy")
    pad(0, 4.33, 0.124, 0.801, 1.934, 0.108, 0.136, "ctsilver")
    pad(0, 4.288, 0.236, 0.754, 1.739, 0.161, 0.15, "ctwhite")
    pad(0, 4.342, 0.337, 0.637, 1.324, 0.102, 0.149, "ctsilver")
    pad(0, 4.374, 0.445, 0.574, 1.121, 0.208, 0.146, "ctnavy")
    pad(0, 4.35, 0.568, 0.672, 1.66, 0.132, 0.129, "ctsilver")
    pad(0, 4.327, 0.669, 0.74, 2.355, 0.147, 0.156, "ctwhite")
    pad(0, 4.313, 0.747, 0.688, 2.468, 0.046, 0.138, "ctnavy")
    pad(0, 4.4, 0.785, 0.588, 2.523, 0.052, 0.138, "ctsilver")
    pad(0, 4.445, 0.817, 0.539, 2.51, 0.03, 0.127, "ctnavy")
    pad(0, 4.296, 0.846, 0.495, 2.144, 0.049, 0.101, "ctpad")
    for s in (-1, 1):
        p.box(s * 0.369, 4.315, 0.695, 0.006, 1.97, 0.014, "ctborder")
        p.box(s * 0.344, 4.333, 0.75, 0.012, 1.94, 0.017, "metal")
        p.box(s * 0.331, 3.482, 0.777, 0.036, 0.175, 0.016, "ctcyan")
    p.finish()

    p = Part("头托 / 定位带与附件", 0)
    p.pad(0, 5.512, 0.856, 0.339, 0.349, 0.063, 0.074, "ctpad")
    for s in (-1, 1):
        p.pad(s * 0.134, 5.518, 0.914, 0.089, 0.342, 0.136, 0.042, "ctpad", (0, 0.283 * s, 0))
        p.pad(s * 0.148, 5.527, 0.983, 0.081, 0.303, 0.046, 0.038, "ctsilver", (0, 0.283 * s, 0))
    for y in (3.812, 4.926):
        p.box(0, y, 0.874, 0.49, 0.096, 0.009, "ctsilver")
        for s in (-1, 1):
            p.box(s * 0.25, y, 0.848, 0.011, 0.096, 0.057, "ctsilver")
            p.box(s * 0.265, y, 0.821, 0.038, 0.091, 0.015, "alu")
        p.box(0.088, y, 0.883, 0.064, 0.101, 0.011, "ctnavy")
    for x in (-0.073, 0.073):
        path = [
            (x, 5.20, 0.094),
            (x, 5.345, 0.063),
            (x, 5.396, 0.032),
            (x, 5.531, 0.018),
            (x, 5.68, 0.026),
            (x, 5.83, 0.096),
        ]
        for a, b in zip(path, path[1:]):
            p.bar(a, b, 0.013, "dark", 8)
    p.finish()


def enclosure():
    p = Part("扫描室 / 卷材拼缝与护墙板", 0)
    b = p.box
    b(0, 5, -0.027, 8.81, 10, 0.054, "ctpvc")
    b(0, 4.98, 0.001, 4.33, 6.003, 0.002, "ctborder")
    b(0, 4.98, 0.002, 4.234, 5.908, 0.002, "ctpvc")
    for x in (-2.113, 2.113):
        b(x, 5, 0.004, 0.01, 5.91, 0.003, "pale")
    for s in (-1, 1):
        b(4.41 * s, 5, 1.647, 0.02, 10, 3.302, "alu")
        for i in range(10):
            b(4.377 * s, i + 0.5, 1.624, 0.046, 0.995, 3.249, "ctwall")
        b(4.334 * s, 5, 0.082, 0.05, 10, 0.164, "ctborder")
        b(4.33 * s, 5, 0.951, 0.05, 10, 0.126, "ctborder")
        b(4.33 * s, 5, 1.006, 0.051, 10, 0.023, "pale")
    for y in (0.0, 10.0):
        b(0, y, 1.62, 8.8, 0.025, 3.24, "alu")
        for i in range(8):
            b(
                (i - 3.5) * 1.1,
                9.97 if y else 0.03,
                1.634,
                1.094,
                0.054,
                3.223,
                "ctwall" if i in (0, 1, 6, 7) else "ctborder",
            )
    b(0, 9.938, 0.072, 8.76, 0.071, 0.144, "ctborder")
    for s in (-1, 1):
        b(2.191 * s, 9.93, 1.658, 0.025, 0.029, 2.996, "ctbeam")
        for i in range(6):
            b((2.308 + 0.074 * i) * s, 9.918, 1.665, 0.037, 0.076, 3.033, "oak")
    p.finish()
    p = Part("控制室 / 深色观察窗和窗台", 0.004)
    p.box(-4.279, 5.427, 1.682, 0.174, 3.66, 1.516, "ctsilver")
    p.box(-4.172, 5.427, 1.682, 0.056, 3.53, 1.384, "ctnavy")
    p.box(-4.145, 5.427, 1.682, 0.028, 3.445, 1.289, "ctglass")
    p.box(-4.144, 5.427, 0.94, 0.331, 3.677, 0.072, "warm")
    # Subtle internal silhouettes behind the tinted observation panel.
    for i in (-1, 0, 1):
        y = 5.427 + i * 0.954
        p.box(-4.129, y, 2.23, 0.006, 0.75, 0.026, "ctlens")
        p.box(-4.127, y, 1.289, 0.012, 0.598, 0.337, "ctnavy")
        p.box(-4.118, y, 1.298, 0.009, 0.565, 0.293, "ctlens")
        p.box(-4.114, y, 1.13, 0.009, 0.066, 0.175, "ctnavy")
    p.finish()
    p = Part("侧墙 / 机房移门", 0.003)
    p.box(4.259, 7.119, 1.231, 0.181, 2.076, 2.462, "ctsilver")
    p.box(4.142, 7.119, 1.197, 0.107, 1.97, 2.394, "teal")
    p.box(4.075, 7.119, 2.467, 0.22, 2.856, 0.179, "pale")
    p.box(4.061, 6.333, 1.124, 0.065, 0.129, 0.603, "metal")
    p.bar((3.974, 6.333, 0.87), (3.974, 6.333, 1.387), 0.019, "metal", 12)
    for z in (0.899, 1.353):
        p.bar((3.973, 6.333, z), (4.064, 6.333, z), 0.016, "metal", 12)
    p.box(4.071, 7.117, 1.584, 0.035, 0.686, 0.295, "ctnavy")
    p.finish()
    label = word("CT", 4.048, 7.117, 1.584, 0.236, 0.149, "white", 0.005)
    if label:
        label.rotation_euler.z = -pi / 2

    p = Part("吊顶 / 方板与弧边柔光灯箱", 0)
    b = p.box
    b(0, 5, 3.274, 8.81, 10, 0.064, "alu")
    for i in range(11):
        for j in range(12):
            b((i - 5) * 0.8, (j + 0.5) * 10 / 12, 3.233, 0.796, 10 / 12 - 0.004, 0.046, "ctwall")
    for x in (-3.2, 3.2):
        for y in (1.73, 4.17, 6.62, 9.01):
            b(x, y, 3.202, 0.406, 1.332, 0.025, "ctsilver")
            b(x, y, 3.183, 0.369, 1.297, 0.027, "ctbeam")
    for x in (-1.6, 1.6):
        b(x, 5, 3.187, 0.416, 5.858, 0.051, "ctnavy")
        for i in range(36):
            b(x, 2.19 + 0.16 * i, 3.153, 0.398, 0.129, 0.028, "ctsilver")
    p.pad(0, 5.118, 3.187, 2.618, 4.594, 0.062, 0.486, "ctborder")
    p.pad(0, 5.118, 3.153, 2.525, 4.489, 0.025, 0.433, "ctbeam")
    p.finish()
    for x in (-2.68, 2.68):
        for y in (2.71, 7.021):
            lamp("扫描室 / 边灯", (x, y, 3.123), 76, 1.512, 2.95, (0.91, 0.964, 1.0))
    lamp("扫描室 / 均光箱", (0, 5.118, 3.107), 148, 2.475, 4.45, (0.876, 0.961, 1.0))
    lamp("扫描室 / 前场", (0, 1.581, 2.865), 73, 3.689, 1.13, (0.95, 0.985, 1.0), (0, 5.718, 1.29))


def build():
    original = lobby.COL
    room = bpy.data.collections.new("影像 / CT 扫描室")
    bpy.context.scene.collection.children.link(room)
    room["参考"] = "  ".join(REFERENCES)
    room["范围"] = "校方确认有 GE 64 排 128 层 CT。设备外形参考同类机型，机房位置、尺寸和布局均为推定。"
    try:
        lobby.COL = room
        materials()
        gantry()
        couch()
        enclosure()
        for ob in room.objects:
            ob.name = "CT / " + ob.name.removeprefix("导医厅 / ")
            ob.data.name = "CT / " + ob.data.name.removeprefix("导医厅 / ")
    finally:
        lobby.COL = original
    return room

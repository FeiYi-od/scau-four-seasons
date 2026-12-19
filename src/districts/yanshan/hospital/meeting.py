# SPDX-License-Identifier: GPL-3.0-only
"""Sixth floor, SCAU Hospital. Local metres: x ±5.4, y 0..21, stage at +Y.

Reference photographs show several furniture layouts. This is the auditorium
configuration, with folding tables only in the first rows. Room dimensions,
window spacing, furniture counts and the idle display graphic are estimates.
The photographs and their identifiable occupants are not in the model.
"""

from math import cos, pi, sin, tau
from random import Random

import bpy
from mathutils import Vector

import lobby
from lobby import Part, lamp, word

REFERENCES = (
    "https://xyy.scau.edu.cn/2025/0926/c44a417949/page.htm",  # 601
    "https://xyy.scau.edu.cn/2025/0712/c44a413828/page.htm",  # stage and rows
    "https://xyy.scau.edu.cn/2025/0426/c44a407363/page.htm",  # tables
    "https://xyy.scau.edu.cn/2025/0513/c44a408812/page.htm",  # rear wall
    "https://xyy.scau.edu.cn/2024/1113/c44a392556/page.htm",  # auditorium
)
VIEWS = {
    "aisle": ((-0.38, 3.22, 1.63), (0, 17.0, 1.49), 23),
    "speaker": ((3.79, 12.38, 1.57), (-0.69, 19.2, 1.47), 26),
    "window": ((-4.71, 8.57, 1.57), (1.2, 17.0, 1.47), 21),
}


def finishes():
    mat = lobby.material
    lobby.M.update(
        {
            "601-maple": mat("601 / 浅木护墙", 0xBFA88C, 0.46, noise=(0x987F67, (27.0, 23.0, 0.99), 0.00021)),
            "601-oak": mat("601 / 白橡讲桌", 0xF3CE9F, 0.38, noise=(0xDBB686, (1.2, 29.0, 3.0), 0.00018)),
            "601-walnut": mat("601 / 胡桃木讲台", 0x844F3C, 0.31, noise=(0x522B24, (28.0, 33.0, 1.8), 0.00025)),
            "601-trim": mat("601 / 深棕收边", 0x4D2A25, 0.29),
            "601-brass": mat("601 / 亚光黄铜", 0xD2B479, 0.28, 0.64),
            "601-linen": mat("601 / 窗帘", 0x94989D, 0.76, noise=(0x6F7479, (100.0, 90.0, 19.0), 0.00039)),
            "601-gap": mat("601 / 灰褐暗缝", 0x655C54, 0.56),
            "601-panel": mat(
                "601 / 暖灰吸音板", 0xE1DCD2, 0.77, noise=(0xD4CEC5, (78.0, 55.0, 110.0), 0.00017)
            ),
            "601-sash": mat("601 / 深灰窗框", 0x343437, 0.32, 0.39),
            "601-sky": mat("601 / 磨砂天光", 0xC3E3F8, 0.49, emit=1.35),
            "601-sky2": mat("601 / 磨砂天光上窗", 0xE2F1FA, 0.52, emit=1.62),
            "601-cove": mat("601 / 灯槽柔光", 0xFFF3C7, 0.37, emit=1.1),
            "601-teal": mat("601 / 屏幕正文", 0x06545C, 0.57, emit=0.31),
            "601-paper": mat("601 / 屏幕底色", 0xE3F6F6, 0.58, emit=0.7),
            "601-ribbon": mat("601 / 图形青绿", 0x188482, 0.56, emit=0.48),
            "601-wave": mat("601 / 图形浅绿", 0xB3E5DF, 0.54, emit=0.61),
            "601-plastic": mat("601 / 椅背框", 0x24272A, 0.52),
            "601-leg": mat("601 / 银灰椅脚", 0xA7A7A4, 0.39, 0.32),
            "601-seat": mat("601 / 黑布坐垫", 0x2A2A2C, 0.82, noise=(0x17171B, (115.0, 75.0, 95.0), 0.00065)),
            "601-textile": mat("601 / 黑网", 0x37383B, 0.75, noise=(0x1D1D21, (106.0, 39.0, 108.0), 0.00034)),
            "601-stage": mat("601 / 灰褐地台", 0x827970, 0.86, noise=(0x685F57, (64.0, 39.0, 13.0), 0.0008)),
            "601-exit": mat("601 / 出口灯", 0x049657, 0.54, emit=1.3),
        }
    )
    for i, (c, c2) in enumerate(
        ((0xB0A495, 0x9D9287), (0xC9BEAD, 0xB9AE9E), (0xBCAE9E, 0x9D9589), (0xD5CABA, 0xB3A898))
    ):
        # Adjacent carpet tiles have perpendicular pile directions.
        for j, scales in enumerate(((114.0, 4.0, 1.0), (4.0, 114.0, 1.0))):
            lobby.M["601-f%d%d" % (i, j)] = mat(
                "601 / 方块毯 %d.%d" % (i, j), c, 0.89, noise=(c2, scales, 0.00071)
            )


def floor():
    p = Part("拼色方块毯", 0)
    rng = Random(601)
    # The wool carpet in the reference is variously striped within a small
    # stepped, interlocking pattern. Planar quads keep the tile mesh light.
    for i in range(54):
        for j in range(94):
            x, y = -5.40 + i * 0.20, j * 0.20
            n = (i + ((j // 2) % 2) + j) % 4
            if rng.random() < 0.23:
                n = rng.randrange(4)
            p.add(
                [(x, y, 0), (x + 0.2, y, 0), (x + 0.2, y + 0.2, 0), (x, y + 0.2, 0)],
                [(0, 1, 2, 3)],
                "601-f%d%d" % (n, (i // 2 + j // 3) % 2),
            )
    p.box(0, 10.5, -0.037, 10.8, 21.0, 0.072, "601-gap")
    p.box(0, 19.90, 0.076, 10.8, 2.20, 0.152, "601-stage")
    p.box(0, 18.79, 0.08, 10.78, 0.021, 0.143, "601-gap")
    p.box(0, 18.80, 0.152, 10.78, 0.055, 0.008, "alu")
    p.box(0, 18.875, 0.154, 10.78, 0.025, 0.005, "dark")
    p.finish()


def sidewalls():
    p = Part("吸音墙板与暗缝", 0)
    b = p.box
    b(-5.446, 10.5, 1.55, 0.04, 21.0, 3.1, "601-gap")
    b(0, -0.046, 1.55, 10.8, 0.04, 3.1, "601-gap")
    for i in range(9):
        b(-4.8 + 1.2 * i, -0.013, 1.506, 1.193, 0.026, 2.846, "601-panel")
    b(0, 0.012, 0.049, 10.8, 0.027, 0.098, "601-gap")
    for y0, y1, n in [(0, 1.42, 1), (3.26, 13.75, 9), (15.59, 18.875, 3), (20.135, 21.0, 1)]:
        step = (y1 - y0) / n
        for i in range(n):
            b(-5.413, y0 + step * (i + 0.5), 1.506, 0.026, step - 0.006, 2.846, "601-panel")
        b(-5.39, (y0 + y1) / 2, 0.047, 0.03, y1 - y0, 0.094, "601-gap")
    b(-5.389, 19.90, 0.201, 0.032, 2.2, 0.098, "601-gap")
    p.finish()

    p = Part("木门与门把手", 0)
    b = p.box
    for cy, raised in [(2.34, False), (14.67, False), (19.505, True)]:
        z = 0.152 if raised else 0.0
        width = 1.26 if raised else 1.84
        top = 2.248 + z
        b(-5.396, cy, top / 2, 0.051, width, top, "601-gap")
        b(-5.398, cy, (top + 2.888) / 2, 0.072, width, 2.888 - top, "601-maple")
        b(-5.36, cy, top - 0.026, 0.059, width, 0.052, "601-maple")
        for s in (-1, 1):
            b(-5.36, cy + s * (width / 2 - 0.028), top / 2, 0.059, 0.056, top, "601-maple")
        count = 1 if raised else 2
        for i in range(count):
            w = (width - 0.114) / count
            yc = cy + (i - (count - 1) / 2) * w
            b(-5.35, yc, z + 1.10, 0.042, w - 0.009, 2.184, "601-maple")
            s = -1 if i else 1
            yy = yc + s * (w / 2 - 0.103)
            b(-5.324, yy, z + 1.021, 0.014, 0.049, 0.17, "metal")
            b(-5.283, yy, z + 1.049, 0.085, 0.023, 0.025, "alu")
            b(-5.244, yy - 0.065 * s, z + 1.049, 0.021, 0.153, 0.025, "metal")
        if not raised:
            b(-5.332, cy, 2.529, 0.077, 0.374, 0.156, "alu")
            b(-5.288, cy, 2.529, 0.015, 0.348, 0.139, "601-exit")
            label = word("安全出口", -5.277, cy, 2.529, 0.269, 0.059, "white", 0.004)
            if label:
                label.rotation_euler.z = pi / 2
    p.finish()


def glazing():
    p = Part("五组深灰铝窗与磨砂天光", 0)
    b = p.box
    b(5.441, 10.5, 1.56, 0.042, 21.0, 3.12, "601-gap")
    b(5.39, 10.5, 0.049, 0.028, 21.0, 0.098, "601-gap")
    b(5.39, 19.9, 0.201, 0.028, 2.2, 0.098, "601-gap")
    for i in range(5):
        y = 2.10 + i * 4.2
        for s in (-1, 1):
            b(5.412, y + 1.89 * s, 1.503, 0.036, 0.416, 2.864, "601-panel")
            b(5.346, y + 1.646 * s, 1.875, 0.115, 0.069, 1.99, "601-sash")
        b(5.408, y, 0.474, 0.055, 3.355, 0.79, "601-panel")
        b(5.301, y, 0.876, 0.229, 3.373, 0.052, "601-gap")
        b(5.384, y, 1.567, 0.058, 3.286, 1.346, "601-sky")
        b(5.384, y, 2.544, 0.058, 3.286, 0.565, "601-sky2")
        for z in (0.936, 2.229, 2.816):
            b(5.301, y, z, 0.109, 3.262, 0.074, "601-sash")
        for v in (-0.918, 0.918):
            b(5.298, y + v, 1.865, 0.12, 0.079, 1.844, "601-sash")
            for z in (1.60, 2.49):
                b(5.212, y + v, z, 0.063, 0.021, 0.024, "dark")
                b(5.185, y + v, z - 0.05, 0.019, 0.022, 0.123, "dark")
        for z in (0.993, 2.175):
            b(5.288, y, z, 0.071, 3.214, 0.013, "alu")
    b(5.115, 10.5, 2.82, 0.052, 20.92, 0.042, "metal")
    p.finish()

    p = Part("灰蓝垂褶帘", 0)
    for i in range(6):
        yc = 0.49 + 4.2 * i if i == 0 else (20.51 if i == 5 else 4.2 * i)
        width = 0.877 if i in (0, 5) else 1.155
        bottom = 0.192 if i == 5 else 0.054
        pts, faces = [], []
        samples = 60
        for j, h in enumerate([0.0, 0.039, 0.56, 0.956, 1.0]):
            for k in range(samples + 1):
                u = k / samples
                wave = cos(u * tau * 10 + 0.15 * i + 0.21 * h)
                x = 5.063 + (0.064 + 0.028 * (1 - h)) * wave - 0.032 * (1 - h)
                y = yc + (u - 0.5) * width * (1 - 0.10 * h)
                z = bottom + h * (2.81 - bottom) + 0.013 * wave * (1 - h)
                pts.append((x, y, z))
                if j and k:
                    a = j * (samples + 1) + k
                    faces.append((a - samples - 2, a - 1, a, a - samples - 1))
        p.add(pts, faces, "601-linen")
    curtains = p.finish()
    for poly in curtains.data.polygons:
        poly.use_smooth = True


def stage():
    p = Part("舞台木饰面与嵌屏", 0)
    b = p.box
    b(0, 21.04, 1.59, 10.8, 0.045, 3.1, "601-gap")
    for i in range(10):
        b((i - 4.5) * 1.08, 21.002, 1.59, 1.075, 0.038, 2.89, "601-maple")
    b(0, 20.958, 0.199, 10.8, 0.064, 0.096, "601-gap")
    b(0, 20.939, 0.51, 5.65, 0.118, 0.534, "601-gap")
    for i in range(5):
        b((i - 2) * 1.13, 20.873, 0.504, 1.122, 0.035, 0.508, "601-panel")
    b(0, 20.896, 1.784, 5.67, 0.16, 2.132, "601-sash")
    b(0, 20.803, 1.784, 5.57, 0.03, 2.033, "char")
    b(0, 20.778, 1.784, 5.32, 0.026, 2.025, "601-paper")
    # Standby screen drawn entirely as vector geometry.
    for j, m in enumerate(["601-wave", "601-ribbon", "601-teal"]):
        pts, faces = [], []
        for i in range(61):
            f = i / 60
            a = 1.137 - 0.094 * j + sin((f + 0.1 * j) * tau * 0.912) * 0.052 + 0.026 * cos(f * tau * 1.61)
            pts.extend([(5.319 * f - 2.6595, 20.761 - 0.002 * j, z) for z in (0.772, a)])
            if i:
                faces.append((i * 2 - 2, i * 2, i * 2 + 1, i * 2 - 1))
        p.add(pts, faces, m)
    for s in (-1, 1):
        b(s * 1.182, 20.754, 2.252, 1.817, 0.005, 0.009, "601-ribbon")
    b(0, 20.751, 2.252, 0.233, 0.007, 0.071, "601-ribbon")
    b(0, 20.749, 2.252, 0.071, 0.008, 0.233, "601-ribbon")
    p.finish()
    word("华南农业大学医院", 0, 20.75, 1.892, 2.894, 0.317, "601-teal", 0.006)
    word("601 会议室", 0, 20.75, 1.474, 1.267, 0.207, "601-teal", 0.006)

    p = Part("壁挂扩声与后场音箱", 0)
    for s in (-1, 1):
        x = 4.887 * s
        p.box(x, 20.956, 2.324, 0.135, 0.062, 0.301, "dark")
        p.box(x, 20.704, 2.243, 0.067, 0.538, 0.076, "char")
        p.box(x, 20.565, 2.506, 0.329, 0.278, 0.523, "char")
        p.box(x, 20.418, 2.516, 0.305, 0.023, 0.474, "mesh")
        p.box(x, 20.401, 2.304, 0.079, 0.016, 0.015, "alu")
        x = 3.826 * s
        p.box(x, 0.077, 2.125, 0.062, 0.284, 0.077, "dark")
        p.box(x, 0.207, 2.376, 0.302, 0.283, 0.501, "char")
        p.box(x, 0.36, 2.391, 0.28, 0.027, 0.428, "mesh")
    p.finish()

    x, y, floor_z = -3.058, 19.465, 0.152
    p = Part("胡桃木讲台与黄铜嵌线", 0.003)

    def tier(z0, z1, w0, w1, d0, d1, key):
        pts = [
            (x + a * w / 2, y + b * d / 2, floor_z + z)
            for z, w, d in ((z0, w0, d0), (z1, w1, d1))
            for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1))
        ]
        p.add(pts, [(3, 2, 1, 0), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)], key)

    for args in [
        (0.0, 0.026, 0.809, 0.81, 0.589, 0.59, "601-trim"),
        (0.026, 0.089, 0.81, 0.703, 0.59, 0.485, "601-walnut"),
        (0.089, 0.112, 0.712, 0.712, 0.491, 0.491, "601-trim"),
        (0.112, 0.129, 0.71, 0.71, 0.487, 0.487, "601-brass"),
        (0.129, 0.162, 0.711, 0.677, 0.488, 0.465, "601-trim"),
        (0.162, 0.895, 0.645, 0.564, 0.423, 0.371, "601-walnut"),
        (0.895, 0.935, 0.585, 0.652, 0.389, 0.42, "601-trim"),
        (0.935, 0.957, 0.652, 0.652, 0.421, 0.421, "601-brass"),
        (0.957, 0.993, 0.665, 0.689, 0.438, 0.451, "601-trim"),
        (0.993, 1.088, 0.689, 0.873, 0.451, 0.578, "601-walnut"),
        (1.088, 1.142, 0.88, 0.88, 0.58, 0.58, "601-trim"),
    ]:
        tier(*args)
    p.box(x, y - 0.264, 1.342, 0.879, 0.037, 0.126, "601-walnut")
    p.box(x, y + 0.034, 1.304, 0.39, 0.238, 0.014, "dark")
    p.box(x, y - 0.102, 1.415, 0.376, 0.016, 0.221, "black", (0.196, 0, 0))
    p.box(x, y - 0.092, 1.416, 0.351, 0.008, 0.196, "bg", (0.196, 0, 0))
    p.finish()
    p = Part("讲台 / 鹅颈话筒", 0)
    p.bar((x + 0.31, y, 1.292), (x + 0.31, y, 1.319), 0.047, "char")
    p.bar((x + 0.31, y, 1.319), (x + 0.28, y + 0.018, 1.509), 0.009, "dark")
    p.bar((x + 0.28, y + 0.018, 1.509), (x + 0.212, y + 0.133, 1.593), 0.009, "dark")
    p.bar((x + 0.213, y + 0.132, 1.592), (x + 0.196, y + 0.16, 1.612), 0.014, "red")
    p.bar((x + 0.202, y + 0.147, 1.603), (x + 0.164, y + 0.213, 1.649), 0.022, "mesh")
    p.finish()


def soffit():
    p = Part("吊顶 / 黑铝方通与灯槽", 0)
    b = p.box
    b(0, 10.5, 3.205, 10.82, 21.06, 0.105, "char")
    for x, w in ((-4.658, 1.484), (4.979, 0.842)):
        b(x, 10.5, 3.013, w, 21.0, 0.336, "pale")
    for y in (1.05, 19.95):
        b(0.321, y, 3.013, 8.474, 2.1, 0.336, "pale")
    b(-3.91, 10.5, 2.957, 0.017, 16.8, 0.18, "601-cove")
    b(-3.828, 10.5, 2.863, 0.191, 16.8, 0.034, "pale")
    for y, s in [(2.1, 1), (18.9, -1)]:
        b(0.328, y, 2.962, 8.455, 0.018, 0.182, "601-cove")
        b(0.328, y + s * 0.087, 2.864, 8.455, 0.192, 0.032, "pale")
    for i in range(187):
        b(0.321, 2.13 + i * 0.09, 3.102, 8.451, 0.047, 0.105, "dark")
    for i in range(9):
        y = 2.832 + i * 1.925
        for x in (-1.671, 2.297):
            b(x, y, 3.038, 2.986, 0.275, 0.037, "char")
            b(x, y, 3.016, 2.938, 0.226, 0.015, "light")
    for x in (-4.604, 4.773):
        for i in range(12):
            y = 0.863 + i * 1.75
            p.bar((x, y, 2.834), (x, y, 2.849), 0.095, "white", 12)
            p.bar((x, y, 2.831), (x, y, 2.836), 0.077, "light", 12)
    for x in (-2.63, 0.0, 2.63):
        for y in (1.01, 19.88):
            p.bar((x, y, 2.832), (x, y, 2.847), 0.084, "light", 12)
    p.finish()

    p = Part("吊顶 / 四面出风嵌机", 0)
    for y in (3.798, 7.648, 11.498, 15.348, 18.108):
        x = 0.317
        p.pad(x, y, 3.01, 1.009, 1.009, 0.085, 0.032, "shell")
        p.pad(x, y, 2.961, 0.939, 0.939, 0.018, 0.067, "601-gap")
        p.pad(x, y, 2.946, 0.845, 0.845, 0.026, 0.086, "white")
        p.box(x, y, 2.928, 0.665, 0.665, 0.013, "601-gap")
        for u in range(27):
            p.box(x + (u - 13) * 0.024, y, 2.917, 0.012, 0.664, 0.015, "shell")
        for k in (-1, 1):
            p.box(x + k * 0.102, y, 2.916, 0.017, 0.656, 0.018, "shell")
            p.box(x, y + k * 0.119, 2.915, 0.66, 0.012, 0.016, "shell")
            p.box(x, y + k * 0.443, 2.933, 0.624, 0.026, 0.03, "shell")
            p.box(x + k * 0.443, y, 2.933, 0.026, 0.624, 0.03, "shell")
    p.finish()


def chair():
    # One shared mesh for a padded folding seat with bowed mesh back,
    # crossed side rails, hinged armrests, two sets of splayed rubber feet.
    p = Part("折叠排椅", 0)

    # The rail ends fit into the hinges. Avoid internal end caps at every
    # segment, and share cross sections around the bend in each chair leg.
    def rail(points, radius, m, side=False):
        rings = []
        n = 5
        for i, pt in enumerate(points):
            axis = (Vector(points[min(i + 1, len(points) - 1)]) - Vector(points[max(i - 1, 0)])).normalized()
            u = Vector((0, 1, 0) if side else (1, 0, 0))
            v = axis.cross(u).normalized()
            u = v.cross(axis)
            rings.extend(Vector(pt) + radius * (cos(tau * k / n) * u + sin(tau * k / n) * v) for k in range(n))
        faces = [
            (j + k, j + (k + 1) % n, j + (k + 1) % n + n, j + k + n)
            for j in range(0, len(rings) - n, n)
            for k in range(n)
        ]
        p.add(rings, faces, m)

    # Three nested rounded profiles join the seat shell and cloth cushion.
    rings = []
    for w, d, z in ((0.239, 0.206, 0.373), (0.252, 0.223, 0.423), (0.24, 0.211, 0.464)):
        for k, (a, b) in enumerate(((1, 1), (-1, 1), (-1, -1), (1, -1))):
            for i in range(3):
                t = k * pi / 2 + i * pi / 4
                rings.append((a * (w - 0.052) + 0.052 * cos(t), b * (d - 0.052) + 0.052 * sin(t), z))
    panel = [(i, (i + 1) % 12, (i + 1) % 12 + 12, i + 12) for i in range(12)]
    p.add(rings[:24], panel + [tuple(reversed(range(12)))], "601-plastic")
    p.add(rings[12:], panel + [tuple(range(12, 24))], "601-seat")
    for s in (-1, 1):
        x = s * 0.256
        for d in (-1, 1):
            rail([(x, 0.249 * d, 0.004), (x, 0.239 * d, 0.063)], 0.015, "601-plastic")
            rail([(x, 0.241 * d, 0.06), (x, 0.183 * d, 0.244), (x, -0.144 * d, 0.488)], 0.014, "601-leg")
        rail([(x, -0.136, 0.456), (x, -0.18, 0.613)], 0.014, "601-leg")
        rail([(x, 0.14, 0.442), (x, 0.14, 0.616)], 0.015, "601-leg")
        rail([(x, -0.117, 0.451), (x, -0.202, 0.541)], 0.026, "601-plastic")
        p.bar((x - s * 0.016, -0.167, 0.497), (x + s * 0.019, -0.167, 0.497), 0.033, "alu", 6)
        p.box(x, -0.03, 0.626, 0.057, 0.349, 0.032, "601-plastic")
        rail(
            [(s * 0.208, -0.168, 0.415), (s * 0.208, -0.208, 0.524), (s * 0.226, -0.272, 0.866)],
            0.02,
            "601-plastic",
        )
    # Curved back rail, seat sling and stiffer lower edge.
    lower, upper = [], []
    for k in range(4):

        def point(i, upper):
            u = i / 2.0 - 1
            return (
                (0.226 if upper else 0.209) * u,
                (-0.297 if upper else -0.232) + 0.025 * u * u,
                (0.853 if upper else 0.505) + 0.012 * u * u,
            )

        a, b = point(k, False), point(k + 1, False)
        c, d = point(k, True), point(k + 1, True)
        p.add([a, b, d, c], [(0, 1, 2, 3)], "601-textile")
        lower.append(a)
        upper.append(c)
    rail(lower + [b], 0.023, "601-plastic", True)
    rail(upper + [d], 0.016, "601-plastic", True)
    o = p.finish()
    for f in o.data.polygons:
        if len(f.vertices) == 4 and f.material_index == p.slots["601-leg"]:
            f.use_smooth = True
    return o


def desk(length):
    p = Part("长桌 / %.2f m" % length, 0)
    p.box(0, 0, 0.746, length, 0.481, 0.032, "601-oak")
    p.box(0, 0.113, 0.53, length - 0.177, 0.024, 0.333, "sand")
    p.box(0, 0.023, 0.697, length - 0.19, 0.068, 0.041, "pale")
    p.box(0, 0.093, 0.674, length - 0.214, 0.034, 0.03, "pale")
    for s in (-1, 1):
        x = s * (length / 2 - 0.115)
        p.box(x, 0, 0.411, 0.056, 0.055, 0.657, "white")
        p.box(x, 0, 0.707, 0.059, 0.414, 0.035, "white")
        p.box(x, 0, 0.085, 0.061, 0.458, 0.042, "white")
        for k in (-1, 1):
            p.bar((x - 0.019, k * 0.209, 0.036), (x + 0.019, k * 0.209, 0.036), 0.036, "601-plastic", 8)
            p.box(x, k * 0.177, 0.701, 0.055, 0.046, 0.026, "601-plastic")
            p.box(x, k * 0.211, 0.085, 0.063, 0.018, 0.039, "alu")
        p.bar((x - 0.033, 0.0, 0.451), (x + 0.033, 0.0, 0.451), 0.009, "dark", 6)
        p.bar((x - 0.033, 0.0, 0.505), (x + 0.033, 0.0, 0.505), 0.009, "dark", 6)
    return p.finish()


def seating():
    seat, small, wide = chair(), desk(1.4), desk(2.1)
    used = set()

    def place(src, xyz, name):
        if src in used:
            obj = src.copy()
            lobby.COL.objects.link(obj)
        else:
            obj = src
            used.add(src)
        obj.name = name
        obj.location = xyz

    for row, y in enumerate((16.14, 14.61, 13.08, 11.64, 10.47, 9.30, 8.13, 6.96, 5.79, 4.62)):
        for s in (-1, 1):
            group = ("左" if s < 0 else "右") + "区 %02d 排" % (row + 1)
            for k in range(5):
                place(seat, (s * (1.215 + k * 0.7), y, 0.0), group + " / 座 %02d" % (k + 1))
            if row < 3:
                place(wide, (s * 1.915, y + 0.477, 0.0), group + " / 三人桌")
                place(small, (s * 3.675, y + 0.477, 0.0), group + " / 双人桌")


def lighting():
    for i in range(5):
        y = 2.1 + 4.2 * i
        lamp("窗光 %d" % (i + 1), (4.89, y, 1.912), 91, 2.95, 1.66, (0.76, 0.876, 1), (0.65, y, 0.967))
        for s in (-1, 1):
            lamp("线灯组 %d" % (i + 1), (0.185 + s * 2.553, y, 2.795), 76, 3.29, 2.77, (1.0, 0.936, 0.836))
    lamp("主席台面光", (-2.68, 17.964, 2.778), 35, 2.25, 1.22, (1.0, 0.905, 0.796), (-2.887, 19.648, 0.79))
    lamp("屏幕反光", (0.0, 20.67, 1.772), 19, 5.24, 1.901, (0.73, 0.91, 1.0), (0.0, 17.51, 1.323))


def build():
    """Requires an initialized lobby palette and font. No camera or parent."""
    old = lobby.COL
    room = bpy.data.collections.new("六层 · 601 会议室")
    bpy.context.scene.collection.children.link(room)
    room["参考"] = "  ".join(REFERENCES)
    room["范围"] = "依据多场讲座实拍重建，净尺寸、桌椅与窗扇数量为估算。"
    lobby.COL = room
    try:
        finishes()
        floor()
        sidewalls()
        glazing()
        stage()
        soffit()
        seating()
        lighting()
        renamed = set()
        for ob in room.objects:
            ob.name = "601 / " + ob.name.removeprefix("导医厅 / ")
            if ob.data not in renamed:
                ob.data.name = "601 / " + ob.data.name.removeprefix("导医厅 / ")
                renamed.add(ob.data)
    finally:
        lobby.COL = old
    return room

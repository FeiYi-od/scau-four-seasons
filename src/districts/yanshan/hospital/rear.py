# SPDX-License-Identifier: GPL-3.0-only
"""北门院区北侧及东西两侧室外场地，调用 build() 直接加入当前场景。
基准为广州市规划和自然资源局穗规划资源核实〔2024〕2638号总平面示意图。
https://ghzyj.gz.gov.cn/attachment/7/7665/7665678/9874203.pdf
总图实线给出停车区外廓与泊位数，内部白线、车棚、车辆、灯具据此推定。
地坪、路缘与分流岛由主程序负责。西北地库只模拟入口构件，未向下建地下车库。
"""

from math import atan2, cos, hypot, pi, sin

import bpy
from mathutils import Vector

_palette = {
    "灯片": "fff3d0",
    "车牌蓝": "226494",
    "止滑槽": "44494b",
    "排水": "383f42",
    "标线": "f8f4df",
    "黄色": "f3bc45",
    "浅石": "d3d2c9",
    "路缘": "b2b2a9",
    "步道": "bab9b2",
    "石缝": "939897",
    "车棚顶": "a9bcbf",
    "棚架": "6c777d",
    "金属": "a8aeb2",
    "白": "f1f1ed",
    "藏青": "1d3c50",
    "深灰": "434b50",
    "天蓝": "6598b0",
    "亮红": "af4546",
    "珍珠": "d9dedb",
    "轮胎": "212428",
    "胶条": "272d2f",
    "车窗": "293f4c",
    "尾灯": "b72b26",
    "浅绿": "427d6f",
}
_coats = ["白", "深灰", "珍珠", "天蓝", "白", "藏青", "亮红", "白"]


def _make_mat(key):
    name = "SITE_院区 / " + key
    m = bpy.data.materials.get(name)
    if m:
        return m
    m = bpy.data.materials.new(name)
    rgb = [int(_palette[key][i : i + 2], 16) / 255.0 for i in (0, 2, 4)]
    m.diffuse_color = tuple(v / 12.92 if v < 0.04045 else ((v + 0.055) / 1.055) ** 2.4 for v in rgb) + (1.0,)
    m.roughness = 0.17 if key == "车窗" else 0.36 if key in _coats else 0.74
    if key in ("金属", "棚架", "车窗", "车棚顶"):
        m.metallic = 0.43
    return m


class _Batch:
    def __init__(self, c, title):
        self.coll = c
        self.title = "SITE_" + title
        self.v = []
        self.f = []
        self.ids = []
        self.m = {}

    def put(self, vs, fs, k):
        n = len(self.v)
        self.v.extend(vs)
        self.f.extend(tuple(i + n for i in f) for f in fs)
        self.ids.extend([self.m.setdefault(k, len(self.m))] * len(fs))

    def box(self, x, y, z, a, b, h, k, t=0):
        co, si = cos(t) * 0.5, sin(t) * 0.5
        ring = [(x + co * u - si * v, y + si * u + co * v) for u, v in [(-a, -b), (a, -b), (a, b), (-a, b)]]
        self.put(
            [(u, v, z + dz) for dz in (-h * 0.5, h * 0.5) for u, v in ring],
            [(3, 2, 1, 0), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)],
            k,
        )

    def seg(self, a, b, w, z, h, k, pad=0):
        x, y = a
        u, v = b
        self.box((x + u) / 2, (y + v) / 2, z, hypot(u - x, v - y) + pad, w, h, k, atan2(v - y, u - x))

    def rod(self, a, b, r, k, n=8):
        a = Vector(a)
        b = Vector(b)
        d = (b - a).normalized()
        i = d.orthogonal().normalized()
        j = d.cross(i)
        ring = [r * (i * cos(2 * pi * m / n) + j * sin(2 * pi * m / n)) for m in range(n)]
        self.put(
            [tuple(p + v) for p in (a, b) for v in ring],
            [tuple(reversed(range(n))), tuple(range(n, n * 2))]
            + [(m, (m + 1) % n, (m + 1) % n + n, m + n) for m in range(n)],
            k,
        )

    def finish(self, bev=0):
        mesh = bpy.data.meshes.new(self.title)
        mesh.from_pydata(self.v, [], self.f)
        for k in self.m:
            mesh.materials.append(_make_mat(k))
        mesh.polygons.foreach_set("material_index", self.ids)
        mesh.update()
        ob = bpy.data.objects.new(self.title, mesh)
        self.coll.objects.link(ob)
        if bev:
            mod = ob.modifiers.new("小倒角", "BEVEL")
            mod.width = bev
            mod.segments = 1
            mod.limit_method = "ANGLE"
        return ob


# 控制线在总图车位线内留 6 ~ 13 cm。x 两端、南北向边线中心和泊数。
_LOTS = [
    (-70.646, -18.151, 25.840, 30.681, 22),
    (13.413, 27.312, 25.807, 30.697, 6),
    (53.094, 81.409, 25.898, 30.704, 12),
]


def _lots(coll):
    p = _Batch(coll, "停车位 / 北侧 40 泊、临停 4 泊、装卸 1 泊")
    B = p.box
    for x, X, y, Y, n in _LOTS:
        w = (X - x) / n
        for i in range(n + 1):
            cx = x + i * w
            B(cx, (y + Y) / 2, 0.002, 0.091, Y - y, 0.004, "标线")
            if i == n:
                continue
            B(cx + w * 0.5, y, 0.002, w - 0.091, 0.087, 0.004, "标线")
            B(cx + w * 0.5, Y, 0.002, w - 0.091, 0.087, 0.004, "标线")
            for side in (-1, 1):
                u = cx + w * (0.5 + side * 0.308)
                v = y + 0.67
                # 橡胶挡车块，反光条和两侧锚点
                B(u, v, 0.052, 0.51, 0.144, 0.104, "轮胎")
                B(u, v, 0.111, 0.47, 0.111, 0.028, "深灰")
                for a in (-0.112, 0.112):
                    B(u + a, v, 0.128, 0.088, 0.112, 0.009, "黄色")
                    B(u + a, v + 0.073, 0.063, 0.089, 0.011, 0.069, "黄色")
                for a in (-0.2, 0.2):
                    p.rod((u + a, v, 0.118), (u + a, v, 0.131), 0.015, "金属", 6)
    # 无入口侧边框由主场景铺装表达，此处仅绘分隔短线、L 型角和内部标记。
    for x, X, y, Y in [(-6.19, 4.145, 27.211, 29.37), (-6.18, 4.12, 22.641, 24.762)]:
        B((x + X) * 0.5, (y + Y) * 0.5, 0.002, 0.085, Y - y, 0.004, "黄色")
        for xx, d in [(x, 1), (X, -1)]:
            for yy, f in [(y, 1), (Y, -1)]:
                B(xx + d * 0.28, yy, 0.002, 0.56, 0.081, 0.004, "黄色")
                B(xx, yy + f * 0.22, 0.002, 0.08, 0.35, 0.004, "黄色")
    for x, d in [(-14.167, 1), (-11.417, -1)]:
        for y, f in [(18.51, 1), (30.752, -1)]:
            B(x + d * 0.43, y, 0.002, 0.86, 0.09, 0.004, "黄色")
            B(x, y + f * 0.45, 0.002, 0.086, 0.81, 0.004, "黄色")
    for i in range(4):
        p.seg((-14.12, 18.93 + 0.54 * i), (-11.48, 19.76 + 0.54 * i), 0.082, 0.002, 0.004, "黄色")
    p.finish()


def _lights(coll):
    p = _Batch(coll, "后院照明 / 灯杆、灯盘及排水槽")
    B = p.box
    # 北面路边灯位避开北门、东北口与整个机动车行驶范围。
    for x in (-70, -40, -25, 25, 50, 70):
        y = 37.85
        B(x, y, 0.071, 0.421, 0.421, 0.31, "路缘")
        B(x, y, 0.237, 0.271, 0.271, 0.033, "深灰")
        for dx in (-0.102, 0.102):
            for dy in (-0.102, 0.102):
                p.rod((x + dx, y + dy, 0.251), (x + dx, y + dy, 0.272), 0.014, "金属", 6)
        p.rod((x, y, 0.24), (x, y, 1.05), 0.093, "深灰", 12)
        p.rod((x, y, 0.96), (x, y, 4.76), 0.060, "棚架", 12)
        p.rod((x, y, 1.025), (x, y, 1.089), 0.097, "金属", 12)
        p.rod((x, y, 4.74), (x, y - 0.46, 4.95), 0.054, "棚架")
        p.rod((x, y - 0.46, 4.95), (x, y - 1.53, 4.95), 0.044, "棚架")
        p.rod((x, y, 4.32), (x, y - 0.83, 4.93), 0.029, "棚架")
        B(x, y - 1.54, 4.954, 0.325, 0.71, 0.094, "深灰")
        B(x, y - 1.56, 4.896, 0.265, 0.58, 0.037, "白")
        for dx in [-0.078, 0.078]:
            B(x + dx, y - 1.58, 4.867, 0.091, 0.45, 0.021, "灯片")
        for i in range(7):
            B(x, y - 1.44 + i * 0.042, 5.013, 0.259, 0.021, 0.03, "棚架")
        B(x, 36.61, 0.002, 1.11, 0.263, 0.004, "排水")
        for i in range(13):
            B(x - 0.515 + i * 0.086, 36.61, 0.006, 0.03, 0.245, 0.005, "棚架")
    p.finish()


def _ramp(coll):
    p = _Batch(coll, "西北车库口 / 钢梁、顶盖与警示带")
    B = p.box
    # r23192 / r25167 西侧敞开。北南墙外侧为 y=21.615、13.954。
    x0, x1 = -72.82, -44.07
    L = x1 - x0
    mid = (x0 + x1) / 2
    Y = 17.785
    for s in (-1, 1):
        y = Y + s * 3.648
        B(mid, y, 0.38, L, 0.288, 0.76, "步道")
        B(mid, y, 0.786, L, 0.326, 0.058, "浅石")
        B(mid, y, 1.0, L - 0.18, 0.044, 0.049, "棚架")
        B(mid, y, 1.222, L - 0.18, 0.061, 0.071, "金属")
        B(mid, y, 2.826, L, 0.188, 0.202, "棚架")
        for i in range(10):
            x = x0 + 0.132 + i * (L - 0.264) / 9
            B(x, y, 1.731, 0.13, 0.15, 1.86, "棚架")
            B(x, y, 0.829, 0.218, 0.206, 0.036, "金属")
            p.rod((x, y, 2.243), (x, y - 0.595 * s, 2.689), 0.034, "金属")
            if s == 1:
                B(x, Y, 2.715, 0.123, 7.406, 0.155, "棚架")
                B(x, Y, 2.61, 0.156, 1.991, 0.056, "浅石")
                B(x, Y, 2.576, 0.124, 1.902, 0.025, "灯片")
        for i in range(10):
            B(x0 + 0.16 + 0.261 * i, y - s * 0.152, 0.34, 0.251, 0.027, 0.361, "黄色" if i % 2 else "轮胎")
        for i in range(4):
            B(x0 + 0.981 + i * 0.44, Y + s * 1.82, 0.003, 0.19, 2.57, 0.006, "黄色")
    # 地面仅加接缝和入口引导，不重复创建车道与侧方铺装。
    for i in range(29):
        B(x0 + 3.64 + i * 0.8, Y, 0.003, 0.057, 6.945, 0.006, "止滑槽")
    for i in range(14):
        B(x0 + 1.1 + i * 1.937, Y, 0.007, 1.24, 0.098, 0.006, "黄色")
    for i in range(38):
        B(x0 + (i + 0.5) * L / 38, Y, 2.831, L / 38 - 0.015, 7.377, 0.07, "车棚顶")
    for i in range(5):
        B(mid, Y + (i - 2) * 1.59, 2.766, L, 0.098, 0.11, "金属")
    B(x1 - 0.129, Y, 0.424, 0.244, 7.24, 0.849, "路缘")
    B(x0 + 0.082, Y, 2.62, 0.136, 7.341, 0.343, "深灰")
    for s in (-1, 1):
        y = Y + 1.749 * s
        B(x0 + 0.01, y, 2.62, 0.051, 0.875, 0.282, "胶条")
        if s == 1:
            for a in (-1, 1):
                p.rod((x0 - 0.023, y - 0.123 * a, 2.712), (x0 - 0.023, y + 0.123 * a, 2.529), 0.032, "尾灯")
        else:
            for a in (-1, 1):
                p.rod((x0 - 0.023, y + 0.141 * a, 2.669), (x0 - 0.023, y, 2.543), 0.035, "浅绿")
    p.finish()


def _cycles(coll):
    p = _Batch(coll, "非机动车泊位 / 两处描线与单车图标")
    B = p.box
    for x, X, y, n in [(46.0, 71.0, 19.0, 25), (-68.0, -59.0, 7.2, 9)]:
        B((x + X) / 2, y, 0.002, X - x, 0.089, 0.004, "标线")
        for i in range(n + 1):
            xx = x + i * (X - x) / n
            for offset in (-1, 1):
                B(xx, y + offset * 1.255, 0.002, 0.055, 2.36, 0.004, "标线")
                B(xx, y + offset * 2.426, 0.002, 0.282, 0.064, 0.004, "标线")
    # 西南斜边按图退让，为非机动车留出经过中央的路径。
    for i in range(6):
        B(-59.694, -5.55 + i * 0.972, 0.002, 3.412, 0.054, 0.004, "标线")

    def icon(x, y):
        for dx in (-0.41, 0.41):
            for i in range(16):
                a, b = i * pi / 8, (i + 1) * pi / 8
                p.seg(
                    (x + dx + 0.218 * cos(a), y + 0.218 * sin(a)),
                    (x + dx + 0.218 * cos(b), y + 0.218 * sin(b)),
                    0.035,
                    0.002,
                    0.004,
                    "标线",
                )
        for u, v, r, s in [
            (-0.41, 0, 0, 0),
            (0, 0, 0.25, 0.276),
            (0.25, 0.276, -0.141, 0.276),
            (-0.141, 0.276, -0.41, 0),
            (-0.141, 0.276, 0, 0),
            (0.41, 0, 0.2, 0.43),
            (0.2, 0.43, 0.37, 0.43),
            (-0.251, 0.321, -0.058, 0.321),
        ]:
            p.seg((x + u, y + v), (x + r, y + s), 0.042, 0.002, 0.004, "标线")

    for x, y in [(51.55, 15.677), (64.49, 15.677), (-64.1, 1.13)]:
        icon(x, y)
    p.finish()
    # 轻型弧面棚，立柱与充电插座
    p = _Batch(coll, "自行车棚 / 拉杆与充电桩")
    B = p.box
    for left, right, y0, n in [(45.1, 72.8, 19.0, 8), (-68.1, -58.9, 7.2, 3)]:
        r = (right - left) / n
        for i in range(n + 1):
            x = left + i * r
            B(x, y0, 0.14, 0.252, 0.261, 0.28, "路缘")
            B(x, y0, 1.427, 0.112, 0.125, 2.34, "棚架")
            B(x, y0, 1.06, 0.19, 0.23, 0.37, "浅石")
            for side in [-1, 1]:
                p.rod((x, y0, 1.8), (x, y0 + side * 1.75, 2.53), 0.043, "棚架")
                B(x, y0 + side * 0.12, 1.05, 0.134, 0.036, 0.162, "胶条")
                B(x, y0 + side * 0.14, 1.17, 0.116, 0.01, 0.026, "浅绿")
                if i < n:
                    B(x + r * 0.5, y0 + side * 2.645, 2.354, r, 0.074, 0.125, "棚架")
            for j in range(8):
                a, b = (j - 4) * 0.66, (j - 3) * 0.66
                z = 2.72 - 0.044 * a * a
                zz = 2.72 - 0.044 * b * b
                p.rod((x, y0 + a, z - 0.061), (x, y0 + b, zz - 0.061), 0.041, "棚架")
                if i < n:
                    p.put(
                        [(x, y0 + a, z), (x + r, y0 + a, z), (x + r, y0 + b, zz), (x, y0 + b, zz)],
                        [(0, 1, 2, 3)],
                        "车棚顶",
                    )
    p.finish()
    p = _Batch(coll, "共享两轮车 / 电动自行车")
    B = p.box

    def scooter(x, y, z, d, k):
        for v in (-0.53, 0.53):
            vv = y + v * d
            p.rod((x - 0.061, vv, z + 0.239), (x + 0.061, vv, z + 0.239), 0.239, "轮胎", 14)
            p.rod((x - 0.07, vv, z + 0.239), (x + 0.07, vv, z + 0.239), 0.143, "金属", 12)
            p.rod((x - 0.08, vv, z + 0.239), (x + 0.08, vv, z + 0.239), 0.067, "深灰", 8)
        B(x, y - 0.13 * d, z + 0.241, 0.31, 0.63, 0.08, "胶条")
        B(x, y + 0.335 * d, z + 0.45, 0.389, 0.51, 0.302, k)
        B(x, y + 0.312 * d, z + 0.683, 0.37, 0.615, 0.155, "胶条")
        B(x, y + 0.589 * d, z + 0.529, 0.328, 0.045, 0.093, "尾灯")
        for side in (-1, 1):
            xx = x + side * 0.089
            p.rod((xx, y - 0.53 * d, z + 0.252), (xx, y - 0.33 * d, z + 0.928), 0.028, "金属")
            p.rod((xx, y + 0.53 * d, z + 0.235), (xx, y + 0.29 * d, z + 0.46), 0.036, "深灰")
            p.rod((xx, y - 0.33 * d, z + 0.88), (x + 0.29 * side, y - 0.26 * d, z + 0.953), 0.025, "胶条")
            p.rod((xx, y - 0.33 * d, z + 0.921), (x + 0.22 * side, y - 0.34 * d, z + 1.089), 0.012, "棚架")
            B(x + 0.22 * side, y - 0.34 * d, z + 1.103, 0.097, 0.033, 0.065, "胶条")
        p.rod((x, y - 0.407 * d, z + 0.65), (x, y - 0.325 * d, z + 0.925), 0.113, k)
        p.rod((x, y - 0.443 * d, z + 0.86), (x, y - 0.468 * d, z + 0.86), 0.071, "白")
        B(x, y - 0.124 * d, z + 0.432, 0.208, 0.325, 0.285, k)
        B(x, y + 0.607 * d, z + 0.419, 0.205, 0.037, 0.089, "浅绿")
        p.rod((x - 0.211, y + 0.32 * d, z + 0.695), (x - 0.211, y + 0.585 * d, z + 0.717), 0.018, "金属")
        p.rod((x + 0.211, y + 0.32 * d, z + 0.695), (x + 0.211, y + 0.585 * d, z + 0.717), 0.018, "金属")
        p.rod((x - 0.211, y + 0.585 * d, z + 0.717), (x + 0.211, y + 0.585 * d, z + 0.717), 0.018, "金属")
        p.rod((x + 0.12, y + 0.29 * d, z + 0.43), (x + 0.26, y + 0.36 * d, z + 0.009), 0.018, "胶条")

    for i in range(25):
        x = 46.5 + i
        if i not in [1, 4, 5, 8, 11, 13, 14, 15, 17, 18, 23, 24]:
            scooter(x, 17.65 + i % 3 * 0.071, 0.0, 1, _coats[i % 8])
        if i in [1, 2, 4, 7, 8, 10, 14, 17, 22, 23]:
            scooter(x, 20.4 - i % 3 * 0.061, 0.0, -1, _coats[(i + 3) % 8])
    for i in [0, 2, 3, 5, 6, 7, 8]:
        scooter(-67.53 + i, 5.65 + i % 3 * 0.066, 0.0, 1, _coats[(i + 1) % 8])
    for i in [0, 1, 4, 7]:
        scooter(-67.53 + i, 8.63, 0.0, -1, _coats[(i + 4) % 8])
    p.finish()


def _cars(coll):
    p = _Batch(coll, "北停车场 / 8 辆小汽车")

    def car(x, y, k, tall, face):
        def pt(u, v, z):
            return (x + face * u, y + face * v, z)

        def ring(z, half, front, tail, r):
            return [
                pt(u, v, z)
                for u, v in [
                    (half - r, front),
                    (half, front + r),
                    (half, tail - r),
                    (half - r, tail),
                    (-half + r, tail),
                    (-half, tail - r),
                    (-half, front + r),
                    (-half + r, front),
                ]
            ]

        def bridge(r, s, material):
            p.put(r + s, [(i, (i + 1) % 8, (i + 1) % 8 + 8, i + 8) for i in range(8)], material)

        lift = 0.116 if tall else 0.0
        roof = 1.45 + lift * 1.63
        a = ring(0.188, 0.816, -2.094, 2.075, 0.177)
        b = ring(0.341, 0.893, -2.174, 2.15, 0.18)
        c = ring(0.687 + lift, 0.91, -2.151, 2.12, 0.22)
        d = ring(0.843 + lift, 0.89, -1.975, 1.897, 0.15)
        e = ring(0.913 + lift, 0.858, -1.324, 1.75 if tall else 1.576, 0.113)
        f = ring(roof - 0.06, 0.712, -0.539, 1.45 if tall else 1.016, 0.124)
        roofline = ring(roof, 0.646, -0.458, 1.31 if tall else 0.942, 0.107)
        bridge(a, b, "轮胎")
        bridge(b, c, k)
        bridge(c, d, k)
        bridge(d, e, k)
        bridge(e, f, "车窗")
        bridge(f, roofline, k)
        p.put(roofline, [tuple(range(8))], k)
        p.put(a, [tuple(range(7, -1, -1))], "胶条")
        for j in [0, 1, 2, 3, 4, 5, 6, 7]:
            p.rod(e[j], f[j], 0.026, k)
        for side in (-1, 1):
            p.rod(pt(0.86 * side, 0.086, 0.913 + lift), pt(0.712 * side, 0.19, roof - 0.06), 0.049, "胶条")
            for v in (-1.37, 1.36):
                p.rod(pt(0.719 * side, v, 0.325), pt(0.927 * side, v, 0.325), 0.325, "轮胎", 16)
                p.rod(pt(0.927 * side, v, 0.325), pt(0.94 * side, v, 0.325), 0.202, "金属", 12)
                p.rod(pt(0.94 * side, v, 0.325), pt(0.95 * side, v, 0.325), 0.137, "深灰", 12)
                for r in range(6):
                    t = r * pi / 3
                    p.rod(
                        pt(0.957 * side, v, 0.325),
                        pt(0.957 * side, v + 0.162 * cos(t), 0.325 + 0.162 * sin(t)),
                        0.018,
                        "金属",
                        6,
                    )
                p.rod(pt(0.95 * side, v, 0.325), pt(0.977 * side, v, 0.325), 0.046, "金属", 10)
            p.box(*pt(0.914 * side, -0.324, 0.785 + lift), 0.032, 0.153, 0.036, "金属")
            p.box(*pt(0.914 * side, 0.934, 0.785 + lift), 0.032, 0.153, 0.036, "金属")
            p.box(*pt(0.94 * side, -0.912, 0.987 + lift), 0.24, 0.136, 0.096, k)
            p.box(*pt(0.462 * side, -2.145, 0.62 + lift), 0.425, 0.064, 0.104, "白")
            p.box(*pt(0.468 * side, 2.123, 0.634 + lift), 0.412, 0.064, 0.106, "尾灯")
            p.rod(pt(0.934 * side, -0.893, 0.968 + lift), pt(0.824 * side, -0.75, 0.93 + lift), 0.028, "胶条")
            p.box(*pt(0.46 * side, -2.187, 0.625 + lift), 0.4, 0.014, 0.021, "灯片")
            p.box(*pt(0.48 * side, 2.158, 0.642 + lift), 0.298, 0.017, 0.021, "亮红")
            if tall:
                p.rod(pt(0.582 * side, -0.28, roof + 0.024), pt(0.582 * side, 1.1, roof + 0.024), 0.03, "深灰")
        p.box(*pt(0, -2.169, 0.404 + lift), 0.978, 0.056, 0.124, "胶条")
        for v in (0.56, 0.63, 0.7):
            p.box(*pt(0, -2.166, v + lift), 0.533, 0.054, 0.048, "排水")
        p.box(*pt(0, -2.207, 0.426 + lift), 0.418, 0.016, 0.117, "车牌蓝")
        p.box(*pt(0, 2.153, 0.5 + lift), 0.419, 0.017, 0.114, "浅绿")

    for j, (group, index) in enumerate([(0, 1), (0, 5), (0, 6), (0, 14), (0, 18), (1, 1), (2, 2), (2, 7)]):
        x, X, y, Y, n = _LOTS[group]
        car(x + (index + 0.5) * (X - x) / n, (y + Y) / 2, _coats[j], j in [1, 2, 5], 1 if j % 3 == 2 else -1)
    p.finish()


def build():
    """Append the group once to the active scene, without changing project lighting or units."""
    c = bpy.data.collections.new("SITE_北侧及东西后场")
    bpy.context.scene.collection.children.link(c)
    _lights(c)
    _lots(c)
    _ramp(c)
    _cycles(c)
    _cars(c)
    return c

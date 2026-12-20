# SPDX-License-Identifier: MIT
"""深远 T90 动力版外卖电动车。量纲为米，车头 +X，车轮半径按 3.0-10 估算。

尺寸参考 https://detail.zol.com.cn/2113/2112436/param.shtml （第三方参数）。
轴距、鞍高、车灯位置与车身轮廓参照同仓库 MIT 许可的 addons/garage.py
中 commute 的侧视标定。覆盖件、接缝和外卖装备是示意建模，无厂商标志。
"""

from math import acos, cos, pi, sin, tau
from types import SimpleNamespace

from .delivery_details import projector, thermal_bag, tread

RADIUS = 0.2032
AXLE = 0.600


def _palette(v):
    return SimpleNamespace(
        blue=v.mat('宝石蓝烤漆', '113653', 0.31, 0.22),
        cream=v.mat('珠光白烤漆', 'F4F5EE', 0.14, 0.24),
        lemon=v.mat('防水黄织带', 'EDB925', roughness=0.51),
        ink=v.mat('黑色织带', '151B23', roughness=0.57),
        tyre=v.mat('哑黑外胎', '202227', roughness=0.75),
        saddle=v.mat('鞍座皮革', '27292F', roughness=0.52),
        trim=v.mat('滚边', '595F65', roughness=0.47),
        steel=v.mat('深灰合金', '434F58', 0.57, 0.30),
        silver=v.mat('车削铝', 'C7D1D5', 0.79, 0.22),
        mirror=v.mat('后视镜片', 'E0F9FF', 0.96, 0.08),
        red=v.mat('红色烤漆', 'B9192E', 0.22, 0.24),
        brake=v.mat('刹车灯', 'DC202B', 0.09, 0.21, emission=0.21),
        amber=v.mat('琥珀转向灯', 'FF9413', 0.08, 0.21, emission=0.24),
        white=v.mat('日行灯', 'FFF5D8', 0.06, 0.17, emission=0.58),
        dial=v.mat('仪表背光', '6AD7D5', roughness=0.19, emission=0.22),
        glass=v.mat('灯罩玻璃', 'BDDFE6', roughness=0.09, alpha=0.19),
    )


def _shell(v, name, rows, mat, power=0.59):
    """Interpolate horizontal superellipses given by height, rear, front, half-width."""
    n = 48
    sections = []
    for j in range(len(rows) - 1):
        a, b, c, d = [rows[max(0, min(k, len(rows) - 1))] for k in (j - 1, j, j + 1, j + 2)]
        for t in (0, 0.333, 0.667):
            # Interpolate horizontal dimensions; keep the vertical spacing monotonic.
            z = b[0] * (1 - t) + c[0] * t
            sections.append(
                [z]
                + [
                    b[i] * (1 - t)
                    + c[i] * t
                    + t
                    * (1 - t)
                    * (
                        (1 - t) * (0.5 * (c[i] - a[i]) - c[i] + b[i])
                        + t * (c[i] - b[i] - 0.5 * (d[i] - b[i]))
                    )
                    for i in (1, 2, 3)
                ]
            )
    sections.append(rows[-1])
    verts, faces = [], []
    for z, aft, fore, w in sections:
        for i in range(n):
            x, y = cos(i * tau / n), sin(i * tau / n)
            u, b = (x * (abs(x) + 1e-8) ** (power - 1), y * (abs(y) + 1e-8) ** (power - 1))
            verts.append(((aft + fore) / 2 + u * (fore - aft) / 2, b * w, z))
    for k in range(0, len(verts) - n, n):
        for i in range(n):
            j = (i + 1) % n
            faces.append((k + i, k + j, k + j + n, k + i + n))
    faces += [tuple(reversed(range(n))), tuple(range(len(verts) - n, len(verts)))]
    obj = v.mesh(name, verts, faces, mat, smooth=True)
    for p in obj.data.polygons[-2:]:
        p.use_smooth = False


def _sweep(v, name, x, section, mat, parent, span=None):
    n = 36 if span else 64
    start, end = span or (0, tau)
    verts, faces = [], []
    m = len(section)
    for i in range(n + int(bool(span))):
        t = start + (end - start) * i / n
        verts.extend((x + r * cos(t), y, RADIUS + r * sin(t)) for y, r in section)
    for i in range(n):
        a, b = m * i, m * (i + 1) % len(verts)
        for j in range(m):
            k = (j + 1) % m
            faces.append((a + j, b + j, b + k, a + k))
    if span:
        faces += [tuple(range(m)), tuple(reversed(range(n * m, n * m + m)))]
    obj = v.mesh(name, verts, faces, mat, parent, smooth=True)
    if span:
        for p in obj.data.polygons[-2:]:
            p.use_smooth = False


def _disc(v, x, mat, wheel):
    """Ventilated annulus: stitch each of 24 drilled sectors to both surfaces."""
    verts, faces = [], []
    count = 24
    for y in (-0.051, -0.047):
        for i in range(2 * count):
            a = pi * i / count
            for r in (0.055, 0.079, 0.09):
                verts.append((x + r * cos(a), y, RADIUS + r * sin(a)))
    layer = 6 * count
    for i in range(count):
        a, b = 6 * i, 6 * (i + 1) % layer
        ring = [a, a + 3, b, b + 1, b + 2, a + 5, a + 2, a + 1]
        hole = len(verts)
        t = (2 * i + 1) * pi / count
        for y in (-0.051, -0.047):
            for j in range(8):
                r = 0.079 - 0.0036 * cos((j - 1) * pi / 4)
                angle = t + 0.046 * sin((j - 1) * pi / 4)
                verts.append((x + r * cos(angle), y, RADIUS + r * sin(angle)))
        for j, p in enumerate(ring):
            k = (j + 1) % 8
            q = ring[k]
            faces += [
                (p, q, hole + k, hole + j),
                (q + layer, p + layer, hole + 8 + j, hole + 8 + k),
                (hole + j, hole + k, hole + 8 + k, hole + 8 + j),
            ]
            if j in (0, 1, 4, 5):
                faces.append((p, p + layer, q + layer, q))
    v.mesh('通风刹车盘', verts, faces, mat, parent=wheel)


def _wheel(v, c, x, steer=None):
    z = RADIUS
    pivot = v.group('外卖车前轮' if steer else '外卖车后轮', (x, 0, z), steer, 'wheel')
    tread(v, (x, 0, z), 0.0762, 0.126, c.tyre, pivot)
    _sweep(
        v,
        '轮圈',
        x,
        [(-0.029, 0.132), (0.029, 0.132), (0.03, 0.114), (0.023, 0.11), (-0.023, 0.11), (-0.03, 0.114)],
        c.steel,
        pivot,
    )
    # Each fender has a rolled edge, a thin crown and a hollow underside.
    profile = [
        (0.055, 0.219),
        (0.054, 0.229),
        (0.047, 0.236),
        (0.032, 0.242),
        (0.012, 0.244),
        (0.012, 0.238),
        (0.032, 0.236),
        (0.047, 0.23),
        (0.05, 0.219),
    ]
    # Cross the crown before turning back around the second rolled edge.
    left = [(-d, r) for d, r in profile]
    guard = left[:5] + profile[:5][::-1] + profile[5:][::-1] + left[5:]
    _sweep(
        v,
        '弧面泥瓦',
        x,
        guard,
        c.red if steer else c.ink,
        steer,
        (acos(0.24 / 0.244), 3.02) if steer else (-0.11, 2.91),
    )
    for s in (-1, 1):
        v.torus('轮缘亮线', (x, s * 0.03, z), 0.128, 0.003, c.silver, parent=pivot, n=48, m=6)
    if steer:
        for i in range(6):
            a = tau * i / 6
            for d in (-0.12, 0.17):
                v.rod(
                    '分叉轮辐',
                    (x + 0.028 * cos(a), 0, z + 0.028 * sin(a)),
                    (x + 0.12 * cos(a + d), 0, z + 0.12 * sin(a + d)),
                    0.009,
                    c.silver,
                    8,
                    pivot,
                )
    else:
        v.rod('轮毂电机', (x, -0.038, z), (x, 0.038, z), 0.116, c.steel, 40, pivot, 0.009)
        for s in (-1, 1):
            for j in range(12):
                a = j * tau / 12
                u, h = x + 0.103 * cos(a), z + 0.103 * sin(a)
                v.rod('电机端盖螺钉', (u, s * 0.036, h), (u, s * 0.041, h), 0.004, c.silver, 6, pivot)
            for j in range(16):
                a = j * tau / 16
                v.rod(
                    '电机散热肋',
                    (x + 0.046 * cos(a), s * 0.037, z + 0.046 * sin(a)),
                    (x + 0.085 * cos(a + 0.28), s * 0.037, z + 0.085 * sin(a + 0.28)),
                    0.003,
                    c.steel,
                    6,
                    pivot,
                )
        v.torus('电机端盖', (x, 0.039, z), 0.088, 0.005, c.silver, parent=pivot, m=6)
    v.rod('轴承', (x, -0.051, z), (x, 0.047, z), 0.036, c.steel, 24, pivot, 0.004)
    v.rod('制动盘座', (x, -0.053, z), (x, -0.044, z), 0.062, c.steel, 36, pivot)
    _disc(v, x, c.silver, pivot)
    for i in range(6):
        a = tau * i / 6
        dx, dz = x + 0.045 * cos(a), z + 0.045 * sin(a)
        v.rod('盘座螺栓', (dx, -0.057, dz), (dx, -0.052, dz), 0.005, c.silver, 6, pivot)
    v.box(
        '液压卡钳', (x - 0.079, -0.053, z + 0.029), (0.042, 0.035, 0.074), c.red, 0.009, (0, 0.36, 0), steer
    )
    v.tube(
        '制动钳支架',
        [(x - 0.079, -0.072, z + 0.043), (x - 0.048, -0.075, z + 0.012), (x, -0.074, z)],
        0.011,
        c.steel,
        steer,
    )
    for j in (-1, 1):
        a, b = x - 0.079 + j * 0.009, z + 0.029 + j * 0.021
        v.rod('钳体螺栓', (a, -0.07, b), (a, -0.081, b), 0.007, c.silver, 6, steer)
    v.rod('轮轴', (x, -0.1, z), (x, 0.1, z), 0.014, c.silver, parent=steer)
    for s in (-1, 1):
        v.rod('轴母', (x, s * 0.091, z), (x, s * 0.104, z), 0.019, c.steel, 6, steer)


def _suspension(v, c, steer):
    for s in (-1, 1):
        y = 0.075 * s
        v.rod('伸缩前叉', (0.6, y, RADIUS), (0.486, y, 0.553), 0.014, c.silver, parent=steer)
        v.rod('前叉套筒', (0.605, y, 0.187), (0.54, y, 0.386), 0.022, c.steel, 20, steer, 0.004)
        v.rod('防尘圈', (0.544, y, 0.376), (0.539, y, 0.39), 0.023, c.ink, 16, steer)
        for j in range(6):
            x, z = 0.539 - 0.0033 * j, 0.391 + 0.01 * j
            v.rod('前叉防尘波纹套', (x, y, z), (x - 0.002, y, z + 0.007), 0.019, c.ink, 16, steer, 0.002)
        v.rod('反光片', (0.563, y, 0.317), (0.563, s * 0.1, 0.317), 0.017, c.amber, 16, steer)
        v.rod('泥瓦耳片', (0.549, s * 0.043, 0.431), (0.546, y, 0.377), 0.011, c.steel, parent=steer)
        v.rod('后平叉', (-0.6, 0.081 * s, RADIUS), (-0.188, 0.093 * s, 0.258), 0.028, c.silver, 12)
        v.rod('减震芯', (-0.594, 0.098 * s, 0.209), (-0.409, 0.108 * s, 0.559), 0.014, c.silver)
        v.rod('下减震筒', (-0.594, 0.098 * s, 0.209), (-0.546, 0.101 * s, 0.3), 0.022, c.ink)
        points = []
        for i in range(113):
            t, a = i / 112, i * tau / 14
            points.append(
                (
                    -0.548 + 0.116 * t + 0.021 * cos(a),
                    s * (0.101 + 0.006 * t) + 0.0235 * sin(a),
                    0.296 + 0.22 * t - 0.011 * cos(a),
                )
            )
        v.tube('后减震簧', points, 0.0049, c.ink, n=8)
        for t in (0.24, 0.87):
            x, z = -0.594 + 0.185 * t, 0.209 + 0.35 * t
            v.rod('弹簧托盘', (x, 0.105 * s, z), (x + 0.007, 0.105 * s, z + 0.014), 0.029, c.silver)
    v.tube(
        '前制动油管',
        [
            (0.52, -0.059, 0.245),
            (0.5, -0.078, 0.309),
            (0.518, -0.1, 0.38),
            (0.504, -0.088, 0.427),
            (0.47, -0.08, 0.493),
        ],
        0.0045,
        c.ink,
        steer,
    )
    v.tube(
        '后制动油管',
        [(-0.68, -0.053, 0.244), (-0.624, -0.094, 0.266), (-0.537, -0.079, 0.264), (-0.3, -0.086, 0.285)],
        0.0045,
        c.ink,
    )
    v.box('前叉桥', (0.505, 0, 0.482), (0.056, 0.186, 0.042), c.steel, 0.009, parent=steer)
    v.box('后泥瓦座', (-0.609, 0, 0.46), (0.126, 0.074, 0.059), c.ink, 0.01)
    for s in (-1, 1):
        v.rod('后泥瓦吊耳', (-0.627, 0.029 * s, 0.479), (-0.6, 0.078 * s, 0.564), 0.012, c.steel, 12)
    v.box('挡泥皮', (-0.37, 0, 0.186), (0.012, 0.095, 0.09), c.ink, 0.005, (0, 0.11, 0))


def _welt(v, name, z, aft, fore, w, radius, mat, power=0.59):
    points = []
    for i in range(64):
        x, y = cos(i * tau / 64), sin(i * tau / 64)
        x, y = (a * (abs(a) + 1e-8) ** (power - 1) for a in (x, y))
        points.append(((aft + fore) / 2 + x * (fore - aft) / 2, y * w, z))
    v.tube(name, points, radius, mat, cyclic=True)


def _body(v, c):
    box = v.box
    # T90 front apron and seat bucket, matched to the project side profile.
    _shell(
        v,
        '踏板底护壳',
        [
            (0.17, -0.205, 0.307, 0.108),
            (0.19, -0.271, 0.339, 0.132),
            (0.228, -0.305, 0.343, 0.147),
            (0.261, -0.26, 0.345, 0.149),
            (0.27, -0.178, 0.34, 0.145),
        ],
        c.blue,
    )
    box('踏板', (0.11, 0, 0.273), (0.472, 0.294, 0.026), c.ink, 0.011)
    for i in range(9):
        box('防滑凸筋', (0.077, 0.029 * (i - 4), 0.287), (0.234, 0.011, 0.006), c.tyre, 0.002)
    _shell(
        v,
        '电池舱',
        [
            (0.199, -0.274, -0.048, 0.117),
            (0.264, -0.343, -0.024, 0.142),
            (0.311, -0.364, -0.036, 0.145),
            (0.391, -0.383, -0.054, 0.149),
            (0.451, -0.431, -0.065, 0.151),
            (0.486, -0.455, -0.071, 0.153),
        ],
        c.blue,
    )
    _shell(
        v,
        '电池舱饰条',
        [(0.476, -0.454, -0.07, 0.152), (0.489, -0.465, -0.074, 0.157), (0.506, -0.471, -0.078, 0.157)],
        c.red,
    )
    _shell(
        v,
        '座桶外壳',
        [
            (0.496, -0.471, -0.077, 0.156),
            (0.558, -0.477, -0.081, 0.156),
            (0.606, -0.44, -0.096, 0.148),
            (0.649, -0.383, -0.14, 0.12),
            (0.662, -0.35, -0.16, 0.104),
        ],
        c.cream,
    )
    _shell(
        v,
        '前围下壳',
        [
            (0.178, 0.176, 0.309, 0.108),
            (0.257, 0.224, 0.349, 0.146),
            (0.322, 0.309, 0.376, 0.15),
            (0.392, 0.362, 0.43, 0.15),
            (0.414, 0.375, 0.458, 0.15),
        ],
        c.blue,
    )
    _shell(
        v,
        '前围饰条',
        [(0.399, 0.358, 0.441, 0.149), (0.411, 0.367, 0.456, 0.153), (0.43, 0.375, 0.47, 0.152)],
        c.red,
    )
    _shell(
        v,
        '前围整流罩',
        [
            (0.423, 0.373, 0.465, 0.15),
            (0.48, 0.397, 0.52, 0.159),
            (0.551, 0.424, 0.59, 0.165),
            (0.598, 0.436, 0.605, 0.172),
            (0.67, 0.433, 0.597, 0.17),
            (0.742, 0.414, 0.564, 0.157),
            (0.803, 0.361, 0.519, 0.145),
            (0.883, 0.321, 0.463, 0.126),
            (0.926, 0.336, 0.397, 0.083),
        ],
        c.cream,
    )
    _shell(
        v,
        '膝部内衬',
        [
            (0.294, 0.27, 0.341, 0.117),
            (0.437, 0.353, 0.417, 0.129),
            (0.594, 0.406, 0.49, 0.137),
            (0.726, 0.393, 0.447, 0.129),
            (0.88, 0.313, 0.382, 0.101),
            (0.934, 0.33, 0.396, 0.076),
        ],
        c.ink,
    )
    _shell(
        v,
        '座垫滚边',
        [(0.63, -0.439, -0.118, 0.124), (0.646, -0.474, -0.09, 0.146), (0.666, -0.477, -0.086, 0.149)],
        c.trim,
    )
    _shell(
        v,
        '骑手鞍座',
        [
            (0.657, -0.476, -0.087, 0.148),
            (0.687, -0.485, -0.082, 0.151),
            (0.722, -0.48, -0.091, 0.147),
            (0.75, -0.456, -0.111, 0.13),
            (0.759, -0.416, -0.138, 0.099),
        ],
        c.saddle,
        0.68,
    )
    _welt(v, '鞍座缝线', 0.722, -0.48, -0.091, 0.147, 0.0013, c.trim, 0.68)
    _welt(v, '座桶分件缝', 0.56, -0.476, -0.081, 0.156, 0.0017, c.steel)
    _welt(v, '电池盖密封圈', 0.477, -0.455, -0.07, 0.153, 0.0024, c.ink)
    _welt(v, '前围压条', 0.484, 0.399, 0.524, 0.159, 0.0021, c.blue)
    _welt(v, '前围装配缝', 0.744, 0.412, 0.563, 0.157, 0.0014, c.trim)
    _welt(v, '下护壳亮边', 0.228, -0.305, 0.343, 0.147, 0.0021, c.silver)
    # The low beam is fixed to the apron; steering does not move the cowl.
    v.rod('灯桶', (0.386, 0, 0.816), (0.539, 0, 0.826), 0.098, c.cream, 48, bevel=0.012)
    projector(v, c, 0.592, 0, 0.826, 0.087)
    for s in (-1, 1):
        a, b = (0.589, s * 0.094, 0.56), (0.574, s * 0.145, 0.616)
        v.rod('眉灯座', a, b, 0.017, c.steel, 16, bevel=0.003)
        v.rod('眉灯', (0.602, s * 0.102, 0.562), (0.587, s * 0.151, 0.618), 0.009, c.white, 16, bevel=0.003)
        v.rod('转向灯', (0.587, s * 0.151, 0.618), (0.564, s * 0.156, 0.636), 0.009, c.amber)
        v.tube(
            '前围装饰嵌线',
            [
                (0.489, 0.161 * s, 0.486),
                (0.534, 0.163 * s, 0.546),
                (0.546, 0.171 * s, 0.6),
                (0.53, 0.169 * s, 0.668),
                (0.496, 0.157 * s, 0.737),
            ],
            0.0035,
            c.blue,
        )
        for dx, dz in ((-0.337, 0.35), (-0.138, 0.348), (-0.34, 0.537), (-0.18, 0.534)):
            y = 0.145 if dz < 0.4 else 0.157
            v.rod('盖板螺钉', (dx, s * (y - 0.012), dz), (dx, s * y, dz), 0.0048, c.steel, 8)
        box('束线盖', (0.004, s * 0.145, 0.262), (0.128, 0.013, 0.022), c.steel, 0.004)
        v.rod('脚蹬轴', (-0.266, s * 0.122, 0.294), (-0.266, s * 0.18, 0.294), 0.016, c.silver)
        box('折叠脚蹬', (-0.272, s * 0.176, 0.295), (0.122, 0.028, 0.033), c.steel, 0.009)
        for j in range(3):
            box(
                '散热槽',
                (-0.239 + 0.024 * j, s * 0.149, 0.4),
                (0.009, 0.006, 0.057),
                c.ink,
                0.002,
                (0, 0.41, 0),
            )
        for j in range(7):
            box('脚蹬防滑纹', (-0.32 + 0.016 * j, s * 0.176, 0.311), (0.008, 0.021, 0.004), c.tyre, 0.002)
    for i in range(7):
        box(
            '前围风道格栅',
            (0.606 - 0.0004 * (i - 2) ** 2, 0, 0.592 + 0.009 * i),
            (0.008, 0.106 - 0.0007 * (i - 5) ** 2, 0.005),
            c.steel,
            0.002,
        )
    box('前置物袋底', (0.35, 0, 0.578), (0.159, 0.222, 0.024), c.ink, 0.011)
    box('前置物袋', (0.277, 0, 0.651), (0.016, 0.222, 0.156), c.ink, 0.007)
    box('置物袋缝边', (0.277, 0, 0.726), (0.023, 0.228, 0.012), c.trim, 0.005)
    for s in (-1, 1):
        box('置物袋侧衬', (0.357, 0.105 * s, 0.652), (0.169, 0.015, 0.153), c.ink, 0.007)
    v.rod('侧撑支轴', (-0.145, 0.121, 0.211), (-0.145, 0.176, 0.211), 0.019, c.silver)
    v.rod('侧撑', (-0.145, 0.17, 0.211), (-0.251, 0.272, 0.012), 0.011, c.steel)
    box('撑脚', (-0.251, 0.272, 0.008), (0.073, 0.041, 0.016), c.ink, 0.006, (0, 0, -0.42))
    v.tube(
        '侧撑拉簧',
        [
            (
                -0.166 - 0.055 * j / 80 + 0.004 * cos(j * 1.26),
                0.16 + 0.056 * j / 80,
                0.197 - 0.11 * j / 80 + 0.005 * sin(j * 1.26),
            )
            for j in range(81)
        ],
        0.0014,
        c.silver,
        n=6,
    )
    box('尾灯基座', (-0.746, 0, 0.612), (0.128, 0.208, 0.059), c.ink, 0.022)
    box('尾灯', (-0.809, 0, 0.615), (0.023, 0.148, 0.035), c.brake, 0.011)
    for s in (-1, 1):
        box('后转向灯', (-0.804, 0.088 * s, 0.615), (0.019, 0.023, 0.032), c.amber, 0.008)
        v.tube(
            '尾架纵梁',
            [
                (-0.38, s * 0.102, 0.554),
                (-0.511, s * 0.102, 0.597),
                (-0.551, s * 0.102, 0.647),
                (-0.798, s * 0.102, 0.647),
            ],
            0.016,
            c.steel,
        )
        v.rod('尾架支杆', (-0.432, s * 0.08, 0.516), (-0.762, s * 0.082, 0.635), 0.013, c.steel)
        v.rod('尾架横撑', (-0.6, s * 0.102, 0.647), (-0.6, 0, 0.647), 0.016, c.steel)
    box('尾架底板', (-0.664, 0, 0.671), (0.352, 0.243, 0.026), c.ink, 0.012)
    for i in range(-2, 3):
        box('托架防滑胶条', (-0.669, 0.044 * i, 0.685), (0.311, 0.023, 0.009), c.trim, 0.004)


def _cockpit(v, c, steer):
    accessories = v.group('附加视镜与手机架', (0.357, 0, 1.032), steer, 'accessory')

    def box(name, pos, size, mat, bevel, angle=0, parent=steer):
        v.box(name, pos, size, mat, bevel, (0, angle, 0), parent)

    v.rod('车把立柱', (0.391, 0, 0.861), (0.36, 0, 1.025), 0.026, c.steel, 20, steer)
    v.rod('把横管', (0.361, -0.243, 1.033), (0.361, 0.243, 1.033), 0.016, c.steel, 16, steer)
    box('仪表座', (0.375, 0, 1.023), (0.105, 0.169, 0.066), c.ink, 0.029)
    box('仪表边框', (0.362, 0, 1.053), (0.096, 0.171, 0.014), c.steel, 0.006)
    box('仪表屏', (0.362, 0, 1.061), (0.086, 0.157, 0.006), c.blue, 0.003)
    for right in (-1, 1):
        for y in (-0.01, 0.01):
            box('数字车速', (0.37, right * 0.016 + y, 1.065), (0.027, 0.003, 0.001), c.dial, 0.0003)
        for x in (0.356, 0.384):
            box('数字车速', (x, right * 0.016, 1.065), (0.003, 0.019, 0.001), c.dial, 0.0003)
    for i in range(5):
        box('电量', (0.337, (i - 2) * 0.014, 1.065), (0.006, 0.011, 0.002), c.dial, 0.0006)
    for s in (-1, 1):
        y = 0.211 * s
        v.rod('握把', (0.36, y, 1.035), (0.327, s * 0.349, 1.035), 0.02, c.tyre, 20, steer, 0.004)
        v.rod(
            '平衡端子',
            (0.327, s * 0.344, 1.035),
            (0.327, s * 0.3625, 1.035),
            0.018,
            c.steel,
            16,
            steer,
            0.004,
        )
        for j in range(9):
            t = 0.16 + 0.086 * j
            x, y = 0.36 - 0.033 * t, s * (0.211 + 0.138 * t)
            v.rod('握把防滑圈', (x, y, 1.035), (x - 0.001, y + 0.003 * s, 1.035), 0.021, c.ink, 12, steer)
        box('开关座', (0.359, s * 0.201, 1.032), (0.054, 0.046, 0.061), c.ink, 0.013)
        box('开关', (0.333, s * 0.201, 1.036), (0.01, 0.021, 0.012), c.red, 0.004)
        box('刹车泵', (0.388, s * 0.178, 1.036), (0.061, 0.041, 0.043), c.steel, 0.007)
        v.rod('手柄销', (0.407, s * 0.185, 1.018), (0.407, s * 0.185, 1.061), 0.006, c.silver, 6, steer)
        v.tube(
            '开关线束',
            [
                (0.359, 0.19 * s, 1.015),
                (0.356, 0.168 * s, 0.999),
                (0.349, 0.102 * s, 0.986),
                (0.369, 0.033 * s, 0.944),
            ],
            0.005,
            c.ink,
            steer,
        )
        v.tube(
            '刹把',
            [
                (0.413, 0.184 * s, 1.029),
                (0.435, 0.209 * s, 1.021),
                (0.438, 0.232 * s, 1.018),
                (0.406, 0.347 * s, 1.015),
            ],
            0.008,
            c.silver,
            steer,
        )
        v.tube(
            '油管',
            [
                (0.4, 0.17 * s, 1.021),
                (0.427, 0.119 * s, 0.99),
                (0.441, 0.069 * s, 0.952),
                (0.423, 0.045 * s, 0.899),
            ],
            0.004,
            c.ink,
            steer,
        )
        v.tube(
            '镜杆',
            [
                (0.379, s * 0.191, 1.041),
                (0.402, s * 0.21, 1.106),
                (0.424, s * 0.279, 1.181),
                (0.419, s * 0.302, 1.203),
            ],
            0.007,
            c.steel,
            accessories,
        )
        for x, w, h, mat in ((0.423, 0.128, 0.083, c.ink), (0.406, 0.113, 0.071, c.mirror)):
            box(
                '后视镜',
                (x, s * 0.302, 1.212),
                (0.031 if x > 0.41 else 0.008, w, h),
                mat,
                0.015 if x > 0.41 else 0.004,
                -0.08,
                accessories,
            )
    v.rod('手机球头支臂', (0.364, 0.133, 1.032), (0.292, 0.133, 1.129), 0.011, c.steel, 12, accessories)
    box('手机托架', (0.29, 0.133, 1.129), (0.03, 0.094, 0.148), c.ink, 0.013, 0.43, accessories)
    box('手机外壳', (0.274, 0.133, 1.137), (0.013, 0.078, 0.157), c.steel, 0.006, 0.43, accessories)
    box('手机屏幕', (0.268, 0.133, 1.14), (0.004, 0.073, 0.15), c.blue, 0.002, 0.43, accessories)
    for s in (-1, 1):
        box(
            '托架卡爪',
            (0.278, 0.133 + 0.043 * s, 1.136),
            (0.032, 0.012, 0.046),
            c.ink,
            0.005,
            0.43,
            accessories,
        )


def _insulated_box(v, c):
    x = -0.768
    cargo = v.group('外卖箱与安装托盘', (x, 0, 0.69), kind='cargo')

    def box(*args, parent=cargo):
        return v.box(*args, parent=parent)

    def rod(*args):
        return v.rod(*args, parent=cargo)

    for s in (-1, 1):
        box('货箱安装座', (-0.685, 0.089 * s, 0.707), (0.261, 0.042, 0.049), c.steel, 0.009)
        box('托盘加强筋', (-0.78, 0.139 * s, 0.723), (0.455, 0.032, 0.026), c.steel, 0.009)
        rod('托盘横撑', (-0.765, 0, 0.712), (-0.765, 0.164 * s, 0.712), 0.014, c.steel)
    box('托盘', (x, 0, 0.747), (0.539, 0.482, 0.031), c.steel, 0.013)
    lid = v.group('保温箱盖', (-0.502, 0, 1.155), cargo)
    lid['旋转轴'] = '向上开启 · Blender 局部 Y +90° / glTF Z −90°'
    thermal_bag(v, c, cargo, lid, x)


def build(v):
    c = _palette(v)
    steer = v.group('外卖车转向柱', (0.464, 0, 0.576), kind='steer')
    _wheel(v, c, AXLE, steer)
    _wheel(v, c, -AXLE)
    _suspension(v, c, steer)
    _body(v, c)
    _cockpit(v, c, steer)
    _insulated_box(v, c)

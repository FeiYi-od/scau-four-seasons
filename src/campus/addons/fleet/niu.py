# SPDX-License-Identifier: MIT
"""NIU study models. Manufacturer dimensions in metres, details estimated.

https://global.niu.com/product/NQi-Sport (MY26)
https://global.niu.com/product/uqi-gt
"""

import itertools
from math import cos, pi, sin, tau
from types import SimpleNamespace

from .road_parts import road_tyre, rotor, rounded, skin, turned


def _materials(v, u):
    return SimpleNamespace(
        body=v.mat('酒红管架', '94292B', 0.44, 0.27) if u else v.mat('钛银灰金属漆', '81858A', 0.49, 0.28),
        edge=v.mat('亮黑饰板', '12161a', 0.32, 0.19),
        trim=v.mat('黑色注塑件', '252931', 0.08, 0.5),
        seat=v.mat('压纹鞍座', '222327', roughness=0.57),
        piping=v.mat('包边皮革', '353437', roughness=0.47),
        seam=v.mat('座垫缝线', '666162', roughness=0.7),
        tread=v.mat('半热熔外胎', '202125', roughness=0.71),
        rim=v.mat('铸铝轮圈', '42474f', 0.64, 0.26),
        bright=v.mat('高光车削面', 'c4ccce', 0.78, 0.22),
        steel=v.mat('喷砂铝', '788089', 0.61, 0.32),
        red=v.mat('刹车灯罩', 'AC101C', 0.21, 0.16, emission=0.15),
        amber=v.mat('转向灯珠', 'E78F29', 0.16, 0.16, emission=0.13),
        white=v.mat('环形日行灯', 'd2dfe8', 0.11, 0.12, emission=0.51),
        glass=v.mat('聚光透镜', '395567', 0.71, 0.09),
        clear=v.mat('透明灯罩', '7B99AA', 0.15, 0.075, alpha=0.085),
        mirror=v.mat('蓝镜片', 'd1f2ff', 0.96, 0.075),
        lcd=v.mat('彩屏', '78dfe5', 0.07, 0.21, emission=0.43),
    )


def _section(v, name, stations, mat, parent=None, vertical=False, shape=0.56):
    """Loft rounded body sections along X (or Z for the apron and dashboard)."""
    n = 48
    verts, faces = [], []
    for pos, low, high, width in rounded(stations):
        for j in range(n):
            a, b = cos(j * tau / n), sin(j * tau / n)
            u = width * a * max(abs(a), 1e-12) ** (shape - 1)
            w = (high + low) / 2 + (high - low) / 2 * b * max(abs(b), 1e-12) ** (shape - 1)
            verts.append((w, u, pos) if vertical else (pos, u, w))
    for i in range(0, len(verts) - n, n):
        for j in range(n):
            a, b = i + j, i + (j + 1) % n
            faces.append((a, b, b + n, a + n))
    faces.extend([tuple(range(n)), tuple(range(len(verts) - n, len(verts)))])
    obj = v.mesh(name, verts, faces, mat, parent, smooth=True)
    for p in obj.data.polygons[-2:]:
        p.use_smooth = False
    return obj


def _wheel(v, c, x, r, half, disc, steer=None):
    front = steer is not None
    center = (x, 0, r)
    wheel = v.group('前轮' if front else '后轮', center, steer, kind='wheel')
    road_tyre(v, x, r, half, 0.1778, c.tread, wheel, 40)
    turned(
        v,
        '铸铝轮辋',
        center,
        [
            (-0.036, 0.163),
            (0.036, 0.163),
            (0.04, 0.166),
            (0.042, 0.176),
            (0.042, 0.183),
            (0.039, 0.184),
            (0.036, 0.182),
            (0.036, 0.1778),
            (-0.036, 0.1778),
            (-0.036, 0.182),
            (-0.04, 0.184),
            (-0.042, 0.18),
            (-0.042, 0.168),
        ],
        c.rim,
        wheel,
        n=88,
    )
    for s in (-1, 1):
        v.torus('轮圈车削亮边', (x, s * 0.042, r), 0.177, 0.0016, c.bright, parent=wheel, n=72, m=6)

    def radial(a, d, y, offset=0):
        return (x + d * cos(a) - offset * sin(a), y, r + d * sin(a) + offset * cos(a))

    if front:
        for j in range(5):
            a = j * tau / 5
            for side in (-1, 1):
                sections = []
                for d, angle, depth, h in (
                    (0.031, 0, 0.021, 0.012),
                    (0.059, 0.058, 0.018, 0.01),
                    (0.094, 0.113 + side * 0.054, 0.014, 0.008),
                    (0.135, 0.141 + side * 0.165, 0.012, 0.008),
                    (0.159, 0.16 + side * 0.208, 0.015, 0.011),
                    (0.168, 0.162 + side * 0.211, 0.019, 0.015),
                ):
                    sections.append(
                        [
                            radial(a + angle, d, depth * t, side * h + h * b)
                            for t, b in (
                                (-0.92, -0.82),
                                (-1, 0),
                                (-0.84, 0.91),
                                (0, 1),
                                (0.84, 0.91),
                                (1, 0),
                                (0.92, -0.82),
                                (0, -1),
                            )
                        ]
                    )
                skin(v, '分叉轮辐', sections, c.rim, wheel)
        turned(
            v,
            '花鼓轴套',
            center,
            [
                (-0.047, 0.019),
                (-0.047, 0.039),
                (-0.043, 0.045),
                (-0.018, 0.047),
                (0.021, 0.047),
                (0.041, 0.039),
                (0.044, 0.019),
            ],
            c.rim,
            wheel,
            n=44,
        )
    else:
        turned(
            v,
            '轮毂电机',
            center,
            [
                (-0.044, 0.023),
                (-0.044, 0.124),
                (-0.04, 0.142),
                (-0.03, 0.148),
                (0.03, 0.148),
                (0.04, 0.142),
                (0.044, 0.124),
                (0.044, 0.023),
            ],
            c.rim,
            wheel,
        )
        for s in (-1, 1):
            v.rod('电机盖', (x, s * 0.043, r), (x, s * 0.048, r), 0.109, c.trim, 56, wheel, 0.002)
            v.torus('密封环', (x, s * 0.047, r), 0.102, 0.0019, c.rim, parent=wheel, m=6)
            for j in range(12):
                a = j * tau / 12
                v.rod(
                    '电机舱筋',
                    radial(a, 0.136, s * 0.019),
                    radial(a + 0.09, 0.168, s * 0.019),
                    0.012,
                    c.rim,
                    10,
                    wheel,
                )
                v.rod(
                    '端盖螺丝',
                    radial(a, 0.121, s * 0.043),
                    radial(a, 0.121, s * 0.047),
                    0.004,
                    c.bright,
                    6,
                    wheel,
                )
    y = -0.047 if front else -0.063
    v.rod('轴套', (x, y - 0.005, r), (x, 0.067, r), 0.038, c.steel, 32, wheel, 0.004)
    rotor(v, x, y, r, disc, c.bright, wheel)
    for j in range(6):
        a = j * tau / 6
        sections = [
            [radial(a + u, h, y + d, w * f) for d, f in ((-0.002, -1), (0.002, -1), (0.002, 1), (-0.002, 1))]
            for h, u, w in ((0.026, 0, 0.012), (0.048, 0.22, 0.009), (disc - 0.023, 0.45, 0.013))
        ]
        skin(v, '浮动盘爪', sections, c.steel, wheel)
        v.rod(
            '碟刹螺栓',
            radial(a + 0.45, disc - 0.025, y),
            radial(a + 0.45, disc - 0.025, y - 0.005),
            0.005,
            c.rim,
            6,
            wheel,
        )
    v.rod('轮轴', (x, -0.11, r), (x, 0.11, r), 0.016, c.steel, 16, steer)
    for s in (-1, 1):
        v.rod('防尘轴封', (x, s * 0.051, r), (x, s * 0.09, r), 0.024, c.rim, 20, steer, 0.002)
        v.rod('轴端盖', (x, s * 0.099, r), (x, s * 0.126, r), 0.019, c.rim, 24, steer, 0.003)
        v.rod('轴端螺帽', (x, s * 0.124, r), (x, s * 0.133, r), 0.012, c.steel, 6, steer, 0.001)
    # Opposed jaws leave the 4.6 mm rotor free to rotate.
    claw = [
        (-0.023, -0.019),
        (-0.007, -0.019),
        (-0.005, -0.015),
        (-0.005, 0.005),
        (0.005, 0.005),
        (0.005, -0.018),
        (0.012, -0.018),
        (0.012, 0.008),
        (0.007, 0.019),
        (-0.012, 0.021),
        (-0.022, 0.014),
    ]
    a = pi - 0.487
    skin(
        v,
        '液压卡钳',
        [[radial(a + i * 0.06, disc + d, y + t) for t, d in claw] for i in range(-5, 6)],
        c.rim,
        steer,
    )
    for i in (-1, 1):
        v.rod(
            '卡钳螺栓',
            radial(a + i * 0.182, disc - 0.003, y - 0.018),
            radial(a + i * 0.182, disc - 0.003, y - 0.026),
            0.0055,
            c.steel,
            6,
            steer,
        )
    v.rod('制动座', radial(a, disc, y - 0.018), (x, -0.086, r + 0.019), 0.009, c.rim, parent=steer)
    hose = [radial(a - 0.16, disc + 0.012, y - 0.014), (x - 0.09, -0.078, r + 0.124)]
    hose += (
        [(x - 0.076, -0.111, r + 0.239), (0.586, -0.116, 0.614)]
        if front
        else [(x + 0.072, -0.114, r + 0.13), (-0.303, -0.137, 0.398)]
    )
    v.tube('液压油管', rounded(hose), 0.004, c.trim, steer)


def _fender(v, c, x, r, steer=None):
    half = 0.067 if steer else 0.077
    sections = []
    for i in range(57):
        t = i / 56
        a = (-1.50 + 2.355 * t) if steer else (-1.38 + 2.64 * t)
        w = half * (1 - 0.11 * max(0, 0.27 - t) / 0.27 - 0.22 * max(0, t - 0.8) / 0.2)
        outer = []
        inner = []
        for j in range(-12, 13):
            y = j / 12
            b = a - 0.084 * max(0, (t - 0.83) / 0.17) * y * y
            h = r + 0.016 + 0.020 * (1 - y * y) ** 0.62
            outer.append((x + h * sin(b), y * w, r + h * cos(b)))
            inner.append((x + (h - 0.005) * sin(b), y * w * 0.982, r + (h - 0.005) * cos(b)))
        sections.append(outer + inner[::-1])
    skin(v, '一体压弯泥瓦', sections, c.body if steer else c.trim, steer)
    for edge in (0, 24):
        v.tube('泥瓦包边', [section[edge] for section in sections], 0.0021, c.edge, steer, 6)


def _suspension(v, c, u, rear, r, fx, steer):
    for s in (-1, 1):
        y = s * 0.105
        v.rod('后平叉', (rear, y, r), (-0.254, y, 0.303), 0.031, c.rim, 16)
        v.rod('平叉压盖', (rear + 0.022, y, r + 0.004), (-0.268, y, 0.305), 0.027, c.trim, 20)
        v.rod('后摇臂上梁', (rear + 0.039, y, r + 0.012), (-0.274, y, 0.355), 0.017, c.steel)
        v.rod(
            '后挡泥座',
            (rear - 0.078, s * 0.055, r + 0.26),
            (rear - 0.165, s * 0.103, r + 0.203),
            0.012,
            c.trim,
        )
        v.rod('后挡泥臂', (rear, s * 0.104, r), (rear - 0.165, s * 0.103, r + 0.203), 0.012, c.trim)
        a, b = (rear + 0.04, y, r + 0.013), (rear + 0.148, y, 0.632)
        v.rod('减震器', a, b, 0.019, c.steel)
        for px, _, pz in (a, b):
            v.rod('减震器销座', (px, y - 0.021, pz), (px, y + 0.021, pz), 0.029, c.trim, 24, bevel=0.004)
            v.rod('六角螺栓', (px, y + s * 0.019, pz), (px, y + s * 0.03, pz), 0.012, c.steel, 6)
        # Coil centreline lies in the plane of the inclined damper.
        points = []
        for i in range(201):
            t, phase = 0.18 + i * 0.70 / 200, i * tau / 20
            points.append(
                (
                    a[0] + (b[0] - a[0]) * t + 0.031 * cos(phase),
                    y + 0.032 * sin(phase),
                    a[2] + (b[2] - a[2]) * t - 0.009 * cos(phase),
                )
            )
        v.tube('螺旋弹簧', points, 0.0056, c.rim if u else c.steel, n=10)
        for t in (0.177, 0.88):

            def shaft(k, *, a=a, b=b, y=y):
                return (a[0] + (b[0] - a[0]) * k, y, a[2] + (b[2] - a[2]) * k)

            v.rod('弹簧座', shaft(t - 0.025), shaft(t + 0.025), 0.0385, c.rim, 24)
        y = 0.098 * s
        v.rod('前减震滑柱', (fx, y, 0.259), (0.578, y, 0.614), 0.019, c.bright, parent=steer)
        v.rod('前减震筒', (fx + 0.004, y, 0.246), (fx - 0.061, y, 0.449), 0.026, c.trim, parent=steer)
        v.rod('防尘圈', (fx - 0.056, y, 0.433), (fx - 0.063, y, 0.453), 0.029, c.edge, parent=steer)
        for j in range(3):
            v.torus(
                '前叉密封唇',
                (fx - 0.059 - j * 0.002, y, 0.441 + j * 0.006),
                0.029,
                0.0015,
                c.trim,
                (-0.31, 0, 1),
                steer,
                24,
                6,
            )
        v.rod(
            '侧反光片座',
            (fx - 0.032, 0.118 * s, 0.358),
            (fx - 0.032, 0.126 * s, 0.358),
            0.027,
            c.rim,
            32,
            steer,
        )
        v.rod(
            '反光片', (fx - 0.032, 0.122 * s, 0.358), (fx - 0.032, 0.13 * s, 0.358), 0.024, c.amber, 20, steer
        )
    _section(
        v,
        '下联板',
        [
            (0.563, 0.57, 0.611, 0.045),
            (0.573, 0.543, 0.624, 0.121),
            (0.604, 0.532, 0.629, 0.127),
            (0.615, 0.541, 0.616, 0.084),
        ],
        c.trim,
        steer,
        True,
    )
    _section(
        v,
        '前泥瓦固定座',
        [
            (0.536, 0.598, 0.678, 0.043),
            (0.554, 0.591, 0.662, 0.044),
            (0.575, 0.559, 0.622, 0.041),
            (0.584, 0.569, 0.615, 0.041),
        ],
        c.trim,
        steer,
        True,
    )
    v.rod('立管', (0.582, 0, 0.591), (0.582, 0, 1.005), 0.032, c.steel, parent=steer)


def _lamp(v, c, x, z, r, parent=None):
    lens = (x, 0, z)

    def spin(label, section, mat):
        turned(v, label, lens, section, mat, parent, axis='X', n=64)

    spin(
        '环形灯壳',
        [
            (-0.129, 0.006),
            (-0.117, r * 0.65),
            (-0.088, r * 0.89),
            (-0.055, r),
            (-0.015, r),
            (0, r - 0.005),
            (0.004, r - 0.011),
            (0.001, r - 0.016),
            (-0.024, r - 0.015),
            (-0.056, 0.005),
        ],
        c.edge,
    )
    v.torus('灯罩包边', (x, 0, z), r - 0.009, 0.0033, c.steel, 'X', parent, 72, 8)
    spin(
        '反射灯碗',
        [
            (-0.055, 0.006),
            (-0.055, r - 0.017),
            (-0.007, r - 0.014),
            (0.003, r - 0.018),
            (0.002, r - 0.026),
            (-0.02, r - 0.035),
            (-0.033, 0.014),
        ],
        c.rim,
    )
    spin(
        '环形导光带',
        [
            (-0.009, r - 0.018),
            (0.002, r - 0.015),
            (0.006, r - 0.018),
            (0.006, r - 0.024),
            (0.002, r - 0.026),
            (-0.008, r - 0.025),
        ],
        c.white,
    )
    spin(
        '投射镜筒',
        [
            (-0.047, 0.018),
            (-0.048, 0.054),
            (-0.007, 0.053),
            (0.003, 0.048),
            (0.005, 0.043),
            (0.002, 0.04),
            (-0.025, 0.034),
        ],
        c.trim,
    )
    spin(
        '镀膜投影镜',
        [
            (-0.014, 0.001),
            (-0.012, 0.041),
            (0.002, 0.042),
            (0.008, 0.038),
            (0.014, 0.024),
            (0.016, 0.008),
            (0.016, 0.001),
        ],
        c.glass,
    )
    for s in (-1, 1):
        for i in range(5):
            y = s * (0.054 + i * (r - 0.083) / 4)
            v.box('导光片', (x - 0.002, y, z), (0.013, 0.009, 0.008), c.white, 0.003, parent=parent)
    v.box('透镜隔板', (x + 0.017, 0, z), (0.004, 0.118, 0.005), c.steel, 0.001, parent=parent)
    spin(
        '前灯透明面罩',
        [
            (0.023, 0.0003),
            (0.021, r * 0.55),
            (0.014, r * 0.81),
            (0.006, r - 0.014),
            (0.002, r - 0.015),
            (0.012, r * 0.81),
            (0.019, r * 0.54),
            (0.021, 0.0003),
        ],
        c.clear,
    )


def _blinker(v, c, xyz, width, parent=None, rear=False):
    x, y, z = xyz
    s = -1 if rear else 1
    v.box('转向灯壳', (x, y, z), (0.036, width, 0.034), c.trim, 0.015, parent=parent)
    v.box('转向灯罩', (x + s * 0.018, y, z), (0.015, width - 0.009, 0.026), c.clear, 0.007, parent=parent)
    for j in range(7):
        v.box(
            '转向灯珠',
            (x + s * 0.018, y + (j - 3) * (width - 0.018) / 7, z),
            (0.007, 0.006, 0.012),
            c.amber,
            0.002,
            parent=parent,
            segments=2,
        )


def _handle(v, c, u, steer):
    z, width, top = (0.961, 0.37, 1.128) if u else (1.025, 0.387, 1.224)
    _section(
        v,
        '仪表壳',
        [
            (z - 0.069, 0.52, 0.617, 0.072),
            (z - 0.043, 0.487, 0.651, 0.108),
            (z + 0.018, 0.454, 0.654, 0.135),
            (z + 0.054, 0.45, 0.642, 0.127),
            (z + 0.072, 0.481, 0.612, 0.109),
        ],
        c.edge,
        steer,
        vertical=True,
    )
    tilt = (0, -0.36, 0)
    for d, size, mat in ((0, (0.113, 0.18, 0.024), c.rim), (0.009, (0.102, 0.163, 0.014), c.edge)):
        v.box('仪表屏', (0.493, 0, z + 0.069 + d), size, mat, 0.006, tilt, steer)
    for i in range(5):
        v.box(
            '电量格',
            (0.475, -0.06 + i * 0.01, z + 0.079),
            (0.02, 0.006, 0.003),
            c.lcd if i < 4 else c.rim,
            0.001,
            tilt,
            steer,
        )
    for y in (0.02, 0.04):
        for s in (-1, 1):
            v.box(
                '数字仪表',
                (0.494, y + s * 0.006, z + 0.086),
                (0.031, 0.003, 0.003),
                c.white,
                0.001,
                tilt,
                steer,
            )
            v.box(
                '数字仪表',
                (0.494 + s * 0.014, y, z + 0.086 + s * 0.0053),
                (0.003, 0.012, 0.003),
                c.white,
                0.001,
                tilt,
                steer,
            )
    for s in (-1, 1):
        v.tube(
            '车把',
            [
                (0.564, 0, z),
                (0.56, 0.162 * s, z + 0.018),
                (0.526, s * 0.214, z + 0.014),
                (0.48, s * (width - 0.02), z),
            ],
            0.016,
            c.steel,
            steer,
            12,
        )
        v.box(
            '开关座',
            (0.529, s * (width - 0.157), z + 0.012),
            (0.076, 0.066, 0.068),
            c.trim,
            0.019,
            parent=steer,
        )
        v.box(
            '按钮',
            (0.492, s * (width - 0.157), z + 0.021),
            (0.01, 0.035, 0.015),
            c.red if s < 0 else c.steel,
            0.004,
            parent=steer,
        )
        v.rod(
            '握套',
            (0.52, s * (width - 0.135), z + 0.012),
            (0.482, s * (width - 0.012), z),
            0.022,
            c.tread,
            20,
            steer,
            0.005,
        )
        v.rod('堵头', (0.482, s * (width - 0.018), z), (0.482, s * width, z), 0.023, c.rim, 20, steer, 0.004)
        for j in range(10):
            t = j * 0.095 + 0.065
            v.torus(
                '握把压纹',
                (0.52 - 0.038 * t, s * (width - 0.135 + 0.123 * t), z + 0.012 * (1 - t)),
                0.022,
                0.0012,
                c.trim,
                (-0.038, s * 0.123, -0.012),
                steer,
                16,
                5,
            )
        v.rod('刹把枢轴', (0.553, s * 0.218, z), (0.553, s * 0.218, z + 0.044), 0.008, c.bright, 6, steer)
        v.tube(
            '刹把',
            rounded(
                [
                    (0.543, s * 0.219, z + 0.017),
                    (0.593, s * 0.243, z + 0.017),
                    (0.598, s * 0.272, z + 0.015),
                    (0.567, s * (width - 0.04), z - 0.008),
                    (0.569, s * (width - 0.02), z - 0.01),
                ]
            ),
            0.007,
            c.steel,
            steer,
            12,
        )
        v.rod(
            '刹把球端',
            (0.569, s * (width - 0.024), z - 0.009),
            (0.569, s * (width - 0.017), z - 0.01),
            0.011,
            c.rim,
            16,
            steer,
            0.003,
        )
        v.tube(
            '镜杆',
            rounded(
                [
                    (0.555, s * 0.213, z + 0.015),
                    (0.594, s * 0.237, top - 0.062),
                    (0.603, s * 0.303, top - 0.048),
                ]
            ),
            0.0075,
            c.rim,
            steer,
            n=16,
        )
        v.rod(
            '镜杆防尘套',
            (0.555, s * 0.213, z + 0.016),
            (0.568, s * 0.221, z + 0.056),
            0.014,
            c.trim,
            20,
            steer,
            0.002,
        )
        mirror = (0.59, s * 0.309, top - 0.046)
        turned(
            v,
            '后视镜',
            mirror,
            [
                (-0.003, 0.038),
                (-0.004, 0.043),
                (0, 0.046),
                (0.011, 0.046),
                (0.024, 0.042),
                (0.032, 0.027),
                (0.036, 0.006),
                (0.036, 0.0004),
                (0.003, 0.0004),
            ],
            c.edge,
            steer,
            axis='X',
            n=48,
        )
        v.rod(
            '镜片',
            (0.589, s * 0.309, top - 0.046),
            (0.595, s * 0.309, top - 0.046),
            0.041,
            c.mirror,
            44,
            steer,
        )
        if u:
            v.tube(
                '制动线',
                rounded(
                    [
                        (0.561, s * 0.218, z + 0.017),
                        (0.64, s * 0.176, 0.97),
                        (0.687, s * 0.156, 0.876),
                        (0.662, s * 0.091, 0.812),
                        (0.593, s * 0.023, 0.816),
                    ]
                ),
                0.0041,
                c.tread,
                steer,
            )
        v.tube(
            '按键线束',
            rounded(
                [
                    (0.532, s * 0.21, z),
                    (0.504, s * 0.204, z - 0.044),
                    (0.533, s * 0.157, z - 0.072),
                    (0.578, s * 0.104, z - 0.081),
                    (0.575, 0.015 * s, z - 0.071),
                ]
            ),
            0.004,
            c.trim,
            steer,
        )


def _seat(v, c, back, front, h, step):
    # Continuous convex upper panels meet a firmer double-welt side skirt.
    stations = [
        (0, -0.043, -0.034, 0.034),
        (0.012, -0.068, -0.016, 0.083),
        (0.042, -0.081, -0.004, 0.122),
        (0.152, -0.096, 0, 0.152),
        (0.295, -0.102, 0.004, 0.158),
        (0.41, -0.105, 0.001, 0.153),
        (0.543, -0.105, -0.003, 0.149),
        (0.688, -0.107, 0.001, 0.14),
        (0.817, -0.112, 0.003, 0.12),
        (0.936, -0.112, 0.01, 0.094),
        (0.979, -0.091, 0.003, 0.076),
        (0.994, -0.073, -0.009, 0.048),
        (1, -0.052, -0.029, 0.029),
    ]
    profile = [
        (0, 1),
        (0.32, 0.986),
        (0.6, 0.951),
        (0.756, 0.902),
        (0.842, 0.844),
        (0.926, 0.738),
        (0.984, 0.612),
        (1, 0.447),
        (0.99, 0.304),
        (0.958, 0.155),
        (0.901, 0.066),
        (0.746, 0.017),
        (0.399, 0.003),
        (0, 0),
    ]
    loop = profile + [(-u, d) for u, d in profile[-2:0:-1]]
    rows = []
    for t, lo, hi, w in rounded(stations):
        u = min(1, max(0, (0.62 - t) / 0.252))
        z = h + step * u * u * (3 - 2 * u)
        rows.append([(back + t * (front - back), y * w, z + lo + (hi - lo) * d) for y, d in loop])
    seat = skin(v, '双层皮革鞍座', rows, c.seat)
    seat.data.materials.append(c.piping)
    for face in seat.data.polygons[:-2]:
        if 5 <= face.index % len(loop) < len(loop) - 5:
            face.material_index = 1
    for s in (-1, 1):
        v.tube('鞍座滚边', [row[5 * s] for row in rows], 0.0024, c.piping, n=8)
        v.tube('鞍座底缘', [row[9 * s] for row in rows], 0.0022, c.trim, n=6)
        for a, b in itertools.pairwise(rows):
            x, y, z = a[4 * s]
            dx, dy, dz = (q - p for p, q in zip(a[4 * s], b[4 * s]))
            if dx < 0.002:
                continue
            n = max(1, round(dx / 0.008))

            def needle(t, *, dx=dx, dy=dy, dz=dz, s=s, x=x, y=y, z=z):
                return x + dx * t, y + dy * t + s * 0.0004, z + dz * t + 0.0004

            for i in range(n):
                v.rod('皮革压线', needle((i + 0.08) / n), needle((i + 0.83) / n), 0.00068, c.seam, 5)
    return rows


def _tail(v, c, rear, end):
    v.box('牌照背板', (end + 0.015, 0, 0.348), (0.03, 0.217, 0.122), c.trim, 0.011)
    v.box('反射片', (end + 0.001, 0, 0.385), (0.002, 0.126, 0.023), c.red, 0.0007)
    for s in (-1, 1):
        v.tube(
            '尾架',
            [
                (rear + 0.015, s * 0.109, 0.264),
                (rear - 0.136, s * 0.118, 0.286),
                (end + 0.028, s * 0.096, 0.372),
            ],
            0.012,
            c.rim,
        )
        v.rod('尾灯柄', (end + 0.02, s * 0.066, 0.397), (end + 0.035, s * 0.17, 0.433), 0.009, c.trim)
        _blinker(v, c, (end + 0.034, s * 0.169, 0.433), 0.076, rear=True)
        v.rod('尾牌螺钉', (end + 0.003, s * 0.067, 0.347), (end + 0.009, s * 0.067, 0.347), 0.006, c.rim, 6)


def _base(v, u):
    c = _materials(v, u)
    end, base, r = (0.955, 1.30, 0.2578) if u else (0.95, 1.335, 0.2658)
    fx = end - 0.2588
    rear = fx - base
    steer = v.group('前叉转向', (0.582, 0, 0.614), kind='steer')
    _wheel(v, c, fx, 0.2588, 0.045, 0.11 if u else 0.12, steer)
    _wheel(v, c, rear, r, 0.05 if u else 0.055, 0.10)
    _fender(v, c, fx, 0.2588, steer)
    _fender(v, c, rear, r)
    _suspension(v, c, u, rear, r, fx, steer)
    _handle(v, c, u, steer)
    _tail(v, c, rear, -end)
    return c, steer


def _floor(v, c, u):
    low = 0.18 if u else 0.184
    _section(
        v,
        '踏板电池舱',
        [
            (low, -0.294, 0.294, 0.14),
            (low + 0.014, -0.32, 0.318, 0.167),
            (0.236, -0.328, 0.354, 0.185),
            (0.268, -0.31, 0.376, 0.189),
            (0.283, -0.279, 0.342, 0.178),
        ],
        c.trim,
        vertical=True,
    )
    v.box('脚垫', (0.082, 0, 0.286), (0.432, 0.326, 0.017), c.tread, 0.008)
    for s in (-1, 1):
        for j in range(5):
            v.box('脚垫细筋', (0.074, s * (0.068 + 0.017 * j), 0.295), (0.342, 0.007, 0.004), c.rim, 0.0015)
        for j in range(13):
            v.box(
                '踏板防滑块',
                (-0.043 + 0.022 * j, s * 0.037, 0.295),
                (0.009, 0.052, 0.0025),
                c.trim,
                0.001,
                rot=(0, 0, 0.32 * s),
                segments=1,
            )
        v.box('折叠脚蹬', (-0.302, s * 0.177, 0.383), (0.142, 0.042, 0.038), c.rim, 0.015, rot=(0, 0.15, 0))
        v.rod('脚踏枢轴', (-0.346, s * 0.19, 0.389), (-0.346, s * 0.202, 0.389), 0.009, c.steel, 6)
        for j in range(8):
            v.box(
                '脚踏防滑筋',
                (-0.319 + 0.01 * j, s * 0.198, 0.384 - 0.0015 * j),
                (0.005, 0.004, 0.02),
                c.trim,
                0.001,
                (0, 0.15, 0),
                segments=1,
            )
    v.rod('侧撑', (-0.227, 0.143, 0.203), (-0.315, 0.247, 0.011), 0.012, c.rim)
    v.box('侧撑底脚', (-0.316, 0.247, 0.007), (0.065, 0.042, 0.014), c.trim, 0.005)


def build_n(v):
    """NQi Sport MY26, 1900 × 774 × 1224, 1335 mm wheelbase."""
    c, _ = _base(v, False)
    _floor(v, c, False)
    _section(
        v,
        '座桶下护板',
        [
            (-0.784, 0.608, 0.693, 0.1),
            (-0.674, 0.572, 0.68, 0.148),
            (-0.525, 0.54, 0.652, 0.167),
            (-0.452, 0.495, 0.634, 0.175),
            (-0.383, 0.38, 0.64, 0.17),
            (-0.349, 0.287, 0.649, 0.172),
            (-0.291, 0.237, 0.65, 0.17),
            (-0.14, 0.241, 0.638, 0.159),
            (-0.109, 0.257, 0.639, 0.148),
            (-0.06, 0.366, 0.662, 0.118),
            (-0.05, 0.635, 0.676, 0.057),
        ],
        c.trim,
        shape=0.68,
    )
    _section(
        v,
        '座桶上壳',
        [
            (-0.843, 0.679, 0.724, 0.076),
            (-0.81, 0.645, 0.747, 0.127),
            (-0.748, 0.61, 0.761, 0.166),
            (-0.628, 0.591, 0.757, 0.186),
            (-0.513, 0.575, 0.756, 0.191),
            (-0.419, 0.52, 0.751, 0.192),
            (-0.358, 0.457, 0.741, 0.187),
            (-0.301, 0.399, 0.727, 0.181),
            (-0.212, 0.372, 0.718, 0.172),
            (-0.142, 0.405, 0.71, 0.151),
            (-0.10, 0.493, 0.707, 0.131),
            (-0.067, 0.584, 0.692, 0.104),
            (-0.053, 0.631, 0.659, 0.055),
        ],
        c.body,
        shape=0.65,
    )
    _section(
        v,
        '座垫基座',
        [
            (-0.73, 0.716, 0.778, 0.095),
            (-0.656, 0.704, 0.785, 0.152),
            (-0.452, 0.72, 0.774, 0.151),
            (-0.296, 0.682, 0.723, 0.145),
            (-0.16, 0.679, 0.736, 0.101),
            (-0.119, 0.688, 0.734, 0.077),
        ],
        c.trim,
    )
    _seat(v, c, -0.729, -0.109, 0.81, 0.044)
    _section(
        v,
        '尾灯框',
        [(-0.857, 0.682, 0.742, 0.117), (-0.832, 0.655, 0.748, 0.153), (-0.787, 0.646, 0.752, 0.156)],
        c.edge,
    )
    v.box('贯穿式尾灯', (-0.858, 0, 0.715), (0.021, 0.229, 0.039), c.red, 0.01)
    for j in range(-11, 12):
        v.box('尾灯折射肋', (-0.868, j * 0.009, 0.714), (0.004, 0.003, 0.026), c.clear, 0.001, segments=1)
    # One continuous pair of mating surfaces avoids having the lamp surround
    # poke through the leg shield at the turn into the footwell.
    stations = [
        (0.232, 0.234, 0.362, 0.144),
        (0.278, 0.213, 0.386, 0.173),
        (0.322, 0.24, 0.395, 0.183),
        (0.438, 0.297, 0.421, 0.196),
        (0.533, 0.353, 0.453, 0.205),
        (0.579, 0.37, 0.472, 0.211),
        (0.616, 0.381, 0.538, 0.214),
        (0.632, 0.388, 0.697, 0.217),
        (0.663, 0.397, 0.755, 0.222),
        (0.741, 0.413, 0.782, 0.229),
        (0.822, 0.428, 0.785, 0.223),
        (0.862, 0.436, 0.778, 0.217),
        (0.902, 0.45, 0.759, 0.201),
        (0.928, 0.479, 0.712, 0.169),
        (0.942, 0.51, 0.634, 0.134),
        (0.944, 0.534, 0.604, 0.089),
    ]
    shield = _section(v, '双色前灯整流罩', stations, c.trim, vertical=True, shape=0.65)
    shield.data.materials.append(c.body)
    for face in shield.data.polygons[:-2]:
        if face.index % 48 < 24:
            face.material_index = 1
    for s in (-1, 1):
        v.tube(
            '前壳装配缝', [((a + b) / 2, s * w, z) for z, a, b, w in rounded(stations)], 0.0021, c.rim, n=6
        )
    v.rod('电源座', (0.394, -0.103, 0.772), (0.477, -0.103, 0.772), 0.034, c.edge, 32, bevel=0.006)
    v.rod('钥匙环', (0.389, -0.103, 0.772), (0.397, -0.103, 0.772), 0.023, c.steel, 32, bevel=0.002)
    v.box('钥匙槽', (0.388, -0.103, 0.772), (0.005, 0.006, 0.024), c.trim, 0.002)
    _lamp(v, c, 0.794, 0.784, 0.12)
    for s in (-1, 1):
        v.tube(
            '后扶手',
            rounded(
                [
                    (-0.528, 0.137 * s, 0.713),
                    (-0.61, 0.186 * s, 0.762),
                    (-0.718, 0.18 * s, 0.788),
                    (-0.794, 0.159 * s, 0.796),
                    (-0.819, 0.1 * s, 0.797),
                    (-0.823, 0, 0.797),
                ]
            ),
            0.014,
            c.rim,
            n=16,
        )
        v.tube(
            '车身饰条',
            rounded(
                [
                    (-0.813, 0.103 * s, 0.654),
                    (-0.748, 0.154 * s, 0.63),
                    (-0.624, 0.167 * s, 0.612),
                    (-0.497, 0.18 * s, 0.578),
                    (-0.43, 0.178 * s, 0.526),
                    (-0.362, 0.155 * s, 0.416),
                    (-0.28, 0.159 * s, 0.37),
                ]
            ),
            0.005,
            c.rim,
            n=10,
        )
        v.box(
            '前转向灯底座',
            (0.727, s * 0.187, 0.777),
            (0.043, 0.05, 0.141),
            c.edge,
            0.02,
            rot=(0, 0.043, s * 0.6),
        )
        v.box(
            '前转向灯',
            (0.744, s * 0.2, 0.777),
            (0.016, 0.029, 0.115),
            c.clear,
            0.007,
            rot=(0, 0.043, s * 0.6),
        )
        for j in range(-4, 5):
            v.box(
                '转向灯珠',
                (0.744 + j * 0.0005, s * 0.199, 0.777 + j * 0.011),
                (0.009, 0.017, 0.008),
                c.amber,
                0.002,
                (0, 0.043, s * 0.6),
                segments=2,
            )
        v.rod('扶手下饰盖', (-0.618, s * 0.17, 0.674), (-0.618, s * 0.197, 0.674), 0.027, c.rim)
    v.box('仪表下方挂钩座', (0.419, 0, 0.718), (0.039, 0.081, 0.105), c.edge, 0.013)
    v.tube(
        '挂钩', [(0.416, 0, 0.715), (0.382, 0, 0.692), (0.366, 0, 0.704), (0.366, 0, 0.723)], 0.009, c.steel
    )


def build_u(v):
    """UQi GT, 1910 × 740 × 1128, 1300 mm wheelbase."""
    c, steer = _base(v, True)
    _floor(v, c, True)
    _section(
        v,
        '可提取电池仓',
        [
            (0.225, -0.285, -0.051, 0.11),
            (0.268, -0.31, -0.028, 0.13),
            (0.413, -0.307, -0.035, 0.133),
            (0.635, -0.345, -0.049, 0.13),
            (0.687, -0.335, -0.052, 0.125),
            (0.706, -0.321, -0.07, 0.11),
        ],
        c.trim,
        vertical=True,
    )
    _section(
        v,
        '电池箱盖',
        [
            (0.683, -0.313, -0.061, 0.121),
            (0.697, -0.342, -0.028, 0.14),
            (0.718, -0.347, -0.023, 0.141),
            (0.735, -0.319, -0.052, 0.128),
        ],
        c.rim,
        vertical=True,
    )
    _seat(v, c, -0.358, 0.022, 0.84, 0.002)
    _seat(v, c, -0.698, -0.375, 0.849, 0)
    v.box('后座底板', (-0.516, 0, 0.724), (0.428, 0.233, 0.066), c.trim, 0.027)
    _section(
        v,
        '后灯罩',
        [
            (-0.8, 0.698, 0.749, 0.074),
            (-0.79, 0.682, 0.763, 0.098),
            (-0.751, 0.67, 0.769, 0.103),
            (-0.687, 0.691, 0.751, 0.094),
        ],
        c.edge,
    )
    v.box('尾灯', (-0.799, 0, 0.722), (0.017, 0.166, 0.049), c.red, 0.008)
    for s in (-1, 1):
        y = s * 0.151
        # Short runs next to the bends keep the bend radius above the 21 mm tube radius.
        v.tube(
            '外露主梁',
            rounded(
                [
                    (-0.741, s * 0.088, 0.702),
                    (-0.605, s * 0.129, 0.68),
                    (-0.344, y, 0.702),
                    (-0.094, y, 0.709),
                    (-0.041, y, 0.697),
                    (-0.016, y, 0.661),
                    (-0.014, y, 0.578),
                    (-0.011, y, 0.324),
                    (0.003, s * 0.179, 0.274),
                    (0.031, s * 0.185, 0.255),
                    (0.104, s * 0.185, 0.255),
                    (0.283, s * 0.185, 0.254),
                    (0.332, s * 0.168, 0.302),
                    (0.38, s * 0.119, 0.42),
                    (0.447, s * 0.079, 0.638),
                    (0.501, s * 0.052, 0.721),
                    (0.568, s * 0.031, 0.747),
                ],
                3,
            ),
            0.021,
            c.body,
            n=24,
        )
        v.tube(
            '后车架',
            rounded(
                [
                    (-0.384, y, 0.697),
                    (-0.37, y, 0.631),
                    (-0.333, y, 0.393),
                    (-0.308, s * 0.17, 0.307),
                    (-0.269, s * 0.185, 0.255),
                    (0.041, s * 0.185, 0.255),
                ]
            ),
            0.022,
            c.body,
            n=24,
        )
        v.rod('减震上支座', (-0.456, s * 0.105, 0.61), (-0.46, s * 0.137, 0.695), 0.024, c.rim)
        v.tube(
            '后环形扶手',
            rounded(
                [
                    (-0.554, y, 0.683),
                    (-0.67, s * 0.162, 0.757),
                    (-0.762, s * 0.145, 0.786),
                    (-0.802, s * 0.106, 0.787),
                    (-0.807, 0, 0.787),
                ]
            ),
            0.015,
            c.rim,
            n=16,
        )
        v.box('座舱侧盖', (-0.181, s * 0.125, 0.494), (0.222, 0.032, 0.276), c.trim, 0.015)
        for j in range(7):
            v.box('侧板散热槽', (-0.184, s * 0.141, 0.512 + j * 0.012), (0.146, 0.004, 0.006), c.edge, 0.0015)
        for x in (-0.265, -0.096):
            for z in (0.389, 0.608):
                v.rod('埋头螺钉', (x, s * 0.14, z), (x, s * 0.143, z), 0.005, c.steel, 8)
        v.box('电池门搭扣', (-0.18, s * 0.144, 0.645), (0.046, 0.022, 0.054), c.rim, 0.006)
        v.rod('锁芯', (-0.18, s * 0.152, 0.65), (-0.18, s * 0.159, 0.65), 0.013, c.steel, 18)
        v.box('锁孔', (-0.18, s * 0.16, 0.65), (0.003, 0.003, 0.016), c.trim, 0.001)
        v.rod('前转向灯座', (0.582, 0, 0.834), (0.601, s * 0.173, 0.838), 0.011, c.trim, parent=steer)
        _blinker(v, c, (0.602, s * 0.173, 0.838), 0.081, steer)
    v.rod('头管', (0.582, 0, 0.637), (0.582, 0, 0.797), 0.052, c.body, 24)
    _lamp(v, c, 0.722, 0.916, 0.106, steer)

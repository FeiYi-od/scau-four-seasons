# SPDX-License-Identifier: MIT
"""Open electric utility tricycle. Dimensions informed by the Jinpeng HK160.
https://www.jinpeng-global.com/Electric-Cargo-Tricycle-HK160-pd501919758.html
Original trim, mirrors, wooden lining and controls. All dimensions in metres.
"""

from math import cos, sin, tau
from types import SimpleNamespace

from .utility_parts import bolt, loft, plate, projector, vented_disc


def _finish(v):
    return SimpleNamespace(
        teal=v.mat('深湖青烤漆', '185d60', 0.29, 0.347),
        shade=v.mat('防锈底漆', '233f40', 0.39, 0.418),
        scuff=v.mat('露底锌层', '787d77', 0.58, 0.55),
        steel=v.mat('冷镀锌板', '82888a', 0.69, 0.385),
        chrome=v.mat('镜面铬', 'd7e0df', 0.86, 0.192),
        frame=v.mat('磷化底架', '33383a', 0.49, 0.44),
        tyre=v.mat('轻载外胎', '252629', roughness=0.7),
        rubber=v.mat('防滑橡胶', '181a1c', roughness=0.65),
        leather=v.mat('炭灰皮革坐垫', '393837', roughness=0.52),
        seam=v.mat('尼龙滚边', '635c54', roughness=0.6),
        rim=v.mat('轮芯银灰漆', 'b1b4af', 0.58, 0.425),
        red=v.mat('尾部反光板', 'b72120', 0.23, 0.23, emission=0.065),
        amber=v.mat('侧面反光板', 'db730e', 0.21, 0.215, emission=0.09),
        lens=v.mat('前照灯芯', 'ffeed2', 0.16, 0.18, emission=0.41),
        glass=v.mat('棱镜玻璃', 'd2e4e5', 0.18, 0.111, alpha=0.27),
        optic=v.mat('灯碗内表面', '6e7f8b', 0.74, 0.12),
        boards=[v.mat('木质铺板', col, roughness=0.64) for col in ('836349', '927355', 'a17f5a')],
    )


def _wheel(v, c, label, x, y, steer=None):
    # 4.00-12 on a 12-inch steel wheel, with a 4-inch nominal sidewall.
    r, rim = 0.254, 0.1524
    center = (x, y, r)
    wheel = v.group(label, center, parent=steer, kind='wheel')

    def arc(d, offset, a):
        return (x + d * sin(a), y + offset, r + d * cos(a))

    half = [
        (0.038, rim),
        (0.044, 0.166),
        (0.049, 0.179),
        (0.051, 0.198),
        (0.05, 0.217),
        (0.047, 0.231),
        (0.04, 0.242),
        (0.028, 0.247),
        (0.014, 0.249),
        (0.01, 0.247),
        (0.007, 0.254),
    ]
    v.wheel_profile('充气外胎', center, [(-d, t) for d, t in half] + half[::-1], c.tyre, wheel)
    verts, faces = [], []
    for k in range(48):
        for s in (-1, 1):
            start = len(verts)
            for y0, h, slip in [
                (0.011, 0.254, 0),
                (0.027, 0.2526, 0.026),
                (0.041, 0.247, 0.071),
                (0.048, 0.234, 0.081),
            ]:
                for j, depth in [
                    (-0.052, -0.009),
                    (0.052, -0.009),
                    (0.043, -0.001),
                    (0.036, 0),
                    (-0.036, 0),
                    (-0.043, -0.001),
                ]:
                    verts.append(arc(h + depth, s * y0, k * tau / 48 + slip + j + s * 0.027))
            faces.extend([tuple(range(start, start + 6)), tuple(range(start + 18, start + 24))])
            for i in range(start, start + 18, 6):
                for j in range(6):
                    a, b = i + j, i + (j + 1) % 6
                    faces.append((a, b, b + 6, a + 6))
    v.mesh('斜纹排水胎块', verts, faces, c.tyre, wheel)
    profile = [
        (-0.04, 0.144),
        (-0.043, 0.155),
        (-0.041, 0.159),
        (-0.037, 0.16),
        (-0.035, 0.155),
        (-0.016, 0.151),
        (-0.01, 0.143),
        (0.01, 0.143),
        (0.016, 0.151),
        (0.035, 0.155),
        (0.037, 0.16),
        (0.041, 0.159),
        (0.043, 0.155),
        (0.04, 0.144),
        (0.021, 0.142),
        (0.014, 0.134),
        (-0.014, 0.134),
        (-0.021, 0.142),
    ]
    v.wheel_profile('滚压轮辋', center, profile, c.rim, wheel)
    hand = 1 if y > 0 else -1
    vented_disc(v, center, hand, rim, 0.042, 8, c.rim, wheel)
    v.rod('鼓刹', (x, y - 0.04, r), (x, y + 0.04, r), 0.049, c.frame, 32, wheel, 0.004)
    for s in (-1, 1):
        for d, radius in ((0.05, 0.187), (0.051, 0.203), (0.05, 0.217)):
            v.torus('胎侧模压线', (x, y + s * d, r), radius, 0.0012, c.rubber, parent=wheel, n=48, m=6)
        v.rod('轮毂盖', (x, y + s * 0.038, r), (x, y + s * 0.054, r), 0.031, c.steel, 20, wheel, 0.003)
        bolt(v, x, y + s * 0.054, r, s, 0.011, c.chrome, c.frame, wheel)
    for i in range(5):
        a = i * tau / 5
        bolt(
            v, x + 0.043 * cos(a), y + hand * 0.039, r + 0.043 * sin(a), hand, 0.008, c.chrome, c.steel, wheel
        )
    v.rod('气门嘴', (x, y + 0.028 * hand, 0.109), (x, y + 0.067 * hand, 0.127), 0.0045, c.rubber, 8, wheel)
    if steer:
        _mudguard(v, c, steer)


def _mudguard(v, c, steer):
    # Folded half-round steel front guard, rolled lip and rubber flap.
    angles = [-1.69 + i * 2.69 / 36 for i in range(37)]
    section = [
        (-0.074, 0.268),
        (-0.057, 0.284),
        (-0.036, 0.292),
        (0, 0.295),
        (0.036, 0.292),
        (0.057, 0.284),
        (0.074, 0.268),
    ]
    ring = section + [(y, d + 0.004) for y, d in section[::-1]]
    k = len(ring)

    def p(d, y, a):
        return (1.2785 + d * sin(a), y, 0.254 + d * cos(a))

    verts = [p(d, y, a) for a in angles for y, d in ring]
    faces = [tuple(range(k)), tuple(range(36 * k, 37 * k))]
    for i in range(36):
        for j in range(k):
            a, b = i * k + j, i * k + (j + 1) % k
            faces.append((a, a + k, b + k, b))
    v.mesh('镀锌前泥瓦', verts, faces, c.teal, steer, smooth=True)
    for s in (-1, 1):
        v.tube('折边', [p(0.27, s * 0.074, a) for a in angles], 0.0035, c.steel, steer)
        v.rod('前泥瓦拉撑', (1.2785, s * 0.089, 0.254), p(0.278, s * 0.064, -1.22), 0.005, c.steel, 8, steer)
    v.box('挡泥皮', (0.993, 0, 0.183), (0.008, 0.149, 0.085), c.rubber, 0.003, parent=steer)


def _axle(v, c):
    rear = -0.8165
    v.rod('驱动桥', (rear, -0.475, 0.254), (rear, 0.475, 0.254), 0.038, c.frame, 20)
    v.rod('差速器', (rear, -0.115, 0.254), (rear, 0.115, 0.254), 0.097, c.frame, 32, bevel=0.012)
    v.rod('后桥电机', (-0.78, 0, 0.271), (-0.505, 0, 0.271), 0.096, c.steel, 32, bevel=0.012)
    for i in range(9):
        v.rod('散热肋', (-0.71 + i * 0.021, 0, 0.271), (-0.703 + i * 0.021, 0, 0.271), 0.104, c.frame, 24)
    v.tube(
        '电机线束',
        [
            (-0.52, -0.055, 0.282),
            (-0.457, -0.063, 0.287),
            (-0.379, -0.094, 0.354),
            (0.144, -0.16, 0.37),
            (0.215, -0.146, 0.395),
        ],
        0.012,
        c.rubber,
    )
    for s in (-1, 1):
        _wheel(v, c, '左后轮' if s > 0 else '右后轮', rear, s * 0.475)
        y = s * 0.333
        v.box('货斗托梁', (-0.681, y, 0.498), (1.576, 0.055, 0.097), c.frame, 0.005)
        # Seven nested leaf springs with keepers and shackle links.
        for j in range(7):
            h, l = 0.366 - j * 0.009, 0.41 - j * 0.044
            upper = [(rear + t * l, h + 0.059 * (t * l / 0.41) ** 2) for t in (i / 8 for i in range(-8, 9))]
            plate(
                v,
                '板簧',
                upper + [(x, z - 0.008) for x, z in upper[::-1]],
                y,
                0.05,
                c.frame if j % 2 else c.steel,
                bevel=0.001,
            )
        v.box('骑马螺栓压板', (rear, y, 0.369), (0.144, 0.095, 0.012), c.steel, 0.004)
        v.rod('板簧中心螺栓', (rear, y, 0.285), (rear, y, 0.383), 0.009, c.steel, 8)
        v.box('鞍座块', (rear, y, 0.298), (0.146, 0.049, 0.019), c.frame, 0.003)
        for side in (-1, 1):
            x = rear + side * 0.407
            v.rod('吊耳', (x, y, 0.419), (x, y, 0.486), 0.027, c.frame)
            bolt(v, x, y + s * 0.024, 0.42, s, 0.012, c.steel, c.frame)
            v.tube(
                '骑马螺栓',
                [
                    (rear - 0.05, y + 0.037 * side, 0.388),
                    (rear - 0.05, y + 0.037 * side, 0.239),
                    (rear - 0.025, y + 0.037 * side, 0.212),
                    (rear + 0.025, y + 0.037 * side, 0.212),
                    (rear + 0.05, y + 0.037 * side, 0.239),
                    (rear + 0.05, y + 0.037 * side, 0.388),
                ],
                0.006,
                c.steel,
            )
        v.box('后轮挡泥皮', (-1.111, s * 0.468, 0.321), (0.008, 0.177, 0.425), c.tyre, 0.003)
        v.box('挡泥皮压板', (-1.118, s * 0.468, 0.504), (0.025, 0.174, 0.057), c.frame, 0.004)
        v.tube(
            '下折大梁',
            [(-0.216, y, 0.5), (-0.075, y, 0.478), (0.178, s * 0.296, 0.224), (0.804, s * 0.296, 0.224)],
            0.031,
            c.frame,
            n=12,
        )


def _bed(v, c):
    v.box('压型车斗底座', (-0.7, 0, 0.561), (1.60, 1.1, 0.05), c.shade, 0.006)
    for x in (-1.405, -1.122, -0.509, -0.178, 0.061):
        v.box('横梁', (x, 0, 0.512), (0.039, 1.077, 0.054), c.frame, 0.004)
    for j in range(13):
        y = 0.079 * (j - 6)
        v.box(
            '木质铺板',
            (-0.694, y, 0.595),
            (1.535, 0.0765, 0.022),
            c.boards[(j * 5 + j // 4) % 3],
            0.002,
            segments=2,
        )
        for x in (-1.402, -0.54, 0.035):
            v.rod('铺板铆钉', (x, y, 0.604), (x, y, 0.607), 0.005, c.steel, 8)
        for k in range(3):
            x = -1.335 + ((j * 13 + k * 23) % 51) * 0.017
            v.box(
                '木材磨痕',
                (x, y + 0.019 * (k - 1), 0.606),
                (0.043 + (j + k) % 6 * 0.032, 0.002, 0.0005),
                c.boards[(j + k) % 3],
            )
    v.box('前板', (0.088, 0, 0.75), (0.019, 1.094, 0.32), c.teal, 0.004)
    for s in (-1, 1):
        v.box('厢板护网框', (0.082, s * 0.488, 1.019), (0.033, 0.032, 0.273), c.teal, 0.003)
        for i in range(6):
            v.rod(
                '防撞栏',
                (0.081, s * (i + 0.5) * 0.08, 0.884),
                (0.081, s * (i + 0.5) * 0.08, 1.153),
                0.005,
                c.frame,
                8,
            )
        # A single folded sheet with three shallow longitudinal embossments.
        contour = [(0.547, 0.593), (0.547, 0.626)]
        for j in range(3):
            z = 0.629 + j * 0.082
            contour.extend(
                [
                    (0.543, z),
                    (0.531, z + 0.01),
                    (0.531, z + 0.044),
                    (0.543, z + 0.055),
                    (0.547, z + 0.058),
                    (0.547, z + 0.072),
                ]
            )
        contour += [(0.547, 0.895)]
        plate(
            v,
            '折弯侧瓦楞板',
            [(s * y, z) for y, z in contour] + [(s * (y - 0.004), z) for y, z in contour[::-1]],
            -0.7,
            1.557,
            c.teal,
            bevel=0.0006,
            cross=True,
        )
        for z in (0.605, 0.894):
            v.box('上、下折边梁', (-0.7, s * 0.536, z), (1.6, 0.041, 0.032), c.teal, 0.004)
        for x in (-1.47, -0.981, -0.439, 0.066):
            v.box('侧板加强槽', (x, s * 0.55, 0.755), (0.044, 0.026, 0.299), c.shade, 0.004)
            v.box('铰链底座', (x, s * 0.549, 0.561), (0.103, 0.042, 0.031), c.frame, 0.003)
            for z in (0.644, 0.868):
                bolt(v, x, s * 0.563, z, s, 0.006, c.chrome, c.steel)
            v.box('边门托板', (x, s * 0.563, 0.61), (0.065, 0.024, 0.119), c.steel, 0.003)
            v.rod('铰链轴', (x - 0.056, s * 0.571, 0.571), (x + 0.056, s * 0.571, 0.571), 0.011, c.frame, 16)
            for dx in (-0.03, 0.03):
                v.rod(
                    '轴套',
                    (x + dx - 0.018, s * 0.571, 0.571),
                    (x + dx + 0.018, s * 0.571, 0.571),
                    0.016,
                    c.steel,
                    16,
                )
            v.box('压簧锁', (x, s * 0.5685, 0.79), (0.024, 0.048, 0.083), c.frame, 0.008)
        for x in (-1.31, -0.91, -0.487, -0.074):
            v.torus('绳钩', (x, s * 0.524, 0.531), 0.032, 0.005, c.steel, n=24, m=6)
        for j in range(14):
            x = -1.413 + j * 0.1085
            v.box(
                '侧面反光带',
                (x, s * 0.557, 0.889),
                (0.106, 0.002, 0.024),
                c.red if j % 2 else c.rim,
                0.0008,
                segments=1,
            )
        for k in range(12):
            x = -1.395 + k * 0.124
            v.box(
                '边梁磨痕',
                (x, s * 0.551, 0.909),
                (0.018 + k % 3 * 0.009, 0.003, 0.0027),
                c.scuff,
                0.0008,
                segments=1,
            )
        v.box('后灯座', (-1.464, s * 0.386, 0.484), (0.107, 0.275, 0.113), c.frame, 0.013)
        for i, mat in enumerate((c.red, c.red, c.amber)):
            y = s * (0.303 + i * 0.086)
            v.box('组合尾灯', (-1.521, y, 0.485), (0.018, 0.082, 0.075), mat, 0.008)
            for k in range(5):
                v.rod(
                    '棱镜纹',
                    (-1.53, y - 0.031, 0.462 + k * 0.011),
                    (-1.53, y + 0.031, 0.462 + k * 0.011),
                    0.0025,
                    mat,
                    6,
                )
    for z in (0.894, 1.148):
        v.box('货斗防撞框', (0.085, 0, z), (0.041, 1.079, 0.032), c.teal, 0.004)

    gate = v.group('翻转后挡板', (-1.507, 0, 0.588))
    gate['旋转轴'] = '向下打开 90°，Blender 局部 Y −90°，GLB 局部 Z +90°'
    v.box('后挡板', (-1.484, 0, 0.75), (0.021, 1.029, 0.311), c.teal, 0.005, parent=gate)
    v.box('上栏', (-1.486, 0, 0.894), (0.038, 1.027, 0.032), c.shade, 0.004, parent=gate)
    for z in (0.666, 0.739, 0.812):
        v.box('门板冲压筋', (-1.497, 0, z), (0.018, 0.981, 0.038), c.teal, 0.008, parent=gate)
    for s in (-1, 1):
        for y in (0.217, 0.456):
            v.box('门板立筋', (-1.505, s * y, 0.747), (0.017, 0.036, 0.27), c.shade, 0.004, parent=gate)
        v.box('后挡板搭扣', (-1.515, s * 0.455, 0.812), (0.021, 0.047, 0.104), c.steel, 0.005, parent=gate)
        for z in (0.781, 0.843):
            bolt(v, -1.525, s * 0.455, z, -1, 0.007, c.chrome, c.frame, gate, cross=True)
        for y in (0.168, 0.266):
            v.box('固定合页', (-1.497, s * y, 0.562), (0.031, 0.032, 0.042), c.steel, 0.003)
        v.rod('门轴', (-1.507, s * 0.145, 0.588), (-1.507, s * 0.289, 0.588), 0.014, c.chrome)
        v.box('活动合页', (-1.506, s * 0.217, 0.629), (0.018, 0.061, 0.085), c.steel, 0.004, parent=gate)
        for i in range(4):
            v.box(
                '尾部反光带',
                (-1.505, s * (0.069 + i * 0.114), 0.899),
                (0.003, 0.11, 0.021),
                c.red if i % 2 else c.rim,
                0.001,
                parent=gate,
            )


def _bench(v, c):
    v.box('踏板管框', (0.481, 0, 0.223), (0.814, 0.743, 0.046), c.teal, 0.009)
    v.box('防滑橡胶垫', (0.674, 0, 0.251), (0.4, 0.704, 0.017), c.rubber, 0.005)
    for i in range(18):
        v.box('防滑筋', (0.494 + 0.021 * i, 0, 0.26), (0.009, 0.68, 0.006), c.tyre, 0.002, segments=2)
    loft(
        v,
        '座下电池仓',
        [
            (0.24, 0.11, 0.52, 0.31),
            (0.266, 0.12, 0.546, 0.338),
            (0.526, 0.147, 0.526, 0.344),
            (0.606, 0.154, 0.514, 0.351),
            (0.665, 0.159, 0.499, 0.352),
        ],
        c.teal,
        vertical=True,
        power=0.28,
    )
    for s in (-1, 1):
        y = s * 0.356
        v.box('电池仓侧盖', (0.333, s * 0.339, 0.427), (0.275, 0.023, 0.214), c.shade, 0.009)
        for j in range(8):
            v.box(
                '横向百叶',
                (0.33, s * 0.352, 0.355 + j * 0.02),
                (0.194, 0.012, 0.007),
                c.teal,
                0.003,
                rot=(s * 0.25, 0, 0),
                segments=2,
            )
        for x in (0.22, 0.445):
            for z in (0.345, 0.51):
                bolt(v, x, s * 0.351, z, s, 0.005, c.chrome, c.frame)
        v.tube(
            '鞍座扶手',
            [
                (0.172, y, 0.607),
                (0.167, y, 0.795),
                (0.19, y, 0.827),
                (0.372, y, 0.827),
                (0.394, y, 0.785),
                (0.393, y, 0.656),
            ],
            0.014,
            c.frame,
            n=12,
        )
        v.tube(
            '靠背支座',
            [(0.165, s * 0.24, 0.627), (0.163, s * 0.24, 0.937), (0.175, s * 0.24, 0.997)],
            0.018,
            c.steel,
            n=10,
        )
    v.box('坐垫底板', (0.332, 0, 0.663), (0.38, 0.718, 0.036), c.frame, 0.01)
    loft(
        v,
        '皮革鞍座',
        [
            (0.13, 0.696, 0.724, 0.272),
            (0.149, 0.669, 0.751, 0.34),
            (0.211, 0.662, 0.771, 0.362),
            (0.327, 0.662, 0.76, 0.366),
            (0.444, 0.665, 0.76, 0.357),
            (0.495, 0.672, 0.764, 0.335),
            (0.529, 0.689, 0.733, 0.304),
        ],
        c.leather,
        power=0.48,
    )
    for s in (-1, 1):
        v.tube(
            '包缝滚边',
            [
                (0.149, s * 0.333, 0.73),
                (0.218, s * 0.358, 0.744),
                (0.325, s * 0.362, 0.738),
                (0.445, s * 0.347, 0.739),
                (0.511, s * 0.32, 0.73),
            ],
            0.003,
            c.seam,
            n=6,
        )
    loft(
        v,
        '坐垫靠背',
        [
            (0.841, 0.146, 0.199, 0.286),
            (0.867, 0.119, 0.217, 0.319),
            (0.979, 0.109, 0.202, 0.314),
            (1.012, 0.12, 0.182, 0.28),
        ],
        c.leather,
        vertical=True,
    )


def _front(v, c):
    v.tube(
        '车头下梁',
        [(0.665, 0, 0.223), (0.827, 0, 0.283), (0.925, 0, 0.548), (1.046, 0, 0.782), (1.155, 0, 0.787)],
        0.05,
        c.frame,
        n=18,
    )
    for s in (-1, 1):
        v.tube(
            '踏板护栏',
            [
                (0.59, s * 0.366, 0.227),
                (0.857, s * 0.366, 0.269),
                (0.922, s * 0.347, 0.389),
                (1.003, s * 0.219, 0.674),
                (1.058, s * 0.034, 0.754),
            ],
            0.017,
            c.steel,
            n=12,
        )
    loft(
        v,
        '冲压挡腿板',
        [
            (0.237, 0.742, 0.844, 0.335),
            (0.304, 0.778, 0.882, 0.353),
            (0.559, 0.873, 0.951, 0.306),
            (0.701, 0.939, 1.009, 0.206),
            (0.763, 0.972, 1.055, 0.126),
        ],
        c.teal,
        vertical=True,
        power=0.32,
    )
    v.rod('头管', (1.179, 0, 0.69), (1.179, 0, 0.858), 0.048, c.frame, 24)
    steer = v.group('车把与前叉', (1.179, 0, 0.713), kind='steer')
    _wheel(v, c, '前轮', 1.2785, 0, steer)
    v.rod('前轮轴', (1.2785, -0.121, 0.254), (1.2785, 0.121, 0.254), 0.017, c.steel, parent=steer)
    v.rod('转向柱', (1.179, 0, 0.588), (1.179, 0, 1.033), 0.03, c.steel, parent=steer)
    for z in (0.597, 0.896):
        v.box('上下联板', (1.179, 0, z), (0.079, 0.25, 0.046), c.frame, 0.01, parent=steer)
    v.box('前泥瓦支座', (1.218, 0, 0.558), (0.08, 0.096, 0.065), c.frame, 0.006, parent=steer)
    for s in (-1, 1):
        y = s * 0.104
        v.rod('前叉滑柱', (1.279, y, 0.256), (1.179, y, 0.603), 0.0185, c.chrome, parent=steer)
        v.rod('前减震套筒', (1.286, y, 0.227), (1.242, y, 0.386), 0.027, c.steel, parent=steer)
        v.rod('前叉肩', (1.179, y, 0.593), (1.179, y, 0.912), 0.022, c.frame, parent=steer)
        v.rod('柱顶螺帽', (1.179, y, 0.911), (1.179, y, 0.928), 0.017, c.chrome, 6, steer)
        bolt(v, 1.2785, s * 0.123, 0.254, s, 0.014, c.steel, c.chrome, steer)
        points = []
        for i in range(121):
            t, a = i / 120, i * tau / 12
            points.append(
                (1.245 - 0.052 * t + 0.031 * cos(a), y + 0.032 * sin(a), 0.368 + 0.182 * t + 0.009 * cos(a))
            )
        v.tube('外置弹簧', points, 0.005, c.frame, steer, 8)
        for k in (0, 1):
            z = 0.368 + 0.182 * k
            x = 1.245 - 0.052 * k
            v.rod('弹簧挡圈', (x + 0.003, y, z - 0.011), (x - 0.003, y, z + 0.011), 0.036, c.steel, 20, steer)
        v.rod('转向灯杆', (1.179, y, 0.864), (1.233, s * 0.202, 0.864), 0.012, c.frame, parent=steer)
        v.rod(
            '转向灯壳', (1.202, s * 0.199, 0.865), (1.248, s * 0.199, 0.865), 0.041, c.frame, 24, steer, 0.007
        )
        v.rod(
            '转向灯罩', (1.246, s * 0.199, 0.865), (1.266, s * 0.199, 0.865), 0.036, c.amber, 24, steer, 0.008
        )
        v.tube(
            '前防撞杠',
            [
                (1.179, y, 0.903),
                (1.304, s * 0.159, 0.893),
                (1.393, s * 0.138, 0.87),
                (1.396, s * 0.135, 0.696),
                (1.344, y, 0.669),
                (1.263, 0, 0.666),
            ],
            0.012,
            c.steel,
            steer,
            12,
        )
    v.box('大灯托架', (1.271, 0, 0.892), (0.171, 0.071, 0.043), c.frame, 0.011, parent=steer)
    projector(v, 1.377, 0, 0.779, 0.107, c, steer)
    v.box('仪表罩', (1.169, 0, 1.018), (0.139, 0.266, 0.116), c.frame, 0.035, (0, -0.298, 0), steer)
    v.box('液晶仪表面板', (1.138, 0, 1.066), (0.11, 0.196, 0.021), c.optic, 0.009, (0, -0.298, 0), steer)
    for s in (-1, 1):
        v.tube(
            '车把',
            [
                (1.179, 0, 1.007),
                (1.148, s * 0.163, 1.046),
                (1.086, s * 0.224, 1.102),
                (1.037, s * 0.415, 1.103),
            ],
            0.013,
            c.chrome,
            steer,
            14,
        )
        v.rod(
            '调速握把',
            (1.068, s * 0.291, 1.103),
            (1.037, s * 0.421, 1.103),
            0.022,
            c.rubber,
            18,
            steer,
            0.005,
        )
        for k in range(10):
            v.torus(
                '握把防滑环',
                (1.064 - 0.0026 * k, s * (0.308 + 0.0107 * k), 1.103),
                0.022,
                0.0014,
                c.tyre,
                (-0.031, s * 0.13, 0),
                steer,
                16,
                5,
            )
        v.box('控制开关', (1.075, s * 0.266, 1.102), (0.063, 0.055, 0.062), c.frame, 0.012, parent=steer)
        v.box('按钮', (1.044, s * 0.269, 1.102), (0.008, 0.029, 0.017), c.red, 0.003, parent=steer)
        v.tube(
            '刹车把',
            [(1.091, s * 0.249, 1.103), (1.142, s * 0.271, 1.097), (1.112, s * 0.402, 1.084)],
            0.008,
            c.steel,
            steer,
        )
        v.tube(
            '制动线',
            [
                (1.097, s * 0.264, 1.103),
                (1.242, s * 0.207, 1.05),
                (1.265, s * 0.159, 0.967),
                (1.179, s * 0.108, 0.784),
            ],
            0.005,
            c.rubber,
            steer,
        )
        v.tube(
            '镜杆',
            [(1.076, s * 0.266, 1.125), (1.126, s * 0.294, 1.258), (1.149, s * 0.389, 1.336)],
            0.007,
            c.chrome,
            steer,
        )
        v.rod('镜壳', (1.134, s * 0.395, 1.34), (1.164, s * 0.395, 1.34), 0.06, c.frame, 32, steer, 0.012)
        v.rod('反光镜', (1.128, s * 0.395, 1.34), (1.14, s * 0.395, 1.34), 0.054, c.chrome, 32, steer)


def build(v):
    c = _finish(v)
    _axle(v, c)
    _bench(v, c)
    _bed(v, c)
    _front(v, c)

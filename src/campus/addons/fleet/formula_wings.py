# SPDX-License-Identifier: MIT
"""Three-element active wing studies. Angles describe a visual demonstration."""

import itertools
from math import cos, pi, sin, sqrt
from types import SimpleNamespace


def _span(stations):
    """Interpolate the twist between ribs without overshooting the envelope."""

    def tangent(a, b):
        return 2 * a * b / (a + b) if a * b > 0 else 0

    if len(stations) < 5:
        return stations
    result = []
    for i, (a, b) in enumerate(itertools.pairwise(stations)):
        first = stations[max(0, i - 1)]
        last = stations[min(len(stations) - 1, i + 2)]
        result.append(a)
        for t in (0.25, 0.5, 0.75):
            row = [a[0] + (b[0] - a[0]) * t]
            for p, q, r, s in zip(first[1:], a[1:], b[1:], last[1:]):
                m, n = tangent(q - p, r - q), tangent(r - q, s - r)
                row.append(q + (r - q) * t * t * (3 - 2 * t) + m * t * (1 - t) ** 2 - n * t * t * (1 - t))
            result.append(row)
    return result + [stations[-1]]


def _foil(v, name, stations, mat, parent=None, *, trim=None, edge=None):
    """Loft inverted cambered sections. Each station gives span, X/Z of edges
    (leading first), section depth and camber, all in metres.
    """
    n = 32
    verts, faces = [], []
    for y, x0, z0, x1, z1, depth, bend in _span(stations):
        for j in range(2 * n):
            # Cosine spacing resolves the rounded nose of the section.
            u = (1 - cos(pi * j / n)) / 2
            half = (
                depth * (0.2969 * sqrt(u) - 0.126 * u - 0.3516 * u * u + 0.2843 * u**3 - 0.1036 * u**4) / 0.12
            )
            z = z0 + (z1 - z0) * u - 4 * bend * u * (1 - u)
            verts.append((x0 + (x1 - x0) * u, y, z + (half if j <= n else -half)))
    m = 2 * n
    for i in range(0, len(verts) - m, m):
        for j in range(m):
            a, b = i + j, i + (j + 1) % m
            faces.append((a, b, b + m, a + m))
    faces.extend([tuple(range(m)), tuple(range(len(verts) - m, len(verts)))])
    obj = v.mesh(name, verts, faces, mat, parent, smooth=True)
    for p in obj.data.polygons[-2:]:
        p.use_smooth = False
    if trim is not None:
        # Use adjacent panel faces for pinstriping, avoiding coincident decals.
        obj.data.materials.append(trim)
        if edge is not None:
            obj.data.materials.append(edge)
        for p in obj.data.polygons[:-2]:
            j = min(p.index % m, m - 1 - p.index % m)
            if j in (25, 26, 27):
                p.material_index = 1
            elif j == 29 and edge is not None:
                p.material_index = 2


def _plate(v, name, border, y, thick, mat, parent=None, bevel=0.002):
    """A closed, bevelled carbon laminate with an XZ outline."""
    n = len(border)
    verts = [(x, y + d * thick / 2, z) for d in (-1, 1) for x, z in border]
    faces = [tuple(range(n)), tuple(range(n, 2 * n))]
    for i in range(n):
        j = (i + 1) % n
        faces.append((i, j, j + n, i + n))
    return v.mesh(name, verts, faces, mat, parent, bevel, segments=2)


def _mirror(stations):
    return [(-y, *shape) for y, *shape in stations[:0:-1]] + stations


def _bolt(v, c, x, y, z, parent=None, radius=0.005):
    """Countersunk titanium button and dark internal hex recess."""
    s = 1 if y > 0 else -1
    v.rod('沉头紧固件', (x, y - s * 0.0015, z), (x, y + s * 0.0013, z), radius, c.steel, 12, parent, 0.0005)
    v.rod('内六角窝', (x, y + s * 0.0011, z), (x, y + s * 0.00155, z), radius * 0.51, c.dark, 6, parent)


def _bearing(v, c, x, y, z):
    """Fixed bearing cover and index marks concentric with the moving flap."""
    s = 1 if y > 0 else -1
    v.rod('沉入式轴承座', (x, y - s * 0.002, z), (x, y + s * 0.003, z), 0.020, c.dark, 32, bevel=0.001)
    v.torus('滚针轴承压圈', (x, y + s * 0.003, z), 0.0165, 0.0015, c.steel, n=28, m=6)
    for j in range(-2, 3):
        angle = 0.17 * j
        a = (x + 0.023 * sin(angle), y, z + 0.023 * cos(angle))
        b = (x + 0.027 * sin(angle), y, z + 0.027 * cos(angle))
        v.rod('调节游标刻线', a, b, 0.00085, c.trim if j == 0 else c.steel, 6)
    _bolt(v, c, x, y + s * 0.0084, z, radius=0.0075)


def _link(v, c, moving, y, lower, upper):
    """A narrow bridge straddling the slot. Both attachment points move together."""
    x, z = lower
    a, b = upper
    _plate(
        v,
        '双襟翼 · 翼隙支架',
        [(x - 0.012, z - 0.004), (x + 0.017, z - 0.005), (a + 0.009, b + 0.004), (a - 0.01, b + 0.004)],
        y,
        0.004,
        c.weave,
        moving,
        0.001,
    )
    for px, pz in (lower, upper):
        v.rod('支架销', (px, y - 0.006, pz), (px, y + 0.006, pz), 0.004, c.steel, 12, moving)


def _strakes(v, c, s):
    # The underside vanes lift progressively towards the swept tip.
    for y, x, z in [(0.294, 2.665, 0.054), (0.55, 2.61, 0.065), (0.722, 2.567, 0.063)]:
        _plate(
            v,
            '下主翼底面 · 导流鳍',
            [
                (x, z + 0.017),
                (x - 0.053, z + 0.015),
                (x - 0.159, z + 0.046),
                (x - 0.156, z + 0.012),
                (x - 0.037, z - 0.012),
            ],
            y * s,
            0.004,
            c.carbon,
            bevel=0.001,
        )


def _front(v, c):
    main = [
        (0, 2.800, 0.079, 2.488, 0.116, 0.034, 0.014),
        (0.115, 2.798, 0.078, 2.483, 0.121, 0.035, 0.014),
        (0.246, 2.779, 0.072, 2.457, 0.12, 0.034, 0.012),
        (0.375, 2.750, 0.074, 2.44, 0.133, 0.034, 0.014),
        (0.534, 2.719, 0.092, 2.425, 0.149, 0.032, 0.016),
        (0.624, 2.697, 0.094, 2.41, 0.146, 0.03, 0.015),
        (0.755, 2.672, 0.085, 2.389, 0.123, 0.026, 0.011),
        (0.847, 2.646, 0.08, 2.378, 0.106, 0.024, 0.010),
    ]
    _foil(v, '前翼 · 下主平面', _mirror(main), c.carbon, trim=c.paint)
    hinge = (2.20, 0, 0.233)
    moving = v.group('前翼 · 左右双襟翼', hinge, kind='aero_front')
    moving['旋转轴'] = '直道演示 · Blender 局部 Y −16° / glTF 局部 Z +16°'
    # Both panels share a straight actuator axis, independent of the twist
    # in the outboard sections and separate from the steering assembly.
    flap = [
        (0.144, 2.518, 0.144, 2.332, 0.202, 0.020, 0.012),
        (0.243, 2.492, 0.141, 2.32, 0.214, 0.019, 0.012),
        (0.377, 2.477, 0.153, 2.305, 0.222, 0.019, 0.013),
        (0.534, 2.458, 0.169, 2.294, 0.234, 0.018, 0.012),
        (0.624, 2.448, 0.167, 2.287, 0.227, 0.017, 0.011),
        (0.751, 2.428, 0.144, 2.268, 0.186, 0.016, 0.009),
        (0.829, 2.416, 0.127, 2.256, 0.17, 0.015, 0.009),
    ]
    top = [
        (0.144, 2.366, 0.222, 2.226, 0.273, 0.015, 0.011),
        (0.243, 2.358, 0.233, 2.195, 0.289, 0.016, 0.013),
        (0.377, 2.343, 0.242, 2.173, 0.291, 0.015, 0.014),
        (0.534, 2.334, 0.255, 2.164, 0.288, 0.014, 0.011),
        (0.624, 2.326, 0.248, 2.16, 0.278, 0.014, 0.012),
        (0.751, 2.304, 0.208, 2.159, 0.247, 0.012, 0.01),
        (0.829, 2.292, 0.193, 2.157, 0.236, 0.012, 0.008),
    ]
    for s in (-1, 1):
        _strakes(v, c, s)
        _foil(v, '前翼 · 中襟翼', [(y * s, *a) for y, *a in flap], c.weave, moving)
        _foil(v, '前翼 · 上襟翼', [(y * s, *a) for y, *a in top], c.carbon, moving, trim=c.paint, edge=c.trim)
        for i in (0, 2, 4, 6):
            y, _, _, x, z, *_ = flap[i]
            _, x2, z2, *_ = top[i]
            _link(v, c, moving, s * min(0.821, max(0.152, y)), (x + 0.013, z - 0.008), (x2 - 0.011, z2))
        v.tube(
            '前襟翼 · 尾缘折边',
            [(x + 0.001, y * s, z + 0.001) for y, _, _, x, z, *_ in _span(top)],
            0.0028,
            c.weave,
            moving,
            n=6,
        )
        # Wing pillars splay outward between the tip of the nose and mainplane.
        _foil(
            v,
            '前翼 · 鼻锥承力柱',
            [
                (s * 0.048, 2.659, 0.19, 2.517, 0.195, 0.018, 0),
                (s * 0.063, 2.674, 0.146, 2.525, 0.16, 0.017, 0.002),
                (s * 0.104, 2.702, 0.079, 2.547, 0.099, 0.016, 0.005),
            ],
            c.carbon,
        )
        _plate(
            v,
            '前翼 · 内侧驱动臂',
            [(2.267, 0.227), (2.215, 0.235), (2.185, 0.228), (2.187, 0.244), (2.267, 0.264)],
            s * 0.149,
            0.013,
            c.carbon,
            moving,
        )
        v.rod('前翼内轴', (2.20, s * 0.078, 0.233), (2.20, s * 0.161, 0.233), 0.011, c.steel)
        v.rod('前翼外轴', (2.20, s * 0.807, 0.233), (2.20, s * 0.861, 0.233), 0.012, c.steel)
        # Coaxial rotary servo nested in the nose. The hub is the output shaft.
        v.rod(
            '前翼 · 旋转执行器',
            (2.20, s * 0.105, 0.233),
            (2.20, s * 0.137, 0.233),
            0.024,
            c.weave,
            28,
            bevel=0.002,
        )
        v.torus('前翼 · 执行器端盖', (2.20, s * 0.136, 0.233), 0.019, 0.002, c.steel, n=24, m=6)
        v.rod(
            '前翼 · 驱动臂衬套',
            (2.20, s * 0.141, 0.233),
            (2.20, s * 0.157, 0.233),
            0.015,
            c.steel,
            20,
            moving,
            bevel=0.001,
        )
        _bolt(v, c, 2.20, s * 0.161, 0.233, moving, 0.007)
        _bolt(v, c, 2.24, s * 0.155, 0.247, moving)
        # Swept endplate, turned-up footplate, raised loop and outer diveplane.
        _plate(
            v,
            '前翼 · 外端板',
            [
                (2.142, 0.058),
                (2.16, 0.189),
                (2.161, 0.245),
                (2.186, 0.268),
                (2.244, 0.272),
                (2.36, 0.239),
                (2.499, 0.19),
                (2.605, 0.136),
                (2.654, 0.099),
                (2.66, 0.064),
                (2.577, 0.051),
                (2.291, 0.044),
            ],
            s * 0.846,
            0.016,
            c.carbon,
            bevel=0.004,
        )
        _plate(
            v,
            '前翼 · 端板渐收绿带',
            [
                (2.163, 0.179),
                (2.164, 0.206),
                (2.265, 0.203),
                (2.366, 0.188),
                (2.490, 0.151),
                (2.612, 0.097),
                (2.489, 0.135),
                (2.352, 0.171),
                (2.256, 0.181),
            ],
            s * 0.854,
            0.0016,
            c.paint,
            bevel=0.0003,
        )
        _plate(
            v,
            '前翼 · 端板金线',
            [(2.247, 0.209), (2.25, 0.212), (2.37, 0.196), (2.527, 0.145), (2.368, 0.193)],
            s * 0.854,
            0.0016,
            c.trim,
            bevel=0.0003,
        )
        _plate(
            v,
            '前翼 · 外侧补强板',
            [(2.168, 0.145), (2.188, 0.152), (2.438, 0.099), (2.563, 0.077), (2.331, 0.072), (2.162, 0.10)],
            s * 0.854,
            0.003,
            c.weave,
            bevel=0.0002,
        )
        for x, z in (
            (2.254, 0.242),
            (2.348, 0.216),
            (2.59, 0.081),
            (2.457, 0.086),
            (2.314, 0.099),
            (2.188, 0.123),
        ):
            _bolt(v, c, x, s * (0.8555 if x <= 2.5 and z < 0.15 else 0.854), z)
        _foil(
            v,
            '前翼 · 回卷翼脚',
            [
                (s * 0.813, 2.616, 0.061, 2.155, 0.074, 0.014, 0.014),
                (s * 0.852, 2.666, 0.063, 2.138, 0.071, 0.015, 0.014),
                (s * 0.909, 2.647, 0.066, 2.151, 0.088, 0.013, 0.012),
                (s * 0.925, 2.621, 0.074, 2.157, 0.107, 0.011, 0.013),
            ],
            c.weave,
        )
        _plate(
            v,
            '前翼 · 外缘导流堰',
            [(2.154, 0.10), (2.16, 0.127), (2.341, 0.073), (2.601, 0.073), (2.58, 0.061), (2.358, 0.055)],
            s * 0.92,
            0.009,
            c.carbon,
        )
        _foil(
            v,
            '前翼 · 小翼片',
            [
                (s * 0.85, 2.503, 0.111, 2.194, 0.166, 0.009, 0.007),
                (s * 0.885, 2.447, 0.113, 2.209, 0.17, 0.008, 0.007),
                (s * 0.905, 2.355, 0.132, 2.23, 0.164, 0.006, 0.003),
            ],
            c.carbon,
            trim=c.paint,
        )
        v.rod('外端调节螺帽', (2.20, s * 0.856, 0.233), (2.20, s * 0.862, 0.233), 0.009, c.bright, 6)
        _bearing(v, c, 2.20, s * 0.854, 0.233)


def _actuator(v, c, moving):
    # The fixed central fin supports a rotary actuator on the hinge line.
    # The moving cheeks fit into the slot on either side of the fin.
    _plate(
        v,
        '尾翼 · 作动器支柱',
        [
            (-2.036, 0.694),
            (-2.021, 0.743),
            (-2.021, 0.811),
            (-2.058, 0.886),
            (-2.135, 0.893),
            (-2.085, 0.806),
            (-2.076, 0.697),
        ],
        0,
        0.022,
        c.weave,
        bevel=0.005,
    )
    _plate(
        v,
        '尾翼 · 作动器整流罩',
        [
            (-2.017, 0.879),
            (-2.022, 0.902),
            (-2.079, 0.923),
            (-2.211, 0.938),
            (-2.313, 0.932),
            (-2.346, 0.925),
            (-2.351, 0.892),
            (-2.317, 0.879),
            (-2.218, 0.878),
            (-2.139, 0.871),
            (-2.059, 0.859),
        ],
        0,
        0.035,
        c.carbon,
        bevel=0.009,
    )
    v.rod('尾翼 · 中心襟翼轴', (-2.334, -0.046, 0.907), (-2.334, 0.046, 0.907), 0.011, c.steel, 24)
    v.rod(
        '尾翼 · 作动器输出套筒',
        (-2.334, -0.021, 0.907),
        (-2.334, 0.021, 0.907),
        0.022,
        c.weave,
        32,
        bevel=0.002,
    )
    v.tube(
        '尾翼 · 作动器引线',
        [(-2.002, 0, 0.711), (-2.005, 0, 0.788), (-2.02, 0, 0.84), (-2.06, 0, 0.873)],
        0.005,
        c.dark,
        n=8,
    )
    for s in (-1, 1):
        _plate(
            v,
            '尾翼 · 中心驱动耳',
            [
                (-2.35, 0.925),
                (-2.35, 0.897),
                (-2.296, 0.837),
                (-2.268, 0.818),
                (-2.272, 0.842),
                (-2.30, 0.892),
            ],
            s * 0.029,
            0.009,
            c.steel,
            moving,
        )
        v.rod(
            '尾翼 · 驱动耳衬套',
            (-2.334, s * 0.025, 0.907),
            (-2.334, s * 0.036, 0.907),
            0.017,
            c.steel,
            24,
            moving,
            0.002,
        )
        _bolt(v, c, -2.334, s * 0.046, 0.907, moving, 0.007)
        for x, z in ((-2.068, 0.889), (-2.153, 0.898), (-2.283, 0.909)):
            _bolt(v, c, x, s * 0.0175, z, radius=0.004)


def _rear(v, c):
    main = [
        (0, -1.899, 0.726, -2.179, 0.751, 0.033, 0.036),
        (0.15, -1.902, 0.726, -2.18, 0.749, 0.032, 0.035),
        (0.287, -1.912, 0.74, -2.185, 0.76, 0.031, 0.034),
        (0.41, -1.936, 0.764, -2.196, 0.779, 0.03, 0.029),
        (0.506, -1.965, 0.787, -2.204, 0.793, 0.027, 0.024),
        (0.575, -1.978, 0.79, -2.204, 0.794, 0.026, 0.021),
    ]
    _foil(v, '尾翼 · 浅勺形主翼', _mirror(main), c.carbon, trim=c.paint)
    hinge = (-2.334, 0, 0.907)
    moving = v.group('尾翼 · 双襟翼', hinge, kind='aero_rear')
    moving['旋转轴'] = '直道演示 · Blender 局部 Y −28° / glTF 局部 Z +28°'
    flap = [
        (0.026, -2.14, 0.773, -2.294, 0.841, 0.021, 0.018),
        (0.27, -2.143, 0.777, -2.293, 0.846, 0.021, 0.018),
        (0.417, -2.157, 0.804, -2.295, 0.866, 0.018, 0.015),
        (0.562, -2.164, 0.821, -2.298, 0.87, 0.017, 0.012),
    ]
    top = [
        (0.026, -2.257, 0.864, -2.385, 0.955, 0.017, 0.014),
        (0.27, -2.259, 0.868, -2.385, 0.954, 0.017, 0.013),
        (0.417, -2.27, 0.888, -2.383, 0.953, 0.015, 0.012),
        (0.562, -2.273, 0.891, -2.375, 0.953, 0.014, 0.011),
    ]
    _actuator(v, c, moving)
    for s in (-1, 1):
        _foil(v, '尾翼 · 中襟翼', [(s * y, *data) for y, *data in flap], c.weave, moving)
        _foil(
            v,
            '尾翼 · 上襟翼',
            [(s * y, *data) for y, *data in top],
            c.carbon,
            moving,
            trim=c.paint,
            edge=c.trim,
        )
        # Match the changing sweep and height of the flap right out to the tip.
        folded = [
            (x + dx, s * y, z + dz)
            for y, _, _, x, z, *_ in top
            for dx, dz in ((-0.001, -0.003), (0.004, -0.003), (0.004, 0.0075), (-0.001, 0.0075))
        ]
        faces = [(0, 1, 2, 3), (12, 13, 14, 15)]
        for index in range(0, 12, 4):
            for j in range(4):
                a, b = index + j, index + (j + 1) % 4
                faces.append((a, b, b + 4, a + 4))
        v.mesh('尾翼 · 襟翼尾缘折边', folded, faces, c.weave, moving, bevel=0.0008, segments=2)
        for y, low, high in ((0.266, 0.832, 0.87), (0.551, 0.853, 0.896)):
            _link(v, c, moving, s * y, (-2.278, low), (-2.301, high))
        v.rod('尾翼 · 襟翼轴', (-2.334, s * 0.54, 0.907), (-2.334, s * 0.591, 0.907), 0.014, c.steel)
        v.rod('尾翼 · 轴端', (-2.334, s * 0.585, 0.907), (-2.334, s * 0.592, 0.907), 0.009, c.bright, 6)
        _bearing(v, c, -2.334, s * 0.584, 0.907)
        # Twin pylons leave the centreline clear for the exhaust.
        _plate(
            v,
            '尾翼 · 双支柱',
            [
                (-2.135, 0.328),
                (-2.161, 0.505),
                (-2.118, 0.635),
                (-2.102, 0.704),
                (-2.001, 0.706),
                (-2.035, 0.658),
                (-2.073, 0.525),
                (-2.04, 0.391),
                (-1.962, 0.325),
            ],
            s * 0.10,
            0.023,
            c.carbon,
            bevel=0.006,
        )
        _plate(
            v,
            '尾翼 · 支柱压边',
            [(-2.093, 0.684), (-2.096, 0.698), (-2.009, 0.699), (-2.019, 0.682)],
            s * 0.10,
            0.043,
            c.steel,
        )
        # The bottom corner is cut away to clear the rotating rear tyre.
        _plate(
            v,
            '尾翼 · 端板',
            [
                (-2.395, 0.554),
                (-2.395, 0.938),
                (-2.386, 0.96),
                (-2.333, 0.962),
                (-2.26, 0.94),
                (-2.088, 0.882),
                (-1.978, 0.831),
                (-1.941, 0.799),
                (-1.939, 0.755),
                (-1.975, 0.707),
                (-2.062, 0.649),
                (-2.206, 0.541),
                (-2.31, 0.517),
                (-2.372, 0.524),
            ],
            s * 0.575,
            0.018,
            c.carbon,
            bevel=0.004,
        )
        _plate(
            v,
            '尾翼 · 下缘碳板',
            [
                (-2.396, 0.553),
                (-2.396, 0.617),
                (-2.283, 0.592),
                (-2.205, 0.59),
                (-2.037, 0.669),
                (-2.206, 0.54),
                (-2.308, 0.516),
                (-2.371, 0.521),
            ],
            s * 0.583,
            0.006,
            c.weave,
        )
        _plate(
            v,
            '尾翼 · 斜切绿带',
            [
                (-2.391, 0.85),
                (-2.391, 0.878),
                (-2.321, 0.865),
                (-2.162, 0.817),
                (-2.069, 0.766),
                (-1.966, 0.75),
                (-2.058, 0.748),
                (-2.169, 0.783),
                (-2.273, 0.828),
            ],
            s * 0.584,
            0.002,
            c.paint,
            bevel=0.0006,
        )
        _plate(
            v,
            '尾翼 · 下层折线',
            [(-2.387, 0.782), (-2.387, 0.831), (-2.265, 0.811), (-2.17, 0.77), (-2.298, 0.79)],
            s * 0.584,
            0.0018,
            c.weave,
            bevel=0.0005,
        )
        _plate(
            v,
            '尾翼 · 金边',
            [(-2.372, 0.839), (-2.372, 0.843), (-2.261, 0.818), (-2.107, 0.754), (-2.263, 0.814)],
            s * 0.584,
            0.002,
            c.trim,
            bevel=0.0005,
        )
        for x, z in (
            (-2.373, 0.92),
            (-2.244, 0.908),
            (-2.098, 0.85),
            (-1.991, 0.797),
            (-2.052, 0.708),
            (-2.18, 0.628),
            (-2.303, 0.544),
        ):
            _bolt(v, c, x, s * (0.586 if z < 0.6 else 0.584), z)
        for x, z in ((-2.115, 0.514), (-2.074, 0.627)):
            _bolt(v, c, x, s * 0.1115, z)
        v.box('尾翼端板 · 灯槽', (-2.394, s * 0.575, 0.671), (0.01, 0.031, 0.189), c.carbon, 0.004)
        for j in range(9):
            v.box(
                '尾翼端板 · 灯珠',
                (-2.399, s * 0.575, 0.596 + j * 0.019),
                (0.002, 0.016, 0.012),
                c.led,
                0.0009,
                segments=2,
            )
    # Recessed central rain lamp below the exhaust, five rows of LED optics.
    v.box('雨灯 · 底座', (-2.194, 0, 0.256), (0.097, 0.119, 0.151), c.carbon, 0.013)
    v.box('雨灯 · 格栅', (-2.243, 0, 0.256), (0.014, 0.102, 0.136), c.dark, 0.005)
    for row in range(-2, 3):
        for col in range(-2, 3):
            v.box(
                '雨灯 · 发光格',
                (-2.25, col * 0.018, 0.256 + row * 0.024),
                (0.005, 0.013, 0.018),
                c.led,
                0.002,
                segments=2,
            )


def build(v):
    c = SimpleNamespace(
        paint=v.mat('五山绿车漆', '007A49', 0.21, 0.24),
        trim=v.mat('稻穗金细线', 'C5A56A', 0.37, 0.26),
        carbon=v.mat('翼面碳纤维', '23272D', 0.24, 0.29),
        weave=v.mat('半光碳纤维', '17191F', 0.20, 0.37),
        dark=v.mat('雨灯格栅', '0f1012', roughness=0.57),
        steel=v.mat('钛合金支座', '555c66', 0.72, 0.29),
        bright=v.mat('钛合金销', 'c6c9ce', 0.8, 0.19),
        led=v.mat('雨灯 LED', 'ff1520', 0.09, 0.16, emission=2.8),
    )
    _front(v, c)
    _rear(v, c)

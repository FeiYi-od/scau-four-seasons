# SPDX-License-Identifier: MIT
"""Two original step-through meshes, dimensioned in metres from B110S and E125S."""

import itertools
from math import copysign, cos, sin, tau
from types import SimpleNamespace

import bpy
from mathutils import Vector

from .formula_graphics import Surface
from .road_parts import rounded, skin
from .segway_chassis import rear, wheel


def _finish(v, compact):
    return SimpleNamespace(
        paint=v.mat(
            '雾瓷白珠光漆' if compact else '石榴红珠光漆',
            'DEDCD1' if compact else '811621',
            0.16 if compact else 0.42,
            0.212,
        ),
        panel=v.mat('石墨灰盖板', '343B40', 0.34, 0.335),
        seal=v.mat('分缝胶条', '101116', 0.025, 0.51),
        plastic=v.mat('细纹工程塑料', '21252A', 0.035, 0.54),
        leather=v.mat('粒面鞍座皮革', '242428' if compact else '75452F', 0, 0.53),
        welt=v.mat('鞍座包边皮革', '202127' if compact else '402716', 0, 0.47),
        rubber=v.mat('公路橡胶胎', '222327', 0.01, 0.67),
        mill=v.mat('车削铝合金', 'D5D7D9', 0.86, 0.24),
        chrome=v.mat('镀铬饰条', 'EEF3F7', 0.94, 0.13),
        alloy=v.mat('枪灰轮毂', '373943', 0.64, 0.31),
        lamp=v.mat('磨砂导光体', 'FFF9EB', 0.14, 0.18, emission=0.42),
        lens=v.mat('透镜镀膜', 'A4BFD7', 0.65, 0.086),
        red=v.mat('尾灯', 'FA1420', 0.18, 0.17, emission=0.57),
        amber=v.mat('琥珀反光片', 'FF7410', 0.11, 0.18, emission=0.24),
        blue=v.mat('仪表液晶', '81F6FC', 0.07, 0.2, emission=0.73),
        patina=v.mat('喷砂铝合金', '596067', 0.71, 0.35),
        etch=v.mat('镭雕铭文', 'DBE1DA', 0.45, 0.36),
        thread=v.mat('尼龙缝线', '8A8778' if compact else 'C19D76', 0.02, 0.64),
        glass=v.mat('聚碳酸酯灯罩', '91A1AE', 0.19, 0.115, alpha=0.197),
        soft=v.mat('防滑橡胶', '242729', 0.02, 0.785),
        inox=v.mat('光面不锈钢', 'AEB9BA', 0.91, 0.16),
        screen=v.mat('烟色玻璃', '101721', 0.24, 0.105),
    )


def _ring(row, power):
    z, a, b, w = row

    def unit(t):
        return copysign(abs(t) ** power, t)

    return [
        ((a + b) / 2 + (b - a) / 2 * unit(cos(i * tau / 48)), w * unit(sin(i * tau / 48)), z)
        for i in range(48)
    ]


def _shell(v, name, rows, mat, parent=None, power=0.65, *, cuts=2):
    return skin(v, name, [_ring(row, power) for row in rounded(rows, cuts)], mat, parent)


def _line(v, name, path, r, mat, parent=None, n=10):
    return v.tube(name, rounded(path), r, mat, parent, n=n)


def _stud(v, c, p, axis, r=0.006, parent=None):
    pt = Vector(p)
    n = Vector(axis).normalized()
    v.rod('紧固件垫片', pt - n * 0.002, pt + n * 0.0006, r * 1.29, c.seal, 16, parent)
    v.rod('螺钉', pt, pt + n * 0.002, r, c.patina, 16, parent)
    v.rod('六角凹孔', pt + n * 0.0018, pt + n * 0.0023, 0.51 * r, c.seal, 6, parent)


def _stitches(v, path, mat):
    """Individual saddle stitches batched in one mesh."""
    verts, faces = [], []
    for start, end in itertools.pairwise(path):
        a, b = Vector(start), Vector(end)
        steps = max(1, round((b - a).length / 0.0068))
        up = (b - a).normalized().orthogonal().normalized() * 0.00048
        across = (b - a).normalized().cross(up)
        for i in range(steps):
            m = len(verts)
            for t in (0.12, 0.88):
                pos = a.lerp(b, (i + t) / steps)
                verts.extend([pos + up, pos + across, pos - up, pos - across])
            for k in range(4):
                j = (k + 1) % 4
                faces.append((m + k, m + j, m + j + 4, m + k + 4))
            faces.extend([(m, m + 1, m + 2, m + 3), (m + 4, m + 5, m + 6, m + 7)])
    v.mesh('鞍座 · 锁式车缝', verts, faces, mat, smooth=False)


def _saddle(v, c, compact):
    """Tail, rider dip, waist and nose specified along the longitudinal axis."""
    profile = (
        [
            (-0.465, 0.016, 0.706, 0.717),
            (-0.459, 0.069, 0.689, 0.752),
            (-0.43, 0.127, 0.682, 0.769),
            (-0.377, 0.154, 0.679, 0.779),
            (-0.276, 0.162, 0.679, 0.779),
            (-0.184, 0.15, 0.679, 0.777),
            (-0.126, 0.13, 0.675, 0.762),
            (-0.087, 0.115, 0.675, 0.763),
            (-0.044, 0.085, 0.677, 0.761),
            (-0.028, 0.047, 0.682, 0.744),
            (-0.024, 0.018, 0.697, 0.721),
        ]
        if compact
        else [
            (-0.834, 0.024, 0.707, 0.734),
            (-0.828, 0.084, 0.682, 0.753),
            (-0.802, 0.146, 0.668, 0.786),
            (-0.75, 0.173, 0.663, 0.803),
            (-0.641, 0.188, 0.664, 0.814),
            (-0.521, 0.181, 0.665, 0.806),
            (-0.443, 0.169, 0.664, 0.803),
            (-0.357, 0.162, 0.668, 0.774),
            (-0.281, 0.15, 0.674, 0.77),
            (-0.198, 0.142, 0.675, 0.77),
            (-0.146, 0.138, 0.678, 0.774),
            (-0.089, 0.112, 0.682, 0.785),
            (-0.055, 0.083, 0.69, 0.777),
            (-0.041, 0.043, 0.701, 0.75),
            (-0.038, 0.015, 0.716, 0.737),
        ]
    )
    rows = rounded(profile, 2)
    section = [
        (0, 0.001),
        (0.62, 0.001),
        (0.859, 0.022),
        (0.953, 0.063),
        (0.994, 0.143),
        (1, 0.221),
        (0.997, 0.354),
        (0.985, 0.563),
        (0.964, 0.714),
        (0.922, 0.816),
        (0.86, 0.88),
        (0.735, 0.942),
        (0.505, 0.98),
        (0.215, 0.996),
        (0, 1),
    ]
    cross = section + [(-u, t) for u, t in section[-2:0:-1]]
    rings = [[(x, y * w, b + (z - b) * h) for y, h in cross] for x, w, b, z in rows]
    seat = skin(v, '收腰鞍座皮革', rings, c.leather)
    seat.data.materials.append(c.welt)
    for f in seat.data.polygons:
        if f.index % len(cross) in (0, 1, 2, 3, 4, 23, 24, 25, 26, 27):
            f.material_index = 1
    for s in (-1, 1):
        seam = [(x, w * 0.965 * s, b + 0.711 * (z - b)) for x, w, b, z in rows]
        v.tube('皮革包边', seam, 0.0018, c.welt)
        _stitches(v, [(x, w * 0.951 * s, b + 0.756 * (z - b)) for x, w, b, z in rows], c.thread)
        v.tube(
            '座垫橡胶衬边', [(x, w * 0.954 * s, b + 0.056 * (z - b)) for x, w, b, z in rows], 0.0036, c.seal
        )
    if not compact:
        # A pillion strap follows the upholstery on both sides.
        mid = min(range(len(rows)), key=lambda i: abs(rows[i][0] + 0.462))
        pts = rings[mid][1:-1]
        band = [
            [(x + u, y * 1.01, z + 0.001) for u in (-0.018, 0.018)]
            + [(x + u, y * 1.021, z + 0.004) for u in (0.018, -0.018)]
            for x, y, z in pts
        ]
        skin(v, '乘员皮革拉带', band, c.welt)
        for s in (-1, 1):
            v.tube('皮带边线', [(x + s * 0.014, y * 1.02, z + 0.004) for x, y, z in pts], 0.00072, c.leather)
        _line(
            v,
            '弯折后扶手',
            [
                (-0.582, -0.156, 0.659),
                (-0.665, -0.198, 0.712),
                (-0.749, -0.197, 0.773),
                (-0.836, -0.151, 0.791),
                (-0.867, -0.07, 0.791),
                (-0.867, 0.07, 0.791),
                (-0.836, 0.151, 0.791),
                (-0.749, 0.197, 0.773),
                (-0.665, 0.198, 0.712),
                (-0.582, 0.156, 0.659),
            ],
            0.012,
            c.chrome,
            n=20,
        )


def _deck(v, c, compact):
    w, end, base = (0.145, 0.323, 0.147) if compact else (0.181, 0.381, 0.132)
    height = 0.247 if compact else 0.241
    _shell(
        v,
        '下护板',
        [
            (base, -0.219, end - 0.012, w - 0.033),
            (base + 0.009, -0.249, end + 0.008, w - 0.009),
            (0.177, -0.275, end + 0.03, w),
            (height - 0.025, -0.262, end + 0.055, w + 0.003),
        ],
        c.plastic,
        power=0.365,
    )
    _shell(
        v,
        '底仓上框',
        [
            (height - 0.05, -0.268, end + 0.052, w),
            (height - 0.035, -0.252, end + 0.056, w + 0.007),
            (height - 0.012, -0.194, end + 0.054, w + 0.008),
            (height - 0.001, -0.14, end + 0.043, w + 0.003),
        ],
        c.paint,
        power=0.36,
    )
    _shell(
        v,
        '踏板防滑橡胶',
        [
            (height - 0.008, -0.134, end + 0.043, w - 0.002),
            (height, -0.129, end + 0.04, w - 0.002),
            (height + 0.007, -0.122, end + 0.034, w - 0.008),
        ],
        c.soft,
        power=0.275,
    )
    for s in (-1, 1):
        for i in range(13):
            x = -0.049 + (end + 0.012) * i / 13
            _line(
                v,
                '斜向排水槽',
                [
                    (x, 0.024 * s, height + 0.007),
                    (x + 0.015, (w - 0.061) * s, height + 0.007),
                    (x + 0.039, (w - 0.027) * s, height + 0.007),
                ],
                0.0021,
                c.plastic,
                n=6,
            )
        for x in (-0.143, 0.127, 0.254):
            _stud(v, c, (x, (w + 0.004) * s, height - 0.03), (0, s, 0), 0.0047)
        _line(
            v,
            '腰封',
            [
                (-0.191, s * (w - 0.005), height - 0.04),
                (-0.1, s * (w + 0.003), height - 0.04),
                (end - 0.045, s * (w + 0.003), height - 0.04),
                (end + 0.005, s * w, height - 0.03),
            ],
            0.0022,
            c.seal,
        )
    lock = (end - 0.065) * 0.5
    v.box('检修盖密封垫', (lock, 0, height + 0.006), (0.136, 0.085, 0.009), c.seal, 0.004)
    v.box('检修盖', (lock, 0, height + 0.011), (0.131, 0.08, 0.006), c.plastic, 0.002)
    for s in (-1, 1):
        _stud(v, c, (lock, 0.028 * s, height + 0.014), (0, 0, 1), 0.0045)


def _bars(v, c, compact, steer):
    x, z, b = (0.351, 0.997, 0.3625) if compact else (0.429, 1.008, 0.3375)
    v.rod('把立', (x + 0.08, 0, 0.767), (x, 0, z - 0.025), 0.031, c.alloy, 32, steer)
    h = 1.05905 if compact else 1.076
    if compact:
        _shell(
            v,
            '转向轴护罩',
            [
                (0.829, 0.342, 0.427, 0.069),
                (0.882, 0.338, 0.415, 0.052),
                (0.935, 0.331, 0.396, 0.042),
                (0.95, 0.324, 0.39, 0.034),
            ],
            c.plastic,
            steer,
        )
        _shell(
            v,
            '独立式仪表',
            [
                (0.933, x - 0.031, x + 0.04, 0.041),
                (0.984, x - 0.054, x + 0.055, 0.083),
                (1.033, x - 0.08, x + 0.07, 0.094),
                (h - 0.008, x - 0.074, x + 0.058, 0.084),
            ],
            c.plastic,
            steer,
        )
    else:
        _shell(
            v,
            '车把风罩',
            [
                (0.894, 0.381, 0.497, 0.062),
                (0.937, x - 0.071, x + 0.08, 0.102),
                (0.978, x - 0.092, x + 0.096, 0.166),
                (z, x - 0.105, x + 0.097, 0.181),
                (z + 0.026, x - 0.102, x + 0.082, 0.147),
                (h - 0.01, x - 0.076, x + 0.06, 0.08),
            ],
            c.paint,
            steer,
            power=0.76,
        )
    _shell(
        v,
        '仪表密封套',
        [
            (h - 0.027, x - 0.083, x + 0.072, 0.094),
            (h - 0.01, x - 0.081, x + 0.068, 0.093),
            (h - 0.003, x - 0.078, x + 0.064, 0.089),
        ],
        c.seal,
        steer,
    )
    _shell(
        v,
        '液晶仪表镜面',
        [
            (h - 0.012, x - 0.076, x + 0.063, 0.086),
            (h - 0.003, x - 0.076, x + 0.063, 0.085),
            (h, x - 0.068, x + 0.053, 0.079),
        ],
        c.screen,
        steer,
    )
    for s in (-1, 1):
        v.box('数字车速', (x, s * 0.016, h + 0.0002), (0.043, 0.024, 0.0007), c.blue, 0.0002, parent=steer)
        v.box('数码管', (x, s * 0.016, h + 0.0006), (0.034, 0.016, 0.0007), c.screen, 0.0002, parent=steer)
    for i in range(8):
        v.box(
            '电量格',
            (x - 0.042, 0.007 * i - 0.025, h + 0.0004),
            (0.006, 0.004, 0.0007),
            c.blue if i < 6 else c.panel,
            0.0002,
            parent=steer,
        )
    mirrors = v.group('圆镜选装件', (x, 0, z), steer, 'accessory') if compact else steer
    for s in (-1, 1):
        gx, y = x - 0.041, s * (b - 0.143)
        _line(
            v,
            '弯把',
            [
                (x, 0, z - 0.059),
                (x, 0.095 * s, z - 0.054),
                (x - 0.017, 0.139 * s, z - 0.002),
                (gx, 0.183 * s, z),
                (gx, (b - 0.012) * s, z),
            ],
            0.012,
            c.plastic,
            steer,
            n=20,
        )
        v.rod(
            '把套',
            (gx, s * (b - 0.125), z),
            (gx, s * (b - 0.008), z),
            0.0178,
            c.rubber if compact else c.leather,
            32,
            steer,
            0.003,
        )
        for i in range(15):
            v.torus(
                '把套滚花',
                (gx, s * (b - 0.017 - i * 0.0073), z),
                0.0179,
                0.0009,
                c.plastic if compact else c.welt,
                parent=steer,
                n=24,
                m=6,
            )
        for j in (0.009, 0.12):
            v.rod('锁环', (gx, s * (b - j - 0.005), z), (gx, s * (b - j), z), 0.019, c.mill, 32, steer, 0.001)
        v.rod('端塞', (gx, s * (b - 0.011), z), (gx, s * b, z), 0.0188, c.alloy, 32, steer, 0.003)
        v.rod('组合开关', (gx, y - 0.02, z), (gx, y + 0.02, z), 0.03, c.plastic, 32, steer, 0.003)
        for i in (-1, 1):
            v.box(
                '拇指按键',
                (gx - 0.029, y, z + 0.009 * i),
                (0.01, 0.022, 0.011),
                c.red if s * i > 0 else c.patina,
                0.003,
                parent=steer,
            )
        v.box(
            '制动泵座',
            (gx + 0.034, y - 0.024 * s, z + 0.008),
            (0.053, 0.037, 0.041),
            c.plastic,
            0.009,
            parent=steer,
        )
        v.box(
            '泵盖',
            (gx + 0.033, y - 0.024 * s, z + 0.028),
            (0.051, 0.039, 0.007),
            c.panel,
            0.002,
            parent=steer,
        )
        for dx in (0.015, 0.05):
            _stud(v, c, (gx + dx, y - 0.025 * s, z + 0.032), (0, 0, 1), 0.0037, steer)
        _line(
            v,
            '制动手柄',
            [
                (gx + 0.044, y - 0.02 * s, z),
                (gx + 0.063, y, z),
                (gx + 0.078, y + 0.031 * s, z - 0.009),
                (gx + 0.061, s * (b - 0.018), z - 0.02),
            ],
            0.0059,
            c.mill,
            steer,
            n=12,
        )
        v.rod(
            '安全球头',
            (gx + 0.061, s * (b - 0.021), z - 0.021),
            (gx + 0.066, s * (b - 0.012), z - 0.02),
            0.009,
            c.mill,
            20,
            steer,
            0.004,
        )
        for offset in (0, 0.014):
            _line(
                v,
                '刹车油管及线束',
                [
                    (gx + 0.041, y, z),
                    (x + 0.062, y - 0.031 * s, z - 0.013),
                    (x + 0.096, y - 0.07 * s, z - 0.082 - offset),
                    (x + 0.072, 0.058 * s, z - 0.117 - offset),
                    (x + 0.05, 0, z - 0.149),
                ],
                0.0038,
                c.seal,
                steer,
            )
        mz = 1.195 if compact else 1.133
        _line(
            v,
            '镜杆',
            [
                (x + 0.014, y - 0.022 * s, z),
                (x + 0.014, y - 0.022 * s, z + 0.057),
                (x + 0.023, s * 0.246, mz - 0.008),
                (x + 0.025, s * 0.258, mz),
            ],
            0.006,
            c.alloy if compact else c.chrome,
            mirrors,
            n=16,
        )
        v.rod(
            '镜座螺母',
            (x + 0.014, y - 0.022 * s, z + 0.026),
            (x + 0.014, y - 0.022 * s, z + 0.044),
            0.011,
            c.patina,
            6,
            mirrors,
        )
        if compact:
            v.rod(
                '圆镜背壳',
                (x, s * 0.27, mz),
                (x + 0.041, s * 0.27, mz + 0.011),
                0.056,
                c.plastic,
                48,
                mirrors,
                0.014,
            )
            v.rod(
                '圆镜镀膜',
                (x - 0.002, s * 0.27, mz),
                (x + 0.004, s * 0.27, mz + 0.002),
                0.051,
                c.lens,
                48,
                mirrors,
                0.002,
            )
        else:

            def mirror(d, r, *, mz=mz, s=s):
                return [
                    (
                        x + d - 0.014 * r * cos(t),
                        s * (0.257 + 0.072 * r * cos(t)),
                        mz + 0.04176 * r * sin(t) * (1 + 0.11 * cos(t)),
                    )
                    for t in (tau * j / 48 for j in range(48))
                ]

            skin(
                v,
                '后视镜流线背壳',
                [
                    mirror(d, r)
                    for d, r in [
                        (-0.007, 0.94),
                        (-0.004, 1),
                        (0.009, 1),
                        (0.021, 0.903),
                        (0.034, 0.55),
                        (0.039, 0.12),
                    ]
                ],
                c.chrome,
                mirrors,
            )
            skin(
                v,
                '广角镜片',
                [mirror(-0.009, 0.36), mirror(-0.008, 0.865), mirror(-0.006, 0.926)],
                c.lens,
                mirrors,
            )


def _back(v, c, compact):
    if compact:
        rows = [
            (0.201, -0.222, -0.116, 0.118),
            (0.247, -0.232, -0.055, 0.146),
            (0.29, -0.257, -0.036, 0.15),
            (0.392, -0.307, -0.063, 0.151),
            (0.561, -0.407, -0.085, 0.166),
            (0.638, -0.472, -0.047, 0.16),
            (0.671, -0.46, -0.039, 0.155),
            (0.689, -0.425, -0.057, 0.142),
        ]
    else:
        rows = [
            (0.174, -0.286, -0.152, 0.144),
            (0.223, -0.349, -0.077, 0.177),
            (0.257, -0.383, -0.065, 0.187),
            (0.343, -0.447, -0.085, 0.191),
            (0.467, -0.613, -0.119, 0.201),
            (0.499, -0.761, -0.117, 0.208),
            (0.538, -0.849, -0.109, 0.213),
            (0.59, -0.875, -0.095, 0.214),
            (0.626, -0.869, -0.081, 0.207),
            (0.661, -0.824, -0.057, 0.187),
            (0.684, -0.797, -0.073, 0.173),
        ]
    body = _shell(v, '座下侧围', rows, c.paint, power=0.52)
    body.data.materials.append(c.plastic)
    # The inner bucket lining turns under the footboard.
    for f in body.data.polygons:
        j = f.index % 48
        h = f.center.z + body.location.z
        if min(j, 48 - j) < (7 if compact else 10) or h < 0.253:
            f.material_index = 1
    rings = [_ring(row, 0.52) for row in rounded(rows, 2)]
    for s in (-1, 1):
        kink = [r[s * (7 if compact else 10)] for r in rings]
        v.tube('座桶内衬嵌缝', kink, 0.00215, c.seal)
        x = -0.278 if compact else -0.651
        plate = Surface(body, (x, s * 0.155, 0.588 if compact else 0.614), (-s, 0, 0), (0, 0, 1))
        plate.type(
            v,
            'B110S' if compact else 'E125S',
            (0, 0),
            0.092,
            0.018,
            c.panel if compact else c.etch,
            skew=0.2,
            spacing=1.1,
        )
        path = (
            [
                (-0.384, 0.556),
                (-0.337, 0.534),
                (-0.281, 0.503),
                (-0.229, 0.462),
                (-0.191, 0.423),
                (-0.156, 0.365),
            ]
            if compact
            else [
                (-0.812, 0.549),
                (-0.751, 0.54),
                (-0.62, 0.515),
                (-0.505, 0.48),
                (-0.402, 0.428),
                (-0.33, 0.373),
                (-0.295, 0.337),
            ]
        )
        seam = [plate.point((x - px) * s, pz - plate.origin.z, 0.0002) for px, pz in rounded(path, 2)]
        v.tube('斜切装饰线', seam, 0.00192, c.patina if compact else c.chrome)
        if not compact:
            a = plate.point((x + 0.348) * s, -0.278)
            b = plate.point((x + 0.233) * s, -0.357)
            v.rod('乘员脚踏槽', a, b, 0.022, c.seal, 24, bevel=0.009)
            v.rod(
                '收折脚踏',
                a + Vector((0, 0.011 * s, 0)),
                b + Vector((0, 0.011 * s, 0)),
                0.016,
                c.patina,
                24,
                bevel=0.006,
            )
            v.rod('脚踏亮边', a + Vector((0, 0.027 * s, 0)), b + Vector((0, 0.027 * s, 0)), 0.003, c.chrome)
    _saddle(v, c, compact)
    if compact:
        for s in (-1, 1):
            _line(
                v,
                '后架斜撑',
                [(-0.314, 0.095 * s, 0.477), (-0.449, 0.086 * s, 0.568), (-0.598, 0.093 * s, 0.635)],
                0.01,
                c.alloy,
            )
            _line(
                v,
                '行李架外管',
                [
                    (-0.379, 0.113 * s, 0.593),
                    (-0.477, 0.123 * s, 0.641),
                    (-0.704, 0.119 * s, 0.641),
                    (-0.754, 0.082 * s, 0.641),
                    (-0.754, 0, 0.641),
                ],
                0.012,
                c.alloy,
                n=16,
            )
            for x in (-0.543, -0.693):
                _stud(v, c, (x, 0.083 * s, 0.643), (0, 0, 1))
        for x in (-0.512, -0.543, -0.617, -0.693, -0.729):
            v.rod('行李架横杆', (x, -0.116, 0.637), (x, 0.116, 0.637), 0.007, c.alloy)
        for s in (-1, 1):
            v.rod('货架纵梁', (-0.481, 0.068 * s, 0.632), (-0.742, 0.068 * s, 0.632), 0.009, c.alloy)
        _shell(
            v,
            '尾灯壳',
            [
                (0.557, -0.726, -0.661, 0.067),
                (0.566, -0.755, -0.638, 0.117),
                (0.603, -0.756, -0.626, 0.132),
                (0.63, -0.723, -0.641, 0.118),
            ],
            c.plastic,
            power=0.6,
        )
    tail, w, base = (-0.756, 0.104, 0.588) if compact else (-0.874, 0.178, 0.61)
    path = [
        (tail + (0.019 if compact else 0.077) * (i / 30) ** 4, w * i / 30, base - 0.009 * (i / 30) ** 2)
        for i in range(-30, 31)
    ]
    v.tube('熏黑尾灯底座', path, 0.021, c.screen, n=16)
    for j in (-1, 1):
        v.tube('尾灯光带', [(x - 0.019, y, z + 0.005 * j) for x, y, z in path], 0.0038, c.red)
        v.tube('转向信号', [(x - 0.02, y, z + 0.012) for x, y, z in path if y * j > w * 0.69], 0.003, c.amber)


def _shield(v, c, compact):
    rows = (
        [
            (0.198, 0.287, 0.378, 0.116),
            (0.24, 0.281, 0.38, 0.147),
            (0.287, 0.3, 0.407, 0.16),
            (0.452, 0.388, 0.52, 0.173),
            (0.513, 0.4, 0.554, 0.175),
            (0.592, 0.388, 0.575, 0.171),
            (0.638, 0.376, 0.563, 0.166),
            (0.747, 0.335, 0.504, 0.158),
            (0.824, 0.318, 0.455, 0.14),
            (0.85, 0.32, 0.443, 0.127),
            (0.869, 0.33, 0.428, 0.078),
            (0.878, 0.344, 0.416, 0.05),
        ]
        if compact
        else [
            (0.176, 0.301, 0.404, 0.162),
            (0.214, 0.295, 0.434, 0.179),
            (0.269, 0.309, 0.457, 0.19),
            (0.413, 0.379, 0.527, 0.203),
            (0.463, 0.398, 0.57, 0.206),
            (0.489, 0.399, 0.657, 0.207),
            (0.519, 0.4, 0.707, 0.213),
            (0.584, 0.386, 0.736, 0.221),
            (0.651, 0.363, 0.72, 0.218),
            (0.762, 0.324, 0.653, 0.205),
            (0.859, 0.34, 0.542, 0.174),
            (0.899, 0.371, 0.491, 0.132),
            (0.913, 0.388, 0.474, 0.082),
        ]
    )
    power = 0.52 if compact else 0.584
    obj = _shell(v, '前围与脚挡', rows, c.paint, power=power)
    obj.data.materials.append(c.plastic)
    obj.data.materials.append(c.panel)
    for f in obj.data.polygons:
        j = f.index % 48
        if 13 <= j < 35:
            f.material_index = 1
        elif compact and min(j, 47 - j) < 8 and f.center.z + obj.location.z < 0.706:
            f.material_index = 2
    rings = [_ring(row, power) for row in rounded(rows, 2)]
    for s in (-1, 1):
        v.tube('腿挡压边', [r[13 * s] for r in rings], 0.004, c.seal)
        v.tube(
            '前围饰条',
            [r[(8 if compact else 9) * s] for r in rings[6:-8]],
            0.0028,
            c.chrome if not compact else c.plastic,
        )
        at = Surface(obj, (0.33, 0.08 * s, 0.687), (0, -1, 0), (0, 0, 1))
        p = at.point(0, 0)
        if s > 0:
            # Weatherproof accessory socket.
            v.rod(
                '防水充电盖',
                p + Vector((0.01, 0, 0)),
                p - Vector((0.015, 0, 0)),
                0.019,
                c.panel,
                32,
                bevel=0.002,
            )
            v.box('扣手', p - Vector((0.016, 0, 0.006)), (0.009, 0.018, 0.007), c.soft, 0.002)
        else:
            for i, (r, mat) in enumerate([(0.03, c.seal), (0.026, c.mill), (0.022, c.plastic)]):
                v.rod(
                    '点火旋钮',
                    p + Vector((0.009, 0, 0)),
                    p - Vector((0.013 + i * 0.003, 0, 0)),
                    r,
                    mat,
                    32,
                    bevel=0.001,
                )
            v.box('把手', p - Vector((0.022, 0, 0)), (0.013, 0.011, 0.035), c.panel, 0.004, (0.44, 0, 0))
        path = [
            (-0.063, -0.042),
            (-0.064, -0.153),
            (-0.053, -0.169),
            (0.042, -0.169),
            (0.058, -0.147),
            (0.058, -0.051),
            (0.043, -0.042),
            (-0.063, -0.042),
        ]
        v.tube('前储物盖接缝', [at.point(u, w, 0.0003) for u, w in rounded(path, 3)], 0.0016, c.seal)
        _stud(v, c, at.point(0, 0.079), (-1, 0, 0), 0.005)
    if compact:
        _shell(
            v,
            '转向锁盖板',
            [
                (0.701, 0.476, 0.515, 0.048),
                (0.726, 0.452, 0.536, 0.077),
                (0.815, 0.402, 0.484, 0.082),
                (0.847, 0.37, 0.455, 0.076),
                (0.863, 0.367, 0.421, 0.052),
            ],
            c.plastic,
            power=0.64,
        )
        v.rod('轴锁盖', (0.484, 0, 0.778), (0.521, 0, 0.793), 0.029, c.seal, 48, bevel=0.003)
        v.rod('铝饰环', (0.502, 0, 0.785), (0.523, 0, 0.795), 0.024, c.patina, 48, bevel=0.002)
        v.rod('锁芯', (0.518, 0, 0.793), (0.525, 0, 0.796), 0.019, c.screen, 48)
        for r, a, b, mat in [
            (0.093, 0.51, 0.584, c.plastic),
            (0.083, 0.58, 0.59, c.patina),
            (0.081, 0.587, 0.594, c.seal),
            (0.073, 0.59, 0.596, c.screen),
            (0.044, 0.595, 0.599, c.chrome),
            (0.041, 0.597, 0.601, c.seal),
            (0.033, 0.599, 0.604, c.lens),
            (0.019, 0.603, 0.606, c.lamp),
        ]:
            v.rod('透镜组', (a, 0, 0.596), (b, 0, 0.596), r, mat, 64, bevel=0.001)
        for r, t, mat in [(0.074, 0.003, c.chrome), (0.063, 0.007, c.lamp), (0.051, 0.002, c.patina)]:
            v.torus('同心光圈', (0.596, 0, 0.596), r, t, mat, 'X', n=64)
        v.rod('大灯透明罩', (0.595, 0, 0.596), (0.613, 0, 0.596), 0.076, c.glass, 64, bevel=0.008)
        for j in (-1, 1):
            _line(
                v,
                '转向灯条',
                [(0.562, j * 0.106, 0.555), (0.566, j * 0.114, 0.586), (0.561, j * 0.12, 0.634)],
                0.005,
                c.amber,
            )
    else:
        _shell(
            v,
            '灯具饰框',
            [
                (0.536, 0.639, 0.721, 0.16),
                (0.556, 0.642, 0.753, 0.194),
                (0.584, 0.655, 0.761, 0.198),
                (0.641, 0.63, 0.744, 0.193),
                (0.665, 0.622, 0.719, 0.169),
            ],
            c.seal,
            power=0.43,
        )
        _shell(
            v,
            '矩阵内衬',
            [
                (0.554, 0.694, 0.751, 0.157),
                (0.576, 0.695, 0.769, 0.183),
                (0.632, 0.677, 0.75, 0.181),
                (0.65, 0.671, 0.737, 0.163),
            ],
            c.screen,
            power=0.46,
        )
        for i in range(6):
            y = (i - 2.5) * 0.047
            x = 0.76 - 0.008 * (y / 0.118) ** 4
            for r, dx, m in [
                (0.019, 0.002, c.patina),
                (0.017, 0.004, c.chrome),
                (0.014, 0.006, c.screen),
                (0.012, 0.009, c.lens),
                (0.006, 0.011, c.lamp),
            ]:
                v.rod('LED 投射镜组', (x - 0.013, y, 0.614), (x + dx, y, 0.614), r, m, 32, bevel=0.0013)
        _shell(
            v,
            '大灯玻璃',
            [
                (0.56, 0.719, 0.757, 0.151),
                (0.578, 0.72, 0.785, 0.178),
                (0.607, 0.701, 0.786, 0.19),
                (0.643, 0.69, 0.768, 0.182),
                (0.651, 0.68, 0.74, 0.153),
            ],
            c.glass,
            power=0.456,
        )
        v.tube(
            '水平光带',
            [
                (0.773 - 0.023 * (i / 24) ** 4, 0.0069 * i, 0.581 + 0.004 * (i / 24) ** 2)
                for i in range(-24, 25)
            ],
            0.0049,
            c.lamp,
            n=14,
        )
        v.tube(
            '灯眉亮边',
            [
                (0.739 - 0.047 * (i / 24) ** 4, 0.0073 * i, 0.646 - 0.009 * (i / 24) ** 2)
                for i in range(-24, 25)
            ],
            0.003,
            c.chrome,
        )
        for s in (-1, 1):
            v.tube('前转向信号', [(0.751, s * y, 0.622) for y in (0.142, 0.152, 0.163)], 0.005, c.amber)
        p = Surface(obj, (0.607, 0, 0.814), (0, 1, 0), (-1, 0, 1)).point(0, 0)
        for j, (r, mat) in enumerate([(0.021, c.chrome), (0.017, c.seal)]):
            v.rod(
                '前脸徽章',
                p - Vector((0.005, 0, 0.005)),
                p + Vector((0.002 + j * 0.001, 0, 0.002 + j * 0.001)),
                r,
                mat,
                40,
                bevel=0.001,
            )
        for j in (-1, 0, 1):
            v.rod(
                '金属嵌条',
                p + Vector((0, 0.006 * j, 0.009)),
                p + Vector((0.009, 0.006 * j, 0)),
                0.0017,
                c.mill,
            )


def _wheel_wells(v, c, compact):
    """Cut through the inner guard and undertray, allowing for the fork sweep."""

    def cut(prefixes, cutter):
        panels = [ob for ob in v.collection.objects if ob.name.startswith(prefixes)]
        try:
            for panel in panels:
                if c.plastic not in list(panel.data.materials):
                    panel.data.materials.append(c.plastic)
                index = list(panel.data.materials).index(c.plastic)
                cutter.data.materials.clear()
                for mat in panel.data.materials:
                    cutter.data.materials.append(mat)
                for f in cutter.data.polygons:
                    f.material_index = index
                    f.use_smooth = False
                mod = panel.modifiers.new('轮拱内衬', 'BOOLEAN')
                mod.operation = 'DIFFERENCE'
                mod.object = cutter
                mod.solver = 'EXACT'
                evaluated = panel.evaluated_get(bpy.context.evaluated_depsgraph_get())
                mesh = bpy.data.meshes.new_from_object(evaluated)
                panel.modifiers.remove(mod)
                old = panel.data
                panel.data = mesh
                bpy.data.meshes.remove(old)
        finally:
            mesh = cutter.data
            bpy.data.objects.remove(cutter, do_unlink=True)
            bpy.data.meshes.remove(mesh)

    def recess(prefixes, x, r, width, reach):
        cut(prefixes, v.rod('轮拱净空', (x, -width, r), (x, width, r), reach, c.plastic, n=64))

    if compact:
        recess(('前围与脚挡', '底仓上框', '下护板', '踏板防滑橡胶'), 0.604, 0.206, 0.115, 0.269)
        pos, size = (0.512, 0, 0.405), (0.196, 0.278, 0.21)
    else:
        recess(('前围与脚挡',), 0.7106, 0.2224, 0.131, 0.291)
        recess(('座下侧围',), -0.6454, 0.2364, 0.105, 0.282)
        pos, size = (0.607, 0, 0.428), (0.231, 0.328, 0.196)
    cut(('前围与脚挡',), v.box('联板回转空间', pos, size, c.plastic, 0.014))


def build_b(v):
    c = _finish(v, True)
    steer = v.group('B 系列转向柱', (0.452, 0, 0.591), kind='steer')
    wheel(v, c, 0.604, 0.206, 0.1524, 0.039, 0.090, steer)
    wheel(v, c, -0.521, 0.1905, 0.127, 0.044, 0.0775, None)
    rear(v, c, -0.521, 0.1905, True)
    _bars(v, c, True, steer)
    _deck(v, c, True)
    _back(v, c, True)
    _shield(v, c, True)
    _wheel_wells(v, c, True)


def build_e(v):
    c = _finish(v, False)
    steer = v.group('E 系列转向柱', (0.538, 0, 0.615), kind='steer')
    wheel(v, c, 0.7106, 0.2224, 0.1524, 0.05, 0.11, steer)
    wheel(v, c, -0.6454, 0.2364, 0.1524, 0.06, 0.09, None)
    rear(v, c, -0.6454, 0.2364, False)
    _bars(v, c, False, steer)
    _deck(v, c, False)
    _back(v, c, False)
    _shield(v, c, False)
    _wheel_wells(v, c, False)

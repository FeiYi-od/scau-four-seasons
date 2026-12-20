# SPDX-License-Identifier: MIT
"""Rolling gear and suspension for the two Segway reference models."""

from math import cos, pi, sin, tau

from mathutils import Vector

from .road_parts import rotor


def _tyre(v, c, x, r, rim, w, wheel):
    """Rounded crown with recessed directional grooves, two drainage ribs and sidewall lips."""
    half = [
        (0.76, rim - 0.004, 0, 0),
        (0.899, rim + 0.004, 0, 0),
        (0.965, rim + 0.012, 0, 0),
        (1, (r + rim) * 0.5, 0, 0),
        (0.985, r - 0.025, 0, 0.54),
        (0.938, r - 0.018, 0.0024, 0.53),
        (0.841, r - 0.011, 0.0032, 0.48),
        (0.655, r - 0.0052, 0.0036, 0.329),
        (0.543, r - 0.0035, 0.0036, 0.278),
        (0.428, r - 0.0022, 0.0033, 0.119),
        (0.368, r - 0.0016, 0.0024, 0.075),
        (0.329, r - 0.0045, 0, 0.04),
        (0.287, r - 0.004, 0, 0.014),
        (0.258, r - 0.00085, 0, 0),
        (0.107, r, 0, 0),
    ]
    section = [(-u, d, h, a) for u, d, h, a in half] + half[::-1]
    pts, faces = [], []
    groove = [
        (0, 1),
        (0.039, 1),
        (0.077, 0.17),
        (0.112, 0),
        (0.28, 0),
        (0.46, 0),
        (0.61, 0),
        (0.784, 0),
        (0.895, 0),
        (0.929, 0.12),
        (0.964, 1),
    ]
    count, n, m = 32, len(groove), len(section)
    # Leave the continuous crown on the exact tyre radius for wheel-ground contact.
    for i in range(count * n):
        u, amount = groove[i % n]
        t = (i // n + u) * tau / count
        for j, (q, rad, depth, offset) in enumerate(section):
            a = t + offset * tau / count
            rho = rad - depth * amount
            pts.append((x + rho * cos(a), w * q, r + rho * sin(a)))
            k, h, b = i * m, ((i + 1) % (count * n)) * m, (j + 1) % m
            faces.append((k + j, k + b, h + b, h + j))
    v.mesh('摩托车真空胎 · V 形排水槽', pts, faces, c.rubber, wheel, smooth=True)
    for s in (-1, 1):
        for q, rad, thick in [
            (0.971, rim + 0.013, 0.00085),
            (0.995, (rim + r) * 0.5, 0.00064),
            (0.986, r - 0.025, 0.00061),
        ]:
            v.torus('胎侧合模线', (x, q * w * s, r), rad, thick, c.rubber, parent=wheel, n=80, m=5)
        for i in range(8):
            a = (i + 0.5) * tau / 8
            v.tube(
                '三角磨耗指示',
                [
                    (x + d * cos(a + t), s * w * 0.999, r + d * sin(a + t))
                    for d, t in [
                        ((r + rim) * 0.5, -0.013),
                        ((r + rim) * 0.5 + 0.004, 0),
                        ((r + rim) * 0.5, 0.013),
                    ]
                ],
                0.00065,
                c.rubber,
                wheel,
                n=5,
                cyclic=True,
            )


def _spoke(v, c, x, r, rim, a, sign, wheel):
    """Tapered cast spoke with a narrow trailing flange and a machined face."""
    pts, faces = [], []
    section = [(-0.63, -1), (0.57, -1), (1, -0.6), (1, 0.72), (0.58, 1), (-0.69, 1), (-1, 0.61), (-1, -0.54)]
    for i, (rad, sweep, half, side) in enumerate(
        [
            (0.024, 0, 0.013, 0.021),
            (0.06, 0.025 * sign, 0.011, 0.017),
            (0.091, 0.11 * sign, 0.007, 0.011),
            (rim - 0.029, 0.169 * sign, 0.0066, 0.014),
            (rim - 0.009, 0.182 * sign, 0.009, 0.021),
        ]
    ):
        t = a + sweep
        for k, (p, q) in enumerate(section):
            pts.append((x + rad * cos(t) - p * half * sin(t), q * side, r + rad * sin(t) + p * half * cos(t)))
            if i:
                b, d = i * 8 + k, i * 8 + (k + 1) % 8
                faces.append((b - 8, d - 8, d, b))
    faces.extend([tuple(range(8)), tuple(range(32, 40))])
    body = v.mesh('锥形铸辐', pts, faces, c.alloy, wheel, smooth=True)
    body.data.materials.append(c.patina)
    for face in body.data.polygons[:-2]:
        if face.index % 8 in (0, 4):
            face.material_index = 1


def _rim(v, c, x, r, rim, w, group, front):
    prof = [
        (-0.89 * w, rim + 0.005),
        (-0.85 * w, rim + 0.007),
        (0.85 * w, rim + 0.007),
        (0.89 * w, rim + 0.005),
        (0.87 * w, rim - 0.009),
        (0.58 * w, rim - 0.013),
        (0.49 * w, rim - 0.017),
        (-0.49 * w, rim - 0.017),
        (-0.58 * w, rim - 0.013),
        (-0.87 * w, rim - 0.009),
    ]
    v.wheel_profile('铸铝轮圈', (x, 0, r), prof, c.alloy, group)
    for s in (-1, 1):
        v.torus('轮缘车削面', (x, s * w * 0.872, r), rim - 0.002, 0.00145, c.mill, parent=group, n=80, m=6)
    if front:
        for i in range(5):
            for sign in (-1, 1):
                _spoke(v, c, x, r, rim, i * tau / 5, sign, group)
        v.rod(
            '气门嘴',
            (x + 0.01, -0.012, r + rim - 0.013),
            (x + 0.012, -0.026, r + rim - 0.032),
            0.0046,
            c.seal,
            12,
            group,
        )
        v.rod(
            '气嘴帽',
            (x + 0.012, -0.026, r + rim - 0.032),
            (x + 0.013, -0.03, r + rim - 0.038),
            0.0047,
            c.patina,
            8,
            group,
        )
    else:
        v.rod('轮毂电机套筒', (x, -w * 0.746, r), (x, w * 0.746, r), rim - 0.011, c.alloy, 64, group, 0.003)
        for s in (-1, 1):
            y = s * w * 0.742

            def cap(rad, a, b, mat, *, s=s, y=y):
                v.rod('轮毂电机端盖', (x, y + s * a, r), (x, y + s * b, r), rad, mat, 64, group, 0.0008)

            cap(rim - 0.022, -0.002, 0.003, c.patina)
            cap(rim - 0.026, 0.002, 0.006, c.alloy)
            cap(0.051, 0.005, 0.009, c.patina)
            cap(0.043, 0.008, 0.012, c.alloy)
            for i in range(12):
                a = (i + 0.5) * tau / 12
                dx, z = x + (rim - 0.031) * cos(a), r + (rim - 0.031) * sin(a)
                v.rod('端盖内六角', (dx, y + s * 0.004, z), (dx, y + s * 0.009, z), 0.0036, c.mill, 6, group)
                q = 0.07 if rim < 0.14 else 0.084
                v.tube(
                    '电机散热筋',
                    [
                        (x + d * cos(a + t), y + s * 0.006, r + d * sin(a + t))
                        for d, t in [(0.046, -0.08), (q, 0.025), (rim - 0.038, 0.11)]
                    ],
                    0.0025,
                    c.alloy,
                    group,
                    n=6,
                )
    v.rod('轴承套', (x, -w - 0.017, r), (x, w + 0.017, r), 0.028, c.alloy, 32, group, 0.003)
    for s in (-1, 1):
        v.rod('轴承封圈', (x, s * (w + 0.015), r), (x, s * (w + 0.019), r), 0.022, c.seal, 24, group)


def _fender(v, c, x, r, w, steer):
    pts, faces = [], []
    n, m = 48, 24
    for i in range(n + 1):
        u = i / n
        for j in range(2 * m):
            # The edge rolls down around the sidewall, the rear apron flares.
            outer = j < m
            f = (j if outer else 2 * m - 1 - j) / (m - 1)
            b = (2 * f - 1) * 1.38
            y = (w + 0.021) * sin(b) * (1 - 0.17 * max(1 - 7 * u, 0) ** 2)
            first = (0.602 if steer else 0.178) + 0.235 * abs(sin(b)) ** 4
            last = (3.121 if steer else 2.689) - 0.085 * sin(b) ** 2
            a = first + (last - first) * u
            rho = r + 0.01 + 0.025 * cos(b) + (0.004 if outer else 0)
            rho += 0.005 * max(0, u - 0.88) / 0.12
            pts.append((x + rho * cos(a), y, r + rho * sin(a)))
            if i:
                k, h = i * 2 * m + j, i * 2 * m + (j + 1) % (2 * m)
                faces.append((k - 2 * m, h - 2 * m, h, k))
    # Stitch the two skins with quads. A non-planar n-gon folds at the nose.
    for k in (0, n * 2 * m):
        for j in range(m - 1):
            a, b = k + j, k + 2 * m - 1 - j
            faces.append((a, a + 1, b - 1, b))
    obj = v.mesh(
        '弧面前泥瓦' if steer else '长尾挡泥罩',
        pts,
        faces,
        c.paint if steer else c.plastic,
        steer,
        smooth=True,
    )
    if obj.data.polygons[m // 2].normal.x < 0:
        obj.data.flip_normals()
    obj.data.materials.append(c.plastic)
    for face in obj.data.polygons:
        if face.index >= n * 2 * m:
            face.use_smooth = False
        elif face.index % (2 * m) >= m - 1:
            face.material_index = 1
    for s in (-1, 1):
        if steer:
            v.tube(
                '前挡泥板支架',
                [
                    (x - 0.43 * (r + 0.022), s * (w + 0.016), r + 0.903 * (r + 0.022)),
                    (x - 0.09, s * (w + 0.021), r + 0.217),
                    (x - 0.076, s * (w + 0.037), r + 0.191),
                    (x - 0.047, s * (w + 0.037), r + 0.118),
                ],
                0.006,
                c.patina,
                steer,
            )
        else:
            v.tube(
                '后泥瓦支撑',
                [
                    (x + 0.06, s * (w + 0.033), r),
                    (x - 0.122, s * (w + 0.034), r + 0.114),
                    (x - 0.66 * (r + 0.022), s * (w + 0.016), r + 0.751 * (r + 0.022)),
                ],
                0.006,
                c.patina,
            )


def wheel(v, c, x, r, rim, w, disc, steer):
    group = v.group('前轮毂' if steer else '驱动轮毂', (x, 0, r), steer, 'wheel')
    _tyre(v, c, x, r, rim, w, group)
    _rim(v, c, x, r, rim, w, group, steer)
    _fender(v, c, x, r, w, steer)
    y = w + 0.009
    rotor(v, x, y, r, disc, c.mill, group)
    for i in range(6):
        angle = i * tau / 6

        def pos(d, a, t, *, angle=angle):
            return (x + d * cos(angle + a), y + t, r + d * sin(angle + a))

        v.tube(
            '盘爪',
            [pos(0.019, 0, 0), pos(0.035, 0.165, 0), pos(disc - 0.025, 0.32, 0)],
            0.007,
            c.patina,
            group,
        )
        v.rod(
            '碟刹固定销',
            pos(disc - 0.024, 0.32, 0),
            pos(disc - 0.024, 0.32, 0.008),
            0.0052,
            c.alloy,
            6,
            group,
        )

    aa = 0.43

    def pad(d, u=0, t=0):
        return (x - d * cos(aa) + t * sin(aa), y + u, r + d * sin(aa) + t * cos(aa))

    ax = x - (disc - 0.002) * cos(aa)
    for depth, side in [(0.007, -0.0066), (0.015, 0.0106)]:
        v.box('制动卡钳', pad(disc - 0.001, side), (0.032, depth, 0.058), c.patina, 0.0028, (0, aa, 0), steer)
    v.box('制动卡钳桥', pad(disc + 0.009, 0.004), (0.011, 0.027, 0.048), c.patina, 0.003, (0, aa, 0), steer)
    # Fixed carrier joins the caliper to the fork or swingarm.
    for j in (-1, 1):
        v.rod(
            '制动支臂',
            pad(disc - 0.011, 0.014, j * 0.016),
            (x - 0.015, y + 0.035, r + 0.044 + j * 0.016)
            if steer
            else (x - 0.005, y + 0.036, r + 0.011 + j * 0.011),
            0.007,
            c.alloy,
            16,
            steer,
        )
    for s in (-1, 1):
        v.rod(
            '制动活塞',
            pad(disc - 0.003, 0.016, s * 0.014),
            pad(disc - 0.003, 0.026, s * 0.014),
            0.012,
            c.alloy,
            24,
            steer,
            0.002,
        )
        v.rod(
            '制动活塞螺帽',
            pad(disc - 0.003, 0.025, s * 0.014),
            pad(disc - 0.003, 0.027, s * 0.014),
            0.004,
            c.mill,
            6,
            steer,
        )
        a = w + 0.044
        for t0, t1, rad, mat, n in [
            (-0.037, 0.016, 0.012, c.patina, 20),
            (0.015, 0.018, 0.016, c.mill, 20),
            (0.017, 0.026, 0.011, c.alloy, 6),
        ]:
            v.rod('车轴与防松垫片', (x, s * (a + t0), r), (x, s * (a + t1), r), rad, mat, n, steer, 0.0006)
        if steer:

            def leg(z, *, a=a, s=s):
                return (x - (z - r) * 0.386, a * s, z)

            for z0, z1, rad, mat in [
                (-0.024, 0.03, 0.023, c.alloy),
                (0.018, 0.182, 0.02, c.alloy),
                (0.177, 0.194, 0.023, c.seal),
                (0.181, 0.187, 0.024, c.patina),
                (0.181, 0.279, 0.014, c.chrome),
                (0.249, 0.286, 0.022, c.plastic),
            ]:
                v.rod('前叉伸缩管', leg(r + z0), leg(r + z1), rad, mat, 24, steer, 0.001)
            px, _, z = leg(r + 0.119)
            if disc < 0.10:
                v.rod('反光片座', (px, s * (a + 0.015), z), (px, s * (a + 0.024), z), 0.02, c.seal, 32, steer)
                v.rod(
                    '叉侧反光片',
                    (px, s * (a + 0.023), z),
                    (px, s * (a + 0.026), z),
                    0.0175,
                    c.amber,
                    32,
                    steer,
                    0.001,
                )
            else:
                v.box(
                    '反光片座',
                    (px, s * (a + 0.016), z),
                    (0.019, 0.012, 0.079),
                    c.seal,
                    0.004,
                    (0, -0.368, 0),
                    steer,
                )
                v.box(
                    '叉侧反光片',
                    (px, s * (a + 0.023), z),
                    (0.014, 0.004, 0.073),
                    c.amber,
                    0.001,
                    (0, -0.368, 0),
                    steer,
                )
    if steer:
        v.rod(
            '方向柱',
            (x - 0.13, 0, r + 0.28),
            ((0.431 if disc < 0.10 else 0.509), 0, 0.785),
            0.018,
            c.alloy,
            24,
            steer,
        )
        v.box('联板', (x - 0.102, 0, r + 0.282), (0.052, 2 * w + 0.128, 0.024), c.alloy, 0.009, parent=steer)
        v.tube(
            '液压制动软管',
            [
                pad(disc - 0.001, 0.018, 0.019),
                (ax - 0.027, y + 0.024, r + 0.13),
                (ax - 0.029, y + 0.034, r + 0.185),
                (ax - 0.024, y + 0.056, r + 0.224),
                (x - 0.121, y + 0.038, r + 0.248),
                (x - 0.125, 0.042, r + 0.282),
            ],
            0.004,
            c.seal,
            steer,
        )
    else:
        v.tube(
            '电机线束护套',
            [
                (x, -w - 0.05, r),
                (x - 0.01, -w - 0.065, r - 0.018),
                (x + 0.03, -w - 0.073, r - 0.027),
                (x + 0.092, -w - 0.068, r - 0.014),
                (x + 0.21, -w - 0.064, r - 0.012),
                (-0.215, -0.094, 0.221),
            ],
            0.0068,
            c.seal,
        )
        v.tube(
            '后制动油管',
            [
                pad(disc - 0.001, 0.018, 0.019),
                (x - 0.05, y + 0.036, r + 0.091),
                (x + 0.042, 0.113, r + 0.048),
                (x + 0.19, 0.098, r + 0.031),
                (-0.235, 0.108, 0.244),
            ],
            0.004,
            c.seal,
        )


def rear(v, c, x, r, compact):
    for s in (-1, 1):
        y = s * (0.093 if compact else 0.108)
        center = (x - 0.231) / 2
        v.box('冲压后平叉', (center, y, r + 0.012), (-x - 0.155, 0.046, 0.073), c.alloy, 0.017, (0, -0.06, 0))
        v.box(
            '平叉嵌板',
            (center, y + 0.023 * s, r + 0.012),
            (-x - 0.23, 0.005, 0.036),
            c.plastic,
            0.002,
            (0, -0.06, 0),
        )
        for i in (0.058, 0.188):
            v.rod('平叉连接件', (x + i, y, r + 0.011), (x + i, y + s * 0.029, r + 0.011), 0.007, c.mill, 6)
        a, b = Vector((x + 0.064, y, r + 0.025)), Vector((x + 0.211, y, 0.489))
        v.rod('后液压杆', a, b, 0.012, c.chrome, 20)
        v.rod('后阻尼筒', a.lerp(b, 0.44), b, 0.017, c.alloy, 20, bevel=0.002)
        axis = (b - a).normalized()
        perp = axis.cross(Vector((0, 1, 0)))
        coil = [
            a.lerp(b, 0.136 + 0.736 * i / 162)
            + 0.023 * (sin(i * pi / 9) * perp + Vector((0, cos(i * pi / 9), 0)))
            for i in range(163)
        ]
        v.tube('后减震绕簧', coil, 0.00457, c.patina, n=9)
        for t in (0.123, 0.882):
            v.rod('簧座', a.lerp(b, t - 0.022), a.lerp(b, t + 0.022), 0.029, c.alloy, 24, bevel=0.001)
            v.torus('调节环', a.lerp(b, t), 0.028, 0.0017, c.mill, axis=axis, n=28, m=6)
    v.rod('驻车脚架', (-0.169, 0.127, 0.211), (-0.233, 0.222, 0.014), 0.009, c.alloy)
    v.box('脚撑板', (-0.233, 0.222, 0.009), (0.064, 0.032, 0.012), c.alloy, 0.004)
    v.tube(
        '驻车回位弹簧',
        [
            (
                -0.205 - 0.004 * cos(i * pi / 3),
                0.15 + 0.066 * i / 120,
                0.184 - 0.104 * i / 120 + 0.004 * sin(i * pi / 3),
            )
            for i in range(121)
        ],
        0.00151,
        c.mill,
    )
    tail = -0.81 if compact else -0.933
    top = 0.599 if compact else 0.612
    v.tube(
        '尾牌支架',
        [(tail + 0.111, 0, top), (tail + 0.056, 0, top - 0.026), (tail + 0.038, 0, 0.439)],
        0.015,
        c.plastic,
    )
    v.box('牌照托板', (tail + 0.025, 0, 0.419), (0.014, 0.188, 0.121), c.plastic, 0.006, (0, 0.25, 0))
    for s in (-1, 1):
        for z in (0.363, 0.437):
            p = (tail + 0.025 + 0.25 * (z - 0.419), s * 0.068, z)
            v.rod('车牌螺钉', p, (p[0] - 0.01, p[1], p[2]), 0.0042, c.mill, 6)
    v.box('尾反射器支架', (tail + 0.007, 0, 0.359), (0.014, 0.129, 0.029), c.seal, 0.003)
    v.box('尾反光板', (tail + 0.0015, 0, 0.359), (0.003, 0.121, 0.021), c.red, 0.001)

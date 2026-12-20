# SPDX-License-Identifier: MIT
"""Wide-track open-station electric research tractor with a compact e25G-size chassis.
https://calsave.org/wp-content/uploads/2024/03/e25G-Brochure.pdf
Original bodywork, agricultural wheels, roof, wiring and implement hardware.
"""

from math import cos, pi, sin, tau
from types import SimpleNamespace

from .utility_parts import bolt, loft, plate, projector, vented_disc


def _paint(v):
    return SimpleNamespace(
        red=v.mat('氧化铁红烤漆', '9f3027', 0.265, 0.36),
        edge=v.mat('红棕底漆', '602520', 0.31, 0.395),
        ivory=v.mat('亚麻灰面漆', 'b7b5a6', 0.36, 0.44),
        gold=v.mat('工业黄', 'c98524', 0.25, 0.38),
        tyre=v.mat('农机外胎', '212226', roughness=0.74),
        lug=v.mat('农机橡胶胎块', '2d2c2a', roughness=0.76),
        dust=v.mat('接地胎纹磨面', '403b34', roughness=0.82),
        grille=v.mat('消光黑格栅', '141618', roughness=0.53),
        seat=v.mat('耐磨皮革鞍座', '292b2c', roughness=0.53),
        iron=v.mat('磷化铸铁', '2e3639', 0.455, 0.48),
        frame=v.mat('支架黑漆', '25292c', 0.35, 0.42),
        steel=v.mat('铸铝', '606566', 0.64, 0.405),
        silver=v.mat('镀锌钢', 'a5a8a3', 0.745, 0.29),
        chrome=v.mat('镀铬', 'ced3d0', 0.86, 0.19),
        lamp=v.mat('工作灯', 'fff0ce', 0.16, 0.21, emission=0.22),
        lens=v.mat('透镜灯芯', 'f7eed5', 0.16, 0.152, emission=0.38),
        glass=v.mat('棱镜灯罩', 'd8e3e4', 0.09, 0.166, alpha=0.26),
        optic=v.mat('光学内衬', '65737e', 0.74, 0.19),
        tail=v.mat('农机尾灯', 'a81117', 0.12, 0.245, emission=0.069),
        amber=v.mat('转向灯罩', 'da680d', 0.12, 0.25, emission=0.142),
        power=v.mat('动力线束', 'c95318', roughness=0.475),
        led=v.mat('充电指示', '48c1a9', 0.12, 0.24, emission=0.3),
    )


def _wheel(v, c, x, y, r, half, front, side):
    """Turn about the kingpin first, then roll about the wheel's local Y axis."""
    center = (x, y, r)
    label = ('左' if side > 0 else '右') + ('前' if front else '后')
    steer = v.group(label + '转向节', center, kind='steer') if front else None
    wheel = v.group(label + '轮', center, parent=steer, kind='wheel')

    # The profile runs around a closed annulus, from the inner bead over the
    # tread to the opposite bead. Radius never exceeds r, even on the cleats.
    def point(a, lateral, radial):
        return (x + r * radial * sin(a), y + half * lateral, r * (1 + radial * cos(a)))

    def lathe(name, profile, mat, n=64):
        k = len(profile)
        verts = [point(i * tau / n, t, d) for i in range(n) for t, d in profile]
        faces = []
        for i in range(n):
            a, b = i * k, ((i + 1) % n) * k
            for j in range(k):
                l = (j + 1) % k
                faces.append((a + j, b + j, b + l, a + l))
        v.mesh(name, verts, faces, mat, parent=wheel, smooth=True)

    mount = 0.493 if front else 0.519
    section = [
        (0.80, mount),
        (0.87, mount + 0.03),
        (0.928, 0.599),
        (0.97, 0.65),
        (1, 0.729),
        (0.985, 0.8),
        (0.94, 0.844),
        (0.858, 0.876),
        (0.679, 0.91),
        (0.407, 0.924),
    ]
    lathe('低压农机外胎', [(-t, d) for t, d in section] + [(0, 0.93)] + section[::-1], c.tyre)
    # Stagger the chevrons along the circumference. Each tread runs across
    # the crown and wraps down the shoulder, with a worn contact chamfer.
    verts, faces, contacts = [], [], []
    count = 13 if front else 16
    stations = [
        (-0.032, 0, 0.906, 1),
        (0.142, 0.034, 0.903, 0.999),
        (0.392, 0.096, 0.901, 0.992),
        (0.692, 0.171, 0.893, 0.978),
        (0.874, 0.226, 0.832, 0.945),
        (0.963, 0.267, 0.77, 0.88),
        (0.998, 0.282, 0.715, 0.799),
    ]
    width = 8
    for i in range(count):
        for hand in (-1, 1):
            start = len(verts)
            for t, delta, low, high in stations[::hand]:
                a = pi + i * tau / count + 0.039 - delta + (pi / count if hand < 0 else 0)
                for da, d in [
                    (-0.08, low),
                    (0.078, low),
                    (0.062, high - 0.029),
                    (0.054, high - 0.009),
                    (0.039, high),
                    (-0.039, high),
                    (-0.049, high - 0.009),
                    (-0.059, high - 0.025),
                ]:
                    verts.append(point(a + da, hand * t, d))
            end = len(verts) - width
            faces.extend([tuple(range(start, start + width)), tuple(reversed(range(end, end + width)))])
            for base in range(start, end, width):
                for j in range(width):
                    a, b = base + j, base + (j + 1) % width
                    if j == 4:
                        contacts.append(len(faces))
                    faces.append((a, a + width, b + width, b))
    lugs = v.mesh('交错人字胶块', verts, faces, c.lug, parent=wheel)
    lugs.data.materials.append(c.dust)
    for index in contacts:
        lugs.data.polygons[index].material_index = 1

    radius = r * mount
    profile = [
        (-0.90, 1.008),
        (-0.899, 1.046),
        (-0.86, 1.054),
        (-0.825, 1.048),
        (-0.816, 1),
        (-0.54, 0.992),
        (-0.452, 0.949),
        (-0.29, 0.937),
        (0.29, 0.937),
        (0.452, 0.949),
        (0.54, 0.992),
        (0.816, 1),
        (0.825, 1.048),
        (0.86, 1.054),
        (0.899, 1.046),
        (0.90, 1.008),
        (0.872, 0.975),
        (0.559, 0.966),
        (0.452, 0.917),
        (0.257, 0.905),
        (-0.257, 0.905),
        (-0.452, 0.917),
        (-0.559, 0.966),
        (-0.872, 0.975),
    ]
    lathe('压制轮辋', [(a, d * mount) for a, d in profile], c.ivory)
    vented_disc(v, center, side, radius, half, 6 if front else 8, c.ivory, wheel)

    def axle(name, a, b, d, mat, n=32):
        fillet = min(0.003, 0.35 * half * (b - a))
        v.rod(
            name,
            (x, y + side * half * a, r),
            (x, y + side * half * b, r),
            radius * d,
            mat,
            n,
            wheel,
            bevel=fillet,
        )

    axle('轮边减速器', -1.15, 0.25, 0.424, c.iron)
    axle('驱动盘', 0.22, 0.447, 0.346, c.steel)
    axle('轮毂', 0.438, 0.61, 0.207, c.iron)
    axle('端盖', 0.605, 0.667, 0.167, c.steel)
    axle('轴心螺帽', 0.658, 0.727, 0.092, c.iron, 8)
    for off, d, thick in [
        (0.994, 0.727, 0.005),
        (0.976, 0.653, 0.005),
        (0.975, 0.811, 0.004),
        (0.98, 0.805, 0.003),
    ]:
        v.torus('胎侧压线', (x, y + side * half * off, r), d * r, thick * r, c.lug, parent=wheel, n=56, m=6)
    for j in range(6 if front else 8):
        a = tau * j / (6 if front else 8)
        bolt(
            v,
            x + 0.275 * radius * sin(a),
            y + side * half * 0.445,
            r + 0.275 * radius * cos(a),
            side,
            0.011 if front else 0.015,
            c.silver,
            c.iron,
            wheel,
        )
    for j in range(4):
        a = tau * j / 4 + 0.31
        bolt(
            v,
            x + 0.13 * radius * sin(a),
            y + side * half * 0.665,
            r + 0.13 * radius * cos(a),
            side,
            0.006,
            c.silver,
            c.iron,
            wheel,
        )
    v.rod(
        '气门嘴',
        point(0.19, 0.79 * side, mount * 0.981),
        point(0.19, 0.987 * side, mount * 0.914),
        0.006,
        c.tyre,
        10,
        wheel,
    )


def _chassis(v, c):
    v.box('承载梁', (0.093, 0, 0.431), (2.309, 0.354, 0.224), c.iron, 0.04)
    v.box('后桥箱', (-0.746, 0, 0.54), (0.552, 0.46, 0.47), c.iron, 0.086)
    v.box('电机减速箱', (-0.32, 0, 0.457), (0.44, 0.441, 0.276), c.steel, 0.038)
    v.rod('后桥驱动电机', (-0.608, 0, 0.473), (-0.175, 0, 0.473), 0.179, c.iron, 32)
    v.box('电池底护板', (0.47, 0, 0.377), (0.946, 0.482, 0.062), c.iron, 0.02)
    v.box('动力电池包', (0.477, 0, 0.551), (0.946, 0.476, 0.313), c.steel, 0.028)
    for x, y, r, half, front in [(-0.746, 0.536, 0.504, 0.128, False), (0.804, 0.526, 0.319, 0.085, True)]:
        v.rod('车轴', (x, -y, r), (x, y, r), 0.061 if front else 0.109, c.iron)
        for side in (-1, 1):
            _wheel(v, c, x, y * side, r, half, front, side)
            v.rod(
                '桥壳',
                (x, 0.19 * side, r),
                (x, (0.366 if front else 0.40) * side, r),
                0.065 if front else 0.128,
                c.steel,
            )
            if front:
                v.rod('转向臂', (x, 0.319 * side, r), (0.689, 0.278 * side, 0.39), 0.024, c.iron)
    v.rod('转向横拉杆', (0.689, -0.278, 0.39), (0.689, 0.278, 0.39), 0.016, c.silver)
    for s in (-1, 1):
        v.box('电池检修板', (0.48, s * 0.239, 0.586), (0.736, 0.043, 0.157), c.iron, 0.017)
        for i in range(11):
            v.box('冷却片', (0.327 + 0.045 * i, s * 0.261, 0.583), (0.016, 0.019, 0.12), c.steel, 0.005)
        for x in (0.155, 0.8):
            for z in (0.544, 0.626):
                v.rod('压板螺栓', (x, s * 0.25, z), (x, s * 0.268, z), 0.009, c.silver, 6)
        for z in (0.45, 0.49):
            v.tube(
                '高压线束',
                [
                    (-0.202, s * 0.2, z),
                    (-0.09, s * 0.27, z),
                    (0.165, s * 0.27, z),
                    (0.231, s * 0.265, z + 0.028),
                    (0.266, s * 0.237, z + 0.069),
                ],
                0.012,
                c.power,
            )
        v.box('线束卡箍', (0.064, s * 0.264, 0.47), (0.032, 0.045, 0.097), c.iron, 0.008)
    # A three-point implement hitch on the back of the gearbox.
    v.box('液压提升器', (-1.047, 0, 0.65), (0.145, 0.52, 0.21), c.steel, 0.029)
    for s in (-1, 1):
        v.rod('下拉杆', (-0.98, s * 0.20, 0.44), (-1.284, s * 0.298, 0.355), 0.031, c.iron)
        v.rod('提升臂', (-1.07, s * 0.217, 0.71), (-1.233, s * 0.244, 0.613), 0.037, c.iron)
        v.rod('拉杆套筒', (-1.231, s * 0.244, 0.635), (-1.26, s * 0.25, 0.463), 0.024, c.steel)
        v.rod('提升连杆', (-1.25, s * 0.248, 0.51), (-1.282, s * 0.272, 0.373), 0.016, c.silver)
        v.torus('挂接孔', (-1.318, s * 0.304, 0.349), 0.036, 0.016, c.steel, n=16, m=6)
    v.rod('上拉杆', (-1.09, 0, 0.671), (-1.284, 0, 0.745), 0.031, c.iron)
    v.torus('上拉杆挂接孔', (-1.318, 0, 0.754), 0.036, 0.016, c.steel, n=16, m=6)
    v.rod('动力输出轴', (-1.009, 0, 0.465), (-1.199, 0, 0.465), 0.043, c.gold)
    # Stacked ballast castings. The upper lip of each casting hooks over the cross member.
    v.box('配重托架', (1.21, 0, 0.471), (0.254, 0.613, 0.091), c.iron, 0.013)
    for j in range(-4, 5):
        y = j * 0.061
        plate(
            v,
            '配重铸块',
            [
                (1.167, 0.353),
                (1.339, 0.353),
                (1.37, 0.397),
                (1.37, 0.523),
                (1.323, 0.611),
                (1.224, 0.623),
                (1.199, 0.588),
                (1.194, 0.552),
                (1.174, 0.543),
            ],
            y,
            0.056,
            c.iron,
            bevel=0.006,
        )
        v.box('吊具插槽', (1.265, y, 0.616), (0.074, 0.025, 0.007), c.grille, 0.003)
    v.rod('配重穿销', (1.319, -0.31, 0.488), (1.319, 0.31, 0.488), 0.019, c.silver, 16)
    for s in (-1, 1):
        bolt(v, 1.319, s * 0.308, 0.488, s, 0.023, c.steel, c.iron)
        v.tube(
            '防撞立杠',
            [
                (1.126, s * 0.277, 0.432),
                (1.17, s * 0.315, 0.582),
                (1.263, s * 0.312, 0.824),
                (1.263, s * 0.282, 0.853),
                (1.263, 0, 0.853),
            ],
            0.016,
            c.frame,
            n=12,
        )
        for x in (-1.075, -1.224):
            bolt(v, x, s * 0.262, 0.605 if x < -1.2 else 0.706, s, 0.016, c.steel, c.iron)
        v.rod('液压快接座', (-1.089, s * 0.15, 0.638), (-1.185, s * 0.15, 0.638), 0.031, c.iron, 20)
        for x in (-1.151, -1.166, -1.181):
            v.rod('快接套环', (x, s * 0.15, 0.638), (x - 0.008, s * 0.15, 0.638), 0.034, c.silver, 16)
        v.rod(
            '防尘塞',
            (-1.188, s * 0.15, 0.638),
            (-1.209, s * 0.15, 0.638),
            0.027,
            c.red if s > 0 else c.gold,
            20,
        )
        v.tube(
            '液压油管',
            [
                (-1.118, s * 0.123, 0.643),
                (-1.166, s * 0.15, 0.758),
                (-1.12, s * 0.19, 0.856),
                (-1.075, s * 0.242, 0.876),
                (-0.984, s * 0.286, 0.78),
                (-0.923, s * 0.192, 0.607),
            ],
            0.011,
            c.tyre,
            n=10,
        )
        for k in range(2):
            v.tube(
                '转向油管',
                [
                    (-0.26, s * 0.19, 0.429 + k * 0.034),
                    (0.018, s * 0.23, 0.377 + k * 0.026),
                    (0.365, s * 0.24, 0.389 + k * 0.021),
                    (0.537, s * 0.254, 0.39 + k * 0.012),
                    (0.648, s * 0.194, 0.387),
                ],
                0.009,
                c.tyre,
                n=10,
            )
        v.rod('前桥转向套筒', (0.694, s * 0.078, 0.389), (0.694, s * 0.236, 0.389), 0.031, c.iron)
        v.rod('前桥转向缸', (0.694, s * 0.233, 0.389), (0.693, s * 0.273, 0.389), 0.023, c.steel)
    v.box('后输出轴罩', (-1.145, 0, 0.526), (0.177, 0.209, 0.019), c.gold, 0.005)
    for i in range(6):
        v.rod(
            '花键轴齿',
            (-1.06, 0.043 * sin(i * tau / 6), 0.465 + 0.043 * cos(i * tau / 6)),
            (-1.196, 0.043 * sin(i * tau / 6), 0.465 + 0.043 * cos(i * tau / 6)),
            0.005,
            c.iron,
            6,
        )


def _hood(v, c):
    # Low sloping bonnet stamped in two shells, with a rolled lower hem and a
    # separate dark, recessed radiator nose between the two cheek pieces.
    loft(
        v,
        '动力舱',
        [
            (-0.073, 0.695, 1.071, 0.237),
            (-0.045, 0.674, 1.136, 0.28),
            (0.116, 0.663, 1.156, 0.305),
            (0.728, 0.656, 1.124, 0.303),
            (0.967, 0.663, 1.108, 0.298),
            (1.091, 0.678, 1.073, 0.284),
            (1.135, 0.704, 1.024, 0.249),
        ],
        c.red,
        power=0.292,
    )
    loft(
        v,
        '上盖胶条',
        [
            (-0.047, 1.055, 1.141, 0.27),
            (0.047, 1.058, 1.155, 0.308),
            (0.652, 1.033, 1.132, 0.312),
            (0.96, 1.006, 1.11, 0.301),
            (1.12, 0.968, 1.071, 0.267),
        ],
        c.grille,
        power=0.31,
    )
    loft(
        v,
        '上翻舱盖',
        [
            (-0.058, 1.077, 1.144, 0.258),
            (-0.022, 1.069, 1.191, 0.298),
            (0.112, 1.063, 1.214, 0.318),
            (0.443, 1.051, 1.206, 0.32),
            (0.784, 1.036, 1.169, 0.317),
            (0.964, 1.018, 1.143, 0.312),
            (1.09, 0.996, 1.114, 0.301),
            (1.163, 0.988, 1.074, 0.273),
            (1.185, 0.986, 1.036, 0.236),
        ],
        c.red,
        power=0.424,
    )
    loft(
        v,
        '进气格栅边框',
        [
            (1.048, 0.678, 1.054, 0.26),
            (1.12, 0.691, 1.057, 0.29),
            (1.167, 0.707, 1.055, 0.28),
            (1.196, 0.719, 1.035, 0.253),
        ],
        c.frame,
        power=0.322,
    )
    v.box('格栅背衬', (1.189, 0, 0.851), (0.031, 0.461, 0.221), c.grille, 0.015)
    for i in range(-36, 37):
        y = i * 0.006
        height = 0.094 - 0.015 * (abs(y) / 0.216) ** 4
        v.rod('细格栅纵丝', (1.205, y, 0.848 - height), (1.205, y, 0.848 + height), 0.0015, c.steel, 6)
    for i in range(-14, 15):
        z = 0.848 + i * 0.006
        span = 0.219 - 0.018 * (abs(i) / 14) ** 6
        v.rod('细格栅横丝', (1.206, -span, z), (1.206, span, z), 0.0014, c.frame, 6)
    for y in (-0.193, -0.13, -0.064, 0, 0.064, 0.13, 0.193):
        v.box('格栅竖肋', (1.206, y, 0.848), (0.014, 0.009, 0.194), c.iron, 0.003, segments=2)
    for s in (-1, 1):
        y = s * 0.29
        plate(
            v,
            '侧面进气窗',
            [
                (0.556, 0.791),
                (0.566, 0.767),
                (1.046, 0.761),
                (1.087, 0.803),
                (1.091, 0.96),
                (1.063, 0.972),
                (0.741, 0.974),
            ],
            y,
            0.042,
            c.grille,
            bevel=0.008,
        )
        for k in range(16):
            x = 0.608 + 0.028 * k
            h = min(0.16, 0.04 + k * 0.023)
            plate(
                v,
                '散热格栅翅片',
                [(x, 0.781), (x + 0.009, 0.781), (x + 0.059, 0.781 + h), (x + 0.05, 0.781 + h)],
                s * 0.311,
                0.009,
                c.steel,
                bevel=0.001,
            )
        v.tube(
            '舱盖折棱',
            [
                (0.02, s * 0.297, 1.137),
                (0.126, s * 0.316, 1.119),
                (0.443, s * 0.318, 1.105),
                (0.765, s * 0.314, 1.085),
                (0.962, s * 0.309, 1.061),
                (1.103, s * 0.289, 1.031),
            ],
            0.004,
            c.edge,
            n=8,
        )
        plate(
            v,
            '细腰线',
            [(0.091, 1.014), (0.647, 0.99), (0.422, 0.972), (0.094, 0.989)],
            s * 0.303,
            0.007,
            c.ivory,
            bevel=0.001,
        )
        for x in (0.063, 0.486):
            v.box('检修搭扣', (x, s * 0.306, 0.806), (0.039, 0.022, 0.108), c.iron, 0.005)
            v.box('搭扣压柄', (x, s * 0.317, 0.799), (0.021, 0.013, 0.067), c.steel, 0.006)
            bolt(v, x, s * 0.317, 0.845, s, 0.006, c.silver, c.iron)
        v.rod('充电检修口', (0.26, s * 0.283, 0.861), (0.26, s * 0.318, 0.861), 0.082, c.frame, 40)
        v.rod(
            '充电防尘罩', (0.26, s * 0.317, 0.861), (0.26, s * 0.333, 0.861), 0.072, c.iron, 40, bevel=0.005
        )
        v.torus('密封圈', (0.26, s * 0.332, 0.861), 0.061, 0.003, c.tyre, n=40, m=6)
        v.rod('销轴', (0.218, s * 0.318, 0.941), (0.302, s * 0.318, 0.941), 0.008, c.steel)
        v.box('仓盖卡扣', (0.26, s * 0.333, 0.799), (0.037, 0.013, 0.029), c.grille, 0.004)
        v.rod('状态指示点', (0.26, s * 0.329, 0.888), (0.26, s * 0.336, 0.888), 0.006, c.led, 12)
        plate(
            v,
            '斜切灯框',
            [
                (s * 0.042, 0.932),
                (s * 0.078, 0.911),
                (s * 0.23, 0.921),
                (s * 0.274, 1.034),
                (s * 0.25, 1.055),
                (s * 0.061, 1.012),
            ],
            1.193,
            0.055,
            c.iron,
            bevel=0.011,
            cross=True,
        )
        for off, z, d in ((0.109, 0.963, 0.043), (0.208, 0.985, 0.054)):
            projector(v, 1.23, s * off, z, d, c)
        v.tube(
            '前示廓灯',
            [(1.222, s * 0.077, 1.007), (1.222, s * 0.18, 1.034), (1.222, s * 0.243, 1.045)],
            0.005,
            c.lens,
            n=8,
        )
        for z in (0.714, 0.877):
            bolt(v, 1.212 if z < 0.8 else 1.196, s * 0.239, z, 1, 0.006, c.silver, c.frame, cross=True)
    v.box('前检修板下梁', (1.189, 0, 0.711), (0.047, 0.509, 0.041), c.edge, 0.013)


def _guards(v, c):
    # Pressed steel fenders with a flat working top and a brake-folded perimeter.
    contour = [
        (-1.223, 0.798),
        (-1.176, 0.895),
        (-1.07, 1.007),
        (-0.983, 1.057),
        (-0.898, 1.078),
        (-0.59, 1.078),
        (-0.506, 1.058),
        (-0.404, 0.994),
        (-0.308, 0.889),
        (-0.245, 0.766),
    ]
    for s in (-1, 1):
        plate(
            v,
            '弯折后泥瓦',
            contour + [(x, z - 0.011) for x, z in contour[::-1]],
            s * 0.508,
            0.346,
            c.red,
            bevel=0.0015,
        )
        plate(
            v,
            '泥瓦侧裙',
            contour + [(x, z - 0.045) for x, z in contour[::-1]],
            s * 0.682,
            0.012,
            c.red,
            bevel=0.003,
        )
        plate(
            v,
            '内侧防护板',
            contour + [(-0.245, 0.582), (-1.121, 0.582)],
            s * 0.348,
            0.019,
            c.iron,
            bevel=0.007,
        )
        v.tube('卷边', [(x, s * 0.688, z - 0.044) for x, z in contour], 0.004, c.edge, n=8)
        v.box('后挡泥皮', (-1.274, s * 0.521, 0.604), (0.013, 0.281, 0.417), c.tyre, 0.005, (0, 0.229, 0))
        v.box('固定夹条', (-1.236, s * 0.521, 0.793), (0.029, 0.314, 0.04), c.iron, 0.006)
        for y in (0.422, 0.519, 0.612):
            bolt(v, -1.249, s * y, 0.793, -1, 0.007, c.silver, c.iron, cross=True)
        v.box('尾灯支架', (-1.088, s * 0.54, 1.011), (0.093, 0.227, 0.131), c.frame, 0.009)
        for i, mat in enumerate((c.tail, c.tail, c.amber)):
            y = s * (0.47 + i * 0.07)
            v.box('组合尾灯', (-1.142, y, 1.021), (0.029, 0.066, 0.082), mat, 0.009)
            for j in range(6):
                z = 0.991 + 0.011 * j
                v.rod('尾灯棱镜', (-1.157, y - 0.025, z), (-1.157, y + 0.025, z), 0.0024, mat, 6)
        v.tube(
            '乘降扶手',
            [
                (-0.801, s * 0.397, 1.076),
                (-0.801, s * 0.397, 1.184),
                (-0.781, s * 0.397, 1.214),
                (-0.749, s * 0.397, 1.217),
                (-0.539, s * 0.397, 1.192),
                (-0.509, s * 0.397, 1.176),
                (-0.503, s * 0.397, 1.054),
            ],
            0.013,
            c.frame,
            n=12,
        )
        for x in (-0.8, -0.507):
            v.box(
                '扶手支脚', (x, s * 0.397, 1.07 if x < -0.6 else 1.056), (0.061, 0.048, 0.017), c.frame, 0.005
            )
        v.box('轮眉检修盖', (-0.74, s * 0.543, 1.081), (0.244, 0.137, 0.018), c.edge, 0.008)
        for x in (-0.84, -0.638):
            v.rod('十字螺钉', (x, s * 0.545, 1.086), (x, s * 0.545, 1.093), 0.007, c.silver, 10)


def _operator(v, c):
    v.box('驾驶平台', (-0.283, 0, 0.575), (0.599, 0.815, 0.057), c.iron, 0.019)
    for s in (-1, 1):
        v.box('防滑垫', (-0.191, s * 0.297, 0.607), (0.382, 0.198, 0.015), c.tyre, 0.006)
        v.box('登车踏板', (-0.097, s * 0.486, 0.329), (0.262, 0.195, 0.039), c.steel, 0.012)
        for i in range(7):
            v.box('踏板筋', (-0.205 + i * 0.036, s * 0.487, 0.351), (0.011, 0.159, 0.009), c.iron, 0.003)
        for x in (-0.201, 0.006):
            v.rod('踏板支撑', (x, s * 0.361, 0.571), (x, s * 0.427, 0.336), 0.017, c.iron)
        v.rod('踏板臂', (-0.023, s * 0.242, 0.593), (-0.086, s * 0.242, 0.718), 0.012, c.steel)
        v.box('踏板', (-0.086, s * 0.242, 0.715), (0.059, 0.094, 0.02), c.tyre, 0.008, rot=(0, -0.48, 0))
    v.box('座架', (-0.652, 0, 0.751), (0.332, 0.326, 0.183), c.iron, 0.027)
    for x in (-0.743, -0.536):
        v.rod('座椅弹簧支座', (x, 0, 0.761), (x, 0, 0.838), 0.06, c.frame, 24)
    v.box('滑轨', (-0.647, 0, 0.834), (0.394, 0.331, 0.04), c.iron, 0.011)
    loft(
        v,
        '驾驶座',
        [
            (-0.899, 0.882, 0.953, 0.123),
            (-0.848, 0.843, 0.956, 0.21),
            (-0.744, 0.827, 0.914, 0.236),
            (-0.587, 0.832, 0.921, 0.231),
            (-0.454, 0.846, 0.953, 0.22),
            (-0.411, 0.871, 0.937, 0.19),
        ],
        c.seat,
        power=0.48,
    )
    loft(
        v,
        '靠背',
        [
            (0.871, -0.911, -0.826, 0.18),
            (0.987, -0.942, -0.792, 0.218),
            (1.094, -0.956, -0.816, 0.237),
            (1.214, -0.982, -0.876, 0.211),
            (1.265, -0.963, -0.913, 0.152),
        ],
        c.seat,
        vertical=True,
        power=0.5,
    )
    for s in (-1, 1):
        v.tube(
            '座椅缝线',
            [
                (-0.873, s * 0.19, 0.915),
                (-0.744, s * 0.234, 0.889),
                (-0.598, s * 0.229, 0.893),
                (-0.446, s * 0.211, 0.921),
            ],
            0.003,
            c.steel,
            n=6,
        )
        v.rod('靠背连接杆', (-0.82, s * 0.143, 0.83), (-0.948, s * 0.143, 1.161), 0.014, c.iron)
    for y, x, h, mat in [(0.293, -0.427, 1.039, c.red), (-0.269, -0.344, 0.954, c.gold)]:
        v.rod('操纵杆', (-0.469, y * 0.52, 0.529), (x, y, h), 0.011, c.silver)
        v.rod('手柄', (x, y, h - 0.028), (x, y, h + 0.044), 0.027, mat, bevel=0.013)
    v.box('仪表台', (-0.051, 0, 0.954), (0.181, 0.428, 0.429), c.iron, 0.054, rot=(0, 0.14, 0))
    for y in (-0.119, 0.119):
        v.rod('仪表圈', (-0.102, y, 1.074), (-0.154, y, 1.092), 0.057, c.silver, 24)
        v.rod('表盘', (-0.146, y, 1.089), (-0.157, y, 1.093), 0.049, c.grille, 24)
        v.rod('指针', (-0.16, y, 1.093), (-0.15, y + 0.021, 1.122), 0.003, c.ivory, 6)
    v.rod('转向柱', (-0.058, 0, 0.928), (-0.245, 0, 1.278), 0.032, c.iron)
    v.rod('方向盘芯', (-0.227, 0, 1.244), (-0.258, 0, 1.303), 0.043, c.tyre)
    points = [
        (-0.245 + 0.166 * cos(tau * i / 36), 0.188 * sin(tau * i / 36), 1.278 + 0.089 * cos(tau * i / 36))
        for i in range(36)
    ]
    v.tube('方向盘', points, 0.016, c.tyre, n=10, cyclic=True)
    for end in points[::12]:
        v.rod('盘辐', (-0.245, 0, 1.278), end, 0.012, c.iron)

    for y in (-0.119, 0.119):
        for j in range(14):
            a = (j - 6.5) * 0.329
            offset = 0.041 * cos(a)
            v.rod(
                '盘面刻度',
                (-0.158 + 0.345 * offset, y + 0.041 * sin(a), 1.093 + offset),
                (-0.158 + 0.312 * offset, y + 0.035 * sin(a), 1.093 + 0.035 * cos(a)),
                0.0018,
                c.ivory,
                6,
            )
    v.rod('转向柱防尘胶套', (-0.1, 0, 0.989), (-0.202, 0, 1.201), 0.052, c.tyre, 20)
    v.box('操纵台支架', (-0.374, 0.288, 0.692), (0.108, 0.106, 0.233), c.frame, 0.012)
    v.box('液压控制阀体', (-0.394, 0.278, 0.818), (0.152, 0.123, 0.139), c.steel, 0.016)
    for j in range(3):
        v.tube(
            '阀组管线',
            [
                (-0.456, 0.245 + 0.026 * j, 0.823),
                (-0.54, 0.233 + 0.026 * j, 0.77),
                (-0.561, 0.211 + 0.036 * j, 0.704),
                (-0.643, 0.172 + 0.028 * j, 0.61),
            ],
            0.008,
            c.tyre,
        )


def _canopy(v, c):
    for s in (-1, 1):
        y = s * 0.296
        v.box('防翻架底座', (-0.981, y, 0.679), (0.204, 0.142, 0.187), c.frame, 0.008)
        v.box('防翻架立柱', (-0.969, y, 1.395), (0.082, 0.063, 1.479), c.iron, 0.008, (0, -0.009, 0))
        v.box('折叠连接座', (-0.971, y, 1.376), (0.111, 0.078, 0.173), c.steel, 0.007)
        for z in (1.321, 1.435):
            v.rod('折叠销', (-0.971, s * 0.25, z), (-0.971, s * 0.346, z), 0.019, c.iron, 16)
            bolt(v, -0.971, s * 0.344, z, s, 0.014, c.silver, c.frame)
        v.tube(
            '工作灯线',
            [
                (-1.077, s * 0.212, 0.747),
                (-1.004, s * 0.31, 0.918),
                (-1.024, s * 0.316, 1.35),
                (-1.033, s * 0.316, 1.443),
                (-1.018, s * 0.316, 1.942),
                (-1.043, s * 0.317, 2.094),
            ],
            0.009,
            c.tyre,
        )
        v.rod('顶板斜撑', (-0.977, y, 1.842), (-0.461, y, 2.121), 0.018, c.frame)
        v.box('顶篷钢梁', (-0.512, y, 2.106), (1.152, 0.046, 0.045), c.frame, 0.004)
        for x, side in [(-1.053, -1), (0.042, 1)]:
            v.box('工作灯座', (x, y, 2.061), (0.076, 0.148, 0.11), c.frame, 0.013)
            v.box('灯罩', (x + side * 0.04, y, 2.056), (0.011, 0.121, 0.073), c.optic, 0.005)
            for i in range(-2, 3):
                for z in (2.042, 2.073):
                    v.rod(
                        'LED工作灯',
                        (x + side * 0.044, y + i * 0.021, z),
                        (x + side * 0.048, y + i * 0.021, z),
                        0.008,
                        c.lamp,
                        12,
                    )
        v.tube(
            '后视镜支臂',
            [
                (0.002, y, 2.113),
                (0.142, s * 0.413, 2.084),
                (0.175, s * 0.61, 1.986),
                (0.166, s * 0.631, 1.773),
            ],
            0.01,
            c.iron,
            n=10,
        )
        v.box(
            '长条镜框', (0.17, s * 0.617, 1.765), (0.045, 0.123, 0.226), c.frame, 0.02, (0, 0.032, s * 0.21)
        )
        v.box(
            '后视镜面', (0.15, s * 0.612, 1.765), (0.008, 0.106, 0.207), c.chrome, 0.003, (0, 0.032, s * 0.21)
        )
    v.box('防翻架横梁', (-0.98, 0, 2.082), (0.083, 0.638, 0.079), c.iron, 0.009)
    loft(
        v,
        '薄型遮阳篷下壳',
        [
            (2.107, -1.11, 0.09, 0.475),
            (2.127, -1.172, 0.167, 0.564),
            (2.14, -1.193, 0.19, 0.587),
            (2.148, -1.19, 0.189, 0.587),
        ],
        c.frame,
        vertical=True,
        power=0.215,
    )
    loft(
        v,
        '薄型遮阳篷上盖',
        [
            (2.147, -1.192, 0.19, 0.587),
            (2.162, -1.19, 0.188, 0.587),
            (2.176, -1.179, 0.157, 0.571),
            (2.188, -1.108, 0.104, 0.518),
            (2.196, -0.992, 0.05, 0.445),
        ],
        c.red,
        vertical=True,
        power=0.223,
    )
    for i in (-2, -1, 0, 1, 2):
        v.box('篷顶压筋', (-0.477, i * 0.185, 2.196), (0.92, 0.028, 0.019), c.red, 0.009)
    v.rod('示警灯座', (-1.059, -0.42, 2.164), (-1.059, -0.42, 2.203), 0.069, c.iron, 24, bevel=0.006)
    v.rod('频闪示警灯', (-1.059, -0.42, 2.202), (-1.059, -0.42, 2.289), 0.054, c.amber, 32, bevel=0.009)
    for z in (2.216, 2.231, 2.246, 2.261, 2.276):
        v.torus('示警灯棱纹', (-1.059, -0.42, z), 0.054, 0.002, c.amber, 'Z', n=32, m=6)


def build(v):
    c = _paint(v)
    _chassis(v, c)
    _hood(v, c)
    _guards(v, c)
    _operator(v, c)
    _canopy(v, c)

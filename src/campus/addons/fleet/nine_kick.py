# SPDX-License-Identifier: MIT
"""Reference-based standing scooters. Original geometry, no brand artwork.

Unfolded envelopes and tyre sizes from Segway's US 051501U / 051402U sheets.
Smaller dimensions are estimates from the diagrams on manual page 01.
https://support.segway.com/support_product.php?segcatid=80
https://support.segway.com/support_product.php?segcatid=87
"""

from math import atan2, cos, hypot, pi, radians, sin, tau
from types import SimpleNamespace

from .road_parts import road_tyre, rounded, skin, turned


def _paint(v, large):
    return SimpleNamespace(
        shell=v.mat('石墨灰金属漆' if large else '铁灰色烤漆', '4A4D50' if large else '545F69', 0.46, 0.3),
        trim=v.mat('护盖', '282C31' if large else '242C35', 0.18, 0.39),
        frame=v.mat('消光铝合金', '202329', 0.45, 0.37),
        steel=v.mat('精车钢', 'B7BFC6', 0.83, 0.25),
        dark=v.mat('包胶', '15181B', roughness=0.57),
        tyre=v.mat('外胎橡胶', '1D2023', roughness=0.72),
        metal=v.mat('车削精铝', '777E89', 0.72, 0.28),
        tinted=v.mat('聚碳酸酯灯罩', '6B7984', 0.12, 0.12, alpha=0.19),
        tread=v.mat('胎肩纹路', '303236', roughness=0.69),
        pad=v.mat('踏板橡胶', '34383D' if large else '20272F', roughness=0.66),
        edge=v.mat('轮缘色带', 'D39A2D' if large else 'AA4435', 0.16, 0.37),
        amber=v.mat('琥珀反光片', 'DA8D2D', roughness=0.25, emission=0.09),
        red=v.mat('尾灯', 'EE3426', roughness=0.22, emission=0.24),
        led=v.mat('仪表灯', 'C0FBFF', roughness=0.22, emission=0.64),
        glass=v.mat('仪表玻璃', '091522', 0.22, 0.16),
        glow=v.mat('氛围灯', '49A1B6', roughness=0.26, emission=0.67),
    )


def _casting(v, name, stations, mat, parent=None, *, y=0, shape=0.5):
    """Smooth a longitudinal shell (x, underside, top, half width)."""
    rows = []
    for x, a, b, width in rounded(stations):
        profile = []
        for j in range(32):
            h, z = cos(tau * j / 32), sin(tau * j / 32)
            lateral = width * h * max(1e-10, abs(h)) ** (shape - 1)
            height = (b - a) / 2 * z * max(1e-10, abs(z)) ** (shape - 1)
            profile.append((x, y + lateral, (a + b) / 2 + height))
        rows.append(profile)
    return skin(v, name, rows, mat, parent)


def _guard(v, x, r, w, c, parent):
    front = parent is not None
    rows = []
    for i in range(49):
        t = i / 48
        a = (0.826 if front else 0.078) * (1 - t) + 2.97 * t
        outer, inner = [], []
        for j in range(-8, 9):
            u = j / 8
            d = w * (1 - 0.14 * max(0, 1 - 5 * t)) * u
            angle = a + (0.18 * (1 - t) ** 6 - 0.09 * t**8) * u * u
            h = r + 0.011 + 0.01 * (1 - u * u) ** 0.56
            outer.append((x + h * cos(angle), d, r + h * sin(angle)))
            inner.append((x + (h - 0.004) * cos(angle), d, r + (h - 0.004) * sin(angle)))
        rows.append(outer + inner[::-1])
    skin(v, '前挡泥板' if front else '后挡泥板', rows, c.trim, parent)
    for i in (0, 16):
        v.tube('注塑翻边', [row[i] for row in rows], 0.0017, c.frame, parent, 6)


def _wheel(v, p, c, steering=None):
    front = steering is not None
    motor = front != p.large
    x, r, w = p.front if front else p.back, p.r, p.section
    wheel = v.group(p.name + (' 前轮' if front else ' 后轮'), (x, 0, r), steering, kind='wheel')
    center = x, 0, r
    road_tyre(v, x, r, w, 0.665 * r, c.tyre, wheel, 32 if p.large else 28)
    turned(
        v,
        '轻合金轮圈',
        center,
        [
            (-0.89 * w, 0.558 * r),
            (0.89 * w, 0.558 * r),
            (w, 0.62 * r),
            (w, 0.682 * r),
            (0.888 * w, 0.692 * r),
            (0.77 * w, 0.667 * r),
            (-0.77 * w, 0.667 * r),
            (-0.888 * w, 0.692 * r),
            (-w, 0.682 * r),
            (-w, 0.62 * r),
        ],
        c.frame,
        wheel,
    )
    v.rod('轮毂电机' if motor else '鼓刹外筒', (x, -w, r), (x, w, r), r * 0.581, c.frame, 56, wheel, 0.004)
    for s in (-1, 1):

        def cap(name, radius, depth, mat, dx=0, dz=0, n=40, *, s=s):
            v.rod(
                name,
                (x + dx, s * (w - 0.002), r + dz),
                (x + dx, s * (w + depth), r + dz),
                radius,
                mat,
                n,
                wheel,
            )

        cap('端盖', r * (0.551 if motor else 0.49), 0.003, c.trim)
        cap('轴承盖', r * 0.262, 0.006, c.frame)
        v.torus(
            '轮缘', (x, s * w, r), r * 0.649, 0.0017, c.edge if p.large else c.trim, parent=wheel, n=64, m=8
        )
        v.torus('车削倒角', (x, s * (w + 0.003), r), r * 0.45, 0.00068, c.metal, parent=wheel, n=64, m=6)
        for j in range(9):
            a = tau * j / 9
            cap('沉孔', 0.0044, 0.0036, c.dark, 0.395 * r * cos(a), 0.395 * r * sin(a), 14)
            cap('端盖螺栓', 0.0025, 0.004, c.steel, 0.395 * r * cos(a), 0.395 * r * sin(a), 6)
        for j in range(18):
            a = tau * j / 18
            if not motor:
                v.box(
                    '鼓壳散热筋',
                    (x + 0.542 * r * cos(a), s * (w + 0.001), r + 0.542 * r * sin(a)),
                    (0.143 * r, 0.005, 0.004),
                    c.trim,
                    0.001,
                    (0, 0.27 - a, 0),
                    wheel,
                    1,
                )
            else:
                v.box(
                    '电机端盖筋',
                    (x + 0.3 * r * cos(a), s * (w + 0.0035), r + 0.3 * r * sin(a)),
                    (0.084 * r, 0.003, 0.004),
                    c.frame,
                    0.0008,
                    (0, 0.32 - a, 0),
                    wheel,
                    1,
                )
    v.rod('轮轴', (x, -p.fork, r), (x, p.fork, r), 0.011, c.steel, parent=steering)
    if not motor:
        y = w + 0.011
        v.rod('鼓刹摇臂', (x, y, r), (x - 0.019, y, r + 0.041), 0.005, c.metal, 12, steering)
        v.rod(
            '鼓刹调节螺母',
            (x - 0.019, y - 0.005, r + 0.041),
            (x - 0.019, y + 0.006, r + 0.041),
            0.007,
            c.steel,
            6,
            steering,
        )
        dst = (x - 0.016, p.fork, 2 * r + 0.016) if front else (x + 0.185, p.fork, r + 0.006)
        via = (x - 0.063, p.fork, r + 0.083) if front else (x + 0.076, p.fork + 0.014, r + 0.066)
        v.tube('制动拉线', rounded([(x - 0.019, y, r + 0.041), via, dst]), 0.0032, c.dark, steering)
    _guard(v, x, r, w + 0.009, c, steering)
    if not front:
        v.box('挡泥板前座', (x + r + 0.022, 0, r + 0.021), (0.032, w * 2, 0.031), c.trim, 0.01)
        v.box('牌照挡片', (-p.length / 2 + 0.005, 0, r + 0.013), (0.01, 2 * w + 0.016, 0.079), c.trim, 0.003)
        v.box(
            '尾灯座',
            (-p.length / 2 + 0.024, 0, r + 0.067),
            (0.031, 2 * w + 0.016, 0.053),
            c.frame,
            0.014,
            (0, 0.48, 0),
        )
        v.box(
            '制动灯',
            (-p.length / 2 + 0.012, 0, r + 0.074),
            (0.012, 1.78 * w, 0.033),
            c.red,
            0.005,
            (0, 0.48, 0),
        )
        for j in range(-4, 5):
            v.box(
                '尾灯折射棱',
                (-p.length / 2 + 0.007, j * w * 0.16, r + 0.077),
                (0.003, 0.002, 0.018),
                c.tinted,
                0.0007,
                (0, 0.48, 0),
                segments=1,
            )
        v.tube(
            '折叠挂扣',
            rounded(
                [
                    (x + 0.03, 0, 2 * r + 0.013),
                    (x + 0.034, 0, 2 * r + 0.033),
                    (x + 0.059, 0, 2 * r + 0.031),
                    (x + 0.066, 0, 2 * r + 0.004),
                ]
            ),
            0.005,
            c.frame,
            n=12,
        )
    for s in (-1, 1):
        y = s * p.fork
        v.rod('轴盖', (x, y, r), (x, y + s * 0.017, r), 0.021, c.trim, 28, steering, 0.002)
        v.rod('防尘端盖', (x, y + s * 0.016, r), (x, y + s * 0.019, r), 0.014, c.dark, 24, steering)
        v.rod('锁紧螺母', (x, y + s * 0.018, r), (x, y + s * 0.022, r), 0.008, c.metal, 6, steering)
        if front:
            _casting(
                v,
                '叉腿护壳',
                [
                    (x - 0.048, 1.96 * r, 2.22 * r, 0.005),
                    (x - 0.04, 1.48 * r, 2.3 * r, 0.013),
                    (x - 0.022, 0.98 * r, 2.33 * r, 0.016),
                    (x - 0.009, 0.85 * r, 2.31 * r, 0.016),
                    (x + 0.012, 0.85 * r, 2.17 * r, 0.014),
                    (x + 0.024, 0.999 * r, 1.35 * r, 0.006),
                ],
                c.shell,
                steering,
                y=y,
                shape=0.47,
            )
            v.box(
                '前叉嵌条',
                (x - 0.009, y + s * 0.015, 1.45 * r),
                (0.021, 0.006, 0.086),
                c.trim,
                0.0025,
                (0, -0.15, 0),
                steering,
            )
            v.box(
                '叉腿反光片',
                (x - 0.009, y + s * 0.018, 1.45 * r),
                (0.014, 0.003, 0.066),
                c.amber,
                0.001,
                (0, -0.15, 0),
                steering,
            )
        else:
            _casting(
                v,
                '后摇臂' if p.large else '后叉',
                [
                    (x - 0.022, r - 0.004, r + 0.004, 0.009),
                    (x - 0.014, r - 0.021, r + 0.02, 0.014),
                    (x + 0.012, r - 0.024, r + 0.024, 0.015),
                    (x + 0.146, r - 0.018, r + 0.026, 0.015),
                    (x + 0.19, r - 0.019, r + 0.032, 0.013),
                    (x + 0.216, r - 0.014, r + 0.019, 0.009),
                ],
                c.trim if p.large else c.shell,
                y=y,
            )
            v.box('后叉反光片', (x + 0.087, y + s * 0.015, r), (0.094, 0.004, 0.009), c.amber, 0.001)
            if p.large:
                _shock(v, s * 0.067, c)
            else:
                v.rod('挡泥板支架', (x, y, r), (x - 0.08, y * 0.60, r + 0.084), 0.005, c.frame)


def _shock(v, y, c):
    """One of the two rear dampers inclined towards the deck."""
    start = (-0.393, y, 0.134)
    end = (-0.306, y, 0.215)
    v.rod('后减振芯', start, end, 0.009, c.steel)
    for x, yy, z in (start, end):
        v.rod('衬套', (x, yy - 0.018, z), (x, yy + 0.018, z), 0.017, c.frame)
        v.rod('固定螺栓', (x, yy - 0.02, z), (x, yy + 0.02, z), 0.008, c.steel, 6)
    coil = []
    for i in range(169):
        t, a = 0.115 + 0.77 * i / 168, tau * i / 24
        coil.append(
            (start[0] + 0.087 * t - 0.014 * cos(a), y + 0.02 * sin(a), start[2] + 0.081 * t + 0.015 * cos(a))
        )
    v.tube('后减振螺旋弹簧', coil, 0.0048, c.trim, n=10)
    for t in (0.11, 0.89):
        a = (start[0] + 0.087 * (t - 0.03), y, start[2] + 0.081 * (t - 0.03))
        b = (start[0] + 0.087 * (t + 0.03), y, start[2] + 0.081 * (t + 0.03))
        v.rod('预载调节环', a, b, 0.026, c.metal, 30, bevel=0.001)


def _deck(v, p, c):
    g, w = p.large, p.deck / 2
    z, high = (0.146, 0.073) if g else (0.097, 0.047)
    top = z + high / 2
    length = 0.595 if g else 0.558
    low = z - high / 2
    a, b = -0.005 - length / 2, -0.005 + length / 2
    _casting(
        v,
        '底部耐磨衬板',
        [
            (a + 0.014, low - 0.004, low + 0.006, w - 0.028),
            (a + 0.042, low - 0.007, low + 0.009, w - 0.009),
            (b - 0.058, low - 0.007, low + 0.009, w - 0.009),
            (b - 0.014, low - 0.004, low + 0.006, w - 0.024),
        ],
        c.frame,
        shape=0.31,
    )
    stations = [
        (a, low + 0.014, top - 0.014, w - 0.033),
        (a + 0.008, low + 0.004, top - 0.004, w - 0.013),
        (a + 0.031, low, top, w - 0.0015),
        (a + 0.086, low, top, w),
        (b - 0.118, low, top, w),
        (b - 0.07, low, top, w),
    ]
    if g:
        stations += [
            (b - 0.034, low + 0.001, top + 0.004, w - 0.003),
            (b - 0.014, low + 0.007, top - 0.003, w - 0.014),
            (b, low + 0.019, top - 0.013, w - 0.038),
        ]
    else:
        stations += [
            (0.237, 0.077, 0.138, 0.071),
            (0.264, 0.086, 0.159, 0.067),
            (0.281, 0.107, 0.196, 0.06),
            (0.322, 0.184, 0.271, 0.045),
            (0.359, 0.258, 0.327, 0.036),
            (0.398, 0.273, 0.33, 0.034),
        ]
    _casting(v, '脚踏主梁', stations, c.shell, shape=0.35)
    _casting(
        v,
        '可拆式防滑垫',
        [
            (a + 0.017, top, top + 0.003, w - 0.036),
            (a + 0.034, top - 0.003, top + 0.0065, w - 0.007),
            (0.11, top - 0.003, top + 0.0065, w - 0.005),
            (0.192, top - 0.003, top + 0.0065, w - 0.007),
            (0.226, top + 0.001, top + 0.004, w - 0.027),
        ],
        c.pad,
        shape=0.28,
    )
    for s in (-1, 1):
        for i in range(35):
            v.box(
                '防滑垫斜纹',
                (-0.22 + 0.012 * i, s * w * 0.485, top + 0.007),
                (0.005 if g else 0.004, w * 0.647, 0.0016),
                c.tread if g else c.pad,
                0.00055,
                (0, 0, s * (0.45 if g else -0.252)),
                segments=1,
            )
        for x in (-0.21, -0.09, 0.047, 0.153):
            v.rod(
                '防滑垫固定座',
                (x, s * w * 0.856, top + 0.004),
                (x, s * w * 0.856, top + 0.0068),
                0.0044,
                c.dark,
                12,
            )
            v.rod(
                '内六角螺丝',
                (x, s * w * 0.856, top + 0.0067),
                (x, s * w * 0.856, top + 0.0071),
                0.0026,
                c.metal,
                6,
            )
        v.tube('踏板侧缝', [(x, w * s, low + 0.015) for x in (a + 0.04, 0.18)], 0.0012, c.dark, n=6)
        if g:
            _casting(
                v,
                '弹簧上座',
                [
                    (-0.339, 0.196, 0.217, 0.013),
                    (-0.321, 0.173, 0.23, 0.021),
                    (-0.284, 0.161, 0.23, 0.023),
                    (-0.255, 0.152, 0.199, 0.024),
                    (-0.238, 0.145, 0.18, 0.016),
                ],
                c.trim,
                y=s * 0.063,
            )
            v.box('充电口' if s > 0 else '侧盖', (-0.136, s * w, z), (0.078, 0.007, 0.032), c.dark, 0.003)
            v.box('胶盖拉片', (-0.166, s * (w + 0.003), z), (0.008, 0.005, 0.021), c.trim, 0.002)
        else:
            v.box('氛围灯带', (0, s * (w - 0.002), z - 0.011), (0.422, 0.005, 0.0035), c.glow, 0.0015)
    v.box('脚撑座', (0.087, w, z - 0.01), (0.053, 0.023, 0.034), c.frame, 0.009)
    v.rod('脚撑摆销', (0.087, w, z - 0.008), (0.087, w + 0.015, z - 0.008), 0.007, c.steel, 6)
    v.rod('侧脚撑', (0.087, w, z - 0.01), (0.039, w + 0.075, 0.007), 0.008, c.frame)
    v.box('脚撑底脚', (0.039, w + 0.075, 0.006), (0.043, 0.022, 0.012), c.dark, 0.004)
    if g:
        v.rod('斜梁', (0.167, 0, 0.144), (0.405, 0, 0.416), 0.039, c.shell, 40, bevel=0.005)
        _casting(
            v,
            '踏板接头',
            [
                (0.125, 0.167, 0.181, 0.026),
                (0.163, 0.168, 0.192, 0.051),
                (0.188, 0.171, 0.214, 0.061),
                (0.226, 0.159, 0.215, 0.061),
                (0.26, 0.169, 0.205, 0.048),
                (0.274, 0.172, 0.184, 0.034),
            ],
            c.trim,
        )
        _casting(
            v,
            '前梁接座',
            [
                (0.355, 0.383, 0.417, 0.017),
                (0.379, 0.359, 0.445, 0.039),
                (0.43, 0.36, 0.451, 0.043),
                (0.455, 0.38, 0.44, 0.025),
            ],
            c.shell,
            shape=0.68,
        )
    else:
        v.box('充电口', (0.302, 0, 0.243), (0.015, 0.044, 0.053), c.dark, 0.007, (0, -0.52, 0))
        v.box('防水胶盖', (0.295, 0, 0.24), (0.008, 0.035, 0.044), c.trim, 0.003, (0, -0.52, 0))


def _console(v, p, c, steering, x, z):
    g = p.large

    def box(name, xyz, size, mat, b=0.002, angle=0):
        v.box(name, xyz, size, mat, b, (0, angle, 0), steering)

    def rod(name, a, b, r, mat, n=24):
        v.rod(name, a, b, r, mat, n, steering)

    half = p.width / 2
    rod('横把', (x, -half + 0.007, z), (x, half - 0.007, z), 0.013, c.frame)
    for s in (-1, 1):

        def grip(name, a, b, r, mat, *, s=s):
            rod(name, (x, s * (half - a), z), (x, s * (half - b), z), r, mat)

        grip('把塞', 0, 0.012, 0.0185, c.trim)
        v.torus('把塞倒边', (x, s * (half - 0.003), z), 0.0175, 0.0016, c.metal, parent=steering, n=32, m=6)
        if g:
            grip('把端方向灯', 0.005, 0.023, 0.019, c.amber)
        start = 0.021 if g else 0.01
        turned(
            v,
            '握把橡胶',
            (x, s * half, z),
            [
                (-s * d, radius)
                for d, radius in (
                    (start, 0.012),
                    (start, 0.017),
                    (start + 0.004, 0.0183),
                    (0.061, 0.019),
                    (0.124, 0.0174),
                    (0.127, 0.021),
                    (0.132, 0.021),
                    (0.134, 0.012),
                )
            ],
            c.dark,
            steering,
            n=36,
        )
        for i in range(20):
            a = tau * i / 20
            v.tube(
                '握把压筋',
                [
                    (x + r * cos(t), s * (half - d), z + r * sin(t))
                    for t, d, r in (
                        (a, 0.025, 0.018),
                        (a + 0.12, 0.061, 0.0188),
                        (a + 0.08, 0.095, 0.018),
                        (a, 0.122, 0.0174),
                    )
                ],
                0.00074,
                c.tread,
                steering,
                6,
            )
        grip('手控', 0.132, 0.162, 0.021, c.trim)
        grip('锁紧环', 0.161, 0.164, 0.019, c.metal)
    y = half - 0.145
    box('油门拨片', (x - 0.019, -y, z - 0.017), (0.044, 0.022, 0.012), c.dark, 0.005, -0.58)
    box('油门触点', (x - 0.036, -y, z - 0.028), (0.015, 0.027, 0.011), c.edge, 0.004)
    box('刹把座', (x + 0.021, y, z - 0.006), (0.055, 0.026, 0.032), c.trim, 0.007)
    rod('刹把销', (x + 0.04, y, z - 0.022), (x + 0.04, y, z + 0.013), 0.005, c.steel)
    v.tube(
        '制动手柄',
        rounded(
            [
                (x + 0.039, y, z),
                (x + 0.061, y + 0.026, z - 0.006),
                (x + 0.063, y + 0.059, z - 0.01),
                (x + 0.052, y + 0.116, z - 0.016),
            ]
        ),
        0.006,
        c.frame,
        steering,
        14,
    )
    rod('刹把包头', (x + 0.053, y + 0.112, z - 0.016), (x + 0.052, y + 0.12, z - 0.016), 0.007, c.trim)
    v.tube(
        '车把线束',
        rounded(
            [
                (x + 0.036, y, z - 0.008),
                (x + 0.057, y - 0.025, z - 0.033),
                (x + 0.054, 0.019, z - 0.052),
                (x + 0.005, 0, z - 0.064),
            ]
        ),
        0.0032,
        c.dark,
        steering,
    )
    if g:
        box('转向灯开关', (x - 0.016, y, z), (0.018, 0.028, 0.016), c.dark, 0.004)
        box('电喇叭按钮', (x - 0.023, y, z - 0.014), (0.009, 0.013, 0.012), c.edge, 0.003)
    else:
        rod('车铃座', (x, y, z + 0.01), (x, y, z + 0.031), 0.005, c.frame)
        v.rod('车铃', (x, y, z + 0.022), (x, y, z + 0.036), 0.02, c.trim, 32, steering, 0.006)
        rod('铃盖螺栓', (x, y, z + 0.036), (x, y, z + 0.038), 0.0035, c.steel, 8)
        box('铃拨', (x - 0.019, y, z + 0.022), (0.021, 0.008, 0.007), c.dark)
    # The E2 has a flared cockpit and a 2.8 inch landscape display tilted by 25 degrees.
    a = radians(16 if g else 25)
    u, w = (0.101, 0.054) if g else (0.061, 0.108)
    cx = x if g else x + 0.015
    cz = p.height - (0.02171 if g else 0.02035) - u * sin(a) / 2

    def display(name, dx, dy, h, size, mat, bevel):
        box(name, (cx + dx * cos(a) - h * sin(a), dy, cz + dx * sin(a) + h * cos(a)), size, mat, bevel, -a)

    display('仪表台', 0, 0, -0.005, (u + 0.02, w + 0.015, 0.051), c.trim, 0.019)
    display('密封胶圈', 0, 0, 0.018, (u + 0.005, w + 0.004, 0.006), c.frame, 0.002)
    display('仪表玻璃', 0, 0, 0.021, (u, w, 0.004), c.glass, 0.0015)
    for s in (-1, 1):
        dx, dy = (0.01, 0) if g else (0.004, 0.021)
        display('数字', dx + 0.011 * s, dy, 0.0234, (0.002, 0.013, 0.001), c.led, 0.0003)
        display('数字', dx, dy + 0.0065 * s, 0.0234, (0.02, 0.002, 0.001), c.led, 0.0003)
    for i in range(5):
        display(
            '剩余电量',
            -0.018 if g else 0.005,
            (i - 2) * 0.006 - (0 if g else 0.021),
            0.0234,
            (0.005, 0.004, 0.001),
            c.glow,
            0.0003,
        )
    display('电源键', -0.033 if g else -0.017, 0, 0.0237, (0.009, 0.012, 0.002), c.pad, 0.0006)
    if not g:
        box('外扩把立', (x + 0.01, 0, z - 0.016), (0.073, 0.107, 0.056), c.shell, 0.019, -0.2)
    _casting(
        v,
        '灯舱',
        [
            (x + 0.012, z - 0.044, z + 0.017, 0.023),
            (x + 0.043, z - 0.043, z + 0.022, 0.039),
            (x + 0.064, z - 0.034, z + 0.017, 0.035),
            (x + 0.069, z - 0.029, z + 0.011, 0.03),
        ],
        c.shell,
        steering,
        shape=0.55,
    )
    box('灯碗', (x + 0.068, 0, z - 0.009), (0.008, 0.056, 0.031), c.frame, 0.003)
    for s in (-1, 1):
        origin = (x + 0.071, s * 0.012, z - 0.009)
        v.torus('投影镜圈', origin, 0.0109, 0.0015, c.steel, 'X', steering, 28, 6)
        turned(
            v,
            '前照灯',
            origin,
            [(-0.003, 0.0003), (-0.003, 0.01), (0.001, 0.01), (0.004, 0.007), (0.005, 0.0003)],
            c.led,
            steering,
            axis='X',
            n=32,
        )
    box('灯罩', (x + 0.075, 0, z - 0.009), (0.006, 0.053, 0.028), c.tinted, 0.002)


def _build(v, large):
    p = (
        SimpleNamespace(
            name='MAX G2',
            length=1.210,
            width=0.570,
            height=1.264,
            r=0.127,
            section=0.032,
            deck=0.180,
            pivot=0.445,
            fork=0.058,
            neck=0.414,
            bar=0.262,
        )
        if large
        else SimpleNamespace(
            name='E2 Plus',
            length=1.070,
            width=0.445,
            height=1.140,
            r=0.10287,
            section=0.026,
            deck=0.149,
            pivot=0.399,
            fork=0.05,
            neck=0.305,
            bar=0.206,
        )
    )
    p.large = large
    p.front = p.length / 2 - p.r
    p.back = -p.front + 0.026
    x, z, c = p.pivot, p.neck, _paint(v, large)
    steering = v.group(p.name + ' 转向', (x, 0, z), kind='steer')
    _wheel(v, p, c, steering)
    _wheel(v, p, c)
    _deck(v, p, c)
    bridge = 2 * p.r + 0.032
    _casting(
        v,
        '下联板',
        [
            (p.front - 0.058, bridge - 0.008, bridge + 0.006, p.fork - 0.008),
            (p.front - 0.045, bridge - 0.017, bridge + 0.014, p.fork + 0.013),
            (p.front - 0.003, bridge - 0.018, bridge + 0.015, p.fork + 0.014),
            (p.front + 0.008, bridge - 0.008, bridge + 0.005, p.fork - 0.008),
        ],
        c.shell,
        steering,
    )
    turned(
        v,
        '头管',
        (x, 0, z),
        [
            (-0.047, 0.023),
            (-0.047, 0.033),
            (-0.042, 0.041),
            (-0.025, 0.043),
            (0.028, 0.042),
            (0.039, 0.039),
            (0.041, 0.034),
            (0.041, 0.024),
        ],
        c.shell,
        axis='Z',
        n=44,
    )
    for h in (-0.047, 0.041):
        v.torus('转向密封圈', (x, 0, z + h), 0.032, 0.0032, c.dark, 'Z', n=36, m=8)
    v.rod('转向柱', (x, 0, bridge), (x, 0, z + 0.067), 0.022, c.steel, 28, steering)
    if large:
        for i in range(7):
            v.torus(
                '液压前减振防尘套',
                (x, 0, bridge + 0.017 + i * 0.008),
                0.028,
                0.0056,
                c.dark,
                axis='Z',
                parent=steering,
                n=32,
                m=8,
            )
        v.rod('前减振套筒', (x, 0, bridge + 0.011), (x, 0, z - 0.035), 0.027, c.frame, 28, steering)
    hinge, bar_z = z + 0.059, p.height - 0.049
    start, end = (x, 0, hinge), (p.bar, 0, bar_z)
    length = hypot(x - p.bar, bar_z - hinge)
    angle = -atan2(x - p.bar, bar_z - hinge)

    def point(t):
        return (x + t * sin(angle), 0, hinge + t * cos(angle))

    v.rod('折叠座', (x, 0, z + 0.037), (x, 0, hinge + 0.015), 0.04, c.frame, 32, steering, 0.004)
    v.rod('立杆', start, end, 0.029 if large else 0.025, c.shell, 56, steering)
    for a, b, r, mat in (
        (0, 0.043, 0.036, c.trim),
        (0.045, 0.062, 0.033, c.frame),
        (length - 0.068, length + 0.005, 0.034, c.trim),
    ):
        v.rod('锁环', point(a), point(b), r, mat, 28, steering, 0.002)
    v.rod('折叠销', (x - 0.033, -0.039, hinge), (x - 0.033, 0.039, hinge), 0.011, c.steel, 18, steering)
    v.box(
        '快拆扣',
        (x + 0.026, 0, hinge + 0.044),
        (0.016, 0.028, 0.106),
        c.frame,
        0.007,
        (0, angle, 0),
        steering,
    )
    v.box(
        '保险按钮',
        (x + 0.029, 0, hinge + 0.074),
        (0.009, 0.018, 0.021),
        c.edge,
        0.003,
        (0, angle, 0),
        steering,
    )
    for s in (-1, 1):
        v.rod(
            '锁扣支耳',
            (x + 0.032, s * 0.011, hinge + 0.019),
            (x + 0.032, s * 0.02, hinge + 0.019),
            0.014,
            c.trim,
            24,
            steering,
            0.002,
        )
        v.rod(
            '保险销',
            (x + 0.032, s * 0.018, hinge + 0.019),
            (x + 0.032, s * 0.024, hinge + 0.019),
            0.006,
            c.steel,
            6,
            steering,
        )
        for j in range(2):
            xx, _, zz = point(length - 0.027 - 0.021 * j)
            v.rod('把立锁紧螺栓', (xx, 0.032 * s, zz), (xx, 0.036 * s, zz), 0.005, c.metal, 6, steering)
    for j in range(4):
        v.box(
            '锁扣防滑棱',
            (x + 0.034 - j * 0.0011, 0, hinge + 0.045 + j * 0.004),
            (0.003, 0.023, 0.002),
            c.trim,
            0.0008,
            (0, angle, 0),
            steering,
            1,
        )
    rx, _, rz = point(length - 0.143)
    v.box(
        '前反光片',
        (rx + 0.026, 0, rz + 0.005),
        (0.009, 0.028, 0.063),
        c.steel,
        0.004,
        (0, angle, 0),
        steering,
    )
    if large:
        px, _, pz = point(0.211)
        for s in (-1, 1):
            v.rod('侧反光片', (px, s * 0.024, pz), (px, s * 0.032, pz), 0.021, c.amber, 32, steering)
    # The cable enters the fixed frame. Keep both ends near the steering axis.
    for s in (-1, 1):
        pts = []
        for j in range(25):
            f = j / 24
            pts.append(
                (
                    x - 0.025 - 0.092 * sin(pi * f) - 0.061 * f,
                    s * (0.017 + 0.011 * f),
                    hinge + 0.023 - 0.15 * f,
                )
            )
        v.tube('控制线', pts, 0.003, c.dark)
        for i in range(3):
            v.rod('橡胶护线套', pts[i], pts[i + 1], 0.005 - i * 0.0006, c.dark, 12)
    _console(v, p, c, steering, p.bar, bar_z)


def build_max(v):
    _build(v, True)


def build_city(v):
    _build(v, False)

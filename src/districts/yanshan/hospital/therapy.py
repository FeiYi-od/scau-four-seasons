# SPDX-License-Identifier: GPL-3.0-only
"""三楼西侧针灸理疗科家具与隔帘。调用 lobby.build() 后调用 build()。
局部坐标 x ±3.8，y 0..6.9，z 0..3.15。门在 y=0，后窗位于 +y。
校医院照片可辨蓝帘、灰毯、白枕、双头灯、实木椅及设备带。
家具规格、床位数量、隔帘位置和车架构造为示意，未按医疗设计图纸复建。
"""

from math import copysign, cos, sin, tau

import bpy
from mathutils import Vector

import lobby

CREDIT = "https://xyy.scau.edu.cn/2025/0513/c44a408812/page.htm"
WEST = "https://xyy.scau.edu.cn/2025/0708/c39a413509/page.htm"
VIEWS = {
    "therapy": ((-0.28, 0.39, 1.53), (1.12, 3.49, 1.25), 21),
    "therapy_close": ((0.50, 1.15, 1.37), (2.72, 2.18, 1.0), 37),
}


class Piece(lobby.Part):
    def __init__(self, name):
        super().__init__(name, 0)
        self.smooth = []

    def fabric(self, p, f, m):
        self.smooth.append((len(self.faces), len(self.faces) + len(f)))
        self.add(p, f, m)

    def finish(self):
        o = super().finish()
        o.name = o.data.name = "针灸理疗 / " + self.label
        for l, h in self.smooth:
            for i in range(l, h):
                o.data.polygons[i].use_smooth = True
        return o


def _palette():
    m = lobby.material
    lobby.M.update(
        {
            "tx_blue": m("天蓝隔帘", 0xBBDEEF, 0.79, noise=(0x93C3DF, (156, 156, 105), 0.00036)),
            "tx_band": m("蓝帘包边", 0x81B0CB, 0.74),
            "tx_top": m("帘头透光织物", 0xE3F2F6, 0.83),
            "tx_sheet": m("浅灰绗缝棉", 0xC5BBB0, 0.91, noise=(0xA9988B, (67, 75, 86), 0.00072)),
            "tx_seam": m("灰毯压线", 0x998B80, 0.84),
            "tx_linen": m("乳白毛巾", 0xFFFCF2, 0.86, noise=(0xE3DFD5, (187, 166, 135), 0.00062)),
            "tx_walnut": m("深色实木", 0x905335, 0.44, noise=(0x5C341F, (45, 46, 1.6), 0.0003)),
            "tx_mint": m("理疗车", 0x67B3BA, 0.4, 0.09),
            "tx_brass": m("气体插座", 0xEFBA4D, 0.38, 0.25),
            "tx_coil": m("理疗灯芯", 0xF2BA79, 0.5, 0.13),
            "tx_mirror": m("灯罩反光面", 0xEFEAE5, 0.25, 0.64),
            "tx_brown": m("瓶体", 0x8E5431, 0.27),
        }
    )
    for key in ("tx_blue", "tx_linen", "tx_sheet", "tx_top"):
        n = lobby.M[key].node_tree.nodes.get("Principled BSDF")
        if n and n.inputs.get("Sheen Weight"):
            n.inputs["Sheen Weight"].default_value = 0.22


def _mesh_grid(nx, ny):
    return [
        (j * nx + i, j * nx + i + 1, (j + 1) * nx + i + 1, (j + 1) * nx + i)
        for j in range(ny - 1)
        for i in range(nx - 1)
    ]


def _curtain(p, a, b, folds, full=True):
    # 缓慢变化的大褶与紧束小褶叠加。首尾边收拢，布幅下缘自然下垂。
    u, v = Vector(a), Vector(b)
    d = v - u
    side = Vector((-d.y, d.x, 0)).normalized()
    n = 7 * folds
    zs = [0.218, 0.262, 0.56, 1.26, 2.01, 2.33, 2.378, 2.543, 2.579]
    rows = []
    for j, z in enumerate(zs):
        layer = []
        f = (z - 0.218) / 2.36
        for i in range(n + 1):
            t = i / n
            ang = tau * t * folds + 0.15 * sin(11 * t + 2.31 * f) + 0.24 * (1 - f) * cos(8 * t)
            sway = (0.041 if full else 0.032) * (cos(ang) + 0.10 * sin(ang * 2)) * (1 + 0.19 * cos(11 * t))
            sway += (0.024 * sin(6 * t + 1.56 * f) + 0.010 * cos(17 * t)) * (1 - f)
            pos = u + d * t + side * sway
            pos.z = z - 0.027 * (1 - f) * (0.44 + 0.56 * cos(ang)) + 0.006 * sin(15 * t + f)
            layer.append(pos)
        rows.append(layer)
    for j in range(len(rows) - 1):
        key = "tx_band" if j in (0, 5, 7) else ("tx_top" if j == 6 else "tx_blue")
        p.fabric(rows[j] + rows[j + 1], _mesh_grid(n + 1, 2), key)
    for i in range(folds + 1):
        pt = u + d * (i / folds)
        x, y = pt.x, pt.y
        z = rows[-1][i * 7]
        p.bar((x, y, 2.655), z, 0.005, "alu", 6)
        p.bar((x, y, 2.617), (x, y, 2.659), 0.013, "pale", 6)


def _rails():
    for sg, side in [(1, "右"), (-1, "左")]:
        p = Piece(side + "区 · 吊顶导轨、滑轮与隔位帘")
        x = sg * 1.095
        p.box(x, 3.44, 2.682, 0.038, 6.0, 0.053, "pale")
        p.box(x, 3.44, 2.653, 0.013, 5.992, 0.006, "alu")
        p.box(sg * 2.354, 3.384, 2.682, 2.48, 0.038, 0.053, "pale")
        p.box(sg * 2.354, 3.384, 2.653, 2.48, 0.013, 0.006, "alu")
        for X, Y in [
            (x, 0.48),
            (x, 1.96),
            (x, 3.384),
            (x, 4.92),
            (x, 6.41),
            (sg * 2.44, 3.384),
            (sg * 3.55, 3.384),
        ]:
            p.bar((X, Y, 2.677), (X, Y, 3.14), 0.011, "alu", 8)
            p.bar((X, Y, 3.116), (X, Y, 3.149), 0.033, "pale", 8)
        start = 1.76 if sg > 0 else 1.25
        _curtain(p, (sg * start, 3.384, 0), (sg * 3.59, 3.384, 0), 12 if sg > 0 else 14)
        for l, h, n in [
            (0.448, 0.842, 5),
            (3.02, 3.255, 3),
            (5.9 if sg > 0 else 4.96, 6.424, 6 if sg > 0 else 10),
        ]:
            _curtain(p, (x, l, 0), (x, h, 0), n, h - l > 0.85)
        p.finish()


def _cushion(p, x, y, z, w, d, h, key="tx_linen", spin=0):
    # 软枕缝线与角部饱满度通过截面变化控制。
    def sp(t, e):
        return copysign(abs(t) ** e, t)

    n = 24
    pts = []
    for j, (q, k) in enumerate(
        [(-1, 0.23), (-0.75, 0.76), (-0.42, 0.937), (0, 1), (0.32, 0.96), (0.74, 0.80), (0.93, 0.54), (1, 0.22)]
    ):
        for i in range(n):
            t = tau * i / n
            xx = w * 0.5 * k * sp(cos(t), 0.53)
            yy = d * 0.5 * k * sp(sin(t), 0.53)
            zz = h * 0.5 * q + 0.0022 * sin(7 * t + j * 0.49)
            pts.append((x + xx * cos(spin) - yy * sin(spin), y + xx * sin(spin) + yy * cos(spin), z + zz))
    faces = [
        (j * n + i, j * n + (i + 1) % n, (j + 1) * n + (i + 1) % n, (j + 1) * n + i)
        for j in range(7)
        for i in range(n)
    ]
    faces.extend([tuple(reversed(range(n))), tuple(range(7 * n, 8 * n))])
    p.fabric(pts, faces, key)


def _blanket(p, x, y, seed):
    # 每三行一道缝合沉槽，床沿过渡至垂坠下摆。
    rows = [(-0.441, 0.421), (-0.433, 0.446), (-0.425, 0.607), (-0.417, 0.639), (-0.397, 0.66)]
    rows += [(-0.371 + j * 0.742 / 16, 0.661 + 0.005 * (j % 2)) for j in range(17)]
    rows += [(0.397, 0.66), (0.417, 0.639), (0.425, 0.607), (0.433, 0.446), (0.441, 0.421)]
    n = 26
    points = []
    for oy, z in rows:
        drape = max(0, (0.65 - z) / 0.23)
        for i in range(n + 1):
            t = i / n
            u = tau * t
            ripple = 0.55 * sin(12 * u + seed) + 0.27 * sin(17 * u + 0.3) + 0.18 * cos(9 * u - oy)
            pos_y = y + oy + copysign(0.014 * ripple * drape, oy)
            pos_z = z + 0.0045 * cos(13 * u) + 0.002 * sin(11 * u + 3 * oy) + 0.009 * drape * sin(4 * u + seed)
            points.append((x + 1.982 * (t - 0.5), pos_y, pos_z))
    p.fabric(points, _mesh_grid(n + 1, len(rows)), "tx_sheet")
    # 两端床单随重力下垂，几何边线与棉毯上表面共享轮廓。
    for side in (-1, 1):
        hem = []
        for row in range(4, len(rows) - 4):
            X, Y, Z = points[row * (n + 1) + (n if side > 0 else 0)]
            shiver = 0.011 * sin(3.1 * row + seed)
            hem.extend(
                [
                    (X, Y, Z),
                    (X + side * 0.011, Y, 0.639),
                    (X + side * (0.016 + shiver), Y, 0.454 + shiver),
                    (X + side * (0.019 + shiver), Y, 0.433 + shiver),
                ]
            )
        f = _mesh_grid(4, len(rows) - 8)
        if side < 0:
            f = [tuple(reversed(k)) for k in f]
        p.fabric(hem, f, "tx_sheet")
    for l in [0, len(rows) - 2]:
        p.fabric(
            [
                Vector(points[l * (n + 1) + i]) + Vector((0, -0.001 if not l else 0.001, 0))
                for i in range(2 * (n + 1))
            ],
            _mesh_grid(n + 1, 2),
            "tx_seam",
        )


def _bed(s, y, index):
    p = Piece("%02d · 理疗床、折毯与软枕" % index)
    c = s * 2.483
    for dx in (-0.861, 0.861):
        for dy in (-0.326, 0.326):
            x, Y = c + dx, y + dy
            p.bar((x, Y, 0.001), (x, Y, 0.047), 0.039, "char", 8, 0.034)
            p.bar((x, Y, 0.044), (x, Y, 0.522), 0.028, "metal", 8, 0.03)
            p.bar((x, Y, 0.06), (x, Y, 0.085), 0.031, "pale", 8)
        p.box(c + dx, y, 0.224, 0.043, 0.66, 0.046, "metal")
    p.box(c, y, 0.225, 1.742, 0.046, 0.052, "alu")
    p.pad(c, y, 0.506, 1.99, 0.78, 0.074, 0.058, "pale")
    p.pad(c, y, 0.572, 1.948, 0.771, 0.078, 0.067, "frost")
    p.pad(c, y, 0.627, 1.943, 0.776, 0.041, 0.052, "tx_linen")
    _blanket(p, c, y, index)
    _cushion(p, s * 1.76, y, 0.732, 0.475, 0.657, 0.135, spin=0.04 * sin(index))
    p.pad(s * 3.273, y, 0.686, 0.342, 0.554, 0.037, 0.015, "tx_linen")
    p.pad(s * 3.266, y, 0.721, 0.327, 0.549, 0.034, 0.012, "tx_linen")
    for d in (-1, 1):
        p.box(s * 3.265, y + d * 0.234, 0.7385, 0.318, 0.018, 0.002, "tx_band")
    p.finish()


def _wall_strip(s, y, index):
    p = Piece("%02d · 设备带、插座及呼叫盒" % index)
    p.box(s * 3.75, y, 1.292, 0.087, 2.59, 0.188, "pale")
    for z in (1.193, 1.389):
        p.box(s * 3.752, y, z, 0.089, 2.59, 0.017, "alu")
    p.box(s * 3.704, y, 1.215, 0.006, 2.582, 0.009, "frost")
    for u, k in [(0.007, "tx_brass"), (0.177, "blue")]:
        p.bar((s * 3.708, y + u, 1.301), (s * 3.673, y + u, 1.301), 0.046, "metal", 14)
        p.bar((s * 3.672, y + u, 1.301), (s * 3.658, y + u, 1.301), 0.036, k, 12)
        p.bar((s * 3.658, y + u, 1.301), (s * 3.648, y + u, 1.301), 0.015, "char", 10)
    for pos in (-0.406, -0.271, -0.135):
        p.box(s * 3.691, y + pos, 1.295, 0.03, 0.104, 0.102, "white")
        for j in (-1, 1):
            p.box(s * 3.674, y + pos + j * 0.01, 1.302, 0.006, 0.004, 0.014, "edge")
            p.box(s * 3.674, y + pos + j * 0.011, 1.267, 0.006, 0.004, 0.015, "edge", (0.58 * j, 0, 0))
        p.box(s * 3.674, y + pos, 1.282, 0.006, 0.003, 0.012, "edge")
    p.box(s * 3.68, y + 0.606, 1.294, 0.056, 0.262, 0.153, "white")
    p.box(s * 3.648, y + 0.562, 1.306, 0.011, 0.117, 0.069, "ink")
    for z, k in [(1.334, "red"), (1.262, "green")]:
        p.bar((s * 3.651, y + 0.674, z), (s * 3.636, y + 0.674, z), 0.022, k, 9)
    p.finish()


def _chair(s, y, index):
    p = Piece("%02d · 实木靠背椅" % index)
    x = s * 3.35
    k = "tx_walnut"
    p.pad(x, y, 0.434, 0.411, 0.419, 0.048, 0.037, k)
    for f in (-1, 1):
        p.box(x + s * 0.17, y + 0.172 * f, 0.508, 0.035, 0.038, 1.014, k, (0, 0.055 * s, 0))
        p.box(x - s * 0.16, y + 0.172 * f, 0.212, 0.041, 0.038, 0.422, k, (0, 0.035 * s, 0))
        p.box(x, y + 0.172 * f, 0.177, 0.341, 0.021, 0.022, k)
    for z, d in [(0.961, 0.087), (0.557, 0.052), (0.377, 0.065)]:
        p.box(x + s * (0.17 + 0.052 * (z - 0.508)), y, z, 0.035, 0.353, d, k)
    for i in range(-2, 3):
        p.box(x + s * 0.183, y + i * 0.06, 0.739, 0.022, 0.029, 0.342, k, (0, 0.055 * s, 0))
    p.finish()


def _caster(p, x, y, r=0.042):
    p.bar((x, y, 2 * r - 0.006), (x, y, 2 * r + 0.055), 0.014, "alu", 7)
    p.bar((x, y - 0.018, r + 0.001), (x, y + 0.018, r + 0.001), r, "dark", 10)
    p.bar((x, y - 0.019, r + 0.001), (x, y + 0.019, r + 0.001), r * 0.51, "metal", 9)


def _head(p, c):
    # 灯罩内衬，双层散热网，环形绝缘圈。
    x, y, z = c
    p.bar((x, y, z + 0.122), (x, y, z + 0.174), 0.044, "black", 12, 0.032)
    p.bar((x, y, z + 0.064), (x, y, z + 0.133), 0.092, "pale", 16, 0.041)
    p.bar((x, y, z + 0.055), (x, y, z + 0.065), 0.094, "alu", 16, 0.092)
    p.bar((x, y, z + 0.033), (x, y, z + 0.056), 0.102, "tx_mirror", 16, 0.091)
    p.bar((x, y, z + 0.028), (x, y, z + 0.038), 0.077, "tx_coil", 16)
    for j in range(18):
        t = tau * j / 18
        a, b = cos(t), sin(t)
        aa, bb = cos(t + tau / 18), sin(t + tau / 18)
        p.bar((x + 0.117 * a, y + 0.117 * b, z), (x + 0.055 * a, y + 0.055 * b, z + 0.121), 0.0028, "metal", 4)
        p.bar((x + 0.117 * a, y + 0.117 * b, z), (x + 0.117 * aa, y + 0.117 * bb, z), 0.006, "dark", 5)
    for i in range(-4, 5):
        a = i * 0.022
        b = (0.116**2 - a * a) ** 0.5
        p.bar((x + a, y - b, z + 0.003), (x + a, y + b, z + 0.003), 0.00165, "metal", 4)
        p.bar((x - b, y + a, z + 0.003), (x + b, y + a, z + 0.003), 0.00165, "metal", 4)


def _light(s, y, index):
    p = Piece("%02d · 双头理疗灯与弹簧支臂" % index)
    x = s * 2.42
    cy = y + 0.895
    b = p.bar
    for i in range(5):
        t = tau * i / 5 + 0.37
        X, Y = x + 0.287 * cos(t), cy + 0.287 * sin(t)
        b((x, cy, 0.132), (X, Y, 0.093), 0.027, "pale", 7, 0.017)
        _caster(p, X, Y, 0.032)
    b((x, cy, 0.093), (x, cy, 0.171), 0.064, "grey", 10, 0.057)
    b((x, cy, 0.171), (x, cy, 0.775), 0.023, "metal", 10)
    p.pad(x, cy, 0.886, 0.166, 0.119, 0.31, 0.021, "pale")
    p.box(x, cy - 0.064, 0.933, 0.125, 0.012, 0.128, "frost")
    p.box(x, cy - 0.072, 0.957, 0.101, 0.008, 0.049, "ink")
    for k, m in enumerate(("teal", "dark", "red")):
        X = x + (k - 1) * 0.036
        b((X, cy - 0.064, 0.893), (X, cy - 0.085, 0.893), 0.0117, m, 10)
    b((x, cy, 1.03), (x, cy, 1.155), 0.023, "metal", 9)
    # 平行四边形支臂与两端铰链。双灯分别由独立支臂支撑。
    for sign in (-1, 1):
        X = x + 0.037 * sign
        hinge = [(X, cy, 1.122), (X + sign * 0.047, cy - 0.293, 1.53), (X + sign * 0.109, y + 0.105, 1.393)]
        for u, v, z in hinge:
            b((u - 0.031, v, z), (u + 0.031, v, z), 0.031, "dark", 9)
            b((u - 0.034, v, z), (u + 0.034, v, z), 0.011, "metal", 7)
        for i in (0, 1):
            q = Vector(hinge[i])
            r = Vector(hinge[i + 1])
            d = (r - q).normalized()
            e = Vector((0, d.z, -d.y))
            for sg in (-1, 1):
                off = e * 0.021 * sg
                b(q + off, r + off, 0.0077, "metal", 7)
            b(q.lerp(r, 0.142), q.lerp(r, 0.638), 0.010, "dark", 7)
            for j in range(7):
                v = q.lerp(r, 0.177 + j * 0.065)
                b(v, v + 0.005 * d, 0.0124, "alu", 6)
        u, v, z = hinge[-1]
        c = (u, y + 0.047, 1.182 if index == 1 else 1.153)
        b((u, v, z), (u, c[1], c[2] + 0.16), 0.014, "black", 8)
        _head(p, c)
    # 一束沿支架垂下的弧形电缆。
    points = [
        (x + 0.039, cy + 0.03, 1.04),
        (x + 0.091, cy + 0.087, 0.936),
        (x + 0.095, cy + 0.076, 0.517),
        (x + 0.066, cy + 0.052, 0.423),
        (x + 0.027, cy + 0.006, 0.397),
        (x + 0.013, cy, 0.41),
    ]
    for a, bp in zip(points, points[1:]):
        b(a, bp, 0.0047, "char", 5)
    p.finish()


def _cart():
    p = Piece("移动治疗车 · 不锈钢托盘、棉布和按压瓶")
    x, y = -1.64, 5.763
    for sg in (-1, 1):
        for f in (-1, 1):
            u, v = x + sg * 0.334, y + f * 0.211
            _caster(p, u, v)
            p.bar((u, v, 0.093), (u, v, 1.009), 0.0175, "metal", 9)
        for z in (0.368, 0.674, 1.007):
            p.bar((x + 0.334 * sg, y - 0.211, z), (x + 0.334 * sg, y + 0.211, z), 0.013, "metal", 8)
    for z in (0.217, 0.535, 0.89):
        p.pad(x, y, z, 0.697, 0.463, 0.047, 0.048, "tx_mint")
        p.pad(x, y, z + 0.023, 0.641, 0.398, 0.009, 0.026, "pale")
        p.bar((x - 0.331, y + 0.21, z + 0.096), (x + 0.331, y + 0.21, z + 0.096), 0.014, "metal", 8)
    p.pad(x, y, 0.783, 0.656, 0.424, 0.174, 0.028, "white")
    p.box(x, y - 0.215, 0.783, 0.594, 0.019, 0.118, "tx_mint")
    p.box(x, y - 0.231, 0.80, 0.237, 0.026, 0.023, "pale")
    p.box(x, y - 0.216, 0.621, 0.615, 0.032, 0.066, "white")
    for i in range(3):
        p.pad(x - 0.128, y, 0.269 + 0.066 * i, 0.314, 0.351, 0.062, 0.025, "tx_linen")
    for i in range(4):
        p.bar(
            (x + 0.144, y + (i - 1.5) * 0.081, 0.255),
            (x + 0.144, y + (i - 1.5) * 0.081, 0.4),
            0.037,
            "white",
            10,
        )
        p.bar(
            (x + 0.144, y + (i - 1.5) * 0.081, 0.4),
            (x + 0.144, y + (i - 1.5) * 0.081, 0.427),
            0.032,
            "tx_band",
            10,
        )
    for i in range(2):
        p.pad(x + (i - 0.5) * 0.285, y, 0.617, 0.272, 0.361, 0.103, 0.024, "sand")
        p.pad(x + (i - 0.5) * 0.285, y, 0.675, 0.272, 0.367, 0.016, 0.014, "white")
    for i in range(4):
        u = x + 0.023 + 0.074 * i
        v = y + 0.095
        p.bar((u, v, 0.917), (u, v, 1.014), 0.032, "tx_brown" if i % 2 else "white", 12)
        p.bar((u, v, 0.958), (u, v, 0.998), 0.0324, "tx_mint" if i % 2 else "tx_band", 12)
        p.bar((u, v, 1.014), (u, v, 1.036), 0.032, "pale", 10, 0.017)
        p.bar((u, v, 1.036), (u, v, 1.055), 0.017, "dark", 9)
    p.pad(x - 0.178, y + 0.075, 1.012, 0.098, 0.112, 0.189, 0.016, "white")
    p.box(x - 0.178, y + 0.018, 1.015, 0.069, 0.004, 0.095, "tx_mint")
    p.bar((x - 0.178, y + 0.075, 1.105), (x - 0.178, y + 0.075, 1.161), 0.015, "metal", 8)
    p.box(x - 0.151, y + 0.075, 1.162, 0.077, 0.024, 0.015, "tx_mint")
    p.pad(x + 0.015, y - 0.087, 0.935, 0.401, 0.167, 0.037, 0.048, "metal")
    p.pad(x + 0.015, y - 0.087, 0.951, 0.386, 0.142, 0.009, 0.04, "frost")
    for i in range(3):
        p.pad(x - 0.065 + i * 0.073, y - 0.073, 0.965, 0.06, 0.087, 0.025, 0.013, "tx_linen")
    p.finish()


def _stool(x, y):
    p = Piece("旋转工作凳")
    for i in range(5):
        t = tau * i / 5
        X = x + 0.239 * cos(t)
        Y = y + 0.239 * sin(t)
        p.bar((x, y, 0.129), (X, Y, 0.104), 0.018, "metal", 7)
        _caster(p, X, Y, 0.038)
    p.bar((x, y, 0.113), (x, y, 0.41), 0.027, "metal", 9)
    p.bar((x, y, 0.318), (x, y, 0.435), 0.039, "dark", 10)
    p.bar((x, y, 0.429), (x, y, 0.451), 0.153, "metal", 22)
    p.bar((x, y, 0.446), (x, y, 0.497), 0.171, "teal", 24)
    p.bar((x, y, 0.495), (x, y, 0.508), 0.17, "teal", 24, 0.149)
    p.finish()


def build():
    old = lobby.COL
    coll = bpy.data.collections.new("三楼 · 针灸理疗室")
    bpy.context.scene.collection.children.link(coll)
    coll["科室位置"] = WEST
    coll["参考实拍"] = CREDIT
    coll["范围"] = "按实拍重建理疗灯、隔帘与治疗床等室内设施，尺寸和四床布局为推定。"
    try:
        lobby.COL = coll
        _palette()
        _rails()
        for i, (s, y) in enumerate(((1, 1.68), (-1, 1.68), (1, 4.85), (-1, 4.85)), 1):
            _bed(s, y, i)
            _wall_strip(s, y, i)
            _chair(s, y + 0.882, i)
            if i in (1, 3, 4):
                _light(s, y, i)
        _cart()
        _stool(-2.24, 2.57)
        _stool(1.82, 5.84)
    finally:
        lobby.COL = old
    return coll

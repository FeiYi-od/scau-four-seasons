# SPDX-License-Identifier: GPL-3.0-only
"""荷园下两层。按手持录像中能看到的售餐面、备餐设备和桌椅复原。

朝向、间距与桌数是估计值。仅向窗口内回建一层可见设备，不推断后厨动线。
"""

from math import cos, pi, sin, tau
from random import Random

import posters
from common import group, mat, mesh, obj
from hall import area
from mathutils import Vector
from shops import _Front, _Palette, _plate


class Bay(_Front):
    """Use the entrance kiosks' coordinate system and merge small details by bay."""

    def __init__(self, x=0, y=0, z=0, angle=0):
        super().__init__(x, y, angle)
        self.z = z
        self.vertices = []
        self.faces = []
        self.materials = {}
        self.indices = []
        self.smooth = []

    def p(self, u, v, z):
        return super().p(u, v, z + self.z)

    def face(self, indices, m, smooth=False):
        self.faces.append(indices)
        self.indices.append(self.materials.setdefault(m, len(self.materials)))
        self.smooth.append(smooth)

    def print(self, name, u, v, z, pts, m):
        start = len(self.vertices)
        self.vertices.extend(self.p(u + du, v, z + dz) for du, dz in pts)
        self.face(tuple(range(start, len(self.vertices))), m)

    def solid(self, a, b, m, smooth=False):
        i = len(self.vertices)
        n = len(a)
        self.vertices.extend(a)
        self.vertices.extend(b)
        self.face(tuple(reversed(range(i, i + n))), m)
        self.face(tuple(range(i + n, i + 2 * n)), m)
        for j in range(n):
            v = i + j
            w = i + (j + 1) % n
            self.face((v, w, w + n, v + n), m, smooth)

    def block(self, x, y, z, w, d, h, m, turn=0):
        c, s = cos(turn), sin(turn)
        ring = [
            (x + u * c - v * s, y + v * c + u * s)
            for u, v in (
                (-w / 2, -d / 2),
                (w / 2, -d / 2),
                (w / 2, d / 2),
                (-w / 2, d / 2),
            )
        ]
        self.solid(
            *([self.p(u, v, t) for u, v in ring] for t in (z - h / 2, z + h / 2)), m
        )

    def pipe(self, name, start, end, r, m, n=8):
        a = Vector(self.p(*start))
        b = Vector(self.p(*end))
        direction = (b - a).normalized()
        u = direction.orthogonal().normalized() * r
        v = direction.cross(u)
        ring = [u * cos(k * tau / n) + v * sin(k * tau / n) for k in range(n)]
        self.solid([a + p for p in ring], [b + p for p in ring], m, True)

    def finish(self, name):
        ob = mesh(name, self.vertices, self.faces, None)
        for m in self.materials:
            ob.data.materials.append(m)
        ob.data.polygons.foreach_set("material_index", self.indices)
        ob.data.polygons.foreach_set("use_smooth", self.smooth)
        ob.data.update()
        return ob


class Palette(_Palette):
    def __init__(self):
        super().__init__()
        self.gray = mat("餐椅浅灰烤漆", "#b7b8ac", 0.37, 0.28)

        self.frame = mat("餐椅 · 珠灰粉末涂层", "#b8b9ad", 0.34, 0.19, 0.041)
        self.table_frame = mat("餐桌 · 象牙喷塑弯管", "#cecbb7", 0.41, 0.17, 0.052)
        self.socket = mat("餐桌 · 加厚连接片", "#676964", 0.37, 0.53, 0.057)
        self.rivet = mat("椅背 · 半圆铆钉", "#868984", 0.21, 0.82, 0.025)
        self.shoe = mat("桌椅 · 黑色尼龙脚塞", "#383837", 0.64, 0, 0.078)
        self.mint = mat("薄荷绿座片", "#b5d69e", 0.29, 0, 0.037)
        self.butter = mat("蛋黄色座片", "#efd5aa", 0.36, 0, 0.041)
        self.table = mat("象牙白防火板", "#f2ead5", 0.265, 0, 0.043)
        self.table_edge = mat("米白封边条", "#e2d5b7", 0.4, 0, 0.05)
        self.aqua = mat("浅蓝防火板", "#9acccc", 0.305, 0, 0.051)
        self.aqua_edge = mat("浅蓝封边条", "#83b1b5", 0.405, 0, 0.048)
        for finish in (self.table, self.aqua, self.mint, self.butter):
            bsdf = finish.node_tree.nodes.get("Principled BSDF")
            bsdf.inputs["Coat Weight"].default_value = 0.135
            bsdf.inputs["Coat Roughness"].default_value = 0.265
        self.rubber = mat("椅脚护套", "#33312e", 0.64)
        self.fan = mat("吊扇青漆", "#5fb799", 0.32, 0.3)
        self.beam = mat("餐区蓝灰梁", "#a5b9c7", 0.61)
        self.glow = mat("保温灯暖光", "#ffdba2", 0.3, glow=3.6)
        self.screen = mat("刷卡机液晶", "#577383", 0.21, glow=0.12)
        self.brand = mat("灯箱朱砂字", "#be1a2c", 0.51, glow=0.16)


def _sweep(t, rings, finishes, *, smooth=True, bottom=False, top=False):
    """Connect adjacent sections without internal faces or separate objects."""
    k = len(t.vertices)
    n = len(rings[0])
    for ring in rings:
        t.vertices.extend(ring)
    if bottom:
        t.face(tuple(reversed(range(k, k + n))), finishes[0])
    for m in finishes:
        for j in range(n):
            a = k + j
            b = k + (j + 1) % n
            t.face((a, b, b + n, a + n), m, smooth)
        k += n
    if top:
        t.face(tuple(range(k, k + n)), finishes[-1])


def _rounded(w, d, front, rear, segments):
    """Chair pans have an almost semicircular back, unlike the straight front."""
    rim = []
    for i, r in enumerate((front, rear, rear, front)):
        cx = (w / 2 - r) * (1 if i < 2 else -1)
        cy = (d / 2 - r) * (1 if i in (1, 2) else -1)
        count = segments if i in (1, 2) else 2
        for step in range(count + 1):
            a = (i - 1 + step / count) * pi / 2
            rim.append((cx + r * cos(a), cy + r * sin(a)))
    return rim


def _pan(t, p, shade):
    # Turned-under steel seat support and moulded rounded pad, 00:50 and 02:55.
    rim = _rounded(0.389, 0.397, 0.034, 0.161, 4)
    hoop = [[(x * 0.95, y * 0.94, z) for x, y in rim] for z in (0.387, 0.409)]
    _sweep(t, hoop, [p.frame])
    shell = [
        [(x * scale, y * scale, h) for x, y in rim]
        for scale, h in (
            (0.971, 0.409),
            (1, 0.412),
            (1, 0.434),
            (0.98, 0.438),
            (0.935, 0.439),
        )
    ]
    _sweep(t, shell, [shade] * 4, bottom=True)
    # A shallow dish across the middle keeps the pad from looking inflated.
    center = len(t.vertices)
    t.vertices.append((0, -0.013, 0.434))
    first = center - len(rim)
    for j in range(len(rim)):
        t.face((first + j, first + (j + 1) % len(rim), center), shade, True)


def _chair(t, p, shade):
    _pan(t, p, shade)
    # Square enamelled tubing with an outward rake and a fitted dark shoe.
    square = ((-1, -1), (1, -1), (1, 1), (-1, 1))
    for side in (-1, 1):
        for end in (-1, 1):
            rear = end == 1
            foot = 0.214 if rear else -0.177
            sections = [
                (0.18, foot, 0, 0.012),
                (0.18, foot, 0.017, 0.012),
                (0.171, 0.151 if rear else -0.154, 0.409, 0.0105),
            ]
            if rear:
                sections.extend(
                    ((0.175, 0.159, 0.501, 0.011), (0.192, 0.239, 0.855, 0.0115))
                )
            rings = [
                [(side * x + a * r, y + b * r, z) for a, b in square]
                for x, y, z, r in sections
            ]
            _sweep(
                t,
                rings,
                [p.shoe] + [p.frame] * (len(rings) - 2),
                smooth=False,
                top=rear,
            )
        # Horizontal stretchers connect to the inclined legs at seat mid-height.
        t.block(side * 0.175, 0.002, 0.229, 0.014, 0.346, 0.015, p.frame)
    t.block(0, 0, 0.228, 0.356, 0.014, 0.014, p.frame)
    # Short saddle plates bridge the forked rear of the shell to its posts.
    for end in (-1, 1):
        t.block(0, end * 0.143, 0.398, 0.353, 0.043, 0.022, p.frame)
    for k in range(3):
        z = 0.661 + k * 0.086
        y = 0.159 + (z - 0.501) * 0.226
        width = 0.175 + (z - 0.501) * 0.048
        # Bend the three slats around the back, following the posts' lean.
        # The end sections sit inside the posts so they need no caps.
        rings = []
        for f in (-1, -0.5, 0, 0.5, 1):
            sag = 1 - f * f
            rings.append(
                [
                    (
                        width * f,
                        y + 0.039 * sag + 0.005 * b + 0.004 * c,
                        z - 0.007 * sag + 0.021 * c,
                    )
                    for b, c in square
                ]
            )
        _sweep(t, rings, [p.frame] * 4, smooth=False)
        # Smooth the bowed front/back surfaces, keeping the top and bottom edges crisp.
        for q in range(1, 17, 2):
            t.smooth[-q] = True
        for side in (-1, 1):
            # Convex rivet heads are visible from behind each chair.
            q = len(t.vertices)
            t.vertices.append((width * side, y + 0.015, z))
            for j in range(6):
                a = j * tau / 6
                t.vertices.append(
                    (width * side + 0.005 * cos(a), y + 0.0117, z - 0.005 * sin(a))
                )
            for j in range(6):
                t.face((q, q + 1 + j, q + 1 + (j + 1) % 6), p.rivet, True)


def _fork(t, p, x, side):
    # Twin bent tubes reach the underside of the worktop separately. Smooth
    # normals follow the two elbows and the black nylon glide at the floor.
    path = (
        (0.293, 0, 0, 0.027),
        (0.293, 0.017, 0, 0.027),
        (0.293, 0.096, 0, 0.024),
        (0.284, 0.129, 0.474, 0.024),
        (0.261, 0.154, 0.915, 0.024),
        (0.061, 0.313, 0.915, 0.024),
        (0.035, 0.343, 0.475, 0.024),
        (0.025, 0.378, 0, 0.024),
        (0.025, 0.693, 0, 0.024),
    )
    rings = []
    for v, h, a, r in path:
        ring = []
        for j in range(6):
            angle = tau * j / 6
            ring.append(
                (
                    x + r * cos(angle),
                    side * v + r * cos(a) * sin(angle),
                    h + side * r * sin(a) * sin(angle),
                )
            )
        rings.append(ring)
    _sweep(t, rings, [p.shoe] + [p.table_frame] * 7)


def table_set(p, variant, pose=0):
    """One linked four-place setting. Positive local Y is the back of a chair."""
    t = Bay()
    top = p.aqua if variant == 1 else p.table
    trim = p.aqua_edge if variant == 1 else p.table_edge
    rim = _rounded(1.22, 0.736, 0.017, 0.017, 2)
    rings = [
        [(x * s, y * s, h) for x, y in rim]
        for s, h in (
            (0.993, 0.729),
            (1, 0.732),
            (1, 0.76),
            (0.996, 0.764),
            (0.989, 0.765),
        )
    ]
    _sweep(t, rings, [trim, trim, trim, top], bottom=True, top=True)
    t.block(0, 0, 0.699, 1.037, 0.052, 0.057, p.table_frame)
    # Plain centre sticker. No links, text or machine-readable codes.
    for x, y, w, d, z, m in (
        (0.02, 0.017, 0.124, 0.084, 0.7654, p.white),
        (0.02, 0.04, 0.114, 0.021, 0.7658, p.mint),
    ):
        i = len(t.vertices)
        t.vertices.extend(
            (
                (x - w / 2, y - d / 2, z),
                (x + w / 2, y - d / 2, z),
                (x + w / 2, y + d / 2, z),
                (x - w / 2, y + d / 2, z),
            )
        )
        t.face((i, i + 1, i + 2, i + 3), m)
    rng = Random(175 + pose * 337 + variant)
    for direction in (-1, 1):
        x = 0.52 * direction
        t.block(x, 0, 0.708, 0.072, 0.557, 0.047, p.table_frame)
        t.block(x, 0, 0.682, 0.058, 0.129, 0.034, p.socket)
        for side in (-1, 1):
            _fork(t, p, x, side)
            start = len(t.vertices)
            shade = p.butter if side * direction < 0 and variant == 2 else p.mint
            _chair(t, p, shade)
            # Variation is bounded so the frame never crosses a neighbouring
            # table foot or the next bank of seats, even at maximum rotation.
            a = rng.uniform(-0.164, 0.164)
            pull = rng.uniform(0.50, 0.638)
            if pose and rng.random() < 0.09:
                a *= 1.7
                pull = 0.715
            c, s = cos(a) * side, sin(a) * side
            cx = direction * rng.uniform(0.264, 0.284)
            cy = side * pull
            for i in range(start, len(t.vertices)):
                u, v, h = t.vertices[i]
                t.vertices[i] = (cx + c * u - s * v, cy + s * u + c * v, h)
    return t.finish("四人方台 · 双管弯脚与弧背餐椅")


def tables(p, z, anchors):
    prototypes = {}
    rng = Random(475 + int(z))
    for i, (x, y) in enumerate(anchors):
        color = 1 if z == 0 and x < -19 and i % 3 == 0 else 2 if i % 5 == 0 else 0
        key = color, rng.randrange(9)
        if key not in prototypes:
            ob = table_set(p, *key)
            prototypes[key] = ob.data
        else:
            ob = obj("餐桌椅组合", prototypes[key])
        ob.location = (x, y, z)


def equipment(t, p, x, kind):
    """One visible depth of serving equipment at 01:15, 03:45, 04:10."""
    b = t.block
    b(x, 1.94, 0.87, 2.18, 0.68, 0.078, p.steel)
    for s in (-1, 1):
        for y in (1.66, 2.2):
            b(x + s, y, 0.416, 0.035, 0.035, 0.833, p.edge)
        b(x + s * 0.79, 2.21, 1.49, 0.032, 0.033, 1.16, p.steel)
    for z in (1.41, 1.99):
        b(x, 2.065, z, 1.64, 0.36, 0.04, p.edge)
    if kind == "steam":
        b(x, 1.87, 1.275, 0.94, 0.63, 0.75, p.steel)
        b(x, 1.541, 1.32, 0.85, 0.03, 0.49, p.rubber)
        for k in range(4):
            b(x, 1.512, 1.146 + k * 0.12, 0.78, 0.032, 0.04, p.edge)
        b(x, 1.518, 1.592, 0.78, 0.026, 0.044, p.red)
        for s in (-1, 1):
            b(x + s * 0.36, 1.473, 1.352, 0.02, 0.025, 0.31, p.gray)
        b(x, 2.06, 1.84, 0.49, 0.225, 0.23, p.white)
        t.pipe("", (x, 1.913, 1.84), (x, 1.94, 1.84), 0.108, p.dark, 20)
        t.pipe("", (x, 1.904, 1.84), (x, 1.913, 1.84), 0.093, p.white, 20)
        t.pipe("", (x, 1.895, 1.84), (x - 0.051, 1.895, 1.89), 0.005, p.dark)
        for s in (0, 0.057):
            t.pipe(
                "",
                (x + 0.46 + s, 1.95, 1.74),
                (x + 0.685 + s, 1.96, 1.5),
                0.026,
                p.rubber,
            )
            t.pipe(
                "",
                (x + 0.685 + s, 1.96, 1.5),
                (x + 0.685 + s, 1.96, 0.91),
                0.026,
                p.rubber,
            )
    elif kind == "pans":
        for dx in (-0.52, 0, 0.52):
            for j in range(4):
                z = 1.43 + 0.043 * j
                b(x + dx, 2.05, z + 0.027, 0.43, 0.32, 0.045, p.steel)
                b(x + dx, 2.05, z + 0.051, 0.45, 0.327, 0.014, p.edge)
    else:
        for dx in (-0.46, 0.17):
            u = x + dx
            t.pipe("", (u, 1.85, 0.91), (u, 1.85, 1.23), 0.215, p.steel, 18)
            t.pipe("", (u, 1.85, 1.229), (u, 1.85, 1.253), 0.227, p.edge, 18)
            b(u, 1.85, 1.272, 0.132, 0.043, 0.036, p.rubber)
            for d in (-1, 1):
                b(u + d * 0.237, 1.85, 1.16, 0.07, 0.12, 0.03, p.dark)


def window(t, p, x, title, number=None, opened=False, gear=None, upper=False):
    # 2.8 m bay. Unknown menus and numbers intentionally remain blank.
    b = t.block
    b(x, 0.184, 0.425, 2.8, 0.59, 0.85, p.white)
    b(x, -0.121, 0.063, 2.798, 0.033, 0.126, p.rubber)
    b(x, 0.065, 0.881, 2.799, 1.01, 0.074, p.steel)
    b(x, -0.447, 0.85, 2.799, 0.023, 0.131, p.edge)
    for u in (x - 1.38, x + 1.38):
        b(u, 0, 1.837, 0.04, 0.082, 1.84, p.edge)
    b(x, 0.02, 1.824, 2.754, 0.014, 0.661, p.glass)
    b(x, -0.026, 1.514, 2.788, 0.062, 0.071, p.steel)
    b(x, -0.026, 1.877, 2.788, 0.062, 0.111, p.gray)
    for s in (-1, 1):
        q = x + s * 0.695
        if not opened or s == 1:
            b(q, -0.04, 1.208, 1.375, 0.041, 0.574, p.steel)
            b(q, -0.105, 1.408, 0.164, 0.016, 0.019, p.edge)
            for a in (-0.07, 0.07):
                b(q + a, -0.084, 1.408, 0.019, 0.054, 0.019, p.edge)
        else:
            # Service opening, warming bulbs and pan lips visible in the footage.
            for a in (-0.45, 0, 0.45):
                b(q + a, 0.08, 0.956, 0.408, 0.44, 0.075, p.steel)
                b(q + a, 0.08, 0.996, 0.427, 0.453, 0.018, p.edge)
                b(q + a, 0.08, 1.007, 0.39, 0.407, 0.006, p.caramel)
                t.pipe("", (q + a, 0, 1.46), (q + a, 0, 1.486), 0.059, p.glow)
            area(
                "出餐保温灯",
                t.p(q, 0.04, 1.385),
                t.p(q, 0.04, 0.92),
                1.1,
                0.42,
                73,
                (1, 0.54, 0.18),
            )
    if number is not None:
        t.number(x - 0.36, -0.046, 2.033, str(number), p)
        b(x + 0.728, 0.071, 1.604, 0.279, 0.11, 0.173, p.rubber)
        b(x + 0.728, 0.01, 1.604, 0.221, 0.012, 0.129, p.screen)
        b(x + 0.74, -0.063, 1.974, 0.148, 0.016, 0.208, p.white)
        b(x + 0.74, -0.075, 2.054, 0.13, 0.008, 0.021, p.red)
    # Stainless fascia and the strip of recessed lights.
    b(x, 0.2, 2.446, 2.795, 0.688, 0.62, p.steel)
    b(x, -0.153, 2.455, 2.777, 0.019, 0.571, p.light if title else p.white)
    b(x, 0.14, 3.069, 2.798, 0.994, 0.622, p.table if upper else p.glass)
    b(x, 0.249, 3.872, 2.797, 0.34, 0.983, p.white)
    b(x, -0.229, 2.768, 2.798, 0.282, 0.04, p.gray)
    for a in (-0.94, 0, 0.94):
        t.pipe("", (x + a, -0.238, 2.738), (x + a, -0.238, 2.756), 0.054, p.glow, 12)
    if upper:
        # Frames 225 and 250 show illustrated boards. The last two have
        # no legible name, so preserve only the visible food/lotus artwork.
        photo = {8: "broth", 7: "pepper"}.get(number)
        if photo:
            posters.place(
                photo, t.p(x, -0.36, 3.076), 2.784, 0.551, angle=t.angle, glow=0.15
            )
        elif x < 9.0:
            posters.place(
                "trio", t.p(x, -0.36, 3.076), 2.784, 0.551, angle=t.angle, glow=0.15
            )
        elif x > 11:
            posters.place(
                "lotus_l" if x < 14 else "lotus_r",
                t.p(x, -0.167, 2.455),
                2.774,
                0.568,
                angle=t.angle,
                glow=0.39,
            )
    if title:
        # Use only the legible categories. Reuse the entrance's simplified plate graphics.
        rng = Random(number or 225)
        key = {16: "bun", 15: "pancake", 14: "wrap", 8: "soup", 7: "small"}.get(
            number,
            {
                "潮汕牛杂": "beef",
                "杭州小笼包/东北大饼": "dumplings",
                "大份菜": "large",
            }.get(title),
        )
        actual = key and posters.place(
            key, t.p(x, -0.166, 2.455), 2.774, 0.568, angle=t.angle, glow=0.63
        )
        rows = title.split("/")
        if not actual:
            for k, row in enumerate(rows):
                t.sign(
                    row,
                    x - 0.405,
                    -0.168,
                    2.455 + (0.5 * (len(rows) - 1) - k) * 0.227,
                    min(1.664, 0.317 * len(row)),
                    0.31 if len(rows) == 1 else 0.156,
                    p.brand if number != 15 else p.dark,
                )
            if upper:
                for i in range(3):
                    for j in range(3):
                        _plate(
                            t,
                            p,
                            x + 0.594 + i * 0.264,
                            -0.169,
                            2.287 + j * 0.168,
                            0.095,
                            rng,
                        )
                    _plate(t, p, x - 0.876 + i * 0.864, -0.363, 3.057, 0.304, rng)
            else:
                _plate(t, p, x + 0.871, -0.17, 2.458, 0.292, rng)
        if not upper:
            t.sign(
                "鸡蛋汉堡  酱香饼  生煎包" if title == "潮汕牛杂" else rows[-1],
                x,
                -0.124,
                0.454,
                2.29 if title == "潮汕牛杂" else min(2.16, 0.243 * len(rows[-1])),
                0.21,
                p.red,
            )
            b(x, -0.119, 0.254, 2.598, 0.014, 0.036, p.rose)
    if gear:
        equipment(t, p, x, gear)


def service_run(p, origin, angle, windows, upper=False):
    t = Bay(*origin, angle)
    n = len(windows)
    mid = 1.4 * n
    b = t.block
    for i, args in enumerate(windows):
        window(t, p, 2.8 * i + 1.4, *args, upper=upper)
    # Limit each return to the depth seen behind the pass.
    b(mid, 2.574, 2.17, mid * 2, 0.13, 4.34, p.white)
    for edge in (0.055, 2 * mid - 0.055):
        b(edge, 1.395, 2.17, 0.11, 2.287, 4.34, p.white)
    for i in range(n):
        b(1.4 + i * 2.8, 1.11, 2.98, 1.24, 0.092, 0.053, p.hot)
    area(
        "窗口内顶光",
        t.p(mid, 1.45, 2.866),
        t.p(mid, 1.45, 0.38),
        mid * 1.78 if angle == 0 else 1.6,
        1.6 if angle == 0 else mid * 1.78,
        193 * n,
        (0.92, 0.95, 1),
    )
    t.finish("二层 · 餐窗与保温设备" if upper else "一层 · 早点档口与出餐面")


def breakfast(p):
    # The consecutive fronts in 01:15 and 02:15–20 are folded around a right angle.
    service_run(
        p,
        (15.34, 22.62, 0),
        0,
        [
            ("纯手工包子/油泼面  刀削面", 16, False, "pans"),
            ("山东煎饼", 15, True, "pots"),
            ("台湾饭团/手抓饼  肉夹馍", 14, True, "pans"),
        ],
    )
    service_run(
        p,
        (23.85, 22.6, 0),
        -pi / 2,
        [
            ("杭州小笼包/东北大饼", None, True, "pots"),
            ("", None),
            ("潮汕牛杂", None, True, "pans"),
        ],
    )
    t = Bay(15.34, 22.62)
    b = t.block
    for x in (0.49, 1.8, 3.69, 5.02, 6.22):
        for y in (-3.6, -1.17):
            t.pipe("", (x, y, 0), (x, y, 0.047), 0.166, p.steel, 16)
            t.pipe("", (x, y, 0.04), (x, y, 0.96), 0.025, p.edge, 10)
            t.pipe("", (x, y, 0.857), (x, y, 0.994), 0.046, p.edge, 10)
        b(x, -2.385, 0.918, 0.012, 2.43, 0.064, p.rose)
    t.finish("红色伸缩排队带")
    t = Bay(z=0)
    for i in range(11):
        t.block(19.13, 16.813 + i * 0.052, 0.0015, 7.69, 0.01, 0.003, p.gray)
    t.finish("一层转角 · 灰砖导向带")
    # The condiment/utensil stand in the right foreground of frame 075.
    t = Bay(23.85, 18.72, 0, -pi / 2)
    b = t.block
    for x in (-0.696, 0.696):
        for y in (-0.487, -0.946):
            b(x, y, 0.419, 0.03, 0.03, 0.837, p.edge)
    for z in (0.142, 0.825):
        b(0, -0.711, z, 1.447, 0.55, 0.035, p.steel)
    b(0.392, -0.718, 1.036, 0.5, 0.437, 0.387, p.steel)
    b(0.392, -0.718, 1.241, 0.516, 0.452, 0.036, p.edge)
    for i in range(7):
        t.pipe(
            "",
            (0.21 + i * 0.043, -0.68, 1.24),
            (0.28 + i * 0.043, -0.68, 1.35),
            0.016,
            p.edge,
        )
    for x in (-0.48, -0.128):
        t.pipe("", (x, -0.68, 0.845), (x, -0.68, 0.969), 0.15, p.steel, 16)
        t.pipe("", (x, -0.68, 0.969), (x, -0.68, 0.99), 0.156, p.edge, 16)
        t.pipe("", (x, -0.68, 0.99), (x + 0.061, -0.66, 1.12), 0.009, p.edge)
    t.finish("不锈钢调料台与餐具筒")


def lunch(p):
    # 03:45: numbers 8 and 7 are legible. 04:10: adjacent food photographs
    # do not establish the names or numbers of those windows.
    service_run(
        p,
        (24, 18.5, 4.8),
        pi / 2,
        [
            ("营养滋补炖盅/热煲菜", 8, False, "pots"),
            ("小份菜", 7, False, "pans"),
            # 03:45 shows 大份 only. Extend by analogy with 小份菜 exclusively
            # in the reconstruction, without assigning a number or new equipment.
            ("大份菜" if "large" in posters.substitutes else "", None),
            ("", None),
            ("", None, False, "steam"),
            ("", None),
        ],
        True,
    )
    # 03:20: stainless swing door below glazed transom. Keep the passage clear.
    t = Bay(23.84, 35.45, 4.8)
    b = t.block
    b(-1.02, 0, 1.26, 2.04, 0.178, 2.52, p.white)
    b(-1.02, -0.1, 0.055, 2.04, 0.033, 0.11, p.dark)
    b(-1.02, 0, 3.36, 2.04, 0.021, 1.64, p.glass)
    for i in range(3):
        b(-2.04 + i * 1.02, 0, 3.35, 0.047, 0.102, 1.66, p.gray)
    b(-1.02, 0, 2.53, 2.04, 0.106, 0.068, p.gray)
    for s in (-1, 1):
        x = -1.215 + 0.326 * s
        b(x, -0.109, 1.061, 0.645, 0.034, 2.118, p.steel)
        b(x, -0.13, 0.289, 0.632, 0.027, 0.534, p.edge)
        b(x, -0.132, 1.86, 0.581, 0.036, 0.057, p.gray)
    b(-0.337, -0.102, 1.351, 0.378, 0.03, 0.171, p.red)
    b(-0.349, -0.1, 1.79, 0.41, 0.021, 0.482, p.aqua)
    t.finish("备餐侧门 · 上亮与金属护板")


def lights(p, x0, x1, y0, y1, z, festive=False):
    """Suspended battens, sprinklers, ducts, air cassettes and blade fans."""
    w = x1 - x0
    d = y1 - y0
    t = Bay(x0, y0, z)
    b = t.block
    nx = max(1, round(w / 4.6))
    ny = max(1, round(d / 5.5))
    for j in range(ny):
        y = (j + 0.5) * d / ny
        b(w * 0.5, y, 4.21, w, 0.36, 0.395, p.beam)
        t.pipe("", (0, y + 0.3, 3.964), (w, y + 0.3, 3.964), 0.045, p.red)
        for k in range(1, nx):
            x = k * w / nx
            b(x, y, 3.708, 0.946, 0.923, 0.128, p.white)
            b(x, y, 3.64, 0.711, 0.72, 0.014, p.gray)
            for a in range(12):
                b(
                    x,
                    y + 0.052 * a - 0.288,
                    3.628,
                    0.62,
                    0.023,
                    0.027,
                    p.gray if a % 2 == 0 else p.white,
                )
            for a in (-1, 1):
                b(x + 0.406 * a, y, 3.633, 0.047, 0.79, 0.026, p.dark)
        for k in range(nx):
            u = (k + 0.5) * w / nx
            v = y + 0.995
            t.pipe("", (u, v, 3.108), (u, v, 4.351), 0.014, p.fan)
            t.pipe("", (u, v, 3.10), (u, v, 3.21), 0.138, p.fan, 16)
            for i in range(3):
                a = tau * i / 3 + 0.46 * j + 0.2 * k
                b(
                    u + 0.409 * cos(a),
                    v + 0.409 * sin(a),
                    3.139,
                    0.664,
                    0.112,
                    0.012,
                    p.fan,
                    a,
                )
            if festive:
                hue = (p.red, p.waffle, p.grape)[(k + j) % 3]
                v = y - 1.001
                t.pipe("", (u, v, 3.47), (u, v, 4.354), 0.006, p.dark)
                for q in range(-2, 3):
                    h = 3.385 + q * 0.04
                    t.pipe(
                        "",
                        (u, v, h - 0.021),
                        (u, v, h + 0.021),
                        0.198 - 0.018 * q * q,
                        hue,
                        12,
                    )
                t.pipe("", (u, v, 3.257), (u, v, 3.292), 0.063, p.waffle)
                t.pipe("", (u, v, 3.085), (u, v, 3.263), 0.016, hue)
    for k in range(nx):
        x = (k + 0.26) * w / nx
        b(x, d * 0.5, 3.79, 0.156, d, 0.096, p.steel)
        b(x + 0.556, d * 0.5, 4.053, 0.232, d, 0.193, p.gray)
        pieces = max(1, round(d / 2.33))
        for j in range(pieces):
            y = (j + 0.5) * d / pieces
            b(x, y, 3.726, 0.142, 1.478, 0.053, p.white)
            for s in (-1, 1):
                b(x + s * 0.037, y, 3.692, 0.029, 1.407, 0.022, p.hot)
                b(x, y + s * 0.66, 4.08, 0.013, 0.013, 0.567, p.dark)
            b(x + 0.556, y, 4.041, 0.25, 0.035, 0.213, p.rubber)
    t.finish("下层餐区 · 吊扇、明管、天花机及荧光灯排")
    area(
        "餐台柔光",
        t.p(w / 2, d / 2, 3.36),
        t.p(w / 2, d / 2, 0),
        0.84 * w,
        0.87 * d,
        w * d * 10.7,
        (0.9, 0.959, 1),
    )


def columns(p, z, spots):
    t = Bay(z=z)
    b = t.block
    for i, (x, y) in enumerate(spots):
        b(x, y, 2.195, 0.571, 0.588, 4.39, p.white)
        b(x, y, 0.063, 0.592, 0.61, 0.126, p.dark)
        b(x, y, 4.078, 0.716, 0.744, 0.381, p.beam)
        if i % 2:
            b(x, y - 0.303, 1.51, 0.4, 0.021, 0.201, p.red)
            t.sign("禁止吸烟", x, y - 0.319, 1.53, 0.327, 0.082, p.white)
        else:
            t.pipe("", (x + 0.354, y, 0.13), (x + 0.354, y, 3.969), 0.056, p.red)
            for h in (0.589, 2.63, 3.61):
                t.pipe("", (x + 0.354, y, h), (x + 0.354, y, h + 0.057), 0.069, p.steel)
            b(x, y - 0.419, 1.119, 0.542, 0.261, 0.81, p.red)
            b(x, y - 0.558, 1.122, 0.456, 0.027, 0.707, p.white)
            b(x, y - 0.576, 1.13, 0.411, 0.021, 0.648, p.red)
            t.sign("消火栓", x, y - 0.596, 1.17, 0.331, 0.088, p.white)
    t.finish("白瓷柱 · 踢脚、禁烟牌与消防立管")


def aisle(p):
    # 04:35. Fine parallel ribs with a centre joint and planters at the far end.
    t = Bay(32.88, 0, 4.8)
    b = t.block
    for i in range(12):
        x = (i - 5.5) * 0.045
        b(x, 25.5, 0.0015, 0.011, 28.8, 0.003, p.gray)
    rng = Random(275)
    greens = [p.lettuce, p.green, mat("餐厅花槽叶片", "#61834e", 0.45)]
    for side in (-1, 1):
        for k in range(4):
            x = side * (1.53 + k * 1.34)
            y = 41.18
            b(x, y, 0.054, 1.303, 0.421, 0.108, p.dark)
            b(x, y, 0.542, 1.332, 0.479, 0.884, p.white)
            b(x, y, 0.982, 1.345, 0.49, 0.052, p.gray)
            b(x, y, 1.009, 1.28, 0.429, 0.014, p.soup)
            for j in range(5):
                root = x + (0.26 * j - 0.52)
                h = rng.uniform(0.285, 0.617)
                direction = rng.uniform(-0.116, 0.116)
                t.pipe(
                    "",
                    (root, y, 1.01),
                    (root + direction, y, 1.01 + h),
                    0.005,
                    p.green,
                    5,
                )
                for q in range(8):
                    a = 2.399 * q + j
                    frac = (q + 1) / 8
                    u = root + direction * frac
                    w = 1.01 + h * frac
                    r = rng.uniform(0.116, 0.256)
                    dx, dy = r * cos(a), r * sin(a)
                    start = len(t.vertices)
                    t.vertices.extend(
                        [
                            t.p(u, y, w),
                            t.p(
                                u + dx * 0.6 - dy * 0.18,
                                y + dy * 0.6 + dx * 0.18,
                                w + 0.055,
                            ),
                            t.p(u + dx, y + dy, w + 0.012),
                            t.p(
                                u + dx * 0.6 + dy * 0.18,
                                y + dy * 0.6 - dx * 0.18,
                                w + 0.055,
                            ),
                        ]
                    )
                    t.face((start, start + 3, start + 2, start + 1), rng.choice(greens))
    t.finish("长餐厅 · 地面肋条和通道两侧的白色绿植隔断")


def build():
    p = Palette()
    group("40  |  一层早点窗口、队列及备餐设备")
    breakfast(p)
    group("41  |  二层分餐窗口与明档")
    lunch(p)
    for z, title in (
        (0, "42  |  一楼两翼餐桌与挂灯"),
        (4.8, "43  |  二楼长餐厅与靠窗散座"),
    ):
        group(title)
        seats = []

        def row(y, start, count, anchors=seats):
            anchors.extend((start + 1.236 * i, y) for i in range(count))

        # 00:50 and 02:55. West window bay widens in the middle.
        for j in range(7):
            y = 10.84 + 2.18 * j
            row(y, -19.22, 3)
            row(y, -24.22, 3)
            if j in (2, 3, 4, 5):
                row(y, -26.696, 2)
        for y in (5.22, 7.59, 26.09, 28.48, 30.87, 33.26):
            row(y, -18.16, 2)
        lights(p, -24.8, -15.2, 10.18, 25.58, z, z == 0)
        # Rear seating islands leave longitudinal and transverse cross aisles.
        for y in (28.09, 30.27, 32.45, 34.63, 37.74, 39.92, 42.1, 44.28, 46.46):
            for x in (-13.44, -6.47, 0.55):
                row(y, x, 4)
            if y > 37:
                for x in (-27.36, -20.39):
                    row(y, x, 4)
        lights(p, -14.9, 10.84, 26.62, 47.65, z)
        lights(p, -28.84, -15.42, 36.83, 47.39, z)
        columns(
            p,
            z,
            [
                (-14.7, 16.1),
                (-14.7, 23.61),
                (-14.7, 31.77),
                (-14.7, 40.41),
                (-8.07, 32.07),
                (-8.07, 40.41),
                (-1, 32.07),
                (-1, 40.41),
                (6.08, 32.07),
                (6.08, 40.41),
            ],
        )
        if not z:
            # 02:20: tables beside the existing planter under the stair return.
            for y in (14.892, 16.962, 19.032):
                row(y, 3.75, 2)
            for j in range(6):
                y = 12.4 + 2.217 * j
                row(y, 28.61, 3)
                if j >= 2:
                    row(y, 34.13, 2)
            lights(p, 15.17, 23.2, 10.37, 21.73, z)
            lights(p, 27.14, 33.21, 11.88, 25.54, z)
        else:
            aisle(p)
            # 04:35: green ceiling fans centred over the two banks of tables.
            for j in range(13):
                y = 12.42 + 2.219 * j
                row(y, 27.62, 4)
                if j >= 2:
                    row(y, 34.38, 2 if j < 4 else 4)
            lights(p, 25.46, 33.31, 11.82, 41.54, z)
            lights(p, 33.37, 38.62, 20.5, 41.54, z)
            columns(p, z, [(25.75, 20.68), (25.75, 28.63), (25.75, 36.9)])
            for y in (5.62, 8.02, 10.42, 12.82):
                row(y, 10.05, 1)
        tables(p, z, seats)

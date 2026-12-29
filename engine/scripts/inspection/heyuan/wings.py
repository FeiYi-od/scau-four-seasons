# SPDX-License-Identifier: GPL-3.0-only
"""Three plate outlines, circulation voids and the two unmeasured returns."""

import itertools
from math import atan2, ceil, cos, floor, hypot, sin
from random import Random

from common import box, glass, group, label, mat, mesh, rod

# Local guide from QN-006 / 205491391. Do not use as a surveyed placement.
RIM = [
    (-31.9, 75.2),
    (39.9, 44),
    (41.5, 24.5),
    (33.7, 11.1),
    (17.8, 0),
    (-17.8, 0),
    (-20.2, 6.9),
    (-26, 9.3),
    (-30, 16.2),
    (-27.6, 23.9),
    (-21.1, 28.1),
    (-21.6, 35.9),
    (-30.2, 36.1),
    (-32.2, 55.5),
    (-40.8, 55.1),
]
LEVELS = (0, 4.8, 9.6)


class Bay:
    """Place details in a facade frame. Local +v goes into the room."""

    def __init__(self, p, q):
        self.x, self.y = (p[0] + q[0]) / 2, (p[1] + q[1]) / 2
        dx, dy = q[0] - p[0], q[1] - p[1]
        self.a = atan2(dy, dx)
        self.width = hypot(dx, dy)
        self.c, self.s = cos(self.a), sin(self.a)

    def point(self, u, v, z):
        return self.x + u * self.c - v * self.s, self.y + u * self.s + v * self.c, z

    def slab(self, name, u0, u1, v0, v1, z0, z1, m, b=0):
        return box(
            name,
            self.point((u0 + u1) / 2, (v0 + v1) / 2, (z0 + z1) / 2),
            (u1 - u0, v1 - v0, z1 - z0),
            m,
            b,
            (0, 0, self.a),
        )

    def pipe(self, name, p, q, r, m, n=12):
        return rod(name, self.point(*p), self.point(*q), r, m, n)

    def sign(self, name, text, u, v, z, w, h, m, d=0.005):
        ob = label(name, text, self.point(u, v, z), w, h, m, d)
        ob.rotation_euler.z = self.a
        return ob


def edges(y):
    # Matching left and right edges even at the jog of the loading yard.
    def line(a, b):
        return lambda t: a[0] + (b[0] - a[0]) * (t - a[1]) / (b[1] - a[1])

    cuts = [
        line(a, b)
        for a, b in zip(RIM, RIM[1:] + RIM[:1])
        if min(a[1], b[1]) < y < max(a[1], b[1])
    ]
    return sorted(cuts, key=lambda f: f(y))


def plates(z):
    # Clip whole pieces of the structural slab to the outline. Leave the central
    # atrium to hall.py and two independent apertures for the enclosed stairs.
    roof = z > 14
    voids = [(-15, 15, 0, 26.4)]
    if z == 0:
        voids.append((34, 36.4, 40, 48))
    elif not roof:
        voids.append((14, 20, 28.9, 33.4))
    cuts = sorted(
        {p[1] for p in RIM}
        | {x for r in voids for x in r[2:]}
        | {44 + (39.9 - x) * 31.2 / 71.8 for x in (34, 36.4)}
    )
    top = z + (0.28 if roof else -0.003)
    base = z - (0.30 if z else 0.27)
    grout = mat("翼楼板底", "#e2e2db", 0.56, noise=0.08)
    colors = (
        ["#b8b9b4", "#b9bab6", "#bdbdb9", "#babbb7"]
        if z < 9
        else ["#c8c4ba", "#cbc8be", "#c5c3b9", "#cecac1"]
    )
    tiles = [mat("翼楼瓷砖" + k, k, 0.29, 0.05, 0.1) for k in colors]
    palette = [([], []) for k in colors]
    rng = Random(200 + int(z))

    def strip(a, b, left, right):
        xa, xb, xc, xd = left(a), right(a), right(b), left(b)
        if xb + xc - xa - xd < 0.0001:
            return
        ring = [(xa, a), (xb, a), (xc, b), (xd, b)]
        if abs(xa - xb) < 0.0001:
            ring.pop(1)
        if abs(xc - xd) < 0.0001:
            ring.pop()
        n = len(ring)
        faces = [tuple(reversed(range(n))), tuple(range(n, 2 * n))]
        faces.extend((i, (i + 1) % n, (i + 1) % n + n, i + n) for i in range(n))
        plate = mesh(
            "轮廓板", [(x, y, h) for h in (base, top) for x, y in ring], faces, grout
        )
        plate.data.materials.append(mat("水泥勾缝", "#666761", 0.76, noise=0.11))
        plate.data.polygons[1].material_index = 1
        if roof:
            return
        d = 0.6
        for j in range(floor(a / d), ceil(b / d)):
            y0 = max(a, d * j + 0.0019)
            y1 = min(b, d * (j + 1) - 0.0019)
            if y1 - y0 < 0.0001:
                continue
            for i in range(
                floor(min(left(y0), left(y1)) / d), ceil(max(right(y0), right(y1)) / d)
            ):
                x0, x1 = i * d + 0.0019, (i + 1) * d - 0.0019
                lo0 = max(x0, left(y0))
                lo1 = max(x0, left(y1))
                hi0 = min(x1, right(y0))
                hi1 = min(x1, right(y1))
                if max(hi0 - lo0, hi1 - lo1) < 0.0001:
                    continue
                v, f = rng.choice(palette)
                k = len(v)
                if hi0 > lo0 and hi1 > lo1:
                    v.extend([(lo0, y0, z), (hi0, y0, z), (hi1, y1, z), (lo1, y1, z)])
                    f.append((k, k + 1, k + 2, k + 3))
                else:
                    if hi1 <= lo1:
                        t = (hi0 - lo0) / (hi0 - lo0 + lo1 - hi1)
                        pts = [
                            (lo0, y0),
                            (hi0, y0),
                            (lo0 + t * (lo1 - lo0), y0 + t * (y1 - y0)),
                        ]
                    else:
                        t = (hi1 - lo1) / (hi1 - lo1 + lo0 - hi0)
                        pts = [
                            (lo1 + t * (lo0 - lo1), y1 - t * (y1 - y0)),
                            (hi1, y1),
                            (lo1, y1),
                        ]
                    v.extend((x, y, z) for x, y in pts)
                    f.append((k, k + 1, k + 2))

    for a, b in itertools.pairwise(cuts):
        mid = (a + b) / 2
        arr = edges(mid)
        for left, right in zip(arr[::2], arr[1::2]):
            for x1, x2, y1, y2 in voids:
                if y1 < mid < y2 and left(mid) < x1 < right(mid):
                    strip(a, b, left, lambda _, k=x1: k)
                    if right(mid) < x2:
                        left = right
                    else:
                        left = lambda _, k=x2: k
            strip(a, b, left, right)
    for (verts, faces), m in zip(palette, tiles):
        if verts:
            mesh("通铺方砖", verts, faces, m)


def returns():
    teal = mat("青灰墙砖", "#86aba9", 0.66, noise=0.13)
    pale = mat("白釉墙砖", "#e3e1d6", 0.61, noise=0.11)
    trim = mat("煤灰窗料", "#444e53", 0.35, 0.52)
    pane = glass("侧厅采光", "#688789", 0.37)
    for p, q in [
        (RIM[4], RIM[3]),
        (RIM[3], RIM[2]),
        ((13, 0), RIM[4]),
        (RIM[5], (-13.6, 0)),
    ]:
        f = Bay(p, q)
        w = f.width / 2
        count = max(1, round(2 * w / 6))
        for j in range(count):
            a = -w + 2 * w * j / count
            b = -w + 2 * w * (j + 1) / count
            f.slab("转角墙垛", a, a + 0.44, -0.02, 0.32, -0.25, 14.61, teal)
            for z in LEVELS:
                f.slab("窗下墙", a + 0.44, b, 0, 0.28, z - 0.32, z + 0.69, pale)
                f.slab("窗上梁", a + 0.44, b, 0, 0.28, z + 3.94, z + 4.48, teal)
                f.slab("翼楼透窗", a + 0.44, b, 0.13, 0.145, z + 0.69, z + 3.94, pane)
                for k in range(6):
                    x = a + 0.46 + (b - a - 0.48) * k / 5
                    f.slab(
                        "侧窗扁梃",
                        x - 0.034,
                        x + 0.034,
                        0.05,
                        0.19,
                        z + 0.69,
                        z + 3.94,
                        trim,
                    )
                for h in (0.69, 2.68, 3.92):
                    f.slab(
                        "侧窗横挺",
                        a + 0.44,
                        b,
                        0.05,
                        0.19,
                        z + h - 0.032,
                        z + h + 0.032,
                        trim,
                    )
        f.slab("檐口收边", -w, w, -0.1, 0.32, 14.25, 15.22, teal)
    # No evidence for individual rooms or window functions along the diagonal.
    # Keep it neutral and allow the two ground-level escape routes through.
    f = Bay(RIM[1], RIM[0])
    spans = []
    for x1, x2 in ((36.4, 34), (16.2, 13.6)):
        spans.append(((x1 - f.x) / f.c, (x2 - f.x) / f.c))
    last = -f.width / 2
    for a, b in spans:
        f.slab("后墙轮廓", last, a, -0.02, 0.21, -2, 14.46, pale)
        f.slab("疏散口过梁", a, b, -0.02, 0.21, 2.62, 14.46, pale)
        last = b
    f.slab("后墙轮廓", last, f.width / 2, -0.02, 0.21, -2, 14.46, pale)
    for z in (4.5, 9.3, 14.1):
        f.slab("后檐水平带", -f.width / 2, f.width / 2, -0.09, 0.27, z, z + 0.46, teal)
    for x in (-22, -14, -6, 2, 10, 18, 26):
        f.slab("后墙分缝", x - 0.12, x + 0.12, -0.08, 0.23, 0, 14.24, teal)
    # Exclude the grove and reflection massing from the portable mesh.
    box(
        "建筑基座地坪",
        (0, 29, -1.82),
        (116, 150, 0.36),
        mat("外地坪", "#96978a", 0.88, noise=0.27),
    )


def build():
    group("15  |  轮廓楼板与两处楼梯洞")
    for z in (*LEVELS, 14.4):
        plates(z)
    returns()

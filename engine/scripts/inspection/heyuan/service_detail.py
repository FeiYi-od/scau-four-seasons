# SPDX-License-Identifier: GPL-3.0-only
"""荷园近景售餐面。仅复原 01:15、02:20、03:45、04:10 可见的器材类型。

The Bay passed by lower_dining batches each run in local counter coordinates:
+X right, +Y kitchen, +Z up. Dimensions and displayed portions are approximate.
"""

import itertools
from math import cos, pi, sin, tau
from random import Random

from common import mat
from hall import area
from shops import _plate


def finishes(p):
    if hasattr(p, "satin"):
        return
    p.satin = mat("售餐 · 拉丝板", "#a3abac", 0.31, 0.54, 0.059)
    p.trim = mat("售餐 · 抛光折边", "#d8d9d1", 0.216, 0.69, 0.022)
    p.seam = mat("售餐 · 凹槽底", "#465056", 0.41, 0.32, 0.05)
    p.apron = mat("售餐 · 冲压门板", "#bdc0bd", 0.366, 0.48, 0.071)
    p.ceramic = mat("售餐 · 青白碗", "#e5eddf", 0.236, 0, 0.022)
    p.gasket = mat("售餐 · 橡胶密封", "#242b2b", 0.61, 0, 0.046)
    p.bamboo = mat("蒸笼 · 竹篾", "#d79d52", 0.47, 0, 0.18)
    p.bread = mat("早点 · 面皮", "#ffe3b6", 0.61, 0, 0.124)
    p.fried = mat("早点 · 焦边", "#cd7727", 0.51, 0, 0.15)
    p.chili = mat("调料 · 辣油", "#9c2612", 0.22, 0, 0.15)
    p.soil = mat("调料 · 酱色", "#582e21", 0.19, 0, 0.14)
    p.herb = mat("调料 · 细葱", "#679036", 0.46, 0, 0.135)
    p.cream_food = mat("早点 · 米白", "#fff4d7", 0.57, 0, 0.088)
    p.handle = mat("餐具 · 胶柄", "#373534", 0.46, 0.07, 0.045)


def shell(t, rings, mats, close=True, smooth=True):
    """Sweep a sequence of sections, including the inside and rolled lip."""
    base = len(t.vertices)
    n = len(rings[0])
    for ring in rings:
        t.vertices.extend(ring)
    if close:
        t.face(tuple(reversed(range(base, base + n))), mats[0])
    for m in mats:
        for i in range(n):
            a = base + i
            b = base + (i + 1) % n
            t.face((a, b, b + n, a + n), m, smooth)
        base += n
    if close:
        t.face(tuple(range(base, base + n)), mats[-1])


def lathe(t, x, y, z, profile, mats, n=16):
    rings = [
        [
            t.p(x + r * cos(i * tau / n), y + r * sin(i * tau / n), z + h)
            for i in range(n)
        ]
        for r, h in profile
    ]
    shell(t, rings, mats)


def folded(t, x, y, z, w, d, r, profile, mats):
    """Round the corners of a horizontal pressing. Insets and elevations in metres."""
    rings = []
    for inset, h in profile:
        ring = []
        for j in range(4):
            u = x + (w / 2 - r) * (1 if j < 2 else -1)
            v = y + (d / 2 - r) * (1 if j in (1, 2) else -1)
            for k in range(3):
                a = (j - 1 + k / 2) * pi / 2
                ring.append(
                    t.p(u + (r - inset) * cos(a), v + (r - inset) * sin(a), z + h)
                )
        rings.append(ring)
    shell(t, rings, mats)


def tray(t, p, x, y, z, w, d, h):
    # Bottom, flared wall, double return lip and recessed floor.
    folded(
        t,
        x,
        y,
        z,
        w,
        d,
        0.037,
        [
            (0.026, 0),
            (0.018, h - 0.009),
            (0.003, h - 0.008),
            (0, h - 0.004),
            (0.003, h),
            (0.02, h),
            (0.029, 0.004),
        ],
        [p.satin, p.seam, p.trim, p.trim, p.trim, p.satin],
    )


def bowl(t, p, x, y, z, r, m):
    lathe(
        t,
        x,
        y,
        z,
        [
            (r * a, r * b)
            for a, b in (
                (0.49, 0),
                (0.49, 0.09),
                (0.68, 0.19),
                (0.88, 0.4),
                (1, 0.657),
                (0.973, 0.714),
                (0.915, 0.69),
                (0.808, 0.442),
                (0.55, 0.174),
            )
        ],
        [m] * 8,
    )


def bottle(t, p, x, y, z, r, h, col):
    # Body and label use the same mesh so the sleeve cannot clip at oblique angles.
    profile = [
        (0.86, 0),
        (1, 0.043),
        (0.998, 0.253),
        (1, 0.269),
        (1, 0.564),
        (0.992, 0.584),
        (0.99, 0.64),
        (0.95, 0.719),
        (0.498, 0.826),
        (0.47, 0.9),
        (0.55, 0.921),
        (0.55, 0.984),
        (0.49, 1),
    ]
    lathe(
        t,
        x,
        y,
        z,
        [(r * a, h * b) for a, b in profile],
        [
            col,
            col,
            p.red,
            p.waffle if col == p.chili else p.ceramic,
            p.red,
            col,
            col,
            col,
            col,
            p.white,
            p.red,
            p.red,
        ],
        12,
    )


def spoon(t, p, x, y, z, s):
    # The ladle's bowl is inside the tin, with the handle rising past the edge.
    t.pipe("", (x, y, z), (x + s * 0.058, y + 0.014, z + 0.175), 0.005, p.trim)
    t.pipe(
        "",
        (x + s * 0.058, y + 0.014, z + 0.172),
        (x + s * 0.078, y + 0.016, z + 0.229),
        0.008,
        p.handle,
    )


def food(t, p, x, y, z, title, n):
    """Small portions visible through the four open passes. No menu inferred for closed bays."""
    rng = Random(75 + n)
    if title.startswith("杭州") and n != 1:
        lathe(
            t,
            x,
            y,
            z,
            [
                (0.156, 0),
                (0.164, 0.01),
                (0.164, 0.043),
                (0.167, 0.045),
                (0.167, 0.053),
                (0.155, 0.053),
                (0.152, 0.015),
            ],
            [p.bamboo, p.bamboo, p.fried, p.bamboo, p.bamboo, p.bamboo],
            24,
        )
        for j in range(7):
            cx = x + (0.093 * cos(j * pi / 3) if j < 6 else 0)
            cy = y + (0.093 * sin(j * pi / 3) if j < 6 else 0)
            rings = []
            for r, h, fold in (
                (0.032, 0.015, 0),
                (0.043, 0.036, 0.015),
                (0.036, 0.067, 0.038),
                (0.012, 0.084, 0.33),
                (0.006, 0.077, 0),
            ):
                rings.append(
                    [
                        t.p(
                            cx + r * (1 + fold * (-1) ** i) * cos(i * pi / 8 + h * 4),
                            cy + r * (1 + fold * (-1) ** i) * sin(i * pi / 8 + h * 4),
                            z + h,
                        )
                        for i in range(16)
                    ]
                )
            shell(t, rings, [p.bread, p.cream_food, p.cream_food, p.bread])
        return
    # A rectangular insert sits *inside* the pan and below the rolled rim.
    base = p.soil if title == "潮汕牛杂" else p.fried
    folded(t, x, y, z, 0.356, 0.355, 0.025, [(0.002, 0.003), (0, 0.049)], [base])
    if title == "潮汕牛杂":
        palette = (p.fried, p.tea, p.soup, p.bread, p.soil)
        for j in range(36):
            u = x + (j % 6 - 2.5) * 0.056 + rng.uniform(-0.01, 0.01)
            v = y + (j // 6 - 2.5) * 0.054 + rng.uniform(-0.008, 0.008)
            h = rng.uniform(0.012, 0.035)
            rim = []
            for k in range(6):
                a = tau * k / 6
                r = rng.uniform(0.021, 0.034)
                rim.append((r * cos(a), r * sin(a)))
            rings = [
                [t.p(u + du * s, v + dv * s, z + 0.049 + h * dz) for du, dv in rim]
                for dz, s in ((-0.4, 0.71), (0.33, 1), (1, 0.58))
            ]
            color = rng.choice(palette)
            shell(t, rings, [color, color])
            if j % 3:
                for g in range(2):
                    t.block(
                        u + 0.008 * g,
                        v,
                        z + 0.049 + h,
                        0.009,
                        0.017,
                        0.004,
                        p.herb if j % 4 else p.chili,
                        rng.random() * pi,
                    )
        spoon(t, p, x + 0.12, y + 0.015, z + 0.029, -1)
    elif title == "山东煎饼":
        for j in range(5):
            u = x + (j - 2) * 0.062
            t.pipe(
                "",
                (u, y - 0.143, z + 0.071),
                (u, y + 0.146, z + 0.071),
                0.031,
                p.bread if (n + j) % 3 else p.waffle,
                10,
            )
            for k in range(3):
                t.pipe(
                    "",
                    (u + 0.013 * (k - 1), y - 0.15, z + 0.069),
                    (u + 0.013 * (k - 1), y - 0.141, z + 0.069),
                    0.008,
                    (p.herb, p.chili, p.fried)[k],
                )
    else:
        for j in range(3):
            for k in range(3):
                u = x + (j - 1) * 0.108
                v = y + (k - 1) * 0.108
                lathe(
                    t,
                    u,
                    v,
                    z + 0.048,
                    [
                        (0.041, 0),
                        (0.054, 0.011),
                        (0.049, 0.024),
                        (0.052, 0.032),
                        (0.047, 0.045),
                        (0.021, 0.052),
                    ],
                    [p.fried, p.bread, p.herb, p.bread, p.waffle],
                    10,
                )


def pass_pans(t, p, x, title, corner):
    for n in range(1 if corner else 0, 3):
        u = x + (n - 1) * 0.445
        tray(t, p, u, 0.071, 0.918, 0.428, 0.43, 0.081)
        food(t, p, u, 0.071, 0.918, title, n)
        t.pipe("", (u, 0, 1.445), (u, 0, 1.478), 0.072, p.seam, 12)
        t.pipe("", (u, 0, 1.439), (u, 0, 1.446), 0.057, p.glow, 12)
    area(
        "出餐保温灯",
        t.p(x, 0.043, 1.397),
        t.p(x, 0.043, 0.921),
        1.09,
        0.43,
        192,
        (1, 0.53, 0.159),
    )
    # Small fanfold of takeaway bags clipped to the lip, frame 075.
    if title in ("杭州小笼包/东北大饼", "潮汕牛杂"):
        a = x + 0.613
        t.pipe("", (a, -0.061, 1.502), (a, -0.121, 1.489), 0.005, p.trim)
        rings = []
        for h, w, d in (
            (1.257, 0.071, 0.027),
            (1.319, 0.066, 0.022),
            (1.429, 0.045, 0.019),
            (1.488, 0.016, 0.011),
        ):
            rings.append(
                [
                    t.p(
                        a + w * cos(k * pi / 8),
                        -0.099 + d * sin(k * pi / 8) + 0.004 * (-1) ** k,
                        h + 0.004 * cos(3 * k),
                    )
                    for k in range(16)
                ]
            )
        shell(t, rings, [p.white] * 3, smooth=False)


def shutter(t, p, x):
    b = t.block
    # A sliding infill panel, gasket, folded rails, screw heads and a bent pull.
    b(x, -0.025, 1.198, 1.343, 0.032, 0.549, p.seam)
    b(x, -0.046, 1.198, 1.332, 0.012, 0.536, p.apron)
    for s in (-1, 1):
        b(x + s * 0.661, -0.056, 1.2, 0.012, 0.011, 0.538, p.trim)
        b(x, -0.056, 1.201 + s * 0.259, 1.327, 0.011, 0.012, p.satin)
        for z in (1.004, 1.384):
            u = x + s * 0.638
            t.pipe("", (u, -0.053, z), (u, -0.056, z), 0.006, p.seam)
        u = x + s * 0.081
        t.pipe("", (u, -0.052, 1.348), (u, -0.061, 1.348), 0.016, p.seam, 12)
        t.pipe("", (u, -0.06, 1.348), (u, -0.087, 1.348), 0.009, p.trim)
        t.pipe("", (u, -0.086, 1.348), (u - s * 0.014, -0.101, 1.348), 0.009, p.trim)
    t.pipe("", (x - 0.07, -0.101, 1.348), (x + 0.07, -0.101, 1.348), 0.009, p.trim, 10)


def counter(t, p, x, title, number, opened, upper):
    finishes(p)
    b = t.block
    corner = t.s < 0 and x < 2
    # Recessed plinth under the toe of the tiled wall. Reveal the vertical
    # joint and the protective lower rail of each advert panel.
    b(x, 0.197, 0.477, 2.798, 0.592, 0.706, p.white)
    b(x, 0.205, 0.062, 2.798, 0.491, 0.124, p.seam)
    b(x, -0.046, 0.023, 2.795, 0.031, 0.041, p.gasket)
    b(x, -0.047, 0.105, 2.795, 0.023, 0.014, p.satin)
    b(x, -0.106, 0.466, 2.781, 0.009, 0.677, p.white if upper else p.table)
    for z in (0.139, 0.786):
        b(x, -0.117, z, 2.785, 0.024, 0.017, p.satin)
        b(x, -0.131, z + 0.007, 2.785, 0.006, 0.005, p.trim)
    for s in (-1, 1):
        u = x + s * 1.375
        b(u, -0.112, 0.462, 0.035, 0.037, 0.657, p.satin)
        for z in (0.167, 0.751):
            t.pipe("", (u, -0.13, z), (u, -0.135, z), 0.008, p.seam)
    if upper or not title:
        for i in range(1, 5):
            b(x - 1.38 + 0.552 * i, -0.112, 0.462, 0.005, 0.004, 0.623, p.gray)
        b(x, -0.112, 0.47, 2.725, 0.005, 0.005, p.gray)
    # The two projecting counter noses butt against each other at the corner.
    cut = 0.443 if corner else 0
    mid = x + cut / 2
    w = 2.796 - cut
    b(x, 0.206, 0.862, 2.791, 0.532, 0.091, p.satin)
    folded(
        t,
        mid,
        0.047,
        0.838,
        w,
        1.002,
        0.021,
        [(0.008, 0), (0, 0.005), (0, 0.073), (0.005, 0.08)],
        [p.seam, p.satin, p.trim],
    )
    b(mid, -0.455, 0.842, w - 0.015, 0.018, 0.109, p.satin)
    b(mid, -0.466, 0.805, w - 0.024, 0.007, 0.009, p.seam)
    b(mid, -0.465, 0.895, w - 0.023, 0.007, 0.006, p.trim)
    for s in (-1, 1):
        u = x + 1.38 * s
        b(u, 0, 1.536, 0.04, 0.082, 1.236, p.satin)
        b(u, -0.044, 1.536, 0.024, 0.01, 1.235, p.trim)
        b(u, -0.01, 0.967, 0.048, 0.112, 0.097, p.trim)
        b(u - s * 0.029, 0.011, 1.838, 0.017, 0.024, 0.613, p.gasket)
        for z in (0.946, 1.507, 1.879, 2.126):
            t.pipe("", (u, -0.046, z), (u, -0.055, z), 0.007, p.seam)
    b(x, 0.02, 1.827, 2.709, 0.014, 0.612, p.glass)
    b(x, -0.023, 1.512, 2.733, 0.094, 0.071, p.satin)
    b(x, -0.073, 1.483, 2.735, 0.009, 0.008, p.trim)
    b(x, -0.071, 1.543, 2.735, 0.005, 0.006, p.seam)
    b(x, -0.026, 1.877, 2.738, 0.062, 0.111, p.gray)
    b(x, -0.061, 1.814, 2.723, 0.008, 0.01, p.seam)
    b(x, 0, 1.198, 0.033, 0.091, 0.557, p.satin)
    b(x, -0.049, 1.198, 0.012, 0.024, 0.557, p.edge)
    for s in (-1, 1):
        q = x + s * 0.691
        if not opened or s == 1:
            b(q, -0.045, 0.925, 1.346, 0.069, 0.014, p.satin)
            b(q, -0.064, 0.934, 1.348, 0.011, 0.008, p.seam)
            shutter(t, p, q)
        else:
            # Open metal drain grate just ahead of the pans.
            u = q + cut / 2
            span = 1.28 - cut
            b(u, -0.291, 0.919, span, 0.05, 0.002, p.seam)
            for j in (-1, 1):
                b(u, -0.291 + j * 0.025, 0.921, span, 0.004, 0.005, p.trim)
            count = round(span / 0.029)
            for j in range(count):
                b(
                    u + span * ((j + 0.5) / count - 0.5),
                    -0.291,
                    0.922,
                    0.015,
                    0.048,
                    0.004,
                    p.satin,
                )
            pass_pans(t, p, q, title, corner)
    if number is not None:
        t.number(x - 0.36, -0.046, 2.033, str(number), p)
        # Card-reader housing straddles the sill without intersecting the glass.
        u = x + 0.749
        b(u, -0.079, 1.555, 0.244, 0.125, 0.017, p.seam)
        b(u, -0.061, 1.649, 0.286, 0.103, 0.175, p.handle)
        b(u, -0.117, 1.649, 0.246, 0.011, 0.138, p.gasket)
        b(u, -0.124, 1.65, 0.231, 0.006, 0.121, p.screen)
        b(u, -0.13, 1.606, 0.214, 0.006, 0.021, p.seam)
        for i in range(3):
            b(
                u + 0.069 + 0.013 * i,
                -0.135,
                1.607,
                0.008,
                0.004,
                0.007,
                p.lettuce if i == 1 else p.steel,
            )
        b(u, -0.063, 1.974, 0.148, 0.016, 0.208, p.white)
        b(u, -0.075, 2.054, 0.13, 0.008, 0.021, p.red)
        for i in range(4):
            b(u, -0.073, 2.021 - 0.025 * i, 0.109, 0.008, 0.006, p.gray)
    # Head mouldings delineate the glass, illuminated print and projecting pelmet.
    for z in (2.146, 2.742):
        b(x, -0.156, z, 2.789, 0.043, 0.012, p.trim)
        b(x, -0.165, z + 0.009, 2.783, 0.009, 0.005, p.seam)
    for i in (-1, 1):
        b(x + i * 1.393, -0.162, 2.455, 0.011, 0.02, 0.569, p.satin)
    for u in (x - 0.94, x, x + 0.94):
        t.pipe("", (u, -0.238, 2.74), (u, -0.238, 2.749), 0.068, p.seam, 12)


def advert(t, p, x, title, rows):
    """At 02:20 the three captions on the right sit beside the food illustrations."""
    if title == "潮汕牛杂":
        for dx, dz, name in (
            (-0.907, 0.343, "鸡蛋汉堡"),
            (-0.016, 0.565, "酱香饼"),
            (0.877, 0.359, "生煎包"),
        ):
            t.sign(name, x + dx, -0.124, dz, 0.652, 0.138, p.brand)
        breakfast_art(t, p, x)
    elif title == "台湾饭团/手抓饼  肉夹馍":
        t.sign("台湾饭团", x - 0.874, -0.124, 0.443, 0.744, 0.151, p.brand)
        t.sign("手抓饼", x + 0.448, -0.124, 0.58, 0.624, 0.135, p.brand)
        t.sign("肉夹馍", x + 0.448, -0.124, 0.319, 0.624, 0.135, p.brand)
        t.block(x + 0.446, -0.118, 0.443, 1.686, 0.009, 0.042, p.rose)
    else:
        t.sign(
            rows[-1], x, -0.124, 0.454, min(1.728, 0.243 * len(rows[-1])), 0.21, p.red
        )
        t.block(x, -0.119, 0.254, 2.598, 0.014, 0.036, p.rose)
        _plate(t, p, x + 1.081, -0.128, 0.457, 0.217, Random(int(x * 100)))


def stockpot(t, p, u, y, z):
    lathe(
        t,
        u,
        y,
        z,
        [
            (0.17, 0.001),
            (0.197, 0.018),
            (0.202, 0.042),
            (0.202, 0.278),
            (0.211, 0.287),
            (0.211, 0.299),
            (0.196, 0.299),
            (0.19, 0.059),
        ],
        [p.satin, p.satin, p.satin, p.seam, p.trim, p.trim, p.satin],
        20,
    )
    lathe(
        t,
        u,
        y,
        z,
        [
            (0.205, 0.299),
            (0.212, 0.304),
            (0.197, 0.312),
            (0.118, 0.336),
            (0.043, 0.338),
            (0.038, 0.359),
            (0.05, 0.366),
            (0.047, 0.383),
        ],
        [p.trim, p.trim, p.apron, p.apron, p.seam, p.handle, p.handle],
        20,
    )
    for s in (-1, 1):
        for dy in (-0.049, 0.049):
            t.pipe(
                "",
                (u + s * 0.193, y + dy, z + 0.214),
                (u + s * 0.251, y + dy, z + 0.228),
                0.009,
                p.trim,
            )
        t.pipe(
            "",
            (u + s * 0.251, y - 0.056, z + 0.228),
            (u + s * 0.251, y + 0.056, z + 0.228),
            0.013,
            p.handle,
        )


def equipment(t, p, x, kind):
    # The visible prep layer ends at the tiled splashback, no full kitchen implied.
    b = t.block
    folded(
        t,
        x,
        1.94,
        0.834,
        2.178,
        0.68,
        0.026,
        [(0.006, 0), (0, 0.008), (0, 0.07), (0.005, 0.076)],
        [p.seam, p.satin, p.trim],
    )
    for s in (-1, 1):
        for v in (1.66, 2.2):
            b(x + s, v, 0.417, 0.035, 0.035, 0.834, p.satin)
            b(x + s, v, 0.021, 0.04, 0.04, 0.042, p.handle)
        b(x + s * 0.83, 2.212, 1.473, 0.032, 0.033, 1.13, p.satin)
    for h in (1.411, 1.99) if kind != "steam" else (1.99,):
        b(x, 2.065, h, 1.688, 0.36, 0.04, p.trim)
        b(x, 1.884, h - 0.009, 1.686, 0.006, 0.013, p.seam)
    for j in range(4):
        b(x, 2.503, 1.21 + 0.352 * j, 2.577, 0.009, 0.006, p.gray)
    for j in range(5):
        b(x + (j - 2) * 0.535, 2.502, 1.739, 0.006, 0.009, 1.552, p.gray)
    if kind == "steam":
        b(x, 1.9, 1.283, 0.94, 0.63, 0.746, p.satin)
        b(x, 1.569, 1.323, 0.85, 0.033, 0.49, p.gasket)
        for k in range(4):
            b(x, 1.545, 1.148 + k * 0.118, 0.79, 0.045, 0.034, p.trim)
        b(x, 1.562, 1.604, 0.8, 0.046, 0.044, p.red)
        for s in (-1, 1):
            u = x + s * 0.369
            b(u, 1.5, 1.352, 0.024, 0.027, 0.315, p.handle)
            for h in (1.22, 1.48):
                b(u, 1.534, h, 0.026, 0.06, 0.022, p.trim)
        b(x, 1.872, 1.797, 0.496, 0.257, 0.282, p.apron)
        t.pipe("", (x, 1.721, 1.793), (x, 1.748, 1.793), 0.111, p.seam, 20)
        t.pipe("", (x, 1.712, 1.793), (x, 1.721, 1.793), 0.092, p.white, 20)
        for i in range(12):
            a = i * tau / 12
            t.pipe(
                "",
                (x + 0.071 * sin(a), 1.71, 1.793 + 0.071 * cos(a)),
                (x + 0.084 * sin(a), 1.71, 1.793 + 0.084 * cos(a)),
                0.003,
                p.dark,
                5,
            )
        t.pipe("", (x, 1.706, 1.793), (x - 0.051, 1.706, 1.843), 0.005, p.dark)
        for s in (0, 0.057):
            path = [
                (0.222, 1.779),
                (0.425 + s, 1.772),
                (0.534 + s, 1.719),
                (0.629 + s, 1.596),
                (0.659 + s, 1.515),
                (0.684 + s, 0.911),
            ]
            for (a, h), (c, k) in itertools.pairwise(path):
                t.pipe("", (x + a, 1.93 + s, h), (x + c, 1.93 + s, k), 0.022, p.handle)
    elif kind == "pans":
        for dx in (-0.516, 0, 0.516):
            for j in range(3):
                tray(t, p, x + dx, 2.05, 1.431 + j * 0.028, 0.441, 0.329, 0.053)
        for i in range(4):
            bowl(t, p, x - 0.576 + i * 0.382, 1.85, 0.91, 0.141, p.ceramic)
    else:
        for dx in (-0.539, 0.07):
            stockpot(t, p, x + dx, 1.855, 0.91)
        for j in range(5):
            bowl(t, p, x + 0.59, 1.842, 0.909 + j * 0.024, 0.144, p.ceramic)
    for j in range(3):
        bottle(
            t,
            p,
            x + 0.52 - j * 0.126,
            2.037,
            2.01,
            0.049,
            0.206,
            p.chili if j == 1 else p.soil,
        )


def queue(t, p):
    for x in (0.49, 1.8, 3.69, 5.02, 6.22):
        for y in (-3.6, -1.17):
            lathe(
                t,
                x,
                y,
                0,
                [
                    (0.172, 0),
                    (0.172, 0.012),
                    (0.17, 0.024),
                    (0.151, 0.03),
                    (0.055, 0.042),
                    (0.044, 0.05),
                    (0.038, 0.072),
                    (0.032, 0.075),
                    (0.032, 0.853),
                    (0.047, 0.857),
                    (0.047, 0.983),
                    (0.048, 0.987),
                    (0.046, 0.997),
                ],
                [
                    p.gasket,
                    p.satin,
                    p.trim,
                    p.apron,
                    p.trim,
                    p.seam,
                    p.trim,
                    p.satin,
                    p.seam,
                    p.satin,
                    p.gasket,
                    p.trim,
                ],
                16,
            )
            t.block(
                x,
                y + (0.047 if y < -2 else -0.047),
                0.918,
                0.031,
                0.021,
                0.094,
                p.gasket,
            )
        t.block(x, -2.385, 0.918, 0.009, 2.314, 0.064, p.rose)


def condiments(t, p):
    """01:15 and 02:20, freestanding welded buffet table, bottles and utensil box."""
    b = t.block
    for x in (-0.68, 0.68):
        for y in (-0.497, -0.936):
            b(x, y, 0.417, 0.031, 0.031, 0.81, p.satin)
            b(x, y, 0.021, 0.035, 0.035, 0.042, p.handle)
            b(x, y, 0.762, 0.038, 0.038, 0.087, p.seam)
            b(x, y, 0.783, 0.042, 0.042, 0.037, p.trim)
        b(x, -0.716, 0.208, 0.029, 0.44, 0.024, p.satin)
    b(0, -0.497, 0.208, 1.364, 0.029, 0.024, p.satin)
    b(0, -0.929, 0.777, 1.376, 0.029, 0.048, p.satin)
    folded(
        t,
        0,
        -0.718,
        0.800,
        1.454,
        0.521,
        0.032,
        [(0.006, 0), (0, 0.007), (0, 0.038), (0.006, 0.046)],
        [p.seam, p.satin, p.trim],
    )
    # A round stainless tray with a raised rolled bead and two fitted handles.
    u = -0.379
    v = -0.722
    lathe(
        t,
        u,
        v,
        0.846,
        [
            (0.202, 0),
            (0.219, 0.006),
            (0.231, 0.047),
            (0.237, 0.048),
            (0.237, 0.054),
            (0.228, 0.055),
            (0.214, 0.011),
        ],
        [p.satin, p.satin, p.trim, p.trim, p.trim, p.apron],
        28,
    )
    for s in (-1, 1):
        for dx in (-0.068, 0.068):
            t.pipe(
                "",
                (u + dx, v + 0.202 * s, 0.883),
                (u + dx, v + 0.244 * s, 0.89),
                0.004,
                p.trim,
            )
        t.pipe(
            "",
            (u - 0.07, v + 0.244 * s, 0.89),
            (u + 0.07, v + 0.244 * s, 0.89),
            0.006,
            p.trim,
        )
    for j in (-1, 1):
        x = u + 0.098 * j
        y = v - 0.059
        bowl(t, p, x, y, 0.857, 0.089, p.trim)
        t.pipe("", (x, y, 0.893), (x, y, 0.9), 0.072, p.soil if j < 0 else p.chili, 16)
        spoon(t, p, x, y, 0.898, j)
    for i in range(3):
        bottle(
            t,
            p,
            u + 0.092 * (i - 1),
            v + 0.104,
            0.857,
            0.037,
            0.196 + 0.032 * i,
            (p.chili, p.soil, p.waffle)[i],
        )
    # Stainless cutlery dispenser has a narrow dark opening, hinges and a control lamp.
    x = 0.389
    for i in (-0.176, 0.176):
        for j in (-0.143, 0.143):
            t.pipe("", (x + i, v + j, 0.846), (x + i, v + j, 0.866), 0.016, p.handle)
    for h, w, d, H, m in (
        (0.864, 0.473, 0.392, 0.031, p.seam),
        (0.894, 0.461, 0.381, 0.272, p.satin),
        (1.164, 0.471, 0.389, 0.013, p.gasket),
        (1.177, 0.486, 0.401, 0.086, p.apron),
    ):
        folded(
            t,
            x,
            v,
            h,
            w,
            d,
            0.031,
            [(0.006, 0), (0, 0.005), (0, H - 0.005), (0.006, H)],
            [p.trim, m, p.trim],
        )
    b(x, v - 0.195, 1.107, 0.309, 0.014, 0.039, p.handle)
    b(x, v - 0.201, 1.111, 0.256, 0.009, 0.009, p.seam)
    for a in (-0.196, 0.196):
        t.pipe("", (x + a, v - 0.201, 1.037), (x + a, v - 0.188, 1.037), 0.008, p.seam)
    b(x - 0.155, v - 0.195, 0.967, 0.056, 0.011, 0.033, p.seam)
    b(x - 0.155, v - 0.203, 0.967, 0.031, 0.009, 0.016, p.lettuce)
    for i in range(2):
        y = v + 0.11 * i - 0.064
        b(x, y, 1.265, 0.391, 0.08, 0.007, p.seam)
        # Continuous flat handles insert into the two slots. A wider flared
        # grip and slightly varied lean catch the highlights at angle 204.
        for j in range(9):
            a = x - 0.146 + 0.036 * j
            h = 1.365 + 0.011 * ((i + j) % 3)
            lean = 0.036 + 0.005 * ((i + 2 * j) % 3)
            rings = []
            for f, w, d in (
                (0, 0.004, 0.002),
                (0.63, 0.005, 0.002),
                (0.89, 0.01, 0.003),
                (0.973, 0.009, 0.003),
                (1, 0.006, 0.002),
            ):
                rings.append(
                    [
                        t.p(
                            a + f * lean + w * cos(k * pi / 3),
                            y + 0.021 * f + d * sin(k * pi / 3),
                            1.265 + f * (h - 1.265),
                        )
                        for k in range(6)
                    ]
                )
            shell(t, rings, [p.satin, p.seam, p.seam, p.trim])
    for j in range(4):
        bowl(t, p, -0.014, v, 0.846 + j * 0.019, 0.093, p.ceramic)


def breakfast_art(t, p, x):
    # 02:20. The three visible meal illustrations beneath the counter.
    for i in (-1, 0, 1):
        u = x + i * 0.886
        z = 0.332 if i == 0 else 0.585
        t.dot(u, -0.114, z, 0.344, 0.142, p.white, 24)
        t.dot(u, -0.115, z - 0.032, 0.314, 0.085, p.steel, 24)
        t.dot(u, -0.116, z - 0.023, 0.311, 0.08, p.cream_food, 24)
        if i < 0:
            for k in (-1, 1):
                for j, color in enumerate(
                    (p.fried, p.waffle, p.cream_food, p.soup, p.bread, p.caramel)
                ):
                    t.dot(
                        u + 0.137 * k,
                        -0.117 - j * 0.001,
                        z - 0.058 + j * 0.027,
                        0.142 - 0.005 * j,
                        0.045,
                        color,
                        16,
                    )
                t.dot(u + 0.137 * k, -0.124, z + 0.084, 0.082, 0.018, p.waffle, 12)
        elif i == 0:
            rng = Random(140)
            for j in range(14):
                dx = rng.uniform(-0.18, 0.18)
                dy = rng.uniform(-0.028, 0.045)
                v = -0.117 - j * 0.0006
                t.print(
                    "",
                    u + dx,
                    v,
                    z + dy,
                    [(-0.092, -0.047), (0.106, -0.031), (-0.01, 0.064)],
                    p.fried if j % 3 else p.waffle,
                )
                t.dot(u + dx, v - 0.00025, z + dy, 0.012, 0.008, p.herb, 7)
        else:
            for j, (a, b) in enumerate(
                (
                    (-0.09, 0.048),
                    (0.089, 0.048),
                    (-0.172, -0.026),
                    (0, -0.04),
                    (0.172, -0.026),
                )
            ):
                v = -0.117 - j * 0.0015
                t.dot(u + a, v, z + b, 0.094, 0.073, p.fried, 16)
                t.dot(u + a, v - 0.0004, z + b + 0.013, 0.091, 0.058, p.bread, 16)
                t.dot(u + a, v - 0.0008, z + b + 0.045, 0.023, 0.013, p.caramel, 10)

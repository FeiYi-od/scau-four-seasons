# SPDX-License-Identifier: GPL-3.0-only
"""Planting layout reconstructed from the two entrances' visible features."""

from math import sin, cos, tau
from random import Random
from trees import banyan, tree, palm, shrub


def east(g):
    rnd = Random(602)
    r = rnd.uniform
    # Ring of feather palms beyond the curved pavilion.
    for i, (x, y) in enumerate(
        [(17.9, 14.5), (19.95, 16.3), (22.7, 14.9), (27, 6.85), (31, 18), (29.8, 19.6)]
    ):
        palm(g, x, y, 0.326 if i < 4 else 0.128, r(7.8, 12.1), r(2.3, 3.6), 818 + i)
    for i, (x, y) in enumerate(
        [(5.43, 7.2), (6.21, 7.75), (7.2, 7.8), (-6.81, 4), (-7.93, 5.51), (-8.31, 7.22)]
    ):
        shrub(g, x, y, 0.683, r(0.56, 0.81), r(0.52, 0.78), 33 + i, i % 3 != 1)
    for i in range(9):
        a = i * 0.678
        shrub(g, 20 + 3.47 * sin(a), 15 + 3.47 * cos(a), 0.325, r(0.57, 1.05), 0.79, 13 + i)
    for i in range(9):
        a = i * tau / 9
        shrub(g, 27 + 1.7 * cos(a), 6.8 + 1.7 * sin(a), 0.325, 0.72, 0.64, 929 + i, i % 3 == 2)
    for i in range(8):
        shrub(g, 37.65, 1.6 + 2.7 * i, 0.098, 1.65, 1.46, 630 + i, i % 3 == 0)
    for i in range(6):
        tree(g, 39.73, 2.5 + 8.48 * i, 0.098, 8.17 + sin(i) * 1.2, 3.31, 495 + i)
    for i in range(10):
        tree(g, -13, 4.6 + i * 5, 0.002, r(9.6, 15.0), r(4.3, 6.5), 654 + i)
        shrub(g, -9.55, 1.44 + i * 1.29, 0.12, 0.95, 1.37, 654 + i, i % 3 == 0)
    for i in range(8):
        tree(g, 31 + 7.5 * i, 54, 0.098, r(8, 14), r(3.2, 6.3), 110 + i)
    for i in range(8):
        x = -33 + 9.9 * i
        tree(g, x, -38, -0.110, r(10.0, 16.0), r(5.8, 9.0), 87 + i)
    for i in range(6):
        tree(g, 26 + 6.2 * i, -8, 0.10, r(11, 17), r(5.0, 7.0), 910 + i)
    for i in range(5):
        shrub(g, 27.8 + i * 1.88, 3.45, 0.125, 1.5, 1.47, i + 200, i % 2 == 0)


def bamboo(g, x, y, seed):
    m = g.material("Bamboo", "#88943b", 0.49)
    tip = g.material("BambooTips", "#46712a", 0.60)
    node = g.material("Nodes", "#b4b764", 0.64)
    r = Random(seed).uniform
    for j in range(6):
        sx, sy = x + r(-0.15, 0.15), y + r(-0.13, 0.13)
        dx, dy = r(-0.58, 0.58), r(-0.42, 0.42)
        h = r(2.6, 4.3)

        def at(t):
            return (sx + dx * t, sy + dy * t, 0.49 + h * t)

        g.rod("Bamboo", m, at(0), at(1), 0.021, 7)
        for i in range(1, 11):
            g.rod("Bamboo", node, at(0.092 * i), at(0.092 * i + 0.005), 0.025, 7)
            if i < 5:
                continue
            p = at(0.09 * i)
            a = r(0, tau)
            q = (p[0] + cos(a) * 0.30, p[1] + sin(a) * 0.30, p[2] + 0.27)
            g.rod("Bamboo", tip, p, q, 0.006, 4)
            for k in range(5):
                a += 1.25
                q1 = (q[0] + cos(a) * 0.23, q[1] + sin(a) * 0.23, q[2] + r(-0.07, 0.12))
                l = r(0.18, 0.32)
                q2 = (q[0] + cos(a) * l * 1.75, q[1] + sin(a) * l * 1.75, q[2] - 0.10)
                g.mesh(
                    "Bamboo",
                    tip,
                    [
                        q,
                        (q1[0] + 0.034 * sin(a), q1[1] - 0.034 * cos(a), q1[2]),
                        q2,
                        (q1[0] - 0.034 * sin(a), q1[1] + 0.034 * cos(a), q1[2]),
                    ],
                    [(0, 1, 2), (2, 3, 0)],
                )


def west(g):
    r = Random(380).uniform
    # The foreground fig is to the right of the sign. The second one
    # grows behind its left edge, not out of the front planting strip.
    banyan(g, 11.54, 1.23, 0.51, 13.8, 7.34, 237)
    banyan(g, 8.12, 1.36, 0.51, 11.7, 6.41, 276)
    understory(g)
    for i, (x, y) in enumerate([(7.34, 8.50), (7.24, 15.65), (7.05, 23.8), (7.22, 30)]):
        if i < 2:
            banyan(g, x, y, 0.38, 13.73, 7.02 if i == 0 else 6.7, 181 + i)
        else:
            tree(g, x, y, 0.38, 11.4 + i * 0.6, 5.4, 181 + i)
    for k in range(15):
        shrub(g, 7.88 + k * 0.356, 0.176, 0.51, r(0.23, 0.37), r(0.24, 0.34), 441 + k)
    banyan(g, -10.6, 11.2, 1.06, 15.24, 8.76, 377)
    for i in range(5):
        bamboo(g, -8.02 - i * 0.709, 0.52, 1199 + i)
    for j in range(10):
        tree(g, -10.41, 6.85 + j * 5.14, 1.06, r(8, 14), r(4, 6.5), 2399 + j)
        tree(g, 12.86, 6.86 + j * 5.47, 0.098, r(10, 16.3), r(5, 8.8), 934 + j)
    for j in range(5):
        tree(g, (1 if j % 2 else -1) * 9.64, 62 + 4 * j, 0.126, r(10, 14), r(4.9, 8), 993 + j)
    for j in range(23):
        shrub(g, -9.64, 4.99 + 2.24 * j, 1.06, r(0.72, 1.5), 1.68, 786 + j, j % 4 == 2)
        shrub(g, 9.95, 5.63 + 2.35 * j, 0.13, r(1.74, 2.7), 1.36, 125 + j)


def understory(g):
    """Dense banks of curved strap leaves and a sparse layer of bamboo litter."""
    rng = Random(615)
    u = rng.uniform
    tips = [
        g.material("BorderLeaf" + str(i), col, 0.59)
        for i, col in enumerate(("#547835", "#377431", "#467226", "#789245", "#79a34e"))
    ]

    def tuft(x, y, z, h):
        for j in range(12):
            a = tau * j / 12 + u(-0.23, 0.23)
            l = u(0.32, 0.93) * h
            elev = u(0.62, 1.17) * h
            verts = []
            for i in range(6):
                f = i / 5
                w = 0.012 * (1.015 - f**3)
                xx = x + l * f * f * cos(a)
                yy = y + l * f * f * sin(a)
                zz = z + elev * (1.76 * f - 0.86 * f * f)
                verts.extend(
                    [
                        (xx + side * w * sin(a), yy - side * w * cos(a), zz + 0.004 * (not side))
                        for side in (-1, 0, 1)
                    ]
                )
            g.mesh(
                "Understory",
                rng.choice(tips),
                verts,
                [(i, i + 1, i + 4, i + 3) for i in range(15) if i % 3 != 2],
            )

    for i in range(44):
        x = 7.58 + i * 0.13
        edge = max(-0.53 + (x - 8.44) * 0.076, -0.516 + (8.44 - x) * 0.57)
        for j in range(4):
            y = edge + (0.73 - edge) * (j + 0.16) / 4
            tuft(x + u(-0.05, 0.05), y + u(-0.04, 0.04), 0.501, u(0.24, 0.39))
    for i in range(26):
        tuft(-11.25 + 0.14 * i, u(0.26, 0.86), 0.487, u(0.09, 0.22))
    for i in range(33):
        tuft(9.03 + 0.122 * i, u(1.51, 1.88), 0.503, u(0.25, 0.41))

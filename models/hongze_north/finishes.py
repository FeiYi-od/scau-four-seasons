# SPDX-License-Identifier: GPL-3.0-only
"""Local, deterministic dressing. No change to surveyed footprints or door axes."""

from math import cos, sin, tau, hypot
from random import Random


def fittings(g):
    # Countersunk caps in each of the slats and steel feet on the paving.
    g.material("brushed", "#8b8a77", 0.37, 0.72)
    for x, y in [(-10, -10.61), (10, -10.61), (-49.2, -10.98)]:
        for a in (-0.76, 0.76):
            u = x + a
            for k in (-0.19, 0.19):
                g.box("BenchFoot", "metal", (u, y + k, 0.003), (0.121, 0.086, 0.01))
                for off in (-0.044, 0.044):
                    g.rod(
                        "Anchor", "brushed", (u + off, y + k, 0.008), (u + off, y + k, 0.017), 0.009, 6
                    )
            for j in range(5):
                p = (u, y + (j - 2) * 0.105)
                g.rod("SeatScrew", "brushed", (*p, 0.452), (*p, 0.454), 0.008, 10)
            for j in range(3):
                v = y - 0.193 - 0.025 * j
                h = 0.626 + 0.109 * j
                g.rod("BackScrew", "brushed", (u, v - 0.021, h), (u, v + 0.021, h), 0.009, 10)


def edges(g, road, normals):
    rng = Random(4621)
    g.material("ochre", "#af762f", 0.83)
    g.material("russet", "#804321", 0.89)
    g.material("olive", "#8d7e35", 0.85)
    for (x, y), (u, v), n0, n1 in zip(road, road[1:], normals, normals[1:]):
        length = hypot(u - x, v - y)
        if x < -83 or x > 33:
            continue

        def pt(k, offset, z):
            return (
                x + (u - x) * k + offset * (n0[0] + (n1[0] - n0[0]) * k),
                y + (v - y) * k + offset * (n0[1] + (n1[1] - n0[1]) * k),
                z,
            )

        # Actual section breaks on the curved kerb, perpendicular to its axis.
        count = max(1, round(length / 0.84))
        for j in range(count):
            k = (j + 0.5) / count
            g.beam("KerbJoint", "l_joint", pt(k, -3.759, -0.0175), pt(k, -3.522, 0.0255), 0.009, 0.002)
            g.beam("KerbJoint", "l_joint", pt(k, 3.491, -0.0168), pt(k, 3.719, -0.0118), 0.009, 0.002)
        for _ in range(round(length * 4.1)):
            side = rng.choice((-1, 1))
            s, t, z = pt(rng.random(), side * (3.39 - rng.random() ** 3 * 1.19), -0.017)
            if (
                (abs(s) < 3.9 and t > -18.7)
                or (-60 < s < -56 and t > -13.61)
                or (-42 < s < -38 and t > -19.2)
            ):
                continue
            a = rng.uniform(0, tau)
            size = rng.uniform(0.05, 0.134)

            def p(l, w, h):
                return (
                    s + size * (l * cos(a) - w * sin(a)),
                    t + size * (l * sin(a) + w * cos(a)),
                    z + h * size,
                )

            g.mesh(
                "Litter",
                rng.choice(("ochre", "russet", "olive")),
                [
                    p(-0.48, 0, 0.04),
                    p(-0.1, -0.19, 0.02),
                    p(0.48, 0, 0.09),
                    p(-0.1, 0.19, 0.025),
                    p(-0.04, 0, 0.004),
                ],
                [(0, 1, 4), (1, 2, 4), (2, 3, 4), (3, 0, 4)],
            )
        # Slim folded grass blades at the outside edge of the gravel walk.
        for _ in range(round(length * 24)):
            root = pt(rng.random(), -5.65 - rng.uniform(0, 1.4) ** 2, -0.034)
            for j in range(5):
                a = rng.uniform(0, tau)
                height = rng.uniform(0.045, 0.139)
                w = rng.uniform(0.004, 0.012)
                dx, dy = cos(a), sin(a)
                s, t, z = root
                g.mesh(
                    "Verge",
                    rng.choice(("l_pine", "l_sage", "l_bud", "l_sap")),
                    [
                        (s - dy * w, t + dx * w, z),
                        (s + dy * w, t - dx * w, z),
                        (s + dx * height * 0.65, t + dy * height * 0.65, z + height),
                    ],
                    [(0, 1, 2)],
                )

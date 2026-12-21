# SPDX-License-Identifier: GPL-3.0-only
"""Removable evidence scene. Profile follows the photographs, not the host DTM.

Local street traces translated from scau-four-seasons 35d537f at 383469182.
© OpenStreetMap contributors, ODbL 1.0, https://www.openstreetmap.org/copyright
All grading, paving, vegetation and furnishings are inferred. Never appended to campus.
"""

from math import ceil, cos, sin, tau
from random import Random

flat = False


def clamp(v):
    return max(0, min(1, v))


def grade(x, y):
    if flat:
        # Simplified context only. Match the two lane elevations at the entry axes.
        w = clamp((-x - 18.9) / 3.52)
        e = clamp((x - 18.9) / 14.15)
        return (
            -0.48
            + (-0.4 + 0.033 * max(-3.0, min(y + 1.78, 3.0))) * w
            + (0.37 + 0.059 * max(-2.0, min(y + 1.35, 2.0))) * e
        )
    t = clamp((y + 5.8) / 12)
    west = -13.5 + 17 * t
    u = clamp((x - west) / 14)
    return -0.30 - 3.32 * (u * u * (3 - 2 * u))


def grid(g, name, mat, a, b, c, d, offset, step=0.66):
    # Surface edges use continuous height at the photo-derived terrace break.
    nx = max(1, ceil((b - a) / step))
    ny = max(1, ceil((d - c) / step))
    coords = [(a + (b - a) * i / nx, c + (d - c) * j / ny) for i in range(nx + 1) for j in range(ny + 1)]
    vs = [(x, y, grade(x, y) + offset) for x, y in coords]
    fs = [
        (k, k + ny + 1, k + ny + 2, k + 1) for i in range(nx) for j in range(ny) for k in [i * (ny + 1) + j]
    ]
    if -0.06 < offset < 0.034 and name not in ("Center marks",):
        # Extruded edges where pavement meets a lower verge.
        loop = [i * (ny + 1) for i in range(nx)] + [nx * (ny + 1) + j for j in range(ny)]
        loop += [i * (ny + 1) + ny for i in range(nx, 0, -1)] + list(range(ny, 0, -1))
        start = len(vs)
        vs.extend((vs[j][0], vs[j][1], vs[j][2] - 0.154) for j in loop)
        for k, j in enumerate(loop):
            n = (k + 1) % len(loop)
            fs.append((loop[n], j, start + k, start + n))
    g.mesh(name, mat, vs, fs)


def forecourt(g, rng, a, b, c, d, z):
    grid(g, "Joint bed", "slate14", a, b, c, d, -0.019)
    nx = ceil((b - a) / 0.59)
    ny = ceil((d - c) / 0.32)
    w = (b - a) / nx
    h = (d - c) / ny
    for j in range(ny):
        for i in range(nx + j % 2):
            u = a + (i - 0.5 * (j % 2)) * w
            left, right = max(a, u), min(b, u + w)
            g.box(
                "Paver",
                rng.choice(("tile14", "tile14", "tile14", "warm14")),
                ((left + right) / 2, c + (j + 0.5) * h, z - 0.012),
                (right - left - 0.005, h - 0.005, 0.024),
            )


def trunk(g, x, y, h, r, rng, crowns, near):
    z = grade(x, y) - 0.13

    def branch(p, q, r0, r1, k):
        verts = []
        for center, radius in ((p, r0), (q, r1)):
            verts.extend(
                (center[0] + cos(i * tau / k) * radius, center[1] + sin(i * tau / k) * radius, center[2])
                for i in range(k)
            )
        g.mesh(
            "Pale trunks" if near else "Grove",
            "gum14" if near else "bark",
            verts,
            [(i, (i + 1) % k, (i + 1) % k + k, i + k) for i in range(k)],
        )

    def delta(p, angle, reach, lift):
        return p[0] + reach * cos(angle), p[1] + reach * sin(angle), p[2] + lift

    a = rng.random() * tau
    mid = delta((x, y, z), a, h * 0.014, h * 0.26)
    fork = delta(mid, a + 0.45, h * 0.025, h * 0.29)
    foot = delta((x, y, z), a, 0.012, 0.47)
    branch((x, y, z), foot, r * 1.62, r * 1.05, 14)
    branch(foot, mid, r * 1.05, r * 0.89, 14)
    branch(mid, fork, r * 0.89, r * 0.68, 14)
    for i in range(5):
        phi = a + i * 2.4
        start = fork if i else mid
        j = delta(start, phi, h * rng.uniform(0.054, 0.132), h * (0.27 if not i else 0.125 + 0.023 * i))
        branch(start, j, r * 0.51, r * 0.241, 9)
        for t in [-0.73, 0.03, 0.66]:
            q = delta(j, phi + t, h * rng.uniform(0.047, 0.12), h * rng.uniform(0.095, 0.179))
            branch(j, q, r * 0.25, r * 0.053, 7)
            for k in range(2 if near else 1):
                p = delta(q, phi + k * 2.14, rng.uniform(0.13, 0.64), 0.34)
                crowns.append((p, rng.uniform(1.42, 2.46) if near else rng.uniform(1.81, 3.06), i % 3, near))


def build(g):
    rng = Random(140041)
    for k, v in {
        "gum14": "#baa78b",
        "tile14": "#bcaaa1",
        "warm14": "#c7aa94",
        "slate14": "#574f47",
        "kerb14": "#b3aa9d",
        "trunk_lime14": "#e7decb",
        "shade14": "#5f7832",
        "laurel14": "#315327",
        "goldleaf14": "#b98033",
        "fibre14": "#8f9675",
    }.items():
        g.material(k, v, 0.76)
    # Study surface segmented around the small region with varying slope.
    for a, b in [(-96, -14), (-14, 18), (18, 96)]:
        for c, d in [(-94, -6), (-6, 7), (7, 96)]:
            dx = 0.55 if a == -14 else 3.4
            grid(g, "Study lawn", "grass", a, b, c, d, -0.074, dx)
    # Centre lines in the oriented building frame: north 613986246,
    # south 859118672, west 693296581 and east 857432473.
    grid(g, "Pearl River Road", "asphalt", -95, 95, 14.25, 21.62, -0.012)
    grid(g, "West lane", "asphalt", -28.16, -22.95, -12.25, 14.25, -0.016)
    grid(g, "South lane", "asphalt", -28.16, 35.35, -14.45, -10.15, -0.009)
    grid(g, "Yuehan Road", "asphalt", 33.85, 43.25, -92, 92, 0.0)
    for c, d in [(12.4, 14.18), (21.71, 23.37), (-10.07, -8.47)]:
        grid(g, "Public walk", "tile14", -23.47, 35.33, c, d, 0.024)
        for a in range(-23, 35):
            g.beam(
                "Walk seams",
                "slate14",
                (a, c, grade(a, c) + 0.026),
                (a, d, grade(a, d) + 0.026),
                0.009,
                0.004,
            )
    if flat:
        grid(g, "West shoulder", "granite", -22.95, -22.44, -4.75, 1.24, -0.016)
        grid(g, "East shoulder", "granite", 32.86, 33.85, -4.09, 1.78, -0.016)
    for v in (14.20, 21.67, -10.1):
        grid(g, "Curb", "kerb14", -23.45, 35.31, v - 0.074, v + 0.073, 0.035, 0.33)
    for i in range(-19, 20):
        grid(g, "Center marks", "ivory", i * 3.6, i * 3.6 + 1.77, 17.94, 18.033, -0.006, 0.22)
    if not flat:
        forecourt(g, rng, -22.95, -21.57, -4.36, 0.81, -0.30)
        forecourt(g, rng, 20.28, 33.85, -3.12, 0.42, -3.62)
    # Narrow strip alongside, leaving both approaches open.
    for x1, x2 in [(-22, -20.65), (19.04, 21.55)]:
        for c, d in [((0.79 if x1 < 0 else 0.417), 11.95), (-8.47, (-4.35 if x1 < 0 else -3.115))]:
            grid(g, "End walk", "granite", x1, x2, c, d, -0.025)
    crowns = g.crowns = []
    for x in [-20.09, -16.5, -12, -7.75, -3.62, 1.8, 6.45, 10.46, 14.64, 18.74]:
        y = 8.68 + rng.uniform(-0.31, 0.33)
        trunk(g, x, y, rng.uniform(17.7, 24.5), rng.uniform(0.153, 0.254), rng, crowns, True)
    for x in [-16.6, -8.25, 4.27, 12.28, 17.79]:
        trunk(g, x, -7.77, rng.uniform(15.8, 20.6), rng.uniform(0.154, 0.265), rng, crowns, True)
    for a in range(-55, 57, 8):
        for x, y in [(a, 40 + rng.uniform(0, 6)), (a, -38 - rng.uniform(0, 6)), (-47, a), (51, a)]:
            trunk(g, x, y, rng.uniform(10.0, 23.0), 0.3, rng, crowns, False)
    # A low, irregular edge of foliage screens the study surface horizon.
    for i in range(-14, 15):
        for x, y in [(i * 4.4, 45), (i * 4.4, -46), (-53, i * 4.4), (54, i * 4.4)]:
            for j in range(3):
                u = x + rng.uniform(-2.7, 2.7)
                v = y + rng.uniform(-2.6, 2.6)
                h = rng.uniform(0.19, 6.0)
                crowns.append(((u, v, grade(u, v) + h), rng.uniform(3.1, 5.45), j, False))
    for y in (9.7, -7.64):
        for _ in range(880):
            x = rng.uniform(-18.6, 18.65)
            v = y + rng.uniform(-0.29, 0.29)
            z = grade(x, v) - 0.08
            h = rng.uniform(0.16, 0.58)
            for j in range(6):
                a = rng.random() * tau
                dx = cos(a)
                dy = sin(a)
                l = h * rng.uniform(0.3, 0.85)
                w = 0.028
                g.mesh(
                    "Understorey",
                    rng.choice(("laurel14", "shade14", "leaf", "leaf_light")),
                    [
                        (x, v, z),
                        (x + l * 0.52 * dx + w * dy, v + l * 0.52 * dy - w * dx, z + h * 0.56),
                        (x + l * dx, v + l * dy, z + h),
                        (x + l * 0.52 * dx - w * dy, v + l * 0.52 * dy + w * dx, z + h * 0.6),
                    ],
                    [(0, 1, 2), (0, 2, 3)],
                )
    for _ in range(525):
        x = rng.uniform(-27, 33)
        y = rng.choice([14.68, 21.28, -10.55]) + rng.uniform(-0.216, 0.224)
        z = grade(x, y) + 0.006
        a = rng.uniform(0, tau)
        dx, dy = cos(a), sin(a)
        l = rng.uniform(0.036, 0.076)
        g.mesh(
            "Dry leaves",
            "goldleaf14",
            [
                (x - dx * l, y - dy * l, z),
                (x + dy * 0.018, y - dx * 0.018, z + 0.003),
                (x + dx * l, y + dy * l, z + 0.002),
                (x - dy * 0.018, y + dx * 0.018, z + 0.009),
            ],
            [(0, 1, 2), (0, 2, 3)],
        )


def approaches(g):
    # Independent stair and sloped landing for the existing model terrain.
    def segment(label, key, x0, x1, y0, y1, pair_a, pair_b):
        a, b = pair_a
        c, d = pair_b
        corners = [(x0, y0, a), (x1, y0, c), (x1, y1, d), (x0, y1, b)]
        pts = [(x, y, -1.28) for x, y, z in corners] + corners
        g.mesh(
            label,
            key,
            pts,
            [(3, 2, 1, 0), (4, 5, 6), (4, 6, 7)]
            + [(j, (j + 1) % 4, (j + 1) % 4 + 4, j + 4) for j in range(4)],
        )

    # Each end stops on the R74.4 slow lane. No curb or carriageway edits.
    for i in range(4):
        z = -0.30 - i * 0.164
        pair = (z - 0.026 * i / 3, z + 0.026 * i / 3)
        x = -21.57 - i * 0.2225
        segment("Approach.West", "stair", x - 0.2225, x, -4.34, 0.78, pair, pair)
    # Grade the sides independently. The reduced width of the final overlap
    # leaves the original curb visible. Tops are relative to the threshold.
    xs = [20.28, 21.8, 24, 27, 30, 32, 33.05]
    tops = [
        (-0.30, -0.30),
        (-0.292, -0.247),
        (-0.27, -0.198),
        (-0.244, -0.123),
        (-0.222, -0.049),
        (-0.209, -0.018),
        (-0.218, -0.009),
    ]
    for a, b, pa, pb in zip(xs, xs[1:], tops, tops[1:]):
        segment("Approach.East", "granite", a, b, -3.11, 0.41, pa, pb)

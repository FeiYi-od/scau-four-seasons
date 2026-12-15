# SPDX-License-Identifier: GPL-3.0-only
"""Detailed curb return on the south side of Yangtze Road. Geometry is in the street's frame,
not in camera space. The 12:10.500 view and subsequent views provide a guide to the curve.
Actual control points are fitted onto the existing road edge and floor; scale remains estimated.
"""

import math, random
from math import sin, cos, pi
from mathutils import Vector as V, Matrix as M
import bpy as b
import numpy as np
from street66 import Build, finish, leafmaterials, scatter
from world66 import hit
from camera66 import Track
import profile67 as k
from surface66 import Graph

Z = V((0, 0, 1))


def sat(t):
    return max(0.0, min(1.0, t))


def smooth(a, c, t):
    t = sat((t - a) / (c - a))
    return t * t * (3 - 2 * t)


def _path(controls, step):
    p = np.array(controls, float)
    path = []
    for j in range(len(p) - 1):
        a = p[max(0, j - 1)]
        v = p[j]
        t = p[j + 1]
        u = p[min(j + 2, len(p) - 1)]
        for h in np.linspace(0.0, 1.0, 48, endpoint=False):
            path.append(
                v
                + 0.5
                * ((t - a) * h + (2 * a - 5 * v + 4 * t - u) * h**2 + (3 * (v - t) + u - a) * h**3)
            )
    path = np.vstack([path, p[-1]])
    lengths = np.r_[0.0, np.cumsum(np.linalg.norm(np.diff(path[:, :2], axis=0), axis=1))]
    d = np.linspace(0.0, lengths[-1], round(lengths[-1] / step) + 1)
    points = np.column_stack([np.interp(d, lengths, x) for x in path.T])
    tangent = np.gradient(points[:, :2], axis=0)
    inward = (
        np.column_stack([tangent[:, 1], -tangent[:, 0]]) / np.linalg.norm(tangent, axis=1)[:, None]
    )
    return d, points, inward


def concrete(label, l):
    g = Graph(label)
    t = g.noise(2.7, 4, 0.43)
    r = g.noise(62.0, 2, 0.25)
    a = g.noise(17.0, 3, 0.18)
    rim = g.col(
        "MIX",
        (l * 0.47, l * 0.456, l * 0.401, 1),
        (l * 1.34, l * 1.28, l * 1.11, 1),
        g.rem(t, 0.225, 0.785),
    )
    algae = g.rem(g.op("ADD", t, g.op("MULTIPLY", a, 0.43)), 0.31, 0.59, 0.53, 0.015)
    c = g.col("MIX", rim, (0.058, 0.062, 0.023, 1), algae)
    g.bsdf("Base Color", g.col("MULTIPLY", c, g.rem(r, 0.12, 0.85, 0.83, 1.18)))
    g.bsdf("Normal", g.normal(r, 0.0017, 0.26, g.normal(a, 0.0016, 0.2)))
    g.bsdf("Roughness", g.rem(a, 0.19, 0.81, 0.766, 0.944))
    g.m.diffuse_color = (l, l * 0.94, l * 0.83, 1)
    return g.m


def apply(w):
    if w.key != "lane" or "splitter67" in w.report:
        return
    tr = Track(w)
    c, _ = tr.at(k.CHAIN)
    _, hd = tr.at(k.CHAIN - 3)
    x = V((cos(hd), sin(hd), 0))
    y = V((x.y, -x.x, 0))
    c.z = hit(w.road, c.x, c.y)

    def pt(u, v, z):
        return c + x * u + y * v + Z * z

    # The actual site rises slightly towards the island. Elevations here meet the existing mesh,
    # including its crossfall, rather than treating the projection as survey-grade.
    controls = [
        (-13.1, -3.698, 0.213),
        (-6.55, -3.695, 0.196),
        (-2.45, -3.683, 0.185),
        (-0.52, -3.693, 0.175),
        (0.32, -3.693, 0.172),
        (1.32, -3.74, 0.168),
        (2.81, -3.994, 0.169),
        (4.25, -4.22, 0.17),
        (5.90, -4.54, 0.17),
        (6.83, -4.845, 0.18),
        (7.64, -5.34, 0.187),
        (8.30, -5.912, 0.192),
        (8.92, -6.528, 0.197),
        (9.28, -7.24, 0.203),
        (9.47, -8.17, 0.215),
        (9.43, -9.26, 0.232),
        (9.22, -10.48, 0.255),
        (8.57, -12.44, 0.294),
        (8.10, -13.86, 0.327),
    ]
    d, r, n = _path(controls, 0.379)
    rng = random.Random(73103)

    # Two radii. A low grey lip at the driving surface and a higher painted planting rim.
    def strip(row, inside, z=0.0):
        p = r[row]
        a = n[row]
        return pt(p[0] + inside * a[0], p[1] + inside * a[1], p[2] + z)

    def face(j, t, a, z):
        return strip(j, a, z).lerp(strip(j + 1, a, z), t)

    def floorstrip(buf, j, strt, stop, a0, a1, z0, z1, mat):
        v = [
            face(j, t, a, z)
            for z in (z0, z1)
            for t, a in ((strt, a0), (stop, a0), (stop, a1), (strt, a1))
        ]
        buf.add(
            v,
            [(0, 3, 2, 1), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)],
            mat,
        )

    pave = Build(w)
    kerb = Build(w)
    wall = Build(w)
    litter = Build(w)
    cover = Build(w)
    soil = Build(w)
    stone = [
        concrete("教二转角 · 麻面灰花岗岩 " + str(j + 1), l)
        for j, l in enumerate((0.247, 0.29, 0.315, 0.336))
    ]
    old = [
        concrete("教二内圈 · 退色石灰 " + str(j + 1), l) for j, l in enumerate((0.448, 0.51, 0.548))
    ]
    sand = concrete("教二转角 · 砂浆暗缝", 0.107)
    ground = w.getmat("moss")
    dry = leafmaterials()
    turf = []
    # Source bin and kerb are small, unlabelled and low in the photographs.
    # This is a short masonry path, with a widened landing before the intersection, not a road marking.
    flag = [
        finish(
            "小径 · 花岗石 " + str(i),
            (0.307 + 0.015 * i, 0.293 + 0.013 * i, 0.267 + 0.01 * i),
            0.836,
            0.0,
            0.22,
        )
        for i in range(5)
    ]
    # Avoid self-intersection at the tight inner radius.
    widths = (0.719 + 0.501 * np.array([smooth(-1, 2, t) for t in r[:, 0]])) * (
        1.0 - 0.27 * np.array([smooth(18.2, 20.9, t) for t in d])
    )
    widths *= 1 - 0.41 * np.array([smooth(20, 23, t) for t in d])
    widths = np.maximum(0.52, widths)
    floorpts = []

    def fp(j, t, k, h):
        return strip(j, widths[j] * k, h).lerp(strip(j + 1, widths[j + 1] * k, h), t)

    def block(buf, j, lo, hi, k0, k1, z0, z1, mat):
        v = [fp(j, t, q, z) for z in (z0, z1) for t, q in ((lo, k0), (hi, k0), (hi, k1), (lo, k1))]
        buf.add(
            v,
            [(0, 3, 2, 1), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)],
            mat,
        )

    for j in range(len(d) - 1):
        floorstrip(
            kerb,
            j,
            0.004,
            0.996,
            -0.012,
            0.162,
            -0.19,
            0.078 + rng.uniform(-0.0021, 0.0014),
            rng.choice(stone),
        )
        block(pave, j, 0.0, 1.0, 0.0, 1.0, -0.163, 0.061, sand)
        for a in range(3):
            qa = (0.17 + (widths[j] - 0.17) * a / 3) / widths[j]
            qb = (0.17 + (widths[j] - 0.17) * (a + 1) / 3) / widths[j]
            block(
                pave,
                j,
                0.009,
                0.991,
                qa + 0.0031,
                qb - 0.003,
                0.055,
                0.074 + 0.00075 * sin(0.81 * j + 0.6 * a),
                rng.choice(flag),
            )
        block(
            wall,
            j,
            0.005,
            0.996,
            0.988,
            1.174,
            -0.092,
            0.215 + 0.0026 * sin(j * 0.81),
            rng.choice(old),
        )
        if rng.random() < 0.68:
            p = fp(j, rng.random(), rng.uniform(0.28, 0.87), 0.075)
            scatter(litter, dry, rng, p, rng.uniform(0.453, 0.922))
        if rng.random() < 0.83:
            p = face(j, rng.random(), -rng.uniform(0.056, 0.24), 0.0)
            h = hit(w.road, p.x, p.y)
            if h != None:
                p.z = h + 0.001
                if hit(w.ramp, p.x, p.y, h) <= h + 0.001:
                    scatter(litter, dry, rng, p, rng.uniform(0.48, 1.06))
    # Soft soil returns to existing grade; do not extend the bed through the building edge.
    vv = []
    ff = []
    q = 7
    for j, t in enumerate(d):
        span = 0.965 + 0.58 * smooth(2, 8, t) - 1.12 * smooth(15.5, 20.6, t)
        for i in range(q + 1):
            f = i / q
            p = strip(j, widths[j] * 1.112 + span * f)
            h0 = hit(w.ground, p.x, p.y, p.z - 0.21) - 0.025
            p.z = h0 + (p.z + 0.188 + 0.027 * sin(t * 0.9 + 2.1 * f) - h0) * (
                1.0 - smooth(0.19, 1.0, f)
            ) * smooth(0.0, 1.0, t) * (1 - smooth(d[-1] - 1.36, d[-1], t))
            vv.append(p)
            if j and i:
                g = len(vv) - 1
                ff.append((g - q - 2, g - 1, g, g - q - 1))
    soil.add(vv, ff, ground, True)
    bed = soil.done("教二西侧 · 分岔草角与老树池")
    kerb.done("教二西侧 · 岔口外沿弧形侧石", 0.0042)
    pave.done("教二西侧 · 老砖转角与行走面", 0.0027)
    wall.done("教二西侧 · 草岛内沿分段白灰", 0.0037)
    litter.done("教二西侧 · 石缝边落叶")
    b.context.view_layer.update()
    # One of the old procedural trees would occupy the sidewalk in the new survey.
    seen = []
    for o in tuple(w.s.objects):
        if o.type != "MESH" or o.hide_render:
            continue
        if not o.name.startswith(
            (
                "G66 · 细叶榕",
                "G66 · 树穴",
                "矮灌",
                "R66 · 草丛",
                "R66 · 沿阶草",
                "草丛",
                "沿阶草",
                "蕨丛",
                "小乔",
            )
        ):
            continue
        p = o.matrix_world.translation
        dx = (p - c) @ x
        dy = (p - c) @ y
        if -11.0 < dx < 9.6 and -8.75 < dy < -3.45:
            if o.name.startswith("G66") and abs(dx - 1.72) > 0.85:
                continue
            o.hide_render = True
            o.hide_viewport = True
            seen.append(o.name)
    if hasattr(w, "eco"):
        for _ in range(127):
            j = rng.randrange(3, len(d) - 5)
            p = strip(j, widths[j] * 1.18 + rng.uniform(0.04, 0.43))
            z = hit(bed, p.x, p.y)
            g = hit(w.ground, p.x, p.y)
            if z != None and g != None and g + 0.085 < z:
                w.eco.at(
                    "g" if rng.random() > 0.106 else "l",
                    p.x,
                    p.y,
                    z - 0.018,
                    rng.uniform(0.21, 0.46),
                )
    w.report["splitter67"] = {
        "segments": len(d) - 1,
        "sources": ["BV18EcFzPEE3 f21915", "OSM 6508613048 candidate"],
        "path_m": round(d[-1], 3),
        "removed_roots": seen,
        "surveyed": False,
    }
    return bed

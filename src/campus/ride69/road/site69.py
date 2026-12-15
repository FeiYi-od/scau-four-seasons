# SPDX-License-Identifier: GPL-3.0-only
"""R69, worn asphalt and the sheltered SCAU right-hand drain. All geometry in world metres."""

from street66 import Build, finish, leafmaterials, scatter
from world66 import hit
from surface66 import Graph
from mathutils import Vector as V
from math import sin, cos, pi
from random import Random
import bpy as b
from camera66 import Track
import profile67 as k


def dot(g, t, u):
    n = g.node("VectorMath", -1470)
    n.operation = "DOT_PRODUCT"
    g.L(t, n.inputs[0])
    n.inputs[1].default_value = u
    return n.outputs[1]


def replace(o, fn):
    for slot in o.material_slots:
        if slot.material:
            out = fn(slot.material)
            if out:
                slot.material = out


def wall(old):
    g = Graph("教二 · 石灰脚线与苔迹")
    # Different scales for washed render, rain streaks and the splash-zone roughness.
    coord = g.v("MULTIPLY", g.xyz, (4.6, 4.6, 0.58))
    n = g.noise(1.72, 4, 0.24)
    r = g.noise(2.4, 3, 0.12, coord)
    v = g.noise(11.0, 4, 0.2)
    p = g.noise(64.0, 3, 0.08)
    height = dot(g, g.v("SUBTRACT", g.xyz, (-1187.983, 182.959, 11.817)), (-0.013, 0.004, 1.0))
    dark = g.rem(g.op("ADD", height, g.rem(v, 0.12, 0.77, -0.093, 0.063)), 0.123, 0.235, 1.0, 0.0)
    water = g.rem(
        g.op("ADD", g.op("MULTIPLY", r, 0.7), g.op("MULTIPLY", n, 0.3)), 0.47, 0.78, 0.0, 0.42
    )
    cal = g.col("MIX", (0.383, 0.372, 0.324, 1), (0.63, 0.64, 0.571, 1), g.rem(n, 0.16, 0.85))
    cal = g.col("MIX", cal, (0.14, 0.119, 0.088, 1), water)
    cal = g.col(
        "MIX",
        cal,
        (0.109, 0.104, 0.058, 1),
        g.op("MULTIPLY", dark, g.rem(v, 0.23, 0.76, 0.24, 0.78)),
    )
    g.bsdf("Base Color", cal)
    g.bsdf("Normal", g.normal(p, 0.0013, 0.25, g.normal(v, 0.0025, 0.21)))
    g.bsdf("Roughness", g.rem(p, 0.25, 0.75, 0.65, 0.91))
    g.m.diffuse_color = (0.452, 0.441, 0.415, 1)
    return g.m


def apply(w):
    s = w.s
    tr = Track(w)
    cen, hd = tr.at(k.CHAIN)
    _, hd = tr.at(k.CHAIN - 3)
    X = V((cos(hd), sin(hd), 0))
    Y = V((X.y, -X.x, 0))
    Z = V((0, 0, 1))
    tile = next(o for o in s.objects if o.name.startswith("扬子江路 · 转角随形路缘"))
    low = next(o for o in s.objects if o.name.startswith("教二 · 湿痕坡脚"))
    replace(low, wall)
    rng = Random(691215)

    def edge(u):
        # Local road boundary only, independent of shot or camera.
        a = 2.87
        z = 4.52
        p = cen + X * u
        for _ in range(13):
            q = (a + z) * 0.5
            t = p + Y * q
            if hit(w.road, t.x, t.y) is not None:
                a = q
            else:
                z = q
        return a

    us = [-0.09 * i for i in range(0, 97)]
    us = sorted(us + [0.09 * i for i in range(1, 142)])
    vs = [edge(u) for u in us]

    def line(u):
        a = max(0.0, min(len(us) - 1.0001, (u - us[0]) / 0.09))
        i = int(a)
        return vs[i] + (vs[i + 1] - vs[i]) * (a - i)

    def pt(u, d=0.0):
        p = cen + X * u + Y * (line(u) + d)
        if d > 0:
            z = hit(tile, p.x, p.y)
        else:
            z = hit(w.road, p.x, p.y)
            if abs(u) < 1.0 and z is not None:
                z = max(z, hit(w.ramp, p.x, p.y, z))
        if z == None:
            return
        p.z = z
        return p

    buf = Build(w)
    soil = Build(w)
    mat = leafmaterials()
    earth = [
        finish("枝沫与砂石", h, 0.88, 0.0, 0.31)
        for h in (
            (0.081, 0.053, 0.025),
            (0.127, 0.093, 0.058),
            (0.093, 0.086, 0.069),
            (0.187, 0.173, 0.139),
            (0.047, 0.035, 0.018),
        )
    ]

    # Ribbons of actual silt at the existing gutter. The nearest extent is still well clear of the wheels.
    def windrow(a, z, d, wide, mat):
        vs = []
        fs = []
        n = max(7, int((z - a) / 0.023))
        for i in range(n + 1):
            t = i / n
            u = a + (z - a) * t
            q = (
                (0.1 + 0.9 * sin(pi * t) ** 0.5)
                * wide
                * (0.78 + 0.14 * sin(51 * u) + rng.uniform(-0.16, 0.12))
            )
            pair = [pt(u, d - q * 0.35), pt(u, d), pt(u, d + q * 0.36)]
            if any(p is None for p in pair):
                return
            for j, p in enumerate(pair):
                vs.append(p + Z * (0.0008 if j != 1 else 0.001 + q * 0.057))
            if i:
                j = i * 3
                fs.extend(((j - 3, j - 2, j + 1, j), (j - 2, j - 1, j + 2, j + 1)))
        soil.add(vs, fs, mat, True)

    for u in [
        -3.6,
        -1.76,
        -0.83,
        0.9,
        1.33,
        1.75,
        2.31,
        3.98,
        4.28,
        4.91,
        5.5,
        6.24,
        7.35,
        9.4,
        10.1,
    ]:
        windrow(u, u + rng.uniform(0.18, 0.72), -0.063, 0.086, rng.choice(earth[:3]))
        if u > -0.86:
            windrow(u, u + rng.uniform(0.16, 0.84), 0.652, 0.101, rng.choice(earth[:3]))
    clusters = [
        (-1.02, -0.18),
        (-0.86, -0.29),
        (0.98, -0.22),
        (1.63, -0.17),
        (4.62, -0.23),
        (6.0, -0.16),
        (7.31, -0.18),
        (8.27, -0.13),
        (9.61, -0.16),
        (11.04, -0.25),
        (-2.65, 0.52),
        (1.98, 0.46),
        (3.15, 0.49),
        (3.63, 0.55),
        (6.5, 0.44),
        (8.19, 0.3),
        (9.04, 0.58),
        (10.0, 0.36),
    ]

    def piece(u, d, fall=True, scale=1.0):
        if abs(d) < 0.05 or (d > 0.0 and not 0.149 < d < 0.646):
            return 0
        p = pt(u, d)
        if p is None:
            return 0
        if fall:
            scatter(buf, mat, rng, p + Z * 0.0006, rng.uniform(0.60, 1.15) * scale)
        else:
            r = rng.uniform(0.0027, 0.011)
            points = [p + Z * r * 0.53]
            for j in range(5):
                a = j * 2 * pi / 5
                points.append(p + X * r * cos(a) + Y * r * 0.69 * sin(a) - Z * 0.0008)
            soil.add(
                points, [(0, (j + 1) % 5 + 1, j + 1) for j in range(5)], rng.choice(earth), False
            )
        return 1

    count = 0
    for u, d in clusters:
        for _ in range(rng.randint(7, 22)):
            count += piece(rng.gauss(u, 0.21), rng.gauss(d, 0.121), True, 0.87)
        for _ in range(27):
            piece(rng.gauss(u, 0.18), rng.gauss(d, 0.101), False)
    # A few detached tree leaves on the open side of the longitudinal seam.
    for _ in range(27):
        u = rng.uniform(-2.65, 12.3)
        d = rng.uniform(-4.41, -2.25)
        if abs(u) > 1.0:
            count += piece(u, d, True, 0.8)
    for _ in range(7):
        count += piece(rng.uniform(-1.08, -0.987), rng.uniform(-1.83, -1.52), True, 0.54)
    buf.done("教二 · 低墙边缘随风聚拢的落叶")
    soil.done("教二 · 路肩泥砂与细石")
    w.report["site69"] = {
        "leaves": count,
        "scanned": False,
        "layers": ["limewash", "road sediment", "fallen foliage"],
    }

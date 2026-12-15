# SPDX-License-Identifier: GPL-3.0-only
"""Station and verge details, in the original metric coordinate system. Sets of props,
soil and camera choreography are inferred. No invented entrance signs or parking rules."""

import bpy as b, math, os, random, json
from pathlib import Path
from math import sin, cos, pi, radians as rad
from mathutils import Vector as V, Matrix as M
from world66 import A, DIR, hit, js, D
from camera66 import Track, PATHS
from surface66 import Graph

Z = V((0, 0, 1))


def finish(name, color, r=0.68, metal=0.0, grain=0.36):
    g = Graph(name)
    g.m.diffuse_color = (*color, 1)
    g.bsdf("Metallic", metal)
    g.bsdf("Roughness", r)
    if grain:
        n = g.noise(2.85, 4, 0.23)
        q = g.noise(127.0, 2, 0.03, x=-950)
        g.bsdf(
            "Base Color",
            g.col("MULTIPLY", (*color, 1), g.rem(n, 0.25, 0.74, 1.0 - grain, 1.0 + grain * 0.7)),
        )
        g.bsdf("Normal", g.normal(q, 0.0012, 0.27))
        g.bsdf("Roughness", g.rem(q, 0.25, 0.78, r * 0.76, min(0.95, r * 1.18)))
    else:
        g.bsdf("Base Color", (*color, 1))
    return g.m


class Build:
    def __init__(self, w):
        self.v = []
        self.f = []
        self.mi = []
        self.mat = []
        self.w = w
        self.soft = []

    def add(self, vs, fs, m, soft=False):
        if m not in self.mat:
            self.mat.append(m)
        ii = self.mat.index(m)
        base = len(self.v)
        self.v.extend(vs)
        for f in fs:
            self.f.append(tuple(i + base for i in f))
            self.mi.append(ii)
            self.soft.append(soft)

    def box(self, o, size, m, yaw=0.0):
        o = V(o)
        x, y, z = V(size) * 0.5
        u = V((cos(yaw), sin(yaw), 0)) * x
        v = V((-sin(yaw), cos(yaw), 0)) * y
        self.add(
            [
                o + i * u + j * v + k * Z
                for k in (-z, z)
                for i, j in ((-1, -1), (1, -1), (1, 1), (-1, 1))
            ],
            ((0, 3, 2, 1), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)),
            m,
        )

    def rod(self, a, c, r, m, n=8, t=None):
        a = V(a)
        c = V(c)
        u = (c - a).normalized()
        v = u.orthogonal().normalized()
        w = u.cross(v)
        t = t if t else r
        vv = [
            p + h * (v * cos(i * 2 * pi / n) + w * sin(i * 2 * pi / n))
            for p, h in ((a, r), (c, t))
            for i in range(n)
        ]
        ff = [(i, (i + 1) % n, (i + 1) % n + n, i + n) for i in range(n)]
        self.add(vv, ff, m, True)
        self.add(vv[:n], [tuple(range(n - 1, -1, -1))], m)
        self.add(vv[n:], [tuple(range(n))], m)

    def done(self, name, bevel=0.0):
        if not self.v:
            return
        m = D.meshes.new(name)
        m.from_pydata(self.v, [], self.f)
        for mat in self.mat:
            m.materials.append(mat)
        m.polygons.foreach_set("material_index", self.mi)
        m.polygons.foreach_set("use_smooth", self.soft)
        m.update()
        o = D.objects.new(name, m)
        self.w.extra.objects.link(o)
        if bevel:
            mod = o.modifiers.new("迎光倒角", "BEVEL")
            mod.width = bevel
            mod.segments = 2
            mod.limit_method = "ANGLE"
            mod.angle_limit = 0.72
            mod.harden_normals = True
        return o


def stock(w, color):
    if not hasattr(w, "station"):
        w.station = {}
    if color not in w.station:
        with D.libraries.load(str(DIR / (color + ".blend")), link=False) as (r, d):
            d.collections = [{"yellow": "小黄 · 紫荆出行", "blue": "小蓝 · 哈啰"}[color]]
        w.station[color] = d.collections[0]
        if (DIR / "fit66.py").exists():
            import fit66

            fit66.parked(w, w.station[color], color)
    return w.station[color]


def bike(w, color, loc, yaw):
    stock(w, color)
    o = D.objects.new(("小蓝" if color == "blue" else "小黄") + " · 停靠", None)
    w.extra.objects.link(o)
    o.instance_type = "COLLECTION"
    o.instance_collection = w.station[color]
    o.empty_display_size = 0.08
    o.location = loc
    o.rotation_euler.z = yaw
    return o


def person(w, name, height, loc, angle):
    if os.getenv("CAST66", "1") == "0":
        return
    src = A / "people" / (name + ".glb")
    saved = set(D.objects)
    b.ops.import_scene.gltf(filepath=str(src), import_pack_images=True)
    items = [o for o in D.objects if o not in saved]
    top = [o for o in items if not o.parent]
    ms = [o for o in items if o.type == "MESH"]
    b.context.view_layer.update()
    bb = [o.matrix_world @ V(v) for o in ms for v in o.bound_box]
    mn = V(tuple(min(p[i] for p in bb) for i in range(3)))
    mx = V(tuple(max(p[i] for p in bb) for i in range(3)))
    if mx.z - mn.z < 1.0e-6:
        raise RuntimeError(src.name)
    c = (mn + mx) / 2
    c.z = mn.z
    q = height / (mx.z - mn.z)
    pivot = D.objects.new("课前 · " + name, None)
    w.extra.objects.link(pivot)
    pivot.empty_display_size = 0.085
    for o in items:
        for col in list(o.users_collection):
            col.objects.unlink(o)
        w.extra.objects.link(o)
    for o in top:
        old = o.matrix_world.copy()
        o.parent = pivot
        o.matrix_parent_inverse = M.Identity(4)
        o.matrix_basis = M.Translation(-c) @ old
    pivot.location = loc
    pivot.rotation_euler.z = angle
    pivot.scale = (q, q, q)
    return pivot


def palette(w):
    return dict(
        iron=finish("灰铁排水", (0.036, 0.037, 0.033), 0.56, 0.43),
        al=finish("氧化铝", (0.39, 0.39, 0.371), 0.43, 0.81),
        dark=finish("车棚舊漆", (0.029, 0.056, 0.054), 0.51, 0.44),
        cream=finish("石灰线", (0.55, 0.52, 0.417), 0.62, 0.03),
        yellow=finish("旧黄漆", (0.748, 0.36, 0.027), 0.59, 0.09),
        rubber=finish("沥青修缝", (0.025, 0.024, 0.02), 0.812),
        edge=w.getmat("curb"),
        slab=w.getmat("paving"),
        soil=w.getmat("dirt"),
    )


def grate(g, p, yaw, m):
    dark = m["iron"]
    o = V(p)
    X = V((cos(yaw), sin(yaw), 0))
    Y = Z.cross(X)
    g.box(o + Z * 0.001, (0.682, 0.354, 0.007), m["rubber"], yaw)
    for side in (-1, 1):
        g.box(o + side * 0.159 * Y + Z * 0.006, (0.682, 0.036, 0.009), dark, yaw)
    for k in range(19):
        g.box(o + X * (0.036 * (k - 9)) + Z * 0.006, (0.022, 0.283, 0.009), dark, yaw)
    for k in (-1, 1):
        for s in (-1, 1):
            a = o + X * (0.308 * k) + Y * (0.156 * s) + Z * 0.010
            g.rod(a, a + Z * 0.004, 0.0065, m["al"], 6)


def leafmaterials():
    return [
        finish("榕树落叶", c, 0.64, 0, 0.25)
        for c in [
            (0.076, 0.039, 0.016),
            (0.307, 0.168, 0.039),
            (0.128, 0.139, 0.025),
            (0.243, 0.104, 0.023),
            (0.436, 0.33, 0.067),
            (0.087, 0.043, 0.009),
            (0.164, 0.073, 0.018),
        ]
    ]


def scatter(g, ms, rng, p, d):
    # Narrow folded leaf, bent shoulders and tip. Curl is more pronounced on dry specimens.
    p = V(p)
    f = rng.uniform(-pi, pi)
    X = V((cos(f), sin(f), 0))
    Y = Z.cross(X)
    l = rng.uniform(0.049, 0.109) * d
    w = l * rng.uniform(0.132, 0.236)
    t = rng.uniform(0.018, 0.136)
    vs = []
    fs = []
    for i, half in enumerate((0.04, 0.764, 1.0, 0.75, 0.37, 0.017)):
        u = i * 0.2
        h = t * l * (u - 0.43) ** 2 * 2.81
        c = p + X * (u - 0.5) * l + Y * 0.066 * l * sin(pi * u) + Z * (0.0008 + h)
        vs += [
            c - Y * half * w + Z * 0.002 * half,
            c + Z * w * 0.22 * half,
            c + Y * half * w + Z * 0.0004 * half,
        ]
        if i:
            fs.extend(
                (
                    (i * 3 - 3, i * 3, i * 3 + 1, i * 3 - 2),
                    (i * 3 - 2, i * 3 + 1, i * 3 + 2, i * 3 - 1),
                )
            )
    g.add(vs, fs, rng.choice(ms), True)


def floor_at(w, x, y):
    if not hasattr(w, "base_objects"):
        w.base_objects = [
            o
            for o in w.s.objects
            if o.type == "MESH"
            and o.name.replace("H64 试景 · ", "").startswith(
                (
                    "路缘石及慢行带",
                    "校园车行道",
                    "入口铺地与校道侧缘",
                    "路侧立缘",
                    "人行道与连通路径",
                    "车道缘面",
                    "五山地貌",
                    "铺装收口",
                )
            )
        ]
    return max(hit(o, x, y, -150.0) for o in w.base_objects)


def north(w, m, ms, rng):
    # Dining apron reference plh-28. Modelled slab is a continuation of the measured stair apron.
    x0 = 1219.57
    y0 = 624.20
    z = -1.665
    slab = Build(w)
    slab.box((x0, 625.828, z - 0.166), (30.215, 17.936, 0.332), m["slab"])
    slab.done("稻香园 · 餐前广场延续", 0.006)
    # The specific pick-up point is a storytelling assumption.
    w.pickup = V((1218.73, y0, z)), rad(92), z
    for j in [-7, -6, -5, -4, -3, 3, 4, 5, 7, 8]:
        bike(
            w,
            "yellow" if j in [-6, -5, -3, 4, 5, 7] else "blue",
            (
                1218.73 + j * 0.884 + rng.uniform(-0.09, 0.07),
                y0 + rng.uniform(-0.312, 0.338),
                z + 0.003,
            ),
            rad(rng.uniform(72, 102)),
        )
    g = Build(w)
    extra = Build(w)
    for x, y, k in [
        (1207.51, 631.72, 1.33),
        (1210.5, 623.35, 1.32),
        (1226.02, 629.21, 1.23),
        (1231.83, 621.14, 1.19),
        (1207.94, 617.5, 1.16),
        (1222.3, 617.21, 1.34),
    ]:
        for i in (-1, 1):
            g.box((x + i * 1.13, y, z + 0.083), (0.137, 2.415, 0.178), m["edge"])
            g.box((x, y + i * 1.139, z + 0.083), (2.131, 0.135, 0.178), m["edge"])
        g.box((x, y, z + 0.047), (2.129, 2.151, 0.11), m["soil"])
        w.plant(x, y, z + 0.086, k, 6700 + int(10 * y), box=True)
        for ii in range(39):
            a = rng.uniform(0, 2 * pi)
            rr = rng.uniform(1.8, 4.38)
            scatter(extra, ms, rng, (x + rr * cos(a), y + rr * sin(a), z + 0.002), 1)
    for j in range(138):
        scatter(
            extra,
            ms,
            rng,
            (rng.uniform(1210, 1226), rng.uniform(620, 635), z + 0.002),
            rng.uniform(0.62, 1.15),
        )
    for j in (-9.0, -4.0, 5.0, 10.0):
        grate(g, (x0 + j, 625.09, z), 0, m)
    g.done("稻香园 · 池缘与排水", 0.003)
    extra.done("启林北 · 餐前落叶")
    for name, h, loc, deg in [
        ("student-with-backpack", 1.71, (1215.42, 634.08, z), 162),
        ("woman-in-jeans", 1.61, (1216.53, 634.74, z), 202),
        ("chinese-man-in-casual-clothes", 1.75, (1224.05, 639.8, -1.297), -35),
        ("young-woman-in-white-t-shirt", 1.61, (1210.8, 637.13, -1.661), 32),
    ]:
        person(w, name, h, loc, rad(deg))


def road(w, m, ms, rng):
    tr = Track(w)
    start, speed = PATHS[w.key]
    g = Build(w)
    fallen = Build(w)
    count = 0
    for side in (-1, 1):
        for i in range(-4, 13):
            u = start + i * 8.18 + rng.uniform(-0.98, 1.14)
            if u < 0 or (w.key == "river" and 154 < u < 334):
                continue
            pt, ang = tr.at(u, side * rng.uniform(4.72, 5.84))
            if hit(w.road, pt.x, pt.y) is not None:
                continue
            zz = hit(w.ground, pt.x, pt.y)
            if zz is None:
                continue
            w.plant(pt.x, pt.y, zz - 0.037, rng.uniform(0.89, 1.35), 6777 + count)
            count += 1
        for i in range(195):
            U = start + rng.uniform(-3.5, 30.0)
            pt, ang = tr.at(U, side * rng.uniform(1.53, 3.42))
            vz = floor_at(w, pt.x, pt.y)
            if vz > -40:
                scatter(fallen, ms, rng, (pt.x, pt.y, vz + 0.002), rng.uniform(0.65, 1.0))
    for i in range(43):
        pt, ang = tr.at(start + rng.uniform(-3.0, 24.0), rng.uniform(-1.55, 1.54))
        v = floor_at(w, pt.x, pt.y)
        scatter(fallen, ms, rng, (pt.x, pt.y, v + 0.001), rng.uniform(0.61, 0.95))
    fallen.done("骑行 · 顺风卷叶")
    w.report["verge_trees"] = count


def deck(w, m, ms, rng):
    g = Build(w)
    for i in range(306):
        y = rng.uniform(134.6, 181.14)
        x = rng.uniform(-1370.48, -1367.65) + 0.006 * (y - 135.0)
        if (
            abs(x + 1369.31) < 0.995
            and min(abs(y - yy) for yy in (139.09, 149.28, 162.25, 176.36)) < 1.12
        ):
            continue
        scatter(g, ms, rng, (x, y, 0.1343), rng.uniform(0.65, 1.09))
    for i in range(340):
        y = rng.uniform(131.2, 182.14)
        gap = (rng.random() ** 3) * 1.97 if i > 160 else rng.random() * 0.45
        side = -1 if i % 3 else 1
        x = -1365.422 + 0.01213 * (y - 129.777) + side * (1.95 - gap)
        z = hit(w.road, x, y)
        if z is not None:
            scatter(g, ms, rng, (x, y, z + 0.0013), rng.uniform(0.51, 1.23))
    g.done("华山 · 雨后的榕叶")
    for name, h, loc, ang in [
        ("student-with-backpack", 1.705, (-1368.305, 146.38, 0.134), 0.25),
        ("woman-in-jeans", 1.61, (-1368.69, 145.43, 0.134), -2.59),
    ]:
        person(w, name, h, loc, ang)


def build(w):
    m = palette(w)
    ms = leafmaterials()
    rng = random.Random(730667)
    if (DIR / "fit66.py").exists():
        import fit66

        fit66.fleet(w)
    if w.pool:
        deck(w, m, ms, rng)
    else:
        if w.key == "north":
            north(w, m, ms, rng)
        road(w, m, ms, rng)
        if w.key == "river" and (DIR / "span66.py").is_file():
            import span66

            span66.build(w, m, rng)

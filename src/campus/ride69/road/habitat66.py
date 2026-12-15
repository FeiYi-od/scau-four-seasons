# SPDX-License-Identifier: GPL-3.0-only
"""Site-scale underplanting. Rooted meshes, daylight, world metres. No billboards, no view switches.
Position and abundance are estimates. Keep clean openings for all paths and regional survey footprints.
"""

import math, bpy as b, os, random, time
import numpy as np
from math import cos, sin, pi, tau, radians as rad, atan2, hypot
from mathutils import Vector as V, Matrix as M
from mathutils.bvhtree import BVHTree
from world66 import hit, D, DIR, js
from camera66 import Track, PATHS
from street66 import Build, finish, palette, grate, bike
from grove66 import (
    _Mesh,
    _tube,
    _dir,
    _blades,
    _unit,
    _grid,
    _sprays,
    BARK,
    TWIG,
    EARTH,
    GREEN,
    GOLD,
    Z,
)

UP = V((0, 0, 1))


def herb(seed, short=False):
    rng = random.Random(seed)
    r = rng.uniform
    gen = np.random.default_rng(seed)
    g = _Mesh()
    leaves = []
    # Thin arched blades and stem-root whorls. Individual blades twist toward the light.
    for j in range(29 if short else 5):
        origin = _dir(GOLD * j) * r(0.016, 0.369 if short else 0.158) - 0.036 * Z
        a = r(0, tau)
        for i in range(rng.randint(9, 16) if short else rng.randint(14, 24)):
            a += GOLD + r(-0.341, 0.348)
            wide = r(0.004, 0.0086) if short else r(0.006, 0.021)
            u = _dir(a)
            v = _dir(a + pi / 2)
            p = origin + r(0.006, 0.046) * u
            h = r(0.073, 0.204) if short else r(0.214, 0.507)
            reach = r(0.29, 1.08) * h
            drop = r(0.19, 0.62) * h
            col = rng.choice([0, 1, 1, 2, 2, 3, 4, 5, 6, 7])
            points = []
            uv = []
            for q in range(5):
                t = q * 0.25
                mid = p + u * reach * t**1.611 + Z * (h * t - drop * t**3)
                side = (v + Z * 0.47 * sin(t * pi)) * wide * (1.0 - 0.995 * t**1.6)
                points.extend([mid - side, mid + side])
                uv.extend(
                    [
                        (0.367 - 0.100 * t, 0.5394 + 0.015 * t),
                        (0.367 - 0.100 * t, 0.5466 + 0.015 * t),
                    ]
                )
            g.add(points, _grid(5, 2), uv, GREEN + col)
        if j % 5 == 1:
            t2 = origin + Z * r(0.217, 0.254) + 0.047 * _dir(a)
            _tube(
                g, rng, [origin, origin * 0.35 + t2 * 0.65, t2], [0.0015, 0.001, 0.00034], 3, TWIG
            )
            for t in range(5):
                tip = t2 - Z * (t * 0.009)
                leaves.append(
                    (
                        tip,
                        _dir(a + t * GOLD) * 0.009 + Z * 0.009,
                        _dir(a + t * GOLD + pi / 2) * 0.0016,
                        0.001,
                        rng.choice([5, 6, 7]),
                    )
                )
    _blades(g, gen, *map(np.array, zip(*leaves)))
    return g


def cycad(seed, fern=False):
    rng = random.Random(seed)
    r = rng.uniform
    gen = np.random.default_rng(seed)
    g = _Mesh()
    leaves = []
    for j in range(rng.randint(13, 19)):
        a = GOLD * j + r(-0.22, 0.22)
        u = _dir(a)
        v = _dir(a + pi / 2)
        h = r(0.28, 0.61) if fern else r(0.39, 0.84)
        l = r(0.31, 1.65) * h
        sag = r(0.3, 1.18) * h

        def root(t):
            return (
                (t - 0.162) * h * Z + l * (t**1.42) * u - sag * (t**3) * Z + 0.052 * v * sin(pi * t)
            )

        _tube(g, rng, [root(q / 9.0) for q in range(10)], np.linspace(0.0042, 0.00078, 10), 5, TWIG)
        n = 14 if fern else 18
        for q in range(n):
            x = 0.215 + 0.769 * q / n
            d = _unit(root(x + 0.03) - root(x - 0.03))
            half = h * (0.033 + 0.258 * sin(pi * x) ** 0.678)
            for side in (-1, 1):
                t = x + 0.005 * side
                start = root(t)
                length = r(0.901, 1.14) * half
                plane = _unit(v * side + (0.24 + 0.263 * t) * d + 0.29 * Z)
                leaves.append(
                    (
                        start,
                        plane * length,
                        d * side * length * r(0.054, 0.19 if fern else 0.12),
                        r(0.053, 0.23) * length,
                        rng.choice([0, 1, 1, 2, 2, 2, 3, 3, 4, 5]),
                    )
                )
    _blades(g, gen, *map(np.array, zip(*leaves)))
    return g


def thicket(seed):
    rng = random.Random(seed)
    r = rng.uniform
    gen = np.random.default_rng(seed)
    g = _Mesh()
    spr = []
    for i in range(13):
        u = _dir(GOLD * i)
        v = _dir(GOLD * i + pi * 0.5)
        p = u * r(0.013, 0.16) - Z * 0.135
        q = p + Z * r(0.42, 0.78) + r(0.07, 0.37) * u
        mid = p * 0.6 + q * 0.4 + r(-0.066, 0.059) * v
        _tube(g, rng, [p, mid, q], [0.012, 0.008, 0.003], 6, TWIG)
        for j in range(10):
            a = j * GOLD + i
            st = mid + (q - mid) * r(0.18, 1.0)
            en = st + _dir(a) * r(0.061, 0.187) + Z * r(0.01, 0.26)
            spr.append((st, st * 0.53 + en * 0.47 + Z * r(-0.009, 0.018), en))
    _sprays(g, gen, spr)
    return g


def silk(seed):
    # Smaller open-crowned street tree, asymmetric crotches and clusters of leaflets.
    rng = random.Random(seed)
    r = rng.uniform
    gen = np.random.default_rng(seed)
    g = _Mesh()
    spr = []
    leaves = []
    phase = r(0, tau)
    h = r(4.68, 6.17)
    u = _dir(phase)
    v = _dir(phase + pi * 0.5)

    def stem(t):
        return t * h * Z + u * (0.18 * t + 0.062 * sin(t * 8)) + v * 0.083 * sin(t * 5)

    _tube(
        g,
        rng,
        [stem(i / 14) for i in range(-1, 15)],
        np.array(
            [
                0.245,
                0.221,
                0.159,
                0.153,
                0.149,
                0.14,
                0.134,
                0.13,
                0.125,
                0.118,
                0.111,
                0.091,
                0.076,
                0.061,
                0.039,
                0.02,
            ]
        ),
        13,
        trunk=True,
    )
    for j in range(12):
        a = phase + j * GOLD + r(-0.35, 0.362)
        u1 = _dir(a)
        v1 = _dir(a + pi * 0.5)
        t = 0.38 + 0.56 * j / 12.0
        s = stem(t)
        shift = u1 * r(1.27, 2.52) * (1 - 0.6 * (t - 0.38)) + Z * r(1.73, 2.38)
        m = s + shift * 0.41 + v1 * r(-0.24, 0.23)
        end = s + shift
        _tube(g, rng, [s, m, end], [0.091 * (1.12 - t * 0.42), 0.042, 0.017], 8, BARK)
        for k in range(6):
            x = k / 6.0
            q = m + (end - m) * x
            direction = _dir(a + (1 if k % 2 else -1) * r(0.42, 1.72))
            e = q + direction * r(0.65, 1.58) + Z * r(0.3, 1.3)
            _tube(g, rng, [q, (q + e) * 0.5 + Z * 0.066, e], [0.028, 0.014, 0.005], 6, TWIG)
            for u2 in range(6):
                q2 = e + (q - e) * r(0, 0.89)
                axis = _dir(a + u2 * GOLD)
                e2 = q2 + axis * r(0.28, 0.62) + Z * r(0.041, 0.68)
                a2 = (q2 + e2) * 0.5 + Z * 0.111
                spr.append((q2, a2, e2))
                for l in range(3):
                    shoot = q2 + (e2 - q2) * r(0.12, 1)
                    q3 = (
                        shoot
                        + _dir(a + u2 * GOLD + l * 2.06) * r(0.121, 0.452)
                        + Z * r(0.078, 0.311)
                    )
                    spr.append((shoot, (shoot + q3) * 0.5 + Z * 0.061, q3))
    _sprays(g, gen, spr)
    return g


def palm(seed):
    rng = random.Random(seed)
    r = rng.uniform
    gen = np.random.default_rng(seed)
    g = _Mesh()
    leaves = []
    h = r(5.41, 7.68)
    d = _dir(r(0, tau))
    lean = r(0.084, 0.74)

    def axis(t):
        return Z * h * t + d * lean * sin(t * pi * 0.71)

    _tube(
        g,
        rng,
        [axis(i / 26.0) for i in range(-1, 27)],
        [0.133 + 0.074 * math.exp(-i * 0.35) + 0.025 * sin(i * 0.12) for i in range(-1, 27)],
        16,
        BARK,
        trunk=True,
    )
    for j in range(21):
        a = j * GOLD + r(-0.24, 0.24)
        u = _dir(a)
        v = _dir(a + pi * 0.5)
        h2 = r(1.87, 2.7)
        reach = r(1.55, 2.63) * (1.15 - j * 0.023)
        sag = h2 * r(1.03, 1.82) * (1.14 - j * 0.039)

        def fr(t):
            return (
                axis(0.941 + 0.0036 * j)
                + Z * (h2 * t - sag * t**2.14)
                + u * reach * t
                + v * 0.134 * sin(t * pi)
            )

        _tube(g, rng, [fr(i / 10.0) for i in range(11)], np.linspace(0.049, 0.004, 11), 6, TWIG)
        for i in range(37):
            t = 0.086 + 0.913 * i / 37
            mid = fr(t)
            for sign in (-1, 1):
                tangent = _unit(fr(t + 0.01) - fr(t))
                size = (0.216 + 0.464 * sin(t * pi) ** 0.78) * r(0.82, 1.11)
                vec = _unit(v * sign + tangent * r(0.24, 0.72) + Z * r(0.01, 0.65)) * size
                leaves.append(
                    (
                        mid,
                        vec,
                        sign * tangent * r(0.023, 0.048),
                        size * r(0.333, 0.72),
                        rng.choice([0, 1, 1, 2, 2, 3, 4, 4, 5]),
                    )
                )
    _blades(g, gen, *map(np.array, zip(*leaves)))
    return g


class Ray:
    def __init__(self, ob, graph):
        self.T = ob.matrix_world.copy()
        self.R = self.T.inverted_safe()
        self.down = self.R.to_3x3() @ V((0, 0, -1))
        self.a = BVHTree.FromObject(ob, graph)
        pts = [self.T @ V(v) for v in ob.bound_box]
        self.rect = (
            min(p.x for p in pts),
            max(p.x for p in pts),
            min(p.y for p in pts),
            max(p.y for p in pts),
        )

    def z(self, x, y):
        x0, x1, y0, y1 = self.rect
        if x < x0 or x > x1 or y < y0 or y > y1:
            return
        v = self.a.ray_cast(self.R @ V((x, y, 94)), self.down, 320)[0]
        if v is not None:
            return (self.T @ v).z


class Garden:
    def __init__(self, w):
        self.w = w
        self.key = w.key
        self.rng = random.Random(8156 + len(self.key) * 77 + ord(w.key[0]))
        self.cache = {}
        self.col = D.collections.new("R66 · 林缘与坡地")
        w.extra.children.link(self.col)
        b.context.view_layer.update()
        dg = b.context.evaluated_depsgraph_get()
        self.gr = Ray(w.ground, dg)
        self.road = Ray(w.road, dg)
        self.absent = []
        self.foot = []
        self.trees = []
        self.start = PATHS[w.key][0]
        self.tr = Track(w)
        for o in w.s.objects:
            if o.hide_render:
                continue
            if o.type != "MESH":
                continue
            n = o.name.replace("H64 试景 · ", "")
            if n.startswith(("G66 · 细叶榕", "落羽杉 ·", "常绿冠层 ·")):
                # Old trees may be modelled with a displaced mesh origin. Do not use an invalid root as a stem.
                x, y, z = o.matrix_world.translation
                if abs(x) + abs(y) > 70:
                    self.trees.append((float(x), float(y)))
            if n.startswith(
                (
                    "路缘石及慢行带",
                    "人行道与连通路径",
                    "入口铺地与校道侧缘",
                    "路侧立缘",
                    "车道缘面",
                    "铺装收口",
                    "石砌挡端",
                )
            ):
                self.foot.append(Ray(o, dg))
                continue
            if n.startswith(
                (
                    "住宅 ｜",
                    "工程学院 ｜",
                    "待核建筑",
                    "园林楼",
                    "木材科",
                    "教学科研楼",
                    "第二教学大",
                    "宿舍楼",
                    "岑村河段",
                    "车陂涌 · ",
                    "老公寓",
                    "华山 · 八道田径",
                    "H64 · 试景建筑",
                    "H64 · 周围",
                    "H64 · 住宅",
                    "R57 · 侧坪",
                    "西湖",
                    "旧舍",
                    "H64 · 橙楼",
                    "D66 · 外侧",
                )
            ):
                self.absent.append(Ray(o, dg))
        self.blocks = []
        if (DIR / "base66.json").exists():
            data = js("base66.json")
            cx, cy, _ = self.tr.at(self.start)[0]
            for k in (
                "buildings",
                "context_buildings",
                "sport",
                "context_sport",
                "water",
                "context_water",
            ):
                for bld in data.get(k, []):
                    l, m, h, n = bld["bbox"]
                    if h < cx - 210 or l > cx + 210 or n < cy - 210 or m > cy + 210:
                        continue
                    if k.endswith("water") and max(h - l, n - m) > 210:
                        continue
                    if bld.get("area_m2", 0) > 15000:
                        continue
                    if len(bld.get("xy", ())) > 12 or not bld.get("xy"):
                        continue
                    self.blocks.append((l - 0.58, h + 0.58, m - 0.58, n + 0.58))
        if w.key == "north":
            self.blocks.append((1196, 1253, 616.5, 689.0))
        if w.pool:
            self.blocks.extend(
                [(-1431.24, -1367.09, 130.0, 193.0), (-1440.0, -1350.0, 196.0, 300.0)]
            )
        self.z = self.gr.z
        self.planted = {}

    def free(self, x, y, clear=0.0):
        if self.key == "river":
            u = 0.758 * (1047.1 - x) + 0.651 * (495.63 - y)
            v = 0.651 * (1047.1 - x) - 0.758 * (495.63 - y)
            if -48.0 < u < 137.0 and abs(v) < 11.0:
                return
        for l, h, m, n in self.blocks:
            if l - clear <= x <= h + clear and m - clear <= y <= n + clear:
                return
        z = self.z(x, y)
        if z is None or z < -13 or self.road.z(x, y) != None:
            return
        if any(t.z(x, y) != None for t in self.foot):
            return
        for t in self.absent:
            a = t.z(x, y)
            if a is not None and (a > z - 4):
                return
        return z

    def at(self, t, x, y, z, size, stretch=1.0, tilt=0.0):
        rng = self.rng
        r = rng.uniform
        idx = rng.randrange(3 if t in ["s", "g", "l", "r"] else 2)
        if (t, idx) not in self.cache:
            f = {
                "r": thicket,
                "s": silk,
                "g": lambda seed: herb(seed, True),
                "l": herb,
                "f": lambda seed: cycad(seed, True),
                "p": palm,
                "c": cycad,
            }[t]
            self.cache[(t, idx)] = f(14107 + idx * 3109 + ord(t)).finish(
                "R66 · 林下样株 " + t + str(idx), self.w.plant.palette
            )
        n = {
            "r": "矮灌",
            "g": "草丛",
            "s": "小乔",
            "l": "沿阶草",
            "f": "蕨丛",
            "c": "羽叶",
            "p": "棕榈型",
        }[t]
        o = D.objects.new(n, self.cache[t, idx])
        self.col.objects.link(o)
        o.location = (x, y, z)
        o.scale = (size * r(0.89, 1.16), size * r(0.84, 1.19), size * stretch * r(0.89, 1.14))
        o.rotation_euler = (tilt, r(-0.047, 0.05), r(0, tau))
        self.planted[t] = self.planted.get(t, 0) + 1
        return o

    def tree(self, x, y, scale, species="s", distance=4.8):
        z = self.free(x, y, 0.52)
        if z is None or any(
            abs(x - a) < distance and (x - a) ** 2 + (y - bb) ** 2 < distance**2
            for a, bb in self.trees
        ):
            return
        if species == "b":
            self.w.plant(x, y, z - 0.056, scale, 7190 + len(self.trees))
            self.planted["b"] = self.planted.get("b", 0) + 1
        else:
            self.at(species, x, y, z - 0.064, scale)
        self.trees.append((x, y))
        return True

    def patch(self, x, y, radius, n, choice="gllfr", scale=1.0):
        r = self.rng.uniform
        for j in range(n):
            a = GOLD * j + r(-0.5, 0.5)
            distance = radius * math.sqrt(r(0.0, 1.0))
            xx = x + distance * cos(a)
            yy = y + distance * sin(a)
            z = self.free(xx, yy)
            if z is None:
                continue
            t = self.rng.choice(choice)
            self.at(t, xx, yy, z - 0.014, scale * r(0.6, 1.24), r(0.78, 1.17))

    def woodland(self):
        r = self.rng.uniform
        tr = self.tr
        d0 = self.start
        w = self.w
        cx, cy, _ = tr.at(d0)[0]
        # Different strata. A thin belt of scattered tall trees behind the roadside and
        # a second canopy across gaps. Never sample a screen-space coordinate.
        for i in range(345 if w.key == "river" else 470):
            a = GOLD * i + r(-0.12, 0.12)
            rad = r(18, 160) if i >= 180 else r(18, 80)
            x = cx + rad * cos(a)
            y = cy + rad * sin(a)
            if w.pool:
                if rad > 114:
                    continue
                if x > -1362.6 and x < -1353.3 and 129.0 < y < 190.0:
                    continue
            if w.key in ["circle", "junction"] and rad < 28:
                continue
            if i % 7 == 0 and rad > 75:
                continue
            self.tree(
                x,
                y,
                r(0.93, 2.16) if rad > 60 else r(0.81, 1.59),
                self.rng.choice("bsbss"),
                r(4.51, 8.76),
            )
        if w.key in ["north", "south", "lane"]:
            for side in (-1, 1):
                for i in range(15):
                    p, yaw = tr.at(d0 + r(-16, 106), side * r(7.6, 18.6))
                    self.tree(p.x, p.y, r(0.95, 1.57), self.rng.choice("sspsb"), r(2.85, 4.94))
                for j in range(8):
                    p, yaw = tr.at(d0 + r(3, 61), side * r(10.0, 16.0))
                    self.patch(
                        p.x, p.y, r(1.29, 4.31), self.rng.randint(4, 12), "rrc", r(0.81, 1.66)
                    )

    def edge(self):
        r = self.rng.uniform
        tr = self.tr
        w = self.w
        if w.key == "river":
            return
        if w.pool:
            for i in range(371):
                y = r(121.0, 196.0)
                x = -1364.8 + 0.0118 * (y - 172.0) + r(2.39, 8.93)
                z = self.free(x, y)
                if z is None:
                    continue
                typ = self.rng.choice("rffsccrlllg")
                if typ == "s":
                    if i % 4 == 1:
                        self.tree(x, y, r(0.7, 1.19), "s", 4.56)
                    continue
                self.at(typ, x, y, z - 0.036, r(0.58, 1.34) if x < -1361.5 else r(0.92, 1.91))
                if i % 8 == 1:
                    self.patch(x, y, 1.84, 7, "gllllfc", 1.2)
            for i in range(170):
                y = 122.0 + i * 0.409
                x = -1365.394 + 0.01187 * (y - 129.777) + r(2.29, 2.83)
                z = self.free(x, y)
                if z != None:
                    self.at(self.rng.choice("rglgf"), x, y, z - 0.026, r(0.61, 1.12))
            return
        for side in (-1, 1):
            for i in range(114):
                d = self.start + r(-14.0, 54.0)
                p, yaw = tr.at(d, side * r(3.29, 9.49))
                z = self.free(p.x, p.y)
                if z is None:
                    continue
                if i % 7 == 1:
                    self.patch(p.x, p.y, 1.51, 14, "fgllgr", r(0.71, 1.37))
                self.at(self.rng.choice("rlcglfg"), p.x, p.y, z - 0.012, r(0.65, 1.61))
            for j in range(33):
                d = self.start + r(-13.0, 70.0)
                p, yaw = tr.at(d, side * r(4.13, 8.1))
                self.patch(
                    p.x, p.y, r(0.56, 2.64), self.rng.randint(7, 16), "gggggllr", r(0.6, 1.31)
                )
            for j in range(6):
                d = self.start + r(7.0, 66.0)
                p, yaw = tr.at(d, side * r(7.26, 13.8))
                self.patch(p.x, p.y, r(0.98, 3.24), self.rng.randint(5, 11), "rrc", r(1.04, 2.13))


def build(w):
    t = time.monotonic()
    g = Garden(w)
    g.woodland()
    g.edge()
    w.report["plantings"] = g.planted
    w.eco = g
    print("HABITAT", g.planted, "%.2fs" % (time.monotonic() - t), flush=True)

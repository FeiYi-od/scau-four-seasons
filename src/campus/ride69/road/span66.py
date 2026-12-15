# SPDX-License-Identifier: GPL-3.0-only
"""启林南北 · 车陂涌桥。坐标沿用五山工程米制局部轴。
本分场从项目内 OSM 底图 #896046315、#156246725 和限高节点
#9992916675、#8329333030 生成。© OpenStreetMap contributors，ODbL 1.0。
https://www.openstreetmap.org/copyright

区住建水务局 2019 预算第 130 页和 2019 重点项目表第 8 页均载路幅
17–19 m、两车道、总跨 42 m。前者 21+21，后者 10+16+16，非竣工图。
https://www.thnet.gov.cn/TH68/06/201903/01c3da59c5f24c0095d95acbfe5ff6d0/files/37398ebf5eb544ddaf77b3884ea6ddbe.pdf#page=130
https://www.thnet.gov.cn/thxxw/zdxmxx/201904/710fff40d1d843d6a3618bf039f818f6/files/fee5bbea0f454e78bd1bab344998caa9.pdf#page=8
华农后勤处 2019 年 11 月通报说明使用桥墩、预制梁及沥青桥面。
https://xxgk.scau.edu.cn/_upload/article/files/b4/c2/b78922f841a09e4370af43557ac3/6301f476-4f0b-4b0d-852b-ad6ce4b99712.pdf#page=2

因此按后列分跨作可替换的排架。OSM 节点相距 43.54 m，两端各留
约 0.77 m 接缝。采用 17 m 桥面，保留已有 7.2 m 通行主面。分带、
桥栏式样、构件颜色、限高架外观、岸坡、水位、树位与灯位均为推定。
远景地形沿用原工程 2 m 网格抽取的 6 m 邻区，楼体从南北相邻分场按原位接入。
岸边混合植被、铺装修补及三人步行取材于原项目资产，分布与行进时间为叙事设计。
此为分场美术模型，不作测绘结果、现场路况或导航依据。
"""

import bisect
import math
import random
from math import pi, sin, cos, atan2, hypot
import numpy as np
import bpy
from mathutils import Vector as V
from street66 import Build, finish, grate, scatter, Z
from surface66 import Graph
from world66 import hit

# Chainage measured in the direction Qilin North -> Qilin South.
ROAD = (
    (150.2038, 1080.873, 529.141),
    (185.1785, 1055.846, 504.710),
    (197.7863, 1047.101, 495.628),
    (241.3279, 1012.951, 468.616),
    (268.1005, 992.133, 451.782),
    (292.6083, 983.439, 428.868),
    (313.5920, 984.924, 407.937),
    (341.4483, 995.656, 382.231),
)
RIVER = (
    (876.472, 684.944),
    (1015.910, 506.128),
    (1027.318, 472.681),
    (1028.086, 399.819),
    (1040.927, 361.521),
    (1057.556, 334.554),
    (1078.190, 316.778),
    (1162.701, 297.319),
)
START, END = ROAD[2][0], ROAD[3][0]
REF = (START + END) / 2
A, B = REF - 21, REF + 21
SPAN = (10, 16, 16)
APP0, APP1 = 154.25, 333.50
CLEARANCE = 3.20


def blend(a, b, x):
    return a + (b - a) * x


def smooth(x):
    x = max(0.0, min(x, 1.0))
    return x * x * (3.0 - 2.0 * x)


def right(t):
    return V((t.y, -t.x, 0.0))


def miters(pts):
    # Intersect offset lines at each turn, without overshooting the kerb.
    tang = [(v - u).normalized() for u, v in zip(pts, pts[1:])]
    return (
        [right(tang[0])]
        + [right((a + b) / (1.0 + a.dot(b))) for a, b in zip(tang, tang[1:])]
        + [right(tang[-1])]
    )


def lerp(path, s, stations):
    i = min(len(stations) - 2, max(0, bisect.bisect_right(stations, s) - 1))
    f = (s - stations[i]) / (stations[i + 1] - stations[i])
    return blend(path[i], path[i + 1], f)


class Centre:
    def __init__(self, w):
        self.w = w
        self.ds = [t[0] for t in ROAD]
        self.pos = [V((x, y, 0.0)) for s, x, y in ROAD]
        self.r = miters(self.pos)
        # Preserve the original ray-cast surface and trajectory. The widening
        # starts inside a narrow overlap at the old kerb, never under the wheels.
        self.grid = np.arange(151.0, 339.01, 0.25).tolist()
        self.ht = [[], [], []]
        for s in self.grid:
            c = lerp(self.pos, s, self.ds)
            n = lerp(self.r, s, self.ds)
            z = hit(w.road, c.x, c.y)
            if z is None:
                raise ValueError(("启林桥中心线未命中路面", s, c))
            self.ht[0].append(z)
            for side in (-1, 1):
                p = c + n * (self.inner(s) * side)
                a = hit(w.road, p.x, p.y)
                if a is None:
                    p = c + n * (1.56 * side)
                    a = hit(w.road, p.x, p.y, z)
                self.ht[side].append(a)

    @staticmethod
    def inner(s):
        return 1.875 if s < START + 0.4 else 3.463

    def at(self, s, t=0.0, h=0.0):
        p = lerp(self.pos, s, self.ds) + lerp(self.r, s, self.ds) * t
        side = 1 if t >= 0 else -1
        z0 = lerp(self.ht[0], s, self.grid)
        z1 = lerp(self.ht[side], s, self.grid)
        # A slight drainage fall outside the asphalt. Crossfall on the DSM is preserved.
        p.z = (
            blend(z0, z1, min(1.0, abs(t) / self.inner(s)))
            + h
            - max(0.0, abs(t) - self.inner(s)) * 0.006
        )
        return p

    def angle(self, s):
        t = self.at(s + 0.22) - self.at(s - 0.22)
        return atan2(t.y, t.x)

    @staticmethod
    def dims(s):
        # Preserve the narrower northern junction and southern tie-in.
        a = smooth((s - APP0) / 24.0)
        b = smooth((APP1 - s) / 24.0)
        lip = blend(2.0, 5.1, a) if s < 200 else blend(3.60, 5.10, b)
        return lip, lip + blend(0.98, 3.4, a * b)


def solid(g, p, q, r, t, h, m):
    # p..t are an ordered top ring. Keep outward normals on either side.
    ring = [p, q, r, t]
    if (q - p).cross(r - p).z < 0.0:
        ring.reverse()
    g.add(
        [a - Z * h for a in ring] + ring,
        ((0, 3, 2, 1), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)),
        m,
    )


def slab(g, p, u, v, l0, h0, l1, h1, z, depth, m):
    solid(g, p(u, l0, z), p(u, h0, z), p(v, h1, z), p(v, l1, z), depth, m)


def tile(g, p, u, v, l, h, z, depth, m):
    slab(g, p, u, v, l, h, l, h, z, depth, m)


def stained(name, base, factor=1.0):
    g = Graph("桥 · " + name)
    st = g.v("MULTIPLY", g.xyz, (4.7, 4.7, 0.38))
    rain = g.noise(1.24, 4, 0.33, st)
    dust = g.noise(3.42, 4, 0.1)
    grit = g.noise(112.0, 3, 0.08)
    dry = g.col("MULTIPLY", (*base, 1), g.rem(dust, 0.24, 0.8, 0.68, 1.24))
    shade = g.rem(rain, 0.24, 0.67, 0.63 * factor, 0.0)
    g.bsdf("Base Color", g.col("MULTIPLY", dry, (0.29, 0.33, 0.23, 1), shade))
    g.bsdf("Roughness", g.rem(rain, 0.21, 0.7, 0.56, 0.86))
    g.bsdf("Normal", g.normal(grit, 0.0019, 0.34, g.normal(dust, 0.005, 0.31, x=500)))
    return g.m


def palette(w, m):
    mat = dict(m)
    mat.update(
        asph=w.getmat("asphalt"),
        post=stained("细石预制", (0.315, 0.298, 0.269)),
        base=stained("墩台阴面", (0.226, 0.219, 0.186)),
        cap=stained("花岗石", (0.388, 0.376, 0.337), 0.66),
        damp=stained("青苔与泥", (0.073, 0.086, 0.047)),
        rail=finish("桥 · 深灰绿旧烤漆", (0.055, 0.083, 0.075), 0.43, 0.50),
        old=finish("桥 · 锈带", (0.125, 0.062, 0.024), 0.76, 0.21),
        bolt=finish("桥 · 紧固件", (0.282, 0.243, 0.178), 0.41, 0.81),
        white=finish("桥 · 浅灰烤漆", (0.51, 0.49, 0.431), 0.47, 0.37),
        red=finish("桥 · 反光红边", (0.576, 0.020, 0.009), 0.37, 0.13),
        ink=finish("桥 · 反光板字", (0.009, 0.009, 0.008), 0.56, 0.13),
        mark=roadpaint("旧标线", (0.479, 0.437, 0.346)),
        amber=roadpaint("旧中心标", (0.438, 0.206, 0.034)),
    )
    mat["blocks"] = [
        stained("通道石板 " + str(i), tuple(f * v for v in (0.247, 0.235, 0.214)), 0.5)
        for i, f in enumerate((0.835, 0.934, 1.0, 1.073, 1.109))
    ]
    mat["grass"] = [
        finish("岸 · 芒与莎草", c, 0.61, 0.0, 0.15)
        for c in (
            (0.036, 0.071, 0.008),
            (0.062, 0.109, 0.021),
            (0.102, 0.159, 0.032),
            (0.138, 0.174, 0.047),
            (0.28, 0.211, 0.070),
        )
    ]
    return mat


def paint(g, c, u, v, a, b, m):
    # Follow actual triangulated asphalt (including camber). The original survey lines
    # were four centimetres above the riding surface and cast visible shadows.
    ns = max(1, int((v - u) / 0.104))
    rng = random.Random(round(u * 1171 + abs(a) * 123))
    prev = None
    for i in range(ns + 1):
        d = blend(u, v, i / ns)
        corners = []
        for t in (a + rng.uniform(-0.004, 0.004), b + rng.uniform(-0.004, 0.004)):
            p = c.at(d, t)
            p.z = hit(c.w.road, p.x, p.y, p.z + 0.0018) + 0.00123
            corners.append(p)
        if prev:
            g.add(prev + corners, [(0, 1, 3, 2)], m)
        prev = corners


def surface(w, c, m, rng):
    # The native narrow curb and lamps cannot coexist with a 17 m bridge.
    # Hide only the sector copies of the survey proxies; source library is untouched.
    for o in list(w.s.objects):
        if o.name.startswith(("中心虚线", "行道路灯")):
            o.hide_render = True
            o.hide_viewport = True
    p = c.at
    verges, stone, metal, paintwork = Build(w), Build(w), Build(w), Build(w)
    # Seam-height paved strips, discontinuous gutter blocks, drains, scored pavers.
    # Cross-sections at most 50 cm apart on slopes. Longer slabs retained around the bridge.
    ds = sorted(
        set(
            [APP0 + i * 0.5 for i in range(int((APP1 - APP0) * 2) + 1)]
            + [APP1]
            + [s for s in c.ds if APP0 < s < APP1]
            + [START + 0.4]
        )
    )
    for sign in (-1, 1):
        for u, v in zip(ds, ds[1:]):
            x, y = c.dims(u)
            X, Y = c.dims(v)
            a = sign * c.inner(0.5 * (u + v))
            slab(verges, p, u, v, a, x * sign, a, X * sign, 0.0018, 0.193, m["asph"])
            slab(verges, p, u, v, x * sign, y * sign, X * sign, Y * sign, 0.114, 0.39, m["base"])
        # Kerbstone, walk paving. Reduce the number of seams on the two tie-ins.
        for i in range(179):
            u, v = APP0 + i + 0.003, APP0 + i + 0.997
            x, y = c.dims(u)
            X, Y = c.dims(v)
            slab(
                stone,
                p,
                u,
                v,
                x * sign,
                (x + 0.207) * sign,
                X * sign,
                (X + 0.207) * sign,
                0.145,
                0.181,
                rng.choice((m["cap"], m["post"], m["post"])),
            )
            if x > 4.4 and X > 4.4:
                slab(
                    verges,
                    p,
                    u,
                    v,
                    (x - 0.162) * sign,
                    (x - 0.003) * sign,
                    (X - 0.162) * sign,
                    (X - 0.003) * sign,
                    0.0055,
                    0.019,
                    m["edge"],
                )
        for i in range(359):
            u = APP0 + i * 0.499
            x, y = c.dims(u)
            X, Y = c.dims(u + 0.499)
            cols = 6
            for j in range(cols):
                a, b = j / cols, (j + 1) / cols
                l, h = blend(x + 0.214, y, a) + 0.002, blend(x + 0.214, y, b) - 0.002
                L, H = blend(X + 0.214, Y, a) + 0.002, blend(X + 0.214, Y, b) - 0.002
                slab(
                    verges,
                    p,
                    u + 0.003,
                    u + 0.497,
                    l * sign,
                    h * sign,
                    L * sign,
                    H * sign,
                    0.13 + rng.uniform(-0.0007, 0.0007),
                    0.044,
                    rng.choice(m["blocks"]),
                )
        for d in (181.4, 196.75, 201.1, 215.5, 228.5, 238.91, 251.4, 264.2, 283.6, 309.25):
            x = c.dims(d)[0]
            grate(metal, p(d, sign * (x - 0.212), 0.008), c.angle(d), m)
        for d in np.arange(180.0, 305.0, 4.8):
            paint(paintwork, c, d, d + 2.39, 3.475 * sign - 0.043, 3.475 * sign + 0.043, m["mark"])
    for d in np.arange(173.25, 326.0, 7.6):
        paint(paintwork, c, d, d + 2.92, -0.064, 0.064, m["amber"])
    for d in (A, B):
        for i in range(54):
            l, h = -5.1 + 10.2 * i / 54, -5.1 + 10.2 * (i + 1) / 54
            for a, b, mat, dz in (
                (-0.083, -0.037, "iron", 0.005),
                (-0.037, 0.037, "rubber", 0.003),
                (0.037, 0.083, "iron", 0.005),
            ):
                pts = []
                for s, t in ((d + a, l), (d + a, h), (d + b, h), (d + b, l)):
                    q = p(s, t)
                    q.z = hit(w.road, q.x, q.y, q.z + 0.0021) + dz
                    pts.append(q)
                solid(metal, *pts, 0.022, m[mat])
    verges.done("车陂涌 · 北引道到南弯的路肩与人行道")
    stone.done("车陂涌 · 分块缘石", 0.005)
    metal.done("车陂涌 · 泄水箅与两端伸缩缝")
    paintwork.done("车陂涌 · 贴地旧标线")


def bridge(w, c, m, rng):
    p = c.at
    a = c.angle(REF)
    f = V((cos(a), sin(a), 0.0))
    r = right(f)
    fascia, handrail, bolts, piers = Build(w), Build(w), Build(w), Build(w)
    for sign in (-1, 1):
        # Fascia edge, projecting drip and an inset service line. There is
        # no copy of the carriageway at +0.01 m: the survey asphalt carries the bike.
        for d in np.arange(START, END, 0.70):
            e = min(d + 0.7, END)
            tile(fascia, p, d, e, 8.04 * sign, 8.5 * sign, 0.319, 0.852, m["post"])
            tile(fascia, p, d, e, 8.02 * sign, 8.55 * sign, 0.339, 0.068, m["cap"])
            tile(fascia, p, d, e, 8.49 * sign, 8.525 * sign, -0.067, 0.21, m["base"])
            tile(fascia, p, d, e, 0.0, 8.19 * sign, -0.055, 0.423, m["base"])
            line = lambda s: p(s, 8.548 * sign, -0.37)
            handrail.rod(line(d), line(e), 0.052, m["rail"], 12)
        for d in np.arange(A + 0.40, B - 0.20, 1.8):
            q = p(d, sign * 8.541, -0.37)
            handrail.rod(q - 0.024 * f, q + 0.024 * f, 0.064, m["al"], 12)
            bolts.box(q + Z * 0.104, (0.038, 0.062, 0.208), m["iron"], a)

        for d in (START + 0.135, END - 0.135):
            fascia.box(p(d, sign * 8.267, 0.704), (0.436, 0.532, 1.195), m["post"], a)
            fascia.box(p(d, sign * 8.267, 1.316), (0.48, 0.574, 0.079), m["cap"], a)
            fascia.box(p(d, sign * 8.267, 1.374), (0.411, 0.495, 0.055), m["cap"], a)
            handrail.box(p(d, sign * 7.993, 0.948), (0.146, 0.024, 0.264), m["iron"], a)
            bolts.box(p(d, sign * 7.978, 0.949), (0.115, 0.012, 0.214), m["yellow"], a)

        # A weathered steel rail without a transparency trick. All dimensions
        # include the 130 mm pavement level and 210 mm raised plinth.
        runs = 18
        for j in range(runs + 1):
            d = blend(A, B, j / runs)
            o = p(d, 8.277 * sign, 0.341)
            handrail.box(o + Z * 0.535, (0.091, 0.114, 1.062), m["rail"], a)
            handrail.box(o + Z * 0.022, (0.231, 0.247, 0.039), m["iron"], a)
            handrail.box(o + Z * 0.988, (0.122, 0.139, 0.068), m["rail"], a)
            for i in (-1, 1):
                for y in (-1, 1):
                    foot = o + f * 0.083 * i + r * 0.088 * y + Z * 0.036
                    bolts.rod(foot, foot + Z * 0.022, 0.0134, m["bolt"], 6)
                    bolts.rod(foot + Z * 0.022, foot + Z * 0.032, 0.0072, m["al"], 9)
            if j in (0, 6, 12, 18):
                handrail.box(o + Z * 0.656 - r * sign * 0.066, (0.08, 0.023, 0.133), m["white"], a)
                bolts.box(o + Z * 0.659 - r * sign * 0.08, (0.064, 0.010, 0.118), m["red"], a)
        for j in range(-1, runs):
            u = A if j < 0 else blend(A, B, j / runs)
            v = blend(A, B, (j + 1) / runs)
            if j < 0:
                u, v = START + 0.276, A
            for z, rad in ((1.415, 0.053), (0.453, 0.024), (1.194, 0.027)):
                handrail.rod(
                    p(u - 0.006, 8.277 * sign, z), p(v + 0.007, 8.277 * sign, z), rad, m["rail"], 14
                )
            n = max(4, int(round((v - u) / 0.124)))
            for k in range(1, n):
                d = blend(u, v, k / n)
                handrail.box(p(d, 8.277 * sign, 0.826), (0.026, 0.032, 0.754), m["rail"], a)
        for z, rad in ((1.415, 0.053), (0.453, 0.024), (1.194, 0.027)):
            handrail.rod(
                p(B - 0.004, 8.277 * sign, z), p(END - 0.27, 8.277 * sign, z), rad, m["rail"], 14
            )
        for k in (1, 2, 3):
            handrail.box(
                p(blend(B, END - 0.27, k / 4), 8.277 * sign, 0.826),
                (0.026, 0.032, 0.754),
                m["rail"],
                a,
            )

    # Approximation of a 10 + 16 + 16 continuous structure under the asphalt.
    pos = A
    for s in SPAN:
        for t in np.arange(-7.55, 7.8, 1.017):
            tile(
                piers,
                p,
                pos + 0.018,
                pos + s - 0.018,
                t - 0.468,
                t + 0.468,
                -0.426,
                0.279,
                m["base"],
            )
        pos += s
    assert abs(pos - B) < 0.003
    for d in (A, B):
        piers.box(p(d, 0, -1.488), (0.72, 16.95, 2.66), m["base"], a)
    for d in (A + SPAN[0], B - SPAN[-1]):
        piers.box(p(d, 0, -0.9), (1.04, 16.42, 0.54), m["base"], a)
        for t in (-6.0, -2.0, 2.0, 6.0):
            q = p(d, t)
            piers.rod(q - Z * 3.62, q - Z * 0.88, 0.48, m["base"], 22)
            piers.rod(q - Z * 3.62, q - Z * 1.61, 0.486, m["damp"], 22)
            piers.rod(q - Z * 1.462, q - Z * 1.083, 0.48, m["post"], 22, 0.708)
    piers.done("车陂涌 · 预制板下缘和推定墩台")
    fascia.done("车陂涌 · 翼缘、滴水线和端柱", 0.006)
    handrail.done("车陂涌 · 立柱与钢栏")
    bolts.done("车陂涌 · 反光片、底板和紧固件")


def gantry(w, c, m):
    frame, plates, lights = Build(w), Build(w), Build(w)
    for idx, s in enumerate((ROAD[1][0], ROAD[5][0])):
        a = c.angle(s)
        f = V((cos(a), sin(a), 0.0))
        r = right(f)
        top = c.at(s)
        top.z = max(c.at(s, t).z for t in (-5.0, -3.0, 0.0, 3.0, 5.0)) + CLEARANCE
        for side in (-1, 1):
            t = side * 5.452
            pt = c.at(s, t, 0.130)
            h = top.z - pt.z
            frame.box(pt + Z * 0.128, (0.506, 0.508, 0.267), m["post"], a)
            frame.box(pt + Z * 0.288, (0.404, 0.407, 0.056), m["iron"], a)
            for i in (-1, 1):
                for j in (-1, 1):
                    foot = pt + Z * 0.298 + r * (i * 0.157) + f * (j * 0.158)
                    plates.rod(foot, foot + Z * 0.070, 0.021, m["bolt"], 6)
            n = 13
            for i in range(n):
                z = blend(0.303, h + 0.235, i / n)
                z1 = blend(0.303, h + 0.235, (i + 1) / n)
                frame.rod(pt + Z * z, pt + Z * z1, 0.118, m["yellow" if i % 2 == 0 else "iron"], 16)
            frame.rod(pt + Z * (h + 0.23), pt + Z * (h + 0.25), 0.127, m["al"], 16)
            for sign in (-1, 1):
                plates.box(pt + f * 0.119 * sign + Z * 0.997, (0.011, 0.073, 0.234), m["white"], a)
                plates.box(pt + f * 0.127 * sign + Z * 0.998, (0.009, 0.055, 0.153), m["red"], a)
            bar = pt + Z * (h + 0.110)
            q = top + r * t + Z * 0.11
            if (q - bar).length > 0.025:
                frame.rod(q, bar, 0.105, m["iron"], 12)
            frame.rod(pt + Z * (h - 0.29), q - r * 0.258 * side, 0.057, m["iron"], 12)
        # A bicolour beam at the two map nodes. Its lower edge provides the
        # actual clearance; signs, bolts and reflectors remain above it.
        for i in range(29):
            u, v = blend(-5.46, 5.46, i / 29), blend(-5.46, 5.46, (i + 1) / 29)
            frame.box(
                top + r * ((u + v) / 2) + Z * 0.115,
                (0.169, v - u, 0.23),
                m["yellow" if i % 2 == 0 else "iron"],
                a,
            )
        for u in (-0.26, 0.26):
            frame.box(top + r * u + Z * 0.29, (0.106, 0.043, 0.23), m["iron"], a)
        origin = top + Z * 0.554
        frame.rod(origin - f * 0.035, origin + f * 0.035, 0.404, m["al"], 40)
        for sign in (-1, 1):
            normal = f * sign
            east = right(-normal)
            center = origin + normal * 0.048
            plates.rod(origin + normal * 0.034, center, 0.399, m["red"], 50)
            plates.rod(center, center + normal * 0.006, 0.316, m["white"], 50)
            for vz in (-1, 1):
                pointer = center + normal * 0.012 + Z * (vz * 0.202)
                plates.add(
                    [
                        pointer - Z * (0.063 * vz),
                        pointer + Z * (0.051 * vz) - east * 0.059,
                        pointer + Z * (0.051 * vz) + east * 0.059,
                    ],
                    [(0, 1, 2)],
                    m["ink"],
                )
            # The font is bundled with Blender. No external or nonportable data paths.
            text = bpy.data.curves.new("启林 · 限高 3.2 m", "FONT")
            text.body = "3.2m"
            text.align_x = "CENTER"
            text.align_y = "CENTER"
            text.size = 0.222
            text.extrude = 0.0014
            text.offset = 0.0034
            text.materials.append(m["ink"])
            o = bpy.data.objects.new("车陂涌 · 限高 %d %d" % (idx, sign), text)
            w.extra.objects.link(o)
            o.location = center + normal * 0.014
            o.rotation_euler = (pi / 2, 0, atan2(east.y, east.x))
    for d, side in [
        (163, -1),
        (177.3, 1),
        (194.0, -1),
        (209.5, 1),
        (230.5, -1),
        (248.5, 1),
        (264.0, -1),
        (282.0, 1),
        (302.0, -1),
        (319.0, 1),
    ]:
        a = c.angle(d)
        r = V((sin(a), -cos(a), 0.0)) * side
        edge = c.dims(d)[1]
        foot = c.at(d, side * (edge - 0.71), 0.132)
        lights.box(foot + 0.052 * Z, (0.332, 0.332, 0.115), m["post"], a)
        lights.rod(foot, foot + Z * 0.76, 0.113, m["rail"], 12, 0.093)
        lights.rod(foot + Z * 0.75, foot + Z * 6.278, 0.079, m["white"], 12, 0.046)
        lights.rod(foot + Z * 6.27, foot + Z * 6.51 - r * 0.75, 0.047, m["white"], 12, 0.036)
        lights.rod(
            foot + Z * 6.51 - r * 0.75, foot + Z * 6.55 - r * 1.782, 0.036, m["white"], 12, 0.029
        )
        lights.box(foot + Z * 6.55 - r * 1.888, (0.327, 0.782, 0.096), m["rail"], a)
        lights.box(foot + Z * 6.493 - r * 1.92, (0.279, 0.612, 0.041), m["white"], a)
    frame.done("车陂涌 · 3.2 米限高架")
    plates.done("车陂涌 · 限高牌与地脚")
    lights.done("车陂涌 · 弯臂路灯")


def river_shade():
    g = Graph("车陂涌 · 南流")
    q = g.v("MULTIPLY", g.xyz, (2.37, 0.84, 1))
    fine = g.noise(6.4, 3, 0.094, q)
    wind = g.noise(0.76, 4, 0.21, q)
    mark = g.rem(wind, 0.28, 0.72, 0.23, 0.84)
    g.bsdf("Base Color", g.col("MIX", (0.026, 0.041, 0.017, 1), (0.071, 0.087, 0.038, 1), mark))
    g.bsdf("IOR", 1.333)
    g.bsdf("Transmission Weight", 0.39)
    g.bsdf("Roughness", g.rem(wind, 0.25, 0.72, 0.083, 0.222))
    g.bsdf("Normal", g.normal(fine, 0.0032, 0.46, g.normal(wind, 0.009, 0.34, x=410)))
    return g.m


class Channel:
    """Graded water line, independent of embankment DSM and road grade."""

    def __init__(self):
        self.path = [V((x, y, 0.0)) for x, y in RIVER]
        self.r = miters(self.path)
        self.ds = [0.0]
        for u, v in zip(self.path, self.path[1:]):
            self.ds.append(self.ds[-1] + (v - u).length)
        self.cross = self.ds[1] + 30.0
        self.first = self.cross - 210.0
        self.last = self.cross + 220.0

    def surface(self, s):
        return -4.075 - 0.00082 * (s - self.cross)

    def at(self, s, t, z=0.0):
        pos = lerp(self.path, s, self.ds) + lerp(self.r, s, self.ds) * t
        pos.z = self.surface(s) + z
        return pos

    def deepen(self, w):
        # The old render proxy sat only 0.44 m below the deck and ran uphill
        # with the DSM. Regrade the centre bed under this sector's physical banks.
        # Never modify a source library or a multi-user mesh.
        o = w.ground
        if o.data.users > 1:
            o.data = o.data.copy()
        d = o.data
        co = np.empty((len(d.vertices), 3), dtype="f")
        d.vertices.foreach_get("co", co.ravel())
        T = np.asarray(o.matrix_world, dtype=np.float64)
        xyz = co @ T[:3, :3].T + T[:3, 3]
        best = np.full(len(xyz), 1.0e10)
        along = np.zeros(len(xyz))
        for i, (u, v) in enumerate(zip(RIVER, RIVER[1:])):
            a = np.asarray(u)
            b = np.asarray(v) - a
            dxy = xyz[:, :2] - a
            t = np.clip((dxy @ b) / (b @ b), 0.0, 1.0)
            ds = np.linalg.norm(dxy - t[:, None] * b, axis=1)
            which = ds < best
            along[which] = self.ds[i] + t[which] * np.linalg.norm(b)
            best = np.minimum(best, ds)
        use = (best < 8.05) & (along >= self.first - 0.1) & (along <= self.last + 0.1)
        xyz[use, 2] = np.minimum(xyz[use, 2], self.surface(along[use]) - 0.795)
        co[use] = (xyz[use] - T[:3, 3]) @ np.linalg.inv(T[:3, :3]).T
        d.vertices.foreach_set("co", co.ravel())
        d.update()
        bpy.context.view_layer.update()
        for o in w.s.objects:
            if o.name.startswith("岑村河段 · 156246725"):
                o.hide_render = True
                o.hide_viewport = True


def tuft(g, pos, h, materials, rng, n=8):
    # Curved two-sided blades, rooted in banks. No alpha cut-outs or camera facing cards.
    start = rng.uniform(0.0, pi * 2.0)
    for i in range(n):
        t = start + i * 2.39996
        d = V((cos(t), sin(t), 0.0))
        side = right(d)
        hh = h * rng.uniform(0.49, 1.19)
        w = hh * rng.uniform(0.026, 0.076)
        root = pos + d * rng.uniform(0.0, 0.14) * h - 0.023 * Z
        fall = rng.uniform(0.28, 0.8)
        mid = root + Z * (hh * 0.53) + d * hh * 0.154
        tip = mid + Z * (hh * (0.69 - 0.76 * fall)) + d * hh * fall
        v = [root - side * w * 0.67, root + side * w * 0.67, mid - side * w, mid + side * w, tip]
        g.add(v, [(0, 1, 3, 2), (2, 3, 4)], rng.choice(materials), True)


def moving_surface(g, ss):
    """Small periodic displacements. Wave packets move south with irregular phase."""
    o = g.done("车陂涌 · 涟漪与南流")
    o.shape_key_add(name="基准水位", from_mix=False)
    data = np.asarray(ss)
    u, v = data.T
    base = np.empty((len(u), 3), dtype="f")
    o.data.vertices.foreach_get("co", base.ravel())
    for i, (f, phase, amp) in enumerate(
        [
            (1, 1.83 * u - 0.76 * v + 0.26 * np.sin(0.78 * v), 0.013),
            (2, 4.2 * u + 2.51 * v - 0.45 * np.sin(0.45 * u), 0.0051),
        ]
    ):
        for n, (label, func) in enumerate([("主", np.sin), ("副", np.cos)]):
            key = o.shape_key_add(name="波列 %d · %s" % (i, label), from_mix=False)
            key.slider_min = -1.0
            key.slider_max = 1.0
            new = base.copy()
            new[:, 2] += amp * func(phase)
            key.data.foreach_set("co", new.ravel())
            for frame in range(-1, 99, 3):
                phi = (frame - 1) * 2.0 * pi * f / 96.0
                key.value = cos(phi) if n == 0 else -sin(phi)
                key.keyframe_insert("value", frame=frame)


def banks(w, c, m, rng):
    river = Channel()
    river.deepen(w)
    water = river_shade()
    bank, riverg, grass = Build(w), Build(w), Build(w)
    p = river.at
    points = sorted(
        set(
            np.arange(river.first, river.last, 0.72).tolist()
            + [d for d in river.ds if river.first < d < river.last]
            + [river.last]
        )
    )
    points = [d for j, d in enumerate(points) if j == 0 or d - points[j - 1] > 0.021]
    last = None
    ss = []
    cols = list(np.arange(-5.75, 5.751, 0.46))
    vv = []
    ff = []
    n = len(cols)
    for j, d in enumerate(points):
        for k, t in enumerate(cols):
            vv.append(p(d, t))
            ss.append((d, t))
            if j and k:
                i = j * n + k
                ff.append((i - n - 1, i - n, i, i - 1))
        margin = []
        for sign in (-1, 1):
            a = p(d, sign * 10.42)
            z = hit(w.ground, a.x, a.y, -2.49)
            # Elevations above local water. Set the very outside edge back into
            # the natural ground, so the undisturbed lawn hides the transition.
            rise = max(0.68, z - river.surface(d))
            variation = 0.18 * sin(d * 0.46 + sign * 1.7) + 0.11 * sin(d * 0.17)
            rows = [
                (3.88, -0.435),
                (4.83 + variation, -0.088),
                (5.34 + variation, 0.071),
                (5.84 + variation, 0.216),
                (6.53 + variation, 0.315 * rise),
                (7.51 + variation, 0.709 * rise),
                (8.68, 0.91 * rise),
                (9.39, rise + 0.029),
                (10.08, rise + 0.028),
                (10.58, rise - 0.139),
            ]
            row = [p(d, sign * x, h) for x, h in rows]
            margin.append(row)
            if last:
                prev = last[0 if sign == -1 else 1]
                for k in range(len(row) - 1):
                    mat = m["damp"] if k < 3 else m["soil"] if k < 5 else w.getmat("moss")
                    quad = [prev[k], prev[k + 1], row[k + 1], row[k]]
                    if sign < 0:
                        quad = quad[::-1]
                    bank.add(quad, [(0, 1, 2, 3)], mat, True)
            if abs(d - river.cross) > 97.0:
                continue
            if rng.random() < 0.78:
                k = rng.choice([2, 3, 4, 4, 5, 6, 7])
                base = blend(row[k], row[k + 1], rng.random())
                # A mix of wet-season grass heights and dried blades.
                for _ in range(rng.randint(1, 3)):
                    loc = base + V((rng.uniform(-0.065, 0.065), rng.uniform(-0.068, 0.068), -0.035))
                    tuft(
                        grass,
                        loc,
                        rng.uniform(0.18, 0.67) if k < 5 else rng.uniform(0.12, 0.31),
                        m["grass"],
                        rng,
                    )
            if rng.random() < 0.56:
                base = blend(row[1], row[2], rng.random())
                rad = rng.uniform(0.059, 0.214)
                ring = []
                for jx in range(7):
                    theta = 2.0 * pi * jx / 7
                    ring.append(
                        base
                        + V(
                            (
                                rad * 0.78 * cos(theta),
                                rad * 1.18 * sin(theta),
                                rad * rng.uniform(-0.32, 0.24),
                            )
                        )
                    )
                stone = ring + [base + Z * rad * 0.77, base - Z * rad]
                faces = [f for k in range(7) for f in [(k, (k + 1) % 7, 7), ((k + 1) % 7, k, 8)]]
                bank.add(stone, faces, rng.choice([m["damp"], m["base"], m["iron"]]))
        last = margin
    riverg.add(vv, ff, water, True)
    moving_surface(riverg, ss)
    river.slope = bank.done("车陂涌 · 泥岸、湿痕和缓坡")
    grass.done("车陂涌 · 岸边芒草")
    return river


def grove(w, c, m, ch, rng):
    n = 0
    planted = []

    def tree(pt, scale):
        nonlocal n
        if hit(w.road, pt.x, pt.y) is not None:
            return
        h = hit(w.ground, pt.x, pt.y)
        if h is None or h < ch.surface(ch.cross) + 0.56:
            return
        if min(((pt.x - x) ** 2 + (pt.y - y) ** 2 for x, y in planted), default=999) < 20.0:
            return
        # The crop includes road branches, so a river tree also needs a
        # clearance from the widened section of the crossing.
        for (_, x, y), (_, u, v) in zip(ROAD, ROAD[1:]):
            t = max(
                0.0,
                min(
                    1.0,
                    ((pt.x - x) * (u - x) + (pt.y - y) * (v - y)) / ((u - x) ** 2 + (v - y) ** 2),
                ),
            )
            if hypot(pt.x - blend(x, u, t), pt.y - blend(y, v, t)) < 9.38:
                return
        w.plant(pt.x, pt.y, h - 0.046, scale, 89100 + n)
        planted.append((pt.x, pt.y))
        n += 1

    for sign in (-1, 1):
        for j in (-9, -7, -6, -5, -4, -3, -2, 2, 3, 4, 5, 6, 8, 10):
            d = ch.cross + 9.18 * j + rng.uniform(-1.72, 1.8)
            tree(ch.at(d, sign * rng.uniform(11.3, 15.4)), rng.uniform(0.91, 1.56))
        for d in (169.7, 178.9, 189.2, 196.2, 243.14, 250.6, 258.8, 269.4, 278.8, 290.7, 300.8):
            tree(
                c.at(d + rng.uniform(-0.92, 0.84), sign * rng.uniform(9.61, 10.98)),
                rng.uniform(0.98, 1.42),
            )
    # Leaf piles hug the kerbs. Generic street scatter already covers the travel lane.
    debris = Build(w)
    leaves = [
        finish("车陂涌 · 雨后落叶", col, 0.71, 0, 0.19)
        for col in (
            (0.176, 0.068, 0.021),
            (0.218, 0.112, 0.031),
            (0.085, 0.112, 0.027),
            (0.226, 0.163, 0.062),
        )
    ]
    for i in range(514):
        d = rng.uniform(171.6, 264.9)
        sign = 1 if rng.random() < 0.54 else -1
        x, y = c.dims(d)
        if i % 3:
            t = x - 0.082 - rng.random() ** 2 * 1.035
            h = 0.0087
        else:
            t = rng.uniform(x + 0.28, y - 0.58)
            h = 0.1338
        scatter(debris, leaves, rng, c.at(d, sign * t, h), rng.uniform(0.61, 1.06))
    debris.done("车陂涌 · 引道路边的落叶")
    return n


def roadpaint(name, pigment):
    """A pitted aggregate coat. Tiny missing grains reveal bitumen, not transparent holes."""
    g = Graph("桥 · " + name)
    grain = g.noise(108.0, 2, 0.06)
    flakes = g.noise(13.6, 4, 0.24)
    stains = g.noise(1.02, 4, 0.24)
    aged = g.col("MIX", grain, flakes, 0.49, -681)
    aged = g.col("MIX", aged, stains, 0.28, -522)
    coating = g.rem(aged, 0.389, 0.513, 0.027, 0.946, -396)
    paint = g.col("MULTIPLY", (*pigment, 1.0), g.rem(grain, 0.26, 0.75, 0.52, 1.035))
    color = g.col("MIX", (0.047, 0.049, 0.052, 1.0), paint, coating, 242)
    g.bsdf("Base Color", color)
    g.bsdf("Roughness", g.rem(stains, 0.21, 0.72, 0.48, 0.83))
    g.bsdf("Normal", g.normal(grain, 0.0019, 0.52, g.normal(coating, 0.0013, 0.27, x=515)))
    return g.m


def roadwear(w, c, m):
    """Repair seams, gutter grime and tyre wear in metres, independent of viewpoint."""
    rng = random.Random(811725)
    repair, weather = Build(w), Build(w)
    seal = finish("桥 · 灌缝沥青", (0.025, 0.023, 0.019), 0.64, 0.02, 0.47)
    edge = finish("桥 · 路面旧缝灰", (0.068, 0.062, 0.051), 0.74, 0.0, 0.46)
    wet = finish("桥 · 微湿排水缝", (0.041, 0.041, 0.031), 0.35, 0.0, 0.28)

    def face(d, t, level):
        p = c.at(d, t)
        p.z = hit(w.road, p.x, p.y, p.z + 0.0018) + level
        return p

    def line(pts, width, mat, z):
        q = None
        for i, (s, x) in enumerate(pts):
            a, b = pts[max(0, i - 1)], pts[min(i + 1, len(pts) - 1)]
            u, v = b[0] - a[0], b[1] - a[1]
            k = (0.48 + rng.random() * 0.2) * width / max(0.0001, hypot(u, v))
            pair = [face(s + k * v, x - k * u, z), face(s - k * v, x + k * u, z)]
            if q:
                repair.add(q + pair, [(0, 1, 3, 2)], mat)
            q = pair

    for s0, t0, L, width, delta in (
        (189.01, -2.86, 4.72, 0.012, 0.19),
        (201.02, 2.79, 2.78, 0.011, -0.07),
        (208.02, -2.89, 7.94, 0.013, 0.06),
        (216.68, 3.018, 4.71, 0.014, -0.115),
        (229.16, 0.39, 5.36, 0.012, 0.216),
        (238.43, -2.01, 1.86, 0.014, 0.09),
        (250.37, 2.84, 3.89, 0.011, -0.092),
    ):
        pts = []
        wander = 0.0
        for j in range(int(L / 0.097) + 1):
            u = 0.097 * j
            wander = 0.77 * wander + rng.uniform(-0.048, 0.048)
            pts.append((s0 + u, t0 + 0.042 * sin(3.0 * u) + u * delta + wander))
        line(pts, width * 2.15, edge, 0.0016)
        line(pts, width, seal, 0.00225)
        for j in range(8, len(pts) - 2, 24):
            d, t = pts[j]
            a = rng.uniform(-1.51, 0.73)
            pts2 = [
                (d + 0.041 * k * cos(a), t + 0.042 * k * sin(a) + rng.uniform(-0.018, 0.018))
                for k in range(11)
            ]
            line(pts2, width * 0.6, seal, 0.00191)
    for side in (-1, 1):
        for s0 in (179.7, 194.7, 200.13, 213.32, 227.38, 237.16, 248.8, 262.0, 282.0, 300.55):
            n = rng.randint(15, 32)
            last = None
            for i in range(n):
                d = s0 + 0.135 * i
                lip = c.dims(d)[0]
                width = (0.047 + 0.117 * rng.random()) * sin(i * pi / n) ** 0.53
                points = [
                    c.at(d, side * (lip - 0.0007), 0.008),
                    c.at(d, side * (lip - 0.0013 - width), 0.008),
                ]
                if last:
                    weather.add(last + points, [(0, 2, 3, 1) if side == 1 else (0, 1, 3, 2)], wet)
                last = points
    # A repair pad beside each expansion joint, tooled transverse grooves.
    for side in (-1, 1):
        for d in (A, B):
            q = [
                face(d + side * (0.089 + rng.uniform(-0.004, 0.01)), -4.875 + 0.125 * i, 0.0017)
                for i in range(79)
            ]
            q2 = [
                face(d + side * (0.168 + rng.uniform(-0.012, 0.016)), -4.875 + 0.125 * i, 0.0018)
                for i in range(79)
            ]
            for i in range(78):
                points = [q[i], q[i + 1], q2[i + 1], q2[i]]
                weather.add(points, [(0, 1, 2, 3) if side == 1 else (3, 2, 1, 0)], seal)
    repair.done("车陂涌 · 路面灌缝与细裂")
    weather.done("车陂涌 · 泄水迹和伸缩缝补口")


def alignments(x, y, road=ROAD):
    """Nearest point on the native polyline, distance from the north, signed right offset."""
    result = (1.0e10, 0.0, 0.0)
    for (d, a, b), (e, u, v) in zip(road, road[1:]):
        x1, y1 = u - a, v - b
        n = hypot(x1, y1)
        i = max(0.0, min(1.0, ((x - a) * x1 + (y - b) * y1) / (n * n)))
        h = hypot(x - a - i * x1, y - b - i * y1)
        if h < result[0]:
            result = (h, blend(d, e, i), ((x - a) * y1 - (y - b) * x1) / n)
    return result


def grade_extension(w):
    """Retain true site elevations behind the 225 m crop. Only a downsampled,
    overlapping annulus survives. Matching source data are discarded right away.
    Distant structures come from their own cells at their original transforms.
    """
    from pathlib import Path

    base = Path(__file__).resolve().parent / "districts"
    terrain = base / "river.blend"
    if not terrain.is_file():
        return None
    col = bpy.data.collections.new("车陂涌 · 南北街区原位衔接")
    w.extra.children.link(col)
    with bpy.data.libraries.load(str(terrain), link=False) as (src, dst):
        found = [n for n in src.objects if n.startswith("五山地貌 · DSM")]
        dst.objects = found[:1]
    if not found:
        return None
    raw = dst.objects[0]
    if raw is None or raw == w.ground or raw.users_collection:
        return None
    mesh = raw.data
    coords = None
    if len(mesh.vertices) == 1140 * 1780:
        xyz = np.empty((1140, 1780, 3), dtype=np.float32)
        mesh.vertices.foreach_get("co", xyz.ravel())
        # day60 shared grid follows region.py, 2 m spacing. Check both axes.
        if (
            abs(xyz[0, 1, 0] - xyz[0, 0, 0] - 2) < 0.003
            and abs(xyz[1, 0, 1] - xyz[0, 0, 1] + 2) < 0.003
        ):
            tx, ty, tz = raw.matrix_world.translation
            coords = xyz[0::3, 0::3].copy()
            coords += np.asarray([tx, ty, tz], np.float32)
        del xyz
    label = mesh.name
    bpy.data.objects.remove(raw, do_unlink=True)
    mesh = bpy.data.meshes.get(label)
    if mesh is not None and mesh.users == 0:
        bpy.data.meshes.remove(mesh)
    if coords is None:
        print("BRIDGE: unrecognised terrain grid, retaining native working radius", flush=True)
        return None
    x, y, z = coords.transpose(2, 0, 1)
    r = np.hypot(x - 1030.0, y - 481.0)
    # Match the edge of the retained 2 m terrain grid without a coplanar overlap.
    z -= np.clip((227.0 - r) / 15.0, 0.0, 1.0) * 0.83
    valid = (r > 205.0) & (r < 598.0)
    idx = np.arange(x.size, dtype=np.int32).reshape(x.shape)
    ih = idx.shape[1]
    i = idx[:-1, :-1][valid[:-1, :-1] & valid[:-1, 1:] & valid[1:, :-1] & valid[1:, 1:]]
    tri = np.concatenate(
        [np.stack([i, i + ih, i + 1], 1), np.stack([i + 1, i + ih, i + ih + 1], 1)]
    )
    vs, remap = np.unique(tri.ravel(), return_inverse=True)
    shell = bpy.data.meshes.new("车陂涌 · 校区原高程外圈")
    shell.from_pydata(coords.reshape(-1, 3)[vs].tolist(), [], remap.reshape(-1, 3).tolist())
    shell.materials.append(w.getmat("moss"))
    shell.polygons.foreach_set("use_smooth", np.ones(len(shell.polygons), bool))
    shell.update()
    ground = bpy.data.objects.new("车陂涌 · 北田至教五原地貌", shell)
    col.objects.link(ground)
    names = set(o.name for o in w.s.objects)
    loaded = []
    for key in ("south", "north"):
        path = base / (key + ".blend")
        if not path.is_file():
            continue

        def select(n):
            if n in names:
                return False
            if key == "north":
                return n.startswith(("启林北 ∙ 稻香园 ∙ ", "稻香园 · 屋面", "稻香园 · 厨房排风"))
            if n.startswith("住宅 ｜ 11596096"):
                return not n.endswith("1159609638")
            if n.startswith("教五56 · "):
                # The north wing is incomplete in this distributed cell.
                return not n.startswith(("教五56 · 北翼", "教五56 · 桥"))
            return False

        with bpy.data.libraries.load(str(path), link=False) as (src, dst):
            dst.objects = [n for n in src.objects if select(n)]
        for o in dst.objects:
            if not o or o.type != "MESH":
                continue
            col.objects.link(o)
            loaded.append(o.name)
    bpy.context.view_layer.update()
    w.report["crossing_context"] = {"terrain_step_m": 6, "building_meshes": len(loaded)}
    return ground


def remove_conflicts(w, c):
    """The old point proxies parked four cars in unmarked grass on the new
    approaches. Replace the conflicting proxies only in this working sector.
    """
    removed = []
    for ob in w.s.objects:
        if ob.hide_render:
            continue
        if ob.name.startswith("校园 · 日常停放"):
            ob.hide_render = ob.hide_viewport = True
            removed.append(ob.name)
            continue
        if not ob.name.startswith(("G66 · 细叶榕", "G66 · 树穴地被")):
            continue
        x, y, _ = ob.location
        r, s, t = alignments(x, y)
        if APP0 <= s <= APP1 and r < c.dims(s)[1] + 0.34:
            ob.hide_render = ob.hide_viewport = True
            removed.append(ob.name)
    return removed


def students(w, c):
    """Use three original rigged actors on a measured strip free of lamp bases.
    Their paths are independent of the camera and bike, through the full 120 f.
    """
    import os
    from pathlib import Path

    if os.getenv("WALK66", "1") == "0" or os.getenv("CAST66", "1") == "0":
        return
    if not Path(__file__).with_name("walk66.py").is_file():
        return
    assets = Path(w.assets)
    cast = (assets / "cast66.blend").is_file()
    if not cast and not (assets / "actor66.blend").is_file():
        return
    import walk66

    jobs = [
        ("过桥 · 靠路沿", 213.18, 6.026, 1.172, 3, 0.123),
        ("过桥 · 靠桥栏", 213.57, 6.916, 1.110, 4, 0.577),
        ("过桥 · 从南岸来", 233.52, -6.372, -1.337, 2, 0.284),
    ]
    if not cast:
        jobs = jobs[:1]
    for name, s, t, speed, theme, phase in jobs:
        end = s + speed * 5.0
        o = c.at(s, t, 0.132)
        target = c.at(end, t, 0.132)
        delta = target - o
        grade = delta.z / hypot(delta.x, delta.y)
        yaw = atan2(delta.y, delta.x)
        walk66.passing(w, name, tuple(o), yaw, abs(speed), theme, phase, frames=124, grade=grade)


def riparian(w, c, ch, outer):
    """Build a ground-anchored low bank and garden canopy. The same native
    plant meshes are shared between the approach, the river and the field edge.
    """
    from pathlib import Path
    from types import SimpleNamespace
    import os

    if os.getenv("HAB66", "1") == "0" or not Path(__file__).with_name("habitat66.py").is_file():
        return {}
    import habitat66 as hab
    from world66 import DIR, js

    rnd = random.Random(410377)
    u = rnd.uniform
    col = bpy.data.collections.new("启林河岸 · 树下至水线")
    w.extra.children.link(col)
    garden = SimpleNamespace(rng=rnd, cache={}, w=w, col=col, planted={})

    def bush(kind, x, y, z, sz, stretch=1.0, tilt=0.0):
        return hab.Garden.at(garden, kind, x, y, z, sz, stretch, tilt)

    # Match a few additional mature specimens to existing campuses. Use a
    # variable local spacing and retain openings at road and pitch edges.
    bpy.context.view_layer.update()
    graph = bpy.context.evaluated_depsgraph_get()
    terrain = hab.Ray(w.ground, graph)
    far = hab.Ray(outer, graph) if outer else None
    bank = hab.Ray(ch.slope, graph)
    road = hab.Ray(w.road, graph)
    obstacle = []
    trees = []
    for ob in w.s.objects:
        if ob.hide_render:
            continue
        if ob.name.startswith("G66 · 细叶榕"):
            x, y, _ = ob.location
            trees.append((float(x), float(y)))
        if ob.type != "MESH":
            continue
        if ob.name.startswith(
            (
                "住宅 ｜",
                "待核建筑 ｜",
                "教学科研楼 ｜",
                "荷园饭堂 ｜",
                "启林北 ∙ 稻香园 ∙ 弧面",
                "教五56 · ",
            )
        ):
            pts = [ob.matrix_world @ V(p) for p in ob.bound_box]
            obstacle.append(
                (
                    min(p.x for p in pts) - 1.0,
                    max(p.x for p in pts) + 1.0,
                    min(p.y for p in pts) - 1.0,
                    max(p.y for p in pts) + 1.0,
                )
            )
    if (DIR / "base66.json").is_file():
        data = js("base66.json")
        for kind in ("sport", "context_sport", "land", "context_land", "water", "context_water"):
            for e in data.get(kind, []):
                x, y, a, b = e["bbox"]
                if a < 612 or x > 1450 or b < 80 or y > 914:
                    continue
                if kind.endswith("land") and e.get("tags", {}).get("landuse") != "farmland":
                    continue
                obstacle.append((x - 0.48, a + 0.48, y - 0.48, b + 0.48))
    # Open field directly north of the crossing and mapped courts to the east.
    obstacle.extend([(987, 1118, 592, 733), (1107, 1159, 390, 461)])
    channel_alignment = [(d, xy[0], xy[1]) for d, xy in zip(ch.ds, RIVER)]

    def ground(x, y, pad=0.24):
        radial = hypot(x - 1030.0, y - 481.0)
        if any(a - pad < x < b + pad and f - pad < y < g + pad for a, b, f, g in obstacle):
            return
        if radial < 191 and road.z(x, y) is not None:
            return
        if radial < 201:
            r, s, t = alignments(x, y)
            if r < c.dims(s)[1] + pad:
                return
        dist, chainage, offset = alignments(x, y, channel_alignment)
        if dist < 10.11 + pad:
            return
        z = terrain.z(x, y)
        if z is None and far:
            z = far.z(x, y)
        return z

    major = 0

    def canopy(x, y, sz, spacing, kind="b"):
        nonlocal major
        if any((x - k) * (x - k) + (y - l) * (y - l) < spacing * spacing for k, l in trees):
            return False
        z = ground(x, y, 0.83)
        if z is None:
            return False
        if kind == "b":
            w.plant(x, y, z - 0.037, sz, 47742 + major)
        else:
            bush("p", x, y, z - 0.041, sz, u(1.06, 1.37))
        major += 1
        trees.append((x, y))
        return True

    # Avoid the bridge shadow directly below the concrete deck. Stagger the
    # herb and shrub populations by actual bank elevation, rather than by a row.
    for side in (-1, 1):
        for j in range(57):
            d = ch.cross - 88.0 + j * 3.13 + u(-1.11, 1.08)
            q = ch.at(d, side * u(5.74, 8.36))
            distance, s, t = alignments(q.x, q.y)
            if distance < 8.66:
                continue
            for jx in range(rnd.randint(3, 8)):
                theta = 2.39996 * jx + rnd.random()
                rad = 0.12 + u(0.12, 1.34)
                x = q.x + rad * cos(theta)
                y = q.y + rad * sin(theta)
                z = bank.z(x, y)
                if z is None:
                    continue
                lim = z - ch.surface(d)
                if lim < 0.011:
                    continue
                if lim > 0.92:
                    kind = rnd.choice("rrffgllc")
                    sz = u(0.82, 1.68)
                elif lim > 0.33:
                    kind = rnd.choice("fgglrcl")
                    sz = u(0.62, 1.27)
                else:
                    kind = rnd.choice("lglll")
                    sz = u(0.71, 1.38)
                bush(kind, x, y, z - 0.029, sz, u(0.78, 1.25), u(-0.15, 0.15))
        # Flank the stream, not the field interiors. Preserve the service paths
        # between mature stems by keeping plants on the river side of the berm.
        for d in range(-118, 121, 12):
            q = ch.at(ch.cross + d + u(-3.0, 3.0), side * u(14.3, 21.3))
            canopy(q.x, q.y, u(1.19, 1.86), 5.83, rnd.choice("bbbp"))
        for d in range(-60, 79, 5):
            q = ch.at(ch.cross + d + u(-1.8, 1.8), side * u(10.9, 12.8))
            for j in range(rnd.randint(2, 6)):
                x, y = q.x + u(-1.4, 1.4), q.y + u(-1.7, 1.7)
                z = ground(x, y)
                if z is not None:
                    bush(rnd.choice("rrrflc"), x, y, z - 0.042, u(0.78, 1.72), u(0.85, 1.44))
        # Beds at the two ramp ends. No vegetation on a walkable pavement.
        for i in range(68):
            s = rnd.choice((u(158.7, 195.8), u(243.9, 268.8), u(268.9, 294.6)))
            x, y, _ = c.at(s, (c.dims(s)[1] + u(0.61, 3.48)) * side)
            z = ground(x, y, 0.57)
            if z is None:
                continue
            bush(rnd.choice("ggglfrrrcc"), x, y, z - 0.031, u(0.61, 1.58))
    # Existing contours of the west and east approaches, then the woodland
    # surrounding the two housing clusters. No building has been moved forward.
    for a, b, h, k, n in [
        (956.0, 477.0, 904.0, 465.0, 10),
        (945.0, 449.0, 926.0, 402.0, 8),
        (961.0, 475.0, 988.0, 453.0, 7),
        (977.0, 408.0, 989.0, 388.0, 4),
        (1080.0, 461.0, 1090.0, 437.0, 4),
        (1020.0, 396.0, 1029.0, 369.0, 6),
        (973.0, 531.0, 935.0, 532.0, 6),
        (1062.0, 485.0, 1071.0, 454.0, 4),
    ]:
        for i in range(n):
            t = (i + u(0.0, 0.86)) / n
            x, y = blend(a, h, t) + u(-2.36, 2.36), blend(b, k, t) + u(-1.96, 1.95)
            canopy(x, y, u(0.98, 1.72), 5.74, rnd.choice("bbbp"))
            for j in range(rnd.randint(2, 4)):
                X0, Y0 = x + u(-2.12, 2.12), y + u(-1.93, 1.93)
                z = ground(X0, Y0)
                if z is not None:
                    bush(rnd.choice("rrcfr"), X0, Y0, z - 0.05, u(1.1, 1.97), u(1.0, 1.46))
    # Clumps at several distances create parallax, including in gaps between
    # dormitories. At long range share an existing mature Ficus mesh.
    group = [
        (983, 363),
        (1014, 352),
        (1031, 363),
        (1040, 327),
        (1082, 351),
        (1072, 372),
        (1091, 395),
        (958, 553),
        (976, 566),
        (925, 500),
        (941, 515),
        (874, 487),
        (884, 538),
        (844, 498),
        (828, 527),
        (938, 613),
        (1134, 605),
        (1088, 588),
        (1157, 376),
        (912, 478),
        (789, 517),
        (788, 457),
        (1027, 294),
        (1087, 312),
        (1120, 265),
        (1171, 338),
        (865, 667),
        (965, 711),
        (917, 706),
        (958, 768),
        (794, 621),
        (755, 584),
        (1178, 256),
        (1035, 251),
        (999, 236),
    ]
    rnd.shuffle(group)
    for x, y in group:
        count = rnd.randint(3, 6)
        for j in range(count):
            theta = 2.39996 * j + rnd.random()
            radius = math.sqrt(j + 0.3) * u(5.12, 11.73)
            x0, y0 = x + radius * cos(theta), y + radius * sin(theta)
            size = u(1.08, 1.96) if hypot(x0 - 1030.0, y0 - 481.0) < 195.0 else u(1.27, 2.19)
            if major < 158:
                canopy(x0, y0, size, 5.68)
    garden.planted["mature"] = major
    return garden.planted


def approach_walls(w, c, m):
    """Low shoulder retaining walls at real changes in grade. At each end the
    soil-to-pavement height is measured and the length and toe follow that change.
    """
    g = Build(w)
    for sign in (-1, 1):
        for a, b in ((START - 5.75, START), (END, END + 5.75)):
            for j in range(6):
                u, v = blend(a, b, j / 6), blend(a, b, (j + 1) / 6)
                l = sign * c.dims(u)[1]
                h = sign * c.dims(v)[1]
                k = u if a == END else v
                q = c.at(k, l)
                dz = max(0.37, min(2.71, q.z - hit(w.ground, q.x, q.y, q.z - 0.55) + 0.28))
                slab(
                    g,
                    c.at,
                    u + 0.003,
                    v - 0.003,
                    l - 0.191 * sign,
                    l + 0.051 * sign,
                    h - 0.191 * sign,
                    h + 0.051 * sign,
                    0.154,
                    dz,
                    m["base"],
                )
                slab(
                    g,
                    c.at,
                    u + 0.003,
                    v - 0.003,
                    l - 0.225 * sign,
                    l + 0.062 * sign,
                    h - 0.225 * sign,
                    h + 0.062 * sign,
                    0.184,
                    0.067,
                    m["cap"],
                )
    g.done("车陂涌 · 两端桥头护肩", 0.004)


def build(w, m, rng):
    if w.key != "river":
        return
    rng = random.Random(896046315)
    m = palette(w, m)
    c = Centre(w)
    removed = remove_conflicts(w, c)
    outer = grade_extension(w)
    ch = banks(w, c, m, rng)
    surface(w, c, m, rng)
    bridge(w, c, m, rng)
    gantry(w, c, m)
    n = grove(w, c, m, ch, rng)
    roadwear(w, c, m)
    approach_walls(w, c, m)
    planting = riparian(w, c, ch, outer)
    students(w, c)
    w.report["crossing"] = {
        "bridge_way": 896046315,
        "river_way": 156246725,
        "road_alignment_m": round(END - START, 4),
        "support_length_m": sum(SPAN),
        "width_estimate_m": 17.0,
        "height_nodes": [9992916675, 8329333030],
        "limit_m": CLEARANCE,
        "trees": n,
        "riparian": planting,
        "omitted": len(removed),
        "interpretation": "分跨、分带、桥栏样式、灯位、树位、水位为推定",
    }
    print("CROSSING", w.report["crossing"], flush=True)

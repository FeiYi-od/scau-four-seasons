# SPDX-License-Identifier: GPL-3.0-only
"""R67. Editable Ficus, limewash and rooted bank cover. Call apply(w) after verge67.surface(w).
Tree offsets follow the local teaching-block survey in lanegeo/anchor.json. Elevations come
from the current mesh. Branch paths, whitewash and distant planting are visual estimates.
No frame handlers, image planes, camera checks or external files are needed after saving.
"""

from math import sin, cos, pi, tau, hypot
from random import Random
import time
import bpy
import numpy as np
from mathutils import Vector as V, Quaternion
from mathutils.bvhtree import BVHTree
from camera66 import Track
from grove66 import (
    _Mesh,
    _tube,
    _dir,
    _sprays,
    _blades,
    _at,
    _unit,
    GOLD,
    Z,
    BARK,
    TWIG,
    SCAR,
    GREEN,
)
import profile67 as k

D = bpy.data
UP = V((0, 0, 1))
PREFIX = "榕荫67 · "
TITLE = PREFIX + "教二转角与扬子江路林下"


def group(parent, name):
    c = D.collections.new(PREFIX + name)
    parent.children.link(c)
    return c


def put(c, name, mesh, p, parent=None):
    o = D.objects.new(PREFIX + name, mesh)
    c.objects.link(o)
    if parent is not None:
        o.parent = parent
    o.location = tuple(p)
    return o


class Ray:
    def __init__(self, ob, dg):
        self.T = ob.matrix_world.copy()
        self.R = self.T.inverted_safe()
        self.down = self.R.to_3x3() @ (-UP)
        self.b = BVHTree.FromObject(ob, dg)
        pts = [self.T @ V(q) for q in ob.bound_box]
        self.bb = (
            min(p.x for p in pts),
            max(p.x for p in pts),
            min(p.y for p in pts),
            max(p.y for p in pts),
        )

    def __call__(self, p):
        x, y = p[:2]
        a, b, c, d = self.bb
        if not a <= x <= b or not c <= y <= d:
            return -100.0, UP
        q, n, i, t = self.b.ray_cast(self.R @ V((x, y, 82.0)), self.down, 250.0)
        if q is None:
            return -100.0, UP
        n = (self.T.to_3x3() @ n).normalized()
        return (self.T @ q).z, n if n.z > 0 else -n


def limewash(old, pale=False):
    """One colour blend on the bark itself. Object coordinates keep the brush line on the tree."""
    m = old.copy()
    m.name = PREFIX + ("浅灰树皮与旧白灰" if pale else "沟纹榕皮与斑驳白灰")
    m.diffuse_color = (0.239, 0.207, 0.164, 1) if pale else (0.116, 0.09, 0.065, 1)
    t = m.node_tree
    bs = next(n for n in t.nodes if n.type == "BSDF_PRINCIPLED")
    bc = bs.inputs["Base Color"]
    old_col = bc.links[0].from_socket

    def node(kind, x, y):
        n = t.nodes.new("ShaderNode" + kind)
        n.location = (x, y)
        return n

    def val(i, x):
        if hasattr(x, "node"):
            t.links.new(x, i)
        else:
            i.default_value = x

    def math(op, a, b, x, y):
        n = node("Math", x, y)
        n.operation = op
        val(n.inputs[0], a)
        val(n.inputs[1], b)
        return n.outputs[0]

    def ramp(a, lo, hi, b, c, x, y):
        n = node("MapRange", x, y)
        n.clamp = True
        for s, v in zip(n.inputs, (a, lo, hi, b, c)):
            val(s, v)
        return n.outputs[0]

    def mix(a, b, f, x, y, op="MIX"):
        n = node("MixRGB", x, y)
        n.blend_type = op
        for s, v in zip(n.inputs, (f, a, b)):
            val(s, v)
        return n.outputs[0]

    def noise(path, scale, x, y):
        n = node("TexNoise", x, y)
        val(n.inputs[0], path)
        for name, w in [
            ("Scale", scale),
            ("Detail", 3.5),
            ("Roughness", 0.65),
            ("Distortion", 0.26),
        ]:
            val(n.inputs[name], w)
        return n.outputs["Fac"]

    tc = node("TexCoord", -2620, -810).outputs["Object"]
    sep = node("SeparateXYZ", -2350, -810)
    val(sep.inputs[0], tc)
    z = sep.outputs["Z"]
    uv = node("VectorMath", -2350, -1110)
    uv.operation = "MULTIPLY"
    val(uv.inputs[0], tc)
    val(uv.inputs[1], (1.0, 1.0, 0.28))
    ridges = noise(uv.outputs[0], 14.6, -2070, -1260)
    flecks = noise(tc, 48.0, -2060, -1610)
    wash = noise(tc, 2.89, -2060, -890)
    brush = math("ADD", z, ramp(wash, 0.29, 0.71, -0.082, 0.072, -1780, -855), -1420, -809)
    brush = math("ADD", brush, ramp(flecks, 0.3, 0.7, -0.018, 0.018, -1770, -1180), -1150, -831)
    height = 0.99 if pale else 0.86
    limit = ramp(brush, height - 0.013, height + 0.019, 1.0, 0.0, -838, -803)
    chip = math("ADD", ridges, math("MULTIPLY", flecks, 0.31, -1770, -1510), -1340, -1280)
    broken = ramp(chip, 0.405, 0.581, 0.018, 0.91, -816, -1196)
    margin = ramp(z, -0.105, 0.215, 0.39, 1.0, -815, -1510)
    mask = math("MULTIPLY", limit, math("MULTIPLY", broken, margin, -528, -1160), -253, -889)
    bright = ramp(flecks, 0.26, 0.74, 0.18, 0.81, -380, -1564)
    chalk = mix((0.365, 0.356, 0.304, 1), (0.719, 0.707, 0.642, 1), bright, -70, -1380)
    if pale:
        old_col = mix(old_col, (0.332, 0.295, 0.226, 1), 0.36, 249, 603)
    colour = mix(old_col, chalk, mask, 487, 264)
    bs.location = (810, 365)
    next(n for n in t.nodes if n.type == "OUTPUT_MATERIAL").location = (1160, 360)
    val(bc, colour)
    bs.inputs["Roughness"].default_value = 0.84
    return m


def branchlet(seed, palette):
    """An asymmetric woody terminal, +X towards its tip. Articulated twigs and folded blades."""
    r = Random(seed)
    un = r.uniform
    g = _Mesh()
    gen = np.random.default_rng(seed)
    tip = np.array([un(1.95, 2.44), un(-0.36, 0.36), un(-0.08, 0.46)])
    path = [
        tip * t + np.array([0, 0.11 * sin(4.3 * t), 0.19 * sin(pi * t)])
        for t in np.linspace(0, 1, 9)
    ]
    _tube(g, r, path, np.linspace(0.044, 0.005, len(path)), 8)
    spr = []
    for j in range(9):
        t = 0.07 + 0.93 * (j + un(0.28, 0.94)) / 9
        p = _at(path, t)
        a = (-1) ** j * un(0.61, 1.39)
        q = p + _dir(a) * un(0.54, 1.02) + Z * un(-0.33, 0.66)
        bend = (p + q) * 0.5 + Z * un(0.05, 0.22) + _dir(a + 0.9) * 0.072
        _tube(g, r, [p, bend, q], [0.021, 0.012, 0.0055], 5, TWIG)
        for l in range(6):
            x = _at([p, bend, q], un(0.05, 1.0))
            b = a + (-1) ** l * un(0.27, 1.42)
            y = x + un(0.26, 0.58) * _dir(b) + Z * un(-0.42, 0.35)
            m = 0.52 * x + 0.48 * y + Z * un(0.021, 0.104)
            _tube(g, r, [x, m, y], [0.007, 0.004, 0.0016], 4, TWIG)
            for q2 in range(6):
                b2 = b + (-1) ** q2 * un(0.32, 1.63)
                start = _at([x, m, y], (q2 + un(0.23, 0.98)) / 6)
                end = start + _dir(b2) * un(0.19, 0.38) + Z * un(-0.24, 0.28)
                spr.append((start, (start + end) * 0.5 + Z * un(0.031, 0.108), end))
    _sprays(g, gen, spr)
    return g.finish(PREFIX + "榕树枝组 " + str(seed % 10), palette)


class Site:
    def __init__(self, w):
        self.w = w
        self.s = s = w.s
        self.col = group(w.extra, "教二转角与扬子江路林下")
        self.close = group(self.col, "近坡与岔口")
        self.low = group(self.col, "贴坡地被与卷叶")
        self.far = group(self.col, "林缘纵深")
        tr = Track(w)
        self.cen = tr.at(k.CHAIN)[0]
        hd = tr.at(k.CHAIN - 3)[1]
        self.X = V((cos(hd), sin(hd), 0))
        self.Y = V((self.X.y, -self.X.x, 0))
        self.x = np.array(self.X)
        self.y = np.array(self.Y)
        bpy.context.view_layer.update()
        dg = bpy.context.evaluated_depsgraph_get()
        bank = next(
            o
            for o in s.objects
            if not o.hide_render
            and o.type == "MESH"
            and any(q in o.name for q in ("矮墙后的起伏坡地", "右侧坡脚与草地过渡"))
        )
        self.bank = Ray(bank, dg)
        self.earth = Ray(w.ground, dg)
        self.blocks = [
            Ray(o, dg)
            for o in s.objects
            if o.type == "MESH"
            and not o.hide_render
            and (
                o == w.road
                or o.name.startswith(
                    (
                        "人行道与连通路径",
                        "路侧立缘",
                        "车道缘面",
                        "入口铺地与校道侧缘",
                        "路缘石及慢行带",
                        "铺装收口",
                        "行道路灯",
                        "第二教学",
                        "工程学院 ｜",
                        "住宅 ｜",
                        "教学科研楼 ｜",
                        "木材科学与工程",
                        "待核建筑",
                        "扬子江路 · 转角随形路缘",
                        "教二 · 湿痕坡脚",
                        "教二 · 右侧三列铺砖",
                    )
                )
            )
        ]
        self.palette = (
            list(w.plant.palette)
            if hasattr(w, "plant")
            else list(D.meshes["G66 · 细叶榕 0"].materials)
        )
        self.dark = limewash(self.palette[BARK])
        self.pale = limewash(self.palette[BARK], True)
        self.sprays = [branchlet(79120 + j, self.palette) for j in range(3)]
        self.rng = Random(671580)
        self.roots = []
        self.far_pts = []
        self.report = {
            "bank": bank.name,
            "estimated": True,
            "replaced": [],
            "reset": [],
            "trunks": [],
        }

    def xy(self, u, v):
        return self.cen + u * self.X + v * self.Y

    def uv(self, p):
        q = p - self.cen
        return q.dot(self.X), q.dot(self.Y)

    def vec(self, u, v, h=0.0):
        return self.x * u + self.y * v + Z * h

    def floor(self, p):
        b = self.bank(p)
        g = self.earth(p)
        return b if b[0] > g[0] else g

    def blocked(self, p):
        return any(q(p)[0] > -99 for q in self.blocks)

    def ground(self, u, v):
        p = self.xy(u, v)
        p.z = self.floor(p)[0]
        return p

    def reset(self):
        # Leave the user's source data and trunk meshes intact. Replace only generated stems
        # within the survey clusters, where two original trees would protrude through the new ones.
        count = 0
        for o in list(self.s.objects):
            if o.type != "MESH" or o.hide_render:
                continue
            tree = o.name.startswith(("G66 · 细叶榕", "小乔", "棕榈型"))
            herb = o.name.startswith(("草丛", "沿阶草", "蕨丛", "羽叶", "矮灌"))
            if not (tree or herb):
                continue
            p = o.location.copy()
            u, v = self.uv(p)
            if tree:
                if (
                    min(
                        hypot(u - a, v - b)
                        for a, b in ((-3.45, 5.64), (2.90, 5.87), (24.82, -14.55), (26.44, -11.42))
                    )
                    < 2.16
                ):
                    o.hide_render = True
                    o.hide_viewport = True
                    self.report["replaced"].append(o.name)
                    continue
                if o.name.startswith("G66 · 细叶榕") and 10.8 < u < 11.6 and 2.7 < v < 3.4:
                    # The older wide shot has a walking student at v=3.2. Leave a generous clear corridor.
                    p = self.ground(11.26, 4.58)
                    p.z -= 0.051
                    o.location = p
                    u, v = self.uv(p)
                    self.report["reset"].append(o.name)
                self.far_pts.append((u, v))
            if not (-16.0 < u < 35.0 and v > 1.0):
                continue
            z, n = self.bank(p)
            if z < self.earth(p)[0] + 0.012 or n.z < 0.63:
                continue
            if tree:
                o.location.z = z - 0.104
                self.report["reset"].append(o.name)
            elif herb:
                # Align the roots of inherited grass clumps with the actual triangular bank.
                o.location.z = z - (0.005 + 0.015 * o.scale.x)
                o.rotation_euler = (
                    UP.rotation_difference(n) @ Quaternion(UP, o.rotation_euler.z)
                ).to_euler()
                count += 1
        self.report["understorey_reseated"] = count

    def crown(self, parent, p, d, size, seed, r):
        o = put(self.close, "梢枝 %03d" % seed, self.sprays[seed % 3], p, parent)
        o.rotation_mode = "QUATERNION"
        o.rotation_quaternion = V(d).normalized().to_track_quat("X", "Z") @ Quaternion(
            (1, 0, 0), r.uniform(-0.54, 0.54)
        )
        o.scale = (
            size * r.uniform(0.9, 1.14),
            size * r.uniform(0.93, 1.16),
            size * r.uniform(0.87, 1.15),
        )
        return o


class Ficus:
    def __init__(self, site, u, v, style, name, seed):
        self.s = site
        self.style = style
        self.r = Random(seed)
        self.seed = seed
        self.pos = site.ground(u, v)
        self.o = put(site.close, name, None, self.pos)
        assert self.pos.z > -20 and not site.blocked(self.pos), (name, u, v, self.pos)
        self.o.empty_display_type = "PLAIN_AXES"
        self.o.empty_display_size = 0.12
        self.g = _Mesh()
        self.crowns = 0
        self.v = site.vec
        self.scale = [0.84, 1.0, 1.69][style]
        site.roots.append((u, v))
        site.far_pts.append((u, v))
        self.o["相对带心_前右"] = [u, v]
        self.o["根部高程"] = self.pos.z
        self.o["依据"] = "BV18EcFzPEE3 12:10.5–12:11.3，平面位置为影像估计，枝形为造型。"

    def soil(self, p):
        return self.s.floor(self.pos + V((p[0], p[1], 0.0)))[0] - self.pos.z

    def wood(self, path, radii, sides=14, mat=BARK, ridges=False):
        _tube(self.g, self.r, path, radii, sides, mat, trunk=ridges)

    def root(self, start, size, num=10):
        r = self.r.uniform
        for i in range(num):
            a = i * tau / num + r(-0.141, 0.141)
            twist = r(-0.52, 0.51)
            # Deep central root and branching buttresses drape over the bank. Tips enter the soil.
            h = r(0.78, 2.45) * size**0.42
            d = _dir(a)
            reach = size * r(0.68, 1.38)
            end = start + d * reach
            while reach > 0.29 and self.s.blocked(self.pos + V(end)):
                reach *= 0.83
                end = start + d * reach
            z0 = self.soil(start)
            stem = []
            radii = []
            for t, rr, z, diam in (
                (1.0, 0.16, 1.0, 0.034),
                (0.89, 0.239, 0.81, 0.046),
                (0.71, 0.255, 0.61, 0.052),
                (0.52, 0.261, 0.414, 0.056),
                (0.38, 0.282, 0.257, 0.074),
                (0.29, 0.308, 0.132, 0.097),
                (0.17, 0.346, 0.072, 0.115),
                (0.11, 0.416, 0.032, 0.102),
                (0.052, 0.53, 0.013, 0.072),
                (0.025, 0.71, 0.004, 0.054),
                (0.0, 1.0, -0.025, 0.018),
            ):
                x = rr * size if t >= 0.11 else min(reach, rr * reach)
                p = start + _dir(a + twist * t + 0.062 * sin(6 * t + i)) * x
                base = self.soil(p)
                if t >= 0.17:
                    p[2] = z0 + z * h + max(0.0, base - z0) * (1.0 - t)
                else:
                    p[2] = base + z * h
                if self.style != 2 and t >= 0.17:
                    p += self.lean(z * h)
                stem.append(p)
                radii.append(size * diam * r(0.94, 1.05))
            self.wood(stem, radii, 12)
            q = stem[-4].copy()
            q2 = q + _dir(a + r(-1.24, 1.24)) * r(0.23, 0.57) * size
            if not self.s.blocked(self.pos + V(q2)):
                q2[2] = self.soil(q2) - 0.018
                m = 0.54 * q + 0.46 * q2
                m[2] = self.soil(m) + 0.029
                self.wood([q, m, q2], [0.047 * size, 0.028 * size, 0.007], 7)

    def lean(self, h):
        u, v = [(0.082, -0.343), (-0.058, 0.092), (0.025, -0.032)][self.style]
        return self.v(u * h + 0.044 * sin(2.17 * h), v * h + 0.038 * sin(2.73 * h))

    def axis(self, h):
        return self.lean(h) + Z * h

    def scar(self, h, a, rad):
        u = self.v(cos(a), sin(a), 0.37)
        p = self.axis(h)
        path = [p + u * (x * self.scale) for x in (0.16, 0.23, 0.322, 0.347, 0.36, 0.352)]
        self.wood(path, [rad * x for x in (1.7, 1.4, 1.18, 1.07, 0.82, 0.71)], 19)
        self.wood(
            [path[-2], path[-1], path[-1] - 0.006 * u], [0.815 * rad, 0.69 * rad, 0.0004], 19, SCAR
        )

    def spray(self, p, d, size=1.0):
        self.crowns += 1
        self.s.crown(self.o, p, d, size, self.seed + self.crowns, self.r)

    def limb(self, coords, radius, count, seed, density=1.0):
        # Soft carrying branches through measured silhouette offsets. End segments feed linked
        # crown modules. Low side branches grow uphill or into the grove.
        r = self.r.uniform
        path = []
        cp = np.asarray(coords)
        for i in range(len(cp) - 1):
            a, b = cp[i], cp[i + 1]
            ta = (b - cp[max(i - 1, 0)]) * 0.5
            tb = (cp[min(i + 2, len(cp) - 1)] - a) * 0.5
            for j in range(4):
                t = j / 4.0
                q = (
                    (2 * t**3 - 3 * t * t + 1) * a
                    + (t**3 - 2 * t * t + t) * ta
                    + (-2 * t**3 + 3 * t * t) * b
                    + (t**3 - t * t) * tb
                )
                path.append(
                    q + sin(pi * t) * self.v(r(-0.027, 0.027), r(-0.028, 0.028), r(-0.025, 0.025))
                )
        path.append(cp[-1])
        sizes = [
            0.029 + (radius - 0.029) * (1.0 - t) ** 0.82 * (1.0 + 0.048 * sin(16 * t + seed))
            for t in np.linspace(0, 1, len(path))
        ]
        self.wood(path, sizes, 19 if radius > 0.19 else 13)
        direction = _unit(path[-1] - path[-3])
        self.spray(path[-1], direction + 0.16 * Z, density * r(0.91, 1.22))
        if count <= 0:
            return
        for j in range(count):
            t = 0.41 + 0.55 * (j + r(0.08, 0.84)) / count
            p = _at(path, t)
            if p[2] < 2.75:
                continue
            d = _unit(_at(path, t + 0.061) - _at(path, t - 0.058))
            side = _unit(np.cross(d, Z)) * (-1.0) ** j
            vec = _unit(side * r(0.57, 1.34) + d * r(0.35, 0.86) + Z * r(0.083, 0.56))
            q = p + vec * r(0.81, 1.74) * density
            m = 0.45 * p + 0.55 * q + Z * r(0.047, 0.231) + side * 0.088
            self.wood([p, m, q], [min(0.078, radius * 0.46), 0.042, 0.021], 9)
            self.spray(q, vec + Z * r(-0.23, 0.28), density * r(0.78, 1.09))
        if self.style == 0:
            return
        t = r(0.52, 0.89)
        p = _at(path, t)
        if p[2] < 3.61:
            return
        length = min(p[2] - 3.29, r(0.39, 1.33))
        for i in range(self.r.randint(4, 11)):
            p = _at(path, t + r(-0.026, 0.035))
            side = _dir(i * GOLD)
            sag = r(0.37, 1.13) * length
            fibre = [
                p + side * (0.026 * sin(5 * x + i) + 0.012 * sin(12 * x)) - Z * (x * sag)
                for x in np.linspace(0, 1, 9)
            ]
            self.wood(fibre, np.linspace(r(0.0046, 0.011), 0.00068, 9), 5, TWIG)

    def pillar(self, u, v, radius, join):
        # Woody prop roots have their own soil contacts, fused into a horizontal bough.
        r = self.r.uniform
        p = self.v(u, v)
        p[2] = self.soil(p)
        assert not self.s.blocked(self.pos + V(p)), (self.o.name, u, v)
        path = [p - 0.132 * Z, p, p + 0.15 * Z]
        for t in (0.17, 0.33, 0.55, 0.73, 0.9, 1.0):
            path.append(
                p * (1.0 - t)
                + join * t
                + self.v(0.116 * sin(pi * t), -0.104 * sin(t * pi * 2), 0.0)
            )
        self.wood(
            path, [radius * x for x in (1.41, 1.26, 1.13, 1.02, 0.94, 0.91, 0.83, 0.78, 0.67)], 19
        )
        for i in range(6):
            a = GOLD * i
            d = _dir(a)
            q = p + d * r(0.19, 0.41)
            q[2] = self.soil(q) - 0.029
            if self.s.blocked(self.pos + V(q)):
                continue
            pieces = [q] + [
                _at(path, t) + _dir(a + 0.68 * sin(pi * t)) * radius * (1.0 - 0.28 * t)
                for t in (0.23, 0.28, 0.47, 0.61, 0.82, 1.0)
            ]
            self.wood(pieces, [radius * x for x in (0.093, 0.48, 0.33, 0.26, 0.21, 0.17, 0.072)], 9)

    def grow(self):
        r = self.r.uniform
        style = self.style
        v = self.v
        axis = self.axis
        h = np.array(
            [
                -0.33,
                -0.19,
                -0.08,
                0.0,
                0.085,
                0.173,
                0.29,
                0.47,
                0.72,
                0.93,
                1.14,
                1.35,
                1.64,
                1.93,
                2.19,
                2.48,
                2.72,
                2.97,
                3.28,
                3.53,
                3.83,
                4.12,
                4.43,
                4.73,
                5.14,
                5.61,
                6.12,
            ]
        )
        radii = (
            np.interp(
                h,
                [-0.33, -0.04, 0.14, 0.55, 1.5, 2.13, 2.49, 3.26, 4.48, 5.3, 6.12],
                [0.397, 0.38, 0.345, 0.281, 0.24, 0.239, 0.257, 0.194, 0.158, 0.124, 0.088],
            )
            * self.scale
        )
        self.wood([axis(a) for a in h], radii, 52, ridges=True)
        self.root(np.zeros(3), self.scale, (9, 13, 18)[style])
        self.scar(1.82, -2.33, 0.086 * self.scale)
        self.scar(2.32, 2.17, 0.073 * self.scale)
        if style == 0:
            self.limb(
                [axis(2.61), v(-0.18, -1.56, 3.27), v(-0.69, -2.05, 4.37), v(-1.65, -2.88, 5.68)],
                0.162,
                3,
                1,
            )
            self.limb(
                [axis(3.17), v(0.49, -1.75, 3.94), v(0.69, -3.16, 4.76), v(1.34, -4.74, 5.23)],
                0.156,
                3,
                2,
            )
        if style == 1:
            self.limb(
                [
                    axis(1.23),
                    v(0.1, 0.76, 1.68),
                    v(0.47, 1.87, 2.08),
                    v(0.83, 3.15, 2.95),
                    v(0.32, 4.79, 3.94),
                ],
                0.172,
                3,
                1,
            )
            self.limb(
                [
                    axis(1.36),
                    v(0.12, -0.28, 2.43),
                    v(0.59, -0.37, 3.86),
                    v(1.51, -0.62, 5.52),
                    v(1.55, -1.24, 7.33),
                ],
                0.224,
                4,
                2,
            )
            self.limb(
                [
                    axis(2.72),
                    v(0.52, -0.93, 3.44),
                    v(0.83, -2.25, 4.18),
                    v(0.12, -3.88, 4.74),
                    v(-0.78, -5.36, 5.36),
                ],
                0.187,
                4,
                3,
            )
            self.limb(
                [axis(3.36), v(-1.11, -0.51, 4.25), v(-2.31, -1.12, 4.56), v(-3.63, -2.75, 5.03)],
                0.152,
                3,
                4,
            )
            for i in range(10):
                a = i * GOLD
                path = [
                    axis(t)
                    + _dir(a + 0.64 * sin(1.25 * t) + 0.32 * t) * (0.243 + 0.017 * sin(t * 4.0))
                    for t in np.linspace(0.08, r(2.6, 4.4), 19)
                ]
                self.wood(path, np.linspace(r(0.041, 0.074), 0.019, len(path)), 9)
        if style == 2:
            self.limb(
                [
                    axis(1.23),
                    v(0.87, 1.01, 1.84),
                    v(1.73, 2.56, 2.67),
                    v(2.59, 4.42, 3.89),
                    v(3.88, 6.92, 5.15),
                    v(4.04, 9.34, 6.88),
                ],
                0.429,
                7,
                7,
                1.22,
            )
            self.limb(
                [
                    axis(1.68),
                    v(-1.76, -0.63, 2.11),
                    v(-3.21, -1.45, 2.58),
                    v(-5.42, -2.22, 3.46),
                    v(-7.17, -2.56, 4.67),
                ],
                0.363,
                5,
                8,
                1.17,
            )
            self.limb(
                [
                    axis(2.37),
                    v(-0.74, 1.41, 3.21),
                    v(-1.81, 3.62, 4.26),
                    v(-2.12, 6.21, 5.31),
                    v(-1.61, 7.5, 6.21),
                ],
                0.315,
                6,
                9,
                1.25,
            )
            self.limb(
                [axis(2.11), v(1.8, -1.29, 2.71), v(3.63, -2.68, 3.94), v(5.63, -4.12, 4.36)],
                0.337,
                5,
                10,
                1.18,
            )
            self.pillar(1.61, 3.12, 0.21, v(1.93, 3.06, 3.02))
            self.pillar(2.04, 1.46, 0.182, v(1.29, 1.74, 2.23))
            self.pillar(-2.79, -1.1, 0.147, v(-2.69, -1.21, 2.41))
            self.pillar(-4.66, -2.35, 0.122, v(-4.61, -1.9, 3.13))
            self.pillar(3.04, -2.06, 0.196, v(3.22, -2.35, 3.66))
        n = (8, 10, 15)[style]
        for i in range(n):
            t = i / (n - 1)
            a = 0.54 + i * GOLD + r(-0.19, 0.19)
            p = axis(3.46 + 2.66 * t)
            length = (3.11, 4.05, 6.12)[style] * r(0.84, 1.23) * (1.0 - 0.67 * t * t)
            vec = v(cos(a), sin(a))
            side = v(-sin(a), cos(a))
            q = p + length * vec + Z * r(1.7, 3.31)
            m = p + (q - p) * 0.43 + side * r(-0.56, 0.56) + Z * r(0.09, 0.53)
            self.limb(
                [p, m, q],
                min(0.154, 0.16 - 0.071 * t) * self.scale,
                (3, 4, 5)[style],
                i + 11,
                (1.04, 1.12, 1.28)[style],
            )
        pal = list(self.s.palette)
        pal[BARK] = self.s.pale if not style else self.s.dark
        mesh = self.g.finish(PREFIX + "榕木与板根 " + str(style + 1), pal)
        put(self.s.close, "树干与气生根 " + str(style + 1), mesh, (0, 0, 0), self.o)
        self.s.report["trunks"].append(
            {
                "u_v": list(self.o["相对带心_前右"]),
                "z": round(self.pos.z, 4),
                "crowns": self.crowns,
                "triangles": len(mesh.polygons),
            }
        )


def distance_grove(s):
    """Infill separate rooted clumps beyond the bank, around the fork and past the bend."""
    rng = s.rng
    r = rng.uniform
    trees = [D.meshes.get("G66 · 细叶榕 " + str(i)) for i in range(3)]
    shrubs = [D.meshes.get("R66 · 林下样株 r" + str(i)) for i in range(3)]
    small = [D.meshes.get("R66 · 林下样株 s" + str(i)) for i in range(3)]
    count = low = 0
    for u, v in [
        (-6.7, 10.0),
        (-3.2, 9.0),
        (0.4, 10.2),
        (3.7, 9.1),
        (7.8, 7.1),
        (8.6, 12.1),
        (13.6, 9.0),
        (19.9, 13.4),
        (24.96, -19.09),
        (39.7, -16.9),
        (44.0, -0.8),
        (45.0, 8.0),
        (39.0, 15.0),
        (51.0, 1.0),
        (51.0, 12.3),
        (60.0, 4.0),
        (62.0, -1.0),
        (63.0, 12.0),
        (65.0, 22.0),
        (67.0, 7.5),
        (28.0, 14.3),
        (35.0, 21.4),
        (19.0, 23.0),
        (4.0, 23.0),
        (29.0, 32.0),
        (47.0, 25.0),
        (48.0, 34.0),
        (57.0, 28.0),
        (8.0, -40.0),
        (18.0, -27.0),
        (21.0, -36.0),
        (29.0, -33.0),
        (39.0, -29.0),
        (45.0, -26.0),
        (43.0, -37.0),
        (54.0, -31.0),
        (55.0, -23.0),
        (47.0, -19.0),
        (39.0, -20.5),
    ]:
        if any(hypot(u - a, v - b) < 3.2 for a, b in s.far_pts):
            continue
        p = s.ground(u, v)
        if p.z < 0 or any(
            s.blocked(p + V(s.vec(x, y)))
            for x, y in ((0, 0), (0.65, 0), (-0.65, 0), (0, 0.65), (0, -0.65))
        ):
            continue
        s.far_pts.append((u, v))
        mesh = rng.choice(trees if count % 3 == 1 or not all(small) else small)
        if not mesh:
            continue
        p.z -= 0.109
        o = put(s.far, "林中乔木 %02d" % count, mesh, p)
        o.rotation_euler.z = r(0, tau)
        t = r(0.86, 1.3) if u < 14 and v > 0 else r(1.26, 1.92)
        o.scale = (1.17 * t, 1.11 * t, t)
        count += 1
        if not all(shrubs):
            continue
        for j in range(rng.randint(2, 7)):
            x = u + r(-3.5, 3.5)
            y = v + r(-2.8, 2.8)
            if 14 < x < 38 and 2 < y < 12:
                continue
            p = s.ground(x, y)
            if p.z < 0 or s.blocked(p) or y < 5 and x < 16:
                continue
            m = r(0.66, 1.31) if x < 13 else r(1.09, 2.06)
            if any(
                s.blocked(p + V(s.vec(1.11 * m * cos(a), 1.11 * m * sin(a))))
                for a in (i * tau / 9.0 for i in range(9))
            ):
                continue
            p.z -= 0.055
            o = put(s.far, "林下灌木 %03d" % low, rng.choice(shrubs), p)
            o.rotation_euler.z = r(0, tau)
            o.scale = (m, m, m * 0.86)
            low += 1
    s.report.update(linked_trees=count, linked_shrubs=low)


def apply(w):
    if w.key != "lane":
        return
    if "forest67" in w.report:
        return w.report["forest67"]
    assert not w.extra.children.get(TITLE), "forest67 already present"
    start = time.monotonic()
    before = set(D.meshes)
    site = Site(w)
    site.reset()
    for i, (u, v, n) in enumerate(
        [
            (-3.45, 5.64, "右坡 · 白灰斜干"),
            (2.90, 5.87, "右坡 · 双干抱根"),
            (24.82, -14.55, "支路后 · 大榕与支柱根"),
        ]
    ):
        Ficus(site, u, v, i, n, 719 + i).grow()
    distance_grove(site)
    cover(site)
    bpy.context.view_layer.update()
    out = w.report["forest67"] = site.report
    meshes = set(D.meshes) - before
    out.update(
        new_meshes=len(meshes),
        new_tris=sum(len(m.polygons) for m in meshes),
        objects=len(site.col.all_objects),
        seconds=round(time.monotonic() - start, 3),
    )
    return out


def cover(s):
    """Embedded litter, creeping runners and blades. All anchor heights use actual triangle hits."""
    rng = Random(672516)
    r = rng.uniform
    gen = np.random.default_rng(672520)
    g = _Mesh()
    leaves = []
    roots = blade_count = litter = 0
    center = s.xy(0.0, 5.62)
    center.z = 12.0
    p0 = np.array(center)
    # Place stems in irregular cohorts. A change in soil tone is accompanied by actual plant mass.
    for j in range(1360):
        x = r(-10.5, 13.42)
        y = 4.58 - 0.175 * max(0.0, x) + r(0, 3.94)
        shade = min(hypot(x - u, y - v) for u, v in s.roots[:2])
        dry = shade < 1.49 or rng.random() < 0.25 + 0.21 * cos(y * 3.19 + x * 0.87)
        for l in range(rng.randint(4, 10)):
            u = x + r(-0.51, 0.51)
            v = y + r(-0.55, 0.55)
            if (
                v < 4.64 - 0.175 * max(0.0, u)
                or min(hypot(u - a, v - b) for a, b in s.roots[:2]) < 0.35
            ):
                continue
            p = s.xy(u, v)
            z, n = s.bank(p)
            if n.z < 0.66 or z < s.earth(p)[0] + 0.016 or s.blocked(p):
                continue
            p.z = z
            q = np.array(p) - p0
            normal = np.array(n)
            a = r(0, tau)
            tangent = _unit(np.cross(_dir(a), normal))
            cross = np.cross(normal, tangent)
            if dry or rng.random() < 0.27:
                # The middle of each fallen blade meets the slope. Rolled tips and shoulders stand clear.
                length = r(0.044, 0.128)
                width = length * r(0.14, 0.267)
                curl = r(0.004, 0.016)
                t = tangent * length
                leaves.append(
                    (
                        q - t * 0.5 + normal * curl * 0.25,
                        t - normal * curl,
                        cross * width,
                        -curl,
                        rng.choice((0, 1, 4, 7, 7, 7, 8, 8, 9)),
                    )
                )
                litter += 1
                if l == 0 and shade < 2.6:
                    limb = tangent * r(0.084, 0.231)
                    _tube(
                        g,
                        rng,
                        [
                            q - 0.46 * limb - 0.001 * normal,
                            q + 0.008 * normal,
                            q + 0.54 * limb + 0.004 * normal,
                        ],
                        [0.0047, 0.0038, 0.0017],
                        4,
                        TWIG,
                    )
                if rng.random() < 0.79:
                    continue
            if rng.random() < 0.51:
                # A low broadleaf runner rooted in the turf.
                bot = q - normal * 0.004
                h = r(0.027, 0.092)
                top = q + h * normal + tangent * h * 0.48
                _tube(g, rng, [bot, top], [0.00144, 0.00076], 3, TWIG)
                roots += 1
                for i in range(rng.randint(4, 7)):
                    a = i * GOLD
                    d = cos(a) * tangent + sin(a) * cross
                    length = r(0.018, 0.059)
                    start = bot + (top - bot) * (0.39 + 0.11 * i)
                    leaves.append(
                        (
                            start,
                            (d + normal * r(0.07, 0.64)) * length,
                            np.cross(normal, d) * length * r(0.23, 0.41),
                            length * r(0.06, 0.29),
                            rng.choice((1, 2, 2, 3, 3, 4, 4, 5, 6)),
                        )
                    )
            else:
                # Narrow blades curve away from a shared basal node and end at a point.
                vv = []
                ff = []
                uv = []
                mi = []
                for i in range(rng.randint(5, 10)):
                    a = i * GOLD
                    d = cos(a) * tangent + sin(a) * cross
                    side = np.cross(normal, d)
                    h = r(0.034, 0.119)
                    span = r(0.31, 0.93) * h
                    w = r(0.0019, 0.0052)
                    b = len(vv)
                    for t, width in ((0.0, 0.64), (0.43, 1.0), (0.77, 0.62)):
                        m = q + normal * (h * (t - 0.61 * t**3) - 0.006) + d * span * t**1.57
                        for sign in (-1, 1):
                            vv.append(m + side * w * width * sign)
                            uv.append((0.370 - 0.092 * t, 0.427 - 0.013 * t + sign * 0.0045))
                    vv.append(q + normal * (h * 0.39 - 0.006) + d * span)
                    uv.append((0.278, 0.414))
                    ff.extend(
                        [
                            (b + i, b + j, b + k)
                            for i, j, k in ((0, 1, 3), (0, 3, 2), (2, 3, 5), (2, 5, 4), (4, 5, 6))
                        ]
                    )
                    mi.extend([GREEN + rng.choice((1, 2, 2, 3, 3, 4, 4, 4, 5, 6, 7))] * 5)
                    blade_count += 1
                g.add(vv, ff, uv, mi)
    if leaves:
        _blades(g, gen, *map(np.array, zip(*leaves)))
        put(s.low, "贴坡草叶、匍匐茎与枯枝", g.finish(PREFIX + "林下地表", s.palette), center)
    s.report.update(litter=litter, blades=blade_count, runners=roots)

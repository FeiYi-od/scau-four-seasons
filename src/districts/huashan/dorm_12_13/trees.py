# SPDX-License-Identifier: GPL-3.0-only
"""替换中庭四株主要乔木，按种子生成弯枝和叶簇。"""

import json
import math
import random
from collections import Counter
from math import cos, pi, sin, tau

import bmesh
import bpy
from mathutils import Vector as V

scene = bpy.context.scene
coll = bpy.data.collections.new("V12 · 华山庭院实拍乔木")
scene.collection.children.link(coll)
# The former 31 mesh also contains a distant plaza tree. Keep its disconnected half.
remove = []
for ob in list(scene.objects):
    name = ob.get("scope", "").split("/")[-1]
    if name in ("实拍乔木01", "实拍乔木02", "乔木74"):
        remove.append(ob)
    if name == "乔木31":
        if ob.get("part", "").startswith("细枝"):
            if ob.location.x < 65:
                remove.append(ob)
        else:
            bm = bmesh.new()
            bm.from_mesh(ob.data)
            bmesh.ops.delete(bm, geom=[v for v in bm.verts if v.co.x < 65], context="VERTS")
            bm.to_mesh(ob.data)
            bm.free()
bpy.data.batch_remove(ids=remove)
Z = V((0, 0, 1))


def dir2(a):
    return V((cos(a), sin(a), 0))


def rot(v):
    return V((-v.y, v.x, 0))


def lerp(p, t):
    x = max(0, min(0.999999, t)) * (len(p) - 1)
    i = int(x)
    return p[i].lerp(p[i + 1], x - i)


def rnd(a, b):
    return rng.uniform(a, b)


def tone(n, rgb, trans=0.0):
    m = bpy.data.materials.new("HS|" + n)
    m.use_nodes = True
    col = tuple(((v / 255 + 0.055) / 1.055) ** 2.4 for v in rgb) + (1,)
    m.diffuse_color = col
    nt = m.node_tree
    bs = next(n for n in nt.nodes if n.type == "BSDF_PRINCIPLED")
    bs.inputs["Base Color"].default_value = col
    bs.inputs["Roughness"].default_value = 0.762
    if trans:
        node = nt.nodes.new("ShaderNodeBsdfTranslucent")
        node.inputs[0].default_value = col
        mix = nt.nodes.new("ShaderNodeMixShader")
        mix.inputs[0].default_value = trans
        nt.links.new(bs.outputs[0], mix.inputs[1])
        nt.links.new(node.outputs[0], mix.inputs[2])
        nt.links.new(mix.outputs[0], next(n for n in nt.nodes if n.type == "OUTPUT_MATERIAL").inputs[0])
    return m


mats = [bpy.data.materials["HS|" + k] for k in ("bark", "bark_white")] + [
    tone("young_bark", (119, 100, 75)),
    tone("root_bark", (74, 55, 38)),
]
mats += [
    tone("leaf_12_" + str(i), c, 0.32 + 0.026 * i)
    for i, c in enumerate(
        ((56, 74, 43), (78, 95, 52), (98, 119, 62), (123, 142, 77), (151, 163, 93), (159, 137, 67))
    )
]


class Geometry:
    def __init__(self):
        self.v = []
        self.f = []
        self.m = []

    def face(self, ids, mi):
        self.f.append(ids)
        self.m.append(mi)

    def wood(self, points, r, tail, mi, n=7, rug=0.06, caps=False):
        # rotation-minimizing cross sections. Fluted collars, knots and continuous taper.
        for j, p in enumerate(points):
            t = j / (len(points) - 1)
            f = (points[min(j + 1, len(points) - 1)] - points[max(j - 1, 0)]).normalized()
            if j == 0:
                axis = f.orthogonal().normalized()
            up = f.cross(axis).normalized()
            axis = up.cross(f).normalized()
            R = (r * (1 - t) ** 0.86 + tail * t) * (1 + 0.021 * sin(15 * t) + 0.15 * max(0, 1 - 7 * t) ** 2)
            start = len(self.v)
            for i in range(n):
                a = tau * i / n
                d = R * (
                    1
                    + rug
                    * (sin(5 * a + 0.23 * j) + 0.56 * sin(9 * a - 0.27 * j) + 0.48 * sin(3 * a + 0.42 * j))
                )
                self.v.append(p + (cos(a) * axis + sin(a) * up) * d)
            if j:
                for i in range(n):
                    a = start + i
                    b = start + (i + 1) % n
                    self.face((a - n, b - n, b, a), mi)
        if caps:
            self.face(tuple(range(start, start + n)), mi)

    def leaf(self, p, a, w, l, bend, tone):
        # folded lanceolate leaves. Bases on live twigs, midrib swept past the axis.
        h = dir2(a)
        d = l * (h + Z * bend)
        side = (rot(h) + Z * rnd(-0.72, 0.72)) * w
        n = len(self.v)
        q = p + d * 0.44 + Z * l * 0.113
        self.v.extend(
            [
                p,
                q - side,
                q + Z * w * 0.28,
                q + side,
                p + d * 0.77 + Z * l * 0.09 - side * 0.68,
                p + d * 0.77 + Z * l * 0.09 + side * 0.68,
                p + d + rot(h) * rnd(-0.12, 0.12) * l,
            ]
        )
        for tri in ((0, 1, 2), (0, 2, 3), (1, 4, 2), (2, 4, 6), (2, 6, 5), (2, 5, 3)):
            self.face(tuple(n + i for i in tri), tone)

    def mesh(self, name):
        m = bpy.data.meshes.new(name)
        m.from_pydata(self.v, [], self.f)
        for mat in mats:
            m.materials.append(mat)
        m.polygons.foreach_set("material_index", self.m)
        m.polygons.foreach_set("use_smooth", [True] * len(self.m))
        m.update()
        assert not m.validate(), name
        return m


rng = random.Random(388)
templates = []


def twig(i):
    g = Geometry()
    count = 0
    lift = rnd(-0.07, 0.23)
    seq = [
        V((1.06 * t, 0.064 * sin(i + t * 5), lift * t - 0.116 * sin(pi * t) + 0.076 * t**5))
        for t in [k / 8 for k in range(9)]
    ]
    seq = [p - seq[0] for p in seq]
    g.wood(seq, 0.008, 0.0018, 2, 5)
    for j in range(10):
        t = 0.06 + 0.088 * j
        f = 1 if j % 2 else -1
        p = lerp(seq, t)
        d = V((rnd(0.21, 0.44), f * rnd(0.17, 0.48), rnd(-0.09, 0.22))) * (1 - 0.32 * t)
        q = [p + d * u + Z * (0.04 * sin(pi * u)) for u in (0, 0.28, 0.64, 1)]
        g.wood(q, 0.0039, 0.001, 2, 4)
        for k in range(5):
            v = lerp(q, 0.23 + 0.186 * k)
            a = f * rnd(0.12, 1.23) + (-1) ** k * 0.65
            b = v + dir2(a) * rnd(0.10, 0.226) + Z * rnd(-0.11, 0.153)
            g.wood([v, b], 0.00165, 0.00063, 2, 3)
            base = rng.choices([4, 5, 6, 7, 8], [10, 22, 38, 22, 8])[0]
            for r in range(8):
                xyz = v.lerp(b, 0.09 + 0.13 * r)
                u = a + (-1) ** r * rnd(0.42, 1.31)
                L = rnd(0.063, 0.114)
                m = base if rng.random() < 0.65 else rng.choice([4, 5, 6, 7, 8])
                g.leaf(xyz, u, L * rnd(0.15, 0.241), L, rnd(-0.95, 0.58), 9 if rng.random() < 0.015 else m)
                count += 1
    templates.append((g.mesh("榕叶簇 %02d" % i), count))


for i in range(18):
    twig(i)
stats = {}


def put(name, mesh, group):
    o = bpy.data.objects.new(name, mesh)
    group.objects.link(o)
    o["scope"] = "场地/绿化/" + group.name
    return o


def curved(p, yaw, reach, lift, bow, tip, bend, N):
    # Smooth low-frequency plan bend and a lifted or hanging tip with fine lateral wandering.
    h = dir2(yaw)
    s = rot(h)
    phase = rnd(0, 6.28)
    w = rnd(-0.057, 0.057)
    out = []
    for j in range(N + 1):
        t = j / N
        sweep = sin(pi * t)
        u = t * reach
        y = reach * (bend * sweep + w * sin(t * 7) * sweep + 0.016 * sin(t * 13 + phase) * sweep)
        v = lift * t + bow * sweep + tip * t**4 + reach * 0.019 * sin(11 * t + phase) * sweep
        out.append(p + h * u + s * y + Z * v)
    return out


def tree(label, x, y, H, R, girth, lean, branchlist, seed):
    global rng
    rng = random.Random(78531 + seed)
    g = Geometry()
    group = bpy.data.collections.new(label)
    coll.children.link(group)
    st = stats[label] = Counter()

    def trunk(z):
        t = z / H
        return V(
            (
                x + lean[0] * t + 0.15 * sin(6 * t) + 0.056 * sin(t * 18),
                y + lean[1] * t + 0.13 * sin(8 * t) + 0.04 * sin(21 * t),
                -3.637 + z,
            )
        )

    def radius(t):
        return girth * (1 - 0.64 * t**1.4) * (1 - 0.82 * t**6)

    def spray(pos, yaw, pitch, size, roll):
        mesh, count = rng.choice(templates)
        size *= attenuation
        o = put("叶梢 · " + label, mesh, group)
        o.location = pos
        o.rotation_euler = (roll, -pitch, yaw)
        o.scale = (size, size * rnd(0.78, 1.15), size * rnd(0.9, 1.24))
        o["part"] = "叶梢"
        st["sprays"] += 1
        st["leaves"] += count

    trunk(0)
    g.wood([trunk(i) for i in (-0.06, 0.05, 0.16, 0.33, 0.67, 0.99, 1.22)], girth * 1.29, girth, 1, 28, 0.11)
    for i in range(12):
        ang = i * 2.4
        d = dir2(ang)
        ht = rnd(0.38, 1.29)
        L = rnd(0.46, 0.85)
        g.wood(
            [trunk(ht * (1 - t) ** 2) + d * L * t**1.8 - Z * 0.028 * t for t in [j / 10 for j in range(11)]],
            0.095,
            0.01,
            1,
            9,
            0.12,
        )
    pts = [trunk(1.21 + (H - 1.21) * (1 - (1 - i / 70) ** 1.35)) for i in range(71)]
    g.wood(pts, girth, 0.044, 0 if seed in (1, 4) else 2, 25, 0.096, True)
    for j in range(12 if seed == 1 else 4):
        z = rnd(2, H * 0.66)
        a = rnd(0, tau)
        p = trunk(z) + dir2(a) * (girth * (1 - z / H) ** 0.86 * 0.9)
        g.wood(
            [p, p + dir2(a) * 0.074 + Z * 0.024, p + dir2(a) * 0.096 + Z * 0.05],
            rnd(0.028, 0.073),
            0.026,
            0,
            9,
            0.12,
            True,
        )
    if seed == 1:
        for j in range(6):
            a = rnd(0, tau)
            ht = rnd(7.2, 13.8)
            g.wood(
                [
                    trunk(ht * t) + dir2(a + 0.39 * sin(6 * t)) * girth * (1.2 - t * 0.73)
                    for t in [k / 32 for k in range(33)]
                ],
                0.105,
                0.018,
                0,
                9,
                0.12,
            )
    # Smaller fingers fork out along the mature limbs; growth is concentrated on outer thirds.
    for j, (level, yaw, frac, lift, bow, up, bend) in enumerate(branchlist):
        attenuation = (
            (0.63 if 6.2 < level < 12.5 else 0.78 if level < 6.2 else 0.96)
            if seed == 1
            else 0.78
            if seed in (2, 3)
            else 0.84
        )
        p = trunk(level)
        r = radius(level / H) * rnd(0.35, 0.61) * (0.71 + 0.29 * frac)
        arm = curved(p, yaw, R * frac, lift, bow, up, bend, 19)
        g.wood(arm, r, 0.009, 0, 12 if r > 0.05 else 8, 0.086, True)
        st["limbs"] += 1
        st["curve_mm"] += round(1000 * max((u - p.lerp(arm[-1], i / 19)).length for i, u in enumerate(arm)))
        count = max(4, round(10 * frac))
        for i in range(count):
            t = 0.18 + 0.8 * (i + rnd(0, 0.62)) / count
            side = (-1) ** i
            at = lerp(arm, t)
            axis = lerp(arm, t + 0.017) - lerp(arm, t - 0.017)
            a = math.atan2(axis.y, axis.x) + side * rnd(0.42, 1.23)
            L = R * rnd(0.184, 0.394) * (0.72 + 0.28 * frac) * (1 - 0.35 * t)
            br = curved(at, a, L, rnd(-0.52, 0.41), rnd(-0.18, 0.21), rnd(0.11, 0.52), rnd(-0.19, 0.19), 10)
            g.wood(br, r * (1 - t * 0.75) * 0.45, 0.0038, 0, 7, 0.067)
            st["forks"] += 1
            for k in range(4 if L < 1.1 else 6):
                dt = 0.29 + k * (0.69 / (3 if L < 1.1 else 5))
                tip = lerp(br, dt)
                spray(
                    tip,
                    a + (-1) ** k * rnd(0.26, 1.07),
                    rnd(-0.25, 0.41) + 0.12 * dt,
                    rnd(0.69, 1.06) * min(1.0, R / 4.4),
                    rnd(-0.43, 0.44),
                )
            if i % 2 == 1 or t > 0.65:
                spray(at, yaw + side * rnd(0.06, 0.65), rnd(-0.06, 0.43), rnd(0.62, 0.95), rnd(-0.55, 0.45))
        for k in range(3):
            spray(arm[-1], yaw + (k - 1) * 0.71, rnd(0.05, 0.55), rnd(0.63, 0.98), rnd(-0.3, 0.3))
        if seed == 1 and 5 < level < 15 and j % 3 == 0:
            anchor = rnd(0.18, 0.63)
            for i in range(rng.randint(6, 15)):
                pt = lerp(arm, anchor + rnd(-0.04, 0.04))
                l = rnd(0.38, 2.39)
                a = rnd(0, tau)
                roots = [
                    pt + dir2(a) * (0.045 * sin(t * 7) + 0.09 * t) - Z * l * t
                    for t in [k / 13 for k in range(14)]
                ]
                g.wood(roots, rnd(0.004, 0.012), 0.0014, 3, 5, 0.03)
                st["hanging_roots"] += 1
    st["mean_bend_m"] = st.pop("curve_mm") / 1000 / st["limbs"]
    put("主干与枝条 · " + label, g.mesh(label + " · 连续木质部"), group)["part"] = "主干与枝条"
    print(label, dict(st), flush=True)


# Field silhouettes based on 387/388, 390, 381, 383 and the extra courtyard view.
def crown(seed, tiers):
    rand = random.Random(seed)
    out = []
    for i, (level, n, size) in enumerate(tiers):
        a = rand.random() * tau
        for k in range(n):
            out.append(
                (
                    level + rand.uniform(-0.32, 0.32),
                    a + tau * (k + rand.uniform(-0.24, 0.24)) / n,
                    size * rand.uniform(0.78, 1.08),
                    rand.uniform(-0.99, 1.02) * size,
                    rand.uniform(-0.44, 0.46),
                    rand.uniform(0.18, 0.91),
                    rand.uniform(-0.17, 0.17),
                )
            )
    return out


main = crown(
    13,
    [
        (2.37, 3, 0.31),
        (3.15, 4, 0.54),
        (4.22, 4, 0.67),
        (5.31, 5, 0.69),
        (6.48, 2, 0.69),
        (7.58, 2, 0.61),
        (11.6, 2, 0.85),
        (12.8, 5, 0.98),
        (13.4, 4, 0.99),
        (14.3, 5, 0.93),
        (15.53, 5, 0.98),
        (16.84, 4, 0.85),
        (17.72, 4, 0.74),
        (18.61, 5, 0.68),
        (19.58, 3, 0.49),
    ],
)
# Exposed, descending arms in the view from the opposite gallery.
main.extend(
    [
        (9.42, 3.98, 0.79, -2.24, 0.51, 0.23, 0.126),
        (10.35, 4.32, 0.86, -1.63, 0.46, 0.14, -0.075),
        (12.35, 4.08, 1.03, -1.52, -0.13, 0.97, 0.082),
        (14.82, 3.91, 0.94, -1.31, 0.27, 1.19, -0.08),
    ]
)
tree("A · 院心大树", 33.15, 7.82, 20.14, 5.48, 0.385, (0.31, 0.24), main, 1)
tree(
    "B · 阳台前高树",
    49.38,
    8.47,
    22.25,
    5.07,
    0.216,
    (1.62, -0.31),
    crown(
        34,
        [
            (16.7, 3, 0.8),
            (17.55, 4, 0.92),
            (18.41, 6, 1),
            (19.3, 6, 0.96),
            (20.02, 5, 0.94),
            (20.63, 4, 0.81),
            (21.45, 4, 0.65),
        ],
    ),
    2,
)
tree(
    "C · 后排细干树",
    37.52,
    9.15,
    18.88,
    3.98,
    0.161,
    (0.74, 0.42),
    crown(
        4,
        [
            (11.7, 3, 0.72),
            (12.68, 4, 0.78),
            (13.49, 5, 0.96),
            (15.01, 4, 0.92),
            (16.3, 5, 0.83),
            (17.65, 4, 0.58),
        ],
    ),
    3,
)
side = crown(
    72,
    [
        (2.47, 3, 0.62),
        (3.8, 3, 0.56),
        (5.16, 3, 0.64),
        (6.25, 4, 0.87),
        (7.87, 4, 0.89),
        (9.09, 4, 1),
        (10.43, 5, 0.84),
        (11.8, 4, 0.74),
        (13.11, 3, 0.47),
    ],
)
side = [(h, 0.16 + (a % tau) * 0.45, f, l, b, u, t) for h, a, f, l, b, u, t in side]
tree("D · 底廊花池树", 30.96, 1.71, 13.87, 3.22, 0.166, (-0.34, 0.85), side, 4)
bpy.context.view_layer.update()
for o in coll.all_objects:
    ys = [(o.matrix_world @ V(v)).y for v in o.bound_box]
    if o.get("part") == "叶梢" and (min(ys) < 0.40 or max(ys) > 15.55):
        # Scale about attachment, never detach the twig from its branch.
        yy = o.location.y
        fac = min((yy - 0.40) / max(0.001, yy - min(ys)), (15.55 - yy) / max(0.001, max(ys) - yy), 1.0)
        if fac < 0.12:
            raise ValueError((o.name, yy))
        o.scale *= fac
    if o.get("part") == "主干与枝条":
        print("branch limits", o.name, min(ys), max(ys))
        assert min(ys) > 0.33 and max(ys) < 15.66
scene["V12_trees"] = json.dumps(stats, ensure_ascii=False)

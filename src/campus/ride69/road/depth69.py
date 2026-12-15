# SPDX-License-Identifier: GPL-3.0-only
"""R69. Local grade, living understorey and broken limewash at teaching block 2.
Use apply(w) after distant67.apply(w), or apply_scene(scene) on a working R68 copy.
No cameras, handlers, files, image planes or render-time switches. Z in metres.
The grade is an estimated correction of the sector DSM. Horizontal road alignment
and building footprints are retained. Map © OpenStreetMap contributors, ODbL.
"""

from math import cos, sin, pi, hypot
from random import Random
import json
import bpy
import numpy as np
from mathutils import Vector as V
from mathutils.bvhtree import BVHTree

D = bpy.data
TITLE = "纵深69 · 教二西侧与北侧林地"
TAG = "纵深69 · "
C = V((-1187.983, 182.959, 11.81707))
F = V((-0.99981437, 0.01926729, 0.0))
R = V((0.01926729, 0.99981437, 0.0))
UP = V((0.0, 0.0, 1.0))


def pos(u, v):
    return C + F * u + R * v


def uv(p):
    q = p - C
    return q.dot(F), q.dot(R)


def ease(lo, hi, x):
    t = max(0.0, min(1.0, (x - lo) / (hi - lo)))
    return t * t * (3.0 - 2.0 * t)


def axis(u):
    return -2.6576 - 0.286 * (u - 14.89)


def influence(u, v):
    # Existing OSM 852603769 approach, then existing 693294861 / 693341415.
    # Hold the parking, large buttress roots and the measured near-ground patch fixed.
    if not (20.5 < u < 89.0 and -38.0 < v < 19.0):
        return 0.0
    s = (v - axis(u)) * 0.9614
    track = (1.0 - ease(4.72, 10.8, abs(s))) * (1.0 - ease(68.8, 78.5, u))
    t = 68.595 + (0.403 if v >= -18.0 else 0.363) * (v + 18.0)
    across = (
        (1.0 - ease(3.35, 9.66, abs(u - t)))
        * (1.0 - ease(-20.8, -37.0, v))
        * (1.0 - ease(-5.5, 18.7, v))
    )
    # Round north facade of 693341416. Keep the old plinth and building fixed.
    foot = ease(23.85, 29.45, hypot(u - 91.7, v + 38.1))
    retain = 1.0 - (1.0 - ease(37.0, 46.0, u)) * ease(-1.15, 2.48, v)
    old_tree = ease(3.2, 5.1, hypot(u - 24.82, v + 14.55))
    return max(track, across) * ease(20.5, 35.0, u) * foot * retain * old_tree


class Surface:
    def __init__(self, o, dg):
        self.a = BVHTree.FromObject(o, dg)
        self.T = o.matrix_world.copy()
        self.I = self.T.inverted_safe()
        self.dir = (self.I.to_3x3() @ (-UP)).normalized()

    def __call__(self, p):
        q = self.a.ray_cast(self.I @ V((p.x, p.y, 91)), self.dir, 290.0)[0]
        return None if q is None else (self.T @ q).z


def mesh_z(obj, base):
    # The source mesh is a sector append. Retain its topology, attributes and every XY.
    # Use one reference terrain for both pavement and earth so built-up edge offsets survive.
    T = obj.matrix_world.copy()
    up = T.inverted_safe().to_3x3() @ UP
    m = obj.data
    co = np.empty((len(m.vertices), 3), dtype="f")
    m.vertices.foreach_get("co", co.ravel())
    world = co @ np.asarray(T, dtype="f")[:3, :3].T + np.array(T.translation, dtype="f")
    rel = world - np.array(C, dtype="f")
    u = rel @ np.array(F, dtype="f")
    v = rel @ np.array(R, dtype="f")
    count = 0
    high = 0.0
    low = 0.0
    U = np.asarray(up, dtype="f")
    for i in np.flatnonzero((u > 20.5) & (u < 89.0) & (v > -38.0) & (v < 19.0)):
        a = float(u[i])
        b = float(v[i])
        fade = influence(a, b)
        if fade <= 0.000001:
            continue
        old = base(V(world[i]))
        if old is None:
            continue
        # Local rise toward the measured fork. Preserve road crown and stone curb offsets.
        target = C.z - 0.18 - 0.25 + 0.0245 * (a - 27.0) + 0.001 * (b + 11.0)
        dz = (target - old) * fade
        if abs(dz) < 0.00001:
            continue
        co[i] += U * dz
        count += 1
        high = max(high, dz)
        low = min(low, dz)
    if count:
        if m.users > 1:
            obj.data = m = m.copy()
        m.vertices.foreach_set("co", co.ravel())
        m.update()
    return (count, round(low, 4), round(high, 4))


def wash(scene):
    # Modify only the three R67 limewash materials' working copies. Keep the bark normal.
    cache = {}
    count = 0
    for ob in scene.objects:
        if ob.type != "MESH" or not ob.name.startswith("榕荫67 · 树干与气生根 "):
            continue
        for slot in ob.material_slots:
            old = slot.material
            if not old or not old.name.startswith("榕荫67 · ") or "白灰" not in old.name:
                continue
            if old not in cache:
                m = old.copy()
                m.name = TAG + old.name.split(" · ", 1)[-1]
                for n in m.node_tree.nodes:
                    if n.type == "MAP_RANGE":
                        a, b = n.inputs[1].default_value, n.inputs[2].default_value
                        if abs(a - 0.847) < 0.002 or abs(a - 0.977) < 0.002:
                            n.inputs[1].default_value = a - 0.058
                            n.inputs[2].default_value = b + 0.037
                        elif abs(a - 0.405) < 0.002 and abs(b - 0.581) < 0.002:
                            n.inputs[1].default_value = 0.409
                            n.inputs[2].default_value = 0.639
                            n.inputs[4].default_value = 0.85
                        elif abs(a + 0.105) < 0.002:
                            n.inputs[2].default_value = 0.292
                            n.inputs[3].default_value = 0.245
                    if (
                        n.type == "MIX_RGB"
                        and abs(n.location.x + 70) < 2
                        and abs(n.location.y + 1380) < 3
                    ):
                        n.inputs[1].default_value = (0.277, 0.267, 0.223, 1.0)
                        n.inputs[2].default_value = (0.632, 0.623, 0.551, 1.0)
                cache[old] = m
            slot.link = "OBJECT"
            slot.material = cache[old]
            count += 1
    return count


def plant(scene, col, ground, road, blocks, trees):
    rng = Random(690731)
    r = rng.uniform
    counts = {}
    sites = []

    def free(x, y, clear):
        p = pos(x, y)
        z = ground(p)
        if z is None:
            return None
        for i, j in ((0.0, 0.0), (clear, 0.0), (-clear, 0.0), (0.0, clear), (0.0, -clear)):
            t = p + F * i + R * j
            if road(t) != None or any(q(t) != None for q in blocks):
                return None
        p.z = z
        return p

    def put(label, mesh, point, h, sx, sy):
        n = counts.get(label, 0)
        counts[label] = n + 1
        ob = D.objects.new(TAG + label + " %03d" % n, mesh)
        col.objects.link(ob)
        ob.location = point
        ob.rotation_euler = (r(-0.042, 0.042), r(-0.048, 0.048), r(0.0, 2 * pi))
        ob.scale = (sx, sy, h)
        return ob

    def library(k):
        return [m for i in range(3) if (m := D.meshes.get("R66 · 林下样株 " + k + str(i)))]

    small = library("s")
    bush = library("r")
    grass = library("l") + library("f") + library("g")
    if not (small and bush and grass):
        return counts
    # Separate clumps past the north turn, retaining the mapped road, windows and sightlines.
    selected = [
        (47.1, -4.7),
        (54.3, -6.4),
        (61.2, -7.8),
        (65.1, -9.2),
        (58.5, 16.3),
        (81.0, -7.8),
        (84.9, -3.6),
        (87.8, 3.9),
        (88.2, 10.5),
        (91.4, 16.9),
        (92.8, -10.1),
        (95.5, -3.5),
        (99.8, 1.3),
        (102.2, 9.8),
        (104.6, 15.6),
        (109.3, -10.8),
        (110.8, -4.5),
        (114.7, 4.3),
        (118.4, 11.3),
        (124.0, -16.3),
        (125.0, -7.2),
        (125.8, 2.9),
        (129.9, 9.6),
        (136.1, -2.5),
        (138.6, -12.8),
        (144.5, -6.1),
        (150.3, 4.2),
        (151.8, -17.1),
    ]
    for j, (u, v) in enumerate(selected):
        if any(hypot(u - a, v - b) < 3.75 for a, b in trees):
            continue
        p = free(u, v, 1.17)
        if p is None:
            continue
        trees.append((u, v))
        sites.append((u, v))
        t = r(0.83, 1.32) if u < 72 else r(1.18, 2.19)
        p.z -= 0.09
        put("林中乔木", rng.choice(small), p, t, t * r(1.11, 1.48), t * r(0.98, 1.36))
    # End the contourless grass in the middle distance with overlapping, unequal low crowns.
    groups = sites + [
        (42.0, -2.4),
        (48.0, 1.2),
        (55.0, -3.6),
        (61.0, -5.9),
        (65.3, 3.6),
        (47.0, 12.7),
        (54.0, 18.1),
        (62.0, 11.0),
        (32.0, 14.9),
        (25.0, 15.0),
        (39.0, 16.0),
        (70.0, 10.0),
        (82.0, -9.5),
        (86.0, -5.0),
        (88.0, 0.8),
        (92.0, 8.0),
        (93.0, 14.0),
        (100.0, -9.0),
    ]
    for u, v in groups:
        for j in range(rng.randrange(4, 9)):
            a = r(0, pi * 2)
            dist = r(0.75, 4.1)
            x = u + cos(a) * dist
            y = v + sin(a) * dist
            if x < 38 and y < 12:
                continue
            if x < 70 and y < axis(x) + 5.25:
                continue
            t = r(0.63, 1.92) if x < 72 else r(1.55, 3.3)
            p = free(x, y, 0.74 * t)
            if p is None:
                continue
            p.z -= 0.06
            put(
                "林下灌丛",
                rng.choice(bush),
                p,
                t * r(0.69, 1.1),
                t * r(1.0, 1.36),
                t * r(0.87, 1.25),
            )
    # Low plant mass along the two shoulders. Avoid both moveable cars and all existing paths.
    for j in range(83):
        u = r(24.5, 62.0)
        v = axis(u) + rng.choice((1.0, 1.0, -1.0)) * r(5.12, 7.27)
        for i in range(rng.randrange(2, 6)):
            x = u + r(-0.95, 0.95)
            y = v + r(-0.54, 0.54)
            if x < 38.0 and y > 2.5:
                continue
            p = free(x, y, 0.33)
            if p is None:
                continue
            h = r(0.23, 0.71)
            p.z -= 0.022
            put("坡脚叶丛", rng.choice(grass), p, h, h * 1.28, h * 1.14)
    return counts


def apply_scene(s):
    if TITLE in D.collections:
        return json.loads(D.collections[TITLE]["depth69"])

    def ob(prefix):
        return next(
            o
            for o in s.objects
            if o.type == "MESH" and not o.hide_render and o.name.startswith(prefix)
        )

    ground = ob("五山地貌")
    road = ob("校园车行道")
    assert any(o.name.startswith("教二西侧 · 连续隆起") for o in s.objects)
    bpy.context.view_layer.update()
    dg = bpy.context.evaluated_depsgraph_get()
    src = Surface(ground, dg)
    top = Surface(road, dg)
    assert abs(top(C) - C.z) < 0.004
    col = D.collections.new(TITLE)
    s.collection.children.link(col)
    report = {"estimated": True, "geometry": {}, "reanchored": 0}
    attached = []
    trees = []
    floor_names = (
        "五山地貌",
        "校园车行道",
        "人行道与连通路径",
        "入口铺地与校道侧缘",
        "路缘石及慢行带",
        "车道缘面",
        "路侧立缘",
        "铺装收口",
        "行道路灯",
    )
    for o in s.objects:
        if o.type != "MESH" or o.hide_render:
            continue
        if o.name.startswith(floor_names):
            delta = mesh_z(o, src)
            if delta[0]:
                report["geometry"][o.name] = delta
        elif not o.parent and o.data.name.startswith(("G66 · 细叶榕", "R66 · 林下样株")):
            p = o.matrix_world.translation.copy()
            u, v = uv(p)
            if o.data.name.startswith(("G66 · 细叶榕", "R66 · 林下样株 s")):
                trees.append((u, v))
            if 20.5 < u < 91.0 and -39.0 < v < 20.0:
                z = src(p)
                if z is not None:
                    attached.append((o, p, z))
    bpy.context.view_layer.update()
    dg = bpy.context.evaluated_depsgraph_get()
    earth = Surface(ground, dg)
    tarmac = Surface(road, dg)
    for o, p, z in attached:
        new = earth(p)
        if new is not None and abs(new - z) > 0.00001:
            o.location.z += new - z
            report["reanchored"] += 1
    blocks = [
        Surface(o, dg)
        for o in s.objects
        if o.type == "MESH"
        and not o.hide_render
        and o.name.startswith(
            (
                "路缘石及慢行带",
                "路侧立缘",
                "车道缘面",
                "入口铺地与校道侧缘",
                "人行道与连通路径",
                "行道路灯",
                "工程学院 ｜",
                "住宅 ｜ 69334142",
                "华山 · 八道",
                "林荫停靠67 · 林下旧地面",
            )
        )
    ]
    report["linked"] = plant(s, col, earth, tarmac, blocks, trees)
    report["weathered_limewash"] = wash(s)
    col["depth69"] = json.dumps(report, ensure_ascii=False)
    bpy.context.view_layer.update()
    return report


def apply(w):
    if w.key != "lane":
        return
    w.report["depth69"] = apply_scene(w.s)
    return w.report["depth69"]

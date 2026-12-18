# SPDX-License-Identifier: GPL-3.0-only
"""成对阳台的弧形边梁、挑板、栏杆及晾晒。"""

import collections
import json
import math
import random

import bmesh
import bpy
from mathutils import Vector

sc = bpy.context.scene
assert not sc.get("balcony_v13")
bay = 78 / 19
sag = 0.205
# The arc spans two rooms between deep piers. A single room uses the same radius.
R = 0.5 * (bay * bay / sag + sag)
Z = [0.0, 3.8, 7.3, 10.8, 14.3, 17.8]
objects = list(sc.objects)


def banks(tag):
    return (
        [(-10.8, -1, [(0, 6), (7, 13), (14, 19)])]
        if tag == "12"
        else [(16.08, -1, [(0, 6), (7, 14)]), (26.8, 1, [(15, 19)])]
    )


def intervals(tag, high=False):
    lookup = {}
    for y, sign, groups in banks(tag):
        for left, right in groups:
            if high:
                left = max(left, 3)

            def put(a, b):
                for i in range(a, b):
                    lookup[i] = (a, b, y, sign)

            if (right - left) % 2:
                if left % 2:
                    put(left, left + 1)
                    left += 1
                else:
                    put(right - 1, right)
                    right -= 1
            for i in range(left, right, 2):
                put(i, i + 2)
    return lookup


tables = {(t, h): intervals(t, h) for t in ("12", "13") for h in [False, True]}


def arc(tag, x, z):
    u = (x - (20 if tag == "12" else 0)) / bay
    if abs(u - round(u)) < 0.000002:
        u = round(u)
    interval = tables[tag, z > 10.18].get(math.floor(u))
    if not interval:
        return 0
    a, b, y, sign = interval
    return math.sqrt(R * R - ((u - 0.5 * (a + b)) * bay) ** 2) - math.sqrt(R * R - (0.5 * (b - a) * bay) ** 2)


def shift(tag, x, y, z):
    if z < -0.608:
        return 0
    for edge, sg, groups in banks(tag):
        d = (y - edge) * sg
        if d < -0.53 or d > 0.96:
            continue
        u = (x - (20 if tag == "12" else 0)) / bay
        if not any(l - 0.000001 <= u <= r + 0.000001 for l, r in groups):
            continue
        # Do not bend the rear wall, window openings or the clothesline.
        t = max(0.0, min(1.0, (d + 0.53) / 0.295))
        return sg * arc(tag, x, z) * t * t * (3 - 2 * t)
    return 0


def split(bm, faces, planes):
    if not faces or not planes:
        return
    k = len(planes) // 2
    x = planes[k]
    lo = []
    hi = []
    cross = []
    for f in faces:
        xs = [v.co.x for v in f.verts]
        a, b = min(xs), max(xs)
        if a >= x - 0.00003:
            hi.append(f)
        elif b <= x + 0.00003:
            lo.append(f)
        else:
            cross.append(f)
    if cross:
        es = {e for f in cross for e in f.edges}
        vs = {v for e in es for v in e.verts}
        res = bmesh.ops.bisect_plane(
            bm, geom=list(vs) + list(es) + cross, dist=0.00002, plane_co=(x, 0, 0), plane_no=(1, 0, 0)
        )
        for f in res["geom"]:
            if isinstance(f, bmesh.types.BMFace):
                (lo if f.calc_center_median().x < x else hi).append(f)
    split(bm, lo, planes[:k])
    split(bm, hi, planes[k + 1 :])


stats = collections.Counter()
for o in objects:
    if o.type != "MESH":
        continue
    scope = o.get("scope", "")
    tag = scope[:2]
    if tag not in ("12", "13") or not scope.startswith(tag + "栋/"):
        continue
    part = o.get("part", "")
    if part in ("空调外机", "地脚螺栓"):
        dx = shift(tag, *o.location)
        if abs(dx) > 0.000001:
            o.location.y += dx
            stats[part] += 1
        continue
    if part not in ["01_结构", "02_立面", "04_玻璃", "05_陈设"] or o.location.length > 0.001:
        continue
    me = o.data
    assert me.users == 1 and o.scale.x == 1
    bm = bmesh.new()
    bm.from_mesh(me)
    xs = 20 if tag == "12" else 0
    # Clip only broad faces touching a balcony. Preserve UV loops, material indices and seams.
    faces = []
    for f in bm.faces:
        coords = [v.co for v in f.verts]
        if max(v.x for v in coords) - min(v.x for v in coords) < 0.185:
            continue
        if any(
            v.z >= -0.61 and any(-0.54 < (v.y - edge) * sg < 0.96 for edge, sg, _ in banks(tag))
            for v in coords
        ):
            faces.append(f)
    planes = [
        xs + bay * j / 18 for j in range(1, 19 * 18) if (j % 18 == 0 or arc(tag, xs + bay * j / 18, 0) > 0)
    ]
    old = len(bm.verts)
    split(bm, faces, planes)
    stats["inserted_vertices"] += len(bm.verts) - old
    moved = 0
    for v in bm.verts:
        delta = shift(tag, *v.co)
        if abs(delta) > 0.0000003:
            v.co.y += delta
            moved += 1
    if moved:
        stats["moved_vertices"] += moved
        stats["meshes"] += 1
        bm.normal_update()
        bm.to_mesh(me)
        me.update()
        stats["validated_repairs"] += int(me.validate())
        assert not me.validate()
    bm.free()
    print(o.name, moved, flush=True)
# Redistribute laundry in groups. Keep shafts, door sweeps and all fixed supports unchanged.
rnd = random.Random(38313)
clothes = collections.defaultdict(list)
for o in objects:
    if "阳台晾晒" not in o.get("scope", "") or abs(o.location.y - 16.66) > 0.001:
        continue
    x, y, z = o.location
    i = int(x // bay)
    n = min(range(5), key=lambda j: abs(Z[j + 1] - 0.55 - z))
    clothes[i, n].append(o)
for (i, n), group in sorted(clothes.items()):
    phase = rnd.uniform(0, 6.28)
    for o in sorted(group, key=lambda q: q.location.x):
        local = o.location.x - (i + 0.5) * bay
        if abs(local) < 1.10:
            continue
        # Reduce the uniform comb-like lower silhouette outside the doorway.
        o.scale.z *= max(
            0.78, min(1.17, 0.96 + 0.128 * math.sin(phase + local * 4.8) + rnd.uniform(-0.062, 0.062))
        )
        o.rotation_euler.z += rnd.uniform(-0.13, 0.13)
        stats["garment_variations"] += 1
# A second, higher outdoor drying pole clears the door as well as the arc railing.
# Reuse existing masters, leaving some gaps between clusters.
masters = {o.get("part"): o for v in clothes.values() for o in v if o.get("part", "").startswith("衣物")}
rails = bpy.data.collections.new("V13 · 阳台外排晾晒")
sc.collection.children.link(rails)


def tube(a, b, r):
    p, q = Vector(a), Vector(b)
    d = (q - p).normalized()
    u = d.orthogonal().normalized() * r
    v = d.cross(u)
    k = len(verts)
    for c in (p, q):
        for i in range(12):
            t = i * math.pi / 6
            verts.append(tuple(c + u * math.cos(t) + v * math.sin(t)))
    for i in range(12):
        a = k + i
        b = k + (i + 1) % 12
        faces.append((a, b, b + 12, a + 12))


for (i, n), group in sorted(clothes.items()):
    if i in (6, 14) or (i in (12, 13) and n == 1):
        continue
    if rnd.random() < 0.23:
        continue
    left = i * bay
    z = Z[n + 1] - 0.68
    y = 16.255
    verts = []
    faces = []
    tube((left + 0.166, y, z), (left + bay - 0.166, y, z), 0.012)
    for offset in (0.29, bay - 0.29):
        tube((left + offset, y, z), (left + offset, y, Z[n + 1] - 0.15), 0.008)
    me = bpy.data.meshes.new("晾衣管")
    me.from_pydata(verts, [], faces)
    me.materials.append(bpy.data.materials["HS|steel"])
    rod = bpy.data.objects.new(f"13栋_{n + 1}F_{i}_晾衣管", me)
    rails.objects.link(rod)
    for side in (-1, 1):
        if rnd.random() < 0.19:
            continue
        count = rnd.randint(2, 5)
        for j in range(count):
            src = masters["衣物%02d" % rnd.choice([0, 1, 2, 3, 4, 6, 7, 8, 9, 10, 11, 15, 17, 21, 22, 23])]
            o = src.copy()
            rails.objects.link(o)
            o.name = f"13栋_{n + 1}F_{i}_外排衣架"
            o["scope"] = "13栋/" + str(n + 1) + "F/阳台晾晒"
            o.location = (
                left + 0.5 * bay + side * (0.65 + (j + 0.5) * 0.95 / count + rnd.uniform(-0.051, 0.051)),
                y,
                z,
            )
            o.rotation_euler = (0, 0, rnd.uniform(1.12, 1.95))
            o.scale = (rnd.uniform(0.78, 0.98), 1, rnd.uniform(0.83, 1.24))
            stats["added_clothes"] += 1
sc["balcony_v13"] = json.dumps(dict(sag=sag, radius=R, stats=stats))
sc["model_note"] = "V13 · 双开间阳台浅弧。中央外挑按照片估计，洗台与门窗保持原位。"

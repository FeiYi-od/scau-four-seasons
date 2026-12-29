# SPDX-License-Identifier: GPL-3.0-only
"""Share small branch meshes across the crowns. No texture files or add-ons."""

import random
from math import cos, sin, tau

import bpy as b
from geometry import Geometry
from materials import material
from mathutils import Vector


def limb(seed, n, low=False):
    rand = random.Random(seed)
    r = rand.uniform
    mesh = Geometry()
    origin = Vector((0, 0, -0.24))
    tilt = r(0, tau)
    for j in range(n):
        theta = j * 2.4 + tilt + r(-0.45, 0.45)
        length = r(0.33, 0.88)
        height = r(0.02, 0.50) if j < n - 2 else r(0.59, 0.82)
        shaft = Vector((cos(theta) * length, sin(theta) * length, height))
        elbow = origin + shaft * 0.49 + Vector((0.025, -0.02, 0.08))
        top = origin + shaft
        mesh.rod("stem", 0, origin, elbow, 0.010, 4)
        mesh.rod("stem", 0, elbow, top, 0.0055, 4)
        for k in range(5):
            s = (k + 1) / 5
            root = elbow.lerp(top, s)
            phi = theta + (-1 if k % 2 else 1) * r(0.25, 1.32)
            end = root + Vector((cos(phi) * 0.26, sin(phi) * 0.26, r(-0.12, 0.19)))
            mesh.rod("tip", 0, root, end, 0.0036, 3)
            for i in range(14 if not low else 9):
                u = (i + 0.3) / (14 if not low else 9)
                a = phi + i * 2.4 + r(-0.24, 0.24)
                base = root.lerp(end, u)
                v = r(0.061, 0.139) if not low else r(0.097, 0.217)
                w = r(0.22, 0.38) * v
                delta = Vector((cos(a) * v, sin(a) * v, r(-0.08, 0.06)))
                span = Vector((-sin(a) * w, cos(a) * w, r(-0.033, 0.033)))
                mid = base + delta * 0.47
                tip = base + delta
                tip.z -= r(0.015, 0.085)
                c = mid + Vector((0, 0, 0.018))
                lt, rt = mid + span, mid - span
                leaf_id = rand.choice([1, 1, 1, 2, 2, 2, 2, 3]) if j % 4 else rand.choice([1, 2, 2, 3, 3])
                mesh.mesh(
                    "blade", leaf_id, [base, rt, tip, lt, c], [(0, 1, 4), (4, 1, 2), (4, 2, 3), (0, 4, 3)]
                )
    verts = []
    faces = []
    mids = []
    for (name, idx), (v, f) in mesh.buffers.items():
        off = len(verts)
        verts.extend(v)
        faces.extend([tuple(off + i for i in face) for face in f])
        mids.extend([idx] * len(f))
    me = b.data.meshes.new(f"Leaf sprays {seed:02d}")
    me.from_pydata(verts, [], faces)
    me.update()
    if me.validate():
        raise ValueError("Invalid leaf geometry")
    me.polygons.foreach_set("material_index", mids)
    return me


def plant(parent, crowns, mats):
    groups = [
        ("#24412a", "#365e33", "#5c843b"),
        ("#284524", "#4b7032", "#89a648"),
        ("#315526", "#557b2f", "#94af48"),
        ("#354924", "#677c36", "#9cae55"),
    ]
    sets = []
    for j, row in enumerate(groups):
        group = [mats["bark"]]
        for k, co in enumerate(row):
            key = f"Foliage_{j}_{k}"
            m = material(key, {key: (co, 0.64, 0)})
            m.node_tree.nodes.get("Principled BSDF").inputs["Subsurface Weight"].default_value = 0
            bs = m.node_tree.nodes.get("Principled BSDF")
            bs.inputs["Emission Color"].default_value = m.diffuse_color
            bs.inputs["Emission Strength"].default_value = 0.14
            mats[key] = m
            group.append(m)
        sets.append(group)
    variants = []
    for j in range(12):
        me = limb(215 + j, 17 if j < 8 else 10, j >= 8)
        for mat in sets[j % 4]:
            me.materials.append(mat)
        variants.append(me)
    rng = random.Random(729)
    r = rng.uniform
    coll = parent.users_collection[0]

    def add(p, s, angle, idx):
        ob = b.data.objects.new(f"Canopy.{idx:02d}", variants[idx])
        coll.objects.link(ob)
        ob.parent = parent
        ob.location = p
        ob.rotation_euler = (r(-0.34, 0.34), r(-0.36, 0.36), angle)
        ob.scale = (s, s * r(0.85, 1.12), s * r(0.84, 1.15))

    for p, sz, group, near in crowns:
        base = rng.choice([0, 0, 1, 1, 2, 3]) if group > 0 else rng.choice([0, 0, 0, 1, 2])
        i = base + 4 * rng.randrange(2) if near else base + 8
        add(p, sz * r(0.97, 1.23), r(0, tau), i)
    return len(crowns)

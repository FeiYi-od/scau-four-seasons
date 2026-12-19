# SPDX-License-Identifier: GPL-3.0-only
"""Share small branch meshes across the crowns. No texture files or add-ons."""

import bpy as b
import random
from mathutils import Vector
from geometry import Geometry
from materials import material
from math import sin, cos, tau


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
            for i in range(8 if not low else 6):
                u = (i + 0.3) / 8.0
                a = phi + i * 2.4 + r(-0.24, 0.24)
                base = root.lerp(end, u)
                v = r(0.115, 0.255) if not low else r(0.15, 0.31)
                w = r(0.22, 0.38) * v
                delta = Vector((cos(a) * v, sin(a) * v, r(-0.15, 0.095)))
                span = Vector((-sin(a) * w, cos(a) * w, r(-0.033, 0.033)))
                mid = base + delta * 0.47
                tip = base + delta
                tip.z -= r(0.015, 0.085)
                c = mid + Vector((0, 0, 0.018))
                lt, rt = mid + span, mid - span
                leaf_id = (
                    rand.choice([1, 1, 1, 2, 2, 2, 2, 3]) if j % 4 else rand.choice([1, 2, 2, 3, 3])
                )
                mesh.mesh(
                    "blade",
                    leaf_id,
                    [base, rt, tip, lt, c],
                    [(0, 1, 4), (4, 1, 2), (4, 2, 3), (0, 4, 3)],
                )
    verts = []
    faces = []
    mids = []
    for (name, idx), (v, f) in mesh.buffers.items():
        off = len(verts)
        verts.extend(v)
        faces.extend([tuple(off + i for i in face) for face in f])
        mids.extend([idx] * len(f))
    me = b.data.meshes.new("Leaf sprays %02d" % seed)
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
            key = "Foliage_%s_%s" % (j, k)
            m = material(key, {key: (co, 0.64, 0)})
            m.node_tree.nodes.get("Principled BSDF").inputs["Subsurface Weight"].default_value = 0
            mats[key] = m
            group.append(m)
        sets.append(group)
    variants = []
    for j in range(12):
        me = limb(215 + j, 12 if j < 8 else 8, j >= 8)
        for mat in sets[j % 4]:
            me.materials.append(mat)
        variants.append(me)
    rng = random.Random(729)
    r = rng.uniform
    coll = parent.users_collection[0]

    def add(p, s, angle, idx):
        ob = b.data.objects.new("Canopy.%02d" % idx, variants[idx])
        coll.objects.link(ob)
        ob.parent = parent
        ob.location = p
        ob.rotation_euler = (r(-0.34, 0.34), r(-0.36, 0.36), angle)
        ob.scale = (s, s * r(0.85, 1.12), s * r(0.84, 1.15))

    for p, sz, group, near in crowns:
        base = rng.choice([0, 0, 1, 1, 2, 3]) if group > 0 else rng.choice([0, 0, 0, 1, 2])
        i = base + 4 * rng.randrange(2) if near else base + 8
        add(p, sz * r(0.97, 1.23), r(0, tau), i)
    for j in range(225):
        x = r(-96, 70)
        y = r(17, 28) if j % 2 else r(44, 65)
        h = r(1.0, 2.65)
        add((x, y, h * 0.36), h, r(0, tau), rng.randrange(8, 12))
    # Distant tree and shrub line: no hard horizon at the rear of the site.
    for j in range(67):
        x = -100 + 2.55 * j
        y = r(32, 67)
        h = r(3.3, 6.3)
        add((x, y, h * 0.55), h, r(0, tau), rng.randrange(8, 12))
    # Overlapping treetops along the far bank of the presentation slice.
    for j in range(153):
        h = r(3.8, 7.7)
        add((-105 + 1.25 * j, r(68, 84), h * 0.76), h, r(0, tau), rng.randrange(8, 12))
    return len(crowns) + 445

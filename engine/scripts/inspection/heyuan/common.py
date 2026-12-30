# SPDX-License-Identifier: GPL-3.0-only
"""Millimetre-scale details on a metre grid. Geometry is local to the entrance."""

from math import cos, pi, sin, tau
from pathlib import Path

import bpy
from mathutils import Vector

COL = None
FONT = None
CACHE = {}
SOLIDS = {}


def group(name):
    global COL
    COL = bpy.data.collections.new(name)
    bpy.context.scene.collection.children.link(COL)


def obj(name, data):
    o = bpy.data.objects.new(name, data)
    COL.objects.link(o)
    return o


def rgb(h):
    if isinstance(h, str):
        h = h.lstrip("#")
        return tuple(
            ((int(h[i : i + 2], 16) / 255 + 0.055) / 1.055) ** 2.4 for i in (0, 2, 4)
        ) + (1,)
    return (*h[:3], 1.0)


def mat(name, color, rough=0.5, metal=0, noise=0, glow=0):
    key = (name, str(color), rough, metal, noise, glow)
    if key in CACHE:
        return CACHE[key]
    m = bpy.data.materials.new(name)
    CACHE[key] = m
    m.use_nodes = True
    t = m.node_tree
    N = t.nodes.new
    L = t.links.new
    c = rgb(color)
    m.diffuse_color = c
    m.roughness = rough
    m.metallic = metal
    p = t.nodes.get("Principled BSDF")
    p.inputs["Base Color"].default_value = c
    p.inputs["Metallic"].default_value = metal
    p.inputs["Roughness"].default_value = rough
    if glow:
        p.inputs["Emission Color"].default_value = c
        p.inputs["Emission Strength"].default_value = glow
    if noise:
        q = N("ShaderNodeTexCoord")

        def tex(scale):
            v = N("ShaderNodeTexNoise")
            v.inputs["Scale"].default_value = scale
            v.inputs["Detail"].default_value = 4
            v.inputs["Roughness"].default_value = 0.72
            L(q.outputs["Object"], v.inputs[0])
            return v.outputs[0]

        mix = N("ShaderNodeMixRGB")
        mix.inputs[0].default_value = 0.63
        L(tex(3.3), mix.inputs[1])
        grain = tex(227)
        L(grain, mix.inputs[2])
        ramp = N("ShaderNodeValToRGB")
        for e, fac, pos in zip(ramp.color_ramp.elements, (-1.0, 0.75), (0.26, 0.75)):
            e.position = pos
            e.color = tuple(v * max(0.12, 1 + fac * noise * 1.7) for v in c[:3]) + (1,)
        L(mix.outputs[0], ramp.inputs[0])
        L(ramp.outputs[0], p.inputs["Base Color"])
        b = N("ShaderNodeBump")
        b.inputs["Strength"].default_value = min(0.52, 0.08 + noise * 1.6)
        b.inputs["Distance"].default_value = 0.001 + noise * 0.007
        L(grain, b.inputs["Height"])
        L(b.outputs[0], p.inputs["Normal"])
    return m


def glass(name, hex_color, opacity=0.20, rough=0.12):
    m = mat(name, hex_color, rough, 0.32)
    if m.node_tree.nodes.get("Transparent BSDF"):
        return m
    t = m.node_tree
    N = t.nodes.new
    L = t.links.new
    p = t.nodes.get("Principled BSDF")
    clear = N("ShaderNodeBsdfTransparent")
    mix = N("ShaderNodeMixShader")
    mix.inputs[0].default_value = opacity
    L(clear.outputs[0], mix.inputs[1])
    L(p.outputs[0], mix.inputs[2])
    L(mix.outputs[0], t.nodes.get("Material Output").inputs[0])
    m.diffuse_color = (*m.diffuse_color[:3], opacity)
    return m


def finish(o, b):
    if b:
        be = o.modifiers.new("倒角", "BEVEL")
        be.width = b
        be.segments = 3 if b >= 0.006 else 2
        be.harden_normals = True
        be.limit_method = "ANGLE"
    return o


def mesh(name, verts, faces, m, b=0, smooth=False):
    me = bpy.data.meshes.new(name)
    me.from_pydata(verts, [], faces)
    me.update()
    if smooth:
        me.shade_smooth()
    if m:
        me.materials.append(m)
    return finish(obj(name, me), b)


def box(name, center, size, m, b=0, rot=(0, 0, 0)):
    x, y, z = (float(i) / 2 for i in size)
    if min(x, y, z) <= 0:
        raise ValueError((name, size))
    key = (x, y, z, m)
    if key not in SOLIDS:
        v = [
            (u * x, j * y, d * z)
            for d in (-1, 1)
            for u, j in ((-1, -1), (1, -1), (1, 1), (-1, 1))
        ]
        f = [(3, 2, 1, 0), (4, 5, 6, 7)] + [
            (i, (i + 1) % 4, (i + 1) % 4 + 4, 4 + i) for i in range(4)
        ]
        o = mesh(name, v, f, m, b)
        SOLIDS[key] = o.data
    else:
        o = finish(obj(name, SOLIDS[key]), b)
    o.location = center
    o.rotation_euler = rot
    return o


def rod(name, a, b, r, m, n=20):
    a = Vector(a)
    b = Vector(b)
    d = b - a
    if d.length < 1e-6:
        raise ValueError((name, a, b))
    key = ("rod", round(d.length, 6), r, n, m)
    if key in SOLIDS:
        o = obj(name, SOLIDS[key])
    else:
        v = [
            (r * cos(tau * i / n), r * sin(tau * i / n), z)
            for z in (-d.length / 2, d.length / 2)
            for i in range(n)
        ]
        f = [(i, (i + 1) % n, (i + 1) % n + n, i + n) for i in range(n)] + [
            tuple(reversed(range(n))),
            tuple(range(n, 2 * n)),
        ]
        o = mesh(name, v, f, m)
        for poly in o.data.polygons[:n]:
            poly.use_smooth = True
        SOLIDS[key] = o.data
    o.location = (a + b) / 2
    o.rotation_mode = "QUATERNION"
    o.rotation_quaternion = d.to_track_quat("Z", "Y")
    return o


def ball(name, center, radii, m):
    key = ("ball", m)
    if key in SOLIDS:
        o = obj(name, SOLIDS[key])
    else:
        n = 14
        v = [
            (
                cos(tau * i / n) * sin(pi * j / 8),
                sin(pi * i * 2 / n) * sin(pi * j / 8),
                cos(pi * j / 8),
            )
            for j in range(1, 8)
            for i in range(n)
        ]
        v.extend([(0, 0, 1), (0, 0, -1)])
        f = [
            (j * n + i, j * n + i + n, j * n + (i + 1) % n + n, j * n + (i + 1) % n)
            for j in range(6)
            for i in range(n)
        ]
        f.extend((n * 7, i, (i + 1) % n) for i in range(n))
        f.extend((n * 7 + 1, 6 * n + (i + 1) % n, 6 * n + i) for i in range(n))
        o = mesh(name, v, f, m, smooth=True)
        SOLIDS[key] = o.data
    o.location = center
    o.scale = radii if hasattr(radii, "__len__") else (radii,) * 3
    return o


def setfont(path):
    global FONT
    if not path:
        path = next(
            (
                p
                for p in (
                    "C:/Windows/Fonts/msyhbd.ttc",
                    "/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc",
                    "/System/Library/Fonts/PingFang.ttc",
                )
                if Path(p).exists()
            ),
            None,
        )
    if not path:
        raise ValueError("Pass --font with a local CJK typeface")
    FONT = bpy.data.fonts.load(str(path))


def label(name, string, center, width, height, m, depth=0.005, side=-1):
    c = bpy.data.curves.new(name, "FONT")
    c.body = string
    c.font = FONT
    c.align_x = "CENTER"
    c.align_y = "CENTER"
    c.extrude = depth / 2
    c.resolution_u = 4
    o = obj(name, c)
    me = bpy.data.meshes.new_from_object(o)
    bpy.data.objects.remove(o, do_unlink=True)
    bpy.data.curves.remove(c)
    if not me.vertices:
        raise ValueError(name)
    import numpy as np

    a = np.array([v.co[:] for v in me.vertices])
    a[:, :2] -= (a[:, :2].min(axis=0) + a[:, :2].max(axis=0)) / 2
    a[:, :2] *= np.array((width, height)) / np.maximum(1e-6, np.ptp(a[:, :2], axis=0))
    me.vertices.foreach_set("co", a.astype("f").ravel())
    me.materials.append(m)
    me.update()
    o = obj(name, me)
    o.rotation_euler = (pi / 2, 0, 0 if side < 0 else pi)
    o.location = center
    return o

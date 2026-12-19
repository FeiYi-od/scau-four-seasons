# SPDX-License-Identifier: GPL-3.0-only
"""Solid signage, simplified green-and-ivory badge and cut-out rice friezes."""

import os
from math import sin, cos, pi, tau
from pathlib import Path
import bpy as b
from mathutils import Matrix, Vector

D = b.data


def badge(g):
    x, y, z = -6.60, -0.586, 5.810
    g.material("crest_face", "#f5f3df", 0.4, 0.11)
    g.material("crest_green", "#188053", 0.43, 0.12)
    g.material("sign_gold", "#efbd65", 0.3, 0.56)
    for t, c, r in [
        (0, "sign_gold", 0.329),
        (0.012, "crest_green", 0.317),
        (0.024, "crest_face", 0.304),
        (0.033, "crest_green", 0.225),
        (0.042, "crest_face", 0.213),
    ]:
        g.rod("Emblem", c, (x, y - t + 0.015, z), (x, y - t - 0.012, z), r, 80)

    def patch(pts):
        v = [(x + a, y - 0.059, z + d) for a, d in pts]
        g.mesh("Emblem", "crest_green", v, [list(range(len(v)))])

    for i in range(36):
        a = tau * i / 36
        if sin(a) < -0.54:
            continue
        g.beam(
            "Emblem",
            "crest_green",
            (x + 0.254 * cos(a), y - 0.046, z + 0.254 * sin(a)),
            (x + 0.277 * cos(a), y - 0.046, z + 0.277 * sin(a)),
            0.011,
            0.012,
        )
    for s in (-1, 1):
        patch(
            [
                (s * a, d)
                for a, d in [
                    (0.005, -0.171),
                    (0.011, -0.123),
                    (0.152, 0.021),
                    (0.178, -0.021),
                    (0.148, -0.102),
                    (0.115, -0.125),
                ]
            ][::s]
        )
        patch(
            [
                (s * a, d)
                for a, d in [
                    (0.032, -0.054),
                    (0.08, 0.05),
                    (0.009, 0.139),
                    (0.009, 0.162),
                    (0.154, 0.037),
                ]
            ][::-s]
        )
        for k in range(2):
            q = x + s * (0.041 + 0.045 * k)
            g.rod(
                "Emblem", "crest_green", (q, y - 0.04, z - 0.261), (q, y - 0.055, z - 0.261), 0.014, 8
            )
    patch([(0, -0.091), (0.047, -0.012), (0, 0.067), (-0.047, -0.012)])


def rice_pattern(length=0.0, height=0.0):
    """Closed disjoint outlines, in the local plane of a single screen."""
    w, h = length, height
    yield [(-w / 2, 0), (w / 2, 0), (w / 2, h), (-w / 2, h)]
    for j in range(12):
        step = w / 12
        x0 = -w / 2 + (j + 0.5) * step
        s = -1 if j % 3 == 0 or j % 5 == 4 else 1
        top = h * (0.65 + 0.27 * (0.5 + 0.5 * sin(2.35 * j + 0.2)))
        y0 = 0.016
        lean = s * 0.042

        def mid(t):
            return x0 + lean * (t * t * 1.4 - t * 0.55)

        def groove(y):
            return mid((y - y0) / (top - y0))

        for sign in (-1, 1):
            bottom = top * (0.061 if sign == s else 0.12)
            reach = top * (0.58 if sign == s else 0.52)
            pts = []
            for side in (1, -1):
                for k in range(9) if side == 1 else range(8, -1, -1):
                    t = k / 8
                    y = bottom + (reach - bottom) * t
                    dx = 0.022 + 0.058 * t**1.4 + side * (0.0018 + 0.0096 * sin(pi * t))
                    pts.append((groove(y) + sign * dx, y))
            yield pts
        pts = []
        for side in [1, -1]:
            for i in range(10) if side == 1 else range(9, -1, -1):
                t = i / 9
                pts.append((mid(t) + side * (0.0068 - 0.0054 * t), y0 + (top - y0) * t))
        yield pts
        for i in range(4):
            for sign in [-1, 1]:
                base = top * (0.59 + i * 0.085 + (sign + 1) * 0.012)
                pts = []
                for k in range(12):
                    a = tau * k / 12
                    t = 0.5 + 0.5 * cos(a)
                    y = base + top * 0.077 * t
                    dx = 0.009 + 0.033 * t + 0.009 * sin(a)
                    pts.append((groove(y) + sign * dx, y))
                yield pts


def signs(parent, plates, mats, stats):
    coll = parent.users_collection[0]

    def convert(obj):
        graph = b.context.evaluated_depsgraph_get()
        data = D.meshes.new_from_object(obj.evaluated_get(graph), depsgraph=graph)
        data.update()
        return data

    def solid(name, mesh, mat, loc, rot=None):
        obj = D.objects.new(name, mesh)
        coll.objects.link(obj)
        obj.parent = parent
        if not mesh.materials:
            mesh.materials.append(mats[mat])
        obj.location = loc
        if rot is not None:
            obj.rotation_euler = rot
        return obj

    def from_curve(curve):
        ob = D.objects.new("TemporaryProfile", curve)
        coll.objects.link(ob)
        b.context.view_layer.update()
        me = convert(ob)
        D.objects.remove(ob, do_unlink=True)
        D.curves.remove(curve, do_unlink=True)
        return me

    def plaque(profile, font, n, ch, x, y, z, max_w, max_h):
        curve = D.curves.new("Glyph", "FONT")
        curve.body = ch
        curve.font = font
        curve.size = 1.0
        curve.align_x = "CENTER"
        curve.align_y = "CENTER"
        curve.resolution_u = 7
        if profile == "Gate":
            curve.offset = 0.011
        curve.extrude = 0.033
        curve.bevel_depth = 0.004
        curve.bevel_resolution = 2
        mesh = from_curve(curve)
        if len(mesh.vertices) < 18:
            raise ValueError(("No glyph", ch))
        lo, hi = [Vector([f(v.co[i] for v in mesh.vertices) for i in range(3)]) for f in (min, max)]
        width, height, depth = hi - lo
        scale = min(max_w / width, max_h / height)
        name = profile + ".%02d." % n + ch
        mesh.name = name
        for v in mesh.vertices:
            v.co = (v.co - (hi + lo) * 0.5) * scale
        mesh.update()
        solid(name, mesh, "sign_gold", (x, y - depth * scale * 0.5, z), (pi / 2, 0, 0))

    folder = Path(os.environ.get("SCAU_FONT_DIR", Path(os.environ.get("WINDIR", ".")) / "Fonts"))
    for profile, file, chars in [
        ("School", "simkai.ttf", "华南农业大学"),
        ("Gate", "simhei.ttf", "西门"),
    ]:
        variable = "WUSHAN_" + Path(file).stem.upper()
        path = Path(os.environ.get(variable, folder / file)).expanduser()
        if not path.is_file():
            raise FileNotFoundError(f"Set {variable} to a local CJK font file for {file}.")
        font = D.fonts.load(str(path))
        for n, ch in enumerate(chars):
            if profile == "School":
                plaque(profile, font, n, ch, -6.6, -0.58, 5.04 - n * 0.77, 0.58, 0.597)
            else:
                plaque(profile, font, n, ch, 8.45 + 0.68 * n, 0.823, 1.333, 0.582, 0.586)
        D.fonts.remove(font, do_unlink=True)
    models = {}
    for i, (x, y0, y1, z0, z1) in enumerate(plates):
        key = round(y1 - y0, 5), round(z1 - z0, 5)
        if key not in models:
            curve = D.curves.new("RicePattern", "CURVE")
            curve.dimensions = "2D"
            curve.fill_mode = "BOTH"
            curve.extrude = 0.011
            for n, ring in enumerate(rice_pattern(*key)):
                if n and sum(x * Y - y * X for (x, y), (X, Y) in zip(ring, ring[1:] + ring[:1])) > 0:
                    ring.reverse()
                sp = curve.splines.new("POLY")
                sp.points.add(len(ring) - 1)
                for p, (u, v) in zip(sp.points, ring):
                    p.co = (u, v, 0.0, 1.0)
                sp.use_cyclic_u = True
            me = from_curve(curve)
            me.name = "Rice screen · Solid"
            me.transform(Matrix(((0, 0, -1), (-1, 0, 0), (0, 1, 0))).to_4x4())
            me.update()
            assert len(me.vertices) > 1000
            area = sum(p.area for p in me.polygons if p.normal.x < -0.999)
            stats["rice_open_fraction"] = round(1 - area / (key[0] * key[1]), 3)
            if not 0.03 < stats["rice_open_fraction"] < 0.52:
                raise ValueError(stats)
            models[key] = me
        solid("RiceCut.%02d" % i, models[key], "rust_screen", (x + 0.011, (y0 + y1) * 0.5, z0))
    stats["glyphs"] = 8
    stats["panels"] = len(plates)

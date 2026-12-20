# SPDX-License-Identifier: GPL-3.0-only
"""Convert legends to outlines and project into the curved body profiles."""

import bpy as b
from mathutils import Vector
from pathlib import Path
import coach

D = b.data


def resolve_font(filename):
    """Allow per-face overrides on systems without the Windows CJK font directory."""
    import os

    variable = "WUSHAN_" + Path(filename).stem.upper()
    font = os.environ.get(variable)
    path = (
        Path(font).expanduser()
        if font
        else Path(os.environ.get("WINDIR", "C:/Windows")) / "Fonts" / filename
    )
    if not path.is_file():
        raise FileNotFoundError(f"Set {variable} to a local CJK font file for {filename}.")
    return path


def typeset(bus, post, get, station):
    fonts = {}

    def legend(
        parent, name, text, centre, width, height, key, mode="plain", script="simhei.ttf", slant=0
    ):
        if script not in fonts:
            fonts[script] = D.fonts.load(str(resolve_font(script)))
        cv = D.curves.new("Label", "FONT")
        cv.body = text
        cv.font = fonts[script]
        cv.size = 1
        cv.align_x = "CENTER"
        cv.align_y = "CENTER"
        cv.resolution_u = 4
        cv.extrude = 0.006
        cv.shear = slant
        obj = D.objects.new(name, cv)
        coll = parent.users_collection[0]
        coll.objects.link(obj)
        b.context.view_layer.update()
        graph = b.context.evaluated_depsgraph_get()
        me = D.meshes.new_from_object(obj.evaluated_get(graph), depsgraph=graph)
        D.objects.remove(obj, do_unlink=True)
        D.curves.remove(cv, do_unlink=True)
        lo, hi = [Vector([f(v.co[i] for v in me.vertices) for i in range(3)]) for f in (min, max)]
        assert min(hi.x - lo.x, hi.y - lo.y) > 0
        s = min(width / (hi.x - lo.x), height / (hi.y - lo.y))
        x, y, z = centre
        for v in me.vertices:
            a, h, d = (v.co - (hi + lo) * 0.5) * s
            u = x + a
            w = z + h
            if mode == "glass":
                v.co = (u, coach.front(u, w) - y - d, w)
            elif mode == "inside":
                v.co = (x - a, coach.front(x - a, w) + y + d, w)
            elif mode == "cowl":
                v.co = (u, coach.nose(u, w) - y - d, w)
            elif mode == "back":
                v.co = (x - a, y + d, w)
            else:
                v.co = (u, y - d, w)
        me.name = name
        me.update()
        ob = D.objects.new(name, me)
        ob.parent = parent
        coll.objects.link(ob)
        me.materials.append(get(key))

    def glyph(t, x, y, z, w, h, k="minibus_ivory", mode="glass", slant=0, script="simhei.ttf"):
        legend(bus, "Line4." + t, t, (x, y, z), w, h, k, mode, script, slant)

    glyph("紫荆小巴", 0, 0.012, 1.845, 0.635, 0.111, slant=0.23)
    glyph("紫荆小巴", 0, 0.010, 0.559, 0.493, 0.104, "minibus_text", "cowl")
    glyph("8", -0.58, 0.011, 0.978, 0.046, 0.070)
    for text, z, width in (
        ("紫荆小巴收费标准", 1.767, 0.225),
        ("校内师生员工：1元/人·次", 1.705, 0.365),
        ("校 外 乘 客：2元/人·次", 1.651, 0.354),
    ):
        glyph(text, -0.423, 0.015, z, width, 0.027, "fare_cream", "inside")
    glyph("4  泰山线", 0.215, 2.393, 1.905, 0.385, 0.065, mode="back")
    glyph("紫荆小巴", 0.215, 2.393, 1.840, 0.365, 0.037, mode="back")
    glyph("华南农业大学", -0.220, 2.388, 1.906, 0.383, 0.052, "minibus_text", "back", script="simkai.ttf")
    glyph("TAISHAN  /  04", -0.220, 2.388, 1.846, 0.350, 0.027, "minibus_text", "back")
    for i, (t, loc, w, h, k) in enumerate(station.TEXTS):
        legend(post, "Stop.Label.%02d" % i, t, loc, w, h, k)
    for font in fonts.values():
        D.fonts.remove(font, do_unlink=True)

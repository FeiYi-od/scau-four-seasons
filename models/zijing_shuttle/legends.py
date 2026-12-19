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

    glyph("4", -0.551, 0.0135, 1.83, 0.114, 0.147, slant=0.10)
    glyph("泰山线", -0.252, 0.0126, 1.83, 0.439, 0.107, slant=0.085)
    glyph("华南农业大学", 0.320, 0.0124, 1.851, 0.533, 0.068, slant=0.12, script="simkai.ttf")
    glyph("SOUTH CHINA AGRICULTURAL UNIVERSITY", 0.319, 0.0124, 1.787, 0.515, 0.026)
    glyph("紫荆小巴", 0, 0.010, 0.559, 0.493, 0.104, "minibus_text", "cowl")
    glyph("2", -0.548, 0.011, 0.947, 0.043, 0.058, "minibus_ink")
    glyph("4  泰山线", 0.215, 2.393, 1.905, 0.385, 0.065, mode="back")
    glyph("紫荆小巴", 0.215, 2.393, 1.840, 0.365, 0.037, mode="back")
    glyph("华南农业大学", -0.220, 2.388, 1.906, 0.383, 0.052, "minibus_text", "back", script="simkai.ttf")
    glyph("TAISHAN  /  04", -0.220, 2.388, 1.846, 0.350, 0.027, "minibus_text", "back")
    for i, (t, loc, w, h, k) in enumerate(station.TEXTS):
        legend(post, "Stop.Label.%02d" % i, t, loc, w, h, k)
    for font in fonts.values():
        D.fonts.remove(font, do_unlink=True)

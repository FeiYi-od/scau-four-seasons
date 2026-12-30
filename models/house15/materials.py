# SPDX-License-Identifier: GPL-3.0-only
"""Texture-free PBR materials with local metric brick bonds and stonework."""

import bpy
from mathutils import Color

palette = {
    "brick": "#b55338",
    "brick_dark": "#913d2c",
    "brick_light": "#c76b47",
    "mortar": "#b4a599",
    "stone": "#817b6b",
    "stone_dark": "#685e56",
    "granite": "#ada69e",
    "stair": "#c2bdb5",
    "plaster": "#e7d9be",
    "ivory": "#f9eccf",
    "roof": ("#257563", 0.32, 0.06),
    "roof_light": ("#388371", 0.28, 0.04),
    "roof_dark": ("#145346", 0.32, 0.08),
    "wood": "#874d2e",
    "wood_dark": "#492622",
    "red": ("#913733", 0.45, 0.04),
    "metal": ("#605d52", 0.33, 0.44),
    "black": "#292a28",
    "glass": ("#243633", 0.103, 0.38),
    "glass_dark": ("#132521", 0.13, 0.30),
    "shadow": "#130f13",
    "gold": ("#b48a41", 0.31, 0.76),
    "leaf": "#4b742c",
    "leaf_light": "#799434",
    "flower": "#e94535",
    "earth": "#544230",
    "grass": "#617734",
    "water": ("#1f5859", 0.14, 0.15),
    "asphalt": "#757676",
    "bark": "#624c37",
}


def color(hex_code, scale=1):
    rgb = Color(tuple(int(hex_code[i : i + 2], 16) / 255 for i in (1, 3, 5))).from_srgb_to_scene_linear()
    return (*[min(1, v * scale) for v in rgb], 1)


def material(key, custom, simple=False):
    code = custom[key] if key in custom else palette[key]
    col, rough, metal = (code, 0.70, 0.0) if isinstance(code, str) else code
    mat = bpy.data.materials.new(key + (".GLB" if simple else ""))
    mat.diffuse_color = color(col)
    mat.roughness = rough
    mat.metallic = metal
    if not mat.node_tree:
        mat.use_nodes = True
    tree = mat.node_tree
    bs = tree.nodes.get("Principled BSDF")
    bs.inputs["Base Color"].default_value = mat.diffuse_color
    bs.inputs["Roughness"].default_value = rough
    bs.inputs["Metallic"].default_value = metal
    if simple:
        return mat
    if key.startswith("glass"):
        bs.inputs["Coat Weight"].default_value = 0.77
        bs.inputs["Coat Roughness"].default_value = 0.09
        bs.inputs["IOR"].default_value = 1.55
    if key.startswith("roof"):
        bs.inputs["Coat Weight"].default_value = 0.30

    def node(kind, x, y):
        n = tree.nodes.new("ShaderNode" + kind)
        n.location = x, y
        return n

    def link(a, out, b, inp):
        tree.links.new(a.outputs[out], b.inputs[inp])

    def bump(src, sock, strength, dist):
        n = node("Bump", -225, -300)
        n.inputs["Strength"].default_value = strength
        n.inputs["Distance"].default_value = dist
        link(src, sock, n, "Height")
        link(n, "Normal", bs, "Normal")

    def noise(coord, scale, x=-960, y=-500):
        n = node("TexNoise", x, y)
        n.inputs["Scale"].default_value = scale
        n.inputs["Detail"].default_value = 3
        n.inputs["Roughness"].default_value = 0.62
        link(coord, "Object", n, "Vector")
        return n

    if key.startswith(("roof", "glass")) or key in ("wood", "wood_dark"):
        tc = node("TexCoord", -1490, 70)
        if key in ("wood", "wood_dark"):
            vec = node("VectorMath", -1220, 90)
            vec.operation = "MULTIPLY"
            vec.inputs[1].default_value = (1, 12, 17)
            link(tc, "Object", vec, 0)
            grain = node("TexNoise", -1000, 80)
            grain.inputs["Scale"].default_value = 3.9
            grain.inputs["Detail"].default_value = 3
            link(vec, 0, grain, "Vector")
            ramp = node("ValToRGB", -630, 170)
            for e, tone, pos in zip(ramp.color_ramp.elements, (0.55, 1.3), (0.3, 0.7)):
                e.position = pos
                e.color = color(col, tone)
            link(grain, 0, ramp, 0)
            link(ramp, 0, bs, "Base Color")
            bump(grain, "Fac", 0.22, 0.002)
        else:
            glazed = key.startswith("glass")
            grain = noise(tc, 1.7 if glazed else 29, -1050, 60)
            roughmap = node("MapRange", -700, 130)
            roughmap.inputs["To Min"].default_value = 0.042 if glazed else 0.16
            roughmap.inputs["To Max"].default_value = 0.17 if glazed else 0.48
            link(grain, 0, roughmap, 0)
            link(roughmap, 0, bs, "Roughness")
            bump(grain, "Fac", 0.16 if glazed else 0.31, 0.004 if glazed else 0.0015)
    elif key.startswith("brick") or key in ("stone", "stone_dark"):
        tc = node("TexCoord", -1640, 100)
        split = node("SeparateXYZ", -1420, 100)
        link(tc, "Object", split, "Vector")
        add = node("Math", -1220, 140)
        add.operation = "ADD"
        link(split, "X", add, 0)
        link(split, "Y", add, 1)
        proj = node("CombineXYZ", -1000, 140)
        link(add, 0, proj, "X")
        link(split, "Z", proj, "Y")
        if key.startswith("brick"):
            br = node("TexBrick", -750, 170)
            link(proj, 0, br, "Vector")
            br.offset = 0.5
            br.offset_frequency = 2
            for f, v in [
                ("Color1", color(col, 0.79)),
                ("Color2", color(col, 1.18)),
                ("Mortar", color("#b38064", 0.73)),
                ("Scale", 1.0),
                ("Mortar Size", 0.0035),
                ("Mortar Smooth", 0.4),
                ("Brick Width", 0.245),
                ("Row Height", 0.067),
            ]:
                br.inputs[f].default_value = v
            tex = noise(tc, 37, -755, -350)
            mix = node("MixRGB", -430, 100)
            mix.blend_type = "MULTIPLY"
            mix.inputs[0].default_value = 0.22
            link(br, "Color", mix, 1)
            link(tex, "Fac", mix, 2)
            link(mix, 0, bs, "Base Color")
            bump(br, "Fac", 0.34, 0.002)
        else:
            stone = node("TexVoronoi", -810, 60)
            stone.voronoi_dimensions = "2D"
            stone.feature = "F1"
            stone.inputs["Scale"].default_value = 4.65
            link(proj, 0, stone, "Vector")
            edge = node("TexVoronoi", -810, -385)
            edge.voronoi_dimensions = "2D"
            edge.feature = "DISTANCE_TO_EDGE"
            edge.inputs["Scale"].default_value = 4.65
            link(proj, 0, edge, "Vector")
            weather = noise(tc, 7, -1240, -570)
            distort = node("VectorMath", -1000, -250)
            distort.operation = "SCALE"
            distort.inputs["Scale"].default_value = 0.12
            link(weather, "Color", distort, 0)
            shift = node("VectorMath", -980, -20)
            shift.operation = "ADD"
            link(proj, 0, shift, 0)
            link(distort, 0, shift, 1)
            link(shift, 0, edge, "Vector")
            link(shift, 0, stone, "Vector")
            gray = node("RGBToBW", -588, 190)
            link(stone, "Color", gray, "Color")
            ramp = node("ValToRGB", -409, 245)
            ramp.color_ramp.elements[0].color = color(col, 0.50)
            ramp.color_ramp.elements[1].color = color(col, 1.75)
            link(gray, 0, ramp, 0)
            lines = node("Math", -565, -210)
            lines.operation = "MULTIPLY"
            lines.use_clamp = True
            lines.inputs[1].default_value = 23
            link(edge, "Distance", lines, 0)
            mix = node("MixRGB", -300, 20)
            link(lines, 0, mix, 0)
            mix.inputs[1].default_value = color("#4d453b")
            link(ramp, 0, mix, 2)
            grain = noise(tc, 26, -815, -705)
            blend = node("MixRGB", -213, 133)
            blend.blend_type = "MULTIPLY"
            blend.inputs[0].default_value = 0.53
            link(mix, 0, blend, 1)
            link(grain, "Fac", blend, 2)
            link(blend, 0, bs, "Base Color")
            coarse = node("Bump", -244, -535)
            link(grain, "Fac", coarse, "Height")
            coarse.inputs["Distance"].default_value = 0.026
            coarse.inputs["Strength"].default_value = 0.57
            bump(lines, 0, 0.65, 0.019)
            link(coarse, 0, bs.inputs["Normal"].links[0].from_node, "Normal")
    elif key in (
        "grass",
        "water",
        "asphalt",
        "granite",
        "stair",
        "plaster",
        "bark",
        "gum14",
        "trunk_lime14",
        "l_tile",
        "l_gravel",
        "l_warm",
        "l_pale",
    ):
        co = node("TexCoord", -1300, 150)
        n = noise(co, {"grass": 0.8, "water": 2.5, "asphalt": 5, "bark": 6}.get(key, 13), -1010, 150)
        ramp = node("ValToRGB", -610, 150)
        for i, (val, pos) in enumerate(
            zip((0.56, 1.35) if key in ("grass", "water", "bark") else (0.76, 1.1), (0.26, 0.78))
        ):
            ramp.color_ramp.elements[i].color = color(col, val)
            ramp.color_ramp.elements[i].position = pos
        link(n, "Fac", ramp, 0)
        link(ramp, "Color", bs, "Base Color")
        t = noise(co, {"grass": 28, "water": 2.6, "asphalt": 70, "bark": 25}.get(key, 66), -910, -300)
        if key in ("bark", "gum14", "trunk_lime14"):
            stretch = node("VectorMath", -1200, -510)
            stretch.operation = "MULTIPLY"
            stretch.inputs[1].default_value = (1.91, 1.91, 0.23)
            link(co, "Object", stretch, 0)
            link(stretch, 0, n, "Vector")
            link(stretch, 0, t, "Vector")
            ramp.color_ramp.elements[0].color = color(col, 0.29)
            ramp.color_ramp.elements[1].color = color(col, 1.41)
            bump(t, "Fac", 0.45, 0.035)
        if key == "water":
            vec = node("VectorMath", -1190, -285)
            vec.operation = "MULTIPLY"
            vec.inputs[1].default_value = (1.6, 6.3, 1.0)
            link(co, "Object", vec, 0)
            link(vec, 0, t, "Vector")
            bs.inputs["Coat Weight"].default_value = 0.46
            bs.inputs["Coat Roughness"].default_value = 0.08
        bump(
            t,
            "Fac",
            0.31 if key != "water" else 0.17,
            {"water": 0.022, "grass": 0.09, "asphalt": 0.018, "bark": 0.05}.get(key, 0.009),
        )
    return mat

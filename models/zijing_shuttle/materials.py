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
    rgb = Color(
        tuple(int(hex_code[i : i + 2], 16) / 255 for i in (1, 3, 5))
    ).from_srgb_to_scene_linear()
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
    if key.startswith("glow_"):
        tint = "#ffb560" if "rice" in key or "warm" in key or "slit" in key else col
        bs.inputs["Emission Color"].default_value = color(tint)
        bs.inputs["Emission Strength"].default_value = 0.16 if "rice" not in key else 0.015
    if key in ("shuttle_glass", "shuttle_vinyl", "shuttle_tint", "lens_clear"):
        bs.inputs["Alpha"].default_value = 0.30 if simple else 0.29
        bs.inputs["Coat Weight"].default_value = 0.53
        bs.inputs["Coat Roughness"].default_value = 0.055
        mat.surface_render_method = "DITHERED"
        mat.diffuse_color = (*mat.diffuse_color[:3], 0.30)
        if key != "shuttle_glass":
            alpha = {"shuttle_vinyl": 0.16, "shuttle_tint": 0.29, "lens_clear": 0.074}[key]
            bs.inputs["Alpha"].default_value = alpha
            mat.diffuse_color = (*mat.diffuse_color[:3], alpha)
    if key in (
        "minibus_white",
        "wheel_fibreglass",
        "minibus_trim",
        "minibus_amber",
        "minibus_red",
        "minibus_lens",
        "seat_box",
    ):
        bs.inputs["Coat Weight"].default_value = 0.55
        bs.inputs["Coat Roughness"].default_value = 0.13
    if key in ("minibus_teal", "minibus_text"):
        bs.inputs["Specular IOR Level"].default_value = 0.09
    if simple:
        return mat
    if key == "glass_e_blue":
        bs.inputs["Transmission Weight"].default_value = 0.29
        bs.inputs["IOR"].default_value = 1.45
    if key.startswith("Foliage_"):
        bs.inputs["Sheen Weight"].default_value = 0.07
    if key.startswith("glass"):
        bs.inputs["Coat Weight"].default_value = 0.30 if key == "glass_e_blue" else 0.61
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
        n.inputs["Roughness"].default_value = 0.65
        link(coord, "Object", n, "Vector")
        return n

    if key.startswith(
        (
            "seat_",
            "wheel_",
            "site_red",
            "site_tactile",
            "site_chalk",
            "site_wash",
            "site_road",
            "site_sideband",
            "site_amber",
            "site_sand",
            "site_curb",
            "site_border",
            "site_warmgrey",
            "site_coolgrey",
            "minibus_safety",
            "station_blue",
        )
    ):
        # Metric surface finish: different grain for vinyl, rubber, cast
        # metal, and weathered road paint. Dimensions are in metres.
        details = {
            "seat_charcoal": (690, 0.11, 0.00028, 0.92, 1.075),
            "seat_welt": (480, 0.13, 0.00029, 0.91, 1.08),
            "seat_rubber": (530, 0.16, 0.00037, 0.89, 1.13),
            "seat_webbing": (840, 0.19, 0.00026, 0.83, 1.13),
            "seat_trim": (440, 0.15, 0.00031, 0.95, 1.025),
            "wheel_rubber": (260, 0.18, 0.00056, 0.94, 1.075),
            "wheel_tread": (220, 0.12, 0.00042, 0.91, 1.12),
            "site_wash": (38, 0.58, 0.023, 0.67, 1.06),
            "site_chalk": (38, 0.49, 0.019, 0.66, 1.07),
            "site_sand": (48, 0.76, 0.024, 0.42, 1.22),
            "minibus_safety": (680, 0.18, 0.00029, 0.83, 1.11),
            "station_blue": (305, 0.12, 0.00045, 0.94, 1.03),
        }
        params = details.get(key, (90, 0.43, 0.006, 0.61, 1.13) if key.startswith("site_") else None)
        if params:
            f, strength, dist, low, high = params
            tc = node("TexCoord", -1310, 35)
            grain = noise(tc, f, -930, 50)
            ramp = node("ValToRGB", -470, 100)
            for e, val, pos in zip(ramp.color_ramp.elements, (low, high), (0.26, 0.78)):
                e.color = color(col, val)
                e.position = pos
            link(grain, "Fac", ramp, 0)
            link(ramp, "Color", bs, "Base Color")
            bump(grain, "Fac", strength, dist)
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
                ("Mortar", color("#c8b7a6", 0.87)),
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
            bump(br, "Fac", 0.6, 0.004)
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
    elif key.startswith(("rust_", "paver_", "facade_", "e_ceramic")) or key in (
        "concrete",
        "grass",
        "water",
        "asphalt",
        "granite",
        "stair",
        "plaster",
        "bark",
        "l_tile",
        "l_gravel",
        "l_warm",
        "l_pale",
    ):
        co = node("TexCoord", -1300, 150)
        rust = key.startswith("rust_")
        n = noise(
            co,
            3.4 if rust else {"grass": 0.8, "water": 2.5, "asphalt": 5, "bark": 6}.get(key, 13),
            -1010,
            150,
        )
        ramp = node("ValToRGB", -610, 150)
        for i, (val, pos) in enumerate(
            zip(
                (0.54, 1.42)
                if rust
                else (0.56, 1.35)
                if key in ("grass", "water", "bark")
                else (0.76, 1.1),
                (0.26, 0.78),
            )
        ):
            ramp.color_ramp.elements[i].color = color(col, val)
            ramp.color_ramp.elements[i].position = pos
        link(n, "Fac", ramp, 0)
        link(ramp, "Color", bs, "Base Color")
        t = noise(co, {"grass": 28, "water": 4, "asphalt": 165, "bark": 25}.get(key, 66), -910, -300)
        bump(
            t,
            "Fac",
            0.31 if key != "water" else 0.17,
            {"water": 0.075, "grass": 0.09, "asphalt": 0.009, "bark": 0.05}.get(key, 0.009),
        )
    return mat

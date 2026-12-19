# SPDX-License-Identifier: GPL-3.0-only
"""Loaded by build.py before saving. Shader details for exterior materials."""

import bpy

changed = {}


def rgb(code):
    return tuple(((int(code[i : i + 2], 16) / 255 + 0.055) / 1.055) ** 2.4 for i in (0, 2, 4)) + (1.0,)


def setup(m, category):
    global tree, shader, co
    tree = m.node_tree
    shader = next(n for n in tree.nodes if n.type == "BSDF_PRINCIPLED")
    out = next(n for n in tree.nodes if n.type == "OUTPUT_MATERIAL")
    for n in list(tree.nodes):
        if n not in (shader, out):
            tree.nodes.remove(n)
    shader.location = (300, 260)
    out.location = (665, 260)
    shader.width = 270
    shader.label = category
    co = node("TexCoord", "米制局部坐标", -1340, 180).outputs["Object"]
    m["surface_study"] = category
    changed[m.name] = category


def node(kind, label, x, y):
    n = tree.nodes.new("ShaderNode" + kind)
    n.location = (x, y)
    n.width = 188
    n.label = label
    return n


def link(a, b):
    tree.links.new(a, b)


def prop(key, v):
    shader.inputs[key].default_value = v


def noise(title, scale, y, detail=3.5):
    n = node("TexNoise", title, -1060, y)
    n.inputs["Scale"].default_value = scale
    n.inputs["Detail"].default_value = detail
    n.inputs["Roughness"].default_value = 0.62
    link(co, n.inputs["Vector"])
    return n.outputs["Fac"]


def ramp(title, source, a, b, x, y, lo=0.22, hi=0.78):
    n = node("ValToRGB", title, x, y)
    n.width = 232
    n.color_ramp.interpolation = "EASE"
    for e, c, t in zip(n.color_ramp.elements, [a, b], [lo, hi]):
        e.position = t
        e.color = c
    link(source, n.inputs[0])
    return n.outputs[0]


def mix(a, b, blend, k, label, x, y):
    n = node("MixRGB", label, x, y)
    n.blend_type = blend
    n.inputs[0].default_value = k
    link(a, n.inputs[1])
    link(b, n.inputs[2])
    return n.outputs[0]


def bump(source, distance, strength):
    n = node("Bump", "微表面 · 无几何位移", -24, -340)
    n.inputs["Strength"].default_value = strength
    n.inputs["Distance"].default_value = distance
    link(source, n.inputs["Height"])
    link(n.outputs["Normal"], shader.inputs["Normal"])


def rough(source, lo, hi):
    r = ramp("粗糙度变化", source, (lo, lo, lo, 1), (hi, hi, hi, 1), -372, -113)
    link(r, shader.inputs["Roughness"])


def surface(m, title, base, variation, scale, fine, relief, rmin, rmax, tiles=None):
    setup(m, title)
    clr = rgb(base) if base else tuple(m.diffuse_color)

    def shade(value):
        return tuple(min(1.0, i * value) for i in clr[:3]) + (1.0,)

    broad = noise("自然色差", scale, 530, 4.5)
    small = noise("骨料与微孔", fine, -90, 2.6)
    col = ramp("底色范围", broad, shade(1 - variation), shade(1 + variation), -790, 530)
    grain = ramp("颗粒色差", small, (0.39, 0.405, 0.425, 1), (0.98, 0.98, 0.97, 1), -790, -98)
    amount = 0.24 if title.startswith("沥青") else 0.13
    col = mix(col, grain, "MULTIPLY", amount, "细部色泽", -508, 494)
    rough(small, rmin, rmax)
    if tiles:
        # Secondary pattern only on paving. Existing facade and plaza joints are geometry.
        w, h, g = tiles
        t = node("TexBrick", "错缝铺砖 · 单位米", -790, -466)
        t.offset = 0.5
        t.offset_frequency = 2
        for k, v in [
            ("Scale", 1.0),
            ("Brick Width", w),
            ("Row Height", h),
            ("Mortar Size", g),
            ("Mortar Smooth", 0.41),
            ("Color1", (0.90, 0.89, 0.865, 1)),
            ("Color2", (1, 1, 1, 1)),
            ("Mortar", (0.46, 0.47, 0.48, 1)),
        ]:
            t.inputs[k].default_value = v
        link(co, t.inputs["Vector"])
        col = mix(col, t.outputs["Color"], "MULTIPLY", 0.75, "石板与勾缝", -184, 488)
        small = mix(small, t.outputs["Fac"], "SUBTRACT", 0.75, "凹入灰缝", -331, -548)
    link(col, shader.inputs["Base Color"])
    bump(small, relief, 0.33)


def glazing(m, opaque):
    setup(m, "青灰色低反射窗" if opaque else "通透夹层玻璃")
    # Keep the original alpha, including opaque infill behind closed windows.
    prop("Metallic", 0.08 if opaque else 0.015)
    prop("IOR", 1.46)
    prop("Specular IOR Level", 0.31 if opaque else 0.23)
    prop("Coat Weight", 0.09 if opaque else 0.035)
    prop("Coat Roughness", 0.19)
    haze = noise("轻微反射变化", 0.56, 175, 2.1)
    rough(haze, 0.135, 0.205)
    if opaque:
        base = tuple(m.diffuse_color)
        col = tuple(0.80 * x for x in base[:3]) + (1.0,)
        glint = tuple(x * 1.10 for x in base[:3]) + (1.0,)
        f = node("LayerWeight", "掠射角反光", -1058, 480)
        f.inputs["Blend"].default_value = 0.34
        c = ramp("低反射玻璃 · 保持八种窗色", f.outputs["Facing"], col, glint, -654, 440, 0.03, 0.90)
        link(c, shader.inputs["Base Color"])


def metal(m):
    setup(m, "缎面金属与粉末喷涂")
    if m.name == "steel":
        prop("Metallic", 0.87)
    else:
        prop("Metallic", 0.55)
    prop("Specular IOR Level", 0.42)
    fine = noise("金属微纹", 126, 95, 2.0)
    rough(fine, 0.23 if m.name == "steel" else 0.29, 0.44)
    bump(fine, 0.00015, 0.15)


def apply():
    for m in list(bpy.data.materials):
        if not m.users or not m.node_tree:
            continue
        k = m.name
        if k in {"stone" + str(i) for i in range(6)}:
            surface(m, "浅米花岗岩 · 独立板缝", None, 0.072, 2.06, 136, 0.00066, 0.39, 0.56)
        elif k in {"shadow", "courtJoint"}:
            surface(m, "嵌缝砂浆", "787c7d" if k == "shadow" else "838481", 0.115, 6, 96, 0.00084, 0.74, 0.89)
        elif k in {"asphalt", "schoolRd", "rut"}:
            surface(
                m,
                "沥青 · 地面骨料",
                {"asphalt": "484d52", "schoolRd": "5c6065", "rut": "373d41"}[k],
                0.34,
                0.29,
                61,
                0.0029,
                0.66,
                0.92,
            )
        elif k in {"lawn", "green"}:
            surface(
                m, "草地 · 深浅斑块", "789442" if k == "lawn" else "648039", 0.44, 0.45, 43, 0.0105, 0.76, 0.96
            )
        elif k in {"floor", "ground", "plinth", "brick", "setts"}:
            pattern = {"brick": (0.30, 0.15, 0.0019), "setts": (0.4, 0.2, 0.0024)}.get(k)
            surface(
                m,
                "铺石 · 火烧面" if pattern else "细磨石材",
                None,
                0.135,
                1.62,
                81,
                0.00145,
                0.48,
                0.79,
                pattern,
            )
        elif k in {"glass" + str(i) for i in range(8)} | {"tint", "pane"}:
            glazing(m, k.startswith("glass"))
        elif k in {"steel", "frame", "grill", "vent", "SITE_院区 / 金属", "SITE_院区 / 棚架"}:
            metal(m)

    assert len(changed) >= 26, changed

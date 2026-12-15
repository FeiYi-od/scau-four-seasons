# SPDX-License-Identifier: GPL-3.0-only
"""程序化材质。使用 mat("oak") 或 mat("#bd8151")，几何尺寸以米为单位。

spec 的字段依次为 sRGB 色值、粗糙度、金属度、纹理类型和强度。
同一工程内重复调用返回同一材质，独立修改时请先 copy()。
"""

import bpy as b

D = b.data


def color(v):
    if not isinstance(v, str):
        return tuple(v)

    def lin(i):
        a = int(v[i : i + 2], 16) / 255.0
        return ((a + 0.055) / 1.055) ** 2.4 if a > 0.04045 else a / 12.92

    return tuple(map(lin, (0, 2, 4)))


def col4(c):
    return color(c) + (1.0,)


# sRGB, roughness, metalness, grain, intensity
spec = {
    "chalk": ("eee9dc", 0.81, 0, "mineral", 0.12),
    "stone": ("b0aa9f", 0.58, 0, "terrazzo", 0.19),
    "slate": ("535a60", 0.56, 0, "mineral", 0.15),
    "grey": ("a19f96", 0.65, 0, "cement", 0.15),
    "concrete": ("9da09b", 0.81, 0, "cement", 0.25),
    "shell": ("eeeae1", 0.65, 0, "stucco", 0.13),
    "wall": ("e4e0d7", 0.79, 0, "mineral", 0.115),
    "mottle": ("d3cbbb", 0.81, 0, "stucco", 0.19),
    "rail": ("978e7c", 0.38, 0.47, "grain", 0.13),
    "glass": ("8ca8b2", 0.05, 0, "glass", 0.92),
    "lowe": ("709292", 0.08, 0, "glass", 0.78),
    "glass2": ("8d9893", 0.045, 0, "glass", 0.70),
    "mesh": ("3e423f", 0.52, 0.57),
    "sash": ("43494a", 0.38, 0.51, "grain", 0.12),
    "alu": ("a9aca9", 0.37, 0.62, "grain", 0.09),
    "ss": ("b6b7b6", 0.29, 0.85, "grain", 0.12),
    "chrome": ("b2b0af", 0.19, 0.92),
    "rim": ("bdb9af", 0.46, 0.31, "grain", 0.08),
    "milk": ("e4e2df", 0.45, 0.03, "grain", 0.065),
    "shellblue": ("8da6b8", 0.78, 0, "stucco", 0.18),
    "mossblue": ("558482", 0.77, 0, "stucco", 0.18),
    "terrace": ("d3cec0", 0.43, 0, "terrazzo", 0.105),
    "pavement": ("958e84", 0.75, 0, "terrazzo", 0.19),
    "gold": ("da9d26", 0.58, 0, "stucco", 0.16),
    "ochre": ("e6aa3a", 0.52, 0.025, "grain", 0.09),
    "grout": ("817d76", 0.74),
    "tar": ("383730", 0.87),
    "floor": ("d5c6b0", 0.44, 0, "terrazzo", 0.13),
    "ivory": ("e8e7df", 0.54, 0, "grain", 0.12),
    "beige": ("c4bca7", 0.57, 0, "grain", 0.2),
    "gravel": ("6e675e", 0.97, 0, "terrazzo", 0.29),
    "rubber": ("28272a", 0.72, 0, "grain", 0.15),
    "black": ("171a20", 0.41, 0.02, "grain", 0.13),
    "graphite": ("37393d", 0.38, 0.21, "grain", 0.15),
    "ink": ("17252b", 0.72),
    "red": ("ae4133", 0.44, 0.07),
    "blue": ("273d52", 0.63),
    "sea": ("166962", 0.51, 0.04),
    "seal": ("814334", 0.65),
    "jade": ("b7ce73", 0.67),
    "amber": ("ed733f", 0.51, 0.03),
    "tape": ("e7c456", 0.7),
    "board": ("344a41", 0.84, 0, "board", 0.34),
    "wood": ("bd8151", 0.45, 0.02, "wood", 0.28),
    "ply": ("cb9665", 0.38, 0, "wood", 0.235),
    "beech": ("d29b68", 0.49, 0.018, "wood", 0.225),
    "oak": ("ba7744", 0.47, 0, "wood", 0.30),
    "bamboo": ("d8af80", 0.54, 0, "wood", 0.19),
    "walnut": ("704330", 0.48, 0, "wood", 0.31),
    "redwood": ("865244", 0.51, 0, "wood", 0.2),
    "dust": ("847058", 0.68, 0, "grain", 0.19),
    "paper": ("e3dfce", 0.85, 0, "mineral", 0.07),
    "post": ("cde281", 0.89, 0, "mineral", 0.065),
    "screen": ("ecebe8", 0.86),
    "darkled": ("172a32", 0.24, 0.06, "emit", 0.92),
    "cyan": ("72dacc", 0.46, 0, "emit", 1.1),
    "ice": ("b4d2df", 0.58, 0, "emit", 1.32),
    "code": ("efdbb5", 0.55, 0, "emit", 1.45),
    "on": ("ebf8ee", 0.5, 0, "emit", 1.72),
    "mic": ("1c2025", 0.64, 0.16, "grain", 0.34),
    "blueink": ("134056", 0.61),
    "greenled": ("9bff8c", 0.28, 0, "emit", 2.75),
    "safety": ("147559", 0.52, 0, "emit", 0.72),
    "bulb": ("fff4df", 0.38, 0, "emit", 8.5),
    "strip": ("fff9e8", 0.38, 0, "emit", 4.8),
    "daylight": ("d7efff", 0.42, 0, "emit", 4.6),
    "curtain": ("a8a896", 0.97, 0, "cloth", 0.18),
    "navy": ("253950", 0.86, 0, "cloth", 0.19),
    "woven": ("657871", 0.83, 0, "cloth", 0.25),
    "orange": ("b5572e", 0.53, 0, "grain", 0.115),
    "drape": ("968d7a", 0.95, 0, "cloth", 0.17),
    "linen": ("b2a793", 0.95, 0, "cloth", 0.23),
    "teal": ("23645f", 0.38, 0.24, "grain", 0.135),
    "brass": ("ab8c56", 0.32, 0.64, "grain", 0.08),
    "rivet": ("777a77", 0.28, 0.69),
    "logo": ("dedbd3", 0.45, 0.26),
    "tile": ("bdafa0", 0.48, 0, "terrazzo", 0.098),
    "silk": ("e3d9cb", 0.67),
    "metalwhite": ("d0cec6", 0.48, 0.32, "grain", 0.12),
    "acunit": ("d4cec0", 0.47, 0.13, "grain", 0.19),
    "gutter": ("8f938e", 0.5, 0.56, "grain", 0.17),
    "slit": ("161c23", 0.82),
    "shale": ("586773", 0.41, 0.32, "grain", 0.15),
}
cache = {}


def cached(k):
    m = cache.get(k)
    if m is not None:
        try:
            if D.materials.get(m.name) == m:
                return m
        except ReferenceError:
            pass
        cache.pop(k, None)


def mat(k):
    if not isinstance(k, str):
        return k
    if (existing := cached(k)) is not None:
        return existing
    if k[0] == "#":
        return make(k, k[1:])
    return make(k, *spec[k])


def make(k, hex, r=0.54, metal=0, kind=None, factor=0.08):
    if (existing := cached(k)) is not None:
        return existing
    name = "R60 / " + k
    m = D.materials.new(name)
    cache[k] = m
    if not m.node_tree:
        m.use_nodes = True
    t = m.node_tree
    N = t.nodes.new
    L = t.links.new
    bs = next(n for n in t.nodes if n.type == "BSDF_PRINCIPLED")
    out = next(n for n in t.nodes if n.type == "OUTPUT_MATERIAL")
    bs.location = (500, 170)
    out.location = (870, 180)
    base = color(hex)
    m.diffuse_color = base + (1.0,)
    m.roughness = r
    m.metallic = metal

    def inp(p, v):
        if isinstance(v, b.types.NodeSocket):
            L(v, p)
        else:
            p.default_value = v

    def bsset(p, v):
        inp(bs.inputs[p], v)

    def node(kind, x, y):
        n = N("ShaderNode" + kind)
        n.location = (x, y)
        return n

    def mul(a, f, x=-250, y=100):
        n = node("Math", x, y)
        n.operation = "MULTIPLY"
        inp(n.inputs[0], a)
        inp(n.inputs[1], f)
        return n.outputs[0]

    def scale(vector, v, x=-950, y=120):
        n = node("VectorMath", x, y)
        n.operation = "MULTIPLY"
        inp(n.inputs[0], vector)
        inp(n.inputs[1], v)
        return n.outputs[0]

    def mix(a, b, t, x=90, y=400):
        n = node("MixRGB", x, y)
        inp(n.inputs[0], t)
        inp(n.inputs[1], a)
        inp(n.inputs[2], b)
        return n.outputs[0]

    def noise(v, f, d=3, rough=0.62, x=-540, y=520, distort=0.08):
        n = node("TexNoise", x, y)
        inp(n.inputs["Vector"], v)
        inp(n.inputs["Scale"], f)
        inp(n.inputs["Roughness"], rough)
        inp(n.inputs["Detail"], d)
        inp(n.inputs["Distortion"], distort)
        return n.outputs["Fac"]

    def maprange(u, mi, ma, lo=0.0, hi=1.0, x=-220, y=510):
        n = node("MapRange", x, y)
        for i, v in enumerate((u, mi, ma, lo, hi)):
            inp(n.inputs[i], v)
        return n.outputs[0]

    bsset("Base Color", base + (1,))
    bsset("Metallic", metal)
    bsset("Roughness", r)
    if kind == "glass":
        bsset("Base Color", (0.457, 0.525, 0.558, 1))
        bsset("Metallic", 0.678)
        through = node("BsdfTransparent", 420, -210)
        through.inputs[0].default_value = (
            (0.989, 0.994, 0.996, 1.0)
            if k == "spectacle"
            else tuple((0.854 + c * 0.269) * (0.61 + 0.39 * factor) for c in base) + (1,)
        )
        fr = node("LayerWeight", -153, -200)
        fr.inputs["Blend"].default_value = 0.587
        power = node("Math", 30, -205)
        power.operation = "POWER"
        L(fr.outputs["Facing"], power.inputs[0])
        power.inputs[1].default_value = 3.72
        sm = node("MixShader", 805, -50)
        inp(
            sm.inputs[0],
            maprange(
                power.outputs[0],
                0,
                1,
                0.024 if k == "spectacle" else 0.076,
                0.344 if k == "spectacle" else 0.866,
                220,
                -60,
            ),
        )
        inp(sm.inputs[1], through.outputs[0])
        inp(sm.inputs[2], bs.outputs[0])
        inp(out.inputs[0], sm.outputs[0])
        out.location = (1070, 80)
        m.diffuse_color = base + (0.13,)
        m.surface_render_method = "DITHERED"
        return m
    if kind == "emit":
        bsset("Emission Color", base + (1.0,))
        bsset("Emission Strength", factor)
        return m
    if not kind:
        return m
    co = node("TexCoord", -1380, 270)
    v = co.outputs["Object"]
    u = scale(
        v,
        {
            "cement": (2.8, 3.1, 0.38),
            "stucco": (5.0, 4.91, 0.68),
            "wood": (0.25, 3.8, 5.9),
            "board": (1.3, 2.0, 6.0),
            "cloth": (7.0, 3.2, 0.7),
            "grain": (1, 1, 1),
            "mineral": (2.0, 2.15, 1.0),
            "terrazzo": (1, 1, 1),
        }[kind],
    )
    rate = {
        "cement": 0.78,
        "stucco": 0.29,
        "wood": 8.6,
        "board": 2.8,
        "cloth": 6.0,
        "grain": 32.0,
        "mineral": 2.6,
        "terrazzo": 1.7,
    }[kind]
    tone = maprange(noise(u, rate, 3.3, 0.69, distort=0.29 if kind == "wood" else 0.08), 0.23, 0.77)
    microfreq = {
        "cement": 81,
        "stucco": 146,
        "wood": 88,
        "board": 56,
        "cloth": 284,
        "grain": 242,
        "mineral": 102,
        "terrazzo": 146,
    }[kind]
    micro = noise(u if kind == "wood" else v, microfreq, 2, 0.643, -540, -70, 0.0)
    f = factor
    c = mix(
        tuple(i * (1 - f * 1.12) for i in base) + (1,),
        tuple(i * (1.0 + f * 0.94) for i in base) + (1,),
        tone,
    )
    if kind in ("terrazzo", "cement", "stucco", "wood"):
        mcut = maprange(micro, 0.24, 0.66, 0.54 if kind == "terrazzo" else 0.41, 0, -210, 90)
        c = mix(c, tuple(i * (0.32 if kind == "terrazzo" else 0.6) for i in base) + (1,), mcut, 280, 520)
    bsset("Base Color", c)
    bsset("Roughness", maprange(micro, 0.18, 0.8, max(r - 0.132, 0.06), min(r + 0.12, 0.99), 150, -165))
    bmp = node("Bump", 150, -410)
    inp(bmp.inputs["Height"], micro)
    bmp.inputs["Strength"].default_value = 0.29 if kind not in ("terrazzo", "cement") else 0.46
    bmp.inputs["Distance"].default_value = {
        "cement": 0.0028,
        "stucco": 0.00156,
        "wood": 0.00034,
        "board": 0.00076,
        "cloth": 0.00064,
        "grain": 0.00029,
        "mineral": 0.00068,
        "terrazzo": 0.00084,
    }[kind]
    bsset("Normal", bmp.outputs[0])
    if kind == "wood":
        bsset("Coat Weight", 0.172)
        bsset("Coat Roughness", 0.35)
    if kind == "cloth":
        bsset("Sheen Weight", 0.37)
        bsset("Sheen Roughness", 0.75)
    return m

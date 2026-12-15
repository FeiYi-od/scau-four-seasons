# SPDX-License-Identifier: GPL-3.0-only
"""World-space materials. All values in metres, shared across every shot."""

from pathlib import Path
import bpy as b, os, random, math
from mathutils import Vector as V

D = b.data


class Graph:
    def __init__(self, name):
        m = D.materials.new("五山66 · " + name)
        m.use_nodes = True
        self.m = m
        self.t = m.node_tree
        self.new = self.t.nodes.new
        self.L = self.t.links.new
        self.p = next(n for n in self.t.nodes if n.type == "BSDF_PRINCIPLED")
        self.p.location = (1330, 300)
        next(n for n in self.t.nodes if n.type == "OUTPUT_MATERIAL").location = (1670, 280)
        self.xy = {}
        self.xyz = self.node("NewGeometry", -2100).outputs["Position"]

    def node(self, ty, x=0):
        t = self.new("ShaderNode" + ty)
        h = self.xy.get(x, 500)
        self.xy[x] = h - 330
        t.location = (x, h)
        return t

    def put(self, sock, value):
        if hasattr(value, "node"):
            self.L(value, sock)
        else:
            sock.default_value = value

    def bsdf(self, name, value):
        self.put(self.p.inputs[name], value)

    def op(self, k, a, v, x=0):
        t = self.node("Math", x)
        t.operation = k
        self.put(t.inputs[0], a)
        self.put(t.inputs[1], v)
        return t.outputs[0]

    def v(self, k, a, v, x=-1540):
        t = self.node("VectorMath", x)
        t.operation = k
        self.put(t.inputs[0], a)
        self.put(t.inputs[3 if k == "SCALE" else 1], v)
        return t.outputs[0]

    def col(self, k, a, v, f=1.0, x=0):
        n = self.node("MixRGB", x)
        n.blend_type = k
        for sock, value in zip(n.inputs, [f, a, v]):
            self.put(sock, value)
        return n.outputs[0]

    def rem(self, r, lo, hi, l=0.0, h=1.0, x=-230):
        n = self.node("MapRange", x)
        for s, y in zip(n.inputs, [r, lo, hi, l, h]):
            self.put(s, y)
        n.clamp = True
        return n.outputs[0]

    def noise(self, f, det=4, dist=0.0, v=None, x=-1360):
        n = self.node("TexNoise", x)
        self.L(self.xyz if v is None else v, n.inputs[0])
        n.inputs["Scale"].default_value = f
        n.inputs["Detail"].default_value = det
        n.inputs["Roughness"].default_value = 0.63
        n.inputs["Distortion"].default_value = dist
        return n.outputs["Fac"]

    def img(self, file, coord, scalar=False, x=-1060):
        n = self.node("TexImage", x)
        im = D.images.load(str(file), check_existing=True)
        if scalar:
            im.colorspace_settings.name = "Non-Color"
        n.image = im
        n.interpolation = "Linear"
        n.projection = "FLAT"
        self.L(coord, n.inputs[0])
        return n.outputs[0]

    def normal(self, ht, depth, strength=0.5, nrm=None, x=870):
        n = self.node("Bump", x)
        n.inputs["Distance"].default_value = depth
        self.put(n.inputs["Strength"], strength)
        self.L(ht, n.inputs["Height"])
        if nrm is not None:
            self.L(nrm, n.inputs["Normal"])
        return n.outputs["Normal"]


def scanned(assets, kind):
    # Each surface is layered at primary scan scale and a rotated larger scale. No screen space random inputs.
    file, period, base, depth, wet = {
        "asphalt": ("asphalt_02", 2.43, (0.942, 0.939, 0.914, 1), 0.0030, 0.23),
        "path": ("concrete_tiles_02", 2.78, (1.57, 1.65, 1.69, 1), 0.007, 0.28),
        "dirt": ("brown_mud_leaves_01", 2.30, (0.81, 0.78, 0.63, 1), 0.022, 0.18),
        "moss": ("leafy_grass", 3.45, (0.323, 0.666, 0.28, 1), 0.024, 0.13),
        "paving": ("concrete_tiles_02", 3.18, (1.69, 1.73, 1.72, 1), 0.009, 0.27),
        "curb": ("asphalt_02", 1.48, (1.83, 1.87, 1.84, 1), 0.0048, 0.23),
    }[kind]
    p = assets / file
    g = Graph(kind)
    low = g.noise(0.246, 5, 0.13)
    fine = g.noise(3.12, 5, 0.12)
    grit = g.noise(169, 1.6)
    d = g.v("SCALE", g.xyz, 1.0 / period, -1850)
    n = g.node("VectorRotate", -1620)
    n.rotation_type = "Z_AXIS"
    g.L(d, n.inputs[0])
    n.inputs["Angle"].default_value = 1.651
    second = g.v("SCALE", n.outputs[0], 0.456, -1330)
    if kind in ["asphalt", "curb"]:
        # Preserve scale by mirrored sampling of uncracked aggregate from the measured scan.
        # A separate irregular mask allows a few longer joints to weather together.
        def aggregate(vec, rotation, advance):
            n = g.node("VectorRotate", -1911)
            n.rotation_type = "Z_AXIS"
            g.L(vec, n.inputs[0])
            n.inputs["Angle"].default_value = rotation
            v0 = g.v("ADD", n.outputs[0], (advance, 0.342, -0.1), -1790)
            p1 = g.v(
                "ADD",
                g.v("MODULO", g.v("ABSOLUTE", v0, (0.0, 0.0, 0.0), -1712), (0.67, 1.0, 1.0), -1645),
                (-0.335, 0.0, 0.0),
                -1580,
            )
            return g.v("ADD", g.v("ABSOLUTE", p1, (0.0, 0.0, 0.0), -1489), (0.201, 0.0, 0.0), -1410)

        u0 = aggregate(g.v("ADD", d, (1573.0, 1378.0, 0.0), -1860), 0.352, 0.116)
        u1 = aggregate(g.v("SCALE", d, 1.271, -1850), 1.935, -0.349)
        alt = g.rem(low, 0.317, 0.624, 0.119, 0.91, -1100)
        repair = g.node("TexNoise", -1750)
        g.L(g.xyz, repair.inputs[0])
        repair.inputs["Scale"].default_value = 0.086
        repair.inputs["Detail"].default_value = 4.0
        grainwarp = g.node("TexNoise", -1740)
        g.L(g.xyz, grainwarp.inputs[0])
        grainwarp.inputs["Scale"].default_value = 0.395
        grainwarp.inputs["Detail"].default_value = 5.0
        bend = g.v("SCALE", grainwarp.outputs["Color"], 0.223, -1488)
        u2 = g.v("ADD", g.v("SCALE", second, 1.14, -1450), bend, -1330)
        sparse = g.rem(
            repair.outputs["Fac"], 0.479, 0.667, 0.0, 0.88 if kind == "asphalt" else 0.18, -1110
        )

        def sample(file, scalar):
            a = g.img(p / file, u0, scalar)
            bb = g.img(p / file, u1, scalar)
            cc = g.img(p / file, u2, scalar)
            return g.col("MIX", g.col("MIX", a, bb, alt, -771), cc, sparse, -593)

        cover = sample("Diffuse.jpg", False)
        ht = sample("Displacement.jpg", True)
        rough = sample("Rough.jpg", True)
        cover = g.col(
            "MULTIPLY", cover, g.rem(repair.outputs["Fac"], 0.33, 0.64, 0.91, 1.077), 1.0, -377
        )
    elif kind in ["path", "paving"]:
        # Preserve the borders of a single measured scan. Variation comes from weathering.
        cover = g.img(p / "Diffuse.jpg", d)
    else:
        cover = g.col(
            "MIX",
            g.img(p / "Diffuse.jpg", d),
            g.img(p / "Diffuse.jpg", second),
            g.rem(low, 0.25, 0.74, 0.06, 0.61, -780),
            -500,
        )
    if kind not in ("asphalt", "curb"):
        ht = g.img(p / "Displacement.jpg", d, True)
        rough = g.img(p / "Rough.jpg", d, True)
    color = g.col("MULTIPLY", cover, base, 1.0, -222)
    if kind in ("dirt", "moss"):
        color = g.col(
            "MULTIPLY", color, (0.48, 0.59, 0.39, 1), g.rem(low, 0.30, 0.68, 0.02, 0.86), 27
        )
    # Microrelief and water receding into pores. Separate scales for colour and gloss.
    macro = g.col("MIX", low, fine, 0.26, -820)
    damp = g.rem(macro, 0.526, 0.644, 0.0, wet, -467)
    color = g.col("MULTIPLY", color, (0.49, 0.557, 0.59, 1), damp, 210)
    micro = (
        g.rem(fine, 0.29, 0.7, 0.874, 1.09, -175)
        if kind in ("asphalt", "curb")
        else g.rem(fine, 0.29, 0.7, 0.78, 1.135, -175)
    )
    color = g.col("MULTIPLY", color, micro, 1.0, 462)
    g.bsdf("Base Color", color)
    shine = g.rem(rough, 0.20, 0.95, 0.44, 0.85, 180)
    g.bsdf("Roughness", g.op("SUBTRACT", shine, g.op("MULTIPLY", damp, 0.49, 502), 823))
    g.bsdf("Coat Weight", g.op("MULTIPLY", damp, 0.245, 570))
    g.bsdf("Coat Roughness", 0.314)
    # Match sub-pixel aggregate to the projected footprint. Only relax normals, not albedo.
    dist = g.node("CameraData", -1830).outputs["View Distance"]
    grit_strength = g.rem(dist, 0.64, 3.38, 0.27, 0.015, -760)
    ht_strength = g.rem(dist, 1.54, 9.55, 0.58, 0.16, -560)
    g.bsdf(
        "Normal", g.normal(grit, 0.00081, grit_strength, g.normal(ht, depth, ht_strength, x=550))
    )
    return g.m


def map_surfaces(scene, assets):
    cache = {}
    changes = {}

    def mat(kind):
        if kind not in cache:
            cache[kind] = scanned(assets, kind)
        return cache[kind]

    for o in list(scene.objects):
        if o.type != "MESH":
            continue
        label = o.name
        for i, m in enumerate(list(o.data.materials)):
            if not m:
                continue
            a = m.name
            key = None
            if a.startswith(("五山 / asphalt", "R60 / H64 / 预览 asphalt", "H64 / 预览 asphalt")):
                key = "asphalt"
            elif a.startswith(("五山 / lawn", "R60 / H64 / 预览 lawn", "H64 / 预览 lawn")):
                key = "moss"
            elif a.startswith(("五山 / mud", "R60 / H64 / 预览 mud", "H64 / 预览 mud")):
                key = "dirt"
            elif a.startswith(("五山 / walk", "R60 / H64 / 预览 walk", "H64 / 预览 walk")):
                key = "path"
            if "东侧校道灰砖" in label and "apron_xy" in a:
                key = "path"
            if "校园车行道" in label and len(o.data.materials) == 1:
                key = "asphalt"
            if a == "五山 / concrete" and any(t in label for t in ("路缘", "路侧", "侧缘")):
                key = "curb"
            if a == "五山 / woods":
                key = "dirt"
            if key:
                o.data.materials[i] = mat(key)
                changes[a] = key
    print("PBR", changes, flush=True)
    return mat

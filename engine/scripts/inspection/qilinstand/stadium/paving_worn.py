# SPDX-License-Identifier: GPL-3.0-only
"""Qilin south / weathered paving and track for an independent Cycles study.
Metres. The wall is x=0 and the long axis points along +y. No source
photographs are used as textures. Geometry can be saved as a standalone blend.
"""

import bpy
from math import sin, cos, atan2, pi, hypot, sqrt
import random


def lin(hexcol):
    c = [int(hexcol[i : i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple(v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4 for v in c) + (1.0,)


class Surface:
    def __init__(self, name):
        self.mat = bpy.data.materials.new(name)
        self.mat.use_nodes = True
        self.tree = self.mat.node_tree
        self.shader = self.tree.nodes.get("Principled BSDF")
        self.xyz = self.node("NewGeometry").outputs["Position"]
        self.shader.inputs["Roughness"].default_value = 0.77
        self.idx = 0

    def node(self, kind):
        n = self.tree.nodes.new("ShaderNode" + kind)
        i = len(self.tree.nodes) - 3
        n.location = (-1420 + (i // 4) * 260, 490 - (i % 4) * 350)
        return n

    def connect(self, out, node, key):
        self.tree.links.new(out, node.inputs[key])

    def noise(self, scale, rough=0.57, detail=2.0):
        n = self.node("TexNoise")
        self.connect(self.xyz, n, "Vector")
        n.inputs["Scale"].default_value = scale
        n.inputs["Roughness"].default_value = rough
        n.inputs["Detail"].default_value = detail
        return n.outputs["Fac"]

    def ramp(self, socket, entries):
        n = self.node("ValToRGB")
        self.connect(socket, n, 0)
        a = n.color_ramp.elements
        for j, (position, c) in enumerate(entries):
            item = a[j] if j < 2 else a.new(position)
            item.position = position
            item.color = lin(c) if isinstance(c, str) else (c, c, c, 1.0)
        return n.outputs["Color"]

    def combine(self, left, right, op="MULTIPLY", fac=1.0):
        n = self.node("MixRGB")
        n.blend_type = op
        self.connect(left, n, 1)
        self.connect(right, n, 2)
        n.inputs[0].default_value = fac
        return n.outputs[0]

    def finish(self, color, height, bump, dist, roughness=None):
        b = self.node("Bump")
        b.inputs["Strength"].default_value = bump
        b.inputs["Distance"].default_value = dist
        self.connect(height, b, "Height")
        self.connect(b.outputs[0], self.shader, "Normal")
        self.connect(color, self.shader, "Base Color")
        if roughness:
            self.connect(roughness, self.shader, "Roughness")
        self.shader.location = (400, 150)
        self.tree.nodes.get("Material Output").location = (740, 150)
        return self.mat


def calc(t, op, x, y=0.0):
    n = t.node("Math")
    n.operation = op
    for k, source in enumerate([x, y]):
        if isinstance(source, (int, float)):
            n.inputs[k].default_value = source
        else:
            t.connect(source, n, k)
    return n.outputs[0]


def blend(t, a, b, fac):
    n = t.node("MixRGB")
    for k, source in enumerate([fac, a, b]):
        if isinstance(source, str):
            n.inputs[k].default_value = lin(source)
        elif isinstance(source, (int, float)):
            n.inputs[k].default_value = source
        else:
            t.connect(source, n, k)
    return n.outputs[0]


def layer_noise(t, vec, freq, detail, rough):
    n = t.node("TexNoise")
    t.connect(vec, n, "Vector")
    n.inputs["Scale"].default_value = freq
    n.inputs["Detail"].default_value = detail
    n.inputs["Roughness"].default_value = rough
    return n.outputs[0]


def axes(t):
    n = t.node("SeparateXYZ")
    t.connect(t.xyz, n, 0)
    return n.outputs[0], n.outputs[1]


def lerp(t, v, a, b, lo=0.0, hi=1.0):
    n = t.node("MapRange")
    n.clamp = True
    n.interpolation_type = "SMOOTHSTEP"
    t.connect(v, n, "Value")
    for k, val in zip(("From Min", "From Max", "To Min", "To Max"), [a, b, lo, hi]):
        n.inputs[k].default_value = val
    return n.outputs["Result"]


def stain(t, surface, grain, coarse):
    # World-space masks span several tiles. The walking line was estimated
    # from the long straight near the centre and the northern steps.
    x, y = axes(t)
    mul = lambda a, b: calc(t, "MULTIPLY", a, b)
    add = lambda a, b: calc(t, "ADD", a, b)
    dist = lambda a, c: calc(t, "ABSOLUTE", calc(t, "SUBTRACT", a, c))
    mx = lambda a, b: calc(t, "MAXIMUM", a, b)
    roll = lambda a, b, w: add(mul(a, 1.0 - w), mul(b, w))
    warp = t.node("VectorMath")
    warp.operation = "MULTIPLY"
    t.connect(t.xyz, warp, 0)
    warp.inputs[1].default_value = (1.05, 0.72, 0.12)
    pos = warp.outputs[0]
    broad = layer_noise(t, pos, 1.18, 6.4, 0.64)
    flakes = layer_noise(t, pos, 13.8, 4.6, 0.70)
    salt = layer_noise(t, pos, 90, 2.6, 0.72)
    # Slight variation in the porous concrete between adjacent casts.
    tile = t.node("VectorMath")
    tile.operation = "MULTIPLY"
    t.connect(t.xyz, tile, 0)
    tile.inputs[1].default_value = (7 / 2.2, 7 / 2.2, 0)
    quant = t.node("VectorMath")
    quant.operation = "FLOOR"
    t.connect(tile.outputs[0], quant, 0)
    chip = t.node("TexWhiteNoise")
    chip.noise_dimensions = "2D"
    t.connect(quant.outputs[0], chip, "Vector")
    seed = chip.outputs["Value"]
    crust = roll(roll(roll(broad, flakes, 0.38), salt, 0.20), seed, 0.11)
    clusters = mx(lerp(t, dist(y, -0.18), 1.15, 2.94, 1, 0), lerp(t, dist(y, 6.23), 1.47, 3.68, 0.93, 0))
    walking = lerp(t, dist(x, 1.39), 0.39, 0.81, 1, 0)
    shoe = mul(clusters, walking)
    erode = add(crust, mul(shoe, 0.123))
    sunlight = lerp(t, erode, 0.526, 0.634, 0.025, 0.80)
    # Powdered pale residue at the margins of darker rubbed-through patches.
    patina = t.ramp(coarse, [(0.19, "a6a297"), (0.54, "ded8cc"), (0.91, "f4efe4")])
    worn = t.ramp(salt, [(0.12, "555253"), (0.56, "7d797b"), (0.86, "aea69b")])
    silt = lerp(t, erode, 0.608, 0.676, 0.0, 0.83)
    exposed = blend(t, surface, patina, sunlight)
    exposed = blend(t, exposed, worn, silt)
    # Keep the traffic divider, allowing rain and dust on its surface.
    band = lerp(t, dist(x, 0.4714), 0.154, 0.163, 0.22, 1.0)
    col = blend(t, surface, exposed, band)
    runoff = roll(roll(flakes, broad, 0.63), grain, 0.19)
    # A partially washed-out strip 10–28 cm wide follows the foot of the wall.
    inset = add(x, mul(add(runoff, -0.50), 0.44))
    wall = lerp(t, inset, 0.021, 0.34, 0.91, 0.0)
    grit = lerp(t, runoff, 0.34, 0.54, 0.98, 0.55)
    alum = mul(wall, grit)
    sediment = t.ramp(roll(flakes, salt, 0.42), [(0.24, "29252a"), (0.53, "4d484c"), (0.76, "938775")])
    moss = lerp(t, roll(broad, salt, 0.4), 0.518, 0.645, 0.0, 0.75)
    sediment = blend(t, sediment, "4c5136", moss)
    col = blend(t, col, sediment, alum)
    # Soil caught in the first few centimetres at the joint remains darker.
    contact = lerp(t, inset, 0.003, 0.063, 0.62, 0.0)
    col = blend(t, col, "302d30", contact)
    saltgrain = t.ramp(grain, [(0.1, 0.62), (0.48, 0.96), (0.88, 1.19)])
    col = t.combine(col, saltgrain)
    relief = roll(grain, crust, 0.28)
    relief = add(relief, mul(silt, -0.29))
    return col, relief


def trackwear(t, pigment, grain, white):
    x, y = axes(t)
    # Rubber smoothed by foot traffic. Pale chips in the lane paint expose
    # the blue granules beneath at scattered points, not a repeated stamp.
    vec = t.node("VectorMath")
    vec.operation = "MULTIPLY"
    t.connect(t.xyz, vec, 0)
    vec.inputs[1].default_value = (4.25, 0.71, 1.0)
    scuff = layer_noise(t, vec.outputs[0], 1.15, 5.0, 0.59)
    fine = t.noise(45.0, 0.67, 3.1)
    if white:
        pinholes = t.combine(grain, fine, "MIX", 0.23)
        chips = lerp(t, pinholes, 0.244, 0.357, 0.83, 0.0)
        col = blend(t, pigment, "455975", chips)
        return blend(t, col, "b2b1a7", lerp(t, scuff, 0.42, 0.67, 0.02, 0.26))
    tint = t.ramp(scuff, [(0.16, 0.61), (0.46, 0.87), (0.74, 1.0)])
    col = t.combine(pigment, tint)
    whitening = lerp(t, t.combine(scuff, fine, "MIX", 0.31), 0.49, 0.69, 0.0, 0.072)
    return blend(t, col, "9c9ba1", whitening)


def stone(name, c1, c2):
    t = Surface(name)
    sand = t.noise(710, 0.62, 1.7)
    grain = t.noise(147, 0.57, 2.2)
    body = t.ramp(t.noise(6, 0.6, 4.0), [(0.14, c1), (0.87, c2)])
    mineral = t.combine(sand, grain, "MIX", 0.27)
    grainmask = t.ramp(mineral, [(0.13, 0.59), (0.42, 0.92), (0.73, 1.11)])
    layer = t.combine(body, grainmask)
    if "排水凹槽" not in name:
        layer, mineral = stain(t, layer, mineral, grain)
    return t.finish(layer, mineral, 0.51, 0.00114, t.ramp(sand, [(0.21, 0.67), (0.76, 0.88)]))


def epdm(white=False):
    t = Surface("跑道 · 耐磨白线" if white else "跑道 · 蓝色 EPDM 原生颗粒")
    cell = t.node("TexVoronoi")
    cell.voronoi_dimensions = "2D"
    cell.feature = "F1"
    cell.inputs["Scale"].default_value = 270.0
    t.connect(t.xyz, cell, "Vector")
    ch = t.node("SeparateXYZ")
    t.connect(cell.outputs["Color"], ch, 0)
    pal = (
        [(0.03, "abb1b6"), (0.14, "d1d4d3"), (0.69, "edece1"), (0.99, "f8f6ea")]
        if white
        else [
            (0.02, "15233e"),
            (0.22, "23385d"),
            (0.36, "354e77"),
            (0.68, "4d6d9a"),
            (0.84, "7291ba"),
            (0.99, "a9bdd4"),
        ]
    )
    chip = t.ramp(ch.outputs[0], pal)
    n = t.noise(610, 0.58, 1.4)
    crown = t.ramp(cell.outputs["Distance"], [(0.08, 1.0), (0.28, 0.90), (0.55, 0.6), (0.87, 0.11)])
    height = t.combine(crown, n, "MIX", 0.41)
    pigment = t.combine(chip, t.ramp(height, [(0.07, 0.35), (0.81, 1.08)]))
    pigment = trackwear(t, pigment, n, white)
    return t.finish(pigment, height, 0.76, 0.0016, t.ramp(n, [(0.2, 0.56), (0.84, 0.84)]))


class Geo:
    def __init__(self):
        self.v = []
        self.f = []
        self.ids = []

    def ring(self, shape, z, offset):
        ox, oy = offset
        ids = list(range(len(self.v), len(self.v) + len(shape)))
        self.v.extend((x + ox, y + oy, z) for x, y in shape)
        return ids

    def face(self, ids, mid):
        self.f.append(ids)
        self.ids.append(mid)

    def top(self, shape, z, mid, offset=(0, 0)):
        self.face(self.ring(shape, z, offset), mid)

    def rect(self, x0, x1, y0, y1, z, mid=0):
        self.top([(x0, y0), (x1, y0), (x1, y1), (x0, y1)], z, mid)

    def cast(self, shape, offset, z, depth, chamfer, mid):
        # The small bevel around each moulded relief actually catches light.
        if sum(a[0] * b[1] - a[1] * b[0] for a, b in zip(shape, shape[1:] + shape[:1])) < 0:
            shape = shape[::-1]
        edges = []
        for (x0, y0), (x1, y1) in zip(shape, shape[1:] + shape[:1]):
            dx = x1 - x0
            dy = y1 - y0
            ln = hypot(dx, dy)
            edges.append((-dy / ln, dx / ln))
        inner = []
        for i, (x, y) in enumerate(shape):
            ax, ay = edges[i - 1]
            bx, by = edges[i]
            step = chamfer / max(0.45, 1 + ax * bx + ay * by)
            inner.append((x + step * (ax + bx), y + step * (ay + by)))
        lo = self.ring(shape, z - depth, offset)
        for loop, level in [(shape, z - chamfer), (inner, z)]:
            hi = self.ring(loop, level, offset)
            for i in range(len(loop)):
                self.face((lo[i - 1], lo[i], hi[i], hi[i - 1]), mid)
            lo = hi
        self.face(lo, mid)

    def mesh(self, label, mats):
        mesh = bpy.data.meshes.new(label)
        mesh.from_pydata(self.v, [], self.f)
        for m in mats:
            mesh.materials.append(m)
        mesh.polygons.foreach_set("material_index", self.ids)
        mesh.update()
        return mesh


def rectangle(x0, x1, y0, y1):
    return [(x0, y0), (x1, y0), (x1, y1), (x0, y1)]


def mould():
    # 300-mm concrete paver with a 50-mm module. The two opposite quadrants
    # are paved as a lattice, the other two as a pair of concentric arcs.
    # Reconstructed directly from the paving visible at t=68 s.
    u = 0.050
    h = 0.00158

    def arc(r, a, b, n):
        return [(cos(a + (b - a) * i / n) * r, sin(a + (b - a) * i / n) * r) for i in range(n + 1)]

    yield arc(u - h, 0, 2 * pi, 56)[:-1]
    for sign in (-1, 1):

        def orient(points):
            return [(sign * x, sign * y) for x, y in points]

        for i in range(3):
            for j in range(3):
                left = i * u + h
                right = (i + 1) * u - h
                low = j * u + h
                high = (j + 1) * u - h
                if i == j == 0:
                    a = atan2(sqrt((u + h) ** 2 - right**2), right)
                    yield orient(arc(u + h, pi / 2 - a, a, 13) + [(right, high)])
                else:
                    yield orient(rectangle(left, right, low, high))
        for ri in [1, 2]:
            inside = ri * u + h
            outside = (ri + 1) * u - h
            ai = atan2(h, sqrt(inside**2 - h * h))
            ao = atan2(h, sqrt(outside**2 - h * h))
            yield orient(arc(outside, pi / 2 + ao, pi - ao, 21) + arc(inside, pi - ai, pi / 2 + ai, 21))
        r = 3 * u + h
        m = 3 * u - h
        a = atan2(sqrt(r * r - m * m), m)
        yield orient(arc(r, pi / 2 + a, pi - a, 21) + [(-m, m)])


def build():
    collection = bpy.data.collections.new("西直道 · 自然风化预览 / 模压砖与蓝色跑道")
    bpy.context.scene.collection.children.link(collection)

    def put(label, mesh, location=(0.0, 0.0, 0.0)):
        obj = bpy.data.objects.new(label, mesh)
        collection.objects.link(obj)
        obj.location = location
        return obj

    # Tile meshes are linked in cross-rows. Nine patterns assign subtle,
    # independent batch colours without randomising the individual motifs.
    tile_mats = [
        stone("环纹砖 · 草灰", "939e89", "b7bda0"),
        stone("环纹砖 · 浅橄榄", "9ba58c", "babfa7"),
        stone("环纹砖 · 暖灰绿", "9ba28c", "bfc1a8"),
        stone("环纹砖 · 灰绿", "929e8b", "b3bba5"),
        stone("环纹砖 · 浅灰绿", "9ca690", "bac4ad"),
        stone("平面砖 · 浅黄界条", "c2b193", "e2d2b6"),
        stone("环纹砖 · 模压凹槽", "5b6256", "858e79"),
        stone("界条与拼缝 · 灰浆", "57564f", "77796f"),
    ]
    pitch = 2.2 / 7
    half = pitch * 0.5
    edge = half - 0.00145
    tmpl = list(mould())
    rng = random.Random(13771)
    rows = []
    for variant in range(9):
        g = Geo()
        for ix in range(7):
            offset = ((ix + 0.5) * pitch, 0.0)
            level = -rng.uniform(0.00005, 0.00038)
            if ix == 1:
                g.cast(rectangle(-edge, edge, -edge, edge), offset, level, 0.009, 0.00135, 5)
            else:
                g.cast(rectangle(-edge, edge, -edge, edge), offset, level - 0.00183, 0.007, 0.00072, 6)
                pigment = rng.randrange(5)
                for pad in tmpl:
                    poly = [(x * pitch / 0.30, y * pitch / 0.30) for x, y in pad]
                    g.cast(poly, offset, level, 0.00185, 0.00060, pigment)
        rows.append(g.mesh("同心环模压步砖 · %d" % (variant + 1), tile_mats))
    for j in range(-166, 166):
        put(
            "环纹砖 · %s%03d" % ("北" if j >= 0 else "南", abs(j)),
            rng.choice(rows),
            (0.0, (j + 0.5) * pitch, 0.0),
        )
    units = 166 * pitch
    bed = Geo()
    bed.rect(0.0, 2.20, -units, units, -0.0057)
    put("步道 · 嵌缝", bed.mesh("石英砂浆", [tile_mats[-1]]))

    # Track margin, including the short inset drainage slots. EPDM and
    # white paint share the same grain centres and physical dimensions.
    blue = epdm()
    white = epdm(True)
    well = stone("排水凹槽 · 蓝黑", "0a1426", "162339")
    track = Geo()
    slot = 2.60
    left, right = slot - 0.0085, slot + 0.0085
    track.rect(2.20, left, -units, units, 0)
    track.rect(right, 12.65, -units, units, 0)
    a = -units
    for j in range(-140, 141):
        start = j * 0.37 - 0.052
        end = start + 0.104
        track.rect(left, right, a, start, 0)
        outline = rectangle(left, right, start, end)
        t = track.ring(outline, 0.0, (0, 0))
        b = track.ring(outline, -0.021, (0, 0))
        track.face(b, 2)
        for i in range(4):
            track.face((t[i - 1], t[i], b[i], b[i - 1]), 2)
        a = end
    track.rect(left, right, a, units, 0.0)
    for i in range(9):
        center = 2.82 + 1.22 * i
        track.rect(center - 0.0245, center + 0.0245, -units, units, 0.00035, 1)
        if i:
            for y in (3.35, -26.65):
                track.rect(center - 0.137, center - 0.0245, y - 0.014, y + 0.014, 0.00033, 1)
    put("蓝色跑道 · 八道 / 分道线与排水", track.mesh("蓝色 EPDM 总成", [blue, white, well]))

    turf = Surface("运动场 · 场内草坪")
    tuft = turf.noise(220, detail=1.3)
    coverage = turf.ramp(turf.noise(0.87, detail=5.1), [(0.14, "335e25"), (0.87, "67873f")])
    fieldmat = turf.finish(turf.combine(coverage, tuft, "MULTIPLY", 0.33), tuft, 0.81, 0.005)
    field = Geo()
    field.rect(12.65, 91.0, -units, units, -0.001)
    put("跑道内沿 · 足球场草坪", field.mesh("远处草坪", [fieldmat]))
    return collection


if __name__ == "__main__":
    coll = build()
    print("Paving:", len(coll.objects), "objects.", len(bpy.data.meshes), "meshes")

# SPDX-License-Identifier: GPL-3.0-only
"""Local Cycles surround for the Qilin South western straight. Units are metres.
Source vegetation prototypes are from models/wushan_gates.
The dormitory envelope and planting positions are estimates from the walk-by video.
"""

from math import sin, cos, pi, tau
from pathlib import Path
from random import Random
from mathutils import Vector
import bpy, sys
import numpy as np
import importlib.util


def _load(name):
    p = Path(__file__).resolve().parents[5] / "models" / "wushan_gates" / (name + ".py")
    spec = importlib.util.spec_from_file_location("_stand_" + name, p)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


_geom = _load("geometry")
Geometry = _geom.Geometry
_original = sys.modules.get("geometry")
sys.modules["geometry"] = _geom
try:
    trees = _load("trees")
finally:
    if _original is None:
        del sys.modules["geometry"]
    else:
        sys.modules["geometry"] = _original


def rgb(v):
    return tuple((int(v[i : i + 2], 16) / 255.0) ** 2.2 for i in (0, 2, 4))


def mat(name, c, rough=0.77, metal=0.0, noise=0, alt=None, depth=0.006):
    m = bpy.data.materials.new("西直道后景 · " + name)
    m.diffuse_color = (*rgb(c), 1.0)
    m.use_nodes = True
    nt = m.node_tree
    p = nt.nodes.get("Principled BSDF")
    p.inputs["Base Color"].default_value = m.diffuse_color
    p.inputs["Roughness"].default_value = rough
    p.inputs["Metallic"].default_value = metal
    if noise:
        coord = nt.nodes.new("ShaderNodeTexCoord")
        coord.location = (-960, 0)
        mul = nt.nodes.new("ShaderNodeVectorMath")
        mul.operation = "MULTIPLY"
        mul.location = (-760, 0)
        mul.inputs[1].default_value = (1, 1, 0.27 if name.startswith("树皮") else 1)
        nt.links.new(coord.outputs["Object"], mul.inputs[0])
        n = nt.nodes.new("ShaderNodeTexNoise")
        n.location = (-520, 85)
        n.inputs["Scale"].default_value = noise
        n.inputs["Detail"].default_value = 4.0
        n.inputs["Roughness"].default_value = 0.64
        nt.links.new(mul.outputs[0], n.inputs["Vector"])
        ramp = nt.nodes.new("ShaderNodeValToRGB")
        ramp.location = (-265, 155)
        for t, e, col in zip((0.265, 0.735), ramp.color_ramp.elements, (c, alt)):
            e.position = t
            e.color = (*rgb(col), 1.0)
        nt.links.new(n.outputs["Fac"], ramp.inputs[0])
        nt.links.new(ramp.outputs[0], p.inputs["Base Color"])
        b = nt.nodes.new("ShaderNodeBump")
        b.location = (-230, -95)
        b.inputs["Distance"].default_value = depth
        b.inputs["Strength"].default_value = 0.55
        nt.links.new(n.outputs["Fac"], b.inputs["Height"])
        nt.links.new(b.outputs["Normal"], p.inputs["Normal"])
    return m


def leaf_material():
    m = mat("小叶榕与常绿乔木", "557536", 0.49)
    nt = m.node_tree
    p = nt.nodes.get("Principled BSDF")
    p.inputs["Specular IOR Level"].default_value = 0.33
    color = nt.nodes.new("ShaderNodeVertexColor")
    color.layer_name = "Chlorophyll"
    color.location = (-480, 215)
    nt.links.new(color.outputs[0], p.inputs["Base Color"])
    trans = nt.nodes.new("ShaderNodeBsdfTranslucent")
    trans.location = (26, -285)
    nt.links.new(color.outputs[0], trans.inputs[0])
    mix = nt.nodes.new("ShaderNodeMixShader")
    mix.location = (302, 115)
    mix.inputs[0].default_value = 0.398
    nt.links.new(p.outputs[0], mix.inputs[1])
    nt.links.new(trans.outputs[0], mix.inputs[2])
    out = nt.nodes.get("Material Output")
    out.location = (536, 100)
    nt.links.new(mix.outputs[0], out.inputs[0])
    return m


def mesh(name, v, f, material, smooth=False):
    data = bpy.data.meshes.new(name)
    data.from_pydata(v, [], f)
    data.materials.append(material)
    data.update()
    if smooth:
        data.polygons.foreach_set("use_smooth", np.ones(len(f), dtype=np.bool_))
    return data


def shoot(kind, variant, material):
    """Sweep a curved lamina and central vein along each gate-library leaf."""
    source = trees._spray(kind, variant)
    verts, faces, colors = [], [], []
    random = Random(65 + variant)
    for (group, key), (v, f) in source.buffers.items():
        c = rgb(source.colors[key][0].lstrip("#"))
        if group != "Leaf":
            first = len(verts)
            verts.extend(v)
            faces.extend(tuple(first + i for i in face) for face in f)
            colors.extend([(*c, 1)] * len(v))
            continue
        for j in range(0, len(v), 5):
            a, r, t, l, m = map(Vector, v[j : j + 5])
            length = (t - a).length
            t = a.lerp(t, 0.73 if kind == "leaves" else 0.67)
            base = len(verts)
            color = (0.036 + c[0] * 0.97, 0.042 + c[1] * 1.04, 0.023 + c[2] * 1.43)
            k = random.uniform(0.8, 1.17)

            def emit(x, b):
                verts.append(x)
                colors.append((*[i * b * k for i in color], 1.0))

            emit(a, 0.65)
            for u, w in ((0.31, 0.47), (0.58, 0.57), (0.8, 0.37)):
                p = a.lerp(t, u)
                p.z += length * (0.082 * sin(u * pi) - 0.23 * u**2)
                emit(p + (r - m) * w, 0.91)
                emit(p, 1.22)
                emit(p + (l - m) * w, 1.03)
            t.z -= length * 0.23
            emit(t, 1.26)
            faces.extend(
                tuple(base + i for i in face)
                for face in (
                    (0, 1, 2),
                    (0, 2, 3),
                    (1, 4, 5, 2),
                    (2, 5, 6, 3),
                    (4, 7, 8, 5),
                    (5, 8, 9, 6),
                    (7, 10, 8),
                    (8, 10, 9),
                )
            )
    data = mesh("五山校门库 · " + kind + str(variant), verts, faces, material, True)
    attr = data.color_attributes.new(name="Chlorophyll", type="BYTE_COLOR", domain="POINT")
    attr.data.foreach_set("color", np.array(colors, dtype=np.float32).ravel())
    data.color_attributes.active_color = attr
    return data


def facade(g, u):
    def box(k, x, y, z, dx, dy, dz):
        g.box("宿舍楼", k, (x, y, z), (dx, dy, dz))

    # The light grey mass, recessed balcony panels and horizontal rails in v68.
    pitch = 3.64
    edge = -23.5
    b = -1.8
    n = 12
    ymid = b - n * pitch / 2
    w = n * pitch
    box("render", edge - 6.0, ymid, 11.5, 12, w, 21.0)
    box("white", edge + 0.4, ymid, 21.84, 2.1, w + 0.32, 0.37)
    box("white", edge + 0.68, ymid, 22.21, 0.22, w, 0.55)
    for j in range(n + 1):
        y = b - j * pitch
        wide = j in (0, n, 5)
        box("white", edge + 0.64, y, 11.47, 1.50, 0.36 if wide else 0.18, 20.88)
        if wide:
            box("render", edge + 1.55, y, 11.47, 0.45, 1.66, 20.88)
        if j == n:
            continue
        y -= pitch * 0.5
        if j == 5:
            box("render", edge + 1.0, y, 11.45, 0.38, pitch, 20.83)
            continue
        for i in range(6):
            z = 1.13 + i * 3.44
            box("tile", edge + 0.64, y, z, 1.60, pitch, 0.28)
            box("white", edge + 1.413, y, z + 0.158, 0.095, pitch, 0.057)
            box("render", edge + 0.013, y, z + 1.57, 0.1, pitch - 0.19, 2.91)
            box(
                "glass" if u(0, 1) > 0.35 else "curtain", edge + 0.088, y + 0.25, z + 1.49, 0.06, 2.40, 2.52
            )
            for o in [-0.935, -0.13, 0.675, 1.451]:
                box("frame", edge + 0.141, y + o, z + 1.49, 0.07, 0.054, 2.52)
            for h in [0.28, 2.25, 2.72]:
                box("frame", edge + 0.151, y + 0.25, z + h, 0.055, 2.42, 0.055)
            for h in [0.37, 0.60, 0.83, 1.095, 1.32]:
                box("rail", edge + 1.321, y, z + h, 0.047, pitch - 0.11, 0.038)
            for t in [-1.42, -0.71, 0, 0.71, 1.42]:
                box("rail", edge + 1.297, y + t, z + 0.75, 0.039, 0.039, 1.19)
            if u(0, 1) > 0.21:
                box("white", edge + 0.383, y - 1.335, z + 0.56, 0.63, 0.71, 0.64)
                box("tile", edge + 0.699, y - 1.369, z + 0.56, 0.024, 0.5, 0.5)
                for k in range(7):
                    box("frame", edge + 0.72, y - 1.369, z + 0.35 + 0.064 * k, 0.027, 0.5, 0.019)
            if i == 0:
                box("red", edge + 1.32, y + 1.57, z + 1.7, 0.65, 0.56, 3.26)
                box("tile", edge + 1.3, y, z + 3.16, 0.49, pitch, 0.47)
    # A side-wall parapet barely visible through the trees.
    box("white", edge - 6.18, b + 0.05, 12.05, 12.3, 0.23, 21.2)
    for j in range(6):
        box("tile", edge - 6.18, b + 0.19, 2.04 + j * 3.47, 12.4, 0.14, 0.081)


from mathutils import Euler


def sapling(index, leaf, bark, hedge=False):
    """Reuse the campus sweep skeleton; batch a pruned spray mesh per LOD."""
    rng = Random(8113 + index)
    raw = Geometry()
    if hedge:
        trees.shrub(raw, 0, 0, 0, 2.0, 1.7, 350 + index)
    else:
        trees.tree(raw, 0, 0, 0, 10.0, 3.5, 300 + index)

    def bake(v, f, m, name):
        return mesh(name, v, f, m, True)

    v, f = [], []
    for (label, key), (verts, faces) in raw.buffers.items():
        k = len(v)
        v.extend(verts)
        f.extend(tuple(k + i for i in p) for p in faces)
    wood = bake(v, f, bark, "复用行道树 · 根与枝")
    v = []
    f = []
    col = []
    rgba = [
        (0.031, 0.091, 0.036, 1),
        (0.06, 0.159, 0.046, 1),
        (0.10, 0.202, 0.052, 1),
        (0.19, 0.257, 0.076, 1),
    ]
    family = (0.85, 1.22, 0.76, 1.08, 0.97, 0.92, 0.71)[index % 7]

    def add(q, c):
        v.append(q)
        col.append((c[0] * family, c[1] * family, c[2] * family, 1))

    # On the distant crown retain individual keeled leaves on non-coplanar sprays.
    for kind, id_, p, sc, rot in raw.crowns:
        shape = Euler(rot).to_matrix()
        center = Vector(p)
        for j in range(11):
            az = 2.4 * j + rng.uniform(-0.23, 0.23)
            r = rng.uniform(0.54, 1.03) if j < 8 else rng.uniform(0.18, 0.48)
            rise = rng.uniform(0.05, 0.59) if j < 8 else rng.uniform(0.63, 0.89)
            axis = Vector((cos(az) * r * sc[0], sin(az) * r * sc[1], rise * sc[2]))
            shade = rng.choice((0, 0, 0, 1, 1, 2))
            for i in range(12 if hedge else 10):
                u = (i + 0.8) / 11.0
                a = az + rng.uniform(0.5, 1.46) * (1 if i % 2 else -1)
                q = center + shape @ (axis * u)
                size = rng.uniform(0.19, 0.43) * sc[0]
                d = shape @ Vector((cos(a), sin(a), rng.uniform(-0.71, 0.68))) * size
                side = shape @ Vector((-sin(a), cos(a), rng.uniform(-0.32, 0.32))) * size * 0.46
                k = len(v)
                color = rgba[min(3, shade + int(i > 6))]
                add(q, color)
                add(q + d * 0.56 - side, color)
                add(q + d + Vector((0, 0, -0.16 * size)), color)
                add(q + d * 0.56 + side, color)
                add(q + d * 0.56 + Vector((0, 0, size * 0.145)), color)
                f.extend(
                    ((k, k + 1, k + 4), (k + 4, k + 1, k + 2), (k + 4, k + 2, k + 3), (k, k + 4, k + 3))
                )
    fol = bake(v, f, leaf, "复用行道树 · 折叶")
    layer = fol.color_attributes.new(name="Chlorophyll", type="BYTE_COLOR", domain="POINT")
    layer.data.foreach_set("color", np.array(col, dtype=np.float32).ravel())
    fol.color_attributes.active_color = layer
    return wood, fol


def grids(g):
    # Slender tapered pylons silhouetted beyond the eastern end of the courts.
    def line(a, b, w=0.095, k="lattice"):
        g.beam("铁塔", k, a, b, w)

    def cable(a, b, r=0.021, k="wire"):
        g.rod("架空线", k, a, b, r, 5)

    sites = [(157.0, -107.0), (153.0, 94.0), (149.0, 292.0)]
    for x, y in sites:
        z = -0.048

        def ring(h, r):
            return [(x + a * r, y + b * r, z + h) for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1))]

        spans = [
            (0, 4.34),
            (3.48, 3.79),
            (6.8, 3.16),
            (10.2, 2.56),
            (13.3, 2.03),
            (16.05, 1.56),
            (18.6, 1.22),
            (21.1, 0.95),
            (23.4, 0.92),
            (26.6, 0.92),
            (29.2, 0.84),
            (32.42, 0.78),
            (35, 0.68),
            (38.3, 0.59),
            (39.4, 0.57),
            (42.46, 0.18),
        ]
        for p in ring(0, 4.34):
            g.box("铁塔", "kerb", (p[0], p[1], 0.29), (1.36, 1.36, 0.85))
        for j, ((h, r), (h2, r2)) in enumerate(zip(spans, spans[1:])):
            bottom, top = ring(h, r), ring(h2, r2)
            for k in range(4):
                A, B = bottom[k - 1], bottom[k]
                C, D = top[k - 1], top[k]
                line(A, C, 0.184 if j < 9 else 0.111)
                line(C, D, 0.105)
                line(A, D, 0.076)
                line(B, C, 0.074)
                if j < 6:
                    mid = tuple((a + b + c + d) / 4 for a, b, c, d in zip(A, B, C, D))
                    for p, q in [(A, C), (B, D)]:
                        line(mid, tuple((u + v) * 0.5 for u, v in zip(p, q)), 0.062)
        for h, l in [(23.4, 6.42), (29.2, 7.48), (35.0, 6.18), (39.4, 4.5)]:
            for side in [-1, 1]:
                for off in [-1, 1]:

                    def pt(t, up):
                        return (
                            x + side * (0.63 + t * (l - 0.63)),
                            y + off * (0.73 - 0.49 * t),
                            z + h + (2.12 - 1.86 * t) * up,
                        )

                    for j in range(5):
                        a, b = j / 5, (j + 1) / 5
                        line(pt(a, 0), pt(b, 0), 0.112)
                        line(pt(a, 1), pt(b, 1), 0.095)
                        line(pt(a, 0), pt(b, 1), 0.064)
                        line(pt(b, 0), pt(a, 1), 0.064)
                    line(pt(1, 1), pt(1, 0))
                for j in range(12 if h < 39 else 0):
                    H = z + h - 0.132 * j
                    cable((x + side * l, y, H), (x + side * l, y, H - 0.09), 0.13, "tile")
    for (x, y), (X, Y) in zip(sites, sites[1:]):
        for h, l in [(21.84, 6.42), (27.64, 7.48), (33.44, 6.18), (39.4, 4.5)]:
            for side in [-1, 1]:

                def at(t):
                    return x + (X - x) * t + side * l, y + (Y - y) * t, h - 0.048 - 6.04 * (4 * t * (1 - t))

                for j in range(28):
                    cable(at(j / 28), at((j + 1) / 28))


def grass():
    m = mat("天然草地", "516332", 0.92, 0, 0.63, "8b9254", 0.017)
    nt = m.node_tree
    p = nt.nodes.get("Principled BSDF")
    ramp = next(n for n in nt.nodes if n.type == "VALTORGB")
    xyz = next(n for n in nt.nodes if n.type == "TEX_COORD")
    n = nt.nodes.new("ShaderNodeTexNoise")
    n.location = (-550, 485)
    n.inputs["Scale"].default_value = 0.043
    n.inputs["Detail"].default_value = 5
    n.inputs["Roughness"].default_value = 0.61
    nt.links.new(xyz.outputs["Object"], n.inputs["Vector"])
    a = nt.nodes.new("ShaderNodeValToRGB")
    a.location = (-264, 485)
    for i, (t, col) in enumerate(((0.25, "3b5928"), (0.74, "decd72"))):
        e = a.color_ramp.elements[i]
        e.position = t
        e.color = (*rgb(col), 1)
    nt.links.new(n.outputs[0], a.inputs[0])
    mix = nt.nodes.new("ShaderNodeMixRGB")
    mix.blend_type = "MULTIPLY"
    mix.inputs[0].default_value = 0.58
    nt.links.new(ramp.outputs[0], mix.inputs[1])
    nt.links.new(a.outputs[0], mix.inputs[2])
    nt.links.new(mix.outputs[0], p.inputs["Base Color"])
    return m


def build():
    import time

    st = time.time()
    D = bpy.data
    col = D.collections.new("西直道 · 背景树带与宿舍轮廓")
    bpy.context.scene.collection.children.link(col)
    rnd = Random(615519)
    u = rnd.uniform

    def put(name, data, p=(0, 0, 0), s=(1, 1, 1), rot=(0, 0, 0)):
        ob = D.objects.new(name, data)
        ob.location = p
        ob.scale = s
        ob.rotation_euler = rot
        col.objects.link(ob)
        return ob

    library = dict(
        white=mat("阳台抹灰", "919da4", 0.83, 0, 1.75, "b6bec0"),
        render=mat("宿舍涂料", "8b96a3", 0.79, 0, 1.16, "aab3b5"),
        glass=mat("灰蓝玻璃", "24323a", 0.22, 0.38),
        curtain=mat("窗帘背光", "535b5d", 0.35, 0.21),
        frame=mat("窗框", "555a5d", 0.44, 0.35),
        rail=mat("铝扶手", "9c9e9b", 0.35, 0.56),
        tile=mat("深色阳台边", "586b7d", 0.66),
        red=mat("赭色柱脚", "803735", 0.62),
        ground=mat("林下", "293624", 0.87, 0, 1.0, "676348"),
        kerb=mat("道牙", "928e83"),
        road=mat("校道", "545452", 0.8, 0, 12, "797975"),
        twig=mat("树皮 · 细梢", "675f53", 0.83, 0, 13, "a4a399", 0.005),
        bark=mat("树皮 · 南方常绿木", "39332d", 0.8, 0, 22, "8b8a80", 0.012),
    )

    library.update(
        green=grass(),
        lattice=mat("塔身镀锌钢", "879293", 0.58, 0.51),
        wire=mat("架空线", "45474a", 0.57, 0.48),
        roof=mat("雨水痕", "7b8181", 0.8, 0, 0.63, "acafb2"),
        curb=mat("石缘", "9e9b93", 0.76, 0, 8, "c0bdb5"),
    )
    g = Geometry()
    # Deep field beyond the track. No tree or road coordinates overlap the oval's turf.
    g.box("承托", "green", (45, 0, -0.5575), (2300, 2300, 1.025))
    # The west street lies on a separate bench. Leave a cut for a ramp to the north gate.
    g.box("西岸地被", "green", (-553, 0, 0.474), (1089.6, 2280, 1.232))
    for a, b in [(-1140, 47.16), (59.43, 1140)]:
        g.box("西岸坡台", "green", (-5.40, (a + b) / 2, 0.471), (5.60, b - a, 1.238))
        g.box("西岸挡石", "kerb", (-2.655, (a + b) / 2, 0.489), (0.109, b - a, 1.117))

    def lane(name, centre, width, y0, y1, height, axis=0):
        def strip(cw, w, a, b, h, t, k):
            xy = (cw, (a + b) / 2) if axis == 0 else ((a + b) / 2, cw)
            wh = (w, b - a) if axis == 0 else (b - a, w)
            g.box(name, k, (*xy, height + h - t * 0.5), (*wh, t))

        strip(centre, width, y0, y1, 0.022, 0.075, "road")
        for s in [-1, 1]:
            c = centre + s * (width / 2 + 0.082)
            if name == "西侧校道" and s == 1:
                for a, b in [(y0, 47.16), (59.43, y1)]:
                    strip(c, 0.165, a, b, 0.152, 0.18, "curb")
            else:
                strip(c, 0.165, y0, y1, 0.152, 0.18, "curb")
            strip(c - s * 0.36, 0.078, y0, y1, 0.027, 0.012, "white")
        for y in np.arange(y0, y1 - 3.0, 6.08):
            strip(centre, 0.103, y, y + 2.53, 0.027, 0.009, "white")

    lane("西侧校道", -11.44, 6.47, -550, 550, 1.09)
    lane("宿舍外环", -31.33, 6.75, -560, 560, 1.09)
    lane("东侧校道", 170, 7.03, -535, 535, -0.045)
    for h in [-128.0, 132.0]:
        lane("林间横路", h, 6.7, -2.60, 166.4, -0.045, 1)
    for h in [-92.0, 93.0]:
        lane("西侧连接道", h, 5.85, -27.95, -14.83, 1.09, 1)
    # Ramp with a level throat beside the gate. Avoid double faces at the street lip.
    for yy, span, off in [(53.295, 12.27, 0.0), (47.23, 0.14, 0.102), (59.36, 0.14, 0.102)]:
        for a, b, h1, h2 in [
            (-8.208, -7.91, 1.112, 1.111),
            (-7.91, -2.77, 1.111, 0.0),
            (-2.77, -2.60, 0.0, 0.0),
        ]:
            p = [(a, yy - span / 2), (b, yy - span / 2), (b, yy + span / 2), (a, yy + span / 2)]
            verts = [(*v, -0.055) for v in p] + [(*v, h + off) for v, h in zip(p, (h1, h2, h2, h1))]
            g.mesh("西北门坡道", "curb" if off else "road", verts, _geom.faces(4))
    grids(g)
    for y in [-68, -42, -15, 14, 55, 83, 128, 162]:
        g.box("宅间小路", "kerb", (-66, y, 1.071), (66.0, 2.14, 0.083))
    for y in (-88, -73, -61, -52, -42, -13, 2, 13, 27, 33, 55, 72, 80):
        g.box("路缘", "curb", (-30.92, y, 1.06), (32.3, 1.71, 0.089))
    for (group, key), (v, f) in g.buffers.items():
        put(group + " · " + key, mesh(group, v, f, library[key]))

    # Multiple building groups use the same balcony, AC and guard meshes.
    g = Geometry()
    facade(g, u)
    # Duplicate apartments have rear windows facing the access lane.
    for j in range(12):
        for floor in range(6):
            y = -3.62 - 3.64 * j
            h = 2.91 + floor * 3.44
            g.box("背窗", "glass", (-35.51, y, h), (0.14, 1.96, 1.6))
            for o in (-0.96, 0, 0.96):
                g.box("窗框", "frame", (-35.6, y + o, h), (0.065, 0.048, 1.6))
            for o in (-0.83, 0.83):
                g.box("窗檐", "white", (-35.65, y, h + o), (0.33, 2.18, 0.106))
    g.box("露台", "roof", (-29.55, -23.61, 22.047), (11.36, 43.08, 0.20))
    for y in [-6.8, -38.46]:
        g.box("楼梯间", "render", (-30.0, y, 23.41), (6.0, 4.75, 2.73))
        g.box("楼梯间", "white", (-30.0, y, 24.87), (6.51, 5.14, 0.24))
    for x in [-33.21, -25.92]:
        g.box("机房栏边", "white", (x, -23.53, 22.35), (0.13, 20.84, 0.43))
    # Gable stairwell windows, external drainage, slabs and weathered plinth.
    for edge, sign in [(-45.62, -1), (-1.52, 1)]:
        for dx in [-34.42, -23.55]:
            g.rod(
                "落水管", "curb", (dx, edge + sign * 0.16, 1.04), (dx, edge + sign * 0.16, 22.42), 0.084, 8
            )
        g.box("楼端", "tile", (-29.5, edge, 1.55), (12.48, 0.41, 1.16))
        for j in range(6):
            h = 2.81 + 3.44 * j
            g.box("层线", "render", (-29.54, edge, h + 1.34), (12.52, 0.35, 0.16))
            for x in [-31.65, -27.5]:
                g.box("楼梯窗", "glass", (x, edge + sign * 0.17, h), (1.68, 0.125, 1.67))
                for z in (h - 0.85, h + 0.86):
                    g.box("雨檐", "white", (x, edge + sign * 0.24, z), (1.92, 0.4, 0.088))
                g.box("中梃", "frame", (x, edge + sign * 0.247, h), (0.073, 0.054, 1.69))
                g.box("横梃", "frame", (x, edge + sign * 0.247, h + 0.35), (1.68, 0.059, 0.052))
            g.box("楼梯间", "tile", (-29.58, edge + sign * 0.217, h), (0.53, 0.16, 3.46))
    for x in (-33.31, -25.74):
        for j in range(5):
            g.box("屋面风井", "white", (x, -14.7 - 4.41 * j, 22.72), (0.77, 0.84, 1.18))
            g.box("屋面风井", "tile", (x, -14.7 - 4.41 * j, 23.31), (0.83, 0.97, 0.13))
    stack = [(key, mesh(group, v, f, library[key])) for (group, key), (v, f) in g.buffers.items()]

    def dorm(x, y, z, angle=0.0, scale=1.0):
        # Prototype ground plane z=1.00; offsets keep the outer shell flush.
        for key, data in stack:
            put("校园居住组团 · " + key, data, (x, y, z + 1 - scale), (1.0, 1.0, scale), (0, 0, angle))

    # Site footprints approximated from the campus base.json, OpenStreetMap
    # contributors (ODbL): 1159609632–1159609641, 205491391.
    footprint = [
        (-80, 109, -38, 122),
        (-138, 110, -96, 123),
        (-198, 111, -156, 124),
        (-86, 38, -38, 49),
        (-68, -59, -37, -49),
        (-110, -34, -38, -22),
        (-199, 141, -40, 154),
        (-145, 37, -97, 49),
        (-154, 62, -39, 73),
        (-130, -8, -37, 5),
    ]
    for j, (x1, y1, x2, y2) in enumerate(footprint):
        n = max(1, round((x2 - x1) / 41))
        for part in range(n):
            cx = x1 + (part + 0.5) * (x2 - x1) / n
            cy = (y1 + y2) * 0.5
            length = (x2 - x1) / n
            sy = (length - 0.15) / 43.68
            sx = (y2 - y1) / 12.0
            for key, data in stack:
                put(
                    "启林南 · 宿舍 " + str(1159609632 + j) + " · " + key,
                    data,
                    (cx - 23.64 * sy, cy + 29.49 * sx, 0.0),
                    (sx, sy, 1.0),
                    (0, 0, pi / 2),
                )
    # Stepped mass of the canteen at the distant north edge.
    g = Geometry()
    for x1, y1, x2, y2, h in [(-109, 172, -30, 208, 16), (-100, 208, -48, 246, 12.1)]:
        x = (x1 + x2) / 2
        y = (y1 + y2) / 2
        g.box("饭堂", "render", (x, y, h / 2 + 0.94), (x2 - x1, y2 - y1, h))
        g.box("饭堂", "roof", (x, y, h + 1), (x2 - x1 + 1, y2 - y1 + 1, 0.38))
        for i in range(int(h // 4)):
            g.box("饭堂窗带", "glass", (x, y, 3.35 + i * 4), (x2 - x1 + 0.24, y2 - y1 + 0.25, 2.1))
            g.box("饭堂窗檐", "white", (x, y, 4.45 + i * 4), (x2 - x1 + 1, y2 - y1 + 1, 0.2))
            for xx in np.arange(x1 + 1, x2, 3.7):
                g.box("饭堂竖框", "frame", (xx, y, 3.35 + i * 4), (0.14, y2 - y1 + 0.45, 2.11))
    for (group, key), (v, f) in g.buffers.items():
        put(group + " · " + key, mesh(group, v, f, library[key]))
    # Sparse skyline impressions only, separate from the mapped dormitories.
    # Keep the existing planting random stream independent of these choices.
    for _ in range(48):
        rnd.random()
    for x, y, angle, scale in [
        (-244, -106, 0, 0.85),
        (-288, -53, 0, 0.97),
        (-244, 159, 0, 0.78),
        (243, -228, pi, 0.84),
        (293, 171, pi, 0.72),
        (0, -205, pi / 2, 0.91),
        (62, -269, pi / 2, 0.80),
        (48, 205, -pi / 2, 0.78),
        (234, 269, -pi / 2, 0.89),
    ]:
        dorm(x, y, 0 if x < 0 else -1.09, angle, scale)
    leaf = leaf_material()
    buds = {}

    def plant(x, y, h, r, k="tree", density=1.0, seed=None, z=1.043):
        g = Geometry()
        if seed is None:
            seed = rnd.randrange(1000, 12000)
        getattr(trees, k)(g, x, y, z, h, r, seed)
        for (label, key), (v, f) in g.buffers.items():
            put("林木 · " + label, mesh(label, v, f, library["bark"], True))
        for kind, index, pt, scale, rot in g.crowns:
            copies = int(density) + (u(0, 1) < density % 1)
            for t in range(copies):
                i = (index + t * 3) % 9 if kind == "leaves" else index
                key = kind, i
                if key not in buds:
                    buds[key] = shoot(kind, i, leaf)
                ang = (
                    rot
                    if t == 0
                    else (rot[0] + u(-0.48, 0.46), rot[1] + u(-0.41, 0.33), rot[2] + u(0.9, 4.8))
                )
                mult = 1 if t == 0 else u(0.57, 0.86)
                size = (mult * scale[0], mult * scale[1], mult * scale[2])
                put("枝梢 · " + kind, buds[key], pt, size, ang)

    # Slim, more irregular roadside crowns. Secondary twigs between the
    # structural limbs soften the geometric silhouette of the game trees.
    def roadside(x, y, h, r, seed, open_crown=False):
        rr = Random(seed)
        g = Geometry()
        trees.tree(g, x, y, 1.053, h, r, seed)
        twigs = Geometry()

        def offset(a, az, l, dz):
            return a + Vector((l * cos(az), l * sin(az), dz))

        for (label, key), (v, f) in g.buffers.items():
            if label == "Evergreen":
                buf = np.asarray(v)
                for a in range(0, len(buf)):
                    k = 10 if a < 40 else 6
                    i = a // k * k if a < 40 else (a - 40) // 6 * 6 + 40
                    if i == a:
                        mid = buf[i : i + k].mean(axis=0)
                        factor = (0.53 if a < 40 else 0.32) if open_crown else (0.72 if a < 40 else 0.59)
                        buf[i : i + k] = mid + (buf[i : i + k] - mid) * factor
                v = buf.tolist()
            put("行道 · " + label, mesh(label, v, f, library["bark"], True))

        def burst(p, ang, length, n, level):
            q = offset(p, ang, length, rr.uniform(-0.22, 0.85) * length)
            s = offset(p, ang + 0.25, length * 0.44, (q.z - p.z) * 0.49 + length * 0.074)
            trees._sweep(
                twigs,
                "西侧林荫",
                "bark",
                [tuple(p), tuple(s), tuple(q)],
                [0.009 * (n + 1) ** 1.37, 0.006 * (n + 1) ** 1.37, 0.004 * (n + 1) ** 1.37],
                5,
            )
            if n:
                for j in range(3):
                    burst(
                        q if j != 1 else s,
                        ang + (j - 1) * rr.uniform(0.53, 1.48),
                        length * rr.uniform(0.45, 0.74),
                        n - 1,
                        level,
                    )
            elif rr.random() < level:
                index = rr.randrange(9)
                key = "leaves", index
                if key not in buds:
                    buds[key] = shoot(*key, leaf)
                sc = rr.uniform(0.20, 0.39) if open_crown else rr.uniform(0.36, 0.59)
                put(
                    "林下细梢",
                    buds[key],
                    q,
                    (sc, sc * 0.84, sc * 1.15),
                    (0.53, rr.uniform(-0.26, 0.64), ang),
                )

        for j in range(4 if open_crown else 9):
            start = Vector((x, y, 1.04 + h * (0.18 + 0.008 * j)))
            burst(
                start,
                rr.uniform(-0.42, 0.53) + j * 2.41,
                rr.uniform(0.63, 1.56),
                2,
                0.10 if open_crown else 0.43,
            )
        for (label, key), (v, f) in twigs.buffers.items():
            put("林下细枝", mesh(label, v, f, library["twig"], True))
        # Grey, tapering second- and third-year wood. Attach twigs to
        # the calibrated branch nodes, maintaining different habit on each tree.
        twigbox = Geometry()
        twngr = Random(seed * 47 + 9)
        kw = twngr.uniform

        def fork(p, angle, lift, length, t, n):
            q = offset(p, angle, length, length * lift)
            el = offset(
                p, angle + kw(-0.18, 0.18), length * 0.53, (q.z - p.z) * 0.61 + kw(-0.05, 0.06) * length
            )
            trees._sweep(
                twigbox,
                "侧枝",
                "bark",
                [tuple(p), tuple(el), tuple(q)],
                [t, t * 0.66, max(0.0016, t * 0.44)],
                5 if n >= 2 else 3,
            )
            if n > 0:
                fork(
                    q,
                    angle + kw(-0.43, 0.43),
                    lift + kw(-0.34, 0.31),
                    length * kw(0.56, 0.82),
                    t * 0.64,
                    n - 1,
                )
                fork(
                    el,
                    angle + twngr.choice([1, -1]) * kw(0.48, 1.13),
                    kw(-0.52, 0.68),
                    length * kw(0.49, 0.73),
                    t * 0.54,
                    n - 1,
                )
                if twngr.random() < 0.67:
                    fork(
                        q,
                        angle + twngr.choice([1, -1]) * kw(0.37, 1.09),
                        kw(-0.64, 0.5),
                        length * kw(0.41, 0.67),
                        t * 0.48,
                        n - 1,
                    )
            elif twngr.random() < (0.18 if open_crown else 0.31):
                key = ("leaves", twngr.randrange(9))
                if key not in buds:
                    buds[key] = shoot(*key, leaf)
                k = kw(0.168, 0.303)
                put(
                    "疏叶细梢",
                    buds[key],
                    q,
                    (k, k * kw(0.57, 0.81), k * kw(0.67, 1.2)),
                    (kw(-0.54, 0.4), kw(-0.71, 0.54), angle),
                )

        for i in range(12 if open_crown else 8):
            p = Vector((x, y, 1.08 + h * kw(0.177, 0.222)))
            fork(p, kw(-0.43, 0.44) + 2.41 * i, kw(-0.024, 0.96), kw(0.69, 1.34), kw(0.010, 0.019), 3)
        for (label, key), (v, f) in twigbox.buffers.items():
            put("树梢 · 细枝", mesh(label, v, f, library["twig"], True))
        for kind, index, p, scale, rot in g.crowns:
            key = kind, index
            if key not in buds:
                buds[key] = shoot(kind, index, leaf)
            put("弯梢", buds[key], p, tuple(a * (0.63 if open_crown else 1.0) for a in scale), rot)

    for j, (x, y, h, r, thin) in enumerate(
        [
            (-5.74, 8.8, 10.7, 3.8, False),
            (-5.32, 2.71, 9.8, 3.8, False),
            (-5.41, -2.33, 9.4, 3.25, True),
            (-6.65, -7.87, 9.25, 3.1, True),
            (-5.2, -11.31, 10.7, 3.21, True),
            (-5.45, -16.75, 8.3, 3.48, False),
            (-4.91, -22.8, 8.3, 3.61, False),
            (-6.45, -27.03, 10.2, 4.62, False),
        ]
    ):
        roadside(x, y, h, r, 6150 + j, thin)
    for j in range(5):
        plant(
            u(-6.8, -5.45),
            -33.1 - 5.86 * j,
            u(8.3, 11.72),
            u(4.0, 5.23),
            "banyan" if j % 2 else "tree",
            1.28,
        )
    for j in range(10):
        if j in (2, 4, 6):
            continue
        plant(
            u(-19.4, -15.65),
            -54 + j * 5.7 + u(-1, 1),
            u(9.0, 12.35),
            u(3.55, 5.17),
            "banyan" if j in (0, 1, 9) else "tree",
            1.15,
        )

    # Low hedges run parallel to the fence, leaving a gap at the main entrance.
    for j in range(74):
        y = -32 + j * 1.085 + u(-0.27, 0.27)
        plant(u(-5.15, -4.05), y, u(0.75, 1.19), u(0.63, 1.12), "shrub", 1.23)
    for j in range(11):
        plant(u(-6.15, -5.72), 13.75 + j * 5.95, u(8.0, 10.4), u(3.2, 3.86), "tree", 1.11) if j not in (
            6,
            7,
            8,
        ) else None
    crowns = [sapling(j, leaf, library["bark"]) for j in range(7)]
    understory = [sapling(j, leaf, library["bark"], True) for j in range(4)]
    count = [0, 0]

    def tree(x, y, r, h, brush=False):
        # Do not put the tree roots, canopy, or a shrub in any sports envelope.
        clearance = ((x - 49.08) ** 2 + max(0, abs(y) - 42.195) ** 2) ** 0.5 - 46.88
        if clearance < 5.0 + r * 1.37 and x > -2.6:
            return
        if 96 - r * 2.15 <= x <= 146 + r * 2.15 and -62 - 2.24 * r < y < 80 + 2.24 * r:
            return
        if -36 < x < -27:
            return
        if x < -33 and -100 < x and any(abs(y - yy) < 1.45 for yy in [-68, -42, -15, 14, 55, 83, 128, 162]):
            return
        if x < -35 and any(
            x1 - r * 0.65 < x < x2 + r * 0.65 and y1 - r * 0.65 < y < y2 + r * 0.65
            for x1, y1, x2, y2 in footprint
        ):
            return
        if -111 < x < -28 and 170 < y < 249:
            return
        if x < -2.6 and 48 - r < y < 60 + r and x > -8.21:
            return
        if (abs(x - 153) < 6 and abs(y - 94) < 7) or (abs(x - 157) < 7 and abs(y + 107) < 6):
            return
        if -15.3 < x < -7.6 or 165.9 < x < 174.2:
            return
        if x > -3 and (128 < y < 136 or -132 < y < -124):
            return
        bank = understory if brush else crowns
        data = rnd.choice(bank)
        spread = r / (1.7 if brush else 3.5)
        scale = (spread, spread * u(0.83, 1.16), h / (2 if brush else 10))
        rot = (0.0, 0.0, u(0, tau))
        p = (x, y, 1.057 if x < -2.61 else -0.065)
        if 96 < x < 117 and -116 < y < -62:
            return
        if -8.5 < x < -2.6 and 45.4 < y < 61.2:
            return
        for m in data:
            put("场外绿带 · " + ("灌木" if brush else "乔木"), m, p, scale, rot)
        count[int(brush)] += 1

    # Arc-shaped double shelter belts in front of the existing campus woodland.
    for sign in [-1, 1]:
        for radius, n in [(58.8, 31), (65.6, 33)]:
            for j in range(n):
                a = pi * (j + 0.35 + u(-0.31, 0.31)) / n
                x = 49.08 + radius * cos(a)
                y = sign * (42.195 + radius * sin(a))
                if x < -0.1 or abs(y) < 57:
                    continue
                tree(x, y, u(3.56, 5.38), u(8.77, 14.35))
        for j in range(78):
            a = pi * (j + 0.61 + u(-0.31, 0.31)) / 78
            radius = u(54.06, 56.74)
            x = 49.08 + radius * cos(a)
            y = sign * (42.195 + radius * sin(a))
            if x < -0.1 or abs(y) < 57:
                continue
            tree(x, y, u(0.87, 1.54), u(0.82, 2.08), True)
        for j in range(165):
            x = u(-2, 164)
            y = sign * u(63, 124)
            if ((x - 49.08) ** 2 + max(0, abs(y) - 42.195) ** 2) ** 0.5 < 67:
                continue
            tree(x, y, u(3.04, 5.42), u(8.71, 15.92))
        for i in range(115):
            x = u(0.0, 160.0)
            y = sign * u(70.0, 123.0)
            tree(x, y, u(0.98, 2.64), u(1.11, 3.68), True)
        for j in range(35):
            tree(u(-6.88, -5.57), sign * (59 + 5.88 * j), u(3.35, 4.59), u(9.87, 14.93))
    for j in range(37):
        y = -113 + 6.33 * j
        if not (48 < y < 60 or abs(abs(y) - 92) < 4.8 or -55 < y < 6):
            tree(u(-20.0, -17.0), y, u(3.4, 4.15), u(9.0, 13.75))
    for j in range(75):
        tree(u(-20.1, -17.68), -84 + j * 2.27, u(1.3, 2.24), u(0.78, 2.29), True)
    for i in range(3):
        for j in range(42):
            tree(
                152.54 + i * 5.42 + u(-0.92, 0.92),
                -119 + 5.71 * j + u(-1.27, 1.27),
                u(3.28, 4.61),
                u(9.0, 16.3),
            )
    for j in range(54):
        tree(u(147.7, 149.6), -65 + j * 2.39, u(0.81, 1.39), u(0.85, 1.96), True)
    # Tree strips buffer the distant campus buildings and soften the horizon.
    for ix in (-218, -163, -117, -98, -70, -43, -24, 182, 196, 215, 232, 246):
        for iy in range(-28, 29):
            tree(ix + u(-1.73, 1.73), iy * 7.3 + u(-2, 2), u(3.2, 5.81), u(9.3, 16.5))
    for sign in (-1, 1):
        for y in (144, 159, 175, 188, 211, 277, 284):
            for i in range(-22, 33):
                tree(7.49 * i + u(-1.7, 1.7), y * sign + u(-1.8, 1.8), u(3.54, 6.52), u(8.11, 17.64))
    for i in range(130):
        tree(u(-210, -40), u(-126, 116), u(2.73, 5.35), u(8.0, 15.0))
    print("STADIUM SURROUNDS", count, len(col.objects), round(time.time() - st, 2), "s", flush=True)
    return col

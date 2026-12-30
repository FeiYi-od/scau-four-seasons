# SPDX-License-Identifier: GPL-3.0-only
"""Cycles detailing for the existing east avenue. No new planting positions."""

from math import cos, pi, sin, tau
from random import Random

import bpy
from mathutils import Vector
import numpy as np
import stadium_grove as grove


def _surface(soil=False):
    """Layer stains, broken patches of lichen and fine grooves in metres."""
    colors = ("342d28", "594a40", "887259", "827e4d") if soil else ("251e1b", "503932", "9c8a74", "c7bca0")
    m = bpy.data.materials.new("精细树 · " + ("磨损土壤" if soil else "树皮与地衣"))
    m.diffuse_color = (*grove.rgb(colors[1]), 1)
    m.use_nodes = True
    nodes = m.node_tree.nodes
    link = m.node_tree.links.new
    p = nodes.get("Principled BSDF")
    p.inputs["Roughness"].default_value = 0.91 if soil else 0.79
    xyz = nodes.new("ShaderNodeNewGeometry").outputs["Position"]
    stretch = nodes.new("ShaderNodeVectorMath")
    stretch.operation = "MULTIPLY"
    link(xyz, stretch.inputs[0])
    stretch.inputs[1].default_value = (1, 0.65, 1) if soil else (1, 1, 0.24)

    def field(scale, coords, detail):
        n = nodes.new("ShaderNodeTexNoise")
        n.inputs["Scale"].default_value = scale
        n.inputs["Detail"].default_value = detail
        n.inputs["Roughness"].default_value = 0.66
        n.inputs["Distortion"].default_value = 0.28
        link(coords, n.inputs[0])
        return n.outputs["Fac"]

    large = field(1.64 if soil else 6, stretch.outputs[0], 6)
    speckle = field(28 if soil else 43, xyz, 4)
    grain = field(160 if soil else 117, stretch.outputs[0], 3)
    mix = nodes.new("ShaderNodeMixRGB")
    mix.inputs[0].default_value = 0.36
    link(large, mix.inputs[1])
    link(speckle, mix.inputs[2])
    ramp = nodes.new("ShaderNodeValToRGB")
    ramp.color_ramp.elements.remove(ramp.color_ramp.elements[1])
    for i, pos in enumerate((0.36, 0.475, 0.551, 0.63)):
        stop = ramp.color_ramp.elements[0] if not i else ramp.color_ramp.elements.new(pos)
        stop.position = pos
        stop.color = (*grove.rgb(colors[i]), 1)
    link(mix.outputs[0], ramp.inputs[0])
    link(ramp.outputs[0], p.inputs["Base Color"])
    last = None
    for scale, field_out in ((0.008, speckle), (0.0031, grain)):
        bump = nodes.new("ShaderNodeBump")
        bump.inputs["Distance"].default_value = scale
        bump.inputs["Strength"].default_value = 0.63
        link(field_out, bump.inputs["Height"])
        if last is not None:
            link(last, bump.inputs["Normal"])
        last = bump.outputs[0]
    link(last, p.inputs["Normal"])
    return m


def _override(o, m):
    # Keep the original mesh material and vertex colours for the lightweight GLB.
    o.material_slots[0].link = "OBJECT"
    o.material_slots[0].material = m


def _season():
    m = grove.leaf_material()
    m.name = "精细树 · 常绿叶与老叶"
    nt = m.node_tree
    vertex = next(n for n in nt.nodes if n.type == "VERTEX_COLOR")
    consumers = [edge.to_socket for edge in vertex.outputs[0].links]
    warm = nt.nodes.new("ShaderNodeVectorMath")
    warm.operation = "MULTIPLY_ADD"
    warm.inputs[1].default_value = (1.47, 0.92, 0.81)
    warm.inputs[2].default_value = (0.022, 0.014, 0.006)
    nt.links.new(vertex.outputs[0], warm.inputs[0])
    for socket in consumers:
        nt.links.new(warm.outputs[0], socket)
    return m


class Blades:
    """Fold a pointed leaf along a paler rib and curl its tip."""

    def __init__(self):
        self.v, self.f, self.c = [], [], []

    def add(self, p, a, length, width, droop, color, tilt=0, curl=0.14):
        front = Vector((cos(a), sin(a), -droop))
        side = Vector((-sin(a), cos(a), tilt))
        base = len(self.v)
        for i, (t, w) in enumerate(((0, 0.055), (0.36, 0.91), (0.62, 1), (0.86, 0.61), (1, 0.04))):
            center = p + length * t * front
            center.z += length * (curl * sin(pi * t) - droop * t * (t - 1) * 0.89)
            for sign in (-1, 0, 1):
                v = center + sign * w * width * side
                v.z += w * width * (0.17 if not sign else -0.12)
                self.v.append(v)
                self.c.append((*[channel * (1.15 if not sign else 0.86) for channel in color], 1))
            if i:
                for k in (base + 3 * i - 3, base + 3 * i - 2):
                    self.f.append((k, k + 3, k + 4, k + 1))

    def data(self, name, material):
        data = grove.mesh("精细树 · " + name, self.v, self.f, material, True)
        pigment = data.color_attributes.new(name="Chlorophyll", type="BYTE_COLOR", domain="POINT")
        pigment.data.foreach_set("color", np.asarray(self.c, dtype="f").ravel())
        data.color_attributes.active_color = pigment
        return data


def _trim(v, owners):
    """Limit new growth next to the 106.34 m wire fence, preserving shared meshes."""
    points = np.asarray(v, dtype="f")
    # Project into the east direction of every instance of this prototype.
    extent = np.zeros(len(points), dtype="f")
    for o in owners:
        a = o.rotation_euler.z
        east = (points[:, 0] * cos(a) - points[:, 1] * sin(a)) * o.scale.x
        np.maximum(extent, east, out=extent)
    mask = extent > 1.53
    d = extent[mask]
    points[mask, :2] *= ((1.53 + 0.05 * np.tanh((d - 1.53) / 0.05)) / d)[:, None]
    return points.tolist()


def _details(index, bark, leaf, owners):
    # Reuse exactly the wood seed from stadium_grove.sapling. All fine twigs
    # start on the actual termini of the existing tree, even after rotation.
    source = grove.Geometry()
    grove.trees.tree(source, 0, 0, 0, 10.0, 3.5, 300 + index)
    rng = Random(1729 + index)
    u = rng.uniform
    wood = grove.Geometry()
    blades = Blades()
    palette = [grove.rgb(c) for c in ("738041", "8d8a49", "a3914d", "65743d", "a5653f", "844731")]

    def branch(points, radii, sides=5):
        grove.trees._sweep(wood, "Shoot", "bark", points, radii, sides, 0.07)

    for _, _, p, size, rot in source.crowns:
        origin = Vector(p)
        for i in range(6):
            a = rot[2] + i * 2.4 + u(-0.4, 0.4)
            direction = Vector((cos(a), sin(a), u(-0.39, 0.92))) * size[0] * u(0.54, 1.01)
            tip = origin + direction
            mid = origin.lerp(tip, 0.56) + Vector((-0.14 * sin(a), 0.14 * cos(a), u(0.02, 0.18)))
            branch([origin, mid, tip], [0.016, 0.009, 0.003])
            # A few shoots have only a terminal bud, leaving an irregular fringe.
            dry = rng.random() < 0.16
            tone = rng.choice((0, 0, 1, 2, 3, 3, 3, 4))
            for j in range(1 if dry else 10):
                pos = mid.lerp(tip, 1 - j * 0.098)
                az = a + (-1 if j % 2 else 1) * u(0.32, 1.67)
                length = u(0.039, 0.065) if dry else u(0.159, 0.30)
                color = palette[5 if dry else (tone if rng.random() < 0.7 else rng.randrange(4))]
                blades.add(pos, az, length, length * u(0.146, 0.204), u(-0.24, 0.93), color, u(-0.5, 0.54))

    # Follow the trunk's original four cross sections for the exposed flutes.
    trunk = next(iter(source.buffers.values()))[0]
    centers = [sum((Vector(p) for p in trunk[i : i + 10]), Vector()) / 10 for i in (0, 10, 20, 30)]
    radius = (Vector(trunk[20]) - centers[2]).length
    for i in range(9):
        a = i * 2.4 + u(-0.24, 0.24)
        path = []
        for j, (level, width, height) in enumerate(
            (
                (3, 0.67, None),
                (2, 0.95, None),
                (1, 1.12, None),
                (0, 1.59, 0.24),
                (0, 2.51, 0.147),
                (0, u(3.1, 4.5), 0.056),
                (0, 5.1, -0.022),
            )
        ):
            angle = a + 0.18 * sin(j * 1.15 + i) + u(-0.055, 0.055)
            point = centers[level] + Vector((cos(angle), sin(angle), 0)) * radius * width
            if height is not None:
                point.z = height
            path.append(point)
        branch(path, [0.008, 0.015, 0.033, 0.058, 0.039, 0.023, 0.003], 8)
    v, f = next(iter(wood.buffers.values()))
    blades.v = _trim(blades.v, owners)
    stem = grove.mesh("精细树 · 根颈与末梢", _trim(v, owners), f, bark, True)
    return stem, blades.data("嫩芽老叶", leaf)


def build():
    col = bpy.data.collections.new("精细树 · 东侧")
    bpy.context.scene.collection.children.link(col)
    originals = [o for o in bpy.data.objects if o.name.startswith("球场行道树")]
    wood = [o for o in originals if o.data.name.startswith("复用行道树 · 根与枝")]
    bark, warm, leaf = _surface(), _season(), grove.leaf_material()
    leaf.name = "精细树 · 季节色"
    _override(bpy.data.objects["树池土带"], _surface(True))
    for o in originals:
        _override(o, bark if o in wood else warm)
    litter = Blades()
    rng = Random(3621)
    u = rng.uniform
    library = {}
    for i, data in enumerate(sorted({o.data for o in wood}, key=lambda m: m.name), 1):
        library[data] = _details(i, bark, leaf, [o for o in wood if o.data == data])
    palette = [grove.rgb(c) for c in ("845134", "ac854b", "563e27", "735335", "534836", "b79b65")]
    for o in wood:
        for data in library[o.data]:
            ob = bpy.data.objects.new(data.name, data)
            ob.location, ob.rotation_euler, ob.scale = o.location, o.rotation_euler, o.scale
            col.objects.link(ob)
        for _ in range(79):
            a = u(0, tau)
            distance = u(0.25, 2.64)
            x, y = o.location.x + distance * cos(a), o.location.y + distance * sin(a)
            if not (102.98 < x < 105.83 and -58.79 < y < 78.6):
                continue
            if x > 104.44 and (7 < y < 9.75 or 42.8 < y < 45.6):
                continue
            length = u(0.046, 0.106)
            litter.add(
                Vector((x, y, -0.0057)),
                u(0, tau),
                length,
                length * 0.183,
                0,
                rng.choice(palette),
                u(-0.13, 0.13),
                u(0.038, 0.11),
            )
    ob = bpy.data.objects.new("精细树 · 薄落叶", litter.data("薄落叶", leaf))
    col.objects.link(ob)

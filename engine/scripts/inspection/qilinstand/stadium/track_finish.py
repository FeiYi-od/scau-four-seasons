# SPDX-License-Identifier: GPL-3.0-only
"""Light chalking, aggregate and foot traffic on Qilin South's playing surfaces."""

from math import tau

import bpy


# Linear colour of the exposed substrate (lines) or the sun-faded pigment.
FINISHES = {
    "跑道 · 蓝色 EPDM 原生颗粒": ("oval", (0.32, 0.43, 0.55)),
    "D 区 · 朱红胶粒": ("oval", (0.63, 0.26, 0.19)),
    "跑道 · 耐磨白线": ("stripe", (0.058, 0.10, 0.17)),
    "跑道 · 麦黄色辅助标线": ("stripe", (0.058, 0.10, 0.17)),
    "红胶 · 跳远区": ("runway", (0.69, 0.31, 0.22)),
    "钛白标线": ("takeoff", (0.39, 0.074, 0.050)),
    "防滑橡胶压边": ("trim", (0.20, 0.18, 0.15)),
    "硅 PU · 暗玫红": ("court", (0.75, 0.36, 0.37)),
    "硅 PU · 青蓝": ("court", (0.34, 0.60, 0.63)),
    "排球场 · 外沿青灰": ("court", (0.34, 0.47, 0.49)),
    "界漆 · 暖白": ("stripe", (0.17, 0.19, 0.22)),
}


def layer(material, kind, tint):
    tree = material.node_tree
    shader = next(n for n in tree.nodes if n.type == "BSDF_PRINCIPLED")
    # Leave the original pore normals, aggregate and diffuse palette editable.
    group = bpy.data.node_groups.new("面层磨耗 · " + material.name, "ShaderNodeTree")
    block = tree.nodes.new("ShaderNodeGroup")
    block.node_tree = group
    block.label = "日晒与鞋底磨耗"
    block.location = (shader.location.x - 220, shader.location.y + 320)
    for socket, dtype in (("Base Color", "NodeSocketColor"), ("Roughness", "NodeSocketFloat")):
        for direction in ("INPUT", "OUTPUT"):
            group.interface.new_socket(name=socket, in_out=direction, socket_type=dtype)
        original = shader.inputs[socket]
        if original.is_linked:
            tree.links.new(original.links[0].from_socket, block.inputs[socket])
        else:
            block.inputs[socket].default_value = original.default_value
        tree.links.new(block.outputs[socket], original)

    def node(type_name, *inputs):
        n = group.nodes.new(type_name)
        for target, value in zip(n.inputs, inputs):
            if isinstance(value, bpy.types.NodeSocket):
                group.links.new(value, target)
            else:
                target.default_value = value
        return n

    def op(mode, a, b=0.0):
        n = node("ShaderNodeMath", a, b)
        n.operation = mode
        return n.outputs[0]

    def ramp(v, a, b, c=0.0, d=1.0):
        n = node("ShaderNodeMapRange", v, a, b, c, d)
        n.clamp = True
        return n.outputs[0]

    def blend(a, b, weight, mode="MIX"):
        n = node("ShaderNodeMixRGB", weight, a, b)
        n.blend_type = mode
        return n.outputs[0]

    source = node("NodeGroupInput")
    rgb, rough = source.outputs["Base Color"], source.outputs["Roughness"]
    pos = node("ShaderNodeNewGeometry").outputs["Position"]

    def noise(scale, detail=3.0, stretch=1.0):
        v = pos
        if stretch != 1.0:
            vec = node("ShaderNodeVectorMath", pos, (1.0, stretch, 1.0))
            vec.operation = "MULTIPLY"
            v = vec.outputs[0]
        n = node("ShaderNodeTexNoise", v)
        n.inputs["Scale"].default_value = scale
        n.inputs["Detail"].default_value = detail
        n.inputs["Roughness"].default_value = 0.58
        return n.outputs["Fac"]

    # Use metre-space fields so a patch continues across adjacent meshes.
    mottling = noise(0.48, 4.5)
    scatter = noise(7.6, 3.2)
    cloud = op("ADD", op("MULTIPLY", mottling, 0.68), op("MULTIPLY", scatter, 0.32))
    line = kind in ("takeoff", "stripe")
    if kind in ("runway", "takeoff"):
        # Three 1.22 m approaches, with broken abrasion near the two boards.
        # The boards and side stripes share paint but sit at different heights.
        xyz = node("ShaderNodeSeparateXYZ", pos)
        x, y, z = xyz.outputs[:3]
        yaw = op("MULTIPLY", op("SUBTRACT", x, 97.29), tau / 1.22)
        lane = ramp(op("COSINE", yaw), -0.64, 0.86)
        near = ramp(op("ABSOLUTE", op("ADD", y, 22.66)), 1.7, 20.5, 1.0, 0.0)
        pressure = op("MULTIPLY", lane, near)
        cloud = op("ADD", cloud, op("MULTIPLY", pressure, 0.058))
        if line:
            board = ramp(z, 0.0012, 0.004)
            contact = op("MULTIPLY", pressure, board)
            marks = ramp(noise(53.0, 3.2, 0.19), 0.54, 0.76, 0.0, 0.52)
            rgb = blend(rgb, (0.14, 0.11, 0.085, 1.0), op("MULTIPLY", contact, marks))
            tint = blend((*tint, 1.0), (0.32, 0.28, 0.22, 1.0), board)

    if line:
        # Sparse flecks of the base material show through in weathered patches.
        chip = ramp(noise(228.0, 2.0), 0.625, 0.72)
        worn = ramp(cloud, 0.46, 0.67, 0.085, 0.90)
        undercoat = tint if kind == "takeoff" else (*tint, 1.0)
        rgb = blend(rgb, undercoat, op("MULTIPLY", chip, worn))
        rgb = blend(rgb, (0.40, 0.36, 0.31, 1.0), ramp(scatter, 0.41, 0.69, 0.0, 0.14))
    else:
        if kind == "runway":
            # Pigment of individual 2–4 mm EPDM crumbs. The existing bump
            # already provides the smaller rough pores in the binder.
            granule = node("ShaderNodeTexVoronoi", pos)
            granule.voronoi_dimensions = "2D"
            granule.inputs["Scale"].default_value = 296.0
            seed = node("ShaderNodeSeparateXYZ", granule.outputs["Color"]).outputs[0]
            rgb = blend(rgb, ramp(seed, 0.04, 0.95, 0.43, 1.46), 0.67, "MULTIPLY")
            rgb = blend(
                rgb, (0.055, 0.012, 0.009, 1.0), ramp(granule.outputs["Distance"], 0.56, 0.83, 0.0, 0.41)
            )
        whitening = {"oval": 0.078, "runway": 0.20, "court": 0.136, "trim": 0.12}[kind]
        rgb = blend(rgb, (*tint, 1.0), ramp(cloud, 0.465, 0.692, 0.0, whitening))
        rgb = blend(rgb, ramp(mottling, 0.26, 0.74, 0.84, 1.075), 0.76, "MULTIPLY")
        # Short, irregular sole rubs are strongest in the final strides.
        streak = ramp(noise(24.0, 2.6, 0.29), 0.61, 0.78)
        intensity = ramp(scatter, 0.46, 0.69, 0.01, 0.19)
        if kind == "runway":
            intensity = op("ADD", intensity, op("MULTIPLY", pressure, 0.32))
        rgb = blend(rgb, (0.024, 0.023, 0.022, 1.0), op("MULTIPLY", streak, intensity))

    rough = op("ADD", rough, ramp(cloud, 0.31, 0.68, -0.061, 0.076))
    output = node("NodeGroupOutput")
    group.links.new(rgb, output.inputs["Base Color"])
    group.links.new(rough, output.inputs["Roughness"])

    # Arrange the editable graph by dependency depth, upstream to downstream.
    depths = {}
    for n in group.nodes:
        depth = 1 + max((depths[link.from_node] for pin in n.inputs for link in pin.links), default=-1)
        row = sum(i == depth for i in depths.values())
        n.location = ((depth - 8) * 220, 300 - row * 450)
        depths[n] = depth


def build():
    for name, params in FINISHES.items():
        mat = bpy.data.materials.get(name)
        if mat and mat.node_tree and not mat.get("qilin_finish"):
            layer(mat, *params)
            mat["qilin_finish"] = True

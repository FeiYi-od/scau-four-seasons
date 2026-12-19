# SPDX-License-Identifier: GPL-3.0-only
"""Original pavement, drainage cover and two-lighting-state rig."""

from math import cos, sin, tau
from random import Random

import bpy
from mathutils import Vector

SURFACES = {
    "Kerb": ((0.32, 0.31, 0.28), 0.68, 0),
    "Seams": ((0.025, 0.036, 0.016), 0.9, 0),
    "Road": ((0.189, 0.201, 0.203), 0.67, 0),
    "Paint": ((0.77, 0.501, 0.084), 0.59, 0.04),
    "Casting": ((0.125, 0.109, 0.097), 0.52, 0.65),
    "Asphalt": ((0.039, 0.042, 0.044), 0.76, 0.08),
    "Studio": ((0.53, 0.53, 0.51), 0.64, 0),
    "Leaf.russet": ((0.365, 0.147, 0.035), 0.57, 0),
    "Leaf.olive": ((0.149, 0.175, 0.038), 0.57, 0),
    "Leaf.gold": ((0.473, 0.268, 0.029), 0.57, 0),
}
for j, tint in enumerate((0.79, 0.89, 0.95, 0.99, 1.04, 1.07, 1.11, 1.18)):
    SURFACES[f"Brick{j}"] = ((0.172 * tint, 0.164 * tint, 0.148 * tint), 0.64, 0)


def texture(mat, k, base):
    """Cycles only, with explicit object-space coordinates in metres."""
    nodes, links = mat.node_tree.nodes, mat.node_tree.links
    bs = nodes.get("Principled BSDF")
    if k in ("Wire", "Carbon"):
        bs.inputs["Coat Weight"].default_value = 0.23
        bs.inputs["Coat Roughness"].default_value = 0.18
    if k in ("Studio", "Chrome", "Wire", "Gunmetal", "Nylon"):
        return
    stone = k in ("Road", "Kerb", "Paint", "Casting", "Seams", "Asphalt") or k.startswith("Brick")
    tc = nodes.new("ShaderNodeTexCoord")
    tc.location = -1240, 80
    noise = nodes.new("ShaderNodeTexNoise")
    noise.location = -980, 70
    noise.inputs["Scale"].default_value = 450 if stone else 1120
    noise.inputs["Detail"].default_value = 3
    links.new(tc.outputs["Object"], noise.inputs[0])
    bump = nodes.new("ShaderNodeBump")
    bump.location = -470, -180
    bump.inputs["Strength"].default_value = 0.75 if stone else 0.17
    bump.inputs["Distance"].default_value = 0.0012 if stone else 0.000036
    links.new(noise.outputs[0], bump.inputs["Height"])
    links.new(bump.outputs["Normal"], bs.inputs["Normal"])
    if not stone:
        return
    mottle = nodes.new("ShaderNodeTexNoise")
    mottle.location = -980, 550
    mottle.inputs["Scale"].default_value = 11.4
    mottle.inputs["Detail"].default_value = 7
    mottle.inputs["Roughness"].default_value = 0.7
    links.new(tc.outputs["Object"], mottle.inputs[0])
    mix = nodes.new("ShaderNodeMixRGB")
    mix.location = -720, 510
    mix.inputs[0].default_value = 0.44
    links.new(mottle.outputs[0], mix.inputs[1])
    links.new(noise.outputs[0], mix.inputs[2])
    ramp = nodes.new("ShaderNodeValToRGB")
    ramp.location = -490, 420
    a, b = ramp.color_ramp.elements
    a.position = 0.29
    b.position = 0.71
    a.color = tuple(0.38 * x for x in base) + (1,)
    b.color = tuple(1.39 * x for x in base) + (1,)
    links.new(mix.outputs[0], ramp.inputs[0])
    links.new(ramp.outputs[0], bs.inputs[0])


def pavers(g):
    rng = Random(1136)
    # Eight-sided interlocking joints. One mould with a small arris and granular joints.
    shape = [
        (-98, -50),
        (-66, -50),
        (-34, -35),
        (34, -35),
        (66, -50),
        (98, -50),
        (98, 50),
        (66, 50),
        (34, 35),
        (-34, 35),
        (-66, 50),
        (-98, 50),
    ]
    g.slab("Bedding", "Seams", [(-5500, -5000), (5500, -5000), (5500, 960), (-5500, 960)], -80, -7)
    for j in range(-21, 11):
        for i in range(-17, 18):
            x = i * 200 + j % 2 * 100
            y = 892 + (j - 10) * 89.5
            xy = [(x + u, y + v) for u, v in shape]
            g.slab("Paving", f"Brick{rng.randrange(8)}", xy, -49, rng.uniform(-0.78, 0.06))
    for i in range(-10, 11):
        x = 600 * i
        g.slab("Kerb", "Kerb", [(x, 945), (x + 596, 945), (x + 596, 1093), (x, 1093)], -125, -3)
    g.slab("Lane", "Road", [(-8000, 1095), (8000, 1095), (8000, 12000), (-8000, 12000)], -95, -36)
    for y in (1270, 4330):
        g.slab("Line", "Paint", [(-8000, y), (8000, y), (8000, y + 89), (-8000, y + 89)], -36, -35.2)
    for i in range(28):
        x = rng.uniform(-1800, 1800)
        y = rng.uniform(-900, 940)
        if abs(x) < 477 and abs(y) < 300 or (x - 191) ** 2 + (y - 517) ** 2 < 365**2:
            continue
        leaf(g, x, y, rng)


def leaf(g, x, y, rng):
    t = rng.uniform(0, tau)
    n = rng.uniform(18, 45)

    def p(a, b, z):
        return (x + n * (a * cos(t) - b * sin(t)), y + n * (a * sin(t) + b * cos(t)), z)

    vs = []
    for i in range(11):
        a = i / 5.0 - 1
        w = 0.34 * sin(i * tau / 20)
        for j in (-1, 0, 1):
            vs.append(p(a, j * (w + 0.012), 0.64 + 5.6 * a * a + 7 * abs(j) * w + 1.4 * a * j))
    fs = [(3 * i + j, 3 * i + 3 + j, 3 * i + 4 + j, 3 * i + 1 + j) for i in range(10) for j in (0, 1)]
    mat = "Leaf." + rng.choice(["olive", "gold", "russet"])
    g.mesh("Fallen leaves", mat, vs, fs)
    g.tube(
        "Veins", mat, [p(-1.38, 0, 7), p(-1, 0, 6.6), p(0, 0, 1), p(0.91, 0, 6)], 0.56, 9, 6, steps=3
    )


def hatch(g):
    ctr = (191, 517, 0)
    g.lathe("Drain", "Kerb", ctr, [(-8, 346), (2, 346), (5, 343), (6, 336)], n=128)
    g.lathe("Drain", "Asphalt", ctr, [(5, 302), (6.5, 302)], n=128)
    g.lathe(
        "Drain",
        "Casting",
        ctr,
        [(6, 301), (9, 300), (10, 288), (7, 287), (6.5, 282), (9, 280), (9, 266), (8, 263)],
        n=128,
    )
    for r in (65, 81, 232, 256):
        g.lathe(
            "Grooves",
            "Casting",
            ctr,
            [(7.5, r + 2), (10.5, r + 2), (11, r + 1), (11, r - 1), (10.5, r - 2), (7.5, r - 2)],
            n=112,
            loop=True,
        )
    for j in range(5):
        count = 20 + 6 * j
        for i in range(count):
            a = tau * (i + 0.5 * (j % 2)) / count
            xy = []
            for x, y in ((-7, 0), (0, -8), (15, 0), (0, 8)):
                r = 95 + 29 * j + x
                xy.append((ctr[0] + r * cos(a) - y * sin(a), ctr[1] + r * sin(a) + y * cos(a)))
            g.slab("Treads", "Casting", xy, 7.7, 11)
    for s in (-1, 1):
        g.lathe("Pickholes", "Asphalt", (ctr[0] + s * 242, ctr[1], 0), [(8, 7.8), (10, 7.8)], n=24)


def switch(obj, name, first, rest):
    for frame, val in ((1, first), (2, rest)):
        setattr(obj, name, val)
        obj.keyframe_insert(data_path=name, frame=frame)


def lighting(scene, rig):
    scene.world = bpy.data.worlds.new("Outdoor / studio")
    if not scene.world.node_tree:
        scene.world.use_nodes = True
    env = scene.world.node_tree.nodes.get("Background")
    switch(env.inputs[0], "default_value", (0.245, 0.365, 0.602, 1.0), (0.805, 0.858, 0.967, 1.0))
    switch(env.inputs[1], "default_value", 0.08, 0.53)

    def light(name, loc, power, size, rgb, night=False, span=None):
        lamp = bpy.data.lights.new(name, "AREA")
        if span:
            lamp.shape = "RECTANGLE"
            lamp.size_y = span
        lamp.size = size
        lamp.color = rgb
        switch(lamp, "energy", power if night else 0.0, 0.0 if night else power)
        ob = bpy.data.objects.new(name, lamp)
        rig.objects.link(ob)
        ob.location = loc
        ob.rotation_euler = (Vector((0.0, 0.0, 0.45)) - ob.location).to_track_quat("-Z", "Y").to_euler()

    light("灯下", (2.2, 2.24, 3.12), 221, 0.116, (1.0, 0.78, 0.554), True)
    light("树下反光", (-0.49, -1.9, 1.86), 6, 0.73, (0.44, 0.652, 1.0), True, 2.6)
    light("路边反光", (-2.62, 1.3, 2.76), 45, 0.46, (0.53, 0.733, 1.0), True, 1.9)
    light("棚拍主灯", (0.67, -1.45, 2.93), 138, 2.43, (1.0, 0.917, 0.808))
    light("轮廓灯", (-0.72, 1.52, 1.77), 112, 0.56, (0.85, 0.942, 1.0), span=2.31)
    light("长条灯", (-1.51, -0.55, 0.75), 41, 0.42, (0.921, 0.941, 1.0), span=1.61)
    light("镀铬反光板", (1.37, 0.94, 0.56), 31, 0.24, (1.0, 0.954, 0.87), span=1.82)


def cameras(scene, rig):
    def add(n, label, pos, target, lens, f_stop):
        name = f"{n:02} {label}"
        cam = bpy.data.cameras.new(name)
        ob = bpy.data.objects.new(name, cam)
        rig.objects.link(ob)
        direction = Vector(target) - Vector(pos)
        ob.location = pos
        ob.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()
        cam.lens = lens
        cam.clip_start = 0.01
        cam.clip_end = 150
        cam.dof.use_dof = True
        cam.dof.focus_distance = direction.length
        cam.dof.aperture_fstop = f_stop
        cam.passepartout_alpha = 1
        scene.timeline_markers.new(name, frame=n).camera = ob
        if n == 1:
            scene.camera = ob

    add(1, "路灯下的购物车", (0.44, -1.28, 1.705), (-0.028, 0.0, 0.504), 26.8, 3.7)
    add(2, "整车与下层置物架", (1.59, -2.47, 1.58), (-0.037, 0, 0.487), 52, 9.0)
    add(3, "后翻网与握把", (-0.94, -1.04, 1.46), (-0.083, -0.023, 0.721), 54, 12.0)
    add(4, "万向脚轮", (-0.724, -0.612, 0.206), (-0.306, -0.20, 0.074), 64, 16.0)
    scene.frame_start = 1
    scene.frame_end = 4
    scene.render.fps = 1

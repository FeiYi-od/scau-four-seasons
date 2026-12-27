# SPDX-License-Identifier: GPL-3.0-only
"""Entry court; the grade reverses at the side exit, compare 01:38 with 10:32."""

from random import Random

import grove
import posters
from common import box, group, mat, mesh, obj, rod
from hall import floor


def planting():
    group("90  |  环境参照 · 林带与对面宿舍")
    rng = Random(1217)
    leaf = grove.leaf_material()
    bark = mat("灰褐树皮", "#59463b", 0.9, 0, 0.34)
    samples = [grove.sapling(k, leaf, bark) for k in range(3)]
    lawns = mat("树荫下的草坡", "#62703b", 0.92, 0, 0.37)
    box("外沿草台", (30, 0, -2.28), (37.2, 62, 1.38), lawns)
    box("西侧覆绿", (-30, 0, -2.28), (32.0, 62, 1.38), lawns)
    box(
        "对面人行道",
        (0, -21, 1.115),
        (65.0, 10, 0.24),
        mat("浅棕砖", "#805745", 0.7, 0, 0.25),
    )
    for i in range(84):
        if i >= 70:
            x, y, z = 17 + (i - 70) * 3.51, 59 + rng.uniform(-1.6, 1.6), -1.64
        elif i >= 56:
            x, y, z = 73 + rng.uniform(-2.5, 2.5), 5 + (i - 56) * 3.69, -1.47
        elif i >= 44:
            x, y, z = 51 + rng.random() * 7, -23 + (i - 44) * 4.2, -1.6
        elif i < 20:
            x, y, z = (
                16 + (i % 4) * 5 + rng.uniform(-1.4, 1.2),
                -22 + int(i / 4) * 4.4 + rng.uniform(-3.0, 3.0),
                -1.60,
            )
        elif i < 30:
            x, y, z = -39 - rng.random() * 5, -23 + 5.2 * (i - 20), -1.60
        else:
            x, y, z = -28 + 4.5 * (i - 30), -18 + rng.uniform(-1, 1), 1.23
        sc = rng.uniform(0.99, 1.82)
        a = rng.uniform(0, 6.0)
        for me in samples[i % 3]:
            tree = obj("校园植被 · 行道树", me)
            tree.location = (x, y, z)
            tree.scale = (sc, sc, sc)
            tree.rotation_euler.z = a
    # Approximate reflection massing only, excluded from the exchange model.
    box(
        "对面宿舍轮廓",
        (-6, -29, 13),
        (65, 8, 24),
        mat("宿舍参照", "#c4c5c4", 0.77, 0, 0.08),
    )
    pane = mat("灰窗", "#374244", 0.39, 0.28)
    rail = mat("灰钢", "#828689", 0.56, 0.3)
    for i in range(17):
        x = -36 + 3.52 * i
        box("阳台界柱", (x, -24.52, 12.48), (0.4, 1.0, 22.8), rail)
        for j in range(7):
            z = j * 3.1 + 2.14
            box("窗洞", (x + 1.8, -24.88, z + 1.1), (2.94, 0.32, 2.27), pane)
            box("阳台", (x + 1.76, -24.29, z), (3.51, 1.53, 0.22), rail)
            for dz in (0.34, 1.0):
                box(
                    "阳台栏横档", (x + 1.76, -23.57, z + dz), (3.51, 0.062, 0.061), rail
                )


def build():
    steel = mat("不锈钢方管", "#b7b2a6", 0.26, 0.78, 0.082)
    walkway = mat("砂岩基座", "#787770", 0.83, 0, 0.35)
    box("花岗石基层", (-1.5, -6.6, -0.814), (25.8, 13.2, 1.585), walkway)
    stone = [
        mat("花岗石 " + str(i), c, 0.68, 0.02, 0.46)
        for i, c in enumerate(("#bdb6ab", "#beb8ac", "#b6b0a3", "#b8b4a9", "#bfb9ae"))
    ]
    weather(stone)
    floor("600 方砖", -14.4, -13.2, 43, 22, 0.60, 0.60, 0, stone, 0.003)
    # Drain and pale ceramic stair treads opposite the hanging strips.
    terra = mat("暖灰防滑砖", "#d2c8ab", 0.58, 0.0, 0.13)
    gully = mat("排水格栅", "#363632", 0.59, 0.57, 0.22)
    box("排水沟", (-1.50, -13.33, -0.080), (25.8, 0.264, 0.104), gully)
    for i in range(322):
        box(
            "格栅缝",
            (-14.34 + 0.08 * i, -13.33, -0.018),
            (0.027, 0.224, 0.028),
            steel,
            0.003,
        )
    for i in range(8):
        h = (i + 1) * 0.154
        y = -13.45 - 0.324 * (i + 0.5)
        box(
            "台阶基层",
            (-1.5, y, (h - 0.8) / 2),
            (23.21, 0.322, h + 0.78),
            walkway,
            0.004,
        )
        floor("台面砖", -13.1, y - 0.162, 116, 1, 0.20, 0.324, h, [terra])
        box("鼻口防滑", (-1.5, y + 0.125, h + 0.001), (23.2, 0.039, 0.003), steel)
    for sign, x in ((-1, -13.75), (1, 10.75)):
        mesh(
            "边坡贴面",
            [
                (x - 0.65, -13.45, 0),
                (x + 0.65, -13.45, 0),
                (x + 0.65, -16.042, 1.232),
                (x - 0.65, -16.042, 1.232),
            ],
            [(0, 3, 2, 1)],
            terra,
        )
        for i in range(21):
            box(
                "坡道分格",
                (x, -13.45 - i * 0.128, 0.004 + i * 0.0608),
                (1.3, 0.009, 0.006),
                walkway,
            )
        start = -13.40
        stop = -3.0
        x = 10.64 if sign == 1 else -14.26
        box(
            "栏下石槛",
            (x, (start + stop) / 2, 0.081),
            (0.194, stop - start, 0.162),
            walkway,
            0.011,
        )
        for i in range(7):
            y = start + (stop - start) * i / 6
            rod("平台栏杆立柱", (x, y, 0.158), (x, y, 1.115), 0.024, steel)
            rod("底盖", (x, y, 0.163), (x, y, 0.198), 0.064, steel)
        for h, r in ((0.322, 0.017), (0.57, 0.017), (0.824, 0.017), (1.122, 0.041)):
            rod("平台横档", (x, start, h), (x, stop, h), r, steel)
    # The two notice frames beyond the rail (10:28). Small print unreadable.
    walnut = mat("公告栏漆", "#3d302b", 0.49, 0.4, 0.14)
    for i in range(2):
        y = -11.17 + 2.78 * i
        box("布告栏", (-14.7, y, 1.27), (0.17, 2.68, 1.93), walnut, 0.025)
        box(
            "布告纸",
            (-14.61, y, 1.15),
            (0.022, 2.47, 1.06),
            mat("公告纸" + str(i), ("#26796e", "#63b7a4")[i]),
        )
        posters.place(
            ("campus", "safety")[i],
            (-14.598, y, 1.265),
            2.46,
            0.824,
            angle=1.5707963267948966,
        )
        box("布告栏压顶", (-14.56, y, 2.24), (0.43, 2.75, 0.08), walnut, 0.008)
        for d in (-1, 1):
            box(
                "公告框柱",
                (-14.7, y + d * 1.29, 0.73),
                (0.128, 0.116, 1.48),
                walnut,
                0.004,
            )
    planting()


def weather(stone):
    """Fine pitting, sand-coloured joints, irregular stains at a larger scale."""
    for m in stone:
        t = m.node_tree
        new = t.nodes.new
        link = t.links.new
        p = t.nodes.get("Principled BSDF")
        col = p.inputs["Base Color"].links[0].from_socket
        pos = new("ShaderNodeNewGeometry").outputs[0]
        grains = new("ShaderNodeTexNoise")
        grains.inputs["Scale"].default_value = 375.0
        grains.inputs["Detail"].default_value = 2
        link(pos, grains.inputs[0])
        ramp = new("ShaderNodeValToRGB")
        for e, v, g in zip(ramp.color_ramp.elements, (0.07, 1.65), (0.30, 0.65)):
            e.color = (v, v, v, 1)
            e.position = g
        link(grains.outputs[0], ramp.inputs[0])
        mix = new("ShaderNodeMixRGB")
        mix.blend_type = "MULTIPLY"
        mix.inputs[0].default_value = 0.83
        link(col, mix.inputs[1])
        link(ramp.outputs[0], mix.inputs[2])
        # Dust settles on either side of each saw cut.
        vec = new("ShaderNodeVectorMath")
        vec.operation = "SCALE"
        vec.inputs["Scale"].default_value = 1 / 0.6
        link(pos, vec.inputs[0])
        split = new("ShaderNodeSeparateXYZ")
        link(vec.outputs[0], split.inputs[0])
        near = new("ShaderNodeMath")
        near.operation = "MINIMUM"
        for i in (0, 1):
            f = new("ShaderNodeMath")
            f.operation = "PINGPONG"
            f.inputs[1].default_value = 0.5
            link(split.outputs[i], f.inputs[0])
            link(f.outputs[0], near.inputs[i])
        remap = new("ShaderNodeMapRange")
        for i, val in enumerate((0, 0.107, 0.37, 0)):
            remap.inputs[i + 1].default_value = val
        link(near.outputs[0], remap.inputs[0])
        dust = new("ShaderNodeMixRGB")
        dust.inputs[2].default_value = (0.625, 0.58, 0.49, 1)
        link(remap.outputs[0], dust.inputs[0])
        link(mix.outputs[0], dust.inputs[1])
        link(dust.outputs[0], p.inputs["Base Color"])

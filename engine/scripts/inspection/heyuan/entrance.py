# SPDX-License-Identifier: GPL-3.0-only
"""Lotus at 00:00–00:15 & 10:18. Local left/right follow the arriving camera."""

import itertools
import random
from math import cos, pi, sin, tau

import posters
from common import ball, box, glass, group, label, mat, mesh, rgb, rod
from mathutils import Vector


def facade():
    group("01  |  框架、双柱与分格幕墙")
    steel = mat("香槟钢板", "#b9babb", 0.34, 0.46, 0.08)
    dark = mat("氟碳墨灰", "#514f50", 0.34, 0.48, 0.11)
    seam = mat("黑橡胶", "#29282b")
    ceramic = mat("外墙浅灰", "#e2dfd7", 0.56, 0.0, 0.12)
    pane = glass("蓝灰幕墙", "#485157", 0.83, 0.148)
    backing = mat("深色窗槛", "#1a242a", 0.42)
    for x in (-8.52, 8.52):
        box("边柱接缝", (x, 0.51, 7.58), (0.594, 1.09, 15.16), dark)
        for row in range(12):
            box(
                "金属板包柱",
                (x, 0.49, (row + 0.5) * 1.26),
                (0.605, 1.1, 1.245),
                steel,
                0.005,
            )
    # 11 bays, one transom around each level. Door surround occludes lower middle.
    pitch = 16.44 / 11
    levels = [
        0.27,
        0.98,
        2.19,
        3.18,
        4.28,
        6.08,
        7.26,
        8.50,
        9.84,
        11.2,
        12.52,
        13.82,
        14.92,
    ]
    for j in range(12):
        x = (j - 5.5) * pitch
        bottom = 6.01 if abs(x) < 4.40 else 0.24
        box(
            "幕墙竖梃",
            (x, 0.278, (14.92 + bottom) / 2),
            (0.057, 0.109, 14.92 - bottom),
            dark,
            0.005,
        )
    for i in range(11):
        x = (i - 5) * pitch
        for j, (lo, hi) in enumerate(itertools.pairwise(levels)):
            if j < 5 and abs(x) < 4.4:
                continue
            h = hi - lo
            vent = j == 1 and i in (0, 1, 2)
            box("幕墙横梃", (x, 0.274, lo), (pitch, 0.106, 0.046), dark, 0.002)
            if vent:
                box(
                    "上悬窗内阴影",
                    (x, 0.43, (lo + hi) * 0.5),
                    (pitch - 0.05, 0.02, h - 0.03),
                    backing,
                )
                box(
                    "悬窗透光",
                    (x, 0.153, (lo + hi) / 2 + 0.026),
                    (pitch - 0.12, 0.012, h - 0.12),
                    pane,
                    0.002,
                    (-0.24, 0, 0),
                )
                for s in (-1, 1):
                    box(
                        "悬窗侧框",
                        (x + s * (pitch / 2 - 0.052), 0.15, (lo + hi) / 2 + 0.026),
                        (0.055, 0.087, h - 0.05),
                        dark,
                        0.003,
                        (-0.24, 0, 0),
                    )
                    box(
                        "悬窗压条",
                        (x, 0.15 - 0.132 * s, (lo + hi) / 2 + 0.026 - 0.56 * s),
                        (pitch - 0.059, 0.087, 0.059),
                        dark,
                        0.003,
                        (-0.24, 0, 0),
                    )
            else:
                box(
                    "幕墙玻片",
                    (x, 0.303, (lo + hi) / 2),
                    (pitch - 0.04, 0.014, h - 0.035),
                    pane,
                )
                if j in (0, 10, 11):
                    box(
                        "幕墙背衬",
                        (x, 0.43, (lo + hi) / 2),
                        (pitch - 0.02, 0.035, h - 0.02),
                        backing,
                    )
    for s in (-1, 1):
        box("石勒脚", (s * 6.37, 0.304, 0.14), (3.95, 0.44, 0.28), steel, 0.009)
    # The west stair window has crossing steel stays. 00:04 and 10:28.
    pale = glass("侧楼梯窗", "#81968f", 0.75, 0.22)
    trim = mat("铝合金盖板", "#b9b5a6", 0.32, 0.65, 0.23)
    for j in range(8):
        z = 0.34 + j * 1.79
        box("侧翼窗梁", (-10.2, 0.29, z), (2.81, 0.24, 0.102), steel, 0.007)
        box("夹丝窗", (-10.2, 0.41, z + 0.895), (2.78, 0.026, 1.69), pale)
        rod(
            "楼梯间斜撑",
            (-11.56, 0.18, z + (1.74 if j % 2 else 0.052)),
            (-8.84, 0.18, z + (0.052 if j % 2 else 1.74)),
            0.035,
            trim,
            12,
        )
    for x in (-11.72, -13.6):
        box("楼梯侧框", (x, 0.25, 7.38), (0.31, 0.8, 14.76), steel, 0.018)
    box(
        "西翼青色墙",
        (-12.73, 0.37, 7.28),
        (1.78, 0.48, 14.56),
        mat("青砖涂层", "#93b1b0", 0.75, 0, 0.17),
    )
    box("东翼", (10.9, 0.72, 7.32), (4.25, 0.54, 14.64), pane)
    for x in (9.47, 10.92, 12.38):
        box("东翼立挺", (x, 0.42, 7.32), (0.074, 0.16, 14.64), dark)
    for z in levels:
        box("东翼横梁", (10.9, 0.42, z), (4.25, 0.14, 0.052), dark)
    for x, y, r in (
        (-13.06, -4.82, 0.49),
        (-9.81, -2.46, 0.51),
        (8.99, -2.46, 0.51),
        (10.02, -3.65, 0.49),
    ):
        rod("柱内衬", (x, y, 0), (x, y, 17.72), r - 0.012, seam, 64)
        rod("柱顶收口", (x, y, 17.51), (x, y, 17.71), r, steel, 96)
        for j in range(14):
            z = j * 1.25
            rod("银灰铝板圆柱", (x, y, z + 0.007), (x, y, z + 1.245), r, steel, 96)
            for angle in (1.62, 3.0, 4.93, 6.14):
                xx = x + r * cos(angle)
                yy = y + r * sin(angle)
                rod("分缝", (xx, yy, z), (xx, yy, z + 1.25), 0.005, seam, 6)
    box("幕墙压顶", (0, 0.36, 15.22), (17.5, 0.9, 0.64), steel, 0.014)
    for i in range(-9, 10):
        x = i * 0.91
        rod("屋面栏柱", (x, 0.35, 15.54), (x, 0.35, 16.49), 0.03, dark)
    for z in (15.77, 16.01, 16.25, 16.49):
        rod("屋面栏杆", (-8.2, 0.35, z), (8.2, 0.35, z), 0.025, dark)
    # Open slots over the glass line below the projecting eave.
    for i in range(-3, 4):
        box("天桥顶梁", (i * 4.11, -1.89, 17.49), (0.28, 9.36, 0.58), ceramic, 0.018)
    for y in (-6.5, -3.61, -0.76):
        box("檐下通梁", (0, y, 17.53), (27.05, 0.25, 0.51), ceramic, 0.014)
    box("檐板", (0, -3.7, 17.92), (27.05, 5.87, 0.46), ceramic, 0.026)
    # Stepped tangent segments preserve the return visible in the clip.
    for j in range(18):
        a = j * pi / 36
        b = (j + 1) * pi / 36
        v = [(13.52, 4.4, z) for z in (17.69, 18.15)]
        for u in (a, b):
            for z in (17.69, 18.15):
                v.append((13.52 + 10.99 * sin(u), 4.4 - 10.99 * cos(u), z))
        mesh("东圆弧檐板", v, [(0, 4, 2), (1, 3, 5), (2, 4, 5, 3)], ceramic)
        if j % 5 == 0:
            rod("弧檐筋", v[0], v[2], 0.13, ceramic, 8)


def canopy():
    group("02  |  石材门套、雨棚与点式驳接")
    stone = mat("浅色石材", "#e3decd", 0.53, 0, 0.17)
    grout = mat("细灰缝", "#a59f90", 0.85)
    chrome = mat("不锈钢驳爪", "#ccd0cf", 0.22, 0.87, 0.07)
    frame = mat("烤漆白钢", "#ded9c9", 0.35, 0.45, 0.1)
    seal = mat("胶圈", "#3d3b38")
    for s in (-1, 1):
        x = s * 3.81
        box("门套骨架", (x, 0.28, 3.05), (1.217, 0.691, 6.095), grout)
        for i in range(7):
            box(
                "门套石面",
                (x, 0.26, (i + 0.5) * 6.10 / 7),
                (1.22, 0.68, 6.10 / 7 - 0.005),
                stone,
                0.002,
            )
        box("门洞内壁", (s * 3.26, 0.97, 1.46), (0.12, 1.34, 2.92), stone)
    for i in range(6):
        box(
            "门楣",
            (6.4 * ((i + 0.5) / 6 - 0.5), 0.264, 4.306),
            (6.4 / 6 - 0.003, 0.67, 3.584),
            stone,
            0.002,
        )
    rust = mat("旧橙色门头", "#ae5e3c", 0.45, 0.27, 0.22)
    box("门帘楣板", (0, -0.092, 2.692), (6.4, 0.076, 0.55), rust, 0.005)
    for x in (-2.4, -1.12, 1.12, 2.4):
        rod("楣板缝", (x, -0.131, 2.43), (x, -0.131, 2.96), 0.004, grout, 8)
        for z in (2.49, 2.91):
            ball("铆钉", (x, -0.138, z), (0.009, 0.006, 0.009), chrome)
    for s in (-1, 1):
        rod(
            "门帘篷吊杆",
            (s * 1.08, -0.145, 2.97),
            (s * 1.08, -0.76, 2.49),
            0.015,
            chrome,
        )
        box("楣灯座", (s * 3.46, -0.16, 4.13), (0.082, 0.09, 0.12), frame, 0.01)
        rod("门口监控", (s * 3.46, -0.16, 4.13), (s * 3.38, -0.36, 4.07), 0.046, frame)
        rod("镜头", (s * 3.38, -0.36, 4.07), (s * 3.374, -0.373, 4.066), 0.036, seal)
    box("门帘窄篷", (0, -0.436, 2.44), (6.405, 0.711, 0.054), chrome, 0.008)
    box("下沿槽钢", (0, -0.73, 2.392), (6.40, 0.076, 0.052), chrome, 0.004)
    mint = glass("钢化夹胶玻璃", "#bdd8c9", 0.36, 0.15)
    for i in range(4):
        x = -2.775 + 1.85 * i
        box(
            "玻璃雨棚",
            (x, -1.301, 4.59),
            (1.843, 2.401, 0.025),
            mint,
            0.002,
            (-0.03, 0, 0),
        )
        for j in range(1, 8):
            y = -0.13 - 0.295 * j
            box(
                "雨棚釉带",
                (x, y, 4.568 - 0.03 * (y + 0.1)),
                (1.832, 0.025, 0.007),
                frame,
            )
    for i in range(5):
        x = -3.28 + 1.64 * i
        box(
            "雨棚悬臂",
            (x, -1.196, 4.305),
            (0.093, 2.23, 0.15),
            frame,
            0.007,
            (-0.03, 0, 0),
        )
        box("悬臂端板", (x, -0.106, 4.283), (0.24, 0.056, 0.34), frame, 0.007)
        for y in (-0.34, -1.31, -2.21):
            z = 4.555 - 0.03 * (y + 0.10)
            rod("驳接座", (x, y, z - 0.264), (x, y, z - 0.132), 0.031, chrome)
            for s in (-1, 1):
                for t in (-1, 1):
                    pt = (x + 0.092 * s, y + 0.079 * t)
                    rod("驳爪", (x, y, z - 0.135), (*pt, z - 0.046), 0.012, chrome, 10)
                    rod("玻璃垫", (*pt, z - 0.05), (*pt, z + 0.018), 0.027, seal)
                    rod("不锈钢扣件", (*pt, z + 0.018), (*pt, z + 0.039), 0.035, chrome)
        if i in (1, 3):
            a = Vector((x, -0.15, 5.74))
            b = Vector((x, -2.18, 4.38))
            rod("雨棚斜拉杆", a, b, 0.025, frame)
            for t in (0, 0.15, 0.82, 0.95):
                rod("拉杆接头", a.lerp(b, t), a.lerp(b, t + 0.045), 0.044, chrome)
            box("拉杆端板", (x, -0.112, 5.74), (0.118, 0.082, 0.182), frame, 0.006)


def curtains():
    group("03  |  十四道软帘及内层玻璃门")
    rng = random.Random(211)
    steel = mat("拉丝钢", "#cbcaca", 0.26, 0.75, 0.08)
    binding = mat("铝包边", "#eeeeef", 0.29, 0.22, 0.10)
    vinyl = glass("透明软胶", "#9daba9", 0.37, 0.19)
    t = vinyl.node_tree
    N = t.nodes.new
    L = t.links.new
    position = N("ShaderNodeNewGeometry")
    z = N("ShaderNodeSeparateXYZ")
    L(position.outputs["Position"], z.inputs[0])
    dust = N("ShaderNodeTexNoise")
    dust.inputs["Scale"].default_value = 5.0
    dust.inputs["Detail"].default_value = 6
    L(position.outputs[0], dust.inputs[0])
    mul = N("ShaderNodeMath")
    mul.operation = "MULTIPLY"
    mul.inputs[1].default_value = 0.55
    L(dust.outputs[0], mul.inputs[0])
    add = N("ShaderNodeMath")
    add.operation = "ADD"
    L(mul.outputs[0], add.inputs[0])
    L(z.outputs[2], add.inputs[1])
    ramp = N("ShaderNodeMapRange")
    for i, v in enumerate((0.26, 0.89, 0.73, 0.31)):
        ramp.inputs[i + 1].default_value = v
    L(add.outputs[0], ramp.inputs[0])
    L(ramp.outputs[0], t.nodes.get("Mix Shader").inputs[0])
    for i in range(14):
        u = 6.4 / 14
        start = u * (i - 7)
        phi = rng.random() * tau
        wave = rng.uniform(-0.044, 0.065)
        gap = rng.uniform(-0.014, 0.019) + (
            0.101 if i == 12 else (0.047 if i == 8 else 0)
        )
        base = rng.uniform(0.018, 0.083)

        def pos(x, v, phi=phi, wave=wave, start=start, u=u, gap=gap, base=base):
            f = v**2
            y = (
                -0.733
                + 0.024 * sin(x * 5.0 + phi) * (0.35 + 0.65 * v)
                + f * (wave - 0.065 * sin(x * pi) + 0.023 * sin(7 * v + phi))
            )
            return (
                start + x * (u - 0.004) + gap * f,
                y,
                2.376 * (1 - v)
                + v * (base + 0.010 * cos(x * 5.1 + phi) + 0.047 * sin(pi * x) ** 2),
            )

        def sheet(name, a, b, yl, m, pos=pos):
            v = []
            f = []
            for j in range(17):
                for k in range(11):
                    x = a + (b - a) * k / 10
                    xx, y, z = pos(x, j / 16)
                    v.append((xx, y + yl, z))
                    n = len(v) - 1
                    if j and k:
                        f.append((n - 12, n - 1, n, n - 11))
            return mesh(name, v, f, m, smooth=True)

        sheet("悬垂软帘", 0, 1, 0, vinyl)
        for x in (0, 0.968):
            sheet("软帘筋", x, x + 0.032, -0.006, binding)
        box(
            "帘夹",
            (start + u / 2, -0.74, 2.349),
            (u - 0.01, 0.048, 0.049),
            steel,
            0.003,
        )
        for x in (0.07, 0.39):
            ball("帘扣", (start + x, -0.769, 2.35), (0.01, 0.006, 0.01), binding)
    # The inner door seen in both directions at 00:15 and 10:18.
    pane = glass("室内玻璃门", "#719286", 0.31, 0.13)
    for i in (-3, -2, -1, 0, 1, 2):
        if i in (-1, 0):
            continue
        x = (i + 0.5) * 1.06
        box("门扇玻璃", (x, 1.31, 1.25), (1.049, 0.014, 2.48), pane, 0.004)
        for h, c in enumerate(("#e5c358", "#0d7488", "#cc4043")):
            box(
                "玻璃彩带",
                (x, 1.296, 0.78 + 0.058 * h),
                (1.048, 0.005, 0.036),
                mat(c, c),
            )
        for z in (0.044, 2.426):
            box("地弹门夹", (x, 1.31, z), (1.058, 0.037, 0.063), steel, 0.003)
        for y in (1.244, 1.386):
            xx = x - (1 if i >= 0 else -1) * 0.414
            rod("推拉手把", (xx, y, 0.61), (xx, y, 1.67), 0.015, steel)
            for z in (0.74, 1.54):
                rod("穿玻璃销", (xx, 1.244, z), (xx, 1.386, z), 0.014, steel)
    for x in (-1, 1):
        box("敞开门扇", (x * 1.058, 1.841, 1.25), (0.014, 1.045, 2.48), pane, 0.004)
        for z in (0.044, 2.426):
            box("地弹门夹", (x * 1.058, 1.841, z), (0.036, 1.048, 0.062), steel, 0.002)
        for h, c in enumerate(("#e5c358", "#0d7488", "#cc4043")):
            box(
                "开启扇彩带",
                (x * 1.046, 1.84, 0.78 + 0.058 * h),
                (0.006, 1.048, 0.036),
                mat(c, c),
            )
        rod(
            "玻璃拉手", (x * 1.137, 2.254, 0.56), (x * 1.137, 2.254, 1.82), 0.016, steel
        )
        for z in (0.74, 1.54):
            rod("固定件", (x * 0.989, 2.254, z), (x * 1.137, 2.254, z), 0.016, steel)
    box("门楣内侧", (0, 1.25, 2.72), (6.496, 0.35, 0.46), steel, 0.008)


def leaf_cluster(x, y, z, seed, span=0.6):
    rng = random.Random(seed)
    bark = mat("树干褐", "#64503b", 0.77, 0.0, 0.31)
    leaves = [
        mat("门前丛叶" + str(i), c, 0.43, 0, 0.15)
        for i, c in enumerate(("#294022", "#3d5929", "#546c2e", "#647c38", "#435d23"))
    ]
    buffers = [([], []) for m in leaves]
    for j in range(6):
        a = tau * j / 6
        top = Vector(
            (x + 0.255 * cos(a), y + 0.23 * sin(a), z + 0.96 + rng.uniform(-0.22, 0.14))
        )
        foot = Vector((x + 0.077 * cos(a), y + 0.077 * sin(a), z))
        rod("细枝", foot, top, 0.016, bark, 9)
        for i in range(9):
            d = a + rng.uniform(-1.9, 1.9)
            start = top.lerp(foot, 0.39 * rng.random())
            p = start + Vector((cos(d) * 0.26, sin(d) * 0.26, rng.uniform(0.08, 0.32)))
            rod("嫩枝", start, p, 0.005, bark, 6)
            for k in range(7):
                h = tau * k / 7 + d
                v, f = buffers[rng.randrange(len(leaves))]
                scale = rng.uniform(0.64, 1.27) * span / 0.60
                n = len(v)
                for q in range(6):
                    t = q / 5
                    length = 0.202 * t * scale
                    wid = (0.001 + 0.046 * sin(t * pi) ** 0.6) * scale
                    for u in (-1, 0, 1):
                        v.append(
                            tuple(
                                p
                                + Vector(
                                    (
                                        length * cos(h) - u * wid * sin(h),
                                        length * sin(h) + u * wid * cos(h),
                                        (0.066 * sin(pi * t) - 0.101 * t * t) * scale
                                        - 0.31 * abs(u) * wid,
                                    )
                                )
                            )
                        )
                    if q:
                        for a1 in (0, 1):
                            ix = n + (q - 1) * 3 + a1
                            f.append((ix, ix + 3, ix + 4, ix + 1))
    for i, (v, f) in enumerate(buffers):
        mesh("下垂叶簇", v, f, leaves[i], smooth=True)


def furniture():
    group("04  |  种植池、寄伞格与门口展具")
    steel = mat("灰银钢", "#c4c0b8", 0.33, 0.75, 0.12)
    ash = mat("浅灰骨料", "#ab9f8d", 0.76, 0, 0.32)
    black = mat("黑漆铁", "#282225", 0.47, 0.22, 0.10)
    panel = mat("展板", "#e5e5ea", 0.52, 0, 0.05)
    soil = mat("根部裸土", "#896541", 0.82, 0, 0.29)
    # Exposed aggregate with coloured stone inclusions, visible from the door.
    t = ash.node_tree
    N = t.nodes.new
    L = t.links.new
    p = t.nodes.get("Principled BSDF")
    node = N("ShaderNodeTexVoronoi")
    node.inputs["Scale"].default_value = 30
    node.distance = "EUCLIDEAN"
    L(N("ShaderNodeTexCoord").outputs["Object"], node.inputs[0])
    ramp = N("ShaderNodeValToRGB")
    ramp.color_ramp.elements[0].color = rgb("#343332")
    ramp.color_ramp.elements[1].color = rgb("#eee2cb")
    ramp.color_ramp.elements[0].position = 0.17
    ramp.color_ramp.elements[1].position = 0.78
    L(node.outputs["Color"], ramp.inputs[0])
    L(ramp.outputs[0], p.inputs["Base Color"])
    bump = N("ShaderNodeBump")
    bump.invert = True
    bump.inputs["Strength"].default_value = 0.54
    bump.inputs["Distance"].default_value = 0.012
    L(node.outputs[0], bump.inputs["Height"])
    L(bump.outputs[0], p.inputs["Normal"])
    for s in (-1, 1):
        x = s * 4.37
        box("砾石种植箱", (x, -1.21, 0.262), (1.14, 1.19, 0.524), ash, 0.012)
        box("树池土面", (x, -1.21, 0.525), (1.024, 1.06, 0.012), soil, 0.006)
        leaf_cluster(x, -1.21, 0.528, 320 + s)
    # Hollow stainless umbrella tubes. Open rims, rolled lips, dark recessed ends.
    box("金属伞架背板", (5.57, 0.159, 0.99), (1.58, 0.049, 1.97), steel, 0.016)
    for x in (4.787, 6.353):
        box("寄伞架立边", (x, -0.19, 0.995), (0.042, 0.7, 1.98), steel, 0.004)
    for z in (0.041, 1.961):
        box("伞架横边", (5.57, -0.19, z), (1.56, 0.702, 0.043), steel, 0.003)
    v = []
    f = []
    for j in range(12):
        for i in range(10):
            x = 4.895 + i * 0.149
            z = 0.14 + j * 0.156
            rod("筒后壁", (x, -0.06, z), (x, -0.065, z), 0.069, black, 20)
            n = len(v)
            for r, y in (
                (0.073, -0.065),
                (0.073, -0.55),
                (0.070, -0.557),
                (0.065, -0.555),
                (0.064, -0.065),
            ):
                for q in range(24):
                    v.append((x + r * cos(tau * q / 24), y, z + r * sin(tau * q / 24)))
            for k in range(4):
                for q in range(24):
                    a = n + k * 24 + q
                    b = n + k * 24 + (q + 1) % 24
                    f.append((a, b, b + 24, a + 24))
    mesh("寄伞格 · 卷口管", v, f, steel, smooth=True)
    for x, h, w, dep in (
        (6.88, 1.91, 0.90, -0.38),
        (7.84, 1.82, 0.96, -0.28),
        (7.69, 1.17, 0.84, -0.58),
        (4.38, 0.91, 0.56, -0.24),
    ):
        box(
            "靠墙背板",
            (x, dep, h / 2 + 0.047),
            (w, 0.044, h),
            panel,
            0.022,
            (-0.09, 0, 0),
        )
        for s in (-1, 1):
            rod(
                "展板管边",
                (x + s * w / 2, dep - 0.09 * h / 2, 0.034),
                (x + s * w / 2, dep + 0.09 * h / 2, h + 0.042),
                0.018,
                steel,
            )
        rod(
            "横杆",
            (x - w / 2, dep + 0.09 * h / 2, h + 0.05),
            (x + w / 2, dep + 0.09 * h / 2, h + 0.05),
            0.019,
            steel,
        )
    for x in (5.08, 5.75):
        for s in (-1, 1):
            rod("告示架", (x, -1.67 + 0.26 * s, 0), (x, -1.67, 1.17), 0.017, black, 12)
    box(
        "活动告示牌",
        (5.415, -1.80, 0.648),
        (0.665, 0.03, 1.036),
        mat("粉底", "#ffe3e3"),
        0.006,
        (-0.216, 0, 0),
    )
    coral = mat("朱红印刷", "#c62633", 0.55)
    walk_mortar = mat("砾石面胶缝", "#726b64", 0.8)

    def notice(x, z, w, h, layer, m):
        box(
            "告示套色",
            (5.415 + x, -1.818 + 0.219 * (z - 0.648) - layer, z),
            (w, 0.003, h),
            m,
            0.001,
            (-0.216, 0, 0),
        )

    # Follow the sloping signboard and leave the lower code area schematic.
    if not posters.place("notice", (5.415, -1.779, 0.819), 0.652, 0.659, tilt=-0.216):
        for z, words in ((1.069, "从天河区应征入伍"), (1.003, "网上报名参考流程")):
            text = label(
                "展牌标题",
                words,
                (5.415, -1.822 + 0.219 * (z - 0.648), z),
                0.48,
                0.047,
                coral,
                0.002,
            )
            text.rotation_euler.x -= 0.216
        for z, w, h in (
            (0.93, 0.35, 0.046),
            (0.847, 0.183, 0.031),
            (0.765, 0.411, 0.062),
            (0.664, 0.132, 0.033),
            (0.593, 0.311, 0.044),
            (0.517, 0.363, 0.03),
        ):
            notice(0, z, w, h, 0, coral)
            notice(0, z, w * 0.59, 0.006, 0.0025, panel)
    for s in (-1, 1):
        notice(0.137 * s, 0.444, 0.048, 0.048, 0, steel)
    notice(0, 0.249, 0.659, 0.225, 0, coral)
    notice(0, 0.191, 0.646, 0.037, 0.003, mat("温橙", "#ff983c"))
    for i in range(12):
        h = 0.012 + 0.029 * abs(sin(i * 31.0))
        notice(0.054 * i - 0.299, 0.352 + h * 0.33, 0.044, h, 0, coral)
    for i in range(1, 12):
        box(
            "寄伞架层板",
            (5.57, -0.197, 0.062 + i * 0.156),
            (1.57, 0.691, 0.009),
            steel,
            0.001,
        )
    for sign in (-1, 1):
        x = 4.37 * sign
        for j in range(5):
            box(
                "砾石饰面分格",
                (x - 0.564 + j * 0.282, -1.807, 0.262),
                (0.009, 0.008, 0.518),
                walk_mortar,
            )
            box(
                "砾石饰面分格",
                (x - sign * 0.572, -1.793 + j * 0.293, 0.262),
                (0.008, 0.009, 0.518),
                walk_mortar,
            )
        box("砾石饰面横缝", (x, -1.807, 0.262), (1.14, 0.008, 0.009), walk_mortar)
        box(
            "砾石饰面横缝",
            (x - sign * 0.572, -1.21, 0.262),
            (0.008, 1.177, 0.009),
            walk_mortar,
        )
    # Back of leaning notice and tubular chair on the right (00:06).
    box(
        "靠墙折板",
        (8.14, -1.01, 0.46),
        (1.31, 0.056, 0.81),
        mat("宣传板背", "#e2d3d6"),
        0.02,
        (-0.44, 0, 0),
    )
    for i in range(3):
        for z in (0.2, 0.4, 0.6):
            box(
                "背板条",
                (7.74 + i * 0.4, -1.055 + (z - 0.46) * 0.47, z),
                (0.29, 0.006, 0.034),
                steel,
                0,
                (-0.44, 0, 0),
            )
    seat = mat("木色椅", "#bd9571", 0.7, 0, 0.15)
    box("座面", (8.29, -1.4, 0.43), (0.436, 0.44, 0.045), seat, 0.01)
    for x in (8.09, 8.49):
        for y in (-1.58, -1.21):
            rod("椅腿", (x, y, 0.02), (x, y, 0.42 if y < -1.3 else 0.851), 0.014, steel)
    for z in (0.57, 0.71, 0.84):
        box("靠背", (8.29, -1.2, z), (0.428, 0.027, 0.052), seat, 0.004)
    for x in (-9.84, -8.69):
        for y in (-1.39, -0.52):
            rod("矮台架", (x, y, 0), (x, y, 0.5), 0.019, steel)
    mint = mat("折放的浅绿罩布", "#99d9bb", 0.61, 0, 0.16)
    box("罩面", (-9.265, -0.94, 0.51), (1.746, 1.13, 0.07), mint, 0.023)
    for x0, y0, dx, dy in (
        (-10.13, -1.5, 1.73, 0),
        (-8.4, -1.5, 0, 1.12),
        (-10.13, -1.5, 0, 1.12),
    ):
        v = []
        f = []
        for j in range(5):
            for i in range(69):
                t = i / 68
                u = j / 4
                a = 0.048 * u * (1 + sin(55 * t) + 0.42 * sin(113 * t))
                v.append(
                    (
                        x0 + t * dx + dy * a,
                        y0 + t * dy - dx * a,
                        0.52 - 0.42 * u + 0.02 * sin(t * 32) * u,
                    )
                )
                ix = j * 69 + i
                if i * j:
                    f.append((ix - 70, ix - 69, ix, ix - 1))
        mesh("绿布褶皱", v, f, mint, smooth=True)
    box("收合板架", (-9.3, -0.92, 0.58), (1.2, 0.78, 0.05), black, 0.016)


def build():
    facade()
    canopy()
    curtains()
    furniture()
    door_details()
    details()


def door_details():
    group("07  |  地弹门指示与压条")
    red = mat("门上红字", "#b02c33", 0.47)
    silver = mat("窄包边", "#a2a9a9", 0.28, 0.68)
    white = mat("乳白贴纸", "#ebebeb", 0.63)
    for sign in (-1, 1):
        x = 1.04 * sign
        y = 1.82
        for i in range(40):
            u = tau * i / 40
            v = tau * (i + 1) / 40
            rod(
                "门上圆贴",
                (x, y + 0.223 * cos(u), 1.36 + 0.223 * sin(u)),
                (x, y + 0.223 * cos(v), 1.36 + 0.223 * sin(v)),
                0.013,
                red,
                7,
            )
        ob = label("门上指示", "拉", (x - 0.01 * sign, y, 1.36), 0.226, 0.254, red)
        ob.rotation_euler.z = -pi / 2 * sign
        box("提示贴", (x - 0.014 * sign, y, 1.45), (0.007, 0.49, 0.049), white)
        ob = label("提醒", "精品自选", (x - 0.021 * sign, y, 1.45), 0.364, 0.038, red)
        ob.rotation_euler.z = pi / 2 * sign
        for z in (0.54, 1.79):
            rod(
                "手把端盖",
                (sign * 0.989, 2.254, z),
                (sign * 0.989, 2.254, z + 0.071),
                0.017,
                silver,
            )
        rod(
            "手把芯",
            (sign * 0.989, 2.254, 0.566),
            (sign * 0.989, 2.254, 1.816),
            0.013,
            silver,
        )
    box("白色门贴", (-1.47, 1.298, 1.51), (0.59, 0.002, 0.148), white)
    label("白贴字", "精品自选", (-1.47, 1.30, 1.508), 0.426, 0.094, red, side=1)


def details():
    # Vertical banding, soft water spots and edge dirt on the flexible strips.
    import bpy

    m = bpy.data.materials["透明软胶"]
    tree = m.node_tree
    N = tree.nodes.new
    L = tree.links.new
    p = tree.nodes.get("Principled BSDF")
    v = N("ShaderNodeVectorMath")
    v.operation = "MULTIPLY"
    v.inputs[1].default_value = (6.0, 1.0, 0.92)
    geo = N("ShaderNodeNewGeometry")
    L(geo.outputs[0], v.inputs[0])
    noise = N("ShaderNodeTexNoise")
    noise.inputs["Scale"].default_value = 4
    noise.inputs["Detail"].default_value = 6
    L(v.outputs[0], noise.inputs[0])
    bump = N("ShaderNodeBump")
    bump.inputs["Strength"].default_value = 0.061
    bump.inputs["Distance"].default_value = 0.018
    L(noise.outputs[0], bump.inputs["Height"])
    L(bump.outputs[0], p.inputs["Normal"])
    ramp = N("ShaderNodeValToRGB")
    for e, c, pos in zip(
        ramp.color_ramp.elements, ("#697173", "#a0a89d"), (0.30, 0.69)
    ):
        e.color = rgb(c)
        e.position = pos
    L(noise.outputs[0], ramp.inputs[0])
    L(ramp.outputs[0], p.inputs["Base Color"])
    # Small variation over cloud reflections on the broad upper glazing.
    t = bpy.data.materials["蓝灰幕墙"].node_tree
    N = t.nodes.new
    L = t.links.new
    g = N("ShaderNodeNewGeometry")
    n = N("ShaderNodeTexNoise")
    n.inputs["Scale"].default_value = 0.63
    n.inputs["Detail"].default_value = 3.34
    L(g.outputs[0], n.inputs[0])
    b = N("ShaderNodeBump")
    b.inputs["Strength"].default_value = 0.28
    b.inputs["Distance"].default_value = 0.12
    L(n.outputs[0], b.inputs["Height"])
    L(b.outputs[0], t.nodes.get("Principled BSDF").inputs["Normal"])
    # Keep slim leaf supports separate at the bottom of the bays.
    group("08  |  门口五金与条缝")
    edge = mat("窗边冷银", "#777978", 0.23, 0.64, 0.087)
    for i in range(-5, 6):
        x = i * 16.44 / 11
        if abs(x) < 4.42:
            continue
        for z in (0.38, 0.51, 0.64, 0.77, 0.9):
            box("窗脚通气格", (x, 0.251, z), (1.414, 0.042, 0.022), edge, 0.002)
    trim = mat("门帘底线", "#716956", 0.43, 0.15, 0.11)
    for ob in list(bpy.data.objects):
        if ob.name.startswith("悬垂软帘"):
            v = [v.co.copy() for v in ob.data.vertices[-11:]]
            for a, b in itertools.pairwise(v):
                rod("帘片下沿", a, b, 0.006, trim, 6)
    for x in (-1.64, 1.64):
        rod("拉索套管", (x, -0.156, 5.716), (x, -0.55, 5.45), 0.029, edge)
    for s in (-1, 1):
        for dz in (0.13, 0.24, 0.35):
            box("金属踢脚呼吸缝", (s * 3.785, -0.083, dz), (0.96, 0.004, 0.005), edge)

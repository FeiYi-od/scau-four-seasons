# SPDX-License-Identifier: GPL-3.0-only
"""East athletics annex. Six charity basketball courts and southern volleyball courts.
Centres follow the campus base. Budgets, portable fittings and net spans are estimates.
Only the legible title is reproduced on the plaque. No photos are embedded in the scene.
"""

import bpy, os
from pathlib import Path
from math import cos, sin, pi, acos, sqrt
from mathutils import Matrix
from pitch import Surface, Tubes, basic, linear, cablework

YROWS = (-9.5, 26.25, 62.1)
XCOLS = (115.25, 133.05)
TAU = 2 * pi


def paint(label, color, dark, lit):
    m = basic(label, color, 0.75)
    t = m.node_tree
    mk = t.nodes.new
    p = t.nodes.get("Principled BSDF")
    pos = mk("ShaderNodeNewGeometry")
    pos.location = (-1200, 0)
    col = mk("ShaderNodeTexNoise")
    col.location = (-950, 380)
    t.links.new(pos.outputs["Position"], col.inputs[0])
    col.inputs["Scale"].default_value = 1.05
    col.inputs["Detail"].default_value = 5.6
    col.inputs["Roughness"].default_value = 0.69
    ramp = mk("ShaderNodeValToRGB")
    ramp.location = (-665, 410)
    t.links.new(col.outputs["Fac"], ramp.inputs[0])
    stops = ramp.color_ramp.elements
    a, b = stops
    a.position = 0.16
    b.position = 0.87
    a.color = linear(dark)
    b.color = linear(lit)
    stops.new(0.48).color = linear(color)
    speck = mk("ShaderNodeTexNoise")
    speck.location = (-840, -230)
    t.links.new(pos.outputs["Position"], speck.inputs[0])
    speck.inputs["Scale"].default_value = 335.0
    speck.inputs["Detail"].default_value = 3.4
    bump = mk("ShaderNodeBump")
    bump.location = (-390, -210)
    t.links.new(speck.outputs["Fac"], bump.inputs["Height"])
    bump.inputs["Strength"].default_value = 0.46
    bump.inputs["Distance"].default_value = 0.00185
    t.links.new(bump.outputs["Normal"], p.inputs["Normal"])
    blend = mk("ShaderNodeMixRGB")
    blend.location = (-323, 390)
    blend.blend_type = "OVERLAY"
    blend.inputs[0].default_value = 0.28
    t.links.new(ramp.outputs[0], blend.inputs[1])
    t.links.new(speck.outputs["Fac"], blend.inputs[2])
    t.links.new(blend.outputs[0], p.inputs["Base Color"])
    return m


def build():
    col = bpy.data.collections.new("东侧 · 公益篮球场及排球场")
    bpy.context.scene.collection.children.link(col)

    def put(label, data, x=0, y=0, z=0, ang=0):
        ob = bpy.data.objects.new(label, data)
        col.objects.link(ob)
        ob.location = x, y, z
        ob.rotation_euler.z = ang
        return ob

    red = paint("硅 PU · 暗玫红", "c65d6c", "953d53", "eb8589")
    blue = paint("硅 PU · 青蓝", "459bb5", "257e9a", "74bdcc")
    cyan = paint("排球场 · 外沿青灰", "588b94", "407581", "7aabb4")
    snow = paint("界漆 · 暖白", "f3f1e2", "d2cfc0", "fffdf1")
    grass = paint("场间 · 短草", "65733c", "40562e", "9ba156")
    walk = paint("场间 · 拼缝步道", "adab9d", "777872", "d0d1c8")
    white = basic("灯罩 · 烤白", "e3e5e2", 0.44, 0.39)
    purple = basic("篮球架 · 丁香紫烤漆", "bca2cb", 0.43, 0.32)
    iron = basic("围网 · 墨绿镀层", "32433b", 0.46, 0.43)
    rubber = basic("接头 · 深色", "272b30", 0.65, 0.14)
    alloy = basic("镍铬 · 钢件", "c7c8be", 0.26, 0.85)
    orange = basic("篮圈 · 橘红涂层", "ca4222", 0.42, 0.25)
    cord = basic("篮网 · 尼龙", "d44032", 0.71)
    string = basic("球网 · 深蓝网绳", "26304a", 0.6)
    violet = basic("护套 · 靛青", "364d9e", 0.59, 0.16)
    pole = basic("立柱 · 青蓝", "2c6690", 0.53, 0.34)
    panel = basic("篮板 · 乳白", "dddeda", 0.43, 0.07)
    steel = basic("钢丝 · 包塑", "4a554b", 0.58, 0.24)
    tan = basic("标牌 · 古铜", "bd9887", 0.52, 0.33)
    cap = basic("立柱 · 朱红", "b94644", 0.5, 0.26)
    lemon = basic("小门 · 暖黄", "e5bc45", 0.51, 0.21)
    bins = basic("分类桶 · 湖蓝", "37889f", 0.73)
    mats = [
        red,
        blue,
        cyan,
        snow,
        grass,
        walk,
        white,
        purple,
        iron,
        rubber,
        alloy,
        orange,
        cord,
        string,
        violet,
        pole,
        panel,
        steel,
        tan,
        cap,
        lemon,
        bins,
    ]

    def block(t, x, y, z, w, d, h, mat):
        a, b = x - w / 2, x + w / 2
        c, e = y - d / 2, y + d / 2
        low, high = z - h / 2, z + h / 2
        verts = [(u, v, k) for k in (low, high) for v in (c, e) for u in (a, b)]
        for face in ((0, 2, 3, 1), (4, 5, 7, 6), (0, 1, 5, 4), (1, 3, 7, 5), (2, 6, 7, 3), (0, 4, 6, 2)):
            t.panel([verts[j] for j in face], mat)

    def shape(t, x, y, X, Y, width=0.052, z=0.0065):
        r = width / 2
        t.rect(min(x, X) - r, max(x, X) + r, min(y, Y) - r, max(y, Y) + r, z, 3)

    def arc(t, x, y, r, a=0, b=TAU, step=88, width=0.05, z=0.0067):
        def f(u, h):
            return (x + cos(u) * h, y + sin(u) * h, z)

        l, h = r - width / 2, r + width / 2
        for j in range(step):
            u = a + (b - a) * j / step
            v = a + (b - a) * (j + 1) / step
            t.panel([f(u, l), f(u, h), f(v, h), f(v, l)], 3)

    def floor(basket):
        t = Surface()
        rx, ry = (7.5, 14.0) if basket else (4.5, 9.0)
        length = 33.04 if basket else 26.0
        block(t, 0, 0, -0.017, 17.8, length, 0.042, 0 if basket else 2)
        t.rect(-rx, rx, -ry, ry, 0.005, 1 if basket else 0)
        shape(t, -rx, 0, rx, 0)
        if basket:
            arc(t, 0, 0, 1.8)
        for sign in (-1, 1):
            shape(t, rx * sign, -ry, rx * sign, ry)
            y = ry * sign
            shape(t, -rx, y, rx, y, z=0.0066)
            if basket:
                key = y - 5.8 * sign
                rim = y - 1.575 * sign
                t.rect(-2.45, min(2.45, rx), min(key, y), max(key, y), 0.0055, 0)
                shape(t, -2.45, key, 2.45, key, z=0.0066)
                arc(t, 0, key, 1.8, 0, TAU, 72)
                angle = acos(6.60 / 6.75)
                if sign == 1:
                    lo, hi = pi + angle, TAU - angle
                else:
                    lo, hi = angle, pi - angle
                arc(t, 0, rim, 6.75, lo, hi, 104)
                arc(t, 0, rim, 1.25, pi if sign == 1 else 0, TAU if sign == 1 else pi, 40)
                for j in (-1, 1):
                    shape(t, j * 6.60, y, j * 6.60, rim - sign * sqrt(6.75**2 - 6.60**2))
                    shape(t, 2.45 * j, key, 2.45 * j, y)
                    for dy in (1.75, 2.65, 3.5, 4.35):
                        shape(t, 2.45 * j, y - sign * dy, 2.56 * j, y - sign * dy, z=0.0066)
            else:
                shape(t, -rx, 3 * sign, rx, 3 * sign)
                for v in (-1, 1):
                    for k in range(5):
                        q = v * (rx + 0.20 + 0.33 * k)
                        shape(t, q, 3 * sign, q + 0.14 * v, 3 * sign)
        return t.data(("篮球" if basket else "排球") + " · 面漆与标线", mats)

    def hoop():
        t = Tubes()
        rod = t.rod
        # Local +Y heads out of the playing area. The white board faces inward.
        y = 12.80
        rim = y - 0.375
        b = 15.37
        rod((0, b, 0.004), (0, b, 2.79), 0.103, 7, 28)
        rod((0, b, 2.775), (0, b - 0.52, 3.18), 0.105, 7, 28)
        rod((0, b - 0.54, 3.18), (0, y, 3.18), 0.105, 7, 28)
        for x in (-0.061, 0.061):
            rod((x, b, 2.13), (x, b - 1.30, 3.19), 0.035, 7)
            rod((x, b - 1.8, 3.2), (x * 10, y, 3.92), 0.024, 7)
            rod((x, b - 1.8, 3.2), (x * 10, y, 3.12), 0.024, 7)
        rod((0, b, 0.02), (0, b, 0.41), 0.113, 7)
        rod((0, b, 0.008), (0, b, 0.035), 0.214, 10, 28)
        for j in range(6):
            a = TAU * j / 6
            x = 0.168 * cos(a)
            q = b + 0.168 * sin(a)
            rod((x, q, 0.034), (x, q, 0.068), 0.018, 9, 6)
        block(t, 0, y, 3.475, 1.80, 0.048, 1.05, 16)
        for w, h, z in [(1.799, 1.05, 3.475), (0.59, 0.45, 3.295)]:
            for j in (-1, 1):
                block(t, j * (w - 0.035) / 2, y - 0.028, z, 0.033, 0.009, h, 6)
                block(t, 0, y - 0.028, z + j * (h - 0.035) / 2, w, 0.009, 0.034, 6)
        block(t, 0, y - 0.075, 3.047, 0.168, 0.124, 0.107, 11)
        for k in range(3):
            block(t, 0, y + 0.036, 3.075 + 0.12 * k, 0.32, 0.085, 0.053, 7)

        def at(a, z, r):
            return (r * cos(a), rim + r * sin(a), z)

        for i in range(40):
            rod(at(TAU * i / 40, 3.05, 0.236), at(TAU * (i + 1) / 40, 3.05, 0.236), 0.0115, 11, 10)
        net = []
        for i in range(12):
            for sign in (-1, 1):
                net.append(
                    [
                        at(TAU * (i + 0.5 * sign * j) / 12, 3.05 - 0.075 * j, 0.232 - 0.108 * sin(j * 0.36))
                        for j in range(6)
                    ]
                )
        net.append([at(TAU * i / 24, 2.675, 0.126) for i in range(25)])
        return t.data("丁香色双肋篮球架", mats), cablework("交叉篮绳", cord, 0.003, net)

    def volley():
        t = Tubes()
        for x in (-5.19, 5.19):
            t.rod((x, 0, 0.005), (x, 0, 2.57), 0.042, 15)
            t.rod((x, 0, 0.008), (x, 0, 1.73), 0.072, 14)
            for y in (-0.014, 0.014):
                t.rod((x, y, 1.38), (x, y, 2.46), 0.012, 10)
            t.rod((x, 0, 0.006), (x, 0, 0.023), 0.17, 10)

        def height(x):
            return 2.45 - 0.055 * (1 - (x / 5.19) ** 2)

        for j in range(36):
            x = -5.19 + 10.38 * j / 36
            q = x + 10.38 / 36
            for z, r in ((0, 0.023), (-1, 0.014)):
                t.rod((x, 0, height(x) + z), (q, 0, height(q) + z), r, 6, 8)
        for j in (-1, 1):
            x = j * 4.83
            t.rod((x, 0, height(x) - 1), (x, 0, height(x)), 0.018, 6)
        net = [[(x, 0, height(x) - 1), (x, 0, height(x))] for x in (j * 0.10 for j in range(-48, 49))]
        for j in range(1, 10):
            net.append([(x, 0, height(x) - j * 0.10) for x in (k * 0.30 for k in range(-16, 17))])
        return t.data("排球 · 张紧柱及护套", mats), cablework("排球 · 柔网", string, 0.0028, net)

    floor_a = floor(True)
    floor_b = floor(False)
    post, ring = hoop()
    pole_v, net_v = volley()
    for x in XCOLS:
        for y in YROWS:
            put("篮球场 · 红蓝面层", floor_a, x, y)
            for side in (-1, 1):
                angle = pi if side < 0 else 0
                put("篮球架 · 烤漆双肋", post, x, y, 0, angle)
                put("篮球架 · 篮网", ring, x, y, 0, angle)
        put("排球场 · 红绿面层", floor_b, x, -46)
        put("排球网 · 张紧柱", pole_v, x, -46)
        put("排球网 · 网绳", net_v, x, -46)
    # Continuous annex below the slabs. Paved bands remain open at each side entrance.
    g = Surface()
    g.rect(104.52, 143.98, -62.98, 78.98, -0.012, 4)
    for a, b in [(-62, -59.2), (7.10, 9.65), (42.9, 45.50)]:
        for j in range(65):
            left = 104.55 + j * 0.605
            g.rect(left, left + 0.599, a, b, -0.003, 5)
    for x in (106.16, 142.14):
        for j in range(230):
            y = -60.0 + j * 0.599
            g.rect(x - 0.186, x + 0.186, y, y + 0.591, -0.0085, 5)
    put("网外 · 草地与灰砖铺装", g.data("场间步道", mats))
    poles = Tubes()

    def fence(start, end, high, span, room):
        x, y = start
        u, v = end
        length = sqrt((u - x) ** 2 + (v - y) ** 2)
        n = max(1, round(length / span))

        def p(t, z):
            return (x + (u - x) * t, y + (v - y) * t, z)

        for j in range(n + 1):
            poles.rod(p(j / n, -0.041), p(j / n, high + 0.008), 0.038, 8, 12)
            poles.rod(p(j / n, -0.009), p(j / n, 0.083), 0.053, 8, 12)
        for h in (0.122, high):
            poles.rod(p(0, h), p(1, h), 0.031, 8, 12)
        if high > 4:
            poles.rod(p(0, 2.50), p(1, 2.50), 0.024, 8, 12)
        fine = []
        for slope in (-1, 1):
            for k in range(-int(high / 0.093) - 2, int((length + high) / 0.093) + 3):
                x0 = k * 0.093
                a = max(x0, 0.0)
                b = min(x0 + (high - 0.122) / 1.16, length)
                if b - a < 0.0002:
                    continue

                def xyz(l):
                    return p(l / length, 0.122 + 1.16 * (l - x0) if slope == 1 else high - 1.16 * (l - x0))

                fine.append([xyz(a), xyz(b)])
        put(room + " · 菱形网", cablework(room + " · 包塑网芯", steel, 0.00170, fine))

    for x in (106.34, 141.96):
        fence((x, -59.12), (x, -34.92 if x < 120 else -33.04), 4.61, 3.25, "排球侧网")
        if x < 120:
            # Leave the north-west gateway open, hinged back into the side run.
            fence((x + 0.105, -34.92), (x + 0.105, -36.68), 2.30, 1.78, "排球入口门扇")
            poles.rod((x, -34.92, 4.61), (x, -32.95, 4.61), 0.031, 8, 12)
            poles.rod((x, -34.92, 2.50), (x, -32.95, 2.50), 0.024, 8, 12)
            for z in (0.40, 1.62, 2.10):
                poles.rod((x, -34.92, z), (x + 0.105, -34.92, z), 0.020, 10, 12)
        for y in YROWS:
            fence((x, y - 16.48), (x, y + 16.48), 3.19, 3.1, "篮球侧网")
    for y in (-59.18, -32.94):
        fence((106.40, y), (141.90, y), 4.67, 3.25, "排球底线网")
    # The open south ends of the basketball courts are kept clear.
    fence((106.40, 78.78), (141.90, 78.78), 3.7, 3.2, "篮球北端网")
    put("墨绿立柱与横撑", poles.data("场地边界", mats))
    flood = Tubes()
    for sign in (-1, 1):
        if sign == -1:
            flood.rod((0, 0, -0.015), (0, 0, 9.22), 0.075, 6)
        flood.rod((0, 0, 8.94), (0.27 * sign, 0, 9.25), 0.026, 6, 10)
        flood.rod((0, 0, 9.25), (0.33 * sign, 0, 9.25), 0.022, 6, 10)
        block(flood, 0.24 * sign, 0, 9.29, 0.37, 0.62, 0.104, 9)
        for j in range(4):
            block(flood, sign * 0.24, -0.21 + 0.14 * j, 9.23, 0.327, 0.124, 0.021, 16)
    flood.rod((0, 0, -0.025), (0, 0, 1.02), 0.12, 6, 20)
    flood.rod((0, 0, -0.01), (0, 0, 0.04), 0.20, 10, 16)
    for i in range(6):
        x = 0.166 * cos(TAU * i / 6)
        y = 0.166 * sin(TAU * i / 6)
        flood.rod((x, y, 0.04), (x, y, 0.067), 0.015, 9, 6)
    floodmesh = flood.data("球场照明 · 灯座与模组", mats)
    for x in (106.02, 142.30):
        for y in [-54.0, -38.0, -18.0, -1.0, 17.6, 34.9, 53.4, 70.8]:
            put("单杆照明", floodmesh, x, y)
    for y in (-53.0, -39.0, -18.0, -1.0, 17.6, 34.9, 53.4, 70.8):
        put("双向补光", floodmesh, 124.15, y)
    # 03:06.3. Separate narrow red post and yellow doors against the north
    # face of the volleyball fence. No labels or assumptions about use.
    # The furniture is set back into the grass. Its front points along +Y.
    orange_side = basic("橙色侧板", "d96a39", 0.54, 0.14)
    bits = mats + [orange_side]
    pod = Tubes()
    block(pod, 0, 0, 0.012, 1.13, 0.74, 0.071, 5)
    block(pod, 0, 0, 1.003, 0.979, 0.491, 1.91, 22)
    block(pod, 0, 0.250, 1.006, 0.969, 0.017, 1.892, 6)
    for k in range(7):
        z = 0.215 + k * 0.259
        for x in (-0.299, 0.026, 0.333):
            block(pod, x, 0.264, z, 0.286, 0.015, 0.242, 6 if x > 0.3 else 20)
            if x > 0.3:
                block(pod, x, 0.274, z, 0.139, 0.008, 0.155, 19)
        if k in (4, 5):
            for x in (-0.299, 0.026):
                block(pod, x, 0.275, z, 0.125, 0.005, 0.119, 6)
    block(pod, 0, 0.113, 1.985, 1.082, 0.780, 0.042, 6)
    for x in (-0.431, 0.431):
        pod.rod((x, 0.232, 1.85), (x, 0.47, 1.956), 0.014, 6, 8)
    put("排球场北侧 · 黄门柜", pod.data("橙色柜身与白檐", bits), 106.97, -32.50)
    post = Tubes()
    block(post, 0, 0, 0.014, 0.758, 0.716, 0.068, 5)
    block(post, 0, 0, 0.979, 0.372, 0.364, 1.869, 19)
    for k in range(6):
        block(post, 0, 0.187, 0.267 + k * 0.28, 0.267, 0.016, 0.208, 9 if k > 2 else 10)
    block(post, 0, 0, 1.921, 0.38, 0.372, 0.109, 6)
    for x in (-0.178, 0.178):
        post.rod((x, -0.19, 1.927), (x, 0.19, 2.046), 0.015, 10, 8)
    post.panel(
        [(-0.335, -0.32, 1.91), (0.335, -0.32, 1.91), (0.335, 0.30, 2.075), (-0.335, 0.30, 2.075)], 9
    )
    put("排球场北侧 · 红色窄柱", post.data("独立窄柱", bits), 108.82, -32.48)
    # The sign attached to the basketball fence is visible at 03:11.
    plaque = Tubes()
    for side in (-1, 1):
        y = side * 0.658
        plaque.rod((0, y, -0.023), (0, y, 2.035), 0.032, 10)
        plaque.rod((0, y, 1.998), (0, y, 2.074), 0.049, 10)
        plaque.rod((0, y, 1.943), (0, y, 1.966), 0.042, 10)
    block(plaque, 0, 0, 1.445, 0.079, 1.27, 0.951, 9)
    block(plaque, -0.043, 0, 1.445, 0.014, 1.246, 0.934, 18)
    for side in (-1, 1):
        block(plaque, -0.051, side * 0.578, 1.444, 0.004, 0.007, 0.844, 9)
        block(plaque, -0.051, 0, 1.444 + side * 0.419, 0.004, 1.156, 0.007, 9)
        for t in (-1, 1):
            for delta in (0, 0.039, 0.078):
                block(plaque, -0.051, (0.572 - delta) * side, 1.444 + t * 0.397, 0.005, 0.007, 0.044, 9)
                block(plaque, -0.051, 0.551 * side, 1.444 + t * (0.41 - delta), 0.005, 0.05, 0.007, 9)
    # Low-relief bands indicate the fine copy without inventing text.
    for i, w in enumerate((0.94, 1.04, 0.99, 1.00, 0.97, 1.02, 0.79, 0.94, 0.67)):
        block(plaque, -0.054, (w - 1.04) * 0.5, 1.62 - i * 0.058, 0.003, w, 0.006, 10)
    put("豪群基金会公益球场 · 铜牌框", plaque.data("球场说明牌", mats), 106.24, -25.056)
    fonts = [
        Path(os.environ.get("WINDIR", "/")) / "Fonts/simhei.ttf",
        Path(os.environ.get("WINDIR", "/")) / "Fonts/msyh.ttc",
        "/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc",
        "/System/Library/Fonts/PingFang.ttc",
    ]
    font = next((Path(f) for f in fonts if Path(f).is_file()), None)
    if not font:
        print("Warning: no CJK font available. Court plaque title omitted; see README.", flush=True)
    else:
        ff = bpy.data.fonts.load(str(font))
        for label, z, size in [("豪群基金会公益球场", 1.754, 0.093)]:
            cu = bpy.data.curves.new("铭文", "FONT")
            cu.font = ff
            cu.align_x = "CENTER"
            cu.align_y = "CENTER"
            cu.size = size
            cu.body = label
            cu.resolution_u = 3
            ob = put("告示铭文 · " + label, cu, 106.186, -25.056, z)
            ob.rotation_euler = Matrix(((0, 0, -1), (-1, 0, 0), (0, 1, 0))).to_euler()
            pg = bpy.context.evaluated_depsgraph_get()
            m = bpy.data.meshes.new_from_object(ob.evaluated_get(pg))
            co = ob.matrix_world.copy()
            bpy.data.objects.remove(ob, do_unlink=True)
            bpy.data.curves.remove(cu)
            m.materials.append(rubber)
            txt = put("铭文 · " + label, m)
            txt.matrix_world = co
        bpy.data.fonts.remove(ff, do_unlink=True)
    binmesh = Tubes()
    binmesh.rod((0, 0, -0.012), (0, 0, 0.874), 0.235, 21, 40)
    for z, r in [(0.045, 0.247), (0.194, 0.24), (0.862, 0.245)]:
        binmesh.rod((0, 0, z), (0, 0, z + 0.043), r, 21, 36)
    block(binmesh, -0.226, 0, 0.651, 0.021, 0.25, 0.178, 9)
    binmesh.rod((0, 0, 0.905), (0, 0, 0.929), 0.207, 21, 36)
    waste = binmesh.data("场地 · 轻型垃圾桶", mats)
    put("说明牌前 · 蓝桶", waste, 105.77, -25.16)
    from mathutils import Vector

    bpy.context.view_layer.update()
    for ob in col.objects:
        for a, b, c in ob.bound_box:
            x, y, z = ob.matrix_basis @ Vector((a, b, c))
            if not (104.50 <= x <= 144.00 and -63.0 <= y <= 79.0):
                raise ValueError((ob.name, x, y, z))
    print("COURTS", len(col.objects), "objects", flush=True)
    return col


if __name__ == "__main__":
    collection = build()
    meshes = {o.data for o in collection.objects if o.type == "MESH"}
    for m in meshes:
        assert not m.validate(), m.name
        assert all(p.area > 1e-12 for p in m.polygons), m.name
    print("verified", len(meshes), "unique meshes", flush=True)

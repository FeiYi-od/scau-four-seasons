# SPDX-License-Identifier: GPL-3.0-only
"""Qilin South · full-sized football pitch for the Cycles survey.
East X, north Y, level Z. The turf width and post spacing follow the
campus field, the striping and mobile net shapes follow 00:39 and 01:51.
The number of side goals, flags and strip lengths are estimates.
All materials, markings and nets are self-contained after build().
"""

from math import cos, sin, sqrt, pi, acos
import bpy
from mathutils import Vector

CX = 49.08
H = 52.5
W = 32.6
EDGE = 34.47
END = 54.60
LEVEL = 0.012
LINE = 0.12
R = 35.72
TURN = 42.195
TAU = pi * 2


def linear(col):
    s = [int(col[i : i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple(x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in s) + (1.0,)


def basic(name, color, rough=0.6, metal=0):
    m = bpy.data.materials.new(name)
    m.diffuse_color = linear(color)
    m.roughness = rough
    m.metallic = metal
    m.use_nodes = True
    p = m.node_tree.nodes.get("Principled BSDF")
    for k, v in [("Roughness", rough), ("Metallic", metal), ("Base Color", linear(color))]:
        p.inputs[k].default_value = v
    return m


def tuft(name, col, shade, light):
    m = basic(name, col, 0.81)
    nt = m.node_tree
    p = nt.nodes.get("Principled BSDF")
    p.location = (750, 20)
    nt.nodes.get("Material Output").location = (1010, 20)

    def node(kind, x, y):
        n = nt.nodes.new("ShaderNode" + kind)
        n.location = (x, y)
        return n

    def put(t, node, k):
        if isinstance(t, (tuple, int, float)):
            node.inputs[k].default_value = t
        else:
            nt.links.new(t, node.inputs[k])

    co = node("NewGeometry", -1780, 125).outputs["Position"]

    def noise(size, ratio, detail, y):
        dim = node("VectorMath", -1500, y)
        dim.operation = "MULTIPLY"
        put(co, dim, 0)
        put(ratio, dim, 1)
        n = node("TexNoise", -1300, y)
        put(dim.outputs[0], n, "Vector")
        put(size, n, "Scale")
        put(detail, n, "Detail")
        put(0.655, n, "Roughness")
        return n.outputs["Fac"]

    def tint(key, colors, y):
        n = node("ValToRGB", -1030, y)
        put(key, n, 0)
        for j, (point, v) in enumerate(colors):
            s = n.color_ramp.elements
            a = s[j] if j < 2 else s.new(point)
            a.position = point
            a.color = linear(v) if isinstance(v, str) else (v, v, v, 1.0)
        return n.outputs["Color"]

    def times(t, q, k, factor=1):
        n = node("MixRGB", -670 + 186 * k, 140)
        n.blend_type = "MULTIPLY"
        put(factor, n, 0)
        put(t, n, 1)
        put(q, n, 2)
        return n.outputs[0]

    # Large patches describe the slight unevenness of the backing.
    # The finer anisotropic layers represent fibres lying in two directions.
    broad = noise(0.68, (1, 1.22, 1), 5, 700)
    swath = noise(5, (0.22, 2.25, 1), 4, 230)
    grain = noise(98, (1.8, 0.65, 1), 3, -220)
    flock = noise(500, (0.59, 1.22, 1), 1.3, -690)
    base = tint(broad, [(0.17, shade), (0.50, col), (0.85, light)], 700)
    roll = tint(swath, [(0.2, 0.79), (0.8, 1.17)], 230)
    strand = tint(grain, [(0.20, 0.16), (0.47, 0.92), (0.76, 1.75)], -220)
    blade = tint(flock, [(0.17, 0.32), (0.6, 1.19), (0.87, 1.62)], -690)
    lit = times(times(times(base, roll, 0), strand, 1), blade, 2)
    put(lit, p, "Base Color")
    bump = node("Bump", 170, -280)
    put(grain, bump, "Height")
    put(0.53, bump, "Strength")
    put(0.003, bump, "Distance")
    fine = node("Bump", 405, -275)
    put(flock, fine, "Height")
    put(0.21, fine, "Strength")
    put(0.0008, fine, "Distance")
    put(bump.outputs[0], fine, "Normal")
    put(fine.outputs[0], p, "Normal")
    if "Sheen Weight" in p.inputs:
        put(0.068, p, "Sheen Weight")
    return m


class Surface:
    def __init__(self):
        self.v = []
        self.f = []
        self.colors = []

    def panel(self, pts, kind=0):
        i = len(self.v)
        self.v.extend(pts)
        self.f.append(tuple(range(i, i + len(pts))))
        self.colors.append(kind)

    def rect(self, x0, x1, y0, y1, z, index=0):
        self.panel([(x0, y0, z), (x1, y0, z), (x1, y1, z), (x0, y1, z)], index)

    def data(self, label, materials):
        mesh = bpy.data.meshes.new(label)
        mesh.from_pydata(self.v, [], self.f)
        for m in materials:
            mesh.materials.append(m)
        mesh.polygons.foreach_set("material_index", self.colors)
        mesh.update()
        return mesh


def turf():
    dark = tuft("球场 · 松绿纤维", "437c37", "316632", "538c3c")
    lime = tuft("球场 · 春绿纤维", "90bb43", "79a23c", "a3cb58")
    verge = tuft("球场 · 深绿边毯", "375c33", "274829", "457039")
    cut = basic("球场 · 背胶断面", "26382b", 0.89)
    g = Surface()

    def half(y):
        d = max(abs(y) - TURN, 0)
        return min(EDGE, sqrt(R * R - d * d))

    joint = TURN + sqrt(R * R - EDGE * EDGE)
    ends = [joint + (END - joint) * i / 28 for i in range(29)]
    # 24 alternating strips. Include dark overrun carpet outside the end lines.
    levels = sorted(set([-v for v in ends] + [-H + 2 * H * i / 24 for i in range(25)] + ends))
    for ys, yn in zip(levels, levels[1:]):
        a, b = half(ys), half(yn)
        kind = 2 if ys >= H or yn <= -H else int(((ys + yn) * 0.5 + H) * 12 / H) % 2
        g.panel([(-a, ys, LEVEL), (a, ys, LEVEL), (b, yn, LEVEL), (-b, yn, LEVEL)], kind)
        g.panel([(a, ys, -0.008), (b, yn, -0.008), (b, yn, LEVEL), (a, ys, LEVEL)], 3)
        g.panel([(-a, ys, LEVEL), (-b, yn, LEVEL), (-b, yn, -0.008), (-a, ys, -0.008)], 3)
    for s in (-1, 1):
        e = half(END) * s
        g.panel([(e, s * END, LEVEL), (-e, s * END, LEVEL), (-e, s * END, -0.008), (e, s * END, -0.008)], 3)
    return g.data("人工草 · 横纹与弧角收边", [dark, lime, verge, cut])


def lines():
    paint = tuft("足球 · 嵌白草带", "f2f2dd", "c6cab4", "fffdf4")
    g = Surface()

    def mark(x1, y1, x2, y2, width=LINE, z=0.013):
        a, b = sorted([x1, x2])
        c, d = sorted([y1, y2])
        g.rect(a - width / 2, b + width / 2, c - width / 2, d + width / 2, z)

    def circle(x, y, r, start=0, angle=TAU, width=LINE, dot=False, res=160):
        def at(u, v):
            return (x + cos(u) * v, y + sin(u) * v, 0.0137)

        for j in range(res):
            a, b = start + angle * j / res, start + angle * (j + 1) / res
            if dot:
                g.panel([(x, y, 0.0137), at(a, r), at(b, r)])
            else:
                lo, hi = r - width / 2, r + width / 2
                g.panel([at(a, lo), at(a, hi), at(b, hi), at(b, lo)])

    mark(-W, 0, W, 0)
    circle(0, 0, 9.15)
    circle(0, 0, 0.148, dot=True, res=36)
    for s in (-1, 1):
        mark(W * s, -H, W * s, H)
        y = s * H
        mark(-W, y, W, y, z=0.01325)
        for a, b in [(20.16, 16.5), (9.16, 5.5)]:
            mark(-a, y - s * b, a, y - s * b, z=0.01325)
            for end in (-a, a):
                mark(end, y, end, y - s * b)
        spot = y - 11 * s
        beta = acos(5.5 / 9.15)
        circle(0, spot, 0.125, dot=True, res=36)
        circle(0, spot, 9.15, -s * pi / 2 - beta, 2 * beta, res=72)
        for side in (-1, 1):
            angle = (0 if side == -1 else pi) - (0.5 * pi if s == -side else 0.0)
            circle(W * side, y, 1.0, angle, pi / 2, res=32)
            a = (W - 10.15) * side
            mark(a, y + s * 0.15, a, y + s * 0.41, width=0.096)
            b = (H - 10.15) * s
            mark(W * side + side * 0.15, b, W * side + side * 0.41, b, width=0.096)
    return g.data("足球标线 · 中圈、角弧、大小禁区与罚球点", [paint])


class Tubes(Surface):
    def __init__(self):
        super().__init__()
        self.smooth = []

    def rod(self, p, q, r, index=0, k=18):
        a, b = Vector(p), Vector(q)
        v = (b - a).normalized()
        e = v.orthogonal().normalized() * r
        f = v.cross(e)
        first = len(self.v)
        for o in (a, b):
            for j in range(k):
                self.v.append(tuple(o + e * cos(TAU * j / k) + f * sin(TAU * j / k)))
        for j in range(k):
            a = first + j
            b = first + ((j + 1) % k)
            self.smooth.append(len(self.f))
            self.f.append((a, b, b + k, a + k))
            self.colors.append(index)
        self.f.extend([tuple(range(first, first + k))[::-1], tuple(range(first + k, first + 2 * k))])
        self.colors.extend([index, index])

    def data(self, name, materials):
        m = super().data(name, materials)
        for j in self.smooth:
            m.polygons[j].use_smooth = True
        return m


def cablework(name, material, r, paths):
    curve = bpy.data.curves.new(name, "CURVE")
    curve.dimensions = "3D"
    curve.bevel_depth = r
    curve.bevel_resolution = 0
    curve.resolution_u = 1
    curve.use_fill_caps = False
    curve.materials.append(material)
    for coords in paths:
        spline = curve.splines.new("POLY")
        spline.points.add(len(coords) - 1)
        spline.points.foreach_set("co", [w for p in coords for w in (*p, 1.0)])
    return curve


def postset(full, mats, poly):
    # Local Y is the back of the white frame. The lower bar and fold-back
    # support follow the raked shape of the freestanding goal in 01:51.
    W, H, D, r, a = (3.72, 2.50, 1.93, 0.060, 1.05) if full else (2.545, 2.095, 1.425, 0.045, 0.77)
    label = "标准球门" if full else "训练球门"
    frame = Tubes()
    bar = frame.rod
    rear = 0.039 if full else 0.033
    bar((-W - r, 0, H), (W + r, 0, H), r, 0, 32)
    bar((-W, D, rear), (W, D, rear), rear, 0, 22)
    for s in (-1, 1):
        x = s * W
        bar((x, 0, 0), (x, 0, H), r, 0, 32)
        bar((x, 0, rear), (x, D, rear), rear, 0, 22)
        bar((x, 0, H), (x, a, H), 0.027, 0)
        bar((x, a, H), (x, D, rear), 0.027, 0)
        # Thin socket and welded reinforcing plate, with paired pins.
        for z in (0.056, H - 0.14):
            bar((x, 0, z), (x, 0, z + 0.020), r + 0.002, 1, 22)
            for dx in (-1, 1):
                bar((x + dx * r, 0, z + 0.010), (x + dx * (r + 0.008), 0, z + 0.010), 0.006, 2, 6)
        bar((x, a - 0.044, H), (x, a + 0.012, H), 0.033, 1)
        for k in (0.075, 0.9):
            y = D * k
            bar((x, y - 0.031, rear), (x, y + 0.031, rear), rear + 0.002, 2)
        bar((x, 0, H - 0.29), (x, 0.29, H), 0.014, 1, 14)

    # A single mapping is shared by both yarn directions. Curves bow with
    # gravity, but end on the frame, maintaining contact at every join.
    def top(u, t):
        sag = (1 - u * u) * (0.063 * t + 0.062 * sin(pi * t))
        return (W * u, a * t, H - sag)

    def back(u, t):
        hold = 1 - u * u
        return (
            W * u,
            D + (a - D) * t + (0.116 * hold + 0.015) * sin(pi * t),
            rear + t * (H - rear) - 0.063 * hold * t - 0.053 * sin(pi * t) * hold,
        )

    def side(s, u, t):
        y = D + (a - D) * t + 0.015 * sin(pi * t)
        return (
            s * (W + 0.053 * sin(pi * u) * sin(pi * t)),
            u * y,
            rear + t * (H - rear) - 0.035 * sin(pi * u) * sin(pi * t),
        )

    net = []

    def grid(uv, n, m):
        for i in range(n + 1):
            net.append([uv(i / n, j / m) for j in range(m + 1)])
        for j in range(1, m):
            net.append([uv(i / n, j / m) for i in range(n + 1)])

    n = round(2 * W / 0.113)
    grid(lambda u, t: top(2 * u - 1, t), n, round(a / 0.113))
    grid(lambda u, t: back(2 * u - 1, t), n, round((H + 0.13) / 0.113))
    for s in (-1, 1):
        grid(lambda u, t: side(s, u, t), round(D / 0.113), round((H + 0.13) / 0.113))
        for j in range(1, 10):
            z = H * j / 10
            bar((s * W, 0, z), (s * W, 0, z + 0.009), r + 0.001, 3, 18)
    for j in range(1, n, 2):
        x = W * (2 * j / n - 1)
        bar((x - 0.006, 0, H), (x + 0.006, 0, H), r + 0.0015, 3)
    selvedge = [top(i / n * 2 - 1, 1) for i in range(n + 1)]
    bound = [(x, y, z - 0.005) for x, y, z in selvedge]
    return [
        (label + " · 折臂与插销", frame.data(label + " · 门架", mats)),
        (label + " · 兜网", cablework(label + " · 绳网", poly, 0.0025, net)),
        (label + " · 缝边", cablework(label + " · 绷索", poly, 0.0054, [selvedge, bound])),
    ]


def corner(white, rubber, red, amber):
    t = Tubes()
    t.rod((0, 0, 0), (0, 0, 1.52), 0.013)
    t.rod((0, 0, 0.022), (0, 0, 0.176), 0.017, 1)
    t.rod((0, 0, 1.505), (0, 0, 1.529), 0.016, 1)
    for j in range(9):
        z = j * 0.013 + 0.035
        t.rod((0, 0, z), (0, 0, z + 0.006), 0.019, 1, 12)

    def point(u, v):
        return (
            0.013 + 0.374 * u,
            0.04 * sin(u * TAU - 0.6 * v) * u,
            1.50 - 0.295 * v - 0.077 * u * u + 0.019 * sin(8 * u) * v,
        )

    for j in range(16):
        for k in range(8):
            t.panel(
                [point((j + a) / 16, (k + b) / 8) for a, b in [(0, 0), (1, 0), (1, 1), (0, 1)]],
                2 if k + j // 2 < 8 else 3,
            )
    return t.data("角旗 · 尼龙双色织面与弹簧座", [white, rubber, red, amber])


def build():
    col = bpy.data.collections.new("内场 · 启林南足球场")
    bpy.context.scene.collection.children.link(col)

    def put(n, data, x=0, y=0, z=0, r=0):
        ob = bpy.data.objects.new(n, data)
        col.objects.link(ob)
        ob.location = (CX + x, y, z)
        ob.rotation_euler.z = r
        ob["survey"] = "Qilin South 00:39, 01:51, 01:56"
        return ob

    field = put("启林南 · 人工草坪", turf())
    field["OSM"] = "875393857"
    field["dimensions_m"] = (W * 2, H * 2)
    put("启林南 · 竞赛线", lines())
    white = basic("弧焊 · 米白粉末涂层", "e2e4df", 0.37, 0.25)
    alloy = basic("球门 · 插销镀件", "afbab6", 0.39, 0.65)
    pads = basic("球门 · 防滑胶套", "394242", 0.7)
    tape = basic("球门 · 扎带", "b0a98f", 0.65)
    poly = basic("球网 · 白尼龙", "e5e2d7", 0.66)
    yellow = basic("角旗 · 琥珀", "f1b938", 0.65)
    red = basic("角旗 · 朱红", "d44428", 0.64)
    mats = [white, alloy, pads, tape]
    m = postset(True, mats, poly)
    p = postset(False, mats, poly)
    flag = corner(white, pads, red, yellow)
    for s in (-1, 1):
        for name, data in m:
            put(name, data, 0, H * s, LEVEL, 0 if s > 0 else pi)
        for q in (-1, 1):
            put("足球场角旗", flag, W * q, H * s, LEVEL, 0.26 + 0.122 * q + 0.058 * s)
            y = 26.3 * s
            for name, data in p:
                put(name, data, q * (W + 0.26), y, LEVEL, -q * pi / 2)
    print("PITCH", len(col.objects), "objects", flush=True)
    return col


if __name__ == "__main__":
    c = build()
    for ob in c.objects:
        if ob.type == "MESH":
            assert not ob.data.validate(), ob.name
            assert all(q.area > 1e-12 for q in ob.data.polygons), ob.name
    print("Pitch geometry and marking data are valid", flush=True)

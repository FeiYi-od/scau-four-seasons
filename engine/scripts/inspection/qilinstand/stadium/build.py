# SPDX-License-Identifier: GPL-3.0-only
"""Qilin South sports ground. Reconstruction in metres. No image projection or composited photographic backdrop."""

from pathlib import Path
import argparse, bpy, bmesh, json, sys, math, random
from mathutils import Vector, Matrix
import numpy as np
from math import pi, radians, cos, sin

base = Path(__file__).resolve().parent
sys.path.insert(0, str(base))
import stadium_grove as grove

if not bpy.app.background:
    raise RuntimeError("Use blender -b --factory-startup to preserve open projects")
parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("directory", type=Path, help="Folder produced by prepare.py")
parser.add_argument("--width", type=int, default=7680)
parser.add_argument("--samples", type=int, default=128)
parser.add_argument("--views", default="", help="Optional comma-separated camera numbers")
parser.add_argument("--optix", action="store_true")
parser.add_argument(
    "--preview-only", action="store_true", help="Render but do not write the Blender project"
)
options = parser.parse_args(sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else [])
work = options.directory.resolve()
src = json.loads((work / "editable.json").read_bytes())
width, samples = options.width, options.samples
frs = [f"{int(idx):02d}" for idx in options.views.split(",") if idx]
if not (0 < width <= 16384 and 0 < samples <= 65536):
    parser.error("Invalid resolution or sample count")
bpy.ops.wm.read_factory_settings(use_empty=True)
s = bpy.context.scene
s.name = "启林南运动场 · 全场 | 阴天"
poses = json.loads((base / "calibration.json").read_bytes())
half, rh, depth, margin, h, *letters = poses["details"]
s.render.engine = "CYCLES"
if options.optix:
    cp = bpy.context.preferences.addons["cycles"].preferences
    cp.compute_device_type = "OPTIX"
    cp.refresh_devices()
    for device in cp.devices:
        device.use = device.type == "OPTIX"
    print("DEVICES", [(device.name, device.type) for device in cp.devices if device.use], flush=True)
    if not any(device.use for device in cp.devices):
        raise RuntimeError("No OptiX device found")
s.cycles.device = "GPU" if options.optix else "CPU"
s.cycles.samples = samples
s.cycles.use_denoising = True
s.cycles.denoiser = "OPENIMAGEDENOISE"
s.cycles.denoising_use_gpu = options.optix
s.cycles.denoising_input_passes = "RGB_ALBEDO_NORMAL"
s.cycles.use_adaptive_sampling = True
s.cycles.adaptive_threshold = 0.023 if width > 2000 else 0.055
s.cycles.adaptive_min_samples = min(9, samples)
s.cycles.max_bounces = 8
s.cycles.diffuse_bounces = 3
s.cycles.glossy_bounces = 3
s.cycles.transparent_max_bounces = 7
s.cycles.sample_clamp_indirect = 3.2
s.cycles.use_auto_tile = False
s.cycles.tile_size = 2048
s.cycles.pixel_filter_type = "BLACKMAN_HARRIS"
s.cycles.filter_width = 1.30
s.render.use_persistent_data = False
s.render.resolution_percentage = 100
s.render.resolution_x = width
s.render.resolution_y = int(width * 9 / 16)
s.render.image_settings.file_format = "PNG"
s.render.image_settings.color_mode = "RGB"
s.render.image_settings.color_depth = "8"
s.render.image_settings.compression = 20
s.view_settings.view_transform = "AgX"
s.view_settings.look = "AgX - Medium High Contrast"
s.view_settings.exposure = -0.10
s.unit_settings.system = "METRIC"


def group(n):
    global col
    col = bpy.data.collections.new(n)
    s.collection.children.link(col)


def obj(name, data):
    o = bpy.data.objects.new(name, data)
    col.objects.link(o)
    return o


def lin(cs):
    if isinstance(cs, str):
        ss = cs.lstrip("#")
        ch = [int(ss[i : i + 2], 16) / 255 for i in (0, 2, 4)]
        return tuple(a / 12.92 if a <= 0.04045 else ((a + 0.055) / 1.055) ** 2.4 for a in ch) + (1.0,)
    return tuple(cs) + (1.0,) if len(cs) == 3 else cs


def mat(name, colour, rough=0.52, metal=0.0, grain=0.0, strength=0.13, dist=0.002, spread=0.12, scale=2.2):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    m.diffuse_color = lin(colour)
    nt = m.node_tree
    add = nt.nodes.new
    link = nt.links.new
    p = nt.nodes.get("Principled BSDF")
    p.inputs["Base Color"].default_value = lin(colour)
    p.inputs["Metallic"].default_value = metal
    p.inputs["Roughness"].default_value = rough
    if grain:
        co = add("ShaderNodeTexCoord")
        co.location = (-970, 90)

        def noise(freq, y, detail):
            n = add("ShaderNodeTexNoise")
            n.location = (-700, y)
            n.inputs["Scale"].default_value = freq
            n.inputs["Detail"].default_value = detail
            n.inputs["Roughness"].default_value = 0.62
            link(co.outputs["Object"], n.inputs["Vector"])
            return n.outputs["Fac"]

        c = noise(scale, 310, 5)
        cr = add("ShaderNodeValToRGB")
        cr.location = (-400, 320)
        for item, f, pos in zip(cr.color_ramp.elements, [1 - spread, 1 + spread], [0.24, 0.76]):
            item.position = pos
            item.color = tuple(a * f for a in lin(colour)[:3]) + (1.0,)
        link(c, cr.inputs[0])
        link(cr.outputs[0], p.inputs["Base Color"])
        fine = noise(grain, -60, 3)
        bump = add("ShaderNodeBump")
        bump.location = (-280, -90)
        bump.inputs["Strength"].default_value = strength
        bump.inputs["Distance"].default_value = dist
        link(fine, bump.inputs["Height"])
        link(bump.outputs[0], p.inputs["Normal"])
        vary = add("ShaderNodeMapRange")
        vary.location = (-340, -400)
        vary.inputs[3].default_value = rough - 0.065
        vary.inputs[4].default_value = rough + 0.065
        link(fine, vary.inputs[0])
        link(vary.outputs[0], p.inputs["Roughness"])
    return m


def finish(o, b=0.0):
    if b:
        mod = o.modifiers.new("圆角倒棱", "BEVEL")
        mod.width = b
        mod.segments = 3
        mod.limit_method = "ANGLE"
        mod.harden_normals = True
        mod = o.modifiers.new("平面法线", "WEIGHTED_NORMAL")
        mod.keep_sharp = True
    return o


def mesh(n, vs, fs, m, b=0.0):
    data = bpy.data.meshes.new(n)
    data.from_pydata(vs, [], fs)
    data.update()
    o = obj(n, data)
    if m:
        data.materials.append(m)
    return finish(o, b)


def box(n, x0, x1, y0, y1, z0, z1, m, b=0):
    ve = [(x, y, z) for z in (z0, z1) for y in (y0, y1) for x in (x0, x1)]
    return mesh(
        n, ve, [(0, 2, 3, 1), (4, 5, 7, 6), (0, 1, 5, 4), (1, 3, 7, 5), (2, 6, 7, 3), (0, 4, 6, 2)], m, b
    )


def rod(n, p, q, r, m, k=32, bevel=0):
    p = Vector(p)
    q = Vector(q)
    length = (q - p).length
    vs = [
        (r * cos(2 * pi * j / k), r * sin(2 * pi * j / k), z)
        for z in (-length * 0.5, length * 0.5)
        for j in range(k)
    ]
    fs = [(j, (j + 1) % k, (j + 1) % k + k, j + k) for j in range(k)] + [
        tuple(reversed(range(k))),
        tuple(range(k, 2 * k)),
    ]
    o = mesh(n, vs, fs, m, bevel)
    o.location = (p + q) * 0.5
    o.rotation_euler = (q - p).to_track_quat("Z", "Y").to_euler()
    for f in list(o.data.polygons)[:k]:
        f.use_smooth = True
    return o


def sphere(n, p, r, m):
    data = bpy.data.meshes.new(n)
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=20, v_segments=10, radius=r)
    bm.to_mesh(data)
    bm.free()
    o = obj(n, data)
    o.location = p
    data.materials.append(m)
    for f in data.polygons:
        f.use_smooth = True
    return o


group("01  主席台 · 抹面、侧梯与看台")
magenta = mat("紫荆红 · 新涂外墙", "#b23681", 0.68, 0, 185, 0.34, 0.0035, 0.115, 4.1)
blue = mat("台阶 · 防滑地坪", "#375887", 0.64, 0, 210, 0.34, 0.0032, 0.175, 3.0)
cap = mat("台面 · 水性丙烯酸", "#45618e", 0.6, 0, 210, 0.24, 0.003, 0.085, 3.2)
joint = mat("伸缩缝 · 聚氨酯", "#303741", 0.84)
# Reuse the measured height and the 9 + 3 tier section from the campus model.
box("主席台 · 紫红墙", -2.52, 0, -half, half, -0.12, 1.191, magenta, 0.006)
box("主席台 · 蓝色台面", -2.52, 0.0006, -half - 0.0006, half + 0.0006, 1.19, 1.2, cap, 0.002)
for title, colr, key, tris in src["step"]:
    if ".stair." not in key and ".bank." not in key:
        continue
    pts = np.array(tris).reshape((-1, 3))
    x0, y0, z0 = pts.min(axis=0)
    x1, y1, z = pts.max(axis=0)
    sign = 1 if y0 > 0 else -1
    if ".stair." in key:
        a, b = sorted([sign * half, sign * (half + 1.45)])
        box(title, x0, x1, a, b, z0 - 0.02, z, blue, 0.0045)
    else:
        for j, (a, b) in enumerate(zip([half + 1.45, 14, 20, 26, 32, 38], [14, 20, 26, 32, 38, 44])):
            a, b = sorted([sign * a, sign * b])
            # Close the complete tier down to grade, including the exposed south end.
            box(title, x0, x1, a + 0.0015, b - 0.0015, min(-0.035, z0 - 0.025), z, blue, 0.0055)
            if j or sign > 0:
                box("同色密封", x0 - 0.02, x1 - 0.005, b - 0.002, b + 0.004, z0 - 0.02, z - 0.003, joint)
box("看台后沿踢脚", -2.68, -2.515, -44, 44, 0.90, 1.35, blue, 0.006)
group("02  校训 · 共用仓库轮廓与徽章")
gold = mat("香槟金 · 拉丝字面", "#d8b069", 0.405, 0.52, 980, 0.065, 0.0002, 0.045, 48)
edge = mat("深铜色 · 字壳", "#79401c", 0.38, 0.55, 450, 0.06, 0.00016, 0.04, 15)
seal = mat("校徽金色底盘", "#c6a45b", 0.41, 0.44, 650, 0.08, 0.0002, 0.05, 20)
enamel = mat("校徽深绿 · 烤漆", "#155432", 0.33, 0.16)


def emblem(title, verts, faces, mats, indices, bevel):
    points, ix = np.unique(np.round(np.array(verts).reshape(-1, 3), 7), axis=0, return_inverse=True)
    o = mesh(title, points.tolist(), ix.reshape(-1, 3).tolist(), None)
    for m in mats:
        o.data.materials.append(m)
    for f, j in zip(o.data.polygons, indices):
        f.material_index = j
    bm = bmesh.new()
    bm.from_mesh(o.data)
    bmesh.ops.dissolve_limit(
        bm, angle_limit=0.00012, verts=bm.verts[:], edges=bm.edges[:], delimit={"MATERIAL"}
    )
    bm.to_mesh(o.data)
    bm.free()
    return finish(o, bevel)


traced = json.loads((work / "trace.json").read_bytes())
for i in range(8):
    name, _, _, tri = src["mark"][i * 2]
    tri, side = traced["修德博学求实创新"[i]]
    arr = np.array(tri + side)
    emblem(name, arr, None, [gold, edge], [0] * len(tri) + [1] * len(side), 0.0013)
rod("校徽 · 铜背", (0, letters[4], h), (0.048, letters[4], h), 0.350, edge, 160, 0.002)
rod("校徽 · 包边金盘", (0.047, letters[4], h), (0.053, letters[4], h), 0.348, seal, 160, 0.0012)
tri = np.array(src["mark"][-1][3])
tri[:, :, 1] += letters[4]
tri[:, :, 2] += h - 0.60
tri[:, :, 0] += 0.00125
emblem("华南农业大学 · 校徽浮雕", tri, None, [enamel], [0] * len(tri), 0)
group("03  304 护栏 · 八跨及两翼")
metal = mat("不锈钢 · 亮面管", "#c6c6bd", 0.179, 0.91, 770, 0.032, 0.00018, 0.019, 36)
socket = mat("不锈钢 · 拉丝座", "#a0a19c", 0.35, 0.82, 720, 0.04, 0.0002, 0.052, 21)


def guard(a, b, n, skip=()):
    a, b = Vector(a), Vector(b)

    def at(t, z):
        return (*(a + (b - a) * t), 1.20 + z)

    for j in range(n + 1):
        if j in skip:
            continue
        t = j / n
        for z0, z1, r, m in [
            (0, 0.012, 0.068, socket),
            (0.012, 0.068, 0.054, metal),
            (0.065, 0.078, 0.043, socket),
            (0.068, rh, 0.025, metal),
        ]:
            rod("立柱" if z1 > 0.5 else "不锈钢底座", at(t, z0), at(t, z1), r, m, 32, 0.0013)
        for k in range(4):
            x, y, z = at(t, 0.012)
            dx, dy = 0.060 * cos(k * pi / 2 + 0.3), 0.060 * sin(k * pi / 2 + 0.3)
            rod("膨胀螺栓", (x + dx, y + dy, z), (x + dx, y + dy, z + 0.005), 0.005, socket, 6)
    for z, r in ((0.92, 0.016), (0.129, 0.018)):
        rod("横向扶手", at(0, z), at(1, z), r, metal, 36, 0.001)
    for j in range(n):
        for k in range(1, 12):
            t = (j + k / 12) / n
            rod("护栏细杆", at(t, 0.128), at(t, 0.919), 0.009, metal, 16)


# Smooth circular pipe, tangent at each joint, continuous inverted U.
reach = half - margin
turn = 0.152
rodtop = 1.20 + rh
sx = -depth - turn - 0.057
endx = -2.10


def sweep(label, pts, r, mat, n=36):
    pts = [Vector(v) for v in pts]
    t = []
    for i, a in enumerate(pts):
        if i == 0:
            t.append((pts[1] - a).normalized())
        elif i == len(pts) - 1:
            t.append((a - pts[i - 1]).normalized())
        else:
            t.append(((a - pts[i - 1]).normalized() + (pts[i + 1] - a).normalized()).normalized())
    side = Vector((0.0, 1.0, 0.0))
    vs = []
    fs = []
    for i, (p, vec) in enumerate(zip(pts, t)):
        if i:
            side = t[i - 1].rotation_difference(vec) @ side
        side = (side - vec * vec.dot(side)).normalized()
        second = vec.cross(side)
        for j in range(n):
            th = 2 * pi * j / n
            vs.append(tuple(p + r * (side * cos(th) + second * sin(th))))
            if i:
                k = (i - 1) * n
                fs.append((k + j, k + (j + 1) % n, k + n + (j + 1) % n, k + n + j))
    o = mesh(label, vs, fs, mat)
    for f in o.data.polygons:
        f.use_smooth = True
    o["bend_radius_m"] = turn
    return o


def halfRail(sg):
    y = sg * (reach + turn)
    # Straight front section into a swept bend, then return into the deck.
    plan = [
        (-depth - turn + turn * cos(t), sg * (reach + turn * sin(t)), rodtop)
        for t in np.linspace(0, pi / 2, 49)
    ]
    rr = 0.088
    plan.extend(
        [(endx + rr - rr * sin(t), y, rodtop - rr + rr * cos(t)) for t in np.linspace(0, pi / 2, 33)]
    )
    plan.append((endx, y, 1.258))
    return plan


sweep("一体弯管 · 双侧圆弧及下翻收头", list(reversed(halfRail(-1))) + halfRail(1), 0.029, metal)
guard((-depth, -reach), (-depth, reach), 8)
for sign in [-1, 1]:
    e = sign * (reach + turn)
    guard((sx, e), (endx, e), 1, (1,))
    for z0, z1, r, m in [
        (0, 0.012, 0.068, socket),
        (0.012, 0.068, 0.054, metal),
        (0.065, 0.078, 0.043, socket),
    ]:
        rod("收头底座", (endx, e, 1.2 + z0), (endx, e, 1.2 + z1), r, m, 32, 0.001)
guard((-2.34, -reach), (-2.34, reach), 8)
rod("后排栏杆", (-2.34, -reach, rodtop), (-2.34, reach, rodtop), 0.029, metal, 36, 0.001)
group("04  运动场围网 · 菱形镀塑钢丝")
green = mat("墨绿粉末涂层", "#2a4439", 0.46, 0.34)
wire = mat("包塑围网", "#293c32", 0.54, 0.33)
lo, hi = 1.35, 2.89
for j in range(-15, 16):
    rod("围网立柱", (-2.60, j * 2.87, lo), (-2.60, j * 2.87, hi + 0.02), 0.034, green, 16)
for z in (lo, hi):
    rod("防护网横梁", (-2.60, -43.05, z), (-2.60, 43.05, z), 0.028, green, 16)
for sign in (-1, 1):
    cu = bpy.data.curves.new("网丝", "CURVE")
    cu.dimensions = "3D"
    cu.bevel_depth = 0.00168
    cu.bevel_resolution = 0
    cu.resolution_u = 1
    v = obj("交织球场围网", cu)
    v.data.materials.append(wire)
    for j in range(-560, 561):
        y = j * 0.077
        start = max(0.0, (-43.05 - y * sign) / 0.84)
        end = min(hi - lo, (43.05 - y * sign) / 0.84)
        if start + 0.001 >= end:
            continue
        l = cu.splines.new("POLY")
        l.points.add(1)
        l.points[0].co = (-2.60 + 0.001 * sign, y + start * sign * 0.84, lo + start, 1)
        l.points[1].co = (-2.60 + 0.001 * sign, y + sign * end * 0.84, lo + end, 1)
group("05  校道 · 灯杆与路牌")
paint = mat("烤漆灯杆", "#c5ccca", 0.52, 0.21)
grey = mat("铝板背面", "#9ba4a3", 0.43, 0.51)
for y in (-10.6, -29.2, 13):
    x = -4.15
    rod("庭院灯杆", (x, y, 1.11), (x, y, 10), 0.071, paint)
    rod("抱箍", (x, y, 3.14), (x, y, 3.19), 0.087, grey)
    rod("监控挑臂", (x, y, 4.14), (x, y - 0.76, 4.3), 0.033, paint)
    box("室外摄像头", x - 0.056, x + 0.056, y - 0.90, y - 0.58, 4.25, 4.36, paint, 0.019)
    box("路灯电箱", x - 0.13, x + 0.13, y - 0.19, y - 0.074, 2.53, 3.37, paint, 0.012)
x, y = -3.53, -7.71
rod("交通标识杆", (x, y, 1.10), (x, y, 3.94), 0.039, grey)
rod("交通标识背板", (x - 0.05, y - 0.075, 3.48), (x - 0.035, y - 0.06, 3.48), 0.276, grey, 72, 0.003)
for z in (3.29, 3.67):
    rod("卡环", (x, y, z), (x, y, z + 0.033), 0.056, grey)
print("ROSTRUM", flush=True)


# A world-space finish. Water follows gravity on vertical faces, while scuffs
# follow the top edge of each tread. The mesh has no fractured faces.
def patina(material, kind):
    tree = material.node_tree
    n = tree.nodes
    link = tree.links.new
    p = n.get("Principled BSDF")

    def node(k, name):
        a = n.new("ShaderNode" + k)
        a.label = name
        i = len(n)
        a.location = (-2500 + (i % 10) * 215, -800 - (i // 10) * 430)
        return a

    def feed(socket, x):
        if isinstance(x, (tuple, list, float, int)):
            socket.default_value = x
        elif isinstance(x, str):
            socket.default_value = lin(x)
        else:
            link(x, socket)

    def fn(op, a, b=0):
        f = node("Math", op)
        f.operation = op
        feed(f.inputs[0], a)
        feed(f.inputs[1], b)
        return f.outputs[0]

    def add(a, b):
        return fn("ADD", a, b)

    def sub(a, b):
        return fn("SUBTRACT", a, b)

    def mul(a, b):
        return fn("MULTIPLY", a, b)

    def step(a, b, f):
        r = node("MapRange", "渐变")
        r.interpolation_type = "SMOOTHSTEP"
        feed(r.inputs[0], f)
        feed(r.inputs[1], a)
        feed(r.inputs[2], b)
        return r.outputs[0]

    def combine(a, b, t):
        r = node("MixRGB", "叠色")
        feed(r.inputs[0], t)
        feed(r.inputs[1], a)
        feed(r.inputs[2], b)
        return r.outputs["Color"]

    co = node("NewGeometry", "世界坐标")
    xyz = co.outputs["Position"]
    parts = node("SeparateXYZ", "雨流方向")
    link(xyz, parts.inputs[0])
    x, y, z = parts.outputs[:3]

    def noise(k, kz=None, distort=0.12, detail=4):
        if kz:
            v = node("VectorMath", "纵向")
            v.operation = "MULTIPLY"
            link(xyz, v.inputs[0])
            v.inputs[1].default_value = (1.0, 1.0, kz / k)
            coord = v.outputs[0]
        else:
            coord = xyz
        t = node("TexNoise", "自然颗粒")
        link(coord, t.inputs[0])
        t.inputs["Scale"].default_value = k
        t.inputs["Detail"].default_value = detail
        t.inputs["Roughness"].default_value = 0.64
        t.inputs["Distortion"].default_value = distort
        return t.outputs["Fac"]

    c = p.inputs["Base Color"].links[0].from_socket
    patch = noise(2.7)
    dot = noise(125, detail=3)
    dust = noise(38)
    if kind == "wall":
        # Lime marks run down from the platform cap, with a few broader sun-faded areas.
        runoff = noise(13, 1.52, 0.08)
        streak = noise(53, 3.9, 0.21)
        wide = noise(3.8, 0.98)
        top = step(0.71, 1.22, add(z, mul(0.37, sub(runoff, 0.50))))
        leach = step(0.505, 0.704, add(mul(0.46, runoff), add(mul(0.30, streak), mul(0.24, dust))))
        chalk = mul(top, leach)
        shade = mul(0.27, step(0.385, 0.72, wide))
        c = combine(c, "#963366", shade)
        c = combine(c, "#e6a4b4", mul(0.65, chalk))
        c = combine(c, "#df80a6", mul(step(0.50, 0.68, streak), mul(0.12, step(0.05, 1.1, z))))
        drip = mul(step(0.566, 0.704, runoff), step(0.45, 0.7, dust))
        c = combine(c, "#f1cbd0", mul(0.50, mul(drip, top)))
        c = combine(
            c,
            "#602548",
            mul(0.26, mul(step(0.54, 0.72, wide), mul(step(0.52, 0.656, streak), step(0.96, 1.19, z)))),
        )
        foot = step(0.205, -0.012, add(z, mul(0.16, sub(dust, 0.5))))
        c = combine(c, "#6e4251", mul(0.68, foot))
        bottom = step(0.048, 0.003, add(z, add(mul(0.11, sub(patch, 0.5)), mul(0.08, sub(dot, 0.5)))))
        c = combine(c, "#b69591", mul(0.68, mul(bottom, step(0.26, 0.58, dust))))
        c = combine(c, "#593a43", mul(0.72, step(0.018, 0.0, z)))
        c = combine(c, "#da839f", mul(0.19, step(0.54, 0.71, dot)))
        peel = mul(0.18, mul(step(0.578, 0.66, dust), step(0.51, 0.67, patch)))
        c = combine(c, "#f8d6c1", peel)
    elif kind == "step":
        v = node("TexCoord", "单块踏步")
        g = node("SeparateXYZ", "边界")
        link(v.outputs["Generated"], g.inputs[0])
        xx, yy, zz = g.outputs[:3]
        edge = mul(step(0.927, 1.0, xx), step(0.924, 1.0, zz))
        surface = step(0.995, 1.0, zz)
        speck = step(0.49, 0.697, add(mul(0.61, dot), mul(0.39, dust)))
        dry = mul(0.50, mul(step(0.35, 0.64, patch), speck))
        c = combine(c, "#8e9ba6", mul(0.16, step(0.48, 0.685, noise(5.8, 2))))
        c = combine(c, "#b2aba0", mul(surface, add(0.10, dry)))
        c = combine(c, "#d1c8b6", mul(edge, add(0.037, mul(0.39, step(0.437, 0.674, dust)))))
        c = combine(
            c,
            "#c2c8cb",
            mul(0.67, mul(step(0.60, 0.74, dot), mul(step(0.525, 0.69, dust), step(0.68, 1.0, zz)))),
        )
        c = combine(c, "#13253b", mul(0.53, step(0.19, 0.0, zz)))
        c = combine(c, "#293948", mul(0.51, step(0.063, 0.0, z)))
    elif kind == "alloy":
        stain = mul(step(0.506, 0.733, dust), step(0.33, 0.62, patch))
        c = combine(c, "#6e6358", mul(0.30, stain))
        c = combine(c, "#caab82", mul(0.19, mul(stain, step(0.48, 0.62, dot))))
        low = step(1.355, 1.18, z)
        c = combine(c, "#61513e", mul(0.65, mul(low, step(0.35, 0.68, noise(66)))))
        sh = p.inputs["Roughness"].links[0].from_socket
        feed(p.inputs["Roughness"], add(sh, mul(0.21, stain)))
    else:
        c = combine(c, "#906431", mul(0.24, step(0.54, 0.72, dust)))
        c = combine(c, "#ead2a5", mul(0.13, step(0.44, 0.72, dot)))
    link(c, p.inputs["Base Color"])


for m, t in [
    (magenta, "wall"),
    (blue, "step"),
    (cap, "step"),
    (socket, "alloy"),
    (metal, "alloy"),
    (gold, "bronze"),
]:
    patina(m, t)
# Small dry leaves collect against the wall and by the foot of the steps.
group("07  自然散落 · 叶片与果荚")
leafm = [
    mat("叶脉 · " + str(i), c, 0.8, 0, 380, 0.1, 0.00035, 0.17, 57)
    for i, c in enumerate(("#5b4929", "#7b6332", "#986734", "#b0904a", "#6c6339", "#847345"))
]
rng = random.Random(8712)
for j in range(92):
    y = rng.uniform(-17, 12)
    x = rng.uniform(0.024, 0.163) if j < 68 else rng.uniform(0.28, 3.54)
    size = rng.uniform(0.02, 0.059) if j < 68 else rng.uniform(0.033, 0.085)
    r = rng.random() * pi * 2
    vs = []
    fs = []
    for i in range(7):
        a = i / 6
        u = size * (a - 0.5)
        for k in (-1, 0, 1):
            w = sin(pi * (0.012 + 0.97 * a)) * k * size * 0.19
            vs.append(
                (
                    x + cos(r) * u - sin(r) * w,
                    y + sin(r) * u + cos(r) * w,
                    0.0013
                    + size
                    * (0.1 * abs(k) * sin(pi * a) + 0.045 * (a - 0.6) ** 2 + 0.05 * sin(2 * a * pi) ** 2),
                )
            )
        if i:
            for h1 in range(2):
                l = 3 * (i - 1) + h1
                fs.append((l, l + 3, l + 4, l + 1))
    mesh("细叶", vs, fs, rng.choice(leafm))


import stadium_track, pitch

stadium_track.build()
pitch.build()
import courts

courts.build()

# Campus auxiliary surfaces. All units are metres.
group("09  东侧 · 助跑道、起跳板和沙坑")
tarmac = mat("贝壳灰 · 步道面层", "#a79e8c", 0.83, 0, 256, 0.64, 0.0016, 0.26, 3.8)
pearl = mat("钛白标线", "#e3e2d8", 0.66, 0, 310, 0.36, 0.002, 0.14, 31)
rubber = mat("红胶 · 跳远区", "#b64538", 0.82, 0, 310, 0.72, 0.002, 0.35, 35)
tar = mat("防滑橡胶压边", "#414748", 0.69, 0, 320, 0.3, 0.001, 0.38, 9)
basalt = mat("屏幕外壳", "#212628", 0.44, 0.41, 200, 0.11, 0.0005)
dark = mat("熄屏 · 点阵", "#131619", 0.53, 0.14, 210, 0.33, 0.0007, 0.22, 17)
lit = mat("灯板透镜", "#dae2e3", 0.25, 0.42)
fence = mat("墨绿涂层", "#244035", 0.61, 0.32, 226, 0.14, 0.001)
sandLo, sandHi = -36.6, -26.8
for a, b in [(sandHi, 51.5), (-53, sandLo)]:
    box("红胶助跑", 95.96, 101.35, a, b, -0.056, 0.0, rubber, 0.001)
box("沙坑外红胶", 95.96, 96.63, sandLo, sandHi, -0.065, 0, rubber)
box("沙坑内红胶", 101.0, 101.35, sandLo, sandHi, -0.065, 0, rubber)
for a, b in [(96.63, 96.80), (100.83, 101.0)]:
    box("沙坑边条", a, b, sandLo, sandHi, -0.063, 0.01, tar, 0.006)
import sand

# 03:01 and 03:02 show three longitudinal stripes, not three runways.
# Red rubber continues over the middle of the return up to the sand.
lines = sand.LINES
half_stripe = sand.PAINT
box("沙坑端条", 96.80, 100.83, sandLo, sandLo + 0.14, -0.063, 0.01, tar, 0.006)
for a, b, shoulder_mat in (
    (96.80, lines[0] - half_stripe, tar),
    (lines[0] - half_stripe, lines[2] + half_stripe, rubber),
    (lines[2] + half_stripe, 100.83, tar),
):
    box("沙坑北肩", a, b, sandHi - 0.14, sandHi, -0.063, 0.01, shoulder_mat, 0.001)
sand.build(col)
rr = random.Random(372)
for x in lines:
    box("助跑带白线", x - half_stripe, x + half_stripe, sandHi, 51.1, 0.0004, 0.001, pearl)
    box("端条白线", x - half_stripe, x + half_stripe, sandHi - 0.14, sandHi, 0.01, 0.0106, pearl)
# Two separate near boards with a joint on the middle stripe, and one
# farther away between the middle and the court-side stripe only.
for distance, lane in ((2.0, 0), (2.0, 1), (8.0, 1)):
    a, b = lines[lane] + half_stripe, lines[lane + 1] - half_stripe
    y = sandHi + distance
    box("起跳板", a, b, y - 0.10, y + 0.10, 0.0011, 0.005, pearl, 0.001)
    box("板后压条", a, b, y + 0.10, y + 0.135, 0.0011, 0.005, tar, 0.001)
soil = mat("林带 · 裸土", "#867965", 0.98, 0, 54, 0.72, 0.009, 0.45, 3.6)
box("树池土带", 102.87, 105.96, -58.92, 78.72, -0.06, -0.006, soil)
paver = mat("步道 · 米灰砖", "#c3b7a3", 0.83, 0, 89, 0.38, 0.0015, 0.17, 4.9)
for j in range(-132, 184):
    y0 = j * 0.435
    for k in range(4):
        x0 = 101.35 + k * 0.38
        box(
            "东沿步道",
            x0,
            x0 + 0.377,
            y0,
            y0 + 0.432,
            -0.061,
            0.004,
            paver if (j + 3 * k) % 13 else tarmac,
            0.001,
        )

# 03:02–03:03: use the nearby mast, board bottom and paired posts.
# Dimensions are estimated from the projected silhouette in the video.
screen_y, screen_half = 11.85, 3.17
sy0, sy1 = screen_y - screen_half, screen_y + screen_half
for y in (screen_y - 1.87, screen_y + 1.87):
    box("屏幕墩座", 103.17, 104.01, y - 0.39, y + 0.39, -0.09, 0.068, grey, 0.016)
    rod("显示屏支柱", (103.59, y, 0.05), (103.59, y, 2.23), 0.19, basalt)
box("东侧计分屏", 103.25, 103.93, sy0, sy1, 2.08, 5.52, basalt, 0.034)
box("室外点阵屏", 103.22, 103.25, sy0 + 0.095, sy1 - 0.095, 2.18, 5.42, dark)
for seam in np.linspace(sy0 + 0.18, sy1 - 0.18, 14):
    box("屏体检修缝", 103.93, 103.942, seam - 0.007, seam + 0.007, 2.19, 5.41, joint)
for y in (screen_y - 2.58, screen_y, screen_y + 2.58):
    rod("屏灯杆", (103.59, y, 5.49), (102.92, y, 5.95), 0.022, basalt, 12)
    box("屏灯", 102.82, 103.01, y - 0.18, y + 0.18, 5.9, 6.03, basalt, 0.018)
for z in (2.46, 4.78):
    box("计分屏侧板", 103.36, 103.81, sy0 - 0.020, sy0 - 0.001, z - 0.105, z + 0.105, joint, 0.005)
    for dx in (103.40, 103.77):
        rod("侧板螺栓", (dx, sy0 - 0.021, z), (dx, sy0 - 0.035, z), 0.012, grey, 8)
treeLib = [
    grove.sapling(i, grove.leaf_material(), mat("树皮", "#554236", 0.8, 0, 110, 0.52, 0.004), False)
    for i in (1, 2, 3, 4)
]
for i, y in enumerate(range(-59, 81, 5)):
    if y in (11, 16, 41):
        continue
    y = {-24: -21.62, -29: -28.84}.get(y, y)
    a = rr.uniform(-pi, pi)
    h = rr.uniform(0.38, 0.52)
    w = rr.uniform(0.39, 0.54)
    for data in treeLib[i % 4]:
        v = obj("球场行道树", data)
        v.location = (104.72, y, -0.053)
        v.rotation_euler.z = a
        v.scale = (w, w, h)
navy = mat("深蓝灯脚", "#25365c", 0.48, 0.29)
for y in (-48, -37, -16, 4.5, 29, 45, 61, 75):
    x = 103.26
    rod("灯杆", (x, y, -0.06), (x, y, 6), 0.074, paint, 20)
    rod("防撞涂层", (x, y, -0.06), (x, y, 1.4), 0.082, navy)
    for sg in (-1, 1):
        a = (x + sg * 1.11, y, 6.21)
        rod("灯臂", (x, y, 5.79), a, 0.033, grey, 12)
        rod("斜撑", (x, y, 5.40), (x + sg * 0.82, y, 6.07), 0.02, metal, 12)
        box("庭院灯", a[0] - 0.24, a[0] + 0.24, y - 0.13, y + 0.13, 6.15, 6.26, paint, 0.041)
group("10  场地 · 高杆投光灯")


def mast(x, y, h):
    box("灯塔柱墩", x - 0.54, x + 0.54, y - 0.55, y + 0.55, -0.08, 0.23, grey, 0.021)
    rod("灯塔法兰", (x, y, 0.23), (x, y, 0.31), 0.35, metal, 16, 0.009)
    rod("灯塔脚", (x, y, 0.28), (x, y, 3), 0.215, paint, 24)
    rod("高杆灯", (x, y, 2.94), (x, y, h), 0.145, paint, 24)
    for j in range(10):
        a = j * 2 * pi / 10
        dx = 0.292 * cos(a)
        dy = 0.292 * sin(a)
        rod("锚固", (x + dx, y + dy, 0.31), (x + dx, y + dy, 0.38), 0.024, grey, 6)
    sg = 1 if x < 49 else -1
    for k in (0, 1):
        z = h - 0.65 * k
        rod("灯架", (x, y - 1.43, z), (x, y + 1.43, z), 0.048, metal, 12)
        for j in range(4):
            yc = y + 0.72 * (j - 1.5)
            ob = box("投光灯背板", -0.16, 0.16, -0.31, 0.31, -0.244, 0.244, grey, 0.019)
            ob.location = (x + sg * 0.195, yc, z)
            ob.rotation_euler.y = sg * 0.58
            face = box("聚光透镜", -0.017, 0.017, -0.27, 0.27, -0.212, 0.212, lit, 0.01)
            face.location = (x + sg * 0.332, yc, z - 0.09)
            face.rotation_euler.y = sg * 0.58
            for t in (-0.13, 0, 0.13):
                a = x + sg * (0.35 + t * sin(0.58))
                c = z - 0.106 + t * cos(0.58)
                rod("反光片隔条", (a, yc - 0.27, c), (a, yc + 0.27, c), 0.007, paint, 6)


for x in (0.74, 103.35):
    for y in (-39.9, 40.55):
        mast(x, y, 20.5)
for x in (17.3, 80.86):
    for y in (-83, 83):
        mast(x, y, 20.5)
# West entrance with sliding gate, canopy and a clear opening.
group("11  西北场门 · 门斗与导轨")
stone = mat("洗砂门柱", "#bfae95", 0.7, 0, 85, 0.34, 0.006, 0.21, 13)
box("入口连接", -2.68, 2.2, 52.17143, 59.98, -0.12, -0.002, tarmac)
box("入口平台", -2.68, 0.0, 44, 52.1714, -0.13, -0.009, tarmac)
for y in (50, 59.85):
    box("门柱", -2.78, -2.04, y - 0.37, y + 0.37, -0.18, 3.33, stone, 0.036)
    box("柱帽", -2.86, -1.96, y - 0.45, y + 0.45, 3.32, 3.47, stone, 0.021)
    for k in (0.6, 1.3, 2, 2.7):
        box("灰缝", -2.785, -2.035, y - 0.374, y + 0.374, k, k + 0.015, grey)
for y in (50.45, 54.02, 57.61):
    rod("门扇骨架", (-2.36, y, 0.034), (-2.36, y, 3.04), 0.047, fence, 12)
for z in (0.1, 1.33, 2.84, 3.04):
    rod("滑轨门横梁", (-2.36, 50.45, z), (-2.36, 57.61, z), 0.039, fence, 12)
for y in np.linspace(50.48, 57.59, 51):
    box("条形门栅", -2.383, -2.337, y - 0.017, y + 0.017, 0.096, 3.043, fence, 0.004)
rod("门轨", (-2.36, 50.4, 0.007), (-2.36, 59.42, 0.007), 0.015, grey, 12)
for xx in (-3.81, -1.27):
    for yy in (47.47, 49.45):
        rod("门斗立柱", (xx, yy, -0.08), (xx, yy, 3.08), 0.048, fence)
box("门斗顶面", -4.01, -1.18, 47.36, 49.58, 3.08, 3.154, paint, 0.026)
for y in (47.86, 48.82):
    box("通道机箱", -2.33, -1.16, y - 0.145, y + 0.145, -0.05, 0.94, grey, 0.038)
    box("读卡窗", -1.53, -1.18, y - 0.10, y + 0.10, 0.94, 0.966, basalt, 0.008)
# Continue the stand fence to the entrance and along the two bends.
for a, b in [(-90.5, -43.05), (43.05, 47.36), (49.58, 49.66), (60.22, 90.5)]:
    if b - a < 0.1:
        continue
    for y in np.linspace(a, b, 1 + math.ceil((b - a) / 2.86)):
        rod("场门边柱", (-2.62, y, 1.03), (-2.62, y, 2.92), 0.034, green, 16)
    for z in (1.35, 2.89):
        rod("场界横梁", (-2.62, a, z), (-2.62, b, z), 0.028, green, 16)
    for sign in (-1, 1):
        cu = bpy.data.curves.new("门侧网", "CURVE")
        cu.dimensions = "3D"
        cu.bevel_depth = 0.00168
        cu.bevel_resolution = 0
        cu.resolution_u = 1
        v = obj("外沿交织球场围网", cu)
        v.data.materials.append(wire)
        for y in np.arange(a - 1.29, b, 0.077):
            y0, y1 = max(y, a), min(b, y + 1.2936)
            if y1 - y0 < 0.01:
                continue
            l = cu.splines.new("POLY")
            l.points.add(1)
            for k, yy in enumerate([y0, y1]):
                l.points[k].co = (
                    -2.62 + 0.001 * sign,
                    yy,
                    (1.35 if sign > 0 else 2.89) + sign * (yy - y) / 0.84,
                    1,
                )
# Short auxiliary store at the south bend, approximate position from the walking view.
group("12  南弯外侧 · 场务用房")
roof = mat("赭红压型板", "#934034", 0.7, 0.32, 47, 0.33, 0.005)
wall = mat("白涂料", "#d8d5c6", 0.76, 0, 127, 0.35, 0.002, 0.13)
box("场务用房", 105, 112, -83, -65, -0.1, 3.25, wall, 0.025)
box("檐口", 104.38, 112.38, -83.38, -64.62, 3.21, 3.39, roof, 0.01)
for y in np.arange(-83.2, -64.7, 0.235):
    box("屋面肋", 104.4, 112.36, y, y + 0.024, 3.39, 3.427, roof)
for y in (-81, -75, -69):
    box("器材门", 104.981, 105, y - 0.55, y + 0.55, 0.0, 2.39, joint)
    box("门扇", 104.966, 104.98, y - 0.52, y + 0.52, 0.01, 2.36, green)
    box("百叶窗", 104.97, 105, y + 1.13, y + 2.85, 1.44, 2.64, dark)
    for z in np.arange(1.48, 2.64, 0.11):
        box("窗条", 104.933, 104.965, y + 1.13, y + 2.85, z, z + 0.018, grey)
box("场务通道", 98.8, 105, -83, -65, -0.063, -0.007, tarmac)


grove.build()


def _west_entrance():
    gate = next(c for c in bpy.data.collections if c.name.startswith("11  西北场门"))
    leaf = [o for o in gate.objects if o.name.startswith(("门扇骨架", "条形门栅", "滑轨门横梁"))]
    # The pedestrian opening is adjacent to the turnstiles, at the south end.
    # Fixed track and the lintel stay between the gateposts. Leave 23 mm
    # clearance to the north post at the end of the sliding leaf.
    assert len(leaf) == 58
    for ob in leaf:
        ob.location.y += 1.80
    group("11  西北场门 · 固定门楣")
    coating = bpy.data.materials["墨绿涂层"]
    box("门楣 · 固定横梁", -2.43, -2.29, 50.384, 59.466, 3.145, 3.285, coating, 0.005)
    for end in (50.37, 59.466):
        box("门楣 · 端板", -2.47, -2.25, end, end + 0.014, 3.113, 3.315, coating, 0.002)


def _north_steps():
    stand = next(c for c in bpy.data.collections if c.name.startswith("01  主席台"))
    blue_finish = bpy.data.materials["台阶 · 防滑地坪"]
    # Cut away the actual end of all three seat tiers, including their original
    # end seals. Do not stack new stairs on top of existing solid geometry.
    count = 0
    for ob in list(stand.objects):
        if ob.type != "MESH" or ob.name.startswith("看台后沿踢脚"):
            continue
        if ob.active_material != blue_finish and not ob.name.startswith("同色密封"):
            continue
        top = max(v.co.y for v in ob.data.vertices)
        if not 43.99 < top < 44.01:
            continue
        if ob.name.startswith("同色密封"):
            ob.location.y -= 1.45
            continue
        for v in ob.data.vertices:
            if v.co.y > 43.99:
                v.co.y = 42.5485
        ob.data.update()
        count += 1
    assert count == 3
    group("01  西看台 · 北端入场梯")
    grout = mat("北梯侧面 · 旧灰缝", "#514b43", 0.86, 0, 117, 0.22, 0.001)
    tones = [
        mat("北梯侧面 · 釉面砖", c, 0.49, 0, 200, 0.10, 0.0007)
        for c in ("#958f83", "#ada89b", "#a09b8f", "#a9a698")
    ]
    # A single closed stair profile. The stand's rear skirting begins at
    # x=-2.515. The north platform begins at y=44.
    xs = [-min(0.28 * i, 2.515) for i in range(10)]
    profile = [(0, -0.035)]
    for i in range(9):
        z = 1.2 * (i + 1) / 9
        profile.extend([(xs[i], z), (xs[i + 1], z)])
    profile.append((xs[-1], -0.035))
    n = len(profile)
    vertices = [(x, y, z) for y in (42.555, 43.991) for x, z in profile]
    faces = [tuple(range(n)), tuple(reversed(range(n, 2 * n)))]
    for i in range(n):
        j = (i + 1) % n
        faces.append((i, i + n, j + n, j))
    steps = mesh("北梯 · 九级蓝色防滑梯", vertices, faces, blue_finish, 0.003)
    steps.data.materials.append(grout)
    steps.data.polygons[1].material_index = 1
    # The return wall in b9 has small square tiles with exposed mortar joints.
    # Batch the whole facing into a single mesh and leave the top edge clear.
    vertices, faces, ids = [], [], []
    rng = random.Random(710)
    for i in range(9):
        for j in range(6):
            dx = (xs[i] - xs[i + 1]) / 6
            a, b = xs[i + 1] + dx * j + 0.0014, xs[i + 1] + dx * (j + 1) - 0.0014
            for k in range(3 * (i + 1)):
                lo, hi = 1.2 * k / 27 + 0.0014, 1.2 * (k + 1) / 27 - 0.0035
                t = len(vertices)
                vertices.extend((x, y, z) for z in (lo, hi) for y in (43.991, 43.996) for x in (a, b))
                for quad in (
                    (0, 2, 3, 1),
                    (4, 5, 7, 6),
                    (0, 1, 5, 4),
                    (1, 3, 7, 5),
                    (2, 6, 7, 3),
                    (0, 4, 6, 2),
                ):
                    faces.append(tuple(t + p for p in quad))
                ids.extend([rng.randrange(len(tones))] * 6)
    tiles = mesh("北梯侧面 · 灰米色小方砖", vertices, faces, tones[0])
    for tone in tones[1:]:
        tiles.data.materials.append(tone)
    for poly, idx in zip(tiles.data.polygons, ids):
        poly.material_index = idx


_west_entrance()
_north_steps()
import track_finish, east_trees

track_finish.build()
east_trees.build()


group("06  摄影机与自然光")
world = bpy.data.worlds.new("漫射天光")
s.world = world
world.use_nodes = True
nt = world.node_tree
nd = nt.nodes
link = nt.links.new
bg = nd.get("Background")
bg.inputs["Strength"].default_value = 0.81
tc = nd.new("ShaderNodeTexCoord")
tc.location = (-900, 0)
se = nd.new("ShaderNodeSeparateXYZ")
se.location = (-660, 0)
link(tc.outputs["Normal"], se.inputs[0])
mix = nd.new("ShaderNodeMapRange")
mix.location = (-440, 0)
mix.inputs[1].default_value = -1
mix.inputs[2].default_value = 1
link(se.outputs["Z"], mix.inputs[0])
ramp = nd.new("ShaderNodeValToRGB")
ramp.location = (-210, 0)
bg.location = (130, 0)
nd.get("World Output").location = (430, 0)
cr = ramp.color_ramp
cr.elements.remove(cr.elements[1])
for j, (pos, c) in enumerate(
    [
        (0, (0.91, 1.02, 1.22)),
        (0.40, (1.52, 1.62, 1.79)),
        (0.498, (2.02, 2.16, 2.25)),
        (0.526, (0.27, 0.29, 0.27)),
        (1, (0.20, 0.18, 0.15)),
    ]
):
    e = cr.elements.new(pos) if j else cr.elements[0]
    e.position = pos
    e.color = (*c, 1.0)
link(mix.outputs[0], ramp.inputs[0])
# A pale blue horizon visible behind the screen, retaining diffuse overcast
# illumination on close surfaces. The camera branch does not affect bounce light.
horizon = nd.new("ShaderNodeValToRGB")
horizon.location = (-200, 285)
sky = horizon.color_ramp
sky.elements[0].position = 0.27
sky.elements[0].color = (0.34, 0.69, 1.20, 1)
sky.elements[1].position = 0.508
sky.elements[1].color = (2.05, 2.23, 2.35, 1)
sky.elements.new(0.416).color = (0.80, 1.28, 1.86, 1)
link(mix.outputs[0], horizon.inputs[0])
ray = nd.new("ShaderNodeLightPath")
ray.location = (-200, -330)
lighting = nd.new("ShaderNodeMixRGB")
lighting.location = (162, 316)
link(ray.outputs["Is Camera Ray"], lighting.inputs[0])
link(ramp.outputs[0], lighting.inputs[1])
link(horizon.outputs[0], lighting.inputs[2])
link(lighting.outputs[0], bg.inputs["Color"])


def sun(loc, energy, angle):
    d = bpy.data.lights.new("薄云日光", "SUN")
    d.energy = energy
    d.angle = radians(angle)
    d.color = (1, 0.934, 0.81)
    o = obj("薄云日光", d)
    o.location = loc
    o.rotation_euler = (-Vector(loc)).to_track_quat("-Z", "Y").to_euler()


sun((8.1, -4.2, 9.2), 2.23, 7.2)
# Air scatters most noticeably down the length of the track.
air = bpy.data.materials.new("空气透视")
air.use_nodes = True
nt = air.node_tree
nt.nodes.remove(nt.nodes.get("Principled BSDF"))
d = nt.nodes.new("ShaderNodeVolumeScatter")
d.inputs["Density"].default_value = 0.00076
d.inputs["Color"].default_value = (0.8, 0.9, 1, 1)
d.inputs["Anisotropy"].default_value = 0.18
nt.links.new(d.outputs[0], nt.nodes.get("Material Output").inputs["Volume"])
box("空气透视", -125, 196, -137, 137, -0.35, 47, air)
s.cycles.volume_bounces = 1
for name, desc in poses["shots"].items():
    cam = bpy.data.cameras.new("实拍匹配 " + name + " s")
    cam.sensor_fit = "HORIZONTAL"
    cam.sensor_width = 36
    cam.lens = desc["lens"]
    cam.clip_start = 0.035
    cam.clip_end = 300
    cam.dof.use_dof = True
    cam.dof.focus_distance = {"60": 10.8, "65": 6.12, "68": 6.2}[name]
    cam.dof.aperture_fstop = 10
    ob = obj("西直道 " + name + " s", cam)
    ob.matrix_world = Matrix.Translation(Vector(desc["eye"])) @ Matrix(desc["mat"]).to_4x4()
    marker = s.timeline_markers.new("录像 " + name + " 秒", frame=int(name))
    marker.camera = ob
# (view, target, horizontal focal length in mm)
extra = {
    "01": [(226, -49, 150), (74, 0, 0.6), 27],
    "02": [(50, -147, 98), (51, -11, 0.5), 27],
    "03": [(17, 7, 2.3), (61, -9, 1.25), 27],
    "04": [(24, -76.82, 1.60), (67, -52.4, -1.89), 32],
    "05": [(95.162, -32.771, 1.403), (105.785, 5.793, -1.655), 33.592],
    "06": [(97.45, -32.4, 2.55), (114, -10.4, 1.2), 23],
    "07": [(-14.5, 60.2, 3.0), (-2.38, 53.55, 1.25), 24],
    "08": [(1.08, 7.6, 2.87), (-0.33, 6.47, 2.22), 44],
    "09": [(10.97, 0, 1.9), (0, 0, 1.28), 24],
    "10": [(111, -96, 56), (110.5, -1, 1.7), 35],
    "11": [(9.1, -18.1, 1.60), (0, -35.3, 1.82), 30],
    "12": [(28, -28, 2.5), (47, -53, 1.05), 32],
    "13": [(47.4, -0.15, 178), (47.4, 0, 0), 32],
    "14": [(5.70, 25, 1.53), (6.65, -5, -0.55), 31],
    "15": [(76, 79, 12), (54, 13, 1.7), 27],
    "16": [(66, -72, 2.45), (46, -52.5, 1.33), 32],
    "17": [(110.4, -28.6, 2.12), (119.7, -11.1, 1.28), 26],
    "18": [(95.15, -33.725, 1.34), (99.33, -28.11, -0.38), 31.65],
    "19": [(2.37, 8.74, 2.64), (-0.39, 6.58, 2.14), 63],
    "20": [(3.08, 2.7, 1.25), (-0.1, 3.34, 0.82), 31],
    "21": [(105, -111, 3.20), (107, -72, 1.6), 34],
    "22": [(77, -62, 1.56), (22, -37, 1.93), 36],
    "23": [(4.22, -9, 1.36), (14, -55, 1.4), 34],
    "28": [(96.988, -26.29, 0.373), (97.924, -27.131, -0.009), 39],
    "27": [(97.39, -26.20, 0.472), (97.81, -27.68, -0.012), 52],
    "26": [(96.1, -22.85, 1.55), (106.2, -26.62, 1.19), 29],
    "25": [(98.67, -39.4, 1.55), (98.36, -28.4, 0.15), 32],
    "24": [(60, -156, 145), (61, -3, 0), 26],
}
for key, (eye, focus, length) in extra.items():
    cam = bpy.data.cameras.new("全场 " + key)
    cam.sensor_fit = "HORIZONTAL"
    cam.sensor_width = 36
    cam.lens = length
    cam.clip_start = 0.018
    cam.clip_end = 1300
    ob = obj("视角 " + key, cam)
    ob.location = eye
    ob.rotation_euler = (Vector(focus) - Vector(eye)).to_track_quat("-Z", "Y").to_euler()
    # The hand-held camera has a small roll visible in the vertical masts.
    if key in ("05", "18"):
        ob.rotation_euler.rotate_axis("Z", -0.05271 if key == "05" else -0.0512)
    if key in ("08", "19", "27", "28"):
        cam.dof.use_dof = True
        cam.dof.focus_distance = (Vector(eye) - Vector(focus)).length
        cam.dof.aperture_fstop = 13
    marker = s.timeline_markers.new("运动场 " + key, frame=int(key))
    marker.camera = ob
s.frame_start = 1
s.frame_end = 68
s.frame_set(1)
s.camera = bpy.data.objects["视角 01"]
s["说明"] = (
    "启林南运动场。时间线第1帧全场，8帧看弯头、9帧校训，60/65/68帧匹配手持录像。按实拍和底图建模，未测绘的尺寸有估算。"
)
s["footage_samples"] = "68s 修德博，67s 学，65s 求，64s 实创，63s 新。金面矢量化，非字体替换。"
s["standard_track_m"] = round(4 * 42.195 + 2 * pi * (36.5 + 0.3), 4)
for screen in bpy.data.screens:
    for area in screen.areas:
        if area.type == "VIEW_3D":
            v = area.spaces.active
            v.overlay.show_overlays = False
            v.shading.color_type = "MATERIAL"
            v.region_3d.view_perspective = "CAMERA"
            v.clip_end = 3000
            v.clip_start = 0.01
            v.region_3d.view_camera_zoom = 8.0
if not options.preview_only:
    s.render.filepath = "//qilin-"
    bpy.ops.wm.save_as_mainfile(filepath=str(work / "stadium.blend"), compress=True)
s.render.use_persistent_data = True
for name in frs:
    detail = name in {"05", "18", "26", "27", "28"}
    s.cycles.adaptive_threshold = (0.017 if detail else 0.023) if width > 2000 else 0.055
    s.cycles.adaptive_min_samples = min(samples, 12 if detail else 9)
    s.frame_set(int(name))
    s.camera = bpy.data.objects["视角 " + name if name in extra else "西直道 " + name + " s"]
    s.render.filepath = str(work / ("render-" + name + ".png"))
    print("START", name, s.camera.name, width, samples, flush=True)
    bpy.ops.render.render(write_still=True)

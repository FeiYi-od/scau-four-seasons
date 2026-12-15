# SPDX-License-Identifier: GPL-3.0-only
"""五山来信 · 泰山钟楼四向时计，单位为米。

在 Blender 中调用 install(collection, origin, minutes=610) 生成四套表盘与指针。
选择返回的校时空物体即可调整 minutes 和 night_glow。夜间亮度为艺术推定。
单独执行会在新场景里加一个示意支座，不生成整座钟楼。

blender -b --factory-startup --disable-autoexec --python-exit-code 1 \
  -P src/campus/addons/clock.py -- --out Wushan-parts --preview
"""

import bpy, math
from math import pi, tau, cos, sin
from mathutils import Vector

MAT = {}


def rgb(hex):
    def ch(i):
        c = int(hex[i : i + 2], 16) / 255
        return c / 12.92 if c < 0.04045 else ((c + 0.055) / 1.055) ** 2.4

    return ch(0), ch(2), ch(4), 1.0


def drive(path, formula, ctl, glow=False):
    d = path.driver
    d.type = "SCRIPTED"
    for key, name in [("t", "minutes")] + ([("g", "night_glow")] if glow else []):
        v = d.variables.new()
        v.name = key
        v.type = "SINGLE_PROP"
        v.targets[0].id = ctl
        v.targets[0].data_path = '["' + name + '"]'
    d.expression = formula
    assert d.is_simple_expression


def finish(
    key, label, a, b, rough, metal=0.0, scale=12.0, grain=236.0, bump=0.00012, coat=0.0, ctl=None
):
    m = bpy.data.materials.new("钟表 · " + label)
    MAT[key] = m
    if not m.node_tree:
        m.use_nodes = True
    m.diffuse_color = rgb(a)
    t = m.node_tree
    p = next(q for q in t.nodes if q.type == "BSDF_PRINCIPLED")
    p.location = (205, 200)
    p.inputs["Metallic"].default_value = metal
    p.inputs["Coat Weight"].default_value = coat
    p.inputs["Coat Roughness"].default_value = 0.22
    next(q for q in t.nodes if q.type == "OUTPUT_MATERIAL").location = (550, 180)

    def node(tpe, x, y, name):
        n = t.nodes.new("ShaderNode" + tpe)
        n.location = (x, y)
        n.label = name
        return n

    link = t.links.new
    tx = node("TexCoord", -1380, 220, "真实尺度")
    broad = node("TexNoise", -1070, 282, "金属氧化 · 漆面旧色")
    fine = node("TexNoise", -1070, -188, "喷涂细纹")
    for n, s in [(broad, scale), (fine, grain)]:
        link(tx.outputs["Object"], n.inputs["Vector"])
        n.inputs["Scale"].default_value = s
        n.inputs["Detail"].default_value = 4.5
        n.inputs["Roughness"].default_value = 0.65
    ramp = node("ValToRGB", -770, 305, "迎风与背风面")
    for el, c, pos in zip(ramp.color_ramp.elements, [b, a], [0.32, 0.632]):
        el.position = pos
        el.color = rgb(c)
    link(broad.outputs[0], ramp.inputs[0])
    link(ramp.outputs[0], p.inputs["Base Color"])
    bumpnode = node("Bump", -265, -275, "细粒")
    bumpnode.inputs["Distance"].default_value = bump
    bumpnode.inputs["Strength"].default_value = 0.41
    link(fine.outputs[0], bumpnode.inputs["Height"])
    link(bumpnode.outputs[0], p.inputs["Normal"])
    roughnode = node("MapRange", -605, -64, "细表面")
    for sock, v in zip(roughnode.inputs[1:5], [0.225, 0.715, rough + 0.081, rough - 0.07]):
        sock.default_value = v
    link(fine.outputs[0], roughnode.inputs[0])
    link(roughnode.outputs[0], p.inputs["Roughness"])
    if ctl is not None:
        # Translucent enamel with a recessed low-intensity warm diffuser. Daytime strength zero.
        radial = node("VectorMath", -1080, 720, "主轴半径")
        radial.operation = "LENGTH"
        link(tx.outputs["Object"], radial.inputs[0])
        fall = node("MapRange", -833, 731, "内圈向外圈变暗")
        for s, v in zip(fall.inputs[1:5], [0.24, 1.17, 1.0, 0.535]):
            s.default_value = v
        link(radial.outputs["Value"], fall.inputs[0])
        tint = node("MixRGB", -555, 695, "背灯暖白")
        tint.blend_type = "MULTIPLY"
        tint.inputs[0].default_value = 1.0
        tint.inputs[2].default_value = rgb("FFE6BB")
        link(ramp.outputs[0], tint.inputs[1])
        fade = node("MixRGB", -259, 696, "深边")
        fade.inputs[1].default_value = rgb("000000")
        link(tint.outputs[0], fade.inputs[2])
        link(fall.outputs[0], fade.inputs[0])
        link(fade.outputs[0], p.inputs["Emission Color"])
        drive(
            p.inputs["Emission Strength"].driver_add("default_value"),
            "g * min(1,max(0,(abs(t - 1440*floor(t/1440) - 730)-335) / 40))",
            ctl,
            True,
        )


def palette(ctl):
    finish("rim", "紫铜卷边", "C17B58", "78452E", 0.322, 0.74, 5.7, 285, 0.00028, 0.16)
    finish("edge", "压铜亮边", "CA876A", "A16A49", 0.25, 0.813, 13.0, 360, 0.000071, 0.12)
    finish("oxide", "旧铜底圈", "69534B", "425249", 0.52, 0.55, 14.0, 157, 0.0007)
    finish("steel", "炭黑钢钉", "3E403D", "222525", 0.28, 0.596, 28.0, 197, 0.000135)
    finish("dial", "米白盘心", "F8F8E8", "DCDDC3", 0.381, 0.05, 3.328, 344, 0.000052, 0.083, ctl)
    finish("ink", "深绿烤漆", "202A28", "121A1B", 0.356, 0.34, 15.0, 336, 0.000074, 0.127)
    finish("hand", "针叶黑漆", "172021", "0D1215", 0.34, 0.23, 21.0, 355, 0.000088, 0.147)
    finish("silver", "金属高边", "7F7972", "56514A", 0.252, 0.795, 23.0, 422, 0.000055)
    finish("red", "十二点下方红印", "B64039", "88382C", 0.45, 0.107, 33.0, 875, 0.00013, 0.21)
    finish("seal", "橡胶密封圈", "262924", "1F2421", 0.712, 0.0, 28.0, 130.0, 0.00024)


class Mesh:
    def __init__(self):
        self.v = []
        self.f = []
        self.sl = []
        self.sm = []
        self.groups = {}

    def surf(self, face, key, smooth=False):
        self.f.append(tuple(face))
        self.sl.append(self.groups.setdefault(key, len(self.groups)))
        self.sm.append(smooth)

    def sweep(self, rings, key, wrap=False, smooth=False):
        first = len(self.v)
        n = len(rings[0])
        self.v.extend(p for ring in rings for p in ring)
        for i in range(len(rings) - (0 if wrap else 1)):
            a = first + n * i
            b = first + n * ((i + 1) % len(rings))
            for j in range(n):
                k = (j + 1) % n
                self.surf((a + j, a + k, b + k, b + j), key, smooth)
        if not wrap:
            self.surf(range(first + n - 1, first - 1, -1), key)
            self.surf(range(first + n * (len(rings) - 1), first + n * len(rings)), key)

    def turn(self, profile, key, n=192, wrap=False, x=0, y=0, smooth=False):
        self.sweep(
            [
                [(x + r * cos(tau * i / n), y + r * sin(tau * i / n), d) for i in range(n)]
                for r, d in profile
            ],
            key,
            wrap,
            smooth,
        )

    def band(self, r, w, b, f, k, s=0.001, n=200):
        o = r + w / 2
        i = r - w / 2
        s = min(s, w * 0.37, (f - b) * 0.37)
        self.turn([(o, b), (o, f - s), (o - s, f), (i + s, f), (i, f - s), (i, b)], k, n, True)

    def bar(self, t, lo, hi, w0, w1, b, f, k, x=0, y=0, bev=0.0023):
        c, s = cos(t), sin(t)
        e = min(bev, (f - b) * 0.38, min(w0, w1) * 0.224)

        def row(z, e):
            return [
                (x + u * c + v * s, y - u * s + v * c, z)
                for u, v in [
                    (-w0 / 2 + e, lo + e),
                    (w0 / 2 - e, lo + e),
                    (w1 / 2 - e, hi - e),
                    (-w1 / 2 + e, hi - e),
                ]
            ]

        self.sweep([row(b, e), row(b + e, 0), row(f - e, 0), row(f, e)], k)

    def finish(self, name):
        m = bpy.data.meshes.new(name)
        for k in self.groups:
            m.materials.append(MAT[k])
        m.from_pydata(self.v, [], self.f)
        m.polygons.foreach_set("material_index", self.sl)
        m.polygons.foreach_set("use_smooth", self.sm)
        m.update()
        assert not m.validate(verbose=True)
        return m


def face():
    g = Mesh()
    # Outer diameter and central height retained from W74.
    g.turn([(1.219, -0.313), (1.238, -0.139), (1.24, -0.112), (1.24, -0.063)], "oxide", 244)
    g.turn(
        [
            (1.242, -0.115),
            (1.247, -0.105),
            (1.247, -0.060),
            (1.245, -0.042),
            (1.232, -0.012),
            (1.211, -0.006),
        ],
        "rim",
        244,
    )
    g.band(1.243, 0.0076, -0.089, -0.083, "edge", 0.0018, 244)
    g.band(1.241, 0.0082, -0.055, -0.048, "oxide", 0.0018, 244)
    g.band(1.227, 0.019, -0.041, -0.009, "edge", 0.0054, 244)
    g.turn(
        [
            (1.209, -0.013),
            (1.207, 0.003),
            (1.199, 0.015),
            (1.162, 0.015),
            (1.156, 0.007),
            (1.156, -0.013),
        ],
        "ink",
        244,
        True,
    )
    g.band(1.207, 0.0068, -0.009, 0.0078, "steel", 0.002, 244)
    g.turn([(1.161, -0.008), (1.161, -0.001), (1.157, 0)], "dial", 244)
    g.band(1.155, 0.014, -0.001, 0.0049, "seal")
    g.band(1.126, 0.022, -0.001, 0.013, "ink", 0.0032)
    g.band(0.714, 0.036, -0.001, 0.021, "ink", 0.0035)
    g.band(0.698, 0.005, -0.001, 0.018, "steel")
    for tick in range(60):
        t = tau * tick / 60
        if tick % 5:
            g.bar(t, 1.061, 1.114, 0.012, 0.012, -0.001, 0.0048, "ink", bev=0.001)
        else:
            w = 0.103 if tick % 15 == 0 else 0.074
            g.bar(t, 0.73, 1.115, w, w + 0.013, -0.002, 0.032, "ink", bev=0.0037)
            for r in (0.764, 1.079):
                x, y = r * sin(t), r * cos(t)
                g.turn([(0.0063, 0.0315), (0.0063, 0.0331), (0.0052, 0.034)], "steel", 16, x=x, y=y)
                g.bar(0.6 * t, -0.0038, 0.0038, 0.002, 0.002, 0.0337, 0.0343, "ink", x, y, 0.0002)
            u = t + tau / 24
            x, y = 1.183 * sin(u), 1.183 * cos(u)
            g.turn([(0.012, 0.014), (0.012, 0.018), (0.010, 0.021)], "edge", 20, x=x, y=y)
            g.bar(2.33 * t, -0.008, 0.008, 0.004, 0.004, 0.0208, 0.0213, "steel", x, y, 0.00018)
    # The original red trace is visible at 12 o'clock. No invented manufacturer's sign.
    g.turn([(0.037, -0.001), (0.037, 0.0012), (0.036, 0.0018)], "red", 48, y=0.467)
    # Fixed collet and central domed pivot, two arms occupy distinct elevations.
    g.turn(
        [(0.111, -0.001), (0.111, 0.009), (0.103, 0.014), (0.101, 0.035), (0.094, 0.039)], "steel", 88
    )
    g.band(0.107, 0.004, 0.006, 0.011, "edge", 0.0009, 96)
    g.turn([(0.068, 0.038), (0.068, 0.095)], "steel", 88)
    g.turn([(0.082, 0.092), (0.082, 0.095), (0.079, 0.097), (0.074, 0.098)], "ink", 88)
    g.turn([(0.073, 0.096), (0.073, 0.101), (0.071, 0.106), (0.067, 0.109), (0.062, 0.111)], "hand", 88)
    g.turn([(0.033, 0.110), (0.033, 0.117), (0.027, 0.120)], "edge", 64)
    g.bar(0.48, -0.019, 0.019, 0.006, 0.006, 0.1197, 0.121, "steel", bev=0.00041)
    return g.finish("四向复用 · 铜框、盘芯和刻度")


def arm(minute):
    g = Mesh()
    # Thin, folded tapered sheet over a separate boss. All offsets physically clear the chapter ring.
    a, b, back, h, w, w2 = (
        (-0.096, 1.022, 0.071, 0.088, 0.066, 0.032)
        if minute
        else (-0.078, 0.616, 0.044, 0.061, 0.116, 0.073)
    )
    g.bar(0, a, b, w, w2, back, h, "hand", bev=0.0032)
    g.bar(
        0,
        0.069,
        b - 0.022,
        0.025 if minute else 0.044,
        0.008 if minute else 0.022,
        h - 0.0007,
        h + 0.0041,
        "hand",
        bev=0.0016,
    )
    r = 0.077 if minute else 0.088
    g.turn(
        [(r, back - 0.004), (r, back + 0.016), (r - 0.004, h + 0.003), (r - 0.009, h + 0.005)],
        "hand",
        72,
    )
    g.band(r - 0.004, 0.0059, h + 0.0009, h + 0.004, "steel", 0.001, 88)
    for x in (-0.014, 0.014):
        g.turn(
            [(0.0042, h + 0.0039), (0.0042, h + 0.0048), (0.0036, h + 0.0056)],
            "steel",
            14,
            x=x,
            y=0.119 if not minute else 0.124,
        )
    return g.finish("四向复用 · " + ("分针" if minute else "时针"))


def install(coll, origin, *, minutes=852.0, night_glow=0.315):
    """Add a complete four-sided clock, leaving other scene objects intact.

    origin is the central axis at dial height. Returns a controller and part names.
    """
    minutes = float(minutes)
    night_glow = float(night_glow)
    if not -999999 <= minutes <= 999999 or not 0 <= night_glow <= 10:
        raise ValueError("Expected minutes in ±999999 and night_glow in 0…10")
    origin = Vector(origin)
    if len(origin) != 3 or not all(math.isfinite(v) for v in origin):
        raise ValueError("Expected three finite coordinates")
    ctl = bpy.data.objects.new("泰山钟楼 · 校时", None)
    coll.objects.link(ctl)
    ctl.location = origin
    ctl.empty_display_type = "CIRCLE"
    ctl.empty_display_size = 0.45
    ctl["minutes"] = minutes
    ctl.id_properties_ui("minutes").update(
        default=852.0,
        min=-999999.0,
        max=999999.0,
        soft_min=0.0,
        soft_max=1440.0,
        step=100,
        precision=2,
        description="午夜起算分钟数，可连续超过一天。14:12 为 852。",
    )
    ctl["night_glow"] = night_glow
    ctl.id_properties_ui("night_glow").update(
        default=0.315,
        min=0.0,
        max=10.0,
        soft_max=1.0,
        precision=3,
        description="推定的夜间背光强度，设为 0 即关。",
    )
    ctl["说明"] = "四面同轴校时，24小时制；背光为艺术推定。"
    palette(ctl)
    faceData = face()
    minute = arm(True)
    hour = arm(False)
    report = {}
    for i, side in enumerate(("南", "东", "北", "西")):
        p = bpy.data.objects.new("泰山时计 · " + side + " · 钟盘", faceData)
        coll.objects.link(p)
        p.parent = ctl
        p.rotation_euler = (pi / 2, 0, i * pi / 2)
        p.location = (2.936 * sin(i * pi / 2), -2.936 * cos(i * pi / 2), 0.0)
        p["方向"] = side
        report[side] = {"dial": p.name, "pivot": [round(x + y, 6) for x, y in zip(origin, p.location)]}
        for k, key, data, ratio in [
            ("时针", "hour", hour, tau / 720),
            ("分针", "minute", minute, tau / 60),
        ]:
            o = bpy.data.objects.new("泰山时计 · " + side + " · " + k, data)
            coll.objects.link(o)
            o.parent = p
            drive(o.driver_add("rotation_euler", 2), f"-(t - 1440*floor(t/1440)) * {ratio:.16f}", ctl)
            report[side][key] = o.name
    MAT.clear()
    return ctl, report


def main():
    """Create a studio view showing two of the four working clock faces."""
    import argparse
    import sys
    from pathlib import Path

    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--out", type=Path, required=True)
    parser.add_argument(
        "--minutes", type=float, default=610.0, help="Minutes since midnight, e.g. 610 = 10:10"
    )
    parser.add_argument("--preview", action="store_true")
    args = parser.parse_args(sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else [])
    out = args.out.expanduser().resolve()
    out.mkdir(parents=True, exist_ok=True)
    path = out / "Wushan-Clock.blend"
    if path.exists() or (args.preview and path.with_suffix(".png").exists()):
        parser.error("目标文件已存在，请使用新的 --out 目录。")

    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.name = "泰山钟楼 · 四面钟盘"
    clock = bpy.data.collections.new("钟盘与指针 · 选择校时物体调整 minutes")
    studio = bpy.data.collections.new("演示用 · 展台与布光")
    for coll in (clock, studio):
        scene.collection.children.link(coll)
    controller, _ = install(clock, (0, 0, 0), minutes=args.minutes)

    # Neutral mounting block, deliberately separate from the actual clock asset.
    bpy.ops.mesh.primitive_cube_add(size=1)
    block = bpy.context.object
    block.name = "示意支座 · 不含塔身"
    block.dimensions = (5.55, 5.55, 3.29)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    for group in list(block.users_collection):
        group.objects.unlink(block)
    studio.objects.link(block)
    bevel = block.modifiers.new("倒角", "BEVEL")
    bevel.width = 0.055
    bevel.segments = 4
    finish("mount", "展台青灰", "596666", "36433F", 0.76, scale=2.3, grain=87.0, bump=0.002)
    block.data.materials.append(MAT.pop("mount"))

    def place(data, loc):
        obj = bpy.data.objects.new(data.name, data)
        studio.objects.link(obj)
        obj.location = loc
        obj.rotation_euler = (-Vector(loc)).to_track_quat("-Z", "Y").to_euler()
        return obj

    scene.world = bpy.data.worlds.new("柔光棚")
    scene.world.color = (0.38, 0.46, 0.54)
    for name, loc, energy, size, color in [
        ("主光", (-5, -6, 7), 1650, 5, (1.0, 0.87, 0.72)),
        ("补光", (9, -2, 2.5), 980, 6, (0.83, 0.92, 1.0)),
        ("轮廓光", (1, 6, 5), 1350, 4, (1.0, 0.93, 0.8)),
    ]:
        light = bpy.data.lights.new(name, "AREA")
        light.energy, light.size, light.color = energy, size, color
        place(light, loc)
    cam = bpy.data.cameras.new("钟面")
    cam.type = "ORTHO"
    cam.ortho_scale = 9.35
    scene.camera = place(cam, (9, -13, 4.1))
    scene.view_settings.look = "AgX - Medium High Contrast"
    scene.render.engine = "CYCLES"
    scene.cycles.samples = 12
    scene.cycles.use_denoising = True
    scene.render.resolution_x, scene.render.resolution_y = 1080, 720
    scene.render.resolution_percentage = 100
    scene.render.filepath = "//Wushan-Clock.png"
    bpy.ops.object.select_all(action="DESELECT")
    controller.select_set(True)
    bpy.context.view_layer.objects.active = controller
    bpy.ops.wm.save_as_mainfile(filepath=str(path), compress=True)
    if args.preview:
        bpy.ops.render.render(write_still=True)


if __name__ == "__main__":
    main()

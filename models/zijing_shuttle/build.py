# SPDX-License-Identifier: GPL-3.0-only
"""Build SCAU electric shuttle and its station. Use --factory-startup -b."""

from pathlib import Path
import sys, json
import bpy as b
from mathutils import Vector
from math import radians

ROOT = Path(__file__).resolve().parent
sys.path.insert(0, str(ROOT))
import materials, trees, taishan, station, chassis, seats, coach, legends
import rig as vehicle_rig
import fare
import notice
import equipment
import restraints
from geometry import Geometry

args = sys.argv[sys.argv.index("--") + 1 :]
out = Path(args[0]).resolve()
out.mkdir(exist_ok=True, parents=True)
key = "Zijing-04"
target = out / (key + ".blend")
D = b.data
assert b.app.background and not D.filepath and "--factory-startup" in sys.argv
for name in (
    "Zijing-04.blend",
    "Zijing-04.json",
    "Zijing-04.glb",
    "Taishan-9.glb",
    "Zijing-04-Scene.glb",
):
    if (out / name).exists():
        raise FileExistsError(out / name)
b.ops.wm.read_factory_settings(use_empty=True)
scene = b.context.scene
scene.name = "华农 · 紫荆小巴 4 号泰山线"
scene.unit_settings.system = "METRIC"
scene.unit_settings.length_unit = "METERS"
scene["reference"] = (
    "2023-12 SCAU introduction & 2024-02 SCAU campus shuttle photographs. Estimated dimensions."
)
scene["axes"] = "Local metres, -Y forward, Z up. Taishan #9 bus stop illustrative only."


def collection(name, parent=None):
    c = D.collections.new(name)
    (parent or scene.collection).children.link(c)
    return c


def pivot(name, coll, pos=(0, 0, 0), parent=None):
    obj = D.objects.new(name, None)
    coll.objects.link(obj)
    obj.empty_display_type = "PLAIN_AXES"
    obj.empty_display_size = 0.12
    obj.location = pos
    obj.parent = parent
    return obj


bus = collection("01 · 紫荆小巴")
subject = pivot("Zijing.04", bus)
subject["forward"] = "-Y"
subject["name_cn"] = "紫荆小巴 · 泰山线"
subject["dimensions"] = "Estimated, see README"
rolling = collection("14 · 四轮与轴心", bus)
points = collection("15 · 座位、入口和跟车机位", bus)
hubs, hand = vehicle_rig.install(subject, rolling, points, pivot)
mounts = equipment.install(subject, collection("16 · 安全带和对讲机", bus), pivot)
stop = collection("02 · 泰山九栋站")
post = pivot("Taishan.09", stop)
site = collection("03 · 道路和植栽")
land = pivot("CampusRoad", site)
stats = {"wheel_centres": chassis.CENTRES, "rig": vehicle_rig.SHARED, "estimate": True}
mats = {}
custom = {}


def get(k):
    if k not in mats:
        mats[k] = materials.material(k, custom)
    return mats[k]


def group(mod, c, root):
    g = Geometry()
    g.crowns = []
    mod.build(g)
    if mod == station:
        x, y = station.X, station.Y
        g.rod(
            "Pole.Top",
            "station_ink",
            (x, y, station.POLE_TOP),
            (x, y, station.POLE_TOP + 0.042),
            0.049,
            16,
        )
        g.rod("Pole.Arm", "station_frame", (x, y, 4.26), (x + 1.07, y, 4.79), 0.022, 10)
        g.box("Pole.Lamp", "station_frame", (x + 1.15, y, 4.802), (0.464, 0.178, 0.059))
        g.box("Pole.Lamp", "station_white", (x + 1.15, y, 4.763), (0.401, 0.122, 0.034))
    if not g.buffers:
        return
    custom.update(g.colors)
    stat = stats[mod.__name__] = g.inspect()
    assert not stat["degenerate"], stat
    for (part, k), (vs, fs) in g.buffers.items():
        hub = part.split(".")[0] if mod == chassis else ""
        iswheel = hub in hubs
        if iswheel:
            cx, cy, cz = chassis.CENTRES[hub]
            vs = [(x - cx, y - cy, z - cz) for x, y, z in vs]
        name = part + "." + k
        me = D.meshes.new(name)
        me.from_pydata(vs, [], fs)
        me.update()
        if me.validate(verbose=False):
            raise ValueError(name)
        ob = D.objects.new(name, me)
        if mod == seats and part in vehicle_rig.HAND_PARTS:
            vehicle_rig.to_local(me)
            ob.parent = hand
        elif not equipment.attach(mounts, ob, part):
            ob.parent = hubs[hub] if iswheel else root
        (rolling if iswheel else c).objects.link(ob)
        me.materials.append(get(k))
        if part in ("AvenueWood", "Limewash"):
            # Clipping the lime line separated the corners. Recover shared
            # positions before angle-based smoothing, preserving its sharp edge.
            import bmesh

            bm = bmesh.new()
            bm.from_mesh(me)
            bmesh.ops.remove_doubles(bm, verts=bm.verts[:], dist=1e-6)
            bm.to_mesh(me)
            bm.free()
            me.update()
        if (
            part
            in (
                "Bonnet",
                "Canopy.Moulding",
                "Windscreen",
                "Quarterlight",
                "SignPost",
                "Safety.RedLoops",
                "RainRoll",
                "Headlight",
                "Indicator",
                "Rear.Lamp",
                "Cover",
                "Streetlights",
                "AvenueWood",
                "Limewash",
                "AvenueEvergreenLimbs",
                "UpperPillar",
                "AvenueEvergreenTwigs",
                "Woodline",
                "Mirror.Arm",
                "Safety.Rail",
            )
            or part.startswith(
                ("Benches.", "Cab.", "Wiper.", "Restraint.", "RainCurtain.", "Canopy.", "Windscreen.", "Safety.")
            )
            or iswheel
            and not part.endswith((".Tread", ".Lugs"))
        ):
            me.polygons.foreach_set("use_smooth", [True] * len(me.polygons))
            me.set_sharp_from_angle(angle=radians(38))
        if mod != taishan and (
            part
            in (
                "Mirror.Housing",
                "Plate",
                "Rear.Marquee",
                "Rear.Sill",
                "LadderPillars",
                "Mirror.Rubber",
                "Rear.LampHousing",
                "Pillar.Spacer",
            )
            or part.startswith(
                (
                    "Cab.Switch",
                    "Benches.Box",
                    "Cab.Dash",
                    "Cab.WheelSpokes",
                    "Cab.Key",
                    "Cab.Instruments",
                    "Cab.ClockRim",
                    "Cab.Horn",
                    "ArchLip",
                    "Rocker",
                    "RearStepEdge",
                    "RearNosing",
                    "Safety.Hooks",
                    "Canopy.Luminaire",
                    "StopPlate",
                )
            )
        ):
            modif = ob.modifiers.new("圆角", "BEVEL")
            modif.width = (
                0.001 if part.startswith(("Cab.ClockRim", "Cab.Instruments", "StopPlate")) else 0.0035
            )
            modif.segments = 5
            modif.harden_normals = True
    if mod == taishan:
        stat["sprays"] = trees.plant(land, g.crowns, mats)
    print(mod.__name__, stat, flush=True)


group(coach, collection("11 · 曲面前脸与车身", bus), subject)
seat_group = collection("12 · 座椅和驾驶台", bus)
group(seats, seat_group, subject)
group(restraints, seat_group, subject)
group(fare, seat_group, subject)
group(notice, seat_group, subject)
group(chassis, collection("13 · 底盘", bus), subject)
group(station, stop, post)
group(taishan, site, land)
legends.typeset(subject, post, get, station)
rig = collection("04 · 相机和阳光")


def camera(n, label, position, focus, lens, shift=0, ortho=0):
    name = "%02d " % n + label
    data = D.cameras.new(name)
    cam = D.objects.new(name, data)
    rig.objects.link(cam)
    cam.location = position
    cam.rotation_euler = (Vector(focus) - Vector(position)).to_track_quat("-Z", "Y").to_euler()
    data.lens = lens
    data.sensor_width = 36
    data.clip_start = 0.05
    data.clip_end = 480
    data.shift_y = shift
    data.passepartout_alpha = 1.0
    if ortho:
        data.type = "ORTHO"
        data.ortho_scale = ortho
    scene.timeline_markers.new(name, frame=n).camera = cam
    if n in (1, 2, 3, 4, 6, 7):
        data.dof.use_dof = True
        data.dof.focus_distance = (Vector(focus) - Vector(position)).length - 0.55
        data.dof.aperture_fstop = {1: 3.15, 2: 3.65, 3: 3.4, 4: 6.3, 6: 3.6, 7: 4.8}[n]
        if n in (4, 6, 7):
            data.dof.focus_distance = (Vector(focus) - Vector(position)).length - {
                4: 0.075,
                6: 0.38,
                7: 0.04,
            }[n]
    if n == 1:
        scene.camera = cam


camera(1, "泰山九栋站 · 到站", (6.87, -11.91, 2.245), (-0.74, -0.22, 1.078), 70)
camera(2, "乘车侧 · 红色安全环", (-3.6, -7.8, 1.78), (-0.21, -0.08, 1.065), 50)
camera(3, "车尾 · 反向排座", (4.58, 6.9, 2.25), (0, 0.27, 1.03), 47)
camera(4, "副驾 · 仪表台与支付贴", (-0.315, -1.545, 1.505), (0.025, -2.20, 1.004), 17)
camera(5, "驾驶侧 · 分段雨帘", (5.68, 0, 2.02), (0, 0, 1.01), 35, ortho=6.42)
camera(6, "正面 · 车头铭牌", (0.0, -6.48, 1.14), (0.0, -2.15, 1.08), 46.7)
camera(7, "站牌 · 泰山线", (-1.0, -4.53, 1.97), (-1.83, -1.57, 1.917), 54)
camera(8, "乘客视角 · 05 至 07 号座位", (0, 0.075, 1.435), (0, -0.505, 1.085), 19)
camera(9, "前窗 · 收费标准", (-0.235, -1.621, 1.461), (-0.355, -2.25, 1.545), 21)
scene.frame_start = 1
scene.frame_end = 9
scene.render.fps = 1
sun = D.lights.new("岭南日光", "SUN")
sun.energy = 3.15
sun.color = (1, 0.889, 0.759)
sun.angle = radians(4.5)
ob = D.objects.new("日光", sun)
rig.objects.link(ob)
ob.location = (6.8, -8.5, 14.0)
ob.rotation_euler = (-ob.location).to_track_quat("-Z", "Y").to_euler()


def fill(name, loc, focus, power, size, shade):
    lamp = D.lights.new(name, "AREA")
    lamp.energy = power
    lamp.size = size
    lamp.color = shade
    lamp.specular_factor = 0.33
    obj = D.objects.new(name, lamp)
    rig.objects.link(obj)
    obj.location = loc
    obj.rotation_euler = (Vector(focus) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()


fill("树下 · 正面反光", (2.8, -4.8, 4.6), (0, -1.0, 0.65), 356, 4.9, (1, 0.957, 0.907))
fill("树下 · 侧面反光", (4.48, 0.67, 3.66), (0, 0, 1), 305, 4.85, (0.824, 0.931, 1.0))
fill("树下 · 步道反光", (-1.28, -0.38, 4.2), (0, 0, 0.45), 188, 3.54, (1, 0.925, 0.812))
fill("树下 · 尾部反光", (1.48, 4.52, 3.52), (0, 1.0, 0.89), 209, 3.81, (1, 0.917, 0.814))


def animate(socket, field, v, d):
    setattr(socket, field, v)


world = scene.world = D.worlds.new("紫荆道 · 上午")
if not world.node_tree:
    world.use_nodes = True
tree = world.node_tree
N = tree.nodes
L = tree.links
N.clear()


def node(t, x, y):
    n = N.new(t)
    n.location = x, y
    return n


env = node("ShaderNodeBackground", -315, 145)
animate(env.inputs[0], "default_value", (0.695, 0.86, 1.0, 1), (0.295, 0.426, 0.89, 1))
animate(env.inputs[1], "default_value", 1.26, 0.305)
sky = node("ShaderNodeBackground", -315, -110)
tc = node("ShaderNodeTexCoord", -1240, -164)
sep = node("ShaderNodeSeparateXYZ", -1040, -164)
L.new(tc.outputs["Generated"], sep.inputs[0])
mult = node("ShaderNodeMath", -840, -164)
mult.operation = "MULTIPLY"
mult.inputs[1].default_value = 1.95
L.new(sep.outputs[2], mult.inputs[0])
ramp = node("ShaderNodeValToRGB", -633, -130)
ramp.color_ramp.elements[0].color = (1.11, 1.42, 1.79, 1)
ramp.color_ramp.elements[1].color = (0.18, 0.465, 0.96, 1)
L.new(mult.outputs[0], ramp.inputs[0])
L.new(ramp.outputs[0], sky.inputs[0])
animate(sky.inputs[1], "default_value", 1.0, 0.107)
mix = node("ShaderNodeMixShader", 0, 32)
ray = node("ShaderNodeLightPath", -315, 560)
L.new(ray.outputs["Is Camera Ray"], mix.inputs[0])
L.new(env.outputs[0], mix.inputs[1])
L.new(sky.outputs[0], mix.inputs[2])
L.new(mix.outputs[0], node("ShaderNodeOutputWorld", 246, 40).inputs["Surface"])
scene.render.engine = "CYCLES"
scene.cycles.device = "CPU"
scene.cycles.samples = 96
scene.cycles.max_bounces = 5
scene.cycles.diffuse_bounces = 3
scene.cycles.use_denoising = True
scene.cycles.denoiser = "OPENIMAGEDENOISE"
scene.cycles.denoising_use_gpu = False
scene.render.resolution_x = 2560
scene.render.resolution_y = 1600
scene.render.resolution_percentage = 100
scene.render.image_settings.file_format = "PNG"
scene.render.image_settings.color_mode = "RGB"
scene.render.filepath = "//renders/" + key + "_"
scene.view_settings.view_transform = "AgX"
scene.view_settings.look = "AgX - Medium High Contrast"
scene.view_settings.exposure = 0.50
scene.frame_set(1)
b.context.preferences.filepaths.save_version = 0
for screen in D.screens:
    for area in screen.areas:
        if area.type != "VIEW_3D":
            continue
        space = area.spaces.active
        space.clip_end = 700
        space.overlay.show_overlays = False
        space.shading.color_type = "MATERIAL"
        space.shading.light = "STUDIO"
        space.shading.show_cavity = True
        space.region_3d.view_perspective = "CAMERA"
        space.region_3d.view_camera_zoom = 9
        space.region_3d.view_location = (0, 0, 1)
        space.region_3d.view_distance = 8
b.context.view_layer.update()
if (ROOT / "README.md").exists():
    D.texts.new("说明与来源.md").write((ROOT / "README.md").read_text(encoding="utf8"))
stats["mesh_objects"] = sum(o.type == "MESH" for o in scene.objects)
stats["unique_meshes"] = len(D.meshes)
stats["linked_triangles"] = sum(len(o.data.loop_triangles) for o in scene.objects if o.type == "MESH")


def ancestor(ob):
    while ob.parent:
        ob = ob.parent
    return ob


stats["vehicle_triangles"] = sum(
    len(o.data.loop_triangles) for o in scene.objects if o.type == "MESH" and ancestor(o) == subject
)
stats["stop_triangles"] = sum(
    len(o.data.loop_triangles) for o in scene.objects if o.type == "MESH" and ancestor(o) == post
)
bounds = [
    o.matrix_world @ Vector(p)
    for o in scene.objects
    if o.type == "MESH" and ancestor(o) == subject
    for p in o.bound_box
]
stats["vehicle_bounds"] = [[round(f(v[i] for v in bounds), 5) for i in range(3)] for f in (min, max)]
s = json.dumps(stats, ensure_ascii=False, indent=2)
D.texts.new("生成记录.json").write(s)
(out / (key + ".json")).write_text(s, encoding="utf8")
b.ops.wm.save_as_mainfile(filepath=str(target), compress=True)
if "--glb" in args:
    vehicle_rig.gltf_axes(subject, hand, hubs)
    equipment.prepare_export(mounts)
    b.context.view_layer.update()
    flat = {
        k: (v if k.startswith("Foliage_") else materials.material(k, custom, simple=True))
        for k, v in mats.items()
    }
    for me in D.meshes:
        for idx, ma in enumerate(me.materials):
            if ma.name in flat:
                me.materials[idx] = flat[ma.name]
    options = dict(
        export_format="GLB",
        export_cameras=False,
        export_lights=False,
        export_apply=False,
        export_animations=False,
        export_yup=True,
        export_extras=True,
    )
    b.ops.export_scene.gltf(filepath=str(out / "Zijing-04-Scene.glb"), **options)
    for name, root in [("Zijing-04.glb", subject), ("Taishan-9.glb", post)]:
        for ob in scene.objects:
            ob.select_set(ancestor(ob) == root)
        if root == post:
            root.location = (-station.X, -station.Y, -station.BASE)
        b.context.view_layer.update()
        b.ops.export_scene.gltf(filepath=str(out / name), use_selection=True, **options)
        root.location = (0, 0, 0)
print("BUILD OK", stats["vehicle_triangles"], stats["vehicle_bounds"], flush=True)

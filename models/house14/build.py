# SPDX-License-Identifier: GPL-3.0-only
"""Build the single LS-012 candidate, a photo study or an isolated original for comparison."""

import json
import math
import sys
from pathlib import Path

import bpy as b
from mathutils import Matrix, Vector

ROOT = Path(__file__).resolve().parent
sys.path.insert(0, str(ROOT))
from math import radians

import foliage
import house14
import materials
import site14
from geometry import Geometry

args = sys.argv[sys.argv.index("--") + 1 :]
out = Path(args[0]).resolve()
out.mkdir(exist_ok=True, parents=True)
mode = "before" if "--before" in args else "photo" if "--photo" in args else "candidate"
target = out / (mode + ".blend")
if (
    not b.app.background
    or b.data.filepath
    or "--factory-startup" not in sys.argv
    or "--disable-autoexec" not in sys.argv
):
    raise RuntimeError("Use a fresh background session with --disable-autoexec.")
for filename in (target.name, mode + ".json", mode + ".glb"):
    if (out / filename).exists():
        raise FileExistsError(out / filename)
b.ops.wm.read_factory_settings(use_empty=True)
scene = b.context.scene
scene.name = "华农 · 十四号楼 · " + mode
scene.unit_settings.system = "METRIC"
scene.unit_settings.length_unit = "METERS"
X, Y, PAD = -629.3427128974839, -91.55983762009286, 4.5670824156065155
Z = PAD + 0.48
ANGLE = math.atan2(-1.0695, 37.765)
pose = Matrix.Translation((X, Y, Z)) @ Matrix.Rotation(ANGLE, 4, "Z")
scene["provenance"] = (
    "© OpenStreetMap contributors | ODbL 1.0 | https://www.openstreetmap.org/copyright | scau-four-seasons 35d537f"
)
scene["notes"] = "LS-012. Append only LS-012, never SITE or CAM. Ground studies are illustrative."
scene["mode"] = mode
site14.flat = mode != "photo"
D = b.data


def collection(title, parent=None):
    group = D.collections.new(title)
    (parent or scene.collection).children.link(group)
    return group


mats = {}
custom = {}
stats = {}


def build_group(code, title):
    g = Geometry()
    if code == "SITE":
        site14.build(g)
    else:
        house14.build(g, flat=mode == "candidate")
        if mode == "candidate":
            site14.approaches(g)
    stats[code] = g.inspect()
    if stats[code]["degenerate"]:
        raise ValueError(stats[code])
    custom.update(g.colors)
    group = collection(code + " · " + title)
    root = D.objects.new(code + " · 中心", None)
    root.empty_display_size = 0.45
    root.empty_display_type = "PLAIN_AXES"
    root.matrix_world = pose
    root["reference_way"] = "383469182"
    group.objects.link(root)
    for (part, key), (v, f) in g.buffers.items():
        name = code + "." + part + "." + key
        mesh = D.meshes.new(name)
        mesh.from_pydata(v, [], f)
        mesh.update()
        if mesh.validate(verbose=False):
            raise ValueError("Invalid geometry in " + name)
        obj = D.objects.new(name, mesh)
        obj.parent = root
        group.objects.link(obj)
        if key not in mats:
            mats[key] = materials.material(key, custom)
        mesh.materials.append(mats[key])
        # Keep small masonry highlights on edges, preserve roof profiles.
        if (
            code != "SITE"
            and key in ("brick14", "brick14_pier", "granite", "stair", "plaster", "concrete14", "sill14")
            and len(f) < 680
            and "Number" not in part
        ):
            mod = obj.modifiers.new("轻微倒角", "BEVEL")
            mod.width = 0.005
            mod.segments = 4
            mod.limit_method = "ANGLE"
            mod.harden_normals = True
    if code == "SITE":
        stats[code]["leaf_instances"] = foliage.plant(root, g.crowns, mats)
    print(code, stats[code], flush=True)
    return root


if mode == "before":
    old = Path(args[args.index("--before") + 1]).resolve()
    original = collection("REF · 383469182")
    with D.libraries.load(str(old), link=False) as (src, dst):
        dst.objects = [name for name in src.objects if "383469182" in name]
    if len(dst.objects) != 3:
        raise ValueError("Expected original and two roof parts")
    for ob in dst.objects:
        original.objects.link(ob)
    b.context.view_layer.update()
    refroot = next(ob for ob in original.objects if ob.parent is None)
    if (refroot.matrix_world.translation - Vector((X, Y, PAD))).length > 0.003:
        raise ValueError("This is not the R74.4 placement of way 383469182")
    stats["reference"] = {ob.name: [list(row) for row in ob.matrix_world] for ob in original.objects}
else:
    root = build_group("LS-012", "十四号楼")
    stats["pose"] = [list(row) for row in pose]
build_group("SITE", "独立展示环境")
rig = collection("CAM · 日照与机位")
anchor = D.objects.new("CAM · 中心", None)
rig.objects.link(anchor)
anchor.matrix_world = pose


def camera(key, name, pos, target, lens, shift=0, ortho=None):
    cam = D.cameras.new(key + " · " + name)
    ob = D.objects.new(cam.name, cam)
    rig.objects.link(ob)
    ob.parent = anchor
    ob.location = pos
    ob.rotation_euler = (Vector(target) - Vector(pos)).to_track_quat("-Z", "Y").to_euler()
    cam.lens = lens
    cam.sensor_width = 36
    cam.clip_start = 0.075
    cam.clip_end = 650
    cam.shift_y = shift
    cam.passepartout_alpha = 1.0
    if ortho:
        cam.type = "ORTHO"
        cam.ortho_scale = ortho
    return ob


main = camera("01", "珠江路 · 西北全景", (-29.8, 30.45, 6.35), (-3.36, 0.52, 6.35), 23.7, 0.049)
camera("02", "西入口 · 门廊与楼号", (-30.8, -5.64, 1.23), (-19, -0.96, 1.23), 30, 0.062)
camera("03", "东南 · 侧立面", (29.5, -29.75, 7.11), (3.15, -1.2, 6.49 if site14.flat else 5.12), 24.65)
camera(
    "04",
    "东入口 · 下层核对",
    (30, 3.76, 1.33 if site14.flat else -1.96),
    (17, -1.09, 1.53 if site14.flat else -1.82),
    32,
    0.058,
)
scene.frame_start = 1
scene.frame_end = 4
for cam in sorted((ob for ob in rig.objects if ob.type == "CAMERA"), key=lambda ob: ob.name):
    marker = scene.timeline_markers.new(cam.name, frame=int(cam.name[:2]))
    marker.camera = cam
scene.frame_set(1)
scene.camera = main
sun = D.lights.new("暖阳 · 西北", "SUN")
sun.energy = 3.6
sun.color = (1, 0.851, 0.688)
sun.angle = radians(3.1)
light = D.objects.new("暖阳", sun)
rig.objects.link(light)
light.parent = anchor
light.location = (-18, 25, 24)
light.rotation_euler = Vector((0.72, -0.84, -0.84)).to_track_quat("-Z", "Y").to_euler()
world = scene.world = D.worlds.new("岭南 · 晴午")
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


env = node("ShaderNodeBackground", -310, 140)
env.inputs[0].default_value = (0.67, 0.81, 1, 1)
env.inputs[1].default_value = 0.83
sky = node("ShaderNodeBackground", -310, -125)
tex = node("ShaderNodeTexCoord", -1250, -180)
split = node("ShaderNodeSeparateXYZ", -1040, -160)
L.new(tex.outputs["Generated"], split.inputs[0])
scale = node("ShaderNodeMath", -830, -160)
scale.operation = "MULTIPLY"
scale.inputs[1].default_value = 2.0
L.new(split.outputs[2], scale.inputs[0])
ramp = node("ShaderNodeValToRGB", -630, -120)
ramp.color_ramp.elements[0].color = (0.98, 1.24, 1.51, 1)
ramp.color_ramp.elements[1].color = (0.19, 0.46, 0.94, 1)
L.new(scale.outputs[0], ramp.inputs[0])
L.new(ramp.outputs[0], sky.inputs[0])
mix = node("ShaderNodeMixShader", 0, 40)
lp = node("ShaderNodeLightPath", -310, 550)
L.new(lp.outputs["Is Camera Ray"], mix.inputs[0])
L.new(env.outputs[0], mix.inputs[1])
L.new(sky.outputs[0], mix.inputs[2])
L.new(mix.outputs[0], node("ShaderNodeOutputWorld", 245, 35).inputs["Surface"])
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
scene.render.filepath = "//renders/LS012_"
scene.render.fps = 1
scene.view_settings.view_transform = "AgX"
scene.view_settings.look = "AgX - Medium High Contrast"
scene.view_settings.exposure = 0.18
scene.render.film_transparent = False
b.context.preferences.filepaths.save_version = 0
for screen in D.screens:
    for area in screen.areas:
        if area.type != "VIEW_3D":
            continue
        space = area.spaces.active
        space.clip_end = 800
        space.overlay.show_overlays = False
        space.shading.color_type = "MATERIAL"
        space.shading.light = "STUDIO"
        space.shading.show_cavity = True
        space.region_3d.view_perspective = "CAMERA"
        space.region_3d.view_camera_zoom = 8
        space.region_3d.view_location = tuple(pose.translation)
        space.region_3d.view_distance = 32
b.context.view_layer.update()
if (ROOT / "README.md").exists():
    D.texts.new("说明与参考资料.md").write((ROOT / "README.md").read_text(encoding="utf8"))
D.texts.new("生成信息.json").write(json.dumps(stats, ensure_ascii=False, indent=2))
(out / (mode + ".json")).write_text(json.dumps(stats, indent=2, ensure_ascii=False), encoding="utf8")
b.ops.wm.save_as_mainfile(filepath=str(target), compress=True)
if "--glb" in args and mode != "before":
    flat = {}
    for ob in scene.objects:
        ob.select_set(ob.name.startswith("LS-012"))
        if ob.type != "MESH" or not ob.select_get():
            continue
        for idx, ma in enumerate(ob.data.materials):
            key = ma.name
            if key not in flat:
                flat[key] = materials.material(key, custom, simple=True)
            ob.data.materials[idx] = flat[key]
    root.matrix_world = Matrix.Identity(4)
    b.context.view_layer.update()
    options = dict(
        export_format="GLB",
        export_cameras=False,
        export_lights=False,
        export_apply=False,
        export_animations=False,
    )
    b.ops.export_scene.gltf(filepath=str(out / (mode + ".glb")), use_selection=True, **options)

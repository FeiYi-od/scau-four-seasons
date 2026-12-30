# SPDX-License-Identifier: GPL-3.0-only
"""Build LS-013 with removable landscape. Run Blender in background."""

import argparse
import json
import sys
from math import radians
from pathlib import Path

import bpy as b
from mathutils import Matrix, Vector

ROOT = Path(__file__).resolve().parent
sys.dont_write_bytecode = True
sys.path[:0] = [str(ROOT), str(ROOT.parent / "house14")]

import foliage
import house15
import materials
import site15
from geometry import Geometry

if (
    not b.app.background
    or b.data.filepath
    or "--disable-autoexec" not in sys.argv
    or "--factory-startup" not in sys.argv
):
    raise RuntimeError(
        "Run in a disposable Blender background process with --factory-startup --disable-autoexec"
    )
parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("directory", type=Path)
parser.add_argument("--before", type=Path, help="read-only R74.4 master or isolated site.blend")
args = parser.parse_args(sys.argv[sys.argv.index("--") + 1 :])
out = args.directory.resolve()
out.mkdir(parents=True, exist_ok=True)
mode = "before" if args.before else "candidate"
target = out / (mode + ".blend")
for file in (target, target.with_suffix(".json")):
    if file.exists():
        raise FileExistsError(file)
b.ops.wm.read_factory_settings(use_empty=True)
scene = b.context.scene
scene.name = "华农 · 十五号楼 · " + mode
scene.unit_settings.system = "METRIC"
scene.unit_settings.length_unit = "METERS"
X, Y, PAD = -730.496, -88.794, 3.734295849984557
Z = PAD + 0.48
ANGLE = radians(-0.68451239)
pose = Matrix.Translation((X, Y, Z)) @ Matrix.Rotation(ANGLE, 4, "Z")
scene["provenance"] = (
    "© OpenStreetMap contributors | ODbL 1.0 | https://www.openstreetmap.org/copyright | scau-wushan 062da711"
)
scene["notes"] = "LS-013. Append only LS-013, never SITE or CAM. Ground studies are illustrative."
scene["mode"] = mode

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
        house15.palette(g)
        site15.build(g)
    else:
        house15.build(g)
    stats[code] = g.inspect()
    if stats[code]["degenerate"]:
        raise ValueError(stats[code])
    custom.update(g.colors)
    group = collection(code + " · " + title)
    root = D.objects.new(code + " · 中心", None)
    root.empty_display_size = 0.45
    root.empty_display_type = "PLAIN_AXES"
    root.matrix_world = pose
    root["reference_way"] = "383469181"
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
            mod.width = 0.004
            mod.segments = 4
            mod.limit_method = "ANGLE"
            mod.harden_normals = True
    if code == "SITE":
        stats[code]["leaf_instances"] = foliage.plant(root, g.crowns, mats)
    print(code, stats[code], flush=True)
    return root


if args.before:
    old = args.before.resolve(strict=True)
    names = ("教学科研楼 ｜ 383469181", "屋面25 ｜ 教学科研楼 ｜ 383469181", "检修层 ｜ 383469181")
    with D.libraries.load(str(old), link=False) as (src, dst):
        if not set(names) <= set(src.objects):
            raise ValueError("Missing LS-013 source objects in " + str(old))
        dst.objects = list(names)
    ref = collection("REF · 383469181")
    for ob in dst.objects:
        ref.objects.link(ob)
    b.context.view_layer.update()
    oldroot = D.objects[names[0]]
    if (oldroot.matrix_world.translation - Vector((X, Y, PAD))).length > 0.003 or any(
        o.parent != oldroot for o in dst.objects[1:]
    ):
        raise ValueError("Unexpected R74.4 parent or location for way 383469181")
    stats["reference"] = {o.name: [list(row) for row in o.matrix_world] for o in dst.objects}
else:
    root = build_group("LS-013", "十五号楼")
    stats["pose"] = [list(row) for row in pose]
build_group("SITE", "独立展示环境")
rig = collection("CAM · 日照与机位")
anchor = D.objects.new("CAM · 中心", None)
rig.objects.link(anchor)
anchor.matrix_world = pose


def camera(key, name, pos, target, lens, shift=0, ortho=None):
    cam = D.cameras.new(key)
    cam["view"] = name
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


main = camera("Overview", "西北全景", (-38.4, 22.79, 4.86), (-3.9, 1.13, 4.86), 25, 0.046)
camera("Match", "西望东", (-50, 18.95, -0.155), (0.0, 14.36, 1.86), 30.2)
camera("Side", "门廊", (41.1, 8.93, 1.53), (15.21, 1.05, 6.6), 23, 0.01)
camera("Detail", "15 号楼牌", (-31.21, 5.81, -0.22), (-17.8, 1.2, 1.99), 26, 0.022)
camera("Slope", "东望西", (40, 17.4, 1.919), (0, 14.9, 3.34), 32)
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
env.inputs[0].default_value = (0.78, 0.86, 1, 1)
env.inputs[1].default_value = 1.07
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
scene.render.resolution_x = 3840
scene.render.resolution_y = 2160
scene.render.resolution_percentage = 100
scene.render.image_settings.file_format = "PNG"
scene.render.image_settings.color_mode = "RGB"
scene.render.filepath = "//renders/LS013_"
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

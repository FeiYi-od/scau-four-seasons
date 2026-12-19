# SPDX-License-Identifier: GPL-3.0-only
"""Run with blender --factory-startup -b --disable-autoexec --python-exit-code 1 -P build.py -- OUTPUT_DIR
The generator never modifies an open Blender project and never starts a render.
"""

from pathlib import Path
import sys, math, json
import bpy as b
from mathutils import Vector, Matrix

ROOT = Path(__file__).resolve().parent
sys.path.insert(0, str(ROOT))
import materials, house13, house12, landscape, foliage
from geometry import Geometry
from math import radians

args = sys.argv[sys.argv.index("--") + 1 :]
out = Path(args[0]).resolve()
out.mkdir(exist_ok=True, parents=True)
target = out / "Hongze-North.blend"
if not b.app.background or b.data.filepath or "--factory-startup" not in sys.argv:
    raise RuntimeError("Use a fresh background session.")
for filename in ("Hongze-North.blend", "Hongze-North.glb", "LS-010.glb", "LS-011.glb", "geometry.json"):
    if (out / filename).exists():
        raise FileExistsError(out / filename)
b.ops.wm.read_factory_settings(use_empty=True)
scene = b.context.scene
scene.name = "华农 · 洪泽湖北岸"
scene.unit_settings.system = "METRIC"
scene.unit_settings.length_unit = "METERS"
scene["project_origin_xy"] = [-655.928, -158.55]
scene["provenance"] = (
    "© OpenStreetMap contributors | ODbL 1.0 | https://www.openstreetmap.org/copyright | scau-four-seasons 6c6653c"
)
scene["notes"] = (
    "Z=0 provisional. Local scene only. Rear elevations, heights and landscape inferred. See README."
)
D = b.data


def collection(title, parent=None):
    group = D.collections.new(title)
    (parent or scene.collection).children.link(group)
    return group


mats = {}
custom = {}
stats = {}


def sign(g):
    # 13 in white enamel. Separate solid strokes, no external fonts.
    for pts in [
        [(-0.146, 0.067), (-0.102, 0.116), (-0.102, -0.116)],
        [(-0.147, -0.116), (-0.056, -0.116)],
        [
            (0.009, 0.066),
            (0.031, 0.108),
            (0.09, 0.118),
            (0.132, 0.097),
            (0.143, 0.067),
            (0.136, 0.035),
            (0.101, 0.005),
            (0.063, 0.005),
        ],
        [
            (0.093, 0.004),
            (0.133, -0.012),
            (0.15, -0.064),
            (0.125, -0.108),
            (0.079, -0.121),
            (0.028, -0.113),
            (0.006, -0.072),
        ],
    ]:
        for (x, z), (u, w) in zip(pts, pts[1:]):
            g.rod(
                "NumberText",
                "ivory",
                (11.28 + x, -4.522, 4.84 + z),
                (11.28 + u, -4.522, 4.84 + w),
                0.014,
                8,
            )


def build_group(module, code, title, x, y, angle, way):
    g = Geometry()
    if code == "SITE":
        g.crowns = []
    module.build(g)
    if module == house13:
        sign(g)
    stats[code] = g.inspect()
    if stats[code]["degenerate"]:
        raise ValueError(stats[code])
    custom.update(g.colors)
    group = collection(code + " · " + title)
    root = D.objects.new(code + " · 中心", None)
    root.empty_display_size = 0.45
    root.empty_display_type = "PLAIN_AXES"
    root.location = (x, y, 0)
    root.rotation_euler[2] = angle
    root["way" if code != "SITE" else "lake_way"] = str(way)
    root["local_to_campus_m"] = [x - 655.928, y - 158.55]
    group.objects.link(root)
    if code == "SITE":
        for k in list(g.buffers):
            if k[0] in ("TreeSpray", "TreeCrown"):
                del g.buffers[k]
        stats[code] = g.inspect()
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
            and key
            in ("brick", "granite", "stair", "plaster", "red", "stone", "ivory", "wood", "wood_dark")
            and len(f) < 680
            and "Number" not in part
        ):
            mod = obj.modifiers.new("轻微倒角", "BEVEL")
            mod.width = 0.011 if key in ("brick", "granite", "stair", "stone") else 0.005
            mod.segments = 4
            mod.limit_method = "ANGLE"
            mod.harden_normals = True
    if code == "SITE":
        stats[code]["leaf_instances"] = foliage.plant(root, g.crowns, mats)
    print(code, stats[code], flush=True)
    return root


build_group(house13, "LS-011", "13 号楼 · 校友之家", 0, 0, math.atan2(-0.321, 26.655), 857432476)
build_group(
    house12, "LS-010", "12 号楼 · 体育教研部", -49.224, -1.883, math.atan2(-0.243, 22.897), 383469184
)
build_group(landscape, "SITE", "湖岸 · 植栽与铺装", 0, 0, 0, 205382436)
rig = collection("CAM · 日照与机位")


def camera(key, name, pos, target, lens, shift=0, ortho=None):
    cam = D.cameras.new(key + " · " + name)
    ob = D.objects.new(cam.name, cam)
    rig.objects.link(ob)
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


main = camera("01", "13号楼 · 临湖正面", (0.38, -33, 3.20), (0, -1, 3.20), 31, 0.059)
camera("02", "12号楼 · 临湖正面", (-47.9, -36.7, 3.55), (-49.2, -1.9, 3.55), 34, 0.080)
camera("03", "两楼 · 由湖面向北", (-21, -72, 21), (-24.2, -3.5, 3.5), 26)
camera("04", "13号楼 · 门廊近景", (5.9, -18.7, 3.05), (-0.35, -4.4, 3.12), 42, 0.035)
camera("05", "13号楼 · 东南斜看", (17.4, -30.4, 11.1), (0, -0.8, 4.54), 33)
camera("06", "12号楼 · 西南斜看", (-69.5, -39.5, 12.9), (-49.2, -2, 5.85), 38)
camera("07", "13号楼 · 按照片初设", (0.66, -22.52, 1.62), (0, -2, 4.47), 26)
camera("08", "两楼 · 总平面", (-24.5, -10, 100), (-24.5, -10, 0), 45, ortho=93)
camera("09", "湖畔 · 全景", (-25.7, -90.5, 34), (-24.6, -19, 2.1), 30)
scene.frame_start = 1
scene.frame_end = 9
for cam in sorted((ob for ob in rig.objects if ob.type == "CAMERA"), key=lambda ob: ob.name):
    marker = scene.timeline_markers.new(cam.name, frame=int(cam.name[:2]))
    marker.camera = cam
scene.frame_set(1)
scene.camera = main
sun = D.lights.new("暖阳 · 南偏西", "SUN")
sun.energy = 3.6
sun.color = (1, 0.851, 0.688)
sun.angle = radians(3.1)
light = D.objects.new("暖阳", sun)
rig.objects.link(light)
light.location = (-14, -22, 25)
light.rotation_euler = Vector((0.54, 0.81, -0.91)).to_track_quat("-Z", "Y").to_euler()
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
scene.render.filepath = "//renders/Hongze_"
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
        space.region_3d.view_location = (0, 0, 4)
        space.region_3d.view_distance = 32
b.context.view_layer.update()
if (ROOT / "README.md").exists():
    D.texts.new("说明与参考资料.md").write((ROOT / "README.md").read_text(encoding="utf8"))
D.texts.new("生成信息.json").write(json.dumps(stats, ensure_ascii=False, indent=2))
(out / "geometry.json").write_text(json.dumps(stats, indent=2, ensure_ascii=False), encoding="utf8")
b.ops.wm.save_as_mainfile(filepath=str(target), compress=True)
if "--glb" in args:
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
    )
    b.ops.export_scene.gltf(filepath=str(out / "Hongze-North.glb"), **options)
    for code in ("LS-011", "LS-010"):
        root = next(ob for ob in scene.objects if ob.type == "EMPTY" and ob.name.startswith(code))
        matrix = root.matrix_world.copy()
        root.matrix_world = Matrix.Identity(4)
        for ob in scene.objects:
            ob.select_set(ob.name.startswith(code))
        b.context.view_layer.update()
        b.ops.export_scene.gltf(filepath=str(out / (code + ".glb")), use_selection=True, **options)
        root.matrix_world = matrix

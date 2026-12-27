# SPDX-License-Identifier: GPL-3.0-only
"""Render and save the QN-006 entrance study without desktop interaction."""

import argparse
import json
import sys
from math import cos, sin
from pathlib import Path

import bpy
from mathutils import Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
import court
import entrance
import hall
import posters
import shops
import signage
import stairs
from common import group, obj, setfont

if not bpy.app.background:
    raise RuntimeError("Use blender --background")
p = argparse.ArgumentParser()
p.add_argument("out", type=Path)
p.add_argument("--views", default="")
p.add_argument("--width", type=int, default=7680)
p.add_argument("--samples", type=int, default=192)
p.add_argument("--optix", action="store_true")
p.add_argument("--font", type=Path)
p.add_argument("--posters", type=Path, help="Optional local print crops")
p.add_argument("--preview", action="store_true")
a = p.parse_args(sys.argv[sys.argv.index("--") + 1 :])
out = a.out.resolve()
out.mkdir(exist_ok=True, parents=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
s = bpy.context.scene
s.name = "荷园 · 正门至中庭"
s.unit_settings.system = "METRIC"
s.render.engine = "CYCLES"
s.render.resolution_x = a.width
s.render.resolution_y = round(a.width * 9 / 16)
s.render.resolution_percentage = 100
s.render.image_settings.file_format = "PNG"
s.render.image_settings.color_mode = "RGB"
s.render.image_settings.compression = 15
s.view_settings.view_transform = "AgX"
s.view_settings.look = "AgX - Medium High Contrast"
s.view_settings.exposure = 0.54
c = s.cycles
if a.optix:
    pref = bpy.context.preferences.addons["cycles"].preferences
    pref.compute_device_type = "OPTIX"
    pref.refresh_devices()
    for item in pref.devices:
        item.use = item.type == "OPTIX"
    devices = [item.name for item in pref.devices if item.use]
    print("OPTIX", devices, flush=True)
    if not devices:
        raise RuntimeError("OptiX unavailable")
    c.device = "GPU"
c.samples = a.samples
c.use_adaptive_sampling = True
c.adaptive_threshold = 0.015 if a.width > 3000 else 0.065
c.adaptive_min_samples = min(14, a.samples)
c.use_denoising = True
c.denoiser = "OPENIMAGEDENOISE"
c.denoising_use_gpu = a.optix
c.denoising_input_passes = "RGB_ALBEDO_NORMAL"
c.max_bounces = 9
c.diffuse_bounces = 4
c.glossy_bounces = 3
c.transparent_max_bounces = 11
c.pixel_filter_type = "BLACKMAN_HARRIS"
c.filter_width = 1.28
c.sample_clamp_indirect = 3.8
c.use_auto_tile = False
setfont(a.font)
posters.configure(a.posters)
world = bpy.data.worlds.new("薄云")
s.world = world
world.use_nodes = True
t = world.node_tree
N = t.nodes.new
L = t.links.new
noise = N("ShaderNodeTexNoise")
noise.inputs["Scale"].default_value = 3.5
noise.inputs["Detail"].default_value = 7.0
coord = N("ShaderNodeTexCoord")
L(coord.outputs["Generated"], noise.inputs[0])
ramp = N("ShaderNodeValToRGB")
for e, pos, color in zip(
    ramp.color_ramp.elements,
    (0.35, 0.645),
    ((0.48, 0.69, 0.99, 1), (1.0, 0.99, 0.95, 1)),
):
    e.position = pos
    e.color = color
L(noise.outputs[0], ramp.inputs[0])
bg = t.nodes.get("Background")
L(ramp.outputs[0], bg.inputs[0])
bg.inputs[1].default_value = 1.53
group("80  |  薄云下的天光")
data = bpy.data.lights.new("柔光", "SUN")
data.energy = 2.32
data.angle = 0.56
data.color = (1, 0.94, 0.84)
sun = obj("斜向日光", data)
sun.rotation_euler = (0.73, 0.23, -0.24)
entrance.build()
for name, mod in [
    ("05  |  荷园题字与餐牌", signage),
    ("06  |  室外平台", court),
    ("10  |  中庭", hall),
    ("13  |  中庭七跑楼梯", stairs),
    ("14  |  门厅服务铺位", shops),
]:
    group(name)
    print("BUILD", name, flush=True)
    mod.build()
# All lettering is already geometry. Do not retain the local typeface path.
for font in list(bpy.data.fonts):
    if font.filepath:
        bpy.data.fonts.remove(font)
group("82  |  录像对照机位")
# Pose in metres, yaw from +Y, pitch and roll in radians, full-frame equivalent lens.
views = {
    "005": (-0.18, -12.42, 1.54, 0.012, 0.181, 0, 20.3),
    "006": (0.68, -10.50, 1.56, -0.136, -0.002, -0.004, 18.10),
    "000": (-0.46, -7.89, 1.633, 0.731, 0.193, 0.009, 15.77),
    "002": (0.15, -9.04, 1.67, 0.246, 0.754, -0.11, 16.22),
    "010": (0.604, -5.523, 1.316, 0.008, -0.0656, -0.0014, 16.11),
    "015": (0.305, 0.62, 1.19, -0.023, -0.162, -0.006, 16.61),
    "018": (0.406, 3.484, 1.528, -0.1, 0.011, 0.007, 17.2135),
    "022": (-0.85, 6.05, 1.72, -0.173, 0.754, -0.04, 14.25),
    "028": (0.14, 5.31, 1.57, -0.37, -0.13, -0.047, 16.53),
    "628": (-4.24, -6.62, 1.60, -1.91, 0.12, -0.012, 16.4),
    "878": (-6.57, -9.28, 1.40, 1.47, -0.029, -0.01, 15.2),
}
cams = {}
for num, values in views.items():
    x, y, z, yaw, pitch, roll, lens = values
    cam = bpy.data.cameras.new(num)
    cam.sensor_width = 36
    cam.lens = lens
    cam.clip_start = 0.035
    cam.clip_end = 250
    ob = obj("正门全景 · 补充机位" if num == "005" else "录像 " + num + " s", cam)
    ob.location = (x, y, z)
    ob.rotation_euler = (
        Vector((sin(yaw) * cos(pitch), cos(yaw) * cos(pitch), sin(pitch)))
        .to_track_quat("-Z", "Y")
        .to_euler()
    )
    ob.rotation_euler.rotate_axis("Z", roll)
    ob["video_second"] = -1 if num == "005" else int(num)
    s.timeline_markers.new(ob.name, frame=int(num) + 1).camera = ob
    cams[num] = ob
if a.posters:
    s["poster_count"] = len(posters.QUADS)
s.frame_end = 880
s.frame_set(7)
s.camera = cams["006"]
s["scope"] = (
    "QN-006 | 205491391 | local | 00:00–00:33 · 02:25–02:41 · 10:12–10:35 · 14:30–14:50"
)
print("OBJECTS", len(bpy.data.objects), flush=True)
if not a.preview:
    bpy.context.view_layer.update()
    bpy.ops.wm.save_as_mainfile(filepath=str(out / "heyuan.blend"), compress=True)
    (out / "cameras.json").write_text(json.dumps(views, indent=2), encoding="utf8")
for num in filter(None, a.views.split(",")):
    s.frame_set(int(num) + 1)
    s.camera = cams[num]
    s.render.filepath = str(out / ("heyuan-" + num + ".png"))
    print("START", num, a.width, a.samples, flush=True)
    bpy.ops.render.render(write_still=True)

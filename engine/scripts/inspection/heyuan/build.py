# SPDX-License-Identifier: GPL-3.0-only
"""Render and save the QN-006 entrance study without desktop interaction."""

import argparse
import json
import sys
from math import atan2, cos, hypot, sin
from pathlib import Path

import bpy
from mathutils import Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
import court
import entrance
import escape
import hall
import lobby
import lower_dining
import outer_yard
import posters
import second_gate
import shops
import signage
import stairs
import third_dining
import wings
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
p.add_argument(
    "--screen", type=Path, help="Optional local PNG to fit on the atrium LED display"
)
p.add_argument("--preview", action="store_true")
a = p.parse_args(sys.argv[sys.argv.index("--") + 1 :])
out = a.out.resolve()
out.mkdir(exist_ok=True, parents=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
s = bpy.context.scene
s.name = "荷园 · 三层餐厅与双入口"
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
c.adaptive_threshold = (
    0.026 if a.width >= 11000 else (0.015 if a.width > 3000 else 0.065)
)
c.adaptive_min_samples = min(16, a.samples)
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
c.use_auto_tile = a.width >= 11000
if c.use_auto_tile:
    c.tile_size = 2048
    c.denoising_use_gpu = False
if a.width >= 7680:
    s.render.image_settings.color_depth = "16"
setfont(a.font)
posters.configure(a.posters, a.screen)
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
    ("15  |  外翼", wings),
    ("16  |  另一面入口", second_gate),
    ("18  |  应急通道", escape),
    ("21  |  首层与二层", lower_dining),
    ("22  |  展廊与留样", lobby),
    ("41  |  三层", third_dining),
    ("60  |  弧形厅至后场", outer_yard),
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
# These are model inspection poses, not camera solves at exact video seconds.
extra = {
    "111": ("中庭大屏", (0.02, 7.93, 3.59), (0, 14.0, 5.58), 36),
    "112": ("楼梯餐牌全景", (0.03, 16.28, 4.4), (0, 19.43, 4.38), 13.8),
    "113": ("饮品档全景", (-0.1, 5.2, 2.65), (5.2, 5.2, 2.65), 24),
    "205": ("粉面与自选档", (-10.07, 20.96, 1.68), (-9.97, 23.8, 2.04), 9.85),
    "206": ("消火栓与管线", (-13.65, 13.97, 1.478), (-14.7, 15.62, 1.075), 28),
    "207": ("调料与餐具台", (20.73, 19.05, 1.45), (23.1, 18.38, 1.02), 33),
    "101": ("另一面入口", (49.95, 32.1, 1.74), (40.65, 35.38, 2.69), 20),
    "103": ("临路高檐", (59.1, 33.9, 3.34), (41.35, 34.76, 7.83), 19),
    "104": ("饮食风采", (32.23, 29.12, 1.66), (33.48, 37.8, 1.59), 16.6),
    "105": ("食品留样", (34.53, 32.25, 1.47), (37.38, 31.54, 1.22), 30),
    "106": ("麻辣烫与冷柜", (33.14, 33.1, 1.63), (37.17, 29.56, 1.47), 20),
    "107": ("17、18 号窗口", (35.33, 32.68, 1.53), (36.34, 27.1, 1.58), 21),
    "108": ("展墙与公示栏", (37.05, 34.45, 1.6), (30.27, 34.93, 1.73), 20),
    "110": ("临路台阶与停车", (43.38, 35.26, 1.65), (54.72, 34.62, 0.16), 20),
    "109": ("麻辣烫灯箱", (35.62, 31.93, 1.86), (36.64, 27.46, 2.299), 22),
    "201": ("一楼转角档口", (15.15, 15.7, 1.59), (20.2, 22.62, 1.41), 20),
    "202": ("弧厅餐桌", (-19.14, 13.18, 1.49), (-9, 23.45, 1.44), 20),
    "203": ("后排餐区", (-8, 34, 1.65), (-4, 43, 1.5), 22),
    "204": ("早餐取餐台", (18.1, 19.25, 1.53), (23.85, 17.03, 1.48), 21),
    "208": ("卷边餐盘与取餐口", (22.31, 17.98, 1.47), (23.8, 16.37, 1.01), 42),
    "307": ("消防箱与结算台", (12.82, 6.32, 10.92), (13.79, 8.15, 10.568), 18.3),
    "211": ("二楼售餐", (28.2, 26.1, 6.47), (24, 22.6, 6.46), 21),
    "212": ("二楼餐厅", (32.88, 17.1, 6.43), (32.88, 32, 6.23), 18),
    "213": ("小份菜与热煲菜", (26.55, 23.6, 6.61), (24, 22.05, 7.11), 22),
    "215": ("荷花灯箱与菜图", (26.92, 31.43, 6.6), (24.0, 32.3, 7.06), 17),
    "214": ("绿椅与桌面", (32.79, 20.61, 6.13), (30.8, 21.31, 5.36), 22),
    "301": ("三楼小炒", (0.85, 37.2, 11.2), (-6.2, 40.4, 11.22), 21),
    "302": ("木桌餐厅", (13, 18.03, 11.19), (26, 16.66, 11.15), 18),
    "303": ("收餐台", (-19.12, 17.38, 11.25), (-20.12, 24.48, 10.98), 18),
    "304": ("屏风与临窗座", (20.23, 25.11, 11.23), (28.98, 34.71, 11.08), 21),
    "305": ("特色汤饭", (-1.97, 36.56, 11.23), (-3.41, 40.09, 11.58), 26),
    "306": ("曲木餐椅", (-19.137, 17.627, 10.765), (-20.389, 18.899, 10.163), 19.7),
    "308": ("木桌桌贴", (-13.964, 18.128, 10.773), (-13.834, 18.545, 10.362), 42),
    "309": ("双拼餐桌", (-15.2505, 17.078, 11.148), (-15.081, 18.747, 10.361), 16.25),
    "401": ("三楼安全出口", (17.29, 23.92, 11.16), (18.11, 26.82, 10.96), 25),
    "402": ("楼梯间下行", (18.44, 27.42, 11.11), (18.14, 33.17, 7.77), 17),
    "403": ("一楼小门", (34.05, 34.1, 1.62), (35.2, 38.84, 1.25), 19),
    "404": ("下行至室外", (35.13, 39.21, 1.56), (35.23, 44.3, -1.01), 17),
    "405": ("宣传廊", (11.49, 26.61, 11.23), (13.55, 31.04, 11.28), 19),
    "604": ("后场双门", (-35.16, 50.67, 1.68), (-30.4, 51.19, 1.47), 22),
    "601": ("弧面幕墙", (-39, 4, 3.1), (-25, 19, 5.4), 21),
    "602": ("后场雨棚", (-42, 30, 2.4), (-31, 43, 3.6), 21),
    "603": ("车棚通道", (-33.68, 39.4, 1.62), (-34.45, 49.5, 1.57), 18),
}
for key, (_, pos, target, focal) in extra.items():
    dx, dy, dz = (a2 - a1 for a1, a2 in zip(pos, target))
    views[key] = (*pos, atan2(dx, dy), atan2(dz, hypot(dx, dy)), 0, focal)
cams = {}
for num, values in views.items():
    x, y, z, yaw, pitch, roll, lens = values
    cam = bpy.data.cameras.new(num)
    cam.sensor_width = 36
    cam.lens = lens
    cam.clip_start = 0.035
    cam.clip_end = 250
    ob = obj(
        extra[num][0]
        if num in extra
        else ("正门全景 · 补充机位" if num == "005" else "录像 " + num + " s"),
        cam,
    )
    ob.location = (x, y, z)
    ob.rotation_euler = (
        Vector((sin(yaw) * cos(pitch), cos(yaw) * cos(pitch), sin(pitch)))
        .to_track_quat("-Z", "Y")
        .to_euler()
    )
    ob.rotation_euler.rotate_axis("Z", roll)
    ob["video_second"] = -1 if num == "005" or num in extra else int(num)
    s.timeline_markers.new(ob.name, frame=int(num) + 1).camera = ob
    cams[num] = ob
if a.posters or a.screen:
    s["poster_count"] = len(posters.loaded)
s.frame_end = 880
s.frame_set(7)
s.camera = cams["006"]
s["scope"] = (
    "QN-006 | 205491391 | local | 00:00–15:21 • sampled • two entrances and three floors"
)
print("OBJECTS", len(bpy.data.objects), flush=True)
if not a.preview:
    bpy.context.view_layer.update()
    bpy.ops.wm.save_as_mainfile(filepath=str(out / "heyuan.blend"), compress=True)
    (out / "tour.json").write_text(
        # The viewer already has aspect-aware versions of these views at #12–13.
        json.dumps(
            {k: v for k, v in extra.items() if k not in ("112", "113")},
            ensure_ascii=False,
        ),
        encoding="utf8",
    )
    (out / "cameras.json").write_text(json.dumps(views, indent=2), encoding="utf8")
for num in filter(None, a.views.split(",")):
    s.frame_set(int(num) + 1)
    s.camera = cams[num]
    s.render.filepath = str(out / ("heyuan-" + num + ".png"))
    print("START", num, a.width, a.samples, flush=True)
    bpy.ops.render.render(write_still=True)

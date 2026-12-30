# SPDX-License-Identifier: GPL-3.0-only
"""Compare the same LS-013 candidate before/after fitting to the R74.4 site_patch reference crop."""

import argparse
import sys
from pathlib import Path

import bpy
from mathutils import Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
sys.dont_write_bytecode = True
import fit

if bpy.data.filepath or not bpy.app.background or "--disable-autoexec" not in sys.argv:
    raise RuntimeError("Use a fresh background session with autoexec disabled")
cli = argparse.ArgumentParser(description=__doc__)
cli.add_argument("crop", type=Path)
cli.add_argument("candidate", type=Path)
cli.add_argument("fitted", type=Path)
cli.add_argument("out", type=Path)
cli.add_argument("--trees", type=Path, help="Optional separate LS-013 collection from R74.4")
cli.add_argument("--optix", action="store_true")
args = cli.parse_args(sys.argv[sys.argv.index("--") + 1 :])
args.out.mkdir(parents=True, exist_ok=False)
views = {
    "west": ((-27.35, 3.48, -0.29), (-18.08, -0.46, 0.77), 28),
    "east": ((26.43, 3.93, 1.35), (18.08, -0.73, 1.28), 29),
    "overview": ((-35.8, 23.8, 17.0), (-2.6, 1.14, 4.9), 26),
}


def render(before):
    bpy.ops.wm.open_mainfile(
        filepath=str((args.crop if before else args.fitted).resolve()), load_ui=False, use_scripts=False
    )
    s = bpy.context.scene
    if not s.objects.get("参照 " + fit.DSM):
        raise ValueError("Provide a site_patch reference crop only")
    with bpy.data.libraries.load(str(args.candidate.resolve()), link=False) as (src, dst):
        dst.collections = ["CAM · 日照与机位"] + ([fit.GROUP] if before else [])
        dst.worlds = ["岭南 · 晴午"]
    for group in dst.collections:
        s.collection.children.link(group)
    s.world = dst.worlds[0]
    if before:
        for item in fit.SITE["original"]:
            s.objects[item["name"]].hide_render = True
    if args.trees:
        with bpy.data.libraries.load(str(args.trees.resolve()), link=False) as (src, dst):
            dst.collections = ["LS-013 · 实际植被"]
        s.collection.children.link(dst.collections[0])
    # The site_patch crop contains triangulated reference positions but no finishes.
    for group in s.collection.children_recursive:
        if "参照" in group.name:
            group.hide_render = False
    for obj in s.objects:
        if not obj.name.startswith(("参照 ", "LS-013 | ")):
            continue
        name = obj.name.removeprefix("参照 ").removeprefix("LS-013 | ")
        if name.startswith(("世界", "体积")) or name.endswith("空气"):
            continue
        obj.hide_render = False
        if obj.data.materials:
            continue
        mat = bpy.data.materials.new("Preview " + name)
        rgb = (0.31, 0.30, 0.26)
        if name == fit.DSM:
            rgb = (0.083, 0.128, 0.037)
        elif name == fit.ROAD:
            rgb = (0.085, 0.082, 0.078)
        elif name == "中心虚线":
            rgb = (0.82, 0.65, 0.36)
        elif name == "行道路灯":
            rgb = (0.075, 0.082, 0.098)
        elif name == fit.APRON:
            rgb = (0.40, 0.38, 0.33)
        elif name == fit.VERGE:
            rgb = (0.25, 0.244, 0.22)
        mat.diffuse_color = (*rgb, 1)
        if not mat.node_tree:
            mat.use_nodes = True
        shader = mat.node_tree.nodes["Principled BSDF"]
        shader.inputs["Base Color"].default_value = (*rgb, 1)
        shader.inputs["Roughness"].default_value = 0.88
        obj.data.materials.append(mat)
    s.render.engine = "CYCLES"
    s.cycles.samples = 16
    s.cycles.max_bounces = 4
    s.cycles.use_denoising = True
    if args.optix:
        prefs = bpy.context.preferences.addons["cycles"].preferences
        prefs.compute_device_type = "OPTIX"
        prefs.refresh_devices()
        for d in prefs.devices:
            d.use = d.type == "OPTIX"
        assert any(d.use for d in prefs.devices)
        s.cycles.device = "GPU"
        s.cycles.denoiser = "OPTIX"
    s.render.resolution_x = 1920
    s.render.resolution_y = 1080
    s.render.resolution_percentage = 100
    s.render.image_settings.file_format = "PNG"
    s.render.image_settings.color_mode = "RGB"
    s.view_settings.view_transform = "AgX"
    s.view_settings.look = "AgX - Medium High Contrast"
    s.view_settings.exposure = 0.18
    cam = s.objects["Detail"]
    s.camera = cam
    for key, (position, target, lens) in views.items():
        if before and key != "west":
            continue
        cam.location = position
        cam.rotation_euler = (Vector(target) - Vector(position)).to_track_quat("-Z", "Y").to_euler()
        cam.data.lens = lens
        cam.data.shift_y = 0.0
        s.render.filepath = str((args.out / (("before-" if before else "") + key + ".png")).resolve())
        bpy.ops.render.render(write_still=True)


render(True)
render(False)

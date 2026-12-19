# SPDX-License-Identifier: GPL-3.0-only
"""泰山 TS-008（东区运动场西看台 / 主席台，OSM 205495150）独立与本地小场景复建入口。

用法（在仓库根目录运行）：
  1. 空场景独立复建：
     blender --factory-startup -b --python-exit-code 1 -P src/districts/taishan/weststand/build.py -- review/weststand/standalone --overwrite
  2. 装入本地分区小场景（隐藏旧版平顶通用看台 `泰山 · 西看台`，保留真实地形/跑道/高杆灯/篮球场/华快/树木）：
     blender --factory-startup -b --python-exit-code 1 -P src/districts/taishan/weststand/build.py -- --context review/weststand/local_scene.blend --out review/weststand/weststand_in_context.blend --overwrite
"""
from __future__ import annotations
import argparse
import sys
from pathlib import Path
import bpy
from mathutils import Vector

HERE = Path(__file__).resolve().parent
if str(HERE) not in sys.path:
    sys.path.insert(0, str(HERE))

import config as C
import materials
import bowl
import canopy
from geom import Builder, local_matrix
import verify as verify_mod

ROOT_COL_NAME = "TS08 · 东区运动场西看台"


def _add_camera(col: bpy.types.Collection, key: str, eye, target, lens: float):
    cam_data = bpy.data.cameras.new(f"Cam_{key}")
    cam_data.lens = lens
    cam_data.sensor_width = 36.0
    cam_data.clip_start = 0.1
    cam_data.clip_end = 1500.0
    cam_obj = bpy.data.objects.new(f"Cam_{key}", cam_data)
    col.objects.link(cam_obj)
    cam_obj.location = Vector(eye)
    direction = Vector(target) - Vector(eye)
    cam_obj.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()
    return cam_obj


def _add_colonnade_lights(col: bpy.types.Collection):
    """底层架空柱廊与主席台退台柔和吸顶灯（在强日照下展现廊内结构纵深与门窗质感）。"""
    wm = local_matrix()
    for idx, lv in enumerate((-32.0, -16.0, 0.0, 16.0, 32.0)):
        ld = bpy.data.lights.new(f"TS08 · 柱廊柔光_{idx}", "AREA")
        ld.shape = "RECTANGLE"
        ld.size = 2.0
        ld.size_y = 8.0
        ld.energy = 110.0
        ld.color = (1.0, 0.96, 0.90)
        lo = bpy.data.objects.new(f"TS08 · 柱廊柔光_{idx}", ld)
        lo.location = wm @ Vector((-2.2, lv, C.COL_CLEAR_H - 0.12))
        lo.rotation_euler = (0.0, 0.0, C.YAW)
        col.objects.link(lo)


def _hide_old_stand_objects():
    col_old = bpy.data.collections.get("02 · 旧版东区西看台")
    if col_old is not None:
        col_old.hide_viewport = True
        col_old.hide_render = True
        for ob in col_old.objects:
            ob.hide_viewport = True
            ob.hide_render = True
    for ob in bpy.data.objects:
        if ob.name.startswith("泰山 · 西看台"):
            ob.hide_viewport = True
            ob.hide_render = True


def install_geometry(parent: bpy.types.Collection) -> bpy.types.Collection:
    """Attach only the architecture, detailing and local lights to parent."""
    root = bpy.data.collections.new(ROOT_COL_NAME)
    parent.children.link(root)

    palette = materials.build_palette()
    builder = Builder(root, palette)
    bowl.build_bowl(builder)
    canopy.build_canopy(builder)
    builder.finalize()

    light_col = bpy.data.collections.new("07 · 底层柱廊补光")
    root.children.link(light_col)
    _add_colonnade_lights(light_col)

    return root


def build_into_current_scene(hide_old: bool = True) -> bpy.types.Collection:
    scene = bpy.context.scene
    old_new = bpy.data.collections.get(ROOT_COL_NAME)
    if old_new is not None:
        for ob in list(old_new.all_objects):
            bpy.data.objects.remove(ob, do_unlink=True)
        for ch in list(old_new.children):
            bpy.data.collections.remove(ch)
        bpy.data.collections.remove(old_new)

    if hide_old:
        _hide_old_stand_objects()

    root = install_geometry(scene.collection)

    cam_col = bpy.data.collections.new("08 · TS08 核验机位")
    root.children.link(cam_col)
    for key, (eye, target, lens) in C.CAMERAS.items():
        _add_camera(cam_col, key, eye, target, lens)
    scene.camera = bpy.data.objects.get("Cam_se_aerial")

    print(f"Built TS-008 weststand: {len([o for o in root.all_objects if o.type == 'MESH'])} mesh objects", flush=True)
    return root


def _setup_standalone_studio(scene: bpy.types.Scene):
    scene.world = bpy.data.worlds.new("TS_WestStand_Sky")
    if scene.world.node_tree is None:
        scene.world.use_nodes = True
    nt = scene.world.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputWorld")
    bg = nt.nodes.new("ShaderNodeBackground")
    sky = nt.nodes.new("ShaderNodeTexSky")
    sky.sky_type = "MULTIPLE_SCATTERING"
    sky.sun_elevation = 0.65
    sky.sun_rotation = 2.05
    sky.air_density = 1.15
    bg.inputs["Strength"].default_value = 0.48
    nt.links.new(sky.outputs["Color"], bg.inputs["Color"])
    nt.links.new(bg.outputs["Background"], out.inputs["Surface"])

    sun_d = bpy.data.lights.new("Sun", "SUN")
    sun_d.energy = 3.2
    sun_d.angle = 0.025
    sun_o = bpy.data.objects.new("Sun", sun_d)
    sun_o.rotation_euler = (0.65, 0.28, -2.00)
    scene.collection.objects.link(sun_o)

    scene.render.engine = "CYCLES"
    scene.cycles.samples = 32
    scene.cycles.use_denoising = True
    scene.view_settings.view_transform = "AgX"
    scene.view_settings.look = "AgX - Medium High Contrast"
    scene.view_settings.exposure = -1.10


def main():
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    ap = argparse.ArgumentParser()
    ap.add_argument("out_dir", nargs="?", help="独立空场景输出目录")
    ap.add_argument("--context", type=Path, help="本地分区小场景 .blend 路径")
    ap.add_argument("--out", type=Path, help="装配后输出 .blend 路径")
    ap.add_argument("--overwrite", action="store_true", help="允许覆盖已有输出 .blend")
    args = ap.parse_args(argv)

    if args.context:
        bpy.ops.wm.open_mainfile(filepath=str(args.context.resolve()))
        target = (args.out or args.context.parent / "weststand_in_context.blend").resolve()
    else:
        if not args.out_dir:
            raise SystemExit("请指定输出目录，或传 --context <local_scene.blend> --out <out.blend>")
        out_dir = Path(args.out_dir).resolve()
        out_dir.mkdir(parents=True, exist_ok=True)
        target = out_dir / "taishan-weststand.blend"
        bpy.ops.wm.read_factory_settings(use_empty=True)
        _setup_standalone_studio(bpy.context.scene)

    if target.exists() and not args.overwrite:
        raise FileExistsError(f"目标文件已存在（加 --overwrite 可覆盖）: {target}")

    root = build_into_current_scene(hide_old=True)
    bpy.context.view_layer.update()

    report = verify_mod.run_checks(root, check_terrain=bool(args.context))
    print("VERIFY OK:", report, flush=True)

    target.parent.mkdir(parents=True, exist_ok=True)
    bpy.ops.wm.save_as_mainfile(filepath=str(target), compress=True)
    print("SAVED", target, flush=True)


if __name__ == "__main__":
    main()

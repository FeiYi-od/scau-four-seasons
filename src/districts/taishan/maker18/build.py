# SPDX-License-Identifier: GPL-3.0-only
"""泰山 TS-012（泰山区 18 栋 · 创新创业学院 / 创客空间，轮廓 205502513）独立与小场景复建入口。

用法（在仓库根目录运行）：
  1. 空场景独立复建：
     blender --factory-startup -b --python-exit-code 1 -P src/districts/taishan/maker18/build.py -- review/maker18/standalone
  2. 装入本地分区小场景（隐藏旧版 205502513 通用体，保留真实地形/道路/邻楼/既有车与树）：
     blender --factory-startup -b --python-exit-code 1 -P src/districts/taishan/maker18/build.py -- --context review/maker18/local_scene.blend --out review/maker18/maker18_in_context.blend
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
import shell
import signage
from geom import Builder
import verify as verify_mod


def _add_camera(scene: bpy.types.Scene, col: bpy.types.Collection, key: str, eye, target, lens: float):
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


def _add_lobby_lights(col: bpy.types.Collection):
    """门厅室内暖白柔和面光（透过玻璃大门展现真实迎宾层次，室外日光下不喧宾夺主）。"""
    from geom import local_matrix
    wm = local_matrix()
    for idx, (lu, lv, lz, sx, sy, energy) in enumerate([
        (2.2, C.ENTRY_VC, 3.85, 2.2, 3.6, 120.0),
        (4.8, C.ENTRY_VC, 3.85, 2.0, 3.6, 140.0),
        (-1.1, C.ENTRY_VC, C.CANOPY_SOFFIT_Z - 0.08, 1.4, 4.4, 55.0),
    ]):
        ld = bpy.data.lights.new(f"TS18 · 门厅柔光_{idx}", "AREA")
        ld.shape = "RECTANGLE"
        ld.size = sx
        ld.size_y = sy
        ld.energy = energy
        ld.color = (1.0, 0.96, 0.89)
        lo = bpy.data.objects.new(f"TS18 · 门厅柔光_{idx}", ld)
        lo.location = wm @ Vector((lu, lv, lz))
        lo.rotation_euler = (0.0, 0.0, C.YAW)
        col.objects.link(lo)


def install_geometry(parent: bpy.types.Collection) -> bpy.types.Collection:
    """Attach only the architecture, detailing and local lights to parent."""
    root = bpy.data.collections.new("TS18 · 创新创业学院与创客空间")
    parent.children.link(root)

    palette = materials.build_palette()
    builder = Builder(root, palette)
    shell.build_architecture(builder)
    signage.build_signage_and_props(builder)
    builder.finalize()

    light_col = bpy.data.collections.new("08 · 门厅室内灯光")
    root.children.link(light_col)
    _add_lobby_lights(light_col)

    return root


def build_into_current_scene(hide_old: bool = True) -> bpy.types.Collection:
    scene = bpy.context.scene
    # 如果已有旧的 TS-012 新建集合则先清理，保证幂等
    old_new = bpy.data.collections.get("TS18 · 创新创业学院与创客空间")
    if old_new is not None:
        for ob in list(old_new.all_objects):
            bpy.data.objects.remove(ob, do_unlink=True)
        bpy.data.collections.remove(old_new)

    if hide_old:
        col_old = bpy.data.collections.get("02 · 旧版205502513")
        if col_old is not None:
            col_old.hide_viewport = True
            col_old.hide_render = True
            for ob in col_old.objects:
                ob.hide_viewport = True
                ob.hide_render = True
        for name in (
            "教学科研楼 ｜ 205502513",
            "屋面25 ｜ 教学科研楼 ｜ 205502513",
            "检修层 ｜ 205502513",
            "窗内24 / 遮光与内衬 · 教学科研楼 ｜ 205502513",
        ):
            ob = bpy.data.objects.get(name)
            if ob is not None:
                ob.hide_viewport = True
                ob.hide_render = True

    root = install_geometry(scene.collection)

    cam_col = bpy.data.collections.get("09 · TS18 核验机位")
    if cam_col is not None:
        for ob in list(cam_col.objects):
            bpy.data.objects.remove(ob, do_unlink=True)
        bpy.data.collections.remove(cam_col)
    cam_col = bpy.data.collections.new("09 · TS18 核验机位")
    root.children.link(cam_col)
    for key, (eye, target, lens) in C.CAMERAS.items():
        _add_camera(scene, cam_col, key, eye, target, lens)
    scene.camera = bpy.data.objects.get("Cam_front_clear")

    print(f"Built TS-012 maker18: {len([o for o in root.all_objects if o.type == 'MESH'])} mesh objects", flush=True)
    return root


def _setup_standalone_studio(scene: bpy.types.Scene):
    scene.world = bpy.data.worlds.new("TS18_Sky")
    if scene.world.node_tree is None:
        scene.world.use_nodes = True
    nt = scene.world.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputWorld")
    bg = nt.nodes.new("ShaderNodeBackground")
    sky = nt.nodes.new("ShaderNodeTexSky")
    sky.sky_type = "MULTIPLE_SCATTERING"
    sky.sun_elevation = 0.56
    sky.sun_rotation = 2.35
    sky.air_density = 1.15
    bg.inputs["Strength"].default_value = 0.45
    nt.links.new(sky.outputs["Color"], bg.inputs["Color"])
    nt.links.new(bg.outputs["Background"], out.inputs["Surface"])

    sun_d = bpy.data.lights.new("Sun", "SUN")
    sun_d.energy = 3.2
    sun_d.angle = 0.03
    sun_o = bpy.data.objects.new("Sun", sun_d)
    sun_o.rotation_euler = (0.72, 0.28, -2.15)
    scene.collection.objects.link(sun_o)

    scene.render.engine = "CYCLES"
    scene.cycles.samples = 32
    scene.cycles.use_denoising = True
    scene.view_settings.view_transform = "AgX"
    scene.view_settings.look = "AgX - Medium High Contrast"
    scene.view_settings.exposure = 0.0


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
        target = (args.out or args.context.parent / "maker18_in_context.blend").resolve()
    else:
        if not args.out_dir:
            raise SystemExit("请指定输出目录，或传 --context <local_scene.blend> --out <out.blend>")
        out_dir = Path(args.out_dir).resolve()
        out_dir.mkdir(parents=True, exist_ok=True)
        target = out_dir / "taishan-maker18.blend"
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

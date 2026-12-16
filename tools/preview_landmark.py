# SPDX-License-Identifier: GPL-3.0-only
"""从当前源码单独生成一处地标，保留校园平面坐标，地坪为 0 米。
blender --factory-startup -P tools/preview_landmark.py -- exhibit
blender --factory-startup -b --python-exit-code 1 -P tools/preview_landmark.py -- exhibit --out exhibit.blend
"""
import argparse
import json
import sys
from pathlib import Path
from tempfile import TemporaryDirectory

import bpy
from mathutils import Vector

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src/campus/landmarks"))
import landmarks as lm

BUILDERS = {
    "geo": lm.five, "exhibit": lm.museum, "aud": lm.hall,
    "star": lm.observatory, "chime": lm.bell, "pool": lm.fountain,
    "science": lm.science, "chem": lambda g: lm.college(g, "chem"),
    "agro": lambda g: lm.college(g, "agro"),
}


def main():
    if "--" not in sys.argv or "--factory-startup" not in sys.argv[:sys.argv.index("--")]:
        raise RuntimeError(__doc__)
    if bpy.data.filepath or bpy.data.is_dirty:
        raise RuntimeError("请从全新 Blender 进程启动，保留已打开的工程。")
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawTextHelpFormatter)
    parser.add_argument("site", choices=BUILDERS, help="\n".join(
        f"{key} {lm.SITES[key][0]}" for key in BUILDERS))
    parser.add_argument("--out", type=Path, help="另存为新的 .blend 文件")
    args = parser.parse_args(sys.argv[sys.argv.index("--") + 1:])
    out = args.out.absolute() if args.out else None
    if out and (out.suffix != ".blend" or out.exists() or out.is_symlink()):
        parser.error("--out 仅接受尚不存在的 .blend 文件路径")

    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    name, osm, *_ = lm.SITES[args.site]
    group = bpy.data.collections.new(name)
    scene.collection.children.link(group)
    BUILDERS[args.site](group)
    bpy.context.view_layer.update()
    meshes = [obj for obj in group.all_objects if obj.type == "MESH"]
    if not meshes or any(not obj.data.polygons for obj in meshes):
        raise RuntimeError(f"{name} 缺少有效网格")

    lo, hi = Vector((float("inf"),) * 3), Vector((-float("inf"),) * 3)
    for obj in meshes:
        world = obj.matrix_world
        for vertex in obj.data.vertices:
            point = world @ vertex.co
            for i in range(3):
                lo[i] = min(lo[i], point[i])
                hi[i] = max(hi[i], point[i])
    print(json.dumps(dict(site=args.site, name=name, osm=osm, meshes=len(meshes),
                          triangles=sum(len(obj.data.loop_triangles) for obj in meshes),
                          bounds_m=[[round(n, 4) for n in v] for v in (lo, hi)]),
                     ensure_ascii=False, allow_nan=False))

    # Frame the building without moving it away from its campus coordinates.
    for area in bpy.context.screen.areas:
        if area.type == "VIEW_3D":
            view = area.spaces.active.region_3d
            view.view_location = (lo + hi) / 2
            view.view_distance = (hi - lo).length * 1.5
            view.view_rotation = Vector((-.4, 1, -.4)).to_track_quat("-Z", "Y")
    if out:
        out.parent.mkdir(parents=True, exist_ok=True)
        with TemporaryDirectory(dir=out.parent) as temp:
            saved = Path(temp) / "preview.blend"
            bpy.ops.wm.save_as_mainfile(filepath=str(saved), copy=True)
            out.hardlink_to(saved)  # Atomic, fails if another process created out.
        print("已保存", out)


if __name__ == "__main__":
    main()

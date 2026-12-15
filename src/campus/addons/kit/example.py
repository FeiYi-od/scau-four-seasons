# SPDX-License-Identifier: GPL-3.0-only
"""用空场景生成独立的窗边课桌小景。运行方法见 kit/__init__.py。"""

import argparse
import sys
from pathlib import Path
import bpy


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--out", type=Path, required=True)
    parser.add_argument("--preview", action="store_true")
    args = parser.parse_args(sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else [])
    dest = args.out.expanduser().resolve()
    dest.mkdir(parents=True, exist_ok=True)
    path = dest / "Wushan-Kit.blend"
    if path.exists() or (args.preview and path.with_suffix(".png").exists()):
        parser.error("同名文件已存在，请换一个输出目录。")
    if not bpy.app.background or bpy.data.filepath:
        parser.error("请在新的 Blender 后台进程运行本示例。")
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sys.dont_write_bytecode = True
    sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
    from kit import forms as f, finish60, props, topiary

    s = bpy.context.scene
    s.name = "五山来信 · 课间"
    s.unit_settings.system = "METRIC"
    room = f.group(s.collection, "窗边")
    g = f.G(room, "榉木桌面和钢架")
    g.pill((0, 0, 0.728), (1.18, 0.57, 0.044), 0.028, finish60.mat("beech"), n=8)
    g.box((0, 0, 0.68), (1.07, 0.48, 0.05), "sash")
    for x in (-0.5, 0.5):
        for y in (-0.19, 0.19):
            g.tube((x, y, 0.02), (x, y, 0.68), 0.024, "sash", n=20)
            g.tube((x, y, 0), (x, y, 0.035), 0.026, "rubber", n=20)
    g.commit(0.0015)
    g = f.G(room, "笔记本与水杯")
    props.pad(g, (-0.12, -0.025, 0.75), -0.24, size=0.218)
    props.cup(g, (0.225, 0.11, 0.75))
    g.commit(0.0004)
    g = f.G(room, "窗台与铺装")
    g.slab(0, 0, 8, 8, -0.1, 0, "floor")
    g.box((0, 0.63, 0.37), (6, 0.2, 0.74), "shell")
    g.box((0, 0.63, 0.765), (6, 0.32, 0.05), "stone")
    for x in (-1.0, 0.35, 1.7):
        g.box((x, 0.64, 1.65), (0.046, 0.06, 1.72), "sash")
    g.box((0, 0.64, 0.81), (6, 0.06, 0.04), "sash")
    g.commit(0.003)
    g = f.G(room, "亚麻帘")
    props.curtain(g, (-1.55, 0.38, 0), (1, 0, 0), (0, 1, 0), 0.93, 2.4, bottom=0.05, m="linen")
    g.commit()
    garden = f.group(s.collection, "窗外绿篱")
    shrubs = topiary.hedgerow(
        garden, f.matrix((0, 1.3, 0)), [(i * 0.33, 0, 0) for i in range(-6, 7)], "黄杨", h=1.35, types=3
    )
    assert len(shrubs) == 13 and len({o.data for o in shrubs}) <= 3
    rig = f.group(s.collection, "光与机位")
    identity = f.matrix((0, 0, 0))
    f.area(rig, identity, "窗光", (-1, 1.55, 3.3), (0, 0, 0.7), (1.0, 0.86, 0.7), 210, 1.7)
    f.area(rig, identity, "柔光", (0, -2, 2.4), (0, 0, 0.7), (0.78, 0.89, 1.0), 55, 2.8)
    s.world = bpy.data.worlds.new("天空")
    s.world.color = (0.39, 0.49, 0.62)
    s.camera = f.cam(
        s, f.pose(identity, (0.84, -1.28, 1.4), (0, 0.015, 0.78), 48, "课间", stop=5.6), rig
    )
    s.render.engine = "CYCLES"
    s.cycles.samples = 10
    s.cycles.use_denoising = True
    s.render.resolution_x, s.render.resolution_y = 900, 600
    s.render.resolution_percentage = 100
    s.render.filepath = "//Wushan-Kit.png"
    s.view_settings.look = "AgX - Medium High Contrast"
    assert not bpy.data.libraries and not any(i.filepath for i in bpy.data.images)
    bpy.ops.wm.save_as_mainfile(filepath=str(path), compress=True)
    if args.preview:
        bpy.ops.render.render(write_still=True)


if __name__ == "__main__":
    main()

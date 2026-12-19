# SPDX-License-Identifier: GPL-3.0-only
"""在已有金杯的展馆副本上调整抛光与反射灯，保留后续阶段的几何和机位。"""

import argparse
import sys
from pathlib import Path

import bpy
from mathutils import Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
from trophy import SAMPLE, body  # noqa: E402

PREFIX = "金杯 · "


def tune_material(mat, color, roughness, spread=0, anisotropy=0):
    mat.diffuse_color = (*color, 1)
    mat.roughness = roughness
    nodes = mat.node_tree.nodes
    inputs = next(n for n in nodes if n.type == "BSDF_PRINCIPLED").inputs
    inputs["Base Color"].default_value = mat.diffuse_color
    inputs["Roughness"].default_value = roughness
    if spread:
        limits = next(n for n in nodes if n.type == "MAP_RANGE")
        limits.inputs["To Min"].default_value = roughness - spread
        limits.inputs["To Max"].default_value = roughness + spread
        inputs["Anisotropic"].default_value = anisotropy


def retune(scene, sample_only=False):
    if scene.get("金杯分区抛光") or PREFIX + "亮金腰带" in bpy.data.materials:
        raise ValueError("已经有抛光腰带，请从未处理的柔光版或后续整馆版开始")
    roots = [scene.objects[f"奖杯 {i:02}"] for i in ([SAMPLE] if sample_only else range(1, 14))]
    parts = [obj for root in roots for obj in root.children]
    metal = [o for o in parts if o.name.endswith(("杯身", "双耳", "杯盖"))]
    if any(o.data.users != 1 for o in metal):
        raise ValueError("需使用分件编辑版，杯身、双耳与盖子不应共享网格")
    finish = {
        "旋压金": ((.98, .674, .188), .193, .042, .17),
        "缎金": ((.96, .657, .208), .242, .05, .25),
        "抛光收边": ((.99, .753, .34), .145),
    }
    tuned = {}
    for label, params in finish.items():
        base = bpy.data.materials[PREFIX + label]
        mat = base.copy() if sample_only else base
        if sample_only:
            for obj in metal:
                for slot in obj.material_slots:
                    if slot.material == base:
                        slot.material = mat
        tune_material(mat, *params)
        tuned[label] = mat

    gold, bright = tuned["旋压金"], tuned["抛光收边"]
    band = gold.copy()
    band.name = PREFIX + "亮金腰带"
    tune_material(band, (.99, .703, .214), .168, .048, .18)
    for root in roots:
        children = {o.name.rsplit(" · ", 1)[-1]: o for o in root.children}
        bowl = children["杯身"]
        # 旧杯口的最大半径为剖面基准半径的 1.025 倍，杯底到杯口为 q。
        if len(bowl.data.polygons) != 27520 or tuple(bowl.scale) != (1, 1, 1):
            raise ValueError(f"{bowl.name} 已有形体改动，请使用原柔光版尺寸")
        body(bowl, bowl.dimensions.z, bowl.dimensions.x / 2.05, gold, bright,
             tuned["缎金"], 16 if "杯盖" in children else 12, band)

    adjust_lights(metal, sample_only)
    scene["金杯分区抛光"] = "12 号试样" if sample_only else "13 座"


def adjust_lights(metal, sample_only):
    lights = bpy.data.collections["奖杯 · 反射灯"]
    all_metal = bpy.data.collections.new("奖杯 · 抛光面")
    for obj in metal:
        all_metal.objects.link(obj)
    center = Vector((3.93, 1.443, .785))

    def panel(label, pos, power, width, height, tint, shape="ELLIPSE", target=None, aim=center):
        name = PREFIX + label
        light = lights.objects.get(name)
        if light is None or sample_only:
            if light:
                members = light.light_linking.receiver_collection.objects
                for obj in metal:
                    if obj.name in members:
                        members.unlink(obj)
            light = bpy.data.objects.new(name, bpy.data.lights.new(name, "AREA"))
            lights.objects.link(light)
            light.light_linking.receiver_collection = target or all_metal
        light.location = pos
        light.rotation_euler = (Vector(aim) - light.location).to_track_quat("-Z", "Y").to_euler()
        light.data.shape = shape
        light.data.size, light.data.size_y = width, height
        light.data.energy, light.data.color = power, tint

    # 主光由错位的窄条和椭圆面组成，保留一个清晰边缘，另一侧缓慢衰减。
    panel("左柔光", (3.03, .57, .91), 4.6, .78, 1.8, (.93, .97, 1))
    panel("左侧条光", (3.26, .51, .81), 5.65, .122, 1.56, (.94, .97, 1), "RECTANGLE")
    panel("右轮廓", (4.86, 1.11, .91), 3.35, .113, 1.41, (1, .95, .84))
    panel("顶沿", (4.07, 1.725, 1.7), 2.68, 1.56, .228, (1, .96, .91))
    panel("正面柔光", (3.92, .388, .71), .48, 1.49, 1.54, (.95, .99, 1))
    panel("杯腹掠光", (3.958, .98, .196), .72, .235, .55, (1, .91, .78))

    # 分开控制包装盒和红台面在两排杯腹上的颜色。保留环境色与压纹间的暗部。
    for front, label, y, z, power in (
        (True, "前排下反光", 1.17, .442, .092),
        (False, "后排下反光", 1.49, .675, .095),
    ):
        receivers = [o for o in metal if o.name.endswith("杯身") and (o.parent.location.y < 1.5) == front]
        if receivers:
            row = bpy.data.collections.new("奖杯 · " + label)
            for o in receivers:
                row.objects.link(o)
            panel(label, (3.96, y, z), power, 1.83, .185, (1, .812, .58),
                  target=row, aim=(3.96, y + .14, z + .21))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--out", required=True, type=Path, help="新的 Blender 工程路径")
    parser.add_argument("--sample-only", action="store_true", help="仅修改 12 号，供试样")
    args = parser.parse_args(sys.argv[sys.argv.index("--") + 1:])
    dst = args.out.resolve()
    if dst.suffix.lower() != ".blend" or dst.exists():
        parser.error("请指定未使用的 .blend 路径")
    scene = bpy.context.scene
    if scene.frame_end < 36 or not all(f"奖杯 {i:02}" in scene.objects for i in range(1, 14)):
        parser.error("需要已生成金杯柔光版的启林 37 工程")
    retune(scene, args.sample_only)
    scene.frame_set(36)
    scene.camera = next(m.camera for m in scene.timeline_markers if m.frame == 36 and m.camera)
    bpy.ops.object.select_all(action="DESELECT")
    root = scene.objects[f"奖杯 {SAMPLE:02}"]
    root.select_set(True)
    bpy.context.view_layer.objects.active = root
    for area in bpy.context.screen.areas:
        if area.type == "VIEW_3D":
            space = area.spaces.active
            space.camera = scene.camera
            space.region_3d.view_perspective = "CAMERA"
            space.region_3d.view_camera_zoom = 18
            space.shading.use_scene_lights_render = True
            space.shading.use_scene_world_render = True
            space.overlay.show_overlays = False
    guide = bpy.data.texts["启林37 · 编辑说明.txt"]
    guide.from_string(
        f"启林 37 · 金杯分区抛光 · {scene['金杯分区抛光']}\n"
        "当前默认第 36 帧。Z 选渲染查看金属高光，F12 输出 4K。32 整排，34 杯盖，35 斜视。\n"
        "杯身直壁、压纹、盖面和收边各用不同抛光度。整杯移动请选择底座。\n"
        "「奖杯 · 反射灯」中左侧条光控制主亮带，前排与后排下反光独立控制台面反色。\n"
        "下方为历次版本说明，默认帧和灯光以当前版本为准。\n\n" + guide.as_string()
    )
    guide.cursor_set(0)
    dst.parent.mkdir(parents=True, exist_ok=True)
    bpy.context.view_layer.update()
    bpy.ops.wm.save_as_mainfile(filepath=str(dst), compress=True)


if __name__ == "__main__":
    main()

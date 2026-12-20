# SPDX-License-Identifier: GPL-3.0-only
"""同一剖切标高、同一正交相机比较两个版本。仅操作后台进程中的临时场景。"""

from pathlib import Path
import bpy
import bmesh
from mathutils import Vector

if not bpy.app.background or not bpy.data.filepath:
    raise SystemExit("请使用 Blender 后台打开独立楼栋或六人间副本")
scene = bpy.context.scene
out = Path(bpy.data.filepath).parent
furnished = "HS17_measured_skirting_gap_m" in scene
cut = 7.312 + 1.676
# 只保留三层框架、阳台设施、室内模块以及地面内院。
remove = []
kept = []
for ob in scene.objects:
    if ob.type == "EMPTY" or (ob.type == "LIGHT" and ob.data.type == "SUN"):
        continue
    scope = ob.get("scope", "")
    if ob.type != "MESH" or not (
        scope.endswith("/3F")
        or ob.get("bay", "")[3:5] == "3F"
        or (ob.name.startswith("HS17 ") and "/3F/" in ob.name)
        or scope == "场地/内院"
        or (ob.name.startswith("HS_StairRest_") and ob.name.endswith("_3"))
    ):
        remove.append(ob)
        continue
    for mod in ob.modifiers:
        mod.show_render = False
    z = [(ob.matrix_world @ Vector(p)).z for p in ob.bound_box]
    if min(z) > cut:
        remove.append(ob)
    elif max(z) > cut:
        kept.append(ob)
bpy.data.batch_remove(ids=remove)
bpy.data.orphans_purge(do_recursive=True)
# 对同一局部高度的重复实例只切一次。
cache = {}
for ob in kept:
    matrix = ob.matrix_world
    normal = matrix.to_3x3().transposed() @ Vector((0, 0, 1))
    point = matrix.inverted() @ Vector((0, 0, cut))
    height = point.dot(normal) / normal.length_squared
    key = (ob.data.name, tuple(normal), round(height, 5))
    if key not in cache:
        me = ob.data.copy()
        bm = bmesh.new()
        bm.from_mesh(me)
        bmesh.ops.remove_doubles(bm, verts=list(bm.verts), dist=0.000008)
        split = bmesh.ops.bisect_plane(
            bm,
            geom=[*bm.verts, *bm.edges, *bm.faces],
            plane_co=normal * height,
            plane_no=normal.normalized(),
            dist=0.000002,
            clear_outer=True,
        )
        edges = [
            e
            for e in split["geom_cut"]
            if isinstance(e, bmesh.types.BMEdge) and e.is_valid and e.is_boundary
        ]
        if edges:
            bmesh.ops.holes_fill(bm, edges=edges, sides=0)
        bm.to_mesh(me)
        bm.free()
        me.update()
        cache[key] = me
    ob.data = cache[key]
cam = bpy.data.objects.new("Section", bpy.data.cameras.new("Section"))
scene.collection.objects.link(cam)
cam.data.type = "ORTHO"
cam.data.clip_end = 300
scene.camera = cam
scene.view_settings.exposure = -0.32
scene.render.image_settings.file_format = "JPEG"
scene.render.image_settings.quality = 91
scene.render.use_stamp = False
scene.render.use_stamp_filename = False
scene.render.use_stamp_hostname = False


def shot(name, center, offset, span, w, h):
    cam.location = Vector(center) + Vector(offset)
    cam.rotation_euler = (
        (0, 0, 0) if offset[1] == 0 else (-Vector(offset)).to_track_quat("-Z", "Y").to_euler()
    )
    cam.data.ortho_scale = span
    scene.render.resolution_x = w
    scene.render.resolution_y = h
    scene.render.filepath = str(out / (name + ".jpg"))
    bpy.ops.render.render(write_still=True)


shot("six-after" if furnished else "six-before", (57, -6.5, 7.312), (0, -20, 100), 18.6, 1400, 1160)
if furnished:
    shot("six-plan", (51, 8, 7.312), (0, 0, 100), 104, 2496, 1152)

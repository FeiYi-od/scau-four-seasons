# SPDX-License-Identifier: GPL-3.0-only
import json
import sys

import bpy
from mathutils import Vector


def build(L, group, S, root, views):
    group("09  日照和相机")
    w = bpy.data.worlds.new("岭南晴空")
    S.world = w
    w.use_nodes = True
    nt = w.node_tree
    sky = nt.nodes.new("ShaderNodeTexSky")
    sky.location = (-550, 100)
    if hasattr(sky, "sun_disc"):
        sky.sun_disc = False
    sky.sun_elevation = 0.76
    sky.sun_rotation = -0.56
    sky.altitude = 100
    nt.links.new(sky.outputs[0], nt.nodes.get("Background").inputs[0])
    nt.nodes.get("Background").inputs[1].default_value = 0.24
    d = bpy.data.lights.new("午后", "SUN")
    d.energy = 6
    d.angle = 0.067
    d.color = (1, 0.878, 0.716)
    o = bpy.data.objects.new("暖光", d)
    L.COL.objects.link(o)
    o.rotation_euler = Vector((0.53, 0.79, -1.18)).to_track_quat("-Z", "Y").to_euler()
    S.render.engine = "CYCLES"
    S.cycles.samples = 32
    S.cycles.max_bounces = 6
    S.cycles.transparent_max_bounces = 8
    S.cycles.use_denoising = True
    S.render.resolution_x = 2000
    S.render.resolution_y = 1180
    S.render.resolution_percentage = 100
    S.view_settings.view_transform = "AgX"
    S.view_settings.look = "AgX - Medium High Contrast"
    S.view_settings.exposure = -1.15

    for i, (key, (loc, at, lens, shift)) in enumerate(views.items()):
        d = bpy.data.cameras.new(key)
        d.lens = lens
        d.shift_y = shift
        d.clip_end = 2400
        d.clip_start = 0.045
        o = bpy.data.objects.new(key, d)
        o.location = loc
        L.COL.objects.link(o)
        o["slug"] = key
        o.rotation_euler = (Vector(at) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
        S.timeline_markers.new(key, frame=i + 1).camera = o
        if not i:
            S.camera = o
    S.frame_set(1)
    S.frame_end = len(views)
    (root / "views.json").write_text(json.dumps(views))

    save(root)


def save(root):
    # Some welded meshes in the courtyard kit contain duplicate faces.
    # Clean this assembled copy only, leaving the original kit intact.
    for me in bpy.data.meshes:
        if me.users and me.validate(clean_customdata=False):
            me.update()
            print("Cleaned", me.name, len(me.polygons))
    bpy.context.preferences.filepaths.save_version = 0
    bpy.ops.wm.save_as_mainfile(filepath=str(root / "Huashan.blend"), compress=True)
    if "--export" not in sys.argv:
        return
    for c in bpy.data.collections:
        c.hide_render = c.hide_viewport = False
        if c.name.startswith(("C2", "C3", "LY", "ALT", "AC")):
            for o in c.objects:
                o.name = c.name.split()[0] + "_" + o.name
    for m in bpy.data.materials:
        if not m.node_tree or not m.node_tree.nodes.get("Principled BSDF"):
            continue
        p = m.node_tree.nodes.get("Principled BSDF")
        for k in ["Base Color", "Normal"]:
            for lk in list(p.inputs[k].links):
                m.node_tree.links.remove(lk)
    bpy.ops.export_scene.gltf(
        filepath=str(root / "Huashan.glb"),
        export_format="GLB",
        export_animations=False,
        export_cameras=False,
        export_lights=False,
        export_apply=False,
        export_yup=True,
    )

# SPDX-License-Identifier: GPL-3.0-only
import json
import sys

import bpy
from mathutils import Vector


def build(L, group, S, root):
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
    views = {
        "front": ((0.06, -63.2, 1.59), (0, -16, 20.48), 20.41, -0.024),
        "street": ((-45, -79, 19.5), (-1, -8, 19.2), 25, 0.018),
        "detail": ((-0.15, -43, 1.59), (0, -25, 4.19), 36.5, 0.041),
        "roads": ((3.6, -92, 201), (-3, -18, 0), 34.2, 0),
        "aerial": ((69, -115, 84), (0, -9, 15), 33, 0),
        "gate": ((0.63, -50.12, 2.21), (0, -22, 4), 24, 0),
        "lobby": ((0.05, -19.43, 2.16), (0, -8.5, 2.22), 21, 0),
        "reading": ((-5.4, -2.71, 2.18), (0.4, 3.25, 2.07), 23, 0),
        "prelude": ((0.69, -18.7, 7.68), (0.64, -10, 7.79), 30, 0),
        "gallery": ((-5.42, -5.88, 7.71), (-0.61, 3.74, 8.11), 22.4, 0),
        "family": ((-1.75, -8.84, 7.69), (-1.41, 1, 7.94), 23, 0),
        "kapok": ((-2.14, -3.06, 7.64), (-4.51, 4.91, 8.06), 28, 0),
        "lecture": ((-5, -9.46, 35.84), (0, 8.5, 35.47), 25, 0),
    }
    for i, (key, (loc, at, lens, shift)) in enumerate(views.items()):
        d = bpy.data.cameras.new(key)
        d.lens = lens
        d.shift_y = shift
        d.clip_end = 900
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
    (root / "viewer" / "views.json").write_text(json.dumps(views))
    draft = "--draft" in sys.argv
    if draft:
        (root / "tmp").mkdir(exist_ok=True)
    bpy.ops.wm.save_as_mainfile(
        filepath=str(root / ("tmp/model.blend" if draft else "Tianhe.blend")), compress=True
    )
    if not draft:
        for c in bpy.data.collections:
            c.hide_render = False
            c.hide_viewport = False
            if c.name.startswith("EX"):
                for o in c.objects:
                    o.name = c.name.split()[0] + "_" + o.name
        for m in L.M.values():
            p = m.node_tree.nodes.get("Principled BSDF")
            for k in ["Base Color", "Normal"]:
                for lk in list(p.inputs[k].links):
                    m.node_tree.links.remove(lk)
        for ob in S.objects:
            for md in ob.modifiers:
                md.show_viewport = False
                md.show_render = False
        bpy.ops.export_scene.gltf(
            filepath=str(root / "Tianhe.glb"),
            export_format="GLB",
            export_animations=False,
            export_cameras=False,
            export_lights=False,
            export_apply=False,
            export_yup=True,
        )
        from pack_scene import pack

        pack(root / "Tianhe.glb")

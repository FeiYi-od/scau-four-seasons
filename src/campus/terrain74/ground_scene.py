# SPDX-License-Identifier: GPL-3.0-only
"""Build an editable study model of the terrain, roads and surface water."""
import json
import os
from pathlib import Path

import bpy
from mathutils import Vector
import numpy as np

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.name = "五山 · R74 地形与校道"
scene.unit_settings.system = "METRIC"
work = Path(os.environ["T"])
model = work / "model"


def group(name):
    collection = bpy.data.collections.new(name)
    scene.collection.children.link(collection)
    return collection


def finish(name, rgb):
    material = bpy.data.materials.new(name)
    material.diffuse_color = (*rgb, 1)
    material.roughness = .88
    shader = next(n for n in material.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    shader.inputs["Base Color"].default_value = material.diffuse_color
    shader.inputs["Roughness"].default_value = material.roughness
    return material


def build(collection, name, points, triangles, material, key):
    points = np.ascontiguousarray(points, dtype=np.float32)
    triangles = np.ascontiguousarray(triangles, dtype=np.int32)
    if not np.isfinite(points).all() or triangles.min() < 0 or triangles.max() >= len(points):
        raise ValueError(name)
    mesh = bpy.data.meshes.new(name)
    mesh.vertices.add(len(points))
    mesh.vertices.foreach_set("co", points.ravel())
    mesh.loops.add(triangles.size)
    mesh.loops.foreach_set("vertex_index", triangles.ravel())
    mesh.polygons.add(len(triangles))
    mesh.polygons.foreach_set("loop_start", np.arange(0, triangles.size, 3, dtype=np.int32))
    if key == "bed":
        mesh.polygons.foreach_set("use_smooth", np.ones(len(triangles), dtype=bool))
    mesh.materials.append(material)
    mesh.update(calc_edges=True)
    obj = bpy.data.objects.new(name, mesh)
    obj["R74"] = key
    collection.objects.link(obj)


ground = group("01 · 地形")
streets = group("02 · 校道与铺地")
bridges = group("03 · 桥隧和匝道")
water = group("04 · 水面")
soil = finish("山岗", (.29, .41, .25))
road = finish("车行", (.18, .19, .18))
walk = finish("慢行", (.78, .65, .43))
edge = finish("路缘", (.62, .59, .48))
deck = finish("高架", (.51, .24, .12))
lake = finish("水面", (.05, .32, .41))

z = np.load(model / "final.npz")["bed"]
rows, cols = z.shape
y, x = np.indices(z.shape, dtype=np.float32)
coords = np.column_stack([x.ravel() * 2 - 1779, 1269 - y.ravel() * 2, z.ravel()])
v = np.arange(z.size, dtype=np.int32).reshape(z.shape)[:-1, :-1].ravel()
faces = np.vstack([np.column_stack([v, v + cols, v + 1]),
                   np.column_stack([v + 1, v + cols, v + cols + 1])])
build(ground, "五山 · 2 米地形格网", coords, faces, soil, "bed")
sources = json.loads((work / "initial/map.json").read_text(encoding="utf-8"))
colors = {"drive": road, "foot": walk, "paving": walk, "verge": edge,
          "edrive": edge, "everge": edge, "efoot": edge}
for table in ("roads", "spans"):
    for name, key in json.loads((model / (table + ".json")).read_text(encoding="utf-8")).items():
        if table == "roads" and key not in colors:
            continue
        if key.startswith("river_"):
            collection, color = water, lake
        elif table == "spans":
            collection, color = bridges, deck
        else:
            collection, color = streets, colors[key]
        with np.load(model / (key + ".npz")) as data:
            triangles = data["t"] if "t" in data else np.load(work / "initial" / sources[name])["t"]
            build(collection, name, data["p"], triangles, color, key)
for file in sorted(model.glob("water-*.npz")):
    with np.load(file) as body:
        build(water, str(body["name"]), body["p"], body["t"], lake, file.stem)

camera = bpy.data.objects.new("五山全域", bpy.data.cameras.new("场地轴测"))
scene.collection.objects.link(camera)
scene.camera = camera
camera.location = (820, -2600, 3150)
camera.rotation_euler = (Vector((0, 130, 0)) - camera.location).to_track_quat("-Z", "Y").to_euler()
camera.data.type = "ORTHO"
camera.data.ortho_scale = 4400
camera.data.clip_end = 10000
scene.render.resolution_x = 1920
scene.render.resolution_y = 1280
scene.render.resolution_percentage = 100
scene.render.engine = "CYCLES"
scene.cycles.samples = 12
scene.cycles.use_denoising = True
scene.world = bpy.data.worlds.new("漫射天光")
background = next(n for n in scene.world.node_tree.nodes if n.type == "BACKGROUND")
background.inputs[0].default_value = (.88, .91, .96, 1)
light = bpy.data.objects.new("掠射光", bpy.data.lights.new("掠射光", "SUN"))
scene.collection.objects.link(light)
light.rotation_euler = Vector((3, 1, -1)).to_track_quat("-Z", "Y").to_euler()
light.data.energy = 4.2
light.data.angle = .08
for screen in bpy.data.screens:
    for area in screen.areas:
        if area.type == "VIEW_3D":
            view = area.spaces.active
            view.clip_end = 20000
            view.region_3d.view_distance = 3400
            view.region_3d.view_perspective = "CAMERA"
            view.overlay.show_overlays = False
            view.shading.color_type = "MATERIAL"
target = Path(os.environ["TARGET"])
if target.exists():
    raise FileExistsError(target)
bpy.ops.wm.save_as_mainfile(filepath=str(target), compress=True)

# SPDX-License-Identifier: GPL-3.0-only
"""Build the three sports halls, pedestrian decks and plaza from the campus generator."""
import sys
from math import radians
from pathlib import Path

import bpy
from mathutils import Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
from arena import gym


def main():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.name = "华农 · 综合体育馆"
    halls = gym.build(scene.collection)
    bpy.context.view_layer.update()
    points = [obj.matrix_world @ Vector(corner) for obj in halls.all_objects
              for corner in obj.bound_box]
    lo = Vector(tuple(min(p[i] for p in points) for i in range(3)))
    hi = Vector(tuple(max(p[i] for p in points) for i in range(3)))
    center = (lo + hi) / 2

    def add(data, location):
        obj = bpy.data.objects.new(data.name, data)
        scene.collection.objects.link(obj)
        obj.location = location
        return obj

    # Separate study floor for contact shadows. Append just the halls for the campus.
    bpy.ops.mesh.primitive_plane_add(size=1600, location=(center.x, center.y, lo.z - .03))
    floor = bpy.context.object
    floor.name = "展示地台 · 非校园地形"
    surface = bpy.data.materials.new("深青底")
    surface.diffuse_color = (.052, .105, .104, 1)
    shader = next(n for n in surface.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    shader.inputs["Base Color"].default_value = surface.diffuse_color
    shader.inputs["Roughness"].default_value = .89
    floor.data.materials.append(surface)
    floor.select_set(False)
    camera = add(bpy.data.cameras.new("三馆与树伞广场"), center + Vector((185, -510, 345)))
    camera.rotation_euler = (center - camera.location).to_track_quat("-Z", "Y").to_euler()
    camera.data.type = "ORTHO"
    camera.data.clip_end = 2000
    scene.camera = camera
    scene.render.resolution_x, scene.render.resolution_y = 1920, 1080
    scene.render.resolution_percentage = 100
    rotation = camera.rotation_euler.to_matrix().transposed()
    bounds = [rotation @ (p - center) for p in points]
    camera.data.ortho_scale = 2.24 * max(max(abs(p.x), abs(p.y) * 16 / 9) for p in bounds)
    scene.world = bpy.data.worlds.new("天光")
    background = next(n for n in scene.world.node_tree.nodes if n.type == "BACKGROUND")
    background.inputs[0].default_value = (.48, .59, .72, 1)
    background.inputs[1].default_value = .68
    sun = add(bpy.data.lights.new("斜阳", "SUN"), center + Vector((-130, -95, 146)))
    sun.rotation_euler = (center - sun.location).to_track_quat("-Z", "Y").to_euler()
    sun.data.energy = 3.3
    sun.data.angle = radians(1)
    sun.data.color = (1, .89, .74)
    scene.render.engine = "CYCLES"
    scene.cycles.samples = 48
    scene.cycles.use_denoising = True
    for screen in bpy.data.screens:
        for area in screen.areas:
            if area.type == "VIEW_3D":
                view = area.spaces.active
                view.clip_end = 3000
                view.region_3d.view_location = center
                view.region_3d.view_distance = camera.data.ortho_scale
                view.region_3d.view_perspective = "CAMERA"
                view.overlay.show_overlays = False


main()

# SPDX-License-Identifier: GPL-3.0-only
"""Draw matching inspection pairs from the two scenes. No changes are saved.
Crop the background to the neighbourhood. Omit vegetation instances in both
views for direct inspection of the model, not for an appearance sign-off.
"""
import json
from pathlib import Path
import sys

import bpy
from mathutils import Vector

D = bpy.data
out = Path(sys.argv[sys.argv.index('--') + 1])
out.mkdir(parents=True, exist_ok=True)
study = bpy.context.scene
manifest = json.loads(D.texts['R79 · 装配记录.json'].as_string())
base = D.scenes[manifest['base']]
assert study.name == '00 · R79 五山四区合景'
choices = sys.argv[sys.argv.index('--') + 2:] or [
    'ruting_0', 'archives_06_aerial_skylight_roof', 'ts_eastpool_se_aerial', 'q35_aerial247_cluster']
views = {v[0]: v for z in manifest['zones'].values() for v in z['views']}
shots = {v['id']: v['frame'] for v in manifest['shots']}
bounds = {}
# Blender lazily evaluates the inactive scene. Without this step old parented
# roofs can be tested against the origin and disappear from the comparison.
bpy.context.window.scene = base
base.frame_set(base.frame_current)
bpy.context.view_layer.update()
legacy = {name for z in manifest['zones'].values() for name in z['hidden'] + z.get('touched', [])}
for name in legacy:
    o = base.objects[name]
    assert not o.hide_render, name
bpy.context.window.scene = study
bpy.context.view_layer.update()


def include(o, pos):
    if o.hide_render or o.type not in ('MESH', 'CURVE', 'FONT', 'LIGHT'):
        return False
    if o.name in legacy and o.type == 'MESH' and len(o.data.polygons):
        return True
    if o.type == 'LIGHT' and o.data.type == 'SUN':
        return True
    if o.type == 'MESH' and not o.data.polygons:
        return False
    if o not in bounds:
        a, b = (Vector(o.bound_box[i]) for i in [0, 6])
        mat = o.matrix_world
        center = mat @ ((a + b) * .5)
        radius = (mat.to_3x3() @ (b - a)).length * .5
        bounds[o] = center, radius
    center, radius = bounds[o]
    return (center - pos).length < 147 + radius


def draw(source, name, cam, target, frame):
    path = (out / (name + '.png')).resolve()
    if path.exists():
        raise FileExistsError(path)
    scene = D.scenes.new('Geometry review')
    scene.world = study.world
    scene.view_settings.view_transform = study.view_settings.view_transform
    scene.view_settings.look = study.view_settings.look
    scene.view_settings.exposure = study.view_settings.exposure
    selected = D.collections.new('Inspection objects')
    for o in source.objects:
        if include(o, target):
            selected.objects.link(o)
    if source == base:
        for key in legacy:
            if len(base.objects[key].data.polygons):
                assert key in selected.objects
    scene.collection.children.link(selected)
    scene.collection.objects.link(cam)
    scene.camera = cam
    scene.frame_set(frame)
    render = scene.render
    render.engine = 'CYCLES'
    scene.cycles.samples = 6
    scene.cycles.device = 'CPU'
    scene.cycles.use_denoising = True
    scene.cycles.max_bounces = 4
    scene.cycles.seed = 79
    render.resolution_percentage = 100
    render.resolution_x = 720
    render.resolution_y = 450
    render.image_settings.file_format = 'PNG'
    render.image_settings.color_mode = 'RGB'
    render.filepath = str(path)
    render.use_stamp = False
    render.use_stamp_filename = False
    print('REVIEW', name, len(selected.objects), flush=True)
    bpy.ops.render.render(scene=scene.name, write_still=True)
    D.scenes.remove(scene)
    D.collections.remove(selected)


for key in choices:
    n = shots[key]
    study.frame_set(n)
    camera = study.camera
    assert camera['R79'] == key
    for src, suffix in [(study, 'after'), (base, 'before')]:
        draw(src, f'{n}-{suffix}', camera, Vector(views[key][3]), n)

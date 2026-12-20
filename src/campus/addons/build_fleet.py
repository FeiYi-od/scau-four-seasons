# SPDX-License-Identifier: MIT
"""Build the fleet with Blender. Pass the official SCAU PNG with --emblem.

python3 src/campus/build_models.py fleet --preview --glb
"""

import argparse
import sys
from math import isfinite, radians
from pathlib import Path

import bpy
from mathutils import Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
from fleet import (
    courier,
    delivery,
    formula,
    nine_kick,
    niu,
    scooter,
    segway,
    shenyuan,
    tractor,
    tricycle,
)
from fleet.parts import Vehicle

# File stem, asset name, generator, wheel count, gallery pose in metres/degrees.
MODELS = (
    ('formula', 'F1 · 五山 26', formula.build, 4, (0.047, -2.55, -23)),
    ('delivery', '深远 T90 外卖版', shenyuan.build, 2, (0.11, 1.68, -42)),
    ('b110s', '九号 B110S', segway.build_b, 2, (-3.24, -1.28, -49)),
    ('e125s', '九号 E125S', segway.build_e, 2, (5.13, -1.61, -132)),
    ('nqi', '小牛 NQi Sport', niu.build_n, 2, (3.44, -1.04, -126)),
    ('uqi', '小牛 UQi GT', niu.build_u, 2, (1.98, 1.74, -132)),
    ('scooter', '九号 MAX G2', nine_kick.build_max, 2, (-4.57, -1.74, -52)),
    ('e2-plus', '九号 E2 Plus', nine_kick.build_city, 2, (-5.63, -1.8, -52)),
    ('tractor', '试验田电动拖拉机', tractor.build, 4, (-4.93, 2.19, -45)),
    ('tricycle', '电动敞斗三轮车', tricycle.build, 3, (-2.15, 2.03, -48)),
    ('courier', '电动快递三轮车', courier.build, 3, (4.65, 2.08, -133)),
)

CLASSIC = (
    ('tractor', '试验田电动拖拉机', tractor.build, 4, (-4.24, 0.47, -45)),
    ('tricycle', '电动敞斗三轮车', tricycle.build, 3, (-1.52, -0.13, -52)),
    ('scooter', '九号 MAX G2', scooter.build, 2, (0.28, -0.8, -49)),
    ('delivery', '深远 T90 外卖版', delivery.build, 2, (1.92, -0.27, -134)),
    ('courier', '电动快递三轮车', courier.build, 3, (4.22, 0.38, -133)),
)

# Millimetres, without optional accessories. Racing car height is an estimate.
SPECS = {
    'formula': (5200, 1900, None),
    'delivery': (1680, 725, 1066),
    'b110s': (1620, 725, 1060),
    'e125s': (1866, 675, 1175),
    'nqi': (1900, 774, 1224),
    'uqi': (1910, 740, 1128),
    'scooter': (1210, 570, 1264),
    'e2-plus': (1070, 445, 1140),
    'tractor': (2740, 1384, 2289),
    'tricycle': (3065, 1185, 1400),
    'courier': (2841, 1233, 1942),
}


def stage(scene, classic=False):
    scene.name = '五山 · 校园车库'
    scene.unit_settings.system = 'METRIC'
    scene.render.engine = 'CYCLES'
    scene.cycles.samples = 20
    scene.cycles.use_denoising = True
    scene.cycles.max_bounces = 6
    scene.render.resolution_x = 2880
    scene.render.resolution_y = 1080 if classic else 1600
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = 'PNG'
    scene.render.filepath = '//Wushan-Fleet.png'
    scene.view_settings.view_transform = 'AgX'
    scene.view_settings.look = 'AgX - High Contrast'
    scene.view_settings.exposure = -0.44
    scene.world = bpy.data.worlds.new('阴天漫射光')
    scene.world.use_nodes = True
    bg = scene.world.node_tree.nodes['Background']
    bg.inputs[0].default_value = (0.68, 0.82, 1, 1)
    bg.inputs[1].default_value = 0.42

    studio = bpy.data.collections.new('摄影棚 · 台面与灯光')
    scene.collection.children.link(studio)

    def place(data, loc, target=(0, 0, 0.96)):
        obj = bpy.data.objects.new(data.name, data)
        studio.objects.link(obj)
        obj.location = loc
        obj.rotation_euler = (Vector(target) - obj.location).to_track_quat('-Z', 'Y').to_euler()
        return obj

    floor = bpy.data.meshes.new('青灰地坪')
    floor.from_pydata([(-120, -120, 0), (120, -120, 0), (120, 120, 0), (-120, 120, 0)], [], [(0, 1, 2, 3)])
    mat = bpy.data.materials.new('车库 · 哑光地坪')
    mat.use_nodes = True
    mat.diffuse_color = (0.122, 0.148, 0.178, 1)
    bsdf = mat.node_tree.nodes['Principled BSDF']
    bsdf.inputs['Base Color'].default_value = mat.diffuse_color
    bsdf.inputs['Roughness'].default_value = 0.46
    floor.materials.append(mat)
    place(floor, (0, 0, -0.0001))
    for tag, loc, power, size, color in [
        ('柔光主灯', (-5, -4, 7.6), 1180, 5.2, (1, 0.89, 0.76)),
        ('顶后轮廓光', (0.7, 4.1, 6.3), 1590, 5.7, (0.78, 0.92, 1)),
        ('右侧柔光', (6.3, -3, 5.1), 705, 4.6, (1, 0.91, 0.8)),
        ('前挡反光', (-1.2, -6, 3.4), 255, 3.4, (0.85, 0.95, 1)),
    ]:
        light = bpy.data.lights.new(tag, 'AREA')
        light.shape = 'RECTANGLE'
        light.size_y = size * 0.36
        light.energy, light.size, light.color = power, size, color
        place(light, loc)

    camera = bpy.data.cameras.new('车队合影')
    camera.type = 'ORTHO'
    camera.ortho_scale = 12.55 if classic else 13.7
    scene.camera = (
        place(camera, (0, -18, 7.55), (0, 0, 1.18))
        if classic
        else place(camera, (0, -19, 11.9), (0, 0, 0.82))
    )
    for screen in bpy.data.screens:
        for area in screen.areas:
            if area.type == 'VIEW_3D':
                space = area.spaces.active
                space.overlay.show_overlays = False
                space.shading.color_type = 'MATERIAL'
                space.region_3d.view_perspective = 'CAMERA'


def verify(models):
    """Check the reopened file including evaluated modifiers and every tyre."""
    scene = bpy.context.scene
    if not scene.camera or bpy.data.libraries:
        raise ValueError('Missing camera or linked dependencies')
    graph = bpy.context.evaluated_depsgraph_get()
    for stem, name, _, count, _ in models:
        collection = bpy.data.collections[name]
        root = bpy.data.objects[name + ' · 整车移动']
        if set(collection.objects) != {root, *root.children_recursive}:
            raise ValueError(f'{name} · invalid vehicle hierarchy')
        wheels = {o: float('inf') for o in collection.objects if o.get('kind') == 'wheel'}
        front = sum(w.parent.get('kind') == 'steer' for w in wheels)
        if len(wheels) != count or front != (2 if count == 4 else 1):
            raise ValueError(f'{name} · incorrect wheel hierarchy')
        low, high = [float('inf')] * 3, [float('-inf')] * 3
        bare_low, bare_high = low[:], high[:]
        extra = {
            item
            for group in collection.objects
            if group.get('kind') in ('accessory', 'cargo')
            for item in group.children_recursive
        }
        transform = root.matrix_world.inverted()
        triangles = 0
        for obj in collection.objects:
            if obj.type != 'MESH':
                continue
            evaluated = obj.evaluated_get(graph)
            mesh = evaluated.data
            if not mesh.polygons or not mesh.materials:
                raise ValueError(f'{obj.name} has no faces or material')
            triangles += len(mesh.loop_triangles)
            local = transform @ evaluated.matrix_world
            bare = obj not in extra
            for vert in mesh.vertices:
                point = local @ vert.co
                for axis, value in enumerate(point):
                    if not isfinite(value):
                        raise ValueError(f'Invalid vertex in {obj.name}')
                    low[axis] = min(low[axis], value)
                    high[axis] = max(high[axis], value)
                    if bare:
                        bare_low[axis] = min(bare_low[axis], value)
                        bare_high[axis] = max(bare_high[axis], value)
                if obj.parent in wheels:
                    wheels[obj.parent] = min(wheels[obj.parent], point.z)
        if any(abs(h) > 0.0001 for h in [*wheels.values(), low[2]]):
            raise ValueError(f'{name} · check ground clearance {low[2]} / {wheels}')
        size = ' x '.join(f'{b - a:.3f}' for a, b in zip(low, high))
        mm = [round((b - a) * 1000, 2) for a, b in zip(bare_low, bare_high)]
        print(f'Verified {stem}: {size} m, bare {mm} mm, {triangles:,} triangles, {count} wheels on ground.')
        if stem in SPECS:
            for target, measured in zip(SPECS[stem], mm):
                if target and abs(target - measured) > 2:
                    raise ValueError(f'{name} · size {mm} differs from {SPECS[stem]}')


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--out', type=Path, required=True)
    parser.add_argument('--preview', action='store_true')
    parser.add_argument('--glb', action='store_true')
    parser.add_argument('--classic', action='store_true')
    parser.add_argument('--emblem', type=Path, help='华南农业大学官方透明底方形校徽 PNG')
    args = parser.parse_args(sys.argv[sys.argv.index('--') + 1 :] if '--' in sys.argv else [])
    folder = args.out.expanduser().resolve()
    models = CLASSIC if args.classic else MODELS
    if args.emblem and not args.emblem.is_file():
        parser.error(f'校徽文件不存在 {args.emblem}')
    blend = folder / 'Wushan-Fleet.blend'
    outputs = [blend]
    if args.preview:
        outputs.append(blend.with_suffix('.png'))
    if args.glb:
        outputs.extend(folder / (item[0] + '.glb') for item in models)
    for path in outputs:
        if path.exists():
            raise FileExistsError(f'{path} already exists. Select a new --out directory.')
    folder.mkdir(parents=True, exist_ok=True)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    stage(scene, args.classic)
    for stem, name, model, _, (x, y, angle) in models:
        vehicle = Vehicle(name)
        if stem == 'formula':
            model(vehicle, args.emblem)
        else:
            model(vehicle)
        vehicle.surfaces()
        vehicle.collection.asset_mark()
        vehicle.collection.asset_data.description = name + ' · 整车控制器可移动，车轮与转向节可分别旋转'
        bpy.context.view_layer.update()
        # Export before arranging for the camera, so each file has a neutral origin.
        if args.glb:
            bpy.ops.object.select_all(action='DESELECT')
            for obj in vehicle.collection.objects:
                obj.select_set(True)
            result = bpy.ops.export_scene.gltf(
                filepath=str(folder / (stem + '.glb')),
                export_format='GLB',
                use_selection=True,
                export_apply=True,
                export_extras=True,
                export_animations=False,
            )
            if 'FINISHED' not in result:
                raise RuntimeError(f'Could not export {stem}')
            bpy.ops.object.select_all(action='DESELECT')
        vehicle.microfinish()
        vehicle.root.location = (x, y, 0)
        vehicle.root.rotation_euler.z = radians(angle)
        vehicle.collection.instance_offset = (x, y, 0)
    bpy.context.view_layer.update()
    bpy.ops.wm.save_as_mainfile(filepath=str(blend), compress=True)
    bpy.ops.wm.open_mainfile(filepath=str(blend), load_ui=False, use_scripts=False)
    verify(models)
    if args.preview:
        bpy.ops.render.render(write_still=True)


if __name__ == '__main__':
    main()

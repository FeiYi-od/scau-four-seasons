# SPDX-License-Identifier: GPL-3.0-only
"""Blender 5.2 local mini-scene build and multi-angle Cycles verification for Linfeng Pavilion (林风亭).

Usage (from repository root):
  /Applications/Blender.app/Contents/MacOS/Blender --factory-startup -b --python-exit-code 1 \
      -P src/districts/south/linfeng_preview.py -- \
      --out review --context review/linfeng_context_meshes.json --save review/linfeng.blend
"""
from __future__ import annotations
import argparse
import json
from pathlib import Path
import sys

import bpy
from mathutils import Vector

HERE = Path(__file__).resolve().parent
DISTRICTS = HERE.parent
sys.path.insert(0, str(DISTRICTS))
sys.dont_write_bytecode = True

import scene as dscene
from south import linfeng, materials


def configure_cycles(sc, samples=24, width=1080, height=720):
    sc.render.engine = 'CYCLES'
    sc.cycles.samples = samples
    sc.cycles.use_denoising = True
    sc.cycles.max_bounces = 6
    sc.cycles.diffuse_bounces = 3
    sc.cycles.glossy_bounces = 3
    try:
        prefs = bpy.context.preferences.addons['cycles'].preferences
        prefs.compute_device_type = 'METAL'
        prefs.get_devices()
        enabled = False
        for d in prefs.devices:
            if d.type == 'METAL':
                d.use = True
                enabled = True
        if enabled:
            sc.cycles.device = 'GPU'
    except Exception:
        sc.cycles.device = 'CPU'
    sc.render.resolution_x = width
    sc.render.resolution_y = height
    sc.render.resolution_percentage = 100
    sc.view_settings.view_transform = 'AgX'
    sc.view_settings.look = 'AgX - Medium High Contrast'
    sc.view_settings.exposure = -0.35
    sc.render.image_settings.file_format = 'PNG'


def setup_world_and_sun(sc):
    w = sc.world or bpy.data.worlds.new('LinfengSky')
    sc.world = w
    nt = w.node_tree
    nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputWorld')
    bg = nt.nodes.new('ShaderNodeBackground')
    sky = nt.nodes.new('ShaderNodeTexSky')
    sky.sky_type = 'MULTIPLE_SCATTERING'
    sky.sun_disc = True
    # Warm afternoon southwest sun illuminating the South front staircase, boulder & polychrome eaves
    sky.sun_elevation = 0.56
    sky.sun_rotation = 2.45
    bg.inputs['Strength'].default_value = 0.16
    nt.links.new(sky.outputs['Color'], bg.inputs['Color'])
    nt.links.new(bg.outputs['Background'], out.inputs['Surface'])


def add_context(sc, context_path, hide_old_steps=True):
    """Add local 52 m R78 hillside terrain, Huazijing Road, Arboretum upper road, and sidewalks."""
    col = bpy.data.collections.new('R78 · 本地山坡与校道参考')
    sc.collection.children.link(col)
    if context_path and Path(context_path).is_file():
        items = json.loads(Path(context_path).read_text(encoding='utf8'))
        for item in items:
            if hide_old_steps and '台阶' in item['name']:
                continue
            me = bpy.data.meshes.new(item['name'])
            me.from_pydata(item['verts'], [], item['faces'])
            me.update()
            ob = bpy.data.objects.new(item['name'], me)
            col.objects.link(ob)
            mat = bpy.data.materials.new('ctx_' + item['name'])
            bs = mat.node_tree.nodes['Principled BSDF']
            rgb = tuple(((v / 255.0) ** 2.2) * 0.62 for v in bytes.fromhex(item['color'].lstrip('#')))
            bs.inputs['Base Color'].default_value = rgb + (1.0,)
            bs.inputs['Roughness'].default_value = 0.88
            me.materials.append(mat)
    else:
        cx, cy = linfeng.ANCHOR
        z = linfeng.PAD_Z - 0.1
        me = bpy.data.meshes.new('本地参考地面')
        me.from_pydata([(cx - 30, cy - 30, z), (cx + 30, cy - 30, z),
                        (cx + 30, cy + 30, z), (cx - 30, cy + 30, z)], [], [(0, 1, 2, 3)])
        me.update()
        ob = bpy.data.objects.new('本地参考地面', me)
        col.objects.link(ob)
    return col


def build_pavilion(sc):
    collector = dscene.MeshCollector()
    collector.district = 'south'
    linfeng.build(collector)
    site = collector.sites[linfeng.SITE]
    ox, oy = site['xy']
    oz = linfeng.PAD_Z

    pack = bpy.data.collections.new('R78 / ' + site['name'])
    sc.collection.children.link(pack)
    root = bpy.data.objects.new('R78 / ' + site['id'], None)
    pack.objects.link(root)
    root.empty_display_type = 'CIRCLE'
    root.empty_display_size = 0.70
    root.location = (ox, oy, oz)
    root['site'] = site['id']
    root['parcel'] = site['pad']

    for idx, part in enumerate(site['parts']):
        label = part['name']
        name = f"{site['id']} {idx:03d} / {label}"
        me = bpy.data.meshes.new(name)
        me.from_pydata([(x - ox, y - oy, z) for x, y, z in part['verts']], [], part['faces'])
        me.update()
        if me.validate(verbose=False):
            raise RuntimeError('Invalid Blender mesh: ' + name)
        ob = bpy.data.objects.new(name, me)
        pack.objects.link(ob)
        ob.parent = root
        ob['part'] = label
        ob['site'] = site['id']
        ob['swatch'] = part['material']
        mat = bpy.data.materials.new('swatch_' + part['material'])
        bs = mat.node_tree.nodes['Principled BSDF']
        bs.inputs['Base Color'].default_value = tuple((c / 255.0) ** 2.2 for c in dscene.color(part['material'])) + (1.0,)
        bs.inputs['Roughness'].default_value = 0.62
        me.materials.append(mat)
        materials.dress(ob)
    return root


def add_camera(sc, name, eye, target, lens=35.0):
    cam_data = bpy.data.cameras.new(name)
    cam_data.lens = lens
    cam_data.sensor_width = 36.0
    cam_data.clip_start = 0.1
    cam_data.clip_end = 500.0
    cam = bpy.data.objects.new(name, cam_data)
    sc.collection.objects.link(cam)
    cam.location = Vector(eye)
    direction = Vector(target) - Vector(eye)
    cam.rotation_euler = direction.to_track_quat('-Z', 'Y').to_euler()
    return cam


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--out', type=Path, required=True)
    ap.add_argument('--context', type=Path, default=None)
    ap.add_argument('--save', type=Path, default=None)
    ap.add_argument('--samples', type=int, default=24)
    ap.add_argument('--only-before', action='store_true')
    argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    args = ap.parse_args(argv)
    args.out.mkdir(parents=True, exist_ok=True)

    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    configure_cycles(sc, samples=args.samples)
    setup_world_and_sun(sc)

    ox, oy, oz = linfeng.ANCHOR[0], linfeng.ANCHOR[1], linfeng.PAD_Z
    front_eye = (ox - 1.1, oy - 20.6, oz - 0.5)
    front_tgt = (ox + 0.3, oy - 1.8, oz + 3.4)

    if args.only_before:
        add_context(sc, args.context, hide_old_steps=False)
        cam = add_camera(sc, 'cam_before', front_eye, front_tgt, lens=30.0)
        sc.camera = cam
        sc.render.filepath = str((args.out / 'linfeng_before.png').resolve())
        bpy.ops.render.render(write_still=True)
        return

    add_context(sc, args.context, hide_old_steps=True)
    build_pavilion(sc)

    views = [
        # 1. Exact same camera as linfeng_before.png (sidewalk looking north up full stairs & boulder)
        ('linfeng_after_front', front_eye, front_tgt, 30.0),
        # 2. Match scau.edu.cn official arb_2.jpg (slightly west-of-axis looking up stairs, boulder & eaves)
        ('linfeng_official_match', (ox - 2.1, oy - 18.4, oz - 0.7), (ox + 0.4, oy - 1.4, oz + 3.8), 28.0),
        # 3. Plaque, couplets, stepped fretwork, polychrome beams & green corner brackets macro
        ('linfeng_plaque_macro', (ox + 0.15, oy - 7.4, oz + 2.50), (ox, oy - 2.4, oz + 3.65), 46.0),
        # 4. Upper polychrome clerestory drum, crimson square-grid windows, sweeping tiles & finial closeup
        ('linfeng_roof_drum', (ox - 4.2, oy - 9.8, oz + 4.40), (ox, oy - 0.2, oz + 6.20), 42.0),
        # 5. Stair foot, flush sidewalk apron, lotus-bud posts & golden Huangla '林風亭' boulder closeup
        ('linfeng_boulder_stairs', (ox + 0.8, oy - 17.0, oz - 0.95), (ox + 1.4, oy - 11.4, oz - 1.10), 34.0),
        # 6. Southeast 3/4 view (hillside retaining walls, boulder back/side & mahogany curved benches)
        ('linfeng_34_se', (ox + 11.8, oy - 13.8, oz + 1.9), (ox + 0.2, oy - 3.8, oz + 2.6), 30.0),
        # 7. North rear view from upper Arboretum road 854103391 (verify road clearance & 2-step exit)
        ('linfeng_north_rear', (ox - 6.8, oy + 11.5, oz + 2.3), (ox, oy, oz + 3.4), 30.0),
        # 8. Interior upward shot (stepped polychrome ceiling, radial ribs, lotus medallion & benches)
        ('linfeng_interior_up', (ox + 0.15, oy - 2.35, oz + 1.65), (ox, oy + 0.4, oz + 4.30), 22.0),
        # 9. High southwest aerial view (Huazijing Road bottom, Arboretum upper road top, full staircase)
        ('linfeng_aerial', (ox - 16.5, oy - 24.0, oz + 17.5), (ox + 0.5, oy - 5.5, oz + 1.8), 32.0),
    ]

    for name, eye, target, lens in views:
        cam = add_camera(sc, 'cam_' + name, eye, target, lens=lens)
        sc.camera = cam
        sc.render.filepath = str((args.out / f'{name}.png').resolve())
        bpy.ops.render.render(write_still=True)

    if args.save:
        args.save.parent.mkdir(parents=True, exist_ok=True)
        bpy.ops.wm.save_as_mainfile(filepath=str(args.save.resolve()))
        print('SAVED', args.save)


if __name__ == '__main__':
    main()

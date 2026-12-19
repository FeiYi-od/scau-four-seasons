# SPDX-License-Identifier: GPL-3.0-only
"""Blender 5.2 local mini-scene build and multi-angle Cycles verification for Huarui Pavilion.

Usage (from repository root):
  blender --factory-startup -b --python-exit-code 1 -P src/districts/south/huarui_preview.py -- \
      --out review --context review/huarui_context_meshes.json --save review/huarui.blend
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
from south import huarui, materials


def configure_cycles(sc, samples=24, width=1080, height=720):
    sc.render.engine = 'CYCLES'
    sc.cycles.samples = samples
    sc.cycles.use_denoising = True
    sc.cycles.max_bounces = 6
    sc.cycles.diffuse_bounces = 3
    sc.cycles.glossy_bounces = 3
    # Prefer Metal GPU on Apple Silicon for fast interactive iteration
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
    w = sc.world or bpy.data.worlds.new('HuaruiSky')
    sc.world = w
    nt = w.node_tree
    nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputWorld')
    bg = nt.nodes.new('ShaderNodeBackground')
    sky = nt.nodes.new('ShaderNodeTexSky')
    sky.sky_type = 'MULTIPLE_SCATTERING'
    sky.sun_disc = True
    sky.sun_elevation = 0.62
    sky.sun_rotation = 2.15
    bg.inputs['Strength'].default_value = 0.16
    nt.links.new(sky.outputs['Color'], bg.inputs['Color'])
    nt.links.new(bg.outputs['Background'], out.inputs['Surface'])


def add_context(sc, context_path, hide_placeholder=True):
    col = bpy.data.collections.new('R78 · 本地地形与路网参考')
    sc.collection.children.link(col)
    if context_path and Path(context_path).is_file():
        items = json.loads(Path(context_path).read_text(encoding='utf8'))
        for item in items:
            if hide_placeholder and '693383712' in item['name']:
                continue
            me = bpy.data.meshes.new(item['name'])
            me.from_pydata(item['verts'], [], item['faces'])
            me.update()
            ob = bpy.data.objects.new(item['name'], me)
            col.objects.link(ob)
            mat = bpy.data.materials.new('ctx_' + item['name'])
            bs = mat.node_tree.nodes['Principled BSDF']
            # Slightly deepen context ground/paving so diffuse sky bounce stays natural
            rgb = tuple(((v / 255.0) ** 2.2) * 0.55 for v in bytes.fromhex(item['color'].lstrip('#')))
            bs.inputs['Base Color'].default_value = rgb + (1.0,)
            bs.inputs['Roughness'].default_value = 0.88
            me.materials.append(mat)
    else:
        # Standalone fallback ground plane at pad Z
        cx, cy = huarui.ANCHOR
        z = huarui.PAD_Z
        me = bpy.data.meshes.new('本地参考地面')
        me.from_pydata([(cx - 25, cy - 25, z), (cx + 25, cy - 25, z),
                        (cx + 25, cy + 25, z), (cx - 25, cy + 25, z)], [], [(0, 1, 2, 3)])
        me.update()
        ob = bpy.data.objects.new('本地参考地面', me)
        col.objects.link(ob)
        mat = bpy.data.materials.new('ctx_ground')
        mat.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (0.14, 0.19, 0.08, 1.0)
        mat.node_tree.nodes['Principled BSDF'].inputs['Roughness'].default_value = 0.90
        me.materials.append(mat)


def build_pavilion(sc):
    collector = dscene.MeshCollector()
    collector.district = 'south'
    huarui.build(collector)
    site = collector.sites[huarui.SITE]
    ox, oy = site['xy']
    oz = huarui.PAD_Z

    pack = bpy.data.collections.new('R78 / ' + site['name'])
    sc.collection.children.link(pack)
    root = bpy.data.objects.new('R78 / ' + site['id'], None)
    pack.objects.link(root)
    root.empty_display_type = 'CIRCLE'
    root.empty_display_size = 0.65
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
        # Base swatch material first, then procedural South Cycles finish
        mat = bpy.data.materials.new('swatch_' + part['material'])
        bs = mat.node_tree.nodes['Principled BSDF']
        bs.inputs['Base Color'].default_value = tuple((c / 255.0) ** 2.2 for c in dscene.color(part['material'])) + (1.0,)
        bs.inputs['Roughness'].default_value = 0.64
        me.materials.append(mat)
        materials.dress(ob)
    return root


def define_views():
    """Camera shots in local pavilion frame -> converted to world metres (eye, target, lens)."""
    f = huarui.huarui_frame(None)
    oz = huarui.PAD_Z

    def wpt(x, y, z):
        wx, wy, wz = f.point(x, y, z)
        return (wx, wy, wz + oz)

    cx, cy = huarui.ANCHOR
    return {
        # Exact same world camera as review/huarui_before.png for pixel-aligned before/after!
        'huarui_after_front': ((cx, cy + 12.8, oz + 2.55), (cx, cy, oz + 3.85), 35.0),
        # Head-on matching official scau.edu.cn photo (daoxiang_2.jpg) including boulder on right
        'huarui_official_match': (wpt(0.65, -13.6, 1.85), wpt(0.40, 0.0, 3.85), 34.0),
        # Eye-level 3/4 from NE footpath looking WSW
        'huarui_34_ne': (wpt(-9.2, -7.8, 2.35), wpt(0.0, 0.0, 3.60), 30.0),
        # Eye-level 3/4 from NW showing boulder, west benches, and slope grounding
        'huarui_34_nw': (wpt(9.6, -8.2, 2.10), wpt(0.5, -0.4, 3.30), 30.0),
        # Rear (South) view checking back passage, rear stairs, and south slope
        'huarui_south_rear': (wpt(-1.8, 12.5, 2.15), wpt(0.0, 0.0, 3.70), 32.0),
        # Tight close-up of plaque, fretwork, rafters, upturned tiles, floral drum & circular roof
        'huarui_roof_closeup': (wpt(0.35, -8.4, 3.70), wpt(0.0, -1.6, 5.65), 42.0),
        # Tight close-up of Meirenkao benches, column bases, granite steps & slope contact
        'huarui_bench_steps_closeup': (wpt(3.6, -7.8, 1.95), wpt(0.4, -2.5, 1.55), 36.0),
        # Interior standing view looking upward at coffered ceiling, rafters & fretwork
        'huarui_interior_up': (wpt(-0.8, 1.35, 2.35), wpt(0.2, -1.6, 5.15), 20.0),
        # High oblique aerial matching h2_10.jpg
        'huarui_aerial': ((cx - 12.5, cy - 15.0, oz + 16.5), (cx, cy, oz + 3.8), 32.0),
    }


def main():
    argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    ap = argparse.ArgumentParser()
    ap.add_argument('--out', type=Path, default=Path('review'))
    ap.add_argument('--context', type=Path, default=None)
    ap.add_argument('--save', type=Path, default=None)
    ap.add_argument('--samples', type=int, default=24)
    ap.add_argument('--views', nargs='*', default=None)
    args = ap.parse_args(argv)

    sc = bpy.context.scene
    for o in list(bpy.data.objects):
        bpy.data.objects.remove(o, do_unlink=True)

    setup_world_and_sun(sc)
    add_context(sc, args.context, hide_placeholder=True)
    build_pavilion(sc)
    configure_cycles(sc, samples=args.samples)

    cam_col = bpy.data.collections.new('核验机位')
    sc.collection.children.link(cam_col)
    views = define_views()
    selected = args.views or list(views)

    cam_objs = {}
    for vname, (eye, target, lens) in views.items():
        cd = bpy.data.cameras.new(vname)
        cd.sensor_width = 36.0
        cd.lens = lens
        cd.clip_start = 0.05
        cd.clip_end = 5000.0
        co = bpy.data.objects.new(vname, cd)
        cam_col.objects.link(co)
        co.location = Vector(eye)
        co.rotation_euler = (Vector(target) - Vector(eye)).to_track_quat('-Z', 'Y').to_euler()
        cam_objs[vname] = co

    sc.camera = cam_objs['huarui_official_match']
    if args.save:
        args.save.parent.mkdir(parents=True, exist_ok=True)
        bpy.ops.wm.save_as_mainfile(filepath=str(args.save.resolve()))
        print('SAVED_BLEND:', args.save, flush=True)

    args.out.mkdir(parents=True, exist_ok=True)
    for vname in selected:
        sc.camera = cam_objs[vname]
        fp = args.out / (vname + '.png')
        sc.render.filepath = str(fp.resolve())
        bpy.ops.render.render(write_still=True)
        print('RENDERED:', fp, flush=True)


if __name__ == '__main__':
    main()

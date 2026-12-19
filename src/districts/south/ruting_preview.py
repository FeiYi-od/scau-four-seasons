# SPDX-License-Identifier: GPL-3.0-only
"""Blender 5.2 local mini-scene build and multi-angle Cycles verification for Ru Pavilion (儒亭).

Usage (from repository root):
  blender --factory-startup -b --python-exit-code 1 -P src/districts/south/ruting_preview.py -- \
      --out review --context review/ruting_context_meshes.json --save review/ruting.blend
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
from south import materials, ruting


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
    w = sc.world or bpy.data.worlds.new('RutingSky')
    sc.world = w
    nt = w.node_tree
    nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputWorld')
    bg = nt.nodes.new('ShaderNodeBackground')
    sky = nt.nodes.new('ShaderNodeTexSky')
    sky.sky_type = 'MULTIPLE_SCATTERING'
    sky.sun_disc = True
    sky.sun_elevation = 0.60
    sky.sun_rotation = 2.05
    bg.inputs['Strength'].default_value = 0.16
    nt.links.new(sky.outputs['Color'], bg.inputs['Color'])
    nt.links.new(bg.outputs['Background'], out.inputs['Surface'])


def add_context(sc, context_path, hide_placeholder=True):
    """Add local 52 m R78 terrain, Poyang Lake pond, shoreline, and R74.4 auto-bridge.
    Returns the R74.4 auto-bridge object (if present) so we can verify both the raw R78
    collision shot and clean unobstructed architectural inspection views."""
    col = bpy.data.collections.new('R78 · 本地地形与水岸参考')
    sc.collection.children.link(col)
    bridge_obj = None
    if context_path and Path(context_path).is_file():
        items = json.loads(Path(context_path).read_text(encoding='utf8'))
        for item in items:
            if hide_placeholder and '693481410' in item['name']:
                continue
            me = bpy.data.meshes.new(item['name'])
            me.from_pydata(item['verts'], [], item['faces'])
            me.update()
            ob = bpy.data.objects.new(item['name'], me)
            col.objects.link(ob)
            mat = bpy.data.materials.new('ctx_' + item['name'])
            bs = mat.node_tree.nodes['Principled BSDF']
            if item['name'] == '鄱阳湖湿地':
                # Reflective calm green-teal wetland pond surface
                bs.inputs['Base Color'].default_value = (0.04, 0.10, 0.08, 1.0)
                bs.inputs['Roughness'].default_value = 0.08
                bs.inputs['IOR'].default_value = 1.333
                bs.inputs['Coat Weight'].default_value = 0.55
            else:
                rgb = tuple(((v / 255.0) ** 2.2) * 0.55 for v in bytes.fromhex(item['color'].lstrip('#')))
                bs.inputs['Base Color'].default_value = rgb + (1.0,)
                bs.inputs['Roughness'].default_value = 0.88
            me.materials.append(mat)
            if '693481411' in item['name']:
                bridge_obj = ob
    else:
        cx, cy = ruting.ANCHOR
        z = ruting.PAD_Z - 0.05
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
    return bridge_obj


def build_pavilion(sc):
    collector = dscene.MeshCollector()
    collector.district = 'south'
    ruting.build(collector)
    site = collector.sites[ruting.SITE]
    ox, oy = site['xy']
    oz = ruting.PAD_Z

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
        bs.inputs['Roughness'].default_value = 0.64
        me.materials.append(mat)
        materials.dress(ob)
    return root


def define_views():
    """Camera shots in local pavilion frame -> converted to world metres (eye, target, lens, show_r78_bridge)."""
    f = ruting.ruting_frame(None)
    oz = ruting.PAD_Z

    def wpt(x, y, z):
        wx, wy, wz = f.point(x, y, z)
        return (wx, wy, wz + oz)

    cx, cy = ruting.ANCHOR
    return {
        # Exact same camera as review/ruting_before.png WITH R74.4 auto-bridge visible (documents upstream collision!)
        'ruting_after_r78_bridge': ((cx, cy + 16.0, oz + 3.0), (cx, cy, oz + 3.6), 32.0, True),
        # Exact same camera WITHOUT erroneous elevated R74.4 bridge (clean before/after pavilion comparison)
        'ruting_after_front': ((cx, cy + 16.0, oz + 3.0), (cx, cy, oz + 3.6), 32.0, False),
        # Head-on matching official scau.edu.cn Poyang Lake photo (poyang_1.jpg)
        'ruting_official_match': (wpt(-0.35, -15.2, 1.85), wpt(0.0, 0.0, 4.15), 35.0, False),
        # Closer low-angle human-scale view matching 2024 olitea_ruting.jpg
        'ruting_human_entrance': (wpt(-0.20, -9.8, 1.70), wpt(0.0, 0.0, 4.05), 24.0, False),
        # Tight macro close-up of tilted '儒亭' plaque, celadon fretwork & carved brackets (matching hnxb closeup)
        'ruting_plaque_macro': (wpt(-2.05, -5.65, 2.75), wpt(-0.05, -3.00, 3.65), 48.0, False),
        # Close-up of smooth white soffit, sculpted white corner hip beams, tiles, drum & circular upper roof
        'ruting_roof_closeup': (wpt(0.45, -10.5, 4.10), wpt(0.0, -1.6, 6.25), 40.0, False),
        # NE 3/4 view from across the pond shoreline showing water reflection & grounding
        'ruting_34_ne': (wpt(-10.8, -9.6, 2.10), wpt(0.0, 0.0, 3.70), 30.0, False),
        # SW rear 3/4 view checking continuous 7-sided benches, rear plinth & south island grounding
        'ruting_south_rear': (wpt(7.2, 12.2, 2.25), wpt(0.0, 0.0, 3.70), 30.0, False),
        # Interior standing view looking upward at smooth white vaulted ceiling, fretwork & brackets
        'ruting_interior_up': (wpt(-0.7, 1.3, 1.75), wpt(0.15, -1.5, 4.95), 20.0, False),
        # High oblique aerial showing island, pond, shoreline & clearance
        'ruting_aerial': ((cx - 11.5, cy + 16.5, oz + 20.5), (cx, cy, oz + 3.2), 30.0, False),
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
    bridge_obj = add_context(sc, args.context, hide_placeholder=True)
    build_pavilion(sc)
    configure_cycles(sc, samples=args.samples)

    cam_col = bpy.data.collections.new('核验机位')
    sc.collection.children.link(cam_col)
    views = define_views()
    selected = args.views or list(views)

    cam_objs = {}
    for vname, (eye, target, lens, _) in views.items():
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

    # Keep the erroneous elevated R74.4 auto-bridge hidden in saved viewport by default (still present in collection!)
    if bridge_obj:
        bridge_obj.hide_viewport = True
        bridge_obj.hide_render = True

    sc.camera = cam_objs['ruting_official_match']
    if args.save:
        args.save.parent.mkdir(parents=True, exist_ok=True)
        bpy.ops.wm.save_as_mainfile(filepath=str(args.save.resolve()))
        print('SAVED_BLEND:', args.save, flush=True)

    args.out.mkdir(parents=True, exist_ok=True)
    for vname in selected:
        _, _, _, show_bridge = views[vname]
        if bridge_obj:
            bridge_obj.hide_render = not show_bridge
            bridge_obj.hide_viewport = not show_bridge
        sc.camera = cam_objs[vname]
        fp = args.out / (vname + '.png')
        sc.render.filepath = str(fp.resolve())
        bpy.ops.render.render(write_still=True)
        print('RENDERED:', fp, flush=True)


if __name__ == '__main__':
    main()

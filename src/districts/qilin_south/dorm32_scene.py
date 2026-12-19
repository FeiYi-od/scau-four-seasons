# SPDX-License-Identifier: GPL-3.0-only
"""启林南 32 栋本地分区小场景装配、几何核验与多机位 Cycles 试渲。

用法（仓库根目录，需设置 SCAU_DORM60 指向含泰九共享网格的 R74.4/R78 .blend 或 dorm.blend）：
  blender --factory-startup -b --python-exit-code 1 -P src/districts/qilin_south/dorm32_scene.py -- --out review --prefix r01
"""
import argparse
from collections import defaultdict
from importlib.util import module_from_spec, spec_from_file_location
from itertools import combinations
import json
import math
import os
from pathlib import Path
import sys

import bpy
from mathutils import Vector
import numpy as np

HERE = Path(__file__).resolve().parent
DISTRICTS = HERE.parent
FACADE78 = DISTRICTS / 'facade78'
sys.path[:0] = [str(HERE), str(DISTRICTS), str(FACADE78)]
sys.dont_write_bytecode = True

from scene import MeshCollector
from surfaces import dress, material as surface_material

D = bpy.data

PADS = {
    'qilin-south-32': -2.474873,
    'qilin-south-33': -2.3729547557117883,
    'qilin-south-34': 1.0165150821854283,
}

# 8 个多角度复查机位：[eye_xyz, target_xyz, lens_mm, sun_azimuth_deg, exposure, label]
CAMERAS = {
    'aerial247': (
        [846.0, 96.0, 67.5],
        [942.0, 134.0, 14.0],
        24.0,
        145.0,
        0.15,
        '西南航拍对照（同 247 方向看 33-32-34 组团）',
    ),
    'west_junction': (
        [890.0, 121.0, 15.5],
        [914.5, 130.5, 16.0],
        28.0,
        155.0,
        0.15,
        '33-32 西连廊接驳与 32 栋西退台露台',
    ),
    'south32_mid': (
        [921.0, 103.5, 10.5],
        [942.0, 119.5, 12.5],
        28.0,
        148.0,
        0.15,
        '32 栋南立面阳台、百叶与外机中景',
    ),
    'south32_pod': (
        [922.5, 114.2, 6.2],
        [925.8, 119.8, 6.0],
        34.0,
        152.0,
        0.25,
        '32 栋南阳台百叶、外机与窗内家具近景',
    ),
    'courtyard_core': (
        [919.5, 140.5, 15.5],
        [956.0, 134.5, 16.5],
        24.0,
        135.0,
        0.25,
        '33-32 中庭东望北外廊、电梯核心筒与东连廊',
    ),
    'north_walk': (
        [920.5, 130.2, 5.6],
        [933.0, 129.6, 5.4],
        24.0,
        135.0,
        1.15,
        '32 栋北外廊二层地面、门扇与高窗近景',
    ),
    'east_bridge': (
        [1008.0, 138.0, 26.0],
        [975.0, 136.0, 15.0],
        24.0,
        125.0,
        0.15,
        '东连廊全貌、屋顶白色机房与首层架空',
    ),
    'plinth_west': (
        [901.5, 124.0, -0.5],
        [912.5, 130.5, 0.2],
        26.0,
        155.0,
        0.25,
        '32 栋西翼接地、散水与 33-32 连廊坡脚',
    ),
}


def _load(name, path):
    spec = spec_from_file_location(name, path)
    mod = module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def ensure_dorm_source():
    if not os.environ.get('SCAU_DORM60'):
        raise FileNotFoundError('请设置 SCAU_DORM60，指向含泰九共享网格的整校工程或 dorm.blend')


def setup_scene():
    scene = bpy.context.scene
    for obj in list(scene.objects):
        D.objects.remove(obj, do_unlink=True)
    scene.name = '启林南 · 32 栋局部巡看'
    scene.unit_settings.system = 'METRIC'

    world = D.worlds.new('启林南 · 日光检查天光')
    world.use_nodes = True
    scene.world = world
    tree = world.node_tree
    bg = tree.nodes.get('Background')
    sky = tree.nodes.new('ShaderNodeTexSky')
    sky.name = 'NishitaSky'
    sky.location = (-480, 0)
    sky.sun_elevation = math.radians(38.0)
    sky.sun_rotation = math.radians(145.0)
    tree.links.new(sky.outputs[0], bg.inputs[0])
    bg.inputs[1].default_value = 0.085

    scene.render.engine = 'CYCLES'
    scene.cycles.device = 'CPU'
    # Try Metal GPU on macOS if available for faster clean renders
    try:
        prefs = bpy.context.preferences.addons['cycles'].preferences
        prefs.compute_device_type = 'METAL'
        prefs.get_devices()
        if any(dev.type == 'METAL' for dev in prefs.devices):
            for dev in prefs.devices:
                dev.use = (dev.type == 'METAL')
            scene.cycles.device = 'GPU'
    except Exception:
        pass
    scene.cycles.samples = 48
    scene.cycles.use_denoising = True
    scene.cycles.max_bounces = 8
    scene.cycles.diffuse_bounces = 4
    scene.cycles.glossy_bounces = 4
    scene.cycles.transmission_bounces = 6
    scene.cycles.transparent_max_bounces = 12
    scene.cycles.sample_clamp_indirect = 8.0

    scene.render.resolution_x = 1280
    scene.render.resolution_y = 800
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = 'PNG'
    scene.render.image_settings.color_mode = 'RGB'
    scene.render.image_settings.color_depth = '8'
    scene.view_settings.view_transform = 'AgX'
    scene.view_settings.look = 'AgX - Medium High Contrast'
    scene.view_settings.exposure = 0.15
    return scene


def install_site(parent_col, site, pad_z):
    sid = site['id']
    pack = D.collections.new('现场 / ' + site['name'])
    parent_col.children.link(pack)
    root = D.objects.new('基点 / ' + sid, None)
    pack.objects.link(root)
    root.empty_display_type = 'CIRCLE'
    root.empty_display_size = 0.65
    x, y = site['xy']
    root.location = (x, y, pad_z)
    root['site'] = sid
    root['parcel'] = site['pad']

    for i, part in enumerate(site['parts']):
        label = part['name']
        name = f'{sid} {i:03} / {label}'
        mesh = D.meshes.new(name)
        mesh.from_pydata([(px - x, py - y, z) for px, py, z in part['verts']], [], part['faces'])
        mesh.update()
        if mesh.validate(verbose=False):
            raise RuntimeError('Invalid mesh: ' + name)
        obj = D.objects.new(name, mesh)
        pack.objects.link(obj)
        obj.parent = root
        obj['part'] = label
        obj['site'] = sid
        obj['swatch'] = part['material']
        dress(obj)
    return pack, root


def add_terrain_patch(parent_col, name, info, pad_z):
    x0, y0 = info['origin']
    step = info.get('step', 2)
    rows = info['relative01mm']
    pts, faces = [], []
    for j, row in enumerate(rows):
        for i, h in enumerate(row):
            pts.append((x0 + step * i, y0 + step * j, pad_z + h * 0.0001))
            if j and i:
                p = len(pts) - 1
                q = p - len(row)
                faces.extend([(q - 1, q, p), (q - 1, p, p - 1)])
    m = D.meshes.new(name)
    m.from_pydata(pts, [], faces)
    m.materials.append(surface_material('草甸', '#586339'))
    m.update()
    ob = D.objects.new(name, m)
    parent_col.objects.link(ob)
    ob['R78_kit_only'] = True
    return ob


def verify_furnish32(branches, root):
    bpy.context.view_layer.update()
    base = next(o for o in branches.objects if o.parent == root)
    inv = base.matrix_world.inverted()
    meshes = set()
    slots = defaultdict(lambda: defaultdict(list))
    bodies = list(branches.all_objects)
    for ob in bodies:
        if ob.type != 'MESH':
            continue
        meshes.add(ob.data)
        assert ob.get('site') == 'qilin-south-32'
        text = ob.get('part')
        tag = ' '.join((text if ob.parent == base else ob.parent['part']).split()[:5])
        label = text.split()[-1]
        T = inv @ ob.matrix_world
        p = np.array([T @ Vector(c) for c in ob.bound_box])
        assert np.isfinite(p).all()
        slots[tag][label].append((p.min(axis=0), p.max(axis=0)))

    south_count = sum(1 for k in slots if k.startswith('南 '))
    north_count = sum(1 for k in slots if k.startswith('北 '))
    assert south_count == 21 * 8, south_count
    assert north_count == 10 * 8, north_count

    def span(a, b):
        return max((a[0] - b[1]).max(), (b[0] - a[1]).max())

    sizes = defaultdict(list)
    for tag, room in slots.items():
        bed, = room['上铺与钢架']
        door, = room['门扇']
        light, = room['顶灯']
        if tag.startswith('南 '):
            sizes['south-door-bed'].append(span(door, bed))
            sizes['south-bed-light'].append(span(bed, light))
            sizes['south-bed-back'].append(5.05 - bed[1][1])
            for drape in room['床帘或蚊帐']:
                sizes['south-door-drape'].append(span(drape, door))
            for veil in room['窗后软帘']:
                sizes['south-veil-bed'].append(bed[0][1] - veil[1][1])
                sizes['south-veil-door'].append(span(door, veil))
                sizes['south-veil-window'].append(veil[0][1] - 1.836)
            for pot in room['窗台盆栽']:
                sizes['south-pot-window'].append(1.662 - pot[1][1])
            for a, b in combinations(room['挂衣'], 2):
                sizes['south-garment-gap'].append(span(a, b))
            assert len(room['分体外机']) == len(room['包边进风孔']) == 1
        else:
            sizes['north-door-bed'].append(span(door, bed))
            sizes['north-bed-light'].append(span(bed, light))
            sizes['north-bed-back'].append(bed[0][1] - 6.24)
            for drape in room['床帘或蚊帐']:
                sizes['north-door-drape'].append(span(drape, door))

    summary = {k: round(float(min(v)), 5) for k, v in sizes.items()}
    print('CLEARANCES_32:', json.dumps(summary, ensure_ascii=False), flush=True)
    bad = {k: v for k, v in summary.items() if v <= 0.0005}
    if bad:
        raise AssertionError(f'Furnishing clearance collision in 32栋: {bad}')

    counts = dict(
        objects=len(bodies),
        meshCount=len(meshes),
        triangles=sum(sum(len(f.vertices) - 2 for f in m.polygons) for m in meshes),
        southDoors=south_count,
        northDoors=north_count,
        acUnits=branches['ac_count'],
        clothes=sum(len(r['挂衣']) for r in slots.values()),
        lights=sum(o.type == 'LIGHT' for o in bodies),
    )
    print('FURNISH_32:', json.dumps(counts, ensure_ascii=False), flush=True)
    return summary, counts


def build_miniscene(out_dir: Path, prefix: str, save_blend: bool, render_views: list[str], samples: int):
    ensure_dorm_source()
    scene = setup_scene()
    scene.cycles.samples = samples

    top = D.collections.new('启林南 · 本地核验小场景')
    scene.collection.children.link(top)

    # 1. Build existing 33 & 34 as spatial context + our new 32栋
    mc = MeshCollector().add('qilin_south')
    dorm32_mod = _load('qilin_dorm32_build', HERE / 'dorm32.py')
    mc.district = 'qilin_south'
    mc.current = None
    dorm32_mod.build(mc)

    furnish_old = _load('qilin_furnish_old', HERE / 'furnish.py')
    furnish_32 = _load('qilin_furnish_32', HERE / 'dorm32_furnish.py')

    packs = {}
    roots = {}
    for sid in ('qilin-south-33', 'qilin-south-34', 'qilin-south-32'):
        pack, root = install_site(top, mc.sites[sid], PADS[sid])
        packs[sid] = pack
        roots[sid] = root

    furnish_old.build(packs['qilin-south-33'], 'qilin-south-33')
    furnish_old.build(packs['qilin-south-34'], 'qilin-south-34')
    branches32 = furnish_32.build(packs['qilin-south-32'], 'qilin-south-32')

    # Verify 32栋 furnishings & clearances right inside Blender!
    clearances, furnish_counts = verify_furnish32(branches32, roots['qilin-south-32'])

    # 2. Add terrain patches (grades32.json covers 32 & 33-32 courtyard; grades.json covers 33 west & 34 yard)
    gcol = D.collections.new('参考地形 · R74.4 样方')
    top.children.link(gcol)
    g32 = json.loads((HERE / 'grades32.json').read_text(encoding='utf-8'))
    add_terrain_patch(gcol, '32栋及中庭 · R74.4 地形', g32['32'], PADS['qilin-south-32'])
    g3334 = json.loads((HERE / 'grades.json').read_text(encoding='utf-8'))
    add_terrain_patch(gcol, '34栋南院 · R74.4 地形', g3334['34'], PADS['qilin-south-34'])

    # 3. Install multi-angle inspection cameras
    cam_col = D.collections.new('核验机位')
    scene.collection.children.link(cam_col)
    cam_objs = {}
    for i, (key, (eye, target, lens, az, ev, label)) in enumerate(CAMERAS.items(), 1):
        cdata = D.cameras.new(f'{i:02d} · {key} · {label}')
        cdata.sensor_width = 36.0
        cdata.lens = lens
        cdata.clip_start = 0.06
        cdata.clip_end = 5000.0
        cobj = D.objects.new(cdata.name, cdata)
        cam_col.objects.link(cobj)
        cobj.location = eye
        cobj.rotation_euler = (Vector(target) - Vector(eye)).to_track_quat('-Z', 'Y').to_euler()
        cam_objs[key] = (i, cobj, az, ev)
        marker = scene.timeline_markers.new(f'{i:02d} {key}', frame=i)
        marker.camera = cobj
        if i == 1:
            scene.camera = cobj

    scene.frame_start = 1
    scene.frame_end = len(CAMERAS)
    out_dir.mkdir(parents=True, exist_ok=True)

    if save_blend:
        blend_path = (out_dir / 'qilin_south_32_miniscene.blend').resolve()
        bpy.context.preferences.filepaths.save_version = 0
        bpy.ops.wm.save_as_mainfile(filepath=str(blend_path), compress=True)
        print('SAVED BLEND:', blend_path, flush=True)

    # Render requested views (frame_set syncs timeline camera markers!)
    sky = scene.world.node_tree.nodes.get('NishitaSky')
    rendered = []
    for key in render_views:
        if key not in cam_objs:
            raise KeyError(key)
        frame_idx, cobj, az, ev = cam_objs[key]
        scene.frame_set(frame_idx)
        scene.camera = cobj
        if sky:
            sky.sun_rotation = math.radians(az)
        scene.view_settings.exposure = ev
        img_path = (out_dir / f'{prefix}_{key}.png').resolve()
        scene.render.filepath = str(img_path)
        bpy.ops.render.render(write_still=True)
        rendered.append(str(img_path))
        print('RENDERED:', img_path, flush=True)

    summary = {
        'shell32': [r for r in mc.report() if r['id'] == 'qilin-south-32'][0],
        'furnish32': furnish_counts,
        'clearances32': clearances,
        'rendered': rendered,
    }
    (out_dir / f'{prefix}_report.json').write_text(
        json.dumps(summary, ensure_ascii=False, indent=2) + '\n', encoding='utf-8'
    )


if __name__ == '__main__':
    argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    ap = argparse.ArgumentParser()
    ap.add_argument('--out', type=Path, default=Path('review'))
    ap.add_argument('--prefix', default='r01')
    ap.add_argument('--views', nargs='*', default=list(CAMERAS))
    ap.add_argument('--samples', type=int, default=40)
    ap.add_argument('--no-save', action='store_true')
    args = ap.parse_args(argv)
    build_miniscene(args.out, args.prefix, not args.no_save, args.views, args.samples)

# SPDX-License-Identifier: GPL-3.0-only
"""Local editable Blender 5.2 mini-scene and multi-angle Cycles check for Zhuyuan East Wing.

Run from repository root:
  blender --factory-startup -b --python-exit-code 1 \
      -P src/districts/center/lakeside_scene.py -- --blend review/zhuyuan_east_local.blend --render review
"""
import argparse
import json
import math
from pathlib import Path
import sys

import bpy
from mathutils import Vector

sys.dont_write_bytecode = True
HERE = Path(__file__).resolve().parent
DISTRICTS = HERE.parent
FACADE78 = DISTRICTS / 'facade78'
for p in (DISTRICTS, FACADE78, HERE):
    if str(p) not in sys.path:
        sys.path.insert(0, str(p))

from scene import MeshCollector
from surfaces import dress as base_dress, linear
import materials as center_materials
import lakeside
import model as south_row_model

D = bpy.data
C = bpy.context

SOUTH_PAD_Z = 6.546529576857204


def child_col(parent, name):
    col = D.collections.new(name)
    parent.children.link(col)
    return col


def build_site_into_collection(parent_col, site, pad_z, grouped=False):
    """Instantiate a MeshCollector site as editable Blender mesh objects."""
    sid = site['id']
    x0, y0 = site['xy']
    root_col = child_col(parent_col, site['name'])
    root = D.objects.new(f'基点 / {sid}', None)
    root.empty_display_type = 'CIRCLE'
    root.empty_display_size = .65
    root.location = (x0, y0, pad_z)
    root['site'] = sid
    root['parcel'] = site['pad']
    root_col.objects.link(root)

    sub_cols = {}
    def target_col(label):
        if not grouped:
            return root_col
        prefix = label.split(' · ')[0]
        if prefix in ('东翼', '屋顶金字', '屋顶'):
            key = '01 · 东侧三层格构翼与金字'
        elif prefix == '西翼':
            key = '02 · 西侧退进五窗翼与外梯'
        elif prefix in ('露台', '弧棚'):
            key = '03 · 二层露台与弧形透光棚'
        else:
            key = '04 · 滨湖一层矮楼与夹层'
        if key not in sub_cols:
            sub_cols[key] = child_col(root_col, key)
        return sub_cols[key]

    objs = []
    for i, part in enumerate(site['parts']):
        label = part['name']
        name = f'{sid} {i:03d} / {label}'
        mesh = D.meshes.new(name)
        mesh.from_pydata([(px - x0, py - y0, pz) for px, py, pz in part['verts']], [], part['faces'])
        mesh.update()
        if mesh.validate(verbose=False):
            raise RuntimeError('Invalid mesh geometry: ' + name)
        obj = D.objects.new(name, mesh)
        target_col(label).objects.link(obj)
        obj.parent = root
        obj['part'] = label
        obj['site'] = sid
        obj['swatch'] = part['material']
        base_dress(obj)
        center_materials.dress(obj)
        objs.append(obj)
    return root_col, root, objs


def make_simple_mat(name, rgb, rough=.75, metallic=0.0, trans=0.0, ior=1.45):
    mat = D.materials.new(name)
    mat.diffuse_color = (*rgb, 1.0)
    bs = next(n for n in mat.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
    bs.inputs['Base Color'].default_value = (*rgb, 1.0)
    bs.inputs['Roughness'].default_value = rough
    bs.inputs['Metallic'].default_value = metallic
    if trans > 0:
        bs.inputs['Transmission Weight'].default_value = trans
        bs.inputs['IOR'].default_value = ior
    return mat


def make_water_mat():
    mat = D.materials.new('参考 · 宁荫湖水面')
    tree = mat.node_tree
    bs = next(n for n in tree.nodes if n.type == 'BSDF_PRINCIPLED')
    bs.inputs['Base Color'].default_value = (.055, .105, .095, 1.0)
    bs.inputs['Roughness'].default_value = .065
    bs.inputs['IOR'].default_value = 1.333
    bs.inputs['Coat Weight'].default_value = .35
    bs.inputs['Coat Roughness'].default_value = .04
    tex = tree.nodes.new('ShaderNodeTexCoord')
    noise = tree.nodes.new('ShaderNodeTexNoise')
    noise.inputs['Scale'].default_value = 1.8
    noise.inputs['Detail'].default_value = 5.0
    noise.inputs['Roughness'].default_value = .55
    bump = tree.nodes.new('ShaderNodeBump')
    bump.inputs['Strength'].default_value = .045
    bump.inputs['Distance'].default_value = .015
    tree.links.new(tex.outputs['Object'], noise.inputs['Vector'])
    tree.links.new(noise.outputs['Fac'], bump.inputs['Height'])
    tree.links.new(bump.outputs['Normal'], bs.inputs['Normal'])
    return mat


def make_ground_mat():
    mat = D.materials.new('参考 · 校园草坡与石岸')
    tree = mat.node_tree
    bs = next(n for n in tree.nodes if n.type == 'BSDF_PRINCIPLED')
    bs.inputs['Roughness'].default_value = .88
    tex = tree.nodes.new('ShaderNodeTexCoord')
    n1 = tree.nodes.new('ShaderNodeTexNoise')
    n1.inputs['Scale'].default_value = .35
    n1.inputs['Detail'].default_value = 6.0
    ramp = tree.nodes.new('ShaderNodeValToRGB')
    ramp.color_ramp.elements[0].position = .25
    ramp.color_ramp.elements[0].color = (.095, .145, .055, 1.0)
    ramp.color_ramp.elements[1].position = .78
    ramp.color_ramp.elements[1].color = (.165, .215, .085, 1.0)
    bump = tree.nodes.new('ShaderNodeBump')
    bump.inputs['Strength'].default_value = .25
    bump.inputs['Distance'].default_value = .02
    tree.links.new(tex.outputs['Object'], n1.inputs['Vector'])
    tree.links.new(n1.outputs['Fac'], ramp.inputs['Fac'])
    tree.links.new(ramp.outputs['Color'], bs.inputs['Base Color'])
    tree.links.new(n1.outputs['Fac'], bump.inputs['Height'])
    tree.links.new(bump.outputs['Normal'], bs.inputs['Normal'])
    return mat


def add_context_ground(col):
    """Smooth local slope connecting lakeshore (Y=-206, Z~0.2m) up to East Wing (3.6m) & South Row (6.5m).
    Drops cleanly beneath lake level (-2.5m) north of the shore so R74.4 water shows."""
    nx, ny = 56, 44
    x0, x1 = -280.0, -140.0
    y0, y1 = -300.0, -203.0
    verts, faces = [], []
    for j in range(ny + 1):
        v = j / ny
        y = y0 + (y1 - y0) * v
        if y >= -206.5:
            # Drop below water (-2.50m) north of the lakeshore embankment
            t = (y - (-206.5)) / 3.5
            z = .35 - 3.60 * t
        elif y >= -224.0:
            t = (-206.5 - y) / 17.5
            z = .35 + 2.15 * t
        elif y >= -260.0:
            t = (-224.0 - y) / 36.0
            z = 2.50 + 3.05 * t
        else:
            t = min(1.0, (-260.0 - y) / 20.0)
            z = 5.55 + 1.15 * t
        for i in range(nx + 1):
            u = i / nx
            x = x0 + (x1 - x0) * u
            dz_w = -0.85 * max(0.0, min(1.0, (-215.0 - x) / 35.0)) * (1.0 - max(0.0, (-265.0 - y) / 25.0))
            if y >= -206.5:
                dz_w = 0.0
            verts.append((x, y, z + dz_w))
            if i and j:
                idx = len(verts) - 1
                prev = idx - (nx + 1)
                faces.append((prev - 1, prev, idx, idx - 1))
    mesh = D.meshes.new('参考地形 · 竹园坡面')
    mesh.from_pydata(verts, [], faces)
    mesh.update()
    mesh.materials.append(make_ground_mat())
    ob = D.objects.new('参考地形 · 竹园坡面', mesh)
    col.objects.link(ob)
    return ob


def load_r74_context(parent_col, context_json=None):
    """Load read-only R74.4 lake water, shore, West Wing, and (hidden) old East Wing for before/after."""
    ctx_col = child_col(parent_col, '参考上下文（只读载入）')
    old_east_col = child_col(ctx_col, '旧版 R74.4 湖畔东翼（对比用）')
    add_context_ground(ctx_col)

    # Load R78 South Row (center-zhuyuan) for full scale & sightline verification
    m_south = MeshCollector()
    m_south.district = 'center'
    south_row_model.build(m_south)
    build_site_into_collection(ctx_col, m_south.sites['center-zhuyuan'], SOUTH_PAD_Z, grouped=False)

    if not context_json or not context_json.is_file():
        return ctx_col, old_east_col

    m_water = make_water_mat()
    m_shore = make_simple_mat('参考 · 驳岸石', (.32, .30, .27), rough=.85)
    m_old_red = make_simple_mat('参考 · 旧红墙', tuple(linear(c) for c in (165, 71, 57)), rough=.75)
    m_old_trim = make_simple_mat('参考 · 旧浅件', (.66, .64, .60), rough=.55)

    for it in json.loads(context_json.read_text(encoding='utf-8')):
        name = it['name']
        # Skip old South Row (replaced by R78 center-zhuyuan above) and old detached lobby
        if '南排' in name or '南翼' in name or '前台大厅' in name:
            continue
        is_old_east = ('湖畔东翼' in name or '露台与弧形雨棚' in name)
        mesh = D.meshes.new('R74 / ' + name)
        mesh.from_pydata(it['verts'], [], it['faces'])
        mesh.update()
        if '水面' in name and not any(k in name for k in ('水岸', '浅滩', '散石')):
            mesh.materials.append(m_water)
        elif any(k in name for k in ('水岸', '浅滩', '散石')):
            mesh.materials.append(m_shore)
        elif '露台与弧形雨棚' in name or '客房与遮阳格栅' in name:
            mesh.materials.append(m_old_trim)
        else:
            mesh.materials.append(m_old_red)
        ob = D.objects.new('R74 / ' + name, mesh)
        (old_east_col if is_old_east else ctx_col).objects.link(ob)

    # Hide old East Wing by default in saved scene
    old_east_col.hide_viewport = True
    old_east_col.hide_render = True
    return ctx_col, old_east_col


def add_interior_lights(parent_col, root):
    """Subtle warm dining room area lights inside the 1F lakeside glazed pavilion."""
    for i, lx in enumerate((-7.5, -4.9, -2.4)):
        ld = D.lights.new(f'滨湖矮楼 · 室内暖光 {i + 1}', 'AREA')
        ld.color = (1.0, .78, .55)
        ld.energy = 38.0
        ld.size = 1.4
        lo = D.objects.new(ld.name, ld)
        lo.visible_glossy = False
        lo.visible_transmission = False
        parent_col.objects.link(lo)
        lo.parent = root
        c, s = math.cos(lakeside.ANGLE), math.sin(lakeside.ANGLE)
        ly = 17.6
        lo.location = (lx * c - ly * s, lx * s + ly * c, 2.95)


def setup_world_and_render(scene, samples=48, res=(1280, 800), device='CPU'):
    scene.unit_settings.system = 'METRIC'
    world = D.worlds.new('中心区 · 午后晴空')
    scene.world = world
    tree = world.node_tree
    tree.nodes.clear()
    out = tree.nodes.new('ShaderNodeOutputWorld')
    out.location = (420, 0)
    bg = tree.nodes.new('ShaderNodeBackground')
    bg.location = (180, 0)
    bg.inputs['Strength'].default_value = .115
    sky = tree.nodes.new('ShaderNodeTexSky')
    sky.location = (-160, 0)
    sky.sky_type = 'MULTIPLE_SCATTERING'
    sky.sun_disc = True
    sky.sun_size = math.radians(.65)
    sky.sun_intensity = 1.0
    # Warm WSW afternoon sun matching hotel-ref.jpg (lit right/west end wall, shaded grid recesses!)
    sky.sun_elevation = math.radians(26.0)
    sky.sun_rotation = math.radians(234.0)
    if hasattr(sky, 'air_density'):
        sky.air_density = 1.15
    if hasattr(sky, 'dust_density'):
        sky.dust_density = 1.1
    tree.links.new(sky.outputs['Color'], bg.inputs['Color'])
    tree.links.new(bg.outputs['Background'], out.inputs['Surface'])

    scene.render.engine = 'CYCLES'
    scene.cycles.device = device
    scene.cycles.samples = samples
    scene.cycles.use_adaptive_sampling = True
    scene.cycles.adaptive_threshold = .02
    scene.cycles.use_denoising = True
    scene.cycles.max_bounces = 8
    scene.cycles.diffuse_bounces = 4
    scene.cycles.glossy_bounces = 4
    scene.cycles.transmission_bounces = 6
    scene.cycles.transparent_max_bounces = 8
    scene.cycles.sample_clamp_indirect = 8.0
    scene.render.resolution_x, scene.render.resolution_y = res
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = 'PNG'
    scene.render.image_settings.color_mode = 'RGB'
    scene.view_settings.view_transform = 'AgX'
    scene.view_settings.look = 'AgX - Medium High Contrast'
    scene.view_settings.exposure = .95


def camera_specs():
    return [
        ('01_lake_match',       '湖岸对望（对照实拍）',   (-220.0, -171.0, 5.8),  (-182.0, -242.5, 9.6),  46.0, .60),
        ('02_canopy_terrace',   '二层露台与弧棚近景',     (-198.5, -231.0, 10.6), (-181.5, -242.0, 10.4), 26.0, .66),
        ('03_pavilion_close',   '滨湖矮楼与排风扇近景',   (-197.5, -214.0, 5.4),  (-184.5, -229.5, 6.4),  30.0, .74),
        ('04_west_ladder_stair','西侧五窗翼爬梯与外梯',   (-213.0, -229.0, 8.4),  (-195.5, -245.5, 8.2),  28.0, .55),
        ('05_overview_southrow','鸟瞰东翼与南排衔接',     (-194.0, -192.0, 34.0), (-195.0, -256.0, 10.5), 28.0, .56),
        ('06_rear_east_check',  '东南背面与接地复核',     (-148.0, -274.0, 11.2), (-178.0, -249.5, 9.2),  28.0, .68),
    ]


def setup_cameras(scene):
    """6 verification cameras bound to timeline frames 1..6."""
    cam_col = child_col(scene.collection, '核验机位')
    # (key, title, pos, target, lens, exposure)
    specs = camera_specs()
    scene.frame_start = 1
    scene.frame_end = len(specs)
    cams = []
    for idx, (key, title, pos, tgt, lens, ev) in enumerate(specs, 1):
        cd = D.cameras.new(f'机位 {idx:02d} · {title}')
        cd.lens = lens
        cd.sensor_width = 36.0
        cd.clip_start = .08
        cd.clip_end = 5000.0
        co = D.objects.new(cd.name, cd)
        cam_col.objects.link(co)
        co.location = pos
        co.rotation_euler = (Vector(tgt) - Vector(pos)).to_track_quat('-Z', 'Y').to_euler()
        co['view_key'] = key
        co['exposure'] = ev
        marker = scene.timeline_markers.new(cd.name, frame=idx)
        marker.camera = co
        if idx == 1:
            scene.camera = co
        cams.append((idx, key, co, ev))
    return cams


def main():
    argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    ap = argparse.ArgumentParser()
    ap.add_argument('--blend', type=Path, help='Output editable .blend path')
    ap.add_argument('--render', type=Path, help='Output directory for Cycles PNG renders')
    ap.add_argument('--context', type=Path, help='Optional extracted local context JSON')
    ap.add_argument('--samples', type=int, default=48)
    ap.add_argument('--width', type=int, default=1200)
    ap.add_argument('--height', type=int, default=800)
    ap.add_argument('--device', default='CPU', choices=('CPU', 'METAL'))
    ap.add_argument('--views', nargs='*', help='Optional subset of view keys to render')
    ap.add_argument('--before', action='store_true', help='Also render 00_before_r74.png from cam 01')
    args = ap.parse_args(argv)
    if bpy.data.filepath or not bpy.app.background:
        ap.error('Use Blender --factory-startup -b without an open project')
    if args.context and not args.context.is_file():
        ap.error('Missing optional context file')
    if args.before and not args.context:
        ap.error('--before requires --context with the original geometry')
    if args.blend and args.blend.exists():
        ap.error('Specify a new .blend output path')

    # Clear default scene
    scene = C.scene
    scene.name = '中心区 · 竹园湖畔东翼复核'
    for ob in list(D.objects):
        D.objects.remove(ob, do_unlink=True)

    # Build new Lakeside East Wing
    m = MeshCollector()
    m.district = 'center'
    lakeside.build(m)
    new_col, root, _ = build_site_into_collection(
        scene.collection, m.sites['center-zhuyuan-east'], lakeside.PAD_Z, grouped=True
    )
    add_interior_lights(new_col, root)

    # Load read-only campus context (South Row, water, shore, West Wing, hidden old East Wing)
    _, old_east_col = load_r74_context(scene.collection, args.context)

    setup_world_and_render(scene, samples=args.samples, res=(args.width, args.height), device=args.device)
    cams = setup_cameras(scene)

    note = D.texts.new('中心区 · 湖畔东翼说明')
    note.write('华南农业大学中心区 · 竹园宾馆湖畔东翼（03148d54-005f-426a-99f6-f6ea00ca288f）\n')
    note.write('时间线 1–6 帧切换六个检查机位。新建建筑位于「竹园宾馆 · 湖畔东翼」集合，\n')
    note.write('南排与湖岸为只读上下文参考。详见 src/districts/center/lakeside.md。\n')
    note.use_fake_user = True

    if args.blend:
        args.blend.parent.mkdir(parents=True, exist_ok=True)
        C.preferences.filepaths.save_version = 0
        bpy.ops.wm.save_as_mainfile(filepath=str(args.blend.resolve()), compress=True)
        print('SAVED BLEND:', args.blend.resolve(), flush=True)

    if args.render:
        args.render.mkdir(parents=True, exist_ok=True)
        if args.before and old_east_col:
            # Render same-camera R74.4 baseline
            new_col.hide_render = True
            old_east_col.hide_render = False
            idx0, _, cam0, ev0 = cams[0]
            scene.frame_set(idx0)
            scene.camera = cam0
            scene.view_settings.exposure = ev0
            scene.render.filepath = str((args.render / '00_before_r74.png').resolve())
            bpy.ops.render.render(write_still=True)
            old_east_col.hide_render = True
            new_col.hide_render = False

        wanted = set(args.views) if args.views else None
        for idx, key, cam_obj, ev in cams:
            if wanted and key not in wanted:
                continue
            scene.frame_set(idx)
            scene.camera = cam_obj
            scene.view_settings.exposure = ev
            scene.render.filepath = str((args.render / f'{key}.png').resolve())
            bpy.ops.render.render(write_still=True)
            print('RENDERED:', key, flush=True)


if __name__ == '__main__':
    main()

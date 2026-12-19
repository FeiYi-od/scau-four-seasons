# SPDX-License-Identifier: GPL-3.0-only
"""Local editable Blender 5.2 mini-scene and multi-angle Cycles check for Tianjiabing Gymnasium.

Run from repository root:
  blender --factory-startup -b --python-exit-code 1 \
      -P src/districts/center/gymnasium_scene.py -- \
      --blend review/tianjiabing_local.blend --render review/tianjiabing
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
REPO_ROOT = DISTRICTS.parent.parent
FACADE78 = DISTRICTS / 'facade78'
for p in (DISTRICTS, FACADE78, HERE):
    if str(p) not in sys.path:
        sys.path.insert(0, str(p))

from scene import MeshCollector
from surfaces import dress as base_dress, linear
import materials as center_materials
import gymnasium
import lakeside

D = bpy.data
C = bpy.context

YELLOW_BLEND = REPO_ROOT / 'models' / 'xiaohuang' / 'yellow.blend'
BLUE_BLEND = REPO_ROOT / 'models' / 'xiaolan' / 'blue.blend'

# Existing R57 shared bike placements north of way/205485826 (reused verbatim, never duplicated)
R57_BIKES = [
    {'name': 'R57 · 135 · 小黄 · 田家炳体育馆', 'kind': 'yellow', 'pos': (-83.493, -190.104, 8.488), 'rot_z': -1.5736},
    {'name': 'R57 · 136 · 小黄 · 田家炳体育馆', 'kind': 'yellow', 'pos': (-80.935, -190.101, 8.745), 'rot_z': -1.5683},
    {'name': 'R57 · 137 · 小黄 · 田家炳体育馆', 'kind': 'yellow', 'pos': (-81.865, -190.176, 8.652), 'rot_z': -1.6139},
    {'name': 'R57 · 138 · 小蓝 · 田家炳体育馆', 'kind': 'blue',   'pos': (-79.725, -190.105, 8.863), 'rot_z': -1.6040},
]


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
    root.empty_display_size = 0.85
    root.location = (x0, y0, pad_z)
    root['site'] = sid
    root['parcel'] = site['pad']
    root_col.objects.link(root)

    sub_cols = {}
    def target_col(label):
        if not grouped:
            return root_col
        prefix = label.split(' · ')[0]
        if prefix in ('基座', '柱网'):
            key = '01 · 主体柱网与毛石基座'
        elif prefix in ('主场立面', '绿百叶高窗'):
            key = '02 · 主场白砖立面与绿百叶'
        elif prefix == '南入口':
            key = '03 · 南入口雨棚坡道与门厅'
        elif prefix in ('北翼三层', '玻璃楼梯厅'):
            key = '04 · 北侧三层翼与玻璃楼梯厅'
        else:
            key = '05 · 波浪钢桁架屋盖与挑檐'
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


def make_simple_mat(name, rgb, rough=0.75, metallic=0.0):
    mat = D.materials.new(name)
    mat.diffuse_color = (*rgb, 1.0)
    bs = next(n for n in mat.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
    bs.inputs['Base Color'].default_value = (*rgb, 1.0)
    bs.inputs['Roughness'].default_value = rough
    bs.inputs['Metallic'].default_value = metallic
    return mat


def make_water_mat():
    mat = D.materials.new('参考 · 宁荫湖水面')
    tree = mat.node_tree
    bs = next(n for n in tree.nodes if n.type == 'BSDF_PRINCIPLED')
    bs.inputs['Base Color'].default_value = (0.048, 0.098, 0.082, 1.0)
    bs.inputs['Roughness'].default_value = 0.055
    bs.inputs['IOR'].default_value = 1.333
    bs.inputs['Coat Weight'].default_value = 0.40
    bs.inputs['Coat Roughness'].default_value = 0.035
    tex = tree.nodes.new('ShaderNodeTexCoord')
    noise = tree.nodes.new('ShaderNodeTexNoise')
    noise.inputs['Scale'].default_value = 1.6
    noise.inputs['Detail'].default_value = 5.0
    noise.inputs['Roughness'].default_value = 0.55
    bump = tree.nodes.new('ShaderNodeBump')
    bump.inputs['Strength'].default_value = 0.04
    bump.inputs['Distance'].default_value = 0.015
    tree.links.new(tex.outputs['Object'], noise.inputs['Vector'])
    tree.links.new(noise.outputs['Fac'], bump.inputs['Height'])
    tree.links.new(bump.outputs['Normal'], bs.inputs['Normal'])
    return mat


def make_grass_mat():
    mat = D.materials.new('参考 · 校园地貌草坡')
    tree = mat.node_tree
    bs = next(n for n in tree.nodes if n.type == 'BSDF_PRINCIPLED')
    bs.inputs['Roughness'].default_value = 0.88
    tex = tree.nodes.new('ShaderNodeTexCoord')
    n1 = tree.nodes.new('ShaderNodeTexNoise')
    n1.inputs['Scale'].default_value = 0.25
    n1.inputs['Detail'].default_value = 6.0
    ramp = tree.nodes.new('ShaderNodeValToRGB')
    ramp.color_ramp.elements[0].position = 0.24
    ramp.color_ramp.elements[0].color = (0.088, 0.145, 0.048, 1.0)
    ramp.color_ramp.elements[1].position = 0.78
    ramp.color_ramp.elements[1].color = (0.160, 0.220, 0.075, 1.0)
    bump = tree.nodes.new('ShaderNodeBump')
    bump.inputs['Strength'].default_value = 0.22
    bump.inputs['Distance'].default_value = 0.025
    tree.links.new(tex.outputs['Object'], n1.inputs['Vector'])
    tree.links.new(n1.outputs['Fac'], ramp.inputs['Fac'])
    tree.links.new(ramp.outputs['Color'], bs.inputs['Base Color'])
    tree.links.new(n1.outputs['Fac'], bump.inputs['Height'])
    tree.links.new(bump.outputs['Normal'], bs.inputs['Normal'])
    return mat


def make_asphalt_mat():
    mat = D.materials.new('参考 · 校园柏油路')
    tree = mat.node_tree
    bs = next(n for n in tree.nodes if n.type == 'BSDF_PRINCIPLED')
    bs.inputs['Roughness'].default_value = 0.78
    tex = tree.nodes.new('ShaderNodeTexCoord')
    n1 = tree.nodes.new('ShaderNodeTexNoise')
    n1.inputs['Scale'].default_value = 8.0
    n1.inputs['Detail'].default_value = 6.0
    ramp = tree.nodes.new('ShaderNodeValToRGB')
    ramp.color_ramp.elements[0].position = 0.25
    ramp.color_ramp.elements[0].color = (0.11, 0.115, 0.12, 1.0)
    ramp.color_ramp.elements[1].position = 0.80
    ramp.color_ramp.elements[1].color = (0.18, 0.185, 0.19, 1.0)
    tree.links.new(tex.outputs['Object'], n1.inputs['Vector'])
    tree.links.new(n1.outputs['Fac'], ramp.inputs['Fac'])
    tree.links.new(ramp.outputs['Color'], bs.inputs['Base Color'])
    return mat


def add_fallback_ground(col):
    """Fallback sloped ground matching sampled R78 terrain grid when no extracted context JSON is supplied."""
    nx, ny = 48, 48
    x0, x1 = -170.0, -45.0
    y0, y1 = -335.0, -165.0
    verts, faces = [], []
    for j in range(ny + 1):
        y = y0 + (y1 - y0) * j / ny
        for i in range(nx + 1):
            x = x0 + (x1 - x0) * i / nx
            # Flat pad inside footprint [-118.5..-69.2] x [-299.5..-205] at Z=10.81
            # Dropping west toward road (Z=7.6 -> 4.3) and north toward NW slope (Z=4.8 -> 9.9)
            if -118.5 <= x <= -69.2 and -299.5 <= y <= -205.0:
                z = 10.81
            else:
                z = 10.81
                if x < -118.5:
                    t = min(1.0, (-118.5 - x) / 14.0)
                    z_road = 7.6 - 3.3 * max(0.0, min(1.0, (y - (-295.0)) / 100.0))
                    z = z * (1.0 - t) + z_road * t
                if y > -205.0:
                    t = min(1.0, (y - (-205.0)) / 14.0)
                    z_n = 4.4 + 5.6 * max(0.0, min(1.0, (x - (-125.0)) / 60.0))
                    z = z * (1.0 - t) + z_n * t
                if x > -69.2:
                    z += min(3.2, (x - (-69.2)) * 0.28)
            verts.append((x, y, z))
            if i and j:
                idx = len(verts) - 1
                prev = idx - (nx + 1)
                faces.append((prev - 1, prev, idx, idx - 1))
    mesh = D.meshes.new('参考地形 · 场坪回退坡面')
    mesh.from_pydata(verts, [], faces)
    mesh.update()
    mesh.materials.append(make_grass_mat())
    ob = D.objects.new('参考地形 · 场坪回退坡面', mesh)
    col.objects.link(ob)


def reuse_existing_r57_bikes(ctx_col):
    """Reuse repo's existing Xiaohuang & Xiaolan bike collections at the 4 existing R57 placements."""
    templates = {}
    for kind, blend_path, col_name in (
        ('yellow', YELLOW_BLEND, '小黄 · 紫荆出行'),
        ('blue',   BLUE_BLEND,   '小蓝 · 哈啰'),
    ):
        if not blend_path.is_file():
            continue
        with D.libraries.load(str(blend_path), link=False) as (data_from, data_to):
            if col_name in data_from.collections:
                data_to.collections = [col_name]
        loaded = D.collections.get(col_name)
        if loaded:
            templates[kind] = loaded

    bike_col = child_col(ctx_col, '既有 R57 共享单车（只读复用）')
    for info in R57_BIKES:
        tpl = templates.get(info['kind'])
        if not tpl:
            continue
        inst = D.objects.new(info['name'], None)
        inst.instance_type = 'COLLECTION'
        inst.instance_collection = tpl
        inst.location = info['pos']
        inst.rotation_euler = (0.0, 0.0, info['rot_z'])
        bike_col.objects.link(inst)


def load_context(parent_col, context_json=None):
    """Load read-only R78 terrain, roads, Ningyin Lake, Lakeside East Wing, R57 bikes & hidden old gym."""
    ctx_col = child_col(parent_col, '参考上下文（只读载入）')
    old_gym_col = child_col(ctx_col, '旧版 R78 田家炳体育馆（对比用）')

    # Include Round 1 Lakeside East Wing in lakefront context so NW view matches real panorama
    m_east = MeshCollector()
    m_east.district = 'center'
    lakeside.build(m_east)
    build_site_into_collection(ctx_col, m_east.sites['center-zhuyuan-east'], lakeside.PAD_Z, grouped=False)

    # Reuse repo's 4 existing R57 bikes north of the building
    reuse_existing_r57_bikes(ctx_col)

    if not context_json or not context_json.is_file():
        add_fallback_ground(ctx_col)
        return ctx_col, old_gym_col

    m_grass = make_grass_mat()
    m_road = make_asphalt_mat()
    m_walk = make_simple_mat('参考 · 人行道铺装', (0.48, 0.46, 0.43), rough=0.82)
    m_curb = make_simple_mat('参考 · 路缘石与驳岸', (0.38, 0.36, 0.33), rough=0.84)
    m_line = make_simple_mat('参考 · 道路标线', (0.82, 0.78, 0.65), rough=0.65)
    m_water = make_water_mat()
    m_old_box = make_simple_mat('参考 · 旧体育馆盒体', tuple(linear(c) for c in (212, 208, 198)), rough=0.72)
    m_old_roof = make_simple_mat('参考 · 旧体育馆屋顶', (0.42, 0.44, 0.45), rough=0.58, metallic=0.35)
    m_old_win = make_simple_mat('参考 · 旧体育馆窗面', (0.20, 0.30, 0.33), rough=0.22)

    data = json.loads(context_json.read_text(encoding='utf-8'))
    for it in data.get('objects', []):
        name = it['name']
        # Skip R74 generic building plinth skirts that wrapped the old box and might poke through our new plinth
        if name.startswith(('R74 · 坡地台基', 'R74 · 建筑外墙 · 水平散水')):
            continue
        mesh = D.meshes.new('R78 / ' + name)
        mesh.from_pydata(it['verts'], [], it['faces'])
        mesh.update()
        is_old_gym = (name == '田家炳体育馆 ｜ 205485826')
        if is_old_gym:
            for m_it in (m_old_box, m_old_roof, m_old_win):
                mesh.materials.append(m_it)
            src_mats = it.get('mats', [])
            f_mats = it.get('f_mats', [])
            for poly, mi in zip(mesh.polygons, f_mats):
                mname = src_mats[mi] if mi < len(src_mats) else ''
                if any(k in mname for k in ('屋', '顶', 'alum', 'tin', 'slate')):
                    poly.material_index = 1
                elif any(k in mname for k in ('窗', '玻', 'glass', 'shade')):
                    poly.material_index = 2
                else:
                    poly.material_index = 0
        elif '水面' in name and not any(k in name for k in ('水岸', '散石')):
            mesh.materials.append(m_water)
        elif '五山地貌' in name:
            mesh.materials.append(m_grass)
        elif '车行道' in name or '车道缘面' in name:
            mesh.materials.append(m_road)
        elif '中心虚线' in name:
            mesh.materials.append(m_line)
        elif '人行道' in name or '铺地' in name:
            mesh.materials.append(m_walk)
        else:
            mesh.materials.append(m_curb)
        ob = D.objects.new('R78 / ' + name, mesh)
        (old_gym_col if is_old_gym else ctx_col).objects.link(ob)

    old_gym_col.hide_viewport = True
    old_gym_col.hide_render = True
    return ctx_col, old_gym_col


def add_interior_lights(parent_col, root):
    """Warm interior foyer lights inside South Entrance and West Glass Staircase Atrium."""
    specs = [
        ('南入口门厅 · 室内灯', (0.0, -gymnasium.HALF_L + 2.2, 2.80), 160.0, 2.8, (1.0, 0.90, 0.76)),
        ('西玻璃厅 · 首层暖光', (-gymnasium.HALF_W + 2.2, 33.7, 2.85), 220.0, 3.0, (1.0, 0.78, 0.50)),
        ('西玻璃厅 · 楼梯中层光', (-gymnasium.HALF_W + 2.0, 33.7, 7.60), 260.0, 3.2, (0.98, 0.96, 0.92)),
        ('西玻璃厅 · 楼梯高层光', (-gymnasium.HALF_W + 2.0, 33.7, 11.40), 220.0, 3.0, (0.96, 0.97, 0.95)),
    ]
    c, s = math.cos(gymnasium.ANGLE), math.sin(gymnasium.ANGLE)
    for name, (lx, ly, lz), energy, size, col in specs:
        ld = D.lights.new(name, 'AREA')
        ld.color = col
        ld.energy = energy
        ld.size = size
        lo = D.objects.new(name, ld)
        lo.visible_glossy = False
        lo.visible_transmission = False
        parent_col.objects.link(lo)
        lo.parent = root
        lo.location = (lx * c - ly * s, lx * s + ly * c, lz)


def setup_world_and_render(scene, samples=48, res=(1280, 800), device='CPU'):
    scene.unit_settings.system = 'METRIC'
    world = D.worlds.new('中心区 · 晴朗午后日光')
    scene.world = world
    tree = world.node_tree
    tree.nodes.clear()
    out = tree.nodes.new('ShaderNodeOutputWorld')
    out.location = (420, 0)
    bg = tree.nodes.new('ShaderNodeBackground')
    bg.location = (180, 0)
    bg.inputs['Strength'].default_value = 0.115
    sky = tree.nodes.new('ShaderNodeTexSky')
    sky.location = (-160, 0)
    sky.sky_type = 'MULTIPLE_SCATTERING'
    sky.sun_disc = True
    sky.sun_size = math.radians(0.65)
    sky.sun_intensity = 1.0
    # Clear afternoon WSW sunlight lighting both South and West facades with crisp column relief
    sky.sun_elevation = math.radians(32.0)
    sky.sun_rotation = math.radians(228.0)
    if hasattr(sky, 'air_density'):
        sky.air_density = 1.1
    if hasattr(sky, 'dust_density'):
        sky.dust_density = 1.0
    tree.links.new(sky.outputs['Color'], bg.inputs['Color'])
    tree.links.new(bg.outputs['Background'], out.inputs['Surface'])

    scene.render.engine = 'CYCLES'
    scene.cycles.device = device
    scene.cycles.samples = samples
    scene.cycles.use_adaptive_sampling = True
    scene.cycles.adaptive_threshold = 0.02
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
    scene.view_settings.exposure = 0.72


def camera_specs():
    return [
        ('01_sw_road_match',        '西南路口对望（对照实拍1）', (-147.0, -330.0, 11.2), (-96.0, -264.0, 18.8),  25.0, 0.44),
        ('02_nw_lake_match',        '宁荫湖北岸对望（对照实拍2）', (-232.0, -168.0, 4.8),  (-115.0, -242.0, 16.5), 34.0, 0.46),
        ('03_south_entrance_close', '南入口门厅雨棚与铭牌近景',  (-100.5, -315.5, 13.0), (-93.2, -298.5, 15.6),  28.0, 0.48),
        ('04_west_lobby_stair',     '西侧通高玻璃楼梯厅与北翼',  (-148.0, -206.0, 13.5), (-118.0, -210.0, 18.8), 26.0, 0.48),
        ('05_north_bikes_check',    '北立面五跨与R57单车避让',   (-122.0, -166.0, 11.8), (-91.0, -196.0, 17.5),  24.0, 0.56),
        ('06_aerial_east_overview', '东南鸟瞰波浪屋盖与东立面',  (-24.0,  -334.0, 52.0), (-96.0, -246.0, 19.0),  28.0, 0.46),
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
        cd.clip_start = 0.08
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
    ap.add_argument('--context', type=Path, help='Optional extracted R78 local context JSON')
    ap.add_argument('--samples', type=int, default=48)
    ap.add_argument('--width', type=int, default=1200)
    ap.add_argument('--height', type=int, default=800)
    ap.add_argument('--device', default='CPU', choices=('CPU', 'METAL'))
    ap.add_argument('--views', nargs='*', help='Optional subset of view keys to render')
    ap.add_argument('--before', action='store_true', help='Also render 00_before_sw.png & 00_before_nw.png')
    args = ap.parse_args(argv)
    if bpy.data.filepath or not bpy.app.background:
        ap.error('Use Blender --factory-startup -b without an open project')
    if args.context and not args.context.is_file():
        ap.error('Missing optional context file')
    if args.before and not args.context:
        ap.error('--before requires --context with the original geometry')
    if args.blend and args.blend.exists():
        ap.error('Specify a new .blend output path')

    scene = C.scene
    scene.name = '中心区 · 田家炳体育馆复核'
    for ob in list(D.objects):
        D.objects.remove(ob, do_unlink=True)

    # Build new Tianjiabing Gymnasium
    m = MeshCollector()
    m.district = 'center'
    gymnasium.build(m)
    new_col, root, _ = build_site_into_collection(
        scene.collection, m.sites['center-tianjiabing'], gymnasium.PAD_Z, grouped=True
    )
    add_interior_lights(new_col, root)

    # Load read-only campus context (terrain, roads, lake, lakeside east wing, R57 bikes, hidden old gym)
    _, old_gym_col = load_context(scene.collection, args.context)

    setup_world_and_render(scene, samples=args.samples, res=(args.width, args.height), device=args.device)
    cams = setup_cameras(scene)

    note = D.texts.new('中心区 · 田家炳体育馆说明')
    note.write('华南农业大学中心区 · 田家炳体育馆（综合训练馆，OSM way/205485826）\n')
    note.write('时间线 1–6 帧切换六个核验机位。新建建筑按构造分为 5 个可编辑子集合。\n')
    note.write('北侧 4 辆 R57 共享单车（3 黄 1 蓝）与宁荫湖畔竹园东翼为只读复用参考。\n')
    note.write('实拍与推定边界详见 src/districts/center/gymnasium.md。\n')
    note.use_fake_user = True

    if args.blend:
        args.blend.parent.mkdir(parents=True, exist_ok=True)
        C.preferences.filepaths.save_version = 0
        bpy.ops.wm.save_as_mainfile(filepath=str(args.blend.resolve()), compress=True)
        print('SAVED BLEND:', args.blend.resolve(), flush=True)

    if args.render:
        args.render.mkdir(parents=True, exist_ok=True)
        if args.before and old_gym_col:
            new_col.hide_render = True
            old_gym_col.hide_render = False
            for cam_idx, bname in ((0, '00_before_sw.png'), (1, '00_before_nw.png')):
                idx0, _, cam0, ev0 = cams[cam_idx]
                scene.frame_set(idx0)
                scene.camera = cam0
                scene.view_settings.exposure = ev0
                scene.render.filepath = str((args.render / bname).resolve())
                bpy.ops.render.render(write_still=True)
                print('RENDERED:', bname, flush=True)
            old_gym_col.hide_render = True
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

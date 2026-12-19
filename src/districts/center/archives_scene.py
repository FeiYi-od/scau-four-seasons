# SPDX-License-Identifier: GPL-3.0-only
"""Local editable Blender 5.2 mini-scene and multi-angle Cycles check for SCAU Archives Building.

Run from repository root:
  blender --factory-startup -b --python-exit-code 1 \
      -P src/districts/center/archives_scene.py -- \
      --blend review/archives_local.blend --render review/archives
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
import archives

D = bpy.data
C = bpy.context


def child_col(parent, name):
    col = D.collections.new(name)
    parent.children.link(col)
    return col


def local_to_world(lx, ly, lz=0.0):
    c, s = math.cos(archives.ANGLE), math.sin(archives.ANGLE)
    wx = archives.ANCHOR[0] + lx * c - ly * s
    wy = archives.ANCHOR[1] + lx * s + ly * c
    return (wx, wy, archives.PAD_Z + lz)


def build_site_into_collection(parent_col, site, pad_z):
    """Instantiate center-archives MeshCollector site as 5 editable sub-collections."""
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
        prefix = label.split(' · ')[0]
        if prefix == '台基' or ('花坛' in label) or ('花岗岩' in label):
            key = '01 · 基座台阶与西侧花坛'
        elif prefix in ('白门框', '西阳台', '西入口'):
            key = '02 · 白色巨型门框与悬挑阳台'
        elif prefix == '西立面':
            key = '03 · 西立面红砖与深凹玻璃梯厅'
        elif prefix in ('西南角塔', '东南角塔', '西北角塔', '东北角塔', '南立面', '北立面', '东立面', '东凸翼'):
            key = '04 · 四角开敞阳台塔与南北东立面'
        else:
            key = '05 · 屋面大天窗、东檐花架与中庭内景'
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


def make_grass_mat():
    mat = D.materials.new('参考 · 校园草坡地貌')
    tree = mat.node_tree
    bs = next(n for n in tree.nodes if n.type == 'BSDF_PRINCIPLED')
    bs.inputs['Roughness'].default_value = 0.88
    tex = tree.nodes.new('ShaderNodeTexCoord')
    n1 = tree.nodes.new('ShaderNodeTexNoise')
    n1.inputs['Scale'].default_value = 0.28
    n1.inputs['Detail'].default_value = 6.0
    ramp = tree.nodes.new('ShaderNodeValToRGB')
    ramp.color_ramp.elements[0].position = 0.24
    ramp.color_ramp.elements[0].color = (0.095, 0.150, 0.052, 1.0)
    ramp.color_ramp.elements[1].position = 0.78
    ramp.color_ramp.elements[1].color = (0.165, 0.225, 0.080, 1.0)
    bump = tree.nodes.new('ShaderNodeBump')
    bump.inputs['Strength'].default_value = 0.20
    bump.inputs['Distance'].default_value = 0.025
    tree.links.new(tex.outputs['Object'], n1.inputs['Vector'])
    tree.links.new(n1.outputs['Fac'], ramp.inputs['Fac'])
    tree.links.new(ramp.outputs['Color'], bs.inputs['Base Color'])
    tree.links.new(n1.outputs['Fac'], bump.inputs['Height'])
    tree.links.new(bump.outputs['Normal'], bs.inputs['Normal'])
    return mat


def make_plaza_mat():
    """Light pale grey-beige stone tile plaza matching West forecourt in real photo."""
    mat = D.materials.new('参考 · 西入口石材广场')
    tree = mat.node_tree
    bs = next(n for n in tree.nodes if n.type == 'BSDF_PRINCIPLED')
    bs.inputs['Roughness'].default_value = 0.68
    tex = tree.nodes.new('ShaderNodeTexCoord')
    brk = tree.nodes.new('ShaderNodeTexBrick')
    brk.offset = 0.0
    brk.inputs['Scale'].default_value = 1.6
    brk.inputs['Brick Width'].default_value = 1.0
    brk.inputs['Row Height'].default_value = 1.0
    brk.inputs['Mortar Size'].default_value = 0.025
    brk.inputs['Color1'].default_value = (0.42, 0.41, 0.38, 1.0)
    brk.inputs['Color2'].default_value = (0.48, 0.46, 0.43, 1.0)
    brk.inputs['Mortar'].default_value = (0.24, 0.24, 0.22, 1.0)
    tree.links.new(tex.outputs['Object'], brk.inputs['Vector'])
    tree.links.new(brk.outputs['Color'], bs.inputs['Base Color'])
    return mat


def make_asphalt_mat():
    mat = D.materials.new('参考 · 校园柏油路')
    tree = mat.node_tree
    bs = next(n for n in tree.nodes if n.type == 'BSDF_PRINCIPLED')
    bs.inputs['Roughness'].default_value = 0.78
    tex = tree.nodes.new('ShaderNodeTexCoord')
    n1 = tree.nodes.new('ShaderNodeTexNoise')
    n1.inputs['Scale'].default_value = 7.5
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


def add_west_plaza_pad(ctx_col):
    """Thin paved stone-tile forecourt slab west of the entrance matching real photo (for standalone & R78 check)."""
    verts = [
        local_to_world(-34.0, -18.5, archives.Z_PLAZA - 0.18),
        local_to_world(-17.4, -18.5, archives.Z_PLAZA - 0.18),
        local_to_world(-17.4,  15.5, archives.Z_PLAZA - 0.18),
        local_to_world(-34.0,  15.5, archives.Z_PLAZA - 0.18),
        local_to_world(-34.0, -18.5, archives.Z_PLAZA),
        local_to_world(-17.4, -18.5, archives.Z_PLAZA),
        local_to_world(-17.4,  15.5, archives.Z_PLAZA),
        local_to_world(-34.0,  15.5, archives.Z_PLAZA),
    ]
    faces = [(3, 2, 1, 0), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)]
    mesh = D.meshes.new('参考铺装 · 西侧广场地坪')
    mesh.from_pydata(verts, [], faces)
    mesh.update()
    mesh.materials.append(make_plaza_mat())
    ob = D.objects.new('参考铺装 · 西侧广场地坪', mesh)
    ctx_col.objects.link(ob)


def add_fallback_ground(col):
    """Fallback sloped ground matching sampled R78 terrain grid when no extracted context JSON is supplied."""
    nx, ny = 36, 36
    x0, x1 = -44.0, 34.0
    y0, y1 = -28.0, 28.0
    verts, faces = [], []
    for j in range(ny + 1):
        ly = y0 + (y1 - y0) * j / ny
        for i in range(nx + 1):
            lx = x0 + (x1 - x0) * i / nx
            # Flat plateau at Z=11.20 inside building, west plaza ~10.95, NE slope dropping to ~9.5
            z = 11.20
            if lx < -18.0:
                z = 10.95 - 0.015 * max(0.0, -22.0 - lx)
            if lx > 18.0 and ly > 2.0:
                t = min(1.0, (lx - 18.0) / 10.0) * min(1.0, (ly - 2.0) / 14.0)
                z = 11.20 * (1.0 - t) + 9.55 * t
            elif ly > 13.5:
                t = min(1.0, (ly - 13.5) / 10.0)
                z = 11.10 * (1.0 - t) + 9.80 * t
            wx, wy, _ = local_to_world(lx, ly, 0.0)
            verts.append((wx, wy, z))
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


def load_context(parent_col, context_json=None):
    """Load read-only R78 terrain, roads, neighboring R60 Library & hidden old 5-story 614119183 box."""
    ctx_col = child_col(parent_col, '参考上下文（只读载入）')
    old_col = child_col(ctx_col, '旧版 R78 图书馆后座五层盒体（对比用）')

    if not context_json or not context_json.is_file():
        add_west_plaza_pad(ctx_col)
        add_fallback_ground(ctx_col)
        return ctx_col, old_col

    m_grass = make_grass_mat()
    m_road = make_asphalt_mat()
    m_walk = make_simple_mat('参考 · 人行道铺装', (0.48, 0.46, 0.43), rough=0.82)
    m_curb = make_simple_mat('参考 · 路缘石与台阶', (0.38, 0.36, 0.33), rough=0.84)
    m_line = make_simple_mat('参考 · 道路标线', (0.82, 0.78, 0.65), rough=0.65)
    m_brick = make_simple_mat('参考 · 邻楼红砖墙', tuple(linear(c) for c in (176, 98, 72)), rough=0.72)
    m_pale = make_simple_mat('参考 · 邻楼浅饰面', tuple(linear(c) for c in (216, 212, 204)), rough=0.68)
    m_roof = make_simple_mat('参考 · 邻楼屋面', (0.38, 0.39, 0.40), rough=0.65)
    m_glass = make_simple_mat('参考 · 邻楼窗玻', (0.14, 0.28, 0.28), rough=0.18)

    data = json.loads(context_json.read_text(encoding='utf-8'))
    for it in data.get('objects', []):
        name = it['name']
        mesh = D.meshes.new('R78 / ' + name)
        mesh.from_pydata(it['verts'], [], it['faces'])
        mesh.update()
        is_old_target = ('614119183' in name)
        if '五山地貌' in name:
            mesh.materials.append(m_grass)
        elif '车行道' in name:
            mesh.materials.append(m_road)
        elif '中心虚线' in name:
            mesh.materials.append(m_line)
        elif '人行道' in name:
            mesh.materials.append(m_walk)
        elif any(k in name for k in ('路缘', '坡地楼梯')):
            mesh.materials.append(m_curb)
        else:
            for m_it in (m_brick, m_pale, m_roof, m_glass):
                mesh.materials.append(m_it)
            src_mats = it.get('mats', [])
            f_mats = it.get('f_mats', [])
            for poly, mi in zip(mesh.polygons, f_mats):
                mname = src_mats[mi] if mi < len(src_mats) else ''
                if any(k in mname for k in ('glass', 'curtain', 'shade', '玻', '窗')):
                    poly.material_index = 3
                elif any(k in mname for k in ('slate', 'roof', '屋', '顶', 'ash', 'alum', 'steel')):
                    poly.material_index = 2
                elif any(k in mname for k in ('pale', 'plaster', 'ledge', '条石', '分缝', '白')):
                    poly.material_index = 1
                else:
                    poly.material_index = 0
        ob = D.objects.new('R78 / ' + name, mesh)
        (old_col if is_old_target else ctx_col).objects.link(ob)

    old_col.hide_viewport = True
    old_col.hide_render = True
    return ctx_col, old_col


def add_interior_lights(parent_col, root):
    """Warm interior illumination inside entrance lobby & SW stairwell so glass bays show depth."""
    specs = [
        ('中庭 · 首层门厅灯', (-15.5, 0.1, 3.30), 280.0, 2.8, (1.0, 0.92, 0.80)),
        ('中庭 · 天窗漫射柔光', (-9.5, -0.2, 11.20), 850.0, 7.5, (0.94, 0.97, 1.0)),
        ('西南梯厅 · 二层梯间光', (-14.5, -5.5, 6.90), 380.0, 2.6, (1.0, 0.96, 0.90)),
        ('西南梯厅 · 三层梯间光', (-14.5, -5.5, 10.60), 420.0, 2.8, (0.96, 0.98, 1.0)),
    ]
    c, s = math.cos(archives.ANGLE), math.sin(archives.ANGLE)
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


def setup_world_and_render(scene, samples=48, res=(1200, 800), device='CPU'):
    scene.unit_settings.system = 'METRIC'
    world = D.worlds.new('中心区 · 盛夏午后晴空')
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
    # Matches 2008-07-01 15:08 CST WNW afternoon sun (azimuth ~276 deg, elevation ~48 deg)
    sky.sun_elevation = math.radians(46.0)
    sky.sun_rotation = math.radians(274.0)
    if hasattr(sky, 'air_density'):
        sky.air_density = 1.05
    if hasattr(sky, 'dust_density'):
        sky.dust_density = 0.90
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
    scene.view_settings.exposure = 0.45


def camera_specs():
    return [
        ('01_west_photo_match',      '西入口西南角对望（对照实拍1）',
         local_to_world(-39.5, -15.8, 1.7), local_to_world(-17.5, -2.0, 7.1), 27.0, 0.30),
        ('02_entrance_balcony_close', '白色巨型门框、悬挑阳台与挂牌近景',
         local_to_world(-31.8, -6.5, 2.2),  local_to_world(-20.2, 0.3, 5.2),  32.0, 0.30),
        ('03_sw_glass_corner_close',  '西南深凹玻璃梯厅与转角开敞阳台',
         local_to_world(-30.5, -18.5, 2.4), local_to_world(-16.5, -8.5, 6.2), 30.0, 0.34),
        ('04_nw_corridor_match',      '西北向望角塔阳台与白门框（对照实拍2）',
         local_to_world(-42.5, 16.5, 2.2),  local_to_world(-17.5, 3.0, 6.8),  28.0, 0.32),
        ('05_se_rear_east_check',     '东南侧望南立面、东凸翼与东檐花架',
         local_to_world(34.0, -28.0, 5.5),  local_to_world(4.0, -2.0, 6.5),   26.0, 0.50),
        ('06_aerial_skylight_roof',   '西南鸟瞰平屋面大天窗与周边总馆尺度',
         local_to_world(-46.0, -34.0, 34.0), local_to_world(-4.0, 0.0, 8.0),  26.0, 0.32),
    ]


def setup_cameras(scene):
    """6 verification cameras bound to timeline frames 1..6."""
    cam_col = child_col(scene.collection, '核验机位')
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
    ap.add_argument('--before', action='store_true', help='Also render 00_before_west.png & 00_before_aerial.png')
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
    scene.name = '中心区 · 档案馆（49号楼）复核'
    for ob in list(D.objects):
        D.objects.remove(ob, do_unlink=True)

    # Build new SCAU Archives Building
    m = MeshCollector()
    m.district = 'center'
    archives.build(m)
    new_col, root, _ = build_site_into_collection(
        scene.collection, m.sites['center-archives'], archives.PAD_Z
    )
    add_interior_lights(new_col, root)

    # Load read-only campus context (terrain, roads, R60 Library, hidden old 5-story 614119183)
    _, old_col = load_context(scene.collection, args.context)

    setup_world_and_render(scene, samples=args.samples, res=(args.width, args.height), device=args.device)
    cams = setup_cameras(scene)

    note = D.texts.new('中心区 · 档案馆说明')
    note.write('华南农业大学中心区 · 档案馆（档案楼 / 49号楼，OSM way/614119183）\n')
    note.write('纠偏 R74.4 误建五层通高通用盒体，按表 3-8 第 111 项（3,051 m²）、两张高清实拍与 z19 卫星图重建真实三层建筑。\n')
    note.write('时间线 1–6 帧切换六个核验机位。新建建筑按构造分为 5 个可编辑子集合。\n')
    note.write('实拍与推定边界详见 src/districts/center/archives.md。\n')
    note.use_fake_user = True

    if args.blend:
        args.blend.parent.mkdir(parents=True, exist_ok=True)
        C.preferences.filepaths.save_version = 0
        bpy.ops.wm.save_as_mainfile(filepath=str(args.blend.resolve()), compress=True)
        print('SAVED BLEND:', args.blend.resolve(), flush=True)

    if args.render:
        args.render.mkdir(parents=True, exist_ok=True)
        if args.before and old_col:
            new_col.hide_render = True
            old_col.hide_render = False
            for cam_idx, bname in ((0, '00_before_west.png'), (5, '00_before_aerial.png')):
                idx0, _, cam0, ev0 = cams[cam_idx]
                scene.frame_set(idx0)
                scene.camera = cam0
                scene.view_settings.exposure = ev0
                scene.render.filepath = str((args.render / bname).resolve())
                bpy.ops.render.render(write_still=True)
                print('RENDERED:', bname, flush=True)
            old_col.hide_render = True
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

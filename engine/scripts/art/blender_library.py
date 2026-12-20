# SPDX-License-Identifier: MIT
"""Build or audit the campus character library offline in Blender 5.2.

blender --background --factory-startup --offline-mode --disable-autoexec \
  --python-exit-code 1 --python scripts/art/blender_library.py -- \
  --pieces local/studio/pieces --catalog art/catalog.json --out local/blender-library

One .blend per actor. Original first, then every catalog outer in order.
Each look has a view layer and an independently appendable Collection asset.
To add an outfit, put its uncompressed 4K <id>.glb in --pieces, append its
entry to the actor's outer list in --catalog and select a fresh --out folder.
Use --verify-only with the same catalog to reopen an existing delivery.
"""
import argparse
import hashlib
import json
from pathlib import Path
import re
import struct
import subprocess
import sys
import tempfile

import bpy
from mathutils import Matrix, Vector
import numpy as np

SHARED = {'head': '头部', 'hand.L': '左手', 'hand.R': '右手', 'lower': '下装与鞋'}
CHANNELS = {'albedo': '基础色', 'orm': '粗糙度 G · 金属度 B', 'normal': '法线'}


def check(value, message):
    if not value:
        raise ValueError(message)


def sha(data):
    return hashlib.sha256(data).hexdigest()


def safe_slug(value):
    check(re.fullmatch('[a-z][a-z0-9_-]*', value), '非法角色或服装编号')
    return value


class Piece:
    """Read the source independently of the Blender scene and its importer."""
    def __init__(self, path, actor, part):
        self.path = path
        raw = path.read_bytes()
        self.digest = sha(raw)
        magic, version, size, n, kind = struct.unpack_from('<4s4I', raw)
        check((magic, version, size, kind) == (b'glTF', 2, len(raw), 0x4e4f534a), '需要完整 GLB 2.0')
        doc = self.doc = json.loads(raw[20:20+n])
        check(not any('uri' in item for k in ('buffers', 'images') for item in doc[k]), '不允许外部资源')
        check(len(doc['skins']) == 1 and len(doc['materials']) == 1 and not doc.get('animations'),
              '输入应是单套绑定姿势')
        self.data = memoryview(raw)[28+n:]
        self.meta = m = doc['asset']['extras']['wushan']
        check((m['fit'], m['part'], m['actor']) == ('campus-a1', part, actor), '分件归属不符')
        check(safe_slug(m['outfit']) == (actor+'-home' if part == 'body' else path.stem), '服装编号不匹配')
        check(m['matchedEdges'] == m['seamEdges'] > 0, '源服装接缝不完整')
        self.meshes = {mesh['name']: mesh['primitives'][0] for mesh in doc['meshes']}
        expected = set(SHARED) | {'outer'} if part == 'body' else {'outer'}
        check(set(self.meshes) == expected and len(doc['meshes']) == len(expected), '源分件不完整')
        skin = doc['skins'][0]
        self.bones = [doc['nodes'][i]['name'] for i in skin['joints']]
        check(len(set(self.bones)) == len(self.bones) == 28, '骨架不符')
        mat = doc['materials'][0]
        pbr = mat['pbrMetallicRoughness']
        self.images = {}
        for role, spec in [('albedo', pbr['baseColorTexture']), ('orm', pbr['metallicRoughnessTexture']),
                           ('normal', mat['normalTexture'])]:
            image = doc['images'][doc['textures'][spec['index']]['source']]
            view = doc['bufferViews'][image['bufferView']]
            start = view.get('byteOffset', 0)
            self.images[sha(self.data[start:start+view['byteLength']])] = role
        check(len(self.images) == 3, '基础色、金属粗糙度、法线须为三个独立通道')

    def array(self, index):
        a = self.doc['accessors'][index]
        view = self.doc['bufferViews'][a['bufferView']]
        size = {'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16, 'SCALAR': 1}[a['type']]
        dtype = np.dtype({5121: 'u1', 5123: '<u2', 5125: '<u4', 5126: '<f4'}[a['componentType']])
        return np.ndarray((a['count'], size), dtype=dtype, buffer=self.data,
                          offset=view.get('byteOffset', 0) + a.get('byteOffset', 0),
                          strides=(view.get('byteStride', size*dtype.itemsize), dtype.itemsize))

    def attribute(self, key, name):
        return self.array(self.meshes[key]['attributes'][name])

    def points(self, key):
        xyz = self.attribute(key, 'POSITION')
        return np.column_stack((xyz[:, 0], -xyz[:, 2], xyz[:, 1]))


def sources(root, row):
    actor = safe_slug(row['id'])
    body = Piece(root / (actor + '.glb'), actor, 'body')
    pieces = [body]
    bind = body.array(body.doc['skins'][0]['inverseBindMatrices'])
    for item in row['outer']:
        alt = Piece(root / (safe_slug(item['id']) + '.glb'), actor, 'outer')
        for key in ('height', 'master', 'seamEdges'):
            check(body.meta[key] == alt.meta[key], '外套与本体不匹配')
        check(all(body.meta['identity'][k] == alt.meta['identity'][k] for k in SHARED), '共用部件不一致')
        check(body.bones == alt.bones and np.array_equal(
            bind, alt.array(alt.doc['skins'][0]['inverseBindMatrices'])), '绑定矩阵不匹配')
        pieces.append(alt)
    check(len({piece.meta['identity']['outer'] for piece in pieces}) == len(pieces),
          '同一角色存在重复的服装裁片')
    return pieces


def stamp(block, piece, key):
    block['wushan_actor'] = piece.meta['actor']
    block['wushan_piece'] = piece.path.stem
    block['wushan_slot'] = key
    block['source_file'] = piece.path.name
    block['source_sha256'] = piece.digest
    block['source_name'] = key


def coords(data):
    xyz = np.empty((len(data.vertices), 3), np.float32)
    data.vertices.foreach_get('co', xyz.ravel())
    return xyz


def import_piece(piece, row, label):
    before = set(bpy.data.objects)
    result = bpy.ops.import_scene.gltf(filepath=str(piece.path), import_pack_images=True,
                                       merge_vertices=False, disable_bone_shape=True,
                                       guess_original_bind_pose=True, import_select_created_objects=False)
    check('FINISHED' in result, 'GLB 导入失败')
    added = set(bpy.data.objects) - before
    arm, = (o for o in added if o.type == 'ARMATURE')
    meshes = {o.name: o for o in added if o.type == 'MESH'}
    check(set(meshes) == set(piece.meshes), '导入对象名与源文件不一致')
    check(set(arm.data.bones.keys()) == set(piece.bones), '导入骨骼不完整')
    bpy.context.view_layer.update()
    # Some upstream FBX roots have a centimetre scale. Blender imports
    # that as a 0.01 pose scale on an otherwise 180-metre edit skeleton.
    root = arm.pose.bones['root']
    frame = root.matrix @ root.bone.matrix_local.inverted()
    heads = {b.name: b.head.copy() for b in arm.pose.bones}
    arm.data.transform(frame)
    for bone in arm.pose.bones:
        bone.matrix_basis = Matrix.Identity(4)
    for key, obj in meshes.items():
        data = obj.data
        data.transform(frame)
        original = piece.points(key)
        check(np.max(np.abs(coords(data) - original)) < .00005, '顶点顺序或绑定姿态不一致')
        # Avoid a centimetre -> metre round trip at the stitched edges.
        data.vertices.foreach_set('co', original.ravel())
        source_index = data.attributes.new('wushan_index', 'INT', 'POINT')
        source_index.data.foreach_set('value', np.arange(len(original), dtype=np.int32))
        data.update()
        desc = SHARED.get(key, label)
        obj.name = row['name'] + ' · ' + desc
        data.name = obj.name
        for block in (obj, data):
            stamp(block, piece, key)
            block['piece_sha256'] = piece.meta['identity'][key]
            if key == 'outer':
                block['outfit_id'] = piece.meta['outfit']
        for mod in obj.modifiers:
            if mod.type == 'ARMATURE':
                mod.name = '共用骨架'
    bpy.context.view_layer.update()
    check(max((b.head-heads[b.name]).length for b in arm.pose.bones) < .00005, '调整比例后骨骼枢轴漂移')
    arm.name = arm.data.name = row['name'] + ' · 骨架'
    stamp(arm, piece, 'Armature')
    stamp(arm.data, piece, 'Armature')
    arm.data.display_type = 'STICK'
    arm.show_in_front = True
    mat, = set(o.active_material for o in meshes.values())
    mat.name = row['name'] + ' · ' + label + ' · PBR'
    stamp(mat, piece, 'Material_0')
    for node in mat.node_tree.nodes:
        if node.type != 'TEX_IMAGE':
            continue
        img = node.image
        check(img.packed_file and tuple(img.size) == (4096, 4096), '导入时缺少内嵌 4K 贴图')
        digest = sha(img.packed_file.data)
        role = piece.images[digest]
        node.label = CHANNELS[role]
        stamp(img, piece, role)
        img['image_sha256'] = digest
        img.name = row['name'] + ' · ' + label + ' · ' + CHANNELS[role]
        # Unpack, if explicitly requested later, into unique relative names.
        img.filepath_raw = f"//textures/{piece.meta['outfit']}-{role}.jpg"
        img.packed_files[0].filepath = img.filepath_raw
    return arm, meshes


def studio(scene, height):
    rig = bpy.data.collections.new('90 · 预览相机与灯光')
    scene.collection.children.link(rig)
    rig.color_tag = 'COLOR_08'
    rig.hide_select = True
    target = Vector((0, 0, height*.5))

    def place(data, position):
        obj = bpy.data.objects.new(data.name, data)
        rig.objects.link(obj)
        obj.location = position
        obj.rotation_euler = (target-obj.location).to_track_quat('-Z', 'Y').to_euler()
        return obj

    camera = bpy.data.cameras.new('全身 · 正面')
    camera.type = 'ORTHO'
    camera.ortho_scale = height*1.15
    scene.camera = place(camera, (.64, -5, height*.72))
    for name, xyz, power, size, color in [
            ('主光', (-2.5, -3.8, 4), 345, 3.4, (1, .89, .81)),
            ('补光', (3, -2.5, 2.3), 130, 3, (.8, .88, 1)),
            ('轮廓光', (1.2, 2.1, 3.1), 215, 2.5, (.95, .97, 1))]:
        lamp = bpy.data.lights.new(name, 'AREA')
        lamp.energy, lamp.shape, lamp.size, lamp.color = power, 'DISK', size, color
        place(lamp, xyz)
    world = bpy.data.worlds.new('中性柔光')
    scene.world = world
    background = next(n for n in world.node_tree.nodes if n.type == 'BACKGROUND')
    background.inputs['Color'].default_value = (.77, .808, .90, 1)
    background.inputs['Strength'].default_value = .53
    scene.render.engine = 'CYCLES'
    scene.cycles.device = 'CPU'
    scene.cycles.samples = 8
    scene.cycles.use_denoising = True
    scene.render.resolution_x, scene.render.resolution_y = 480, 600
    scene.render.resolution_percentage = 100
    scene.render.use_single_layer = True
    scene.render.filepath = '//renders/'
    scene.render.image_settings.file_format = 'PNG'
    scene.render.image_settings.color_mode = 'RGB'
    scene.view_settings.view_transform = 'AgX'
    scene.view_settings.look = 'AgX - Medium High Contrast'


def layout(height):
    for screen in bpy.data.screens:
        for area in screen.areas:
            for space in area.spaces:
                if space.type == 'FILE_BROWSER' and space.params:
                    # Blender keeps a fixed-size path field. Overwrite the
                    # former home path completely before shortening it.
                    space.params.directory = b' ' * len(space.params.directory)
                    space.params.directory = b'//'
                if space.type == 'OUTLINER':
                    space.show_restrict_column_enable = True
                    space.use_sort_alpha = True
                if space.type != 'VIEW_3D':
                    continue
                view = space.region_3d
                view.view_location = (0, 0, height*.5)
                view.view_rotation = Vector((-.065, 1, -.04)).to_track_quat('-Z', 'Y')
                view.view_perspective = 'ORTHO'
                space.lens = 50
                view.view_distance = height * 1.55
                space.clip_start = .01
                if screen.name not in ('Layout', 'Shading'):
                    continue
                space.overlay.show_overlays = False
                space.shading.type = 'MATERIAL'
                space.shading.studio_light = 'studio.exr'
                space.shading.use_scene_lights = False
                space.shading.use_scene_world = False
                space.shading.studiolight_background_alpha = 0
                space.shading.studiolight_intensity = 1.1


def asset(collection, piece, row, label):
    stamp(collection, piece, 'collection')
    collection['outfit_id'] = piece.meta['outfit']
    collection.asset_mark()
    info = collection.asset_data
    info.description = f"{row['name']} · {row['location']} · {label} · {piece.meta['height']:.2f} m · 共用 28 骨"
    info.author = ''
    info.use_preferred_import_method = True
    info.preferred_import_method = 'APPEND'
    for tag in ('五山', row['name'], label, piece.meta['actor'], 'campus-a1'):
        info.tags.new(tag)


def preview(scene, layer, asset_collection, target):
    bpy.context.window.view_layer = layer
    # Single-layer rerenders keep earlier passes in Render Result. In
    # background mode save_render can then pick a stale layer. Produce
    # exactly one pass and restore every view layer before saving the file.
    enabled = [(item, item.use) for item in scene.view_layers]
    single = scene.render.use_single_layer
    try:
        scene.render.use_single_layer = False
        for item, _ in enabled:
            item.use = item == layer
        layer.update()
        check('FINISHED' in bpy.ops.render.render(write_still=False), '造型渲染失败')
        bpy.data.images['Render Result'].save_render(str(target), scene=scene)
    finally:
        for item, use in enabled:
            item.use = use
        scene.render.use_single_layer = single
    with bpy.context.temp_override(id=asset_collection):
        result = bpy.ops.ed.lib_id_load_custom_preview(filepath=str(target))
        check('FINISHED' in result, '无法为集合写入预览')
    check(asset_collection.preview_ensure().image_size[0] > 0, '集合无内嵌缩略图')


def check_private(path):
    data = path.read_bytes()
    check(data.startswith(b'BLENDER'), '审查需使用未压缩 blend 文件')
    for entry in (b'/Users/', b'/home/', b'/tmp/', b'/private/', b'C:\\Users\\', b'/Applications/',
                  str(path.parent).encode(), Path.home().as_posix().encode()):
        if len(entry) > 3:
            check(entry not in data, '文件内存在本机路径记录')


def build(row, pieces, target):
    scene = bpy.context.scene
    scene.name = '五山 · ' + row['name']
    scene.unit_settings.system = 'METRIC'
    scene.unit_settings.scale_length = 1
    scene.unit_settings.length_unit = 'METERS'
    scene['wushan_actor'] = row['id']
    scene['wushan_fit'] = 'campus-a1'
    scene['height_m'] = pieces[0].meta['height']
    scene['source_axes'] = 'GLB (x,y,z) -> Blender (x,-z,y) | m'
    scene['source_index'] = 'wushan_index · POINT · INT'
    scene['body_sha256'] = pieces[0].digest
    # Preserve the first variant field for existing tools. Every outfit
    # also records its own source SHA on both the collection and garment.
    if len(pieces) > 1:
        scene['variant_sha256'] = pieces[1].digest
    scene['master_sha256'] = pieces[0].meta['master']
    scene['provenance'] = pieces[0].meta['provenance']
    scene['切换服装'] = '从右上角视图层切换造型。各套资产共用同一身体与骨架。'
    for obj in list(bpy.data.objects):
        bpy.data.objects.remove(obj, do_unlink=True)
    bpy.data.orphans_purge(do_recursive=True)
    base = scene.collection.children[0]
    base.name = '00 · 共用身体与骨架'
    base.color_tag = 'COLOR_05'
    labels = [row['style'], *(item['name'] for item in row['outer'])]
    arm, body = import_piece(pieces[0], row, labels[0])
    garments = [body['outer']]
    for piece, label in zip(pieces[1:], labels[1:]):
        other, jacket = import_piece(piece, row, label)
        extension = jacket['outer']
        extension.parent = arm
        extension.matrix_parent_inverse = Matrix.Identity(4)
        modifier, = extension.modifiers
        check(modifier.type == 'ARMATURE' and modifier.object == other, '替换装绑定异常')
        modifier.object = arm
        bpy.data.objects.remove(other, do_unlink=True)
        garments.append(extension)
    first = scene.view_layers[0]
    first.name = '原装 · ' + labels[0]
    layers = [first]
    for i, label in enumerate(labels[1:], start=1):
        prefix = '替换' if len(pieces) == 2 else f'替换 {i:02d}'
        layers.append(scene.view_layers.new(prefix + ' · ' + label))
    assets = []
    for i, garment in enumerate(garments):
        package = bpy.data.collections.new(f"{i+1:02d} · {row['name']} · {labels[i]}")
        scene.collection.children.link(package)
        package.color_tag = 'COLOR_02' if i else 'COLOR_04'
        package.children.link(base)
        package.objects.link(garment)
        for owner in list(garment.users_collection):
            if owner != package:
                owner.objects.unlink(garment)
        asset(package, pieces[i], row, labels[i])
        assets.append(package)
    scene.collection.children.unlink(base)
    for i, layer in enumerate(layers):
        for j, package in enumerate(assets):
            if j != i:
                layer.layer_collection.children[package.name].exclude = True
        layer.active_layer_collection = layer.layer_collection.children[assets[i].name]
        layer.objects.active = None
    studio(scene, pieces[0].meta['height'])
    layout(pieces[0].meta['height'])
    for layer, collection, piece in zip(layers, assets, pieces):
        path = target.parent / 'previews' / (piece.meta['outfit'] + '.png')
        check(not path.exists(), '预览文件已存在')
        preview(scene, layer, collection, path)
    bpy.context.window.view_layer = first
    first.update()
    bpy.data.orphans_purge(do_recursive=True)
    bpy.context.preferences.filepaths.save_version = 0
    check(not target.exists(), '已存在同名资产')
    result = bpy.ops.wm.save_as_mainfile(filepath=str(target), check_existing=True, copy=True,
                                        compress=False, relative_remap=False)
    check('FINISHED' in result, '保存失败')
    check_private(target)


def audit_material(obj, piece):
    material = obj.active_material
    check(material['source_sha256'] == piece.digest, '材质不属于该分件')

    def source(node, socket):
        link, = node.inputs[socket].links
        return link.from_node, link.from_socket.name

    surface, = (n for n in material.node_tree.nodes if n.type == 'OUTPUT_MATERIAL' and n.is_active_output)
    shader, _ = source(surface, 'Surface')
    color, _ = source(shader, 'Base Color')
    normal, _ = source(shader, 'Normal')
    rough, green = source(shader, 'Roughness')
    metal, blue = source(shader, 'Metallic')
    check(shader.type == 'BSDF_PRINCIPLED' and normal.type == 'NORMAL_MAP'
          and rough == metal and rough.type == 'SEPARATE_COLOR' and (green, blue) == ('Green', 'Blue'),
          'PBR 贴图接线错误')
    for key, node in [('albedo', color), ('normal', source(normal, 'Color')[0]), ('orm', source(rough, 'Color')[0])]:
        img = node.image
        check(img.packed_file and tuple(img.size) == (4096, 4096), '4K 贴图未打包')
        digest = sha(img.packed_file.data)
        check(piece.images[digest] == key and img['image_sha256'] == digest, '贴图通道或内容改变')
        check(img.colorspace_settings.name == ('sRGB' if key == 'albedo' else 'Non-Color'), '贴图色彩空间不正确')


def audit_mesh(obj, piece, key, arm):
    data = obj.data
    for block in (obj, data):
        check((block['source_name'], block['wushan_slot'], block['wushan_piece'], block['wushan_actor'],
               block['source_sha256'], block['piece_sha256']) ==
              (key, key, piece.path.stem, piece.meta['actor'], piece.digest, piece.meta['identity'][key]),
              '来源标记不符')
    mod, = obj.modifiers
    check(obj.parent == arm and mod.type == 'ARMATURE' and mod.object == arm, '骨架引用错误')
    check(np.array_equal(np.asarray(obj.matrix_world), np.eye(4)), '网格坐标系未归一化')
    n = len(data.vertices)
    index = data.attributes['wushan_index']
    idx = np.empty(n, np.int32)
    index.data.foreach_get('value', idx)
    check((index.domain, index.data_type) == ('POINT', 'INT') and np.array_equal(idx, np.arange(n))
          and np.array_equal(coords(data), piece.points(key)), '顶点坐标或原始编号改变')
    ids = np.empty(len(data.loops), np.int32)
    data.loops.foreach_get('vertex_index', ids)
    check(len(ids) == len(data.polygons)*3 and np.array_equal(ids, piece.array(piece.meshes[key]['indices']).ravel()),
          '拓扑或面序改变')
    uv = np.empty((len(ids), 2), np.float32)
    data.uv_layers.active.uv.foreach_get('vector', uv.ravel())
    original = piece.attribute(key, 'TEXCOORD_0')[ids]
    original[:, 1] = 1-original[:, 1]
    check(np.array_equal(uv, original) and data.has_custom_normals, 'UV 改变或丢失自定义法线')
    expected = np.zeros((n, len(piece.bones)), np.float32)
    np.add.at(expected, (np.arange(n)[:, None], piece.attribute(key, 'JOINTS_0')), piece.attribute(key, 'WEIGHTS_0'))
    check(set(obj.vertex_groups.keys()) == set(piece.bones), '缺失顶点组')
    group_index = [piece.bones.index(g.name) for g in obj.vertex_groups]
    actual = np.zeros_like(expected)
    for vertex in data.vertices:
        for group in vertex.groups:
            actual[vertex.index, group_index[group.group]] = group.weight
    check(np.array_equal(actual, expected) and np.max(abs(actual.sum(axis=1)-1)) < 1e-5, '绑定权重不符')
    return {'vertices': n, 'triangles': len(ids)//3}


def audit_pose(layer, visible, arm, piece):
    graph = bpy.context.evaluated_depsgraph_get()
    rest = {key: coords(o.data) for key, o in visible.items()}

    def evaluated():
        layer.update()
        return {key: coords(o.evaluated_get(graph).data) for key, o in visible.items()}

    start = evaluated()
    drift = max(np.max(abs(start[k] - rest[k])) for k in rest)
    z = np.concatenate(list(start.values()))[:, 2]
    check(drift < 1e-5 and abs(z.min()) < 1e-4 and abs(np.ptp(z)-piece.meta['height']) < 1e-4,
          '角色原位姿势、地面或高度不正确')
    for bone, axis, angle in [('LeftArm', 'Z', .24), ('RightArm', 'Z', -.24), ('Head', 'Y', .24), ('Spine', 'X', .1)]:
        arm.pose.bones[bone].matrix_basis = Matrix.Rotation(angle, 4, axis)
    moved = evaluated()
    for bone in arm.pose.bones:
        bone.matrix_basis = Matrix.Identity(4)
    layer.update()
    # Each body/garment boundary can contain multiple texture-island copies.
    # Include all of them when checking motion, not only the first vertex.
    garment = {}
    for xyz, pose in zip(rest['outer'], moved['outer']):
        garment.setdefault(tuple(xyz), []).append(pose)
    seams, gap = {}, 0.
    for k in SHARED:
        matches = set()
        for xyz, pose in zip(rest[k], moved[k]):
            pos = tuple(xyz)
            if pos in garment:
                matches.add(pos)
                gap = max(gap, max(float(np.linalg.norm(other-pose)) for other in garment[pos]))
        seams[k] = len(matches)
    check(all(np.max(abs(moved[k] - rest[k])) > .01 for k in ('head', 'hand.L', 'hand.R', 'outer')),
          '姿势测试未带动头、手或衣袖')
    check(all(seams.values()) and sum(seams.values()) == piece.meta['seamEdges'] and gap < 1e-5,
          f'服装接缝错位 {seams}，最大距离 {gap} m')
    return {'height_m': round(float(np.ptp(z)), 6), 'rest_max_error_m': float(drift),
            'posed_seam_points': seams, 'posed_max_gap_m': gap}


def audit_append(path, asset_name, piece):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    with bpy.data.libraries.load(str(path), link=False, assets_only=True) as (src, dst):
        check(asset_name in src.collections, '集合未注册为资产')
        dst.collections = [asset_name]
    package, = dst.collections
    bpy.context.scene.collection.children.link(package)
    bpy.context.view_layer.update()
    objects = list(bpy.context.scene.objects)
    arm, = (o for o in objects if o.type == 'ARMATURE')
    meshes = {o['wushan_slot']: o for o in objects if o.type == 'MESH'}
    check(len(objects) == 6 and set(meshes) == set(SHARED) | {'outer'}
          and all(o.visible_get() and o.parent == arm and o.modifiers[0].object == arm for o in meshes.values())
          and meshes['outer']['wushan_piece'] == piece.path.stem
          and all(img.packed_file for img in bpy.data.images if img.source == 'FILE'), '独立追加失败')


def audit(row, pieces, path):
    check_private(path)
    bpy.ops.wm.open_mainfile(filepath=str(path), load_ui=True, use_scripts=False)
    scene = bpy.context.scene
    window = bpy.context.window
    main_view, = (area.spaces.active for area in window.screen.areas if area.type == 'VIEW_3D')
    check(scene.render.use_single_layer and all(layer.use for layer in scene.view_layers),
          '视图层渲染开关未恢复')
    check(window.view_layer == scene.view_layers[0] and main_view.shading.type == 'MATERIAL'
          and not main_view.overlay.show_overlays and main_view.region_3d.view_perspective == 'ORTHO',
          '默认未打开原装材质预览')
    count = len(pieces)
    check(scene.unit_settings.system == 'METRIC' and scene.unit_settings.scale_length == 1
          and scene['wushan_actor'] == row['id'] and scene['body_sha256'] == pieces[0].digest
          and (count == 1 or scene['variant_sha256'] == pieces[1].digest), '源角色或单位不符')
    files = bpy.utils.blend_paths(absolute=False, packed=True)
    expected = {f"//textures/{piece.meta['outfit']}-{channel}.jpg" for piece in pieces for channel in CHANNELS}
    check(len(files) == 3*count and set(files) == expected
          and not bpy.data.libraries and not bpy.data.texts and not bpy.data.actions, '存在额外依赖')
    check(len(bpy.data.meshes) == len(SHARED)+count and len(bpy.data.materials) == count
          and len(bpy.data.armatures) == 1 and len(scene.view_layers) == count
          and len(scene.objects) == len(SHARED)+count+5, '存在冗余数据或部件缺失')
    arm, = (o for o in scene.objects if o.type == 'ARMATURE')
    check(set(arm.data.bones.keys()) == set(pieces[0].bones) and not arm.animation_data, '骨架异常')
    common = {o['wushan_slot']: o for o in scene.objects if o.get('wushan_slot') in SHARED}
    parts = {k: audit_mesh(common[k], pieces[0], k, arm) for k in SHARED}
    assets = []
    for layer, piece in zip(scene.view_layers, pieces):
        window.view_layer = layer
        layer.update()
        objs = [o for o in scene.objects if o.type == 'MESH' and o.visible_get(view_layer=layer)]
        visible = {o['wushan_slot']: o for o in objs}
        check(len(objs) == 5 and all(visible[k] == common[k] for k in SHARED), '分件重叠或共用部件不符')
        garment = visible['outer']
        package, = garment.users_collection
        check(package.asset_data and package.preview_ensure().image_size[0] > 0 and not package.asset_data.author
              and package['source_sha256'] == piece.digest and package['outfit_id'] == piece.meta['outfit']
              and set(package.all_objects) == set(objs) | {arm}, '资产不完整或预览丢失')
        audit_material(garment, piece)
        if piece == pieces[0]:
            check(all(o.active_material == garment.active_material for o in common.values()), '身体材质不一致')
        stats = audit_mesh(garment, piece, 'outer', arm)
        motion = audit_pose(layer, visible, arm, piece)
        assets.append({'collection': package.name, 'layer': layer.name, 'source': piece.path.name,
                       'source_sha256': piece.digest, 'outer': stats, **motion})
    for item, piece in zip(assets, pieces):
        audit_append(path, item['collection'], piece)
        item['append_verified'] = True
    return {'file': path.name, 'sha256': sha(path.read_bytes()), 'id': row['id'], 'name': row['name'],
            'shared': parts, 'bones': 28, 'packed_4k_images': len(files), 'assets': assets}


def filename(row):
    name = row['name']
    check(name and not any(c in name for c in '/\\:'), '角色名不可包含路径分隔符')
    return f"{name} · {safe_slug(row['id'])}.blend"


def child(args, row, folder, stage):
    # Each build starts with the factory scene. The audit runs in another
    # process, without cached textures, temporary data or the previous scene.
    command = [bpy.app.binary_path, '--background', '--factory-startup', '--offline-mode',
               '--disable-autoexec', '--python-exit-code', '1', '--python', str(Path(__file__).resolve()), '--',
               '--pieces', str(args.pieces), '--catalog', str(args.catalog), '--out', str(folder),
               '--actor', row['id'], '--stage', stage]
    print(stage, row['name'], flush=True)
    result = subprocess.run(command, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True)
    if result.returncode:
        raise RuntimeError(result.stdout[-4000:])
    if stage == 'audit':
        response, = [s[7:] for s in result.stdout.splitlines() if s.startswith('WUSHAN=')]
        return json.loads(response)


def main():
    check(bpy.app.background and not bpy.app.online_access, '请使用 --background --offline-mode 运行')
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument('--pieces', required=True, type=Path)
    cli.add_argument('--catalog', required=True, type=Path)
    cli.add_argument('--out', required=True, type=Path)
    cli.add_argument('--actor', help='仅选一个角色')
    cli.add_argument('--verify-only', action='store_true', help='在新 Blender 进程只读复检')
    cli.add_argument('--stage', choices=['build', 'audit'], help=argparse.SUPPRESS)
    args = cli.parse_args(sys.argv[sys.argv.index('--')+1:])
    catalog = json.loads(args.catalog.read_text(encoding='utf8'))
    check(catalog['schema'] == 1, '角色目录版本不匹配')
    rows = catalog['characters']
    rows = [r for r in rows if args.actor is None or r['id'] == args.actor]
    check(rows and len({r['id'] for r in rows}) == len(rows), '角色缺失或编号重复')
    used = set()
    for row in rows:
        check(isinstance(row['outer'], list) and len(row['outer']) <= 64, '外套列表应含 0 到 64 项')
        for key in (row['id'], row['id'] + '-home', *(item['id'] for item in row['outer'])):
            check(safe_slug(key) not in used, f'角色或服装编号重复 {key}')
            used.add(key)
    output = args.out.resolve()
    if args.stage:
        row, = rows
        pieces = sources(args.pieces.resolve(), row)
        path = output / filename(row)
        if args.stage == 'build':
            build(row, pieces, path)
        else:
            print('WUSHAN=' + json.dumps(audit(row, pieces, path)), flush=True)
        return
    report = {'blender': bpy.app.version_string, 'catalog_sha256': sha(args.catalog.read_bytes()),
              'verified': ['reopen', 'default_material_preview', 'one_shared_rig', 'view_layer_visibility',
                           'vertex_order_positions', 'topology', 'uv', 'weights', 'packed_image_sha256',
                           'pbr_links', 'pose_seams', 'append_collections', 'relative_paths']}
    if args.verify_only:
        report['characters'] = [child(args, r, output, 'audit') for r in rows]
        print(json.dumps(report, ensure_ascii=False, indent=2))
        return
    output.mkdir(parents=True, exist_ok=True)
    check(not (output/'validation.json').exists() and not any((output/filename(r)).exists() for r in rows),
          '输出已存在，请指定新的目录')
    with tempfile.TemporaryDirectory(dir=output) as temporary:
        stage = Path(temporary)
        (stage/'previews').mkdir()
        report['characters'] = []
        for row in rows:
            child(args, row, stage, 'build')
            report['characters'].append(child(args, row, stage, 'audit'))
        (stage/'validation.json').write_text(json.dumps(report, ensure_ascii=False, indent=2)+'\n', encoding='utf8')
        files = [item.relative_to(stage) for item in stage.rglob('*') if item.is_file()]
        check(not any((output/f).exists() for f in files), '同名文件已存在')
        (output/'previews').mkdir(exist_ok=True)
        for relative in files:
            (output/relative).hardlink_to(stage/relative)
    print(f'已验证 {len(rows)} 个角色，详见 validation.json')


if __name__ == '__main__':
    main()

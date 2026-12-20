# SPDX-License-Identifier: MIT
"""Offline Blender 5.2 character preflight. No render, decimation or source writes.

blender --background --factory-startup --offline-mode --disable-autoexec \
  --python-exit-code 1 --python scripts/art/inspect-character.py -- \
  character.fbx --report check.json [--out bind.glb]

Actions are inventoried, never baked into the exported bind pose. All paths
are local. Use fresh output names. On failure consult the JSON and exit code.
"""
import argparse
import json
import math
from pathlib import Path
import re
import shutil
import struct
import sys
from tempfile import TemporaryDirectory

import bpy
from mathutils import Matrix

# Match src/view/avatar/retarget.ts. This is a recognition check, not a
# proposed bone rename. Controls/twist helpers can inherit a parent joint.
REQUIRED = ('hip', 'thorax', 'neck', 'head') + tuple(
    part + side for side in 'LR' for part in ('arm', 'sleeve', 'hand', 'thigh', 'shin', 'foot'))
DIRECT = {part.lower(): part for part in (*REQUIRED, 'spine', 'wristL', 'wristR')}
SIDED = {'arm': 'arm', 'upperarm': 'arm', 'forearm': 'sleeve', 'lowerarm': 'sleeve',
         'wrist': 'hand', 'hand': 'hand', 'upleg': 'thigh', 'upperleg': 'thigh',
         'thigh': 'thigh', 'leg': 'shin', 'lowerleg': 'shin', 'calf': 'shin',
         'foot': 'foot', 'ankle': 'foot', 'shoulder': 'thorax', 'clavicle': 'thorax'}


def compact(label):
    return re.sub('[^a-z0-9]', '', label.lower())


def role(label):
    key = re.sub(r'^.*mixamorig\d*|^jbip|^bip0*1', '', compact(label))
    if key in DIRECT:
        return DIRECT[key]
    if key in ('hips', 'pelvis', 'chips'):
        return 'hip'
    if key in ('cneck', 'chead'):
        return key[1:]
    if key in ('chest', 'upperchest', 'cchest', 'spine1', 'spine2', 'spine3'):
        return 'thorax'
    side = 'L' if re.search(r'^left|^l(?!eg)|left$', key) else 'R' if re.search(r'^r|right$', key) else ''
    segment = re.sub('^left|^right|left$|right$|^[lr]', '', key)
    if side and segment in SIDED:
        return SIDED[segment] + ('' if SIDED[segment] == 'thorax' else side)


def annotations(doc):
    ex = doc.get('extensions', {})
    old = ex.get('VRM', {}).get('humanoid', {}).get('humanBones', [])
    new = ex.get('VRMC_vrm', {}).get('humanoid', {}).get('humanBones', {})
    tags = {b['node']: b['bone'] for b in old}
    tags.update({item['node']: key for key, item in new.items()})
    return {doc['nodes'][i]['name']: key for i, key in tags.items() if doc['nodes'][i].get('name')}


def joint_hits(names, labels):
    hits = {}
    for name in names:
        part = role(labels.get(name, name))
        if part and (part not in hits or part == 'thorax' and re.search('chest|spine[123]', name, re.I)):
            hits[part] = name
    return hits


def minimum(hits):
    return all(part in hits for part in ('hip', 'head')) and any(
        prefix + 'L' in hits and prefix + 'R' in hits for prefix in ('arm', 'thigh'))


def blink_channels(names):
    sides = set()
    for name in names:
        key = compact(name)
        match = re.search(r'(?:blink|eyes?clos(?:e|ed)|wink)(left|right|l|r)?$', key)
        if match:
            side = match.group(1) or ('left' if key.startswith('left') else 'right' if key.startswith('right') else '')
            sides.add('both' if not side else side[0].upper())
    return sorted(sides)


def document(path):
    with path.open('rb') as f:
        header = f.read(20)
        if len(header) < 20:
            raise ValueError('GLB 头部不完整')
        magic, version, total, length, kind = struct.unpack('<4s4I', header)
        if (magic, version, total, kind) != (b'glTF', 2, path.stat().st_size, 0x4e4f534a) or length > total-20:
            raise ValueError('需要完整的 GLB 2.0 文件')
        doc = json.loads(f.read(length))
    if any('uri' in item for k in ('images', 'buffers') for item in doc.get(k, [])):
        raise ValueError('GLB 必须内嵌纹理和网格，请先打包外部文件')
    return doc, length


def strip_clips(src, target, doc, length):
    # Preserve authored node transforms and shape weights. Importing an
    # animated GLB normally evaluates its active action immediately.
    payload = json.dumps({k: v for k, v in doc.items() if k != 'animations'},
                         ensure_ascii=False, separators=(',', ':')).encode()
    payload += b' ' * (-len(payload) % 4)
    size = src.stat().st_size - length + len(payload)
    with src.open('rb') as original, target.open('xb') as out:
        out.write(struct.pack('<4s4I', b'glTF', 2, size, len(payload), 0x4e4f534a))
        out.write(payload)
        original.seek(20 + length)
        shutil.copyfileobj(original, out)


def load(path, animations=True):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    if path.suffix.lower() == '.fbx':
        with path.open('rb') as source:
            binary = source.read(18) == b'Kaydara FBX Binary'
        if binary:
            result = bpy.ops.import_scene.fbx(filepath=str(path), use_anim=animations, use_image_search=False,
                                              automatic_bone_orientation=False, ignore_leaf_bones=False)
        else:
            # Blender 5.2's native reader also accepts ASCII FBX.
            result = bpy.ops.wm.fbx_import(filepath=str(path), use_anim=animations, ignore_leaf_bones=False)
    else:
        result = bpy.ops.import_scene.gltf(filepath=str(path), import_pack_images=True, merge_vertices=False,
                                           disable_bone_shape=True, guess_original_bind_pose=True)
    if 'FINISHED' not in result:
        raise ValueError('Blender 无法导入角色')


def import_bind(path, scratch, report):
    doc, size = document(path) if path.suffix.lower() == '.glb' else ({}, 0)
    load(path)
    scene = bpy.context.scene
    fps = scene.render.fps / scene.render.fps_base
    actions = []
    for action in bpy.data.actions:
        start, end = action.frame_range
        actions.append(dict(name=action.name, frames=[round(start, 5), round(end, 5)],
                            seconds=round((end-start)/fps, 5), targets=[s.target_id_type for s in action.slots]))
    clips = doc.get('animations', [])
    report['animation'] = dict(fps=fps, actions=actions, actionCount=len(actions),
                               glbClips=[a.get('name', str(i)) for i, a in enumerate(clips)])
    bind = path
    if clips:
        bind = scratch / 'neutral.glb'
        strip_clips(path, bind, doc, size)
    if clips or actions:
        # FBX object transforms can also carry root motion. Reload with
        # animation disabled, rather than freezing a displaced first key.
        load(bind, animations=False)
    scene = bpy.context.scene
    scene.frame_set(1)
    error = 0.
    for obj in scene.objects:
        if obj.type != 'ARMATURE':
            continue
        for bone in obj.pose.bones:
            error = max(error, *(abs(x) for row in bone.matrix - bone.bone.matrix_local for x in row))
            bone.matrix_basis = Matrix.Identity(4)
        obj.data.pose_position = 'REST'
    bpy.context.view_layer.update()
    return doc, size, bind, error


def textures(material, visited=None):
    tree = material.node_tree
    visited = set() if visited is None else visited
    if tree is None or tree in visited:
        return
    visited.add(tree)
    for node in tree.nodes:
        if node.type == 'TEX_IMAGE' and node.image:
            yield node.image
        elif node.type == 'GROUP':
            yield from textures(node, visited)


def input_images(socket):
    """Trace FBX shader connections for a report with no GLB requested."""
    stack, seen, images = [link.from_node for link in socket.links], set(), set()
    while stack:
        node = stack.pop()
        if node in seen:
            continue
        seen.add(node)
        if node.type == 'TEX_IMAGE' and node.image:
            images.add(node.image.name)
        else:
            stack.extend(link.from_node for value in node.inputs for link in value.links)
    return images


def inspect_scene(doc, report, warn):
    objects = bpy.context.scene.objects
    meshes = [o for o in objects if o.type == 'MESH' and o.data.polygons]
    rigs = [o for o in objects if o.type == 'ARMATURE']
    if not meshes:
        raise ValueError('未找到带面的角色网格')
    labels = annotations(doc)
    armatures = []
    for rig in rigs:
        bones = rig.data.bones
        hits = joint_hits([b.name for b in bones], labels)
        armatures.append(dict(name=rig.name, bones=len(bones), deformBones=sum(b.use_deform for b in bones),
                              matched=hits, missing=[k for k in REQUIRED if k not in hits], meetsMinimum=minimum(hits)))
    report['armatures'] = armatures
    mats = {slot.material for o in meshes for slot in o.material_slots if slot.material}
    images = {image for m in mats for image in textures(m)}
    report['materials'] = [dict(name=m.name, textures=sorted({i.name for i in textures(m)}))
                           for m in sorted(mats, key=lambda m: m.name)]
    report['textures'] = [dict(name=i.name, size=list(i.size), packed=bool(i.packed_file),
                               channels=i.channels, colorSpace=i.colorspace_settings.name)
                          for i in sorted(images, key=lambda i: i.name)]
    if not doc:
        for material in sorted(mats, key=lambda m: m.name):
            for node in material.node_tree.nodes if material.node_tree else ():
                if node.type == 'BSDF_PRINCIPLED':
                    inputs = node.inputs
                    normal = input_images(inputs['Normal'])
                    pbr = input_images(inputs['Metallic']) | input_images(inputs['Roughness'])
                    if normal & pbr:
                        warn('pbr-map-alias', '法线与金属或粗糙度输入共用图像，请核对原始 PBR 贴图',
                             dict(material=material.name, images=sorted(normal & pbr)))
    missing = [i.name for i in images if not all(i.size)]
    if missing:
        warn('missing-texture', '纹理未解析，请恢复贴图路径或内嵌图片', sorted(missing))
    lo, hi = [math.inf]*3, [-math.inf]*3
    rows, names, active, empty = [], [], [], []
    for obj in meshes:
        mesh = obj.data
        mesh.calc_loop_triangles()
        bones = {b.name for mod in obj.modifiers if mod.type == 'ARMATURE' and mod.object
                 for b in mod.object.data.bones if b.use_deform}
        groups = {g.index for g in obj.vertex_groups if g.name in bones}
        weighted = heavy = 0
        transform = obj.matrix_world
        for vertex in mesh.vertices:
            weights = sum(1 for w in vertex.groups if w.group in groups and w.weight > 0.)
            weighted += weights > 0
            heavy += weights > 4
            for axis, value in enumerate(transform @ vertex.co):
                if not math.isfinite(value):
                    raise ValueError('网格坐标无效 ' + obj.name)
                lo[axis], hi[axis] = min(lo[axis], value), max(hi[axis], value)
        keys = []
        for key in mesh.shape_keys.key_blocks[1:] if mesh.shape_keys else ():
            keys.append(key.name)
            if any((a.co-b.co).length_squared > 1e-16 for a, b in zip(key.data, key.relative_key.data)):
                active.append(key.name)
            else:
                empty.append(obj.name + '/' + key.name)
        names.extend(keys)
        if not mesh.uv_layers and any(list(textures(slot.material)) for slot in obj.material_slots if slot.material):
            warn('missing-uv', '有图像纹理却没有 UV，检查贴图坐标', obj.name)
        rows.append(dict(name=obj.name, vertices=len(mesh.vertices), polygons=len(mesh.polygons),
                         triangles=len(mesh.loop_triangles), weighted=weighted, overFour=heavy,
                         uvLayers=len(mesh.uv_layers), shapeKeys=keys))
    report['meshes'] = rows
    totals = {key: sum(row[key] for row in rows) for key in ('vertices', 'polygons', 'triangles', 'weighted', 'overFour')}
    ratio = totals['weighted']/totals['vertices']
    size = [round(b-a, 6) for a, b in zip(lo, hi)]
    report['geometry'] = dict(**totals, heightM=size[2], dimensionsXYZm=size, floorM=round(lo[2], 6),
                              weightedRatio=round(ratio, 6))
    ex = doc.get('extensions', {})
    presets = [g.get('presetName', '') for g in ex.get('VRM', {}).get('blendShapeMaster', {}).get('blendShapeGroups', [])
               if g.get('binds')]
    presets += [name for name, g in ex.get('VRMC_vrm', {}).get('expressions', {}).get('preset', {}).items()
                if g.get('morphTargetBinds')]
    blink = blink_channels(active + (presets if active else []))
    report['expressions'] = dict(shapeKeys=len(names), distinctNames=sorted(set(names)), presets=presets, blink=blink)
    if empty:
        warn('empty-shape', '形态键没有顶点位移，请核查源文件', empty)
    if any(max(i.size) > 4096 for i in images):
        warn('large-texture', '存在超过 4096 像素的贴图，建议核查移动端显存，未改动原图')
    if not rigs:
        warn('missing-rig', '未找到骨架，游戏只能整体移动模型')
    elif not any(a['meetsMinimum'] for a in armatures):
        warn('joint-map', '缺少可识别的髋、头或成对上臂／大腿，检查骨名和人形映射')
    elif not any(not a['missing'] for a in armatures):
        warn('partial-rig', '部分关节无法匹配，请核查颈、手腕、膝和脚踝')
    if rigs and ratio < 1:
        warn('unweighted', '部分顶点没有绑定到变形骨，请区分刚性配件和漏刷权重', totals['vertices']-totals['weighted'])
    if totals['overFour']:
        warn('influences', '保留原始权重，当前网页端每点只读取前四项', totals['overFour'])
    if not blink or ('both' not in blink and len(blink) < 2):
        warn('blink', '未识别双眼闭合形态键，请核对左右眨眼名称或 VRM 绑定')
    if not .7 <= size[2] <= 2.65:
        warn('scale', '请核对人物单位与竖直轴，未强制改比例', size[2])


def raw_skin(path, doc):
    # Blender's importer silently assigns zero-weight vertices to joint 0.
    # Decode the actual GLB channels (including sparse/strided accessors)
    # with the same bundled 5.2 reader before that correction.
    if not doc.get('skins') or 'KHR_draco_mesh_compression' in doc.get('extensionsUsed', []):
        return None
    import numpy as np
    from io_scene_gltf2.io.imp.gltf2_io_gltf import glTFImporter
    from io_scene_gltf2.io.imp.gltf2_io_binary import BinaryData

    reader = glTFImporter(str(path), {'import_user_extensions': []})
    reader.read()
    weighted = attached = over_four = 0
    for node in doc['nodes']:
        if 'mesh' not in node or 'skin' not in node:
            continue
        joint_count = len(doc['skins'][node['skin']]['joints'])
        for primitive in doc['meshes'][node['mesh']]['primitives']:
            attr = primitive['attributes']
            count = doc['accessors'][attr['POSITION']]['count']
            attached += count
            influences = np.zeros(count, dtype=np.int32)
            for name, index in attr.items():
                joints = name.replace('WEIGHTS_', 'JOINTS_')
                if name.startswith('WEIGHTS_') and joints in attr:
                    weights = BinaryData.decode_accessor(reader, index)
                    bones = BinaryData.decode_accessor(reader, attr[joints])
                    valid = np.isfinite(weights) & (weights > 0) & (bones >= 0) & (bones < joint_count)
                    influences += valid.sum(axis=1, dtype=np.int32)
            weighted += int(np.count_nonzero(influences))
            over_four += int(np.count_nonzero(influences > 4))
    return dict(vertices=attached, weighted=weighted, overFour=over_four,
                weightedRatio=round(weighted/attached, 6) if attached else 0.)


def material_maps(doc):
    # glTF texture IDs identify sampler+image pairs. Distinct texture IDs
    # can silently point to the same image, including after FBX conversion.
    result = []
    for i, mat in enumerate(doc.get('materials', [])):
        pbr = mat.get('pbrMetallicRoughness', {})
        row = dict(material=mat.get('name', str(i)))
        for slot, info in [('normal', mat.get('normalTexture')), ('baseColor', pbr.get('baseColorTexture')),
                           ('metallicRoughness', pbr.get('metallicRoughnessTexture'))]:
            if not info:
                continue
            index = info['index']
            texture = doc['textures'][index]
            source = texture.get('extensions', {}).get('EXT_texture_webp', {}).get('source', texture.get('source'))
            if source is not None:
                row[slot] = dict(texture=index, image=source, name=doc['images'][source].get('name'))
        result.append(row)
    return result


def glb_metrics(path, doc, size):
    # Use the actual GLB accessor counts, including split vertices and
    # repeated mesh instances. Match avatar/import.ts and morphBudget.ts.
    nodes, accessors = doc.get('nodes', []), doc.get('accessors', [])
    meshes, images = doc.get('meshes', []), doc.get('images', [])
    labels = annotations(doc)
    joints = sorted({nodes[j].get('name', '') for skin in doc.get('skins', []) for j in skin['joints']})
    hits = joint_hits(joints, labels)
    vertices = draws = triangles = texels = max_keys = skinned = 0
    names = set()
    blocked = []
    for node in nodes:
        if 'mesh' not in node:
            continue
        mesh = meshes[node['mesh']]
        names.update(mesh.get('extras', {}).get('targetNames', []))
        for primitive in mesh['primitives']:
            draws += 1
            attr = primitive['attributes']
            count = accessors[attr['POSITION']]['count']
            vertices += count
            if 'skin' in node and 'JOINTS_0' in attr and 'WEIGHTS_0' in attr:
                skinned += count
            if primitive.get('mode', 4) != 4:
                blocked.append('non-triangle')
            else:
                triangles += accessors[primitive.get('indices', attr['POSITION'])]['count']//3
            targets = primitive.get('targets', [])
            max_keys = max(max_keys, len(targets))
            streams = max((3 if 'COLOR_0' in t else 2 if 'NORMAL' in t else 1 for t in targets), default=0)
            texels += count * len(targets) * streams
    limits = {'bytes': 64*1024**2, 'jsonBytes': 8*1024**2, 'nodes': 4096, 'vertices': 600000,
              'primitives': 256, 'accessorElements': 8000000, 'images': 64}
    counts = dict(bytes=path.stat().st_size, jsonBytes=size, nodes=len(nodes), vertices=vertices,
                  primitives=draws, accessorElements=sum(a['count'] for a in accessors), images=len(images))
    blocked.extend(k for k, cap in limits.items() if counts[k] > cap)
    if len(doc.get('buffers', [])) != 1:
        blocked.append('buffers')
    if any('bufferView' not in i or i.get('mimeType') not in ('image/jpeg', 'image/png', 'image/webp') for i in images):
        blocked.append('image-format')
    blocked.extend(set(doc.get('extensionsUsed', [])).intersection(
        ('KHR_draco_mesh_compression', 'EXT_meshopt_compression', 'EXT_mesh_gpu_instancing')))
    return dict(**counts, triangles=triangles, materials=len(doc.get('materials', [])), animationClips=len(doc.get('animations', [])),
                skins=len(doc.get('skins', [])), jointNames=joints, matched=hits, skinnedVertices=skinned,
                rawSkin=raw_skin(path, doc), materialMaps=material_maps(doc),
                skinnedCandidate=bool(skinned and minimum(hits)), shapeNames=sorted(names), maxTargets=max_keys,
                morphTexels=texels, morphBudgetExceeded=max_keys > 64 or texels > 1500000,
                webBlockers=sorted(set(blocked)))


def export(path):
    result = bpy.ops.export_scene.gltf(
        filepath=str(path), export_format='GLB', export_materials='EXPORT', export_image_format='AUTO',
        export_yup=True, export_apply=False, export_animations=False, export_rest_position_armature=True,
        export_current_frame=True, export_skins=True, export_def_bones=False, export_all_influences=True,
        export_morph=True, export_morph_normal=True, export_try_sparse_sk=True, export_all_vertex_colors=True,
        export_active_vertex_color_when_no_material=True, export_texcoords=True, export_normals=True,
        export_cameras=False, export_lights=False,
        export_draco_mesh_compression_enable=False, export_meshopt_compression_enable=False)
    if 'FINISHED' not in result:
        raise ValueError('Blender 导出 GLB 失败')


def run(src, out, report):
    def warn(code, message, detail=None):
        if code == 'pbr-map-alias':
            for item in report['issues']:
                if item['code'] == code and item['detail']['material'] == detail['material']:
                    item.update(message=message, detail=detail)
                    return
        report['issues'].append(dict(code=code, message=message, detail=detail))

    with TemporaryDirectory(prefix='character-') as temp:
        scratch = Path(temp)
        doc, size, bind, error = import_bind(src, scratch, report)
        inspect_scene(doc, report, warn)
        report['initialPoseMaxMatrixError'] = round(error, 7)
        original = glb_metrics(src, doc, size) if doc else None
        if original:
            report['sourceGLB'] = original
            raw = original['rawSkin']
            if raw and raw['weighted'] < raw['vertices']:
                warn('raw-unweighted', '原始 GLB 有零权重顶点，Blender 会自动将其分配给首根骨',
                     raw['vertices'] - raw['weighted'])
                g = report['geometry']
                if original['vertices'] == g['vertices']:
                    g['blenderWeighted'] = g['weighted']
                    g.update(weighted=raw['weighted'], weightedRatio=round(raw['weighted']/g['vertices'], 6))
        if out:
            # If the source GLB already has a true bind pose, keep its
            # exact materials, vertices and extension/node bindings. In
            # particular Blender's generic exporter drops VRM annotations.
            keep = original and error < 1e-5 and not original['webBlockers']
            stage = bind if keep else scratch/'character.glb'
            if not keep:
                export(stage)
            result = original if stage == src else glb_metrics(stage, *document(stage))
            report['output'] = dict(file=out.name, written=False, mode='preserved-bind' if keep else 'blender-bind', **result)
            if result['animationClips'] or not result['triangles']:
                raise ValueError('导出文件仍含动作或缺少三角面')
            if report['geometry']['weighted'] and not result['skinnedVertices']:
                raise ValueError('导出后丢失蒙皮权重')
            lost = set(report['expressions']['distinctNames']) - set(result['shapeNames'])
            if not keep and lost:
                raise ValueError('导出后丢失形态键 ' + ', '.join(sorted(lost)))
            if keep and result['maxTargets'] and not result['shapeNames']:
                warn('unnamed-morph', '原文件没有形态键名称，请提供标准名称或 VRM 表情映射')
            if not keep:
                missing = {b.name for o in bpy.context.scene.objects if o.type == 'ARMATURE'
                           for b in o.data.bones} - set(result['jointNames'])
                if missing:
                    warn('joint-change', '部分骨骼没有写入输出蒙皮，请核查控制骨与绑定', sorted(missing))
            if report['textures'] and not result['images']:
                raise ValueError('导出后未保留任何纹理')
            if report['materials'] and not result['materials']:
                raise ValueError('导出后未保留任何材质')
            if report['geometry']['triangles'] != result['triangles']:
                warn('triangle-change', '导出面数发生变化，请核查退化面或实例', result['triangles'])
            if len(report['textures']) > result['images']:
                warn('image-count', '导出图像数减少，请检查合并通道和缺图', result['images'])
            if report['armatures'] and not result['skinnedCandidate']:
                warn('skin-export', '输出未满足游戏骨骼识别条件，请检查关节名与蒙皮')
            out.parent.mkdir(parents=True, exist_ok=True)
            with stage.open('rb') as source, out.open('xb') as target:
                shutil.copyfileobj(source, target)
            report['output']['written'] = True
        web = report.get('output', original)
        if web:
            for row in web['materialMaps']:
                if 'normal' in row and 'metallicRoughness' in row and row['normal']['image'] == row['metallicRoughness']['image']:
                    warn('pbr-map-alias', '法线和金属粗糙度纹理共用同一张图像，请核对原始 PBR 贴图', row)
        if web and web['webBlockers']:
            warn('web-limit', '当前网页导入器会拒绝此文件，请由作者检查预算或打包格式', web['webBlockers'])
        if web and web['morphBudgetExceeded']:
            warn('morph-budget', '网页端会裁减超限形态键，交付 GLB 仍保留全部原键')
        if not web and any(len(m['shapeKeys']) > 64 for m in report['meshes']):
            warn('morph-budget', '单网格形态键超过 64 个，网页端将按优先级保留')
        if not web and report['geometry']['vertices'] > 600000:
            warn('vertex-limit', '顶点数已超网页端上限，未减面')


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('source', type=Path)
    parser.add_argument('--report', required=True, type=Path)
    parser.add_argument('--out', type=Path)
    args = parser.parse_args(sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else [])
    if not bpy.app.background:
        parser.error('请用 Blender --background 运行')
    for path, suffix in ((args.report, '.json'), (args.out, '.glb')):
        if path and (path.suffix.lower() != suffix or path.exists() or path.is_symlink()):
            parser.error('需要未占用的 ' + suffix + ' 输出路径 ' + str(path))
    src = args.source.resolve()
    report = dict(schema=1, blender=bpy.app.version_string, source=src.name, issues=[], status='error')
    try:
        if src.suffix.lower() not in ('.glb', '.fbx') or not src.is_file():
            raise ValueError('请输入本地 FBX 或 GLB 角色文件')
        report['sourceBytes'] = src.stat().st_size
        run(src, args.out, report)
        report['status'] = 'warning' if report['issues'] else 'ok'
    except Exception as exc:
        report['error'] = str(exc)
        raise
    finally:
        args.report.parent.mkdir(parents=True, exist_ok=True)
        with args.report.open('x', encoding='utf-8') as output:
            json.dump(report, output, ensure_ascii=False, indent=2, allow_nan=False)
            output.write('\n')
        print('character', report['status'], args.report)


if __name__ == '__main__':
    main()

# SPDX-License-Identifier: MIT
"""Match a legacy instanced GLB to the read-only Blender scene which made it.

Supports identity-rooted instance-<prototype> nodes exported from ordinary
collection instances or unmodified point arrays. Reject an ambiguous match:
an artist must never be directed to the wrong point because an export sorted
its input differently. New packs should export explicit IDs with pack.py.
"""
from collections import defaultdict
from hashlib import sha256
from pathlib import Path
import gzip
import json
import struct
import sys

import bpy
from mathutils import Matrix, Quaternion, Vector

axis = Matrix(((1, 0, 0), (0, 0, 1), (0, -1, 0))).to_4x4()


def frames(obj):
    if obj.type == 'EMPTY' and obj.instance_collection:
        yield obj.instance_collection, obj.matrix_world, None
        return
    if obj.type != 'MESH' or obj.data.polygons:
        return
    groups = [m.node_group for m in obj.modifiers if m.type == 'NODES' and m.node_group]
    if len(groups) != 1:
        return
    info = [n for n in groups[0].nodes if n.type == 'COLLECTION_INFO']
    nodes = [n for n in groups[0].nodes if n.type == 'INSTANCE_ON_POINTS']
    if len(info) != 1 or len(nodes) != 1:
        return
    collection = info[0].inputs['Collection'].default_value
    rotation = nodes[0].inputs['Rotation']
    if not collection or rotation.is_linked:
        return
    turn = rotation.default_value.to_matrix().to_4x4()
    for v in obj.data.vertices:
        yield collection, obj.matrix_world @ Matrix.Translation(v.co) @ turn, v.index


def candidates():
    found = defaultdict(list)
    for obj in bpy.context.scene.objects:
        if obj.hide_render or len(obj.users_collection) != 1:
            continue
        for source, base, point in frames(obj):
            for child in source.objects:
                if child.type != 'MESH' or child.hide_render:
                    continue
                world = base @ Matrix.Translation(-source.instance_offset) @ child.matrix_world
                m = axis @ world @ axis.transposed()
                address = [obj.users_collection[0].name, obj.name, point]
                found[child.name].append((m, address, source.name))
    return found


def match(zip_bytes):
    data = gzip.decompress(zip_bytes)
    size = struct.unpack_from('<I', data, 12)[0]
    doc = json.loads(data[20:20+size])
    roots = doc['scenes'][doc.get('scene', 0)]['nodes']
    table = candidates()
    out = {}

    def attribute(key, index):
        acc = doc['accessors'][attrs[key]]
        view = doc['bufferViews'][acc['bufferView']]
        if acc['componentType'] != 5126 or 'sparse' in acc:
            raise ValueError('Expected dense float transforms')
        fmt = '<' + {'VEC4': '4f', 'VEC3': '3f'}[acc['type']]
        offset = 28+size+view.get('byteOffset', 0)+acc.get('byteOffset', 0)
        return struct.unpack_from(fmt, data, offset+index*view.get('byteStride', struct.calcsize(fmt)))

    for idx, node in enumerate(doc['nodes']):
        ext = node.get('extensions', {}).get('EXT_mesh_gpu_instancing')
        if not ext:
            continue
        if idx not in roots or any(k in node for k in ('translation', 'rotation', 'scale', 'matrix')):
            raise ValueError('Expected an identity-rooted instance group')
        name, attrs = node['name'], ext['attributes']
        source = name.removeprefix('instance-')
        if name in out or source not in table:
            raise ValueError('Missing or duplicate Blender prototype '+name)
        # Search nearby in full world space. Validate the 3x4 transform as
        # well: some doors and chairs in large projects share a centre.
        from mathutils.kdtree import KDTree
        rows = table[source]
        tree = KDTree(len(rows))
        for j, (m, _, _) in enumerate(rows):
            tree.insert(m.translation, j)
        tree.balance()
        runs, used = [], set()
        count = doc['accessors'][attrs['TRANSLATION']]['count']
        for i in range(count):
            p = Vector(attribute('TRANSLATION', i))
            x, y, z, w = attribute('ROTATION', i) if 'ROTATION' in attrs else (0, 0, 0, 1)
            scale = attribute('SCALE', i) if 'SCALE' in attrs else (1, 1, 1)
            expected = Matrix.LocRotScale(p, Quaternion((w, x, y, z)), Vector(scale))
            matches = [j for _, j, _ in tree.find_range(p, .0005) if
                       max(abs(v) for row in (rows[j][0]-expected) for v in row) < .0005]
            if len(matches) != 1 or matches[0] in used:
                raise ValueError(f'{name}#{i}: expected one unused match, got {matches}')
            j = matches[0]
            used.add(j)
            _, (collection, obj, vertex), prototype = rows[j]
            if runs and vertex is not None and [collection, obj] == runs[-1][2:4] and vertex == runs[-1][4]+i-runs[-1][0]:
                runs[-1][1] += 1
            else:
                runs.append([i, i+1, collection, obj, vertex])
        out[name] = dict(collection=prototype, object=source, runs=runs)
        print(name, count, 'matches in', len(runs), 'runs')
    if not out:
        raise ValueError('No instanced meshes')
    src = Path(bpy.data.filepath)
    return dict(schema=1, blend=src.name, blendSha256=sha256(src.read_bytes()).hexdigest(),
                modelSha256=sha256(zip_bytes).hexdigest(), nodes=out)


if __name__ == '__main__':
    model, dest = map(Path, sys.argv[sys.argv.index('--')+1:])
    if not bpy.app.background or not bpy.data.filepath or dest.suffix != '.json':
        raise ValueError('Expected an open .blend in background mode and a new .json output')
    bpy.context.view_layer.update()
    result = match(model.read_bytes())
    with dest.open('x', encoding='utf-8') as output:
        json.dump(result, output, ensure_ascii=False, separators=(',', ':'))
        output.write('\n')

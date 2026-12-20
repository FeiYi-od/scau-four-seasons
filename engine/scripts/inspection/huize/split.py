# SPDX-License-Identifier: MIT
"""Partition whole authored nodes. Never weld, simplify, re-tessellate or quantise."""
from copy import deepcopy
import json
import struct
from hashlib import sha256

# All walking, contact and seating parts, the actual tiled *bed*, carved
# inscription, six pillars, spire and eaves remain in the initial assembly.
DETAIL = ('仰瓦 ·', '圆瓦当 ·', '外露方椽', '滴水瓦 ·', '瓣脉与花钉',
          '筒瓦 ·', '脊尾卷边', '脊边座浆', '花心与如意纹', '青绿卷瓣与藤黄涡头')


def check(b):
    if not b:
        raise ValueError('Unexpected LS-029 source geometry')


def unpack(source):
    magic, version, length, size, kind = struct.unpack_from('<4sIIII', source)
    check((magic,version,length,kind) == (b'glTF',2,len(source),0x4e4f534a))
    doc = json.loads(source[20:20+size])
    check(not any(k in doc for k in ['images','animations','skins','textures']))
    check(len(doc['buffers']) == len(doc['scenes']) == 1 and 'uri' not in doc['buffers'][0])
    check(doc['scenes'][0]['nodes'] == list(range(len(doc['nodes']))))
    check(struct.unpack_from('<II',source,20+size) == (len(source)-28-size,0x004e4942))
    return doc, memoryview(source)[28+size:]


def extract(g, buff, numbers):
    doc = deepcopy(g)
    nodes = doc['nodes'] = [doc['nodes'][i] for i in numbers]
    doc['scenes'][0]['nodes'] = list(range(len(nodes)))
    subset, accesses, views, matrices = {}, {}, {}, {}
    raw = bytearray()
    for node in nodes:
        check('children' not in node and 'mesh' in node)
        key = node['mesh']
        node['mesh'] = subset.setdefault(key, len(subset))
    doc['meshes'] = [doc['meshes'][k] for k in subset]
    for mesh in doc['meshes']:
        for p in mesh['primitives']:
            check('targets' not in p and set(p['attributes']) == {'POSITION','NORMAL'})
            p['material'] = matrices.setdefault(p['material'], len(matrices))
            for name, k in p['attributes'].items():
                p['attributes'][name] = accesses.setdefault(k, len(accesses))
            p['indices'] = accesses.setdefault(p['indices'],len(accesses))
    doc['materials'] = [doc['materials'][k] for k in matrices]
    doc['accessors'] = [doc['accessors'][k] for k in accesses]
    for a in doc['accessors']:
        check('sparse' not in a)
        a['bufferView'] = views.setdefault(a['bufferView'], len(views))
    doc['bufferViews'] = [doc['bufferViews'][k] for k in views]
    for view in doc['bufferViews']:
        check(view['buffer'] == 0)
        offset = view.get('byteOffset',0)
        view['byteOffset'] = len(raw)
        raw.extend(buff[offset:offset+view['byteLength']])
        raw.extend(b'\x00' * (-len(raw)%4))
    doc['buffers'] = [dict(byteLength=len(raw))]
    return encode(doc,raw)


def encode(doc,raw):
    txt = json.dumps(doc,ensure_ascii=False,separators=(',',':')).encode('utf8')
    txt += b' ' * (-len(txt)%4)
    return struct.pack('<4sIIII',b'glTF',2,28+len(raw)+len(txt),len(txt),0x4e4f534a) + txt + \
        struct.pack('<II',len(raw),0x004e4942) + raw


def fingerprint(data):
    g, raw = unpack(data)
    ids = {}
    for node in g['nodes']:
        key, = node['extras']['sourceIds']
        check(key not in ids)
        origin = {k:v for k,v in node.items() if k != 'mesh'}
        h = sha256(json.dumps(origin,sort_keys=True).encode())
        count = 0
        for prim in g['meshes'][node['mesh']]['primitives']:
            h.update(json.dumps(g['materials'][prim['material']],sort_keys=True).encode())
            count += g['accessors'][prim['indices']]['count']//3
            for k in [prim['indices'], *[prim['attributes'][a] for a in ['POSITION','NORMAL']]]:
                accessor = g['accessors'][k]
                view = g['bufferViews'][accessor['bufferView']]
                start = view.get('byteOffset',0)
                h.update(raw[start:start+view['byteLength']])
        ids[key] = dict(name=node['name'], triangles=count, sha256=h.hexdigest())
    return ids


def divide(data, records):
    original = fingerprint(data)
    check(len(original) == len(records) == 147 and sum(r['triangles'] for r in original.values()) == 902956)
    for r in records:
        check(original[r['id']]['triangles'] == r['triangles'] and original[r['id']]['name'] == r['name'])
    g, raw = unpack(data)
    near = [i for i,node in enumerate(g['nodes']) if any(k in node['name'] for k in DETAIL)]
    check(len(near) == 60)
    core = extract(g, raw, [i for i in range(147) if i not in near])
    detail = extract(g, raw, near)
    a, b = fingerprint(core), fingerprint(detail)
    check(not a.keys() & b.keys() and a | b == original)
    return core, detail, a, b


def instance(data):
    """Share exactly repeated meshes. Keep the 147 authored IDs recoverable.

    The repeated HZ55 meshes only differ by quaternion rotation. Reject any
    other transform or any lossy Float32 conversion. Do not bake matrices
    into vertex coordinates, which would change the measurable original.
    """
    g, raw = unpack(data)
    by = {}
    for node in g['nodes']:
        by.setdefault(node['mesh'], []).append(node)
    assembled = []
    rot = bytearray(raw)
    extension = 'EXT_mesh_gpu_instancing'
    shared = 0
    for items in by.values():
        if len(items) == 1:
            assembled.append(items[0])
            continue
        check(len(items) == 6 and all(set(n) <= {'name','mesh','rotation','extras'} for n in items))
        rotations = [r.get('rotation',[0,0,0,1]) for r in items]
        offset = len(rot)
        for q in rotations:
            value = struct.pack('<4f',*q)
            check(struct.unpack('<4f',value) == tuple(q))
            rot.extend(value)
        accessor = dict(bufferView=len(g['bufferViews']),componentType=5126,count=len(items),type='VEC4')
        g['bufferViews'].append(dict(buffer=0, byteOffset=offset, byteLength=len(items)*16))
        size = len(g['accessors'])
        g['accessors'].append(accessor)
        ids = [r['extras']['sourceIds'][0] for r in items]
        names = [r['name'] for r in items]
        assembled.append(dict(mesh=items[0]['mesh'],name=items[0]['name'],
            extras=dict(sourceIds=ids,sourceNames=names),extensions={extension:dict(attributes=dict(ROTATION=size))}))
        shared += 1
    check(len({s for n in assembled for s in n['extras']['sourceIds']}) == len(g['nodes']))
    if shared:
        g.setdefault('extensionsRequired',[]).append(extension)
        g.setdefault('extensionsUsed',[]).append(extension)
    g['scenes'][0]['nodes'] = list(range(len(assembled)))
    g['nodes'] = assembled
    g['buffers'][0]['byteLength'] = len(rot)
    return encode(g,rot)

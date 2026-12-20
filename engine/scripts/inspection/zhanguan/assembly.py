# SPDX-License-Identifier: MIT
"""Install one metre-scale room without re-exporting the linked storeys."""
import io
import json
import struct
from hashlib import sha256
from pathlib import Path

import numpy as np
from PIL import Image
from common import compact

ORIGIN = np.array([844.83, -8.30, -263.85])
# Three bays. West jamb clears the pre-existing stone sill by 2 cm. Front
# limit does not cut the drainage strip. Back limit is within the rear wall.
LO = np.array([841.03, -8.36, -272.80])
HI = np.array([850.43, -5.025, -264.44])


def axes(p):
    return np.asarray(p)[..., [0, 2, 1]] * [1, 1, -1]


def touched(tris):
    return np.flatnonzero(((tris.max(1) > LO) & (tris.min(1) < HI)).all(axis=1))


def subtract(tri):
    """Six half-spaces. Keep each outside fragment exactly once."""
    inside = list(tri)
    for axis in (0, 2, 1):
        for depth, side in ((LO[axis], 1), (HI[axis], -1)):
            poly, inside, outside = inside, [], []
            for a, b in zip(poly[-1:] + poly[:-1], poly):
                da, db = side * (a[axis] - depth), side * (b[axis] - depth)
                if da * db < 0:
                    hit = a + (b-a) * (da / (da-db))
                    outside.append(hit)
                    inside.append(hit)
                if db <= 0:
                    outside.append(b)
                if db >= 0:
                    inside.append(b)
            for i in range(2, len(outside)):
                yield (outside[0], outside[i-1], outside[i])
            if len(inside) < 3:
                return


def approach():
    """Game addition on the old stoop footprint, not part of the source scan."""
    return np.array([[844.84,-8.50,-261.95], [847.79,-8.50,-261.95],
                     [847.79,-8.30,-263.51], [844.84,-8.30,-263.51]])


def paving(source):
    # Four by three granite pavers and a darker bed. Flat tops share the
    # continuous contact plane, the 5 mm joints have no physics cost.
    a, b, _, d = approach()
    along, rise = b-a, d-a
    faces, colors = [], []

    def slab(x0, x1, z0, z1, gap, thick, value):
        corners = np.array([a + along*x + rise*z for x,z in
                            ((x0,z0), (x1,z0), (x1,z1), (x0,z1))])
        top = corners - [0,gap,0]
        v = np.vstack((top, top - [0,thick,0]))
        for i,j,k,l in [(0,1,2,3), (4,7,6,5), (1,0,4,5), (2,1,5,6), (3,2,6,7), (0,3,7,4)]:
            faces.extend((v[[i,j,k]], v[[k,l,i]]))
            colors.extend([value]*2)
    slab(0,1,0,1,.006,.24,.12)
    for z in range(3):
        for x in range(4):
            slab(x/4+.0009, (x+1)/4-.0009, z/3+.0016, (z+1)/3-.0016, 0, .015, .36+.016*((x+z)%3))
    mat = len(source['materials'])
    source['materials'].append('游戏接坡 / 灰色花岗岩')
    p = np.array(faces)
    row = dict(id=source['id']+'.'+sha256(b'qilin37/entry154/apron').hexdigest()[:20],
               name='社区空间 · 原南阶足印接坡', role='stair', draw=[],
               source='scripts/inspection/zhanguan/assembly.py / 游戏接坡', triangles=len(p),
               sha256=sha256(Path(__file__).read_bytes()).hexdigest(),
               materials=[mat], bounds=[op(p,axis=(0,1)).tolist() for op in (np.min,np.max)])
    normals = np.cross(p[:,1]-p[:,0],p[:,2]-p[:,0])
    normals /= np.linalg.norm(normals,axis=1)[:,None]
    return row, p-ORIGIN, np.repeat(normals[:,None,:], 3, axis=1), np.array(colors)[:,None]*[.96,.94,.90]


def glb(blob, source, directory, pack, owner):
    offset = 20 + struct.unpack_from('<I', blob, 12)[0]
    doc = json.loads(blob[20:offset])
    credit = 'Qilin 37 studio R3.5 by endneverend, scau-four-seasons 45a8cbe'
    doc['asset']['copyright'] = (doc['asset'].get('copyright', '') + ' / ' + credit).lstrip(' /')
    views = doc['bufferViews']
    blocks = [blob[offset+8+b['byteOffset']:offset+8+b['byteOffset']+b['byteLength']] for b in views]
    parts = {o['id']:o for o in source['objects']}
    accessors = doc['accessors']

    def read(k):
        a = accessors[k]
        dtype = {5120:'i1', 5123:'<u2', 5125:'<u4', 5126:'<f4'}[a['componentType']]
        return np.frombuffer(blocks[a['bufferView']], dtype).reshape(a['count'], -1)

    def write(k, data):
        a = accessors[k]
        blocks[a['bufferView']] = data.tobytes()
        a['count'] = len(data)
        if 'min' in a:
            a.update(min=data.min(0).tolist(), max=data.max(0).tolist())

    def append(data, **params):
        views.append(dict(buffer=0))
        blocks.append(b'')
        accessors.append(dict(bufferView=len(views)-1, **params))
        write(-1, data)
        return len(accessors)-1

    # Only the three static, flat-colour architectural batches intersect
    # the opening. Preserve all old object IDs and remap their face spans.
    for node in doc['nodes']:
        if 'sourceSpans' not in node.get('extras', {}):
            continue
        prim = doc['meshes'][node['mesh']]['primitives'][0]
        attr = prim['attributes']
        origin = owner + node['translation']
        pos = read(attr['POSITION']) + origin
        ix = read(prim['indices']).reshape(-1, 3)
        selected = set(touched(pos[ix]))
        if not selected:
            continue
        # Clip texture coordinates with the corresponding planes on the
        # textured masonry. This keeps brick scale on the surviving jambs.
        channels = {k: read(v) for k,v in attr.items() if k != 'POSITION'}
        vertices = np.column_stack((pos,*channels.values()))
        additions, indices, spans = [], [], []
        for first, size, key in node['extras']['sourceSpans']:
            o = parts[key]
            start = len(indices)
            for k in range(first, first+size):
                if k not in selected or o['name'].startswith('南墙散水'):
                    indices.append(ix[k])
                    continue
                for fragment in subtract(vertices[ix[k]]):
                    base = len(pos) + len(additions)
                    additions.extend(fragment)
                    indices.append((base, base+1, base+2))
            count = len(indices) - start
            if not count:
                raise ValueError('Would remove an entire source: ' + o['name'])
            spans.append([start, count, key])
            if count != size:
                o.update(originalTriangles=size, triangles=count)
            o['draw'] = [dict(node=node['name'], firstFace=start, faces=count)]
        ix = np.asarray(indices, '<u4').ravel()
        used, mapped = np.unique(ix, return_inverse=True)
        write(prim['indices'], mapped.ravel().astype(read(prim['indices']).dtype))
        cropped = np.vstack((vertices, np.asarray(additions).reshape(-1, vertices.shape[1])))[used]
        write(attr['POSITION'], (cropped[:,:3]-origin).astype('<f4'))
        column = 3
        for name, values in channels.items():
            field = cropped[:, column:column+values.shape[1]]
            if values.dtype.kind in 'ui':
                field = np.rint(field)
            write(attr[name], field.astype(values.dtype))
            column += values.shape[1]
        node['extras']['sourceSpans'] = spans

    a = np.load(directory / 'triangles.npz', allow_pickle=False)
    # Coordinates remain local to a single node transform, retaining the
    # small clearances under desk chairs and between graphics and frames.
    p, normal, obj, mat = axes(a['p']), axes(a['normal']), a['object'], a['material']
    material_base = len(source['materials'])
    source['materials'].extend(m['name'] for m in pack['materials'])
    objects = []
    for i, part in enumerate(pack['parts']):
        name = part['name']
        room = '科创展厅与计维工作室'
        role = ('sign' if '标识' in name or '牌匾' in name or i == 3 else
                'entry' if i in (0, 5, 8, 9, 14) else 'window' if i == 7 else
                'floor' if i == 11 else 'lighting' if i in (49, 50) else
                'wall' if i in (1, 2, 12, 17, 18, 29, 48) else
                'seat' if i == 31 else 'furniture')
        label = 'qilin-south-37/' + pack['source'] + '/' + name
        key = source['id'] + '.' + sha256(label.encode()).hexdigest()[:20]
        pts = p[obj == i] + ORIGIN
        row = dict(part, id=key, role=role, room=room, floors=[1], draw=[],
                   source=pack['source'] + ' / ' + room + ' R3.5', sha256=pack['sha256'],
                   materials=[material_base+k for k in part['materials']],
                   bounds=[op(pts, axis=(0,1)).round(5).tolist() for op in (np.min,np.max)])
        objects.append(row)
    source['objects'].extend(objects)

    # Preserve the alpha cutouts (decals, pennants) in the packed atlas.
    # No file paths in the GLB, no separate network fetch or runtime lights.
    atlas = Image.open(directory / 'prints.png')
    atlas.thumbnail((2350, 3000), Image.Resampling.LANCZOS)
    image = io.BytesIO()
    atlas.quantize(colors=256, method=Image.Quantize.FASTOCTREE).save(image, format='PNG', optimize=True)
    views.append(dict(buffer=0))
    blocks.append(image.getvalue())
    doc['images'].append(dict(bufferView=len(views)-1, mimeType='image/png', name='Zhanguan / R3.5'))
    doc['textures'].append(dict(source=len(doc['images'])-1))
    materials = pack['materials']
    printed = np.array([m['print'] for m in materials])[mat]
    glass = np.array([m['name'].endswith('/ glass') for m in materials])[mat]
    lit = np.array([m['name'].split(' / ')[-1] in ('strip','q37_led','q37_poster_glow','q37_party_glow')
                    for m in materials])[mat]
    brass = np.array([m['name'].split(' / ')[-1] in ('brass','gold','ss','alu','q37_steel') for m in materials])[mat]
    paint = np.array([m['color'] for m in materials])[mat]
    # Eight submissions at the door. Interior detail uses the same lab
    # visibility budget as existing rooms, not a second entity/scene.
    types = np.select([glass, printed & (obj <= 10), printed, lit, obj == 3, (obj <= 10) | np.isin(obj,[11,12,14,17,18,29,48]), brass],
                      ['glass','address','prints','light','letters','facade','hardware'], default='room')
    for key in np.unique(types):
        mask = types == key
        name = 'qilin37.studio.' + key
        zone = 'shell' if key in ('glass', 'facade') else 'sign' if key in ('address','letters') else 'lab'
        pbr = dict(roughnessFactor=.66, metallicFactor=.015)
        material = dict(name=name, doubleSided=True, pbrMetallicRoughness=pbr)
        if key in ('address','prints'):
            texture = dict(index=len(doc['textures'])-1)
            pbr.update(baseColorTexture=texture, baseColorFactor=[.36,.36,.36,1])
            material.update(alphaMode='MASK', alphaCutoff=.38, emissiveTexture=texture,
                            emissiveFactor=[.74,.74,.74])
        elif key == 'glass':
            pbr.update(baseColorFactor=[.36,.68,.86,.135], roughnessFactor=.2)
            material.update(alphaMode='BLEND', doubleSided=False)
        elif key == 'hardware':
            pbr.update(roughnessFactor=.37, metallicFactor=.48)
        elif key == 'light':
            material.update(emissiveFactor=[.32,.40,.43])
        doc['materials'].append(material)
        vertices, normals, paint_rows, ids = p[mask], normal[mask], paint[mask], obj[mask]
        shade = a['ambient'][mask]
        if key == 'facade':
            row, ps, ns, cs = paving(source)
            source['objects'].append(row)
            ids = np.r_[ids, np.full(len(ps),len(objects))]
            objects.append(row)
            vertices, normals = np.vstack((vertices,ps)), np.vstack((normals,ns))
            paint_rows, shade = np.vstack((paint_rows,cs)), np.vstack((shade,np.ones((len(ps),3))))
        xyz = vertices.reshape(-1, 3).astype('<f4')
        norm = np.rint(normals.reshape(-1, 3)*127).astype('i1')
        fields = [('POSITION', xyz, dict(componentType=5126, type='VEC3', min=[], max=[])),
                  ('NORMAL', norm, dict(componentType=5120, type='VEC3', normalized=True))]
        if key in ('address','prints'):
            fields.append(('TEXCOORD_0', a['uv'][mask].reshape(-1, 2), dict(componentType=5126, type='VEC2')))
        elif key != 'glass':
            ao = 1 if key == 'light' else np.rint(shade[:,:,None]*24) / 24
            tint = np.broadcast_to(paint_rows[:,None,:]*ao, (len(ids),3,3))
            colors = np.rint(tint.reshape(-1,3).clip(0,1)*65535).astype('<u2')
            fields.append(('COLOR_0', colors, dict(componentType=5123, type='VEC3', normalized=True)))
        binary = np.column_stack([v.copy().view('u1') for _,v,_ in fields])
        _, keep, inverse = np.unique(binary.view(('V',binary.shape[1])).ravel(), return_index=True, return_inverse=True)
        attributes = {k:append(v[keep], **params) for k,v,params in fields}
        compact_indices = len(keep) <= 65535
        index = append(inverse.ravel().astype('<u2' if compact_indices else '<u4'),
                       componentType=5123 if compact_indices else 5125, type='SCALAR')
        primitive = dict(attributes=attributes, indices=index, material=len(doc['materials'])-1)
        doc['meshes'].append(dict(primitives=[primitive]))
        spans = []
        for i, first, count in zip(*np.unique(ids, return_index=True, return_counts=True)):
            spans.append([int(first), int(count), objects[i]['id']])
            objects[i]['draw'].append(dict(node=name, firstFace=int(first), faces=int(count)))
        doc['scenes'][doc['scene']]['nodes'].append(len(doc['nodes']))
        doc['nodes'].append(dict(name=name, mesh=len(doc['meshes'])-1, translation=(ORIGIN-owner).tolist(),
                                 extras=dict(siteZone=zone, sourceSpans=spans)))
    assert all(sum(d['faces'] for d in o['draw']) == o['triangles'] for o in objects)
    body = bytearray()
    for b, block in zip(views, blocks, strict=True):
        b.update(byteOffset=len(body), byteLength=len(block))
        body.extend(block)
        body.extend(b'\0' * (-len(body)%4))
    doc['buffers'][0]['byteLength'] = len(body)
    head = compact(doc)
    head += b' ' * ((-len(head))%4)
    return (struct.pack('<4sIII4s', b'glTF', 2, 28+len(head)+len(body), len(head), b'JSON') + head +
            struct.pack('<I4s', len(body), b'BIN\0') + body)

# SPDX-License-Identifier: GPL-3.0-only
"""Flat glTF batches. Every draw keeps either source face spans or table IDs."""
import gzip
import hashlib
import json
import struct
from collections import defaultdict

import numpy as np

# Two-dimensional rigid fit of the 15 authored RIM vertices to 205491391.
ANGLE = np.deg2rad(-5.190671486570931)
C, S = np.cos(ANGLE), np.sin(ANGLE)
BASIS = np.array([[C, 0, -S], [-S, 0, -C], [0, 1, 0]])
ORIGIN = np.array([947.91785, -14.84, -325.92423])
FACES = [[0, 2, 1], [0, 3, 2], [4, 5, 6], [4, 6, 7]]
for i in range(4):
    j = (i + 1) % 4
    FACES += [[i, j, j+4], [i, j+4, i+4]]


def box(x0, x1, y0, y1, z0, z1):
    return np.array([[u, v, z] for z in (z0, z1)
                     for u, v in [(x0, y0), (x1, y0), (x1, y1), (x0, y1)]], float)[FACES]


def swatch(hexcolour):
    c = np.array([int(hexcolour[j:j+2], 16) for j in [0, 2, 4]])/255
    return np.rint(((c+.055)/1.055)**2.4 * 255).astype('u1')


def stable(text):
    return hashlib.sha256(text.encode()).hexdigest()[:14]


class Mesh:
    def __init__(self):
        self.draw = defaultdict(lambda: defaultdict(list))
        self.instances = {}
        self.lo = np.full(3, np.inf)
        self.hi = -self.lo

    def add(self, key, label, triangles, rgba, finish='stone'):
        if not len(triangles):
            return
        if isinstance(rgba, str):
            rgba = swatch(rgba)
        colour = np.broadcast_to(np.asarray(rgba)[..., :3], (len(triangles), 3))
        self.draw[finish][key, label].append((triangles, colour))

    def build(self, path):
        data = bytearray()
        doc = dict(asset=dict(version='2.0', generator='QN-006 / heyuan77'),
                   scene=0, scenes=[dict(nodes=[])], nodes=[], meshes=[], materials=[],
                   bufferViews=[], accessors=[], extensionsUsed=['EXT_mesh_gpu_instancing','KHR_mesh_quantization'],
                   extensionsRequired=['EXT_mesh_gpu_instancing','KHR_mesh_quantization'])

        def field(a, tp, kind, **kw):
            idx = len(doc['bufferViews'])
            doc['bufferViews'].append(dict(buffer=0, byteOffset=len(data), byteLength=a.nbytes))
            if tp==5120:
                doc['bufferViews'][-1]['byteStride']=4
            data.extend(a.tobytes())
            data.extend(b'\0' * (-len(data) % 4))
            doc['accessors'].append(dict(bufferView=idx, componentType=tp, count=len(a), type=kind, **kw))
            return idx

        for finish, groups in sorted(self.draw.items()):
            points, colours, spans, names = [], [], [], []
            end = 0
            for (key, label), chunks in groups.items():
                triangles = np.round(np.concatenate([x[0] for x in chunks]) @ BASIS, 4)
                cross = np.cross(triangles[:, 1]-triangles[:, 0], triangles[:, 2]-triangles[:, 0])
                good = np.linalg.norm(cross, axis=1) > 2e-7
                count = int(good.sum())
                if not count:
                    continue
                spans.append([end, count, 'heyuan77.'+finish+'.'+key])
                names.append(label)
                end += count
                points.append(triangles[good])
                colours.append(np.concatenate([x[1] for x in chunks])[good])
            p = np.concatenate(points).astype('<f4')
            cross = np.cross(p[:, 1]-p[:, 0], p[:, 2]-p[:, 0])
            n = np.rint(127*cross/np.linalg.norm(cross, axis=1)[:, None])
            # Preserve hard edges and unlike colours even at shared positions.
            attrs = np.empty((len(p)*3, 7), dtype='<f4')
            attrs[:, :3] = p.reshape(-1, 3)
            attrs[:, 3:6] = np.repeat(n, 3, axis=0)
            colours = np.concatenate(colours)
            attrs[:, 6:].view('u1')[:, :3] = np.repeat(colours, 3, axis=0)
            attrs[:, 6:].view('u1')[:, 3] = 255
            _, ids, inv = np.unique(attrs.view('V28').reshape(-1), return_index=True, return_inverse=True)
            # Keep nearby source triangles contiguous after deduplication.
            order = ids.argsort()
            idx = order.argsort()[inv.reshape(-1)]
            a = attrs[ids[order]]
            pos = a[:, :3]
            normals = np.zeros((len(a),4),'i1')
            normals[:,:3]=a[:,3:6]
            vertex = dict(POSITION=field(pos, 5126, 'VEC3', min=pos.min(0).tolist(), max=pos.max(0).tolist()),
                          NORMAL=field(normals, 5120, 'VEC3', normalized=True),
                          COLOR_0=field(a[:, 6:].view('u1'), 5121, 'VEC4', normalized=True))
            small = len(a) <= 65535
            index = field(idx.astype('<u2' if small else '<u4'), 5123 if small else 5125, 'SCALAR')
            num = len(doc['nodes'])
            doc['scenes'][0]['nodes'].append(num)
            doc['meshes'].append(dict(primitives=[dict(attributes=vertex, material=num, indices=index)]))
            node = dict(name='heyuan77_'+finish, mesh=num)
            if finish in self.instances:
                rows = self.instances[finish]
                t = (np.array([r[0] for r in rows]) @ BASIS).astype('<f4')
                node['extensions'] = dict(EXT_mesh_gpu_instancing=dict(attributes=dict(
                    TRANSLATION=field(t, 5126, 'VEC3'))))
                node['extras'] = dict(sourceIds=[r[1] for r in rows], sourceNames=[r[2] for r in rows])
            else:
                t = np.zeros((1, 3))
                node['extras'] = dict(sourceSpans=spans, sourceNames=names)
            self.lo = np.minimum(self.lo, pos.min(0)+t.min(0)+ORIGIN)
            self.hi = np.maximum(self.hi, pos.max(0)+t.max(0)+ORIGIN)
            doc['nodes'].append(node)
            glass = finish in ('glass', 'vinyl')
            alpha = {'glass': .47, 'vinyl': .21}.get(finish, 1)
            pbr = dict(baseColorFactor=[1, 1, 1, alpha], metallicFactor=.28 if finish=='metal' else .025,
                       roughnessFactor=.31 if glass else (.41 if finish=='metal' else .77))
            doc['materials'].append(dict(name='QN006_'+finish, pbrMetallicRoughness=pbr,
                                         doubleSided=True, alphaMode='BLEND' if glass else 'OPAQUE'))
            print(f'{finish}  {end} tris × {len(t)}  {len(a)} vertices')
        doc['buffers'] = [dict(byteLength=len(data))]
        header = json.dumps(doc, ensure_ascii=False, separators=(',', ':')).encode()
        header += b' ' * (-len(header) % 4)
        glb = struct.pack('<4sIII4s', b'glTF', 2, 28 + len(header) + len(data), len(header), b'JSON')
        glb += header + struct.pack('<I4s', len(data), b'BIN\0') + data
        path.write_bytes(gzip.compress(glb, compresslevel=8, mtime=0))
        print('raw/gzip', len(glb), path.stat().st_size)

# SPDX-License-Identifier: GPL-3.0-only
"""Flat glTF batches with original material colours and per-instance source IDs."""
from collections import defaultdict
from hashlib import sha256
import gzip
import json
import struct

import numpy as np
from mathutils import Matrix

# Convert Blender coordinates to glTF before applying instance TRS.
B = np.array([[1., 0, 0], [0, 0, 1], [0, -1, 0]])
EXT = 'EXT_mesh_gpu_instancing'


def attributes(me):
    """Use linear diffuse paint and the midpoint of a procedural pigment ramp."""
    colours, active = [], []
    for m in me.materials:
        rgb = np.array(m.diffuse_color[:3])
        for node in m.node_tree.nodes:
            if node.type == 'VALTORGB':
                alt = node.color_ramp.elements[-1].color[:3]
                rgb = (rgb + alt) * .44
        colours.append(np.rint(np.r_[rgb, 1] * 255).clip(0, 255))
        active.append(m.name.split('.')[0] != '灰缝')  # 4 mm tile joints
    pos = np.empty((len(me.vertices), 3), 'f4')
    me.vertices.foreach_get('co', pos.ravel())
    faces = np.empty((len(me.loop_triangles), 3), 'i4')
    me.loop_triangles.foreach_get('vertices', faces.ravel())
    ids = np.empty(len(faces), 'i4')
    me.loop_triangles.foreach_get('material_index', ids)
    ok = np.array(active)[ids]
    return pos[faces[ok]], np.array(colours, 'u1')[ids[ok]]


def foliage(tris, colours):
    # Fit an irregular envelope to each author's branch spray rather than
    # streaming millions of individual leaf triangles. Keep the outermost
    # blades on alternating tips for a broken canopy silhouette.
    verts = tris.reshape(-1, 3)
    centre = verts.mean(0)
    directions = np.vstack([np.eye(3), -np.eye(3)])
    tips = (directions @ (verts-centre).T).argmax(1)
    sides = np.array([[a,b,c] for a in [0,3] for b in [1,4] for c in [2,5]])
    skin = verts[tips[sides]]
    n = np.cross(skin[:, 1]-skin[:, 0], skin[:, 2]-skin[:, 0])
    flip = ((skin.mean(1)-centre)*n).sum(1) < 0
    skin[flip] = skin[flip, ::-1]
    colour = colours[(colours[:, 1] > colours[:, 0])]
    if not len(colour):
        colour = colours
    paint = np.tile(colour.mean(0), (len(sides),1))
    paint[:, :3] *= np.where(sides[:, 2:3]==2, 1.22, .72)
    # Pick a few broad leaves, keeping their original winding and colour.
    ix = np.unique(tips//3)
    blades = centre + (tris[ix]-centre)*1.08
    return np.concatenate([skin, blades]), np.concatenate([paint.clip(0,255).astype('u1'), colours[ix]])


class Packet:
    def __init__(self, origin):
        self.origin = np.array(origin)
        self.batches = defaultdict(list)
        self.payload = bytearray()
        self.bounds = []
        self.stored = self.drawn = 0
        self.doc = dict(asset=dict(version='2.0', generator='Wushan | Heishan lane',
            copyright='FeiYi-od / PR 90 / GPL-3.0-only | Map © OpenStreetMap contributors'),
            extensionsUsed=[EXT], extensionsRequired=[EXT],
            scenes=[dict(nodes=[])], scene=0, nodes=[], meshes=[], bufferViews=[], accessors=[],
            materials=[dict(name='NQ-007', doubleSided=True,
                pbrMetallicRoughness=dict(metallicFactor=0, roughnessFactor=.81))])

    def field(self, a, label, **meta):
        types = {'uint8':5121,'uint16':5123,'uint32':5125,'float32':5126}
        views, rows = self.doc['bufferViews'], self.doc['accessors']
        rows.append(dict(bufferView=len(views), componentType=types[str(a.dtype)],
                         type=label, count=len(a), **meta))
        views.append(dict(buffer=0, byteOffset=len(self.payload), byteLength=a.nbytes))
        self.payload.extend(a.tobytes())
        self.payload.extend(bytes(-len(self.payload)%4))
        return len(rows)-1

    def add(self, key, ob, dz=0):
        a = np.array(ob.matrix_world)
        m = np.eye(4)
        m[:3, :3] = B @ a[:3,:3] @ B.T
        m[:3, 3] = B @ a[:3,3] - self.origin + [0, dz-6.13, 0]
        self.batches[key].append((ob.data, m))

    def emit(self, key, batch):
        # A node represents either a merged draw or a single repeated mesh.
        name = 'heishan90.'+key
        instances = len(batch)>1 and all(o==batch[0][0] for o,_ in batch)
        ids = [name+'.'+str(i+1) for i in range(len(batch))]
        spans, xyz, ink = [], [], []
        start = 0
        for i,(mesh,m) in enumerate(batch[:1] if instances else batch):
            tri, col = attributes(mesh)
            if key.startswith(('leaf','hedge','shrub')):
                tri, col = foliage(tri, col)
            tri = tri @ B.T
            if not instances:
                tri = tri @ m[:3,:3].T + m[:3,3]
            tri = np.round(tri, 4 if key=='paving' else 3).astype('<f4')
            area = np.cross(tri[:,1]-tri[:,0], tri[:,2]-tri[:,0])
            ok = np.linalg.norm(area, axis=1)>1.e-9
            xyz.append(tri[ok])
            ink.append(col[ok])
            spans.append([start,len(xyz[-1]),ids[i]])
            start += len(xyz[-1])
        tri = np.concatenate(xyz)
        n = np.cross(tri[:,1]-tri[:,0], tri[:,2]-tri[:,0])
        # Preserve hard edges while sharing identical position/normal/paint.
        n = np.rint(n/np.linalg.norm(n,axis=1)[:,None]*127)
        n = (n/np.linalg.norm(n,axis=1)[:,None]).astype('<f4').repeat(3,0)
        pos = tri.reshape(-1,3)
        col = np.concatenate(ink).repeat(3,0)
        tuples = np.column_stack([pos.view('u1'),n.view('u1'),col])
        _, first, ix = np.unique(tuples.view('V28').ravel(),return_index=True,return_inverse=True)
        # First-use order also keeps sequential draws close together.
        order = np.argsort(first)
        idx = np.argsort(order)[ix.ravel()].astype('<u2' if len(first)<65535 else '<u4')
        take = first[order]
        lo, hi = pos.min(0), pos.max(0)
        attrs = dict(POSITION=self.field(pos[take],'VEC3',min=lo.tolist(),max=hi.tolist()),
                     NORMAL=self.field(n[take],'VEC3'), COLOR_0=self.field(col[take],'VEC4',normalized=True))
        node = dict(name=name,mesh=len(self.doc['meshes']))
        if instances:
            ts, qs, ss = [], [], []
            for _, m in batch:
                t,q,s = Matrix(m).decompose()
                ts.append(t[:])
                qs.append([q.x,q.y,q.z,q.w])
                ss.append(s[:])
                pts = np.array([[x,y,z] for x in (lo[0],hi[0]) for y in (lo[1],hi[1]) for z in (lo[2],hi[2])])
                self.bounds.append(pts @ (np.array(q.to_matrix())*s[:]).T + t[:])
            node['extensions']={EXT:dict(attributes=dict(
                TRANSLATION=self.field(np.array(ts,'<f4'),'VEC3'),
                ROTATION=self.field(np.array(qs,'<f4'),'VEC4'),
                SCALE=self.field(np.array(ss,'<f4'),'VEC3')))}
            node['extras']=dict(sourceIds=ids)
        else:
            self.bounds.append(np.stack([lo,hi]))
            node['extras']=dict(sourceSpans=spans)
        node['extras']['sourceNames']=[ob.name.split('.')[0] for ob,_ in batch]
        if key=='paving':
            node['extras']['keepSurface']=True
        self.doc['scenes'][0]['nodes'].append(len(self.doc['nodes']))
        self.doc['nodes'].append(node)
        self.doc['meshes'].append(dict(primitives=[dict(attributes=attrs,
            indices=self.field(idx,'SCALAR'), material=0)]))
        self.stored += len(tri)
        self.drawn += len(tri)*(len(batch) if instances else 1)

    def save(self, path):
        for key, batch in self.batches.items():
            self.emit(key,batch)
        self.doc['buffers']=[dict(byteLength=len(self.payload))]
        txt=json.dumps(self.doc, ensure_ascii=False, allow_nan=False, separators=(',',':')).encode()
        txt+=b' '*(-len(txt)%4)
        raw=struct.pack('<4s4I',b'glTF',2,28+len(txt)+len(self.payload),len(txt),0x4e4f534a)
        raw+=txt+struct.pack('<I4s',len(self.payload),b'BIN\0')+self.payload
        zipped=gzip.compress(raw,compresslevel=9,mtime=0)
        path.parent.mkdir(parents=True,exist_ok=True)
        path.write_bytes(zipped)
        print('GLB',self.stored,'triangles,',self.drawn,'instanced,',len(self.batches),
              'draws,',len(zipped),'bytes',sha256(zipped).hexdigest())
        pts=np.vstack(self.bounds)+self.origin
        return np.concatenate([np.floor(pts.min(0)[[0,2]]),np.ceil(pts.max(0)[[0,2]])]).tolist()

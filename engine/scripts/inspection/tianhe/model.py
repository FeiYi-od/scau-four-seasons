# SPDX-License-Identifier: MIT
"""Material batches of the reviewed, self-contained PR 38 glTF, in source order."""
from collections import defaultdict
from hashlib import sha256
import struct

import numpy as np

from common import compact, zipped
from inspection.gates.geometry import Archive, GLB
from lot import ASSET, BASE, GATE, SITE
from tilework import PANELS, coordinates, dressed, texture

SOURCE = 'src/districts/yanshan/tianhe_archives'
GLB_SHA = '8522035396f3a5c434c82ffdb0b94df1dd1fff1224aa96075ef5ce5a17f9cae2'
# Keep shared architecture once. The gallery's three alternative sets occupy
# the same volume and must never share a draw batch or collide simultaneously.
# Leave the unconnected hall and its stage lettering in the original GLB.
RETAIN = {*range(25), 26, 30, 31, 218, 219, *range(221,225), 226,
          *range(228,234), *range(235,239), *range(241,245)}
STYLE = {
    'brick': (.67,0), 'grain': (.62,0), 'steel': (.29,.51), 'window': (.21,.32),
    'slab': (.30,0), 'flags': (.68,0), 'step': (.57,0),
    'stone': (.45,0), 'timber': (.65,0), 'leaves': (.73,0), 'roof': (.48,.01)
}


def ramp(v):
    return np.clip((-32.10 - v) / 9.72, 0, 1) * (GATE - BASE)


def adapt(index, mat, xyz, normals, faces):
    if index==31 and mat in (22,73):
        # In the original tight waiting rows only the first chair has
        # foot room. Turn the two rows in place to face the shared aisle.
        for x,turn in ((-10,1),(-12,-1)):
            for j in range(4):
                center = np.array([x,-14+j*.68])
                rel = xyz[:,:2]-center
                take = (abs(rel)<.26).all(1)
                if (take[faces].any(1)!=take[faces].all(1)).any():
                    raise ValueError('Inexact chair legs')
                xyz[take,:2] = center+rel[take,::-1]*[-turn,turn]
                normals[take,:2] = normals[take,1::-1]*[-turn,turn]
    if index == 30:
        # Slide the dark inner pair open. Keep the outer two glass leaves
        # and the metal door frame at their authored opening.
        x,y,_ = xyz.T
        if mat == 72:
            # Both inner edges start at x=0. Preserve which leaf owns
            # them, including the two end faces on the symmetry plane.
            side = np.sign(xyz[faces,0].mean(1))
            direction = np.sign(x)
            direction[x==0] = -np.sign(normals[x==0,0])
            for sign in (-1,1):
                direction[faces[side==sign]] = sign
            xyz[:,0] = direction*(.96+abs(x)*1.065/2.025)
            if np.any(np.abs(xyz[faces,0]).min(1)<.959) or np.any(np.ptp(direction[faces],axis=1)>0):
                raise ValueError('Glass still crosses the vestibule')
        if mat == 20:
            edge = y > -20.9
            xyz[edge,0] = np.where(x[edge]<0,-1,1) * (.96+abs(x[edge])*.93)
    if index == 21:
        xyz[:,2] += ramp(xyz[:,1])
    if index == 23:
        # Keep the hedge on the original south plinth, not the second
        # row growing through the approach on the old standalone plane.
        faces = faces[xyz[faces,1].min(1)>-27]
    if index == 19:
        # The detached temporary bollard is outside the installed gate.
        faces = faces[xyz[faces,0].max(1)<9]
        xyz[:,2] += GATE-BASE
    if index == 243:
        # The original fence winds around the independent landscape. Retain
        # the west return, motor, wicket and both gateposts. Fold the sliding
        # section towards its left stop, with >5 m clear for the main path.
        p = xyz[faces]
        take = ((p[:,:,0].min(1)>-10.02)&(p[:,:,0].max(1)<8.47)&
                (p[:,:,1].min(1)>-45.35)&(p[:,:,1].max(1)<-44.48))
        faces = faces[take]
        x = xyz[:,0]
        moving = (x>-4.59)&(x<3.50)
        x[moving] = -4.59+(x[moving]+4.59)*.274
        xyz[:,2] += GATE-BASE
    return faces


def finish(index, mid, material):
    if material.get('alphaMode') == 'BLEND' or 'emissiveFactor' in material:
        return 'original'+str(mid)
    if mid in (39,41):
        return 'brick'
    if mid in (42,43,54):
        return 'grain'
    if mid in (47,48):
        return 'roof'
    if 35<=mid<=38 or 65<=mid<=71 or mid==49:
        return 'window'
    if material['pbrMetallicRoughness'].get('metallicFactor',1) > .25:
        return 'steel'
    if index == 23:
        return 'leaves'
    if material['pbrMetallicRoughness'].get('roughnessFactor',1) > .55:
        return 'timber'
    return 'stone'


class Building(Archive):
    def __init__(self, lot, path):
        data = path.read_bytes()
        if sha256(data).hexdigest() != GLB_SHA:
            raise ValueError('Use the verified Tianhe.glb or review the rebuilt GLB before updating GLB_SHA')
        source = self.source = GLB(data)
        # The contributor exported the alternate groups at scale zero.
        # Work only in memory, after verification, without changing the source.
        for node in source.gl['nodes']:
            if node.get('name') in ('EX26','EXF'):
                node['scale'] = [1,1,1]
        self.lot = lot
        self.buf = bytearray()
        self.parts, self.parents, self.roles = [], {}, {}
        self.batches = defaultdict(list)
        self.chairs = []
        self.gl = dict(asset=dict(version='2.0', generator='Wushan | Tianhe',
                    copyright='Qiongkura / PR 38 / GPL-3.0-only; map data © OpenStreetMap contributors'),
            extensionsUsed=['KHR_mesh_quantization',*source.gl.get('extensionsUsed',[])],
            extensionsRequired=['KHR_mesh_quantization'],
            scene=0, scenes=[dict(nodes=[])], nodes=[], meshes=[], materials=[], accessors=[], bufferViews=[],
            images=[], textures=list(source.gl['textures']))
        for image in source.gl['images']:
            view = source.gl['bufferViews'][image['bufferView']]
            pos = view['byteOffset']
            blob = source.buf[pos:pos+view['byteLength']]
            self.gl['images'].append(dict(image, bufferView=self.view(blob)))
        self.maps = {'brick':0, 'grain':1}
        for key in PANELS:
            self.maps[key] = len(self.gl['textures'])
            self.gl['textures'].append(dict(source=len(self.gl['images'])))
            self.gl['images'].append(dict(name=key,mimeType='image/jpeg',bufferView=self.view(texture(key))))
        self.palette = [m['name'] for m in source.gl['materials']]
        nodes = {node['name']:i for i,node in enumerate(source.gl['nodes'])}
        selected = set()
        for name,m,group in source.nodes():
            index = nodes[name]
            if index not in RETAIN:
                continue
            selected.add(index)
            for j, prim in enumerate(group):
                xyz, normals, faces, material = source.mesh(m, prim)
                mid = prim['material']
                faces = adapt(index, mid, xyz, normals, faces)
                if not len(faces):
                    continue
                # Do not keep the rest of a clipped fence's vertices in the
                # draw bounds. Preserve original triangle order and source ranges.
                used, indices = np.unique(faces, return_inverse=True)
                style = 'plaque' if index==231 else finish(index,mid,material)
                attr = prim['attributes']
                uv = source.array(attr['TEXCOORD_0'])[used] if style in ('grain','brick') else None
                color = material['pbrMetallicRoughness'].get('baseColorFactor', [1,1,1,1])[:3]
                surface = dressed(index,mid,xyz,normals,ramp)
                if surface:
                    style,uv = surface
                    uv = uv[used]
                    if style=='slab':
                        color = np.asarray(color)*1.12
                key = f'{SITE}.n{index}.p{j}'
                if index==31 and mid==73:
                    faces = self.chair_pads(xyz,normals,faces,name,key,style,color)
                    used, indices = np.unique(faces, return_inverse=True)
                self.add(key, name, xyz[used], normals[used], indices.reshape(-1,3), style, color, uv)
                self.parents[key] = dict(mesh=name, materials=[mid], source=SOURCE+'/Tianhe.glb#node='+str(index))
                role = {23:'plant',24:'stair',22:'stair',26:'roof',243:'rail',244:'roof',
                        31:'furniture',0:'furniture',1:'sign',21:'floor',13:'floor',16:'floor'}.get(index)
                if name.startswith('铭字') or '_铭字' in name:
                    role = 'sign'
                if role:
                    self.roles[key] = role
        if selected != RETAIN:
            raise ValueError('Missing contributor nodes')

    def chair_pads(self, xyz, normals, faces, name, key, style, color):
        # Isolate only the chair mesh, not the 26 sets of keyboard keys
        # sharing this material. Each picked cushion resolves to one slot.
        rows = [(u+d,v-.934,1.1295) for v in (-.1,4.68) for u in (-9.5,-3.3,3.3,9.5) for d in (-1.47,0,1.47)]
        rows.extend((u,-14+.68*i,1.1275) for u in (-10,-12) for i in range(4))
        for number,(u,v,h) in enumerate(rows,1):
            inside = (abs(xyz[:,0]-u)<.26)&(abs(xyz[:,1]-v)<.26)
            take = inside[faces]
            if np.any(take.any(1)!=take.all(1)):
                raise ValueError('Chair crosses another assembly')
            used, indices = np.unique(faces[take.all(1)],return_inverse=True)
            p = xyz[used]
            pad = p[abs(p[:,2]-h)<.00001]
            turn = 0 if number<=24 else (1 if u==-10 else -1)
            size = [.49,.5,0] if turn else [.5,.49,0]
            if len(pad)!=60 or not np.allclose(np.ptp(pad,axis=0),size,atol=1e-5):
                raise ValueError('Changed seat '+str(number))
            source = key+'.chair'+str(number)
            label = ('查阅椅 ' if number<=24 else '等候椅 ')+str(number if number<=24 else number-24)
            self.add(source,label,p,normals[used],indices.reshape(-1,3),style,color)
            self.parents[source] = dict(mesh=name,materials=[73],source=SOURCE+'/Tianhe.glb#node=31')
            self.roles[source] = 'seat'
            self.chairs.append((source,label,u,v,h,turn))
            faces = faces[~take.any(1)]
        return faces

    def add(self,key,name,xyz,normals,indices,style,color,uv=None):
        position = xyz @ self.lot.axes
        normal = normals @ self.lot.axes
        layout = next((i for i,k in enumerate(('EX25_','EX26_','EXF_')) if name.startswith(k)),None)
        self.batches[style,layout].append((key,name,position,normal,indices,color,uv))

    def paving(self,key,name,t,color):
        t = np.asarray(t, dtype=float)
        n = np.cross(t[:,1]-t[:,0], t[:,2]-t[:,0])
        n /= np.maximum(1e-10,np.linalg.norm(n,axis=1)[:,None])
        key = SITE+'.'+key
        p = t.reshape(-1,3)
        n = np.repeat(n,3,axis=0)
        surface = 'flags' if key.split('.')[-1] in ('fan','drive','gate','underlay') else 'step'
        uv = coordinates(surface,p,n)
        rgb = (np.array(list(bytes.fromhex(color)),float)/255)**2.2
        self.add(key,name,p,n,np.arange(len(p)).reshape(-1,3),surface,rgb,uv)
        self.parents[key] = dict(source='engine/scripts/inspection/tianhe/court.py')

    def flush(self,group,items):
        style,layout = group
        spans, vertices, normals, colors, indices, uvs = [], [], [], [], [], []
        nf, nv = 0,0
        node = 'tianhe.'+style+('' if layout is None else '.show'+str(layout))
        plaque = style=='plaque'
        if plaque:
            style = 'original23'
        for key,name,pos,n,ix,rgb,uv in items:
            spans.append([nf,len(ix),key])
            self.parts.append(dict(id=key,name=name,asset=ASSET,node=node,firstFace=nf,faces=len(ix),
                                 min=(pos.min(0)+self.lot.origin).round(5).tolist(),
                                 max=(pos.max(0)+self.lot.origin).round(5).tolist()))
            vertices.append(pos.astype('<f4'))
            normals.append(np.rint(np.clip(n,-1,1)*127).astype('i1'))
            if not style.startswith('original'):
                colors.append(np.broadcast_to(np.rint(np.clip(rgb,0,1)*65535).astype('<u2'),(len(n),3)))
            if uv is not None:
                uvs.append(uv.astype('<f4'))
            indices.append(ix+nv)
            nf += len(ix)
            nv += len(pos)
        xyz = np.concatenate(vertices)
        attrs = dict(POSITION=self.field(xyz,'VEC3',min=xyz.min(0).tolist(),max=xyz.max(0).tolist()),
                     NORMAL=self.field(np.concatenate(normals),'VEC3',normalized=True))
        if colors:
            attrs['COLOR_0'] = self.field(np.concatenate(colors),'VEC3',normalized=True)
        if uvs:
            uv = np.concatenate(uvs)
            if len(uv)!=len(xyz):
                raise ValueError('Incomplete UV batch '+style)
            attrs['TEXCOORD_0'] = self.field(uv,'VEC2')
        if style.startswith('original'):
            mat = self.source.gl['materials'][int(style[8:])]
        else:
            rough, metal = STYLE[style]
            props = dict(metallicFactor=metal,roughnessFactor=rough)
            if uvs:
                props['baseColorTexture'] = dict(index=self.maps[style])
            mat = dict(name='天河档案 · '+style,doubleSided=True,pbrMetallicRoughness=props)
        extras = dict(sourceSpans=spans,siteZone='plant' if style=='leaves' else 'shell')
        if layout is not None:
            extras.update(layout='layout.tianhe.'+str(layout),siteZone='exhibit')
        if plaque:
            extras.update(siteZone='sign',keepGlyphs=True)
        self.batch(node,attrs,np.concatenate(indices),len(self.gl['materials']),[0,0,0],extras)
        self.gl['materials'].append(mat)

    def save_model(self, folder):
        for style,items in self.batches.items():
            self.flush(style,items)
        self.gl['buffers'] = [dict(byteLength=len(self.buf))]
        header = compact(self.gl)
        header += b' '*(-len(header)%4)
        raw = struct.pack('<4sIII4s',b'glTF',2,28+len(header)+len(self.buf),len(header),b'JSON')
        raw += header + struct.pack('<I4s',len(self.buf),b'BIN\0') + self.buf
        path = 'models/'+ASSET+'.glb.gz'
        output = folder/'public'/path
        output.parent.mkdir(parents=True,exist_ok=True)
        blob = zipped(raw,7)
        output.write_bytes(blob)
        return dict(asset=ASSET, path=path, sha256=sha256(blob).hexdigest(), bytes=len(blob),
                    faces=sum(p['faces'] for p in self.parts), nodes=len(self.gl['nodes']))

# SPDX-License-Identifier: MIT
"""Convert R79 object spans to an indexed, self-contained glTF with per-source picking.
No reskinning against terrain. Equivalent meshes share one buffer only after fitting
a rigid pose and checking every corner and material. Object IDs survive batching.
"""
import argparse
from collections import defaultdict
import gzip
import hashlib
import json
import math
from pathlib import Path
import struct

import numpy as np


def raw(path):
    data = json.loads(path.with_suffix('.json').read_bytes())
    n = data['counts']['triangles']
    f = path.with_suffix('.bin')
    with f.open('rb') as stream:
        signature = hashlib.file_digest(stream, 'sha256').hexdigest()
    if f.stat().st_size != 80*n or signature != data['binarySha256']:
        raise ValueError('bad triangle export')
    layers = np.memmap(f,dtype='<f4',mode='r',shape=(2,n,3,3))
    indices = np.memmap(f,dtype='<u4',mode='r',offset=72*n,shape=(2,n))
    for i,o in enumerate(data['objects']):
        if not o['triangles']:
            continue
        if 'instanceOf' in o:
            raise ValueError('export full lab spans first')
        r = slice(o['start'],o['start']+o['triangles'])
        if not np.all(indices[0,r] == i):
            raise ValueError(o['id'])
        yield o,layers[0,r],layers[1,r],indices[1,r],data['materials']


def pose(source, other):
    # The repeated furniture in this source is upright with a variable yaw.
    a,b = source.reshape(-1,3).astype('d'),other.reshape(-1,3).astype('d')
    c,d = a.mean(0),b.mean(0)
    a -= c
    b -= d
    yaw = math.atan2((a[:,2]*b[:,0]-a[:,0]*b[:,2]).sum(),
                     (a[:,0]*b[:,0]+a[:,2]*b[:,2]).sum())
    co,si = math.cos(yaw),math.sin(yaw)
    if np.abs(a @ np.array([[co,0,-si],[0,1,0],[si,0,co]])-b).max() > .00025:
        return None
    return d.tolist(),[0,math.sin(yaw/2),0,math.cos(yaw/2)]


def material(m):
    key=(m['name'] or '').split('/')[-1].strip().split('.')[0]
    if key in ('glass','eastglass'):
        return 1
    if key in ('daylight','altlight','greenled','cyan'):
        return 2
    return 3 if m['metallic']>.44 else 0


PACKETS=('taishan-eastlab','taishan-eastlab-lift','taishan-eastlab-signs')


def zone(tag,o):
    if tag.endswith('signs'):
        return 'sign'
    if o.get('collection','').startswith('423') and '墙体' not in o['collection']:
        return 'lab'
    if '室外机' in o.get('collection','') or '冷却' in o.get('collection',''):
        return 'plant'
    return 'structure'


def eastlab_filter(tag,o):
    # Local-space screen alternative, equipment inside the closed lift,
    # extreme macro-only stitching and the duplicate animation state.
    return not (o['bounds'][0][0]<600 or '屏幕 A' in o.get('collection','') or (
        '书包和随行杯' in o.get('collection','') and o['triangles']>40000) or (
        tag.endswith('lift') and not any(k in o.get('collection','') for k in ['层门','候梯厅','厅口导向'])))


def encode(args, *, source=raw, packets=PACKETS, asset='eastlab', generator='Wushan • East Lab',
           include=eastlab_filter, classify=material, section_for=zone):
    if not asset.isascii() or not asset.isalnum() or not packets:
        raise ValueError('Use a nonempty asset id and at least one packet')
    mats=[dict(name='paint',roughnessFactor=.78,metallicFactor=.015),
          dict(name='glass',roughnessFactor=.21,metallicFactor=.19,baseColorFactor=[1,1,1,.26]),
          dict(name='light',roughnessFactor=.5,metallicFactor=0),
          dict(name='metal',roughnessFactor=.38,metallicFactor=.58)]
    materials=[dict(name=m.pop('name'),pbrMetallicRoughness=m,doubleSided=True) for m in mats]
    materials[1]['alphaMode']='BLEND'
    materials[2]['emissiveFactor']=[.57,.68,.74]
    accessors,views,meshes,nodes=[],[],[],[]
    binary=bytearray()
    def add(a,kind,norm=False):
        info=dict(bufferView=len(views),count=len(a),componentType={'f':5126,'B':5121,'H':5123,'I':5125}[a.dtype.char],
                  type=kind)
        if kind=='VEC3' and not norm:
            info.update(min=a.min(0).tolist(),max=a.max(0).tolist())
        if norm:
            info['normalized']=True
        views.append(dict(buffer=0,byteOffset=len(binary),byteLength=a.nbytes))
        binary.extend(a.tobytes())
        binary.extend(bytes(-len(binary)%4))
        accessors.append(info)
        return len(accessors)-1

    groups=defaultdict(list)
    skip=[]
    objects=stored=visible=zero=0
    for tag in packets:
        for o,p,n,m,table in source(args.folder/tag):
            if not include(tag,o):
                skip.append(o['name'])
                continue
            groups[(section_for(tag,o),o['mesh'],tuple(o['materials']),len(p))].append((o,p,n,m,table))
    for (section,*_),batch in groups.items():
        while batch:
            obj,pos,normal,indices,table=batch.pop(0)
            anchor=pos.reshape(-1,3).mean(0,dtype='d')
            placements=[(anchor.tolist(),[0,0,0,1])]
            ids=[obj['id']]
            separate=[]
            for o,p,n,m,_ in batch:
                t=pose(pos,p) if np.array_equal(m,indices) else None
                if t:
                    placements.append(t)
                    ids.append(o['id'])
                else:
                    separate.append((o,p,n,m,table))
            batch=separate
            unit_scale=1000000 if section=='sign' else 10000
            rgb=np.array([t['base'][:3] for t in table])
            colors=np.clip(np.rint(rgb*255),0,255).astype('u1')
            classes=np.array([classify(m) for m in table])[indices]
            areas=np.cross(pos[:,1]-pos[:,0],pos[:,2]-pos[:,0])
            good=(np.abs(areas).max(1)>1e-10)
            zero+=int((~good).sum())*len(ids)
            primitives=[]
            for c in np.unique(classes[good]):
                mask=(classes==c)&good
                # Quantize within a source object. Preserve split normals and material boundaries.
                p=np.rint((pos[mask].reshape(-1,3).astype('d')-anchor)*unit_scale).astype('<i4')
                unit=normal[mask].copy()
                missing=np.linalg.norm(unit,axis=2)<1e-5
                if missing.any():
                    face=areas[mask]
                    face/=np.linalg.norm(face,axis=1)[:,None]
                    unit[missing]=face[np.where(missing)[0]]
                n=np.rint(np.clip(unit.reshape(-1,3),-1,1)*127).astype('i1')
                color=np.repeat(colors[indices[mask]],3,axis=0)
                row=np.column_stack([p.view('u1'),n.view('u1'),color])
                _,ix,inv=np.unique(row.view('V18').reshape(-1),return_index=True,return_inverse=True)
                tri=inv.reshape(-1,3)
                pts=p.reshape(-1,3,3).astype('i8')
                keep=np.any(np.cross(pts[:,1]-pts[:,0],pts[:,2]-pts[:,0]),axis=1)
                stored+=int(keep.sum())
                visible+=int(keep.sum())*len(ids)
                zero+=int((~keep).sum())*len(ids)
                if not keep.any():
                    continue
                attr={'POSITION':add((p[ix]/unit_scale).astype('<f4'),'VEC3'),
                      'NORMAL':add((n[ix]/127).astype('<f4'),'VEC3'),
                      'COLOR_0':add(np.column_stack([color[ix],np.full(len(ix),255,'u1')]),'VEC4',True)}
                prim=add(tri[keep].reshape(-1).astype('<u2' if len(ix)<=65535 else '<u4'),'SCALAR')
                primitives.append(dict(attributes=attr,indices=prim,material=int(c)))
            if not primitives:
                continue
            objects+=len(ids)
            node=dict(name=ids[0],mesh=len(meshes),extras=dict(sourceIds=ids,siteZone=section))
            if len(ids)>1:
                offsets,rotations=zip(*placements)
                node['extensions']={'EXT_mesh_gpu_instancing':dict(attributes={
                    'TRANSLATION':add(np.array(offsets,'<f4'),'VEC3'),
                    'ROTATION':add(np.array(rotations,'<f4'),'VEC4')})}
            else:
                node['translation']=placements[0][0]
            nodes.append(node)
            meshes.append(dict(primitives=primitives))
    doc=dict(asset=dict(version='2.0',generator=generator),scene=0,
             scenes=[dict(nodes=list(range(len(nodes))))],nodes=nodes,meshes=meshes,
             accessors=accessors,bufferViews=views,materials=materials,buffers=[dict(byteLength=len(binary))],
             extensionsUsed=['EXT_mesh_gpu_instancing'],extensionsRequired=['EXT_mesh_gpu_instancing'])
    head=json.dumps(doc,separators=(',',':'),allow_nan=False).encode()
    head+=b' '*(-len(head)%4)
    glb=struct.pack('<4sIII4s',b'glTF',2,28+len(head)+len(binary),len(head),b'JSON')+head+struct.pack('<I4s',len(binary),b'BIN\0')+binary
    output=gzip.compress(glb,compresslevel=5,mtime=0)
    target=args.out/'public/models'/(asset+'.glb.gz')
    target.parent.mkdir(parents=True,exist_ok=True)
    target.write_bytes(output)
    info=dict(sources={tag:json.loads((args.folder/(tag+'.json')).read_bytes())['binarySha256']
              for tag in packets},instances=objects,meshes=len(nodes),stored=stored,visible=visible,zero=zero,
              raw=len(glb),bytes=len(output),sha256=hashlib.sha256(output).hexdigest(),excluded=skip,
              batches={n['name']:n['extras']['sourceIds'] for n in nodes})
    (args.out/'projection.json').write_text(json.dumps(info,ensure_ascii=False,indent=2))
    print({k:v for k,v in info.items() if not isinstance(v,(list,dict))})


if __name__=='__main__':
    cli=argparse.ArgumentParser()
    cli.add_argument('folder',type=Path)
    cli.add_argument('out',type=Path)
    encode(cli.parse_args())

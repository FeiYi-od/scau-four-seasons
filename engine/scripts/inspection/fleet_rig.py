# SPDX-License-Identifier: MIT
"""Rig the two reviewed Blender meshes without decimation or texture dependencies.
The exporter does not redistribute its input. Retain the source licence on assets.
"""
from pathlib import Path
import argparse
import gzip
import hashlib
import json
import struct
import numpy as np
from scipy.sparse import csr_matrix
from scipy.sparse.csgraph import connected_components

# This is an exact source-bound decomposition of the disconnected construction
# parts in src/seasons/street.py. Reject unrelated layouts before using any
# part numbers. Each number here is a connected solid, never a triangle span.
REVISIONS = {
    'cycle':'c3c00d574c1370926f95dab0b4fe133c52d489ade321f8d8b6cd3282953295e6',
    'moped':'bb4df2cc9d68993d1be9c601808abba431fa080d420cf30ae8320ab78009b2d5',
}

# The legacy basket and the moped headlight were modelled independently.
# The three lamp solids occupy the cargo opening. Mount them together at
# the underside of the existing central basket stay, on the same fork.
LAMP_SHIFT = np.array([0., -.292, -.134])


def pose(points):
    # Original Blender +X forward, +Y left and +Z up => engine -Z, -X, +Y.
    return np.asarray(points)[...,[1,2,0]]*[-1,1,-1]


def rounded(row):
    return [round(float(x),7) for x in row]


def box(v):
    a,b = v.min(0),v.max(0)
    return dict(min=rounded(a),max=rounded(b),size=rounded(b-a))


def split(key,p,q,i):
    digest = hashlib.sha256(p.tobytes()+q.tobytes()+i.tobytes()).hexdigest()
    if digest != REVISIONS[key]:
        raise ValueError('Mesh topology or paint changed. Review components for '+key)
    edges = (q.ravel(),np.roll(q,-1,axis=1).ravel())
    graph = csr_matrix((np.ones(q.size),edges),shape=(len(p),len(p)))
    n,labels = connected_components(graph,directed=False)
    if n != (185 if key=='cycle' else 149):
        raise ValueError('Unexpected mesh components')
    groups = np.asarray(['Frame']*n,dtype='U20')
    def put(part,*indices):
        if not np.all(groups[list(indices)]=='Frame'):
            raise ValueError('Duplicate part binding '+part)
        groups[list(indices)] = part
    if key=='cycle':
        put('RearWheel',*range(35),86)
        put('FrontWheel',*range(38,73))
        put('Steering',*range(73,76),78,81,*range(111,175))
        put('Crank',84,85,*range(88,93),*range(94,100),102)
        put('PedalRight',100,101)
        put('PedalLeft',103,104)
        put('SideStand',109,110)
        put('VehicleStop',184)
    else:
        put('RearWheel',*range(19))
        put('FrontWheel',*range(22,41))
        put('Steering',*range(41,44),46,49,70,71,*range(85,149))
        put('SideStand',83,84)
        put('VehicleHeadlamp',72)
        put('VehicleStop',74)
    # A primitive cannot straddle a hinge. Preserve every original corner.
    assert (labels[q]==labels[q[:,0,None]]).all()
    return groups[labels[q[:,0]]],labels


def metadata(key,p,labels):
    electric = key=='moped'
    r,cx = (.211,.55) if electric else (.322,.502)
    seat = rounded([0,p[labels==(81 if electric else 107),2].max(),.233])
    grip = [.248,1.0405,-.275]
    foot = [.079,.309,-.055]
    steering = [0,.633,-.427]
    axis = np.array([0,.361,.080])
    axis /= np.linalg.norm(axis)
    pivots = dict(Frame=[0,0,0],Steering=steering,RearWheel=[0,r,cx],FrontWheel=[0,r,-cx],
                  SideStand=[.019,.29,.233],VehicleStop=([0,.633,.575] if electric else [0,.698,.611]))
    details = {}
    if electric:
        # The projection starts at the outside of the domed glass.
        pivots['VehicleHeadlamp'] = rounded(np.array([0,.938,-.556])+LAMP_SHIFT)
    else:
        pivots['Crank'] = [0,.283,.052]
        for label,component in [('PedalRight',100),('PedalLeft',103)]:
            pivots[label] = rounded(pose(p[labels==component].mean(0)))
        foot = rounded(np.array(pivots['PedalRight'])+[0,.011,0])
        details = dict(crank=pivots['Crank'],crankLength=.153,pedals={
            'left':pivots['PedalLeft'],'right':pivots['PedalRight']})
    pivots.update(VehicleSeat=seat,VehicleGrip=grip,VehicleFoot=foot)
    return dict(modelId=key,name='电动自行车' if electric else '通勤单车',
                units='metres',up='+Y',forward='-Z',axleLength=2*cx,wheelRadius=r,
                frontHub=pivots['FrontWheel'],rearHub=pivots['RearWheel'],steeringPivot=steering,
                steeringAxis=rounded(axis),seat=seat,grip=grip,foot=foot,**details),pivots


def pack(model,source,key,source_sha):
    p,q,n,i = (model[x] for x in ['p','q','n','i'])
    names,labels = split(key,p,q,i)
    meta,pivots = metadata(key,p,labels)
    v = pose(p)
    if key=='moped':
        optical = (labels>=70)&(labels<=72)
        v[optical] += LAMP_SHIFT
        case = v[labels==70]
        stay = v[labels==97]
        sole = v[labels==98]
        fender = v[labels==41]
        assert case[:,1].max() > stay[:,1].min()
        assert abs(case[:,1].max()-sole[:,1].min()) < .002
        assert case[:,1].min()-fender[:,1].max() > .10
        meta['lampMount'] = dict(translation=rounded(LAMP_SHIFT),components=[70,71,72])
    lib = source['models'][key]
    palette = lib['palette']
    color = np.array([a['albedo'] for a in palette])
    finish = np.array([[a['roughness'],a['metal']] for a in palette])
    color = np.rint(color*65535).astype('<u2')
    rgba = np.column_stack((color,np.full(len(color),65535,dtype='<u2')))
    paint = np.rint(finish*65535).astype('<u2')
    meta.update(source=source['source']+'#mesh/'+lib['mesh'],sourceSHA256=source_sha,
                meshSHA256=REVISIONS[key],triangles=len(q),box=box(v),parts={})
    # The physics box is centred on the wheelbase midpoint, not the rear mudguard.
    meta['bounds'] = meta['box']
    outer = np.maximum(np.abs(v.min(0)),np.abs(v.max(0)))
    meta['box'] = box(np.array([[-outer[0],0,-outer[2]],outer]))
    blob = bytearray()
    nodes,meshes,materials,views,accessors = [],[],[],[],[]
    def accessor(array,kind,normalize=False,position=False,index=False):
        while len(blob)%4:blob.append(0)
        offset = len(blob)
        blob.extend(array.tobytes())
        views.append(dict(buffer=0,byteOffset=offset,byteLength=array.nbytes,
                          target=34963 if index else 34962))
        a = dict(bufferView=len(views)-1,count=len(array),type=kind,
                 componentType=5126 if array.dtype.kind=='f' else 5123)
        if position:
            a.update(min=array.min(0).tolist(),max=array.max(0).tolist())
        if normalize:a['normalized'] = True
        accessors.append(a)
        return len(accessors)-1
    rig = dict(Frame='frame',FrontWheel='front',RearWheel='rear',Steering='steering',
               VehicleSeat='seat',VehicleGrip='grip',VehicleFoot='foot',
               VehicleHeadlamp='headlamp',VehicleStop='stop')
    keys = list(pivots)
    for part,pivot in pivots.items():
        parent = ('Steering' if part in ('FrontWheel','VehicleGrip','VehicleHeadlamp')
                  else 'Crank' if part.startswith('Pedal') else 'Frame')
        node = dict(name=part,translation=rounded(np.array(pivot)-pivots[parent]))
        if part!='Frame':
            nodes[keys.index(parent)].setdefault('children',[]).append(len(nodes))
        if part in rig:node['extras'] = dict(ws_part=rig[part])
        nodes.append(node)
        chosen = names==part
        if not chosen.any():continue
        # Include normals and paint in the deduplication key. A shared
        # point may have sharp edges or change material across an edge.
        xyz = (v[q[chosen]].reshape(-1,3)-pivot).astype('<f4')
        normals = pose(n[chosen]).reshape(-1,3).astype('<f4')
        inks = np.repeat(i[chosen],3)
        attrs = np.column_stack((xyz.view('<u4'),normals.view('<u4'),inks.view('<u4')))
        _,ids,indices = np.unique(attrs,axis=0,return_index=True,return_inverse=True)
        assert len(ids)<65536 and np.allclose(np.linalg.norm(normals,axis=1),1,atol=2e-6)
        attrs = dict(POSITION=accessor(xyz[ids],'VEC3',position=True),NORMAL=accessor(normals[ids],'VEC3'),
                     COLOR_0=accessor(rgba[inks[ids]],'VEC4',True),_WS_PBR=accessor(paint[inks[ids]],'VEC2',True))
        if part=='Steering':
            # Cable lower ferrules attach to the fixed frame. A short
            # articulated region connects them to the turning handles.
            vertex = q[chosen].ravel()[ids]
            cable = np.isin(labels[vertex],[118,122] if key=='cycle' else [92,96])
            weight = np.clip((.94-p[vertex,2])/.39,0,1)
            weight = weight*weight*(3-2*weight)*cable
            assert (weight==1).sum()>=10 and (weight==0).sum()>10
            attrs['_WS_CABLE'] = accessor(np.rint(weight*65535).astype('<u2'),'SCALAR',True)
        index = accessor(indices.astype('<u2').ravel(),'SCALAR',index=True)
        # Standalone viewers use a component-level average. The engine can
        # read exact per-vertex values without a texture, image decoder or DOM.
        rough,metal = rounded(np.mean(finish[inks],axis=0))
        m = dict(name=key+'-'+part, pbrMetallicRoughness=dict(roughnessFactor=rough,metallicFactor=metal))
        if part in ('Frame','Steering'):m['doubleSided'] = True
        prim = dict(attributes=attrs,indices=index,material=len(materials))
        materials.append(m)
        node['mesh'] = len(meshes)
        meshes.append(dict(name=part,primitives=[prim]))
        meta['parts'][part] = dict(triangles=int(chosen.sum()),vertices=len(ids),pivot=pivot,box=box(xyz+pivot))
    assert sum(r['triangles'] for r in meta['parts'].values()) == meta['triangles']
    while len(blob)%4:blob.append(0)
    doc = dict(asset=dict(version='2.0',generator='Wushan commuter rig',copyright='Source meshes GPL-3.0-only'),
               scene=0,scenes=[dict(nodes=[0])],nodes=nodes,meshes=meshes,materials=materials,
               accessors=accessors,bufferViews=views,buffers=[dict(byteLength=len(blob))])
    raw = json.dumps(doc,separators=(',',':')).encode()
    raw += b' '*(-len(raw)%4)
    body = struct.pack('<I4s',len(raw),b'JSON')+raw+struct.pack('<I4s',len(blob),b'BIN\0')+blob
    return struct.pack('<4sII',b'glTF',2,len(body)+12)+body,meta


def build(inputs,out,source_sha):
    source = json.loads((inputs/'templates.json').read_bytes())
    if len(bytes.fromhex(source_sha))!=32:raise ValueError('Expected Blender SHA-256')
    out.mkdir()
    for key in REVISIONS:
        with np.load(inputs/(key+'.npz')) as model:
            asset,meta = pack(model,source,key,source_sha)
        zipped = gzip.compress(asset,compresslevel=9,mtime=0)
        meta.update(bytes=len(zipped),sha256=hashlib.sha256(zipped).hexdigest())
        with (out/(key+'.glb.gz')).open('xb') as f:f.write(zipped)
        with (out/(key+'.json')).open('x',encoding='utf-8') as f:
            json.dump(meta,f,ensure_ascii=False,indent=2)
            f.write('\n')
        print(key,len(zipped),meta['triangles'],len(meta['parts']),meta['seat'],meta['foot'])


if __name__ == '__main__':
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument('inputs',type=Path)
    cli.add_argument('output',type=Path)
    cli.add_argument('sha256')
    args = cli.parse_args()
    build(args.inputs,args.output,args.sha256)

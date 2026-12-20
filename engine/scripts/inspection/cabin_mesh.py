# SPDX-License-Identifier: MIT
"""Shared linear material and semantic node packing for wheeled cabins."""
import json
import struct
import numpy as np

from .fleet_rig import box,rounded
from .stock import require


def encode(meta,parts,palette,pivots,doors,emissive,two_sided=(),compact=False):
    colour=np.array([a['albedo'] for a in palette])
    finish=np.array([[a['roughness'],a['metal']] for a in palette])
    rgba=np.rint(np.column_stack((colour,np.ones(len(colour))))*65535).astype('<u2')
    pbr=np.rint(finish*65535).astype('<u2')
    blob=bytearray()
    nodes,meshes,materials,views,accessors=[],[],[],[],[]
    def accessor(array,kind,normalised=False,position=False,index=False):
        while len(blob)%4:blob.append(0)
        offset=len(blob)
        blob.extend(array.tobytes())
        views.append(dict(buffer=0,byteOffset=offset,byteLength=array.nbytes,target=34963 if index else 34962))
        a=dict(bufferView=len(views)-1,count=len(array),type=kind,
               componentType=5126 if array.dtype.kind=='f' else 5123)
        if position:
            a.update(min=array.min(0).tolist(),max=array.max(0).tolist())
        if normalised:a['normalized']=True
        accessors.append(a)
        return len(accessors)-1
    bounds=[]
    rollers={}
    for role,groups in parts.items():
        p,n,i=[np.concatenate(group) for group in zip(*groups)]
        pivot=pivots.get(role,[0.,0.,0.])
        pos=(p.reshape(-1,3)-pivot).astype('<f4')
        normal=n.reshape(-1,3).astype('<f4')
        ink=np.repeat(i,3).astype('<u4')
        if compact:
            # binary fractions compress well while remaining ordinary
            # WebGL floats. Bound axis drift at 8 µm and normal length
            # error at 7e-6. No mesh decoder is needed on a file URL.
            for values,steps in ((pos,65536.),(normal,131072.)):
                require(np.isfinite(values).all(),'Invalid vector '+role)
                values[:]=np.rint(values*steps)/steps
                values[values==0]=0.
        # Welding includes colour, PBR and split normals, preserving hard
        # seams, inscriptions and both sides of the moulded panels.
        attributes=np.column_stack((pos.view('<u4'),normal.view('<u4'),ink))
        _,ids,indices=np.unique(attributes,axis=0,return_index=True,return_inverse=True)
        require(len(ids)<65536,'Split oversize part '+role)
        reuse=compact and role in ('wheelFL','wheelFR','wheelRL','wheelRR')
        shared=rollers.get(role[-1]) if reuse else None
        if shared is not None and np.array_equal(shared[0],attributes):
            # Keep a separate node, material and local pivot per corner.
            # Only reference the exact same immutable vertex/face streams.
            _,attrs,index=shared
        else:
            attrs=dict(POSITION=accessor(pos[ids],'VEC3',position=True),NORMAL=accessor(normal[ids],'VEC3'),
                       COLOR_0=accessor(rgba[ink[ids]],'VEC4',True),_WS_PBR=accessor(pbr[ink[ids]],'VEC2',True))
            index=accessor(indices.astype('<u2').ravel(),'SCALAR',index=True)
            if reuse:rollers[role[-1]]=attributes,attrs,index
        rough,metal=rounded(finish[ink].mean(0))
        params=dict(roughnessFactor=rough,metallicFactor=metal)
        material=dict(name=meta['modelId']+'-'+role,pbrMetallicRoughness=params)
        if role in ('body','cockpit','display','route') or role in two_sided:material['doubleSided']=True
        if role in emissive:material['emissiveFactor']=emissive[role]
        if role.startswith('glass'):
            alpha=.085 if role=='glassFront' else .41
            params.update(baseColorFactor=[1,1,1,alpha],metallicFactor=.06)
            material.update(alphaMode='BLEND',doubleSided=True)
        prim=dict(attributes=attrs,indices=index,material=len(materials))
        materials.append(material)
        extras=dict(ws_part=role)
        if meta.get('finishProfile'):extras['ws_finish']=meta['finishProfile']
        if role in meta.get('mirrors',{}):extras['ws_mirror']=meta['mirrors'][role]
        if role in doors:extras.update(ws_door=doors[role])
        nodes.append(dict(name=role,translation=pivot,mesh=len(meshes),extras=extras))
        meshes.append(dict(name=role,primitives=[prim]))
        vertices=p.reshape(-1,3)
        bounds.append(vertices)
        meta['parts'][role]=dict(triangles=len(p),vertices=len(ids),pivot=pivot,box=box(vertices))
    while len(blob)%4:blob.append(0)
    meta['bounds']=box(np.concatenate(bounds))
    meta['triangles']=sum(r['triangles'] for r in meta['parts'].values())
    meta['addedTriangles']=meta['triangles']-meta['sourceTriangles']+meta.get('driverRemoved',0)-meta.get('wheelArchDelta',0)-meta.get('doorDelta',0)+meta.get('replacedTriangles',0)
    doc=dict(asset=dict(version='2.0',generator='Wushan '+meta['modelId']+' rig',
                        copyright=meta.get('copyright','Source meshes GPL-3.0-only')),
             scenes=[dict(nodes=list(range(len(nodes))))],scene=0,nodes=nodes,meshes=meshes,materials=materials,
             accessors=accessors,bufferViews=views,buffers=[dict(byteLength=len(blob))])
    raw=json.dumps(doc,separators=(',',':')).encode()
    raw+=b' '*(-len(raw)%4)
    body=struct.pack('<I4s',len(raw),b'JSON')+raw+struct.pack('<I4s',len(blob),b'BIN\0')+blob
    return struct.pack('<4sII',b'glTF',2,len(body)+12)+body,meta

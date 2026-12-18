# SPDX-License-Identifier: MIT
"""Bridge Blender's linked furniture and Huashan instances to the offline glTF viewer."""
import numpy as np
import json
def extract(cache,objects):
    from mathutils import Matrix
    data={};meshes={};sets={};programs={}
    def surface(mat):
        if not mat:return 'Unpainted'
        name=mat.name
        if name in programs:return name
        bs=next((n for n in mat.node_tree.nodes if n.type=='BSDF_PRINCIPLED'),None) if mat.node_tree else None
        rgb=list(mat.diffuse_color[:3]);r=mat.roughness;m=mat.metallic
        if bs:
            rgb=list(bs.inputs['Base Color'].default_value[:3])
            r=bs.inputs['Roughness'].default_value;m=bs.inputs['Metallic'].default_value
        # Procedural vehicle shaders do not have a direct glTF equivalent.
        if any(key in name.lower() for key in ('rubber','leather','marcador')):rgb=[.021,.019,.017];r=.59;m=0
        if 'Chrome' in name:rgb=[.41,.44,.45];m=.82;r=.28
        if 'red001' in name:rgb=[.66,.01,.01]
        programs[name]=[rgb,r,m]
        return name
    programs['Unpainted']=[[.13,.13,.13],.5,.1]
    def read(col,key,w,dt):
        a=np.empty((len(col),w),dt);col.foreach_get(key,a.ravel());return a
    for layer,o in objects:
        if layer==7:continue # Unsurveyed distant tree line is for still renders only.
        mesh=o.data;key=mesh.name
        if key not in meshes:
            i=len(meshes);meshes[key]=i
            for prop in ('co','normal'):
                arr=read(mesh.vertices,prop,3,np.float32)[:,[0,2,1]]
                arr[:,2]*=-1
                data[prop+str(i)]=arr
            mesh.calc_loop_triangles()
            data['idx'+str(i)]=read(mesh.loop_triangles,'vertices',3,np.int32)
            data['mt'+str(i)]=read(mesh.loop_triangles,'material_index',1,np.int32).ravel()
        slots=tuple(surface(s.material) for s in o.material_slots)
        spread=round(o.parent.scale.x/o.parent.scale.z,3) if o.parent else 1.
        transform=Matrix.Diagonal((1/spread,1/spread,1,1))@o.matrix_world
        t,q,s=transform.decompose()
        assert all(v>0 for v in s)
        sets.setdefault((key,layer,spread,slots),[]).append([t.x,t.z,-t.y,q.x,q.z,-q.y,q.w,s.x,s.z,s.y])
    np.savez(cache/'masters.npz',**data)
    (cache/'masters.json').write_text(json.dumps([meshes,programs,[[*k,v] for k,v in sets.items()]],ensure_ascii=False),encoding='utf8')

def extend(g):
    cache=g['cache'];doc=g['doc'];add=g['add'];attr=g['attr'];view=g['view']
    meshes,shaders,groups=json.loads((cache/'masters.json').read_text(encoding='utf8'))
    lib=np.load(cache/'masters.npz')
    mats={};bases={};variants={};nt=0
    for k,(rgb,r,m) in shaders.items():
        p=dict(baseColorFactor=[max(0,min(x,1)) for x in rgb]+[1],metallicFactor=m,roughnessFactor=max(.12,r))
        shade=dict(name=k,doubleSided=True,pbrMetallicRoughness=p)
        if k=='XY11 / lcd':shade['emissiveFactor']=rgb
        mats[k]=add('materials',shade)
    doc['extensionsUsed']=['EXT_mesh_gpu_instancing']
    doc['extensionsRequired']=doc['extensionsUsed']
    doc['asset']['generator']='Xiyuan V11 / shared metric components'
    for name,level,spread,slots,poses in groups:
        i=str(meshes[name])
        if i not in bases:
            pos=lib['co'+i];norm=lib['normal'+i]
            assert np.isfinite(pos).all() and np.isfinite(norm).all()
            bad=np.linalg.norm(norm,axis=1)<.9
            norm[bad]=[0,1,0]
            vertices=dict(POSITION=attr(pos,5126,'VEC3',True),NORMAL=attr(norm,5126,'VEC3'))
            parts=[];ids=lib['idx'+i];matids=lib['mt'+i]
            for j in np.unique(matids):
                data=ids[matids==j].astype('<u4' if len(pos)>65535 else '<u2').ravel()
                assert data.max()<len(pos)
                idx=add('accessors',dict(bufferView=view(data.tobytes(),34963),type='SCALAR',
                     componentType=5125 if data.itemsize==4 else 5123,count=len(data)))
                parts.append((j,idx))
            bases[i]=(vertices,parts,len(ids))
        a,parts,count=bases[i];key=(name,tuple(slots))
        if key not in variants:
            prim=[dict(attributes=a,indices=idx,material=mats[slots[j]],mode=4) for j,idx in parts]
            variants[key]=add('meshes',dict(name=name,primitives=prim))
        # Group distant clusters by sector to keep frustum culling effective.
        trs=np.asarray(poses,dtype=np.float32)
        groups_by_cell=np.floor(trs[:,[0,2]]/24) if len(poses)>60 else np.zeros((len(poses),2))
        for cell in np.unique(groups_by_cell,axis=0):
            rows=trs[(groups_by_cell==cell).all(axis=1)]
            inst=dict(TRANSLATION=attr(rows[:,:3],5126,'VEC3',True),ROTATION=attr(rows[:,3:7],5126,'VEC4'),SCALE=attr(rows[:,7:],5126,'VEC3'))
            node=add('nodes',dict(mesh=variants[key],name=name,scale=[spread,1,spread],
                 extensions={'EXT_mesh_gpu_instancing':dict(attributes=inst)}))
            doc['nodes'][level]['children'].append(node)
            nt+=count*len(rows)
    return nt


def fixture_triangles(cache):
    """Survey checks ray-test the exported furniture, bikes and condensers in Z-up metres."""
    meshes,_,groups=json.loads((cache/'masters.json').read_text(encoding='utf8'))
    lib=np.load(cache/'masters.npz')
    geo={};bounds=[];parts=[];feet=[]
    for key,layer,spread,_,poses in groups:
        if layer==6:continue
        if key not in geo:
            i=str(meshes[key])
            xyz=lib['co'+i][:,[0,2,1]];xyz[:,1]*=-1
            triangles=lib['idx'+i]
            geo[key]=(xyz,triangles)
        xyz,indices=geo[key]
        for x,z,my,qx,s,qz,c,sx,sz,sy in poses:
            assert abs(qx)+abs(qz)<.0001 and spread==1.
            R=np.array([[(1-2*s*s)*sx,2*s*c*sx,0],[-2*s*c*sy,(1-2*s*s)*sy,0],[0,0,sz]],dtype=np.float32)
            world=xyz@R+np.array([x,-my,z],np.float32)
            if key.startswith('XY11_row0'):feet.append(world[xyz[:,2]<.0011])
            bounds.append([*world[:,:2].min(axis=0),*world[:,:2].max(axis=0)])
            parts.append((world,indices))
    limits=np.asarray(bounds).T.copy()
    def query(x,y):
        matches=np.flatnonzero((limits[0]<=x)&(limits[1]<=y)&(limits[2]>=x)&(limits[3]>=y))
        for j in matches:
            world,indices=parts[j]
            tri=world[indices]
            a,b=tri[:,:,0],tri[:,:,1]
            yield tri[(a.min(axis=1)<=x)&(a.max(axis=1)>=x)&(b.min(axis=1)<=y)&(b.max(axis=1)>=y)]
    return query,np.concatenate(feet)

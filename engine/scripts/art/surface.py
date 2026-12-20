# SPDX-License-Identifier: MIT
"""Match an independently rigged FBX back to its original GLB. Geometry, material
channels, artist UVs and embedded images come from the master. The skin is an
annotation of that surface. All matrices below use column-vector conventions."""
from copy import deepcopy
from hashlib import sha256
import argparse, json, struct
from pathlib import Path

import numpy as np

TYPES={5121:'u1',5123:'<u2',5125:'<u4',5126:'<f4'}
SIZES={'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4,'MAT4':16}
def ensure(test,message):
    if not test: raise ValueError(message)

class Glb:
    def __init__(self,path,*,piece=None):
        data=Path(path).read_bytes()
        self.sha=sha256(data).hexdigest()
        magic,ver,size,n,label=struct.unpack_from('<4sIII4s',data)
        ensure((magic,ver,size,label)==(b'glTF',2,len(data),b'JSON'),'requires GLB 2')
        self.doc=json.loads(data[20:20+n])
        self.buffer=memoryview(data)[28+n:]
        ensure(len(self.doc['buffers'])==1 and self.doc['buffers'][0]['byteLength']<=len(self.buffer),
               'expected a self-contained model')
        meshes=[m for m in self.doc['meshes'] if piece is None or m.get('name')==piece]
        ensure(len(meshes)==1 and len(meshes[0]['primitives'])==1,'inspect individual meshes first')
        self.primitive=meshes[0]['primitives'][0]
    def payload(self,i):
        v=self.doc['bufferViews'][i]
        start=v.get('byteOffset',0)
        return self.buffer[start:start+v['byteLength']]
    def array(self,index):
        a=self.doc['accessors'][index];v=self.doc['bufferViews'][a['bufferView']]
        ensure(not a.get('sparse') and not a.get('normalized'),'requires dense, unnormalised inputs')
        dtype=np.dtype(TYPES[a['componentType']]);columns=SIZES[a['type']]
        return np.ndarray((a['count'],columns),dtype,self.payload(a['bufferView']),a.get('byteOffset',0),
                          (v.get('byteStride',columns*dtype.itemsize),dtype.itemsize))
    def attr(self,name):return self.array(self.primitive['attributes'][name])
    def indices(self):return self.array(self.primitive['indices']).reshape((-1,3))
    def bones(self):
        skin=self.doc['skins'][0]
        names=[self.doc['nodes'][i]['name'] for i in skin['joints']]
        return names,np.linalg.inv(self.array(skin['inverseBindMatrices']).astype(float).reshape(-1,4,4).transpose(0,2,1))

def fit(source,rigged,height):
    """Solve common rotation, translation and uniform scale, reject any shape change.
    UVs locate correspondences even after splitting vertices for shading. Use geometric
    nearest neighbours in the fitted frame to disambiguate coincident UV boundaries."""
    from scipy.spatial import cKDTree
    tri=source.indices()
    used=np.unique(tri)
    ensure(0.3<=height<=4 and len(tri)==len(rigged.indices()),'wrong stature or topology')
    v=source.attr("POSITION").astype(float)
    v[:,1]-=v[used,1].min()
    v*=height/np.ptp(v[used,1])
    pos=rigged.attr('POSITION').astype(float)
    d,j=cKDTree(rigged.attr('TEXCOORD_0')).query(source.attr('TEXCOORD_0'))
    mask=(d<1e-6)
    for step in range(4):
        ensure(mask.sum()>len(used)*.9,'insufficient reliable surface matches')
        p=pos[j[mask]];q=v[mask];pc,qc=p.mean(0),q.mean(0)
        p=p-pc;q=q-qc
        u,s,vh=np.linalg.svd(p.T@q)
        r=u@vh
        ensure(np.linalg.det(r)>.99999,'reflected bind pose')
        scale=s.sum()/np.sum(p*p)
        offset=qc-pc@r*scale
        aligned=pos@r*scale+offset
        mask=np.linalg.norm(aligned[j]-v,axis=1)<.001
    delta,order=cKDTree(aligned).query(v)
    peak=float(delta[used].max())
    ensure(peak<.00005,'unmatched vertices, do not reuse these weights')
    joints=rigged.attr('JOINTS_0')[order].copy()
    values=rigged.attr('WEIGHTS_0')[order].astype('f4')
    weights=values.sum(1,keepdims=True)
    ensure(np.isfinite(values).all() and np.all(values>=0) and np.all(weights>0),'invalid source weights')
    values/=weights
    names,rest=rigged.bones()
    ensure(len(set(names))==len(names) and joints.max()<len(names),'ambiguous skeleton')
    rest[:,:3,3]=rest[:,:3,3]@r*scale+offset
    rest[:,:3,:3]=r.T@rest[:,:3,:3]
    return dict(vertices=v,indices=tri,normals=source.attr('NORMAL'),uv=source.attr('TEXCOORD_0'),
                weights=values,joints=joints,names=names,rest=rest,
                stats=dict(surface=source.sha,weights=rigged.sha,matched=int(len(used)),triangles=len(tri),
                           unused=len(v)-len(used),maxErrorM=peak,bones=len(names)))

def table(rigged,rest):
    skin=rigged.doc['skins'][0];ids=skin['joints'];nodes=rigged.doc['nodes']
    edges={ids.index(k):i for i,q in enumerate(ids) for k in nodes[q].get('children',[]) if k in ids}
    result=[]
    for i,q in enumerate(ids):
        local=np.linalg.inv(rest[edges[i]])@rest[i] if i in edges else rest[i]
        rec={'name':nodes[q]['name'],'matrix':local.T.flatten().tolist()}
        if nodes[q].get('children'):rec['children']=[ids.index(k) for k in nodes[q]['children'] if k in ids]
        result.append(rec)
    return result,[i for i in range(len(ids)) if i not in edges]

class Writer:
    def __init__(self):
        self.buf=bytearray()
        self.doc=dict(asset=dict(version='2.0',generator='Wushan Art Studio'),scene=0,scenes=[dict(nodes=[])],
                      nodes=[],bufferViews=[],accessors=[],materials=[],meshes=[],images=[],textures=[],samplers=[])
    def view(self,data):
        self.buf.extend(b'\0'*(-len(self.buf)%4))
        i=len(self.doc['bufferViews'])
        self.doc['bufferViews'].append(dict(buffer=0,byteOffset=len(self.buf),byteLength=len(data)))
        self.buf.extend(data);return i
    def array(self,x,kind,code=5126,limits=False):
        x=np.asarray(x,dtype=TYPES[code]).reshape(-1,SIZES[kind])
        ensure(len(x)>0 and np.isfinite(x).all(),'invalid buffer')
        rec=dict(bufferView=self.view(x.tobytes()),type=kind,componentType=code,count=len(x))
        if limits: rec.update(min=x.min(0).tolist(),max=x.max(0).tolist())
        i=len(self.doc['accessors']);self.doc['accessors'].append(rec);return i
    def material(self,src):
        mat=deepcopy(src.doc['materials'][src.primitive.get('material',0)])
        mrt=mat.get('pbrMetallicRoughness',{})
        for key in (mrt.get('baseColorTexture'),mrt.get('metallicRoughnessTexture'),mat.get('normalTexture')):
            if key is None:continue
            texture=deepcopy(src.doc['textures'][key['index']])
            image=deepcopy(src.doc['images'][texture['source']])
            image['bufferView']=self.view(src.payload(image['bufferView']))
            texture['source']=len(self.doc['images']);self.doc['images'].append(image)
            if 'sampler' in texture:
                sampler=src.doc['samplers'][texture['sampler']]
                texture['sampler']=len(self.doc['samplers'])
                self.doc['samplers'].append(sampler)
            key['index']=len(self.doc['textures']);self.doc['textures'].append(texture)
        ensure(not any(k in mat for k in ('occlusionTexture','emissiveTexture','extensions')),
               'unknown material extension, do not drop it')
        i=len(self.doc['materials']);self.doc['materials'].append(mat);return i
    def bind(self,rig,rest):
        self.doc['nodes'],roots=table(rig,rest)
        self.doc['scenes'][0]['nodes'].extend(roots)
        ibm=self.array(np.linalg.inv(rest).transpose(0,2,1),'MAT4')
        self.doc['skins']=[dict(joints=list(range(len(rest))),inverseBindMatrices=ibm)]
    def layer(self,name,fields,m,faces=None,extras=None):
        tri=fields['indices'] if faces is None else faces
        selected,indices=np.unique(tri.reshape(-1),return_inverse=True)
        attrs={key:self.array(fields[f][selected],kind,code,key=='POSITION')
            for key,f,kind,code in [('POSITION','vertices','VEC3',5126),('NORMAL','normals','VEC3',5126),
            ('TEXCOORD_0','uv','VEC2',5126),('JOINTS_0','joints','VEC4',5123),
            ('WEIGHTS_0','weights','VEC4',5126)]}
        p=dict(attributes=attrs,indices=self.array(indices,'SCALAR',5123 if len(selected)<65536 else 5125),material=m)
        mesh=dict(name=name,primitives=[p])
        if extras:mesh['extras']=extras
        rec=dict(name=name,mesh=len(self.doc['meshes']),skin=0)
        self.doc['meshes'].append(mesh)
        self.doc['scenes'][0]['nodes'].append(len(self.doc['nodes']))
        self.doc['nodes'].append(rec)
        return mesh,p,selected
    def pack(self):
        self.doc['buffers']=[dict(byteLength=len(self.buf))]
        if not self.doc['samplers']:self.doc.pop('samplers',None)
        head=json.dumps(self.doc,separators=(',',':'),allow_nan=False).encode()
        head+=b' '*(-len(head)%4)
        self.buf+=b'\0'*(-len(self.buf)%4)
        return (struct.pack('<4sIII4s',b'glTF',2,28+len(head)+len(self.buf),len(head),b'JSON')+head+
                struct.pack('<I4s',len(self.buf),b'BIN\0')+self.buf)

def save(out,payload):
    if out.exists():
        ensure(out.read_bytes()==payload,'a different version already exists here')
        return
    out.parent.mkdir(parents=True,exist_ok=True)
    with out.open('xb') as f:f.write(payload)

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('original',type=Path);parser.add_argument('rigged',type=Path)
    parser.add_argument('output',type=Path);parser.add_argument('--height',type=float,required=True)
    args=parser.parse_args()
    original=Glb(args.original);rig=Glb(args.rigged);fields=fit(original,rig,args.height)
    builder=Writer();builder.bind(rig,fields['rest'])
    builder.layer('actor',fields,builder.material(original))
    builder.doc['asset']['extras']={'wushan':dict(fields['stats'],fit='campus-a1',provenance='AI-generated / Tencent HY 3D 3.6 and Rigging')}
    payload=builder.pack();save(args.output,payload)
    check=Glb(args.output)
    for i,image in enumerate(original.doc['images']):
        ensure(original.payload(image['bufferView'])==check.payload(check.doc['images'][i]['bufferView']),'texture mismatch')
    print(json.dumps({**fields['stats'],'height':args.height,'bytes':len(payload),'sha256':check.sha}))

if __name__=='__main__':main()

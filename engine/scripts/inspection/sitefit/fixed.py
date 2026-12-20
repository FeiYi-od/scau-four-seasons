# SPDX-License-Identifier: MIT
"""Read only the signed campus GLB profile. Inspect the displayed placement,
not just the nominal parcel, and never expand an entire instanced building."""
import gzip, struct, json
from pathlib import Path
from hashlib import sha256
from collections import defaultdict
from dataclasses import dataclass
from functools import cached_property
import numpy as np
from scipy.spatial.transform import Rotation

def read(path):
    b=Path(path).read_bytes()
    return json.loads(gzip.decompress(b) if b[:2]==b'\x1f\x8b' else b)

def require(b,msg):
    if not b:raise ValueError(msg)

def write(path,data,pretty=False):
    Path(path).write_text(json.dumps(data,ensure_ascii=False,allow_nan=False,
        separators=None if pretty else (',',':'),indent=2 if pretty else None)+'\n')

TYPES={5120:'i1',5121:'u1',5122:'<i2',5123:'<u2',5125:'<u4',5126:'<f4'}
WIDTH={'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4}

def transform(t,r,s):
    q=Rotation.from_quat(r).as_matrix()*np.asarray(s)[...,None,:]
    return q,np.asarray(t,dtype=float)

def package(root,key):
    folder=Path(root)/'content/authoring'
    if key in ('ts13','dorm9','eastlab'):
        return folder/{'ts13':'shop/ts-shop-13.json.gz','dorm9':'dorm9.json.gz',
            'eastlab':'blender/taishan-eastlab.json.gz'}[key]
    entry=next((v for v in read(folder/'districts/index.json')['sites']if v['asset']==key),None)
    if entry:return folder/'districts'/(entry['id']+'.json.gz')

@dataclass
class Part:
    resource:object
    node:dict
    prim:dict
    order:int
    def attrib(self,key):
        return self.resource.array(self.prim['attributes'][key])
    @cached_property
    def local(self):
        return self.attrib('POSITION').astype(float)
    @cached_property
    def index(self):
        return self.resource.array(self.prim['indices']).reshape(-1,3)if 'indices'in self.prim else np.arange(len(self.local)).reshape(-1,3)
    @cached_property
    def material(self):return self.resource.g['materials'][self.prim['material']]
    @cached_property
    def albedo(self):
        return self.material.get('pbrMetallicRoughness',{}).get('baseColorTexture',{}).get('index')
    @cached_property
    def matrix(self):
        n=self.node
        require(not any(x in n for x in ['children','matrix','skin']),'Check rigid transforms '+self.resource.key)
        a,b=transform(n.get('translation',[0]*3),n.get('rotation',[0,0,0,1]),n.get('scale',[1,1,1]))
        b=b+self.resource.origin
        if not self.repeated:return a[None],b[None]
        x=n['extensions']['EXT_mesh_gpu_instancing']['attributes']
        arrays={k:self.resource.array(v)for k,v in x.items()}
        count=len(next(iter(arrays.values())))
        require(all(len(v)==count for v in arrays.values()),n['name'])
        m,v=transform(arrays.get('TRANSLATION',np.zeros((count,3))),arrays.get('ROTATION',np.tile([0,0,0,1],(count,1))),arrays.get('SCALE',[1]*3))
        return a@m,v@a.T+b
    @property
    def repeated(self):return 'EXT_mesh_gpu_instancing'in self.node.get('extensions',{})
    @property
    def copies(self):return len(self.matrix[0])
    def positions(self,instance=0):
        a,b=self.matrix
        return self.local@a[instance].T+b[instance]
    @cached_property
    def boxes(self):
        lo=self.local.min(0);hi=self.local.max(0)
        a,b=self.matrix
        p=b+a@(.5*(hi+lo));r=abs(a)@(.5*(hi-lo))
        return p-r,p+r
    @cached_property
    def spans(self):
        extras=self.node.get('extras',{})
        ids=extras.get('sourceIds')
        if self.repeated:
            # Some kit nodes share sources or represent repeated independent
            # parts. Claim identity only when an instance index is unambiguous.
            if ids and len(ids)==self.copies:return [[0,len(self.index),k] for k in ids]
            return []
        if ids and len(ids)==1:return [[0,len(self.index),ids[0]]]
        return extras.get('sourceSpans') or self.resource.draw.get(self.node['name'],[])
    def source(self,face=0,instance=0):
        if self.repeated:
            if self.spans:return self.spans[instance][2]
        else:
            for i,n,k in self.spans:
                if i<=face<i+n:return k
        return self.node['name']

class Model:
    def __init__(self,row,root='.'):
        self.root=Path(root)
        self.key=row['asset']
        self.row=row;self.origin=np.asarray(row['origins'][0])
        payload=(self.root/'public'/row['path']).read_bytes()
        require(sha256(payload).hexdigest()==row['sha256'] and len(payload)==row['bytes'],'Unexpected source '+self.key)
        data=gzip.decompress(payload)
        magic,version,total,size,kind=struct.unpack_from('<4sIII4s',data)
        require(magic==b'glTF'and version==2 and total==len(data)==row['rawBytes']and kind==b'JSON','Not campus glTF')
        g=self.g=json.loads(data[20:20+size])
        n,kind=struct.unpack_from('<I4s',data,20+size)
        require(kind==b'BIN\0' and n==total-size-28,'Incorrect binary section')
        self.buffer=memoryview(data)[28+size:]
        require(sorted(g['scenes'][g.get('scene',0)]['nodes'])==list(range(len(g['nodes']))),'Unflattened scene '+self.key)
        path=package(root,self.key)
        self.src=read(path) if path else {}
        self.path=str(path.relative_to(root)) if path else None
        if self.src.get('glbSHA256'):require(self.src['glbSHA256']==row['sha256'],'Stale identity archive '+self.key)
        self.objects={o['id']:o for o in self.src.get('objects',[])}
        self.draw=defaultdict(list)
        for uid,o in self.objects.items():
            for r in o.get('draw',[]):
                if 'firstFace' in r:self.draw[r['node']].append((r['firstFace'],r['faces'],uid))
        for rows in self.draw.values():rows.sort()
    def array(self,i):
        a=self.g['accessors'][i]
        v=self.g['bufferViews'][a['bufferView']]
        require('sparse' not in a and v.get('buffer',0)==0,'Unsupported accessor')
        d=np.dtype(TYPES[a['componentType']]);n=a['count'];k=WIDTH[a['type']]
        step=v.get('byteStride',k*d.itemsize);offset=a.get('byteOffset',0)
        require(n>0 and (n-1)*step+k*d.itemsize+offset<=v['byteLength'],'Truncated accessor')
        q=np.ndarray((n,k),dtype=d,buffer=self.buffer,offset=v.get('byteOffset',0)+offset,strides=(step,d.itemsize))
        if a.get('normalized'):q=np.maximum(q.astype(float)/np.iinfo(d).max,-1.)
        return q
    def parts(self):
        for node in self.g['nodes']:
            for order,p in enumerate(self.g['meshes'][node['mesh']]['primitives']):
                require(p.get('mode',4)==4,'Unexpected topology')
                yield Part(self,node,p,order)

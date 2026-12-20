# SPDX-License-Identifier: MIT
"""Small material batches with reversible triangle ranges for each author object."""
from collections import defaultdict
from hashlib import sha256
from pathlib import Path
import struct, json
import numpy as np

from authored import Part, normals, linear
from common import compact,zipped
from finishes import colors,mineral,X0,X1,Z0,Z1

def tile(source,name,p,color):
    xyz=np.asarray(p,dtype='f8')
    shade=linear(list(bytes.fromhex(color))) if isinstance(color,str) else color
    return Part(source,name,xyz,normals(xyz),np.broadcast_to(shade,(len(xyz),3)))


def surface(part):
    if getattr(part,'finish',None):return part.finish
    label=part.name
    if part.source.startswith('garden.plants.'):return 'plant'
    if '消防箱' in label and '门扇玻璃' in label:return 'pane'
    if any(s in label for s in ('匾','书法','文字','题字','楹联','勾金','红字','牌匾','地图','牌面','展板','标志','铭牌','门牌','告示','导览','落款')):return 'sign'
    if any(s in label for s in ('镀锌','不锈钢','铁栅','消防箱','铁艺','防火牌','铜','钢')):return 'metal'
    if any(s in label for s in ('灰瓦','重檐','瓦当','滴水','上檐','下檐','鸱吻','飞檐','檐角','斗拱')):return 'roof'
    if any(s in label for s in ('亭柱','木','枋','美人靠','檩','斗口','椽')):return 'lacquer'
    if any(s in label for s in ('花岗岩','石','基座','台基','白灰','水泥','混凝土','砖')):return 'stone'
    return 'paint'


class Model:
    def __init__(self,asset):
        self.id=asset
        self.materials=[]
        self.meshes=[]
        self.nodes=[]
        self.images=[]
        self.textures=[]
        self.accessors=[]
        self.views=[]
        self.indices={}
        self.binary=bytearray()
        self.parts=[]
        self.faces=0

    def material(self,key):
        if key not in self.indices:
            strength={'stone':.74,'metal':.39,'sign':.55,'roof':.67,'lacquer':.5,'soil':.97,'pane':.21}.get(key,.69)
            params=dict(roughnessFactor=strength,metallicFactor=.42 if key=='metal' else .005)
            item=dict(name='garden '+key,doubleSided=True,pbrMetallicRoughness=params)
            if key=='pane':
                item['alphaMode']='BLEND'
                params['baseColorFactor']=[1,1,1,.27]
            self.indices[key]=len(self.materials)
            self.materials.append(item)
        return self.indices[key]

    def bitmap(self,mat,data,clamp=False):
        self.images.append(dict(bufferView=len(self.views),mimeType='image/jpeg'))
        self.views.append(dict(buffer=0,byteOffset=len(self.binary),byteLength=len(data)))
        self.binary.extend(data)
        self.binary.extend(bytes(-len(self.binary)%4))
        self.materials[mat]['pbrMetallicRoughness']['baseColorTexture']=dict(index=len(self.textures))
        self.textures.append(dict(source=len(self.images)-1,sampler=int(clamp)))

    def add(self,a,kind,norm=False):
        a=np.ascontiguousarray(a)
        info=dict(bufferView=len(self.views),count=len(a),componentType={'f':5126,'b':5120,'B':5121,'H':5123,'I':5125}[a.dtype.char],type=kind)
        if kind=='VEC3' and not norm:info.update(min=a.min(0).tolist(),max=a.max(0).tolist())
        if norm:info['normalized']=True
        self.views.append(dict(buffer=0,byteOffset=len(self.binary),byteLength=a.nbytes))
        self.binary.extend(a.tobytes())
        self.binary.extend(bytes(-len(self.binary)%4))
        self.accessors.append(info)
        return len(self.accessors)-1

    def batch(self,name,style,pos,normals,rgb,spans,zone='shell',paving=None):
        # Position precision is relative to each rigid batch. Preserve the
        # source face order, normals and individual material boundaries.
        p=np.asarray(pos,dtype='f8').reshape(-1,3)
        pivot=(p.max(0)+p.min(0))*.5
        xyz=np.rint((p-pivot)*100000).astype('<i4')
        n=np.rint(np.clip(normals.reshape(-1,3),-1,1)*127).astype('i1')
        c=np.rint(np.clip(rgb.reshape(-1,3),0,1)*65535).astype('<u2')
        a=np.empty(len(p),dtype=[('p','<i4',3),('n','i1',3),('c','<u2',3),('projection','u1')])
        a['projection']=np.argmax(np.abs(n),axis=1) if style=='stone' else 1
        a['p'],a['n'],a['c']=xyz,n,c
        attrs,idx=np.unique(a,return_inverse=True)
        positions=(attrs['p']*.00001).astype('<f4')
        # Fail a collapsed STEP, rather than silently changing the source map.
        if len(p)%3 or sum(r[1] for r in spans)*3!=len(p) or not np.all(np.isfinite(positions)):
            raise ValueError('Truncated range '+name)
        attr=dict(POSITION=self.add(positions,'VEC3'),NORMAL=self.add(attrs['n'],'VEC3',True),
                  COLOR_0=self.add(attrs['c'],'VEC3',True))
        prim=dict(attributes=attr,indices=self.add(idx.reshape(-1).astype('<u2' if len(attrs)<65535 else '<u4'),'SCALAR'),
                  material=self.material(style))
        if paving is not None:
            uv=(positions[:,[0,2]]+pivot[[0,2]]-[X0,Z0])/[X1-X0,Z1-Z0]
            attr['TEXCOORD_0']=self.add(uv.astype('<f4'),'VEC2')
            self.bitmap(prim['material'],paving,True)
        elif style=='stone':
            world=positions+pivot
            axis=attrs['projection']
            uv=np.column_stack([np.where(axis==0,world[:,2],world[:,0]),np.where(axis==1,world[:,2],world[:,1])])
            attr['TEXCOORD_0']=self.add((uv*.62).astype('<f4'),'VEC2')
            if not self.materials[prim['material']]['pbrMetallicRoughness'].get('baseColorTexture'):
                self.bitmap(prim['material'],mineral())
        extras=dict(siteZone=zone,sourceSpans=spans)
        if len(spans)==1:extras['sourceIds']=[spans[0][2]]
        self.nodes.append(dict(name=name,mesh=len(self.meshes),translation=pivot.tolist(),extras=extras))
        self.meshes.append(dict(primitives=[prim]))
        self.faces+=len(p)//3

    def authored(self,parts):
        groups=defaultdict(list)
        for o in parts:groups[surface(o)].append(o)
        for key,items in groups.items():
            name=self.id+'.'+key
            spans=[]
            count=0
            for o in items:
                n=len(o.p)
                spans.append([count,n,o.source])
                b=o.p.reshape(-1,3)
                self.parts.append(dict(id=o.source,name=o.name,asset=self.id,node=name,firstFace=count,
                  faces=n,min=b.min(0).round(5).tolist(),max=b.max(0).round(5).tolist()))
                count+=n
            self.batch(name,key,np.concatenate([o.p for o in items]),np.concatenate([o.normal for o in items]),
                       np.concatenate([colors(o) for o in items]),spans,
                       key if key in ('sign','plant') else 'shell')

    def save(self,root):
        gltf=dict(asset=dict(version='2.0',generator=getattr(self,'generator','Wushan • South district')),scene=0,
             scenes=[dict(nodes=list(range(len(self.nodes))))],nodes=self.nodes,meshes=self.meshes,
             accessors=self.accessors,bufferViews=self.views,materials=self.materials,buffers=[dict(byteLength=len(self.binary))])
        gltf.update(extensionsRequired=['KHR_mesh_quantization'],extensionsUsed=['KHR_mesh_quantization'])
        if any('EXT_mesh_gpu_instancing' in node.get('extensions',{}) for node in self.nodes):
            for key in ('extensionsRequired','extensionsUsed'):
                gltf[key].append('EXT_mesh_gpu_instancing')
        if self.images:
            gltf.update(images=self.images,textures=self.textures,samplers=[
                dict(wrapS=x,wrapT=x,magFilter=9729,minFilter=9987) for x in (10497,33071)])
        header=compact(gltf)
        header+=b' '*(-len(header)%4)
        buf=struct.pack('<4sIII4s',b'glTF',2,28+len(header)+len(self.binary),len(header),b'JSON')+header+struct.pack('<I4s',len(self.binary),b'BIN\0')+self.binary
        path='models/'+self.id+'.glb.gz'
        dest=root/'public'/path
        dest.parent.mkdir(parents=True,exist_ok=True)
        value=zipped(buf,7)
        dest.write_bytes(value)
        return dict(asset=self.id,path=path,sha256=sha256(value).hexdigest(),bytes=len(value),faces=self.faces,nodes=len(self.nodes))

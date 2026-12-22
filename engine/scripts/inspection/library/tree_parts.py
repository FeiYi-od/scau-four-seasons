# SPDX-License-Identifier: MIT
"""Bake portable, fixed branch cards from the two approved Xiyuan trees.

Only the six repeating twig prototypes are rasterised. Keep the trunk and
larger branches in 3D, each source twig placement, and the authored root.
"""
import argparse
import hashlib
import json
import struct
from io import BytesIO
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw
from scipy.ndimage import distance_transform_edt
from scipy.spatial.transform import Rotation

KEYS=('xy-tree','xy-tree-hero')
TYPES={5121:'u1',5123:'<u2',5125:'<u4',5126:'<f4'}
WIDTH={'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4}


def require(ok,text):
    if not ok:raise ValueError(text)


def digest(data):
    return hashlib.sha256(data).hexdigest()


class Mesh:
    def __init__(self,data):
        magic,version,size,n,tag=struct.unpack_from('<4sIII4s',data)
        require((magic,version,size,tag)==(b'glTF',2,len(data),b'JSON'),'Not a complete GLB')
        self.doc=g=json.loads(data[20:20+n])
        size,tag=struct.unpack_from('<I4s',data,20+n)
        self.buffer=memoryview(data)[28+n:]
        require(tag==b'BIN\0' and size==len(self.buffer) and len(g['buffers'])==1 and
                'uri' not in g['buffers'][0] and not g.get('extensionsUsed'),'Use the packaged baked GLB')

    def access(self,key):
        a=self.doc['accessors'][key]
        v=self.doc['bufferViews'][a['bufferView']]
        dtype=np.dtype(TYPES[a['componentType']])
        n=WIDTH[a['type']]
        start=v.get('byteOffset',0)+a.get('byteOffset',0)
        require('sparse' not in a and v['buffer']==0 and
                v.get('byteStride',dtype.itemsize*n)==dtype.itemsize*n,'Expected packed accessors')
        x=np.frombuffer(self.buffer,dtype,a['count']*n,start).reshape(-1,n)
        if a.get('normalized'):x=x.astype(float)/np.iinfo(dtype).max
        return x

    def pieces(self,i):
        for p in self.doc['meshes'][i]['primitives']:
            a=p['attributes']
            m=self.doc['materials'][p['material']]
            require(p.get('mode',4)==4 and m.get('doubleSided') and
                    m['pbrMetallicRoughness'].get('baseColorFactor',[1]*4)==[1]*4,
                    'Revisit sidedness or base colour')
            x,n,c=[self.access(a[k]) for k in ('POSITION','NORMAL','COLOR_0')]
            yield x,n,c[:,:3],self.access(p['indices']).reshape(-1,3)

def inputs(source,key):
    book=json.loads((source/'parts.json').read_bytes())
    require(book.get('schema')==1 and book['units']=='m' and book.get('previews'),'Use the verified kit')
    row,=[r for r in book['items'] if r['key']==key]
    buf=(source/(key+'.glb')).read_bytes()
    desc=(source/(key+'.json')).read_bytes()
    require(digest(buf)==row['sha256'] and digest(desc)==row['receiptSHA256'],'Stale '+key)
    receipt=json.loads(desc)
    require(receipt['key']==key and receipt.get('mount')=='root' and receipt['finish']=='cycles-corner',
            'Verify the root transform and colour channels')
    src=Mesh(buf)
    g=src.doc
    require(not g.get('images') and not g.get('animations') and not g.get('skins') and
            sorted(g['scenes'][g['scene']]['nodes'])==list(range(len(g['nodes']))) and
            all(n.keys()<={'mesh','name','rotation','scale','translation'} for n in g['nodes']),
            'Requires static, independently placed branches')
    return src,dict(key=key,source=row['sha256'],recipe=row['receiptSHA256'],world=book['world'],
                    pivot=receipt['pivot'],frame=receipt['fromLocalToSource'],triangles=row['triangles'])


def prototype(src,i):
    # Attribute seams in the two Cycles bakes split different vertices.
    # Match expanded faces, irrespective of paint and material *order*.
    chunks=[]
    for p,n,c,f in src.pieces(i):
        face=np.concatenate([p[f],n[f]],axis=-1)
        chunks.append((digest(face.tobytes()),p[f].astype(float),c[f].mean(1)))
    chunks.sort(key=lambda r:r[0])
    stamp=digest(''.join(a for a,_,_ in chunks).encode())
    return stamp,np.concatenate([p for _,p,_ in chunks]),np.concatenate([c for _,_,c in chunks])


def srgb(c):
    v=np.clip(c,0.,1.)
    return np.rint(255*np.where(v<.0031308,v*12.92,1.055*v**(1/2.4)-.055)).astype('u1')


def footprint(xyz):
    # Fit the broad face to the actual leaf slope. The two narrow faces
    # make the volume visible under a branch, along it and from the side.
    p=xyz.reshape(-1,3)
    b,a,c=np.linalg.lstsq(np.c_[p[:,0],p[:,2],np.ones(len(p))],p[:,1],rcond=None)[0]
    axis=np.array([1,b,0])
    up=np.array([-b,1,-a])
    axis/=np.linalg.norm(axis)
    up/=np.linalg.norm(up)
    frame=np.stack([axis,up,np.cross(axis,up)])
    q=xyz@frame.T
    centre=q.mean((0,1))
    lo=q.min((0,1))
    hi=q.max((0,1))
    cards=[]
    for u,v,drop in ((0,2,1),(0,1,2),(2,1,0)):
        faces=q[:,:,[u,v]]
        uv=(faces-lo[[u,v]])/(hi-lo)[[u,v]]
        uv[:,:,1]=1-uv[:,:,1]
        corners=np.tile(centre,(4,1))
        corners[:,u]=[lo[u],hi[u],hi[u],lo[u]]
        corners[:,v]=[hi[v],hi[v],lo[v],lo[v]]
        # Narrow sides meet the broad sheet along the same branch axis.
        # Slightly inset the vertical sheets to limit overlapping fringes.
        if v==1:corners[:,1]=centre[1]+.9*(corners[:,1]-centre[1])
        order=q[:,:,drop].mean(1).argsort(kind='stable')
        cards.append((uv,corners@frame,order))
    return cards


def raster(cell,corner,order,rgb):
    # Average alpha across sub-texels. Extend pigment outside the silhouette
    # so mip maps sample leaf colour rather than transparent black.
    w,h=cell
    scale=4
    buffer=Image.new('RGBA',(w*scale,h*scale))
    brush=ImageDraw.Draw(buffer)
    pt=np.rint(corner*[w*scale-1,h*scale-1]).astype('i4').reshape(-1,6).tolist()
    colour=srgb(rgb).tolist()
    for j in order:
        brush.polygon(pt[j],fill=tuple(colour[j])+(255,))
    raw=np.array(buffer.resize((w,h),Image.Resampling.BOX))
    coverage=raw[:,:,3].astype(float)/255
    mask=coverage==0
    y,x=distance_transform_edt(mask,return_distances=False,return_indices=True)
    raw[mask,:3]=raw[y[mask],x[mask],:3]
    # The thin twigs vanish in ordinary box-filtered mip levels. A low,
    # sub-cutoff alpha floor away from edges preserves coverage in the
    # coarse mips. The close-up silhouette still has a fully clear gap.
    band=1-np.exp(-distance_transform_edt(mask)/5)
    alpha=np.where(coverage>=0.74,0.935,0.335*band+.04*coverage)
    raw[:,:,3]=np.rint(alpha*255).astype('u1')
    return Image.fromarray(raw)


def canopy(src,cache):
    atlas=Image.new('RGBA',(1024,1024))
    shapes={}
    bases={}
    slots=sorted((key,i,p,rgb) for i in range(len(src.doc['meshes']))
                 if sum(n['mesh']==i for n in src.doc['nodes'])>1
                 for key,p,rgb in [prototype(src,i)])
    require(len(slots)==6 and len(set(s[0] for s in slots))==6,'Review changed branch families')
    for slot,(key,i,p,rgb) in enumerate(slots):
        left=slot%3*340+10
        top=slot//3*512+10
        if key not in cache:cache[key]=footprint(p)
        # Each projection reuses positions while retaining the specimen's
        # vertex pigments. Apply a constant, lighting-independent material
        # gain for double-sided cards measured under the shelf studio.
        panels=[]
        for j,(coords,positions,order) in enumerate(cache[key]):
            w,h=(320,280) if j==0 else (320,85)
            tile=raster((w,h),coords,order,rgb*(0.924 if j==0 else 0.979))
            rim=8
            pixels=np.pad(np.array(tile),((rim,rim),(rim,rim),(0,0)),mode='edge')
            pixels[:rim,:,3]=pixels[-rim:,:,3]=0
            pixels[:,:rim,3]=pixels[:,-rim:,3]=86
            atlas.paste(Image.fromarray(pixels),(left-rim,top-rim))
            uv=np.array([[0,0],[1,0],[1,1],[0,1]])
            panels.append((positions,(uv*[w,h]+[left,top])/1024))
            top+=h+18
        shapes[i]=panels
        bases[key]=dict(uses=sum(n['mesh']==i for n in src.doc['nodes']),colour=digest(rgb.tobytes()))
    img=BytesIO()
    atlas.quantize(256,method=Image.Quantize.FASTOCTREE,dither=Image.Dither.NONE).save(img,'PNG',optimize=True)
    return shapes,bases,img.getvalue()

def block(doc,raw):
    def chunk(magic,data,pad):
        data+=pad*((-len(data))%4)
        return struct.pack('<I4s',len(data),magic)+data
    data=chunk(b'JSON',json.dumps(doc,separators=(',',':'),allow_nan=False).encode(),b' ')
    data+=chunk(b'BIN\0',raw,b'\0')
    return struct.pack('<4sII',b'glTF',2,len(data)+12)+data


def bake(src,meta,shared):
    shapes,bases,png=canopy(src,shared)
    trunk=[]
    leaves=[]
    for node in src.doc['nodes']:
        i=node['mesh']
        scale=np.array(node.get('scale',[1.,1.,1.]))
        require(np.all(scale>0),'Mirrored branch')
        m=Rotation.from_quat(node.get('rotation',[0.,0.,0.,1.])).as_matrix()@np.diag(scale)
        t=np.array(node.get('translation',[0.,0.,0.]))
        if i in shapes:
            for corners,uv in shapes[i]:
                q=corners@m.T+t
                axis=np.cross(q[1]-q[0],q[3]-q[0])
                normal=axis/np.linalg.norm(axis)
                leaves.append(np.c_[q,np.repeat(normal[None,:],4,axis=0),uv][[0,1,2,2,3,0]])
        else:
            for x,n,c,faces in src.pieces(i):
                dirs=n@np.linalg.inv(m)
                dirs/=np.linalg.norm(dirs,axis=1)[:,None]
                trunk.append(np.c_[x@m.T+t,dirs,c][faces].reshape(-1,9))
    require(trunk and leaves,'Need an independent trunk')
    views=[]
    access=[]
    raw=bytearray()
    def view(data,kind=None):
        raw.extend(bytes((-len(raw))%4))
        desc=dict(buffer=0,byteOffset=len(raw),byteLength=len(data))
        if kind:desc['target']=kind
        views.append(desc)
        raw.extend(data)
        return len(views)-1
    def values(array,role):
        code=5123 if role=='indices' else 5121 if role=='COLOR_0' else 5126
        a=np.ascontiguousarray(array,dtype=TYPES[code])
        k='SCALAR' if a.ndim==1 else 'VEC'+str(a.shape[1])
        stamp=dict(bufferView=view(a.tobytes(),34963 if role=='indices' else 34962),
                   count=len(a),componentType=code,type=k)
        if role=='POSITION':stamp.update(min=a.min(0).tolist(),max=a.max(0).tolist())
        if code==5121:stamp['normalized']=True
        access.append(stamp)
        return len(access)-1
    batches=[]
    for j,parts in enumerate((trunk,leaves)):
        data,indices=np.unique(np.concatenate(parts).astype('<f4'),axis=0,return_inverse=True)
        require(len(data)<65536 and np.isfinite(data).all(),'Oversize or invalid tree')
        attr=dict(POSITION=values(data[:,:3],'POSITION'),NORMAL=values(data[:,3:6],'NORMAL'))
        if j:attr['TEXCOORD_0']=values(data[:,6:],'TEXCOORD_0')
        else:attr['COLOR_0']=values(np.rint(data[:,6:]*255),'COLOR_0')
        batches.append(dict(attributes=attr,indices=values(indices.ravel(),'indices'),material=j))
    texture=view(png)
    key=meta['key']+'-grove'
    g=dict(asset=dict(version='2.0',generator='Wushan · Xiyuan branch bake'),scene=0,
           scenes=[dict(nodes=[0])],nodes=[dict(mesh=0,name=key)],
           meshes=[dict(name=key,primitives=batches)],accessors=access,bufferViews=views,
           materials=[dict(name='Bark',doubleSided=True,pbrMetallicRoughness=dict(roughnessFactor=.89,metallicFactor=0)),
                      dict(name='Crown',alphaMode='MASK',alphaCutoff=0.38,doubleSided=True,
                           pbrMetallicRoughness=dict(baseColorTexture=dict(index=0),roughnessFactor=.76,metallicFactor=0))],
           images=[dict(mimeType='image/png',bufferView=texture)],textures=[dict(source=0,sampler=0)],
           samplers=[dict(magFilter=9729,minFilter=9987,wrapS=33071,wrapT=33071)],buffers=[dict(byteLength=len(raw))])
    data=block(g,bytes(raw))
    out=Mesh(data)
    trunk_faces=sum(len(s)//3 for s in trunk)
    triangles=sum(len(out.access(r['indices']))//3 for r in batches)
    require(triangles==trunk_faces+sum(c['uses'] for c in bases.values())*6,'Missing branch')
    meta.update(prototypes=bases,version=1,glb=key+'.glb',sha256=digest(data),bytes=len(data),
                draws=len(batches),lightTriangles=triangles,trunkTriangles=trunk_faces)
    return data


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('kit',type=Path)
    parser.add_argument('out',type=Path)
    a=parser.parse_args()
    jobs=[inputs(a.kit,key) for key in KEYS]
    cache={}
    result=[(bake(s,info,cache),info) for s,info in jobs]
    a.out.mkdir(parents=True)
    for data,info in result:
        (a.out/info['glb']).write_bytes(data)
        (a.out/(info['key']+'-grove.json')).write_text(json.dumps(info,indent=2,ensure_ascii=False)+'\n')
        print(info['key'],info['triangles'],'->',info['lightTriangles'],'faces,',info['bytes'],'bytes')
    print(len(cache),'branch families')


if __name__=='__main__':main()

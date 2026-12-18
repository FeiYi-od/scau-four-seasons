# SPDX-License-Identifier: MIT
"""Read metric site meshes and emit DS01 tiles for the R78 campus renderer."""
from pathlib import Path
import json
import numpy as np
import shapely as sh
import struct, gzip, hashlib
from greenery import greenery
from frontage import grade_apron

def fit(t, xyz):
    c,s=np.cos(t['angle']),np.sin(t['angle'])
    h=t['scale']
    matrix=np.array([[h*c,h*s,0],[-h*s,h*c,0],[0,0,1]])
    return xyz@matrix+t['translation']

def unfit(t, xyz):
    c,s=np.cos(t['angle']),np.sin(t['angle'])
    h=t['scale']
    return (xyz-t['translation'])@np.array([[c/h,-s/h,0],[s/h,c/h,0],[0,0,1]])

def polygon(xy):
    p=sh.Polygon(xy)
    if not p.is_valid:p=sh.make_valid(p)
    return p

def masks(layout,key,world=True):
    shapes=[]
    for xy in layout[key]:
        a=np.array(xy,float)
        if world:a=fit(layout['placement'],np.c_[a,np.zeros(len(a))])[:,:2]
        shapes.append(polygon(a))
    return sh.union_all(shapes)

def flat(geom):
    for part in sh.get_parts(sh.constrained_delaunay_triangles(geom)):
        tri=np.array(part.exterior.coords[:3])
        if not part.exterior.is_ccw:tri=tri[[0,2,1]]
        yield tri

def pieces(tris,rgb,kind=0):
    p=np.asarray(tris,float).reshape(-1,3,3)
    color=np.empty((len(p),3,4),'u1')
    color[:,:,:3]=rgb
    color[:,:,3]=kind
    return p,color

def prism(poly,top,bottom,rgb):
    assert top>bottom
    tris=[]
    for tri in flat(polygon(poly)):
        tris.extend((np.c_[tri,[top]*3],np.c_[tri[::-1],[bottom]*3]))
    for a,b in zip(poly,poly[1:]+poly[:1]):
        lo,hi=(*a,bottom),(*a,top)
        tris.extend(([lo,(*b,bottom),hi],[hi,(*b,bottom),(*b,top)]))
    return pieces(tris,rgb)

def area(p):
    return .5*np.linalg.norm(np.cross(p[:,1]-p[:,0],p[:,2]-p[:,0]),axis=1)

def rectcut(tris,colors,bounds):
    """Clip exhibition pavements in 3D, including triangles with vertical edges."""
    l,b,r,t=bounds
    lo,hi=tris.min(axis=1),tris.max(axis=1)
    inside=(lo[:,0]>=l)&(hi[:,0]<=r)&(lo[:,1]>=b)&(hi[:,1]<=t)
    cross=(hi[:,0]>=l)&(lo[:,0]<=r)&(hi[:,1]>=b)&(lo[:,1]<=t)&~inside
    new,attr=[],[]
    for vertices,c in zip(tris[cross],colors[cross]):
        poly=list(vertices)
        for axis,v,d in ((0,l,1),(1,b,1),(0,r,-1),(1,t,-1)):
            if not poly:break
            dst=[]
            for a,z in zip(poly[-1:]+poly[:-1],poly):
                left=(a[axis]-v)*d>=0
                if left!=((z[axis]-v)*d>=0):dst.append(a+(z-a)*((v-a[axis])/(z[axis]-a[axis])))
                if (z[axis]-v)*d>=0:dst.append(z)
            poly=dst
        for j in range(2,len(poly)):
            new.append([poly[0],poly[j-1],poly[j]])
            attr.append(c)
    if not new:return tris[inside],colors[inside]
    return np.concatenate([tris[inside],new]),np.concatenate([colors[inside],attr])


def guardrails(site):
    """Render the physical walls at the edge of the sunken Huashan landing."""
    if site['id']!='hs':
        return
    pieces_=[]
    posts=set()
    for w in site['walls']:
        if not w['id'].startswith('west.apron.side'):
            continue
        a,b=np.asarray(w['a']),np.asarray(w['b'])
        length=np.linalg.norm(b-a)
        v=(b-a)/length
        normal=np.array([-v[1],v[0]])
        foot=w['top']-.9
        def along(start,end,r,z0,z1,rgb):
            rect=[(start+normal*r).tolist(),(end+normal*r).tolist(),
                  (end-normal*r).tolist(),(start-normal*r).tolist()]
            pieces_.append(prism(rect,foot+z1,foot+z0,rgb))
        along(a,b,.068,-.055,.135,[165,158,143])
        along(a,b,.037,.84,.90,[64,84,79])
        along(a,b,.022,.444,.489,[78,98,92])
        for p in np.linspace(a,b,int(np.ceil(length/1.42))+1):
            k=tuple(np.round(p,4))
            if k in posts:
                continue
            posts.add(k)
            along(p-.031*v,p+.031*v,.032,.135,.84,[72,92,86])
    for points,colors in pieces_:
        yield points,colors,np.ones(len(points),bool)

def models(directory,site):
    """Area culling is for fittings only. Keep stairs, wayfinding, glazing and text."""
    key=site['id']
    objects=json.loads((directory/(key+'.json')).read_text())
    cache={}
    dataset=np.load(directory/(key+'.npz'))
    for name,group,index,matrix in objects:
        if name.startswith('主干与枝条 ·'):continue
        if key=='js' and ('架空单车' in name or '北入口' in name and '灯具' in name):continue
        if index not in cache:
            idx=str(index)
            p=dataset['p'+idx]
            k=dataset['k'+idx]
            col=np.empty((len(p),3,4),'u1')
            col[:,:,:3]=dataset['c'+idx][:,None,:]
            col[:,:,3]=k[:,None]
            if (k>=71).any():
                # Use 12 bits per UV component in the 24 bits otherwise used for paint.
                uv=dataset['uv'+idx][k>=71]>>4
                u,v=uv.transpose(2,0,1)
                col[k>=71,:,:3]=np.stack((u>>4,((u&15)<<4)|(v>>8),v&255),axis=-1)
            cache[index]=p,col
        p,col=cache[index]
        if not len(p):continue
        mat=np.array(matrix)
        p=p@mat[:3,:3].T+mat[:3,3]
        if key=='xy' and group.startswith('06  '):
            p,col=rectcut(p,col,(-13,-14,76,38))
            p,col,apron=grade_apron(site,p,col)
            if apron is not None:yield apron
        if key=='hs' and '场地_广场_' in name:
            p,col=rectcut(p,col,(78,0,104,29))
        if key=='hs' and '场地_西端台阶' in name:
            sel=((p[:,:,0]>=15.99)&(p[:,:,0]<=24.01)&(p[:,:,1]>=-.01)&(p[:,:,1]<=16.01)).all(axis=1)
            p,col=p[sel],col[sel]
        if key=='hs' and '场地_道路设施' in name:
            p,col=rectcut(p,col,(78,0,104,29))
        a=area(p)
        label=any(s in name for s in ('TXT_','招牌','外檐立体字','铭牌','标识','门牌'))
        stair=any(s in name for s in ('楼梯','台阶','踏步','梯段','折返梯','十三阶'))
        threshold={'js':.00064,'hs':.00210,'xy':.00079}[key]
        if '场地_绿化' in name:threshold=.008
        if '场地_内院' in name:threshold=.004
        if label:threshold=.00000001
        if stair:threshold=.00016
        k=col[:,0,3]
        heights=np.ptp(p[:,:,2],axis=1)
        span=np.ptp(p,axis=1).max(axis=1)
        fine=(a>=threshold)|(k>=70)
        # Tubular furniture feet and long slim handrail edges are not small
        # objects. Their *individual* triangles may have almost no area.
        fine|=(heights>.158)|(span>.43)
        if key=='xy' and any(v in name for v in ('桌','散座','座椅','卡座','椅')):
            fine|=(heights>.085)
        if key=='hs' and '衣物' in name:continue
        # Slabs and exterior walls stay in the always-available layer. Window
        # glass shares that layer so windows work even before fine geometry.
        base=(a>=.24)|((k==70)&(a>.025))
        structural=any(q in name for q in ('楼板','结构','楼层','内院','地面','庭院','树庭','走廊','露台层','门厅','楼面','餐厅','场地 ·','地坪','挑廊'))
        if structural:base|=(heights<.015)&(a>.034)
        if stair or '圆塔_1F_01_结构' in name:base|=a>=.024
        if label:base|=a>=.00001
        base&=k<71
        sel=(fine|base)&(a>.00000001)
        if sel.any():yield p[sel],col[sel],base[sel]
    dataset.close()
    yield from greenery(site)
    yield from guardrails(site)
    for f in site['floors']:
        build=f.get('build')
        if not build and f['id']=='front.step':build=dict(bottom=-.28,rgb=[172,170,158])
        if build:
            p,col=prism(f['poly'],f['z'],build['bottom'],build['rgb'])
            yield p,col,np.ones(len(p),bool)

def layer(src,site,extras):
    p,c,coarse=map(np.concatenate,zip(*models(src,site)))
    p=fit(site['placement'],p)
    if extras:
        x,y=map(np.concatenate,zip(*extras))
        p=np.concatenate((p,x))
        c=np.concatenate((c,y))
        coarse=np.r_[coarse,np.ones(len(x),bool)]
    return tiles(site['id'],p,c,coarse)

def road_layer(parts):
    p,c=map(np.concatenate,zip(*parts))
    base,=tiles('road',p,c,np.ones(len(p),bool))
    return base

def tiles(name,p,c,coarse):
    lo,hi=p.min((0,1)),p.max((0,1))
    center=(lo+hi)/2
    scale=np.maximum((hi-lo)/65530,.00005)
    q=np.rint((p-center)/scale).astype('<i2')
    # Compute normals on the quantized geometry. Reject triangles that collapsed.
    n=np.cross((q[:,1].astype(float)-q[:,0])*scale,(q[:,2].astype(float)-q[:,0])*scale)
    length=np.linalg.norm(n,axis=1)
    keep=length>1e-10
    packed=np.zeros((len(p),3,14),'u1')
    packed[:,:,:6]=q.view('u1').reshape(-1,3,6)
    packed[:,:,6:10]=c
    packed[:,:,10:13]=np.rint(127*n/np.maximum(length[:,None],1e-12)).astype('i1')[:,None,:].view('u1')
    middle=p.mean(axis=1)
    face=c[:,0,3]
    result=[]
    for isbase in [True,False]:
        mask=keep&(coarse==isbase)
        if not mask.any():continue
        step=42 if isbase else 19
        index=np.floor((middle-lo)/[step,step,16 if isbase else 9]).astype(int)
        group=index[:,0]*10000+index[:,1]*100+index[:,2]+np.where(face>=70,face.astype(int)-69,0)*10000000
        order=np.flatnonzero(mask)
        order=order[np.argsort(group[order],kind='stable')]
        counts=np.flatnonzero(np.diff(group[order])!=0)+1
        cells=[]
        for ids in np.split(order,counts):
            vs=p[ids].reshape(-1,3)
            ctr=(vs.max(0)+vs.min(0))*.5
            radius=np.linalg.norm(vs-ctr,axis=1).max()+.01
            mat=int(face[ids[0]])
            cells.append([int(3*len(ids)),0,*center,*scale,*ctr,radius,0,mat if mat>=70 else 0])
        result.append((cells,packed[order].reshape(-1,14)))
    assert np.linalg.norm(scale)*500<2.,'Recheck clipped bounds and units before releasing a coarse mesh'
    print(name,'base / detail',*[len(b)//3 for _,b in result], 'tiles',*[len(g) for g,_ in result],'error mm',round(np.linalg.norm(scale)*500,2),'bounds',lo.round(2),hi.round(2),flush=True)
    return result

def write(path,layers):
    cells,arrs=zip(*layers)
    header=json.dumps(sum(cells,[]),separators=(',',':'),allow_nan=False).encode('ascii')
    data=np.concatenate(arrs)
    assert len(data)<=3800000,(path,len(data)//3)
    raw=struct.pack('<4sI',b'DS01',len(header))+header+data.T.tobytes()
    body=gzip.compress(raw,compresslevel=7,mtime=0)
    path.write_bytes(body)
    print(path.name,len(body),'bytes',len(data)//3,'triangles',flush=True)
    return dict(bytes=len(body),triangles=len(data)//3,sha256=hashlib.sha256(body).hexdigest())

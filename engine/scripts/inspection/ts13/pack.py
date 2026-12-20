# SPDX-License-Identifier: GPL-3.0-only
"""Build a separate, instance-preserving GLB and campus preview pack from TS13."""
from pathlib import Path
from collections import defaultdict
from math import atan2, sin, cos, pi
import sys, json, struct, hashlib, gzip
import numpy as np

base=np.array([1013.32,-10.90,499.156])
yaw=atan2(-21.164,.082)
axis=np.array([[1,0,0],[0,0,1],[0,-1,0]])
def xyz(p):
    return axis@p-[0,6.13,0]
def site(x,y,z):
    return (base+[x*cos(yaw)-y*sin(yaw),z,-x*sin(yaw)-y*cos(yaw)]).round(5).tolist()
def compact(data):
    return json.dumps(data,ensure_ascii=False,allow_nan=False,separators=(',',':')).encode()
def align(data,pad=b'\0'):
    return data+pad*(-len(data)%4)

class GLB:
    def __init__(self):
        self.blocks=bytearray()
        self.doc=dict(asset=dict(version='2.0',generator='TS13 / S62.3 · 5aaecd1'),
            buffers=[],bufferViews=[],accessors=[],meshes=[],nodes=[],scene=0,scenes=[{'nodes':[]}],
            extensionsUsed=['EXT_mesh_gpu_instancing'],extensionsRequired=['EXT_mesh_gpu_instancing'],
            materials=[dict(name='TS13',doubleSided=True,pbrMetallicRoughness=dict(metallicFactor=.04,roughnessFactor=.67)),
                dict(name='TS13-glass',doubleSided=True,alphaMode='BLEND',
                    pbrMetallicRoughness=dict(baseColorFactor=[1,1,1,.16],metallicFactor=.13,roughnessFactor=.14)),
                dict(name='TS13-lamp',doubleSided=True,emissiveFactor=[.72,.61,.39],
                    pbrMetallicRoughness=dict(metallicFactor=.03,roughnessFactor=.39))])
    def accessor(self,data,component=5126,bounds=False):
        v=self.doc['bufferViews']
        a=self.doc['accessors']
        b=np.asarray(data,dtype={5126:'<f4',5125:'<u4',5123:'<u2',5121:'u1'}[component])
        item=dict(bufferView=len(v),count=len(b),componentType=component,
            type='SCALAR' if b.ndim==1 else 'VEC'+str(b.shape[1]))
        if component==5121:item['normalized']=True
        if bounds:item.update(min=b.min(axis=0).tolist(),max=b.max(axis=0).tolist())
        a.append(item)
        v.append(dict(buffer=0,byteOffset=len(self.blocks),byteLength=b.nbytes))
        self.blocks.extend(align(b.tobytes()))
        return len(a)-1
    def node(self,name,p,tri,color,material,instances=None):
        attrs=dict(POSITION=self.accessor(p,bounds=True),COLOR_0=self.accessor(color,5121))
        prim=dict(attributes=attrs,indices=self.accessor(tri.ravel(),5123 if len(p)<=65535 else 5125),material=material)
        n=dict(name=name,mesh=len(self.doc['meshes']))
        if instances:
            t,r=zip(*instances)
            inst=dict(TRANSLATION=self.accessor(t),ROTATION=self.accessor(r))
            n['extensions']={'EXT_mesh_gpu_instancing':dict(attributes=inst)}
        else:n['translation']=base.tolist()
        self.doc['meshes'].append(dict(primitives=[prim]))
        self.doc['scenes'][0]['nodes'].append(len(self.doc['nodes']))
        self.doc['nodes'].append(n)
    def finish(self):
        self.doc['buffers']=[dict(byteLength=len(self.blocks))]
        h=align(compact(self.doc),b' ')
        return struct.pack('<4sIII4s',b'glTF',2,len(h)+28+len(self.blocks),len(h),b'JSON')+h+\
            struct.pack('<I4s',len(self.blocks),b'BIN\0')+self.blocks

def reduce_mesh(src,step):
    """Cluster each prototype in its own frame. Never weld separate products.
    Keep the paint of the largest original triangle after edge collapse."""
    p,tri,m=src['p'],src['tri'],src['mat']
    key=np.rint(p/step).astype('i8')
    _,ix=np.unique((key[:,0]*65536+key[:,1])*65536+key[:,2],return_inverse=True)
    ix=ix.ravel()
    n=np.bincount(ix)
    v=np.stack([np.bincount(ix,weights=a)/n for a in p.T],axis=1)
    a,b,c=ix[tri].T
    valid=(a!=b)&(a!=c)&(b!=c)
    if not valid.any():
        return p,tri,m
    q=tri[valid];t=ix[q]
    aa,bb,cc=np.sort(t,axis=1).T
    area=np.cross(p[q[:,1]]-p[q[:,0]],p[q[:,2]]-p[q[:,0]])
    rank=np.argsort(-np.sum(area*area,axis=1),kind='stable')
    _,rows=np.unique(((aa*len(v)+bb)*len(v)+cc)[rank],return_index=True)
    out=rank[rows]
    return v,t[out],m[valid][out]

def encode(d,src):
    draw=GLB()
    palette=np.rint(np.clip([a['color'] for a in d['mats']],0,1)*255).astype('u1')
    palette[:,3]=255
    mode=np.array([1 if a['name'].endswith(('13透片','13亚克力','13橱窗')) else
        2 if a['name'].endswith('13乳罩') else 0 for a in d['mats']])
    bymesh=defaultdict(list)
    for ob in d['objects']:
        bymesh[ob['key']].append(ob)
    batches=defaultdict(list)
    unique=drawn=0
    for k,obs in bymesh.items():
        proto=d['meshes'][k]
        stock=json.loads(proto['stock']) if proto['stock'] else []
        label=obs[0]['group'].split('/ ')[1][:2]
        step=.041 if stock and stock[0]=='pack' else .018 if stock and stock[0]=='ts13-display' else \
             .022 if label in ('07','08','47') else .001 if label in ('01','02','03','05','32') else .008
        with np.load(src/(str(k)+'.npz')) as data:
            p,tri,m=reduce_mesh(data,step)
        repeated=len(obs)>=9
        for ob in obs:
            mat=np.array(ob.pop('matrix'))
            ob['_matrix']=mat
            ob.pop('props',None)
            ob['p']=xyz(mat[:3,3]).round(5).tolist()
            ob['yaw']=round(atan2(mat[1,0],mat[0,0]),7)
            if repeated:
                r=axis@mat[:3,:3]@axis.T
                assert np.allclose(r.T@r,np.eye(3),atol=.0001) and np.linalg.det(r)>0
                # Recover a unit quaternion from its rank-one outer product.
                a,b,c=np.diag(r)
                col=np.array([[1+a-b-c,r[0,1]+r[1,0],r[0,2]+r[2,0],r[2,1]-r[1,2]],
                    [0,1-a+b-c,r[1,2]+r[2,1],r[0,2]-r[2,0]],
                    [0,0,1-a-b+c,r[1,0]-r[0,1]],[0,0,0,1+a+b+c]])
                col+=np.triu(col,1).T
                q=col[np.diag(col).argmax()]
                ob['rotation']=(q/np.linalg.norm(q)).round(8).tolist()
        for style in np.unique(mode[m]):
            sel=mode[m]==style
            keys=tri[sel]*len(palette)+m[sel,None]
            u,f=np.unique(keys,return_inverse=True)
            f=f.reshape(-1,3);v=p[u//len(palette)];paint=palette[u%len(palette)]
            drawn+=len(f)*len(obs)
            if repeated:
                unique+=len(f)
                node=f'ts13_proto_{k}_{style}'
                inst=[]
                for j,ob in enumerate(obs):
                    inst.append((ob['p'],ob['rotation']))
                    ob.setdefault('draw',[]).append(dict(node=node,instance=j))
                draw.node(node,v@axis.T,f,paint,int(style),inst)
            else:
                # Static singletons share a draw and retain a per-object
                # primitive range for exact authoring queries.
                unique+=len(f)*len(obs)
                for ob in obs:
                    mat=ob['_matrix']
                    transformed=v@mat[:3,:3].T@axis.T+xyz(mat[:3,3])-base
                    batches[('store' if int(label)<30 else 'fixtures' if int(label)<41 else 'outside',int(style))].append(
                        (ob,transformed,f,paint))
    for (group,style),parts in batches.items():
        node=f'ts13_{group}_{style}'
        pv,faces,colors=[],[],[]
        start=vertex=0
        for o,v,f,c in parts:
            pv.append(v);faces.append(f+vertex);colors.append(c)
            o.setdefault('draw',[]).append(dict(node=node,firstFace=start,faces=len(f)))
            start+=len(f);vertex+=len(v)
        draw.node(node,np.vstack(pv),np.vstack(faces),np.vstack(colors),style)
    for ob in d['objects']:ob.pop('_matrix',None)
    return draw.finish(),dict(nodes=len(draw.doc['nodes']),stored=unique,drawn=drawn)

def author(d):
    entities=[dict(id='ts13.shell',name='西亚兴安 · 入口、内装和外摆',p=[0,0,0],
                   view=dict(kind='model',asset='ts13'))]
    def box(key,name,x,u,top,w,l,depth,material='solid'):
        entities.append(dict(id='ts13.'+key,name=name,p=site(x,u,top-depth/2),yaw=round(yaw,7),
            body=dict(mode='fixed',shape='box',size=[round(a,5) for a in (w,depth,l)],surface=material)))
    # Original local measurements from shop.py and shop_space.py. No new
    # visible slab is added beneath the existing exterior or its steps.
    box('step1','下阶',-.455,-2.816,-.321,7.178,.32,.19,'stone')
    box('step2','上阶',-.455,-2.496,-.176,7.178,.32,.33,'stone')
    box('apron','门厅',-.455,1.389,-.021,7.19,7.45,.5,'stone')
    for i,(a,b) in enumerate([(-10.544,-4.05),(3.14,10.544)]):
        box('patio'+str(i),'木平台',(a+b)/2,1.419,-.020,b-a,7.39,.49,'wood')
    box('floor','店内地砖',0,10.788,0,20.926,11.328,.49,'stone')
    box('back','后墙',0,16.398,3.442,20.838,.117,3.46)
    for i,s in enumerate((-1,1)):
        box('side'+str(i),'侧墙',s*7.313,11.205,3.417,.11,10.462,3.421)
    for i,(a,b) in enumerate([(-10.387,-2.11),(1.903,10.387)]):
        box('front'+str(i),'窗墙',(a+b)/2,5.254,3.32,b-a,.272,3.346,'glass')
    for i,(name,x0,x1,z0,z1,height) in enumerate(d['zones']):
        # Real chair and table transforms replace the much larger keep-clear
        # zones recorded for pulling chairs out from under the tables.
        if name in ('外摆桌组','靠窗高脚座'):continue
        box('zone'+str(i),name,(x0+x1)/2,(z0+z1)/2,height,x1-x0,z1-z0,height+.02)
    for o in d['objects']:
        name=o['name']
        kind='stool' if '高脚座' in name else 'chair' if '钢椅' in name else 'table' if '灰面桌' in name else None
        if not kind:continue
        w,ht,l={'chair':(.425,.436,.43),'stool':(.375,.739,.351),'table':(1.318,.779,.764)}[kind]
        x,y,z=o['p'];angle=o['yaw'];node=o['draw'][0]
        key='ts13.'+kind+str(sum(e['id'].startswith('ts13.'+kind) for e in entities)+1)
        item=dict(id=key,name=name,p=[x,round(y+ht/2,5),z],yaw=angle,
            body=dict(mode='fixed',shape='box',size=[w,ht,l],surface='metal'))
        if kind!='table':
            ref=node['node']+'#'+str(node['instance']) if 'instance' in node else None
            slot=dict(id='seat',at=[0,ht/2,0],height=ht,depth=l,yaw=pi if kind=='chair' else 0)
            if ref:slot['source']=ref
            item['seat']=dict(slots=[slot])
        o['host']=key
        entities.append(item)
    for key,name,x,u,y in [('entry','超市门厅',.883,.32,-.021),('aisle','超市主通道',.883,7.4,0)]:
        entities.append(dict(id='ts13.'+key,name=name,p=site(x,u,y+.005),anchor=dict(target=site(x,u+4,1.53),travel=True)))
    return dict(schema=1,id='ts13',map='campus',title='泰山 13 栋 · 西亚兴安复原预览',
                requires=['campus.world'],models={'ts13':'models/ts13.glb.gz'},entities=entities)

def main(src,dst):
    d=json.loads((src/'index.json').read_bytes())
    data,stats=encode(d,src)
    zipped=gzip.compress(data,compresslevel=5,mtime=0)
    pack=author(d)
    stats.update(bytes=len(zipped),sha256=hashlib.sha256(zipped).hexdigest(),entities=len(pack['entities']),
        seats=sum('seat' in e for e in pack['entities']))
    if stats['seats']!=43 or len(d['zones'])!=54 or d['report']['stockUnits']!=8694:raise ValueError('changed upstream')
    dst.mkdir(parents=True,exist_ok=False)
    for file,buf in [('public/models/ts13.glb.gz',zipped),('content/packs/ts13.json',compact(pack)),
                     ('source.json',compact(dict(schema=1,source='5aaecd112ef3d753dd4d32399678cfb34f0198be',
                        site='ts-shop-13',plot='205502524',export=stats,**d)))]:
        path=dst/file
        path.parent.mkdir(parents=True,exist_ok=True)
        path.write_bytes(buf)
    print(json.dumps(stats))

if __name__=='__main__':main(*map(Path,sys.argv[1:]))

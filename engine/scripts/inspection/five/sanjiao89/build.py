# SPDX-License-Identifier: GPL-3.0-only
"""#89. Place the intact kiosk on the installed hill. All dimensions in metres."""
from pathlib import Path
import numpy as np, sys, json, gzip
from math import sin, cos, radians
P = np.array([-286.02118,1.,94.24030])
A = radians(-88.404)
R = np.array([[cos(A),-sin(A),0],[0,0,1],[-sin(A),-cos(A),0]])
def world(local):
    return np.asarray(local)@R.T+P

class Ground:
    def __init__(self, samples):
        self.cells = np.array(samples['cells'])
        a,b,c = np.array(samples['facets']).reshape(-1,3,3).transpose(1,0,2)
        self.a,self.b,self.c = a,b-a,c-a
        self.tree=next(np.array(t)[[1,3]] for t in samples['roots'] if t[0]==5667)

    def heights(self,u,w):
        x,_,z=world((u,w,0))
        i,j=(x+291)*20,(z-88)*20
        a,b,c=self.a,self.b,self.c
        k,l=int(i),int(j)
        y=np.array([1-j+l,j-l])@self.cells[l:l+2,k:k+2]@np.array([1-i+k,i-k])
        den=b[:,0]*c[:,2]-b[:,2]*c[:,0]
        dx,dz=x-a[:,0],z-a[:,2]
        f,g=(dx*c[:,2]-dz*c[:,0])/den,(dz*b[:,0]-dx*b[:,2])/den
        keep=(f>=-1e-6)&(g>=-1e-6)&(f+g<=1.000001)
        return y,(a[:,1]+f*b[:,1]+g*c[:,1])[keep].max(initial=-2.)

    def check_tread(self,u,w,q,y):
        # Stop for a new survey if a future planting or grade revision
        # intersects a tread. Keep clearance in both independent sources.
        xz=np.array([[x,s] for x in np.linspace(u,5,105) for s in np.linspace(w,q,18)])
        gap=y-np.max([self.heights(x,s) for x,s in xz],axis=0)
        at=world(np.c_[xz,np.zeros(len(xz))])[:,[0,2]]
        radius=np.linalg.norm(at-self.tree,axis=1).min()
        assert min(gap)>.01 and radius>.45,(u,w,q,y,gap,radius)

sys.path.insert(0,str(Path(__file__).resolve().parents[2]/'ts13'))
from pack import GLB,compact

# South end gets seven treads; the high north edge needs just one.
# Each station gives the north end of its tread and world elevation.
levels=[(-5,1.),(-5,.888),(-1.75,.754),(-.46,.623),
        (1.95,.501),(1.95,.389),(3,.271),(4.15,.145)]
labels=['','base','timber','windows','lightbox','tiles','awning','tools','furniture','parts','landing']


def assemble(samples):
    ground=Ground(samples)
    site=dict(key='sanjiao89',title='三角市便民服务站',p=P.tolist(),
        entry=np.round(samples['road'][-1],5).tolist(),road=np.round(samples['road'],5).tolist(),
        target=world([2.51,-.107,2.404]).round(5).tolist(),
        walls=[],support=[],trees=[],physical=[],render=[])
    faces=[]
    paint=[]

    def panel(a,b,c,d,*,layer=None,color=None):
        t=np.array([[a,b,c],[a,c,d]])
        if layer:
            site[layer].extend(world(t).reshape(-1,9).round(5).tolist())
        if color:
            faces.extend(t)
            paint.extend([[color]*3]*2)

    def floor(u,v,w,q,z,color=None):
        panel((u,w,z),(v,w,z),(v,q,z),(u,q,z),layer='support',color=color)

    def wall(a,b,bottom,top):
        panel((*a,bottom),(*b,bottom),(*b,top),(*a,top),layer='walls')

    def block(u,v,w,q,z,base=0.):
        loop=[(u,w),(v,w),(v,q),(u,q),(u,w)]
        for a,b in zip(loop,loop[1:]):
            wall(a,b,base,z)

    riser=(.285,.267,.23)
    concrete=(.406,.38,.328)

    def edge(a,b,z,lower=None):
        if a==b:
            return
        if lower is not None:
            panel((*a,lower),(*b,lower),(*b,z),(*a,z),color=riser)
            return
        # Follow *both* rendered and physical surfaces at the perimeter.
        n=int(np.ceil(np.linalg.norm(np.subtract(b,a))/.18))
        xy=np.linspace(a,b,n+1)
        foot=[min(ground.heights(*v))-.06-P[1] for v in xy]
        assert min(foot)>-1.5 and max(foot)<z
        for p,q,h,k in zip(xy,xy[1:],foot,foot[1:]):
            panel((*p,h),(*q,k),(*q,z),(*p,z),color=riser)

    # One top per step. Do not stack solid boxes with coincident back faces.
    for i,(u,y) in enumerate(levels):
        z=y-P[1]
        w=-2.30-.28*i
        q=w+.28 if i else -.14
        ground.check_tread(u,w,q,y)
        floor(u,5,w,q,z,concrete)
        if i+1<len(levels):
            t,s=levels[i+1]
            edge((u,w),(t,w),z)
            edge((t,w),(5,w),z,s-P[1])
        else:
            edge((u,w),(5,w),z)
        edge((5,w),(5,q),z)
        edge((u,q),(u,w),z)
        if i<=4:
            wall((5,w),(5,q),-1.10,z)
        if i==0:
            edge((5,q),(4.934,q),z)
            edge((-4.934,q),(-5,q),z)
            wall((u,q),(u,w),-.62,z)
    for a,b in [((4.934,-.14),(4.934,3.085)),((4.934,3.085),(-4.934,3.085)),
                ((-4.934,3.085),(-4.934,-.14))]:
        edge(a,b,.004)
    # Closed north shop, original timber sill and open repair bay.
    floor(-1.2295,-.1245,-.364,-.14,.098)
    floor(.095,4.925,-.214,-.1415,.15)
    floor(.105,4.915,-.1415,.0055,.206)
    floor(.105,4.915,.0055,3.04,.193)
    wall((-4.92,-.072),(.125,-.072),-.54,2.64)
    wall((-4.92,3.04),(4.92,3.04),-.54,2.64)
    for u in (-4.92,4.92,.125):
        wall((u,-.072),(u,3.04),-.70,2.64)
    wall((2.26,.025),(2.26,2.535),.193,2.41)
    block(2.488,4.372,1.216,1.916,.992,.193)  # workbench
    block(.248,1.073,.10,.82,1.85,.193)
    block(1.395,2.191,.18,.926,1.753,.193)
    block(4.208,4.726,.10,.82,1.85,.193)
    for x,w in [(.79,-2.03),(4.738,-1.792)]:
        block(x-.07,x+.07,w-.07,w+.07,1.96)
    for x,w,r,h in [(.281,-1.803,.22,.70),(.354,-1.204,.16,.37),
                    (.856,-1.106,.22,.46),(1.988,-.451,.21,.23),
                    (3.587,-.575,.16,.37),(4.309,-.517,.17,.40)]:
        block(x-r,x+r,w-r,w+r,h)
    block(3.258,3.602,.694,1.002,.59,.193)
    block(4.41,4.93,-2.18,-1.55,.76)

    # Main roof and the intersecting gable. The two planes intersect at
    # w=-.24+1.76*peak(u), so the crossover is a shared support edge.
    eave,crest=2.706,3.202
    floorline=-.24
    panel((-5.112,1.52,crest),(5.112,1.52,crest),
          (5.112,3.28,eave),(-5.112,3.28,eave),layer='support')
    for a,b in [(-5.112,-4.43),(-2.55,5.112)]:
        panel((a,floorline,eave),(b,floorline,eave),
              (b,1.52,crest),(a,1.52,crest),layer='support')
    north=(-4.43,floorline,eave)
    south=(-2.55,floorline,eave)
    high=(-3.49,1.52,crest)
    tip=(-3.49,floorline,crest)
    for tri in [(north,tip,high),(tip,south,high),(north,high,(-4.43,1.52,crest)),
                (high,south,(-2.55,1.52,crest))]:
        site['support'].append(world(tri).round(5).ravel().tolist())
    return site,np.array(faces),np.array(paint)


def encode(kiosk,site,steps,paint):
    glb=GLB()
    doc=glb.doc
    del doc['extensionsUsed'],doc['extensionsRequired']
    doc['asset']['generator']='Sanjiao service / #89'
    doc['materials']=[]
    positions=[]
    for i,(name,metal,rough) in enumerate([('wood',0,.78),('glass',.08,.21),
                                          ('steel',.58,.43),('stone',0,.88)]):
        mat=dict(name='sanjiao89-'+name,doubleSided=True,
                 pbrMetallicRoughness=dict(metallicFactor=metal,roughnessFactor=rough))
        if i==1:
            mat['alphaMode']='BLEND'
            mat['pbrMetallicRoughness']['baseColorFactor']=[1,1,1,.46]
        doc['materials'].append(mat)
        if i==3:
            p,rgb,g=steps,paint,np.full(len(steps),10)
        else:
            ix=kiosk['kind']==i
            p,rgb,g=(kiosk[key][ix] for key in ('p','rgb','group'))
        # Quantize after rotating. Match colours at shared points, but do
        # not weld painted edges or the relief lettering across materials.
        xyz=np.rint((p.reshape(-1,3)@R.T)*10000).astype('i4')
        color=np.rint(255*np.clip(rgb.reshape(-1,3),0,1)).astype('u1')
        _,order,inv=np.unique(np.c_[xyz,color],axis=0,return_index=True,return_inverse=True)
        sort=np.argsort(order)
        ids=order[sort]
        v=xyz[ids].astype('f8')/10000
        rgba=np.column_stack([color[ids],np.full(len(ids),255,'u1')])
        tri=np.argsort(sort)[inv.ravel()].reshape(-1,3)
        a,b,c=v[tri].transpose(1,0,2)
        good=np.flatnonzero(np.linalg.norm(np.cross(b-a,c-a),axis=1)>1e-10)
        _,keep=np.unique(np.sort(tri[good],axis=1),axis=0,return_index=True)
        valid=good[np.sort(keep)]
        tri,g=tri[valid],g[valid]
        assert np.all(np.diff(g.astype(int))>=0)
        spans=[]
        for group in np.unique(g):
            rows=np.flatnonzero(g==group)
            spans.append([int(rows[0]),len(rows),'sanjiao89.'+labels[group]+'-'+name])
        glb.node('sanjiao89-'+name,v,tri,rgba,i)
        node=doc['nodes'][-1]
        del node['translation']
        node['extras']=dict(sourceSpans=spans)
        positions.append(v)
        print(name,len(v),'vertices',len(tri),'triangles',len(spans),'spans')
    xz=np.concatenate(positions)[:,[0,2]]+P[[0,2]]
    site['bounds']=(np.r_[np.floor(xz.min(0)*1000),np.ceil(xz.max(0)*1000)]/1000).tolist()
    return gzip.compress(glb.finish(),9,mtime=0)


if __name__=='__main__':
    archive,survey,out=map(Path,sys.argv[1:])
    out.mkdir(exist_ok=True)
    data=json.loads(survey.read_bytes())
    site,steps,paint=assemble(data)
    blob=encode(np.load(archive),site,steps,paint)
    print('gzip',len(blob),'bounds',site['bounds'],'entry',site['entry'],'target',site['target'])
    a,b,c=np.array(site['support']).reshape(-1,3,3).transpose(1,0,2)
    assert np.all(np.cross(b-a,c-a)[:,1]>0)
    assert site['bounds'][0]>-291.674318 and site['bounds'][1]>87.25
    (out/'site.json').write_bytes(compact(site)+b'\n')
    (out/'sanjiao89.glb.gz').write_bytes(blob)

# SPDX-License-Identifier: MIT
"""Rejoin the unflattened contour, existing streets and the two stair courses.
All heights use metres relative to the existing Wushan datum. The old sports
slab remains continuous underneath, including outside this relief envelope.
"""
import numpy as np
from scipy.ndimage import gaussian_filter
import hashlib,json,gzip

from authored import Part, normals,linear
from corridor import description,landing
from common import SURVEY,DEST,DATUM,field,sample
from inspection.shells import unpack

RES=.5
X0,Z0,X1,Z1=82,426,181,474
GATE=(158.085,435.668)
V=np.array([46.991,-35.561])
V/=np.linalg.norm(V)
U=np.array([-V[1],V[0]])


def mask(a):
    t=np.clip(a,0,1)
    return t*t*(3-2*t)


def paint(a,b,t):
    return a+(b-a)*t


def oneway(x,z,path):
    best=np.full(x.shape,1.e8)
    coord=np.zeros_like(x)
    offset=0.
    for a,b in zip(path,path[1:]):
        dx,dz=b[0]-a[0],b[1]-a[1]
        length=np.hypot(dx,dz)
        along=np.clip(((x-a[0])*dx+(z-a[1])*dz)/length,0,length)
        d=np.hypot(x-a[0]-along*dx/length,z-a[1]-along*dz/length)
        coord=np.where(d<best,offset+along,coord)
        best=np.minimum(best,d)
        offset+=length
    return best,coord


def herbarium(ly,lx=0):
    return [float(c) for c in GATE+ly*V+lx*U]


def valid_inputs(model):
    if hashlib.sha256((SURVEY/'height.f32').read_bytes()).hexdigest()!='e63d980d3105579a615f3ecd364f75cc920178676487e58fbb67937ffd00ecd2':
        raise ValueError('Re-evaluate park contour for changed survey')
    if hashlib.sha256((model/'steps.npz').read_bytes()).hexdigest()!='5e60742ab87c69b9521bfcc9f033cb504f39b094ceb44f8b074ad3b46bd6b072':
        raise ValueError('Re-evaluate park stairway')
    doc,_=unpack(gzip.decompress((DEST/'navigation.bin.gz').read_bytes()))
    ways={int(r[0].split('.')[0]):r[4] for r in doc['roads'] if r[0].endswith('.0')}
    if np.linalg.norm(np.array(ways[854396418][-1])-GATE)>.01:
        raise ValueError('Arboretum gate moved')
    return ways


def return_flight(model):
    rows=json.loads((model/'steps.json').read_bytes())
    start=0
    for road,_,count in rows:
        if str(road)=='853584769':
            break
        start+=count
    if (start,count)!=(42,11):
        raise ValueError('Changed survey order')
    with np.load(model/'steps.npz') as data:
        p=data['p'].reshape(-1,8,3)[start:start+count].astype('f8')[:,:,[0,2,1]]
        p[:,:,1]-=DATUM
        p[:,:,2]*=-1
        t=data['t'].reshape(-1,12,3)[start:start+count]%8
        v=p[np.arange(count)[:,None,None],t].reshape(-1,3,3)
    if np.max(abs(p[:,4:,0].mean(1)-124.22))>.08:raise ValueError('Different survey course')
    return Part('way.853584769.return','步道 · 上山条石',v,normals(v),np.tile(linear([185,179,158]),(len(v),1)))


class Ridge:
    def __init__(self,model):
        roads=self.ways=valid_inputs(model)
        self.step=return_flight(model)
        # Restore only the site's cut-through slopes. Keep all crossing
        # elevations outside the envelope, including the sports hall plaza.
        z,x=np.mgrid[Z0:Z1+RES:RES,X0:X1+RES:RES]
        self.x,self.z=x,z
        current=sample(x,z)
        natural=sample(x,z,field('height',False))
        y=gaussian_filter(natural,.93)
        self.street=description(self)
        # This district continues across the tile edge. The last bend in
        # the garden is not the end of the road or a circular cul-de-sac.
        main=self.street['line']
        dMain,sMain=oneway(x,z,main)
        sMain-=np.linalg.norm(np.subtract(main[0],main[1]))
        entry=roads[854396418]+roads[854396419][1:2]
        dGate,sGate=oneway(x,z,entry)
        dBack,sBack=oneway(x,z,[[99.05,447.3],[99.07,445.85],roads[856024877][-1]])
        dLower,sLower=oneway(x,z,roads[856024876])
        dReturn,sReturn=oneway(x,z,roads[853584769])
        # A common longitudinal profile for both branches at the fork. Blend
        # only the verges, never deform stairs, wall joints or whole models.
        ridge=np.interp(x,[80,91,96.31,105,119,137.93,148,161,169.47,181],
                          [4.37,3.40,3.07,2.78,2.15,2.02,2.29,2.65,2.81,2.97])
        y=paint(y,ridge,mask((7-dMain)/3.1))
        dx,dz=x-GATE[0],z-GATE[1]
        lx,ly=dx*U[0]+dz*U[1],dx*V[0]+dz*V[1]
        ramp=np.where(ly<0,3.598+.0645*ly,3.598+.066*ly)
        verge=mask((np.abs(lx)-2.5)/1.1)*mask((ly+.9)/1.8)
        slope=ramp-.181*verge
        y=paint(y,slope,mask((9.2-np.abs(lx))/2.1)*mask((ly+26.8)/4.8)*mask((19.5-ly)/5.5))
        # Each support touches the stone at the gate's surveyed elevation.
        # The east wing has three 80 mm risers outside the main road.
        front=mask((lx-4.5)/1.2)*mask((10.2-lx)/1.3)*mask((ly+4)/1.7)*mask((.78-ly)/.85)
        y=paint(y,3.506+.16*np.clip(ly,-1.84,-.26),front)
        # Maintain the pre-existing north footway from the top step down to
        # its junction. This is the same 2.3 m surveyed path, not a teleport.
        back=np.interp(z,[437,438.42,442,446.51,447.5],[3.10,3.07,2.79,2.53,2.49])
        y=paint(y,back,mask((2.45-dBack)/1.18))
        # Original terrace skirt around the embedded hexagonal foundation.
        y=paint(y,2.43-.06*(z-450),mask((6.2-np.hypot(x-99,z-450.4))/2.4))
        y=paint(y,back,mask((2.29-dBack)/.88))
        # The substrate sits below the original step nosings. Actual movement
        # and shadows are carried by the separately imported upper faces.
        stair=np.interp(z,[452.9,453.5,464.32,465.10,469.9],[2.43,2.46,.37,.45,.10])
        shoulder=np.interp(z,[453,455,463.5,465.1],[.08,.13,.18,.0])
        centre=99-.011*(z-450.4)
        stair-=mask((np.abs(x-centre)-.9)/1.6)*shoulder
        y=paint(y,stair,mask((4.1-np.abs(x-centre))/2.57)*mask((z-452.8)/.71)*mask((470-z)/.75))
        # Keep adjacent land below the stone and the rear steps.
        y=np.where((np.abs(x-centre)<1.62)&(z>=453.5)&(z<=465),np.minimum(y,stair),y)
        y=np.where((np.abs(x-99)<1.55)&(z>=446.5)&(z<=447.5),np.minimum(y,2.535),y)
        right=np.interp(z,[449.6,455.65,457.2,460.4,466.5,469.95,473.6],
                         [2.02,1.76,1.54,1.36,.91,.64,.1])
        right=np.where(z<=455.65,1.75+.27*(455.65-z)/6.05,right)
        y=paint(y,right,mask((3.4-dReturn)/1.9)*mask((z-449.6)/3.4))
        for w in self.step.surfaces():
            x0,level,z0=w.min(0);x1,_,z1=w.max(0)
            y=np.where((x>x0-.30)&(x<x1+.30)&(z>z0-.28)&(z<z1+.28),np.minimum(y,level-.033),y)
        # Avoid a lip at the sharp perimeter of the arena plateau.
        limit=466.3+7.55*mask((14.5-np.abs(x-124.2))/11.6)+4.0*mask((8-np.abs(x-99))/4.6)
        limit=np.maximum(limit,465.+4.6*mask((x-135)/36))
        blend=mask((x-X0)/9.5)*mask((X1-x)/10.5)*mask((z-Z0)/5.4)*mask((limit-z)/10.9)
        # The two footways have their own transition length to the plaza.
        blend=np.maximum(blend,mask((5-dLower)/2.9)*mask((470.1-z)/4.25))
        blend=np.maximum(blend,mask((5-dReturn)/2.7)*mask((473.65-z)/3.18))
        shoulder=mask((8-np.abs(lx))/3.4)*mask((ly+26)/8)*mask((20-ly)/8)*mask((z-Z0)/4)
        blend=np.maximum(blend,shoulder)
        y=paint(current-.075,y,blend)
        # Clip to deposited material. Each boundary is buried in the current
        # surface, even when the terrain field extends beyond a render page.
        y=np.maximum(current-.075,y)
        # Retain the two occupied pockets on the level forecourt. The skirt
        # curves around the existing perimeter bench and parking strip.
        plaza=mask((x-90)/1.6)*mask((111.6-x)/1.7)*mask((z-459.45)/3.94)
        edge=mask((np.abs(x-centre)-1.28)/.96)
        y=paint(y,current-.075,plaza*edge)
        for px,pz,w,d in ((102.9,466.35,1.8,1.65),(109.9,461.52,2.15,1.36),(96.85,467.9,.33,1.50)):
            e=np.hypot(np.maximum(0,np.abs(x-px)-w),np.maximum(0,np.abs(z-pz)-d))
            y=paint(current-.075,y,mask(e/(3.6 if px>108 else 1.55)))
        y=paint(y,current-.075,mask((z-464.4)/.93)*mask((4.4-np.abs(x-centre))/1.9))
        self.height=landing(self,dMain,y)
        self.base=current
        self.distances=[dMain,dGate,dLower,dBack,dReturn]
        self.stations=[sMain,sGate,sLower,sBack,sReturn]
        self.local=lx,ly
        self.generate()

    def sample(self,x,z):
        a=(np.array(x)-X0)/RES;b=(np.array(z)-Z0)/RES
        i=np.clip(np.floor(a).astype(int),0,self.x.shape[1]-2)
        j=np.clip(np.floor(b).astype(int),0,self.x.shape[0]-2)
        y=self.height
        v,w,q,r=y[j,i],y[j,i+1],y[j+1,i],y[j+1,i+1]
        u,t=a-i,b-j
        return v+(w-v)*u+(q-v)*t+(v-w-q+r)*np.maximum(0,u+t-1)

    def generate(self):
        x,z,y=self.x,self.z,self.height
        rng=np.random.default_rng(81023)
        # Spectral variation is tied to position, so a page reload and
        # repeated exports have the same turf tone and aggregate flecks.
        noise=gaussian_filter(rng.standard_normal(x.shape),1.6)*.30+.06*rng.standard_normal(x.shape)
        base=linear([100,131,68])*(1+noise[:,:,None])
        for d,u,width,color in zip(self.distances,self.stations,[3.6,2.52,1.27,1.14,1.28],
                                   [[126,126,119],[189,182,161],[192,186,165],[180,175,154],[194,187,173]]):
            q=linear(color)*(1+.045*np.sin(u*3.1)+noise*.29)[:,:,None]
            base=paint(base,q,mask((width+.24-d)/.47)[:,:,None])
        # Contact and render share precisely the same diagonal.
        cols=x.shape[1]
        index=np.arange(x.size).reshape(x.shape)[:-1,:-1].ravel()
        ids=(index[:,None,None]+np.array([[0,cols,1],[cols,cols+1,1]])).reshape(-1,3)
        v=np.stack([x,y,z],2).reshape(-1,3)
        ids=ids[(y-self.base).ravel()[ids].max(1)>-.063]
        self.triangles=v[ids]
        gz,gx=np.gradient(y,RES)
        normals=np.stack([-gx,np.ones_like(gx),-gz],2)
        normals/=np.linalg.norm(normals,axis=2)[:,:,None]
        self.normals=normals.reshape(-1,3)[ids]
        self.rgb=base.reshape(-1,3)[ids]

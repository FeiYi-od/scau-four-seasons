# SPDX-License-Identifier: MIT
"""Grade the last four metres of the Xiyuan entry. Leave the campus road intact."""
import numpy as np

# Measured limits of street.forecourt. The short northern return follows its
# oblique edge. The planter sits on this surface, not down on the old road.
_X0, _X1, _Y0, _Y1 = 72., 76., -.308, 28.672
_STEPS=58
_Y=np.linspace(_Y0,_Y1,_STEPS+1)

def _basis(site):
    pl=site['placement']
    c,s=np.cos(pl['angle']),np.sin(pl['angle'])
    r=np.array([[c,s,0],[-s,c,0],[0.,0.,1.]])
    return np.asarray(pl['translation']),np.array([pl['scale'],pl['scale'],1.]),r

def _survey(path,site,ys):
    """Render heights come from the actual post-grade road faces. Their 0.5 m
    motion map is deliberately a few centimetres above the grass in this area."""
    origin,scale,rot=_basis(site)
    grid=np.fromfile(path/'heights-1.bin','<f').reshape(-1,3)
    labels=grid[:,:2].min(axis=0)
    H=grid[:,2].reshape(-1,len(np.unique(grid[:,1])))
    L=np.c_[np.full(len(ys),_X1+.002),ys,np.zeros(len(ys))]
    xy=(origin+(L*scale)@rot)[:,:2]
    uv=2*(xy-labels);i,j=np.floor(uv).astype(int).T;u,v=(uv-np.floor(uv)).T
    actor=(1-v)*((1-u)*H[i,j]+u*H[i+1,j])+v*((1-u)*H[i,j+1]+u*H[i+1,j+1])-origin[2]
    raw=np.fromfile(path/'ground.bin','<f').reshape(-1,15)
    p=raw[np.isin(raw[:,13],[0,4,5]),1:10].reshape(-1,3,3).astype(float)
    p=(p-origin)@rot.T/scale
    lo,hi=p.min(1),p.max(1)
    p=p[(lo[:,0]<=_X1+.002)&(hi[:,0]>=_X1+.002)&(hi[:,1]>=ys[0])&(lo[:,1]<=ys[-1])]
    a,b,c=p.transpose(1,0,2);b=b-a;c=c-a
    det=b[:,0]*c[:,1]-c[:,0]*b[:,1]
    det[abs(det)<1.e-9]=np.nan
    dx=_X1+.002-a[:,0];dy=ys[:,None]-a[:,1]
    i=(dx*c[:,1]-dy*c[:,0])/det;j=(dy*b[:,0]-dx*b[:,1])/det
    z=a[:,2]+b[:,2]*i+c[:,2]*j
    ok=(i>=-1e-6)&(j>=-1e-6)&(i+j<=1.000001)&(abs(z-actor[:,None])<.18)
    ground=np.where(ok,z,-np.inf).max(axis=1)
    if not np.isfinite(ground).all():raise ValueError('Missing Xiyuan road edge in the final survey')
    return ground,actor

def prepare_frontage(path,site):
    """Call once during the ground cut. Returns world-space base geometry.
    The graded strips and corners inherit travel permissions from the forecourt."""
    if site['id']!='xy':return []
    ys=_Y
    road,actor=_survey(path,site,ys)
    z=np.maximum(road+.010,actor)
    site['_apron']=z.tolist()
    base=next(f for f in site['floors'] if f['id']=='street.forecourt')
    ramps=site['ramps']
    ramps[:]=[r for r in ramps if not r['id'].startswith('apron.tie.')]
    for n,(a,b) in enumerate(zip(_Y,_Y[1:])):
        y=round((a+b)*.5,5)
        h=round(.003+(z[n]+z[n+1])*.5,5)
        ramps.append(dict(id=f'apron.tie.{n}',a=[_X0,y,.003],b=[_X1,y,h],width=round(b-a,6),ride=base.get('ride',False)))
    # The two corners end on oblique edges. Follow the exact original boundary.
    # Equal-height strips keep the contact within 14 mm of the paving at each tip.
    # A rectangular ramp into either corner would block part of the bike lane.
    floors=site['floors']
    floors[:]=[f for f in floors if not f['id'].startswith('apron.tip.')]
    boundary=np.asarray(base['poly'])
    for side,limit,dz in (('n',_Y1,z[-1]),('s',_Y0,z[0])):
        right=int(np.argmin(np.linalg.norm(boundary-[_X1,limit],axis=1)))
        direction=-1 if side=='n' else 1
        edge=boundary[(right+direction*np.arange(len(boundary)))%len(boundary)]
        edge=edge[:np.flatnonzero(edge[:,0]<=_X0)[0]+1]
        edge=edge[edge[:,0].argsort()]
        xy=edge[:,0],edge[:,1]
        def ordinate(x):
            return round(float(np.interp(x,*xy)),6) if x<_X1 else limit
        internal=edge[(edge[:,0]>_X0)&(edge[:,0]<_X1)]
        cover=[[_X0,limit],[_X1,limit],*internal[::-1].tolist(),[_X0,ordinate(_X0)]]
        if cover not in base.setdefault('holes',[]):base['holes'].append(cover)
        xs=np.unique(np.r_[np.linspace(_X0,_X1,33 if side=='s' else 17),internal[:,0]])
        for n,(a,b) in enumerate(zip(xs,xs[1:])):
            poly=[[a,limit],[b,limit]]
            if b<_X1:poly.append([b,ordinate(b)])
            poly.append([a,ordinate(a)])
            h=round(.003+((a+b)/2-_X0)/(_X1-_X0)*dz,5)
            floors.append(dict(id=f'apron.tip.{side}{n}',z=h,poly=poly,ride=base.get('ride',False)))
    # A narrow granite edge with a continuous face down into the actual road.
    # Its side sits just inside the apron so the deep excavation skirt does not flicker.
    origin,scale,rot=_basis(site)
    tris=[];color=[]
    def quad(a,b,c,d,rgb):
        tris.extend(((a,b,c),(c,d,a)));color.extend((rgb,rgb))
    for n in range(len(ys)-1):
        a,b=ys[n:n+2]
        h,k=z[n:n+2]+.0145
        l,m=np.minimum(road[n:n+2]-.065,np.array([h,k])-.067)
        x=_X1-.004;edge=x-.065
        shade=[175,166,151] if n%3 else [166,159,145]
        quad([x,a,l],[x,b,m],[x,b,k],[x,a,h],shade)
        quad([edge,a,h],[x,a,h],[x,b,k],[edge,b,k],[197,189,174])
        quad([edge,a,h-.026],[edge,a,h],[edge,b,k],[edge,b,k-.026],shade)
    p=(np.array(tris)*scale)@rot+origin
    c=np.zeros((len(p),3,4),'u1');c[:,:,:3]=np.asarray(color)[:,None,:]
    return [(p,c)]

def _split(poly,axis,value):
    """Split one convex polygon. The shared point is identical on both sides."""
    before=[];after=[]
    a=poly[-1]
    for b in poly:
        da=a[axis]-value;db=b[axis]-value
        if da*db<0:
            q=a+(b-a)*(da/(da-db))
            q[axis]=value
            before.append(q);after.append(q)
        if db<=0:before.append(b)
        if db>=0:after.append(b)
        a=b
    return before,after

def _slices(poly,axis,levels):
    lo=min(p[axis] for p in poly);hi=max(p[axis]for p in poly)
    for v in levels:
        if lo+1e-8<v<hi-1e-8:
            first,poly=_split(poly,axis,v)
            if len(first)>2:yield first
    if len(poly)>2:yield poly

def grade_apron(site,p,col):
    """After rectcut, take only the impacted original triangles out of the
    general culling step. Subdivide paint, joint lines and paving on ONE grid."""
    if not len(p) or '_apron' not in site:return p,col,None
    lo=p.min(axis=1);hi=p.max(axis=1)
    want=(hi[:,0]>_X0)&(lo[:,1]<_Y1+4)&(hi[:,2]>-.30)&((lo[:,1]<_Y1)|(lo[:,2]<.01))
    if not want.any():return p,col,None
    out=[];colors=[]
    levels=np.arange(_X0,_X1,.50)
    for tri,rgb in zip(p[want],col[want]):
        for strip in _slices(list(tri),0,levels):
            right=any(t[0]>_X0+1e-7 for t in strip)
            for face in _slices(strip,1,_Y if right else ()):
                for j in range(2,len(face)):
                    out.append([face[0],face[j-1],face[j]])
                    colors.append(rgb)
    q=np.array(out,float)
    blend=np.clip((q[:,:,0]-_X0)/(_X1-_X0),0,1)
    # Keep the cap of the existing retaining wall level at its original height.
    blend*=np.where(q[:,:,1]>_Y1,np.clip((.72-q[:,:,2])/.42,0,1),1)
    q[:,:,2]+=blend*np.interp(q[:,:,1],_Y,site['_apron'])*np.clip((q[:,:,2]+1.0)/.50,0,1)
    keep=np.linalg.norm(np.cross(q[:,1]-q[:,0],q[:,2]-q[:,0]),axis=1)>1.e-8
    part=q[keep],np.asarray(colors)[keep],np.ones(int(keep.sum()),bool)
    return p[~want],col[~want],part

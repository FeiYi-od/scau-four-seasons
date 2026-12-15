# SPDX-License-Identifier: GPL-3.0-only
"""Restore the administration entrance from the old paired swept ramps.

XY endpoints, curb width and total rise come from the source. A local
offset curve, coupled cross-section and eased approach replace the pointwise
clamp. Heights tie to the actual edge of the road and the portico landing.
"""
from base74 import *
from trend import smooth
from scipy.integrate import cumulative_trapezoid
from contacts import heightbed
md=ROOT/'model'
def edge(sign,root=md):
 f=np.load(root/'drive.npz');p=f['p']
 keep=(np.abs(p[:,1]+223.34)<.13)&(abs(p[:,0]+491.27-38.50*sign)<7.)
 e=p[keep].astype(float);e=e[np.argsort(e[:,0])]
 assert len(e)>=4 and np.all(np.diff(e[:,0])>0)
 return e
def sweep(side,fore,platform=6.994458):
 e=edge(side);ctr=-491.27+side*11.50
 # The old designer used six metre ramps (2 x 0.31 m stone margins).
 # Uniform spacing in centreline travel, parallel offsets at each section.
 t=np.linspace(.172,np.pi/2,1101)
 s=cumulative_trapezoid(np.hypot(27.*np.sin(t),14.4*np.cos(t)),t,initial=0.)
 u=np.linspace(0,s[-1],156);a=np.interp(u,s,t)
 d=np.r_[-3.,np.linspace(-2.69,2.69,15),3.]
 cs=np.cos(a);sn=np.sin(a)
 n=np.c_[cs/27.,sn/14.4];n/=np.linalg.norm(n,axis=1)[:,None]
 x=ctr+side*(27.*cs[:,None]+d*n[:,0:1])
 y=-225.82+14.4*sn[:,None]+d*n[:,1:2]
 # Transfer the whole foot row to the seam, never cut the inside corner
 # of the ramp against the long north/south curb at the same world X.
 seam=np.interp(x[0],e[:,0],e[:,1])
 y+=(seam-.031-y[0])[None,:]*(1.-smooth(u/6.))[:,None]
 grade0=np.interp(x[0],e[:,0],e[:,2])-.0037
 # Curvature is greatest at the foot. Limit rate on the shorter inside arc.
 curvature=27.*14.4/np.hypot(27.*sn,14.4*cs)**3
 speed=smooth(u/5.2)*smooth((u[-1]-u)/4.1)*(1.-2.60*curvature)
 travel=cumulative_trapezoid(speed,u,initial=0.)
 ratio=travel/travel[-1]
 wet=1.-smooth((u[-1]-u)/3.6)
 w=smooth(u/3.4)*(1.-wet)
 z=grade0[7]+(platform-.003-grade0[7])*ratio[:,None]
 z=z+(grade0-grade0[7])*(1.-smooth(u/5.7))[:,None]
 z=z-.015*w[:,None]*np.minimum(1.,d/2.69)**2
 z[:,0]=z[:,1];z[:,-1]=z[:,-2]
 # Cross sections include the two curb risers, two stone caps, and walls
 # down to the ground. The 5.38 m wearing surface is always one strip.
 h=.084*smooth((u-.6)/2.4)*(1.-smooth((u[-1]-u)/.74))
 v=np.stack([x,y,z],axis=2)
 top=v[:,[0,1,-2,-1]].copy();top[:,:,2]+=h[:,None]
 floor=v[:,[0,-1]].copy()
 floor[:,:,2]=np.minimum(sample(fore,floor[:,:,0],floor[:,:,1])-.047,floor[:,:,2]-.115)
 # west to east ordering in d, longitudinal, across. No disconnected joins.
 vv=np.concatenate([floor[:,:1],top[:,:2],v[:,1:-1],top[:,2:],floor[:,1:]],axis=1)
 ns,cols=vv.shape[:2]
 idx=np.arange(ns*cols).reshape(ns,cols)
 q=np.stack([idx[:-1,:-1],idx[1:,:-1],idx[1:,1:],idx[:-1,1:]],axis=-1)
 tri=q.reshape(-1,4)[:,[0,1,2,0,2,3]].reshape(-1,3)
 # Increasing travel cross outward is down on the east side.
 if side==1:tri=tri[:,::-1]
 vr=vv.reshape(-1,3)
 # Remove collapsed riser triangles at the two flush ends.
 vr,rev=np.unique(vr.astype('f'),axis=0,return_inverse=True)
 tri=rev[tri]
 ids=np.full(cols-1,3,'i');ids[3:-3]=1
 mat=np.tile(np.repeat(ids,2),ns-1)
 keep=np.all(tri!=np.roll(tri,1,axis=1),axis=1)
 tri=tri[keep];mat=mat[keep]
 xy=vr[tri[mat==1]]
 n0=np.cross(xy[:,1]-xy[:,0],xy[:,2]-xy[:,0])
 assert np.all(n0[:,2]>.00001)
 print('porch side',side,'length',round(float(u[-1]),2),'rise',np.round(z[-1,7]-z[0,7],3),'slope peak',round(float(np.max(np.linalg.norm(n0[:,:2],axis=1)/n0[:,2])),4))
 return vr,tri,mat,v[:,1:-1],u
def join(p,t,m,fore):
 # The old ramps are the only raised asphalt group in the original object.
 # The long, low stone edge belongs to the separate promenade below.
 pts=p[t];mid=pts.mean(1)
 replace=((m==1)&(pts[:,:,2].min(1)>.035))|((m==3)&(mid[:,1]>-225.9))
 assert int(sum(replace))>100
 t=t[~replace];m=m[~replace]
 used,ix=np.unique(t,return_inverse=True);p=p[used];t=ix.reshape(-1,3)
 x,y,h=p.T;dr=y+225.84+.00064*(x+502.4)
 sel=(np.abs(np.abs(x+491.27)-11.5)<.19)&(y<-227.5)&(h>.041)
 h[sel]=.034+(h[sel]-.034)*smooth((-dr[sel]-2.56)/1.98)
 h+=sample(fore,x,y)
 refs={}
 for sign in [-1,1]:
  v,r,k,pts,stations=sweep(sign,fore)
  t=np.vstack([t,r+len(p)]);p=np.vstack([p,v]);m=np.r_[m,k]
  refs['west'if sign<0 else 'east']=pts
  refs['s']=stations
 np.savez(md/'porchrefs.npz',**refs)
 return p,t,m

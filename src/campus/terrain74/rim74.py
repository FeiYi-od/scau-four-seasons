# SPDX-License-Identifier: GPL-3.0-only
"""Join the 2 m cut-and-fill grid to a continuous physical relief.
Both interfaces duplicate the exact edge chain, with no vertical skirts or overlaps."""
from base74 import *
from scipy.spatial import Delaunay
from scipy.ndimage import percentile_filter
NAME='广州 · 外围地貌与山脊 / GLO-30'
RIM='R74 · 从五山山脚到天河远山'
def ease(f):
 f=np.clip(f,0.,1.)
 return f*f*(3.-2*f)
def rect(u,v):
 return np.vstack([np.c_[u[:-1],v[0]+0*u[:-1]],np.c_[u[-1]+0*v[:-1],v[:-1]],np.c_[u[:0:-1],v[-1]+0*u[:0:-1]],np.c_[u[0]+0*v[:0:-1],v[:0:-1]]])
def ring(p,i0,i1,j0,j1):
 return np.vstack([p[j0,i0:i1],p[j0:j1,i1],p[j1,i1:i0:-1],p[j1:j0:-1,i0]])
def joined(rim,t,inner,outer):
 edges=np.vstack([t[:,[0,1]],t[:,[2,0]],t[:,[1,2]]])
 es,ns=np.unique(np.sort(edges,axis=1),axis=0,return_counts=True)
 assert ns.max()==2
 ends=es[ns==1]
 k1=np.arange(len(inner));k2=np.arange(len(outer))+len(inner)
 expected=np.vstack([np.stack([k1,np.roll(k1,-1)],1),np.stack([k2,np.roll(k2,-1)],1)])
 expected=np.unique(np.sort(expected,axis=1),axis=0)
 assert np.array_equal(expected,ends),(len(expected),len(ends))
 assert np.array_equal(rim[k1],inner) and np.array_equal(rim[k2],outer)
 return len(ends)
def grid():
 # GEDTM30, up to 440m beyond the inner perimeter. Transition back to the
 # original GLO tiles, so distant ridges do not have to be extrapolated.
 P=initial(NAME)['p'].reshape(1020,1020,3).copy()
 b=np.load('model/final.npz')['bed']
 u=P[0,:,0];v=P[:,0,1]
 i0=np.flatnonzero(u<=xs[0]-235)[-1];i1=np.flatnonzero(u>=xs[-1]+235)[0]
 j0=np.flatnonzero(v>=ys[0]+235)[-1];j1=np.flatnonzero(v<=ys[-1]-235)[0]
 bb=[int(i0),int(i1),int(j0),int(j1)]
 with rio.open('refs/gedtm30.tif') as r:
  g=r.read(1).astype('d')*r.scales[0]+r.offsets[0]
  assert abs(g).max()<500
  g=gaussian_filter(g,.63,mode='nearest')
  def natural(X,Y):
   C,R=(~r.transform)*(113.353+X/102400.,23.160+Y/110750.)
   return map_coordinates(g,[R-.5,C-.5],order=1,mode='nearest')-30.
  x0,y0,z0=P.astype('d').transpose(2,0,1)
  ext=np.maximum.reduce((xs[0]-x0,x0-xs[-1],y0-ys[0],ys[-1]-y0))
  # At 560m or more the original mesh already equals GLO.
  V=ease((ext-300)/258.)
  P[:,:,2]=(1-V)*natural(x0,y0)+V*z0
  inn=np.concatenate([rect(xs,ys),np.r_[b[0,:-1],b[:-1,-1],b[-1,:0:-1],b[:0:-1,0]][:,None]],1).astype('f')
  out=ring(P,*bb)
  pts=[inn,out];weights=[np.zeros(len(inn)),np.ones(len(out))]
  # Mesh sizes increase away from the observer. The first interval continues
  # the tangent from the inner grid, suppressing overshoot at steep cuts.
  masks=[b]+[gaussian_filter(b,s,mode='nearest') for s in [1.5,3.,6.,11.,18.]]
  for k,st,h in [(2.,2.,0),(4.5,2.5,0),(7.5,3.,1),(11.5,3.5,1),(16.5,4.5,1),(22.5,5.5,1),(30,7,2),(39,8,2),(50,9,2),(62,10,3),(76,12,3),(92,14,3),(111,16,4),(132,18,4),(155,20,5),(180,22,5),(207,25,5)]:
   a=k/240.
   L=(1-a)*xs[0]+a*u[i0];H=(1-a)*xs[-1]+a*u[i1]
   N=(1-a)*ys[0]+a*v[j0];S=(1-a)*ys[-1]+a*v[j1]
   uu=np.linspace(L,H,1+round((H-L)/st));vv=np.linspace(N,S,1+round((N-S)/st))
   X,Y=rect(uu,vv).T;XL=np.clip(X,xs[0],xs[-1]);YL=np.clip(Y,ys[-1],ys[0])
   tr=natural(X,Y)
   edge=sample(masks[h],XL,YL)
   # Distances along the extension from the nearest point of the central grid.
   d=np.hypot(X-XL,Y-YL)
   ox=2.*(X-XL)/d;oy=2.*(Y-YL)/d
   slope=np.clip((sample(b,XL,YL)-sample(b,XL-ox,YL-oy))*.5,-.18,.18)
   edge+=d*slope*np.exp(-d/9.)
   # Keep small features near the margin and blend towards the actual terrain
   # anomaly instead of extending narrow incisions for hundreds of metres.
   delta=(tr-natural(XL,YL))*ease(d/23)
   w=ease((k-3)/191.)
   z=(1.-w)*(edge+.64*delta)+w*tr
   pts.append(np.c_[X,Y,z]);weights.append(np.full(len(z),ease((k-12)/221.)))
 V=np.vstack(pts).astype('f')
 Q=Delaunay(V[:,:2]).simplices.copy()
 cent=V[Q,:2].mean(1,dtype='d')
 inside=(cent[:,0]>xs[0])&(cent[:,0]<xs[-1])&(cent[:,1]<ys[0])&(cent[:,1]>ys[-1])
 Q=Q[~inside]
 p=V[Q].astype('d');norm=np.cross(p[:,1]-p[:,0],p[:,2]-p[:,0])
 assert np.all(norm[:,2]>0.)
 n=joined(V,Q,inn,out)
 print('rings',bb,len(inn),len(out),n,'triangles',len(Q),'grad',np.percentile(np.linalg.norm(norm[:,:2],axis=1)/norm[:,2],[90,95,99,100]))
 idx=np.arange(1020**2,dtype='i4').reshape(1020,1020)[:-1,:-1].copy()
 idx[j0:j1,i0:i1]=-1;idx=idx[idx>=0]
 t=np.vstack([np.stack([idx,idx+1020,idx+1],1),np.stack([idx+1,idx+1020,idx+1021],1)])
 sel,ii=np.unique(t.ravel(),return_inverse=True)
 remap=np.arange(1020*1020).reshape(1020,1020)
 io=np.searchsorted(sel,ring(remap[:,:,None],*bb).ravel())
 assert np.array_equal(P.reshape(-1,3)[sel[io]],out)
 np.savez('model/outerDEM.npz',p=P.reshape(-1,3)[sel],t=ii.reshape(-1,3).astype('i4'),ring=io)
 np.savez('model/rim.npz',p=V,t=Q,w=np.concatenate(weights).astype('f'),mats=['五山 / outerground'],ni=len(inn))
 raw=read('model/extras.json');raw[NAME]='outerDEM';raw[RIM]='rim'
 Path('model/extras.json').write_text(json.dumps(raw,ensure_ascii=False,indent=1))
if __name__=='__main__':grid()

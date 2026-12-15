# SPDX-License-Identifier: GPL-3.0-only
"""Conforming, curvature-ready split of polygonal surfaces including holes."""
from base74 import *
def refine(u,t,maxsize=2.6):
 for i in range(40):
  xy=u[t];l=((xy-xy[:,[1,2,0]])**2).sum(axis=-1)
  long=l.max(1)>maxsize**2
  if not np.any(long):break
  # Longest edge bisection, with shared midpoint propagation.
  sub=t[long];j=l[long].argmax(1);row=np.arange(len(sub))
  a=sub[row,j];b=sub[row,(j+1)%3]
  def code(a,b):return np.minimum(a,b).astype('int64')*len(u)+np.maximum(a,b)
  E=np.unique(code(a,b))
  mid=(u[E//len(u)]+u[E%len(u)])*.5
  # Propagate to neighbours even when a different edge is their longest edge.
  e=code(t,t[:,[1,2,0]])
  ids=np.searchsorted(E,e)
  m=np.where((ids<len(E))&(E[np.minimum(ids,len(E)-1)]==e),ids+len(u),-1).astype('i')
  k=(m>=0).sum(1)
  ss=[t[k==0]]
  for n in range(1,4):
   q=t[k==n];mm=m[k==n]
   if not len(q):continue
   j=mm.argmax(1) if n==1 else (mm.argmin(1)+1)%3 if n==2 else np.zeros(len(q),dtype=int)
   r=np.arange(len(q));a,b,c=[q[r,(j+i)%3] for i in range(3)]
   ab,bc,ca=[mm[r,(j+i)%3] for i in range(3)]
   if n==1:ss.extend([np.c_[a,ab,c],np.c_[ab,b,c]])
   if n==2:
    pick=((u[a]-mid[bc-len(u)])**2).sum(1)<((mid[ab-len(u)]-u[c])**2).sum(1)
    ss.extend([np.c_[ab,b,bc],np.c_[a[~pick],ab[~pick],c[~pick]],np.c_[ab[~pick],bc[~pick],c[~pick]],
               np.c_[a[pick],ab[pick],bc[pick]],np.c_[a[pick],bc[pick],c[pick]]])
   if n==3:ss.extend([np.c_[a,ab,ca],np.c_[ab,b,bc],np.c_[bc,c,ca],np.c_[ab,bc,ca]])
  u=np.concatenate([u,mid]);t=np.concatenate(ss)
 return u,t
def make(g,maxsize=2.6):
 g=sh.segmentize(sh.set_precision(g,.001),maxsize*1.45)
 a=sh.get_coordinates(sh.constrained_delaunay_triangles(g)).reshape(-1,4,2)[:,:3]
 u,k=np.unique(a.reshape(-1,2),axis=0,return_inverse=True)
 t=k.reshape(-1,3).astype('i')
 u,t=refine(u,t,maxsize)
 xy=u[t];U,V=(xy[:,1:]-xy[:,:1]).transpose(1,0,2)
 s=U[:,0]*V[:,1]-U[:,1]*V[:,0];t[s<0]=t[s<0,::-1]
 return u,t[np.abs(s)>1e-7]
def seam(g):
 seg=sh.get_parts(sh.boundary(sh.segmentize(g,2.25)))
 q=[np.asarray(s.coords) for s in seg]
 return np.stack([np.concatenate([t[:-1] for t in q]),np.concatenate([t[1:]for t in q])],1)
def update():
 a,b=mainGeom()
 for key,g,r in [('drive',a,2.35),('verge',b,2.68)]:
  print(key,g.area,flush=True)
  u,t=make(g,r);e=seam(g)
  print(len(u),len(t),len(e),flush=True)
  np.savez('geo_'+key+'.npz',u=u,t=t,e=e)
if __name__=='__main__':update()

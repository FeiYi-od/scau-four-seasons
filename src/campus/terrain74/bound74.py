# SPDX-License-Identifier: GPL-3.0-only
"""Local face-gradient bound on very short marginal triangles.
The minimised objective is L1 vertex displacement; no horizontal coordinates change."""
import numpy as np
from scipy.sparse import coo_matrix,eye,hstack,vstack
from scipy.optimize import linprog
def fit(xy,t,z,grade=.081,threshold=.00006):
 z=z.copy().astype('d')
 # Unit gradients, surface = barycentric planes.
 x=xy[:,0];y=xy[:,1];ta,tb,tc=t.T
 ux=x[tb]-x[ta];uy=y[tb]-y[ta];vx=x[tc]-x[ta];vy=y[tc]-y[ta]
 det=ux*vy-uy*vx
 ok=np.abs(det)>threshold*2
 det=np.where(ok,det,1.)
 gx=np.c_[uy-vy,vy,-uy]/det[:,None];gy=np.c_[vx-ux,-vx,ux]/det[:,None]
 active=np.zeros(len(z),bool)
 adj=z.copy()
 for it in range(11):
  values=z[t]
  G=np.hypot((gx*values).sum(1),(gy*values).sum(1))
  bad=ok&(G>grade+.00012)
  if not bad.any():break
  active[t[bad]]=True
  # One-ring halo on both sides. Use two rings the first time.
  active[t[active[t].any(1)]]=True
  sel=np.flatnonzero(ok&active[t].any(1));n=len(sel)
  lut=np.full(len(z),-1,int);lut[active]=np.arange(active.sum())
  a=lut[t[sel]];r,j=np.where(a>=0)
  vectors=[];rhs=[]
  # Conservatively circumscribed 16-sided polygon.
  for theta in np.arange(8)*np.pi/8:
   u=gx[sel]*np.cos(theta)+gy[sel]*np.sin(theta)
   m=coo_matrix((u[r,j],(r,a[r,j])),shape=(n,active.sum())).tocsr()
   b=(u*adj[t[sel]]).sum(1)
   vectors.extend([m,-m]);rhs.extend([grade*.9803-b,grade*.9803+b])
  m=active.sum();v=vstack(vectors,format='csr')
  res=linprog(np.ones(m*2),A_ub=hstack([v,-v],format='csr'),b_ub=np.concatenate(rhs),bounds=(0,None),method='highs')
  if res.success:z[active]=adj[active]+res.x[:m]-res.x[m:]
  else:
   # Extend the halo on the next pass if two pinned vertices conflict.
   if it>=9:print('face bound',it,res.message);break
 delta=abs(z-adj)
 print('surface-limits',it,int(active.sum()),round(float(G[ok].max()),5),round(float(delta.max()),6),int((delta>1.e-5).sum()),flush=True)
 return z
if __name__=='__main__':
 import sys
 for k in ['drive','verge']:
  q=np.load(sys.argv[1]+'/'+k+'.npz')
  p=q['p'].astype('d');z=fit(p[:,:2],q['t'],p[:,2],.082 if k=='drive'else .095)
  print(k,np.percentile(abs(p[:,2]-z),[0,99.99,100]))

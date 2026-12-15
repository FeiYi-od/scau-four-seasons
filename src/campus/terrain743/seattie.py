# SPDX-License-Identifier: GPL-3.0-only
"""Locally tie the final tapered merge to an oblique main deck.
The restoring cone only extends down its own branch to the next grade break."""
from scipy.spatial import cKDTree
import numpy as np
def seat(uv,t,z,g):
 from bound74 import fit
 from profiles import func,ls,sh
 from scipy.sparse import coo_matrix
 # The merging one-way approach breaks away almost tangentially. Tie two
 # points across its diminishing shared edge and roll out to the whole width.
 z=z.copy()
 pts=np.array([[62.975,711.595],[62.31,710.65],[61.35,711.995]])
 off=func(-101)(sh.line_locate_point(ls[-101],sh.points(pts)))-.116-.025
 # Follow connected triangles, never propagate across a parallel street.
 delta=uv-pts[0]
 u=(delta[:,0]-.24*delta[:,1]);v=delta[:,1]+.24*delta[:,0]
 sel=np.flatnonzero((u>-23)&(u<108)&(abs(v)<29))
 mark=np.zeros(len(z),bool);mark[sel]=True
 a=np.flatnonzero(mark[t].all(1))
 if not len(a):return z
 local=t[a]
 unique,remap=np.unique(local.ravel(),return_inverse=True)
 tloc=remap.reshape(-1,3)
 p=uv[unique];h=z[unique]
 edges=np.r_[tloc[:,[0,1]],tloc[:,[1,2]],tloc[:,[2,0]]]
 q=coo_matrix((np.ones(len(edges)),tuple(edges.T)),shape=(len(unique),len(unique)))
 from scipy.sparse.csgraph import connected_components
 grp=connected_components(q,directed=False)[1]
 idx=grp==grp[cKDTree(p).query(pts[0])[1]]
 cone=np.max(off[None,:]-.080*np.linalg.norm(p[:,None]-pts[None,:],axis=2),axis=1)
 tgt=np.where(idx,np.maximum(h,cone),h)
 boundary=np.unique(t[~mark[t].all(1)].ravel())
 bind=np.isin(unique,boundary)
 above=tgt-h
 print('seat',g,len(unique),int((above>.0001).sum()),round(above.max(),3),float(above[bind].max()),'edge')
 val=fit(p,tloc,tgt,g)
 print('accepted',round((val-h).max(),4),'edges',abs((val-h)[bind]).max())
 assert np.max(np.abs((val-h)[bind]))<.00012
 z[unique]=val
 return z

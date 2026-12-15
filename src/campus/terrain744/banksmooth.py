# SPDX-License-Identifier: GPL-3.0-only
"""Ease steep diagonal cuts around the clear walking strip while respecting paving caps."""
import numpy as np
from scipy.ndimage import gaussian_filter,minimum_filter,maximum_filter
def polish(a,d,t,uv,z,base,weight,cap):
 # Restore 2D parent cell order on the local, rotated cutout. Full world alignment.
 ii=np.rint((uv-uv.min(0))*8).astype(int)
 nx,ny=ii.max(0)+1
 k=(ii[:,1]*nx+ii[:,0])
 change=z-base
 near=np.minimum.reduce([weight,np.clip((t-a.w*.5-.181)/.44,0,1)+np.clip((d-.38)/.47,0,1),np.ones(len(d))])
 # Gaussian average of height changes, never of complete unedited terrain.
 b=np.zeros(nx*ny);b[k]=change;blur=gaussian_filter(b.reshape(ny,nx),2.2,mode='constant').ravel()[k]
 z0=np.minimum(z+near*(blur-change),cap)
 # In the soil outside the stair corridor, diffuse steep local scarps into
 # the neighbouring cut/fill. Do not overwrite surveyed or mesh surface data.
 free=(near>.001)
 if not free.any():return z0
 x=np.full(nx*ny,-1,'i');x[k]=np.arange(len(k))
 i_all=[];j_all=[];lim=[]
 for dx,dy in [(1,0),(0,1),(1,1),(-1,1)]:
  take=k+dx+dy*nx
  ok=(take>=0)&(take<nx*ny)&(ii[:,0]+dx>=0)&(ii[:,0]+dx<nx)
  i=np.flatnonzero(ok);j=x[take[i]];m=j>=0;i=i[m];j=j[m]
  i_all.append(i);j_all.append(j)
  lim.append(np.maximum(abs(base[i]-base[j])+.006,.094*np.hypot(dx,dy)))
 i=np.concatenate(i_all);j=np.concatenate(j_all);th=np.concatenate(lim)
 for _ in range(42):
  q=z0[i]-z0[j];over=abs(q)-th
  hit=np.flatnonzero(over>.0003)
  if not len(hit):break
  ai=i[hit];bj=j[hit];t0=np.sign(q[hit])*over[hit]
  dz=np.bincount(np.r_[ai,bj],np.r_[-t0,t0],minlength=len(z0))
  count=np.bincount(np.r_[ai,bj],minlength=len(z0))
  z0=np.minimum(z0+.59*near*dz/np.maximum(count,1),cap)
 return z0

# SPDX-License-Identifier: GPL-3.0-only
"""Barrier footprints required before bike placement is available."""
import numpy as np
import shapely as sh

def beams(p,k):
 f=np.load(p/(k+'.npz'));a=f['p']
 if len(a)%8==0 and (not 't'in f.files or len(a)*3//2==len(f['t'])):
  c=a.reshape(-1,8,3)
  if k=='kerb' and 'm'in f.files:c=c[f['m'][::12]==0]
  return sh.convex_hull(sh.multipoints(c[:,:,:2]))
 v=a[f['t']]
 return sh.convex_hull(sh.multipoints(v[:,:,:2]))

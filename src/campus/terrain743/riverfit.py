# SPDX-License-Identifier: GPL-3.0-only
"""Connected descending watercourses. Values are in scene metres.
Bank slopes are chosen to avoid road-channel conflict, not surveyed levels."""
from base74 import *
from functools import lru_cache
@lru_cache(None)
def axial(code):
 q=next(v for v in read(A/'geo/streams.json')if v['id']==code)
 L=LineString(q['xy'])
 return L,cKDTree(sh.get_coordinates(sh.line_interpolate_point(L,np.arange(0,L.length+.4,.42)))),L.length
def profile(q,u,v):
 u,v=np.broadcast_arrays(u,v);c=q['id']
 if c==1147537347:
  y=np.clip((-v-294.805)/(355.275-294.805),0.,1.)
  # Tie the small in-channel drop to both still water levels.
  return -2.50-3.20*y*y*(3-2*y)
 # Use chainage, never fixed latitude on a meandering stream.
 g,k,L=axial(c)
 if u.size>80000:
  # Raster operation. Only samples within the influence corridor are used.
  y=np.arange(len(ys));x=np.arange(len(xs))
  if u.shape==(nr,nc):
   use=paint(g.buffer(26),1)
   out=np.full_like(u,-16.,dtype='d');out[use]=profile(q,u[use],v[use]);return out
 d=k.query(np.c_[u.ravel(),v.ravel()],workers=2)[1]*.42
 if c==303275688:d-=L
 return (-15.77-.00125*d).reshape(u.shape)
def channels(extra=0.):
 return unary_union([LineString(s['xy']).buffer(s['width_m']*.63+extra) for s in read(A/'geo/streams.json') if s['id']!=1147537347])

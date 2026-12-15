# SPDX-License-Identifier: GPL-3.0-only
"""Surface match on tangential merges. Do not snap at a grade-separated crossing."""
from base74 import *
from northnet import makecurve
from speedgrade import fast
from shapely.ops import substring
import functools
def ease(x):
 x=np.clip(x,0.,1.);return x*x*(3.-x-x)
@functools.lru_cache(maxsize=None)
def geometries():
 m={i:makecurve(i,ringways,lambda a:[0,0])for i in (-101,-102)}
 parts=[]
 def add(L,u,v,fn,w,radius,apply):
  pts=np.linspace(max(0,u),min(v,L.length),int((v-u)/.65)+2)
  U=sh.get_coordinates(sh.line_interpolate_point(L,pts));Y=np.gradient(U,axis=0)
  Y/=np.linalg.norm(Y,axis=1)[:,None]
  parts.append((cKDTree(U),U,Y,pts,fn,w,radius,apply,U.min(0)-radius,U.max(0)+radius))
 for i,u,v,rad in [(-102,1473.,1539.,21.),(-102,1911.,2208.,31.5),(-101,1366.,1439.,24.1),(-101,1871.,1936.,26.)]:
  add(ringways[i],u,v,m[i],7.35,rad,True)
 # Keep the shared running surface at its actual longitudinal height,
 # blending it out into the narrower slip lane before the split.
 fastways=[LineString(a['xy'])for a in roads if a['tags']['highway']=='motorway'and a['name']=='华南快速']
 for i,d0,d1 in [(11,0.,70.),(12,143.,162.),(17,0.,18.),(16,316.,390.),(1,0.,53.),(15,5.,84.),(14,0.,59.)]:
  add(fastways[i-1],d0,d1,fast,7.18,20.5,False)
 return parts
def correct(x,y,h):
 z=h.copy()
 for tree,uv,n,s,fn,w,d,section,m,M in geometries():
  mask=(x>m[0])&(y>m[1])&(x<M[0])&(y<M[1])
  if not np.any(mask):continue
  xy=np.c_[x[mask],y[mask]]
  e,k=tree.query(xy,workers=1)
  if e.min()>d:continue
  l=xy-uv[k];along=(l*n[k]).sum(1)
  v=fn(s[k]+along if section else xy[:,1])-.139
  # Taper laterally and at the ends, with no change to the opposite
  # direction outside this vertical and plan neighbourhood.
  hit=ease((d-e)/(d-w))
  hit*=ease((4.-np.abs(v-z[mask]))/1.2)
  z[mask]+=hit*(v-z[mask])
 return z

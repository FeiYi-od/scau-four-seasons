# SPDX-License-Identifier: GPL-3.0-only
"""Continuous short transitions at known abutments. Reconcile deck and
embankment only on the matching level. Retain the mask on multi-level ramps."""
import numpy as np,shapely as sh
def ease(u):
 a=np.clip(u,0.,1.);return a*a*(3.-2.*a)
def settle(uv,z):
 from decks import path_deck,ls,local
 # Entries are length of transition inside structure at near and far ends.
 spans={-103:(4.,0.),-105:(16.,0.),283585449:(0.,5.),653664023:(5.,0.),
        205495144:(3.2,3.2),442162171:(4.,4.),442163183:(5.,0.),
        442163184:(4.,4.),196816734:(0.,5.),-109:(4.,0.),
        645864182:(0.,4.),205491392:(0.,4.),1557640946:(4.,0.),
        -104:(0.,3.),123630306:(4.,0.),188244779:(4.7,0.),853584765:(4.7,0.)}
 total=np.zeros_like(z);alpha=np.zeros_like(z)
 for i,short in spans.items():
  l=ls[i];L=l.length;w=local(i)[1]
  for far,d in enumerate(short):
   if not d:continue
   x,y=l.coords[-1 if far else 0]
   k=np.flatnonzero((abs(uv[:,0]-x)<d+19.)&(abs(uv[:,1]-y)<d+19.))
   pt=sh.points(uv[k]);s=sh.line_locate_point(l,pt)
   dist=sh.distance(pt,l)
   depth=L-s if far else s
   x0,n,H=path_deck(i,s)
   target=H-.116-.005
   delta=target-z[k]
   w0=w*.5
   # Edge-on confluences must retain crossfall on the through road.
   weight=ease((d+8.-depth)/8.)*ease((w0+8.-dist)/7.9)*ease((.89-abs(delta))/.32)
   # Extend inward grades past a perpendicular end as a Hermite taper.
   step=uv[k]-x0
   beyond=np.abs(np.sum(step*np.c_[n[:,1],-n[:,0]],1))
   weight*=ease((6.5-beyond)/6.5)
   if i in (188244779,853584765):weight*=.56
   if i==205495144:weight*=.205
   if i==442162171 and far:weight*=ease((676.6-uv[k,0])/5.)

   up=weight>alpha[k]
   alpha[k[up]]=weight[up];total[k[up]]=(delta*weight)[up]
 # Local tapered onramp merging into the eastern half of the ring road.
 for i,s0 in [(-101,1429.)]:
  l=ls[i];p=l.interpolate(s0)
  k=np.flatnonzero((abs(uv[:,0]-p.x)<24)&(abs(uv[:,1]-p.y)<24))
  pts=sh.points(uv[k]);s=sh.line_locate_point(l,pts)
  # Preserve the steep grade of the slip road while carrying the extra
  # ten centimetres of elevation towards the abutment along that road.
  delta=uv[k]-np.array([62.3,711.8])
  along=delta[:,0]-.24*delta[:,1]
  cross=delta[:,1]+.24*delta[:,0]
  total[k]+=(.022+.093*ease((along+4.)/6.))*ease((55.-np.abs(along-20.))/27.)*ease((23.-abs(cross))/16.)
 print('toes',int((alpha>.001).sum()),round(total.min(),3),round(total.max(),3))
 return z+total

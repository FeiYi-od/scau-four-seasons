# SPDX-License-Identifier: GPL-3.0-only
"""Closed terraces instead of draping a single flat plaza material over a steep bank.
Footpaths and through roads have dedicated surfaces and must keep their own profiles."""
from slab74 import court
from mesh74 import make
from base74 import *
from trend import smooth
from bound74 import fit as grade_bound
from scipy.ndimage import gaussian_filter
def regions():
 drive,side=mainGeom()
 foot=sh.from_wkb(Path('paths.wkb').read_bytes())
 plaza=court()
 # Each side of the stair between the athletics and practice buildings has
 # a discrete elevated terrace. Stone cap and steps will close this split.
 opening=box(215.0,-598.,221.1,-488.)
 cleared=sh.set_precision(plaza,.006).difference(side.buffer(-.018),grid_size=.006).difference(foot.buffer(.012),grid_size=.006)
 cleared=cleared.difference(opening,grid_size=.006)
 # Reserve the full fan of the two carriageways beneath the lower entrance.
 # Kerbs follow the outside arc and do not continue over the split.
 fan=Polygon([(62.74,-583.78),(75.08,-583.78),(75.23,-588),(76.47,-593),(78.71,-599),(80.46,-605),(81.53,-620),(57.70,-620),(58.32,-605),(59.34,-599),(61.37,-593),(62.57,-588)])
 cleared=cleared.difference(fan.buffer(.18),grid_size=.006)
 # Avoid sliver masonry between an arcade and an existing road shoulder.
 cleared=cleared.buffer(-.24,quad_segs=2).buffer(.24,quad_segs=2)
 return [g for g in sh.get_parts(cleared)if g.area>3.2 and g.geom_type=='Polygon']
def pave(z):
 orig=regions()
 # With a planted strip between some terraces and the walk below, keep
 # the toe of the bank open. Large structural seat heights are independent
 # of the triangulation underneath the actual building.
 coarse=gaussian_filter(z,3.2)
 xy=[];faces=[];hh=[];n=0
 for g in orig:
  a,t=make(g.simplify(.044),1.82)
  x,y=a.T
  h=sample(coarse,x,y)
  u,v=g.representative_point().coords[0]
  if -129<u<330 and -628<v<-471:
   # Exposed east and central terraces drain gently towards the southern
   # gardens. West return stair descends to the lower pedestrian street.
   grade=6.225 + np.clip((y+546)*.0008,-.04,.022)
   grade+=2.086*smooth((x-215)/6.1)
   apron=smooth((-y-560.)/22.)*smooth((x-183.)/44.)
   grade+=np.clip(h-grade,-1.1,.45)*apron*.54
   left=smooth((-x-4.)/52.)
   z0=6.18-.0505*np.maximum(-x-17.,0.)-.010*np.maximum(-y-560,0.)
   grade=(1-left)*grade+left*(.63*z0+.37*h)
   north=smooth((y+503.)/7.)
   grade+=north*np.clip(h-grade,-.32,.51)*.63
   h=grade
  elif -714<u<-625 and -154<v<-74:
   # Pedestrian circle. Retain the hillside on its west, the apron on its east.
   h=3.30+.031*(x+679)+.014*(y+117)
  elif 698<u<820 and 218<v<318:
   h=-3.551+.032*np.clip(y-271.,-19.,0.)+.0042*(x-750)
  elif -165<u<-95 and -600<v<-480:
   h=np.full(len(x),1.057)
  elif -726<u<-625 and -515<v<-441:
   h=np.full(len(x),.168)+.008*(y+476)
  elif 947<u<1090 and -490<v<-430:
   h=sample(gaussian_filter(z,5.2),x,y)
  else:h=sample(gaussian_filter(z,4.4),x,y)
  xy.append(a);faces.append(t+n);hh.append(h);n+=len(a)
 v=np.vstack(xy);t=np.vstack(faces);h=np.hstack(hh)
 h=grade_bound(v.astype('f').astype('d'),t,h,.097)
 # Preserve edges explicitly, for full-depth construction on the sub-grade.
 a=np.r_[t[:,0],t[:,1],t[:,2]];b=np.r_[t[:,1],t[:,2],t[:,0]]
 edge_id=np.minimum(a,b).astype('int64')*len(v)+np.maximum(a,b)
 _,ii,count=np.unique(edge_id,return_index=True,return_counts=True)
 e=ii[count==1]
 np.savez('model/terrace_edges.npz',p=np.c_[v,h+.003],e=np.c_[a[e],b[e]])
 return v,t,h
if __name__=='__main__':
 z=np.load('model/grade.npz')['z'];v,t,h=pave(z);a=sample(z,*v.T);print(len(t),np.percentile(h-a,[0,1,10,50,90,99,100]))
 p=np.c_[v,h].astype('f');np.savez('proposal.npz',p=p,t=t)
 from surfaceaudit import grade
 print(grade('proposal.npz'))

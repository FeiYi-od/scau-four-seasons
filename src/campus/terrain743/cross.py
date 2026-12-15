# SPDX-License-Identifier: GPL-3.0-only
from earth import *
from shapely.ops import linemerge
r=Road()
T=tunnel()
ls={i:linemerge([LineString(a['xy']) for a in roads if a['id']==i]) for i in levels}
ls.update({i:LineString(ids[i]['xy']) for i in (188244779,853584765)})
ls.update({-i:LineString(a['xy'])for i,a in enumerate([b for b in roads if b['tags']['highway']=='motorway'and b['name']=='华南快速'],1)})
ls.update({0:T})
if __name__=='__main__':
 for i in levels:
  l=ls[i];print(i,round(l.length),np.round(r(*np.array(l.coords)[[0,-1]].T),1),end=': ')
  for k,ll in ls.items():
   if i==k:continue
   for x,y in sh.get_coordinates(l.intersection(ll)):
    u=round(l.project(Point(x,y)))
    print(str(k)+'@'+str(u)+'y'+str(round(y)),end=' ')
  print()

# SPDX-License-Identifier: MIT
"""Anchor secondary planting and parked bicycles to mapped paths with metric clearance from walls and carriageways."""
from drafting import *
rng=random.Random(8482883)
rr=rng.uniform
trees=json.load(open('build/plants.json'))
treeindex=cKDTree(np.array([p[2:4] for p in trees]))
paths=union([line(a).buffer(max(.72,a['width_m']*.5+.3)) for a in roads if not a['tags'].get('bridge')])
mask=site.buffer(-1).difference(union([lakes.buffer(1.08),games.buffer(3.6),orchards,allblocks.buffer(1.83),parks.buffer(1.71),channel.buffer(1),paths,box(-856,-521,-367,-152),box(-606,183,-204,523),box(-195,-598,-95,-456),box(1190,602,1260,690),box(-279,-308,-141,-207),box(-1248,-127,-732,117)]))
sh.prepare(mask)
edges=[];cycles=[];done=[]
for L in [line(a) for a in roads if not a['tags'].get('bridge') and not a['tags'].get('tunnel') and a['tags']['highway'] in ('residential','service','unclassified','tertiary','living_street') and line(a).length>25]:
 for d in np.arange(6,L.length-3,6.2):
  p=L.interpolate(d);x,y=p.coords[0];q=L.interpolate(d+.12);a=math.atan2(q.y-y,q.x-x)
  if not site.covers(p):continue
  for side in (-1,1):
   for w in (3.46,4.5,5.7,7.1,8.6,9.6):
    u=x-side*w*math.sin(a);v=y+side*w*math.cos(a)
    if not sh.contains_xy(mask,u,v):continue
    if rng.random()<.082 and treeindex.query((u,v))[0]>2.8:
     count=0
     for m in range(-2,4):
      xx=u+math.cos(a)*m*.89;yy=v+math.sin(a)*m*.89
      if sh.contains_xy(mask,xx,yy) and treeindex.query((xx,yy))[0]>1.39 and all((xx-X)**2+(yy-Y)**2>1.34 for X,Y in done[-18:]):
       cycles.append([xx,yy,level(xx,yy)-.034,a+side*rr(1.23,1.72)]);done.append((xx,yy));count+=1
     if count:break
    if rng.random()<.52:
     for _ in range(rng.randrange(4,12)):
      xx=u+rr(-2.5,2.5);yy=v+rr(-2.5,2.5)
      if sh.contains_xy(mask,xx,yy):edges.append([xx,yy,level(xx,yy)-.076,rng.random()*tau,rr(.42,1.09)])
    break
json.dump([edges,cycles],open('build/fringe.json','w'))
print('Roadside',len(edges),len(cycles))

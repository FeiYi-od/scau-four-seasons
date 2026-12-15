# SPDX-License-Identifier: GPL-3.0-only
"""Check actual low-trunk footprints. Clusters and canopies above the
first 0.64 m are ignored. Never change a mesh's size, orientation or species."""
from base74 import *
from scipy.spatial import ConvexHull
def compact(raw):
 out={}
 for key in raw.files:
  if not any(v in key for v in ['tree','palm','完整株','苗圃 · bloom.b']):continue
  p=raw[key]
  q=p[(p[:,2]>.085)&(p[:,2]<.48)]
  if len(q)<4:continue
  q=q[ConvexHull(q[:,:2]).vertices]
  out[key]=q
 return out
def radiusList(names,db,sp):
 # Source meshes in local coordinates. Take the actual transform of each
 # instance, preserving asymmetric roots and the tilt of trunks.
 feet=compact(np.load('rootbase/plantfeet.npz'))
 hull=[];index=[]
 for i,n in enumerate(names):
  key=db[n][2]or db[n][7]
  if key not in feet:continue
  q=feet[key]@np.asarray(sp[n][1])[:3,:3].T
  hull.append(sh.convex_hull(sh.multipoints(q[:,:2])))
  index.append(i)
 return np.asarray(hull),np.asarray(index)
def place(xy,forms):
 z=sh.get_coordinates(forms,return_index=True)
 return sh.set_coordinates(forms.copy(),z[0]+xy[z[1]])

def nudge(names,db,sp,q,allowed,hard,lakes,other):
 # Work against a compact empirical envelope, not the full canopy. Only a
 # rigid XY translation is allowed. The actual pivots are reseated afterwards.
 hull,idx=radiusList(names,db,sp)
 solid=hard.buffer(.052,quad_segs=2)
 sh.prepare(solid)
 hit=sh.intersects(solid,place(q[idx],hull))&allowed[idx]
 before=int(sum(hit))
 # Search nearby planting positions in all directions. Prioritise short
 # shifts and avoid moving a stem over a neighbour in a narrow strip.
 tree=cKDTree(q[idx])
 def circle(rad,steps):
  z=np.linspace(0,2*np.pi,steps,endpoint=False);return rad*np.c_[np.cos(z),np.sin(z)]
 shift=np.vstack([circle(r,k)for r,k in zip([.1,.18,.30,.48,.72,1.02,1.45,2.,2.8,3.7,5.,6.5,8.],[12,16,18,24,30,36,40,44,48,52,64,72,90])])
 candidates=water.buffer(.49).union(lakes.buffer(.38)).union(other)
 sh.prepare(candidates)
 log=[];taken=[]
 for j in np.where(hit)[0]:
  i=idx[j];u=q[i]+shift
  ok=~sh.contains_xy(candidates,*u.T)&~sh.intersects(solid,place(u,np.full(len(u),hull[j],object)))
  if not np.any(ok):continue
  v=u[ok];d,near=tree.query(v,k=2)
  gap=np.where(near[:,0]==j,d[:,1],d[:,0])
  if taken:gap=np.minimum(gap,cKDTree(taken).query(v)[0])
  score=np.linalg.norm(v-q[i],axis=1)+4.6*np.maximum(0.,1.36-gap)
  new=v[score.argmin()];log.append([names[i],*q[i],*new,np.linalg.norm(new-q[i])])
  # Seasonal variants share the same planting position.
  a=np.linalg.norm(q-q[i],axis=1)<.003
  q[a]=new;taken.append(new)
 out=sh.intersects(hard,place(q[idx],hull))&allowed[idx]
 import csv
 with open('model/树干与道路.csv','w',encoding='utf-8-sig')as fh:
  w=csv.writer(fh);w.writerow(['对象','原X','原Y','新X','新Y','平面退让m']);w.writerows(log)
 print('lower trunk envelopes',len(idx),before,len(log),int(sum(out)),[names[k]for k in idx[out]][:5])
 return q

if __name__=='__main__':
 from shoreplants import protect
 d,wet,x=protect()
 v=read('model/newroots.json');ss=read('spatial.json');I=read('anchors.json');nam=list(v.keys())
 pts=np.array([np.array(ss[n][1])[:3,3]+v[n]for n in nam])
 poly,idx=radiusList(nam,I,ss)
 g=place(pts[idx,:2],poly);box0=sh.bounds(poly)
 hit=sh.intersects(d,g);q=np.where(hit)[0]
 area=sh.area(sh.intersection(d,g[hit]))
 print('count',len(g),sum(hit),'area',round(float(area.sum()),3))
 from collections import Counter
 print(Counter((I[nam[i]][2]or I[nam[i]][7]).split(' · ')[0] for i in idx[q]).most_common(8))
 for i in q[np.argsort(-area)[:4]]:print(nam[idx[i]],box0[i].round(2))
 for j in range(len(g)):
  if nam[idx[j]]=='常绿冠层 · island_tree_01.124':print('waterbend',hit[j],g[j].distance(d),box0[j])

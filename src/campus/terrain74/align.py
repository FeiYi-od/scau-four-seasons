# SPDX-License-Identifier: GPL-3.0-only
"""Reconcile plan collisions against built facades without moving shared nodes apart.
All offsets are inferred, in the file coordinate system. Original survey ways stay immutable."""
from base74 import *
import scipy.sparse as sp
from scipy.sparse.linalg import spsolve
from scipy.optimize import minimize
def site(adding_doors):
 b=[];idx=[]
 from doorlines import thresholds,doorpoly
 for i,n,c,v,t,w in thresholds():
  if not domain2.covers(Point(c)) or not adding_doors:continue
  # The old foundation survey omitted the porch and its lowermost step.
  extra=1.34 if (i=='1065818658' and c[1]<302) else .265
  b.append(doorpoly(c,v,t,w,extra));idx.append('stair'+i)
 for i,n,g,u,v,h in read('blocks.json'):
  if not domain2.covers(Point(u,v)) or str(i)in {'1492101746','1492101743','1492101744','1492101745'}:continue
  ob=sh.from_geojson(g)
  if str(i)=='957193796':ob=ob.union(box(682.48,466.22,784.03,469.33))
  if str(i)=='205486720':ob=ob.union(box(-44.22,-394.85,31.51,-385.2))
  b.append(ob);idx.append(str(i))
 return np.array(b),np.array(idx)
def run(second=False):
 blocks,keys=site(second)
 tr=sh.STRtree(blocks)
 S=[(fitted(q),l) for q,l in lines()]
 # Select intrusions and their incident streets. The three elevated links are not an intrusion.
 adjust=set();tied=set();tethers=[]
 for q,l in S:
  k=q['id']
  if k in levels or k==914297533 or q['tags']['highway'].startswith('motorway'):continue
  ix=tr.query(l,predicate='dwithin',distance=.5*width(q)+.10)
  if len(ix):
   adjust.add(k);tied.update(map(tuple,l.coords))
 pool=[];active=set()
 for q,l in S:
  if q['id']in adjust or tied.intersection(map(tuple,l.coords)):
   pool.append((q,l));active.add(q['id'])
  else:tethers.extend(map(tuple,l.coords))
 for i in skip|set(levels)|{914297533}:
  if i in ids:tethers.extend(map(tuple,ids[i]['xy']))
 tethers=set(tethers)
 sites={};xy=[];edges=[];curves=[];groups=[];near=[]
 for q,l in pool:
  k=q['id'];ind=[]
  for v in sh.segmentize(l,2.71).coords:
   if v not in sites:sites[v]=len(xy);xy.append(v)
   ind.append(sites[v])
  ind=np.array(ind);groups.append(ind)
  edges.extend(np.c_[ind[:-1],ind[1:]]);curves.extend(np.c_[ind[:-2],ind[1:-1],ind[2:]])
 y=np.array(xy);d=len(y)
 ties=np.array([p in tethers for p in xy])
 ed=np.array(edges);curve=np.array(curves);dv=y[ed[:,1]]-y[ed[:,0]];dist=np.maximum(.5,np.linalg.norm(dv,axis=1))
 D=sp.csr_matrix((np.r_[-1/dist,1/dist],(np.tile(np.arange(len(ed)),2),ed.T.ravel())),shape=(len(ed),d))
 i,j,k=curve.T
 da=np.maximum(.45,np.linalg.norm(y[i]-y[j],axis=1));db=np.maximum(.45,np.linalg.norm(y[k]-y[j],axis=1))
 coef=np.array([1/da,-1/da-1/db,1/db])*2/(da+db)
 C=sp.csr_matrix((coef.ravel(),(np.tile(np.arange(len(curve)),3),curve.T.ravel())),shape=(len(curve),d))
 weights=np.where(ties,500.,1.)
 # Keep the western close-up shoulder and measured Yuehan lines in registration.
 weights[(y[:,0]>-602)&(y[:,0]<-590)&(np.abs(y[:,1]-295)<4)]=220.
 for ix,(q,l) in zip(groups,pool):
  if q['id'] in levels or q['id']==914297533:weights[ix]=1e4
  if q['id']==1052608578:weights[ix]=.39
 H=sp.diags(weights**2)+D.T@D*51+C.T@C*4250
 H=sp.block_diag([H,H]).tocsr()
 # Always constrain samples between the control vertices. Shared intersections use one unknown.
 A=[];B=[];radii=[];ways=[]
 for ix,(q,l) in zip(groups,pool):
  if q['id'] in levels or q['id']==914297533:continue
  a=np.repeat(ix[:-1],4);b=np.repeat(ix[1:],4)
  A.extend(a);B.extend(b);radii.extend([.5*width(q)+.84]*len(a));ways.extend([q['id']]*len(a))
 A=np.array(A);B=np.array(B);radii=np.array(radii);ways=np.array(ways)
 U=np.tile(np.arange(4)*.25,len(A)//4)
 P=sp.csr_matrix((np.r_[1-U,U],(np.tile(np.arange(len(U)),2),np.r_[A,B])),shape=(len(U),d))
 p0=P@y
 # The unconstrained road may be inside a porch. Use a solved shell-only
 # iterate to orient the halfspaces consistently, never an inverted approach normal.
 ref=ROOT/'reference_offsets.npz'
 if second:
  z=np.load(ref);tab=cKDTree(z['old']);td,ti=tab.query(y)
  ref0=p0+P@(z['delta'][ti]*(td<.03)[:,None])
 else:ref0=p0
 ia,ib=tr.query(sh.points(ref0),predicate='dwithin',distance=radii+5.1)
 p=ref0[ia];ob=blocks[ib]
 q=sh.get_coordinates(sh.shortest_line(sh.points(p),sh.boundary(ob))).reshape(-1,2,2)[:,1]
 R=p-q;L=np.linalg.norm(R,axis=1)
 R/=np.maximum(1e-9,L[:,None]);inside=sh.contains(ob,sh.points(p));R[inside]*=-1
 # Push the road past the outward-facing edge of a protruding flight.
 for i in np.unique(ib):
  if not keys[i].startswith('stair'):continue
  v=np.flatnonzero(ib==i)
  a=np.array(blocks[i].exterior.coords)
  front=a[:2].mean(0);fwd=front-a[2:4].mean(0);fwd/=np.linalg.norm(fwd)
  z=(np.sum((p[v]-front)*fwd,1)>-2.95)&(np.abs((p[v]-front)@((a[0]-a[1])/np.linalg.norm(a[0]-a[1])))<.5*np.linalg.norm(a[0]-a[1])+.16)
  R[v[z]]=fwd;q[v[z]]=front
  radii[ia[v]]=np.minimum(radii[ia[v]],np.array([width(fitted(ids[w]))*.5+.415 for w in ways[ia[v]]]))
 # At an internal north porch the opposite wall is not a valid preferred exit.
 north=(keys[ib]=='957193796')&(ways[ia]==1052608578)&(p[:,0]>679)&(p[:,0]<786)
 R[north]=[0,1];q[north,1]=469.33
 near=(keys[ib]=='205486720')&(ways[ia]==854103394)&(p[:,0]>-45)&(p[:,0]<34)
 R[near]=[0,1];q[near,1]=-385.20
 keep=~((np.linalg.norm(R,axis=1)<.5)|((keys[ib]=='957193796')&(ways[ia]==1052608578)&~north))
 ia,ib,R,p,q=[v[keep]for v in (ia,ib,R,p,q)]
 E=sp.hstack([P[ia].multiply(R[:,j,None]) for j in [0,1]]).tocsr()
 b=radii[ia]-np.sum((p0[ia]-q)*R,axis=1)
 # Smooth positive part, solve penalised constrained least squares by active set.
 print('candidates',len(adjust),'shared',len(pool),'variables',d,'pairs',len(b),flush=True)
 delta=np.zeros(2*d)
 for mult in (1.6,6.,18.,60.):
  for it in range(15):
   violation=b-E@delta
   mask=violation>0.;V=E[mask];weight=(mult**2)
   x=spsolve(H+weight*V.T@V,weight*(V.T@b[mask]))
   loss=lambda z: float(z@(H@z)+weight*np.square(np.maximum(0,b-E@z)).sum())
   m=1.;v=loss(delta)
   while m>1e-5 and loss(delta+(x-delta)*m)>v:m*=.5
   delta+=m*(x-delta)
   if np.max(np.abs(x-delta))<1e-4 and (mask==(b-E@delta>0)).all():break
  print(mult,it,np.percentile(b-E@delta,[50,95,100]).round(3),flush=True)
 h=delta.reshape(2,-1).T
 shift=np.linalg.norm(h,axis=1);h[shift<.015]=0;h[ties]=0
 if not second:
  np.savez(ref,old=y,delta=h)
  return run(True)
 np.savez('alignment.npz',old=y,delta=h)
 plan={};samples=[]
 for ix,(q,l) in zip(groups,pool):
  k=q['id']
  if not h[ix].any():continue
  pts=y[ix]+h[ix]
  n=LineString(pts).simplify(.018)
  plan[waykey(q)]=np.array(n.coords).round(5).tolist()
  samples.append([k,q['name'],round(float(shift[ix].max()),4),round(l.length,2),round(n.length,2)])
  if not n.is_simple and l.is_simple:print('tangle',k)
 print('changed',len(samples),sorted(samples,key=lambda x:-x[2])[:11],flush=True)
 Path('alignment.json').write_text(json.dumps(plan,separators=(',',':')))
 import csv
 with open('alignments.csv','w',encoding='utf-8-sig') as f:
  w=csv.writer(f);w.writerow(['底图编号','道路','最大推移m','底图长m','拟合长m']);w.writerows(samples)
if __name__=='__main__':run()

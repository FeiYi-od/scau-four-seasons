# SPDX-License-Identifier: GPL-3.0-only
"""Constrain the pavement on both sides of the top-of-ramp joints. Solve in
XY, with each overlapping face represented by exact barycentric coordinates.
Keep oblique support walls under the finish. The deck centreline never rolls."""
from undercheck import lane,levels
from pathlib import Path
from scipy.sparse import coo_matrix,csr_matrix,hstack,vstack,eye,diags
from scipy.optimize import linprog
from scipy.spatial import cKDTree
import numpy as np,shapely as sh,sys
def cr(u,v):return u[:,0]*v[:,1]-u[:,1]*v[:,0]
def bary(t,x):
 a=t[:,1,:2]-t[:,0,:2];b=t[:,2,:2]-t[:,0,:2];y=x-t[:,0,:2]
 det=cr(a,b)
 s=cr(y,b)/det;r=cr(a,y)/det
 return np.c_[1-s-r,s,r]
def fit(p,t,k,deck):
 d,labels,q,tr=deck
 g={'drive':.08154,'verge':.09453,'foot':.26}[k]
 ix=[];weights=[];diff=[];sites=[]
 for j in range(0,len(t),130000):
  face=p[t[j:j+130000]]
  i,z=tr.query(sh.box(*face[:,:,:2].min(1).T,*face[:,:,:2].max(1).T))
  if not len(z):continue
  ok=(face[i,:,2].max(1)>d[z,:,2].min(1)-.27)&(face[i,:,2].min(1)<d[z,:,2].max(1)+.27)
  i=i[ok];z=z[ok]
  if not len(z):continue
  poly=sh.polygons(face[i,:,:2]);valid=sh.area(poly)>1.e-7
  i=i[valid];z=z[valid]
  shapes=sh.intersection(poly[valid],q[z]);xy,b=sh.get_coordinates(shapes,return_index=True)
  ind=t[i[b]+j];W=bary(p[ind],xy);delta=(p[ind,2]*W).sum(1)-levels(d[z[b]],xy)
  ok=(abs(delta)<.28)
  ix.append(ind[ok]);weights.append(W[ok]);diff.append(delta[ok]);sites.append(labels[z[b[ok]]])
 I=np.vstack(ix);W=np.vstack(weights);Z=np.concatenate(diff);way=np.concatenate(sites)
 critical=(Z>.015)
 active=np.zeros(len(p),bool);active[I[critical]]=True
 if not active.any():return np.zeros(len(p))
 # Use four halo rings; cold outside points stay at their fitted elevations.
 for _ in range(4):active[t[active[t].any(1)]]=True
 lut=np.full(len(p),-1,int);lut[active]=np.arange(active.sum());n=active.sum()
 def mat(idx,coef):
  ii=lut[idx];u,v=np.where(ii>=0)
  return coo_matrix((coef[u,v],(u,ii[u,v])),shape=(len(idx),n)).tocsr()
 use=active[I].any(1);B=mat(I[use],W[use]);rhs=Z[use]
 adjacent=t[active[t].any(1)]
 p0=p[adjacent]
 a=p0[:,1,:2]-p0[:,0,:2];b=p0[:,2,:2]-p0[:,0,:2]
 ok=abs(cr(a,b))>1.2e-4
 a=a[ok];b=b[ok];adjacent=adjacent[ok];p0=p0[ok]
 de=cr(a,b)
 U=np.c_[a[:,1]-b[:,1],b[:,1],-a[:,1]]/de[:,None]
 V=np.c_[b[:,0]-a[:,0],-b[:,0],a[:,0]]/de[:,None]
 limits=[];target=[]
 for angle in np.arange(8)*np.pi/8:
  c=np.cos(angle)*U+np.sin(angle)*V
  z=(c*p0[:,:,2]).sum(1)
  grad=np.maximum(g*.9807,abs(z))
  M=mat(adjacent,c)
  limits.extend([M,-M]);target.extend([grad-z,grad+z])
 if k=='drive':
  # Height edits along bridgeheads must not roll the approach sideways.
  # Cap change in crossfall over several widths and at sub-metre intervals.
  from base74 import lines,asbuilt,width,fitted,path,levels as topways
  hit=cKDTree(p[active,:2]);tests=[]
  for q,line in lines('drive'):
   if q['id'] in topways:continue
   l=asbuilt(q,line);w=width(fitted(q));s=np.arange(.5,l.length,.65)
   if not len(s):continue
   uv,tan,n0=path(l,s,1.65);near=hit.query(uv,distance_upper_bound=w*.55+2.)[0]<np.inf
   if np.any(near):
    for frac in [.32,.395,.455]:
     off=n0[near]*(w*frac);tests.append(np.stack((uv[near]-off,uv[near]+off),1))
  if tests:
   pts=np.concatenate(tests).reshape(-1,2);kd=cKDTree(p[t,:2].mean(1))
   cand=t[kd.query(pts,k=28)[1]]
   with np.errstate(divide='ignore',invalid='ignore'):co=bary(p[cand.reshape(-1,3)],np.repeat(pts,28,0)).reshape(cand.shape)
   val=np.nan_to_num(co.min(2),nan=-1.e6);choose=val.argmax(1);r=np.arange(len(pts))
   sel=np.all(val[r,choose].reshape(-1,2)>-1.e-7,1)
   ix=cand[r,choose].reshape(-1,6)[sel];wt=co[r,choose].reshape(-1,6)[sel];wt[:,3:]*=-1.
   z=np.sum(p[ix,2]*wt,1);M=mat(ix,wt)
   dist=np.linalg.norm(np.diff(pts.reshape(-1,2,2),axis=1)[:,0],axis=1)[sel]
   cap=np.maximum(abs(z),dist*.0148)
   limits.extend([M,-M]);target.extend([cap-z,cap+z])
 grad=vstack(limits,format='csr');g0=np.concatenate(target)
 # Total variation on the displacements prevents sawtooth changes at short edges.
 ij=np.unique(np.sort(adjacent[:,[[0,1],[1,2],[2,0]]].reshape(-1,2),axis=1),axis=0)
 D=mat(ij,np.tile([1.,-1.],(len(ij),1)))
 b=len(rhs);h=len(ij)
 # L1 estimate with a hinge on the overlap gap. Both signs are independently measured.
 A=hstack((vstack([grad,B,-B,D,-D]),vstack([csr_matrix((len(g0),b)), -eye(b),-eye(b),csr_matrix((2*h,b))]),vstack([csr_matrix((len(g0)+2*b,h)),-eye(h),-eye(h)])))
 A=A.tocsr()
 c=hstack((A[:,:n],-A[:,:n],A[:,n:]),format='csr')
 R=np.r_[g0,.016-rhs,np.maximum(.053,-rhs)+rhs,np.zeros(2*h)]
 C=np.r_[np.ones(n*2),np.full(b,62.),np.full(h,1.2)]
 res=linprog(C,A_ub=c,b_ub=R,method='highs')
 assert res.success,res.message
 change=np.zeros(len(p));change[active]=res.x[:n]-res.x[n:2*n]
 after=Z+(W*change[I]).sum(1)
 print(k,n,'moved',np.sum(abs(change)>.0005),'from',np.round([Z.min(),Z.max()],4),'to',np.round([after.min(),after.max()],4),'flags',np.unique(way[after>.023]).tolist(),flush=True)
 return change
def shift(f,extra,p,t,delta,deck):
 out=dict(np.load(f/(extra+'.npz')));pts=out['p'];a=pts[:,:2].astype('d')
 used=np.flatnonzero(abs(delta)>1.e-7)
 if not len(used):return
 near=np.flatnonzero(cKDTree(p[used,:2]).query(a)[0]<5.)
 if not len(near):return
 # Transfer exactly the same displacement to the associated edge or paint.
 kd=cKDTree(p[t,:2].mean(1));i=kd.query(a[near],k=35)[1];ids=t[i]
 xy=np.repeat(a[near],i.shape[1],axis=0)
 with np.errstate(divide='ignore',invalid='ignore'):w=bary(p[ids.reshape(-1,3)],xy).reshape(ids.shape)
 best=np.nan_to_num(np.min(w,axis=2),nan=-1.e8).argmax(1);j=np.arange(len(near))
 valid=np.min(w[j,best],axis=1)>-.011
 update=(delta[ids[j,best]]*w[j,best]).sum(1)
 pts[near[valid],2]+=update[valid]
 if extra.startswith('e'):
  # Project the extended top of each retaining edge onto the actual paved
  # portion. Only lower a lip at the same elevation, never a second layer.
  surf,labels,q,tree=deck
  rows=pts.reshape(-1,4,3);seg=rows[:,2:,:].astype('d')
  lines=sh.linestrings(seg[:,:,:2]);ix,jx=tree.query(lines)
  l=sh.intersection(lines[ix],q[jx]);xy,idx=sh.get_coordinates(l,return_index=True)
  i=ix[idx];j=jx[idx]
  v=seg[i,1]-seg[i,0]
  s=np.sum(v[:,:2]*(xy-seg[i,0,:2]),axis=1)/np.maximum(np.sum(v[:,:2]**2,axis=1),1.e-14)
  above=seg[i,0,2]+v[:,2]*s-levels(surf[j],xy)
  use=(above>.012)&(above<.16)
  if np.any(use):
   dz=np.zeros(len(rows));np.maximum.at(dz,i[use],above[use]-.011)
   # Same endpoint shared by successive segments must stay at one height.
   sel=np.flatnonzero(np.repeat(dz>0.,2));uv=seg.reshape(-1,3)
   group=cKDTree(uv).query_ball_point(uv[sel],.0004)
   diff=np.zeros(len(uv))
   for q0,ij in zip(sel,group):np.maximum.at(diff,ij,dz[q0//2])
   rows[:,2:,2]-=diff.reshape(-1,2)
   print('edge',extra,int(np.sum(dz>0)),np.round(max(dz),4))
 np.savez(f/(extra+'.npz'),**out)
def run(folder):
 f=Path(folder);deck=lane(f)
 for k in ('drive','verge','foot'):
  file=f/(k+'.npz');src=dict(np.load(file));p=src['p'].astype('d');t=src['t']
  dz=fit(p,t,k,deck)
  shift(f,'e'+k,p,t,dz,deck)
  if k=='drive':shift(f,'marks',p,t,dz,deck)
  p[:,2]+=dz;src['p']=p.astype('f');np.savez(file,**src)
if __name__=='__main__':run(sys.argv[1]if len(sys.argv)>1 else 'model')

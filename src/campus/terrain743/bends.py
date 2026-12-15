# SPDX-License-Identifier: GPL-3.0-only
"""Refine nine short approaches and sags on the final triangulation. Do not
straighten the vertical alignment or level the well-formed rest of the slope."""
from base74 import *
from scipy.sparse import coo_matrix,csr_matrix,hstack,vstack,eye
from scipy.optimize import linprog
from join74 import bary,cr,shift,lane
import csv
focus={
 'drive':[(-431.5,272.7,6.7),(-366.5,83.1,5.4),(-428.4,294.8,5.5)],
 'foot':[(-425.,259.4,7.2),(-83.55,-555.64,5.2),(-385.9,-476.6,4.),(-156.1,-39.6,5.7),(-70.05,41.09,4.7),(885.65,-638.66,4.9)]}
def fit(key,p,t):
 # A joint solution for intersecting ways. Paired and half-width slopes
 # are both constrained. Every candidate point must lie on a real triangle.
 spots=focus[key];active=np.zeros(len(p),bool)
 for x,y,w in spots:active|=np.sum((p[:,:2]-[x,y])**2,axis=1)<w*w
 tri=t[active[t].any(1)]
 lut=np.full(len(p),-1,int);n=active.sum();lut[active]=np.arange(n)
 def mat(ix,c):
  v=lut[ix];i,j=np.where(v>=0)
  return coo_matrix((c[i,j],(i,v[i,j])),shape=(len(ix),n)).tocsr()
 near=cKDTree(p[active,:2]);cloud=[]
 for q,L in lines(key):
  if q['id'] in levels or (q['tags']['highway']=='steps'and q['id']!=853584758):continue
  l=asbuilt(q,L);w=width(fitted(q));z=sh.get_coordinates(sh.segmentize(l,3.))
  if np.min(near.query(z)[0])>w+4.:continue
  s=np.linspace(.035,l.length-.035,int(np.ceil(l.length/.30))+1)
  uv,tan,n0=path(l,s,1.8)
  ok=near.query(uv)[0]<(w*.5+2.5)
  if not np.any(ok):continue
  for r in (.29,.38,.46):
   of=w*n0[ok]*r;u=uv[ok]
   cloud.append(np.stack((u-of,u,u+of),axis=1))
 pts=np.concatenate(cloud);xy=pts.reshape(-1,2)
 kd=cKDTree(p[t,:2].mean(1));a=t[kd.query(xy,k=40)[1]]
 with np.errstate(all='ignore'):bc=bary(p[a.reshape(-1,3)],np.repeat(xy,40,axis=0)).reshape(a.shape)
 good=np.nan_to_num(bc.min(2),nan=-1e9);m=good.argmax(1);j=np.arange(len(m))
 ids=a[j,m].reshape(-1,3,3);weights=bc[j,m].reshape(-1,3,3)
 ok=(good[j,m].reshape(-1,3).min(1)>-1e-8)&(active[ids].any((1,2)))
 ids=ids[ok];weights=weights[ok];pts=pts[ok]
 z=(p[ids,2]*weights).sum(2)
 hz=[mat(ids[:,i],weights[:,i])for i in range(3)]
 # Maintain continuity of the through grade at intersections. Half-slope
 # headroom covers the road crown. All quantities here are in metres.
 soft=[];rhs=[];cost=[]
 def push(a,b,weight):soft.append(a);rhs.append(b);cost.append(np.full(len(b),weight))
 g=.017 if key=='drive' else .019
 for i,j in [(0,2),(0,1),(1,2)]:
  q=hz[i]-hz[j];err=z[:,i]-z[:,j]
  tol=np.linalg.norm(pts[:,i]-pts[:,j],axis=1)*(g if j-i==2 else g+.0095)
  keep=np.abs(err)>tol-.034
  val=48. if j-i==2 else 14.
  push(q[keep],(tol-err)[keep],val);push(-q[keep],(tol+err)[keep],val)
 # Resist unnecessary changes to the plotted centreline.
 push(hz[1],np.zeros(len(z)),.38);push(-hz[1],np.zeros(len(z)),.38)
 ij=np.unique(np.sort(tri[:,[[0,1],[0,2],[1,2]]].reshape(-1,2)),axis=0)
 D=mat(ij,np.tile([1.,-1.],(len(ij),1)))
 push(D,np.zeros(len(ij)),.88);push(-D,np.zeros(len(ij)),.88)
 pu=p[tri];a=pu[:,1,:2]-pu[:,0,:2];b=pu[:,2,:2]-pu[:,0,:2];det=cr(a,b)
 ok=np.abs(det)>1.e-6;det=det[ok];a=a[ok];b=b[ok];tri=tri[ok]
 u=np.c_[a[:,1]-b[:,1],b[:,1],-a[:,1]]/det[:,None]
 v=np.c_[b[:,0]-a[:,0],-b[:,0],a[:,0]]/det[:,None]
 hard=[];limit=[]
 for angle in np.arange(16)*np.pi/8:
  c=np.cos(angle)*u+np.sin(angle)*v
  dz=(p[tri,2]*c).sum(1);M=mat(tri,c)
  # Limit facet jumps along tight pedestrian turns in the existing grade.
  mx=np.maximum(dz,(.0798 if key=='drive' else .112))
  hard.append(M);limit.append(np.maximum(0,np.minimum(mx-dz,.026)))
 A=vstack(hard,format='csr');y=np.concatenate(limit)
 U=vstack(soft,format='csr');b=np.concatenate(rhs)
 B=vstack([hstack([A,-A,csr_matrix((len(y),len(b)))]),hstack([U,-U,-eye(len(b))])],format='csr')
 res=linprog(np.r_[np.ones(n*2)*.7,np.concatenate(cost)],A_ub=B,b_ub=np.r_[y,b],bounds=[(0,.034)]*(2*n)+[(0,None)]*len(b),method='highs')
 assert res.success,res.message
 d=np.zeros(len(p));d[active]=res.x[:n]-res.x[n:2*n]
 print(key,'active',n,'pairs',len(pts),'adjusted',np.sum(abs(d)>.0001),'range mm',np.round([min(d)*1000,max(d)*1000],2))
 return d
def run(folder):
 f=Path(folder);deck=lane(f);rows=[]
 for key in ['drive','foot']:
  file=f/(key+'.npz');a=dict(np.load(file));p=a['p'].astype('d');t=a['t'];dz=fit(key,p,t)
  for j in np.flatnonzero(abs(dz)>1.e-6):rows.append([key,j,*p[j],p[j,2]+dz[j],dz[j]])
  shift(f,'e'+key,p,t,dz,deck)
  if key=='drive':shift(f,'marks',p,t,dz,deck)
  p[:,2]+=dz;a['p']=p.astype('f');np.savez(file,**a)
 with (f/'bends.csv').open('w',encoding='utf-8-sig') as fp:
  w=csv.writer(fp);w.writerow('网格 点号 X Y 细修前Z 细修后Z 调整量m'.split());w.writerows(rows)
if __name__=='__main__':run(sys.argv[1] if len(sys.argv)>1 else 'model')

# SPDX-License-Identifier: GPL-3.0-only
"""Rounded iron and steel rails, base plates and return ends for exposed
straight entry flights. Width, height and spacing are visual estimates."""
import numpy as np
class Railing:
 def __init__(self):self.bars=[];self.flights=[]
 def tube(self,a,b,r,k=3):
  if np.linalg.norm(b-a)>.0001:self.bars.append([*a,*b,r,k])
 def stairs(self,i,x,N,T,W,H,rise,dd):
  s=np.cumsum(np.r_[0.,dd])
  n=len(dd)
  self.flights.append([i,*x,*N,W,H,rise,n,*dd])
  if n<4:return
  mid=.5*(s[:-1]+s[1:])
  z=H-rise*np.arange(1,n+1)
  for sign in (-1.,1.):
   c=x+sign*(W*.5-.115)*T
   def q(u,v):return np.r_[c+N*u,v]
   indices=[0]
   for j in range(1,len(dd)):
    if j==len(dd)-1 or (mid[j]-mid[indices[-1]]>.81) or dd[j]>.5 or dd[j-1]>.5:
     if (j==len(dd)-1 and mid[j]-mid[indices[-1]]<.35 and len(indices)>1):indices.pop()
     indices.append(j)
   # Add a continuous cylindrical return and an intermediate rail, without
   # running the pole through the centre of the open walkway.
   for j in indices:
    u,h=mid[j],z[j]
    self.tube(q(u,h-.022),q(u,h+.917),.020)
    self.tube(q(u,h-.002),q(u,h+.024),.054,4)
    self.tube(q(u,h+.024),q(u,h+.065),.028,4)
   flat=np.flatnonzero(dd>.53)
   for height,rad in [(.925,.026),(.478,.015)]:
    pts=[q(mid[0],z[0]+height)]
    for j in flat:
     pts.extend([q(s[j]+.1,z[j]+height),q(s[j+1]-.1,z[j]+height)])
    pts.append(q(mid[-1],z[-1]+height))
    for a,b in zip(pts,pts[1:]):
     v=(b-a)/np.linalg.norm(b-a);self.tube(a-v*.012,b+v*.012,rad)
    if rad>.02:
     for a in (pts[0],pts[-1]):self.tube(a-np.array([0,0,.09]),a+.002*np.array([0,0,1]),.022)
 def save(self,root,mats):
  import json
  (root/'landings.json').write_text(json.dumps(self.flights,ensure_ascii=False))
  if not self.bars:return {}
  a=np.asarray(self.bars);A=a[:,:3];B=a[:,3:6];D=B-A
  D/=np.linalg.norm(D,axis=1)[:,None]
  E=np.eye(3)[np.argmin(np.abs(D),axis=1)]
  U=np.cross(D,E);U/=np.linalg.norm(U,axis=1)[:,None]
  V=np.cross(D,U)
  k=12;t=np.arange(k)*np.pi*2./k
  v=a[:,6,None,None]*(np.cos(t)[None,:,None]*U[:,None,:]+np.sin(t)[None,:,None]*V[:,None,:])
  p=np.concatenate([A[:,None,:]+v,B[:,None,:]+v],axis=1).reshape(-1,3)
  i=np.arange(k);j=(i+1)%k
  tri=np.r_[np.c_[i,j,k+j],np.c_[i,k+j,k+i],np.c_[np.zeros(k-2,int),i[2:],i[1:-1]],np.c_[np.full(k-2,k),k+i[1:-1],k+i[2:]]]
  indices=(np.arange(len(a))[:,None,None]*(k*2)+tri[None]).reshape(-1,3)
  mm=np.repeat(a[:,-1].astype('i'),len(tri))
  np.savez(root/'stairmetal.npz',p=p.astype('f'),t=indices.astype('i'),m=mm,mats=np.array(mats))
  print('straight runs',len(self.flights),'with posts',sum(o[8]>=4 for o in self.flights))
  return {'R74.2 · 坡地楼梯 · 圆管扶手与踏步底座':'stairmetal'}

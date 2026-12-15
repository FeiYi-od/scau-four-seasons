# SPDX-License-Identifier: GPL-3.0-only
"""Place each existing lamp on the finished cambered verge or visible earth.
No new posts or parked vehicles. Keep each fixed pole upright. Aim displaced lamps toward their road."""
from cycleblocks import *
from toes import collect
from threshold744 import gateareas
from scipy.spatial import cKDTree
from collections import Counter
def original(src):
 p=np.load(Path(src)/'lamp.npz')['p'].reshape(-1,24,3).astype('d')
 return p,p[:,:4].mean(1)
class Site:
 def __init__(self,src,p):
  src=Path(src);self.F=Floor(src,p)
  self.envelopes=Barriers(src);self.tags=list(self.envelopes.ordered)+['路牙','出口净空','桥下层']
  self.areas=sh.STRtree(gateareas(collect(src),1.34,.145))
  self.banned=1<<self.envelopes.ordered['灯杆']
  exclude=[]
  for file in sorted(src.glob('span_*.npz')):
   z=np.load(file);v=z['p'][z['t'][z['m']==0]]
   if len(v):exclude.append(sh.polygons(v[:,:,:2]))
  self.deck=sh.STRtree(np.concatenate(exclude))
  self.asphalt=self.envelopes.asphalt
  self.walk=mainGeom()[1];sh.prepare(self.walk)
 def flag(self,xy):
  pts=sh.points(xy)
  a=self.envelopes.flag(pts,pts,clearance=.18)&~self.banned
  j,i=self.areas.query(pts,predicate='dwithin',distance=.15);a[j]|=1<<(len(self.tags)-2)
  j,i=self.deck.query(pts,predicate='dwithin',distance=.39);a[j]|=1<<(len(self.tags)-1)
  return a
 def describe(self,f):
  return {t:int(((f&(1<<j))>0).sum())for j,t in enumerate(self.tags)}
 def names(self,v):return '/'.join(s for k,s in enumerate(self.tags) if v&(1<<k))
 def ground(self,foot):
  h,lab=self.F.z(foot,True)
  return np.min(h,1),np.ptp(h,1),self.F.layer[lab[:,0]]
def orientation(site,p,xy):
 # A shifted pole can cross a narrow planted median. Align the arm with
 # the closest carriageway unless the actual lantern already faces a lane.
 pt=sh.points(xy);edge=site.envelopes.edge
 g=sh.shortest_line(pt,edge.geometries[edge.nearest(pt)])
 e=sh.get_coordinates(g).reshape(-1,2,2)
 t=e[:,1]-e[:,0];d=np.linalg.norm(t,axis=1);unit=t/np.maximum(1.e-6,d[:,None])
 arm=p[:,16:,:2].mean(1)-xy
 arm/=np.linalg.norm(arm,axis=1)[:,None]
 dot=(unit*arm).sum(1)
 on=sh.contains_xy(site.asphalt,*(xy+arm*1.18).T)
 return np.where((~on)&(dot<.51)&(d<1.91),np.arctan2(arm[:,0]*unit[:,1]-arm[:,1]*unit[:,0],dot),0.)
def solve():
 p,c=original(M);old=p.copy();xy=c[:,:2].copy()
 site=Site(M,xy);F=site.F
 oldz,sp,what=site.ground(p[:,:4,:2])
 f=site.flag(xy);print('initial',len(f),int((f>0).sum()),site.describe(f),flush=True)
 print('ground',np.round(np.percentile(oldz-c[:,2],[0,5,50,95,100]),3),int((sp>.095).sum()),flush=True)
 inside=sh.contains_xy(domain2,*xy.T)
 bad=(f>0)|(sp>.067)
 kd=cKDTree(xy);pairs=kd.query_pairs(r=2.22,output_type='ndarray')
 if len(pairs):bad[pairs[:,1]]=True
 print('original proximity',len(pairs),'conflicted origins',bad.sum(),flush=True)
 ref=xy.copy();working=~bad.copy();gone=[];all0=np.flatnonzero(bad)
 norm,T,mid,sd=site.envelopes.axes(xy)
 for i in all0:
  ok=False;foot=p[i,:4,:2]-xy[i]
  for maximum,far in [(4.6,False),(10.5,False),(20.,True)]:
   along=np.arange(-maximum,maximum+.01,.43)
   across=np.r_[.57,.78,1.02,1.24,1.5,1.77,2.1,2.51,2.93,3.52,4.22,np.clip(sd[i],.4,3.8)]
   if far:across=np.r_[across,5.,5.85,6.7,7.5]
   q=(mid[i]+T[i]*along[:,None,None]+norm[i]*across[None,:,None]).reshape(-1,2)
   theta=np.arange(24)*np.pi/12
   rot=np.c_[np.cos(theta),np.sin(theta)]
   length=np.arange(.38,min(maximum,10.),.46)
   q=np.vstack((q,(ref[i]+rot[None]*length[:,None,None]).reshape(-1,2)))
   dist=np.linalg.norm(q-ref[i],axis=1)
   q=q[dist<maximum+.55]
   if not len(q):continue
   q=q[site.flag(q)==0]
   if not len(q):continue
   sep=cKDTree(xy[working]).query(q)[0]
   valid=sep>(1.62 if far else 2.35)
   if not valid.any():continue
   q=q[valid];sep=sep[valid]
   h,r,layer=site.ground(q[:,None,:]+foot)
   ok0=(r<(.067 if far else .054))
   if not ok0.any():continue
   normal,t,g,offset=site.envelopes.axes(q)
   left=np.sum(normal*norm[i],1)
   dist=np.linalg.norm(q-ref[i],axis=1)
   score=dist+np.where(abs(sd[i])<3.,.44,.035)*(1.-left)+np.maximum(0.,4.8-sep)*.21+.24*abs(offset-.86)+1.0*(~sh.contains_xy(site.walk,*q.T))+np.maximum(0,abs(h-oldz[i])-.6)*.56+r*3
   j=np.argmin(np.where(ok0,score,1e8));xy[i]=q[j];working[i]=True;ok=True;break
  if not ok and not f[i] and sp[i]<.067 and cKDTree(xy[working]).query(xy[i])[0]>1.62:working[i]=True;ok=True
  if not ok:gone.append(i)
 print('unresolved',gone,flush=True)
 if gone:
  for j in gone:print(j,np.round(c[j],2),site.names(f[j]))
  raise ValueError('pole positions')
 p[:,:,:2]+=xy[:,None,:]-ref[:,None,:]
 h,r,layer=site.ground(p[:,:4,:2])
 p[:,:,2]+=(h-.135-c[:,2])[:,None]
 shift=np.linalg.norm(xy-ref,axis=1);retest=site.flag(xy)
 angle=orientation(site,p,xy)*(shift>.1)
 cs=np.cos(angle);sn=np.sin(angle);e=p[:,8:,:2]-xy[:,None]
 p[:,8:,0]=xy[:,0,None]+e[:,:,0]*cs[:,None]-e[:,:,1]*sn[:,None]
 p[:,8:,1]=xy[:,1,None]+e[:,:,0]*sn[:,None]+e[:,:,1]*cs[:,None]
 print('redirected',np.count_nonzero(angle))
 with open(M/'路灯分布.csv' ,'w',encoding='utf-8-sig')as a:
  w=csv.writer(a);w.writerow('编号 原X 原Y 原底Z 新X 新Y 新底Z 水平位移m 原冲突类别 原底部高出地面m 现落点 底部埋入最小值m 灯臂修正角度'.split())
  for i,pt in enumerate(c):w.writerow([i,*np.round(pt,5),*np.round(xy[i],5),round(h[i]-.135,5),round(shift[i],5),site.names(f[i]),round(pt[2]-oldz[i],5),layer[i],.135,round(np.rad2deg(angle[i]),4)])
 print('after',sum(retest>0),np.sum(shift>.001),np.round(np.percentile(shift[bad],[50,90,100]),3),flush=True)
 assert not retest.any()
 np.savez(M/'lamp.npz',p=p.astype('f').reshape(-1,3))
if __name__=='__main__':solve()

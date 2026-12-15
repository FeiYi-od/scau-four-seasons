# SPDX-License-Identifier: GPL-3.0-only
"""Solve individual parked bike poses on final hardscape, keeping identifiers
and existing types. Never rescale or remove an instance to solve a collision."""
from cycleblocks import *
from collections import defaultdict
from time import monotonic
def pose_floor(floor,idx,xy,ang):
 # Rotate around each model's axle line in its own coordinates.
 heel=feet0()[idx]
 v=transfer(heel,ang)
 h,what=floor.z(xy[:,None,:]+v[:,:,:2],True)
 gap=h-v[:,:,2]
 wheelbase=(heel[:,1,0]-heel[:,0,0])
 adjust=(gap[:,0]-gap[:,1])/wheelbase
 r=ang.copy();r[:,1]+=adjust
 q=np.c_[xy,gap.mean(1)]
 return q,r,h,what
def exact(floor,idx,pos,ang):
 # Evaluate the entire lower tyre envelope, not a proxy for the axles.
 # Re-select the contact patch after every pitch change.
 proto=templates()
 offsets=np.zeros((len(idx),3));where=np.zeros((len(idx),3,2))
 keys=np.asarray([rows[i][2]for i in idx])
 for key in np.unique(keys):
  n=np.flatnonzero(keys==key)
  shoe=proto[key].p
  points=transfer(shoe[None,:,:]*scale[idx[n],None,:],ang[n])+pos[n,None,:]
  delta=points[:,:,2]-floor.z(points[:,:,:2])
  a=0
  for j,b in enumerate(proto[key].foot0):
   off=delta[:,a:a+b]
   k=np.argmin(off,1)
   offsets[n,j]=off[np.arange(len(n)),k]
   where[n,j]=points[np.arange(len(n)),k+a,:2]
   a+=b
 return offsets,where
def reseat(floor,i,pos,ang):
 # Fit the two real tyres and the side stand separately. A centre stand
 # may have two pads. Match the first one to meet the paving.
 p,r=pos.copy(),ang.copy()
 live=np.arange(len(i))
 best=np.full(len(p),np.inf)
 bp=p.copy();br=r.copy()
 for rep in range(7):
  if not len(live):break
  h=live
  q,w=exact(floor,i[h],p[h],r[h])
  err=np.max(abs(q),1)
  u=h[err<best[h]]
  bp[u]=p[u];br[u]=r[u];best[h]=np.minimum(err,best[h])
  use=err>.00014;live=h[use]
  if not len(live):break
  # Small-angle roll and pitch components in each bike's local frame.
  q=q[use];v=w[use]-p[live,None,:2];a=r[live,2]
  fwd=np.stack([np.cos(a),np.sin(a)],1)
  x=(v*fwd[:,None,:]).sum(2);y=(v*(fwd[:,None,::-1]*[-1.,1.])).sum(2)
  b=np.stack((np.ones_like(x),y,-x),axis=2)
  ctl=np.linalg.solve(b,-q[...,None])[...,0]
  p[live,2]+=np.clip(ctl[:,0],-.12,.12)
  r[live,:2]+=np.clip(ctl[:,1:3],-.187,.187)
 return bp,br
def dirwrap(a):return (a+np.pi)%(2*np.pi)-np.pi
class Seats:
 def __init__(self,path=M):
  self.F=Floor(path);self.b=Barriers(path)
  self.pos=xy0.copy();self.ang=ang0.copy()
  self.geom=np.empty(N,object);self.foot=np.empty(N,object)
  self.done=np.zeros(N,bool);self.steps=['']*N
  self.tight=np.full(N,99.)
  sh.prepare(self.b.asphalt)
  self.n,self.t,self.path,self.d=self.b.axes(xy0[:,:2])
  # Sign the along-road direction according to the old bike heading.
  a=np.arctan2(self.t[:,1],self.t[:,0]);flip=abs(dirwrap(a-ang0[:,2]))>np.pi/2.
  self.t[flip]*=-1
  self.along=np.arctan2(self.t[:,1],self.t[:,0])
  self.jitter=.038*np.sin(xy0[:,0]*4.423+xy0[:,1]*.3812)
  self.banned=defaultdict(list)
  self.start=monotonic()
 def state(self,label):
  miss=ids[~self.done];print(label,'elapsed',round(monotonic()-self.start,2),'unresolved',len(miss),Counter(labels[miss].tolist()),flush=True)
 def candidates(self,i,x,yaw,basecost,phase,more=False):
  # Fast reject steep, split-level or unsafe footprints before exact envelopes.
  if not len(i):return
  a=ang0[i].copy();a[:,2]=dirwrap(yaw);a[:,1]=0.
  p,a,h,w=pose_floor(self.F,i,x,a)
  same=(w[:,0]==w[:,1])|(abs(h[:,0]-h[:,1])<.022)
  ok=(np.abs(a[:,1])<(.089 if more else .078))&same
  center=self.F.z(x);mid=abs(center-p[:,2])
  ok&=mid<(.062 if more else .037)
  ok&=~sh.contains_xy(self.b.asphalt,*x.T)
  # Both wheels on hard ground take priority. A course or plaza-anchored
  # bicycle keeps the local background whenever possible.
  score=basecost+.17*np.minimum(abs(dirwrap(yaw-ang0[i,2])),1.6)+np.abs(a[:,1])*2+.72*mid
  score+=np.where(self.F.hard[w].all(1),0.,np.where(labels[i]=='校道',.67,.17))
  score+=~same*.34
  if self.banned:
   for tag in np.unique(i):
    if tag not in self.banned:continue
    loc=np.flatnonzero(i==tag)
    for pt,rot in self.banned[tag]:
     ok[loc]&=~((np.linalg.norm(x[loc]-pt,axis=1)<.19)&(abs(dirwrap(yaw[loc]-rot))<.175))

  # Predict transverse stability and reject a front wheel at the edge of a cut.
  u=np.where(ok)[0]
  if not len(u):return
  v=np.stack([np.cos(yaw[u]),np.sin(yaw[u])],1);n=v[:,::-1]*[1,-1]
  extra=np.stack([x[u]-.144*n,x[u]+.144*n,x[u]-.686*v,x[u]+.682*v],1)
  back=self.F.z(extra)
  valid=(np.max(abs(back[:,:2]-center[u,None]),axis=1)<(.057 if more else .037))&(np.max(abs(back[:,2:]-h[u]),axis=1)<(.071 if more else .047))
  u=u[valid]
  if not len(u):return
  # Coarse box for secondary grids. The first row and all retained candidates
  # are also tested on each real 3D bike hull.
  if len(u)>4800:
   env=np.array([[-.76,-.161],[.43,-.31],[.76,-.116],[.76,.116],[.43,.31],[-.76,.161]])
   bxy=x[u,None,:]+v[valid,None,:]*env[None,:,0:1]+n[valid,None,:]*env[None,:,1:]
   coarse=sh.polygons(bxy)
   fxy=x[u,None,:]+v[valid,None,:]*np.array([[[-.69],[.69]]])
   fxy=sh.linestrings(fxy)
   u=u[self.b.flag(coarse,fxy)==0]
  if not len(u):return
  known=sh.STRtree(self.geom[self.done]) if self.done.any() else None
  if known is not None:
   z=sh.points(x[u]);jj=known.query(z,predicate='dwithin',distance=.20)[0]
   free=np.ones(len(u),bool);free[jj]=False;u=u[free]
  bins=defaultdict(list)
  for k in u[np.argsort(score[u],kind='stable')]:bins[i[k]].append(int(k))
  take=5 if more else 3;rounds=12 if more else 5
  for rep in range(rounds):
   if not bins:break
   arr=[k for j,vv in bins.items() if not self.done[j] for k in vv[rep*take:rep*take+take]]
   if not arr:break
   sel=np.array(arr);idx=i[sel]
   if self.banned:
    cp,cr=reseat(self.F,idx,p[sel],a[sel])
    gaps,_=exact(self.F,idx,cp,cr)
    valid=(np.abs(gaps).max(1)<.0009)&(abs(cr[:,0])<.222)&(abs(cr[:,1])<.094)
    if not valid.any():continue
    sel=sel[valid];idx=i[sel];p[sel]=cp[valid];a[sel]=cr[valid]
   g=footprint(idx,p[sel],a[sel]);f=footprint(idx,p[sel],a[sel],True)
   valid=self.b.flag(g,f,clearance=.009)==0
   if self.done.any():
    tr=sh.STRtree(self.geom[self.done])
    hit=tr.query(g,predicate='dwithin',distance=.018)[0];valid[hit]=False
   live=np.flatnonzero(valid)
   if not len(live):continue
   pairs=sh.STRtree(g[live]).query(g[live],predicate='dwithin',distance=.019)
   # Pick the least-deformed usable solution. Give priority to models with
   # plausible existing sites and discourage leapfrogging a neighbouring row.
   nbr=defaultdict(list)
   for u0,v0 in zip(*pairs):
    if u0!=v0:nbr[u0].append(v0)
   blocked=np.zeros(len(live),bool)
   for m in np.argsort(score[sel[live]],kind='stable'):
    if blocked[m]:continue
    l=live[m];k=sel[l];j=i[k]
    if self.done[j]:continue
    self.pos[j]=p[k];self.ang[j]=a[k];self.geom[j]=g[l];self.foot[j]=f[l];self.done[j]=True;self.steps[j]=phase;self.tight[j]=float(score[k])
    blocked[nbr[m]]=True
 def sweep(self,ix,delta,ph,soft=False):
  if not len(ix):return
  ids0=[];xy=[];yaw=[];score=[]
  for d,t,orient in delta:
   if orient=='original':
    q=xy0[ix,:2]+d*self.n[ix]+t*self.t[ix];theta=ang0[ix,2]
   elif orient=='step':
    q=xy0[ix,:2]+np.array([d,t]);theta=ang0[ix,2]
   elif orient=='right':
    q=xy0[ix,:2]+np.array([d,t]);theta=ang0[ix,2]+np.pi*.5
   else:
    q=self.path[ix]+d*self.n[ix]+t*self.t[ix]
    theta=self.along[ix]+self.jitter[ix]+orient if orient!=None else ang0[ix,2]
   cost=np.linalg.norm(q-xy0[ix,:2],axis=1)+abs(t)*.11
   if orient is None:cost-=.12
   keep=cost<(3.37 if isinstance(orient,(float,type(None)))else 11.97)
   ids0.append(ix[keep]);xy.append(q[keep]);yaw.append(theta[keep]);score.append(cost[keep])
  self.candidates(np.concatenate(ids0),np.vstack(xy),np.concatenate(yaw),np.concatenate(score),ph,soft)
 def compute(self):
  self.sweep(ids,[(0.,0.,'original')],'原位')
  self.state('retain')
  road=(labels=='校道')
  for k,shifts in enumerate([[0.,.20,-.20],[.42,-.42,.82,-.82,1.21,-1.21,1.64,-1.64]]):
   ix=ids[road&~self.done]
   self.sweep(ix,[(d,t,ori)for t in shifts for d,ori in [(.566,0.),(.64,0.),(.54,np.pi),(.705,0.),(1.92,None),(2.08,None),(1.54,0.),(1.72,0.),(2.23,0.),(2.55,None)]],'沿路缘调整')
   self.state('edge'+str(k))
  for m in [0,1]:
   ix=ids[~self.done]
   if len(ix)==0:break
   rs=[.15,.32,.5,.76,1.,1.27,1.56,1.96]if not m else [2.25,2.65,3.,3.42,4.,4.85,5.4,6.25,7.5,9.,10.5]
   n=14 if m==0 else 32
   for flag in (['step','right'] if not m else ['step','right']):
    self.sweep(ids[~self.done],[(r*np.cos(t),r*np.sin(t),flag)for r in rs for t in np.arange(n)*np.pi*2/n],'同场地退让',True)
   self.state('patch'+str(m))
  if (~self.done).any():
   for i in ids[~self.done][:22]:print('still',i,names[i],xy0[i].round(3),flush=True)
  if not self.done.all():raise ValueError('unresolved cycle candidates')
  jj=ids[self.done]
  self.pos[jj],self.ang[jj]=reseat(self.F,jj,self.pos[jj],self.ang[jj])
  for attempt in range(12):
   g=footprint(ids,self.pos,self.ang);w=footprint(ids,self.pos,self.ang,True)
   hit=self.b.flag(g,w)
   pair=pairhits(g)
   dz,_=exact(self.F,ids,self.pos,self.ang)
   bad=(hit>0)|(np.abs(dz).max(1)>.001)|(np.abs(self.ang[:,1])>.095)|(np.abs(self.ang[:,0])>.223)
   bad[pair[1]]=True
   if not np.any(bad):break
   jj=ids[bad]
   print('heel check',attempt,len(jj),flush=True)
   self.done[jj]=False;self.geom=g;self.foot=w
   for j in jj:self.banned[j].append((self.pos[j,:2].copy(),self.ang[j,2]))
   # Some very thin grade breaks are invisible to the initial two-point test.
   self.sweep(ids[bad&road],[(d,t,o)for t in [0.,-.21,.21,-.65,.65] for d,o in [(.57,0.),(.622,0.),(.57,np.pi),(1.63,0.)]],'沿路缘复位')
   for phase in range(3):
    free=ids[~self.done]
    if len(free)==0:break
    rs=[.22,.37,.59,.9,1.24,1.59,1.93] if not phase else [2.42,2.83,3.4,4.,5.,6.2]
    if phase==2:rs=np.arange(.21,11.55,.19)
    aa=76 if phase==2 else 18
    self.sweep(free,[(r*np.cos(t),r*np.sin(t),flag) for flag in ['step','right'] for r in rs for t in (np.arange(aa)+attempt*.21)*2*np.pi/aa],'避开坡折',True)
   if not self.done.all():raise ValueError(np.where(~self.done))
   self.pos[jj],self.ang[jj]=reseat(self.F,jj,self.pos[jj],self.ang[jj])
  else:raise ValueError('unable to support '+str(jj))
  np.savez(M/'cycle743.npz',pos=self.pos,rot=self.ang,tags=self.steps)
 def report(self):
  p=self.pos;a=self.ang
  g=footprint(ids,p,a);w=footprint(ids,p,a,True)
  hit=self.b.flag(g,w,True)
  pair=pairhits(g)
  dz,_=exact(self.F,ids,p,a)
  dist=np.linalg.norm(p[:,:2]-xy0[:,:2],axis=1)
  print('changed',sum(dist>.001),'displacements',percent(dist),'pairs',len(pair[0]),'delta_z max',np.abs(dz).max(),flush=True)
  for j in ids[(hit>0)|(np.abs(dz).max(1)>.004)|(np.abs(a[:,1])>.121)][:22]:print('bad',j,hit[j],names[j],p[j].round(3),dz[j].round(4),a[j].round(4))
  for j in np.argsort(-dist)[:6]:print('moved',j,names[j],xy0[j].round(2),p[j].round(2))
if __name__=='__main__':
 x=Seats()
 if len(sys.argv)>1:
  v=np.load(sys.argv[1]);x.pos=v['pos'];x.ang=v['rot']
 else:x.compute()
 x.report()

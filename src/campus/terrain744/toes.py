# SPDX-License-Identifier: GPL-3.0-only
from landingqa import *
from contacts import grid,heightbed
from types import SimpleNamespace as NS
from groundface import Pavement
M=Path('model')
def collect(src=M):
 lut={(i,round(float(x[0]),2),round(float(x[1]),2)):(x,n,t,w)for i,label,x,n,t,w in thresholds()}
 rows=list(csv.reader(open(M/'doorfinal.csv',encoding='utf-8-sig')))[1:]
 pads=read(M/'pad.json');ans=[]
 for key,category in [('stairs','顺坡接台阶'),('returnT','沿墙转向')]:
  raw=np.load(src/(key+'.npz'));inds=np.flatnonzero(raw['m'][::12]==0)
  Q=top(src,key);stairs=[r for r in rows if r[-1]==category]
  q=0
  for j,r in enumerate(stairs):
   n=int(r[5]);a=Q[q:q+n];ii=inds[q:q+n]
   x,d,v,w=lut[(r[0],round(float(r[2]),2),round(float(r[3]),2))]
   H=pads[r[0]][4]-.0705
   if key=='returnT':
    H+=.515;d=v if (a[0].mean(0)[:2]-x)@v>0 else -v
   g=np.array([-d[1],d[0]])
   width=np.linalg.norm(a[-1,1,:2]-a[-1,0,:2])
   Z=a[:,0,2];pitch=(H-Z[-1])/n
   pts=a[:,:,:2].reshape(-1,2);s=pts@d
   tip=(a[-1].mean(0)[:2]+d*(s.max()-a[-1].mean(0)[:2]@d));length=s.max()-s.min()
   assert np.allclose(H-np.arange(1,n+1)*pitch,Z,atol=2.e-5)
   assert np.ptp(pts@g)<width+.0005
   ans.append(NS(j=j,i=r[0],label=r[1],n=n,Z=Z,tip=tip,T=g,D=d,length=length,w=width,H=H,pitch=pitch,key=key,q=q,idx=ii,src=a,x=x,row=r))
   q+=n
  assert q==len(Q)
 return ans
def taps(a,M=17):
 # Densified probes around all corners and mid-lines of the actual stone.
 V=a.src
 S=np.linspace(-.499,.499,M)
 q=V.mean(1)[:,None,None,:2]+(V[:,1,:2]-V[:,0,:2])[:,None,None,:]*S[None,:,None,None]+(V[:,3,:2]-V[:,0,:2])[:,None,None,:]*np.linspace(-.499,.499,5)[None,None,:,None]
 return q
def toe(a,st=(.03,.26,.63,1.,1.5),m=13):
 return a.tip[None,None,:]+a.T[None,None,:]*a.w*np.linspace(-.49,.49,m)[None,:,None]+a.D[None,None,:]*np.array(st)[:,None,None]
def inquiry(P,k,group):
 Q=[k(a)for a in group];d=P(np.vstack([p.reshape(-1,2)for p in Q]),True)
 i=0
 for p in Q:
  num=p.size//2
  yield tuple(v[i:i+num].reshape(p.shape[:-1])for v in d)
  i+=num
def inspect(src=M):
 group=collect(src);bed=np.load(src/'final.npz')['bed'];P=Pavement(src,bed,detailed=True)
 # Hard surface independent of soil
 P.ground=np.full_like(bed,-300.)
 Hs=list(inquiry(P,taps,group));Ts=list(inquiry(P,toe,group))
 log=[]
 for a,(h,road,_),(zz,ff,_)in zip(group,Hs,Ts):
  from localpatch import local
  u=taps(a);z=local(src,bed,u.reshape(-1,2)).reshape(u.shape[:-1])
  X=toe(a);soil=local(src,bed,X.reshape(-1,2)).reshape(X.shape[:-1])
  var=np.arange(1,a.n+1)[:,None,None]
  clearance=a.Z[:,None,None]-h;bare=a.Z[:,None,None]-z
  before=a.Z[-1]-np.maximum(soil,zz)
  min_hard=np.max((h+.022-a.Z[:,None,None])/var)*a.n
  need=np.clip(min_hard,0,1)
  gap=a.Z[-1]+need-np.maximum(soil,zz)
  rec=[a.i,a.key,a.j,a.n,a.w,*a.tip,a.pitch,np.min(bare),np.min(clearance),need,a.pitch-need/a.n,before[0].min(),before[0].max(),gap[0,6],gap[1,6],gap[2,6],np.ptp(gap[0]),road.sum(),ff[0].sum(),ff[2].sum(),gap[1].min(),gap[1].max()]
  log.append(rec)
 with open('profile744.csv','w',encoding='utf-8-sig') as f:
  w=csv.writer(f);w.writerow('id k j n w x y pitch soilhard pavemin lift newrise minbefore maxbefore mid mid2 mid3 spread paveN outN approachN minL maxL'.split());w.writerows(log)
 a=np.array([r[2:]for r in log],float)
 for desc,j in [('min soil',6),('min pave',7),('new rise',9),('mid',12),('mid2',13),('mid3',14),('spread',15)]:
  print(desc,np.round(np.percentile(a[:,j],[0,5,50,95,100]),3))
 for rr in log:
  if rr[10]>.001:print(rr[0],rr[1],rr[2],rr[3],np.round([rr[j]for j in [7,9,10,11,14,15,16,17,19,20]],3))
if __name__=='__main__':inspect()

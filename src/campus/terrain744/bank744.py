# SPDX-License-Identifier: GPL-3.0-only
"""Regrade only the soil in the final metres below a stair or beside a toe.
Adjacent public walking and driving surfaces keep all of their real vertices."""
from toes import *
from hardtop import Ground
from banksmooth import polish
from localpatch import N,W,coord,code,build
def ss(a):
 x=np.clip(a,0,1);return x*x*(3.-2*x)
def make():
 flights=collect()
 raw=np.load(M/'final.npz')['bed'].astype('d')
 P=Pavement(M,raw)
 cuts=[]
 # Include the terminal, contours near intermediate steps, and a shoulder to
 # blend the short pedestrian landing into the original 2 m grid.
 for a,(hh,ff,gg),(ht,ft,gt)in zip(flights,inquiry(P,taps,flights),inquiry(P,toe,flights)):
  shallow=np.flatnonzero((a.Z[:,None,None]-gg).min((1,2))<.066)
  toe_c=a.Z[-1]-ht[0,6]
  if not len(shallow)and np.ptp(ht[0])<.072 and toe_c<.17:continue
  depth=a.length if len(shallow) and shallow[0]==0 else 1.12
  if len(shallow):depth=max(depth,-((a.src[shallow[0],:,:2]-a.tip)@a.D).min()+.33)
  depth=min(depth,a.length+.16)
  target=a.Z[-1]-np.clip(toe_c,.083,.145)
  a.extra=float(np.clip((np.ptp(gt[0])-.22)*1.21,0.,.95))
  # Avoid crossfall at the front riser. A shallow apron falls away by 1.4%.
  a.target=target;a.depth=depth;cuts.append(a)
 del P
 fixed=Ground(M,np.array([q.tip for q in cuts]),True,rad=8.0)
 ids=[];heights=[];stats=[]
 for a in cuts:
  e0=a.extra;left=-a.depth-.65-e0;right=1.93+e0;side=a.w*.5+1.28+e0
  poly=np.array([a.tip+a.D*d+a.T*t for d in [left,right]for t in [-side,side]])
  lo,hi=poly.min(0)-.15,poly.max(0)+.15
  e=N//2;i,j=np.meshgrid(*[np.arange(np.floor(lo[b]*e),np.ceil(hi[b]*e)+1)for b in (0,1)])
  uv=np.c_[i.ravel(),j.ravel()]/e
  d=(uv-a.tip)@a.D;t=np.abs((uv-a.tip)@a.T)
  blend=ss((d-left)/(.65+e0))*ss((right-d)/(1.22+e0))*ss((side-t)/(1.02+e0))
  ok=blend>0;uv,d,t,blend=uv[ok],d[ok],t[ok],blend[ok]
  base=heightbed(raw,uv)
  # Use the true outside faces of the treads. A 0.19 m margin covers one
  # full diagonal of a refined 125 mm triangle even for skewed stairs.
  trailing=np.max((a.src[:,:,:2]-a.tip)@a.D,axis=1)
  j=np.searchsorted(trailing,d+.19).clip(0,a.n-1)
  back=np.minimum(a.Z[j]-.066,a.target+np.maximum(-d-.285,0)*a.pitch/.319)
  desired=np.where(d>=0.,a.target-.014*d,back)
  # Cut where the ground is high. Bring up the downhill lip close to
  # the actual end, leaving the soil beneath the upper flight untouched.
  z=base+blend*(desired-base)*np.where(desired>base,ss((d+.83)/.58),1.)
  # Where hard paving already covers the old soil keep a guaranteed
  # clearance over each small face. This also preserves road/shoulder creases.
  limit=fixed.bound(uv,.182)
  cap=np.maximum(base,limit-.032)
  z=np.minimum(z,cap)
  z=polish(a,d,t,uv,z,base,blend,cap)
  active=np.abs(z-base)>.000001
  if not active.any():continue
  ids.append(code(uv[active]));heights.append(z[active])
  stats.append([a.i,a.label,a.key,a.j,*a.tip,a.w,a.n,a.pitch,a.depth,a.target,int(active.sum()),round(np.min(z-base),5),round(np.max(z-base),5)])
 ix,rank=np.unique(np.concatenate(ids),return_inverse=True)
 # Where two entrances meet, never fill the neighbour's open flight.
 Z=np.full(len(ix),1.e5);np.minimum.at(Z,rank,np.concatenate(heights))
 print('patches',len(cuts),'active',len(ids),'points',len(ix),'overlap',len(rank)-len(ix),'elev',np.round(np.percentile(Z-heightbed(raw,coord(ix)),[0,5,50,95,100]),3),flush=True)
 build(raw,ix,Z,M)
 with open(M/'门外坡脚.csv','w',encoding='utf-8-sig')as f:
  w=csv.writer(f);w.writerow('编号 对象 踏步类 序号 坡脚X 坡脚Y 踏面宽m 级数 级高m 过渡长m 接地设计Z 细调点 下挖m 上填m'.split());w.writerows(stats)
if __name__=='__main__':make()

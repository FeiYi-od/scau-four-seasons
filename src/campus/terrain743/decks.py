# SPDX-License-Identifier: GPL-3.0-only
"""Physical grade-separated roads, bridge sections, viaduct piers and Qilin portal."""
from profiles import *
from northnet import bores
from profiles import r as street_height
from roads74 import write
from scipy.ndimage import minimum_filter
root=ROOT/'model'
fields=np.load(root/'grade.npz')
bed=fields['bed'].copy();z=fields['z'].copy()
d=fields['drive'];f=fields['foot']
occ=np.minimum(d,f)
material=['五山 / asphalt','五山 / concrete','五山 / frame','五山 / stripe','五山 / slate']
def local(i):
 if i in (188244779,853584765):return '紫荆桥 · '+str(i),6.64,1.25
 if i in bridges:return ('玉泉路桥' if i==205495144 else ('鄱阳路桥' if i==962341680 else '滨水步桥 '+str(i))),(9.25 if i in (205495144,962341680) else 3.7),.49
 if i in northnames:return northnames[i]
 if i<0:return '华南快速 · '+str(-i),11.54,1.30
 if i in (283585449,653664023):return '汇景北路跨线 · '+str(i),8.42,1.07
 if i==0:return '启林联系通道 · 下穿',8.82,.57
 q=ids[i];return 'R74 · '+(q['name']or'立交匝道')+' · '+str(i),width(fitted(q)),(.755 if i in (123630264,123630282) else 1.05)
class Kit:
 def __init__(self):
  self.p=[];self.t=[];self.m=[];self.n=0
 def add(self,p,t,c):
  self.p.append(p);self.t.append(t+self.n);self.m.append(np.full(len(t),c,'i'));self.n+=len(p)
 def strip(self,xy,n,levels,left,right,bottom,top,c,use=None):
  # Normal is to the left of the forward vector. Each row = four profile corners.
  p=np.stack([np.c_[xy+n*s,levels+h] for s,h in [(right,bottom),(left,bottom),(left,top),(right,top)]],1).reshape(-1,3)
  base=np.arange(len(levels)-1)*4
  if use is not None:base=base[use]
  if not len(base):return
  masks=[]
  for j in range(4):
   a=base+j;b=base+(j+1)%4
   masks.extend([np.c_[a,b,b+4],np.c_[a,b+4,a+4]])
  a=base[np.r_[True,np.diff(base)>4]];b=base[np.r_[np.diff(base)>4,True]]+4
  masks.extend([np.c_[a,a+2,a+1],np.c_[a,a+3,a+2],np.c_[b,b+1,b+2],np.c_[b,b+2,b+3]])
  t=np.vstack(masks).astype('i');u,k=np.unique(t,return_inverse=True)
  self.add(p[u],k.reshape(t.shape).astype('i'),c)
 def boxes(self,xy,n,z,l,w,h,c):
  if len(xy)==0:return
  t=np.stack([n[:,1],-n[:,0]],axis=1)
  p=np.stack([np.c_[xy+s*t*l/2+j*n*w/2,z+q*h] for q in [0,1]for s,j in [(-1,-1),(1,-1),(1,1),(-1,1)]],axis=1).reshape(-1,3)
  faces=np.array([[0,3,2,1],[4,5,6,7],[0,1,5,4],[1,2,6,5],[2,3,7,6],[3,0,4,7]])
  tri=faces[:,[0,1,2,0,2,3]].reshape(-1,3)
  self.add(p,(tri[None,:,:]+np.arange(len(xy))[:,None,None]*8).reshape(-1,3),c)
 def output(self,name,key):
  return write(name,key,np.concatenate(self.p),np.concatenate(self.t),m=np.concatenate(self.m),mats=np.array(material+(['R74 · 通道嵌灯面'] if key.startswith('vault')else [])))
def path_deck(i,ds):
 xy,t,n=path(ls[i],ds,1.7)
 h=func(i)(ds)
 if i in (205495144,962341680):
  # End rail clear of the crossing asphalt and downstand. Deck surface meets
  # the underlying junction before arch rise, not at the extrapolated centre.
  edge=np.minimum(ds,ls[i].length-ds)
  # Hermite deck transitions based on the abutment, never a height
  # interpolation with the broad terrain surface halfway out over the water.
  length=ls[i].length
  a,b=tie(ls[i]);s=0.155 if i==205495144 else 0.181
  k=[0,3.75,6.8,length*.43,length*.68,length-6.,length-2.7,length]
  v=[a-.008,a-.048,a+.037,a+(b-a)*.43+s,a+(b-a)*.68+s,b-.078,b-.027,b-.008]
  h=spline(k,v)(ds)
  if i==205495144:
   h+=.028*smooth((10.-edge)/5.)
   h-=.014*smooth((ds-1.5)/2.)*smooth((8.-ds)/3.0)
 if i in (123630316,442159759):
  # Two parallel carriageways converge near the east abutment. Keep their
  # inner parapets separate and do not let a tall slab protrude into its mate.
  L=ls[442159759 if i==123630316 else 123630316]
  dist=sh.distance(sh.points(xy),L)
  n=n*np.clip((dist-.13)/6.87,.746,1.)[:,None]
 if i in (283585449,653664023):
  # Two 5.6 m halves split gradually out of one 11.2 m road. The section
  # abscissa is measured from the common stop line, never from the sharp
  # OSM node independently on each side, to prevent an overlap or a fold.
  left=i==283585449;side=-1 if left else 1
  d=ds if left else ls[i].length-ds
  yy=-584.782-d+1.9*smooth((d-4)/22.)
  t=smooth((d-3.)/19.)
  xf=(62.904+.01530*(-yy-593.443)) if left else (75.305+.00745*(-yy-592.634))
  xx=(68.905+side*2.8)*(1-t)+xf*t
  nn=np.c_[-side*(5.60+2.82*t)/8.42,np.zeros_like(t)]
  r=smooth((d-24.)/11.)[:,None]
  xy=np.c_[xx,yy]*(1-r)+xy*r;n=nn*(1-r)+n*r
 return xy,n,h
def grade_cut(i,ds,w):
 # Local cutting only, without clipping oblique lanes on adjacent levels.
 global bed,z
 xy,n,h=path_deck(i,ds)
 left,bottom,right,top=ls[i].bounds
 sl=np.s_[max(0,int((1269-top)/2)-12):min(nr,int((1269-bottom)/2)+13),max(0,int((1779+left)/2)-12):min(nc,int((1779+right)/2)+13)]
 u=X[sl];v=Y[sl]
 m,idx=cKDTree(xy).query(np.c_[u.ravel(),v.ravel()])
 m=m.reshape(u.shape);idx=idx.reshape(u.shape)
 lim=h[idx]-.17+np.maximum(m-w*.5-1.7,0)*.49
 ok=(m<w*.5+9.)&((occ[sl]>0)|(m<w*.5+.2))
 if i==0 or i in bores:ok=ok&(m<w*.5+1.83)
 A=bed[sl];B=z[sl]
 A[ok]=np.minimum(A[ok],lim[ok]-.036)
 B[ok]=np.minimum(B[ok],lim[ok]+.028)
def bridges74():
 out={};avoid={};piers={}
 for i,l in ls.items():
  if i==693383709:continue
  name,w,th=local(i);junc=i in levels
  ds=np.linspace(0,l.length,math.ceil(l.length/1.05)+1)
  xy,n,h=path_deck(i,ds)
  if i not in bores:grade_cut(i,ds,w)
  road=Kit()
  surf=4 if i in bridges and w<6. else 0
  # Wearing course with a small symmetric drainage crown. Soffit kept rectangular.
  road.strip(xy,n,h,w/2,-w/2,-th,-.056,1)
  road.strip(xy,n,h,w/2,-w/2,-.057,0,surf)
  if i==283585449:
   # Closed, tapered concrete nose and kerbed central splitter. It finishes
   # where the gap between two elevated decks becomes intentional.
   ss=np.linspace(3.12,23.86,49);a,aa,ha=path_deck(i,ss)
   b,bb,hb=path_deck(653664023,ls[653664023].length-ss)
   aa0=a+4.21*aa;bb0=b+4.21*bb
   C=(aa0+bb0)/2;D=(bb0-aa0)/2;D[:,0]=np.maximum(.02,D[:,0])
   zc=(ha+hb)/2
   road.strip(C,D,zc,1.01,-1.01,-1.18,-.02,1)
   road.strip(C,D,zc,.96,-.96,-.035,.117,1)
   road.strip(C,D,zc,.79,-.79,.113,.134,4,ss[:-1]>5.8)
  # Narrow side expansion joints and edge cover.
  dist=ds[:-1]+np.diff(ds)/2
  portal=i==0
  opening=np.ones(len(dist),bool)
  if i in (205495144,962341680):opening&=(dist>5.0)&(dist<l.length-5.)
  if portal:
   for u in [126,136.4,264.4]:opening&=np.abs(dist-u)>6.7
   opening&=dist<l.length-19.3
  if i in [1557640946,196816734,123630276,645864182,283585449,653664023]:
   screen=10.6 if i in (283585449,653664023)else 5.
   opening&=(dist>screen)&(dist<l.length-screen)
  # Keep openings at slip-lane tapers. Do not block either branch at a split.
  if i in bores:opening[:]=False
  baseopen=opening.copy()
  windows={-101:[(1365,1445),(1868,1938)],-102:[(1464,1542),(1900,2215)],
           -11:[(0,63)],-12:[(143,200)],-16:[(311,397)],-17:[(0,18)],-14:[(0,49)],-15:[(9,88)],-1:[(0,55)]}
  if i in (196816734,123630276):baseopen&=dist>16.6
  if i==-105:baseopen&=dist>17.
  for side in (-1,1):
   opening=baseopen.copy()
   if side==-1:
    for u0,u1 in windows.get(i,[]):opening&=(dist<u0)|(dist>u1)
   inner=np.arange(1.62,l.length-1,2.55)
   inner=inner[opening[np.clip(np.searchsorted(ds,inner)-1,0,len(opening)-1)]]
   C,N,H=path_deck(i,inner)
   for u,b,t,col,off in [(.41,-th+.018,.165,1,.19),(.16,.90,1.032,2,.19),(.104,.52,.608,2,.19)]:
    shift=side*(w/2-off)
    road.strip(xy,n,h,shift+u/2,shift-u/2,b,t,col,opening)
   road.boxes(C+N*side*(w/2-.19),N,H+.14,.146,.146,.875,1 if i in bridges else 2)
   if w>=6.5 and i not in bridges:
    edge=side*(w/2-.49)
    road.strip(xy,n,h,edge+.041,edge-.041,.0015,.004,3,opening)
  if w>6 and i not in bores and i not in (188244779,853584765):
   for offset in ([-1.79,1.79] if w>=10.6 else [0]):
    road.strip(xy,n,h,offset+.057,offset-.057,.001,.0047,3,dist%7.4<3.25)
  if i in bores:
   from vault74 import vault
   out.update([vault(i,Kit,ls,ds,xy,n,h,r,w)])
  elif not portal:
   points=np.arange(8.2 if i in bridges else 13,l.length-6,13.5 if i in bridges else 24.6)
   u,v,k=path_deck(i,points)
   # Reject piers over any other carriageway or the portal. Respect the actual
   # lower surface at each candidate instead of a fixed nine-metre leg.
   keep=(sample(occ,*u.T)>1.3)
   for j,l2 in ls.items():
    if j!=i and j!=693383709:
     near=sh.distance(l2,sh.points(u))<local(j)[1]*.5+1.64
     if near.any():
      q=sh.line_locate_point(l2,sh.points(u[near]))
      keep[near]&=func(j)(q)>k[near]+.08
   if i in (188244779,853584765):keep&=(np.abs(u[:,0]-407)>22)
   base=sample(bed,*u.T)-.83;high=k-th-.51
   keep&=high>base+.85
   u,v,k,base,high=[a[keep]for a in [u,v,k,base,high]]
   piers[str(i)]=[int(road.n),int(len(u))]
   road.boxes(u,v,base,1.21 if i in bridges else 1.83,max(.72,w*.27),high-base,1)
   road.boxes(u,v,high-.12,1.70 if i in bridges else 2.32,max(1.38,w*.75),.67,1)
  else:
   walls=Kit()
   high=.28+4.62*smooth((ds-6)/34.)*smooth((122-ds)/46.)
   for side in [-1,1]:
    a=side*(w/2+.12);u=(dist>4)&(dist<118)
    walls.strip(xy,n,h,a+.224,a-.224,-.77,high,1,u)
    walls.strip(xy,n,h,a+.268,a-.268,high-.05,high+.115,4,u)
   walls.strip(xy,n,h,4.85,-4.85,4.54,4.95,4,(dist>=41)&(dist<=76))
   out.update([walls.output('启林通道 · 隧道口与挡墙','portal')])
  out.update([road.output(name,'span_'+str(i))])
 for q in read(A/'geo/streams.json'):
  name='岑村河段 · '+str(q['id'])
  p=initial(name)['p'].reshape(-1,12,3)
  u=p[:,[0,1],:2]*.5+p[:,[3,2],:2]*.5
  delta=streamprofile(q,*u.transpose(2,0,1))-p[:,[0,1],2]
  p[:,:,2]+=delta[:,[0,1,1,0]*3]
  out.update([write(name,'river_'+str(q['id']),p.reshape(-1,3))])
 (root/'pierIndex.json').write_text(json.dumps(piers))
 (root/'spans.json').write_text(json.dumps(out,ensure_ascii=False,indent=1))
 np.savez(root/'cut.npz',bed=bed,z=z)
if __name__=='__main__':bridges74()

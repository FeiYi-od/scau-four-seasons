# SPDX-License-Identifier: GPL-3.0-only
"""Discrete surveying-uncertain fittings on stepped, filled and cut surfaces.
No change to the pressure-tested asphalt vertex positions."""
from base74 import *
from contacts import heightbed
from design import Road
from trend import smooth
from scipy.ndimage import gaussian_filter1d
R=Road()
root=ROOT/'model';F=np.load(root/'final.npz')
bed=F['bed'];walk=sh.from_wkb(Path('paths.wkb').read_bytes())
drive,side=mainGeom()
for g in [drive,side,walk]:sh.prepare(g)
builds=unary_union([sh.from_geojson(g).buffer(.44) for _,_,g,*_ in read('blocks.json')])
sh.prepare(builds)
mats=['五山 / concrete','五山 / slate','五山 / bank','五山 / frame','五山 / steel','五山 / walk','五山 / ledge','五山 / asphalt']
class Blocks:
 def __init__(self):
  self.p=[];self.t=[];self.m=[];self.n=0
 def add(self,p,idx,k):
  size=len(p);m=len(idx)
  if not size:return
  t=(np.array(idx)[None,:]+np.arange(size)[:,None,None]*p.shape[1]).reshape(-1,3)
  self.p.append(p.reshape(-1,3));self.t.append(t+self.n)
  self.m.append(np.full(len(t),k,'i') if np.ndim(k)==0 else np.repeat(np.asarray(k,dtype='i'),m))
  self.n+=size*p.shape[1]
 def beam(self,left,right,low,top,width,k,mask=True):
  # Left and right specify a directed centre line, with variable base/top height.
  L=right-left
  n=np.c_[-L[:,1],L[:,0]]/np.maximum(1e-7,np.linalg.norm(L,axis=1))[:,None]
  n*=width/2
  def expand(v):return np.broadcast_to(v,(len(L),2))
  low,top=expand(low),expand(top)
  valid=mask&(np.min(top-low,axis=1)>.0002)&(np.linalg.norm(L,axis=1)>.006)
  if not valid.any():return
  p=np.stack([np.c_[u+s*n,v[:,i]]for v in (low,top)for u,s,i in [(left,-1,0),(right,-1,1),(right,1,1),(left,1,0)]],axis=1)
  quads=np.array([[0,3,2,1],[4,5,6,7],[0,1,5,4],[1,2,6,5],[2,3,7,6],[3,0,4,7]])
  idx=quads[:,[0,1,2,0,2,3]].reshape(-1,3)
  self.add(p[valid],idx,np.asarray(k)[valid]if np.ndim(k)!=0 else k)
 def save(self,n,key):
  if self.n==0:return {}
  t=np.vstack(self.t).astype('i');p=np.vstack(self.p).astype('f');m=np.hstack(self.m)
  assert len(t)==len(m)and np.isfinite(p).all()
  np.savez(root/(key+'.npz'),p=p,t=t,m=m,mats=np.array(mats))
  print(n,len(p),len(t),flush=True)
  return {n:key}
def E(h):return np.stack([h,h],axis=1)
def top(e):return R(*e.reshape(-1,2).T).reshape(-1,2)
def bedheight(e):return heightbed(bed,e.reshape(-1,2)).reshape(-1,2)
def tangent(e):
 v=e[:,1]-e[:,0];ds=np.linalg.norm(v,axis=1)
 t=v/np.maximum(ds,.0001)[:,None]
 return t,np.c_[-t[:,1],t[:,0]],ds
def inside(shape,p):return sh.contains_xy(shape,*p.T)
def makebeams():
 slope,cap,ken,metal=Blocks(),Blocks(),Blocks(),Blocks()
 # Directed edge samples are actual verge edges. The rail/coping ends stay flush.
 e=np.load('geo_verge.npz')['e']
 t,n,ds=tangent(e)
 p=e.mean(1);n[inside(side,p+n*.11)]*=-1
 eligible=inside(domain2,p)&(ds>.04)&~inside(walk,p)&~inside(builds,p)&~inside(drive,p+n*1.38)
 from riverfit import channels
 eligible&=~inside(channels(1.2),p)
 # Keep authored close-up stonework and entrances clear.
 for obj in [box(-624,288,-600,300),box(-601,270,-578,444),box(-566,-299,-420,-158),box(-708,-506,-651,-462),box(-169,-601,-102,-490),box(-831,-239,-801,-171),box(-596,320,-550,341)]:
  eligible&=~inside(obj,p)
 eligible&=~inside(box(790,-624.12,823.51,-548.8),p)
 e,n,t,ds,p=[a[eligible]for a in (e,n,t,ds,p)]
 h=top(e)
 edge=e+n[:,None]*.085
 ground=bedheight(e+n[:,None]*.62)
 farther=bedheight(e+n[:,None]*2.85)
 low=(h-farther).mean(1)>.90
 high=(farther-h).mean(1)>.77
 print('influence length',round(ds[low].sum()),round(ds[high].sum()),flush=True)
 # Supporting masonry at exposed fill (including real cuts beside water)
 support=np.minimum(h-.38,ground-.29)
 lip=h+.128
 slope.beam(edge[:,0]-t*.018,edge[:,1]+t*.018,support,lip,.24,2,low)
 cap.beam(edge[:,0],edge[:,1],lip-.011,lip+.094,.298,0,low)
 # Defend sustained edges with two welded horizontal rails and true upright posts.
 edge=e-n[:,None]*.07
 protect=((h-farther).mean(1)>1.45)&((h-ground).mean(1)>.17)&~inside(walk,p-n*.37)
 for offset,k in [(.5,.043),(1.01,.060)]:
  metal.beam(edge[:,0]-t*.018,edge[:,1]+t*.018,h+offset,h+offset+k,k,3,protect)
 for j in [0,.94]:
  a=edge[:,0]+(edge[:,1]-edge[:,0])*j;H=h[:,0]+(h[:,1]-h[:,0])*j
  metal.beam(a-t*.028,a+t*.028,(H+.035)[:,None],(H+1.064)[:,None],.062,3,protect if j==0 else protect&(ds>1.95))
 # Uphill: shallow toe wall and stone cap. Stop before windows and paths.
 ledge=e+n[:,None]*.4
 go=high&~inside(builds,p+n*.75)&~inside(walk,p+n*.72)
 head=h+np.clip((farther-h)*.39,.19,.77)+.064
 slope.beam(ledge[:,0]-t*.018,ledge[:,1]+t*.018,h-.32,head,.30,2,go)
 cap.beam(ledge[:,0],ledge[:,1],head-.005,head+.075,.34,0,go)
 # Fine longitudinal gutter, jointed granite stones on hills. The inside edge
 # stays outside every measured tyre track, and at pedestrian crossings drops away.
 e=np.load('geo_drive.npz')['e']
 t,n,ds=tangent(e);p=e.mean(1);n[inside(drive,p+n*.115)]*=-1
 elig=inside(domain2,p)&(ds>.2)&~inside(walk.buffer(1),p)&~inside(builds,p+n*.28)&~inside(drive,p+n*.36)
 for ob in [box(-624,288,-600,300),box(-166,-607,-102,-487),box(-705,-500,-637,-454),box(-599,293,-587,443),box(-566,-303,-412,-154)]:
  elig&=~inside(ob,p)
 elig&=~inside(box(790,-624.12,823.51,-548.8),p)
 e,n,t,p,ds=[q[elig]for q in (e,n,t,p,ds)]
 # Offset stone at the inside edge of the concrete gutter. Interrupt for footpath cuts.
 curb=e+n[:,None]*.22
 h=top(e)
 ttl=h+.173
 ken.beam(curb[:,0]+t*.006,curb[:,1]-t*.006,h+.043,ttl,.128,0)
 ken.beam(e[:,0]+n*.089,e[:,1]+n*.089,h+.063,h+.073,.158,1)
 cut=np.where((ds>1.25)&(((np.abs(np.sin(p[:,0]*13.71+p[:,1]*4.01))*103.72)%1)<.083))[0]
 P=p[cut]+n[cut]*.09;N=n[cut];T=t[cut];hh=h[cut].mean(1)[:,None]
 ken.beam(P-T*.33,P+T*.33,hh+.066,hh+.080,.166,3)
 for j in range(9):
  a=P+T*(j*.073-.292)
  ken.beam(a-N*.07,a+N*.07,hh+.080,hh+.089,.021,4)
 out={}
 from terrace743 import eastlip
 eastlip(slope,cap,metal,lambda xy:heightbed(bed,xy))
 for ac,key,label in [(slope,'walled','地形收口 · 山坡墙脚与临水驳岸'),(cap,'caps','地形收口 · 转折石压顶'),(metal,'fence','落差保护 · 临边立柱及双道栏'),(ken,'kerb','路缘构造 · 路牙、边沟与排水箅')]:
  out.update(ac.save('R74 · '+label,key))
 return out
def flights():
 steps,nose=Blocks(),Blocks();table=[]
 # Only lines explicitly tagged steps. The number of treads is inferred locally.
 for q,L in lines('foot',True):
  if q['tags']['highway']!='steps' or not domain2.covers(L.interpolate(.5,normalized=True)):continue
  w=min(width(q)-.14,3.6);i=q['id']
  if w<.8 or L.length<2.8 or i in (865561489,931675664,693341409,957193786):continue
  d=np.linspace(0,L.length,int(L.length/.12)+2);p,t,n=path(L,d,.52)
  h=R(*p.T)+.014
  a=abs(np.gradient(h,d))
  poss=(a>.046)&~inside(drive.buffer(.64),p)&~inside(builds,p)
  count=0
  for pair in np.flatnonzero(np.diff(np.r_[False,poss,False])).reshape(-1,2):
   l,r=pair
   if r-l<10 or abs(h[r-1]-h[l])<.265:continue
   j=l
   while j<r-3:
    k=j+3
    while k<r-1 and abs(h[k+1]-h[j])<.153 and d[k+1]-d[j]<1.32:k+=1
    if abs(h[k]-h[j])<.032:break
    pivot=(p[k]+p[j])*.5;N=n[(k+j)//2];T=t[(k+j)//2]
    A=pivot-N*w*.5;B=pivot+N*w*.5
    top0=max(h[k],h[j])+.035
    bottom=min(h[k],h[j])-.097
    if abs(h[k]-h[j])>.195:break
    if inside(drive,A) or inside(drive,B):j=k;continue
    len0=d[k]-d[j]
    steps.beam(A[None,:],B[None,:],bottom,top0,len0+.008,5)
    # Downhill nosing: real rough strip, no screen-space decoration.
    direction=-1 if h[k]>h[j]else 1
    tip=pivot+T*(len0*.5-.05)*direction
    nose.beam((tip-N*w*.468)[None,:],(tip+N*w*.468)[None,:],top0-.001,top0+.0025,.027,1)
    count+=1
    j=k
  if count:table.append([i,round(float(h[-1]-h[0]),3),count])
 pathfile=root/'steps.json';pathfile.write_text(json.dumps(table,indent=1))
 print('stairways',len(table),sum(s[-1]for s in table),flush=True)
 return steps.save('R74 · 按底图台阶线修坡 · 踏步','steps')|nose.save('R74 · 台阶防滑边','nosing')
def run():
 out=makebeams()|flights()
 (root/'extras.json').write_text(json.dumps(out,ensure_ascii=False,indent=1))
if __name__=='__main__':run()

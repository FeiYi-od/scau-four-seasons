# SPDX-License-Identifier: GPL-3.0-only
"""Reconcile the current arena crossing with the published section and existing approach model.
The street width and placed level are inferred. No screen-dependent graphics."""
from reclip import *
from roadcheck import height
import ast
def shapes():
 trees=ast.parse((A/'arena/gym.py').read_text())
 return {v.targets[0].id:ast.literal_eval(v.value) for v in trees.body if isinstance(v,ast.Assign)and isinstance(v.targets[0],ast.Name) and v.targets[0].id in ('MAIN','POOL','EAST','PARASOLS')}
def supports():
 same=shapes();W=Blocks();slat=Blocks();rib=Blocks();joint=Blocks()
 for name,ht in [('POOL',6.23),('MAIN',6.23),('EAST',8.32)]:
  g=Polygon(same[name]);a=sh.get_coordinates(sh.segmentize(g.exterior,1.22))
  e=np.stack((a[:-1],a[1:]),1);t,N,l=tangent(e)
  bottom=bedheight(e)
  W.beam(e[:,0]-.06*t,e[:,1]+.06*t,np.minimum(bottom-.41,ht-1.24),ht+.036,.446,2)
  slat.beam(e[:,0]-.018*t,e[:,1]+.018*t,ht-.177,ht+.038,.557,0)
  m=(bottom.max(1)<ht-.57)
  joint.beam(e[:,0],e[:,1],ht-.291,ht-.224,.521,1,m)
 # New footings under the elevated pool promenade and shear wall. Original
 # overhead slabs, roof ribs and columns move together without scaling.
 for u,v in [(-68.52,-509.16),(-65.48,-521.2),(-60.88,-530.02),(-56.85,-539),(-51.65,-548.11)]+[(x,-556.69)for x in range(-41,45,8)]:
  a=np.array([[u-.42,v]]);b=np.array([[u+.42,v]])
  z=heightbed(bed,a)[0]
  W.beam(a,b,min(z-.32,5.81),6.29,.83,0)
  slat.beam(a-.05,b+.05,6.21,6.36,.93,1)
 for x,y in same['PARASOLS']:
  u=np.array([[x-.55,y]]);v=np.array([[x+.55,y]])
  z=float(heightbed(bed,u)[0])
  W.beam(u,v,min(z-.42,5.76),6.236,1.1,0)
  slat.beam(u-.03,v+.03,6.214,6.335,1.14,1)
 # Align low sockets at the start of the two-column footing and the east flights.
 for x,y in [(53.3,-566.23),(53.3,-562.33),(85.7,-566.23),(85.7,-562.33)]:
  a=np.array([[x-.69,y]]);b=np.array([[x+.69,y]])
  W.beam(a,b,min(5.52,float(heightbed(bed,a)[0]-.44)),6.396,1.34,0)
 # Upper walk meets the western drop through an additional landing and a return.
 P=np.array([-72.77,-555.32]);T=np.array([18.62,6.21]);T/=np.linalg.norm(T);N=np.array([-T[1],T[0]])
 def face(mid,tw,depth,high,k):
  a=mid-N*tw;b=mid+N*tw
  h=np.minimum(heightbed(bed,np.stack([a,b]))-.49,high-.41)
  W.beam(a[None],b[None],h,high-.052,depth,2)
  slat.beam(a[None],b[None],high-.061,high,depth+.01,k)
 face(P-T*.17,3.66,.78,6.327,0)
 # Continue the broad, shallow sweep toward the W entrance. The far tip
 # is constrained by the Huanhuan road and is not stretched into it.
 u=P-.565*T;dep=.303;count=19
 for j in range(count):
  mid=u-T*dep*(j+.50)
  breadth=3.61
  while breadth>1.35 and drive.intersects(LineString([mid-breadth*N,mid+breadth*N]).buffer(.17)):breadth-=.18
  if breadth<=1.35:raise ValueError('stair footprint')
  h=6.327-.1612*(j+1)
  face(mid,breadth,dep+.008,h,0)
  a=mid-.126*T
  rib.beam((a-N*(breadth-.081))[None],(a+N*(breadth-.081))[None],h-.001,h+.003,.025,1)
 return W.save('R74 · 三馆 · 沿坡墙基与独立承台','sportsF')|slat.save('R74 · 三馆 · 西端接坡平台及伞座','sportsS')|rib.save('R74 · 三馆 · 西侧踏步压边','sportsR')|joint.save('R74 · 三馆 · 台基分缝','sportsJ')
def axis(y):return np.c_[68.905-.014233*(np.asarray(y)+584.782),y]
def stripe():
 asphalt=np.load(root/'drive.npz')
 pp,tt=asphalt['p'],asphalt['t']
 good=(pp[:,0]>52)&(pp[:,0]<85)&(pp[:,1]>-592)&(pp[:,1]<-482)
 tt=tt[good[tt].all(1)]
 verts=[];faces=[];color=[]
 def strip(offset,y0,y1,w,k=0):
  yy=np.linspace(y0,y1,max(int(abs(y1-y0)/.53)+1,2))
  p=axis(yy);p[:,0]+=offset
  q=np.stack((p-[w*.5,0.],p+[w*.5,0.]),axis=1).reshape(-1,2)
  t=np.arange(len(q)-2).reshape(-1,2)
  t=np.stack([t[:,0],t[:,1],t[:,1]+2,t[:,0]+2],1)[:,[0,1,2,0,2,3]].reshape(-1,3)
  faces.append(t+sum(map(len,verts)));verts.append(q);color.extend([k]*len(t))
 for y in np.arange(-581,-496,5.8):
  strip(0.,y,y+2.36,.127,1)
  for s in (-2.78,2.78):strip(s,y,y+2.44,.089,0)
 for x in (-5.32,5.32):strip(x,-581.0,-496.5,.101,0)
 for offset,sgn in [(-4.2,-1),(-1.37,-1),(1.37,1),(4.2,1)]:
  for y in [-509.62,-551.22]:
   q=np.array([[-.096,-1.94],[.096,-1.94],[.096,.63],[.432,.555],[0.,1.985],[-.432,.555],[-.096,.63]])
   if sgn<0:q=-q
   q[:,1]+=y;q[:,0]+=offset+68.905-.014233*(q[:,1]+584.782)
   t=np.array([[0,1,2],[2,6,0],[2,3,4],[2,4,6],[4,5,6]])
   faces.append(t+sum(map(len,verts)));verts.append(q);color.extend([0]*len(t))
 p=np.vstack(verts);h=height(pp,tt,p,42)
 if not np.isfinite(h).all():raise RuntimeError(str(p[~np.isfinite(h)][:5]))
 p=np.c_[p,h+.006]
 np.savez(root/'sportsPaint.npz',p=p.astype('f'),t=np.vstack(faces).astype('i'),m=np.array(color,'i'),mats=np.array(['茶山门前 · 热熔道路白线.001','茶山门前 · 热熔道路黄线.001']))
 a=np.load(root/'marks.npz');p=a['p'];t=a['t'];c=p[t].mean(1)
 t=t[~((c[:,0]>61.8)&(c[:,0]<74.94)&(c[:,1]>-584.1)&(c[:,1]<-495.8))]
 u,idx=np.unique(t,return_inverse=True)
 np.savez(root/'marks.npz',p=p[u],t=idx.reshape(-1,3).astype('i'))
 return {'R74 · 树伞广场 · 分向线与路面箭头':'sportsPaint'}
if __name__=='__main__':
 out=read(root/'extras.json')|supports()|stripe()
 (root/'extras.json').write_text(json.dumps(out,ensure_ascii=False,indent=1))

# SPDX-License-Identifier: GPL-3.0-only
"""Context for views from the four shooting areas. Not a campus building survey."""
from studio import *
def make(common,lib):
 data=np.load(root/'stage/horizon.npz');xx,yy,z=data['x'],data['y'],data['z']
 cols=len(xx);rows=len(yy)
 def altitude(x,y):
  i,j=np.searchsorted(xx,x)-1,np.searchsorted(yy,y)-1
  a,b=float((x-xx[i])/(xx[i+1]-xx[i])),float((y-yy[j])/(yy[j+1]-yy[j]))
  return float((z[j,i]*(1-a)+z[j,i+1]*a)*(1-b)+(z[j+1,i]*a+z[j+1,i+1]*(1-a))*b)
 g=section('12　远山 · 地表过渡',common)
 h=Batch()
 for y,w in zip(yy,z):h.v.extend(zip(xx,[y]*cols,w))
 idx=(np.arange(rows*cols).reshape(rows,cols)[:-1,:-1]).reshape(-1)
 h.f=np.stack([idx,idx+1,idx+1+cols,idx+cols],1).tolist()
 mat=basic('五山 · 常绿林冠地表','434c35',.93);t=mat.node_tree;p=t.nodes['Principled BSDF'];uv=nod(t,'TexCoord',-1200,0)
 a=noise(t,uv,'Object',.014,-935,0,detail=6);ramp=colorramp(t,[(.11,'223635'),(.46,'394532'),(.61,'465638'),(.82,'736c4b')],-675,290)
 wire(t,a,0,ramp,0);wire(t,ramp,0,p,0)
 small=noise(t,uv,'Object',.16,-965,-330,detail=3)
 u=nod(t,'Bump',-350,-260);u.inputs['Distance'].default_value=4.4;u.inputs['Strength'].default_value=.56
 wire(t,small,0,u,'Height');wire(t,u,0,p,'Normal')
 ob=add('北向山脊 · 地表重建示意',mesh('Copernicus GLO-30 • 背景',h.v,h.f,[mat],smooth=True),g)
 ob['资料']='Copernicus WorldDEM-30 · 远景 DSM 滤波。试景内基面独立，不作地面测高。'
 r=random.Random(8627)
 surfaces=json.loads((root/'research/horizon/outline.json').read_text())
 mats=[basic('远楼 · '+c,c,.72) for c in ['c1c2b5','b8b2a4','9e7260','d8d2bd','989994','636b6c','50595c','425355','394246','456374','cfc9b8','aaaba9']]
 # Keep visible corners with identifiable skylines, parapets and masonry sills. Heights are estimates.
 towers=Batch()
 for osm,pts,n,kind in surfaces['outlines']:
  x,y=np.mean(pts,axis=0);h=altitude(x,y)
  if kind=='dormitory':k=6
  else:k=r.choice([4,5,6,7,9,10]) if kind!='industrial' else 3
  k=int(n) if n and str(n).isdigit() else k
  col=r.choice(range(5));rh=3.25;roof=h+k*rh
  if sum(a[0]*b[1]-b[0]*a[1] for a,b in zip(pts,pts[1:]+pts[:1]))<0:pts.reverse()
  towers.face([(a,b,roof) for a,b in pts],4)
  for a,b in zip(pts,pts[1:]+pts[:1]):
   x1,y1=a;x2,y2=b
   v=V((x2-x1,y2-y1,0));L=v.length
   if L<.025:continue
   towers.face([(x1,y1,h-11),(x2,y2,h-11),(x2,y2,roof),(x1,y1,roof)],col)
   ang=atan2(v.y,v.x);c=V(((x2+x1)/2,(y2+y1)/2,0));out=V((v.y,-v.x,0)).normalized()
   towers.cube(*c.xy,roof+.28,L,.26,.6,10,ang)
   if L<5:continue
   for j in range(1,k):
    p1=c+.055*out;towers.cube(*p1.xy,h+j*rh+1.4,L-.8,.11,1.76,r.choice((5,6,7,8,9)),ang)
   num=max(1,round(L/3.25))
   for j in range(1,num):
    d=c+v*(j/num-.5)+.128*out;towers.cube(*d.xy,h+k*rh/2,.96,.24,k*rh,col,ang)
  towers.cube(x,y,roof+.9,4.7,4.2,2.1,11)
 ob=add('远景街廓 · OSM 轮廓与估计层高',towers.finish('五山外围剪影',mats),g);ob['声明']='© OpenStreetMap contributors · ODbL 1.0 · https://www.openstreetmap.org/copyright'
 tw=Batch();x,y=surfaces['tower'][1]
 stones=[basic('塔身 · '+c,c,.61) for c in ('d8cebb','a49c91','517883','8ca9a5','435b62','9a6758')]
 profile=[(-1,3.45),(1,3.36),(2,2.85),(13.45,2.6),(13.77,2.84),(14.19,3.02),(18.5,5.22),(21.7,6.6),(22.41,6.75),(22.57,7.12),(22.88,7.16),(23.18,6.48),(23.6,4.18),(23.7,.08)]
 tw.tube([V((0,0,z0)) for z0,ra in profile],[ra for z0,ra in profile],64,[1,0,0,1,0,2,2,3,1,0,3,3,0])
 for j in range(24):
  a=tau*j/24;u=V((cos(a),sin(a),0));pl=lambda d,h:u*d+V((0,0,h))
  tw.tube([pl(d,k) for k,d in profile[5:9]],[.09,.14,.21,.21],8,0)
  tw.tube([pl(6.91,22.64),pl(6.91,23.92)],[.046]*2,6,5)
  if j%2:tw.cube(*pl(6.88,23.3),.25,.68,.62,5,a)
 for z0 in [23.27,23.86]:
  tw.tube([V((6.91*cos(a*tau/64),6.91*sin(a*tau/64),z0)) for a in range(65)],[.038]*65,6,4)
 t=add('水塔 · OSM 10677742347',tw.finish('水塔 · 轮廓推定',stones,True),g,(x,y,0));t['依据']='C15 正面视差关联 · 塔顶 Z≈24 米 · 估计'
 # Blend irregular, mixed-height forest margins, deliberately excluding all foreground sites.
 libnames=['PH_island_tree_01_LOD1','PH_island_tree_02_LOD1','PH_tree_small_02_LOD1','PH_jacaranda_tree_LOD1']
 for j in range(10100):
  x,y=r.uniform(-1380,940),r.uniform(-789,1235)
  if min(hypot(x-X,y-Y) for X,Y in [(-750,-200),(-491,-200),(-135,-541),(-805,-171),(-575,350),(-398,228),(-583,480),(-265,264)])<213:continue
  if (-787<x<-461 and 120<y<503) or (-590<x<-152 and 142<y<532) or (-511<x<-391 and -428<y<-300):continue
  n=r.choice([0,1,2,3,3]);ht=r.gauss(16.4,3.2)+3.8*sin(.029*x+.007*y)*cos(.03*y)
  s=max(6,ht)/(5.03,3.41,4.56,19.47)[n];q=r.uniform(.74,1.14)
  o=add('远林 · 混生阔叶',lib[libnames[n]],g,(x,y,altitude(x,y)-.12),r.random()*tau,(q*s,r.uniform(.79,1.23)*s,s));o.display_type='BOUNDS'

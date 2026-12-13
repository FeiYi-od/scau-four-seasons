# SPDX-License-Identifier: MIT
from drafting import *
from shapely.ops import substring
import time
openstage('terrain')
r=random.Random(2745)
def mark(s):print(s,__import__("drafting").stream.tell()//1048576,'MB',flush=True)
camp='地形与水系'
# Unified relief. Road surfaces meet the same DEM. Shore profiles taper below still water.
lakeMask=paint(lakes)
dist=distance_transform_edt(lakeMask)*STEP
bed=elev-np.minimum(dist*.33,2.05)-paint(channel)*1.96
V,U=np.mgrid[0:NR:1,0:NC:1];X=XMIN+STEP*(U+.5);Y=YMAX-STEP*(V+.5)
# Underpass: short portal ramp from Qilin below the northbound expressway, returning before the fifth teaching building.
seg={a['id']:line(a) for a in base['roads']}
tunnel=LineString([*seg[871061297].coords,*list(seg[871775482].coords)[1:],*list(seg[256585675].coords)[::-1][1:]])
def down(x):return -4.4*np.minimum(1,np.clip((x-445)/53,0,1))*np.minimum(1,np.clip((669-x)/60,0,1))
bed+=down(X)*np.clip(1-distance_transform_edt(1-paint(tunnel.buffer(5.12)))*.31,0,1)
idx=np.arange(X.size,dtype='i4').reshape(X.shape)[:-1,:-1].ravel()
ix=np.vstack((np.stack([idx,idx+NC,idx+1],1),np.stack([idx+1,idx+NC,idx+NC+1],1)))
lab=paint(site.buffer(2.9)).astype('int32');lab[paint(forest)>0]=2;lab[lakeMask>0]=3
send(camp,'五山地貌 · DSM 滤波与场坪修正',(0,0,0),np.stack([X,Y,bed-.064],2).reshape(-1,3),ix,np.tile(lab[:-1,:-1].ravel(),2),['outerground','lawn','woods','mud'],{'smooth':True})
del ix,idx,bed,V,U,X,Y
mark('DEM')
# Real ridgeline sampled at near the native DSM pitch. No displacement within the original survey.
with rasterio.open('prep/surface.tif') as t:
 area=t.read(1,window=((2510,3530),(775,1795)))
 sm=gaussian_filter(percentile_filter(area,30,size=3),.94)
 lon,lat=t.transform*(775.5,2510.5)
 U=(lon-113.353+np.arange(1020)*t.transform.a)*102400
 V=(lat-23.16+np.arange(1020)*t.transform.e)*110750
 X,Y=np.meshgrid(U,V)
 local=sm[(abs(X)<1150)&(abs(Y)<850)]
 h=sm-np.percentile(local,23)
 w=np.clip(np.maximum((abs(X)-1790)/505,(abs(Y-130)-1150)/495),0,1)
 height=-6.5+(6.5+h)*w*w*(3-2*w)
 idx=np.arange(X.size,dtype='i4').reshape(X.shape)[:-1,:-1].ravel()
 ix=np.vstack((np.stack([idx,idx+1020,idx+1],1),np.stack([idx+1,idx+1020,idx+1021],1)))
 send('校外环境','广州 · 外围地貌与山脊 / GLO-30',(0,0,0),np.stack([X,Y,height],2).reshape(-1,3),ix,np.zeros(len(ix),dtype='i4'),['distant'],{'smooth':True})
 del X,Y,idx,ix,height,sm,area,h,w
mark('ridgeline')
for q in base['water']+[a for a in extensions if a['kind']=='pond']:
 n={205382429:'泰山水面',205382430:'鄱阳湖 · 西',4273052:'鄱阳湖湿地',205382433:'昭阳湖',205382434:'竹园宾馆北侧水面',854849159:'树木园池塘'}.get(q.get('id'),q['name'])
 a=poly(q).buffer(.91).buffer(-.76)
 scatterface(camp,n,a,'lake',zplane=-.55)
 for i in [1.3,4,7.6]:
  inset=a.buffer(-i,quad_segs=3)
  if inset.area>12:scatterface(camp,n+' · 浅滩 '+str(i),inset,'silt' if i<3 else 'deep',zplane=-1.48-.07*i)
 # Contour wall dipping into the water, set below the walking surface.
 m=Piece()
 for p in slices(a):
  xy=list(sh.segmentize(p,4).exterior.coords)
  for A,B in zip(xy,xy[1:]):m.surf([(*A,-1.59),(*A,-.125),(*B,-.125),(*B,-1.59)],'bank')
 m.finish(camp,n+' · 水岸')
for q in rivers:
 L=line(q);w=q['width_m']
 m=Piece();path=np.asarray(sh.segmentize(L,2).coords)
 tang=np.gradient(path,axis=0);tang/=np.linalg.norm(tang,axis=1)[:,None];perp=np.stack([-tang[:,1],tang[:,0]],1)
 z=gaussian_filter(sample(elev,path[:,0],path[:,1]),5)-.44
 for k in range(len(path)-1):
  def pt(j,s,u):return (*(path[j]+perp[j]*s*w),z[j]+u)
  m.surf([pt(k,-.45,0),pt(k+1,-.45,0),pt(k+1,.45,0),pt(k,.45,0)],'river')
  for i in [-1,1]:
   m.surf([pt(k,i*.44,-.42),pt(k+1,i*.44,-.42),pt(k+1,i*.62,.47),pt(k,i*.62,.47)],'bank')
 m.finish(camp,'岑村河段 · '+str(q['id']))
mark('lakes')
bridges=[205495144,613986242,693383709,693481411,856284160,962341680]
skip=set(bridges+[188244779,853584765,871061297,871775482,256585675]+list(range(1492101756,1492101764))+list(range(1492101782,1492101786)))
mains=[];feet=[];express=[];axis=[];lamps=[];oldGate=box(-150,-600,-116,-508)
for aa in roads:
 L=line(aa);i=aa['id'];w=aa['width_m'];h=aa['tags']['highway'];nam=aa['name']
 if i in (283585449,653664023):continue
 if i in skip or L.length<.3 or h=='construction':continue
 if h=='motorway' and nam=='华南快速':
  express.append(L);continue
 if h in ('motorway','motorway_link') and L.distance(site)>260:continue
 if h in ('footway','path','steps','cycleway','track'):feet.append(L.buffer(w/2,quad_segs=3));continue
 if '粤汉' in nam or '鄱阳路' in nam:w=max(9.4,w)
 if h in ('motorway','motorway_link'):w=11
 mains.append(L.buffer(w/2,quad_segs=4))
 if w>6.75 and L.length>18 and L.centroid.y<735:axis.append((L,w))
 if w>=5 and L.length>25 and L.intersects(site):lamps.append((L,w))
gate=oldGate.union(Point(-135,-578).buffer(29))
main=union(mains).intersection(zone).difference(gate).difference(lakes).simplify(.09)
narrow=union(feet).intersection(zone).difference(lakes).simplify(.09)
slab=spread(base['plazas']).union(union([gym,box(-709,-490,-653,-464),box(-166,-557,-101,-513),Point(-679.84,-116.82).buffer(25),box(-572,-227,-420,-164),Point(-1149,56).buffer(13),box(-1168,53,-1130,60),box(-1139,53,-1123,61),box(-512,-21,-482,8)]))
# additional paved thresholds around the new campus structures
paths=union([g.buffer(1.65,quad_segs=2).difference(g) for b,g in building if g.area>100 and site.covers(g.centroid) and b['id'] not in special])
scatterface('路网','人行道与连通路径',narrow,'walk',.014,scale=5.3)
scatterface('路网','入口铺地与校道侧缘',slab.union(paths).difference(lakes).difference(study.buffer(-2)),'pavers',.003,scale=6.1)
scatterface('路网','路缘石及慢行带',main.buffer(.99,quad_segs=2).difference(lakes),'concrete',.067,scale=5.5)
scatterface('路网','校园车行道',main,'asphalt',.116,scale=5)
# Close the exposed asphalt and sidewalk edges at grade, including bridge approaches.
for label,geom,top,col in [('车道缘面',main,.116,'asphalt'),('路侧立缘',main.buffer(.99,quad_segs=2).difference(lakes),.067,'concrete'),('铺装收口',narrow,.014,'walk')]:
 edge=Piece()
 for g in slices(geom):
  for ring in [g.exterior,*g.interiors]:
   xy=np.asarray(sh.segmentize(ring,2.35).coords)
   zz=sample(elev,xy[:,0],xy[:,1])+top
   for k in range(1,len(xy)):
    u,v=xy[k-1],xy[k];h,j=zz[k-1],zz[k]
    edge.surf([(*u,h-.345),(*v,j-.345),(*v,j),(*u,h)],col)
 edge.finish('路网',label)
mark('roads')
rod=Piece();night=Piece()
for L,w in axis:
 for i in np.arange(1,L.length-3.05,7.6):
  a=L.interpolate(i);b=L.interpolate(i+3);ang=atan2(b.y-a.y,b.x-a.x)
  if gate.contains(a) or not zone.contains(a):continue
  rod.surf([(p.x-s*.075*sin(ang),p.y+s*.075*cos(ang),level(p.x,p.y)+.159) for p,s in [(a,-1),(b,-1),(b,1),(a,1)]],'stripe')
for L,w in lamps:
 for d in np.arange(5.3,L.length-2,29):
  a=L.interpolate(d);b=L.interpolate(d+.8);ang=atan2(b.y-a.y,b.x-a.x)
  x=a.x-(w*.5+.72)*sin(ang);y=a.y+(w*.5+.72)*cos(ang)
  if protected.contains(a) or lakes.contains(a):continue
  z=level(x,y)
  night.box(x,y,z+2.9,.127,.127,5.98,'steel',ang)
  night.box(x+.45*sin(ang),y-.45*cos(ang),z+5.9,.215,1.06,.129,'alum',ang)
  night.box(x+.76*sin(ang),y-.76*cos(ang),z+5.813,.293,.58,.076,'white',ang)
rod.finish('路网','中心虚线');night.finish('路网','行道路灯')
def strand(m,L,w,profile,side,bot,top,color):
 d=max(3,int(L.length/2.5))
 pts=np.array([L.interpolate(u,normalized=True).coords[0] for u in np.linspace(0,1,d+1)])
 v=np.gradient(pts,axis=0);v/=np.linalg.norm(v,axis=1)[:,None]
 z=profile(pts[:,0],pts[:,1]);A=[]
 for (x,y),(c,s),h in zip(pts,v,z):
  u=x-side*s;y0=y+side*c
  A.append([(u+s*f,y0-c*f,h+dz) for f,dz in [(-w*.5,bot),(w*.5,bot),(w*.5,top),(-w*.5,top)]])
 for a,b in zip(A,A[1:]):
  for j in range(4):m.surf([a[j],b[j],b[(j+1)%4],a[(j+1)%4]],color)
 m.surf(A[0],color);m.surf(A[-1][::-1],color)
def deck(name,L,w,pf,thick,posts=True,free=False,water=False):
 m=Piece();strand(m,L,w,pf,0,-thick,0,'slate' if water else 'asphalt')
 for s in [-1,1]:
  for t,b,h,clr in [(.53,-thick,.18,'concrete'),(.141,1.05,1.19,'frame'),(.091,.55,.63,'frame')]:strand(m,L,t,pf,s*(w/2-.2),b,h,clr)
  route=L.offset_curve(s*(w/2-.2))
  for d in np.arange(.01,route.length,2.67):
   x,y=route.interpolate(d).coords[0];z=pf(x,y);m.box(x,y,z+.58,.153,.153,1.16,'concrete')
 if posts:
  for d in np.arange(9 if water else 16,L.length-2,10 if water else 29):
   x,y=L.interpolate(d).coords[0];z=pf(x,y);u,v=L.interpolate(d+.3).coords[0]
   if not water and (abs(y+481)<17 and free or abs(y-249)<13 and free or not free and abs(x-406)<25):continue
   m.box(x,y,z-5,1.3 if water else 2.4,w*.38,9,'concrete',atan2(v-y,u-x));m.box(x,y,z-thick-.35,2.5,w*.8,.8,'concrete',atan2(v-y,u-x))
 if w>6 and not water:
  for side in ([-1,1] if free else [0]):strand(m,L,.12,pf,side*1.72,.013,.025,'stripe')
 m.finish('桥隧与快速路',name)
for i in bridges:
 if i==693383709:continue
 L=seg[i];Lx=L.length;w=9.25 if i in (205495144,962341680) else 3.7
 start=L.coords[0];end=L.coords[-1]
 def pf(x,y):
  t=np.hypot(x-start[0],y-start[1])/Lx
  return .14+np.sin(t*pi)*(.54 if w>7 else 1.26)
 deck('玉泉路桥' if i==205495144 else '滨水步桥 '+str(i),L,w,pf,.49,water=True)
for i in [188244779,853584765]:
 deck('紫荆桥 · '+str(i),seg[i],6.64,lambda x,y:.148+8.15*np.sin(np.clip((x-311)/244,0,1)*pi)**1.32,1.47)
def exp_height(x,y):
 basez=sample(elev,x,y);return basez+.157+7.5*np.clip(1-np.abs(y-250)/317,0,1)
for j,L in enumerate(express):
 deck('华南快速 · '+str(j+1),L,11.54,exp_height,1.3,free=True)
deck('启林联系通道 · 下穿',tunnel,8.82,lambda x,y:.165+down(x),.57,posts=False)
m=Piece()
for side in [-1,1]:
 strand(m,tunnel,.39,lambda x,y:.1+0*x,side*4.36,-4.53,.21,'concrete')
 strand(m,tunnel,.45,lambda x,y:.36+down(x)*.09,side*4.36,-.31,.39,'slate')
strand(m,substring(tunnel,42,76),9.71,lambda x,y:.15+down(x),0,4.5,5.24,'slate')
m.finish('桥隧与快速路','启林通道 · 隧道口与挡墙')
m=Piece()
m.prism(Point(-1149.52,56.23).buffer(13.56,quad_segs=24),-.1,.143,'walk')
m.prism(Point(-1149.52,56.23).buffer(6.2,quad_segs=20),.138,.49,'pale')
m.prism(Point(-1149.52,56.23).buffer(5.74,quad_segs=20),.47,.53,'river')
m.finish('路网','农学与化学馆之间庭院 · 示意')
from shapely.ops import linemerge
for i in [283585449,653664023]:
 L=linemerge([line(r) for r in roads if r['id']==i])
 def approach(x,y):return sample(elev,x,y)+.176+np.clip((-y-585)/44,0,1)*6.85
 if L.geom_type=='LineString':deck('汇景北路跨线 · '+str(i),L,8.42,approach,1.21,free=True)
mark('spans')
# Layered plots with irrigation ditches and headlands.
cult=orchards.difference(union([lakes,roadmask.buffer(2.3),allblocks.buffer(3)])).buffer(-2.2)
lots=[[] for _ in range(6)]
for g in slices(cult):
 a,b,c,d=g.bounds
 if g.area<90:continue
 for k,x in enumerate(np.arange(a,c,9.3)):
  for y in np.arange(b,d,46.5):
   q=g.intersection(box(x+.34,y+.6,x+8.82,y+45.9))
   if q.area<5:continue
   lots[int((x-a)//37+(y-b)//93+r.choices([0,0,0,1,2])[0])%5].append(q);lots[5].append(g.intersection(box(x,y+.61,x+.28,y+45.9)))
for k,lot in enumerate(lots):scatterface('农林试验地','试验条田 · '+str(k+1),union(lot),'crop'+str(k),.055,scale=7)
mark('fields')
# Poisson-like tree positions. The existing four detail groves are left clear.
exclusion=union([line(a).buffer(max(a['width_m']*.5+2.2,10.4 if a['tags']['highway'].startswith('motorway') else 0),quad_segs=3) for a in roads])
bare=union([box(-951,-36,-916,-7),box(-690,-59,-671,-40),box(-998,-94,-978,-74),box(-709,-533,-637,-463),box(624,-646,808,-546),box(-520,-64,-469,-23),box(-1193,35,-1106,78),box(-456,-297,-392,-263),exclusion,channel.buffer(2),box(-1029,-114,-1001,-73),box(-543,-69,-452,18),box(-1169,38,-1127,75),Point(-780,298).buffer(16),box(-97,-592,311,-492),box(-695,-136,-653,-96),lakes.buffer(.75),roadmask.buffer(1.4),narrow.buffer(1.2),games.buffer(6.5),allblocks.buffer(2.4),slab.buffer(1.7),cult.buffer(.64),study.buffer(2),box(-840,-53,-786,108),box(-167,-564,311,-493),tunnel.buffer(7),box(-714,-496,-648,-454),box(-595,329,-545,342),Point(-996.66,-24.99).buffer(8),Point(-1015,-81).buffer(7),Point(-821,-142).buffer(15)])
green=site.buffer(-1).difference(bare);sh.prepare(green)
margins=zone.buffer(-7).difference(union([site,bare]));sh.prepare(margins);sh.prepare(forest)
lakeedge=lakes.buffer(11);sh.prepare(lakeedge)
s=random.Random(1963);trees=[];filled={}
def sapling(x,y,typ=None,gap=6,co=1,outer=False):
 if not sh.contains_xy(margins if outer else green,x,y):return
 i=int(x//10);j=int(y//10)
 for u in [i-1,i,i+1]:
  for v in [j-1,j,j+1]:
   for xx,yy in filled.get((u,v),[]):
    if (xx-x)**2+(yy-y)**2<gap*gap:return
 if typ is None:
  typ=s.choices(['camphor','ficus','flame','palm','bau'],weights=[45,40,11,2,2])[0]
  if sh.contains_xy(lakeedge,x,y) and s.random()<.68:typ='cypress'
 if sh.contains_xy(forest,x,y):co*=1.26
 size=s.uniform(.73,1.32)*co
 trees.append([typ,s.randrange(4),x,y,level(x,y)-.16,s.uniform(0,tau),size,s.uniform(.87,1.11)*size,s.uniform(.85,1.18)*size])
 filled.setdefault((i,j),[]).append((x,y))
for L,w in lamps:
 for side in [-1,1]:
  for t in np.arange(4,L.length-1,8.7):
   a=L.interpolate(t);b=L.interpolate(t+.6);ang=atan2(b.y-a.y,b.x-a.x);u=side*(w*.5+3.33)
   typ='bau' if (abs(a.y+483)<20 or 675<a.x<740 and 248<a.y<478) else s.choice(['ficus','camphor','flame','bau'])
   sapling(a.x-sin(ang)*u,a.y+cos(ang)*u,typ,6.8)
for outer in [False,True]:
 n=87000 if not outer else 23000
 for _ in range(n):
  x=s.uniform(-1619,1616);y=s.uniform(-854,1150);dense=sh.contains_xy(forest,x,y)
  sapling(x,y,None,5.33 if dense else (10.1 if outer else 7.6),1.02 if not outer else .88,outer)
for v,(x,y) in enumerate([(-926.,-39.),(-928.,-3.)]):
 trees.append(['palm',v,x,y,level(x,y)-.18,v*.32,.86,.86,.91])
# Use the high-detail grove at the administration entrance, rather than overlapping airborne proxies.
trees=[a for a in trees if not (-997<a[2]<-929 and -40<a[3]<-10 or -595<a[2]<-559 and -361<a[3]<-339 or 1184<a[2]<1266 and 616<a[3]<644 or 1195<a[2]<1255 and 636<a[3]<688 or -255<a[2]<-162 and -283<a[3]<-224 or -589<a[2]<-386 and -373<a[3]<-282 or -705<a[2]<-638 and -567<a[3]<-500)]
json.dump(trees,open('build/plants.json','w'));print('Tree instances',len(trees),flush=True)

# SPDX-License-Identifier: GPL-3.0-only
import numpy as np, json,os,re,sys, math
from pathlib import Path
from scipy.ndimage import map_coordinates,gaussian_filter
from scipy.spatial import cKDTree
import rasterio as rio
from shapely import LineString,Polygon,Point,box
import shapely as sh
from shapely.ops import unary_union
ROOT=Path(__file__).resolve().parent
A=ROOT.parent
def read(s):return json.loads(Path(s).read_text())
data=read(A/'geo/base.json')
ext=read(A/'geo/extension.json')
def polygon(a):return Polygon(a['xy'],a.get('holes',[])).buffer(0)
domain=unary_union([polygon(q) for q in data['boundary']]+[polygon(q) for q in ext])
waters=data['water']+[q for q in ext if q.get('kind')=='pond']
water=unary_union([polygon(q) for q in waters])
domain2=domain.buffer(2)
sh.prepare(domain2)
roads=data['roads']+data['context_roads']
ids={q['id']:q for q in roads}
bridges={205495144,613986242,693383709,693481411,856284160,962341680}
skyways={188244779,853584765,283585449,653664023}
below={871061297,871775482,256585675}
skip=bridges|skyways|below|set(range(1492101756,1492101764))|set(range(1492101782,1492101786))
foot={'footway','path','steps','cycleway','track'}
zone=box(-1630,-866,1630,1170)
old=np.load(A/'build/relief.npy')
nr,nc=old.shape
xmin,ymax=-1780,1270
dx=dy=step=2.
xs=np.arange(nc)*step-1779.;ys=1269.-np.arange(nr)*step
x,y=X,Y=np.meshgrid(xs,ys)
def sample(Z,x,y,order=1):
 u,v=np.broadcast_arrays(x,y);a=np.stack([(1269.-v)/2,(u+1779.)/2]);return map_coordinates(Z,a.reshape(2,-1),order=order,mode='nearest').reshape(u.shape)
def terrain():
 with np.load(ROOT/'layers.npz') as q:
  return q['cop'],q['dtm']
def initial(name):
 lut=read(ROOT/'initial/map.json')
 return np.load(ROOT/'initial'/lut[name])
def width(q):
 h=q['tags']['highway'];w=q['width_m']
 if '粤汉' in q['name'] or '鄱阳路' in q['name']:w=max(9.4,w)
 if h in ('motorway','motorway_link'):w=q.get('fit_width_m',11)
 return w
def lines(mode='drive',inside=False):
 src=data['roads']if inside else roads
 for q in src:
  i=q['id'];h=q['tags']['highway'];L=LineString(q['xy'])
  if i in skip or L.length<.3 or h=='construction' or not L.intersects(zone):continue
  if h=='motorway' and q['name']=='华南快速':continue
  if h in ('motorway','motorway_link') and L.distance(domain)>260:continue
  if (h in foot)!=(mode=='foot'):continue
  yield q,L
def path(L,dist,span=1):
 a=sh.get_coordinates(sh.line_interpolate_point(L,dist))
 f=sh.get_coordinates(sh.line_interpolate_point(L,np.minimum(L.length,dist+span)))-sh.get_coordinates(sh.line_interpolate_point(L,np.maximum(0,dist-span)))
 T=f/np.maximum(np.linalg.norm(f,axis=-1,keepdims=True),1e-10)
 return a,T,np.stack([-T[:,1],T[:,0]],axis=-1)
def paint(shape,extra=0):
 from rasterio.features import rasterize
 from rasterio.transform import from_origin
 return rasterize([(shape,1)],out_shape=(nr,nc),transform=from_origin(xmin,ymax,step,step),all_touched=bool(extra),dtype='uint8').astype(bool)
def percent(a):return np.round(np.percentile(a,[0,5,25,50,75,95,99,100]),2).tolist()
if __name__=='__main__':
 cop,dtm=terrain()
 loc=[('西南门',-689,-472),('教二',-1153,175),('行政楼',-491,-195),('主门',-140,-565),('教四',731,-605),('教五',735,370),('教三',-689,85),('体育馆西',-97,-576),('体育馆东',308,-550),('树木园',78,-273),('院楼',-720,393),('天文台',-780,315),('观测上',-706,323),('粤汉北',-596,428),('粤汉南',-596,295),('总馆',-496,20),('三角市',-336,-75),('紫西',311,-485),('紫东',555,-481),('东实',683,-531)]
 for a in waters+data['sport']:
  if 'center'in a and (a in waters or a['tags'].get('leisure')=='track' or a['tags'].get('sport')=='swimming'):loc.append((str(a.get('id','?'))+a.get('name',''),*a['center']))
 print('name, x, y, OLD, COP, GEDTM, GEDTM smooth')
 sm=gaussian_filter(dtm,20)
 for n,u,v in loc:print(n,round(u),round(v),*(round(float(sample(a,u,v)),1) for a in [old,cop,dtm,sm]))
 dm=paint(domain)
 for a in old,cop,dtm:print(percent(a[dm]),(a[dm]==0).mean())
 for name in ('校园车行道','人行道与连通路径','路缘石及慢行带','入口铺地与校道侧缘'):
  f=initial(name);p,t=f['p'],f['t']
  print(name,p.shape,t.shape,'edges',percent(np.linalg.norm((p[t[:,0]]-p[t[:,1]])[:,:2],axis=1)),'z-offset',percent(p[:,2]-sample(old,*p[:,:2].T)))

# Distinct, raised strata over campus routes, marked with a bridge tag in the snapshot.
levels={205491392:2,196816734:2,123630264:1,123630282:1,123630306:1,123630276:2,
1557640946:2,645864182:1,442162171:2,442162173:2,123630316:2,442159759:2,
123630274:1,205488201:2,442163183:2,442163184:2}
alignment=read(ROOT/'alignment.json') if (ROOT/'alignment.json').exists() else {}
# The lane widths were class defaults, including the multi-lane gym approach. The original width plus the two
# as-modelled doorways do not fit. Preserve source widths for historical checks.
fitwidth={400487952:5.80,1152354202:4.06,205482913:11.20}
# At the two interchanges, the original converter gave every road 11 m.
# Keep distinct widths for the one-way connections and avoid overlapping kerbs.
span_width={205491392:5.02,196816734:4.90,123630276:5.,1557640946:8.16,645864182:5.,
 123630264:6.35,123630282:11.,123630306:6.32,442162171:7.8,442162173:7.8,
 442163183:6.736,442163184:6.736,123630316:6.87,442159759:6.87,123630274:4.32,205488201:4.32}
link_width={a['id']:min(11.,max(4.86,a['width_m'])) for a in roads if a['tags']['highway']=='motorway_link'}
fitwidth.update(link_width);fitwidth.update(span_width)
def fitted(q):
 return dict(q,width_m=fitwidth[q['id']],fit_width_m=fitwidth[q['id']]) if q['id'] in fitwidth else q
def waykey(q):
 # The extractor splits a source way at the campus perimeter. Never reuse
 # the changed interior polyline for a second, exterior road segment.
 return str(q['id'])+('/ext@%.4f,%.4f'%tuple(q['xy'][0]) if q['id'] in (188244784,986109448) and q not in data['roads'] else '')
def asbuilt(q,L):
 l=LineString(alignment[waykey(q)]) if waykey(q) in alignment else L
 if q['id'] not in (205488206,205488209,40106425):return l
 pts=sh.get_coordinates(sh.segmentize(l,2.01));s=sh.line_locate_point(l,sh.points(pts))
 def qfade(u):
  u=np.clip(u,0.,1.);return u*u*(3.-2*u)
 if q['id']==205488206:
  # The paired one-way links begin to run alongside the main road well
  # before the top grade has descended. Make space for the retaining wall.
  y=qfade((s-83.)/43.)*qfade((s[-1]-s)/85.)
  pts+=y[:,None]*[-.65,-3.57]
 if q['id']==205488209:
  v=qfade((s-210.)/33.)*qfade((s[-1]-s)/23.)
  pts+=v[:,None]*[3.66,-1.22]
 if q['id']==40106425:pts[:,0]+=2.88*np.sin(np.pi*s/s[-1])**1.37
 return LineString(pts)
from northnet import northpaths,piece,northnames
ringways=northpaths(ids)
def surface_lines(mode='drive',inside=False,include_pass=False,background=False):
 for q,L in lines(mode,inside):
  if q['id'] in levels:continue
  l=asbuilt(q,L)
  if not background and mode=='drive':l=piece(q['id'],l)
  if l is not None:yield fitted(q),l
 if include_pass and mode=='drive':
  for i in [871061297,871775482,256585675]:
   q=ids[i].copy();q['width_m']=8.82
   yield q,LineString(q['xy'])
def mainGeom():
 # Retain a single ground-level intersection, not a flat projection of viaducts on it.
 refs=[LineString(a['xy'])for a in roads if a['id'] in set(levels)|bridges|skyways|below]
 refs.extend(ringways.values())
 ends={tuple(x) for r in refs for x in (r.coords[0],r.coords[-1])}
 # A full semicircle on top of the adjoining structure is inappropriate:
 # leave a short physical overlap, with space for the expansion seam.
 def band(a,l):
  m=width(a)*.5
  p=np.asarray(l.coords)
  e0=tuple(p[0]) in ends;e1=tuple(p[-1]) in ends
  if not (e0 or e1):return l.buffer(m,quad_segs=4)
  # Existing T-junctions have to keep their fillets. A through road needs
  # underlap only on its incoming tangent, not a 5.5m radius fan.
  for k,d in [(0,e0),(-1,e1)]:
   if d:
    u=p[k]-p[1 if k==0 else -2];p[k]+=.91*u/np.maximum(np.linalg.norm(u),1.e-6)
  g=LineString(p).buffer(m,quad_segs=4,cap_style='flat')
  if not e0:g=g.union(Point(p[0]).buffer(m,quad_segs=4))
  if not e1:g=g.union(Point(p[-1]).buffer(m,quad_segs=4))
  return g
 q=unary_union([band(a,l) for a,l in surface_lines()])
 lakes=water.buffer(1.5).buffer(-1.5).simplify(.19)
 g=q.intersection(zone).difference(lakes).difference(box(-150,-600,-116,-508).union(Point(-135,-578).buffer(29))).simplify(.09)
 return g,g.buffer(.99,quad_segs=2).difference(lakes)

# SPDX-License-Identifier: GPL-3.0-only
"""Editable stepped retaining plinths and entrance returns.
Only actual rendered blocks from the original scene receive perimeter detailing."""
from portal74 import *
from doorlines import thresholds
import csv
from shapely.ops import nearest_points
def walls():
 map0=read('bases/map.json');A=read('anchors.json')
 ids={v[2]for n,v in map0.items() if v[2] and '五山 | 青灰条石'in v[1] and n not in ('第五教学大楼 ｜ 957193796',) and not A[n][8]}
 pads=read('model/pad.json')
 piers=Blocks();strip=Blocks();cap=Blocks()
 info=[]
 no=unary_union([drive.buffer(.10),plaza])
 sh.prepare(no)
 for code,n,geo,u,v,h in read('blocks.json'):
  k=str(code)
  if k not in ids or k not in pads:continue
  g=sh.from_geojson(geo)
  if g.area<42. or not g.is_valid:continue
  H=pads[k][4]-.113
  # The original massive wall stops at -2.80 and its granite facing at -.36.
  # Cap the entire original wall, including corners where it would otherwise float.
  base=g.buffer(.841,join_style=2,mitre_limit=1.55)
  ring=base.difference(g.buffer(.27,join_style=2,mitre_limit=1.55))
  if no.intersects(ring):ring=ring.difference(no)
  if ring.is_empty:continue
  ring=sh.set_precision(ring,.002)
  triangles=sh.get_coordinates(sh.constrained_delaunay_triangles(ring)).reshape(-1,4,2)[:,:3]
  if not len(triangles):continue
  d=triangles[:,1:]-triangles[:,:1];neg=(d[:,0,0]*d[:,1,1]-d[:,0,1]*d[:,1,0])<0
  triangles[neg]=triangles[neg,::-1]
  pts=np.dstack([triangles,np.full(triangles.shape[:2],H)])
  cap.add(pts,[[0,1,2]],5)
  segs=[]
  for line in sh.get_parts(sh.boundary(sh.segmentize(ring,2.04))):
   q=np.asarray(line.coords);segs.append(np.stack([q[:-1],q[1:]],1))
  if not segs:continue
  e=np.concatenate(segs);z=bedheight(e);t,N,l=tangent(e)
  # Exact face at the edge, with thickness extending into the building.
  hi=np.full_like(z,H);bottom=np.minimum(z-.31,H-.31)
  low=np.minimum(z-.65,H-.69)
  A0=e[:,0];B0=e[:,1]
  piers.beam(A0-.007*t,B0+.007*t,bottom,hi-.062,.102,2)
  strip.beam(A0-.006*t,B0+.006*t,hi-.126,hi+.0014,.117,0)
  # Continue original coloured masonry where an entire downhill wall would have daylight below.
  dverts=[]
  for line in sh.get_parts(sh.boundary(sh.segmentize(g.buffer(.107,join_style=2,mitre_limit=1.9),1.88))):
   q=np.asarray(line.coords);dverts.append(np.stack((q[:-1],q[1:]),1))
  if dverts:
   ge=np.vstack(dverts);t0,N0,l0=tangent(ge);h0=bedheight(ge)
   ok=(np.min(h0,axis=1)<H-1.37)&~inside(plaza,ge.mean(1))
   piers.beam(ge[:,0]-.081*t0,ge[:,1]+.081*t0,np.minimum(h0-.82,H-3.25),H-.14,.33,2,ok)
  # Reveal the cut line below coping stones on larger drops. No screen marks.
  go=(H-z.max(1)>.36)&(l>.15)
  strip.beam(A0,B0,hi-.165,hi-.124,.106,1,go)
  go2=(H-z.max(1)>1.25)&(l>.15)
  strip.beam(A0,B0,hi-1.13,hi-1.027,.109,0,go2)
  info.append([k,round(H,3),round(float(z.min()),3),round(float(z.max()),3),round(float(H-z.min()),3)])
 out=piers.save('R74 · 坡地台基 · 立面至地基','lower')|cap.save('R74 · 建筑外墙 · 水平散水','plinth')|strip.save('R74 · 坡地台基 · 压顶与勒脚','plinthcap')
 with open(root/'plinths.csv','w',encoding='utf-8-sig') as f:
  w=csv.writer(f);w.writerow(['底图编号','散水上口','边界最低地面','边界最高地面','外露高差最大值']);w.writerows(info)
 print('base ring',len(info),'supported original walls below 2.8',sum(z[-1]>2.8 for z in info),flush=True)
 return out
from groundface import Pavement
from functools import lru_cache
@lru_cache(None)
def get_surface():
 return Pavement(root,bed)
from rails import Railing
def entry():
 rails=Railing()
 s=Blocks();nose=Blocks();pad=read('model/pad.json');rows=[]
 safe=drive.buffer(.14).union(LineString(ids[856284160]['xy']).buffer(1.978));sh.prepare(safe)
 blocks=[(str(k),sh.from_geojson(v))for k,_,v,*_ in read('blocks.json')]
 lookup=sh.STRtree([q[1]for q in blocks])
 def ground(pt):
  return get_surface()(pt)
 for i,n,c,N,T,w in thresholds():
  H=pad[i][4]-.0705
  x=c+N*.16
  def span(distance,breadth=None):
   a=x+distance*N;u=(w if breadth is None else breadth)*.5
   return np.stack((a-T*u,a+T*u))
  p=span(.0)
  if inside(plaza,c):continue
  if any(blocks[k][0]!=i for k in lookup.query(Point(c),predicate='within')):
   rows.append([i,n,*c,round(float(H-ground(p).mean()),3),0,'相邻楼体内，非独立外门'])
   continue
  # Continuous bed under original authored treads and landing.
  for j,(d1,d2,h) in enumerate([(-1.92,-.945,.176),(-.944,-.62,.154),(-.62,-.31,.009),(-.31,-.018,-.116)]):
   a=span((d1+d2)*.5,w-.074)
   Z=np.minimum(ground(a)-.29,H-.39)
   s.beam(a[:1],a[1:],Z,H+h,d2-d1+.008,2)
  # Select straight flights by actual landing height, shortening only the tread when fitting a shoulder.
  target=ground(p).mean();r0=H-target
  if r0<.12:
   rows.append([i,n,*c,round(r0,3),0,'现有门阶']);continue
  W=min(w-.08,2.4);length=8.4
  mid=span(.0,W)
  for d in np.arange(.17,8.2,.15):
   if safe.intersects(LineString(span(d,W))) or inside(builds,x+N*d) or inside(plaza,x+N*d):
    length=d-.14;break
  # If the street falls away from the entry, test each prospective landing, including curb.
  count=0;toz=0;depth=0;score=1000
  for depth0 in [.31,.287,.256,.232]:
   nstep=min(27,int(length/depth0))
   if nstep<1:continue
   dst=np.arange(nstep+1)*depth0
   dst[14:]+=.90-depth0
   pos=x+N*dst[:,None]
   heights=ground(pos);drops=H-heights
   for n0 in range(1,nstep+1):
    if dst[n0]>length:continue
    drop=drops[n0];rise=drop/(n0+.65)
    if rise>.184 or rise<.073:continue
    cost=abs(rise-.151)+( .31-depth0)*.25+max(n0-10,0)*.0009
    if cost<score:score=cost;count=n0;depth=depth0;toz=rise
  if not count:
   rows.append([i,n,*c,round(r0,3),0,'局促或高差突变']);continue
  dd=np.full(count,depth)
  if count>=14:dd[13]=.90
  start=0.
  from hardtop import correct
  toz=correct(x,N,T,W,H,toz,dd)
  rails.stairs(i,x,N,T,W,H,toz,dd)
  for j in range(count):
   a=span(start+.5*dd[j],W)
   top0=H-(j+1)*toz
   bottom=np.minimum(ground(a)-.13,top0-.264)
   s.beam(a[:1],a[1:],bottom,top0,dd[j]+.003,0)
   a=span(start+dd[j]-.039,W-.19)
   start+=dd[j]
   nose.beam(a[:1],a[1:],top0-.005,top0+.002,.022,1)
  rows.append([i,n,*c,round(r0,3),count,'顺坡接台阶'])
 with open(root/'thresholds.csv','w',encoding='utf-8-sig') as f:
  w=csv.writer(f);w.writerow(['底图编号','对象','X','Y','最低一级至地面','新增踏步','类型']);w.writerows(rows)
 print('doorsteps',len(rows),sum(q[-2]>0 for q in rows),sum(q[-1]=='局促或高差突变'for q in rows),flush=True)
 return rails.save(root,mats)|s.save('R74 · 门廊 · 承托与接地踏步','stairs')|nose.save('R74 · 门廊 · 防滑刻边','stairtip')
if __name__=='__main__':
 out=read(root/'extras.json')|walls()|entry()
 (root/'extras.json').write_text(json.dumps(out,ensure_ascii=False,indent=1))

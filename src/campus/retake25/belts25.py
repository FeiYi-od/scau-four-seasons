# SPDX-License-Identifier: GPL-3.0-only
"""Layered Guangzhou canopy. Offline precomputation with the same metre grid and distribution envelope."""
from pathlib import Path
import os,sys,json,math,numpy as np
base=Path(__file__).resolve().parent;root=base.parent
sys.path.insert(0,str(root))
fn=base/'belts25.json'
def make():
 os.chdir(root)
 import drafting as r
 sh=r.sh
 # Keep every new crown out of landmark gardens, active pitches and documented cropland.
 road=[]
 for item in r.roads:
  h=item['tags']['highway']
  hw=max(.5*item['width_m'],6.3 if h in ('motorway','motorway_link') or item['tags'].get('bridge') else 0)
  if item['name']=='华南快速':hw=max(hw,11.8)
  road.append(r.line(item).buffer(hw+2.76,quad_segs=3))
 bound=r.box(-1768,-994,1768,1253)
 bare=r.spread(a for a in r.base['land']+r.base['context_land'] if a['tags'].get('landuse') in ('farmland','plant_nursery','orchard','allotments','farmyard','aquaculture') or a['tags'].get('amenity')=='parking' or a['tags'].get('aeroway') or a['tags'].get('leisure')=='pitch')
 avoid=r.union([r.allblocks.buffer(4.5),r.spread(r.base['context_buildings']).buffer(4.6),r.parks.buffer(10.8),r.protected.buffer(48),r.orchards.buffer(4.),bare.buffer(2.5),r.channel.buffer(3.9),r.spread(r.base['context_water']).buffer(5.),r.spread(r.base['context_sport']).buffer(7.),r.spread(r.base['plazas']+r.base['context_plazas']).buffer(4.7),r.union(road),r.box(416.,123.,760.,267.),r.box(1155.,580.,1290.,706.),r.box(-986.,-52.,-898.,23.),r.box(-632.,138.,-284.,411.),r.box(-883.,-307.,-590.,-152.)])
 keep=bound.difference(avoid);sh.prepare(keep);sh.prepare(r.site)
 old=np.array([[a[2],a[3]] for a in json.load(open('build/plants.json'))]+[a[:2] for k,g in json.load(open('build/border.json'))['points'].items() if '乔木' in k for a in g])
 kd=r.cKDTree(old)
 # Thin woodland on peripheral embankments. Dense islands form only with clearance around several stems.
 rng=np.random.default_rng(172903)
 xy=rng.uniform([-1768,-994],[1768,1253],(213000,2))
 x,y=xy.T
 env=.49+.14*np.sin(x*.027+y*.033)+.143*np.sin(x*.013-y*.068)+.15*np.cos(x*.11+y*.078)+.142*np.cos(x*.006-y*.051)
 allowed=sh.contains_xy(keep,x,y)&(env>rng.random(len(xy))*.8+.118)
 cand=xy[allowed]
 cand=cand[kd.query(cand)[0]>5.7]
 trees=[];cells={}
 for x,y in cand:
  i,j=math.floor(x/7),math.floor(y/7)
  if any((a-x)**2+(b-y)**2<28.8 for di in (-1,0,1) for dj in (-1,0,1) for a,b in cells.get((i+di,j+dj),())):continue
  cells.setdefault((i,j),[]).append((x,y));trees.append((x,y))
 a=np.array(trees);x,y=a.T;n=len(x)
 inside=sh.contains_xy(r.site,x,y)
 v=np.column_stack((x,y,r.sample(r.elev,x,y)-.2,rng.uniform(0,math.tau,n),np.ones((n,3))))
 k=rng.choice(range(4),n,p=[.33,.305,.30,.065])
 size=rng.uniform(.72,1.20,n)*np.clip(1+.125*np.sin(x*.042+y*.055)+.081*np.cos(x*.084-y*.039),.81,1.17)
 v[:,4:]=np.array([(1.89,1.81,2.14),(2.21,2.05,2.41),(2.58,2.39,2.83),(.476,.513,.59)])[k]*size[:,None]*rng.uniform([.92,.86,.84],[1.15,1.16,1.18],(n,3))
 v=np.round(v,4);assert not np.any(sh.intersects_xy(avoid,v[:,0],v[:,1]))
 stats={'total':n,'in_campus':int(inside.sum()),'nearby':int((~inside).sum()),'obstacle_checks':int(n),'intersections':0}
 print(stats)
 fn.write_text(json.dumps({'stats':stats,'rows':{str(i):v[k==i].tolist() for i in range(4)}},separators=(',',':')))
def apply():
 import bpy
 from green import e
 D=bpy.data
 d=json.loads(fn.read_text())
 key='连片林下补植 · 25'
 if key in D.collections:return d['stats']
 group=D.collections.new(key);D.collections['五山 · 全域共用'].children.link(group)
 for k,rows in d['rows'].items():
  if not rows:continue
  source=D.objects['全域 · 乔木 '+k]
  a=np.asarray(rows,dtype='f');p=D.meshes.new('林间更新 · '+k)
  p.vertices.add(len(a));p.vertices.foreach_set('co',a[:,:3].copy().ravel());p.update()
  rot=np.zeros((len(a),3),'f');rot[:,2]=a[:,3]
  for n,v in [('Scale',a[:,4:]),('Rotation',rot)]:
   p.attributes.new(n,'FLOAT_VECTOR','POINT').data.foreach_set('vector',v.copy().ravel())
  p.update();o=source.copy();o.data=p;o.name='林间更新 · '+k;group.objects.link(o)
  o['来源']='按既有树间净空与既有楼栋轮廓、道路、田块等约束布置的景观估计'
 # Darker understory in the greenways. Keep sparse mineral ground visible under the variation.
 m=D.materials['五山 / outerground']
 for n in m.node_tree.nodes:
  if n.label=='草被 · 林下至枯黄':
   for a,c in zip(n.color_ramp.elements,['24372d','304631','485734','65673c','937954']):a.color=e(c)
 # Humid distance scattering affects the world, not a fixed camera plate.
 for m in D.materials:
  if not m.name.startswith('湿空气 · ') or not m.node_tree:continue
  for n in m.node_tree.nodes:
   if n.type=='VOLUME_SCATTER':n.inputs['Density'].default_value*=1.52
 return d['stats']
if __name__=='__main__':make()

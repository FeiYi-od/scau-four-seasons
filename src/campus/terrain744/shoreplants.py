# SPDX-License-Identifier: GPL-3.0-only
"""Seat vegetation on the final visible surface, not the height delta of a former pad.

The old model mixes hand-placed Z=0 groves and instances already following a DSM.
Use the original artist's XY where possible, keep crowns paired, work on bases
and anchored point clouds only. Sculpted gardens and wet cypress are separate.
"""
from bankindex import *
from lakebed import targets,shape
import csv
from collections import Counter
md=ROOT/'model'
def protect():
 from earth import tunnel
 road,verge=mainGeom()
 foot=sh.from_wkb(Path('paths.wkb').read_bytes())
 lanes=[q.buffer(northnames[i][1]/2+.07)for i,q in ringways.items() if i not in (-107,-108)]
 special=[LineString(q['xy']).buffer(width(q)*.5)for q in roads if q['id']in {188244779,853584765,205495144}]
 bare=sh.unary_union([road,foot,tunnel().buffer(4.45)]+special+lanes)
 solid=sh.unary_union([sh.from_geojson(g) for _,_,g,*_ in read('blocks.json')])
 # Private entrance sweeps are not part of the through-street centreline
 # sample. Keep their stone shoulders and the central stair clear as well.
 curves=np.load(md/'porchrefs.npz')
 outline=[]
 for side in ('west','east'):
  q=curves[side]
  outline.append(Polygon(np.vstack([q[:,0,:2],q[::-1,-1,:2]])).buffer(.32))
 apron=sh.union_all(outline+[box(-503.31,-221.94,-479.14,-203.8)])
 hard=bare.union(solid).union(apron).union(box(793.08,-623.14,823.12,-549.88))
 from threshold744 import protect_stairs
 hard=hard.union(protect_stairs(md))
 liquid=sh.union_all([shape(t[1])for t in targets])
 # Existing roots in actual water are left to the aquatic grouping.
 xf=sh.unary_union([box(-594,314,-587,345),box(-620,279,-598,340),box(-166,-596,-107,-499)])
 for g in (hard,liquid,xf):sh.prepare(g)
 return hard,liquid,xf
def fit():
 B=Triangles();F=np.load(md/'final.npz');plain=F['walkbed']
 hard,lakes,xf=protect();season=read('anchors.json');sp=read('spatial.json')
 A=read(md/'moves.json');T=read(md/'trunks.json');W=read(md/'western.json')
 old=read(md/'clouds.json');ii=read('initial/map.json')
 # The same half-metre safe strip used at road crossings, now also covering
 # pedestrian paths and occupied ground floors. Snap only conflicted plants.
 dbar=hard.buffer(.08,quad_segs=2)
 area=sh.unary_union([hard.buffer(.63,quad_segs=3),water.buffer(.69),lakes.buffer(.69)])
 rings=sh.get_coordinates(sh.segmentize(area.boundary,.48))
 sh.prepare(dbar);sh.prepare(area)
 dry=~sh.contains_xy(dbar,*rings.T)&sh.contains_xy(domain.buffer(25),*rings.T)
 ring=rings[dry];kd=cKDTree(ring)
 out={};spot={};report=[];cc=Counter()
 woody=('宫粉与白花 · 花径','常绿冠层 ·','乔木 · 楼后','大王椰','惠泽亭后 · 常绿','侧园 · 乔木','落羽杉 ·','宫粉羊蹄甲 ·','黄花风铃木 ·','白花羊蹄甲 ·','美丽异木棉 ·')
 little=('林下 · fern','林下 · shrub','岸畔 ·','沿岸覆草','宁荫湖 · 草甸','下层灌木')
 names=[]
 for n,v in season.items():
  if n not in sp or n in W or v[3] or A[n][0]!='Z': continue
  if not n.startswith(woody+little):continue
  if not (v[0]or [''])[0].startswith(('06　常','07　沿','08　行','09　水','16　常','湿土','时令','落羽杉','春 · 物候','盛叶期')):continue
  if abs(v[10][0])+abs(v[10][1])<35:continue
  names.append(n)
 def seat(tag,ids,p,oldxy,tree,wet,full=True):
  q=oldxy.copy();x,y=q.T;water=sh.contains_xy(lakes,x,y)
  edited=(np.abs(x)<1772)&(y<1262)&(y>-1002)&~sh.contains_xy(xf,x,y)&~water
  if not full:edited&=np.isfinite(B(q))
  flag=edited&sh.contains_xy(dbar,x,y)
  if flag.any():
   ix=np.where(flag)[0];r,k=kd.query(q[ix])
   # Restore planting strip if a legacy piece of ground is now a road.
   # Long displacements are excluded, especially at authored flowerbeds.
   # Trees in the old east-court crossing must get all the way
   # across the new stone square, even at the centre of the block.
   cross=(x[ix]>792.)&(x[ix]<824.2)&(y[ix]>-625)&(y[ix]<-547)
   allowed=(r<10.)|cross
   ix2=ix[allowed]
   edited[ix[~allowed]]=False
   q[ix2]=ring[k[allowed]]
   if cross.any():
    # Retain the north-south rhythm on the strip beyond the eastern curb.
    w=ix[cross]
    choose=ring[(ring[:,0]>823.12)&(ring[:,0]<828.5)&(ring[:,1]>-627)&(ring[:,1]<-544)]
    if len(choose):q[w]=choose[cKDTree(choose).query(np.c_[np.full(len(w),823.94),y[w]])[1]]
  if tag=='individual':
   from plantbase import nudge
   q=nudge(ids,season,sp,q,edited,hard,lakes,xf)
  from localpatch import local
  raw=local(md,plain,q);edge=B(q);on=np.isfinite(edge)
  z=np.where(on,edge,raw)
  offsets=np.where(tree,.117,.022)
  offsets[wet]=.16
  if tree.any():
   d0=z[tree]
   for delta in [[.24,0],[-.24,0],[0,.24],[0,-.24]]:
    a=q[tree]+delta;b=B(a);v=np.where(np.isfinite(b),b,local(md,plain,a))
    d0=np.minimum(d0,v)
   offsets[tree]+=np.minimum(.26,(z[tree]-d0)*.73)
  # Relative offsets from the pivot, not the extremities of a crown.
  new=np.c_[q,z-offsets];use=np.where(edited)[0]
  if full and tag=='individual':
   for i in use:
    key=ids[i];out[key]=(new[i]-p[i]).tolist()
    t=season[key][10]
    prev=t[2]+T.get(key,[0.,0.,A[key][1]])[2]
    report.append([key,'乔木'if tree[i]else '草灌','近水岸'if on[i]else '地形',*q[i],z[i],prev-z[i],new[i,2]-z[i],float(np.linalg.norm(oldxy[i]-q[i]))])
  else:
   if len(use):spot[tag]=np.c_[use,new[use]].round(6).tolist()
  cc['dry anchors']+=len(use);cc['bank anchors']+=int(sum(on&edited));cc['shifted']+=int(sum(edited&flag))
  cc['authored or aquatic']+=int(sum(~edited))
  return len(use)
 pos=np.array([np.asarray(sp[n][1])[:3,3]for n in names])
 delta=np.array([T.get(n,[0,0,A[n][1]])for n in names])
 tree=np.array([n.startswith(woody)or 'island_tree'in n for n in names]);wet=np.array([n.startswith('落羽杉')for n in names])
 seat('individual',names,pos,(pos+delta)[:,:2],tree,wet)
 for n,(op,*_) in A.items():
  if op!='plant' or n not in ii or not n.startswith(('全域 ·','廊下林缘','林间更新','林缘 · 斑块','五山草地 ·','花径 ·','外缘 ·','三馆林带 ·')):continue
  p=initial(n)['p'].astype('d')
  xy=p[:,:2].copy()
  if n in old:
   nn=np.asarray(old[n]);xy[nn[:,0].astype(int)]=nn[:,1:3]
  isTree=any(k in n for k in ['乔木','flame','palm','cypress','tree','花径'])
  seat(n,None,p,xy,np.full(len(p),isTree),np.full(len(p),'cypress'in n),not n.startswith(('外缘','三馆林带')))
 (md/'newroots.json').write_text(json.dumps(out,ensure_ascii=False))
 (md/'newcloud.json').write_text(json.dumps(spot,ensure_ascii=False,separators=(',',':')))
 with open(md/'草木落点.csv','w',encoding='utf-8-sig')as f:
  w=csv.writer(f);w.writerow('对象 参考点类型 附着面 X Y 承托面Z 修订前基点与新表面差m 修订后基点与新表面差m 种植点水平移动m'.split());w.writerows(report)
 print(len(report),len(spot),len(names),cc,flush=True)
if __name__=='__main__':fit()

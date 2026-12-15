# SPDX-License-Identifier: GPL-3.0-only
from base74 import *
from earth import tunnel
from contacts import heightbed
from collections import Counter
I=read('anchors.json');sp=read('spatial.json');M=read('model/moves.json')
F=np.load('model/final.npz');bed=F['walkbed'] if 'walkbed'in F else F['bed'];surf=F['z']
def clear():
 drive,ver=mainGeom()
 special=unary_union([LineString(q['xy']).buffer(width(q)*.5)for q in roads if q['id']in {188244779,853584765,205495144}])
 lanes=[L.buffer(northnames[i][1]/2+.06)for i,L in ringways.items() if i not in (-107,-108)]
 asphalt=unary_union([drive,tunnel().buffer(4.45),special]+lanes)
 sh.prepare(asphalt)
 walk=sh.from_wkb(Path('paths.wkb').read_bytes())
 building=unary_union([sh.from_geojson(poly)for _,_,poly,*_ in read('blocks.json')])
 forbidden=unary_union([asphalt.buffer(.63),walk.buffer(.1),building.buffer(.6),water.buffer(.38)])
 big=unary_union([asphalt.buffer(1.34),walk.buffer(.55),building.buffer(1.88),water.buffer(.36)])
 sh.prepare(forbidden);sh.prepare(big);sh.prepare(water)
 def perimeter(r):return sh.get_coordinates(sh.segmentize(asphalt.buffer(r,quad_segs=3).boundary,1.6))
 pts=np.concatenate([perimeter(r)for r in [1.52,2.36,3.7,5.3,7.9]])
 small=pts[~sh.contains_xy(forbidden,*pts.T)]
 pts=pts[~sh.contains_xy(big,*pts.T)]
 tree=cKDTree(pts);t2=cKDTree(small)
 danger=asphalt.buffer(.54);sh.prepare(danger)
 records={}
 for n,j in I.items():
  if n not in sp or j[3] or M[n][0]!='Z':continue
  g=(j[0]or ['_'])[0]
  if not(g.startswith(('06　常绿','07　沿湖','08　行道','16　常绿','时令','盛叶期','落羽杉 ·'))or n.startswith(('宫粉与白花','花径增植','院落 · 春花','湿地 · 杉树','林缘 · 成熟阔叶','沿街树荫','三馆乔木'))):continue
  x,y,z=j[10]
  if abs(x)+abs(y)<60:continue
  records.setdefault((round(x,2),round(y,2)),[]).append(n)
 oldpts=np.array(list(records));bad=sh.contains_xy(danger,*oldpts.T)
 good=oldpts[~bad];oktree=cKDTree(good)
 new={};taken=[];how=Counter()
 for (x,y),names in records.items():
  if not sh.contains_xy(danger,x,y):continue
  large=any('island_tree'in n or 'jacaranda'in n for n in names)
  kd=tree if large else t2
  A=pts if large else small
  dist,ix=kd.query([x,y],k=64)
  choices=A[ix]
  other=oktree.query(choices)[0]
  if taken:other=np.minimum(other,cKDTree(taken).query(choices)[0])
  # Respect the living root space of the neighbouring plants across seasons.
  score=dist+np.maximum(0,(4.35 if large else 2.7)-other)*2.8
  slot=choices[np.argmin(score)]
  if min(dist)>26:
   d0,k0=t2.query([x,y]);slot=small[k0]
  taken.append(slot)
  for n in names:
   u,v,z=I[n][10]
   t=heightbed(bed,slot[None,:])[0]
   lift=t-z-(.16 if large else .04)
   new[n]=[float(slot[0]-u),float(slot[1]-v),float(lift)]
   how['objects']+=1
 how['conflicting tree positions']=int(bad.sum());how['tree positions']=len(oldpts)
 how['remaining']=int(sh.contains_xy(danger,*np.array(taken).T).sum())
 print('trunk audit',how,flush=True)
 (ROOT/'model'/'trunks.json').write_text(json.dumps(new,ensure_ascii=False))
 # The point clouds keep their attributes and seed indexes. Only conflicted
 # instances move; variants reuse the same source XY and nearest locator.
 pindex=read('initial/map.json');shifts={};points=0;displaced=0
 for n,m in M.items():
  if m[0]!='plant' or n not in pindex:continue
  cloud=initial(n)['p']
  xy=cloud[:,:2]
  points+=len(xy)
  use=sh.contains_xy(asphalt,*xy.T)
  if not np.any(use):continue
  # Very small herbs may grow against stone edges, but not through asphalt.
  ix=np.where(use)[0];_,ix0=t2.query(xy[use],workers=3)
  place=small[ix0]
  ground=heightbed(bed,place)
  off=cloud[use,2]-sample(old,*xy[use].T)
  dz=np.clip(off,-.18,.018)+.04
  if '停放'in n:dz=np.zeros_like(dz)+.084
  shifts[n]=np.c_[ix,place,ground+dz].round(5).tolist()
  displaced+=len(ix)
 (ROOT/'model'/'clouds.json').write_text(json.dumps(shifts,ensure_ascii=False))
 print('scatter',points,displaced,flush=True)
if __name__=='__main__':clear()

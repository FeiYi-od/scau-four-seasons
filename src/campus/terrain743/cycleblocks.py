# SPDX-License-Identifier: GPL-3.0-only
"""World-space obstacle footprints for two-wheelers. Guardrails are modelled
as solids, not an arbitrary offset along a centreline. Keep low curb checks
separate from above-axle clearances."""
from cyclefloor import *
from plantbase import radiusList,place
from shapely.affinity import translate
def footprint(ix,poses,angles,low=False):
 # Convex envelope of the projected, tilted template, including handlebars.
 forms=np.empty(len(ix),object)
 proto=templates()
 keys=np.asarray([rows[i][2]for i in ix])
 for k in np.unique(keys):
  u=np.where(keys==k)[0]
  p=proto[k].wheel if low else proto[k].hull
  pts=transfer(p[None,:,:]*scale[ix[u],None,:],angles[u])
  forms[u]=sh.convex_hull(sh.multipoints(pts[:,:,:2]+poses[u,None,:2]))
 return forms
def beams(p,k):
 f=np.load(p/(k+'.npz'));a=f['p']
 if len(a)%8==0 and (not 't'in f.files or len(a)*3//2==len(f['t'])):
  c=a.reshape(-1,8,3)
  if k=='kerb' and 'm'in f.files:c=c[f['m'][::12]==0]
  return sh.convex_hull(sh.multipoints(c[:,:,:2]))
 v=a[f['t']]
 return sh.convex_hull(sh.multipoints(v[:,:,:2]))
def poles(f):
 p=np.load(f/'lamp.npz')['p'].reshape(-1,24,3)[:,:4,:2].mean(1)
 return sh.buffer(sh.points(p),.16,quad_segs=4)
def plants():
 v=read('model/newroots.json');ss=read('spatial.json');I=read('anchors.json');nam=list(v)
 pts=np.array([np.array(ss[n][1])[:3,3]+v[n]for n in nam])
 poly,idx=radiusList(nam,I,ss)
 g=place(pts[idx,:2],poly)
 obj=[]
 for n,q in read('model/newcloud.json').items():
  if not any(s in n for s in ('乔木','林分','palm','棕榈','tree','flame')):continue
  obj.append(np.array(q)[:,1:3])
 return np.r_[g,sh.buffer(sh.points(np.vstack(obj)),.23,quad_segs=4)]
def rampguards():
 from earth import tunnel
 q=[tunnel().buffer(4.98)]
 for w in roads:
  if w['id']in bridges|skyways:q.append(LineString(w['xy']).buffer(width(w)*.5+.51))
 # The three lower vehicle lanes, the bridge footway and the apron
 # steps are not locations to park. Raised crossings may pass above.
 for k,g in ringways.items():
  if k in (-107,-108,-109,-110):q.append(g.buffer(northnames[k][1]/2+.47))
 q.extend([box(797.1,-572.44,806.71,-550.04),box(797.1,-622.95,806.71,-603.75)])
 return q
def lines_locked():
 return [LineString(q['xy']).buffer(.53) for q in roads if q['tags']['highway']in ('footway','steps','path','cycleway')and len(q['xy'])>1]
class Barriers:
 def __init__(self,src=M):
  self.f=src=Path(src);self.ordered={}
  self.items=[];self.types=[]
  self.asphalt=sh.from_wkb(Path('drives.wkb').read_bytes())
  self.add('车道',sh.get_parts(self.asphalt.buffer(.058,quad_segs=2)))
  self.add('隧道或上桥段',rampguards())
  self.add('边栏',beams(src,'fence'))
  self.add('岸坡挡墙',np.concatenate([beams(src,k) for k in ('walled','caps')]))
  self.add('门阶及侧扶手',np.concatenate([beams(src,k) for k in ('stairs','steps','returnR','returnS','returnT','returnW','courtM','courtS','courtW','flumeRail')]))
  self.add('灯杆',poles(src))
  self.add('树基',plants())
  self.add('步行主线',lines_locked())
  self.add('水体',sh.get_parts(water.buffer(.31)))
  self.add('建筑',np.asarray([sh.from_geojson(g) for _,_,g,*_ in read('blocks.json')]))
  curves=np.load(M/'porchrefs.npz')
  self.add('门廊坡道',[Polygon(np.vstack([curves[k][:,0,:2],curves[k][::-1,-1,:2]])).buffer(.14)for k in ['west','east']])
  self.tree=sh.STRtree(np.concatenate(self.items));self.tags=np.concatenate(self.types)
  self.kerb=sh.STRtree(beams(src,'kerb'))
  self.lines=sh.STRtree(sh.linestrings(np.load('geo_drive.npz')['e']))
  k=sh.get_parts(self.asphalt.boundary)
  self.edge=sh.STRtree(k)
 def add(self,n,x):
  self.ordered[n]=len(self.types);self.items.append(np.array(x));self.types.append(np.full(len(x),len(self.types)))
 def flag(self,body,wheel=None,report=False,clearance=.0):
  seen=np.zeros(len(body),np.int64)
  a,b=self.tree.query(body,predicate='dwithin',distance=clearance)
  np.bitwise_or.at(seen,a,1<<self.tags[b])
  if wheel is not None:
   a,b=self.kerb.query(wheel,predicate='dwithin',distance=.018+clearance)
   seen[a]|=1<<len(self.types)
  if report:
   for j,n in enumerate(list(self.ordered)+['路牙']):
    idx=(seen&(1<<j))>0;print(n,sum(idx),dict(Counter(labels[idx])),np.where(idx)[0][:4].tolist())
  return seen
 def axes(self,q):
  pt=sh.points(q)
  k=self.lines.nearest(pt)
  e=sh.get_coordinates(self.lines.geometries[k]).reshape(-1,2,2)
  u=e[:,1]-e[:,0];u/=np.maximum(1.e-8,np.linalg.norm(u,axis=1))[:,None]
  normal=u[:,::-1]*[1,-1];p0=e[:,0];d0=((q-p0)*normal).sum(1)
  mid=q-normal*d0[:,None];inside=sh.contains_xy(self.asphalt,*(mid+normal*.091).T)
  normal[inside]*=-1;d0[inside]*=-1
  return normal,u,mid,d0
def pairhits(g):
 a,b=sh.STRtree(g).query(g,predicate='intersects');take=a<b
 return a[take],b[take]
def baseline(src=M):
 g=footprint(ids,xy0,ang0);f=footprint(ids,xy0,ang0,True);ob=Barriers(src)
 sw=ob.flag(g,f,True);print('conflicts',sum(sw>0),'overlap pairs',len(pairhits(g)[0]))
 mask=(labels=='校道')
 return ob
if __name__=='__main__':baseline()

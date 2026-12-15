# SPDX-License-Identifier: GPL-3.0-only
"""Short grade interfaces at entrances where an existing footway is parallel
or end-on. Fit to the actual triangulated edge. No new long routes are inferred."""
from toes import *
from hardtop import Ground
from localpatch import code,coord,build,local
from threshold744 import clear,tuck
from barriers744 import beams
from collections import Counter
def surface(f,q):
 pts=sh.points(q);a,b=f.tree.query(pts,predicate='intersects')
 z=np.full((len(f.names),len(q)),-300.)
 np.maximum.at(z,(f.codes[b],a),(q[a]*f.g[b]).sum(1)+f.b[b])
 return z
def probe(f,a,turn,advance):
 # In metres. Rays go from the approach to the actual boundary of the
 # existing sidewalk. Use the first contiguous surface along the local axis.
 n=15
 if turn:
  cut=a.T*turn;axis=a.D
  origin=a.tip+axis*(.002+advance)
  u=np.linspace(0.,1.16,n);bottom=-min(a.w*.5-.036,1.08)
 else:
  cut=a.D;axis=a.T
  origin=a.tip+cut*(.002+advance)
  w=min(a.w*.5-.057,1.1);u=np.linspace(-w,w,n);bottom=0.
 start=origin+u[:,None]*axis
 line=sh.linestrings(np.stack((start,start+cut*3.23),axis=1))
 i,j=f.tree.query(line,predicate='intersects')
 good=np.isin(f.codes[j],[1,2]);i=i[good];j=j[good]
 if not len(i):return
 p,k=sh.get_coordinates(sh.intersection(line[i],f.tree.geometries[j]),return_index=True)
 L=np.full(n,1e6);np.minimum.at(L,i[k],(p-start[i[k]])@cut)
 if L.max()>3.01 or L.min()<.061 or np.ptp(L)>.85:return
 r=np.linspace(L[0],L[-1],n)-L
 if np.ptp(r)>.043:return
 # Match the edge without extending to the central walking strip.
 R=np.linspace(L[0],L[-1],n)+.019-min(r)
 end=start+R[:,None]*cut
 Z=surface(f,end)[[1,2]].max(0)
 if Z.min()<-298:return
 if np.ptp(Z)>.082:return
 # Actual step count determined by available length and rise at the footway.
 drop=a.Z[-1]-np.mean(Z)
 if drop<.013 or drop>.354:return
 if not advance and drop>.194:return probe(f,a,turn,.317)
 if advance and (drop<.186 or (turn and L.min()<(a.w*.5-.021))):return
 z=np.array([Z[0],Z[-1]])
 z=z.mean()+np.clip(z-z.mean(),-.00875*np.ptp(u),.00875*np.ptp(u))
 delta=np.linspace(*z,n)-Z
 if np.ptp(delta)>.023:return
 # Leave a narrow stone seam where the terrace meets existing paving. Trim transverse
 # grades back to 1.9 percent only if the curb height allows it.
 z=z+(.006 if drop<.06 else .010)-min(delta)
 desn=np.diff(z).item()/(u[-1]-u[0])
 if abs(desn)>.039:return
 b0=start[[0,-1]]+bottom*cut;b1=end[[0,-1]]
 length=np.linalg.norm(b0-b1,axis=1)
 if length.min()<.4:return
 if turn:rise=np.clip(.011*length,.0,.034) if drop>.06 else -.011*length
 else:rise=np.clip(a.Z[-1]-(.246 if advance else .116)-z.mean(),-.0235*length.min(),.031*length.min())*np.ones(2)
 za=z+rise
 step=np.zeros((0,4,3))
 if advance:
  # One last tread, then an extended stone landing. Both follow the
  # computed end elevation. No unsurveyed extra run or staircase.
  h=.5*(a.Z[-1]+np.mean(za))
  h0=a.w*.5-.019
  r=np.array([a.tip+s*a.D+t*a.T for s,t in [(.002,-h0),(.002,h0),(.317,h0),(.317,-h0)]])
  step=np.c_[r,np.repeat(h,4)][None]
  last=h
 else:last=a.Z[-1]
 landing=np.stack([np.r_[b0[0],za[0]],np.r_[b0[-1],za[1]],np.r_[b1[-1],z[1]],np.r_[b1[0],z[0]]])
 near=[0,3] if turn else [0,1]
 y=last-landing[near,2]
 if y.min()<.002 or y.max()>.181:return
 if turn and abs(desn)>.027:return
 # Reject sudden breaks, building footprints and pre-existing paving other
 # than the destination. Keep the road edge and all path centre vertices.
 rect=sh.Polygon(landing[:,:2]);allp=rect if not advance else rect.union(sh.Polygon(step[0,:,:2]))
 return NS(a=a,turn=turn,advance=advance,step=step,landing=landing,end=end,drop=drop,region=allp,
    dist=R.mean(),height=(last-za.mean()),lip=z,angle=desn)
def candidates(src):
 group=collect(src);f=Ground(src,[s.tip for s in group],True,rad=5)
 blockers=sh.STRtree(np.r_[np.array([sh.from_geojson(g) for _,_,g,*_ in read('blocks.json')]),*[beams(src,k)for k in ('stairs','steps','returnS','returnT','courtS','courtW','flumeRail','kerb','fence')]])
 bed=np.load(src/'final.npz')['bed']
 cause=Counter();ans=[];occupied=[]
 for a in group:
  options=[]
  for turn in [0,-1,1]:
   b=probe(f,a,turn,0.)
   if b is None:continue
   cause['pass section']+=1
   # The step approaches its destination sidewalk from the near side.
   mask=b.region.buffer(-.0005)
   if len(blockers.query(mask,predicate='intersects')):cause['building/obstruction']+=1;continue
   if any(mask.intersects(p)for p in occupied):cause['occupied']+=1;continue
   v=np.concatenate([b.step,b.landing[None]])
   lim=f.maximum(v[:,:,:2],0.,True)
   stop=np.isin(f.names,['drive','paving','gate','west0','reclipCourt0','backfill','kerb','fence','steps'])
   if (lim[stop].max(0)>v[:,:,2].min(1)-.04).any():cause['other']+=1;continue
   if b.advance and lim[1:3,0].max()>b.step[0,0,2]-.009:cause['step']+=1;continue
   if lim[1:3,-1].max()>b.lip.max()-.006:cause['lip']+=1;continue
   # Detect any edge which crosses a second path or curls back on itself.
   q=b.landing[:,:2]
   shape=sh.Polygon(q)
   ix=f.tree.query(shape,predicate='intersects')
   ix=ix[np.isin(f.codes[ix],[1,2])]
   clipped=sh.intersection(f.tree.geometries[ix],shape)
   if np.sum(sh.area(clipped))>np.linalg.norm(q[1]-q[0])*.068:cause['wide lips']+=1;continue
   z0=local(src,bed,q)
   if np.max(abs(z0-b.landing[:,2]))>.54:cause['high grade']+=1;continue
   options.append(b)
  if not options:continue
  b=min(options,key=lambda q:q.dist+.35*abs(q.turn))
  occupied.append(b.region.buffer(.24));ans.append(b)
  print(a.key,a.j,a.label[:6],b.turn,np.round([b.dist,b.drop,b.height,b.angle],3),len(b.step))
 print('checks',len(ans),cause)
 return ans

def volumes(q,base,typ,path):
 # Make closed prisms. Keep the diagonal for measurement even if the
 # quadrilateral's vertex order needs to be reversed in world coordinates.
 a=np.array(q);sign=np.cross(a[:,1]-a[:,0],a[:,2]-a[:,0])[:,2]
 a[sign<0]=a[sign<0][:,[0,3,2,1]]
 r=a.copy();r[:,:,2]=np.asarray(base)[:,None]
 geom=np.concatenate([r,a],axis=1).reshape(-1,3).astype('f')
 orig=np.load(path.parent/'stairs.npz')
 indices=orig['t'][:12];tri=indices+np.arange(len(q),dtype='i')[:,None,None]*8
 np.savez(path,p=geom,t=tri.reshape(-1,3),m=np.repeat(typ,12).astype('i'),mats=orig['mats'])
def bedrock(src,ans,bed):
 import localpatch as u
 f=np.load(src/'relief744.npz');p=f['p'].astype('d')
 active=(p[:,2]!=heightbed(bed,p[:,:2]).astype('f'))
 terms=[code(p[active,:2])];heights=[p[active,2]]
 for b in ans:
  lo,bt,hi,tp=b.region.bounds
  x,y=np.meshgrid(np.arange(np.floor((lo-1.1)*8),np.ceil((hi+1.1)*8)+1),np.arange(np.floor((bt-1.1)*8),np.ceil((tp+1.1)*8)+1))
  q=np.c_[x.ravel(),y.ravel()]/8
  z=local(src,bed,q);base=z.copy()
  for v in np.concatenate([b.step,b.landing[None]]):
   move=sh.distance(sh.Polygon(v[:,:2]),sh.points(q))
   t=np.clip((.89-move)/.7,0,1)
   goal=v[:,2].min()-.049
   z=np.minimum(z,z+np.minimum(goal-z,0.)*(t*t*(3.-2*t)))
  use=z<base-.000001
  if not use.any():continue
  print('bed',b.a.key,b.a.j,int(use.sum()),round(min(z-base),3))
  terms.append(code(q[use]));heights.append(z[use])
 ids,rank=np.unique(np.concatenate(terms),return_inverse=True)
 z=np.full(len(ids),1.e5);np.minimum.at(z,rank,np.concatenate(heights))
 build(bed,ids,z,src);u.here.cache_clear()
def write(src):
 ans=candidates(src);bed=np.load(src/'final.npz')['bed'].astype('d')
 bedrock(src,ans,bed)
 areas=np.array([q.region.buffer(.07,join_style=2) for q in ans])
 limits=[NS(H=q.a.Z[-1],Z=[q.lip.min()])for q in ans]
 cuts=[clear(limits,k,src,areas=areas)for k in ('caps','walled')]
 revised={k:tuck(k,src)for k in ('stairs','returnW','returnS','walled','lower')}
 data=[];blocks=[];level=[];mats=[]
 for b in ans:
  items=np.concatenate([b.step,b.landing[None]])
  a=b.a;start=len(blocks)
  for j,r in enumerate(items):
   step=np.linspace(0,1,24)
   grid=r[0,:2]+step[:,None,None]*(r[1,:2]-r[0,:2])
   grid1=r[3,:2]+step[:,None,None]*(r[2,:2]-r[3,:2])
   grid=grid*(1.-step[None,:,None])+grid1*step[None,:,None]
   h=local(src,bed,grid.reshape(-1,2))
   support=min(h.min()-.18,r[:,2].min()-.23)
   blocks.append(r);level.append(support);mats.append(0)
  data.append(dict(group=a.key,index=a.j,osm=a.i,label=a.label,first=start,count=len(items),turn=b.turn,dist_m=b.dist,edge_drop_m=b.drop,lip_m=b.lip.tolist(),cut_d=b.advance,landing=b.landing.tolist()))
 volumes(blocks,level,mats,src/'apron.npz')
 ext=read(src/'extras.json')
 ext['R74 · 门前坡脚 · 横接与正接平台']='apron'
 (src/'extras.json').write_text(json.dumps(ext,ensure_ascii=False,indent=1))
 (src/'接台设计.json').write_text(json.dumps(dict(items=data,cuts=cuts,embedded=revised),ensure_ascii=False,indent=1))
if __name__=='__main__':write(M)

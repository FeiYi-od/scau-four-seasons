# SPDX-License-Identifier: GPL-3.0-only
"""Clearances at existing doorsteps, including return flights.
Split curbs and hillside coping at actual passages. Leave road profiles intact."""
from toes import *
from localpatch import local
from hardtop import Ground
def gateareas(flights,approach=.88,lateral=.036):
 out=[]
 for a in flights:
  d=a.D;t=a.T;ex=a.w*.5+lateral
  p=Polygon([a.tip+s*d+k*t for s,k in [(-a.length,-ex),(-a.length,ex),(approach,ex),(approach,-ex)]])
  out.append(p)
 return np.asarray(out)
def clear(flights,key,src,iswalk=False,areas=None):
 src=Path(src);f=src/(key+'.npz')
 obj=dict(np.load(f));p=obj['p'].astype('d').reshape(-1,8,3);m=obj['m'].reshape(-1,12)
 if areas is None:areas=gateareas(flights,.055 if iswalk else (.78 if key=='kerb' else .95),.062)
 d=sh.STRtree(areas)
 pts=sh.polygons(p[:,:4,:2]);a,b=d.query(pts,predicate='intersects')
 boxes={}
 for j,k in zip(a,b):
  # Stair footprint and walk-out, limited to elements within reach of the surface.
  s=flights[k]
  if p[j,4:,2].max()<s.Z[-1]-.29 or p[j,:4,2].min()>s.H+1.65:continue
  boxes.setdefault(j,[]).append(k)
 add=[];tags=[];cut=0.;touched=np.ones(len(p),bool)
 for j,keys in boxes.items():
  # Preserve the original end heights on each retained part of a sloping beam.
  region=sh.intersection(pts[j],sh.union_all(areas[keys]))
  if region.is_empty:continue
  edge=p[j,1,:2]-p[j,0,:2];size=np.linalg.norm(edge)
  if size<.001:continue
  s=(sh.get_coordinates(region)-p[j,0,:2])@edge/size
  left=max(0.,float(s.min())-.009);right=min(size,float(s.max())+.009)
  touched[j]=False;cut+=right-left
  for lo,hi in [(0.,left),(right,size)]:
   if hi-lo<.046:continue
   ring=p[j].copy()
   for u,v in [(0,1),(3,2),(4,5),(7,6)]:
    ab=ring[[u,v]].copy()
    ring[u]=ab[0]+(ab[1]-ab[0])*(lo/size)
    ring[v]=ab[0]+(ab[1]-ab[0])*(hi/size)
   add.append(ring);tags.append(m[j])
 if boxes:
  base=obj['t'][:12]
  assert np.array_equal(obj['t'],(base[None]+8*np.arange(len(p))[:,None,None]).reshape(-1,3))
  p=np.concatenate([p[touched],np.array(add).reshape(-1,8,3)])
  m=np.concatenate([m[touched],np.array(tags,dtype='i').reshape(-1,12)])
  obj['p']=p.reshape(-1,3).astype('f')
  obj['m']=m.ravel()
  obj['t']=(base[None]+8*np.arange(len(p),dtype='i')[:,None,None]).reshape(-1,3)
  np.savez(f,**obj)
 print('access',key,len(boxes),'segments',len(add),'flights',len({i for ks in boxes.values()for i in ks}))
 return [key,len(boxes),len(add),len({i for ks in boxes.values()for i in ks})]
def bottom(p,bed,src):
 # Long faces may cross convex cuts near the middle of the stringer. Check
 # twenty points including the corners and edges, then extend the solid.
 out=np.full(len(p),1e7)
 for a in [0.,.25,.50,.75,1.]:
  for b in [0.,.33,.66,1.]:
   q=(1-b)*((1-a)*p[:,0,:2]+a*p[:,1,:2])+b*((1-a)*p[:,3,:2]+a*p[:,2,:2])
   out=np.minimum(out,local(src,bed,q))
 return out
def tuck(key,src):
 path=Path(src)/(key+'.npz')
 f=dict(np.load(path));p=f['p'].reshape(-1,8,3)
 ix=np.arange(len(p))
 if key=='returnS':ix=ix[f['m'][::12]==2]
 if key in ('walled','lower'):
  # Work on masonry near the corrected terrain only. Cap the buried lower
  # rim, leaving unmodified the portal lining and watercourse objects.
  k=np.load(src/'relief744.npz')['cells']
  tr=cKDTree(np.c_[(k%(nc-1))*2.-1778,1268.-(k//(nc-1))*2])
  centers=p[:,:4,:2].mean(1)
  ix=np.flatnonzero(tr.query(centers,workers=4)[0]<3.8)
 base=np.load(src/'final.npz')['bed']
 z=bottom(p[ix].astype('d'),base,src)
 h= np.minimum(z-.142,p[ix,:4,2].min(1))
 edit= np.flatnonzero(p[ix,:4,2].max(1)>z-.071)
 changed=ix[edit]
 p[changed,:4,2]=h[edit,None]
 print('embed',key,len(changed),'/',len(ix))
 f['p']=p.reshape(-1,3)
 np.savez(path,**f)
 return len(changed)
def protect_stairs(src):
 src=Path(src)
 q=[]
 for key in ['stairs','returnT','returnS','steps']:
  b=np.load(src/(key+'.npz'));p=b['p'].reshape(-1,8,3)
  q.extend(sh.polygons(p[:,:4,:2]))
 if (src/'apron.npz').is_file():
  p=np.load(src/'apron.npz')['p'].reshape(-1,8,3)
  q.extend(sh.polygons(p[:,4:,:2]))
 return sh.union_all(sh.set_precision(np.asarray(q),.001)).buffer(.065,quad_segs=2)
def finalize(src):
 flights=collect(src)
 rows=[clear(flights,key,src)for key in ('kerb','walled','caps','fence')]
 u={key:tuck(key,src) for key in ['stairs','returnW','returnS','walled','lower']}
 (src/'楼梯开口.json').write_text(json.dumps(dict(openings=rows,plinths=u),ensure_ascii=False,indent=1))
if __name__=='__main__':finalize(M)

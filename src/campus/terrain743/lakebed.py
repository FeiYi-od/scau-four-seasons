# SPDX-License-Identifier: GPL-3.0-only
"""Make a single continuous sediment face within each **saved water ring**.
The 2025 planning appendix states each lake's typical and maximum depth, not
its bed contours. Slopes follow the true outlines, interpolated and editable.
The heights of the free surfaces are unchanged by this stage.
"""
from base74 import *
from mesh74 import make
from scipy.optimize import brentq
from scipy.ndimage import distance_transform_edt
from contacts import grid,heightbed
from collections import defaultdict
import csv
root=ROOT/'model'
raw=ROOT/'baselines'
# Mean and maximum depths (m), horizontal area (m2). Poyang numbering is a
# working identification by relative location, plan sheet 1 and surface size.
# H is model water Z, not the mean depth and not a surveyed datum.
targets=[
 ('洪泽湖','湖上风 · hongze',-3.90,1.,1.50,18500),
 ('宁荫湖','湖上风 · ningyin',2.30,.90,1.30,21800),
 ('鄱阳湖 1','竹园宾馆北侧水面',-2.50,1.6,2.,11700),
 ('鄱阳湖 2','鄱阳湖湿地',-5.70,.52,.8,6900),
 ('鄱阳湖 3','鄱阳湖 · 西',-5.70,1.13,1.5,9600),
 ('西湖','西湖',-.20,1.67,2.,10800),
 ('昭阳湖','昭阳湖',-5.27,1.73,2.1,16500)]
def shape(n):
 edges=np.load(raw/read(raw/'index.json')[n])['edge'].astype('d')
 # High-resolution water generated in different batches can have T junctions
 # with a shared submillimetre tolerance. Re-node the linework, keep islands.
 z=sh.get_parts(sh.polygonize(sh.get_parts(sh.union_all(sh.linestrings(edges),grid_size=.001))))
 g=max(z,key=lambda a:a.area)
 assert g.is_valid and g.area>5200
 return g
def planarea(u,t):
 a=u[t[:,1]]-u[t[:,0]];b=u[t[:,2]]-u[t[:,0]]
 return .5*(a[:,0]*b[:,1]-a[:,1]*b[:,0])
def controls(pg,uv):
 # Blend narrow-bank distance with a broad-scale basin floor determined by
 # the whole shore, to avoid radial craters or identical step profiles.
 b=sh.boundary(pg);dist=sh.distance(sh.points(uv),b)
 x,y=uv.T;xa=np.arange(np.floor(x.min())-30,np.ceil(x.max())+30)
 ya=np.arange(np.floor(y.min())-30,np.ceil(y.max())+30)
 mask=sh.contains_xy(pg,*np.meshgrid(xa,ya));field=distance_transform_edt(mask)
 smooth=gaussian_filter(field,5.3)
 lift=map_coordinates(smooth,[y-ya[0],x-xa[0]],order=1,mode='nearest')
 # A broad medial ridge is blended out near the shore.
 w=np.clip(dist/5.,0.,1.);w=w*w*(3.-2.*w)
 broad=gaussian_filter(field,12.)
 broad=map_coordinates(broad,[y-ya[0],x-xa[0]],order=1,mode='nearest')
 eff=dist*(1.-.78*w)+.78*lift*w
 l=0.89+.11*broad/max(.001,np.max(broad))
 return dist,eff,l
def basin(row,typ):
 label,n,H,mean,deep,stated=row;pg=shape(n)
 # Simplify submillimetre duplicate segments introduced by T junctions.
 uv,t=make(pg.simplify(.006,preserve_topology=True),1.49)
 area=planarea(uv,t)
 assert np.min(area)>0 and abs(area.sum()-pg.area)<pg.area*.00065
 weights=np.bincount(t.ravel(),np.repeat(area/3.,3),minlength=len(uv))/area.sum()
 d,e,l=controls(pg,uv)
 def profile(r):
  # Wall-lined lakes retain a shallow submerged shoulder. Soft banks have
  # more space for plants. Leave the exact shoreline below the water plane.
  a=(1.-np.exp(-e/r))*l
  a=a/np.max(a)
  start=.046 if typ in (0,1,2,4) else .145
  return start+(deep-start)*a
 r=brentq(lambda r:weights@profile(r)-mean,.035,160.,xtol=1.e-10)
 z=profile(r)
 print(label,len(t),round(area.sum(),2),round(r,3),'metres: mean/max',round(weights@z,4),round(z.max(),3),flush=True)
 p=np.c_[uv,H-z]
 return p,t,d,pg
def crossings(p,t):
 # A depth difference on two triangles is affine. Its extrema occur at the
 # vertices of either triangle inside the other and at edge intersections.
 # In terrain grid coordinates the edges are u=k, v=k, and u+v=k.
 uv=(p[:,:2]-[-1779.,1269.])/[2.,-2.]
 e=np.unique(np.sort(t[:,[[0,1],[1,2],[2,0]]].reshape(-1,2),axis=1),axis=0)
 yield p
 for z in (uv[:,0],uv[:,1],uv[:,0]+uv[:,1]):
  a,b=z[e].T;first=np.floor(np.minimum(a,b)+1.0e-10)+1.
  for k in range(int(np.ceil(np.max(abs(a-b))))):
   use=first+k<np.maximum(a,b)-1.0e-10
   if not use.any():break
   i,j=e[use].T
   r=(first[use]+k-a[use])/(b[use]-a[use])
   yield p[i]+(p[j]-p[i])*r[:,None]
 # Original terrain vertices embedded strictly inside a sediment face.
 xy=uv[t];lo=np.ceil(xy.min(1));hi=np.floor(xy.max(1))
 ok=np.all(lo<=hi,axis=1)
 # Max face edge 1.49 m < the 2 m substrate spacing on each axis.
 assert np.all(hi[ok]==lo[ok]);idx=t[ok];q=lo[ok];v=xy[ok]
 def cr(a,b):return a[:,0]*b[:,1]-a[:,1]*b[:,0]
 a=v[:,1]-v[:,0];b=v[:,2]-v[:,0];d=q-v[:,0]
 den=cr(a,b);s=cr(d,b)/den;u=cr(a,d)/den;m=(s>=0)&(u>=0)&(s+u<=1)
 w=np.c_[1-s-u,s,u]
 yield (w[m,:,None]*p[idx[m]]).sum(1)
def clear(pg,bed,p,t):
 # Only lower substrate, and only at vertices carrying weight in the
 # intersection. Do not adjust the bank top, road or the free surface.
 off=np.zeros(bed.size)
 for a in crossings(p,t):
  ix,w=grid(a);d=(bed.ravel()[ix]*w).sum(1)-a[:,2]+.036
  good=d>0.
  if not good.any():continue
  K=ix[good];W=w[good];k=(W>.115)
  q=d[good]/(W*k).sum(1)
  np.maximum.at(off,K[k],np.broadcast_to(q[:,None],k.shape)[k])
 bed-=off.reshape(bed.shape)
def rim(g,bed,oldbed,H,lake):
 # Restore dry ground right up to the new wet boundary as a fitted bank.
 # Outside the inner 5.4 metres, copy the *same triangles* and material
 # boundaries as the original dry surface, down to the outermost cut edge.
 from mesh74 import refine
 from trend import smooth
 g=sh.set_precision(g.simplify(.006),.001)
 w=paint(g.boundary.buffer(5.55),0).astype(bool)
 active=np.flatnonzero(w)
 # An inset ensures that the dry cap is the sole exposed upper face.
 bed.ravel()[active]=np.minimum(bed.ravel()[active],oldbed.ravel()[active]-.235)
 cells=np.unique((active[:,None]+np.array([0,-1,-nc,-nc-1])).ravel())
 tri=np.vstack([cells[:,None]+[0,nc,1],cells[:,None]+[1,nc,nc+1]])
 planar=np.stack((X.ravel()[tri],Y.ravel()[tri]),axis=2)
 pts=sh.polygons(planar)
 cut=sh.difference(pts,g)
 elem=sh.get_parts(cut);elem=elem[sh.area(elem)>1e-7]
 simple=(sh.get_num_coordinates(elem)==4)
 parts=np.r_[elem[simple],sh.get_parts(sh.constrained_delaunay_triangles(elem[~simple]))]
 corners=sh.get_coordinates(sh.orient_polygons(parts)).reshape(-1,4,2)[:,:3,:].astype('f')
 xy,t=np.unique(corners.reshape(-1,2),axis=0,return_inverse=True)
 t=t.reshape(-1,3).astype('i')
 # Drop wholly untouched faces. The outer contour lies on the 2m grid.
 delta=heightbed(oldbed,xy)-heightbed(bed,xy)
 t=t[(planarea(xy,t)>1.e-6)&(delta[t].max(1)>.001)]
 u,t=refine(xy.astype('d'),t,.692)
 u=u.astype('f').astype('d')
 t=t[planarea(u,t)>1.e-7]
 d=sh.distance(sh.points(u),g.boundary)
 h=heightbed(oldbed,u)
 # Ramp out of the water into the retained bank. Do not close the small
 # stream joining the northern and central basins.
 base=.046 if lake in (0,1,2,4) else .145
 # Estimate a bank rise from the first dry terrace, not from the raster
 # cell at the water's edge. The latter can jump 2 m within a triangle.
 # Exclude water and the first 3.2 m of fill from the dry-side convolution.
 from scipy.ndimage import gaussian_filter
 pts=sh.points(u)
 margin=5.41
 s0,s1,s2,s3=g.buffer(21.).bounds
 ix=(xs>=s0)&(xs<=s2);iy=(ys>=s1)&(ys<=s3)
 land=1.-sh.contains_xy(g.buffer(3.21),*np.meshgrid(xs[ix],ys[iy])).astype(float)
 def ga(a):return gaussian_filter(a,1.21)
 temp=np.zeros_like(oldbed)
 temp[np.ix_(iy,ix)]=ga(oldbed[np.ix_(iy,ix)]*land)/np.maximum(ga(land),1.e-6)
 toe=sample(temp,*u.T)
 # When the road is directly beside the water, borrow its gradient and
 # cap the upper bank below the finished wearing surface, never vice versa.
 ff=np.load(root/'final.npz')
 rd=sample(ff['road'],*u.T)
 drd=np.minimum(sample(ff['drive'],*u.T),sample(ff['foot'],*u.T))
 near=1.-smooth((drd-.32)/3.18)
 crest=(1.-near)*toe+near*(rd-.133)
 rises=np.maximum(.12,crest-H)
 start=H-base
 run=3.95-.86*near
 # Continuous profile in the direction perpendicular to the shore.
 # Set a steeper, damp foot and a slower upper transition to road height.
 lean=np.clip((d-.12)/run,0.,1.)
 crown=.19*smooth(d/.63)+.81*(lean*.66+.34*smooth(lean))
 high=H+crown*rises-(1.-smooth(d/.48))*base
 low=start+(.248+base)*smooth(d/.62)+.216*smooth((d-.23)/1.55)
 fac=smooth((rises-.45)/.79)
 bank=(1.-fac)*np.minimum(low,high+.105*smooth(d/.35))+fac*high
 # Suppress deep digitisation steps within 3.5 m of the shore. The outer
 # band reuses exactly the original elevations, including the diagonal.
 w=smooth((d-2.56)/(margin-2.56))
 bank=bank+near*(np.minimum(bank,rd-.176)-bank)*smooth(d/.48)
 z=(1.-w)*bank+w*h
 if lake in (2,3):
  link=next(q for q in read(A/'geo/streams.json')if q['id']==1147537347)
  line=LineString(link['xy'])
  rr=sh.distance(sh.points(u),line)
  chan=1.-smooth((rr-.37*link['width_m'])/(.49*link['width_m']))
  z-=chan*(z-np.minimum(z,H-base-.64*smooth(d/.63)))*(1.-smooth((d-1.)/.85))
 # Any remaining cut is inside the lake's boundary band. Keep the original
 # grid nodes at the outer seam fixed. No hidden second road surface.
 idx,coef=grid(u);under=heightbed(bed,u);dr=under-z+.048
 hit=(dr>0.)&(d<margin)&(under<h-.00002)
 if np.any(hit):
  keep=(coef[hit]>.00001)&(sh.distance(sh.points(X.ravel()[idx[hit]],Y.ravel()[idx[hit]]),g.boundary)<5.54)
  factor=np.sum(coef[hit]*keep,1)
  # Only work on corners in the lowered strip. Keep boundary vertices
  # common with the 2 m surface, whatever the orientation of the shore.
  dr[hit]=np.minimum(dr[hit],factor*4.8)
  factor=np.maximum(factor,.0001)
  loss=np.zeros(bed.size);amt=np.broadcast_to((dr[hit]/factor)[:,None],keep.shape)
  np.maximum.at(loss,idx[hit][keep],amt[keep]);bed-=loss.reshape(bed.shape)
 z=np.maximum(z,heightbed(bed,u)+.022*(1.-w))
 # The waterline is a boundary of the physical bank. Store the original
 # source material for the outer dry triangles, then transition to soil.
 tri_xy=u[t].mean(1);xx=((tri_xy[:,0]+1779.)/2.).astype(int);yy=((1269.-tri_xy[:,1])/2.).astype(int)
 mat_id=yy*(nc-1)+xx
 m=np.load(raw/'paint.npz')['m']
 second=(tri_xy[:,0]-xs[xx]+ys[yy]-tri_xy[:,1])>2.
 mat=m[mat_id if len(m)==(nr-1)*(nc-1)else mat_id+(nr-1)*(nc-1)*second.astype(int)].copy().astype('i')
 md=d[t].mean(1)
 # Where the source grid labelled a shore cell as mud, use the same
 # turf and wetness gradient as the *adjacent* inland bank. The old water
 # shader depended on absolute Z, causing white strips on newly raised slopes.
 mat[(mat==3)&(md<3.40)]=1
 # One continuous moisture field across the mesh and material boundaries.
 freq=.162*np.sin(.84*u[:,0]+.98*u[:,1])+.11*np.sin(.5*u[:,1]-.36*u[:,0])
 mist=(1.-smooth((d-.41-freq)/1.45))*(1.-.34*smooth((z-H-.37)/.74))
 return np.c_[u,z],t,mat,md,mist

def write():
 a=dict(np.load(root/'final.npz'));bed=a.get('prebank',a['bed']).astype('d');a['bed']=bed.astype('f');orig=bed.copy();collect=defaultdict(list);report=[];banks=defaultdict(list)
 for i,row in enumerate(targets):
  title,n,h,m,d,area=row
  p,t,s,pg=basin(row,i);clear(pg,bed,p,t)
  bp,bt,bm,md,mist=rim(pg,bed,orig,h,i)
  soil=(md>1.075) if i in (0,1,2,4) else np.zeros(len(bt),bool)
  for mask,id0,slot in [(soil,'mud','inletMud'),(~soil,(title if i<2 else n)+' · 水岸','inlet%d'%i)]:
   if not np.any(mask):continue
   ix,j=np.unique(bt[mask],return_inverse=True)
   banks[(id0,slot)].append((bp[ix],j.reshape(-1,3),bm[mask],mist[ix]))
  parts=[]
  # Rebuild old, overlapping shelf planes as adjacent bands of one TIN.
  # No double faces or gaps at their common edges. Preserve old mesh objects.
  if i in (0,1):
   parts=[('bed','siltMain','沉积物 · 水底',t)]
  else:
   bands=np.digitize(s[t].mean(1),[3.12,7.56])
   for k,v in enumerate(['1.3','4','7.6']):
    inds=t[bands==k];assert len(inds)
    parts.append((n+' · 浅滩 '+v,'silt%d_%d'%(i,k),'五山 / silt'if k==0 else '五山 / deep',inds))
  for name,key,mat,tri in parts:
   iu,j=np.unique(tri,return_inverse=True)
   collect[(name,key,mat)].append((p[iu],j.reshape(tri.shape)))
  report.append([*row,pg.area])
 lamps={}
 for (name,key,mat),parts in collect.items():
  V=[];F=[];idx=0
  for a0,b0 in parts:V.append(a0);F.append(b0+idx);idx+=len(a0)
  p=np.vstack(V).astype('f');t=np.vstack(F).astype('i')
  np.savez(root/(key+'.npz'),p=p,t=t,mats=np.array([mat]))
  lamps[name]=key
 for (name,key),units in banks.items():
  V=[];F=[];M=[];U=[];idx=0
  for a0,b0,c0,w0 in units:U.append(w0);V.append(a0);F.append(b0+idx);M.append(c0);idx+=len(a0)
  np.savez(root/(key+'.npz'),p=np.vstack(V).astype('f'),t=np.vstack(F).astype('i'),m=np.concatenate(M).astype('i'),moist=np.concatenate(U).astype('f'),mats=np.array(['五山 / outerground','五山 / lawn','五山 / woods','五山 / mud']))
  lamps[name]=key
 a['prebank']=a['bed'];a['bed']=bed.astype('f');np.savez(root/'final.npz',**a)
 (root/'sediment.json').write_text(json.dumps(lamps,ensure_ascii=False,indent=1))
 with open(root/'湖盆控制.csv','w',encoding='utf-8-sig')as f:
  w=csv.writer(f);w.writerow('名称 对象 水面Z 参考平均深m 参考最大深m 参考面积m2 现有轮廓面积m2'.split());w.writerows(report)
if __name__=='__main__':write()

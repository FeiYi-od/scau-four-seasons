# SPDX-License-Identifier: GPL-3.0-only
"""Full footprint of deck pairs, including nearly-parallel approaches. Keep
joining surfaces and separate structures in different result columns."""
from approaches import targets,levels,sh,np,sys,csv,Path
from headroom import deck
from scipy.spatial import cKDTree
def intersections(f,verbose=False):
 d,ids,q,tree=targets(f)
 # Each top triangle has the corresponding slab depth in the same vertical section.
 depth={i:round((p[0].mean(axis=(0,1))-p[1].mean(axis=(0,1)))[2]*-1,3) for i,p in [(int(k.stem.split('_')[1]),deck(k))for k in f.glob('span_*.npz')]}
 cap=sh.area(q)
 rec=[]
 def test(x,y,r,s,xx,yy):
  a=sh.intersection(xx,yy);area=sh.area(a);good=area>1e-7
  if not good.any():return
  a=a[good];area=area[good];x=x[good];y=y[good];r=r[good];s=s[good]
  p,u=sh.get_coordinates(a,return_index=True)
  dz=levels(x[u],p)-levels(y[u],p)
  ma=np.empty(len(area));mi=np.empty(len(area))
  idx=np.r_[0,np.where(np.diff(u)>0)[0]+1];ma=np.maximum.reduceat(dz,idx);mi=np.minimum.reduceat(dz,idx)
  for i,k in set(zip(r,s)):
   sel=(r==i)&(s==k)
   if not sel.any():continue
   dr=depth[i];dt=depth.get(k,0.)
   bad=sel&(((ma>.095)&(mi<4.50+dr))|((mi<-.095)&(ma>-(4.50+dt))))
   sho=sel&((mi>4.50+dr)|(ma<-(4.50+dt)))
   pt=sh.get_coordinates(sh.centroid(a[bad if bad.any()else sel]))
   rec.append([int(i),int(k),float(area[sel].sum()),float(area[bad].sum()),float(area[sho].sum()),float(mi[sel].min()),float(ma[sel].max()),*pt.min(0),*pt.max(0)])
 a,b=tree.query(q)
 sel=ids[a]>ids[b];a,b=a[sel],b[sel]
 test(d[a],d[b],ids[a],ids[b],q[a],q[b])
 r=np.load(f/'drive.npz');t=r['p'][r['t']].astype('d')
 v=t[:,:,:2];p=v.mean(1);keep=cKDTree(d[:,:,:2].mean(1)).query(p,workers=3)[0]<17
 t=t[keep];pp=sh.polygons(t[:,:,:2]);i,j=tree.query(pp)
 test(d[j],t[i],ids[j],np.full(len(i),-9000),q[j],pp[i])
 rec.sort(key=lambda a:-a[3])
 for r in rec:
  if r[3]<.08:continue
  if not verbose and r[3]<1.:continue
  print(*r[:2],*[round(i,2)for i in r[2:]])
 with open(f/'overlap.csv','w',encoding='utf-8-sig')as w:
  wr=csv.writer(w);wr.writerow(['编号A','编号B(-9000为地面车道)','相交面积','需细查面积','分层面积','最小差','最大差','西','南','东','北']);wr.writerows(rec)
 print('ALL',len(rec),'MORE THAN 1 sqm',sum(r[3]>1. for r in rec),'total area test',round(sum(r[3]for r in rec),1))
if __name__=='__main__':intersections(Path(sys.argv[1]))

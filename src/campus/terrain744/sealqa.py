# SPDX-License-Identifier: GPL-3.0-only
"""Triangle-to-tread intersections across the full area, beyond point samples."""
from toes import *
from hardtop import Ground
from localpatch import local
from threshold744 import bottom,gateareas
def natural(src,bed,allpts):
 tree=sh.STRtree(sh.polygons(allpts))
 d=np.load(src/'relief744.npz')
 # Initial terrain triangles near the stairs, excluding the actual holes.
 nx=nc-1;nq=nx*(nr-1)
 point=allpts.reshape(-1,2)
 q=grid(point)[0][:,0]
 centers=((1269-point[:,1])*.5).astype('i')*nx+((point[:,0]+1779)*.5).astype('i')
 near=np.unique(centers[:,None]+np.array([dx+dy*nx for dy in range(-2,3)for dx in range(-2,3)]))
 cells=np.setdiff1d(np.r_[near,near+nq],d['removed'])
 a=cells% nq;x=a+a//nx
 reg=x[:,None]+np.where((cells<nq)[:,None],np.array([0,nc,1]),np.array([1,nc,nc+1]))
 pts=np.stack((X.ravel()[reg],Y.ravel()[reg],bed.ravel()[reg]),-1)
 p=d['p'].astype('d');t=d['t']
 out=np.full(len(allpts),-300.);hits=np.zeros(len(allpts))
 def check(tri):
  lo=tri[:,:,:2].min(1);hi=tri[:,:,:2].max(1)
  # Cull first using just the bounding-box centre and maximum face radius.
  center=(lo+hi)*.5
  ax=sh.box(lo[:,0],lo[:,1],hi[:,0],hi[:,1])
  b,a=tree.query(ax)
  if not len(a):return
  v=tri[b];poly=sh.polygons(v[:,:,:2])
  hit=sh.intersection(tree.geometries[a],poly)
  np.add.at(hits,a,sh.area(hit))
  uv,k=sh.get_coordinates(hit,return_index=True)
  n=np.cross(v[:,1]-v[:,0],v[:,2]-v[:,0]);assert np.min(n[:,2])>0
  z=v[k,0,2]-np.sum((uv-v[k,0,:2])*n[k,:2],1)/n[k,2]
  np.maximum.at(out,a[k],z)
 check(pts)
 for l in range(0,len(t),50000):check(p[t[l:l+50000]])
 diff=abs(hits-sh.area(tree.geometries))
 print('projected missing',round(max(diff),9),'at',diff.argmax(),flush=True)
 assert diff.max()<.000001
 return out,hits
def test(src):
 src=Path(src);flights=collect(src);is_saved=(src/'bed.npy').exists()
 bed=np.load(src/'bed.npy') if is_saved else np.load(src/'final.npz')['bed']
 pts=np.concatenate([a.src[:,:,:2]for a in flights]);Z=np.concatenate([a.Z for a in flights])
 levels,areas=natural(src,bed,pts)
 fixed=Ground(src,np.array([a.tip for a in flights]),True)
 exact=fixed.maximum(pts,0.,True)
 peak=np.maximum(levels,exact.max(0));exposed=Z-peak
 print('coverage',len(Z),'actual area',round(areas.sum(),2),'lowest exposed',np.round([np.min(Z-levels),np.min(Z-exact.max(0)),np.min(exposed)],5),flush=True)
 foot=sh.convex_hull(sh.multipoints(np.array([a.src[:,:,:2].reshape(-1,2)[[0,1,2,3,-4,-3,-2,-1]]for a in flights])))
 a,b=sh.STRtree(foot).query(foot)
 ox=(a<b)&(sh.area(sh.intersection(foot[a],foot[b]))>.0001)
 pairs=[[int(i),int(j)]for i,j in zip(a[ox],b[ox])]
 print('overlapping flights',pairs[:9],flush=True)
 pa=Pavement(src,bed,detailed=True)
 out=[];offset=0;starts=[];pitches=[]
 for a,(z,h,g) in zip(flights,inquiry(pa,lambda s:toe(s,(.02,.15,.30,.6),21),flights)):
  i=slice(offset,offset+a.n);k=int(np.argmin(exposed[i]));m=offset+k
  name='地形'if levels[m]>exact[:,m].max()else str(fixed.names[np.argmax(exact[:,m])])
  d=a.Z[-1]-z
  row=[a.i,a.label,a.key,a.j,a.n,*a.tip,areas[i].sum(),float(exposed[m]),float(np.min(Z[i]-levels[i])),k+1,name,a.pitch,d[0,10],d[0].min(),d[0].max(),d[1,10],d[2,10],d[3,10]]
  out.append(row);starts.append(d[0,10]);pitches.append(a.pitch)
  if exposed[m]<.009:print('check',row[:5],row[8:12],flush=True)
  offset+=a.n
 support={}
 for key in ['stairs','returnW','returnS']:
  f=np.load(src/(key+'.npz'));p=f['p'].reshape(-1,8,3).astype('d')
  if key=='returnS':p=p[f['m'][::12]==2]
  v=bottom(p,bed,src)
  support[key]=float(np.min(v-p[:,:4,2].max(1)))
 print('support',support,flush=True)
 meta=dict(flights=len(flights),treads=len(peak),plan_m2=round(float(areas.sum()),4),min_clearance_m=float(min(exposed)),soil_min_m=float(min(Z-levels)),intersections=int((exposed<0.).sum()),hard_max_by_surface={str(key):round(float(np.max(z-Z)),6)if z.max()>-295 else None for key,z in zip(fixed.names,exact)},increment=[float(min(pitches)),float(max(pitches))],front_m=[float(min(starts)),float(max(starts))],foundation=support,overlap=pairs)
 (src/'坡脚全幅复核.json').write_text(json.dumps(meta,ensure_ascii=False,indent=1))
 with open(src/'坡脚全幅复核.csv','w',encoding='utf-8-sig')as f:
  w=csv.writer(f);w.writerow('编号 对象 组 序号 级数 出口X 出口Y 投影面积m2 下方最小间隔m 最小土面间隔m 最近所在级 最近表面 级高m 末级前2cm中心高差m 末级前2cm最小高差m 末级前2cm最大高差m 末级前15cm中心高差m 末级前30cm中心高差m 末级前60cm中心高差m'.split())
  for r in out:w.writerow([round(float(x),6) if isinstance(x,(float,np.floating))else x for x in r])
 assert min(exposed)>.008 and min(support.values())>.065
if __name__=='__main__':test(sys.argv[1])

# SPDX-License-Identifier: GPL-3.0-only
"""Model watercourses and crossings, with elevations sampled on re-opened meshes."""
from profiles import *
from contacts import heightbed
from roadcheck import height
from headroom import deck
import csv
def run(folder):
 out=Path(folder);bed=np.load(out/'bed.npy')
 m=read(out/'reopen.json')
 rows=[];summary=[];series={}
 for q in read(A/'geo/streams.json'):
  i=q['id']
  p=np.load(out/('river_%d.npz'%i))['p'].astype('d').reshape(-1,12,3)
  c=(p[:,[0,1]]+p[:,[3,2]])*.5
  gap=np.max(np.abs(c[:-1,1]-c[1:,0]))
  path=np.vstack([c[:,0],c[-1,1]])
  attr=np.linalg.norm(np.diff(path[:,:2],axis=0),axis=1)
  d=np.r_[0.,np.cumsum(attr)]
  L=LineString(path[:,:2]);s=np.linspace(0,L.length,math.ceil(L.length/.6)+1)
  xy=sh.get_coordinates(sh.line_interpolate_point(L,s))
  z=np.interp(s,d,path[:,2]);series[i]=path
  fall=np.diff(z);clear=z-heightbed(bed,xy)
  summary.append([i,len(p),d[-1],path[0,2],path[-1,2],gap,np.max(fall),np.min(clear),np.max(clear)])
  streams=[(a['id'],a['name']or '校外车道',l,'flumeSlab') for a,l in surface_lines(include_pass=True)if L.intersects(l)]
  streams+=[(j,'桥面',l,'span_'+str(j))for j,l in ls.items()if L.intersects(l)]
  for j,name,g,k in streams:
   x=sh.get_coordinates(g.intersection(L))
   w=np.interp(sh.line_locate_point(L,sh.points(x)),d,path[:,2])
   if k=='flumeSlab':
    obj=np.load(out/(k+'.npz'))
    v=obj['p'][obj['t']];down=np.cross(v[:,1]-v[:,0],v[:,2]-v[:,0])[:,2]
    t=v[(down<-.0005)&(obj['m']==0)]
   else:t=deck(out/(k+'.npz'))[0]
   a=height(t.reshape(-1,3),np.arange(t.size//3).reshape(-1,3),x,n=96)
   for pt,waterh,baseh in zip(x,w,a):rows.append([i,j,name,*pt,waterh,baseh,baseh-waterh])
 diff=series[303275688][-1]-series[156246725][0]
 print('confluence',diff)
 for name,table,header in [('河段',summary,'河段编号,单元数,长度m,起点水面Z,终点水面Z,最大接缝m,相邻水位差最大值m,中心最小水深估计m,中心最大水深估计m'),('过水位置',rows,'河段编号,道路编号,类型,X,Y,水位Z,底板Z,底板至水面m')]:
  with open(out/(name+'.csv'),'w',encoding='utf-8-sig')as f:
   wr=csv.writer(f);wr.writerow(header.split(','));wr.writerows(table)
 print('runs',np.asarray(summary).round(4))
 print('bridges',len(rows),'lowest',min([r[-1]for r in rows]),'uncovered',[r[:3]for r in rows if not np.isfinite(r[-1]) or r[-1]<=0])
 with open(out/'静水位.csv','w',encoding='utf-8-sig')as f:
  wr=csv.writer(f);wr.writerow(['对象','模型最低Z','模型中位Z','模型最高Z','模型标高估计m'])
  for key,v in m['shore'].items():
   if '水岸' not in key:wr.writerow([key]+[round(x,4)for x in v]+[round(v[1]+30,4)])
if __name__=='__main__':run(sys.argv[1])

# SPDX-License-Identifier: GPL-3.0-only
"""Measure depth from the saved water objects to the new visible sediment,
not the lower, hidden excavation. Compare the bank lip with the edge of each
basin and check the ground cover beneath it on both triangle grids."""
from lakebed import *
def get(folder,key):
 a=np.load(folder/(key+'.npz'))
 return a['p'].astype('d'),a['t']
def group(ps):
 pp=[];tt=[];nf=0
 for p,t in ps:
  pp.append(p);tt.append(t+nf);nf+=len(p)
 return np.vstack(pp),np.vstack(tt)
def shell(xy,t):
 e=np.sort(t[:,[[0,1],[0,2],[1,2]]].reshape(-1,2),axis=1)
 g,n=np.unique(e,axis=0,return_counts=True)
 assert np.max(n)==2
 return xy[g[n==1]]
def geom(data):
 p,t=data
 # Band meeting edges are coincident, not separate outside boundaries.
 q,m=np.unique(p,axis=0,return_inverse=True)
 return q,m[t]
def qa(folder):
 rep=read(folder/'reopen.json') if (folder/'reopen.json').exists() else None
 bed=np.load(folder/'bed.npy') if rep else np.load(folder/'final.npz')['bed']
 bank=geom(group([get(folder,k) for k in sorted(read(root/'sediment.json').values()) if k.startswith('inlet')]))
 u,bt=bank;sub=u[:,2]-heightbed(bed,u)
 print('bank vertex below grade',sum(sub<-.001),'min',round(sub.min(),5))
 # Encoded mesh coordinates are float32. Adjacent faces on a shared edge
 # are expected to touch within submillimetre quantisation tolerance.
 shore=shell(u,bt);shore=shore[(np.max(shore[:,:,2]-heightbed(bed,shore.reshape(-1,3)).reshape(-1,2),1)>.004)]
 rows=[]
 for i,(name,key,estimate,avg,deep,stated) in enumerate(targets):
  actual=rep['shore'][key][1] if rep else estimate
  if i<2:
   p,t=get(folder,'siltMain');t=t[((p[t[:,0],1]<0) if i==0 else (p[t[:,0],1]>0))]
   keep,ids=np.unique(t,return_inverse=True);p=p[keep];t=ids.reshape(-1,3)
  else:p,t=geom(group([get(folder,'silt%d_%d'%(i,k)) for k in range(3)]))
  area=planarea(p[:,:2],t);assert np.all(area>0.)
  z=actual-p[:,2];mean=(area*z[t].mean(1)).sum()/area.sum()
  gap=np.inf;hits=0
  for a in crossings(p,t):
   if not len(a):continue
   value=a[:,2]-heightbed(bed,a)
   gap=min(gap,value.min());hits+=np.sum(value<0)
  edge=shell(p,t)
  dv=sh.distance(sh.points(edge[:,:,0].ravel(),edge[:,:,1].ravel()),shape(key).boundary)
  inside=shore.mean(1);outside=shape(key).bounds;x0,y0,x1,y1=outside
  lock=shore[(inside[:,0]>x0-2)&(inside[:,0]<x1+2)&(inside[:,1]>y0-2)&(inside[:,1]<y1+2)]
  a=sh.union_all(sh.linestrings(edge[:,:,:2]));b=sh.union_all(sh.linestrings(lock[:,:,:2]))
  # Stray clipped outer edges along dry land are excluded from the wet seam.
  seam=sh.distance(sh.points(edge.reshape(-1,3)[:,:2]),b)
  lip=lock.reshape(-1,3);lip=lip[sh.distance(sh.points(lip[:,:2]),a)<.004]
  dz=np.max(abs(lip[:,2]-edge[:,:,2].mean()))
  rows.append([name,key,round(actual+30,3),avg,round(mean,5),deep,round(z.max(),5),round(z.min(),5),stated,round(area.sum(),2),round(shape(key).area,2),round(dv.max(),6),round(seam.max(),6),round(dz,6),round(gap,5),hits])
  print(name,'mean max min',np.round([mean,z.max(),z.min()],3),'shape seam lipez',np.round([dv.max(),seam.max(),dz],5),'clearance',np.round(gap,4),'hits',hits,flush=True)
 with (folder/'湖床与岸线.csv').open('w',encoding='utf-8-sig')as fp:
  wr=csv.writer(fp);wr.writerow('名称 对应对象 水面估计标高m 参考平均深m 模型平均深m 参考最大深m 模型最大深m 模型最小深m 参考面积m² 湖床面积m² 水面外轮廓扣岛m² 湖床边缘到原水面边界最大偏离m 床岸沿边最大平面错位m 接岸边缘Z偏离m 下层基底间距最小值m 穿插点数'.split());wr.writerows(rows)
if __name__=='__main__':qa(Path(sys.argv[1]))

# SPDX-License-Identifier: GPL-3.0-only
"""Intersection of horizontal footprints of the dry bank triangulation
with actual road triangles and the 2m grade-adjusted terrain substrate."""
from lakeqa import *
from headroom import levels,deck
def measure(f):
 bank=group([get(f,k) for k in sorted(read(root/'sediment.json').values()) if k.startswith('inlet')])
 bp,bt=bank;v=bp[bt];q=sh.polygons(v[:,:,:2]);tree=sh.STRtree(q)
 terrain=np.load(f/'bed.npy');prior=np.load('model/final.npz')['prebank']
 print('positive changes in substrate',np.max(terrain-prior))
 # Paving comparisons are exact on every nondegenerate top triangle.
 r=[]
 for key in ['drive','verge','foot','paving','deck']:
  if key=='deck':
   x=np.concatenate([deck(a)[1]for a in sorted(f.glob('span_*.npz'))])
   p=x.reshape(-1,3);t=np.arange(len(p)).reshape(-1,3)
  else:p,t=get(f,key)
  minGap=np.inf;worst=[None,None];hits=0;area=0.;n=0
  for j in range(0,len(t),90000):
   top=p[t[j:j+90000]];i,k=tree.query(sh.box(*top[:,:,:2].min(1).T,*top[:,:,:2].max(1).T))
   if not len(i):continue
   q0=sh.polygons(top[i,:,:2]);ok=sh.area(q0)>1.e-8
   cut=sh.intersection(q0[ok],q[k[ok]])
   a=sh.area(cut);pos=a>2.e-9
   if not np.any(pos):continue
   xy,b=sh.get_coordinates(cut[pos],return_index=True);i=i[ok][pos][b];k=k[ok][pos][b]
   gap=levels(top[i],xy)-levels(v[k],xy);m=gap.argmin();area+=a[pos].sum();n+=len(b)
   hits+=int(np.sum(gap<-.002))
   if gap[m]<minGap:minGap=gap[m];worst=list(xy[m])
  r.append([key,n,round(area,3),None if minGap==np.inf else round(float(minGap),6),*worst,hits])
  print(key,n,round(area,2),round(minGap,4),worst,hits,flush=True)
 with (f/'岸线与路面交叠.csv').open('w',encoding='utf-8-sig')as fp:
  wr=csv.writer(fp);wr.writerow('上层 检测点数 投影重叠面积m2 最小间距m X Y 岸坡高出路面超过2mm的交点数'.split());wr.writerows(r)
if __name__=='__main__':measure(Path(sys.argv[1]))

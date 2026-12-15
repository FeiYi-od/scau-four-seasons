# SPDX-License-Identifier: GPL-3.0-only
"""Extra validation of the 385 modelled entrance extensions, from the saved blocks."""
from doorlines import *
from groundface import Pavement
import csv
def top(path,key):
 b=np.load(path/(key+'.npz'));verts=b['p'].reshape(-1,8,3).astype('d');m=b['m'].reshape(-1,12)
 assert (m==m[:,:1]).all()
 return verts[m[:,0]==0,4:]
def test(src):
 d=Path(src)
 lut={(i,round(float(x[0]),2),round(float(x[1]),2)):(x,n,t,w) for i,label,x,n,t,w in thresholds()}
 P=Pavement(d,np.load(d/'bed.npy') if (d/'bed.npy').exists() else np.load(d/'final.npz')['bed'],detailed=True)
 rows=list(csv.reader(open('model/doorfinal.csv',encoding='utf-8-sig')))[1:]
 results=[]
 for key,category in [('stairs','顺坡接台阶'),('returnT','沿墙转向')]:
  Q=top(d,key);stairs=[r for r in rows if r[-1]==category]
  c=Q.mean(1);W=Q[:,1]-Q[:,0];F=Q[:,3]-Q[:,0]
  assert np.ptp(Q[:,:,2],axis=1).max()<1e-4
  # 13 points across clear width at front, centre and back of each tread.
  f=np.stack(np.meshgrid(np.linspace(-.477,.477,13),np.linspace(-.445,.445,3)),-1)
  pts=c[:,None,None,:]+W[:,None,None,:]*f[None,:,:,:1]+F[:,None,None,:]*f[None,:,:,1:]
  z,road,g=P(pts[:,:,:,:2].reshape(-1,2),True)
  delta=c[:,None,None,2]-z.reshape(pts.shape[:-1]);road=road.reshape(delta.shape)
  q=0
  for r in stairs:
   k=int(r[5]);part=delta[q:q+k];sel=road[q:q+k];b=part.argmin()
   u,w,t=np.unravel_index(b,part.shape)
   p=pts[q+u,w,t]
   results.append([r[0],r[1],r[2],r[3],category,k,round(part.min(),5),round(part[:,:,5:8].min(),5),round(part[-1,1,6],5),round(part[-1,1].max(),5),int((part<-.002).sum()),int((part[:,:,:]<-.002).any((1,2)).sum()),int(sel[u,w,t]),u+1,*np.round(p,5)])
   q+=k
  assert q==len(c)
  print(key,len(stairs),q,'min',np.min(delta),'worst central',np.min(delta[:,:,5:8]),'points below',np.sum(delta<-.002),'steps',np.sum((delta<-.002).any((1,2))))
 with (d/'新增踏步横向复核.csv').open('w',encoding='utf-8-sig')as f:
  w=csv.writer(f);w.writerow('编号 对象 门前X 门前Y 类型 新增级数 最小余量m 中部最小余量m 末级中心余量m 末级侧高差最大值m 穿插超2mm点数 涉及踏步数 最高基底是铺装 最小间隔所在级 X Y Z'.split());w.writerows(results)
 print('worst',len(results),sum(r[10]>0 for r in results))
 for k in sorted(results,key=lambda r:r[6])[:16]:print(k[0],k[4],*k[5:14],*k[-3:-1])
if __name__=='__main__':test(sys.argv[1])

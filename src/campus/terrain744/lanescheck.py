# SPDX-License-Identifier: GPL-3.0-only
from sealqa import *
def audit(src):
 d=Path(src);bed=np.load(d/'bed.npy') if (d/'bed.npy').is_file()else np.load(d/'final.npz')['bed']
 p=np.load(d/'steps.npz')['p'].reshape(-1,8,3)[:,4:,:].astype('d')
 v=p[:,:,:2];A=v.mean(1);z=p[:,0,2]
 x=np.c_[np.arange(len(p))];areas=read('model/steps.json')
 ids=np.repeat([i[0]for i in areas],[i[2]for i in areas]);assert len(ids)==len(p)
 fixed=Ground(d,A,True,rad=3)
 Z=fixed.maximum(v,0.,True)
 soil,area=natural(d,bed,v)
 hard=np.maximum.reduce([row for name,row in zip(fixed.names,Z)if name not in ('steps',)])
 print('total ways',len(areas),'treads',len(z),'min exposed',round(min(z-hard),3),'soil',round(min(z-soil),3))
 for nm,row in zip(fixed.names,Z):
  if nm=='steps':continue
  err=row-z;print(nm,np.count_nonzero(err>-.002),round(max(err),3),np.unique(ids[err>-.002])[:14])
 diff=z-np.maximum(hard,soil)
 for j in np.argsort(diff)[:8]:print(j,ids[j],A[j].round(3),round(diff[j],4),fixed.names[Z[:-1,j].argmax()])
 report=dict(routes=len(areas),treads=len(p),min_clearance_m=float(min(diff)),soil_min_m=float(min(z-soil)),intersections=int(np.count_nonzero(diff<0.)),plan_m2=float(np.sum(area)))
 (d/'步道复核.json').write_text(json.dumps(report,indent=1))
 with open(d/'步道复核.csv','w',encoding='utf-8-sig')as fp:
  w=csv.writer(fp);w.writerow('编号 踏面X 踏面Y 高度Z 投影面积m2 与土面最小净距m 与全部被测表面最小净距m'.split());w.writerows([[k,*b,c,t,r,s]for k,b,c,t,r,s in zip(ids,A,z,area,z-soil,diff)])
 assert min(diff)>.01 and len(p)==334
if __name__=='__main__':audit(sys.argv[1])

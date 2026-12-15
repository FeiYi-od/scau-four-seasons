# SPDX-License-Identifier: GPL-3.0-only
"""Check complete width of each original lowest tread, separately from added flights."""
from doorlines import *
from groundface import Pavement
import csv
def scan(src):
 f=Path(src);pads=read('model/pad.json')
 bed=np.load(f/'bed.npy') if (f/'bed.npy').exists() else np.load(f/'final.npz')['bed']
 obj=Pavement(f,bed,detailed=True)
 tables=list(csv.reader(open('model/doorfinal.csv',encoding='utf-8-sig')))
 bykey={(r[0],round(float(r[2]),2),round(float(r[3]),2)):r for r in tables[1:]}
 tab=[];locations=[];new={}
 for i,n,c,N,T,w in thresholds():
  row=bykey.get((i,round(c[0],2),round(c[1],2)))
  if not row or '相邻楼体' in row[-1]:continue
  H=pads[i][4]-.0705
  p=(c+.16*N)[None,:]+np.linspace(-.49,.49,13)[:,None]*w*T[None,:]
  locations.extend(p);tab.append([i,n,*c,H,row[-1],int(row[5])])
 a=np.array(locations);z,hit,low=obj(a,True)
 h=z.reshape(-1,13)
 r=np.array([q[4] for q in tab])[:,None]-h
 worst=np.min(r,1);mid=np.mean(r,1)
 for j,row in enumerate(tab):
  flag=hit[j*13:j*13+13];dk=r[j]
  road=dk[flag].min() if flag.any() else 99
  if (dk<.018).any():
   print(row[0],row[1][:6],int(flag.sum()),np.round([dk.min(),dk.mean(),dk.max(),road],3))
  if road<.034:
   dz=round(.066-road,3)
   new[row[0]]=max(dz,new.get(row[0],0.))
  row.extend([round(float(x),5)for x in [dk.min(),dk.mean(),dk.max(),flag.sum(),*dk]])
 print('total',len(h),'min/mean/centre < 0',int((worst<0).sum()),int((mid<0).sum()),int((r[:,6]<0).sum()),'min',round(worst.min(),4))
 with open(f/'入口横向复核.csv','w',encoding='utf-8-sig')as f0:
  w=csv.writer(f0);w.writerow(['编号','对象','X','Y','踏步Z','类型','新增级数','露高最小值m','露高均值m','露高最大值m','路面命中数']+['横向样点%d'%i for i in range(1,14)]);w.writerows(tab)
 if '--controls'in sys.argv:Path('raised.json').write_text(json.dumps(new,ensure_ascii=False,indent=1))
if __name__=='__main__':scan(sys.argv[1])

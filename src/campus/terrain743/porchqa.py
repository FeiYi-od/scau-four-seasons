# SPDX-License-Identifier: GPL-3.0-only
"""Read the asphalt strips, road edge and entrance landing from a saved project.
The two strips retain the designed forecourt's plan and are always measured
outside the main-street sample, which does not include private building ramps.
"""
from porcharc import *
import csv
def check(folder):
 f=np.load(folder/'reclipCourt0.npz');p=f['p'];t=f['t'];m=f['m']
 a=np.load(md/'porchrefs.npz')
 bay=np.array(read(folder/'reopen.json')['portico'])
 assert len(bay)>20
 dt=cKDTree(p);log=[]
 table=[];joints=[]
 for key,sign in [('west',-1),('east',1)]:
  r=a[key]
  d,ind=dt.query(r);assert np.max(d)<.0003,d.max()
  v=p[ind].astype('d')
  run=np.r_[0,np.cumsum(np.linalg.norm(np.diff(v[:,7,:2],axis=0),axis=1))]
  centre=v[:,7,2]
  gap=np.abs(v[:,0,2]-v[:,-1,2])
  across=np.linalg.norm(v[:,0,:2]-v[:,-1,:2],axis=1)
  g=100.*np.diff(centre)/np.diff(run)
  width=np.linalg.norm(np.diff(v[:,:,:2],axis=1),axis=2)
  cross=100.*np.diff(v[:,:,2],axis=1)/width
  road=edge(sign,folder)
  apron=bay[(np.abs(bay[:,0]-v[-1,7,0])<.3)&(np.abs(bay[:,2]-7.)<.4)]
  diff=np.abs(centre[-1]-apron[:,2])
  lower=np.abs(np.interp(v[0,:,0],road[:,0],road[:,2])-v[0,:,2])
  print(key,round(float(run[-1]),2),'centre max',round(float(np.max(abs(g))),3),'edge fall',round(float(np.max(gap/across)*100),3),'cross any',round(float(abs(cross).max()),3),'foot',round(float(np.max(lower)),4),'rise',round(float(np.ptp(centre)),3),'top',round(float(np.max(diff)),4))
  for j in range(len(run)):
   table.append([key,j,run[j],*v[j,7,:2],v[j,7,2]+30.,abs(gap[j]/across[j])*100,gap[j]*100,abs(cross[j]).max(),g[j]if j<len(g)else ''])
  joints.append([key,len(run),run[-1],np.ptp(centre),max(abs(g)),max(gap),max(gap/across)*100,max(lower),max(diff),len(apron)])
  assert max(lower)<.009 and max(diff)<.009 and max(abs(g))<11.0 and max(gap/across)<.023 and abs(cross).max()<2.3
 for name,c,data in [('门廊弧坡采样.csv','位置 截面编号 沿程m X Y 中央估算标高m 左右横坡% 两缘高差cm 局部最大横坡% 至下一截面纵坡%',table),('门廊弧坡接缝.csv','位置 截面数 距离m 总高差m 中线最大纵坡% 最大横向高差m 最大横坡% 底端与校道边最大差m 顶端与廊下最大差m 门廊承接样本数',joints)]:
  with (folder/name).open('w',encoding='utf-8-sig')as fp:
   w=csv.writer(fp);w.writerow(c.split());w.writerows(data)
if __name__=='__main__':check(Path(sys.argv[1]))

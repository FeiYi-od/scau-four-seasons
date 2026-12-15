# SPDX-License-Identifier: GPL-3.0-only
"""Re-opened geometry inspection of both authored stair flights, their
landings, outer soil contact, and the Taishan Road crossings."""
from base74 import *
from terrace743 import TOP,LOW,S,N
from contacts import heightbed
from roadcheck import height
import csv
class Level:
 def __init__(self,raw):
  nr=np.cross(raw[:,1]-raw[:,0],raw[:,2]-raw[:,0])
  self.v=raw[(abs(nr[:,2])>.86*np.linalg.norm(nr,axis=1))&(np.abs(nr[:,2])>1.e-9)].astype('d')
  self.tree=sh.STRtree(sh.polygons(self.v[:,:,:2]))
 def __call__(self,points):
  p=points.reshape(-1,2);z=np.full(len(p),-1.e6)
  j,i=self.tree.query(sh.points(p))
  o=self.v[i,0];u=self.v[i,1]-o;v=self.v[i,2]-o;w=p[j]-o[:,:2]
  def c(a,b):return a[:,0]*b[:,1]-a[:,1]*b[:,0]
  det=c(u,v);a=c(w,v)/det;b=c(u,w)/det
  ok=(a>=-1.e-6)&(b>=-1.e-6)&(a+b<1.000001)
  np.maximum.at(z,j[ok],(o[:,2]+u[:,2]*a+v[:,2]*b)[ok]);z[z<-1.e5]=np.nan
  return z.reshape(points.shape[:-1])
def inspect(path):
 buf=np.load(path/'stairfaces743.npz');full=Level(np.concatenate([buf[k] for k in buf.files]))
 earth=np.load(path/'bed.npy')
 upper=[];report={}
 def readmesh(key,xy):
  file=np.load(path/(key+'.npz'));return height(file['p'],file['t'],xy.reshape(-1,2),48).reshape(xy.shape[:-1])
 grade=[];allpts=[]
 # Two ten-riser flights on each side. Test twelve different cross
 # positions, the full rest landing, and the exit to the lower square.
 for k,ymin,ymax in [('东实',-572.28,N),('南翼',S,-603.88)]:
  yy=np.linspace(ymin+.78,ymax-.78,12)
  xx=np.r_[797.915,798.06+.38*np.arange(9)+.166,802.19,803.16+.38*np.arange(9)+.166,806.83]
  u=np.stack(np.meshgrid(xx,yy),axis=2);z=full(u)
  print(k,'rise',np.round(np.nanmedian(z,axis=0),3).tolist(),flush=True)
  # Tread dry joints are intentional. Retest each station on a narrow
  # 24 mm strip to find the top face, rather than the grout bed.
  q=np.stack([full(u+[dx,dy])for dx,dy in [(0.,0.),(0.,.011),(.011,.006),(-.012,-.012)]])
  z=np.max(np.where(np.isfinite(q),q,-1.e4),axis=0)
  terr=heightbed(earth,u.reshape(-1,2)).reshape(z.shape)
  floor=np.fmax(terr,readmesh('foot',u));target=TOP-.143*np.arange(21)
  for i,t in enumerate(xx):
   grade.append([k,i,round(float(t),4),round(float(target[i]),4),*np.round([z[:,i].min(),np.median(z[:,i]),z[:,i].max(),(z[:,i]-floor[:,i]).min()],5)])
  desc=np.abs(z-target)
  report[k]=dict(sections=int(z.size),max_level_error_m=round(float(np.max(desc)),6),min_base_clearance_m=round(float(np.min(z-floor)),6),rise_m=round(float(np.median(z[:,0]-z[:,-1])),6),minimum_riser_m=round(float(np.min(-np.diff(z,axis=1))),6))
  allpts.append(u)
 g=np.stack(np.meshgrid(np.arange(806.8,822.96,.155),np.arange(S+.043,N,.155)),axis=2)
 u=g.reshape(-1,2);soil=heightbed(earth,u);d=readmesh('drive',u)
 levels={'地形':soil,'路面':d,'慢行带':readmesh('verge',u),'底层步道':readmesh('foot',u)}
 for cat,z0 in levels.items():
  mask=np.isfinite(z0)
  report['低坪'+cat]=dict(samples=int(mask.sum()),highest=round(float(np.max(z0[mask])),6),intersection=int(np.count_nonzero(z0[mask]>LOW-.002)))
 for label,y in [('北侧',N),('南侧',S)]:
  cx=818.25-(y+569.4)*.0089
  p=np.array([[x,y]for x in np.linspace(cx-2.27,cx+2.27,27)])
  d=readmesh('drive',p)
  report['路口'+label]=dict(samples=len(p),lane_to_tile_mm=np.round((LOW-d[[0,13,26]])*1000,2).tolist(),max_mm=round(float(np.abs(LOW-d).max()*1000),2))
 with (path/'教四双梯.csv').open('w',encoding='utf-8-sig') as f:
  w=csv.writer(f);w.writerow('位置 累计下降级数 X 名义Z 最低Z 中位Z 最高Z 铺装高出地形及旧通道最小值m'.split());w.writerows(grade)
 print(report);(path/'教四接坡.json').write_text(json.dumps(report,ensure_ascii=False,indent=1))
 for k in ['东实','南翼']:
  assert report[k]['max_level_error_m']<.006 and report[k]['min_base_clearance_m']>0.
 for k in levels:assert report['低坪'+k]['intersection']==0
 for k in ['北侧','南侧']:assert report['路口'+k]['max_mm']<34
if __name__=='__main__':inspect(Path(sys.argv[1]))

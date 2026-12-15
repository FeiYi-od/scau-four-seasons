# SPDX-License-Identifier: GPL-3.0-only
"""Fit each chassis to the four tyre positions on its OWN direction of travel.
No projection onto an unrelated overpass at crossings. Meshes stay editable."""
from base74 import *
from headroom import deck
import csv
car={'轿车':(1.364,1.82,.32),'两厢':(1.28,1.81,.329),'越野':(1.423,1.91,.365),'小客':(1.63,1.93,.361),'厢货':(2.17,2.32,.418)}
def surface(folder,kind):
 keys=[-101] if kind=='环城高速东行' else [-102] if kind=='环城高速西行' else list(range(-17,0))
 pts=np.vstack([deck(folder/('span_'+str(i)+'.npz'))[1] for i in keys])
 q=sh.polygons(pts[:,:,:2]);tr=sh.STRtree(q)
 def sample(p):
  a=p.reshape(-1,2)
  ix=sh.points(a);i,j=tr.query(ix,predicate='intersects')
  g=pts[j];r=a[i]-g[:,0,:2]
  N=np.cross(g[:,1]-g[:,0],g[:,2]-g[:,0])
  z=np.full(len(a),-np.inf)
  np.maximum.at(z,i,g[:,0,2]-(N[:,:2]*r).sum(1)/N[:,2])
  return z.reshape(p.shape[:-1])
 return sample
def tyres(xy,yaw,roll,pitch,ax,seat,radius):
 # (sx,sy) = rear-right, rear-left, front-right, front-left
 a=ax*np.array([-1.,-1.,1.,1.]);b=seat*np.array([-1.,1.,-1.,1.]);r=radius
 roll,pitch,yaw=[u[...,None]for u in (roll,pitch,yaw)]
 # The bottom of the round wheel is aligned vertically, to first order.
 X=a*np.cos(pitch)+b*np.sin(roll)*np.sin(pitch)+r*np.cos(roll)*np.sin(pitch)
 Y=b*np.cos(roll)-r*np.sin(roll)
 Z=-a*np.sin(pitch)+(b*np.sin(roll)+r*np.cos(roll))*np.cos(pitch)-r
 U=xy[...,None,:]+np.stack((X*np.cos(yaw)-Y*np.sin(yaw),X*np.sin(yaw)+Y*np.cos(yaw)),axis=-1)
 return U,Z
def clearNA(z):
 for row in z:
  for w in row.T:
   m=np.isfinite(w)
   if not m.all():
    assert m.any()
    w[~m]=np.interp(np.where(~m)[0],np.where(m)[0],w[m])
def roads(src,fit):
 folder=ROOT/src
 original=read('actionloc.json')
 inventory=read('model/moves.json')
 if fit:tracks=read('model/tracks.json')
 else:
  q=np.load(folder/'carMotion.npz')
  state={str(n):v for n,v in zip(q['names'],q['poses'])}
 rotation={};stat=[];bad=[];counts={}
 for kind in ['华南快速北行','华南快速南行','环城高速东行','环城高速西行']:
  sampler=surface(folder,kind)
  group=sorted(n for n in original if n.startswith(kind+' · ')and inventory[n][2]=='高速行车')
  a=np.array([car[n.split(' · ')[-1]]for n in group])
  ax,W,r=[q[:,None,None] for q in a.T];b=W*.5-.10
  if fit:
   s=np.array([np.array([t for j,t in sorted(original[n][1])]).transpose(1,0,2)for n in group])
   ts=s[:,:,0,0];xyz=s[:,:,:,1];xy=xyz[:,:,:2]
   dd=np.gradient(xy,axis=1)
   yaw=np.arctan2(dd[:,:,1],dd[:,:,0]);roll=pitch=np.zeros_like(yaw)
   for it in range(3):
    U,_=tyres(xy,yaw,roll,pitch,ax,b,r)
    q=sampler(U);missing=~np.isfinite(q)
    clearNA(q)
    pitch=-np.arctan2(q[:,:,2:].mean(2)-q[:,:,:2].mean(2),2*ax[:,:,0])
    roll=np.arctan2(q[:,:,[1,3]].mean(2)-q[:,:,[0,2]].mean(2),2*b[:,:,0])
   U,Z=tyres(xy,yaw,roll,pitch,ax,b,r)
   z=(q-Z).mean(2)
   for j,n in enumerate(group):
    tracks[n]=[ts[j].tolist(),(z[j]-xyz[j,:,2]).tolist()]
    rotation[n]=[ts[j].tolist(),roll[j].tolist(),pitch[j].tolist()]
  else:
   v=np.stack([state[n]for n in group]);xy=v[:,:,:2];z=v[:,:,2]
   roll,pitch,yaw=v[:,:,3:].transpose(2,0,1)
   U,Z=tyres(xy,yaw,roll,pitch,ax,b,r)
  terrain=sampler(U)
  delta=Z+z[:,:,None]-terrain
  ok=np.isfinite(terrain)
  for j,t,c in np.argwhere((~ok)|(abs(delta)>.045))[:20]:
   bad.append([group[j],int(t),int(c),*np.round(U[j,t,c],3),round(float(delta[j,t,c]),4)])
  quants=np.round(np.percentile(abs(delta[ok]),[50,95,99,100])*1000,2).tolist()
  print(kind,len(group),int(ok.sum()),'off',int((~ok).sum()),'mm',quants,'>45 mm',int((abs(delta)>.045).sum()),flush=True)
  stat.append([kind,len(group),int(ok.sum()),int((~ok).sum()),*quants,int((abs(delta)>.045).sum())])
 if fit:
  (folder/'tracks.json').write_text(json.dumps(tracks,ensure_ascii=False))
  (folder/'carOrientation.json').write_text(json.dumps(rotation,ensure_ascii=False))
 with open(folder/'tirecheck.csv','w',encoding='utf-8-sig')as fp:
  w=csv.writer(fp);w.writerow(['方向','车辆','有效轮位','未命中轮位','偏差中位数mm','P95mm','P99mm','最大偏差mm','超过45mm']);w.writerows(stat)
 with open(folder/'tireoutliers.csv','w',encoding='utf-8-sig')as fp:csv.writer(fp).writerows(bad)
if __name__=='__main__':roads(sys.argv[1] if len(sys.argv)>1 else 'model',len(sys.argv)==1)

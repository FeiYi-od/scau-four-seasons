# SPDX-License-Identifier: GPL-3.0-only
"""Taxodium branch-level and secondary-axis shaping after forest.branch_correction.
Operates only on the three existing nursery meshes for each organ. Units in metres.
No new trees or duplicate leaves. Shape keys receive exactly the same base displacement.
"""
import numpy as np
from studio import D,foliage
def read(m):
 a=np.empty((len(m.vertices),3),'f')
 m.vertices.foreach_get('co',a.ravel())
 return a

def order(i,b):
 # Ring counts match taxodium.cypress(12+i). A dormant primary lacks all secondary twigs.
 # Cache invariants are asserted before modifying any object.
 cursor=25*144+17*45
 tr=np.zeros((72,3),'f');end=tr.copy()
 shoots=[];spray=[];skel=[];plumes=[];tip_groups=[];faces=[];main=[]
 for j in range(72):
  sides=8 if j<18 else 5
  r=b[cursor:cursor+10*sides].reshape(10,sides,3)
  tr[j]=r[0].mean(0);end[j]=r[-1].mean(0)
  skel.extend([j]*(10*sides));cursor+=10*sides
  if j in ((1,),(0,1),(0,))[i]:continue
  for k in range(15 if j<51 else 12):
   st=b[cursor+20:cursor+176].reshape(13,4,3,3)
   tip_groups.append(cursor+20+np.arange(156))
   cursor+=176
   shoots.append(st.mean(2));spray.extend([j]*13);skel.extend([j]*176)
   for h in range(13):
    n=3 if (h+k)%3==0 else 4
    unit=27 if j<11 else 9
    plumes.append(n*unit);faces.extend([unit]*n);main.extend([len(plumes)-1]*n)
 assert len(b)==cursor and np.ptp(tr[:,:2],axis=0).max()<1.7
 return tr,end,np.array(skel),np.array(spray),np.vstack(shoots),np.hstack(tip_groups),np.array(faces),np.array(main)

def put(m,xyz,before):
 if m.shape_keys:
  buf=np.empty_like(before)
  for key in m.shape_keys.key_blocks:
   if key==m.shape_keys.reference_key:continue
   key.data.foreach_get('co',buf.ravel())
   buf-=before;buf+=xyz
   key.data.foreach_set('co',buf.ravel())
  m.shape_keys.reference_key.data.foreach_set('co',xyz.ravel())
 m.vertices.foreach_set('co',xyz.ravel())
 m['杉林12']=True;m.update()

def revise(i):
 trunk,leaves,winter=[D.meshes['cedar.'+k+str(i)] for k in 'blw']
 if trunk.get('杉林12'):return
 b=read(trunk);old=read(leaves);fall=read(winter)
 tr,end,skel,spray,twig,woodsections,faces,main=order(i,b)
 rng=np.random.default_rng(8347+37*i)
 first=np.r_[0,faces.cumsum()[:-1]]*4
 assert faces.sum()*4==len(old)
 # Find every retained winter plume by its summer attachment, with original order.
 idx={key.tobytes():n for n,key in enumerate(old[first])}
 fallstart=[];pos=0
 while pos<len(fall):
  j=idx[fall[pos].tobytes()]
  fallstart.append(j);pos+=faces[j]*4
 assert pos==len(fall)
 fallstart=np.array(fallstart)
 assert (np.diff(fallstart)>0).all()
 # Individual primary limbs are reduced by shade, reaching into lateral openings.
 # A few heavy shelves droop. The upper third opens irregularly around a dominant leader.
 hd=end-tr
 span=np.linalg.norm(hd[:,:2],axis=1)
 angle=np.arctan2(hd[:,1],hd[:,0])
 t=tr[:,2]/tr[-1,2]
 phase=i*1.731
 sun=np.cos(angle+phase)
 competition=np.sin(3*angle+phase+5*t)
 width=(.905+(.206,.195,.251)[i]*np.exp(-((t-.64)/.25)**2)
        +.096*sun+.061*competition+.041*np.sin(18*t+phase))
 width*=rng.uniform(.9,1.086,72)
 width[np.abs(competition)>.93]*=.89
 width[t>.82]*=.92
 if i==2:width[t<.4]*=.91
 # Transverse turn and lifting variation bring irregular windows without separating twig bases.
 yaw=.126*np.sin(2*angle+phase)+.109*rng.normal(size=72)
 co=width*np.cos(yaw);sn=width*np.sin(yaw)
 ysky=np.clip((t-.62)*3,0,1)
 nose=(.134*competition+.108*rng.normal(size=72)+(.014,.062,-.013)[i]-.036*sun)*(1-.67*ysky)
 nose[t<.33]=np.maximum(.046,nose[t<.33])-.043
 def stretch(p,k):
  a=tr[k]
  x,y,z=(p-a).T
  rate=np.clip(np.hypot(x,y)/np.maximum(.24,span[k]),0,1.25)
  off=np.column_stack([co[k]*x-sn[k]*y,sn[k]*x+co[k]*y,
                       z+nose[k]*span[k]*rate**1.27+.071*np.sin(3.3*rate)*rate])
  result=off+a
  result[:,2]=np.where(result[:,2]<1.2,1.20+(result[:,2]-1.2)*.57,result[:,2])
  return result
 # Twigs attach to the secondary above them. Their downward component is stronger
 # when exposed and loaded, weaker on young apical growth. Tip directions vary together.
 tipbase=twig[:,0]
 ax=twig[:,-1]-tipbase
 dist=np.linalg.norm(ax,axis=1)
 a=np.clip((np.linalg.norm((tipbase-tr[spray])[:,:2],axis=1)-.82)/2.45,0,1)
 tx,ty,tz=tipbase.T
 patch=.36*np.sin(1.84*tx+.93*tz+phase)+.24*np.sin(2.2*ty+tz+6*i)+.4*np.cos(tx*.65+1.371*ty+.49*tz)
 ripeness=(.53,.331,.665)[i]+.47*patch+.156*sun[spray]+rng.normal(0,.083,len(spray))
 exposure=np.clip(1-.57*ysky[spray]+.13*patch,.22,1.)
 drag=np.clip((.24+a*.59+rng.random(len(spray))*.47)*exposure,.08,1.21)
 # Some upper and short shoots point toward light, others mature to pendent fronds.
 drag*=np.clip(.557+.18*patch+.051*np.sin(7*tx+1.8*ty),.37,.76)
 drag*=np.where((t[spray]>.7)&(rng.random(len(spray))>.62),.19,1.)
 def pend(p,k):
  x=p-tipbase[k];s=drag[k]
  q=np.clip(np.einsum('ij,ij->i',x,ax[k])/(dist[k]**2+.0001),0,1.)
  x[:,:2]-=ax[k,:2]*(.54*q*s)[:,None]
  x[:,2]-=(dist[k]*.73+.075)*q**1.37*s
  # Shorter sag when already close to still water.
  x[:,2]=np.maximum(x[:,2],.24-tipbase[k,2])
  return x+tipbase[k]
 wood=b.copy()
 wood[woodsections]=pend(wood[woodsections],np.repeat(np.arange(len(tipbase)),12))
 wood[4365:]=stretch(wood[4365:],skel)
 # Coherent colour and defoliation by terminal shoot, not randomly per needle.
 palette=('7e7d35','a09d2b','dfac37','ea8625','b45d26','854022','d2be57')
 new=[foliage('杉羽 · '+str(i)+'-'+str(k),c,.395) for k,c in enumerate(palette)]
 for m in new:winter.materials.append(m)
 colour=np.clip((ripeness[main]*4.79+.2+rng.normal(0,.32,len(main))).astype('i'),0,5)
 colour[(rng.random(len(colour))<.085)&(colour==2)]=6
 mids=np.repeat(colour[fallstart],faces[fallstart]).astype('i')+4
 winter.polygons.foreach_set('material_index',mids)
 for n,(source,m,pl) in enumerate([(old,leaves,np.arange(len(main))),(fall,winter,fallstart)]):
  baseidx=first[pl]
  keep=main[pl];nverts=faces[pl]*4
  assert np.max(np.abs(source[np.r_[0,nverts.cumsum()[:-1]]]-old[baseidx]))<1.e-5
  # In the winter system the existing reduction in number is reinforced on stressed branches.
  length=np.clip(.958+(.098*patch[keep])+.17*a[keep]-.143*ysky[spray[keep]],.74,1.19)
  if n:
   length*=(1.064+.146*a[keep])
   length[(ripeness[keep]>.82)&(patch[keep]>.35)]*=.83
   length[(sun[spray[keep]]<-.66)&(t[spray[keep]]>.72)]*=.67
  endpts=pend(old[baseidx],keep)
  drop=drag[keep]
  coords=source.copy()
  starts=np.r_[0,nverts.cumsum()]
  for step in range(0,len(pl),3700):
   stop=min(len(pl),step+3700)
   k=np.repeat(np.arange(step,stop),nverts[step:stop]);sl=slice(starts[step],starts[stop])
   vec=source[sl]-old[baseidx[k]]
   seg=old[baseidx[k]+2]-old[baseidx[k]]
   q=np.clip(np.einsum('ij,ij->i',vec,seg)/(np.einsum('ij,ij->i',seg,seg)+1e-8),0,1.23)
   vec[:,:2]-=seg[:,:2]*(q*.386*drop[k])[:,None]
   vec[:,2]-=np.linalg.norm(seg,axis=1)*q*.602*drop[k]
   moved=endpts[k]+vec*length[k,None]
   coords[sl]=stretch(moved,spray[keep[k]])
  assert np.isfinite(coords).all()
  put(m,coords,source)
 put(trunk,wood,b)
 print('TAXA12',i,len(spray),'short shoots',len(fallstart),'retained sprays',np.bincount(mids).tolist(),flush=True)

def apply(common,seasons):
 for i in range(3):revise(i)

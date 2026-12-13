# SPDX-License-Identifier: GPL-3.0-only
"""Fluted Ceiba petals with a cream basal zone, recurved outer blade and fused staminal column."""
import numpy as np
def normalized(x):
 return x/np.maximum(np.linalg.norm(x,axis=-1,keepdims=True),1.e-9)
def petals(xyz,center,colors,dry,j):
 n=len(xyz)
 # The old mesh holds one separate throat quad followed by four pairs for each of five petals.
 flower=xyz.reshape(n,5,12,3)-center[:,None,None,:]
 wing=normalized(flower[:,:,7]-flower[:,:,6])
 edge=flower[:,:,10:12].mean(axis=2)
 axis=normalized(np.cross(wing,edge).mean(axis=1))
 axis*=np.where((axis*edge.mean(axis=1)).sum(axis=1)>0,1.,-1.)[:,None]
 full=np.linalg.norm(edge,axis=2)
 dx=normalized(np.cross(axis[:,None,:],wing))
 dx*=np.where((dx*edge).sum(axis=2)>0,1.,-1.)[:,:,None]
 rng=np.random.default_rng(2417+j*857)
 # Filaments are welded into a central column, and the petals are borne individually.
 theta=rng.normal(.13,.207,(n,5))
 curl=np.clip(rng.normal(.49,.29,(n,5)),.06,1.24)
 q=np.array((.0,.146,.345,.565,.781,.945,1.))[None,None,:,None]
 w=np.array((-1.,0.,1.))[None,None,None,:]
 phase=rng.uniform(0,np.pi*2,(n,5,1,1))
 size=full[:,:,None,None]
 width=(.012+.224*np.sin(q*np.pi)**.61)*rng.uniform(.91,1.29,(n,5,1,1))
 X=q*(.89+.066*np.sin(phase))-.051*q**3*w**2
 Y=w*width+.082*q*q*np.cos(phase)
 Z=q*(.71+theta[:,:,None,None])-curl[:,:,None,None]*q**2.43+.059*q*np.sin(phase+8*q+1.77*w)+w*w*.055*q
 pp=center[:,None,None,None,:]+size[...,None]*(X[...,None]*dx[:,:,None,None,:]+Y[...,None]*wing[:,:,None,None,:]+Z[...,None]*axis[:,None,None,None,:])
 cols=colors.reshape(n,5,4)[:,:,3]
 pv=np.arange(n*5*7*3,dtype='i').reshape(n,5,7,3)
 root=pv[:,:,:-1,:-1].ravel()
 pf=np.stack((root,root+1,root+4,root+3),axis=-1)
 ids=np.broadcast_to(cols[:,:,None,None],(n,5,6,2)).copy()
 ids[:,:,:1,:]=6;ids[:,:,1,:]=np.where(rng.random((n,5,1))<.62,6,cols[:,:,None])
 ids[dry]=7
 u=dx[:,0];v=normalized(np.cross(axis,u))
 t=np.arange(5)*2*np.pi/5
 r=np.array((.065,.026,.035,.067,.048))
 h=np.array((.0,.36,.613,.69,.712))
 rlen=full.mean(1)
 pole=center[:,None,None,:]+rlen[:,None,None,None]*(
   h[None,:,None,None]*axis[:,None,None,:]+r[None,:,None,None]*(np.cos(t)[None,None,:,None]*u[:,None,None,:]+np.sin(t)[None,None,:,None]*v[:,None,None,:]))
 last=pv.size+np.arange(n*25,dtype='i').reshape(n,5,5)
 k=last[:,:-1,:].ravel();l=np.roll(last,-1,axis=2)[:,:-1,:].ravel()
 faces=np.column_stack((k,l,l+5,k+5))
 stemcolors=np.full((n,4,5),6,dtype='i');stemcolors[:,-1,:]=1;stemcolors[dry]=7
 p=np.vstack((pp.reshape(-1,3),pole.reshape(-1,3))).astype('f')
 f=np.vstack((pf,faces));tags=np.r_[ids.ravel(),stemcolors.ravel()]
 assert np.isfinite(p).all() and f.max()<len(p) and len(f)==len(tags)
 return p,f,tags

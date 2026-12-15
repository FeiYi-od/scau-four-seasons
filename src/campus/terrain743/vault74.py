# SPDX-License-Identifier: GPL-3.0-only
"""Concrete underpass shell, dividers, retained slopes and mounted lights.
Chainage is based on the tagged segments. All sizes are local estimates."""
import numpy as np
def limits(i,ds):
 s=(ds[1:]+ds[:-1])*.5;L=ds[-1]
 if i in (-107,-108):
  q=s if i==-107 else L-s
  cover=(q>104.)&(q<312.)
 else:
  cover=(((s>182.)&(s<304.5))|((s>309.)&(s<336.)))if i==-106 else (s>66.)&(s<103.)
 m=(s>3.)&(s<L-3.)
 if i==-109:m&=(s<L-6.54)
 if i==-106:m&=(np.abs(s-426.5)>4.3)
 return m,cover,4.64 if i in(-107,-108)else 4.61
def vault(i,Kit,ls,ds,xy,n,h,r,w):
 g=Kit();m,cover,soff=limits(i,ds)
 g.strip(xy,n,h,w/2+.32,-w/2-.32,soff,soff+.262,1,cover)
 v=np.zeros(len(ds),bool);v[:-1]|=cover;v[1:]|=cover
 from contacts import heightbed
 from pathlib import Path
 earth=np.load('model/grade.npz')['bed']
 for f in [-1,1]:
  k=(w*.5+.096)*f
  off=xy+n*k
  level=np.maximum(.43,np.maximum(r(*off.T)-h+.053,heightbed(earth,off)-h+.075))
  top=np.where(v,np.maximum(soff+.32,level-.16),level)
  g.strip(xy,n,h,k+.167,k-.167,-.44,top,1,m)
  # Keep cap below ground in covered stretches; no ridge through the plaza.
  g.strip(xy,n,h,k+.212,k-.212,top-.007,top+.095,4,m)
  k=(w*.5-.131)*f
  g.strip(xy,n,h,k+.152,k-.152,-.038,.168,1,m)
  g.strip(xy,n,h,k+.171,k-.171,.174,.248,4,m)
  k=(w*.5-.412)*f
  g.strip(xy,n,h,k+.043,k-.043,.002,.006,3,m)
  # Shallow reveal between lower concrete panel and upper lining.
  g.strip(xy,n,h,(w*.5-.076)*f+.013,(w*.5-.076)*f-.013,.875,.914,4,m&(level[:-1]>1.05)&(level[1:]>1.05))
  g.strip(xy,n,h,(w*.5-.079)*f+.012,(w*.5-.079)*f-.012,.796,.852,3,m&(level[:-1]>1.05)&(level[1:]>1.05))
 # Recessed luminaires, one shared feed each side of wide bores.
 ix=np.flatnonzero(cover)
 rows=[]
 for run in np.split(ix,np.flatnonzero(np.diff(ix)>1)+1):
  if len(run)<4:continue
  sel=np.unique(np.rint(np.linspace(run[0]+2,run[-1]-1,int(len(run)/10.8)+1)).astype('i'))
  for sign in [-1,1] if w>7 else [0]:
   a=xy[sel]+n[sel]*(w*.295*sign)
   # Four corners at the true longitudinal pitch.
   g.strip(xy,n,h,w*.295*sign+.075,w*.295*sign-.075,soff-.012,soff+.023,4,cover)
   lamp=np.zeros_like(cover);lamp[sel]=True
   for k,b,t,c in [(.164,-.029,-.015,2),(.125,-.041,-.028,5)]:
    g.strip(xy,n,h,w*.295*sign+k,w*.295*sign-k,soff+b,soff+t,c,lamp)
   for j in sel:
    C=(xy[j]+xy[j+1]+w*.295*sign*(n[j]+n[j+1]))*.5
    rows.append([*C,(h[j]+h[j+1])*.5+soff-.058,float(np.arctan2(-n[j,0],n[j,1])),36. if w>7 else 49.])
 np.save('model/lighting'+str(-i)+'.npy',np.asarray(rows))
 return g.output('R74 · 箱涵洞口与内壁 '+str(-i),'vault'+str(-i))

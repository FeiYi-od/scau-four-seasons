# SPDX-License-Identifier: GPL-3.0-only
"""Retain masonry above the tunnel roof. Keep the barrel volume free of upper
plaza foundation strips. Sloped / short runs use the higher endpoint."""
from profiles import *
from northnet import bores
folder=ROOT/'model'
def cuts():
 for key in ('edrive','everge','efoot','gatefoot','courtW','walled'):
  file=folder/(key+'.npz');obj=dict(np.load(file));ary=obj['p']
  w=4 if key.startswith('e')else 8
  verts=ary.reshape(-1,w,3)
  c=verts.mean(1);hi=verts[:,:,2].max(1)
  for i in bores:
   l=ls[i];x,y,X,Y=l.bounds
   broad=np.where((c[:,0]>=x-9.)&(c[:,0]<=X+9.)&(c[:,1]>=y-9.)&(c[:,1]<=Y+9.))[0]
   if not len(broad):continue
   pts=sh.points(c[broad,:2]);width=northnames[i][1]*.5+.94
   k=broad[sh.distance(pts,l)<width]
   if not len(k):continue
   g=func(i)
   floor=g(sh.line_locate_point(l,sh.points(c[k,:2])))
   k=k[(hi[k]-floor>4.67)&(verts[k,:,2].min(1)-floor<4.82)]
   if not len(k):continue
   v=verts[k]
   soff=g(sh.line_locate_point(l,sh.points(v[:,:,:2])))+4.765
   v[:,:,2]=np.maximum(v[:,:,2],np.minimum(soff,v[:,:,2].max(1,keepdims=True)-.028))
   verts[k]=v
   print(key,i,len(k))
  obj['p']=verts.reshape(-1,3)
  np.savez(file,**obj)
if __name__=='__main__':cuts()

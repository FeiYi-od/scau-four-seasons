# SPDX-License-Identifier: GPL-3.0-only
"""Small cut platforms at uphill entries. All decisions are below road surfacing."""
from base74 import *
from doorlines import thresholds
from trend import smooth
from contacts import heightbed
def cut(z,records,d,f,w):
 pads={str(i):zz for g,zz,i,*_ in records};hits=0;volume=0
 for i,n,c,N,T,W in thresholds():
  q=c+N*.17
  col=int(np.round((q[0]+1779.)*.5));row=int(np.round((1269.-q[1])*.5))
  if i not in pads or col<6 or col>=nc-6 or row<6 or row>=nr-6:continue
  sl=np.s_[row-5:row+6,col-5:col+6]
  u=X[sl]-q[0];v=Y[sl]-q[1]
  across=np.abs(T[0]*u+T[1]*v)
  along=N[0]*u+N[1]*v
  H=pads[i]-.110
  # One row of paving outside the lowest tread. Return to slope over the next 3–5 m.
  # A road remains a separate slab: only its underlying earth can be lowered.
  # Catch a high outside corner even if the centre is clear.
  val=float(heightbed(z,q[None]+np.linspace(-.5,.5,13)[:,None]*W*T[None]).max())
  if val-H<.034:continue
  weight=smooth((W*.5+5.9-across)/3.7)*smooth((6.69-along)/4.12)*smooth((5.44+along)/3.26)
  weight*=np.where(w[sl]<.7,0.,1.)
  # Allow the underside of asphalt to subside at most a short distance inboard.
  weight*=np.where((d[sl]<.25)&(along>2.39),0.,1.)
  delta=weight*np.clip(z[sl]-H,0.,2.5)
  if delta.max()>.01:
   z[sl]-=delta;hits+=1;volume+=4*float(delta.sum())
 print('hill landings',hits,'excavation est',round(volume),flush=True)
 return z

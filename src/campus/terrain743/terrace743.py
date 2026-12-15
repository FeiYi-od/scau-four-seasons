# SPDX-License-Identifier: GPL-3.0-only
"""Reconcile the modelled flights with the local apron and street.

East Court used to be shifted per-object by the terrain minus the old DSM,
disconnecting the bottom paving, pots, stairs and drain from one another.
These are local assembly constraints. The 2.86 m rise is the existing artistic
estimate from the R60 course, not an official spot height.
"""
import numpy as np
BASE=8.10
LIFT=BASE-10.24
LOW=7.434+LIFT
TOP=10.294+LIFT
BACK=806.58
N=-550.16
S=-622.84
E=822.98
def soft(x):
 v=np.clip(x,0.,1.)
 return v*v*(3.-2.*v)
def pins():
 # Match both ends to realistic changes of longitudinal grade.
 # Keep the western entrance accessible from the older north-south road.
 out=[(619.48,-481,8.98,22),(619.52,-505,8.51,22),(619.5,-521,8.21,20),
 (619.66,-541,8.075,20),(619.86,-557.8,8.026,37),(619.88,-568,8.066,32),
 (620,-592,8.28,22),(620.22,-609,8.46,25),
 (644.,-615.5,8.36,21),(682,-621,8.225,24),(711,-624,8.15,27),
 (737,-628,8.04,22),(758,-632,7.43,27),(782,-641,6.12,24),(803,-650,4.905,20),
 (818.8,-653.2,4.01,24),(831,-653,3.24,18),(848,-641,2.08,17),
 (858,-639,1.41,14),(873,-639,.61,12),(818,-484,2.72,19),
 (817.58,-503,3.45,18),(817.7,-522,4.38,19),(817.9,-537,4.991,21),
 (818,-543.4,5.107,28),(818.8,-629,5.075,23),(818.8,-639,4.76,22)]
 for y in np.arange(-624,-546,5):
  for x in (814.6,818.3,821.7):out.append((float(x),float(y),LOW-.146,33))
 # The covered path follows the court and the steps above it.
 for x in np.arange(630,786,7):
  out.append((float(x),-558.64,TOP-.102,18))
 return out
def masklocal(x,y):
 return soft((x-485)/110)*soft((950-x)/78)*soft((-y-390)/83)*soft((y+773)/95)
def platform(x,y,z):
 # Within the existing raised-stone crossing reserve a small subgrade
 # clearance, retaining the real camber and longitudinal approaches.
 k=soft((x-806.9)/6.3)*soft((826.65-x)/4.)*soft((N+8-y)/6.2)*soft((y-S+8)/6.2)
 return z+(LOW-.147-z)*k
def bed_under(x,y,b):
 # Soil follows the lower side of the steps. Only cut to the bottom of
 # the paving course. Do not level the green bank between the two stairs.
 l=(x>623)&(x<825.)&(y>S-2.4)&(y<-545.4)
 u=x[l];v=y[l]
 limit=np.minimum(np.maximum(TOP-.149,LOW-.12),np.maximum(LOW-.145,TOP-(u-795.0)*.353-.27))
 limit=np.where(u<795,TOP-.138,limit)
 limit=np.where(u>=805,LOW-.145,limit)
 a=soft((v-S+3.8)/1.8)*soft((-544.-v)/2.5)
 a=np.where((u<792.4)&(v<-608.),0.,a)
 b[l]=np.minimum(b[l],b[l]+(limit-b[l])*a)
 q=(x>804.)&(x<813.2)&(y>N-1.95)&(y<-532.5)
 b[q]=np.minimum(b[q],LOW+.112*(y[q]-N)-.22)
def seat_foot():
 from pathlib import Path
 from design import Road
 # The real north stair supersedes the through path mesh for this walking link.
 # Retain the continuous path as the subbase, warp only the 20 m fully covered.
 rd=Road()
 for layer in ['foot','efoot']:
  path=Path('model')/(layer+'.npz')
  d=dict(np.load(path));p=d['p'];x,y=p[:,:2].T
  use=(x>778)&(x<813)&(y>-565)&(y<-553)
  xx=x[use].astype('d');yy=y[use].astype('d')
  t=LOW-.099+np.maximum(0.,805.64-xx)*.139
  base=rd(xx,yy)+.014
  p[use,2]+=np.minimum(t-base,0.)
  np.savez(path,**d)
if __name__=='__main__':seat_foot()
def eastlip(slope,cap,metal,zfun):
 # A continuous apron backing is necessary where the 2 m terrain dips
 # below the original 39 cm outer slab. Stop at the two road approaches.
 v=np.linspace(S+.012,N-.012,51);p=np.stack([np.full_like(v,E+.048),v],1)
 a=p[:-1];b=p[1:]
 bottom=np.minimum(zfun(p+[.17,0])-.22,LOW-.55)
 lo=np.minimum(bottom[:-1],bottom[1:])[:,None]
 h=np.full((len(a),1),LOW)
 slope.beam(a-[0,.007],b+[0,.007],lo,h+.017,.176,2)
 cap.beam(a+[0,.004],b-[0,.004],h+.012,h+.132,.216,0)
 # Join existing rails at high fills. Two posts at every independent end.
 farther=zfun(p+[1.99,0])
 exposed=(LOW-farther)>1.24
 keep=exposed[:-1]|exposed[1:]
 for top in [.56,1.052]:
  metal.beam(a,b,h+top,h+top+.039,.045,3,keep)
 use=np.r_[keep,False]|np.r_[False,keep]
 z=np.full((len(p),1),LOW)
 metal.beam(p-[0,.027],p+[0,.027],z+.08,z+1.092,.053,3,use)

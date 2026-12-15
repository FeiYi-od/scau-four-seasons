# SPDX-License-Identifier: GPL-3.0-only
from base74 import *
from trend import smooth
from design import Road
_design=Road()
xy=np.array(ids[614119182]['xy']);order=np.argsort(xy[:,0])
def fore(u,v):
 # Station projection onto the technical pavement limit at Poyang Road.
 aline=np.interp(u,xy[order,0],xy[order,1])
 h=_design(u,aline)
 w=smooth((-v-222)/np.maximum(43.,-aline-228))
 # The mapped parking aisle shares the massing of the six-metre private drive.
 # A constant terrace everywhere would cover the two sloping access roads.
 base=4.60+w*(h+.012-4.60)
 yr=-225.84-.00064*(u+502.4)
 side=smooth((abs(u+491.27)-42.)/12.)
 d=np.abs(v-yr)
 # Use the carriageway elevation around the shared apron, including both returns.
 weight=1.-smooth((d-4.85)/16.8)
 use=(weight>0.)&(u>-583)&(u<-395)
 e=np.where(use,_design(u,np.clip(v,yr-5.,yr+5.))+.066,base)
 return base+weight*(e-base)

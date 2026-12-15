# SPDX-License-Identifier: GPL-3.0-only
from base74 import *
from mesh74 import make
def court():
 gym=box(-78,-593,310,-495)
 study=unary_union([box(-696,-501,-645,-470),box(-516,-32,-473,15),box(-571,-295,-416,-158),box(-162,-607,-103,-491),Point(-821,-209).buffer(15),Point(-559.4,325.4).buffer(8)])
 lakes=water.buffer(1.5).buffer(-1.5).simplify(.19)
 slab=unary_union([polygon(q) for q in data['plazas']]+[gym,box(-709,-490,-653,-464),box(-166,-557,-101,-513),Point(-679.84,-116.82).buffer(25),box(-572,-227,-420,-164),Point(-1149,56).buffer(13),box(-1168,53,-1130,60),box(-1139,53,-1123,61),box(-512,-21,-482,8)])
 # The old .003 surface included a paper-thin, terrain-warped skirt on every slab.
 # A detached, terraced footing is built in footings.py. Keep named squares here.
 return slab.difference(lakes).difference(study.buffer(-2))
def paving():
 return make(court(),1.62)
def displaced(x):
 a=np.load('alignment.npz')
 kd=cKDTree(a['old']);d,k=kd.query(x,k=2);valid=d[:,0]<8.
 w=1./np.maximum(d[valid],.04)**2;w=w/w.sum(1,keepdims=True)
 delta=(a['delta'][k[valid]]*w[:,:,None]).sum(1)
 out=np.zeros_like(x);out[valid]=delta
 return out

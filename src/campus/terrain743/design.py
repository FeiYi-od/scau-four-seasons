# SPDX-License-Identifier: GPL-3.0-only
"""Graded continuous road network on a compact cubic B-spline lattice. All adjacent
streets share one value at a ground-level intersection. Elevated decks solved separately."""
from base74 import *
from trend import gps,ORIGIN
import scipy.sparse as sp
from scipy.sparse.linalg import spsolve
from scipy.ndimage import map_coordinates
from time import time
S=8.
x0,y0=-1700.,-950.
cols,rows=428,276
N=cols*rows
def B(q):
 a=np.stack([(1-q)**3,4-6*q*q+3*q**3,1+3*q+3*q**2-3*q**3,q**3],1)/6
 d=np.stack([-3*(1-q)**2,-12*q+9*q**2,3+6*q-9*q*q,3*q**2],1)/(6*S)
 d2=np.stack([1-q,3*q-2,1-3*q,q],1)/S**2
 return a,d,d2
def basis(p,kind='h',T=None):
 x,y=((np.array(p)-[x0,y0])/S).T
 i=x.astype(int); j=y.astype(int)
 assert np.all(i>0)&np.all(i<cols-2)&np.all(j>0)&np.all(j<rows-2),(x.min(),y.min(),x.max(),y.max())
 ix=((j*cols+i)[:,None,None]+np.arange(-1,3)[None,:,None]*cols+np.arange(-1,3)[None,None,:]).ravel().astype('i')
 a,u,l=[v[:,None,:]for v in B(x-i)]
 b,v,m=[v[:,:,None]for v in B(y-j)]
 if kind=='h':w=a*b
 elif kind=='along':w=u*b*T[:,0,None,None]+a*v*T[:,1,None,None]
 elif kind=='second':
  A=T[:,0,None,None];D=T[:,1,None,None]
  w=l*b*A*A+2*u*v*A*D+a*m*D*D
 elif kind=='lap':w=l*b+a*m
 mat=sp.csr_matrix((w.ravel(),ix,np.arange(len(i)+1,dtype='i')*16),shape=(len(i),N))
 mat.eliminate_zeros()
 return mat
class Road:
 def __init__(self,co='design.npz'):
  self.p=np.load(co)['lattice']
 def plain(self,x,y):
  x,y=np.broadcast_arrays(x,y)
  return map_coordinates(self.p,np.array([(y-y0)/S,(x-x0)/S]).reshape(2,-1),order=3,mode='nearest',prefilter=False).reshape(x.shape)
 def __call__(self,x,y):
  # The overlap in XY of two engineering levels is intentional. Never solve
  # a single lateral constraint across both the upper and the lower road.
  x,y=np.broadcast_arrays(x,y)
  from merges import correct
  h=correct(x,y,self.plain(x,y))
  area=(x>806.8)&(x<826.7)&(y>-631)&(y<-542)
  if np.any(area):
   from terrace743 import platform
   h=np.asarray(h)
   h[area]=platform(x[area],y[area],h[area])
  near=(x>431)&(x<521)&(y>147)&(y<269)
  if not np.any(near):return h
  xs=x[near];ys=y[near];v=h[near]
  from trend import smooth
  for a,b,tx,ty in [(456.571,238.057,.416,-.909),(472.832,243.240,.387,-.922),(485.294,175.306,-.416,.909),(497.900,183.546,-.387,.922)]:
   u=tx*(xs-a)+ty*(ys-b)
   d=ty*(xs-a)-tx*(ys-b)
   w=smooth((u+19.)/11.)*smooth((10.54-u)/3.56)*smooth((9.-np.abs(d))/2.37)
   ix=w>0
   if not ix.any():continue
   along=np.minimum(u[ix],0.)
   z=self.plain(a+tx*along,b+ty*along)
   v[ix]+=w[ix]*(z-v[ix])
  h[near]=v
  return h
def sections():
 seg=[];orient=[];col=[];widths=[];slope=[];way=[]
 for mode in ('drive','foot'):
  for q,L in surface_lines(mode,include_pass=True,background=True):
   n=int(np.ceil(L.length/(1.95 if mode=='drive' else 2.05)))
   dist=np.linspace(0,L.length,n+1)
   U,t,normal=path(L,dist,2.65)
   ok=(np.abs(U[:,0])<1646)&(U[:,1]>-880)&(U[:,1]<1184)
   u=U[ok];tt=t[ok];tt=np.where((np.linalg.norm(tt,axis=1)<.88)[:,None],np.array([1,0]),tt)
   if not len(u):continue
   ty=2 if q['tags']['highway']=='steps' else 1 if mode=='foot' else 0
   seg.append(u);orient.append(tt)
   col+=[ty]*len(u);widths+=[width(q)]*len(u);way+=[q['id']]*len(u)
   sign=q['tags'].get('incline','')
   if len(u)>2 and sign in ('up','down') and 4<L.length<500:
    if np.linalg.norm(u[-1]-u[0])>.3*L.length:
     slope.append((u[0],u[-1],1 if sign=='up' else -1,L.length,q['id'],ty))
 return np.concatenate(seg),np.concatenate(orient),np.asarray(col),np.asarray(widths),slope,np.array(way)
def matrix():
 global ts
 ts=time()
 q=np.load('surface.npz')
 trend=q['road']
 p,T,ty,w,slopes,way=sections()
 drive=ty==0;steps=ty==2
 n=np.stack([-T[:,1],T[:,0]],1)
 target=sample(trend,*p.T)
 amp=np.where(drive,1,np.where(steps,.29,.54))
 # Qilin is a continuous lower street, including the two under-viaduct junctions.
 low=np.isin(way,list(below|{871061296,871775483,871350036,914297530}))
 tx,tyy=p[low].T
 wt=np.clip((tx-344)/137,0,1)*np.clip((745-tx)/117,0,1)*np.clip((349.-tyy)/95,0,1)
 target[low]=target[low]*(1-wt)+(-8.45-.36*np.clip((tx-480)/119,0,1))*wt
 amp[low]=1.8

 # Tie motorway slips to the same wearing course at tangential merges.
 from speedgrade import fast
 for key,neg in [(1557640955,16),(344527543,11),(123630288,15),(180537105,14),(123630293,1)]:
  ramps=[LineString(a['xy']) for a in roads if a['tags']['highway']=='motorway' and a['name']=='华南快速']
  idx=np.where(way==key)[0]
  if len(idx):
   d=sh.distance(ramps[neg-1],sh.points(p[idx]))
   e=idx[d<=15.25]
   target[e]=fast(p[e,1])-.12
   amp[e]=9.5
 # Across a road, make the cross-section nearly level, carry gradient along the tangent.
 H=basis(p); A=basis(p,'along',T);C=basis(p,'along',n)
 H2=basis(p,'second',T)
 # Bilateral net slope constraint, evaluated across actual section width.
 E=basis(p+n*w[:,None]*.425)-basis(p-n*w[:,None]*.425)
 # damp changes to lateral gradient and slope at junctions
 V=basis(p,'second',n)
 W=[H,A,C,H2,E,V];a=[amp,np.where(steps,1,4),np.where(drive,119,np.where(steps,70,75)),np.where(drive,365,120),np.where(drive,21,15)*6/np.maximum(2.7,w),np.where(drive,192,77)]
 print('stations',np.bincount(ty),flush=True)
 M=None
 for J,weights in zip(W,a):
  Jw=J.multiply(weights[:,None]).tocsr()
  M=(Jw.T@Jw).tocsr()if M is None else M+(Jw.T@Jw)
 rhs=H.T@(target*amp*amp)
 del H2,W,V
 print('normal',M.shape,M.nnz,time()-ts,flush=True)
 # Sparse supplemental observations. These ties are not absolute site measurements.
 surveyed=[(x,y,h-ORIGIN-.116,22)for x,y,h in gps if x>-601]
 # Fig. 4-5 marks the west edge of the site beyond Yuehan Road.
 # The 45.27 m label lies on the outside of the curve, approx. 0.3 m
 # beyond the current road. It is evidence of a crest, not an asphalt level.
 surveyed.extend([(-702.87,318.108,15.27,23),(-678.77,365.06,11.82,15),
                  (-679.08,338.77,12.05,8),(-692.23,299.95,14.52,3)])
 anchors=surveyed+[
  (406.016,492.228,-3.51,10),(432.568,534.446,-4.69,21),(449.188,531.068,-4.08,19),
  (476.795,485.905,-2.97,19),(487.086,429.201,-3.74,20),(490.121,423.316,-3.93,20),
  (514.744,500.867,-2.49,10),(533.443,460.476,-2.84,12),(496.65,443.454,-3.47,17),
  (-596.8,438,4.28,12),(-595.9,276,5.43,5),(-678.3,354,11.76,13),
  (-1187.98,182.96,8.9,11),(-1203,180.6,9.02,6),(-1256.9,166.3,9.65,12),(-1124,181.6,8.35,6),
  (-130,-482,1.35,7),(311,-484,10.42,9),(555,-481,9.44,10),(817,-481,4.15,7),
  (436.1,186.5,-5.48,12),(760.7,246.7,-4.96,6),(-146,-550,1.05,5),
  (-750,348,12.94,47),(-735,347,12.87,28),(-766,358,13.35,20),
  (-661,-111,3.69,23),(-683,-96,3.56,16),(-491,76,10.28,10),(-479,80,11.18,8),
  (35,-501,6.15,21),(-55,-482,4.12,13),(-100,-503,2.07,9),
  (729,-617,8.02,16),(783,-539,8.038,15),
  (-492,-297,3.07,25),(-540,-297,2.83,15),(-440,-296,2.74,16),
  (-491,-164,4.46,18),(-530,-164,4.48,15),(-448,-166,4.49,14),
  (-135,-538,.992,34),(-134,-567,1.00,23),(-135,-580,1.05,12),
  (-122,-540,.99,35),(-148,-540,.99,35),(-121,-551,1.01,27),(-148,-551,1.01,27),
  (-155,-578,1.04,19),(-115,-578,1.04,19),(-135,-598,1.055,21),(-151,-597,1.06,22),(-119,-597,1.055,21),
  (-126,-505,1.29,12),(-144,-505,1.24,12),
  (-490,-41,9.87,17),(-494,-17,10.16,15),(-684,129,10.05,17),
  (-345,-94,5.94,17),(-594,-272,1.4,9),(-823,-211,-3.23,25),(-820,-193,-3.2,12),
  (-33,-498,5.65,22),(-1,-501,6.12,25),(36,-501,6.16,15),(-61,-515,4.61,14),
  (-48,-560,5.89,18),(-15,-567,6.14,17),(28,-573,6.18,15),(47,-570,6.12,17),
  (55,-552,6.16,31),(55,-533,6.17,24),(55,-516,6.18,28),
  (81,-564,6.19,28),(80,-544,6.16,28),(80,-522,6.18,31),(82,-506,6.19,23),
  (97,-585,6.17,17),(144,-595,6.12,19),(195,-594,6.22,16),
  (745,-428,3.35,20),(708,-620,8.12,14),(-720,348,12.51,14),(-625,295,5.29,15),
  (456.6,238,-1.34,48),(485,175,-1.24,53),(497.85,183.5,-1.23,48),(472.8,243.2,-1.52,48),
  (447,191,-6.15,27),(462,196,-6.49,30),(473,199,-6.78,30),(489,209,-7.22,30),
  (468,215,-6.4,25),(481,223,-6.78,20),(521,178,-1.8,28),(521.1,178.5,-1.78,28),
  (468.4,163.45,.85,18),(442,242,1.3,2),
  (450,191,-6.02,19),(519,227,-8.45,29),(556.58,248.88,-8.72,32),(629,248,-8.66,28),(686,247,-7.42,19),(742,246,-5.25,16),
  (600,356.5,-.65,10),(520,178,-2.73,14),(485.,175,-2.63,13),(457,238,-3.3,9),(473,243,-3.36,10),
  (468,164,.35,16),(485,354,.10,12),(378,308,1.55,15),(386,309,1.41,16),
  (617,78,.43,12),(608,79,.42,10),(658,362,-.83,9),(667,364,-.79,9),
  (68.8,-584.9,5.96,65),(68.8,-578,5.79,40),(68.8,-569,5.56,48),(68,-561,5.54,50),(68,-553,5.62,35),(68,-533,5.88,29),(68,-515,6.00,29),(64,-616,1.21,54),(75,-619,1.32,54),(70,-642,2.13,35),(210,-596.8,6.66,25),(105,-596.5,6.22,24),(112,-486,6.38,16),(263,-482,9.5,15),(456,-539,8.30,6),(454,-464,8.27,6),
  (-441.9,196.8,3.61,21),(-439.6,236.8,3.72,21),(-427.,245.,4.1,11),
  (-602,-216,4.18,3),(-374,-302,-.42,10),(-322,-302,-.1,9),(-264,192,8.05,10),(-222,203,8.13,10),(-1227,369,.88,12),(-1219,339,.89,10),(-387,-476,-3.15,16),(-322,-462,-2.98,11),(-135,-552,1.07,24),(-128,-511,1.06,14),(-138,-486,1.22,13),(-679,-479,.21,15),(-596,334.9,4.67,18),(-549.2,335.5,3.35,23),(-871,-207,-.28,2)]
 # South drive of the administration building. Both graded access ramps
 # share the parking aisle; the existing porte-cochere stays on its raised pad.
 anchors.extend([(u,-225.84,t,k) for u,t,k in [(-573,3.23,11),(-562,3.81,20),(-553,4.19,18),(-540,4.46,24),(-529,4.49,30),(-512,4.5,24),(-492,4.5,28),(-468,4.5,25),(-454,4.49,30),(-440,4.38,20),(-430,4.03,20),(-415.3,3.43,18),(-395.81,3.05,14)]])
 # The nominal 36 / 34 / 30 m terraces in fig.4-9 are not road-centre
 # spot heights. Use the outer arc and the inner walk separately; ramp along
 # the actual approach to avoid embedding steps or raising Poyang Road.
 anchors.extend([
 (-699.7,-306.46,-.11,15),(-646.,-281.8,-.10,24),(-594.9,-273.7,-.10,24),
 (-693.5,-383,-.10,14),(-689.8,-436.,-.12,14),
 (-546.04,-284.,1.94,17),(-546.27,-315.27,3.65,23),(-546.42,-350.52,4.95,24),
 (-574.75,-350.82,5.84,26),(-601.5,-351.18,5.88,30),(-629.51,-351.5,5.86,23),
 (-615.66,-315.31,5.83,20),(-589.49,-315.28,5.64,18),(-630.9,-315.34,5.86,18),
 (-601.19,-396.9,5.87,25),(-624.56,-398.46,5.81,19),(-561.94,-398.12,5.85,22),
 (-601.11,-430.35,5.37,17),(-601.08,-437.12,5.01,19),(-615.67,-307.,3.96,12),(-589.52,-306.8,4.14,12)])
 # Lower street contour independent of elevated Zijing and south junction.
 anchors.extend([(465.21,-521.05,8.41,24),(475,-499,7.81,23),
 (480.6,-484.9,7.13,29),(471,-481.4,7.43,26),(455,-485,8.18,35),
 (462,-470,7.37,26),(483,-479,7.01,26),(435,-607,5.21,16),
 (411,-627,4.28,19),(429,-619,4.67,24),(62,-626,1.67,30),(75,-628,1.76,29)])
 # Keep the main building's north stair feet and the adjacent arcade usable.
 # The shaded path is one terrace below the east venue; the western plaza
 # comes down to the lower return landing independently of the hall level.
 anchors.extend([
 (22.,-501.72,6.22,18),(51.,-497.8,6.42,19),(67.49,-497.7,6.44,18),(87.2,-493.8,6.52,16),
 (101.7,-501.18,6.25,28),(119.,-501.2,6.21,26),(151.,-501.31,6.24,26),
 (186.,-501.38,6.255,36),(196.32,-500.,6.246,40),(209.4,-501.37,6.34,22),
 (216.6,-501.4,6.996,14),(230.,-501.4,8.23,28),(246.,-501.4,8.31,19),
 (286.,-501.5,8.38,18),(309.,-501.6,8.65,16),(304.,-512.,8.58,18),
 (156.,-486.,6.6,17),(194.,-485.,6.81,16),(212.,-485.,7.06,16),(276.,-485.,8.78,16),
 (-79.,-557.,3.18,19),(-62.,-559.,4.27,10),(-16.,-563.,6.12,13)])
 from terrace743 import pins as eastpins,masklocal
 anchors.extend(eastpins())
 pins=np.array(anchors)
 K=basis(pins[:,:2]); aw=pins[:,3]
 M+=K.T@K.multiply((aw*aw)[:,None]);rhs+=K.T@(pins[:,2]*aw*aw)
 # Stabilise cells adjacent to isolated ends with a weak bulk prior and a Laplacian.
 gy,gx=np.mgrid[0:rows,0:cols]
 home=sample(trend,x0+gx*S,y0+gy*S).ravel()
 M+=sp.eye(N,format='csr')*.065;rhs+=home*.065
 mask=np.zeros(N,bool);mask[M.diagonal()>.066]=True
 active=np.flatnonzero(mask)
 mid=active[(active//cols>=1)&(active//cols<rows-1)&(active%cols>=1)&(active%cols<cols-1)]
 L=sp.csr_matrix((np.tile([1,1,-4,1,1],len(mid)),(np.repeat(np.arange(len(mid)),5),(mid[:,None]+[-cols,-1,0,1,cols]).ravel())),shape=(len(mid),N))
 M+=L.T@L*1.9
 inactive=np.flatnonzero(~mask)
 base=M[:,active][active].tocsc()
 b=rhs[active]-M[active][:,inactive]@home[inactive]
 print('active',len(active),base.nnz,round(time()-ts,2),flush=True)
 # OSM direction labels are soft, particularly on paths labelled as steps.
 f,g,sign,length,idc,typ=map(np.asarray,zip(*slopes))
 U=(basis(g)-basis(f)).multiply(sign[:,None]).tocsr()
 mind=np.clip(length*np.where(typ==2,.075,.012),.055,1.35)
 force=np.where(typ==2,7.2,11.2)
 force[np.isin(idc,[613986259,693341428,693481409])]=2.8
 # Signed slope and crossfall soft barriers. Refit only exceeded rows at each pass.
 O=sp.vstack([A,C,E.multiply((1/(w*.85))[:,None]),U],format='csr')
 bound=np.r_[np.where(drive,.066,np.where(steps,.25,.102)),np.where(drive,.011,.016),np.where(drive,.011,.016),mind]
 gain=np.r_[np.where(drive,675,240),np.where(drive,580,420),np.where(drive,640,460),force]
 c0=O[:,inactive]@home[inactive];O=O[:,active].tocsr()
 value=home.copy()
 print('time',round(time()-ts,2),'solving',flush=True)
 d=spsolve(base,b,permc_spec='MMD_AT_PLUS_A')
 cur=np.zeros(len(bound))
 for iteration in range(9):
  value[active]=d
  grad=O@d+c0;err=np.abs(grad)-bound
  err[-len(U.indptr)+1:]=mind-grad[-len(U.indptr)+1:]
  press=np.clip(err/np.maximum(1e-6,bound)*18,0,1)
  cur=np.maximum(press,cur*.87)
  mark=cur>.015
  sig=np.sign(grad);sig[-len(mind):]=1
  weights=gain[mark]*gain[mark]*cur[mark]
  G=O[mark];K=G.multiply(weights[:,None])
  r=bound[mark]*sig[mark]-c0[mark]
  opt=spsolve(base+G.T@K,b+G.T@(weights*r),permc_spec='MMD_AT_PLUS_A')
  print('iter',iteration,round(time()-ts,2),'d',np.round(np.percentile(np.abs(opt-d),[50,95,100]),3),'cross',percent(100*np.abs((C@value)[drive])),'grade',percent(100*np.abs((A@value)[drive])),flush=True)
  d=opt*.84+d*.16
 value[active]=d;R=value.reshape(rows,cols)
 oldlocal=np.load('curbbase/road742.npz')['lattice']
 R=oldlocal+masklocal(x0+gx*S,y0+gy*S)*(R-oldlocal)
 np.savez('design.npz',lattice=R)
 e=H@value-target;print('roadprior residual',percent(e[drive]),'tie heights',np.round(KK(value,pins),2).tolist())
 z=U@value
 print('contradictions',[(int(i),round(float(a),2))for i,a in zip(idc,z) if a<0])
def KK(v,pins):return basis(pins[:,:2])@v+30+.116
if __name__=='__main__':matrix()

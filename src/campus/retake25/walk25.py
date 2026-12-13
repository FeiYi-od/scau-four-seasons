# SPDX-License-Identifier: GPL-3.0-only
"""Walks along metric measured strips. Fitted leg chains and planted feet on a constant grade.
Phase is linear arc length. Ground contacts use the low vertices of each of the two shoes.
All action curves, including the three-dimensional gait, are saved in the Blender file."""
import math
from math import pi,tau,sin,cos
import numpy as np
import bpy
from mathutils import Vector as V
D=bpy.data
# object, local frame range, reference frame at survey position, centre XY, direction, pace, stride T, phase
WALKS=[
 ('访客.015',31,212,140,-500.48,-259.23, 2.954,1.075,1.138,.24),
 ('访客.004',31,212,140,-499.50,-259.05, 2.987,1.094,1.084,.57),
 ('访客 · 广场.003',31,212,140,-493.99,-246.91,-1.511,.994,1.019,.037),
 ('教四 · 课间.003',20,171,101,660.2,-564.13,-1.577,1.052,1.086,.36),
 ('教四 · 课间.002',20,171,101,679.90,-564.20,1.515,1.023,1.121,.97),
 ('城中 · 路人.004',18,170,93,1229.85,635.80,1.507,.965,1.142,.76),
 ('访客 · 广场.009',15,198,105,-144.93,-551.31,1.49,1.023,1.118,.31),
]
def smooth(t):
 a=np.clip(t,0.,1.);return a*a*(3.-2.*a)
def mix(a,b,w):return a+(b-a)*w[:,None]
def rot(q,o,x=0.,y=0.,z=0.):
 a,b=cos(x),sin(x);c,d=cos(y),sin(y);e,f=cos(z),sin(z)
 return (q-o)@np.array(((c*e,e*d*b-f*a,e*d*a+f*b),(c*f,f*d*b+e*a,f*d*a-e*b),(-d,c*b,c*a))).T+o
def vec(me):
 a=np.empty((len(me.vertices),3),'f');me.vertices.foreach_get('co',a.ravel());return a.astype(float)
def linear(animation):
 for layer in animation.action.layers:
  for strip in layer.strips:
   for bag in strip.channelbags:
    for fc in bag.fcurves:
     for k in fc.keyframe_points:k.interpolation='LINEAR'
def stance(ph,L):
 # rearward travel in body space exactly cancels the forward component of the
 # root translation. The swing is C1 and takes 43 percent of the cycle.
 rise=max(0.,(ph-.57)/.43)
 y=L*(ph-.285-smooth(rise))
 lift=.063*sin(pi*rise)**1.59*(1.17-.65*rise)
 tilt=.28*smooth((ph-.415)/.174)*(1.-smooth((ph-.614)/.249))-.076*(1.-smooth(ph/.085)+smooth((ph-.818)/.17))
 return y,lift,tilt
def binding(p,edges):
 # Determine leg membership from connected garment islands, including UV seams.
 # Instead of a sign test at the ankle, use each component below the crotch.
 x,y,z=p.T;h=z.max();z=z/h
 ids=np.unique(np.round(p,5),axis=0,return_inverse=True)[1].ravel()
 e=ids[edges]
 def labels(threshold):
  parent=np.arange(len(ids))
  a,b=e[z[edges].max(axis=1)<threshold].T
  # Iterative minimum label, with path compression.
  for _ in range(80):
   u,v=parent[a],parent[b]
   if (u==v).all():break
   np.minimum.at(parent,np.maximum(u,v),np.minimum(u,v))
   parent=parent[parent]
  parent=parent[parent]
  return parent[ids]
 def avg(vals,lab):
  return np.bincount(lab,vals)[lab]/np.bincount(lab)[lab]
 L=labels(.36)
 side=np.where(z<.36,np.sign(avg(x,L)),np.sign(x))
 A=labels(.667)
 lower=np.ones(len(ids));np.minimum.at(lower,A,z)
 ax=avg(abs(x),A)
 arm=((ax>.099*h)&(lower[A]>.35)&(z<.667)).astype(float)
 arm=np.where(z>.598,smooth((abs(x)-.078*h)/(.037*h))*smooth((.841-z)/.125),arm)
 if len(p) in (12768,12763):
  arm=smooth((abs(x+.019)-.142)/.045)*smooth((z-.364)/.054)*smooth((.835-z)/.141)
 side=(side+1.)*.5
 a,b=np.vstack((e,e[:,::-1])).T
 num=np.bincount(a,minlength=len(ids))[ids]
 def blur(v,count):
  for i in range(count):
   q=np.bincount(ids,v,minlength=len(ids))/np.maximum(1,np.bincount(ids,minlength=len(ids)))
   v=.32*v+.68*np.bincount(a,q[b],minlength=len(ids))[ids]/np.maximum(num,1)
  return v
 return blur(arm,13),blur(side,13)
class Rig:
 def __init__(self,p,e):
  x,y,z=p.T;self.p=p;h=z.max();self.h=h
  self.legs=[];self.arm,self.side=binding(p,e)
  # Work on welded vertices across split UV seams. Project stretched edges locally,
  # while locking the shoe last to preserve stance velocity and ground contact.
  _,self.index,self.ids=np.unique(np.round(p,5),axis=0,return_inverse=True,return_index=True)
  self.ids=self.ids.ravel()
  E=self.ids[e]
  self.i,self.j=E.T
  self.limit=np.maximum(.0015,np.linalg.norm(p[e[:,1]]-p[e[:,0]],axis=1))*1.62
  self.free=smooth((z[self.index]-.10)/.08)
  for sign in (-1,1):
   m=((self.side-.5)*sign>0)&(z<.105)
   sole=p[m];toe=sole.min(0);heel=sole.max(0)
   ankle=(toe+heel)*.5;ankle[2]=toe[2]+h*.061;ankle[1]+=.035
   shank=p[((self.side-.5)*sign>0)&(abs(z-.264*h)<.036)]
   knee=(shank.min(0)+shank.max(0))*.5
   pelvis=np.array((sign*.052*h,knee[1]*.16+.012,.516*h))
   self.legs.append((sign,ankle,knee,pelvis,m))
 def relax(self,q):
  w=q[self.index].copy()
  for k in range(11):
   d=w[self.i]-w[self.j]
   length=np.linalg.norm(d,axis=1)
   m=length>self.limit
   if not np.any(m):break
   a,b=self.i[m],self.j[m];idx=np.r_[a,b]
   delta=d[m]*(1-self.limit[m]/length[m])[:,None]
   weight=.72*self.free/np.maximum(np.bincount(idx,minlength=len(w)),1)
   for ax,r in enumerate(delta.T):
    w[:,ax]+=weight*np.bincount(idx,np.r_[-r,r],minlength=len(w))
  return q+(w-q[self.index])[self.ids]
 def pose(self,ph,L):
  p=self.p;h=self.h;x,y,z=p.T
  sway=.025*sin(tau*(ph-.051))
  hip=np.array((sway,-.018,-.004-.017*cos(2*tau*(ph-.018))))
  # Counter-rotation of shoulders, natural arm swing and cervical compensation.
  move=cos(tau*(ph-.035))

  sleeve=self.arm
  arm=p.copy()
  # In the two clothed scans, fingers are fused to the trousers or the bag.
  # Move the fingers with a short arc and transfer more yaw into the thorax.
  amplitude,offset,rest={12768:(.078,.02,.021),12763:(.092,.031,.024)}.get(len(p),(.186,.066,.046))
  for sign in (-1,1):
   pivot=(sign*.11*h,.0,.778*h)
   active=rot(p,pivot,sign*(amplitude*move+offset)+rest)
   arm=mix(arm,active,sleeve*(sign*x>.01))
  chest=rot(arm,(.0,0.,h*.534),.031,-.012*sin(tau*ph),.052*move)
  q=mix(arm,chest,smooth((z-h*.43)/(.27*h)))+hip
  q=mix(q,rot(q,(sway,-.018,h*.863),-.039,.006,-.051*move),smooth((z-h*.822)/(.086*h)))
  contacts=[]
  for sign,A,K,P,m in self.legs:
   t=(ph+(.5 if sign==-1 else 0.))%1
   path,lift,tilt=stance(t,L)
   # Neutralise the baked scan's staggered footprint without shearing the shoes.
   newA=np.array((.048*h*sign,path+.026,A[2]+lift))
   # Forefoot and heel pivots keep the respective contacts fixed through rollover.
   pivot=.159 if tilt>0 else -.083
   newA[1]+=pivot*(cos(tilt)-1.)-A[2]*sin(tilt)
   foot=rot(p,A,tilt)+newA-A
   newA[2]+=lift-foot[m,2].min()
   foot[:,2]+=lift-foot[m,2].min()
   newP=P+hip+np.array((0,-sign*.023*move,0))
   # Two-bone IK in sagittal plane. A small bend on full extension avoids locked knees.
   a,b=(.239*h,.231*h) if len(p)!=12624 else (.237*h,.229*h);d=newA-newP;length=np.linalg.norm(d);d/=length
   front=np.array((0.,-1.,0.));front-=d*np.dot(front,d);front/=np.linalg.norm(front)
   v=(a*a-b*b+length**2)/(2*length)
   # During support, limit apparent crouching introduced by the static scan.
   maxbend=.042+.048*sin(pi*min(1,t/.32))**2+.133*smooth((t-.385)/.235)
   maxbend*=1.-.807*smooth((t-.803)/.190)
   minbend=.044 if len(p)==12768 else .031
   newK=newP+v*d+max(minbend,min(maxbend,math.sqrt(max(0.,a*a-v*v))))*front
   def segment(first,second,newFirst,newSecond):
    # Skin in a local bone frame, endpoints mapped exactly with limited longitudinal compliance.
    def basis(u):
     along=u/np.linalg.norm(u);lateral=np.cross(along,(0,1,0));lateral/=np.linalg.norm(lateral)
     return np.stack([lateral,np.cross(along,lateral),u],axis=1)
    M=basis(newSecond-newFirst)@np.linalg.inv(basis(second-first))
    return (p-first)@M.T+newFirst
   shin=segment(K,A,newK,newA);thigh=segment(P,K,newP,newK)
   leg=mix(foot,shin,smooth((z-.047*h)/(.049*h)))
   leg=mix(leg,thigh,smooth((z-h*.213)/(.092*h)))
   upper=.461 if len(p)==12768 else .494
   w=(self.side if sign>0 else 1-self.side)*(1-smooth((z-.317*h)/((upper-.317)*h)))*(1-sleeve)
   if sign<0:common=q.copy()
   q+=w[:,None]*(leg-common)
   contacts.append((float(q[m,2].min()),t))
  return self.relax(q),contacts
def floor(ob,x,y,dx,dy,run):
 if ob.name.startswith('访客.0') or ob.name.startswith('访客 · 广场.003'):
  return .03995,0.
 if ob.name.startswith('访客 · 广场.009'):return .0448,0.
 if ob.name.startswith('教四'):return 10.297,0.
 # Canteen apron has a shallow metre-scale crossfall. Obtain it from the actual paving.
 import people24
 get=people24._floors()(x,y,ob.location.z)
 u=np.linspace(-run*.58,run*.58,27);z=np.array([get(x+dx*t,y+dy*t) for t in u])
 if np.min(z)<-100:return None
 a,c=np.polyfit(u,z,1)
 print('GRADE',ob.name,float(a),float(c),float(np.abs(z-c-u*a).max()),flush=True)
 if np.abs(z-c-u*a).max()>.013:return None
 return float(c)-.0015,float(a)
def setup(ob,d):
 _,first,last,mid,x,y,angle,speed,period,phase=d
 dx,dy=sin(angle),-cos(angle)
 g=floor(ob,x,y,dx,dy,(last-first)*speed/24.)
 if g is None:return {'skip':'ground break'}
 z,grade=g
 assert ob.data.shape_keys is None and not ob.animation_data and not ob.parent
 odata=ob.data;ob.data=odata.copy();ob.data.name='步行 · '+ob.name
 E=np.empty((len(ob.data.edges),2),np.int32);ob.data.edges.foreach_get("vertices",E.ravel())
 R=Rig(vec(ob.data),E);stride=speed*period/ob.scale.x
 ob.rotation_euler.z=angle;ob.rotation_euler.x=-math.atan(grade)
 for f in (first,last):
  u=(f-mid)*speed/24.
  ob.location=(x+dx*u,y+dy*u,z+grade*u)
  ob.keyframe_insert('location',frame=f)
 linear(ob.animation_data)
 ob.shape_key_add(name='原始站姿',from_mix=False)
 n=32
 start=first-phase*period*24
 maxcontact=0.;swing=0.
 for j in range(n):
  q,c=R.pose(j/n,stride)
  maxcontact=max(maxcontact,*[abs(a) for a,t in c if t<=.57]);swing=max(swing,*[a for a,t in c])
  k=ob.shape_key_add(name='步态 %02d'%j,from_mix=False)
  k.data.foreach_set('co',np.ascontiguousarray(q,dtype='f').ravel())
  for rep in range(-1,math.ceil((last-start)/(period*24))+2):
   frame=start+(rep+j/n)*24*period
   if frame<first-4 or frame>last+4:continue
   for off in (-1,0,1):
    k.value=float(off==0);k.keyframe_insert('value',frame=frame+off*24*period/n)
  k.value=0
 linear(ob.data.shape_keys.animation_data);ob.data.update()
 ob['步距周期']=[float(stride),float(period),float(grade)];ob['步行源网格']=odata.name
 return {'ground':z,'slope':grade,'stride_m':speed*period,'period':period,'max_contact_error':maxcontact,'lift':swing}
def apply():
 report={}
 for spec in WALKS:
  ob=D.objects[spec[0]]
  if '步距周期' not in ob:report[ob.name]=setup(ob,spec)
 return report

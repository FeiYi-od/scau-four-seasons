# SPDX-License-Identifier: GPL-3.0-only
"""Short walking paths for the two background figures in the Wushan plaza.
Each mesh is in local metres with feet at Z=0. Camera visibility is never changed."""
from studio import *
def smooth(q):
 u=np.clip(q,0,1);return u*u*(3-2*u)
def motion(group,base,path,period,offset):
 src=D.meshes.get('Mint · '+base)
 if src is None:raise ValueError(base)
 mesh=src.copy()
 p=np.empty((len(mesh.vertices),3),dtype=np.float32)
 mesh.vertices.foreach_get('co',p.ravel())
 # Remove the static pose offsets injected by campuslife.populate.
 order=sorted([a for a in D.meshes if a.name.startswith('Mint · ') and not a.name.endswith('.001')],key=lambda a:a.name)
 # Restore rest mesh from the same local source cache to keep ankle and knee axes unbiased.
 with D.libraries.load(str(root/'stage/pedestrians.blend')) as (left,right):right.meshes=['Mint · '+base]
 rest=right.meshes[0];assert len(rest.vertices)==len(p)
 rest.vertices.foreach_get('co',p.ravel());D.meshes.remove(rest)
 mesh.vertices.foreach_set('co',p.ravel());mesh.name='步行 · '+base;mesh.update()
 x,y,z=p.T;H=float(z.max())
 top=.505*H;foot=.052*H;knee=.279*H
 sh=.806*H;side=np.tanh(x*48)
 arms=smooth((np.abs(x)-.087*H)/(.045*H))*smooth((sh-z)/(.222*H))*smooth((z-.30*H)/(.088*H))
 hipmask=smooth((top-z)/(.125*H))
 thigh=np.clip((top-z)/(top-knee),0,1);shin=np.clip((knee-z)/(knee-foot),0,1)
 cap=np.clip((top-z)/(top-foot),0,1)
 stance=.57;stride=.585*H
 def cycle(t):
  t=t%1
  # Stance: motion of planted sole exactly counterbalances the travel of the root.
  if t<stance:return (t-stance*.5)*stride,0.
  u=(t-stance)/(1-stance)
  return (.5*stance+(1-stance)*u-(u*u*(3-2*u)))*stride,.092*(sin(pi*u)**1.28)
 ob=add('同行 · '+base,mesh,group,path,pi);ob.display_type='BOUNDS'
 ob.shape_key_add(name='Basis')
 count=12
 for j in range(count):
  t=j/count
  q=p.copy();L=(top-foot)*.5;bob=.036-.025*cos(tau*(2*t-.04))
  sway=.021*sin(tau*(t-.042))
  q[:,0]+=sway*(1-cap)+.024*smooth((z-.48*H)/(.45*H))*sin(tau*t)
  q[:,2]-=bob*(1-cap)
  for sign in (-1,1):
   d,lift=cycle(t+(0 if sign>0 else .5));T=.5*(1+side*sign)
   h=top-bob-foot-lift
   dist=hypot(h,d);bend=sqrt(max(0,L*L-(dist*.5)**2))
   dy=.5*d-bend*h/dist;dz=-.5*bob+.5*lift-bend*d/dist
   q[:,1]+=T*(dy*thigh+(d-dy)*shin-.56*d*arms)
   q[:,2]+=T*(lift*cap+(dz+.5*(bob-lift))*(thigh-shin)+arms*.028*sin(t*tau)**2)
  q[:,1]+=.023*np.sin(t*tau)*np.tanh(5*x)*smooth((z-.49*H)/(.27*H))-.024*smooth((z-.56*H)/(.45*H))
  key=ob.shape_key_add(name='步态 %02d'%j);key.data.foreach_set('co',q.ravel())
  for k in range(-2,13):
   frame=1+offset+period*(k+j/count)
   if frame< -period or frame>241+period:continue
   for t1,value in ((frame-period/count,0.),(frame,1.),(frame+period/count,0.)):
    key.value=value;key.keyframe_insert('value',frame=t1)
 for fr in (1,240):
  ob.location=V(path)+V((0,(fr-1)*stride/period,0));ob.keyframe_insert(data_path='location',frame=fr)
 for act in (ob.animation_data.action,mesh.shape_keys.animation_data.action):
  for l in act.layers:
   for s in l.strips:
    for bag in s.channelbags:
     for fc in bag.fcurves:
      for k in fc.keyframe_points:k.interpolation='LINEAR'
 ob['步距和周期']=[stride,period]
 return ob
def apply(common):
 group=D.collections['13　行人 · 可关闭']
 for o in list(group.objects):
  x,y,z=o.location
  if -502.58<x<-479.89 and -290<y<-228:o.location.z=.0403
  if -445<x<-435 and 209<y<227:o.location.z=.790
  if x< -812 and -217<y<-199:o.location.z=.016
 # Separate paths keep a step of lateral clearance from the flag and stationary visitors.
 for n,pos,cycle,offset in [('chinese-woman-in-casual-clothes',(-493.75,-271.5,.041),23.5,4.1),('chinese-man-in-casual-clothes',(-492.53,-272.2,.041),24.95,10.3)]:
  motion(group,n,pos,cycle,offset)
 # Municipal bollards bear an uneven, abraded granite plinth, with a small foot instead of point contact.
 g=section('路障 · 基座与压痕',common)
 mat=surface('路障脚 · 花岗石','concrete_tiles_02',.64,.56,.012)
 for i,o in enumerate([x for x in D.objects if x.name.startswith('圆形路障')]):
  ob=Batch();r=.116+.008*sin(15*i)
  ob.tube([V((0,0,z)) for z in (.038,.052,.066,.081)],[r+.008,r+.013,r,r-.006],25,0,.01)
  add('石球 · 压脚',ob.finish('倒角石脚',[mat]),g,(o.location.x,o.location.y,0))

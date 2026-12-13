# SPDX-License-Identifier: GPL-3.0-only
"""B12. One true 4-second travelling rack-focus take; J12 and C24 are unaffected."""
import bpy,math
from mathutils import Vector as V
D=bpy.data;key='B12 · 从花心到水面'
def ease(x):
 u=min(1,max(0,x));return u**3*(10+u*(-15+6*u))
def route(t):
 # The dolly moves parallel to the bank. Pan across the foreground into the open water.
 e=ease((t-.205)/.693)
 p=V((-460.847+t*.192,217.951+t*.086,.684-.066*ease(t)))
 near=V((-461.035+.045*t,218.82,.337))
 far=V((-460.96+.368*t,220.863,-.318))
 aim=(near-p).normalized().lerp((far-p).normalized(),e).normalized()
 q=aim.to_track_quat('-Z','Y')
 # Film-plane normal distance, with a pull in optical power, not in metres.
 a=(V((-461.0,218.822,.346))-p).dot(aim)
 b=(V((-460.92+.503*t,220.767,-.082))-p).dot(aim)
 u=ease((t-.322)/.408)
 focus=1./((1-u)/a+u/b)
 return p,q,focus
def apply():
 import takes
 if key in D.objects:return {'skipped':True}
 s=takes.set_take(12);old=s.camera
 c=old.copy();c.data=old.data.copy();c.animation_data_clear();c.data.animation_data_clear()
 c.name=key;c.data.name=key;old.users_collection[0].objects.link(c)
 c['取景参照']='宁荫湖 · 荷花与近处游禽的焦点交接'
 c.data.lens=61.5;c.data.dof.aperture_fstop=5.9;c.data.dof.focus_object=None
 c.data.sensor_width=36.;c.data.sensor_fit='HORIZONTAL';c.data.shift_x=0;c.data.shift_y=0;c.data.dof.use_dof=True
 c.rotation_mode='QUATERNION'
 samples=[];path=[]
 for f in range(19,119):
  p,q,d=route((f-21)/95)
  c.location=p;c.rotation_quaternion=q;c.data.dof.focus_distance=d
  c.keyframe_insert('location',frame=f);c.keyframe_insert('rotation_quaternion',frame=f)
  c.data.dof.keyframe_insert('focus_distance',frame=f)
  if f in [21,45,68,92,116]:samples.append([f,list(p),d])
  if 21<=f<=116:path.append(p)
 for a in (c.animation_data.action,c.data.animation_data.action):
  for l in a.layers:
   for strip in l.strips:
    for b in strip.channelbags:
     for fc in b.fcurves:
      for pt in fc.keyframe_points:pt.interpolation='LINEAR'
 s.frame_set(21)
 assert old!=c and old.data!=c.data and s.camera==old
 return dict(label=key,keys=samples,distance_m=sum((a-b).length for a,b in zip(path,path[1:])),lens_mm=c.data.lens)

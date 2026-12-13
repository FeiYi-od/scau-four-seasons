# SPDX-License-Identifier: GPL-3.0-only
"""The G cameras are independent practical options on the same timebase as J16-18."""
from pathlib import Path
import bpy,math,json
from mathutils import Vector as V
D=bpy.data;base=Path(__file__).resolve().parent
ref=json.loads((base/'fit28.json').read_text())['view']
x,y,z,azimuth,elevation,roll,fref=ref
a,b=map(math.radians,(azimuth,elevation))
axis=V((math.sin(a)*math.cos(b),math.cos(a)*math.cos(b),-math.sin(b)))
origin=V((x,y,z));aim=origin+axis*((z-13)/-axis.z)
def vcam(t,start,end,at1,at2,lens,shift=0,fstop=6.3):
 return V(start).lerp(V(end),t),V(at1).lerp(V(at2),t),lens,shift,fstop
def route(i,t):
 if i==1:
  # 7 s. Hand-measured roof vertices from the campus photograph. West -> east.
  s=t-83/167
  u=V((math.cos(a),-math.sin(a),0))
  p=origin+u*(34*s+5*s*s)+V((axis.x,axis.y,-.45))*52*s
  focus=aim+u*(s*10.8)+V((0,0,-1.5*s))
  return p,focus,fref*.958,0,7.1
 if i==2:return vcam(t,(46.61,-563.84,6.99),(51.64,-564.21,7.16),(96.13,-561.8,11.23),(100.15,-565.8,11.57),26,.033)
 if i==3:return vcam(t,(51.3,-558.64,1.66),(52.6,-557.79,1.69),(48.18,-544.21,3.05),(48.48,-544.21,3.08),21.4,.093)
 if i==4:return vcam(t,(54.55,-556.87,1.45),(53.13,-556.42,1.26),(52.38,-547.71,1.26),(52.08,-547.72,1.12),33.0,.012,4.8)
 if i==5:return vcam(t,(-53.8,-577.45,1.68),(-49.78,-577.54,1.70),(-27.22,-554,3.98),(-26.37,-554,4.28),34,.009)
 if i==6:return vcam(t,(-46.7,-576.01,1.59),(-42.43,-576.18,1.675),(-28.4,-554.45,3.53),(-27.41,-554.32,3.68),30.5,.026)
 if i==7:return vcam(t,(95.62,-552.15,1.8),(91.90,-551.43,1.77),(91.57,-544.88,9.90),(91.57,-544.88,9.86),42.5,.02,6.3)
 if i==8:return vcam(t,(53.19,-559.52,1.57),(54.06,-557.81,1.63),(47.45,-543.67,3.84),(48.95,-543.81,3.65),22.7,.043)
 if i==9:return vcam(t,(63.7,-554.13,1.65),(64.4,-551.38,1.69),(102.14,-544.08,9.49),(103.1,-543.48,9.55),25.5,.059)
labels=['西南斜航','二层跨街连廊','泳馆南口','西广场名牌','西侧沿街','从树下看泳馆','树伞灯环','沿阶入场','主馆西立面']
def original(i):return next(o for o in D.objects if o.name.startswith('J%02d · '%i))
def get(i):return next(o for o in D.objects if o.name.startswith('G%02d · '%i))
def direct(o,i,t):
 p,target,l,shift,stop=route(i,t)
 o.location=p;o.rotation_mode='QUATERNION';o.rotation_quaternion=(target-p).to_track_quat('-Z','Y')
 d=o.data;d.lens=l;d.shift_x=0;d.shift_y=shift;d.dof.focus_distance=(target-p).length
 d.dof.aperture_fstop=stop;d.dof.focus_object=None;d.dof.use_dof=True;d.sensor_fit='HORIZONTAL';d.sensor_width=36.
def setlinear(animation):
 for l in animation.action.layers:
  for s in l.strips:
   for bag in s.channelbags:
    for fc in bag.fcurves:
     for k in fc.keyframe_points:k.interpolation='LINEAR'
def animate(cam,i):
 first,last=cam['素材首帧'],cam['素材末帧']
 cam.animation_data_clear();cam.data.animation_data_clear()
 for f in range(first-2,last+3):
  direct(cam,i,(f-first)/(last-first))
  cam.keyframe_insert('location',frame=f);cam.keyframe_insert('rotation_quaternion',frame=f);cam.data.dof.keyframe_insert('focus_distance',frame=f)
 setlinear(cam.animation_data);setlinear(cam.data.animation_data)
 cam['取景参照']='G%02d · '%i+labels[i-1]
 return dict(guide=i,first=first,last=last,focal_mm=cam.data.lens,origin=list(route(i,0)[0]),end=list(route(i,1)[0]))
def add(i,collection=None,key=True):
 ref=original(16 if i==1 else 17 if i in [5,6] else 18)
 c=ref.copy();c.data=ref.data.copy();c.name='G%02d · '%i+labels[i-1];c.data.name=c.name
 (collection or ref.users_collection[0]).objects.link(c);c.animation_data_clear();c.data.animation_data_clear()
 c['曝光 EV']={1:1.06,2:1.09,3:1.22,4:1.23,5:1.07,6:1.12,7:1.91,8:1.26,9:1.55}[i]
 if key:return animate(c,i)
 direct(c,i,.5);return c

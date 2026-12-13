# SPDX-License-Identifier: GPL-3.0-only
"""Yuehan Road. Dolly from the inside edge of the west gate, parallel to the avenue."""
import bpy,math
from mathutils import Vector as V
import takes
from avenue24 import loc
def linear(action):
 for l in action.layers:
  for t in l.strips:
   for b in t.channelbags:
    for c in b.fcurves:
     for p in c.keyframe_points:p.interpolation='LINEAR'
def path(t,v):
 ease=.5-.5*math.cos(t*math.pi)
 if v==1:
  x=1.96-.879*t; y=-1.47+15.4*t; z=1.667+.21*ease
  c=loc(x,y,z);a=loc(-.78,y+27.,z+3.38+.45*t)
  return c,a,26.4
 if v==2:
  x=2.81-1.95*t;y=6.62+18.89*t;z=2.44+3.9*ease
  return loc(x,y,z),loc(-1.47,y+28,6.135+.928*t),28.4
 x=3.36-1.94*ease;y=12.+16.5*t;z=1.56+.16*t
 return loc(x,y,z),loc(-.27,y+28,4.34+1.32*ease),32.5
def apply(variant=1):
 s=takes.set_take(3);cam=s.camera
 cam.animation_data_clear();cam.data.animation_data_clear()
 cam.data.shift_x=0;cam.data.shift_y=0;cam.data.sensor_fit='HORIZONTAL';cam.data.sensor_width=36.
 cam.data.dof.aperture_fstop=6.3
 start=s.frame_start;end=s.frame_end
 for f in range(start-2,end+3):
  t=(f-start)/(end-start);p,a,l=path(t,variant);u=a-p
  cam.location=p;cam.rotation_euler=u.to_track_quat('-Z','Y').to_euler()
  cam.data.dof.focus_distance=u.length*.52;cam.data.lens=l
  for key in ['location','rotation_euler']:cam.keyframe_insert(key,frame=f)
  cam.data.dof.keyframe_insert('focus_distance',frame=f)
 linear(cam.animation_data.action);linear(cam.data.animation_data.action)
 s.frame_set(start);o=path(0,variant)[0];e=path(1,variant)[0]
 cam['镜头起讫']='粤汉路南端 · 西南门内侧至棕榈道'
 return {'start':list(o),'end':list(e),'distance':(e-o).length,'lens':l,'frames':[start,end],'route':variant}

# SPDX-License-Identifier: GPL-3.0-only
"""3D camera on a short track in the floor plane. Parameter space is 24 fps local scene time."""
from pathlib import Path
import sys,os,bpy,time,json,math
from mathutils import Vector as V
base=Path(__file__).resolve().parent
sys.path[:0]=[str(base),str(base.parent)]
from scoreboard import poses,shots,fps
from bench import setup
import panel24
D=bpy.data;up=V((0,0,1))
def light(s,src,d):
 panel24._exposure(s,src)
 s.view_settings.exposure+=d['ev']
 if d['id'] in (2,3):s.view_settings.exposure-=.17
def camera(s,d,create=True):
 key=d['station'];title,p,v,lens,dist,*_=poses[key]
 src=D.objects[title];light(s,src,d)
 c=src.copy();c.data=src.data.copy();c.name='J%02d · '%d['id']+d['title'];c.data.name=c.name
 c.animation_data_clear();c.data.animation_data_clear();c.constraints.clear()
 c.data.dof.focus_object=None;c.data.type='PERSP';c.data.clip_end=26000
 if key=='W01':
  # The original camera is an orthographic plan. Tilt a real perspective lens at a lower flight level.
  dist=2990.;c.data.lens=46.6
  v=(0,.40674,-.913545)
  p=V((12,93,4))-V(v)*dist
 if key=='W16':
  c.data.shift_x=.062
  p=V(p)+V((0,0,3.72))
  v=(V(poses[key][1])+V(v)*dist-V(p)).normalized()
 if key=='C23':c.data.lens=37
 if key=='C44':c.data.lens=93
 if key=='W90':c.data.shift_y=-.015
 s.collection.objects.link(c);s.camera=c
 forward=V(v);right=forward.cross(up).normalized();flat=up.cross(right)
 centre=V(p)+forward*dist;dx,dy,dz=d['travel'];span=right*dx+flat*dy+up*dz
 def pose(k):
  f=k/(d['count']-1)
  w=.69*f+.31*f*f*(3.-2*f)-.5
  move=span*w
  c.location=V(p)+move+right*(min(span.length*.041,9)*(.5-2*w*w))
  aim=centre+move*d['follow']
  delta=aim-c.location
  c.rotation_euler=delta.to_track_quat('-Z','Y').to_euler();c.data.dof.focus_distance=delta.length
  return c
 if create:
  # Pure translation + tracking, interpolate linearly between dense camera samples.
  for k in sorted(set(list(range(-2,d['count']+3,4))+[0,d['count']-1,d['count']+1])):
   pose(k)
   for field in ['location','rotation_euler']:c.keyframe_insert(data_path=field,frame=d['local']+k)
   c.data.keyframe_insert(data_path='dof.focus_distance',frame=d['local']+k)
  for data in (c,c.data):
   for ly in data.animation_data.action.layers:
    for st in ly.strips:
     for bag in st.channelbags:
      for fc in bag.fcurves:
       for pt in fc.keyframe_points:pt.interpolation='LINEAR'
 return c,pose
def prepare(s,mode,width,spp):
 setup(s,width,spp)
 # Move the small original sky animation to a second rotation node, preserving
 # the actual keyframes. The first rotation now holds the time-of-day preset.
 t=s.world.node_tree
 if t.animation_data and t.animation_data.action:
  for layer in t.animation_data.action.layers:
   for strip in layer.strips:
    for bag in strip.channelbags:
     for fc in bag.fcurves:
      if fc.data_path!='nodes["Mapping"].inputs[2].default_value':continue
      n=t.nodes['Mapping'];sun=t.nodes['五山 · 原天光'];offset=t.nodes.new('ShaderNodeMapping');offset.name='五山 · 云层微移';offset.location=n.location.x+180,n.location.y-310
      t.links.new(n.outputs[0],offset.inputs[0]);t.links.new(offset.outputs[0],sun.inputs[0])
      v=fc.keyframe_points[0].co.y
      s.world['五山_基准角度']=v
      for pt in fc.keyframe_points:
       pt.co.y-=v;pt.handle_left.y-=v;pt.handle_right.y-=v
      fc.data_path=offset.inputs[2].path_from_id('default_value');fc.update()
 for ob in s.objects:
  if ob.name.startswith('湖上风 · '):
   for md in ob.modifiers:
    if md.type=='NODES':md.show_viewport=False;md.show_render=False
 if mode=='scout':
  s.cycles.max_bounces=3;s.cycles.diffuse_bounces=1;s.cycles.transparent_max_bounces=5
 else:
  s.cycles.max_bounces=5;s.cycles.diffuse_bounces=2;s.cycles.glossy_bounces=3;s.cycles.transparent_max_bounces=8;s.cycles.volume_bounces=1
  s.render.use_motion_blur=True;s.render.motion_blur_shutter=.42
def shoot(mode,ids,width,spp,order):
 active=set()
 for i in ids:
  d=shots[i];s=D.scenes['春夏秋冬'[d['season']]+' · 五山']
  if bpy.context.window.scene!=s:bpy.context.window.scene=s
  if s.name not in active:
   prepare(s,mode,width,spp);active.add(s.name)
  if i in (2,3) and (base/'busmotion.py').is_file() and 'bus' not in active:
   import busmotion
   busmotion.animate(s,5,160);active.add('bus')
  c,pose=camera(s,d,mode!='scout')
  local='ningyin' if i in [12,13,14] else 'hongze' if i in [39,40,41] else '-'
  for ob in s.objects:
   if ob.name.startswith('湖上风 · '):
    for md in ob.modifiers:
     if md.type=='NODES':md.show_render=local in ob.name
  folder=base/mode/('%02d'%i);folder.mkdir(exist_ok=True,parents=True)
  n=d['count'];middle=(n-1)//2
  orderlist={'mid':[middle],'edges':[0,n-1],'all':list(range(n)),'check':[0,middle,n-1]}
  which=orderlist[order] if order in orderlist else [int(z) for z in order.split(',')]
  for k in which:
   f=folder/('%04d.png'%(k+1))
   if f.exists():
    with f.open('rb') as fp:
     header=fp.read(24);fp.seek(-8,2);end=fp.read(4)
    if end==b'IEND' and int.from_bytes(header[16:20],'big')==width:continue
    raise RuntimeError('Check file '+str(f))
   st=time.time()
   s.frame_set(d['local']+k)
   if mode=='scout':pose(k)
   tmp=f.with_name('.tmp'+f.name)
   s.render.filepath=str(tmp)
   print('FRAME',time.ctime(),mode,i,k+1,d['title'],s.frame_current,round(s.view_settings.exposure,2),flush=True)
   bpy.ops.render.render(write_still=True,scene=s.name)
   os.replace(tmp,f)
   print('DONE',i,k+1,round(time.time()-st,3),flush=True)
if __name__=='__main__':
 mode,ids,width,spp,order=sys.argv[sys.argv.index('--')+1:]
 shoot(mode,[int(k) for k in ids.split(',')],int(width),int(spp),order)

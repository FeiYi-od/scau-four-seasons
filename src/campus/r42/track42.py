# SPDX-License-Identifier: GPL-3.0-only
"""Bake editable dolly paths in a new scene sharing R41 meshes. All moves in metres."""
import sys,os,bpy,time,json,math
from pathlib import Path
from mathutils import Vector as V
from types import SimpleNamespace
home=Path(__file__).resolve().parent
sys.path.insert(0,str(home))
sys.dont_write_bytecode=True
import move
keys=['L3','C6','T7','G1']
title=['草海 · 节气广场','教三 · 东圆廊','三角市 · 街角','绿榕园 · 檐下金字']
scene_name='00 · 从草海到绿榕园 · 运镜'
def camera_name(k):return 'R42 · '+k+' '+title[keys.index(k)]
def make(out):
 assert not out.exists()
 old=move.sc
 sc=bpy.data.scenes.new(scene_name)
 for c in old.collection.children:sc.collection.children.link(c)
 for o in old.collection.objects:sc.collection.objects.link(o)
 col=bpy.data.collections.new('R42 · 步行摄影机');sc.collection.children.link(col)
 sc.world=old.world;sc.unit_settings.system='METRIC'
 sc.render.engine='CYCLES';sc.render.filepath='//R42/';sc.render.fps=24;sc.render.fps_base=1
 sc.render.resolution_percentage=100;sc.render.resolution_x=1920;sc.render.resolution_y=1080
 sc.render.image_settings.file_format='PNG';sc.render.image_settings.color_mode='RGB';sc.render.use_motion_blur=False
 sc.cycles.samples=7; sc.cycles.max_bounces=4;sc.cycles.diffuse_bounces=2;sc.cycles.glossy_bounces=3;sc.cycles.device='GPU'
 sc.cycles.use_denoising=True;sc.cycles.seed=7307;sc.cycles.use_animated_seed=False;sc.cycles.use_adaptive_sampling=False
 sc.cycles.filter_width=1.39;sc.view_settings.view_transform='AgX';sc.view_settings.look='AgX - Medium High Contrast'
 sc.frame_start=1;sc.frame_end=192
 for j,k in enumerate(keys):
  d=bpy.data.objects['R41 · '+k].data.copy();d.dof.aperture_fstop=8
  o=bpy.data.objects.new(camera_name(k),d);col.objects.link(o);o.rotation_mode='QUATERNION'
  first=1+j*48;sc.timeline_markers.new(title[j],frame=first).camera=o
  for i in range(48):
   a,b,l,ev=move.pose(k,i/47);d.lens=l
   o.location=a;o.rotation_quaternion=(b-a).to_track_quat('-Z','Y')
   o.keyframe_insert('location',frame=first+i);o.keyframe_insert('rotation_quaternion',frame=first+i)
   d.dof.focus_distance=(b-a).length;d.keyframe_insert('dof.focus_distance',frame=first+i)
   sc.view_settings.exposure=ev;sc.keyframe_insert('view_settings.exposure',frame=first+i)
  o['曝光 EV']=ev;o['天光角度']=2.0298178196;o['素材首帧']=60;o['素材末帧']=60;o['启用水域']='无水'
 bpy.context.window.scene=sc
 sc.frame_set(1);sc.camera=bpy.data.objects[camera_name(keys[0])]
 for a in bpy.context.screen.areas:
  if a.type=='VIEW_3D':
   a.spaces.active.region_3d.view_perspective='CAMERA';a.spaces.active.overlay.show_overlays=False
 note=bpy.data.texts.new('R42 · 摄影机说明');note.use_fake_user=True
 note.write('四处外景连续补镜 · 192 帧 · 24 fps。1–48 竹铭草海，49–96 教三，97–144 三角市，145–192 绿榕园。每台相机都有位置、朝向和对焦曲线。\n渲染版使用固定第 60 帧的环境姿态进行摄像机运镜，工程仍保留原四季风场和物件动画。\n')
 bpy.context.preferences.filepaths.save_version=0
 assert 'FINISHED' in bpy.ops.wm.save_as_mainfile(filepath=str(out),compress=True)
 print('TRACKFILE',str(out),out.stat().st_size,flush=True)
def check():
 s=bpy.data.scenes[scene_name];bpy.context.window.scene=s
 for j,k in enumerate(keys):
  for i in (0,16,25,47):
   s.frame_set(48*j+i+1);cam=s.camera;a,b,l,ev=move.pose(k,i/47)
   assert cam.name==camera_name(k) and (cam.location-a).length<.001 and abs(s.view_settings.exposure-ev)<.001
   assert (cam.rotation_quaternion@V((0,0,-1))).dot((b-a).normalized())>.99999
 assert not bpy.data.libraries
 print('CAMERA CHECK OK',flush=True)
def render(out):
 s=bpy.data.scenes[scene_name];bpy.context.window.scene=s
 move.keys=keys
 # Freeze the R41 environment at the stills' time. Keep all four native camera actions.
 s.frame_set(60)
 for ids in (bpy.data.objects,bpy.data.shape_keys,bpy.data.materials,bpy.data.node_groups):
  for o in ids:
   if not o.name.startswith('R42 · ') and o.animation_data and o.animation_data.action:
    o.animation_data.action=None
 for m in s.timeline_markers:m.camera=None
 s.animation_data_clear()
 b=move.base;move.metal.select_gpu();b.cull=move.isolate
 find=lambda k:bpy.data.objects[camera_name(k)]
 b.camera=lambda i:(s,find('G1'))
 with b.setup(28,SimpleNamespace(width=1920,spp=7)) as (_,old):
  s.render.use_motion_blur=False;s.render.use_persistent_data=True
  c=s.cycles;c.use_animated_seed=False;c.use_adaptive_sampling=False;c.max_bounces=4;c.glossy_bounces=3;c.diffuse_bounces=2;c.transparent_max_bounces=7;c.filter_width=1.39;c.denoising_use_gpu=bpy.context.preferences.addons['cycles'].preferences.has_oidn_gpu_devices()
  s.render.image_settings.compression=10
  for k in ('T7','C6','L3','G1'):
   j=keys.index(k)
   folder=out/k;folder.mkdir(exist_ok=True,parents=True)
   end=48*(j+1);first=end-47
   for n in range(first,end+1):
    p=folder/('%04d.png'%n)
    if not p.is_file():break
    b.png_hash(p,1920)
    first+=1
   if first>end:continue
   s.camera=find(k);s.view_settings.exposure=s.camera['曝光 EV'];s.frame_start=first;s.frame_end=end;s.frame_step=1
   s.frame_set(first);s.render.filepath=str(folder/'####.png')
   print('TRACK',k,first,end,flush=True)
   assert 'FINISHED' in bpy.ops.render.render(animation=True,scene=s.name)
   for n in range(end-47,end+1):b.png_hash(folder/('%04d.png'%n),1920)
   print('DONE',k,flush=True)
if __name__=='__main__':
 mode,out=sys.argv[sys.argv.index('--')+1:]
 if mode=='make':make(Path(out).resolve())
 elif mode=='render':check();render(Path(out).resolve())
 else:check()

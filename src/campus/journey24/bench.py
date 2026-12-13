# SPDX-License-Identifier: GPL-3.0-only
from pathlib import Path
import sys,os,bpy,time
from mathutils import Vector as V
root=Path(__file__).resolve().parent.parent;sys.path.insert(0,str(root))
import panel24
D=bpy.data
def optimize(s,kind):
 for ob in s.objects:
  if ob.name.startswith('湖上风 · '):
   for md in ob.modifiers:
    if md.type=='NODES':md.show_render=kind in ob.name and kind!='off'
 if kind=='off':
  # hold static trees for benchmark
  for ob in list(s.objects):
   if ob.animation_data:ob.animation_data_clear()
  for data in [D.node_groups,D.shape_keys]:
   for d in data:
    if d.animation_data:d.animation_data_clear()
  for d in D.materials:
   if d.node_tree and d.node_tree.animation_data:d.node_tree.animation_data_clear()
 if s.world.node_tree.animation_data:s.world.node_tree.animation_data_clear()
def setup(s,width,spp):
 p=bpy.context.preferences.addons['cycles'].preferences;p.compute_device_type='METAL';p.refresh_devices()
 for d in p.devices:d.use=d.type=='METAL'
 s.cycles.device='GPU'
 r=s.render;c=s.cycles
 r.resolution_x=width;r.resolution_y=width*9//16;r.resolution_percentage=100;r.fps=24;r.fps_base=1
 r.image_settings.file_format='PNG';r.image_settings.color_depth='8';r.image_settings.color_mode='RGB';r.image_settings.compression=10
 r.use_persistent_data=True;r.use_motion_blur=False
 c.max_bounces=3;c.diffuse_bounces=1;c.glossy_bounces=2;c.transmission_bounces=3;c.transparent_max_bounces=6;c.volume_bounces=0
 c.use_animated_seed=False;c.seed=7307
 c.samples=spp;c.use_denoising=True;c.adaptive_threshold=.085;c.adaptive_min_samples=min(4,spp)
 s.world.cycles.sample_map_resolution=1024
if __name__=='__main__':
 ss=D.scenes['春 · 五山'];bpy.context.window.scene=ss;optimize(ss,'off')
 setup(ss,int(os.getenv('W',1024)),int(os.getenv('SPP',5)))
 for i in [75,3]:
  ob=next(o for o in ss.objects if o.name.startswith('W%02d ·'%i));ss.camera=ob;panel24._exposure(ss,ob)
  pos=ob.location.copy();right=ob.rotation_euler.to_quaternion()@V((1,0,0))
  for f in [1,2,3]:
   t=time.time()
   ss.frame_set(f);ob.location=pos+right*((f-2)*(.6 if i==75 else 16.))
   ss.render.filepath=str(root/f'journey24/tests/{i}_{f}.png')
   print('EXPOSE',time.ctime(),f,ss.world.node_tree.nodes['Mapping'].inputs[2].default_value.z,flush=True)
   bpy.ops.render.render(write_still=True,scene=ss.name)
   print('DONE',i,f,round(time.time()-t,3),flush=True)

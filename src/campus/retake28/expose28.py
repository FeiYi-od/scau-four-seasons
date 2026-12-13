# SPDX-License-Identifier: GPL-3.0-only
"""Render original cameras or frame offsets in a saved J take. No reprojection."""
import bpy,sys,time,json,os
from pathlib import Path
base=Path(__file__).resolve().parent;root=base.parent;sys.path[:0]=[str(base),str(root/'journey24'),str(root)]
import takes,panel24
from scoreboard import shots
D=bpy.data;pref=bpy.context.preferences.addons['cycles'].preferences
pref.compute_device_type='METAL';pref.refresh_devices()
for dev in pref.devices:dev.use=dev.type=='METAL'
assert any(dev.use for dev in pref.devices)
run=base/'work'/os.getenv('PROBE_SET','a');run.mkdir(exist_ok=True,parents=True)
for spec in os.getenv('FRAMES','16,17,18').split(','):
 args=spec.split(':');code=args[0]
 W=int(args[2]) if len(args)>2 else int(os.getenv('WIDTH','1440'))
 samples=int(args[3]) if len(args)>3 else int(os.getenv('SAMPLES','12'))
 if code.startswith('G'):
  from optics28 import get
  g=int(code[1:])
  sc=takes.set_take(16 if g==1 else 17 if g in(5,6) else 18)
  cam=sc.camera=get(g)
  sc.view_settings.exposure=cam['曝光 EV']
  sc.world.node_tree.nodes['Mapping'].inputs[2].default_value.z=cam['天光角度']
  count=sc.frame_end-sc.frame_start+1
  k=int(args[1])%count if len(args)>1 and args[1] else (count-1)//2
  f=sc.frame_start+k;name=f'{code}-{k+1:04d}'
 elif code=='B12':
  sc=takes.set_take(12);cam=sc.camera=D.objects['B12 · 从花心到水面']
  k=int(args[1])%96;f=21+k;name='B12-%04d'%(k+1)
 elif code.startswith('C'):
  j=int(code[1]);sc=takes.set_take((5,13,22,41)[j-1]);cam=sc.camera=D.objects[code];panel24._exposure(sc,cam)
  f=int(args[1]) if len(args)>1 else 107;name=code+'-%04d'%f
 else:
  i=int(code);d=shots[i];k=int(args[1])%d['count'] if len(args)>1 and args[1] else (d['count']-1)//2
  f=d['local']+k;name=f'J{i:02d}-{k+1:04d}';sc=takes.set_take(i);cam=sc.camera
  assert abs(sc.world.node_tree.nodes['Mapping'].inputs[2].default_value.z-cam['天光角度'])<.0002
 p=run/(name+'.png')
 if p.exists():continue
 sc.frame_set(f);t=time.time();r=sc.render;c=sc.cycles
 print('SHOT',name,cam.name,f,'EV',sc.view_settings.exposure,W,samples,time.ctime(),flush=True)
 r.resolution_x=W;r.resolution_y=W*9//16;r.resolution_percentage=100
 c.device='GPU';c.samples=samples;c.adaptive_min_samples=min(6,samples);c.use_animated_seed=False;c.seed=7307
 c.adaptive_threshold=.059 if samples<20 else .024;c.use_denoising=True
 r.use_motion_blur=os.getenv('BLUR','0')=='1' or W>=1920;r.motion_blur_shutter=.42
 r.use_persistent_data=True
 r.image_settings.color_depth='16' if W>=3840 else '8'
 r.image_settings.file_format='PNG';r.image_settings.compression=12;r.filepath=str(p.with_name('.part'+p.name))
 bpy.ops.render.render(write_still=True,scene=sc.name)
 os.replace(r.filepath,p);print('DONE',name,round(time.time()-t,2),flush=True)

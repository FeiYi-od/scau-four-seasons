# SPDX-License-Identifier: GPL-3.0-only
"""Render any list of named Wushan cameras from the packed campus edition."""
import os,sys,bpy as b,json,time,pathlib
from pathlib import Path
root=Path(__file__).resolve().parent
sys.path.insert(0,str(root))
import panel24
D=b.data;out=root/'renders'/os.getenv('TAKE','A');out.mkdir(exist_ok=True,parents=True)
metal=False
if not os.getenv('CPU'):
 try:
  prefs=b.context.preferences.addons['cycles'].preferences;prefs.compute_device_type='METAL';prefs.refresh_devices()
  for dev in prefs.devices:dev.use=dev.type=='METAL'
  metal=any(d.use for d in prefs.devices)
 except Exception as e:print(e)
print('METAL',metal,flush=True)
for spec in os.getenv('SHOTS','1,3,6,8,18,26,24,10,11,15,34,31').split(','):
 key,*rest=spec.split('-');j=(int(key[1])-1) if key.startswith('C') else int(rest[0]) if rest else 0
 scene=D.scenes['春夏秋冬'[j]+' · 五山']
 if b.context.window.scene!=scene:b.context.window.scene=scene
 scene.cycles.device='GPU' if metal else 'CPU'
 scene.cycles.samples=int(os.getenv('SPP','6'));scene.cycles.use_denoising=True
 scene.render.use_persistent_data=True;scene.render.resolution_x=int(os.getenv('W','1280'));scene.render.resolution_y=scene.render.resolution_x*9//16
 target='W'+key.zfill(2) if key.isdigit() else key;scene.camera=D.objects[target] if target.startswith('C') else next(o for o in D.objects if o.name.startswith(target+' ·'))
 panel24._exposure(scene,scene.camera)
 print('SKY',round(scene.world.node_tree.nodes['Mapping'].inputs[2].default_value.z,6),round(scene.view_settings.exposure,3),flush=True)
 frame=int(rest[1]) if len(rest)>1 else 1
 if scene.frame_current!=frame:scene.frame_set(frame)
 scene.render.filepath=str(out/(target+'-'+str(j)+('_'+rest[1] if len(rest)>1 else '')+'.png'))
 print('SHOT',scene.name,scene.camera.name,scene.frame_current,len(scene.objects),time.ctime(),flush=True)
 b.ops.render.render(write_still=True,scene=scene.name)

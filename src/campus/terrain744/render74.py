# SPDX-License-Identifier: GPL-3.0-only
"""Render real perspective cameras from the packed file. No compositing, no camera roll."""
import bpy as b,os,sys,json,math,numpy as np,time
from pathlib import Path
from mathutils import Vector
F=Path(os.environ['T']);D=b.data
folder=F/'look'/os.getenv('JOB','try');folder.mkdir(parents=True,exist_ok=True)
print('project_data',[(a.name,len(a.timeline_markers))for a in D.scenes],len(D.objects),[n.name for n in D.texts if 'R74'in n.name],D.objects.get('教学科研楼 ｜ 1065818658').delta_location[:],len([o for o in D.objects if 'R74'in o.keys()]),flush=True)
before=os.getenv('ORIG')=='1'
shots=os.getenv('SHOTS','west,east,south,yue,zijing').split(',')
views=json.loads((F/'model/views.json').read_text())
S=D.scenes[os.getenv('SEASON','春')+' · 五山']
b.context.window.scene=S
S.frame_set(154 if S.name.startswith('春')else S.frame_start)
b.context.view_layer.update()
def cfg():
 global W
 gpu=False
 try:
  p=b.context.preferences.addons['cycles'].preferences;p.compute_device_type='METAL';p.refresh_devices()
  for dev in p.devices:dev.use=dev.type=='METAL'and not bool(os.getenv('CPU'))
  gpu=any(q.use for q in p.devices)
 except Exception as error:print(error)
 print('METAL',gpu,flush=True)
 S.render.engine='CYCLES';S.cycles.device='GPU' if gpu else 'CPU'
 S.cycles.samples=int(os.getenv('SPP',8))
 S.cycles.use_adaptive_sampling=False
 S.cycles.use_denoising=True;S.cycles.max_bounces=7;S.cycles.diffuse_bounces=3
 S.cycles.transparent_max_bounces=12;S.cycles.volume_bounces=1
 S.cycles.glossy_bounces=3;S.cycles.transmission_bounces=5
 S.cycles.sample_clamp_indirect=6.
 S.render.use_persistent_data=True;S.render.use_motion_blur=False;S.render.film_transparent=False
 S.render.use_border=False;S.render.use_crop_to_border=False;S.render.use_sequencer=False;S.render.use_compositing=False
 S.render.image_settings.file_format='PNG';S.render.image_settings.color_mode='RGB';S.render.image_settings.color_depth='8'
 W=int(os.getenv('SIZE','800'));S.render.resolution_x=W;S.render.resolution_y=int(W*9/16);S.render.resolution_percentage=100
 if os.getenv('ROLL')=='1':S.render.fps=24
 S.render.image_settings.color_depth=os.getenv('BITS','8')
 print(S.name,S.world.name,S.view_settings.view_transform,S.view_settings.look,S.view_settings.exposure,'objects',len(S.objects),flush=True)
if not os.getenv('FULL'):
 exec((F/'viewset.py').read_text(),globals())
def render():
 cfg()
 c=b.data.cameras.new('R74 · 现场走查')
 cam=b.data.objects.new('R74 / 单机位巡看',c);S.collection.objects.link(cam);S.camera=cam
 for key in shots:
  name,(x,y),zz,vec,lens=views[key]
  h=zz[0 if before else 1]
  c.sensor_width=36.;c.lens=lens;c.clip_start=.048;c.clip_end=32000;c.dof.use_dof=False
  cam.location=(x,y,h);cam.rotation_euler=Vector(vec).to_track_quat('-Z','Y').to_euler()
  S.camera=cam
  ex=dict(drivegate=1.6,driveout=1.98,downhill=1.64,barrel=2.22,west=2.05,east=1.56,lower=1.10,lane=1.32,gate=1.3,tunnel=2.36,class5=2.26,
          south=1.94,court=1.14,links=.69,zijing=.74,climb=1.65,gym=1.33,yue=2.04,fifth=.67,fiveentry=.85,decksteps=2.09,hallnorth=1.35,northramp=1.50)
  ex.update(housinga=2.78,healb=1.19,yuana=1.3,instb=1.44,educa=1.54,educb=1.43,gardenb=2.42,enga=2.6,engb=2.52,resourcea=2.36,collegea=1.35)
  S.view_settings.exposure=float(os.environ.get('EXP',ex.get(key,1.0 if h>60 else 1.28)))
  S.render.filepath=str(folder/(key+'.png'))
  print('BEGIN',key,round(h,2),time.ctime(),flush=True);t=time.time()
  b.ops.render.render(write_still=True,scene=S.name)
  if not Path(S.render.filepath).exists():raise RuntimeError('cancelled')
  print('FINISHED',key,round(time.time()-t,2),flush=True)
render()

# SPDX-License-Identifier: GPL-3.0-only
import bpy as b, sys,pathlib,os,time
sys.path.insert(0,str(pathlib.Path(__file__).resolve().parent))
from climate import *
opts=sys.argv[sys.argv.index('--')+1:]
name,w,samples,*shots=opts
out=root/'out'/name;out.mkdir(exist_ok=True,parents=True)
metal=gpu();print('Metal',metal,flush=True)
for n in shots or [f'{i}{j}' for i in range(1,5) for j in range(1,5)]:
 i,j=int(n[0])-1,int(n[1])-1
 s=D.scenes[LABELS[i]];b.context.window.scene=s
 cam=D.objects.get('C'+n)
 s.camera=cam;s.frame_set(int(os.getenv('FRAME','1')));s.render.resolution_x=int(w);s.render.resolution_y=round(int(w)*9/16);s.render.resolution_percentage=100;s.cycles.samples=int(samples)
 s.render.use_motion_blur=int(w)>=1920;s.render.use_persistent_data=True
 s.cycles.device='GPU' if metal else 'CPU'
 if int(w)<1800:s.cycles.max_bounces=5;s.cycles.diffuse_bounces=2;s.cycles.adaptive_threshold=.06;s.render.image_settings.color_depth='8'
 s.render.filepath=str(out/(n+'.png'))
 print('RENDER',n,time.ctime(),cam.location[:],flush=True);b.ops.render.render(write_still=True,scene=s.name)
 print('COMPLETE',n,time.ctime(),flush=True)

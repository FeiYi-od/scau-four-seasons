# SPDX-License-Identifier: GPL-3.0-only
"""Perspective camera dolly. Cycles native frames in the R41 master scene, no screen projection."""
import bpy,sys,json,time,math,os
from pathlib import Path
from mathutils import Vector as V
import numpy as np
from types import SimpleNamespace
HOME=Path(__file__).resolve().parent
sys.path[:0]=[str(HOME.parent/'colab31/sharp'),str(HOME.parent/'colab31/gpu'),str(HOME.parent/'r41')]
sys.dont_write_bytecode=True
import metal,clarity_render as base,scene41
metal.bpy=base.bpy=bpy
route={'L3':(1.55,1.69,.09,.32),'C6':(1.49,.77,.115,.20),'T7':(1.96,.51,.04,.29),'G1':(.76,.36,.105,.11),'G7':(1.35,.59,.04,.14),'L2':(1.85,1.46,.09,.27)}
sc=bpy.data.scenes['00 · 教三到绿榕园 · 机位复核']
def pose(k,t):
 a,b,l,ev=scene41.cams[k];direction=V(b)-V(a)
 look=direction.normalized();h=V((look.x,look.y,0)).normalized();u=V((0,0,1));rt=h.cross(u)
 dl,df,dz,pan=route[k]
 f=.72*t+.28*(3*t*t-2*t*t*t)-.5
 start=V(a)+rt*dl*f+h*df*f+u*dz*f
 target=V(b)+rt*dl*f*pan
 return start, target, l,ev
def isolate(scene,pad,hidden):
 # One radius per site covering the entire camera run. Keep distant architecture in skyline.
 actors=[pose(k,.5)[0] for k in keys]
 seen=set()
 for o in scene.objects:
  if o.hide_render or o.type in ('LIGHT','CAMERA') or o.name.startswith(('母株','五山地貌','天河 · 空气')):continue
  off=False
  if o.type=='MESH' and o.modifiers and not len(o.data.polygons) and len(o.data.vertices):
   m=o.data
   if m in seen or len(m.edges):continue
   seen.add(m)
   v=np.empty((len(m.vertices),3),'f');m.vertices.foreach_get('co',v.ravel());t=np.asarray(o.matrix_world);w=v@t[:3,:3].T+t[:3,3]
   clip=np.ones(len(v),bool)
   for a in actors:clip&=((w[:,0]-a.x)**2+(w[:,1]-a.y)**2>158**2)
   if clip.all():off=True
   elif clip.any():
    import bmesh
    bm=bmesh.new();bm.from_mesh(m);bm.verts.ensure_lookup_table();bmesh.ops.delete(bm,geom=[bm.verts[int(i)] for i in np.where(clip)[0]],context='VERTS');bm.to_mesh(m);bm.free();m.update()
  elif o.type=='MESH':
   p=V(o.bound_box[0]);q=V(o.bound_box[6]);r=(o.matrix_world.to_3x3()@(p-q)).length*.5;c=o.matrix_world@((p+q)*.5)
   off=all(math.hypot(c.x-a.x,c.y-a.y)>r+(322 if r>11 else 146) for a in actors)
  elif o.type=='EMPTY' and o.instance_type=='COLLECTION':
   c=o.matrix_world.translation;off=all(math.hypot(c.x-a.x,c.y-a.y)>177 for a in actors)
  if off and not o.animation_data:o.hide_render=True;hidden.append(o)
def shoot():
 metal.select_gpu()
 for m in sc.timeline_markers:m.camera=None
 sc.animation_data_clear()
 base.cull=isolate
 def get(k):return bpy.data.objects['R41 · '+k]
 base.camera=lambda _:(sc,get(keys[0]))
 with base.setup(28,SimpleNamespace(width=W,spp=spp)) as (s,cam):
  s.render.use_motion_blur=False;s.render.use_persistent_data=True
  c=s.cycles;c.use_animated_seed=False;c.use_adaptive_sampling=False;c.max_bounces=4;c.glossy_bounces=3;c.diffuse_bounces=2;c.transparent_max_bounces=7;c.filter_width=1.39;c.denoising_use_gpu=bpy.context.preferences.addons['cycles'].preferences.has_oidn_gpu_devices()
  s.render.image_settings.compression=10
  for k in keys:
   o=get(k);s.camera=o
   folder=out/k;folder.mkdir(exist_ok=True,parents=True)
   meta=dict(scene=s.name,name=k,steps=steps,render_width=W,samples=spp,camera_move=route[k],frame=60)
   m=folder/'shot.json';encoded=json.dumps(meta)
   if m.exists():assert m.read_text()==encoded
   else:m.write_text(encoded)
   for i in range(steps):
    if (out/'HOLD').exists():return
    path=folder/('%04d.png'%(i+1))
    if path.exists():base.png_hash(path,W);continue
    t=time.monotonic();a,b,l,ev=pose(k,i/(steps-1));o.location=a;o.rotation_euler=(b-a).to_track_quat('-Z','Y').to_euler();o.data.lens=l;o.data.dof.focus_distance=(b-a).length
    s.view_settings.exposure=ev;s.render.filepath=str(folder/'draft.png')
    assert 'FINISHED' in bpy.ops.render.render(write_still=True,scene=s.name)
    os.replace(s.render.filepath,path)
    print('FRAME',k,i+1,round(time.monotonic()-t,2),flush=True)
    if limit>0 and i+1>=limit:break
if __name__=='__main__':
 folder,W,spp,steps,limit,*keys=sys.argv[sys.argv.index('--')+1:]
 W,spp,steps,limit=map(int,(W,spp,steps,limit));out=HOME/folder;shoot()

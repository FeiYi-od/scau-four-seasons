# SPDX-License-Identifier: GPL-3.0-only
"""Assembly / unmodified source file, independent revisions. Run from newcampus."""
import bpy,sys,json,os,math,hashlib,time
from pathlib import Path
from mathutils import Vector as V
h=Path(__file__).resolve().parent
sys.path[:0]=[str(h),str(h.parent/'colab31/gpu'),str(h.parent/'colab31/sharp')]
sys.dont_write_bytecode=True
# camera, aim, full-frame focal length, exposure in EV
cams={
 'G0':((-386.5,-95.7,10.73),(-366.4,-109.35,17.5),26,1.30),
 'G1':((-372.1,-94.1,10.88),(-370.1,-102.25,16.54),23,1.33),
 'G2':((-385,-117,9.08),(-372.8,-120,16.1),19,1.28),
 'G3':((-415,-192,61),(-357.2,-119,20),39,1.10),
 'G4':((-377.14,-97.6,10.96),(-370.7,-103.2,14.99),32,1.07),
 'T0':((-382,-151,48),(-321,-61,15.8),54,1.26),
 'T1':((-369,-84,12.35),(-337.8,-75,15.2),33,1.3),
 'T2':((-351.4,-83.5,13.1),(-335.5,-80.5,16.1),24,1.18),
 'L0':((-816,114,12.38),(-826,48,13.7),32,1.17),
 'L1':((-807,77,11.9),(-819,58,13.1),29,1.11),
 'L2':((-828,33,11.2),(-739,86,18),34,1.13),
 'C0':((-684,132,13.93),(-681,103,20),28,1.22),
 'C1':((-732,172,65),(-682,89,26),35,1.2),
 'C2':((-595,113,15.63),(-632,91.6,19.6),33,1.35)}
cams.update({
'G0':((-380.6,-96,10.82),(-368.2,-106.6,17.98),18,1.7),
'G1':((-372.6,-92.9,10.99),(-370.42,-102.34,16.35),28,1.88),
'G3':((-421,-201,72),(-356.0,-127.31,18),38,1.24),
'G4':((-379.41,-95.1,10.88),(-371,-103,13.4),25,1.93),
'C0':((-684.9,119.8,13.72),(-682.6,103.8,18.2),19,2.0),
'C2':((-609.2,88,12.75),(-629,91.5,19.9),18,1.5),
'C1':((-747,185,72),(-684,92,24),30,1.51),
'L0':((-819,126,12.59),(-831.4,58.3,22.83),22,1.52),
'L1':((-815,92,12.2),(-819,58,15.7),34,1.27),
'T1':((-357,-86.4,12.84),(-334,-74.8,17.2),24,1.42),
'T2':((-349.3,-95.2,11.61),(-330,-80,16.7),26,1.26)})
cams.update({
'G0':((-380.9,-100.23,10.8),(-367.7,-110.22,18.34),15.6,1.54),
'G1':((-372.82,-93.37,11.13),(-370.79,-102.34,16.21),25,1.64),
'G5':((-377.46,-96.92,10.785),(-371.4,-103.1,12.1),29,1.55),
'C2':((-601.54,85,11.45),(-629,91.5,22.55),19,1.47),
'C3':((-684.2,139.7,13.72),(-684.15,98.,24),24,1.95),
'L0':((-816,119,12.59),(-828.4,58.3,19.41),20,1.35)})
cams.update({
'G0':((-381.8,-100.91,10.9),(-366.2,-112.15,20.85),14.5,1.35),
'G1':((-372.15,-94.04,11.22),(-370.73,-102.21,16.41),24,1.54),
'G3':((-422,-206,78),(-357.8,-128.12,19),39,1.28),
'G6':((-381.8,-102.2,11.3),(-371.6,-106.7,15.96),22,1.57),
'T3':((-352,-90.2,11.73),(-334.85,-74.83,15.48),25,1.32),
'T4':((-350,-78.6,11.9),(-331.4,-79.65,15.48),26,1.33)})
cams.update({
'G0':((-381.58,-100.61,10.96),(-365.6,-113.35,21.68),14.5,1.72),
'G1':((-372.59,-93.32,11.27),(-370.79,-102.34,16.25),25.2,1.84),
'G4':((-379.9,-94.95,10.98),(-371.31,-103.01,13.77),25,2.05),
'C2':((-606.92,91.68,12.51),(-628.68,91.72,22.91),14.2,1.85),
'C4':((-608.6,100.06,12.51),(-628.68,91.72,20.96),16.2,1.78),
'T5':((-349.58,-89.52,11.71),(-335.1,-75.82,15.78),20.6,1.45),
'L0':((-814.78,113.09,12.48),(-826.04,58.3,18.66),22.4,1.41),
'L3':((-811.56,101.10,12.29),(-820.5,58.3,16.51),29,1.39),
'G7':((-381.8,-97.2,11.08),(-367.2,-109.8,21.27),15.9,1.69)})
cams.update({
'T5':((-349.58,-89.52,12.76),(-335.1,-75.82,15.78),20.6,1.43),
'T6':((-346.84,-89.8,12.92),(-334,-75.20,16.61),22.4,1.37),
'T7':((-354.68,-83.57,13.05),(-337.88,-74.5,16.10),22.6,1.43),
'C5':((-608.37,88.96,12.76),(-629.3,91.43,23.73),13.65,1.96),
'C6':((-610,94.92,13.13),(-629.3,91.43,21.33),15,1.96)})
cams.update({
 'C7':((-608.81,91.55,12.37),(-629.09,91.63,22.43),13.7,1.95),
 'T8':((-355.8,-85.1,12.9),(-338,-75.39,16.33),24,1.53)})
def clouds(s):
 nt=s.world.node_tree
 tex=nt.nodes['五山 · 原天光']
 image=bpy.data.images.load(str(h/'resources'/'kloofendal_38d_partly_cloudy_puresky.hdr'),check_existing=True)
 if not image.packed_file:image.pack()
 tex.image=image
 nt.nodes['Background'].inputs[1].default_value=.74
 nt.nodes['五山 · 云层'].inputs[0].default_value=.235
 s.view_settings.look='AgX - Medium High Contrast'
idmap={'green':'317102400','triangle':'205503559','teaching':'205503549','lawn':None}
def graft(names):
 ss=[bpy.data.scenes[s+' · 五山'] for s in '秋春夏冬'];sc=ss[0]
 if bpy.context.window:bpy.context.window.scene=sc
 for name in names:
  tag=idmap[name]
  if tag:
   hide=[o for o in bpy.data.objects if tag in o.name]
   assert len(hide)>=1
   for ob in hide:ob.hide_render=ob.hide_viewport=True;ob['R41替换保留']=True
  previous=set(sc.collection.children)
  mod=__import__(name);mod.build(sc)
  added=[c for c in sc.collection.children if c not in previous]
  assert added,name
  for c in added:
   for scene in ss[1:]:
    if c.name not in scene.collection.children:scene.collection.children.link(c)
   print('ADD',name,c.name,len(c.all_objects),flush=True)
 import ground;ground.clear_conflicts()
 if 'green' in names and 'lawn' in names:ground.plant(bpy.data.collections['R41 · 绿榕园饭堂'])
 if 'green' in names and 'triangle' in names:ground.groundcover()
 return sc,ss
def optics(sc,ss):
 root=bpy.data.collections.new('R41 · 取景核对')
 for s in ss:s.collection.children.link(root)
 for key,(a,b,l,ev) in cams.items():
  data=bpy.data.cameras.new('41 · '+key);data.lens=l;data.clip_start=.08;data.clip_end=9500;data.sensor_width=36
  cam=bpy.data.objects.new('R41 · '+key,data);root.objects.link(cam)
  cam.location=a;v=V(b)-V(a);cam.rotation_euler=v.to_track_quat('-Z','Y').to_euler()
  data.dof.use_dof=True;data.dof.focus_distance=v.length;data.dof.aperture_fstop=7.1;data.dof.aperture_blades=9
  cam['曝光 EV']=ev;cam['天光角度']=2.0298178196;cam['素材首帧']=60;cam['素材末帧']=60;cam['启用水域']='无水'
 return root
def shoot(sc,folder,keys,W,spp):
 import metal,clarity_render as base
 metal.bpy=base.bpy=bpy
 print('GPU',metal.select_gpu(),flush=True)
 from types import SimpleNamespace
 out=h/'work'/folder;out.mkdir(parents=True,exist_ok=True)
 for m in sc.timeline_markers:m.camera=None
 # Fixed union of all nearby views: buildings and trees stay visible between angles.
 def limit(s,pad,hidden):
  boxes=[cams[k][0] for k in keys]
  for ob in sc.objects:
   if ob.hide_render:continue
   if ob.type=='MESH' and len(ob.data.polygons) and not ob.modifiers:
    v=V(ob.bound_box[0]);w=V(ob.bound_box[6]);r=(ob.matrix_world.to_3x3()@(w-v)).length*.5;ctr=ob.matrix_world@((v+w)*.5)
   elif ob.type=='EMPTY' and ob.instance_type=='COLLECTION':r=50;ctr=ob.matrix_world.translation
   else:continue
   if min(math.hypot(ctr.x-x,ctr.y-y) for x,y,z in boxes)>420+r and not ob.animation_data:
    ob.hide_render=True;hidden.append(ob)
 base.cull=limit
 find=lambda k:bpy.data.objects['R41 · '+k];base.camera=lambda i:(sc,find(keys[0]))
 with base.setup(28,SimpleNamespace(width=W,spp=spp)) as (s,old):
  s.render.use_motion_blur=False;s.cycles.use_adaptive_sampling=False;s.cycles.max_bounces=6;s.cycles.diffuse_bounces=2;s.cycles.glossy_bounces=4
  s.cycles.transparent_max_bounces=9;s.cycles.filter_width=1.28
  s.cycles.denoising_use_gpu=bpy.context.preferences.addons['cycles'].preferences.has_oidn_gpu_devices()
  for k in keys:
   fn=out/(k+'.png')
   if fn.exists():continue
   s.camera=find(k);s.view_settings.exposure=s.camera['曝光 EV'];s.render.filepath=str(fn);t=time.monotonic()
   print('EXPOSE',k,W,spp,flush=True)
   assert 'FINISHED' in bpy.ops.render.render(write_still=True,scene=s.name)
   print('PASS',k,round(time.monotonic()-t,2),flush=True)
if __name__=='__main__':
 cmd,mods,out,w,spp,*keys=sys.argv[sys.argv.index('--')+1:]
 sc,ss=graft(mods.split(','));root=optics(sc,ss)
 if cmd=='test':
  sc=bpy.data.scenes[os.getenv("R41_SEASON","夏")+' · 五山']
  clouds(sc)
  shoot(sc,out,keys,int(w),int(spp))
 if cmd=='save':
  import edition
  edition.save(out,clouds)

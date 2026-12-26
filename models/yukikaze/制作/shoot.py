# SPDX-License-Identifier: GPL-3.0-only
"""Rig evaluation and Cycles presentation stills. No human figures."""
import bpy as b,sys,math,json,os
from mathutils import Vector
from pathlib import Path
import numpy as np
D=Path(__file__).resolve().parent;home=D.parent
sys.path.insert(0,str(D))
import vessel as v
deg=math.radians
av=sys.argv[sys.argv.index('--')+1:]
size=int(av[0]);act=av[1]
if act=='draft':
 import bridge
 if not hasattr(bridge,'build'):bridge.build=lambda:None
bases=v.make()
import access
access.build()
import outfit
outfit.build()
sc=v.scene
import finish
finish.apply(sc)
import patina
patina.apply()
import ensign
edition=os.environ.get('YUKI_EDITION') or 'mosaic'
folder={'original':'原旗版','red':'教官团红旗版','white':'教官团白旗版','mosaic':''}[edition]
ensign.build(edition)
home=home/folder
home.mkdir(exist_ok=True)
b.context.view_layer.update()
def gpu():
 sc.render.engine='CYCLES'
 pref=b.context.preferences.addons['cycles'].preferences
 sc.cycles.device='CPU'
 for backend in ('OPTIX','CUDA','METAL','HIP','ONEAPI'):
  try:
   pref.compute_device_type=backend;pref.refresh_devices()
  except (TypeError,ValueError,RuntimeError):
   continue
  if any(dev.type==backend for dev in pref.devices):
   for dev in pref.devices:dev.use=dev.type==backend
   sc.cycles.device='GPU'
   break
 sc.cycles.samples=144 if size>=3200 else 7
 sc.cycles.adaptive_threshold=.009 if size>=3200 else .051
 sc.cycles.max_bounces=6;sc.cycles.use_denoising=True
 print('DEV',[(dev.name,dev.type) for dev in pref.devices if dev.use],flush=True)
 sc.render.image_settings.file_format='PNG';sc.render.image_settings.color_mode='RGB'
 sc.render.image_settings.color_depth='16' if size>=3000 else '8'
 sc.render.resolution_percentage=100
 sc.render.resolution_x=size;sc.render.resolution_y=round(size*9/16)
 sc.view_settings.view_transform='AgX';sc.view_settings.look='AgX - Medium High Contrast'
gpu()
if act=='final':
 from bridge import build
 notes='雪風　YUKIKAZE   /   1945 春\n按全长 118.5 m、型宽约 10.8 m 创作的独立演示模型。舰体、舰桥与炮座由程序生成，非造船图复刻。没有人物。视角与设备动作供虚拟展示。\n造型参考 https://tamiya.com/japan/products/78020/index.html 及 https://www.tamiya.com/japan/products/25218/index.html\n时间轴播放舱门、舵轮、舵、双桨与炮座动作，单独开盖可隐藏 Rig_M1_Hood 或 Rig_M2_Hood。交互页面提供声光效果。'
 b.data.texts.new('说明.txt').write(notes)
 sc['Info']=notes
 import occlusion
 occlusion.bake(sc)
 b.ops.export_scene.gltf(export_vertex_color='ACTIVE',filepath=str(home/'雪风号.glb'),export_format='GLB',export_extras=True,export_yup=True,export_materials='EXPORT',export_animations=False,export_lights=False,export_cameras=False)
print('OB',len(sc.objects),'TRI',sum(len(o.data.loop_triangles) for o in sc.objects if o.type=='MESH'),flush=True)
studio=b.data.collections.new('灯光与展台');sc.collection.children.link(studio)
def add(data,name,pos,tar=None):
 o=b.data.objects.new(name,data);studio.objects.link(o);o.location=Vector(pos)
 if tar is not None:o.rotation_euler=(Vector(tar)-o.location).to_track_quat('-Z','Y').to_euler()
 return o
def area(p,w,h,pos,tar,col):
 l=b.data.lights.new('Softbox','AREA');l.energy=p;l.shape='RECTANGLE';l.size=w;l.size_y=h;l.color=col;add(l,'面光',pos,tar)
sc.world=b.data.worlds.new('北太平洋');sc.world.use_nodes=True
bg=sc.world.node_tree.nodes.get('Background')
bg.inputs['Strength'].default_value=.53;bg.inputs['Color'].default_value=(.29,.366,.42,1)
# A warm neutral, shadow-receiving studio floor for the exterior turntable views.
floor=b.data.meshes.new('展台地面')
floor.from_pydata([(-2300,-2300,-3.93),(2300,-2300,-3.93),(2300,2300,-3.93),(-2300,2300,-3.93)],[],[(0,1,2,3)])
stone=b.data.materials.new('暖灰展台');stone.use_nodes=True
stone.node_tree.nodes.get('Principled BSDF').inputs['Base Color'].default_value=(.668,.636,.598,1)
floor.materials.append(stone);plinth=add(floor,'摄影棚地面',(0,0,0))
plinth.hide_render=True;plinth.hide_viewport=True;plinth.visible_shadow=False;plinth.visible_glossy=False
sun=b.data.lights.new('日光','SUN');sun.energy=2.06;sun.angle=.044;sun.color=(1,.857,.729)
ob=add(sun,'摄影棚日光',(-47,-39,70),(0,0,0));ob.hide_render=True;ob.hide_viewport=True

area(122000,94,53,(-39,-38,61),(0,0,6),(1,.862,.712))
area(98300,90,36,(16,35,48),(0,0,1),(.706,.85,1))
area(29800,124,27,(15,-51,22),(0,0,4),(.754,.896,1))
area(15100,112,17,(4,-26,-13),(0,0,1),(1,.657,.518))
for lamp in studio.objects:
 if lamp.type=="LIGHT" and lamp.data.type=="AREA":lamp.data.energy*=.53
camdata=b.data.cameras.new('展示相机');cam=add(camdata,'展示相机',(0,-160,0),(0,0,0));sc.camera=cam;camdata.clip_end=1200
cams={
16:('后桅舰旗',6.42,(.37,-1,.12),(25.41,-.53,19.465)),
1:('全舰',126,(-.50,-1,.43),(0,0,8.06)),
2:('舰艏',34,(-.94,-1,.48),(-26,0,9.1)),
3:('舰桥',18,(-.71,-1,.34),(-21,0,11.513)),
4:('主炮开盖',9.65,(.49,-1,.78),(-33.82,0,6.98)),
5:('防空炮',7.06,(.50,-1,.49),(7.23,-3.51,7.29)),
6:('舰艉',40,(.837,-1,.522),(39,0,6.94)),
7:('海上',118,(-.836,-1,.211),(-6.347,0,6.74)),
8:('舷侧',126,(-.025,-1,.193),(0,0,9.24)),
9:('甲板',127,(0,-.022,1),(0,0,4)),
10:('主炮',11.21,(-.679,-1,.482),(-33.82,0,6.614)),
12:('海图室',4,(-1,0,0),(-20,0,6.3)),
13:('舰桥入口',3.1,(-1,0,0),(-21,1.7,11.1)),
14:('双桨与舵',14,(1,-.88,-.25),(51,0,-2.24)),
15:('后部值班室',4,(1,0,0),(29,0,4)),
11:('轮舵室',5.19,(-.23,-1,.18),(-22.94,-.42,10.92))}
def camera(i):
 label,w,d,t=cams[i];camdata.type='ORTHO';camdata.ortho_scale=w
 cam.location=Vector(t)+Vector(d).normalized()*170
 cam.rotation_euler=(Vector(t)-cam.location).to_track_quat('-Z','Y').to_euler()
 if i in (2,3,4,5,6,7,10,11,16):
  camdata.type='PERSP';camdata.lens=65 if i!=7 else 60
  cam.location=Vector(t)+Vector(d).normalized()*(camdata.lens*w/36)
 if i==11:
  camdata.type='PERSP';camdata.lens=15;camdata.clip_start=.036
  cam.location=( -22.565,-.946,11.592)
  cam.rotation_euler=(Vector((-23.705,.135,11.107))-cam.location).to_track_quat('-Z','Y').to_euler()
 if i in (12,13,14,15):
  camdata.type='PERSP';camdata.lens=17 if i!=14 else 53;camdata.clip_start=.024
  if i==14:
   cam.location=Vector(t)+Vector(d).normalized()*19.8
  if i!=14:
   pos,tar={12:((-18.17,-1.91,6.828),(-22.7,.11,6.154)),13:((-18.98,-1.36,11.63),(-20.913,-1.867,11.01)),15:((32.05,-1.88,4.292),(28.76,.43,3.611))}[i]
   cam.location=pos;cam.rotation_euler=(Vector(tar)-cam.location).to_track_quat('-Z','Y').to_euler()
 return label
def pose(strength=0,recoil=0,keys=None):
 for ident,x,y,z,heading,limit in bases:
  pre='Rig_'+ident+'_'
  turn=b.data.objects[pre+'Yaw']
  turn.rotation_euler.z=deg(strength*((53 if ident=='M1' else -56) if ident[0]=='M' else (limit*.42 if y<=0 else -limit*.45)))
  if keys:turn.keyframe_insert('rotation_euler',frame=keys)
  for j in range(1,4):
   a=b.data.objects.get(pre+'Pitch'+str(j))
   if a is None:continue
   a.rotation_euler.y=deg((3+strength*(12-j*.37)) if ident[0]=='M' else (18+strength*23))
   if ident=='A01':a.rotation_euler.y=max(a.rotation_euler.y,deg(22))
   if j==1:
    sight=b.data.objects[pre+'Sight']
    sight.rotation_euler.y=a.rotation_euler.y
    if keys:sight.keyframe_insert('rotation_euler',frame=keys)
   s=b.data.objects[pre+'Slide'+str(j)]
   s.location.x=recoil*(.231 if ident[0]=='M' else .066)
   if keys:
    a.keyframe_insert('rotation_euler',frame=keys)
    s.keyframe_insert('location',frame=keys)
camera(1)
if act=='final':
 sc.render.fps=30;sc.frame_start=1;sc.frame_end=180
 for frame,t,r in [(1,0,0),(70,1,0),(80,1,0),(83,1,1),(99,1,0),(105,1,0),(108,1,1),(125,1,0),(180,0,0)]:pose(t,r,frame)
 for o in sc.objects:
  if o.name.startswith(('Door_','Helm_Wheel','Shell_Slide_','Shell_Rudder','Shell_Screw_')):
   xx=o.location.x
   for frame,u in [(1,0),(62,1),(113,1),(180,0)]:
    if o.name.startswith('Shell_Slide_'):
     o.location.x=xx+u*o['travelX'];o.keyframe_insert('location',frame=frame)
    else:
     if o.name=='Shell_Rudder':o.rotation_euler.z=deg(26*u)
     elif o.name=='Helm_Wheel':o.rotation_euler.x=deg(-219*u)
     elif o.name.startswith('Shell_Screw_'):o.rotation_euler.x=(1 if o.name.endswith('Port') else -1)*math.tau*9*(frame-1)/179
     else:o.rotation_euler.z=deg(o['openAngle']*u)
     o.keyframe_insert('rotation_euler',frame=frame)
 sc.frame_set(1)
 for screen in b.data.screens:
  for ar in screen.areas:
   if ar.type=='VIEW_3D':
    sp=ar.spaces.active;sp.overlay.show_overlays=False;sp.shading.color_type='MATERIAL';sp.shading.show_cavity=True;sp.region_3d.view_perspective='CAMERA'
 sc.render.filepath='//雪风号_'
 b.context.preferences.filepaths.save_version=0
 b.ops.wm.save_as_mainfile(filepath=str(home/'雪风号.blend'),compress=True)
def shoot(i):
 label=camera(i)
 studio.objects['面光.003'].hide_render=i in (1,2,3,4,5,6,8,10)
 plinth.hide_render=i not in (1,2,3,4,5,6,8,10,16)
 b.data.objects['摄影棚日光'].hide_render=plinth.hide_render
 if i==16:
  # Sky behind the upper mast, with a small amount of backlight.
  plinth.hide_render=True
  bg.inputs['Color'].default_value=(.47,.689,.942,1)
  bg.inputs['Strength'].default_value=1.18
 for ob in sc.objects:
  if ob.name.startswith('Rig_M1_Hood'):ob.hide_render=(i==4)
 sc.render.film_transparent=(i==9)
 sc.render.image_settings.color_mode='RGBA' if i==9 else 'RGB'
 if i==9:
  cam.location=(0,0,117);cam.rotation_euler=(0,0,0)
 if i==11:
  area(8,.749,.194,(-22.817,-.085,11.844),(-23.92,.57,11.126),(.868,.915,1.0))
  area(19,1.2,.45,(-23.23,-.99,11.932),(-23.201,0,10.61),(1,.77,.55))
  area(16,.51,.61,(-24.31,1.46,11.761),(-22.517,0,10.71),(.51,.71,1))
 if i==13:
  area(23,1.887,.87,(-22.882,-.205,11.785),(-23.489,-.826,10.786),(1,.867,.561))
  area(6,.67,.54,(-19.17,-.906,11.734),(-20.66,-1.917,10.603),(.856,.891,1))
 if i in [12,15]:
  if i==15:
   area(32,.9,.62,(31.95,-1.47,4.333),(29.1,.333,3.75),(1,.827,.61))
  for x in ([-19.52,-21.69,-23.631] if i==12 else [27.3,29.75,31.35]):
   h=7.14 if i==12 else 4.58
   area(31,1.346,.667,(x,0,h),(x,0,h-1.26),(1,.842,.667))
   area(9,.28,.61,(x,.1,h-.28),(x,1.39,h-.72),(.66,.837,1))
 if i==7:
  from sea import ocean
  ocean(sc,bg,studio)
 if i==1 or i==7:
  if act=='final':sc.frame_set(44)
  else:pose(.4)
 else:
  if act=='final':sc.frame_set(1)
  else:pose(0)
 if i==13:
  b.data.objects['Door_Bridge_P'].rotation_euler.z=deg(-90)
 out=D if size<3000 else home
 sc.render.filepath=str(out/('%02d_%s.png'%(i,label)))
 print('START',i,label,flush=True);b.ops.render.render(write_still=True)
for i in av[2:]:shoot(int(i))

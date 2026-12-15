# SPDX-License-Identifier: GPL-3.0-only
"""Blender entry point. Always read the unmodified parent .blend first."""
from pathlib import Path
import bpy as b,numpy as np,os,sys,json,math,time,collections
from mathutils import Vector
F=Path(os.environ.get('T',Path(__file__).resolve().parent));D=F/'model';start=time.time()
def read(n):return json.loads(Path(n).read_text())
def log(*a):print('R74',round(time.time()-start,1),*a,flush=True)
def ainterp(Z,x,y):
 j=np.clip((x+1779)*.5,0,Z.shape[1]-1.00001)
 i=np.clip((1269-y)*.5,0,Z.shape[0]-1.00001)
 X=j.astype('i');Y=i.astype('i')
 X=np.minimum(X,Z.shape[1]-2);Y=np.minimum(Y,Z.shape[0]-2)
 a=j-X;c=i-Y
 return (Z[Y,X]*(1-a)+Z[Y,X+1]*a)*(1-c)+(Z[Y+1,X]*(1-a)+Z[Y+1,X+1]*a)*c
def smooth(t):
 a=np.clip(t,0.,1.)
 return a*a*(3.-2.*a)
def rimshader(d,weights):
 # Use the same near-slope shader at the first row. At the outer edge
 # its contribution is exactly zero, matching the unlit ridge albedo.
 src=b.data.materials['五山 / outerground'];far=b.data.materials['五山 / distant']
 v=d.attributes.new('R74_grade','FLOAT','POINT');v.data.foreach_set('value',weights)
 mat=src.copy();mat.name='R74 · 天河地表 / 稀疏山林到远山'
 nodes=mat.node_tree.nodes;links=mat.node_tree.links
 active=next(n for n in nodes if n.type=='OUTPUT_MATERIAL'and n.is_active_output)
 old=active.inputs['Surface'].links[0].from_socket
 shade=nodes.new('ShaderNodeBsdfPrincipled');shade.location=(380,-780)
 ff=next(n for n in far.node_tree.nodes if n.type=='BSDF_PRINCIPLED')
 for a in ['Base Color','Roughness','Specular IOR Level','Metallic','IOR']:
  shade.inputs[a].default_value=ff.inputs[a].default_value
 att=nodes.new('ShaderNodeAttribute');att.attribute_name='R74_grade';att.location=(350,620)
 mix=nodes.new('ShaderNodeMixShader');mix.location=(840,50);active.location=(1110,50)
 links.new(att.outputs['Fac'],mix.inputs[0]);links.new(old,mix.inputs[1]);links.new(shade.outputs[0],mix.inputs[2]);links.new(mix.outputs[0],active.inputs['Surface'])
 d.materials[0]=mat
def footsoil(src):
 # All lake objects reference the same four wet-bank materials. The
 # multiplier reaches zero before the common edge with the old ground.
 name='R74 · 水岸过渡 / '+src.name.split('/')[-1].strip()
 if name in b.data.materials:return b.data.materials[name]
 mat=src.copy();mat.name=name
 nodes=mat.node_tree.nodes;links=mat.node_tree.links
 active=next(n for n in nodes if n.type=='OUTPUT_MATERIAL' and n.is_active_output)
 prior=active.inputs['Surface'].links[0].from_socket
 def node(k,x,y):
  n=nodes.new('ShaderNode'+k);n.location=(x,y);return n
 coord=node('NewGeometry',-760,-1330)
 a=node('TexNoise',-502,-1235)
 a.inputs['Scale'].default_value=3.82;a.inputs['Detail'].default_value=6.
 a.inputs['Roughness'].default_value=.72
 fine=node('TexNoise',-500,-1657)
 fine.inputs['Scale'].default_value=39.2;fine.inputs['Roughness'].default_value=.65
 for box in (a,fine):links.new(coord.outputs['Position'],box.inputs['Vector'])
 ramp=node('ValToRGB',-218,-1080)
 r=ramp.color_ramp;r.elements[0].position=.29;r.elements[0].color=(.025,.018,.013,1.)
 r.elements[1].position=.733;r.elements[1].color=(.175,.132,.084,1.)
 r.elements.new(.487).color=(.067,.053,.032,1.)
 links.new(a.outputs['Fac'],ramp.inputs[0])
 bump=node('Bump',-205,-1520);bump.inputs['Strength'].default_value=.48
 bump.inputs['Distance'].default_value=.024;links.new(fine.outputs['Fac'],bump.inputs['Height'])
 wet=node('BsdfPrincipled',142,-1302);wet.inputs['Roughness'].default_value=.87;wet.inputs['Specular IOR Level'].default_value=.13
 links.new(ramp.outputs[0],wet.inputs['Base Color']);links.new(bump.outputs[0],wet.inputs['Normal'])
 att=node('Attribute',235,552);att.attribute_name='shore_moist'
 mix=node('MixShader',723,80);active.location=(1040,80)
 links.new(att.outputs['Fac'],mix.inputs[0]);links.new(prior,mix.inputs[1]);links.new(wet.outputs[0],mix.inputs[2]);links.new(mix.outputs[0],active.inputs['Surface'])
 return mat
sys.path.insert(0,str(F))
from stone744 import dress
def makemesh(name,file,source=None):
 f=np.load(file)
 p,t=f['p'],f['t']
 assert np.isfinite(p).all() and t.min()>=0 and t.max()<len(p),name
 d=b.data.meshes.new(name)
 d.vertices.add(len(p));d.vertices.foreach_set('co',p.astype('f',copy=False).ravel())
 d.loops.add(t.size);d.loops.foreach_set('vertex_index',t.astype('i',copy=False).ravel())
 d.polygons.add(len(t));d.polygons.foreach_set('loop_start',np.arange(0,t.size,3,dtype='i'))
 if 'mats'in f:mats=[b.data.materials[str(n)]for n in f['mats']]
 else:mats=[a for a in source.materials]
 if 'moist'in f:
  weight=d.attributes.new('shore_moist','FLOAT','POINT');weight.data.foreach_set('value',f['moist'])
  mats=[footsoil(mat)for mat in mats]
 for mat in dress(file.stem,mats):d.materials.append(mat)
 if 'm'in f:d.polygons.foreach_set('material_index',f['m'].astype('i',copy=False).ravel())
 d.polygons.foreach_set('use_smooth',np.full(len(t),file.stem in {'drive','foot','verge','paving','outerDEM','rim','backfill'},bool))
 if file.stem.startswith(('inlet','silt')):d.polygons.foreach_set('use_smooth',np.ones(len(t),bool))
 if file.stem=='stairmetal':
  d.polygons.foreach_set('use_smooth',np.asarray(np.arange(len(t))%44<24,bool))
 if file.stem=='backfill':
  base=b.data.objects['五山地貌 · DSM 滤波与场坪修正'].data
  i=f['source'].astype('i')
  m=np.empty(len(base.polygons),'i');base.polygons.foreach_get('material_index',m)
  # Terrain triangles are two complete row-major blocks, not alternating.
  assert len(m)==1779*1139 or np.array_equal(m[:1779*1139],m[1779*1139:])
  d.polygons.foreach_set('material_index',m[i])
 if file.stem=='rim':rimshader(d,f['w'].astype('f'))
 d.update(calc_edges=True)
 return d
def modpoints(o,op):
 d=o.data
 if d.users>1:o.data=d.copy();d=o.data
 if d.shape_keys:raise RuntimeError('morph in nonrigid '+o.name)
 p=np.empty((len(d.vertices),3),'f');d.vertices.foreach_get('co',p.ravel())
 if op=='terrain':
  assert len(p)==fields['bed'].size and np.allclose(p[0,:2],[-1779,1269])
  p[:,2]=fields['bed'].ravel()
  import sys
  sys.path.insert(0,str(F))
  from refineblender import reshape_ground
  reshape_ground(o,p,D)
  return
 else:
  m=np.asarray(sp[o.name][1],dtype='d')
  offset=np.linalg.inv(m[:3,:3])[:,2]
  u,v,z=(p@m[:3,:3].T+m[:3,3]).T
  def sm(key):return ainterp(fields[key],u,v)
  if op=='far':
   dist=np.maximum(np.abs(u)-1758,np.abs(v-130)-1117)
   dz=(1-smooth(dist/446.))*(np.minimum(z,sm('bed')-7.5)-z)
  elif op=='court':dz=sm('fore')
  elif op=='gym':
   # Section 1 registers the west gallery, bridge crossing and primary hall
   # to a continuous deck. Preserve the flights of the west gallery.
   dz=6.23+2.09*smooth((u-214)/12.)
  elif op=='westcover':
   g=westfield['old'];xg,yg,r=westfield['origin'];line=westfield['line']
   h0=ainterp(g,(u-xg)*2/r-1779,1269-(v-yg)*2/r)
   ix=np.clip((u+1779.)*.5,0,1778.9999);iy=np.clip((1269.-v)*.5,0,1138.9999)
   I=ix.astype('i');J=iy.astype('i');xw=ix-I;yw=iy-J
   Z=fields['bed']
   h1=Z[J,I]*(1-xw-yw)+Z[J,I+1]*xw+Z[J+1,I]*yw
   h2=Z[J+1,I+1]*(xw+yw-1)+Z[J,I+1]*(1-yw)+Z[J+1,I]*(1-xw)
   at=np.where(xw+yw<=1,h1,h2)
   side=np.abs(v-np.interp(-u,-line[:,0],line[:,1]))
   dz=at-h0-.004-(1-smooth((side-3.37)/.67))*.82
  elif op=='wet':dz=sm('wet')
  elif op=='bankW':dz=2.85+1.70*smooth((-u-587.50)/4.50)
  elif op=='arch':
   # The arch itself is translated rigidly. Two separate ramps join its landings.
   dz=3.46+1.19*smooth((-u-592.11)/3.93)-.58*smooth((u+561.51)/8.83)
  elif op=='gatelines':dz=sm('road')+.078
  elif op=='gatefloor':dz=sm('road')
  elif op=='westlane':
   dz=sm('road')-sm('previous')-.06
   if '顺坡面层' in o.name:
    dz=sm('road')+np.clip(z-sm('previous'),-2.2,.082)-z
  elif op in ('plant','ground'):
   dz=sm('diff')
   if op=='plant':
    # Explicit point-cloud instances: place their base on the new surface,
    # retaining the small native artist offset without scaling the source.
    rem=z-sm('previous')
    plant=any(k in o.name for k in ('乔木','林缘','棕榈','flame','tree','palm','供植','斑块','灌木','林下','林分','林间更新','花径'))
    if plant:
     woody=any(k in o.name for k in ('乔木','林缘','flame','tree','palm','林分','棕榈'))
     soft=sm('bed')+(-.045 if woody else .02)
     if woody:
      # Sample across a half metre root plate. On steep cut slopes the
      # downhill quadrant is often much lower than the trunk centre.
      base=sm('bed')
      floor=np.minimum.reduce([ainterp(fields['bed'],u+dx,v+dy)for dx,dy in [(0,.47),(0,-.47),(.47,0),(-.47,0)]])
      soft-=np.clip(base-floor,0.,.34)
     go=(sm('lake')>2.9)&(np.abs(rem)<.88)
     dz=np.where(go,soft+np.clip(rem,-.19,.016)-z,dz)
  else:raise RuntimeError(op)
  p+=dz[:,None]*offset
  if o.name in clouds:
   edits=np.array(clouds[o.name])
   p[edits[:,0].astype('i')]=(edits[:,1:]-m[:3,3])@np.linalg.inv(m[:3,:3]).T
 if not np.isfinite(p).all():raise ValueError(o.name)
 d.vertices.foreach_set('co',p.ravel());d.update()
def vehicle_angles(o,values):
 t,roll,pitch=map(np.array,values)
 ad=o.animation_data
 if not ad or not ad.action:raise RuntimeError(o.name)
 count=0
 for layer in ad.action.layers:
  for strip in layer.strips:
   if strip.type!='KEYFRAME':continue
   for bag in strip.channelbags:
    if bag.slot_handle!=ad.action_slot_handle:continue
    for fc in bag.fcurves:
     if fc.data_path!='rotation_euler' or fc.array_index>1:continue
     v=(roll,pitch)[fc.array_index]
     for kp in fc.keyframe_points:
      fit=float(np.interp(kp.co.x,t,v))
      delta=fit-kp.co.y
      hl=kp.handle_left.y;hr=kp.handle_right.y
      kp.co.y=fit;kp.handle_left.y=hl+delta;kp.handle_right.y=hr+delta
     fc.update();count+=1
 if count!=2:raise RuntimeError((o.name,count))
def change_animation(o,values):
 t,dz=map(np.array,values)
 ad=o.animation_data;matches=0
 if not ad or not ad.action:return False
 for l in ad.action.layers:
  for s in l.strips:
   if s.type!='KEYFRAME':continue
   for bag in s.channelbags:
    if bag.slot_handle!=ad.action_slot_handle:continue
    for fc in bag.fcurves:
     if fc.data_path!='location' or fc.array_index!=2:continue
     key=ad.action.name,ad.action_slot_handle,fc.data_path,fc.array_index
     if key in handled:return True
     for kp in fc.keyframe_points:
      delta=float(np.interp(kp.co.x,t,dz))
      prev=kp.handle_left.y;next=kp.handle_right.y
      kp.co.y+=delta;kp.handle_left.y=prev+delta;kp.handle_right.y=next+delta
     fc.update();matches+=1;handled.add(key)
 return matches>0
def makecams(views):
 src=b.data.scenes['春 · 五山']
 sc=src.copy();sc.name='00 · R74.4 五山地形巡看'
 sc.use_fake_user=True
 sc.animation_data_clear();sc.timeline_markers.clear()
 cameras=b.data.collections.new('R74 · 山岗与道路机位')
 sc.collection.children.link(cameras);sc.frame_start=1;sc.frame_end=len(views);sc.frame_step=1
 sc.render.resolution_x=1920;sc.render.resolution_y=1080;sc.render.resolution_percentage=100
 sc.render.use_motion_blur=False;sc.render.fps=24
 sc.render.filepath='//renders/terrain744_'
 sc.render.engine='CYCLES';sc.cycles.samples=48;sc.cycles.use_denoising=True
 sc.render.image_settings.file_format='PNG'
 for j,(key,(label,xy,zz,vec,lens))in enumerate(views.items(),1):
  name='R74 · %02d '%j+label
  data=b.data.cameras.new(name)
  o=b.data.objects.new(name,data);cameras.objects.link(o)
  o.location=(*xy,zz[1]);o.rotation_euler=Vector(vec).to_track_quat('-Z','Y').to_euler()
  data.lens=lens;data.sensor_width=36;data.clip_start=.048;data.clip_end=32000;data.dof.use_dof=False
  o['shot']=key;sc.timeline_markers.new(name,frame=j).camera=o
  if j==1:sc.camera=o
 sc['地形参考']='X 东 Y 北，局部高程零点约 30 m。测图、地表估计与人工接坡并存。'
 sc['来源']='© OpenStreetMap contributors / ODbL · GEDTM30 · Copernicus GLO-30 · 华南农业大学场地公开资料'
 sc.unit_settings.system='METRIC';sc.unit_settings.scale_length=1
 b.context.window.scene=sc;sc.frame_set(1);b.context.view_layer.update()
 for screen in b.data.screens:
  for a in screen.areas:
   if a.type=='VIEW_3D':
    s=a.spaces.active;s.clip_start=.06;s.clip_end=32000
    if s.region_3d:
     s.region_3d.view_perspective='CAMERA';s.region_3d.view_camera_zoom=0
     s.region_3d.view_distance=65
     s.region_3d.view_location=(-641,320,9)
    s.overlay.show_overlays=False;s.shading.type='SOLID';s.shading.color_type='MATERIAL'
    s.shading.show_cavity=True
 readme=b.data.texts.new('00 · R74 使用及高程依据.txt')
 readme.use_fake_user=True
 readme.write('华南农业大学  /  五山地形与校道  R74.4\n\n打开场景 00 · R74.4 五山地形巡看。逐帧切换实际机位。原有四季和教学楼内外场景共用同一套地形。推荐 01、09、63、65、72、74、80、83 至 87 帧。88 至 99 帧看教四东侧广场、台阶与泰山一路。100 至 110 帧可沿路看楼梯、侧门和转向平台。\n工程以米为单位。局部 XY 原点为东经 113.353°、北纬 23.160°。高度约等于场地标高减 30 m，不能用作工程测量。\n公开地形与校建图控制局部趋势。湖底按区水系规划征求意见稿的平均和最大深度拟合，分区轮廓沿用本工程。桥面、地坪、湖面、纵横坡均含拟合。行政楼的两条车道按现有门廊和校道接坡。教四东口保留原两侧楼梯的 2.86 米高差，低坪与泰山一路接顺，绝对高度为推定。停放车按车轮、脚撑和地面校正。入口附近的地形与周围地面共用边界，局部增设坡脚，路牙和沿坡矮墙在出入口分段。台阶、楼梯、14 处短接平台及路灯均依照模型净空和地形估计，具体走向与标高有待现场核对。旧镜头和排演轨迹保留，未逐镜重剪。\n数据 © OpenStreetMap contributors · https://www.openstreetmap.org/copyright · GEDTM30 · Copernicus DEM · 详见交付目录。\n\n')
 for j,(label,_,_,_,_) in enumerate(views.values(),1):readme.write('%02d  %s\n'%(j,label))
 return sc
def apply(*, park=True):
 global fields,sp,handled,clouds,westfield
 if '00 · R74.4 五山地形巡看'in b.data.scenes:raise ValueError('Read the original, never apply twice.')
 actions=read(D/'moves.json');sp=read(F/'spatial.json')
 trees=read(D/'trunks.json');clouds=read(D/'clouds.json')
 westfield=dict(np.load(D/'western.npz'))
 trees.update(read(D/'western.json'))
 trees.update(read(D/'newroots.json'))
 for n,v in read(D/'newcloud.json').items():clouds[n]=list({int(row[0]):row for row in clouds.get(n,[])+v}.values())
 M=read(D/'roads.json')|read(D/'spans.json')
 if (D/'extras.json').exists():M.update(read(D/'extras.json'))
 M.update(read(D/'sediment.json'))
 tracks=read(D/'tracks.json');handled=set();att=read(D/'carOrientation.json')
 fields=dict(np.load(D/'final.npz'));fields.update(dict(np.load(D/'fore.npz')))
 log('load',len(actions))
 if 'portLight'in M.values():
  group=b.data.collections['桥隧与快速路']
  lamp=b.data.materials.new('R74 · 通道嵌灯面');lamp.use_nodes=True
  main=next(q for q in lamp.node_tree.nodes if q.type=='BSDF_PRINCIPLED')
  main.inputs['Base Color'].default_value=(.86,.78,.70,1.)
  main.inputs['Emission Color'].default_value=(1.,.87,.69,1.)
  main.inputs['Emission Strength'].default_value=3.65
  for j in range(1,8):
   y=474.764+3.54*j;x=71.526-.501/97.626*(y-423.741)
   for sig in (-1,1):
    name='R74 · 门洞灯 %02d %s'%(j,'东' if sig==1 else '西')
    lt=b.data.lights.new(name,type='AREA')
    lt.energy=22.;lt.shape='RECTANGLE';lt.size=.67;lt.size_y=.08
    lt.color=(1.,.86,.71);lt.specular_factor=.28
    ob=b.data.objects.new(name,lt);group.objects.link(ob);ob.location=(x+sig*2.18,y,12.189)
  for file in sorted(D.glob('lighting*.npy')):
   for j,(x,y,z,a,power) in enumerate(np.load(file)):
    name='R74 · 箱涵照明 / '+file.stem[8:]+' / %02d'%j
    lt=b.data.lights.new(name,type='AREA')
    lt.energy=float(power);lt.color=(1.,.9,.78);lt.specular_factor=.34
    lt.shape='RECTANGLE';lt.size=1.;lt.size_y=.24
    ob=b.data.objects.new(name,lt);group.objects.link(ob)
    ob.location=(x,y,z);ob.rotation_euler[2]=a
 # Keep unused original camera data; no linked camera should lose its metadata.
 for o in b.data.objects:
  if o.users==0 or o.name=='圆厅旁 · 晨课的路':o.use_fake_user=True
 # The atmosphere extends beyond 9 km. Clipping its exit plane makes a hard
 # geometric boundary in low horizontal views. Preserve indoor near/far settings.
 for cam in b.data.cameras:
  if cam.clip_end>=1500 and cam.clip_end<23000:cam.clip_end=32000
 objects={ob.name:ob for ob in b.data.objects};cnt=collections.Counter()
 for name,key in M.items():
  file=D/(key+'.npz')
  if name in objects:
   o=objects[name]
   if 't' not in np.load(file):
    p=np.load(file)['p']
    assert len(o.data.vertices)==len(p),name
    mat=np.array(o.matrix_world)
    if not np.allclose(mat,np.eye(4)):
     p=np.ascontiguousarray((p-mat[:3,3])@np.linalg.inv(mat[:3,:3]).T,dtype='f')
    o.data.vertices.foreach_set('co',p.ravel());o.data.update()
   else:
    old=o.data
    o.data=makemesh('R74 / '+name,file,old)
    if key.startswith('reclip') or key=='gate':
     o.data.transform(o.matrix_world.inverted())
     o.data.update()
    if not old.users:b.data.meshes.remove(old)
  else:
   o=b.data.objects.new(name,makemesh(name,file))
   group='桥隧与快速路' if key.startswith('span')else '路网'
   if key=='backfill':group='地形与水系'
   if key=='rim':group='校外环境'
   if key.startswith('vault')or key=='straddle':group='桥隧与快速路'
   b.data.collections[group].objects.link(o)
  if key.startswith('river_'):
   mat=b.data.materials.get('五山 / lake · 岸浅风纹')
   if mat and len(o.data.materials)>=2:o.data.materials[0]=mat
  o['R74']=key
 log('surfaces',len(M))
 for n,(op,dz,source) in actions.items():
  cnt[op]+=1
  if op in ('mesh','skip'):continue
  o=objects[n]
  if n in att:vehicle_angles(o,att[n])
  if op=='Z':
   if n in trees:
    o.delta_location+=Vector(trees[n])
    cnt['trees']+=1
   elif n.startswith('黑天鹅 · Cygnus atratus'):
    # Wave and swimming animation keys live on delta_location, not on location.
    o.location.z+=dz;cnt['birds']+=1
   elif n in tracks and change_animation(o,tracks[n]):cnt['curves']+=1
   else:o.delta_location.z+=dz
  else:
   modpoints(o,op)
 import runpy
 if park:runpy.run_path(str(F/'parkblender.py'))['apply'](F)
 log('moved',dict(cnt))
 views=read(D/'views.json')
 sc=makecams(views)
 log('world',sc.world.name,sc.view_settings.view_transform,sc.view_settings.look,sc.view_settings.exposure,'materials',len(b.data.materials))
 log('sky',[(o.name,o.data.type,o.data.energy) for o in sc.objects if o.type=='LIGHT' and o.data.type=='SUN'])
 if os.environ.get('TARGET'):
  target=Path(os.environ['TARGET'])
  assert not target.exists(),target
  b.context.preferences.filepaths.save_version=0
  log('saving',target)
  b.ops.wm.save_as_mainfile(filepath=str(target),compress=True,relative_remap=False)
  log('saved',target.stat().st_size)
 return sc
if __name__=='__main__':apply()

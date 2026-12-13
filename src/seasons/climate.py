# SPDX-License-Identifier: GPL-3.0-only
from studio import *
LABELS=['春 · 稻香草海','夏 · 宁荫湖','秋 · 牌坊门','冬 · 洪泽湖']
# Relative energy measured from 4K sky probes; azimuth from local east, counterclockwise.
SKY=[('qwantani_mid_morning_puresky',-21.0,.629,1.61),('qwantani_mid_morning_puresky',8.6,.65,1.93),('qwantani_late_afternoon_puresky',-152.3,.53,1.46),('kloofendal_28d_misty_puresky',-45.7,.39,1.17)]
def gpu():
 try:
  p=b.context.preferences.addons['cycles'].preferences;p.compute_device_type='METAL';p.refresh_devices()
  for d in p.devices:d.use=d.type=='METAL'
  return any(d.use for d in p.devices)
 except Exception as ex:print(ex);return False
def setup(s,i,metal):
 s.render.engine='CYCLES';s.cycles.device='GPU' if metal else 'CPU'
 s.render.resolution_x=3840;s.render.resolution_y=2160;s.render.resolution_percentage=100
 s.render.image_settings.file_format='PNG';s.render.image_settings.color_mode='RGB';s.render.image_settings.color_depth='16';s.render.fps=24;s.frame_end=240
 s.cycles.max_bounces=8;s.cycles.diffuse_bounces=3;s.cycles.glossy_bounces=4;s.cycles.transmission_bounces=5;s.cycles.transparent_max_bounces=12;s.cycles.volume_bounces=1
 s.cycles.samples=128;s.cycles.use_denoising=True;s.cycles.use_adaptive_sampling=True;s.cycles.adaptive_threshold=.018
 s.cycles.sample_clamp_indirect=7;s.cycles.blur_glossy=.48
 s.unit_settings.system='METRIC';s.view_settings.view_transform='AgX';s.view_settings.look='AgX - Medium High Contrast'
 s.render.use_motion_blur=True;s.render.motion_blur_shutter=.46
 s.render.filepath='//Renders/'+LABELS[i]+'/'
 w=s.world=D.worlds.new('天光 | '+LABELS[i]);w.use_nodes=True;t=w.node_tree
 name,az,power,ev=SKY[i]
 bg=t.nodes['Background'];env=nod(t,'TexEnvironment',-400,220)
 env.image=D.images.load(str(root/'assets'/(name+'.hdr')),check_existing=True)
 tex=nod(t,'TexCoord',-940,220);mapping=nod(t,'Mapping',-690,220)
 p=mapping.inputs['Rotation']
 # Equirectangular x=0.6001 implies azimuth −36°, 0.4700 implies +10.8°
 pos=radians((-36 if i!=3 else 10.8)-az)
 for frame,offset in [(1,0),(240,-.00073)]:
  p.default_value[2]=pos+offset;p.keyframe_insert('default_value',index=2,frame=frame)
 wire(t,tex,'Generated',mapping,0);wire(t,mapping,0,env,0);wire(t,env,0,bg,0);bg.inputs[1].default_value=power
 s.view_settings.exposure=ev
 w.cycles.sampling_method='MANUAL';w.cycles.sample_map_resolution=2048
 # winter morning haze is physically in the volume, not baked over the lens
 if i!=3:
  # Subtle distance-dependent blue air in the actual three-dimensional shooting volume.
  m=D.materials.new('湿空气 · '+LABELS[i]);m.use_nodes=True;nt=m.node_tree;nt.nodes.remove(nt.nodes.get('Principled BSDF'))
  vol=nod(nt,'VolumeScatter',-160,0);vol.inputs['Color'].default_value=(.59,.73,.97,1);vol.inputs['Density'].default_value=[.000165,.00019,.000198][i];vol.inputs['Anisotropy'].default_value=.22
  wire(nt,vol,0,nt.nodes.get('Material Output'),'Volume')
  a=Batch();a.cube(0,0,0,17700,18300,386);ob=add('天河 · 空气',a.finish('空气',[m]),s.collection,(-483,0,173));ob.display_type='WIRE'
 if i==3:
  m=D.materials.new('水面晨雾 | 参与介质');m.use_nodes=True;nt=m.node_tree;nt.nodes.remove(nt.nodes.get('Principled BSDF'))
  vol=nod(nt,'VolumeScatter',-160,0);vol.inputs['Color'].default_value=(.88,.93,.98,1);vol.inputs['Density'].default_value=.00086;vol.inputs['Anisotropy'].default_value=.39;wire(nt,vol,0,nt.nodes.get('Material Output'),'Volume')
  a=Batch();a.cube(0,0,0,345,315,78)
  ob=add('湖盆散射域',a.finish('雾层',[m]),s.collection,(-715,-188,31));ob.display_type='WIRE'
  d=D.lights.new('冬 · 低照角穿雾','SUN');d.energy=2.88;d.angle=radians(1.9);d.color=(1,.748,.515)
  ob=add(d.name,d,s.collection,(-650,-230,42));ob.rotation_euler=V((-.614,.629,-.477)).to_track_quat('-Z','Y').to_euler()
def lake():
 m=basic('湖光','618574',.085);t=m.node_tree;p=t.nodes.get('Principled BSDF')
 p.inputs['Transmission Weight'].default_value=.96;p.inputs['IOR'].default_value=1.333
 p.inputs['Base Color'].default_value=(.34,.49,.3,1);p.inputs['Roughness'].default_value=.024
 c=nod(t,'NewGeometry',-1720,0);q=nod(t,'VectorMath',-1510,0);q.operation='MULTIPLY';q.inputs[1].default_value=(.71,1.77,1);wire(t,c,'Position',q,0)
 for j,(sc,dist,rate) in enumerate(((1.8,.025,.066),(8.4,.0065,.21),(23,.0011,.39))):
  a=noise(t,q,0,sc,-1300+310*j,-j*360,'4D',2,.56);a.inputs['Distortion'].default_value=.21
  key(a.inputs['W'],'default_value',.3,rate*10+.3,1,240)
  u=nod(t,'Bump',-975+305*j,180-j*340);wire(t,a,0,u,'Height');u.inputs['Strength'].default_value=.61;u.inputs['Distance'].default_value=dist
  if j:wire(t,old,0,u,'Normal')
  old=u
 wire(t,old,0,p,'Normal')
 return m

# SPDX-License-Identifier: GPL-3.0-only
"""Place after climate.setup in R11. Read wetness from each active scene at render time."""
from studio import *
from wear import Layer
import seasons
WET='五山_雨后湿度'
HDR='overcast_soil_puresky.hdr'
PAVEMENT=('沥青 · 骨料','步道 · 混凝土','花岗岩 · 浅色步道','灰白花岗岩 · 火烧','横带 · 深色花岗岩','铺地 · 嵌缝砂浆','热熔道路黄线','热熔道路白线','盲道 · 赤砖','旧石 · 白桥','地缝 · 深灰砖','驳岸 · 腐殖土')
def wet_layer(m):
 s=Layer(m)
 if s.b is None:return
 sensor=s.node('Attribute',0,'当前场景降水残留')
 sensor.attribute_type='VIEW_LAYER';sensor.attribute_name=WET
 wet=sensor.outputs['Fac']
 nz=s.node('SeparateXYZ',1,'朝上表面')
 s.link(s.geo['True Normal'],nz.inputs[0])
 facing=s.remap(nz.outputs[2],.76,.991,0,1,2)
 v=s.noise((.406,.642,.573),5.4,2,'低洼 · 米制',True)
 grit=s.noise(4.2,4.1,2,'边缘 · 碎裂',True)
 threshold=s.calc('MULTIPLY_ADD',3,grit,.12,v)
 concave=s.remap(threshold,.385,.674,1,.28,4,'保水')
 pools=s.remap(threshold,.403,.482,1,0,4,'浅积水')
 factor=s.calc('MULTIPLY',3,facing,wet)
 soaked=s.calc('MULTIPLY',5,factor,concave)
 high=s.remap(factor,.42,.94,0,1,5)
 film=s.calc('MULTIPLY',6,high,pools)
 fill=s.calc('MULTIPLY_ADD',7,soaked,.32,s.calc('MULTIPLY',6,film,.68))
 s.coat((.405,.44,.471,1),soaked,8,'润湿骨料')
 base=s.b.inputs['Roughness']
 norm=s.b.inputs['Coat Normal']
 s.link(fill,s.b.inputs['Coat Weight']);s.b.inputs['Coat IOR'].default_value=1.333
 s.link(s.remap(film,0,.92,.155,.023,7,'水面反射'),s.b.inputs['Coat Roughness'])
 s.link(s.geo['Normal'],norm)
 rough=base.links[0].from_socket if base.is_linked else base.default_value
 s.link(s.calc('MULTIPLY',8,rough,s.calc('MULTIPLY_ADD',7,soaked,-.56,1.)),base)
 s.finish()
def install(scenes,hdr_path=None):
 image=D.images.load(str(hdr_path or root/'assets'/HDR),check_existing=True)
 for i,s in enumerate(scenes):
  s[WET]=0.;s.id_properties_ui(WET).update(min=0,max=1,soft_min=0,soft_max=1,description='共用路面在当前季节的留水量')
  s['五山_天况']='原光'
  w=s.world;t=w.node_tree
  bg=next(n for n in t.nodes if n.type=='BACKGROUND')
  src=next(n for n in t.nodes if n.type=='TEX_ENVIRONMENT')
  src.name='五山 · 原天光'
  w['五山_光强']=float(bg.inputs[1].default_value)
  m,density=seasons.atmosphere(s)
  m[seasons.DENSITY_BASE]=float(density.default_value)
  for ob in s.collection.objects:
   if ob.type=='LIGHT' and ob.data.type=='SUN':ob.data['五山_光强']=float(ob.data.energy)
  # A single world environment image is sampled at a time. Store the neutral sky on a spare node.
  sky=nod(t,'TexEnvironment',-450,-300);sky.image=image;sky.name='五山 · 阴天'
  mapping=nod(t,'Mapping',-720,-350)
  coord=next(n for n in t.nodes if n.type=='TEX_COORD')
  wire(t,coord,'Generated',mapping,0)
  for f in (1,240):
   socket=mapping.inputs['Rotation'];socket.default_value[2]=-.17+i*.81-(f-1)*.000039
   socket.keyframe_insert('default_value',index=2,frame=f)
  wire(t,mapping,0,sky,0)
  bg.location=(240,240);next(n for n in t.nodes if n.type=='OUTPUT_WORLD').location=(520,240)
  v=mix(t,src,0,sky,0,'MIX',0,-24,198);v.name='五山 · 云层';v.label='季节天空与漫射天空'
  wire(t,v,0,bg,0)
 count=0
 for m in list(D.materials):
  if m.name in PAVEMENT:
   wet_layer(m);count+=1
 print('WEATHER · pavement count',count,flush=True)

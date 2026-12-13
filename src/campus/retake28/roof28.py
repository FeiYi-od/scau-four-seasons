# SPDX-License-Identifier: GPL-3.0-only
"""Weathering and trim local to three existing roofs, isolated copies only."""
from pathlib import Path
from math import sin,cos,pi
import bpy,random
from arena.gym import Fabric,FINISH
D=bpy.data
TAG='三馆 · 28 波纹铝屋面与广场灯'
ROOFS=['主馆 / 双坡立边咬合屋面','西馆 / 五跨单坡采光顶','东馆 / 屋盖与东端网架']
def coat(src,i):
 m=src.copy();m.name='28 · 锁边铝面 '+str(i+1)
 t=m.node_tree;l=t.links.new
 b=next(n for n in t.nodes if n.type=='BSDF_PRINCIPLED')
 def node(kind,x,y,label=''):
  n=t.nodes.new('ShaderNode'+kind);n.location=x,y;n.label=label;return n
 def fit(sock,x,y,a0,a1,b0,b1):
  n=node('MapRange',x,y)
  l(sock,n.inputs[0])
  for k,u in enumerate((a0,a1,b0,b1)):n.inputs[k+1].default_value=u
  return n.outputs[0]
 P=node('NewGeometry',-2090,-1180).outputs['Position']
 # Streaks run down the roof pitches. A different rain exposure at each eave.
 vec=node('VectorMath',-1890,-1210,'顺坡水迹');vec.operation='MULTIPLY';l(P,vec.inputs[0]);vec.inputs[1].default_value=(.072,.98,.38) if i==1 else (1.21,.075,.39)
 n=node('TexNoise',-1670,-1170);n.inputs['Scale'].default_value=.71;n.inputs['Detail'].default_value=3.92;n.inputs['Roughness'].default_value=.59;l(vec.outputs[0],n.inputs[0])
 q=node('TexNoise',-1665,-1575);l(P,q.inputs[0]);q.inputs['Scale'].default_value=.113;q.inputs['Detail'].default_value=4.35
 mix=node('MixRGB',-1430,-1170);mix.inputs[0].default_value=.284;l(n.outputs[0],mix.inputs[1]);l(q.outputs[0],mix.inputs[2])
 mat=node('ValToRGB',-1210,-1150,'风雨与铝卷色差');l(mix.outputs[0],mat.inputs[0])
 g=1.17 if i==1 else 1.0
 for k,(e,y) in enumerate(zip(mat.color_ramp.elements,[(.29,(.335,.396,.471)),(.72,(.675,.705,.773))])):
  e.position=y[0];e.color=tuple(c*g for c in y[1])+(1.,)
 original=b.inputs['Base Color'].links[0].from_socket
 shade=node('MixRGB',-513,-1060);shade.blend_type='MULTIPLY';shade.inputs[0].default_value=.96;l(original,shade.inputs[1]);l(mat.outputs[0],shade.inputs[2]);l(shade.outputs[0],b.inputs['Base Color'])
 l(fit(mix.outputs[0],-962,-1355,.25,.72,.57,.361),b.inputs['Roughness'])
 b.inputs['Metallic'].default_value=.532
 normal=node('Bump',-490,-1498,'长向板面起伏');normal.inputs['Distance'].default_value=.0031;normal.inputs['Strength'].default_value=.43
 l(n.outputs[0],normal.inputs['Height'])
 if b.inputs['Normal'].is_linked:l(b.inputs['Normal'].links[0].from_socket,normal.inputs['Normal'])
 l(normal.outputs[0],b.inputs['Normal'])
 return m
def apply():
 if TAG in D.collections:return {'skipped':True}
 c=D.collections.new(TAG);D.collections['五山 · 全域共用'].children.link(c)
 stats={};r=random.Random(28039)
 for i,name in enumerate(ROOFS):
  o=D.objects[name]
  sid=next(s for s in o.material_slots if '立缝铝板' in s.name)
  sid.material=coat(sid.material,i)
  m=next(s for s in o.material_slots if '框架银' in s.name)
  m.material=m.material.copy();m.material.name='28 · 折脊扣合 %d'%i
  b=next(n for n in m.material.node_tree.nodes if n.type=='BSDF_PRINCIPLED')
  b.inputs['Roughness'].default_value=.416;b.inputs['Metallic'].default_value=.54
  b.inputs['Base Color'].default_value=(.346,.386,.417,1.)
  stats[name]=sid.name
 FINISH.update({'雨檐28':('bfc6c8',.373,.555),'收口28':('858d91',.468,.53),'油印28':('646763',.552,.51),'喷砂钢28':('343536',.403,.52),'路灯罩28':('e8e5cf',.25,.09)})
 m=Fabric(c);m.part('三馆 · 28 咬合节点及坡脚边沟')
 # Ridge shroud and individual cover plates over joints. Edge troughs at low eaves.
 for x0,x1,y,z in [(106.35,195.3,-547.9,23.61),(239.76,284.63,-526,21.65)]:
  n=round((x1-x0)/2.85)
  for j in range(n):
   x=x0+j*(x1-x0)/n;b=x0+(j+1)*(x1-x0)/n
   m.box(x,b-.006,y-.226,y+.226,z,z+.037,'雨檐28')
   m.box(x-.012,x+.019,y-.236,y+.236,z-.074,z+.041,'收口28')
   for dy in [-.187,.187]:
    m.column(x+.053,y+dy,z+.034,z+.047,.022,'油印28',6)
    # standing cover turns down into both skins
    m.bar((x,y+dy,z),(b-.006,y+dy,z),.038,.168,'雨檐28')
 for x0,x1,y,z in [(106.19,195.42,-511.53,22.14),(108.97,195.37,-586.42,22.07)]:
  m.box(x0,x1,y-.137,y+.137,z-.138,z-.105,'油印28')
  for dy in [-.14,.14]:m.box(x0,x1,y+dy-.013,y+dy+.013,z-.138,z+.059,'收口28')
  for j in range(48):
   x=x0+(x1-x0)*(j+.5)/48
   m.box(x-.027,x+.027,y-.164,y+.164,z+.047,z+.067,'雨檐28')
   if j%6==0:m.column(x,y,z-.52,z-.079,.082,'收口28',12)
 # Slender L luminaires at the edges of the pedestrian forecourts. Off in daylight.
 m.part('三馆 · 28 西广场灯')
 for x,y,h,a in [(56.64,-546.34,5.67,.54),(55.39,-530.47,5.59,-.36),(82.46,-549.2,5.9,2.71),(84.15,-535.5,5.81,3.45)]:
  m.box(x-.19,x+.19,y-.19,y+.19,.032,.153,'收口28')
  m.column(x,y,.153,.43,.128,'喷砂钢28',12)
  m.column(x,y,.36,h,.062,'喷砂钢28',16)
  for j in range(4):
   b=pi*.25+j*pi*.5;m.column(x+.166*cos(b),y+.166*sin(b),.15,.18,.019,'油印28',6)
  p=lambda u,z:(x+u*cos(a),y+u*sin(a),z)
  m.bar(p(-.064,h),p(1.195,h),.184,.083,'喷砂钢28')
  m.bar(p(.354,h-.046),p(1.12,h-.046),.132,.018,'路灯罩28')
 m.flush()
 return dict(roof_materials=stats,lamps=4,details=[o.name for o in m.parts])

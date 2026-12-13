# SPDX-License-Identifier: GPL-3.0-only
"""Rebuild the entry forecourt and the palm avenue on the actual west side of Yuehan Road.
Two press images in entrance.md, OSM gate 10878464249. Geometry sizes other than road width are estimates."""
import bpy,math,random
import numpy as np
from pathlib import Path
from math import pi,tau,sin,cos,sqrt,exp
from mathutils import Vector as V,Matrix as M
from arena.gym import Fabric,FINISH,material
import green
D=bpy.data
origin=V((-683.794,-487.591,0))
rot=.14471
tr=M.Translation(origin)@M.Rotation(rot,4,'Z')
def loc(x,y,z=0):return tr@V((x,y,z))
def soil(x,y,dem):
 a=(x+1780)*.5-.5;b=(1270-y)*.5-.5;i=int(a);j=int(b);u=a-i;v=b-j
 return float((dem[j,i]*(1-u)+dem[j,i+1]*u)*(1-v)+(dem[j+1,i]*(1-u)+dem[j+1,i+1]*u)*v)
def dust(m,scale=.57,grain=93):
 nt=m.node_tree;link=nt.links.new
 p=next((v for v in nt.nodes if v.type=='BSDF_PRINCIPLED'),None)
 if not p:return
 def node(typ,x,y):
  n=nt.nodes.new('ShaderNode'+typ);n.location=(x,y);return n
 uv=node('NewGeometry',-1610,-880)
 a=node('TexNoise',-1380,-715);a.inputs['Scale'].default_value=scale;a.inputs['Detail'].default_value=6.;a.inputs['Roughness'].default_value=.61;link(uv.outputs['Position'],a.inputs[0])
 g=node('TexNoise',-1380,-1060);g.inputs['Scale'].default_value=grain;g.inputs['Detail'].default_value=4.;g.inputs['Roughness'].default_value=.66;link(uv.outputs['Position'],g.inputs[0])
 blend=node('MixRGB',-1120,-710);blend.inputs[0].default_value=.45;link(a.outputs[0],blend.inputs[1]);link(g.outputs[0],blend.inputs[2])
 ramp=node('ValToRGB',-905,-737);v=ramp.color_ramp.elements
 v[0].position=.295;v[0].color=(.38,.31,.24,1);v[1].position=.616;v[1].color=(1.15,1.15,1.09,1)
 link(blend.outputs[0],ramp.inputs[0]);mixer=node('MixRGB',-612,-673);mixer.blend_type='MULTIPLY';mixer.inputs[0].default_value=.69
 c=p.inputs['Base Color']
 if c.is_linked:link(c.links[0].from_socket,mixer.inputs[1])
 else:mixer.inputs[1].default_value=c.default_value
 link(ramp.outputs[0],mixer.inputs[2]);link(mixer.outputs[0],c)
 b=node('Bump',-645,-1100);b.inputs['Strength'].default_value=.42;b.inputs['Distance'].default_value=.0068;link(g.outputs[0],b.inputs['Height'])
 if p.inputs['Normal'].is_linked:link(p.inputs['Normal'].links[0].from_socket,b.inputs['Normal'])
 link(b.outputs[0],p.inputs['Normal'])
def apply():
 c=D.collections.new('五山 · 粤汉路南端');D.collections['五山 · 全域共用'].children.link(c)
 r=random.Random(136775);u=r.uniform
 dem=np.load(Path(__file__).resolve().parent/'build/relief.npy',mmap_mode='r')
 def H(x,y):
  a,b,_=loc(x,y);return soil(a,b,dem)
 palette={'潮湿花岗岩':'a29d93','荔枝面':'aeaba3','石板浅灰':'b3b0a8','石板炭灰':'9e9a92','勒脚接缝':'554f45','路缘短石':'9c9b90','椰叶环痕':'665541','叶鞘过渡':'768345','风折叶':'84683c','叶柄绿':'67702f','叶柄枯':'99784f','根围':'5b4b39','旧枝':'684838'}
 leaves=['椰羽'+str(i) for i in range(5)]
 palette.update(dict(zip(leaves,['345027','486628','587a2c','75943b','3e642d'])))
 FINISH.update({k:(v,.75,.0) for k,v in palette.items()})
 for k in list(palette)[:6]:dust(material(k),.77,125.)
 for k in leaves:
  t=material(k).node_tree;mix=t.nodes.new('ShaderNodeMixShader');mix.inputs[0].default_value=.26;mix.location=(395,90)
  d=t.nodes.new('ShaderNodeBsdfTranslucent');d.inputs[0].default_value=green.e(palette[k]);d.location=(80,-324)
  p=t.nodes.get('Principled BSDF');out=t.nodes.get('Material Output');out.location=(662,104)
  t.links.new(p.outputs[0],mix.inputs[1]);t.links.new(d.outputs[0],mix.inputs[2]);t.links.new(mix.outputs[0],out.inputs[0])
 # Keep the original independent roadway light geometry.
 old=D.objects['粤汉路 · 棕榈及路灯']
 import bmesh
 bm=bmesh.new();bm.from_mesh(old.data)
 bad=[f for f in bm.faces if not any(k in old.data.materials[f.material_index].name for k in ('框架银','浅色搪瓷'))]
 bmesh.ops.delete(bm,geom=bad,context='FACES');bm.to_mesh(old.data);bm.free();old.data.update()
 m=Fabric(c);m.part('西南门外 · 退让广场与落客铺装')
 # Paving across the forecourt as shown in the wide-angle photo. CAD lengths estimated from the book-shaped wall.
 def lay(a,b,y0,y1):
  n=math.ceil((y1-y0)/.752)
  for j in range(n):
   left=a
   while left<b-.05:
    v=1.195 if left>a or j%2==0 else .595
    right=min(b,left+v);ya=y0+(y1-y0)*j/n;yb=y0+(y1-y0)*(j+1)/n
    pts=[(left+.003,ya+.003),(right-.003,ya+.003),(right-.003,yb-.003),(left+.003,yb-.003)]
    dh=u(-.0013,.0013)
    # Keep the plaza flush to adjacent roadway. Individual slab joints cut through to the darker bedding.
    def level(x,y):return H(x,y)+.138+dh
    top=[(x,y,level(x,y)) for x,y in pts];base=[(x,y,h-.24) for x,y,h in top]
    m.prism(base,top,r.choices(list(palette)[:4],[.059,.743,.173,.025])[0]);left=right
 lay(-18.76,18.76,-24.88,-8.17)
 for j in range(60):
  x=-18.74+.628*j
  m.box(x,x+.617,-8.28,-8.16,.085,.147,'路缘短石')
 # Recessed gully under trees outside pedestrian route.
 for x in (-15.14,15.14):
  m.box(x-.082,x+.082,-19.29,-8.25,.066,.141,'勒脚接缝')
  for i in range(254):
   y=-19.29+i*.0434
   m.box(x-.077,x+.077,y,y+.024,.14,.146,'石板炭灰')
 m.part('粤汉路 · 羽状复叶及老叶基')
 shrubs=[];trees=[]
 def plant(x,y,a):
  q=loc(x,y,H(x,y)-.079)
  shrubs.append((*q,u(0,tau),a,a*u(.82,1.16),a*u(.72,1.15)))
 # Match consecutive palm rows to the bend in the measured road centre line.
 for side in [-1,1]:
  for j in range(13):
   y=9.74+j*4.96+u(-.28,.28);x=side*(6.83+u(-.21,.21))-.021*max(y-14.79,0)
   base=H(x,y);height=u(8.83,11.76);bend=u(-.51,.44);lean=u(-.31,.32);width=u(.19,.276)
   def center(t):return V((x+bend*t*t+.092*sin(5.81*t),y+lean*t*t+.091*sin(4.7*t),base+height*t))
   last=None
   def radius(t):return width*(.92+.48*exp(-abs(t)*19)+.092*sin(t*5.1)+.066*cos(t*9))
   for i in range(-1,62):
    t=i/60;pt=center(t)
    ring=[pt+V((cos(k*tau/16),sin(k*tau/16),0))*radius(t)*(1+u(-.03,.026)) for k in range(16)]
    if last:
     for k in range(16):m.face([last[k-1],last[k],ring[k],ring[k-1]],'旧枝' if i<52 else '叶鞘过渡')
    last=ring
   for i in range(43):
    t=.021+i*.0194+u(-.002,.002)
    m.rod(center(t),center(t+u(.001,.0028)),radius(t)*1.022,'椰叶环痕',14)
   for k in range(17):
    a=k*tau/17;h=u(.11,.28);co=center(.002)
    m.rod(co+V((cos(a)*.19,sin(a)*.19,h)),co+V((cos(a)*u(.29,.42),sin(a)*u(.29,.42),-.047)),u(.021,.05),'根围',6)
   for i in range(18):
    a=2.39996*i+u(-.19,.19);older=i>15 and r.random()<.6
    down=u(1.48,2.49)*i/15+(.87 if older else 0)
    length=(1.76+1.22*sin(i*.155))*u(.88,1.174)
    org=center(1.014-i*.0056);A=V((cos(a),sin(a),0));S=V((-sin(a),cos(a),0));up=V((0,0,1))
    def at(t):return org+A*(length*t)+up*((2.51-1.2*i/17)*t+.76*4*t*(1-t)-down*t*t)+S*(.12*sin(4*t))
    for ix in range(10):
     m.rod(at(ix/10),at((ix+1)/10),.047-.0038*ix,'叶柄枯' if older else '叶柄绿',5)
    count=30 if j<6 else 21
    for k in range(count):
     t=.115+k*.87/count;w=(sin(t*pi)**.57)*u(.47,.837);dg=.036 if count==30 else .048
     for sign in [-1,1]:
      v=at(t);tip=v+S*(sign*w)+A*u(.068,.35)-up*w*u(.375,1.095)
      rear=v.lerp(tip,.46)+up*u(.04,.192)
      color='风折叶' if older else r.choice(leaves)
      m.face([v-A*dg*.58,rear-A*dg,tip,rear+A*dg,v+A*dg*.58],color)
   if j<=1:m.column(x,y,base+.128,base+.185,.689,'根围',30)
   for k in range(16):plant(x+side*u(.53,1.88),y+u(-2.1,2.1),u(.59,1.16))
  # Dense understory and a second, higher band of canopy. Leave the road clear.
  for j in range(11):
   y=1.1+j*5.8+u(-1.9,1.4);x=side*u(12.77,19.34)-max(y-14,0)*.02
   if side==1 and y<4:continue
   q=loc(x,y,H(x,y)-.18);s=u(1.96,2.96)
   trees.append((*q,u(0,tau),s,s*u(.91,1.15),s*u(1.14,1.47)))
   for k in range(17):plant(x+u(-2.86,2.86),y+u(-2.75,2.75),u(.98,2.04))
  for k in range(34):
   q=loc(side*u(8.7,15.5),u(-6.5,-4.65),.416)
   s=u(.55,1.26);shrubs.append((*q,u(0,tau),s,s*u(.92,1.24),s*u(.97,1.55)))
 m.flush()
 for o in m.parts:
  o.matrix_world=tr@M.Translation(o.location)
  if '羽状' in o.name:
   for slot in o.material_slots:
    if slot.material==material('旧枝') and D.materials.get('树皮 · 大王椰'):slot.material=D.materials['树皮 · 大王椰']
 for i,(kind,pts) in enumerate([('PH_island_tree_01_LOD1',trees),('PH_shrub_02_a_LOD1',shrubs[0::2]),('PH_shrub_03_b_LOD1',shrubs[1::2])]):
  green.emitter('粤汉路 · 两侧林缘 '+str(i),D.meshes[kind],pts,c,D.collections['种植原型'])
 bus=D.objects['校巴 · 中巴外观研究'].copy();bus.name='粤汉路 · 南向校巴';bus.animation_data_clear();bus.location=loc(-2.36,1.81,.116-min(v.co.z for v in bus.data.vertices)-.005);bus.rotation_euler=(0,0,rot-pi/2+.022)
 bus['停靠说明']='参考校方公开图，使用现有 VIS 配色中巴模型，停驻方向及时间推定。';c.objects.link(bus)
 print('SOUTH',len(trees),len(shrubs),tuple(bus.location),len(old.data.polygons),flush=True)
 return c

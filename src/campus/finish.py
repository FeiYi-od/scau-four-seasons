# SPDX-License-Identifier: GPL-3.0-only
"""Close-range surface response and everyday detail. Source meshes are shared with the original photographic studies."""
import bpy,random,math
from math import cos,sin,pi
D=bpy.data
def texture(m,hue=.17,sc=1.5):
 t=m.node_tree
 if t is None:return
 bs=next((n for n in t.nodes if n.type=='BSDF_PRINCIPLED'),None)
 if not bs:return
 l=t.links.new
 def node(ty,x,y):
  n=t.nodes.new('ShaderNode'+ty);n.location=(x,y);return n
 pos=node('NewGeometry',-1780,-1180);vec=node('VectorMath',-1540,-1030);vec.operation='MULTIPLY';vec.inputs[1].default_value=(1.79,1.79,.4);l(pos.outputs['Position'],vec.inputs[0])
 low=node('TexNoise',-1260,-1010);low.inputs['Scale'].default_value=sc;low.inputs['Detail'].default_value=6.21;low.inputs['Roughness'].default_value=.68;l(vec.outputs[0],low.inputs[0])
 high=node('TexNoise',-1260,-1470);high.inputs['Scale'].default_value=116;high.inputs['Detail'].default_value=3.78;l(pos.outputs['Position'],high.inputs[0])
 ramp=node('ValToRGB',-963,-1260);l(low.outputs[0],ramp.inputs[0])
 for k,(v,f) in enumerate([(.316,1-hue),(.73,1+hue*.32)]):
  e=ramp.color_ramp.elements[k];e.color=(f,f*.986,f*.972,1);e.position=v
 mul=node('MixRGB',-516,-834);mul.blend_type='MULTIPLY';mul.inputs[0].default_value=1
 if bs.inputs[0].is_linked:l(bs.inputs[0].links[0].from_socket,mul.inputs[1])
 else:mul.inputs[1].default_value=bs.inputs[0].default_value
 l(ramp.outputs[0],mul.inputs[2]);l(mul.outputs[0],bs.inputs[0])
 bump=node('Bump',-549,-1450);bump.inputs['Strength'].default_value=.38;bump.inputs['Distance'].default_value=.0022
 if bs.inputs['Normal'].is_linked:l(bs.inputs['Normal'].links[0].from_socket,bump.inputs['Normal'])
 l(high.outputs[0],bump.inputs['Height']);l(bump.outputs[0],bs.inputs['Normal'])
def build(layer,annual):
 r=random.Random(77303);group=layer('课间 · 公共生活')
 # R13 textured floor and brick colour use metric positions; surface details transition continuously.
 for m in list(D.materials):
  if m.name.startswith('SCAU · 馆 / ') and any(x in m.name for x in ('混凝土','屋面','立缝','石英砂','地面','搪瓷','封檐','花岗岩')):texture(m,.28 if '花岗' in m.name else .194)
  if m.name.startswith('五山 / ') and any(m.name.endswith(k) for k in ('concrete','plaster','cream','slate','granite','bluewall','pale','tin','ledge','ochre','brick','ash','brick2','terra','dust','tar','pavers')):texture(m,.22)
 mapping={'brick':'黛红面砖','brick2':'朱陶面砖','granite':'青灰条石','pavers':'花岗岩铺地','joint':'石材分缝','frame':'铝窗框','jade':'绿釉筒瓦'}
 repl={D.materials.get('五山 / '+k):D.materials.get('五山 | '+s) for k,s in mapping.items()}
 repl[D.materials.get('SCAU · 馆 / 花岗岩')]=D.materials.get('五山 | 花岗岩铺地')
 for o in list(D.objects):
  if o.type!='MESH' or not o.name.startswith(('校园车行','入口铺地','环廊 / ','树伞广场 / ','主馆 / ','西馆 / ')) and not o.get('地理编码'):continue
  for j,m in enumerate(o.data.materials):
   if repl.get(m):o.data.materials[j]=repl[m]
 humans=list({o.data.name:o for o in D.objects if o.name.startswith('访客') and o.type=='MESH'}.values())
 bikes=[o for o in D.objects if o.name.startswith(('通勤单车','电动自行车')) and o.type=='MESH']
 def add(src,name,x,y,z,a,scale=1):
  o=src.copy();o.animation_data_clear();o.name=name;o.location=(x,y,z);o.rotation_euler.z=a;o.scale*=scale;group.objects.link(o)
 def students(name,pts):
  pool=list(humans);r.shuffle(pool)
  for i,(x,y,z) in enumerate(pts):
   a=r.uniform(-pi,pi);add(pool[i%len(pool)],name+' · 课间',x,y,z,a,r.uniform(.973,1.033))
   if i%4==2 and name!="图书馆":add(pool[(i+5)%len(pool)],name+' · 同行',x+.86*cos(a),y+.86*sin(a),z,a+.42,r.uniform(.96,1.02))
 students('三馆',[(88.7,-539,.107),(87.5,-538.4,.107),(85.8,-531,.107),(90.4,-524.3,.107),(84.4,-558.1,.107),(73.6,-562.1,5.234),(74.6,-562.3,5.234),(88.2,-565.9,5.234),(91.1,-564.83,5.234),(44.4,-539.1,.105),(44.6,-544.7,.105),(45.3,-518.3,.105),(48.3,-513.5,.105),(35.2,-516.4,.105),(84.8,-551.92,.105),(97.1,-527.5,.105)])
 students('教四',[(664.1,-571,10.30),(679,-562,10.30),(680.7,-561.9,10.30),(660,-563,10.30),(702,-551.9,10.30),(716,-558,10.30),(717,-558.4,10.30),(753,-562,10.30),(739,-554,10.30),(770,-557,10.30),(794,-569.3,10.30),(655,-555,10.30),(649,-566,10.30)])
 students('西南门',[(-694,-485,.13),(-687.5,-481.2,.14),(-673,-480,.16),(-669,-485,.17),(-659,-484,.17),(-657,-479,.17)])
 a=math.radians(11.73)
 def lib(x,y,z):return -496+(x-9.92)*cos(a)-y*sin(a),19+(x-9.92)*sin(a)+y*cos(a),z
 pts=[lib(x,y,.097) for x,y in [(11.2,-43.3),(9.8,-42.8)]]
 pts+=[lib(x,-33.8+.512*k,.146*(k+1)+.011) for x,k in [(-10.3,14),(8.65,18),(-7.9,18),(7.9,19),(3.8,30),(-9.5,29)]]
 students('图书馆',pts)
 for x,y,z,n,ang in [(92.5,-541,.107,7,1.68),(43,-526,.106,5,1.5),(750,-549,10.3,12,1.38),(660,-550,10.3,7,1.53),(-699,-486,.11,5,1.63)]:
  for j in range(n):
   if r.random()<.15:continue
   add(r.choice(bikes),'停驻 · 车列',x+j*.85,y+r.uniform(-.25,.22),z,ang+r.uniform(-.145,.145))
 for x,y,z,a in [(83.1,-536.1,.108,1.57),(94.12,-508.48,.108,0.),(650.42,-566,10.31,0.),(699,-554,10.31,0.),(782,-552,10.31,0.)]:
  add(D.objects['木条长椅'],'休憩 · 庭院',x,y,z,a)
  add(D.objects['双桶分类箱'],'分类投放',x+1.87*cos(a),y+1.87*sin(a),z,a)

# SPDX-License-Identifier: GPL-3.0-only
"""Assemble the surveyed gatehouse, roof details, planted tree wells, thresholds and viewport proxies."""
import os,sys,json,random
from pathlib import Path
from math import cos,sin,tau
import bpy,numpy as np
from mathutils import Vector
root=Path(__file__).resolve().parent; os.chdir(root)
sys.path[:0]=[str(root),str(root/'arena'),str(root/'landmarks')]
import roofwork,viewport,history,route,green
from arena.gym import Fabric,FINISH
from finish import texture
D=bpy.data
rng=random.Random(110135);u=rng.uniform
co=D.collections['五山 · 全域共用']
c=D.collections.new('五山 · 建筑部件与庭园');co.children.link(c)
assert not D.collections.get('五山 · 建筑部件与庭园.001')
print('ROOFS',roofwork.build(c),flush=True)
history.build(c)
def pick(n):return next((i for i in D.objects if i.name.startswith('W%02d · '%n)),None)
if not pick(83):
 o=pick(82).copy();o.data=o.data.copy();o.name='W83 · 老传达室 · 标本园';o.data.name=route.details[-1][0];pick(82).users_collection[0].objects.link(o)
def cam(n,p,q,l):
 o=pick(n);o.location=p;v=Vector(q)-Vector(p);o.rotation_euler=v.to_track_quat('-Z','Y').to_euler();o.data.lens=l;o.data.dof.focus_distance=v.length
cam(83,*route.details[-1][1:])
cam(75,(-948.7,-21.76,4.17),(-923.1,-22.1,6.55),25)
cam(65,(-482.37,-23.52,1.59),(-485.21,-19.24,1.59),34)
cam(59,(-55.6,-580.55,1.96),(6,-530,7.52),36)
cam(62,(670.61,-558.61,12.41),(704,-574.9,15.8),28)
cam(63,(726.72,-550.65,12.49),(695,-574.3,17.12),31)
for ob in D.objects:
 if ob.name.startswith(('三馆 · 同行','三馆 · 课间')) and -546.64<ob.location.y<-543.1 and 38.31<ob.location.x<47.7:
  ob.location.z=.758
 if ob.name.startswith(('教四 · 课间','教四 · 同行')) and 715<ob.location.x<719:
  ob.location.x-=6.6;ob.location.y-=1
# Snap paint to the true triangulated surface. Never cast a shadow from paint.
road=D.objects['校园车行道'];rd=road.matrix_world.inverted_safe()
st=D.objects['中心虚线'];inv=st.matrix_world.inverted_safe()
from mathutils.bvhtree import BVHTree
bvh=BVHTree.FromPolygons([v.co.copy() for v in road.data.vertices],[p.vertices[:] for p in road.data.polygons])
for v in st.data.vertices:
 a=st.matrix_world@v.co
 pos,*_=bvh.ray_cast(rd@(a+Vector((0,0,4))),Vector((0,0,-1)),9)
 if pos!=None:v.co=inv@(road.matrix_world@pos+Vector((0,0,.0034)))
st.data.update();st.visible_shadow=False
# Remove unintended collisions in the west walk and in the pool drive.
rel=np.load(root/'build/relief.npy',mmap_mode='r')
def floor(x,y):
 i=(x+1780)/2-.5;j=(1270-y)/2-.5;a,b=int(i),int(j);f=i-a;g=j-b
 return float((1-g)*((1-f)*rel[b,a]+f*rel[b,a+1])+g*((1-f)*rel[b+1,a]+f*rel[b+1,a+1]))
beds=[(-37,-567,0,6.25),(-24,-568,0,4.88),(-9,-572,0,6.12),(24,-575,0,4.49),(39,-581,0,9.55),(289,-560,0,6.93),(299,-552,-5,-1),(42.2,-544.7,-1.9,.08)]
for ob in list(D.objects):
 if ob.type!='MESH' or not ob.name.startswith(('全域 · 乔木','全域 · 林下','全域 · flame','林缘 · 斑块')):continue
 for v in ob.data.vertices:
  x,y,z=v.co
  if abs(x+1216.051)<2.44 and abs(y-60.148)<2.36:
   v.co.x-=4.81;v.co.z+=floor(x-4.81,y)-floor(x,y)
  if not (-50<x<310 and -590<y<-540):continue
  for a,b,dx,dy in beds:
   if abs(x-a)<2.01 and abs(y-b)<1.7:
    v.co.x+=dx;v.co.y+=dy
    if a==42.2:v.co.z+=.68
    break
 ob.data.update()
# Real coping segments, recessed substrate, bronze edges and fern clusters.
FINISH.update({'旧烧面':('8e887f',.67,.07),'壤土':('47392d',.93,.01),'沿石':('aea89a',.79,.03),'铸边':('594d3a',.49,.47),'木条':('926a41',.56,.08)})
m=Fabric(c);m.part('庭院与泳馆 · 石砌树池')
under=[[],[],[]]
def well(x,y,z,r,fol=34):
 m.column(x,y,z-.19,z+.063,r-.11,'壤土',48)
 for j in range(16):
  a=j*tau/16+.002;b=(j+1)*tau/16-.002
  for ri,ro,h,k in [(r-.155,r,.124,rng.choice(['沿石','沿石','旧烧面'])),(r-.172,r-.153,.112,'铸边')]:
   m.slab([(x+rad*cos(ang),y+rad*sin(ang)) for rad,ang in [(ri,a),(ro,a),(ro,b),(ri,b)]],z-.09,z+h,k)
 for _ in range(fol):
  t=u(0,tau);rr=u(r*.32,r*.81);s=u(.28,.73)
  under[rng.randrange(3)].append((x+rr*cos(t),y+rr*sin(t),z+.05,u(0,tau),s,s*u(.65,1.11),s*u(.91,1.23)))
for a,b,dx,dy in beds:well(a+dx,b+dy,.757 if a==42.2 else .017,.948 if a==42.2 else 1.44)
for a,b in [(57.2,-553.13),(55,-535.6),(80.6,-557.7),(79.66,-537.1),(122.8,-494.9),(223,-554),(182,-594)]:well(a,b,.114,1.121)
for a,b in [(640,-568),(653,-576),(646,-554),(667,-568),(681,-553),(696,-552),(707,-554),(724,-552),(736,-553),(748,-553),(766,-556),(779,-555),(789,-556),(799,-555),(798,-571),(803,-593)]:well(a,b,10.436,1.265,21)
# True seasonal flower clusters give foreground, shade and parallax across a walk.
for i,(x,y,z,size) in enumerate([(46.3,-555.37,.11,.86),(56.3,-544.39,.116,.95),(-47.82,-559.15,.01,.88),(10.3,-568.37,.02,.97),(649.45,-571.63,10.39,.9),(689,-553.13,10.39,.78),(702.71,-554,10.39,1.13),(-502.28,-27.66,.073,.95),(-480.37,-24.69,.08,.89),(1216.45,627.04,.05,1.0),(1240.01,633.25,.05,1.19),(-935.63,-32.45,None,.96),(-933.31,-11.19,None,1.15),(-580.2,-341.42,None,.82),(-198.4,-226.13,None,.97)]):
 z=floor(x,y)+.035 if z==None or x>1200 else z
 well(x,y,z,1.271)
 a=u(0,tau);o=D.objects.new('花径增植 · 庭树',None);o.instance_type='COLLECTION';o.instance_collection=D.collections['苗圃 · bloom.'+['f0','f4','f3'][i%3]] if '苗圃 · bloom.'+['f0','f4','f3'][i%3] in D.collections else D.collections['苗圃 · bloom.f0']
 o.location=(x,y,z+.05);o.scale=(size,size*u(.82,1.12),size*u(.9,1.2));o.rotation_euler=(u(-.1,.1),u(-.13,.13),a);o.empty_display_size=.12;D.collections['春 · 物候与光照'].objects.link(o)
 q=D.objects.new('庭树 · 展叶',D.meshes['PH_tree_small_02_LOD1']);q.location=o.location;q.rotation_euler.z=a;q.scale=(1.9*size,1.84*size,2.13*size)
 for season in '夏秋冬':D.collections[season+' · 物候与光照'].objects.link(q)
for i,name in enumerate(['PH_fern_02_c','PH_fern_02_b','PH_shrub_02_a_LOD1']):green.emitter('树池 ∙ 林下 '+str(i),D.meshes[name],under[i],c,D.collections['种植原型'])
m.part('稻香园 · 长凳与用餐台')
for x,y in [(1207,638.04),(1209.22,638.04),(1211.44,638.04),(1228.1,638.32),(1230.4,638.32),(1232.7,638.32),(1235,638.32)]:
 z=floor(x,y)+.028
 for off,h,w in [(0,.742,.359),(-.68,.448,.17),(.68,.448,.17)]:
  for d in [-.57,.57]:
   m.box(x+d-.035,x+d+.035,y+off-.035,y+off+.035,z-.14,z+h,'烟灰粉末钢')
   m.box(x+d-.08,x+d+.08,y+off-.08,y+off+.08,z-.015,z+.025,'铸边')
  n=7 if not off else 3
  for k in range(n):m.box(x-.867,x+.867,y+off-w+k*(2*w/n),y+off-w+(k+1)*(2*w/n)-.008,z+h-.019,z+h+.032,'木条')
m.flush()
for key in ('沿石','壤土','旧烧面','木条'):
 mat=D.materials.get('SCAU · 馆 / '+key)
 if mat:texture(mat,.42,3.34)
# Preserve sky reflections at glancing angles. Use subtle glass variation at panel scale.
for mat in D.materials:
 if not mat.node_tree or not any(k in mat.name for k in ('灰玻 A','灰玻 B','蓝釉窗','玻璃幕墙','阴影玻璃','钢窗','廊窗','门玻璃','glassA','glassB','glassC','宾馆窗','窗蓝','窗绿')):continue
 nt=mat.node_tree; bs=next((n for n in nt.nodes if n.type=='BSDF_PRINCIPLED'),None)
 if not bs:continue
 bs.inputs['Coat Weight'].default_value=.68;bs.inputs['Coat Roughness'].default_value=.039;bs.inputs['Metallic'].default_value=u(.48,.69)
 g=nt.nodes.new('ShaderNodeNewGeometry');g.location=(-1560,562)
 v=nt.nodes.new('ShaderNodeTexVoronoi');v.location=(-1330,600);v.inputs['Scale'].default_value=.54;v.inputs['Randomness'].default_value=.018
 nt.links.new(g.outputs['Position'],v.inputs[0]);mx=nt.nodes.new('ShaderNodeMapRange');mx.inputs[3].default_value=.035;mx.inputs[4].default_value=.135;mx.location=(-1012,698);nt.links.new(v.outputs['Color'],mx.inputs[0]);nt.links.new(mx.outputs[0],bs.inputs['Roughness'])
# A small daylight reflector at the shaded stone, one additional editable fixture.
lamp=D.lights.new('南门题石 · 柔光板','AREA');lamp.energy=73;lamp.shape='DISK';lamp.size=3.25;lamp.color=(1,.917,.796)
lt=D.objects.new(lamp.name,lamp);lt.location=(-483.31,-22.51,3.23);lt.rotation_euler=(Vector((-484.43,-19.14,1.21))-lt.location).to_track_quat('-Z','Y').to_euler();c.objects.link(lt)
print('PROXY',viewport.apply(),flush=True)
for key in ['route.py','viewport.py']:
 txt=D.texts.get(key) or D.texts.new(key);txt.from_string((root/key).read_text());txt.use_module=False
txt=D.texts['先读我 · 五山.txt'];txt.from_string('五山全校 R19 | W01–W83。W00 环飞。\n运行 wushan_panel.py 打开五山侧栏。运行 viewport.py 可切换视口精模，渲染始终调用精模。\n地标、普通楼和花期种植的精度不同，细节按来源说明核对。W83 是标本园老传达室。\n\n'+txt.as_string())
for sc in D.scenes:
 sc.camera=pick(1);sc['五山全校版本']='R19'
bpy.context.preferences.filepaths.save_version=0
bpy.ops.wm.save_as_mainfile(filepath=str(root/'build'/os.getenv('FINISHED','Wushan_H.blend')),compress=True)

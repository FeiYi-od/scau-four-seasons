# SPDX-License-Identifier: GPL-3.0-only
"""Move the inscription in the 024 photograph to the C1 northwest entrance.
The sign, its steel brackets, planter and footing share a single measured transform.
"""
import bpy,bmesh,sys,math,random,importlib.util
from mathutils import Vector as V,Matrix
from math import pi,sin,cos
from pathlib import Path
from plaza28 import Part,finish,TITLE
import optics28 as op
D=bpy.data;label='竞赛馆 · 28 西北入口'
tag='C1 · 双面九字的正面轮廓'
angle=pi+.218
anchor=(96.86,-503.88,.021)
def relocate(col):
 mat=Matrix.Translation(anchor)@Matrix.Rotation(angle,4,'Z')@Matrix.Translation((-51.995,547.84,0))
 ob=D.objects[TITLE];wm=ob.matrix_world.copy()
 src=bmesh.new();src.from_mesh(ob.data)
 names={i for i,m in enumerate(ob.data.materials) if m.name.endswith(('透光字面','折边银灰'))}
 assert len(names)==2
 letters={v for f in src.faces if f.material_index in names for v in f.verts}
 assert len(letters)>10000
 dup=src.copy()
 bmesh.ops.delete(dup,geom=[v for v in dup.verts if not any(f.material_index in names for f in v.link_faces)],context='VERTS')
 me=D.meshes.new(tag)
 for m in ob.data.materials:me.materials.append(m)
 dup.to_mesh(me);dup.free();me.update()
 letter=D.objects.new(tag,me);col.objects.link(letter);letter.matrix_world=mat@wm
 bmesh.ops.delete(src,geom=list(letters),context='VERTS');src.to_mesh(ob.data);src.free();ob.data.update()
 shifted=[letter.name]
 for name in ['题名 · 镂空折梁与暗撑','题名 · 细草坪','入口 · 斜切锈钢花池及压边','入口 · 台阶旁的沿阶草','题名 · 收边和轮廓小灯座']:
  p=D.objects[name];p.matrix_world=mat@p.matrix_world
  col.objects.link(p)
  for c in list(p.users_collection):
   if c!=col:c.objects.unlink(p)
  shifted.append(name)
 ob.name='泳馆 · 东南登阶与休息平台'
 letter['依据']='照片 024 中门牌 C1，北侧竞赛馆西北门旁。花池、构件与字形比例按实景估计。'
 return shifted
def planted(col,leaf,greens,bark,x,y,z,rng,a,b,h,n):
 u=rng.uniform
 for k in range(14):
  phi=u(0,6.283);leaf.rod((x+.08*cos(phi),y+.09*sin(phi),z),(x+a*.7*cos(phi),y+b*.63*sin(phi),z+h*u(.26,.61)),.014,.005,bark)
 for k in range(n):
  phi=u(0,6.283);q=u(.016,.999);amp=(1-q**2)**.5*u(.78,1.09)
  xc=x+a*cos(phi)*amp;yc=y+b*sin(phi)*amp;zc=z+.11+h*q*u(.81,1.08)
  d=V((cos(phi),sin(phi),q*.74))+V((u(-.39,.39),u(-.39,.39),u(-.25,.29)))
  d.normalize();side=d.orthogonal().normalized()
  cut=V((xc,yc,zc));axis=d*u(.057,.157);trans=side*axis.length*u(.155,.31)
  m=rng.choice(greens[:4] if q<.66 else greens[2:])
  bend=V((0,0,u(-.021,.043)))
  leaf.face([cut,cut+.46*axis-trans,cut+axis+bend,cut+.49*axis+trans],m)
def ground(col):
 r=random.Random(70347)
 tones=[finish('北坪石 '+str(i),c,.59,.024,b) for i,(c,b) in enumerate([('a7a199','bfbab2'),('89847e','aba69d'),('a19d94','b7b1aa'),('959388','bbb6b0'),('99958d','aba4a0')])]
 precast=finish('踏步花岗岩','888882',.62,.02,'aaa9a7')
 detail=finish('接缝','504c46',.68,.19,'65605c')
 rust=finish('北门耐候钢','573228',.56,.37,'915542')
 beds=finish('床面','302923',.88,.02,'564637')
 dark=finish('树皮','38322b',.86,.01,'6e5e45')
 metals=finish('斜向照明杆','363537',.41,.37,'545455')
 ly=finish('灯具反射面','f2ebd3',.27,.23)
 p=Part('C1 · 西北平台和五级花岗岩');q=Part('C1 · 北侧铺装和细缝')
 # Match the ground on either side of the existing block and retain the through path.
 q.box(84.95,117.10,-504.51,-496.95,-.189,.097,detail)
 for k in range(27):
  x=85.0+k*1.183
  for j in range(12):
   y=-504.47+j*.624
   if x<103.53 and y<-501.97:continue
   q.box(x+.003,x+1.180,y+.002,y+.622,.089,r.uniform(.104,.106),r.choices(tones,[6,1,6,2,3])[0])
 # Shared datum for all walking contact, longitudinal carved joints set 0.3 mm below the tread.
 p.box(103.0,116.6,-512.80,-504.08,-.16,.757,precast)
 for j in range(11):
  x=103.53+1.21*j
  p.box(x,x+.0052,-510.63,-504.11,.755,.7573,detail)
 for j in range(10):
  y=-510.41+.633*j
  p.box(103.,116.58,y,y+.0053,.753,.7576,detail)
 for j in range(5):
  y=-502.35-.353*j;z=.105+.1304*(j+1)
  p.box(105.2,115.6,y-.357,y,.072,z-.015,precast)
  for k in range(8):
   x=105.204+k*1.3
   p.box(x,x+1.294,y-.355,y+.028,z-.027,z,r.choice(tones[:3]))
  for j2 in range(3):
   y2=y-.012-j2*.022
   p.box(105.23,115.57,y2-.008,y2,z-.0025,z+.0006,detail)
 p.build(col,.0019);q.build(col,.001)
 plant=Part('C1 · 两侧花池与路灯');leaf=Part('C1 · 修剪灌丛与散叶')
 greens=[finish('北门灌丛 '+str(j),s,.64,.012) for j,s in enumerate(('273720','2b4924','485b27','677237','849342','aeba59'))]
 for mat in greens:
  t=mat.node_tree;out=t.nodes.get('Material Output');bs=t.nodes.get('Principled BSDF')
  tr=t.nodes.new('ShaderNodeBsdfTranslucent');tr.inputs[0].default_value=mat.diffuse_color
  mix=t.nodes.new('ShaderNodeMixShader');mix.inputs[0].default_value=.237;t.links.new(bs.outputs[0],mix.inputs[1]);t.links.new(tr.outputs[0],mix.inputs[2]);t.links.new(mix.outputs[0],out.inputs[0])
  tr.location=(-112,-277);mix.location=(312,123);out.location=(541,110)
 for low,high,y,dy in [(102.85,105.2,-502.356,2.27),(115.6,116.53,-502.36,2.13),(88.24,92.4,-503.15,1.51)]:
  plant.solid([(low,y-dy,.071),(high,y-dy,.071),(high,y,.071),(low,y,.071)],[(low,y-dy,.765),(high,y-dy,.765),(high,y-.412,.765),(low,y-.412,.765)],rust)
  plant.box(low+.052,high-.052,y-dy+.045,y-.463,.759,.783,beds)
  for x in [low+.84,low+1.69,low+2.54,low+3.39]:
   if x<high:plant.rod((x,y,.094),(x,y-.41,.773),.005,.005,detail)
  n=max(1,round((high-low)/.72))
  for k in range(n):
   for d in range(2):
    x=low+(k+.5)*(high-low)/n;y0=y-.58-(dy-.54)*(.25+d*.45)
    planted(col,leaf,greens,dark,x,y0,.783,r,.39,.397,r.uniform(.38,.63),610)
 for i in range(12):
  x=92.94+.646*i;y=-505.14+(x-96.84)*.218
  planted(col,leaf,greens,dark,x,y,.803,r,.327,.325,r.uniform(.21,.43),412)
 # Slender pedestrian luminaire. No artificial fill light.
 for x,y,h in ((91.35,-506.63,5.83),):
  plant.box(x-.154,x+.154,y-.154,y+.154,.07,.168,metals)
  plant.box(x-.059,x+.059,y-.059,y+.059,.111,h,metals)
  plant.box(x-.053,x+.733,y-.063,y+.063,h-.078,h,metals)
  plant.box(x+.076,x+.678,y-.046,y+.046,h-.084,h-.077,ly)
 plant.build(col,.0035);leaf.build(col)
 return [len(a.f) for a in (p,q,plant,leaf)]
def route(i,t):
 if i==8:
  return op.vcam(t,(102.12,-490.37,1.63),(100.66,-491.85,1.671),(99.78,-509.75,3.67),(100.27,-509.78,3.84),22.8,.082,8.0)
 if i==4:
  return op.vcam(t,(98.23,-494.01,1.48),(99.88,-494.53,1.42),(96.86,-503.88,1.42),(96.82,-503.94,1.36),32.8,.012,6.3)
def cameras():
 original=op.route;data={}
 op.route=lambda i,t:route(i,t) if i in (4,8) else original(i,t)
 op.labels[3]='竞赛馆西北门 · 馆名';op.labels[7]='从树伞到 C1'
 try:
  for i in (8,4):
   ob=op.get(i);ob.name='G%02d · '%i+op.labels[i-1];ob.data.name=ob.name
   ob['曝光 EV']={4:1.39,8:1.42}[i]
   d=op.animate(ob,i);d.update(name=ob.name,ev=ob['曝光 EV'],sky=ob['天光角度']);data['G%02d'%i]=d
   if i==8:
    j=op.original(18);old=j.copy();old.data=j.data.copy();old.name='28b · 泳馆东南登阶';j.users_collection[0].objects.link(old)
    j['曝光 EV']=ob['曝光 EV'];d=op.animate(j,8);d.update(name=j.name,ev=j['曝光 EV'],sky=j['天光角度']);data['J18']=d
   for cam in [o for o in D.objects if o.type=='CAMERA' and o.name.startswith('W78 · ' if i==4 else 'W57 · ')]:
    if i==4:cam.name='W78 · 体育馆 · 竞赛馆西北门题名'
    op.direct(cam,i,.5);cam['C1 实景对位']='竞赛馆西北门';cam['夏季曝光补偿']=ob['曝光 EV']-1.26
 finally:op.route=original
 return data
def walker():
 path=Path(__file__).resolve().parents[1]/'retake25/walk25.py'
 s=importlib.util.spec_from_file_location('north_steps',path);m=importlib.util.module_from_spec(s);s.loader.exec_module(m)
 spec=('三馆 · 课间.013',34,169,101.5,109.77,-507.49,pi/2,.857,1.135,.21)
 ob=D.objects[spec[0]]
 m.floor=lambda *a:(.7558,0)
 return m.setup(ob,spec)
def apply():
 if D.collections.get(label):return {'exists':True}
 col=D.collections.new(label);D.objects[TITLE].users_collection[0].children.link(col)
 moved=relocate(col);built=ground(col);shots=cameras();gait=walker()
 return dict(assemblies=moved,anchor=anchor,azimuth=angle,meshes=built,cams=shots,gait=gait)

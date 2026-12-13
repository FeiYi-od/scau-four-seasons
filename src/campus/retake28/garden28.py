# SPDX-License-Identifier: GPL-3.0-only
"""Competition stairs, pole-supported young trees and flutter in real mesh space."""
from math import sin,cos,pi
from random import Random
from mathutils import Vector as V
import bpy,numpy as np
from plaza28 import Part,finish
D=bpy.data;LABEL='C1 · 踏步和庭树'
def native(name,c,t):
 m=finish(name,c,.592,.014,t)
 tree=m.node_tree;ns=tree.nodes;ls=tree.links;ob=ns.get('Material Output');b=ns.get('Principled BSDF')
 t=ns.new('ShaderNodeBsdfTranslucent');t.location=(240,-90)
 ls.new(b.inputs['Base Color'].links[0].from_socket,t.inputs[0])
 mix=ns.new('ShaderNodeMixShader');mix.location=(516,175);mix.inputs[0].default_value=.31
 ls.new(b.outputs[0],mix.inputs[1]);ls.new(t.outputs[0],mix.inputs[2]);ls.new(mix.outputs[0],ob.inputs[0]);ob.location=(738,175)
 return m
def sapling(col,x0,y0,H,r,materials,k):
 u=r.uniform;leaves,wood,bark,strap=materials
 stem=Part('C1 · 庭树 %02d 枝干'%k);blade=Part('C1 · 庭树 %02d 复叶'%k)
 base=V((x0,y0,.774));spring=r.random()*2*pi;Z=V((0,0,1))
 def trunk(t):
  return base+V((H*t*(.043*sin(.9+spring+1.97*t)+.012*sin(17*t)),.032*H*t*cos(2.91*t+spring),t*H))
 def unit(a):return V((cos(a),sin(a),0))
 for j in range(20):
  stem.rod(trunk(j/20),trunk((j+1)/20),.057*(1-j*.0465),.057*(1-(j+1)*.0465),bark)
 # Individual compound leaves follow the outer twigs. Veins form real folds.
 def compound(p,a,sl,tone):
  dx=unit(a);dy=unit(a+pi/2);L=u(.153,.309)
  def joint(t):return p+dx*L*t+Z*L*(t*sl+.26*sin(t*2.69))
  stem.rod(p,joint(.53),.0019,.0013,leaves[tone]);stem.rod(joint(.53),joint(1.),.0013,.00045,leaves[tone])
  for j in range(4):
   for side in (-1,1):
    o=joint(.22+j*.23+side*.033);size=u(.851,1.18)*(.97-.092*j)
    e=o+L*(.159*dx+dy*.302*side+Z*u(-.201,.116))*size
    d=(e-o).cross(Z).normalized()*(e-o).length*u(.132,.202)
    mid=(e-o)*.48+o+Z*.007
    belly=mid+Z*.0029
    mat=leaves[max(0,min(4,tone+r.choice([0,0,1,-1])))]
    blade.face([o,mid-d,e,belly],mat);blade.face([o,belly,e,mid+d],mat)
 for j in range(24 if k==1 else 18):
  t=.36+j*.025+u(-.015,.012);q=trunk(t)
  a=spring+j*2.399+u(-.22,.22);d=unit(a)
  length=min((1.13-t)*.776,.41)*H*u(.62,1.07)
  mid=q+length*(d*.47+Z*.18);tip=q+length*(d+Z*u(.204,.399))
  stem.rod(q,mid,.017,.009,bark);stem.rod(mid,tip,.009,.0028,bark)
  for b in range(6):
   az=a+(1 if b%2 else -1)*u(.48,1.27)
   p=q.lerp(mid,.59+b*.136) if b<3 else mid.lerp(tip,.147+(b-3)*.295)
   fork=unit(az);p1=p+(fork*.38+Z*u(.07,.23))*length*u(.71,1.19)
   stem.rod(p,p1,.0062,.0017,bark)
   for w in range(5):
    m=p.lerp(p1,.281+w*.164);phi=az+(-1)**w*u(.46,1.66)
    t1=m+unit(phi)*u(.117,.304)+Z*u(.023,.17)
    stem.rod(m,t1,.0026,.0011,bark)
    for f in range(3):
     compound(m.lerp(t1,.55+.214*f),phi+(-1)**f*u(.24,1.14),u(-.29,.63),r.choice([1,1,2,2,3,4]))
 ob=stem.build(col);leaf=blade.build(col)
 support=Part('C1 · 庭树 %02d 支撑'%k)
 h=trunk(.327)
 for i in range(3):
  a=i*(pi*2/3)+1.32
  support.rod(base+unit(a)*.676,h+unit(a)*.053,.024,.021,wood)
 for j in range(4):support.rod(h+Z*(.019*j),h+Z*(.019*j+.015),.083,.083,strap)
 support.build(col)
 for o in (ob,leaf):
  n=len(o.data.vertices);src=np.empty((n,3),'f4');o.data.vertices.foreach_get('co',src.ravel())
  xyz=src+np.asarray(o.location,'f4');x,y,z=(xyz-np.array(base)).T
  amp=np.clip((z-H*.341)/(.67*H),0,1.2)**1.72
  o.shape_key_add(name='无风',from_mix=False)
  for j in range(2):
   key=o.shape_key_add(name=('迎风','回摆')[j],from_mix=False);key.slider_min=-1
   dist=np.column_stack([.043*amp,.021*amp,.004*amp]) if not j else np.column_stack([amp*.014*np.sin(x*1.86+y),amp*.013*np.cos(y*2.32),amp*.026*np.sin(x*1.46-z)])
   key.data.foreach_set('co',np.ascontiguousarray(src+dist,dtype='f4').ravel())
   for fr in range(-6,334,5):
    q=fr/24;key.value=.64*sin(q*2.06+.3*k+.503*j)+.231*sin(q*3.44+1.593*k-.34*j)+.118*cos(5.91*q-.35*k)
    key.keyframe_insert('value',frame=fr)
 return len(leaf.data.polygons)
def apply():
 if LABEL in D.collections:return {'exists':True}
 col=D.collections.new(LABEL);D.objects['C1 · 西北平台和五级花岗岩'].users_collection[0].children.link(col)
 bar=finish('北楼梯拉丝栏杆','a6a6a2',.32,.69,'c0c0ba')
 light=finish('麻面防滑条','b0afa9',.628,.022,'cac6ba')
 mat=finish('踏板阴槽','555756',.758,.022,'686860')
 b=Part('C1 · 二层踏步鼻口与中央扶手')
 for i in range(33):
  y=-513.02-i*.30;z=.09+5.13*(i+1)/33
  for j in range(4):
   x=98.53+j*1.45
   b.box(x,x+1.444,y-.111,y+.024,z-.041,z+.005,light)
   b.box(x,x+.008,y+.0001,y+.0035,z-.154,z-.029,mat)
  for k in range(2):b.box(98.53,104.32,y-.039-k*.032,y-.034-k*.032,z+.003,z+.008,mat)
 for x in (101.43,):
  for k in range(0,33,4):
   y=-513.17-k*.3;z=.09+5.13*(k+1)/33
   b.rod((x,y,z-.04),(x,y,z+.911),.022,.022,bar);b.rod((x,y,z),(x,y,z+.053),.065,.06,bar)
  for h in (.67,.91):
   b.rod((x,-513.17,.09+5.13/33+h),(x,-522.77,5.22+h),.024,.024,bar)
   b.rod((x,-513.17,.09+5.13/33+h),(x,-512.94,.09+5.13/33+h),.024,.024,bar)
   b.rod((x,-522.77,5.22+h),(x,-523.31,5.22+h),.024,.024,bar)
 b.build(col,.0013)
 r=Random(8263)
 leaves=[native('北坪树叶 '+str(i),l,h) for i,(l,h) in enumerate([('273421','526529'),('3d4c20','677627'),('47581e','758932'),('526225','91a43c'),('697131','b0b850')])]
 mats=leaves,finish('木撑','604733',.78,.013,'93745a'),finish('庭树枝干','4e3f32',.76,.019,'7f6b58'),finish('绕带','47453f',.707)
 return {'stair_edges':33,'mesh_leaf_faces':[sapling(col,x,y,h,r,mats,i) for i,(x,y,h) in enumerate([(103.63,-503.41,5.29),(89.42,-504.26,5.43)],1)]}

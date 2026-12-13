# SPDX-License-Identifier: GPL-3.0-only
"""Replace the level sports gallery barriers. R28, in metres, no file or camera operations."""
import math
import bpy, bmesh
from mathutils import Vector as V, Matrix
D=bpy.data
PREFIX='三馆 · 28 连廊收边'
BASE='三馆 · 踢脚压板及立杆连接'
# XY centre lines from the existing campus survey, retaining the actual bridge grades.
RUNS={
 '环廊 / 西端回转坡道与大台阶':[
   (-45.95,-558.66,-1.86,-558.66,3.18)],
 '环廊 / 西侧楼梯与跨街连桥':[
   (-1.76,-568.26,19.6,-568.26,3.18),
   (44.85,-568.26,96.58,-568.26,5.22),
   (46.74,-560.25,96.3,-560.25,5.22)],
 '环廊 / 主馆南、西侧':[
   (98.32,-522.93,96.27,-559.99,5.22),
   (96.56,-568.45,96.56,-588.33,5.22),
   (96.56,-588.33,109.53,-588.33,5.22),
   (109.53,-591.75,213.5,-590.17,5.22),
   (213.5,-590.17,213.5,-580.46,5.22)]}
def axis(line):
 x,y,X,Y,z=line
 p=V((x,y,z));d=V((X-x,Y-y,0))
 return p,d.normalized(),V((d.y,-d.x,0)).normalized(),d.length

def cut(ob,lines):
 # Each of gym.Fabric.rail's old beams is an isolated hexahedron. Select whole
 # disconnected components by their centreline. This preserves every stone wear attribute.
 me=ob.data
 assert me.users==1
 masks={i for i,m in enumerate(me.materials) if m.name in ['SCAU · 馆 / 烟灰粉末钢','SCAU · 馆 / 框架银']}
 assert len(masks)==2
 bm=bmesh.new()
 bm.from_mesh(me)
 done=set()
 targets=[]
 bars=[axis(line) for line in lines]
 counts=[0]*len(lines)
 for f in bm.faces:
  if f.material_index not in masks or f in done:continue
  comp={f};stack=[f]
  while stack:
   t=stack.pop()
   for e in t.edges:
    for z in e.link_faces:
     if z not in comp:stack.append(z);comp.add(z)
  done.update(comp)
  verts={v for g in comp for v in g.verts}
  assert len(verts)==8 and len(comp)==6 and all(g.material_index in masks for g in comp)
  center=ob.matrix_world@(sum((v.co for v in verts),V())/8)
  for j,(start,d,normal,length) in enumerate(bars):
   c=center-start
   if abs(c.dot(normal))<.001 and -.001<c.dot(d)<length+.001 and .1<c.z<1.14:
    # Do not consume perpendicular rails where the turns share an end post.
    if any(abs(((ob.matrix_world@v.co)-start).dot(normal))>.049 for v in verts):continue
    targets.extend(verts);counts[j]+=1;break
 # At the two right-angle corners both runs own an old end post in the same place.
 for n,(_,_,_,length) in zip(counts,bars):
  expected=math.ceil(length/1.48)*6+4
  assert abs(n-expected)<=1,(ob.name,n,expected)
 # The west return has one duplicate at the diagonal joint, removed with the adjacent post.
 extra=1 if '西端回转' in ob.name else 0
 assert sum(counts)==extra+sum(math.ceil(l/1.48)*6+4 for _,_,_,l in bars),(ob.name,counts)
 bmesh.ops.delete(bm,geom=targets,context='VERTS')
 bm.to_mesh(me);bm.free();me.update()
 return sum(counts)

def finish(label,rgb,rough,metal,stone=False):
 name='28 · 护栏 / '+label
 if name in D.materials:return D.materials[name]
 m=D.materials.new(name);m.use_nodes=True
 c=tuple(((v/255+.055)/1.055)**2.4 for v in rgb)
 m.diffuse_color=(*c,1);m.roughness=rough;m.metallic=metal
 t=m.node_tree;bs=next(n for n in t.nodes if n.type=='BSDF_PRINCIPLED')
 bs.inputs['Metallic'].default_value=metal
 def node(k,x,y):
  n=t.nodes.new('ShaderNode'+k);n.location=(x,y);return n
 link=t.links.new
 geo=node('NewGeometry',-1240,130)
 shape=node('VectorMath',-1040,170);shape.operation='MULTIPLY'
 shape.inputs[1].default_value=(2.4,2.4,.76) if stone else (1,1,.37)
 link(geo.outputs['Position'],shape.inputs[0])
 macro=node('TexNoise',-820,160);macro.inputs['Scale'].default_value=1.6 if stone else 2.8
 macro.inputs['Detail'].default_value=4.;link(shape.outputs[0],macro.inputs[0])
 tint=node('MixRGB',-500,290)
 link(macro.outputs['Fac'],tint.inputs[0])
 for i,w in enumerate((.60,1.33) if stone else (.74,1.2),1):tint.inputs[i].default_value=(*(v*w for v in c),1)
 link(tint.outputs[0],bs.inputs['Base Color'])
 fine=node('TexNoise',-805,-175);fine.inputs['Scale'].default_value=185 if stone else 108
 fine.inputs['Detail'].default_value=2.1;link(geo.outputs['Position'],fine.inputs[0])
 gloss=node('MapRange',-510,-75);gloss.inputs[3].default_value=rough-.16;gloss.inputs[4].default_value=rough+.16
 link(fine.outputs['Fac'],gloss.inputs[0]);link(gloss.outputs[0],bs.inputs['Roughness'])
 bump=node('Bump',-275,-230);bump.inputs['Strength'].default_value=.25 if stone else .12
 bump.inputs['Distance'].default_value=.0014 if stone else .00016
 link(fine.outputs['Fac'],bump.inputs['Height']);link(bump.outputs[0],bs.inputs['Normal'])
 return m

Z=V((0,0,1))
class Pieces:
 def __init__(self):
  self.v=[];self.f=[];self.mat=[]
 def sweep(self,p,q,u,w,h,k,bevel=0,nut=False):
  # Plane (u,v) is right-handed around q-p. Return chamfer geometry for side highlights.
  v=(q-p).normalized().cross(u)
  a,b=w/2,h/2;t=bevel
  if nut:xy=[(a*math.cos(i*math.pi/3),b*math.sin(i*math.pi/3)) for i in range(6)]
  elif t:xy=[(-a+t,-b),(a-t,-b),(a,-b+t),(a,b-t),(a-t,b),(-a+t,b),(-a,b-t),(-a,-b+t)]
  else:xy=[(-a,-b),(a,-b),(a,b),(-a,b)]
  n=len(xy);start=len(self.v)
  for e in (p,q):self.v.extend(tuple(e+u*i+v*j) for i,j in xy)
  self.f.append(tuple(range(start+n-1,start-1,-1)))
  self.f.append(tuple(range(start+n,start+2*n)))
  for i in range(n):
   l=start+i;r=start+(i+1)%n
   self.f.append((l,r,r+n,l+n))
  self.mat.extend([k]*(n+2))
 def make(self,name,c,mats,old=None):
  m=D.meshes.new(name);m.from_pydata(self.v,[],self.f)
  for mat in mats:m.materials.append(mat)
  m.polygons.foreach_set('material_index',self.mat)
  assert not m.validate()
  m.update()
  if old is None:
   o=D.objects.new(name,m);c.objects.link(o)
   origin=sum((V(a) for a in o.bound_box),V())/8
   o.location=origin;m.transform(Matrix.Translation(-origin))
  else:
   o=old;m.transform(o.matrix_world.inverted());o.data=m
  o['连廊修订']=28
  return len(m.polygons)

def apply():
 if PREFIX in D.collections:return {'exists':True}
 foot=D.objects[BASE]
 c=D.collections.new(PREFIX)
 D.objects[next(iter(RUNS))].users_collection[0].children.link(c)
 mats=[finish('暖灰窄扁钢',(141,132,117),.42,.54),finish('扶手磨边',(177,165,144),.335,.69),
       finish('嵌口',(77,72,62),.58,.33),finish('浅色矮坎',(190,185,177),.73,.03,True),
       finish('锚固件',(115,109,97),.43,.61)]
 feet=Pieces();report={'lines':[],'faces':0,'removed':0};counter=0
 for name,lines in RUNS.items():
  report['removed']+=cut(D.objects[name],lines)
  for line in lines:
   counter+=1
   start,d,r,L=axis(line)
   P=lambda t,s,h:start+d*t+r*s+Z*h
   n=math.ceil(L/1.48)
   pitch=(L-.127)/n
   section=Pieces()
   # Thin horizontal rail sits over stone upstand. No mid-height secondary horizontal.
   for j in range(n):
    a=.0635+j*pitch;b=a+pitch
    A=a if j else .002;B=b if j<n-1 else L-.002
    section.sweep(P(A+.002,0,.069),P(B-.002,0,.069),r,.171,.155,3,.004)
    section.sweep(P(A+.001,0,1.099),P(B-.001,0,1.099),r,.079,.061,1,.004)
    section.sweep(P(a,0,1.064),P(b,0,1.064),r,.059,.015,2)
    section.sweep(P(a,0,.193),P(b,0,.193),r,.050,.025,0,.002)
    for i in range(1,12):
     t=a+pitch*i/12
     section.sweep(P(t,0,.197),P(t,0,1.061),d,.017,.047,0,.00125)
   # 3–4 mm recessed splice lines. Hidden spine keeps each 1.5 m rail run continuous.
   section.sweep(P(.005,0,.068),P(L-.005,0,.068),r,.160,.144,2)
   section.sweep(P(.005,0,1.1),P(L-.005,0,1.1),r,.071,.048,2)
   for i in range(n+1):
    t=.0635+i*pitch
    section.sweep(P(t,0,.154),P(t,0,1.072),d,.035,.053,0,.002)
    feet.sweep(P(t,0,.145),P(t,0,.149),d,.114,.093,2)
    feet.sweep(P(t,0,.149),P(t,0,.159),d,.110,.089,4,.003)
    for side in (-.037,.037):feet.sweep(P(t+side,0,.157),P(t+side,0,.171),d,.017,.017,1,nut=True)
   report['faces']+=section.make(f'28 · {counter:02d} 细栏与压顶',c,mats)
   report['lines'].append(dict(run=line,pitch_mm=round(pitch*1000/12,1),posts=n+1,pickets=n*11))
 report['faces']+=feet.make('28 · 立杆底板、垫片与六角锚帽',c,mats,foot)
 return report

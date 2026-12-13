# SPDX-License-Identifier: GPL-3.0-only
"""Spring Bauhinia for the new courtyards. Rebuild bifid foliage and branching on the actual terminal shoots.
Original C scenes and source nursery assets stay intact."""
import bpy,math,random
from mathutils import Vector as V
from math import sin,cos,tau
import numpy as np
D=bpy.data
def bark(m):
 q=m.copy();q.name='梢与枝 · 庭树斑驳'
 nt=q.node_tree;bs=next((t for t in nt.nodes if t.type=='BSDF_PRINCIPLED'),None)
 if not bs:return q
 uv=nt.nodes.new('ShaderNodeTexCoord');uv.location=(-1550,-570)
 v=nt.nodes.new('ShaderNodeVectorMath');v.operation='MULTIPLY';v.location=(-1340,-583);v.inputs[1].default_value=(1,1,.34);ln=nt.links.new
 ln(uv.outputs['Object'],v.inputs[0])
 prev=bs.inputs['Normal'].links[0].from_socket if bs.inputs['Normal'].is_linked else None
 for j,(sc,h,detail) in enumerate([(26,.012,5),(193,.0021,3)]):
  n=nt.nodes.new('ShaderNodeTexNoise');n.inputs['Scale'].default_value=sc;n.inputs['Detail'].default_value=detail;n.inputs['Roughness'].default_value=.67
  n.location=(-1080,-550-350*j);ln(v.outputs[0],n.inputs[0])
  b=nt.nodes.new('ShaderNodeBump');b.inputs['Strength'].default_value=.49;b.inputs['Distance'].default_value=h;b.location=(-805+248*j,-600)
  ln(n.outputs[0],b.inputs['Height'])
  if prev:ln(prev,b.inputs['Normal'])
  prev=b.outputs[0]
 ln(prev,bs.inputs['Normal'])
 return q
def detail(key,c):
 rr=random.Random(826+sum(map(ord,key)));u=rr.uniform
 original=D.collections['苗圃 · bloom.f'+key].objects[0]
 branch=D.collections['苗圃 · bloom.b'+key].objects[0].copy()
 branch.material_slots[0].link='OBJECT';branch.material_slots[0].material=bark(branch.data.materials[0])
 c.objects.link(branch)
 # Reuse the existing calyx and petal meshes. Suppress only the isolated, four-point leaf faces.
 flower=original.copy()
 blank=D.materials.get('新叶 · 原型避让')
 if not blank:
  blank=D.materials.new('新叶 · 原型避让');blank.use_nodes=True;t=blank.node_tree
  tr=t.nodes.new('ShaderNodeBsdfTransparent');t.links.new(tr.outputs[0],t.nodes.get('Material Output').inputs['Surface'])
 for k in (4,5):
  assert '复叶' in original.material_slots[k].material.name
  flower.material_slots[k].link='OBJECT';flower.material_slots[k].material=blank
 c.objects.link(flower)
 mesh=original.data;ids=np.empty(len(mesh.polygons),'i4');mesh.polygons.foreach_get('material_index',ids)
 pts=[];faces=[];colors=[]
 def vert(a):pts.append(tuple(a));return len(pts)-1
 def face(s,i):faces.append(s);colors.append(i)
 up=V((0,0,1));buds={}
 def twig(a,b,rad,i):
  d=(b-a).normalized();t=d.orthogonal().normalized()*rad;w=d.cross(t)
  rings=[[vert(p+sz*(cos(j*tau/4)*t+sin(j*tau/4)*w)) for j in range(4)] for p,sz in [(a,1),(b,.59)]]
  for j in range(4):face([rings[0][j-1],rings[0][j],rings[1][j],rings[1][j-1]],i)
 for i in np.where((ids==4)|(ids==5))[0]:
  v=mesh.polygons[int(i)].vertices
  if len(v)!=4:continue
  a=mesh.vertices[v[0]].co.copy();tip=mesh.vertices[v[2]].co.copy()
  buds[tuple(a)]=a
  d=(tip-a).normalized()
  if d.length<.15:continue
  side=d.cross(up).normalized();d=(d+up*u(-.74,.6)).normalized();normal=side.cross(d).normalized()
  side=(side+normal*u(-.68,.68)).normalized()
  normal=side.cross(d).normalized();start=a+d*u(.032,.068)
  length=u(.072,.141);width=length*u(.43,.65);sag=u(-.31,.21);tone=rr.randrange(4)
  twig(a,start,.00144,4)
  # Fan venation and a leaf notch between two rounded lobes.
  def point(x,w):
   relief=.092*sin(x*math.pi)+sag*x*x+.113*abs(w)**1.21+.033*w*sin(x*8.)
   return start+d*x*length+side*width*w+normal*length*relief
  outline=[(0.,0.),(-.018,.26),(.051,.56),(.196,.849),(.426,.98),(.631,.957),(.804,.773),(.94,.598),(.977,.389),(.91,.196),(.694,0.)]
  for sign in (1,-1):
   curves=[]
   for xy in [(x,sign*w) for x,w in outline]:
    x,w=xy;end=point(x,w);mid=point(x*.49,w*.54)+normal*u(-.0013,.0021)
    curves.append((vert(mid),vert(end)))
   center=vert(start)
   for j in range(1,len(curves)):
    a0,b0=curves[j-1];a1,b1=curves[j]
    for f in [(center,a0,a1),(a0,b0,b1,a1)]:face(f if sign>0 else f[::-1],tone)
  twig(start,point(.628,0),.00099,5)
 for a in buds.values():
  if rr.random()<.62:
   d=V((u(-1,1),u(-1,1),u(-.3,1))).normalized()
   end=a+d*u(.033,.097);twig(a,end,.0024,4)
   n=d.orthogonal().normalized();k=d.cross(n)
   ring=[vert(end+d*.009+(n*cos(j*tau/6)+k*sin(j*tau/6))*.0055) for j in range(6)]
   b=vert(end+d*.022);v=vert(end)
   for j in range(6):
    face([ring[j-1],ring[j],b],6);face([ring[j],ring[j-1],v],4)
 mat=list(D.collections['苗圃 · bloom.l'+key].objects[0].data.materials)[:4]+[branch.material_slots[0].material,original.material_slots[4].material,original.material_slots[1].material]
 name='羊蹄甲 · 双裂叶与花苞 '+key;ob=D.meshes.new(name)
 ob.from_pydata(pts,[],faces);ob.update()
 for x in mat:ob.materials.append(x)
 ob.polygons.foreach_set('material_index',colors);ob.polygons.foreach_set('use_smooth',np.ones(len(colors),dtype='bool'))
 q=D.objects.new(name,ob);q.matrix_world=original.matrix_world;c.objects.link(q)
 print('BIFID',key,len(buds),len(faces),flush=True)
def build(c):
 out={};j=0
 for o in list(D.objects):
  if not o.name.startswith(('花径增植 · 庭树','片区补植 · 春梢')) or not o.instance_collection:continue
  key=o.instance_collection.name.removeprefix('春植 · 完整株 ')
  if key not in out:
   inst=D.collections.new('双裂叶 · 花径 '+key);detail(key,inst);out[key]=inst
  o.instance_collection=out[key];j+=1
 return j

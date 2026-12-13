# SPDX-License-Identifier: GPL-3.0-only
"""Per-field surface wear and contact checks of the gate forecourt."""
from mathutils import Vector as V
import bpy
from statistics import median
D=bpy.data
def tracks():
 # Per-ground pigment aging based on estimates; no paint is changed on the lane lines.
 schemes={'华山':((.71,.85,.97),(.70,.78,.98)),'泰山':((1.,.69,.67),(.61,.82,.86)),'六一':((.76,.53,.51),(.93,.87,.78)),'启林南':((.83,.83,.94),(.51,.73,1.12))}
 affected={}
 for location,(red,grass) in schemes.items():
  ob=D.objects[location+' · 八道田径场与足球场'];count=0
  for slot in ob.material_slots:
   mat=slot.material;name=mat.name.split(' · ')[-1]
   tint=red if name.startswith('跑道') else grass if name in ('草浅','草深','草中','内场') else None
   if tint is None:continue
   alt=mat.copy();slot.material=alt;alt.name=location+' · 塑胶与草坪 · '+name
   nt=alt.node_tree
   r=next(n for n in nt.nodes if n.type=='VALTORGB')
   for p in r.color_ramp.elements:
    p.color=(*[a*w for a,w in zip(p.color,tint)],1.)
   # Low frequency water / sun exposure in addition to the existing rubber and grass grain.
   pos=next(n for n in nt.nodes if n.type=='NEW_GEOMETRY')
   bs=next(n for n in nt.nodes if n.type=='BSDF_PRINCIPLED')
   noise=nt.nodes.new('ShaderNodeTexNoise');noise.location=(-635,-487)
   noise.inputs['Scale'].default_value=.058 if tint==grass else .083
   noise.inputs['Detail'].default_value=5.
   nt.links.new(pos.outputs['Position'],noise.inputs[0])
   ramp=nt.nodes.new('ShaderNodeValToRGB');ramp.location=(-339,-434)
   a,b=ramp.color_ramp.elements;a.position=.25;b.position=.73;a.color=(.516,.547,.61,1);b.color=(1.32,1.13,.99,1)
   nt.links.new(noise.outputs[0],ramp.inputs[0])
   mix=nt.nodes.new('ShaderNodeMixRGB');mix.blend_type='MULTIPLY';mix.location=(1,90)
   mix.inputs[0].default_value=.78
   nt.links.new(r.outputs[0],mix.inputs[1]);nt.links.new(ramp.outputs[0],mix.inputs[2])
   nt.links.new(mix.outputs[0],bs.inputs['Base Color'])
   count+=1
  assert count>=6,count
  affected[location]=count
 return affected
def apply():
 out=tracks()
 candidates=[]
 for ob in bpy.context.scene.objects:
  if ob.type!='MESH' or ob.hide_render or not ob.visible_camera or not len(ob.data.polygons):continue
  if ob.name.startswith('访客'):continue
  co=[ob.matrix_world@V(v) for v in ob.bound_box]
  if max(t.x for t in co)<-166 or min(t.x for t in co)>-105 or min(t.y for t in co)>-524 or max(t.y for t in co)<-571:continue
  if min(t.z for t in co)>.25 or max(t.z for t in co)<-.07:continue
  candidates.append((ob,ob.matrix_world.inverted_safe()))
 def height(x,y):
  sample=[]
  for ob,inv in candidates:
   hit,p,n,_=ob.ray_cast(inv@V((x,y,.27)),inv.to_3x3()@V((0,0,-1)),distance=.4)
   if hit and n.z>.67:sample.append(((ob.matrix_world@p).z,ob.name))
  return max(sample) if sample else (-99,None)
 visitors={}
 for o in bpy.context.scene.objects:
  if not o.name.startswith('访客') or o.type!='MESH' or o.animation_data or o.parent:continue
  x,y,z=o.location
  if not (-164<x<-110 and -570<y<-530):continue
  pts=[]
  for side in (-1,1):
   foot=min((v.co for v in o.data.vertices if side*v.co.x>0),key=lambda v:v.z)
   p=o.matrix_world@foot;support,h=height(p.x,p.y)
   pts.append([round(support-p.z,5),h])
  dz=median([p[0] for p in pts])
  if max(abs(p[0]-dz) for p in pts)<.009 and abs(dz)<.16 and abs(dz)>.003:
   o.location.z+=dz-.001
  visitors[o.name]=[pts,round(o.location.z-z,5)]
 return dict(tracks=out,fitted=visitors)

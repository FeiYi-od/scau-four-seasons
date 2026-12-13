# SPDX-License-Identifier: GPL-3.0-only
"""Five independent raised calligraphic glyphs. Inputs are hand-drawn closed outlines."""
import bpy,json,math
from pathlib import Path
from mathutils import Matrix,Vector
D=bpy.data
BASE=Path(__file__).resolve().parent
TITLE='五号楼 · 西廊手书'
def patina():
 m=D.materials.new(TITLE+' · 斑驳旧字');m.use_nodes=True
 n=m.node_tree.nodes;link=m.node_tree.links.new
 p=n.get('Principled BSDF');p.location=(300,0)
 p.inputs['Roughness'].default_value=.53;p.inputs['Metallic'].default_value=.40
 tex=n.new('ShaderNodeTexCoord');tex.location=(-805,0)
 noise=n.new('ShaderNodeTexNoise');noise.location=(-555,0)
 for k,v in [('Scale',135.),('Detail',4.),('Roughness',.651)]:noise.inputs[k].default_value=v
 link(tex.outputs['Object'],noise.inputs['Vector'])
 ramp=n.new('ShaderNodeValToRGB');ramp.location=(-254,205)
 a,b=ramp.color_ramp.elements
 a.position=.34;a.color=(.022,.014,.011,1)
 b.position=.74;b.color=(.445,.331,.202,1)
 ramp.color_ramp.elements.new(.566).color=(.095,.058,.03,1)
 link(noise.outputs['Fac'],ramp.inputs[0]);link(ramp.outputs[0],p.inputs['Base Color'])
 bump=n.new('ShaderNodeBump');bump.location=(-85,-86)
 bump.inputs['Strength'].default_value=.28;bump.inputs['Distance'].default_value=.00075
 link(noise.outputs['Fac'],bump.inputs['Height']);link(bump.outputs['Normal'],p.inputs['Normal'])
 return m
def apply():
 obj=next(o for o in D.objects if str(o.get('OSM'))=='614119155' and o.name.startswith('门楣 ∙ 华南农学院'))
 if obj.get('题字替代')==TITLE:return {'installed':True}
 bpy.context.view_layer.update()
 outlines=json.loads((BASE/'lintel25.json').read_text())
 assert ''.join(outlines)=='华南农学院'
 mat=patina()
 total=0;npoly=0
 for i,(c,loops) in enumerate(outlines.items()):
  name=TITLE+' · '+c
  data=D.curves.new(name,'CURVE')
  data.dimensions='2D';data.fill_mode='BOTH';data.resolution_u=3
  data.extrude=.009;data.bevel_depth=.00086;data.bevel_resolution=2
  data.materials.append(mat)
  x0=(270.,560.,839.,1107.,1395.)[i]
  for line in loops:
   spl=data.splines.new('BEZIER');spl.bezier_points.add(len(line)-1)
   spl.use_cyclic_u=True
   coords=[Vector(((x-x0)*.001776,(383.-y)*.001776,0)) for x,y in line]
   for j,(point,q) in enumerate(zip(spl.bezier_points,coords)):
    point.co=q;point.handle_left_type='FREE';point.handle_right_type='FREE'
    a=q-coords[j-1];b=coords[(j+1)%len(coords)]-q
    v=a.normalized()+b.normalized()
    if v.length>1.50:
     t=v.normalized()*min(a.length,b.length)*.31
     point.handle_left=q-t;point.handle_right=q+t
    else:
     point.handle_left=q-a*.26;point.handle_right=q+b*.26
   total+=len(line);npoly+=1
  ob=D.objects.new(name,data)
  for group in obj.users_collection:group.objects.link(ob)
  ob.matrix_world=obj.matrix_world@Matrix.Translation(((x0-836.)*.001776,-1.874,4.944))@Matrix.Rotation(math.pi/2,4,'X')
  ob['地标']=obj.get('地标');ob['OSM']='614119155';ob['各字顺序']=i+1
  ob['说明']='按华农校报五号楼西廊照片手绘临摹。笔宽、浮雕高度与做旧为视觉估计。'
 obj.hide_render=True;obj.hide_viewport=True;obj['题字替代']=TITLE
 return {'glyphs':len(outlines),'loops':npoly,'points':total,'plate_y_m':-1.867,'relief_mm':16.86}

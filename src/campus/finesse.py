# SPDX-License-Identifier: GPL-3.0-only
"""Local observations from the image audit. Use physical surfaces shared by every view."""
import bpy, random, math
from mathutils import Vector
D=bpy.data
def apply(native):
 if native.get('R15'):return
 native['R15']=1
 r=random.Random(2816)
 for o in list(native.all_objects):
  if o.name.startswith('通勤单车') and o.location.x<-800:
   j=int(o.name[-3:]) if o.name[-3:].isdigit() else 0
   if j in (1,4):
    o.location=(-151.6 if j==1 else -151.36,-547.68 if j==1 else -545.31,.14)
   else:
    o.location.x+=r.uniform(-.285,.195);o.location.y+=r.uniform(-.1,.17)
   o.rotation_euler.z+=r.uniform(-.236,.295)+(math.pi if j in (2,5,8) else 0)
   o.scale*=r.uniform(.933,1.044)
  if o.name.startswith('访客 · 广场') and o.location.y<-255:
   # Move two repeated pairs to the sidewalk of the south gate.
   loc={'006':(-124.21,-549.18,.14),'007':(-123.57,-549.31,.14),'009':(-145.75,-550.67,.14)}
   if o.name[-3:] in loc:o.location=loc[o.name[-3:]]
  if o.name.startswith('访客') and o.location.x< -400 and o.location.y< -220 and o.type=='MESH':
   # Re-dye only a mid-torso band of bright, low-chroma cloth. Retain mesh, diffuse texture, skin, hair and footwear.
   if r.random()<.42:continue
   color=r.choice([(.16,.33,.48,1),(.58,.20,.11,1),(.138,.214,.306,1),(.23,.49,.39,1),(.61,.52,.32,1),(.245,.216,.19,1)])
   for slot in o.material_slots:
    m=slot.material
    if not m or not m.use_nodes:continue
    m=m.copy();t=m.node_tree;bs=next((q for q in t.nodes if q.type=='BSDF_PRINCIPLED'),None)
    if bs is None or not bs.inputs[0].is_linked:continue
    slot.link='OBJECT';slot.material=m;m.name='春装 · '+o.name
    src=bs.inputs[0].links[0].from_socket
    def nod(s,x,y):
     n=t.nodes.new('ShaderNode'+s);n.location=(x,y);return n
    l=t.links.new;tex=nod('TexCoord',-1440,-350);sep=nod('SeparateXYZ',-1180,-350);l(tex.outputs['Generated'],sep.inputs[0]);z=sep.outputs[2]
    def func(s,x,y,a,b):
     n=nod('Math',x,y);n.operation=s;l(a,n.inputs[0])
     if isinstance(b,float):n.inputs[1].default_value=b
     else:l(b,n.inputs[1])
     return n.outputs[0]
    hi=func('LESS_THAN',-915,-310,z,.801);lo=func('GREATER_THAN',-915,-510,z,.474)
    mask=func('MULTIPLY',-674,-360,lo,hi)
    hsv=nod('SeparateColor',-1190,-790);hsv.mode='HSV';l(src,hsv.inputs[0])
    gray=func('LESS_THAN',-915,-826,hsv.outputs[1],.25);lt=func('GREATER_THAN',-915,-1050,hsv.outputs[2],.39)
    bright=func('MULTIPLY',-640,-899,gray,lt)
    mask=func('MULTIPLY',-451,-603,bright,mask)
    multiply=nod('MixRGB',-214,-437);multiply.blend_type='MULTIPLY';l(mask,multiply.inputs[0]);l(src,multiply.inputs[1]);multiply.inputs[2].default_value=color;l(multiply.outputs[0],bs.inputs[0])
  if o.name.startswith('行政楼｜') and o.type=='MESH':
   slots=o.data.materials
   for i,old in enumerate(list(slots)):
    if not any(q in old.name for q in ('厅窗钴灰','厅窗浅蓝','办公净窗','厅窗暖灰')):continue
    alt=[]
    for factor in (.49,1.5,1.94):
     m=old.copy();m.name=old.name+' · 窗膜 '+str(factor)
     for n in m.node_tree.nodes:
      if n.type=='MATH' and n.operation=='MULTIPLY_ADD' and n.inputs[0].is_linked and n.inputs[0].links[0].from_node.type=='FRESNEL':
       t=min(.295,n.inputs[2].default_value*factor);n.inputs[1].default_value=1-t;n.inputs[2].default_value=t
     alt.append(len(slots));slots.append(m)
    for p in o.data.polygons:
     if p.material_index==i:p.material_index=r.choices([i]+alt,[61,19,15,5])[0]
 # Small physical diffused bounce adjacent to the macro branch. Only present in the spring collection.
 o=D.objects.get('羊蹄甲 | 顶生花序')
 if o:
  lamp=D.lights.new('宫粉近摄 · 柔光补光','AREA');lamp.energy=1.35;lamp.color=(1.,.97,.91);lamp.shape='DISK';lamp.size=.44
  s=D.objects.new(lamp.name,lamp);o.users_collection[0].objects.link(s)
  s.location=o.location+Vector((-.147,-.325,.336));s.rotation_euler=(o.location-s.location).to_track_quat('-Z','Y').to_euler()
  # Gentle smoothing of the narrow petal edges, preserve the mesh and vertex pigment.
  mod=o.modifiers.new('花缘柔化','SMOOTH');mod.factor=.24;mod.iterations=2

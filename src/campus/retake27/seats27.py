# SPDX-License-Identifier: GPL-3.0-only
"""Float the three close-up leaves on the evaluated Ningyin surface.
The unmodified mesh remains the rest pose. A sampled scalar attribute transmits
the displacement to each entire dew drop and to the last rings of the petiole.
"""
import bpy, numpy as np
import pads27 as L
D=bpy.data
FIELD='贴水 · 静态吃水修正'
TAG='宁荫 · 浮叶随波'
def tree():
 g=D.node_groups.new(TAG,'GeometryNodeTree')
 g.interface.new_socket(name='Geometry',in_out='INPUT',socket_type='NodeSocketGeometry')
 g.interface.new_socket(name='Geometry',in_out='OUTPUT',socket_type='NodeSocketGeometry')
 def node(t,x,y,title):
  n=g.nodes.new(t);n.location=(x,y);n.label=title
  return n
 def connect(fr,to,i):
  if isinstance(fr,bpy.types.NodeSocket):g.links.new(fr,to.inputs[i])
  else:to.inputs[i].default_value=fr
 def math(op,u,v,x,y,title=''):
  n=node('ShaderNodeMath',x,y,title);n.operation=op;connect(u,n,0);connect(v,n,1);return n.outputs[0]
 src=node('NodeGroupInput',-880,500,'原有风动');dst=node('NodeGroupOutput',1090,500,'入水后')
 w=node('GeometryNodeObjectInfo',-895,145,'宁荫湖实时水面');w.transform_space='RELATIVE'
 w.inputs['Object'].default_value=D.objects['湖上风 · ningyin · 夏荷']
 p=node('GeometryNodeInputPosition',-870,-170,'顶点')
 a=node('ShaderNodeVectorMath',-693,-160,'叶面上方');a.operation='ADD';connect(p.outputs[0],a,0);connect((0,0,.22),a,1)
 r=node('GeometryNodeRaycast',-488,155,'逐点取水面');r.data_type='FLOAT'
 connect(w.outputs['Geometry'],r,'Target Geometry');connect(a.outputs[0],r,'Source Position')
 connect((0,0,-1),r,'Ray Direction');connect(.52,r,'Ray Length')
 z=node('ShaderNodeSeparateXYZ',-238,132,'水位');connect(r.outputs['Hit Position'],z,0)
 bias=node('GeometryNodeInputNamedAttribute',-223,-337,'叶缘与露珠');bias.data_type='FLOAT';bias.inputs['Name'].default_value=FIELD
 strength=node('ShaderNodeSeparateXYZ',-471,-370,'茎底固定');connect(p.outputs[0],strength,0)
 wt=node('ShaderNodeMapRange',-230,-555,'末端柔性');wt.clamp=True;wt.interpolation_type='SMOOTHSTEP'
 for i,v in enumerate([strength.outputs[2],-.09,-.001,0.,1.]):connect(v,wt,i)
 level=math('MULTIPLY',z.outputs[2],.945,-42,128,'水位响应')
 target=math('ADD',level,bias.outputs['Attribute'],137,10)
 off=math('MULTIPLY',target,wt.outputs[0],342,-110)
 shift=node('ShaderNodeCombineXYZ',532,-26,'垂向位移');connect(off,shift,2)
 setp=node('GeometryNodeSetPosition',840,490,'弯曲');connect(src.outputs[0],setp,0);connect(r.outputs['Is Hit'],setp,'Selection');connect(shift.outputs[0],setp,'Offset')
 connect(setp.outputs[0],dst,0)
 return g
def apply():
 g=tree();stats={}
 for name,seed in L.LEAVES.items():
  if seed not in (3,10,17):continue
  o=D.objects[name];mesh=o.data;assert o.modifiers.get(TAG) is None
  old=L._read(mesh.vertices,'co');p=old.copy();uv=L._read(mesh.attributes[L.MASK].data,'vector')
  ids=np.flatnonzero(uv[:,2]>0)
  z=p[ids,2];edge=uv[ids,2]
  # Compress the bowl under gravity, allowing only the driest crests to lift.
  h=.0012+.0012*np.logaddexp(0,(z-.014)/.0038)
  h+=.17*np.maximum(0,z-.019)+.00045*np.sin(seed+np.arctan2(p[ids,0],p[ids,1])*6)*edge**2
  p[ids,2]=h
  p[:L.STEM,2]-=.0101
  L._attach(old,p,ids,mesh['叶面末端'],mesh['叶宽']//12)
  fld=mesh.attributes.new(name=FIELD,type='FLOAT',domain='POINT')
  fld.data.foreach_set('value',np.ascontiguousarray(p[:,2]-old[:,2]))
  m=o.modifiers.new(TAG,'NODES');m.node_group=g
  o.modifiers.move(len(o.modifiers)-1,0)
  stats[name]={'static_median_mm':float(np.median(h)*780),'points':len(ids)}
 return stats

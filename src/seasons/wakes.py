# SPDX-License-Identifier: GPL-3.0-only
"""Ripples following articulated birds on the same lake surface, all dimensions metres.
Localized displacement field. Two paddles shed damped packets at slightly different phases.
The spread and decay are artistic estimates, not CFD. Geometry Nodes remains editable.
"""
from studio import *
def attach(lake, birds):
 g=D.node_groups.new('涉水 · 蹼动与船首波 | '+lake.name,'GeometryNodeTree')
 g.interface.new_socket(name='Geometry',in_out='INPUT',socket_type='NodeSocketGeometry')
 g.interface.new_socket(name='Geometry',in_out='OUTPUT',socket_type='NodeSocketGeometry')
 def node(kind,x,y,title=''):
  nd=g.nodes.new(kind);nd.location=x,y
  if title:nd.label=title
  return nd
 def put(val,dst):
  if hasattr(val,'node'):g.links.new(val,dst)
  else:dst.default_value=val
 def mathop(op,a,b=0,title=''):
  nonlocal page
  x=max([(v.node.location.x+202) for v in [a,b] if hasattr(v,'node')]+[-2280])
  y=page-levels.get(x,0)*188;levels[x]=levels.get(x,0)+1
  n=node('ShaderNodeMath',x,y,title);n.operation=op
  put(a,n.inputs[0]);put(b,n.inputs[1])
  return n.outputs[0]
 def addf(x,y):return mathop('ADD',x,y)
 def subf(x,y):return mathop('SUBTRACT',x,y)
 def mul(x,y):return mathop('MULTIPLY',x,y)
 def sq(x):return mul(x,x)
 def gauss(s,k):return mathop('EXPONENT',mul(s,-k))
 def harmonic(d,k,t,w,phase):
  return mathop('COSINE',addf(subf(mul(d,k),mul(t,w)),phase))
 head=node('NodeGroupInput',-3100,940)
 xyz=node('GeometryNodeInputPosition',-3160,420).outputs['Position']
 time=node('GeometryNodeInputSceneTime',-2750,-90).outputs['Seconds']
 inputs=[]
 for idx,bird in enumerate(birds):
  levels={};page=100-3180*idx
  o=node('GeometryNodeObjectInfo',-3160,page-200,bird.name);o.inputs['Object'].default_value=bird;o.transform_space='RELATIVE'
  dif=node('ShaderNodeVectorMath',-2940,page+39);dif.operation='SUBTRACT';put(xyz,dif.inputs[0]);put(o.outputs['Location'],dif.inputs[1])
  def coord(axis,j):
   n=node('FunctionNodeRotateVector',-2950,page-185-j*155);put(axis,n.inputs['Vector']);put(o.outputs['Rotation'],n.inputs['Rotation'])
   dot=node('ShaderNodeVectorMath',-2660,page-175*j);dot.operation='DOT_PRODUCT';put(dif.outputs[0],dot.inputs[0]);put(n.outputs[0],dot.inputs[1])
   return dot.outputs['Value']
  x=coord((1,0,0),0);y=coord((0,1,0),1)
  # Run-up at the breast and a meniscus along the hull.
  # The narrow waterline follows local body size, a broader breast and a tapered tail.
  # Travelling wavelets modulate the bow instead of a continuous bright ellipse.
  sz=float(bird.scale.x)
  phase=idx*2.367+(.82 if bird.location.x<-700 else .19)
  slope=addf(1.,mul(x,-.168))
  by=mul(y,slope)
  d=mathop('SQRT',addf(sq(mul(addf(x,.014),.472)),sq(by)))
  dist=subf(d,.181*sz)
  ripple=mul(harmonic(addf(x,mul(y,.52)),33.2,time,5.27,phase),.0076)
  uneven=addf(dist,ripple)
  runup=addf(.0064,mul(.0058,harmonic(subf(x,y),18.7,time,3.97,phase*1.18)))
  contact=mul(gauss(sq(uneven),1560),runup)
  ring=mul(mul(gauss(sq(dist),34),harmonic(uneven,44.1+idx*6,time,4.92,phase)),.0032)
  height=addf(contact,ring)
  # A bow wake and diverging wave train. A cosine packet is effectively zero away from the animal.
  travel=subf(.39,x)
  side=mathop('ABSOLUTE',y)
  d=subf(side,mul(travel,.348))
  fade=gauss(addf(mul(sq(d),10.4),mul(sq(subf(travel,.56)),.72)),1.)
  crest=harmonic(d,38.7,time,1.83,idx*.8)
  height=addf(height,mul(mul(crest,fade),.0059))
  for j in (-1,1):
   flank=subf(y,j*.115)
   trailing=addf(x,.185)
   r=mathop('SQRT',addf(sq(mul(trailing,.67)),sq(flank)))
   packet=harmonic(r,32.3,time,13.18+idx*.41,idx*1.75+j*1.56)
   env=gauss(addf(mul(sq(addf(trailing,.25)),1.8),mul(sq(flank),4.6)),1)
   pulse=addf(.66,mul(.34,mathop('SINE',addf(mul(time,4.15+idx*.42),j*1.59+idx))))
   height=addf(height,mul(mul(mul(env,pulse),packet),.0047))
  inputs.append(height)
 levels={};page=220
 z=inputs[0]
 for f in inputs[1:]:z=addf(z,f)
 x=z.node.location.x+252
 comb=node('ShaderNodeCombineXYZ',x,420,'局部水位');put(z,comb.inputs[2])
 deform=node('GeometryNodeSetPosition',x+238,700,'入水边界与涟漪')
 put(head.outputs['Geometry'],deform.inputs['Geometry']);put(comb.outputs[0],deform.inputs['Offset'])
 out=node('NodeGroupOutput',x+490,700);put(deform.outputs['Geometry'],out.inputs['Geometry'])
 md=lake.modifiers.new(name='黑天鹅 | 随体局部波',type='NODES');md.node_group=g
def apply():
 for n in ('hongze','ningyin'):
  obs=[o for o in D.objects if o.name.startswith('黑天鹅 · Cygnus') and (o.location.x<-700)==(n=='hongze')]
  assert len(obs)==2,(n,len(obs))
  attach(D.objects['湖上风 · '+n],obs)

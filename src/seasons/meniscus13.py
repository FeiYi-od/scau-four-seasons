# SPDX-License-Identifier: GPL-3.0-only
"""Four swimming black swans and the same two animated lake meshes.
Call apply() in place of wakes.apply() before lotus8.apply(). No frame handlers.
The 44 x 57 torus-like rib grid is the first closed body in aquatic._swan_geometry.
Geometry Nodes samples those *evaluated* body faces, so translation, pitch, bob,
and wetting by gravity waves are local. No screen projection and no second sheet.
All scales in metres. The bound and paddle waves are a kinematic approximation.
"""
from studio import *
FIELD='水线 · 浸深及方位'
def attach(lake,birds):
 g=D.node_groups.new('涉水 · 体表交线与蹼波 | '+lake.name,'GeometryNodeTree')
 for d in ['INPUT','OUTPUT']:g.interface.new_socket(name='Geometry',in_out=d,socket_type='NodeSocketGeometry')
 occupied={}
 def node(kind,x,y,title=''):
  n=g.nodes.new(kind);n.location=x,y
  if title:n.label=title
  return n
 def put(v,s):
  if hasattr(v,'node'):g.links.new(v,s)
  else:s.default_value=v
 def place(args,kind='ShaderNodeMath',title=''):
  x=max([v.node.location.x+220 for v in args if hasattr(v,'node')]+[-2420])
  y=level-occupied.get(x,0)*212;occupied[x]=occupied.get(x,0)+1
  return node(kind,x,y,title)
 def op(mode,a,b=0,title=''):
  n=place((a,b),title=title);n.operation=mode
  put(a,n.inputs[0]);put(b,n.inputs[1])
  return n.outputs[0]
 def vec(mode,a,b):
  n=place((a,b),'ShaderNodeVectorMath');n.operation=mode
  put(a,n.inputs[0]);put(b,n.inputs[1])
  return n.outputs['Value' if mode=='DOT_PRODUCT' else 'Vector']
 def sum2(x,y):return op('ADD',x,y)
 def diff(x,y):return op('SUBTRACT',x,y)
 def m(x,y):return op('MULTIPLY',x,y)
 def sq(x):return m(x,x)
 def env(x,f):return op('EXPONENT',m(x,-f))
 def gauss(x,band):return env(sq(x),1/(band*band))
 def wave(x,k,w,phase=0):return op('COSINE',sum2(diff(m(x,k),m(t,w)),phase))
 head=node('NodeGroupInput',-4100,1280)
 xyz=node('GeometryNodeInputPosition',-4060,710).outputs['Position']
 t=node('GeometryNodeInputSceneTime',-4060,420).outputs['Seconds']
 results=[]
 for i,bird in enumerate(birds):
  level=-i*4700;occupied.clear()
  info=node('GeometryNodeObjectInfo',-4100,level-1020,bird.name)
  info.transform_space='RELATIVE';info.inputs['Object'].default_value=bird
  # Keep only the continuous hull, excluding detached plumage, feet and neck.
  assert len(bird.data.vertices)>44*57
  idx=node('GeometryNodeInputIndex',-4100,level-625)
  cmp=node('FunctionNodeCompare',-3870,level-616);cmp.data_type='INT';cmp.operation='LESS_THAN'
  put(idx.outputs[0],cmp.inputs['A']);put(44*57,cmp.inputs['B'])
  select=node('GeometryNodeSeparateGeometry',-3620,level-646,'腹部横截面 · 44 × 57');select.domain='POINT'
  put(info.outputs['Geometry'],select.inputs[0]);put(cmp.outputs[0],select.inputs[1])
  nearest=node('GeometryNodeProximity',-3360,level-656,'由当前水面到躯干');nearest.target_element='FACES'
  put(select.outputs[0],nearest.inputs['Geometry']);put(xyz,nearest.inputs['Sample Position'])
  delta=vec('SUBTRACT',xyz,info.outputs['Location'])
  away=vec('SUBTRACT',xyz,nearest.outputs['Position'])
  def rot(axis,j):
   n=node('FunctionNodeRotateVector',-3610,level-1230-j*232);put(axis,n.inputs['Vector']);put(info.outputs['Rotation'],n.inputs['Rotation'])
   return n.outputs[0]
  ex=rot((1,0,0),0);ey=rot((0,1,0),1)
  x=vec('DOT_PRODUCT',delta,ex);y=vec('DOT_PRODUCT',delta,ey)
  # Signed nearest distance, exterior identified by outward horizontal radial direction.
  sign=op('SIGN',sum2(m(m(x,.22),vec('DOT_PRODUCT',away,ex)),m(y,vec('DOT_PRODUCT',away,ey))))
  r=m(sign,nearest.outputs['Distance'])
  # Positive forward and approximately unit motion weight at the bow.
  front=op('MINIMUM',1.,op('MAXIMUM',0.,sum2(.42,m(x,1.51))))
  phase=2.765*i+(.19 if bird.location.x<-700 else 1.78)
  gust=wave(sum2(x,m(y,.88)),47.,6.81,phase)
  beat=wave(diff(x,m(y,.24)),12.3,3.9,phase+1.1)
  crest=diff(r,sum2(.032,m(gust,.0065)))
  # Finite-resolution bow displacement. The millimetre meniscus is in the normal field.
  rise=sum2(.0036,m(front,.0069))
  height=m(m(rise,sum2(1,m(beat,.18))),gauss(crest,.025))
  dip=m(m(rise,-.36),gauss(diff(crest,.041),.031))
  height=sum2(height,dip)
  # Wind breaks the crest into short facets. A broader incident packet precedes it.
  choppy=sum2(r,m(gust,.0065))
  annulus=m(m(wave(choppy,56.,4.45,phase),gauss(r,.158)),sum2(.0013,m(front,.0012)))
  height=sum2(height,annulus)
  # Damped spreading wakes: individual foot phases and migrating wave trains.
  # Distinct onset on the shoulder avoids a wake crossing ahead of the bird.
  travel=diff(.369,x)
  # Bow shoulders diverge nonlinearly, with a single precursor shoulder rather
  # than a train of identical, straight wakes. Slight transverse current.
  bend=m(.013,wave(sum2(x,m(y,.49)),13.15,3.42,phase))
  width=sum2(.071,m(.254,op('SQRT',op('ABSOLUTE',travel))))
  lateral=diff(op('ABSOLUTE',sum2(y,bend)),width)
  fade=gauss(diff(travel,.556),.568)
  pre=gauss(diff(lateral,.046),.029)
  high=gauss(sum2(lateral,.013),.036)
  low=gauss(sum2(lateral,.078),.053)
  strength=sum2(.86,m(.23,wave(diff(x,y),9.84,4.13,phase)))
  shoulder=sum2(diff(high,m(low,.71)),m(pre,.31))
  height=sum2(height,m(m(m(strength,fade),shoulder),.0065))
  for side in (-1,1):
   flank=diff(y,side*.114);aft=sum2(x,.213)
   rad=op('SQRT',sum2(sq(m(aft,.695)),sq(sum2(flank,m(beat,.014)))))
   speed=14.8+i*.43;freq=36.5+i*.74
   swell=wave(rad,freq,speed,phase+side*1.56)
   fade=env(sum2(m(sq(sum2(aft,.207)),3.25),m(sq(flank),6.1)),1.)
   pulse=sum2(.62,m(.38,op('SINE',sum2(m(t,4.15+i*.42),side*1.59+phase))))
   height=sum2(height,m(m(m(swell,pulse),fade),.0038))
  value=place((r,x,y),'ShaderNodeCombineXYZ','距躯干的有向距离和纵横坐标')
  for j,v in enumerate([r,x,y]):put(v,value.inputs[j])
  results.append((height,r,value.outputs[0]))
 level=240;occupied.clear()
 amount=sum2(results[0][0],results[1][0])
 c=place([amount],'ShaderNodeCombineXYZ','水面高差');put(amount,c.inputs[2])
 warp=node('GeometryNodeSetPosition',c.location.x+232,1150,'实际波高')
 put(head.outputs[0],warp.inputs['Geometry']);put(c.outputs[0],warp.inputs['Offset'])
 # Evaluate distance on the displaced surface. The closest body controls sub-grid roughness.
 use=op('LESS_THAN',results[1][1],results[0][1])
 pick=place((use,),'GeometryNodeSwitch','两只水鸟中较近的一只');pick.input_type='VECTOR'
 put(use,pick.inputs['Switch']);put(results[0][2],pick.inputs['False']);put(results[1][2],pick.inputs['True'])
 out=node('GeometryNodeStoreNamedAttribute',warp.location.x+250,1150,'沿入水线计算细波')
 out.data_type='FLOAT_VECTOR';out.domain='POINT';put(FIELD,out.inputs['Name'])
 put(warp.outputs[0],out.inputs['Geometry']);put(pick.outputs[0],out.inputs['Value'])
 end=node('NodeGroupOutput',out.location.x+248,1150);put(out.outputs[0],end.inputs[0])
 md=lake.modifiers.new(name='黑天鹅 | 浸水轮廓与微波',type='NODES');md.node_group=g
 return g
def micro(mat):
 nt=mat.node_tree;bs=nt.nodes['Principled BSDF']
 if nt.nodes.get(FIELD):return
 old=bs.inputs['Normal'].links[0].from_socket
 attr=nod(nt,'Attribute',-2620,-1230);attr.attribute_name=FIELD;attr.name=FIELD;attr.label='实测腹侧距离'
 sep=nod(nt,'SeparateXYZ',-2340,-1230);wire(nt,attr,'Vector',sep,0)
 def op(mode,a,b=0):
  x=max([v.node.location.x+194 for v in [a,b] if hasattr(v,'node')]+[-2280])
  y=-1190-occupied.get(x,0)*202;occupied[x]=occupied.get(x,0)+1
  k=nod(nt,'Math',x,y);k.operation=mode
  for j,v in enumerate((a,b)):
   if hasattr(v,'node'):nt.links.new(v,k.inputs[j])
   else:k.inputs[j].default_value=v
  return k.outputs[0]
 occupied={}
 A=lambda a,b:op('ADD',a,b)
 M=lambda a,b:op('MULTIPLY',a,b)
 r,x,y=sep.outputs[:]
 t=nod(nt,'Value',-2280,-1740)
 for frame in [1,240]:
  t.outputs[0].default_value=frame/24;t.outputs[0].keyframe_insert('default_value',frame=frame)
 # Micro-gravity/capillary normal perturbations decay over centimetres.
 theta=A(A(M(x,79.),M(y,93.)),M(t.outputs[0],-15.22))
 wind=op('SINE',theta)
 d=A(r,M(wind,.0015))
 film=M(op('EXPONENT',M(op('ABSOLUTE',d),-232.)),.00225)
 envelope=op('EXPONENT',M(M(r,r),-96.))
 phase=A(A(M(d,239.),M(t.outputs[0],-57.36)),M(wind,1.05))
 az=A(A(M(x,36.),M(y,-81.)),M(t.outputs[0],-6.91))
 crossed=op('COSINE',A(M(r,156.),A(M(t.outputs[0],-42.43),M(op('SINE',az),1.88))))
 # Two dispersive families (wavelengths 26 and 40 mm), visibly broken apart by wind.
 front=op('MINIMUM',1.,op('MAXIMUM',0.,A(.55,M(x,1.32))))
 ripples=M(M(envelope,A(.00064,M(front,.00058))),A(op('COSINE',phase),M(.47,crossed)))
 height=A(film,ripples)
 # Two minor ponds do not store this attribute. Do not displace them.
 mask=op('GREATER_THAN',A(M(x,x),M(y,y)),.002)
 h=M(height,mask)
 n=nod(nt,'Bump',h.node.location.x+253,-1210);n.label='弯月面 · 水面张力细波'
 n.inputs['Strength'].default_value=1.;n.inputs['Distance'].default_value=1.;n.inputs['Filter Width'].default_value=.39
 nt.links.new(h,n.inputs['Height']);nt.links.new(old,n.inputs['Normal']);nt.links.new(n.outputs[0],bs.inputs['Normal'])
def apply():
 for n in ('hongze','ningyin'):
  birds=[o for o in D.objects if o.name.startswith('黑天鹅 · Cygnus') and (o.location.x<-700)==(n=='hongze')]
  assert len(birds)==2,(n,len(birds))
  lake=D.objects['湖上风 · '+n]
  peers=[o for o in D.objects if o.name.startswith('湖上风 · ') and o.data==lake.data]
  # Can also replace an older wake in an existing file, retaining lotus modifiers.
  g=None
  for ob in sorted(peers,key=lambda q:q.name):
   for m in list(ob.modifiers):
    if m.name.startswith('黑天鹅'):ob.modifiers.remove(m)
   if g is None:g=attach(ob,birds)
   else:
    md=ob.modifiers.new(name='黑天鹅 | 浸水轮廓与微波',type='NODES');md.node_group=g
   if len(ob.modifiers)>1:ob.modifiers.move(len(ob.modifiers)-1,0)
  micro(lake.data.materials[0])

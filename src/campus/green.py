# SPDX-License-Identifier: GPL-3.0-only
"""Airborne canopy LOD. Shared prototypes with explicitly branched leaders, twig sprays and folded, two-sided blades."""
import bpy,math,random,json,numpy as np
from math import sin,cos,sqrt,pi,tau
from mathutils import Vector as V
D=bpy.data
up=V((0,0,1))
def e(c):return tuple(((int(c[k:k+2],16)/255+.055)/1.055)**2.4 for k in [0,2,4])+(1.,)
cache={}
def coating(c,bark=False):
 if c in cache:return cache[c]
 m=D.materials.new('枝叶 / '+c);m.use_nodes=True;bs=m.node_tree.nodes.get('Principled BSDF');bs.inputs['Base Color'].default_value=e(c);m.diffuse_color=e(c);bs.inputs['Roughness'].default_value=.74
 if not bark:
  t=m.node_tree;n=t.nodes.new('ShaderNodeBsdfTranslucent');n.location=(5,-270);n.inputs[0].default_value=e(c)
  mix=t.nodes.new('ShaderNodeMixShader');mix.location=(370,110);mix.inputs[0].default_value=.19;t.links.new(bs.outputs[0],mix.inputs[1]);t.links.new(n.outputs[0],mix.inputs[2]);out=t.nodes.get('Material Output');out.location=(632,100);t.links.new(mix.outputs[0],out.inputs[0])
 cache[c]=m;return m
tints={'camphor':['264729','426130','648336','406831'],'ficus':['1f462c','285237','365d27','5b7535'],'palm':['314428','657839','527539','4a6233'],'flame':['21472a','4e652a','526f36','768036'],'bau':['315031','375a35','5f863c','70934a'],'cypress':['274630','456335','648136','74944b'],'bloom':['a44265','cd6b90','e890b2','f3c6d3'],'red':['8f2d16','d94b23','eb6c20','e53224'],'copper':['713820','964529','bb6333','c48036'],'amber':['625533','5b6934','898041','938d45']}
def prototype(typ,var,stage):
 r=random.Random(91793*var+sum(map(ord,typ)))
 verts=[];faces=[];ids=[]
 def p(x):verts.append(tuple(x));return len(verts)-1
 def f(col,*vs):faces.append(vs);ids.append(col)
 def stem(a,b,u,v,n=5):
  axis=(b-a).normalized();x=axis.orthogonal().normalized();y=axis.cross(x)
  rings=[]
  for pt,rad in [(a,u),(b,v)]:rings.append([p(pt+rad*(x*cos(t*tau/n)+y*sin(t*tau/n))) for t in range(n)])
  for j in range(n):f(0,rings[0][j-1],rings[0][j],rings[1][j],rings[1][j-1])
 def spray(center,rad,n,petals=False):
  # uneven subclusters on twigs, with a few full-colour folded terminal blades
  dx,dy,dz=rad
  for j in range(n):
   a=j*2.39996323+r.random()*.42;v=r.uniform(-.94,1.);w=sqrt(1-v*v);rr=r.random()**.25
   d=V((w*cos(a),w*sin(a),v));mid=center+V((dx*d.x,dy*d.y,dz*d.z))*rr
   scale=r.uniform(.16,.46) if not petals else r.uniform(.12,.32);an=r.random()*tau
   bx=V((cos(an),sin(an),r.uniform(-.87,.79))).normalized()*scale;by=V((-sin(an),cos(an),r.uniform(-.63,.48))).normalized()*scale*.64
   ii=p(mid-bx);jj=p(mid+bx);kk=p(mid+by+up*scale*.35);ll=p(mid-by+up*scale*.28)
   color=r.randrange(5,9) if petals else r.choice([1,2,2,3,3,4]);f(color,ii,jj,kk);f(color,jj,ii,ll)
 iscon=typ=='cypress';palm=typ=='palm';h=r.uniform(.88,1.12)*{'camphor':10.6,'ficus':12.8,'bau':8.2,'flame':9.6,'cypress':15.8,'palm':13.6}[typ];R=h*(.194 if iscon else .51 if typ in ('ficus','flame') else .38)
 drift=V((r.uniform(-.49,.49),r.uniform(-.34,.34),0))
 def trunk(u):return drift*u+up*h*u
 main=1 if iscon or palm else .69
 for j in range(5):stem(trunk(j*main/5)-up*.03,trunk((j+1)*main/5),h*.023*(1-.15*j),h*.023*(1-.15*(j+1)),8)
 if palm:
  for j in range(22):
   t=2.399*j;U=V((cos(t),sin(t),0));W=up.cross(U);prev=trunk(1);ll=r.uniform(2.5,4.25);b=r.uniform(0,2)
   for z in range(1,13):
    a=z/12;cur=trunk(1)+U*(ll*a)+up*(a*(3+b)-a*a*(3.4+2*b))
    stem(prev,cur,.055*(1-a)+.013,.044*(1-a)+.012,4)
    for s in [-1,1]:
     point=cur+W*s*(.16+.53*sin(pi*a))+U*.43-up*.25;f(2+j%3,p(prev),p(cur),p(point))
    prev=cur
 else:
  for j in range(33 if iscon else 17):
   v=(j+.55)/(33 if iscon else 17);t=j*2.4+r.uniform(-.41,.41);U=V((cos(t),sin(t),0));W=up.cross(U)
   a=trunk(.16+.79*v if iscon else .22+v*.39);rr=R*(1-v*.82 if iscon else (1-v**3)**.58)*r.uniform(.72,1.17)
   c=trunk(min(.99,(.2+v*.78 if iscon else .541+.37*v)))+U*rr
   b=a.lerp(c,.51)+up*r.uniform(-.36,.5)+W*r.uniform(-.36,.36)
   stem(a,b,.082 if iscon else .14,.053 if iscon else .092);stem(b,c,.05 if iscon else .091,.023)
   for k in range(3 if iscon else 6):
    d=c.lerp(b,r.uniform(-.12,1.02))+W*r.uniform(-1.,1.)+up*r.uniform(-.32,.92)
    stem(b,d,.042,.01,4);size=(.72 if iscon else 1.14)*r.uniform(.79,1.31)
    spray(d,(size,size,size*.81),38 if iscon else 66)
    if typ in ('flame','bau'):spray(d+up*.4,(size*.82,size*.81,.65*size),32,True)
 coat=tints['copper' if stage=='铜' else 'amber' if stage=='黄' else typ]
 if stage=='花' and typ=='bau':coat=tints['bloom'][:3]+['5b6833']
 buds=tints['bloom' if typ=='bau' else 'red'] if stage=='花' else coat
 m=D.meshes.new(typ+str(var)+stage);m.from_pydata(verts,[],faces);m.update()
 for mm in [coating('544330',True)]+[coating(cl) for cl in coat+buds]:m.materials.append(mm)
 m.polygons.foreach_set('material_index',np.array(ids,'i4'));return m
def emitter(name,data,T,group,library):
 ref=D.objects.new('母株 '+name,data);library.objects.link(ref);ref.hide_render=True;ref.hide_viewport=True
 T=np.asarray(T,'f4');points=D.meshes.new(name+' · 树位');points.vertices.add(len(T));points.vertices.foreach_set('co',T[:,:3].copy().ravel());points.update()
 rot=np.zeros((len(T),3),'f4');rot[:,2]=T[:,3]
 ob=D.objects.new(name,points);group.objects.link(ob)
 mod=ob.modifiers.new('林分','NODES');nt=D.node_groups.new(name,'GeometryNodeTree');mod.node_group=nt
 for k in ('INPUT','OUTPUT'):nt.interface.new_socket(name='Geometry',in_out=k,socket_type='NodeSocketGeometry')
 def node(ty,x,y):
  o=nt.nodes.new(ty);o.location=x,y;return o
 i=node('NodeGroupInput',-320,260);o=node('NodeGroupOutput',435,180);sample=node('GeometryNodeObjectInfo',-312,10);sample.inputs['Object'].default_value=ref
 p=node('GeometryNodeInstanceOnPoints',155,160);link=nt.links.new
 link(i.outputs[0],p.inputs['Points']);link(sample.outputs['Geometry'],p.inputs['Instance']);link(p.outputs[0],o.inputs[0])
 for j,(k,a) in enumerate([('Scale',T[:,4:]),('Rotation',rot)]):
  attr=points.attributes.new(k,'FLOAT_VECTOR','POINT');attr.data.foreach_set('vector',a.copy().ravel());src=node('GeometryNodeInputNamedAttribute',-326+220*j,-300);src.data_type='FLOAT_VECTOR';src.inputs['Name'].default_value=k;link(src.outputs[0],p.inputs[k])
 return ob
def build(common,season,source,ps):
 source.hide_render=True
 groups={};types={'ficus':'榕树','camphor':'香樟','flame':'凤凰木','cypress':'落羽杉','palm':'棕榈','bau':'羊蹄甲'}
 for typ,v,*tr in json.load(open(ps)):groups.setdefault((typ,v),[]).append(tr)
 for (typ,v),T in groups.items():
  phases={'cypress':'绿绿黄铜','bau':'花绿绿绿','flame':'绿花绿绿'}.get(typ,'绿绿绿绿')
  for st in sorted(set(phases)):
   ix=[i for i,s in enumerate(phases) if s==st]
   ob=emitter(types[typ]+str(v+1)+' · '+st,prototype(typ,v,st),T,common if len(ix)==4 else season[ix[0]],source)
   if len(ix)!=4:
    for k in ix[1:]:season[k].objects.link(ob)

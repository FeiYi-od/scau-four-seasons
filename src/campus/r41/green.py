# SPDX-License-Identifier: GPL-3.0-only
"""Measured-direction rebuild, Wushan campus. Z values in terrain metres.
Pinned sources in evidence.md. No image planes or facade maps."""
import bpy,math,random,os
from math import sin,cos,pi,tan,atan2,sqrt
from mathutils import Vector as V,Matrix
from pathlib import Path
HOME=Path(__file__).resolve().parent
F=9.45
A=(-365.65,-108.60); B=(-365.65,-145.50)
D=8.01
U=D*tan(pi/8)
C=2*U
matdef={
 '褐红釉面砖':('a96d58',.58,.03),'深砖':('8b5449',.7,.01),'米白小砖':('e3ddcb',.55,0),
 '米黄砂岩':('d4b98e',.7,0),'防水白':('ece8df',.62,0),'檐灰':('a19786',.74,0),
 '米灰石':('b1ad9e',.7,0),'砖缝':('5b584f',.83,0),'玄武石':('736e67',.53,0),'地面砖':('c8bda8',.61,0),
 '古铜框':('786c60',.36,.71),'玻璃胶':('1d2425',.66,0),'不锈钢':('a8a7a0',.24,.89),
 '深窗':('293a3c',.16,.43),'窗':('687880',.073,.77),'浅窗':('5b6765',.119,.53),
 '开扇':('69777a',.09,.5),'透光顶':('e5e5d1',.158,.07),'玻璃门':('b4cccb',.066,.07),
 '金字':('b99d51',.076,1.),'绿筒瓦':('24765c',.43,.12),'绿瓦脊':('41866d',.38,.1),
 '深檐':('30483f',.58,.13),'商铺红':('892c30',.48,.01),'超市':('8b225c',.51,0),
 '灯芯':('fff1d8',.33,.02),'暖玻':('917961',.25,.2),'绿篱':('54683a',.64,0),
 '浅绿':('899350',.73,0),'细叶':('426131',.7,0),'混凝土':('928b81',.84,0),'灰钢':('66625c',.4,.71)
}
def rgb(s):
 return [((int(s[i:i+2],16)/255+.055)/1.055)**2.4 for i in (0,2,4)]
def make_mat(name):
 m=bpy.data.materials.new('绿榕园 · '+name);m.use_nodes=True
 col,r,me=matdef[name];col=rgb(col);m.diffuse_color=(*col,1)
 nt=m.node_tree;new=nt.nodes.new;link=nt.links.new;b=nt.nodes.get('Principled BSDF')
 b.inputs['Base Color'].default_value=(*col,1);b.inputs['Metallic'].default_value=me;b.inputs['Roughness'].default_value=r
 def N(t,x,y):v=new(t);v.location=(x,y);return v
 if name in ['灯芯','金字','暖玻','超市']:
  b.inputs['Emission Color'].default_value=(*col,1)
  b.inputs['Emission Strength'].default_value={'灯芯':1.13,'暖玻':.38,'超市':.10,'金字':.012}[name]
 if name in ['透光顶','玻璃门']:
  b.inputs['Transmission Weight'].default_value= .62 if name=='透光顶' else .905
  b.inputs['IOR'].default_value=1.485
 if name in ['深窗','窗','浅窗','开扇']:
  b.inputs['Coat Weight'].default_value=.64;b.inputs['Coat Roughness'].default_value=.052
  b.inputs['IOR'].default_value=1.52
  b.inputs['Transmission Weight'].default_value=.07
  coord=N('ShaderNodeTexCoord',-1180,-155)
  n=N('ShaderNodeTexNoise',-885,-82);n.inputs['Scale'].default_value=1.15;n.inputs['Detail'].default_value=1.57
  link(coord.outputs['Object'],n.inputs[0])
  bump=N('ShaderNodeBump',-325,-154);bump.inputs['Strength'].default_value=.55;bump.inputs['Distance'].default_value=.007
  link(n.outputs[0],bump.inputs['Height']);link(bump.outputs[0],b.inputs['Normal'])
  return m
 if name=='金字':
  b.inputs['Roughness'].default_value=.154
  return m
 if r<.34 and name!='不锈钢':return m
 coord=N('ShaderNodeTexCoord',-1270,-80)
 n=N('ShaderNodeTexNoise',-988,-200);n.inputs['Scale'].default_value=2.6;n.inputs['Detail'].default_value=5.1;n.inputs['Roughness'].default_value=.67;link(coord.outputs['Object'],n.inputs[0])
 mix=N('ShaderNodeMixRGB',-412,212);mix.blend_type='MULTIPLY';mix.inputs[0].default_value=.39;mix.inputs[1].default_value=(*col,1);link(n.outputs[0],mix.inputs[2]);link(mix.outputs[0],b.inputs['Base Color'])
 bump=N('ShaderNodeBump',-200,-240);bump.inputs['Strength'].default_value=.38;bump.inputs['Distance'].default_value=.0026
 link(bump.outputs[0],b.inputs['Normal'])
 if name in ('褐红釉面砖','深砖','米白小砖','地面砖'):
  tex=N('ShaderNodeTexBrick',-788,324);tex.offset=0;tex.offset_frequency=2
  for s,v in [('Scale',1.),('Mortar Size',.00135 if name!='地面砖' else .002),('Mortar Smooth',.00065),('Brick Width',.098 if name!='地面砖' else .586),('Row Height',.061 if name!='地面砖' else .294)]:tex.inputs[s].default_value=v
  tex.inputs['Color1'].default_value=(*[a*.84 for a in col],1);tex.inputs['Color2'].default_value=(*[a*1.18 for a in col],1)
  tex.inputs['Mortar'].default_value=(*rgb('ac9c8a' if name!='地面砖' else '787161'),1)
  link(coord.outputs['UV'],tex.inputs['Vector']);link(tex.outputs['Color'],mix.inputs[1])
  bump.invert=True;bump.inputs['Strength'].default_value=.48;link(tex.outputs['Fac'],bump.inputs['Height'])
 else:
  f=N('ShaderNodeTexNoise',-680,-395);f.inputs['Scale'].default_value=66.;f.inputs['Detail'].default_value=4.;link(coord.outputs['Object'],f.inputs['Vector']);link(f.outputs[0],bump.inputs['Height'])
 if name in ('褐红釉面砖','米白小砖','防水白','深砖','地面砖','混凝土','不锈钢','檐灰'):
  coord2=N('ShaderNodeVectorMath',-1040,-655);coord2.operation='MULTIPLY';coord2.inputs[1].default_value=(3.2,3.2,.39)
  link(coord.outputs['Object'],coord2.inputs[0])
  n2=N('ShaderNodeTexNoise',-780,-698);n2.inputs['Scale'].default_value=.83;n2.inputs['Detail'].default_value=6.3;n2.inputs['Roughness'].default_value=.675;link(coord2.outputs[0],n2.inputs[0])
  ramp=N('ShaderNodeValToRGB',-585,-690);ramp.color_ramp.elements[0].position=.295;ramp.color_ramp.elements[0].color=(.19,.165,.116,1);ramp.color_ramp.elements[1].position=.53;link(n2.outputs[0],ramp.inputs[0])
  weather=N('ShaderNodeMixRGB',-172,371);weather.blend_type='MULTIPLY';weather.inputs[0].default_value=.37 if name=='褐红釉面砖' else .43;link(mix.outputs[0],weather.inputs[1]);link(ramp.outputs[0],weather.inputs[2]);link(weather.outputs[0],b.inputs['Base Color'])
 return m
class Batch:
 def __init__(s,name):
  s.name=name;s.v=[];s.f=[];s.m=[];s.pose((0,0),0)
 def pose(s,c,a):
  s.c=V((*c,F));s.t=V((-sin(a),cos(a),0));s.b=V((-cos(a),-sin(a),0));return s
 def P(s,x,y,z):return s.c+s.t*x+s.b*y+V((0,0,z))
 def add(s,pts,faces,ma):
  off=len(s.v);s.v.extend(tuple(w) for w in pts)
  for inds in faces:s.f.append(tuple(off+k for k in inds));s.m.append(ma)
 def box(s,x,y,z,w,d,h,ma,rot=0):
  pts=[]
  for a,b,c in [(-1,-1,-1),(1,-1,-1),(1,1,-1),(-1,1,-1),(-1,-1,1),(1,-1,1),(1,1,1),(-1,1,1)]:
   yy=b*d/2;zz=c*h/2
   pts.append(s.P(x+a*w/2,y+yy*cos(rot)-zz*sin(rot),z+zz*cos(rot)+yy*sin(rot)))
  s.add(pts,[(3,2,1,0),(4,5,6,7),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)],ma)
 def poly(s,points,z,h,ma):
  n=len(points);v=[V((x,y,F+dz)) for dz in (z,z+h) for x,y in points]
  if sum(points[i][0]*points[(i+1)%n][1]-points[(i+1)%n][0]*points[i][1] for i in range(n))<0:v=v[n-1::-1]+v[:n-1:-1]
  s.add(v,[tuple(reversed(range(n))),tuple(range(n,2*n))]+[(i,(i+1)%n,(i+1)%n+n,i+n) for i in range(n)],ma)
 def face(s,poly,y,d,ma):
  n=len(poly);v=[s.P(x,b,z) for b in [y,y+d] for x,z in poly]
  s.add(v,[tuple(range(n)),tuple(reversed(range(n,2*n)))]+[(i,i+n,(i+1)%n+n,(i+1)%n) for i in range(n)],ma)
 def rod(s,a,b,r,ma,N=8,r2=None,world=False):
  p=V(a) if world else s.P(*a);q=V(b) if world else s.P(*b);d=(q-p).normalized()
  v=d.orthogonal().normalized();u=d.cross(v)
  pts=[x+rad*(v*cos(2*pi*i/N)+u*sin(2*pi*i/N)) for x,rad in [(p,r),(q,r if r2 is None else r2)] for i in range(N)]
  s.add(pts,[tuple(reversed(range(N))),tuple(range(N,N*2))]+[(i,(i+1)%N,(i+1)%N+N,i+N) for i in range(N)],ma)
 def commit(s,bevel=.0):
  if not s.f:return
  me=bpy.data.meshes.new(s.name);me.from_pydata(s.v,[],s.f)
  keys=list(dict.fromkeys(s.m));indices={n:i for i,n in enumerate(keys)}
  for key in keys:me.materials.append(mats[key])
  me.polygons.foreach_set('material_index',[indices[v] for v in s.m])
  me.update()
  if any(t in indices for t in ('褐红釉面砖','深砖','米白小砖','地面砖')):
   uv=me.uv_layers.new(name='米制分缝');data=uv.data
   for fa in me.polygons:
    if keys[fa.material_index] not in ('褐红釉面砖','深砖','米白小砖','地面砖'):continue
    n=fa.normal;dx,dy=-n.y,n.x;norm=max(.00001,math.hypot(dx,dy))
    for i in fa.loop_indices:
     x,y,z=s.v[me.loops[i].vertex_index]
     data[i].uv=(x,y) if abs(n.z)>.7 else ((x*dx+y*dy)/norm,z)
  ob=bpy.data.objects.new('绿榕园 · '+s.name,me);collection.objects.link(ob)
  if bevel:
   mod=ob.modifiers.new('边口导角','BEVEL');mod.width=bevel;mod.segments=2;mod.limit_method='ANGLE';mod.angle_limit=.52;mod.harden_normals=True
  ob['来源']='R41 · 华农校方2018、2021、2022图像与2026铺面图，局部尺度拟合'
  return ob
def txt(batch,text,x,y,z,w,h,mat,depth=.025,stroke=.003,font='brush'):
 key='绿榕园 · '+text
 cu=bpy.data.curves.new(key,'FONT');cu.body=text;cu.align_x='CENTER';cu.align_y='CENTER';cu.size=1;cu.resolution_u=8;cu.extrude=depth;cu.bevel_depth=stroke;cu.bevel_resolution=2;cu.font=fonts[font]
 ob=bpy.data.objects.new(key,cu);collection.objects.link(ob);cu.materials.append(mats[mat])
 m=Matrix((batch.t,V((0,0,1)),-batch.b)).transposed().to_4x4()
 ob.matrix_world=m;ob.location=batch.P(x,y,z)
 bpy.context.view_layer.update()
 p=[V(i) for i in ob.bound_box];h0=max(v.y for v in p)-min(v.y for v in p);w0=max(v.x for v in p)-min(v.x for v in p)
 if min(h0,w0)>.01:ob.scale=(w/w0,h/h0,1)
 return ob
def glazing(b,x,y,z,w,h,n,openable=False,split=.35):
 light=rng.choice(['窗','深窗','窗','浅窗']);b.box(x,y+.14,z,w,.06,h,'玻璃胶')
 for j in range(n):
  a=x-w/2+(j+.5)*w/n
  b.box(a,y+.067,z,w/n-.04,.021,h-.08,light)
  if openable and rng.random()<.24:
   angle=-.221-.107*sin(x*7+z*1.61+a);t=h*.44;top=z+h*.5-.10
   b.box(a,y+.03+sin(angle)*.5*t,top-.5*t,w/n-.064,.046,t,'开扇',angle)
   for u in [-1,1]:b.box(a+u*(w/n/2-.041),y+.025+sin(angle)*.5*t,top-t/2,.042,.06,t,'古铜框',angle)
   b.box(a,y+.03+sin(angle)*t,top-.5*t-cos(angle)*.5*t+.017,w/n,.071,.042,'古铜框')
 for j in range(n+1):b.box(x-w/2+w*j/n,y,z,.052,.088,h,'古铜框')
 for dz in (-h/2,h/2,(split-.5)*h):b.box(x,y,z+dz,w,.081,.057,'古铜框')
def wing(name,c,a,length,bays,base=False):
 b=Batch(name).pose(c,a);box=b.box
 box(0,.37,6.2,length,.2,21.,'深砖')
 for z,hh in [(4.52,.64),(8.83,.81),(13.08,.69),(17.4,.53)]:
  box(0,-.05,z,length+.18,.56,hh,'米白小砖')
  box(0,-.30,z+hh/2,length+.31,.29,.105,'防水白')
  box(0,-.282,z-hh/2,length+.15,.12,.062,'檐灰')
 box(0,.04,-1.7,length,.44,4.0,'玄武石')
 w=length/bays
 for j in range(bays):
  x=-length/2+(j+.5)*w
  for side in (-1,1):box(x+side*(w/2-.148),.03,8.5,.31,.49,17.2,'褐红釉面砖')
  glazing(b,x,.012,1.84,w-.59,3.05,max(3,int(w/.82)),True,.42)
  box(x,.047,3.81,w-.51,.24,.71,'玻璃胶')
  for s in range(7):box(x,-.049,3.55+.089*s,w-.58,.13,.044,'灰钢',.27)
  for z in (6.67,10.96,15.23):
   q=w-.72;vw=.77 if w>4.3 else .42
   glazing(b,x-vw/2-.04,.006,z,q-vw-.10,3.41,max(2,round((q-vw)/1.05)),True,.43)
   box(x+(q-vw)/2,.04,z,vw,.21,3.39,'古铜框')
   for l in range(23):box(x+(q-vw)/2,-.04,z-1.58+l*.144,vw,.16,.052,'灰钢',-.34)
   for l in [-1,1]:box(x+l*(q/2+.03),.04,z,.11,.39,3.46,'深砖')
  for z in [8.83]:
   box(x,-.37,z,min(2.1,w*.51),.15,.59,'米黄砂岩')
   for k in range(-5,6):
    xx=x+k*.162; zz=z+.07*cos(k*1.63)
    b.rod((xx-.084,-.46,z),(xx,-.46,zz+.085),.022,'米黄砂岩')
    b.rod((xx,-.46,zz+.085),(xx+.084,-.46,z),.022,'米黄砂岩')
 box(0,-.11,17.81,length+.24,.91,.18,'米白小砖')
 box(0,-.30,18.14,length+.19,.14,.71,'绿筒瓦',-.20)
 for k in range(round(length/.19)):
  x=-length/2+.18+k*.19;b.rod((x,-.45,17.77),(x,-.24,18.5),.042,'绿瓦脊',6)
 b.commit(.012)
def arch(b,r):
 # arch springing at z=14.35; subdivided masonry, transom and radial bronze glazing bars
 z=14.73;y=-D
 for side in [-1,1]:
  b.box(side*(U+r)/2,y+.167,11.68,U-r,.365,13.82,'褐红釉面砖')
  b.box(side*r,y-.032,(z+4.71)/2,.089,.12,z-4.71,'古铜框')
 b.box(0,y+.146,17.34,C,.32,1.52,'褐红釉面砖')
 b.box(0,y+.15,19.27,C,.16,2.4,'深窗')
 b.box(0,y+.053,19.93,C,.26,.68,'褐红釉面砖')
 for side in (-1,1):b.box(side*2.46,y+.07,19.08,C/2-1.58,.225,2.06,'褐红釉面砖')
 b.box(0,y-.05,18.12,3.79,.27,.126,'米白小砖')
 for k in range(-2,3):b.box(k*.8,y-.07,18.88,.063,.067,1.47,'古铜框')
 b.box(0,y+.136,(z+4.61)/2,r*2,.034,z-4.61,'窗')
 for i in range(48):
  p=pi*i/48;t=pi*(i+1)/48
  x0,z0=r*cos(p),z+r*sin(p);x1,z1=r*cos(t),z+r*sin(t)
  b.face([(x1,z1),(x0,z0),(x0,16.89),(x1,16.89)],y,.23,'褐红釉面砖')
  b.rod((x1,y-.039,z1),(x0,y-.039,z0),.053,'古铜框',8)
  b.rod((x1*.47,y+.006,z+(z1-z)*.47),(x0*.47,y+.006,z+(z0-z)*.47),.035,'古铜框',8)
 b.face([(r*cos(pi*k/48),z+r*sin(pi*k/48)) for k in range(49)],y+.08,.034,'窗')
 for t in (pi/4,pi/2,pi*.75):b.rod((0,y+.02,z),(r*cos(t),y+.02,z+r*sin(t)),.031,'古铜框')
 for k in (-1,1):
  b.box(r*k*.47,y+.061,(z+4.7)/2,.045,.093,z-4.7,'古铜框')
  b.rod((k*2.15,y+.04,16.96),(k*2.15,y-.04,16.96),.163,'玻璃胶',24)
  for dz in [-.0625,.0,.0625]:b.box(k*2.15,y-.065,16.96+dz,.265,.054,.019,'灰钢')
 for k in range(10):b.box(0,y+.066,z-k*1.06,2*r,.067,.041,'古铜框')
 for k,u in [(2,1),(6,1)]:
  x=u*r*.738;w=r*.51
  b.box(x,y-.085,z-(k+.49)*1.06,w,.039,1.04,'开扇',-.225)
  b.box(x,y-.205,z-(k+.965)*1.06,w,.074,.049,'古铜框')
  for j in (-1,1):b.box(x+j*w/2,y-.085,z-(k+.49)*1.06,.044,.079,1.04,'古铜框',-.225)
def lantern(center,angle,front):
 b=Batch('西北门塔 · 斜向拱窗' if front else '西南角塔 · 对景拱窗')
 # Octagonal stair towers. The inner sides sit within the flat roof.
 for i in range(-4,4):
  a=angle+i*pi/4
  b.pose(center,a);box=b.box
  if i==0:arch(b,2.26)
  else:
   box(0,-D+.445,11.4,C,.14,13.3,'深砖')
   box(0,-D+.15,17.67,C,.30,2.17,'褐红釉面砖')
   if abs(i)==1:
    for j in range(3):
     z=6.81+4.15*j
     box(0,-D+.139,z-1.72,C,.304,.93,'褐红釉面砖')
     for s in (-1,0,1):
      x=s*1.36+(-.3 if i==1 else .3)
      glazing(b,x,-D+.093,z+.19,.806,2.965,1,False,.54)
      if (j,s) in [(0,0),(1,1)] if i==-1 else (j,s) in [(1,0),(2,1)]:
       box(x,-D-.071,z+.46,.739,.036,1.15,'开扇',-.274)
       box(x,-D-.225,z-.074,.795,.082,.057,'古铜框')
     off=-.30 if i==1 else .30
     for s in [-1,1]:
      box(off+s*.68,-D+.13,z+.19,.555,.295,3.06,'褐红釉面砖')
      wid=U-1.76-s*off
      box(s*(U-wid/2),-D+.13,z+.19,wid,.295,3.06,'褐红釉面砖')
    box(0,-D+.132,16.9,C,.31,1.0,'褐红釉面砖')
   else:box(0,-D+.126,12.78,C,.23,10.32,'褐红釉面砖')
   box(0,-D+.198,19.06,C,.26,2.42,'褐红釉面砖')
   glazing(b,0,-D-.024,19.01,3.22,1.12,4,False,.66)
   box(0,-D-.15,18.4,3.56,.31,.105,'米白小砖')
  if abs(i)<2 and not front:
   box(0,-D+.13,1.32,C,.32,7.1,'褐红釉面砖')
   glazing(b,0,-D-.14,2.26,4.22,3.58,4)
  box(0,-D-.006,20.04,C+.09,.24,.32,'米白小砖')
  if front and abs(i)<2:box(0,-D+.151,4.392,C+.025,.39,.763,'褐红釉面砖')
 b.commit(.006)
 r=Batch('攒尖绿瓦 · 北' if front else '攒尖绿瓦 · 南')
 radius=D+1.26
 for i in range(8):
  a=angle+i*pi/4;r.pose(center,a)
  w=radius*tan(pi/8)
  r.box(0,-D-.48,20.25,2*w,.0+1.69,.18,'米白小砖')
  p=r.P(0,0,23.14);q=r.P(-w,-radius,20.35);s=r.P(w,-radius,20.35)
  r.add([q,s,p],[(0,1,2)],'绿筒瓦')
  r.add([q,s,r.P(w,-radius,20.12),r.P(-w,-radius,20.12)],[(3,2,1,0)],'米白小砖')
  off=V((0,0,.042))
  r.rod(q+off,p+off,.119,'绿瓦脊',10,.093,True)
  # Lower barrel tiles run orthogonally off the eave, shortened at the hips.
  N=43
  for j in range(1,N):
   x=-w+2*w*j/N; frac=1.-abs(x)/w
   r.rod((x,-radius-.06,20.373),(x,-radius*(1-frac),20.373+frac*2.79),.048,'绿瓦脊',7,.04)
  for j in range(1,32):
   t=j/32
   r.rod((-w*(1-t),-radius*(1-t),20.35+t*2.79),(w*(1-t),-radius*(1-t),20.35+t*2.79),.017,'绿瓦脊',5)
 r.rod((0,0,23.06),(0,0,23.68),.235,'绿瓦脊',20,.083)
 r.rod((0,0,23.64),(0,0,24.39),.045,'灰钢',12,.018);r.commit()
def entrance():
 a=3*pi/4;b=Batch('架空门厅 · 柱梁与檐篷').pose(A,a)
 box=b.box
 for i in (-1,1):
  box(i*(U-.372),-D+.323,1.58,.759,.76,5.11,'褐红釉面砖')
  box(i*(U-.372),-D+.28,.098,.783,.83,.18,'玄武石')
  box(i*U,-D+3.94,1.6,.70,.7,5.25,'褐红釉面砖')
 box(0,-D+3.835,4.012,6.57,7.63,.19,'防水白')
 for side in (-1,1):
  xx=side*3.95
  box(xx,-D+4.24,4.013,1.37,6.56,.18,'防水白')
  b.pose(A,a+side*pi/4)
  for j in (-1,1):
   box(j*(U-.22),-D+.225,1.41,.445,.521,5.391,'褐红釉面砖')
  glazing(b,0,-D+.181,2.055,C-.89,3.761,6,False,.738)
  box(0,-D+.246,-.54,C,.537,1.457,'玄武石')
  box(0,-D+.23,3.999,C,.479,.223,'褐红釉面砖')
  b.pose(A,a)
 # recessed automatic doors
 for k in range(-3,4):
  x=k*1.142
  if k not in (-1,0):
   box(x,-3.536,1.352,1.132,.018,2.685,'玻璃门')
   box(x,-3.575,1.062,1.125,.022,.041,'不锈钢')
  box(x,-3.536,3.256,1.13,.02,1.13,'玻璃门')
  box(x-.558,-3.557,1.97,.048,.092,3.91,'古铜框')
 for z in [2.696,3.84]:box(0,-3.567,z,8.08,.129,.112,'古铜框')
 for i in [-1,1]:
  box(1.413*i-.547,-3.674,1.33,.942,.021,2.645,'玻璃门')
  box(i*.942-.547,-3.69,1.34,.06,.089,2.66,'不锈钢')
  b.rod((i*1.02-.547,-3.79,.83),(i*1.02-.547,-3.79,1.64),.018,'不锈钢')
 # notice board visible in the 2018 photograph
 for x in (-2.72,-1.52):b.rod((x,-4.13,.00),(x,-4.13,1.928),.034,'不锈钢',12)
 box(-2.12,-4.13,1.377,1.534,.083,1.005,'防水白')
 box(-2.12,-4.18,1.764,1.534,.023,.163,'窗')
 for k in range(7):box(-2.12,-4.179,1.562-k*.081,1.24-.25*(k%2),.02,.013,'檐灰')
 for z in (1.52,3.35,5.38):
  for x in [-2,0,2]:
   b.rod((x,-D+z,3.905),(x,-D+z,3.96),.149,'灰钢',32)
   b.rod((x,-D+z,3.89),(x,-D+z,3.91),.119,'灯芯',32)
 for m in (-1,0,1):
  b.pose(A,a+m*pi/4);half=(D+1.39)*tan(pi/8)
  for l in [0,.41,.85,1.34]:
   u=(D+l)*tan(pi/8)
   box(0,-D-l,4.725,u*2+.06,.083,.153 if l==1.34 else .088,'不锈钢')
  count=9
  for j in range(count+1):
   f=(j/count)*2-1
   x0=f*U; x1=f*half
   b.rod((x0,-D+.06,4.675),(x1,-D-1.35,4.675),.077,'古铜框',4)
   if j==count:continue
   v=[(x0,-D),(x1,-D-1.36),(x1+2*half/count,-D-1.36),(x0+C/count,-D)]
   b.poly([tuple(b.P(x,y,0)[:2]) for x,y in v],4.779,.017,'透光顶')
  box(0,-D-1.362,4.766,half*2+.1,.092,.162,'不锈钢')
 b.pose(A,a)
 for x,char in zip((-2.38,0,2.38),'绿榕园'):
  txt(b,char,x,-D-1.002,5.657,1.088,1.143,'金字',.038,.007)
  for i in (-1,1):
   b.rod((x+.25*i,-D-.958,4.82),(x+.25*i,-D-.958,5.69),.026,'不锈钢')
   b.rod((x+.25*i,-D-.12,4.83),(x+.25*i,-D-.941,5.58),.021,'灰钢')
 # shop and lobby, based on university photos. Recessed, not a flat storefront.
 box(0,1.15,1.94,12,.4,4.5,'深砖')
 box(-1.95,.37,2.03,7,.25,4.3,'暖玻')
 # Shelves and counter seen through the entrance. No brand mark or advertising art.
 r=random.Random(1414152)
 for tier in range(5):
  gz=.33+tier*.349
  box(-1.86,-.325,gz,6.2,.6,.064,'不锈钢')
  box(-1.86,-.65,gz,6.2,.037,.049,'防水白')
  for j in range(34):
   x=-4.77+j*.176
   h=r.uniform(.132,.279)
   box(x,-.386,gz+.032+h/2,.154,.26,h,r.choice(('浅绿','超市','防水白','商铺红','金字','商铺红','米黄砂岩','古铜框')))
   box(x,-.517,gz+.041+h*.48,.134,.018,.061,'防水白')
 for j in range(4):
  xx=-4.1+j*1.23
  box(xx,-2.443,3.742,.997,.12,.059,'灯芯')
 box(-1.62,-1.53,3.24,6.86,.21,.91,'超市')
 txt(b,'华农大校园超市 | 奇康店',-1.62,-1.65,3.22,5.84,.37,'防水白',.01,.002,'plain')
 for k in range(8):
  x=-4.28+k*.793
  if k in (3,4):continue
  glazing(b,x,-1.48,1.44,.781,2.84,1)
 box(-1.25,-2.19,.027,3.55,1.18,.037,'商铺红')
 for j in range(7):
  box(-3.89,-2.07,.048+j*.071,.61,.425,.064,'商铺红')
 for i in [-1,1]:
  x=i*4.67;box(x,-3.45,2.22,.3,6.73,4.7,'深砖')
  if i==1:
   box(4.43,-3.32,3.179,.232,4.22,1.,'深砖')
   pt=b.P(4.302,-3.34,3.14)
   b.pose(tuple(pt[:2]),a-pi/2)

   b.pose(A,a)
   box(4.38,-3.37,1.72,.13,3.87,1.63,'暖玻')
   box(4.19,-3.37,.96,.61,3.92,.14,'不锈钢')
  else:
   for j in range(6):box(x+.24,-5.15+j*.55,1.6,.14,.48,2.85,'窗')
 b.commit(.013)
 s=Batch('入口石阶 · 侧坡与扶手').pose(A,a)
 s.box(0,-4.52,-.19,9.17,8.4,.39,'地面砖')
 for j in range(4):
  s.box(0,-8.83-.33*j,-.091-j*.13,8.92,.376,.18,'米灰石')
  s.box(0,-9.006-.33*j,-.012-j*.13,8.98,.035,.022,'防水白')
 s.box(0,-11.74,-1.678,12.5,4.862,2.317,'地面砖')
 s.box(0,-8.42,-1.75,8.88,3.115,2.51,'玄武石')
 s.poly([(-377.96,-108.1),(-375.39,-103.88),(-371.34,-106.85),(-371.24,-148.81),(-377.96,-145.78)],-5.61,5.094,'地面砖')
 s.poly([(-374.42,-95.24),(-366.4,-98.35),(-363.01,-102.44),(-366.3,-105.68),(-373.77,-99.5)],-3.61,3.098,'米灰石')
 s.pose((-377.857,-127),pi)
 for j in range(29):
  x=j*1.31-18.55
  s.rod((x,0,-.64),(x,0,.44),.024,'不锈钢')
  for z in [-.31,.16,.421]:
   s.rod((x,0,z),(x+1.31,0,z),.031 if z>.4 else .014,'不锈钢')
 s.pose(A,a)
 for j in [-1,1]:
  for k in range(14):
   y=-5.21-.455*k;v=-.089*max(0,-y-6.12)
   s.rod((j*4.42,y,v-.22),(j*4.42,y,v+.901),.027,'不锈钢',8)
  for z in (.25,.91):
   s.rod((j*4.42,-5.2,z),(j*4.42,-6.12,z),.043,'不锈钢')
   s.rod((j*4.42,-6.12,z),(j*4.42,-11.15,z-.448),.043,'不锈钢')
 s.commit(.014)
def mass():
 b=Batch('裙楼 · 屋顶花园')
 outline=[(-372.85,-113),(-360.74,-100.14),(-334.56,-113.26),(-334.49,-154.05),(-359,-154.17),(-372.85,-143.)]
 b.poly(outline,4.10,13.19,'深砖'); b.poly(outline,17.29,.44,'地面砖')
 # Split north-west arcade bay remains open up to the second floor.
 b.poly([(-372.72,-112.65),(-371.22,-111.21),(-368.52,-113.91),(-360.28,-105.67),(-362.97,-102.98),(-360.96,-100.52),(-334.64,-113.29),(-334.53,-154.02),(-359,-154.17),(-372.83,-143.)],-5.4,9.52,'玄武石')
 b.pose((-351.5,-133),-pi/2)
 for x,y,w,d in [(13.31,1.5,8.01,15.7),(10.09,-14.06,14.3,8.11)]:
  b.box(x,y,19.83,w,d,4.88,'混凝土');b.box(x,y,22.24,w+.22,d+.22,.24,'防水白')
  for j in range(6):
   b.box(x-w/2+1.12+j*(w-2.24)/5,y-d/2-.07,20.42,.626,.13,1.83,'窗')
  for j in range(4):
   xx=x+(j-1.5)*w*.217
   b.box(xx,y,22.96,1.234,2.4,1.34,'灰钢');b.box(xx,y,23.66,1.22,2.38,.05,'防水白')
   b.rod((xx,y,23.67),(xx,y,23.75),.494,'古铜框',20)
   for z in range(9):b.box(xx,y-1.22,22.45+z*.12,1.125,.07,.037,'米灰石')
   b.rod((xx-.3,y+1,22.8),(xx-.3,y+1.65,22.8),.08,'灰钢')
 for x,y,w,d in [(-13.6,5.11,3.75,19.87),(-6.9,4,3.15,15.15),(-.6,6.,2.11,18.2),(-7.9,18.55,10.9,3.2)]:
  b.box(x,y,17.96,w,d,.44,'防水白');b.box(x,y,18.196,w-.345,d-.42,.079,'绿篱')
  for j in range(int(d*w*2)):
   px=x+(rng.random()-.5)*(w-.61);py=y+(rng.random()-.5)*(d-.72)
   b.rod((px,py,18.22),(px+.14,py+.13,18.26+rng.uniform(.02,.29)),.182,rng.choice(['浅绿','绿篱','细叶']),6,.051)
 for x,y,w,d in [(13.31,1.5,8.01,15.7),(10.09,-14.06,14.3,8.11)]:
  for j in (0,1,2):
   xx=x-w*.5-.38-j*.198
   b.rod((xx,y-d*.5,18.06),(xx,y+d*.5,18.06),.065,'灰钢',9)
   b.rod((xx,y+d*.5,18.06),(xx,y+d*.5,21.748),.065,'灰钢',9)
   b.rod((xx,y+d*.5,21.748),(x-w*.5+.15,y+d*.5-.31,21.748),.065,'灰钢',9)
  for j in range(10):
   b.box(x-w*.5-.6,y+.091*d*(j-4.5),17.855,.86,.154,.23,'混凝土')
  for j in range(4):
   xx=x+(j-1.5)*w*.217
   b.rod((xx+.27,y+1,22.89),(xx+.27,y+1.68,22.89),.064,'商铺红',8)
   b.rod((xx+.27,y+1.68,22.89),(xx+.27,y+1.68,22.27),.064,'商铺红',8)
   for side in [-1,1]:b.box(xx+side*.597,y,23.1,.067,2.352,1.183,'商铺红')
  for side in [-1,1]:
   b.box(x+side*w*.5,y,22.572,.182,d,.33,'米灰石')
   b.box(x,y+side*d*.5,22.572,w,.182,.33,'米灰石')
 for j in range(5):
  x=-9.76+.66*(j%2); y=-6.92+3.928*j
  b.box(x,y,18.02,1.719,1.396,.585,'米白小砖')
  b.box(x,y,18.333,1.525,1.248,.15,'绿篱')
  for k in range(15):
   b.rod((x,y,18.393),(x+rng.uniform(-.7,.7),y+rng.uniform(-.59,.59),18.691+rng.random()*.36),.131,rng.choice(('浅绿','细叶','绿篱')),7,.103)
 b.commit(.016)
 # long elevations are inferred from the repeated bays seen in the east and west obliques.
 wing('西翼 · 竖窗与百叶',(-373.26,-127.05),pi,30.58,5)
 wing('南翼 · 框窗',(-346.43,-154.16),-pi/2,24.2,4)
 wing('东翼 · 楼道',(-334.33,-133.55),0,41.19,7)
 wing('北翼 · 面珠江路',(-347.73,-106.44),math.atan2(26.38,13.36),29.59,5)
def build(sc):
 global mats,collection,rng,fonts
 name='R41 · 绿榕园饭堂'
 if bpy.data.collections.get(name):return bpy.data.collections[name]
 rng=random.Random(314102400);collection=bpy.data.collections.new(name);sc.collection.children.link(collection)
 mats={k:make_mat(k) for k in matdef}
 fonts={'brush':bpy.data.fonts.load(str(HOME/'resources/MaShanZheng-Regular.ttf')),'plain':bpy.data.fonts.load('/System/Library/Fonts/STHeiti Medium.ttc')}
 collection['核对']='华农校园 2018 入口 | 2021 航空 | 2022 入口与商店 | 2026 招募图。主体4层，局部楼亭。入口位置及标高拟合。'
 collection['校址']='OSM 317102400 · 西北入口'
 mass();lantern(A,3*pi/4,True);lantern(B,5*pi/4,False);entrance()
 # Convert lettering to editable mesh outlines. No Mac font or image dependencies after save.
 ctx=bpy.context;dg=ctx.evaluated_depsgraph_get()
 for o in list(collection.objects):
  if o.type!='FONT':continue
  me=bpy.data.meshes.new_from_object(o.evaluated_get(dg),depsgraph=dg)
  n=bpy.data.objects.new(o.name+' · 字模',me);n.matrix_world=o.matrix_world.copy()
  collection.objects.link(n);bpy.data.objects.remove(o,do_unlink=True)
 print('GREEN41',len(collection.objects),flush=True)
 return collection

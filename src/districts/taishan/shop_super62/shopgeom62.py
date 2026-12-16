# SPDX-License-Identifier: GPL-3.0-only
"""Helpers private to the campus shop. Units are metres. Stock faces local -Y."""
from pathlib import Path
from math import pi,sin,cos,sqrt,hypot,atan2,radians
import bpy,numpy as np,json,gzip,random
from mathutils import Vector as V,Matrix as M,Euler
H=Path(__file__).resolve().parent
D=bpy.data
ID=M.Identity(3)
def rot(q):
 if q is None:return ID
 if isinstance(q,(float,int)):return M.Rotation(q,3,'Z')
 return q if isinstance(q,M)else Euler(q).to_matrix()
RX=lambda h:M.Rotation(h,3,'X')
RY=lambda h:M.Rotation(h,3,'Y')
RZ=lambda h:M.Rotation(h,3,'Z')
FACE=RX(pi/2)
WHITE='ivory'
def rgb(s):
 a=[int(s[i:i+2],16)/255 for i in (0,2,4)]
 return tuple(t/12.92 if t<=.04045 else ((t+.055)/1.055)**2.4 for t in a)+(1.,)
# Color, roughness, metalness, coat weight, emission strength.
PALETTE={
 'ivory':('ECEBE0',.4),'ink':('1C2630',.41),'paper':('FFFEF4',.65),
 'cream':('F1DEB6',.44),'sand':('C3AD87',.56),'biscuit':('C18C54',.61),'kraft':('A17853',.66),
 'tea':('245951',.38),'pine':('17483E',.33),'sea':('34897C',.4),'mint':('98CDBC',.39),
 'lime':('B3C44C',.32),'leaf':('5F933E',.49),'aqua':('99D6DE',.25,.0,.2),
 'pet':('94BCCA',.2,.09,.26),'navy':('22446A',.32),'blue':('316EA7',.35),'sky':('52A8D3',.37),
 'pink':('ECA4AF',.4),'plum':('833664',.36),'lilac':('B5AEDB',.4),'grape':('614582',.39),
 'red':('C53E31',.37),'wine':('842B31',.4),'coral':('E0704D',.36),'orange':('ED8A2D',.34),
 'honey':('EABC4C',.31),'lemon':('F6D960',.33),'cocoa':('604032',.42),'coffee':('412D25',.46),
 'basil':('335E32',.37),'peach':('F1B895',.38),'milk':('FFFCF0',.29,.0,.18),
 'frame':('DEDCD0',.36,.15),'rail':('B5BCBF',.35,.44),'alloy':('CCD1CC',.25,.7),
 'steel':('9FA8AA',.29,.81),'darksteel':('596267',.34,.56),'black':('232729',.37,.06),
 'rubber':('1D2022',.71),'soft':('879294',.47),'liner':('B3BAB4',.54),
 'wood':('AF805B',.44),'til':('D4D4C7',.39),'teal':('12575B',.35,.10),'accent':('D49A37',.32),
 'oled':('162C30',.25,.04,.08,.12),'led':('E2F8FB',.29,.0,.11,3.1),
 'readout':('75E5D6',.32,.0,0,1.1),'hot':('E53B2D',.31,.0,.0,.55),
 'glass':('BDD4DD',.12),'film':('D6E6DE',.24),'clear':('A5CFCC',.12),
 'silverfilm':('C5CACA',.35,.53),'cardboard':('B68C62',.75),'denim':('385570',.62),
 'greenbox':('387C62',.41),'basket':('AE4930',.38,.0,.15),'sweet':('F1CC81',.58),
 'yellowtag':('FFE396',.58),'display':('F5F2E6',.39,.0,.03,.4)}
def material(k):
 coated=k.startswith('foil62_')
 spec=PALETTE[k[7:] if coated else k];c=rgb(spec[0]);rough,metal,coat,glow=list(spec[1:])+[0.]*(5-len(spec))
 if coated:rough,metal,coat=.347,.044,.361
 name='商超62 | '+k
 m=D.materials.get(name)
 if m is not None:return m
 m=D.materials.new(name);m.diffuse_color=c;m.use_nodes=True;m.roughness=rough;m.metallic=metal
 nt=m.node_tree;nodes=nt.nodes;links=nt.links
 b=nodes.get('Principled BSDF');out=nodes.get('Material Output');b.location=(0,60);out.location=(390,60)
 b.inputs['Base Color'].default_value=c;b.inputs['Metallic'].default_value=metal;b.inputs['Roughness'].default_value=rough;b.inputs['Coat Weight'].default_value=coat
 if glow:b.inputs['Emission Color'].default_value=c;b.inputs['Emission Strength'].default_value=glow
 if coated:
  tex=nodes.new('ShaderNodeTexCoord');tex.location=(-893,14)
  size=nodes.new('ShaderNodeVectorMath');size.location=(-656,14);size.operation='MULTIPLY';size.inputs[1].default_value=(49.,52.,21.)
  links.new(tex.outputs['Object'],size.inputs[0]);fold=nodes.new('ShaderNodeTexNoise');fold.location=(-480,30)
  fold.inputs['Scale'].default_value=2.31;fold.inputs['Detail'].default_value=2.1;fold.inputs['Roughness'].default_value=.579;fold.inputs['Distortion'].default_value=.308
  links.new(size.outputs[0],fold.inputs['Vector'])
  bump=nodes.new('ShaderNodeBump');bump.location=(-252,-164);bump.inputs['Distance'].default_value=.00052;bump.inputs['Strength'].default_value=.191
  links.new(fold.outputs[0],bump.inputs['Height']);links.new(bump.outputs[0],b.inputs['Normal'])
  if 'Coat Normal' in b.inputs:links.new(bump.outputs[0],b.inputs['Coat Normal'])
  roughness=nodes.new('ShaderNodeMath');roughness.operation='MULTIPLY_ADD';roughness.location=(-236,137)
  roughness.inputs[1].default_value=.201;roughness.inputs[2].default_value=.227
  links.new(fold.outputs[0],roughness.inputs[0]);links.new(roughness.outputs[0],b.inputs['Roughness'])
  return m
 if k in ('glass','film','clear'):
  # One thin plane per door; avoid dark double refractions through nested stock.
  a=nodes.new('ShaderNodeBsdfTransparent');a.location=(-10,450);a.inputs['Color'].default_value=(.987,.994,.995,1)
  q=nodes.new('ShaderNodeFresnel');q.location=(-470,660);q.inputs['IOR'].default_value=1.5
  fac=nodes.new('ShaderNodeMath');fac.location=(-215,660);fac.operation='MULTIPLY_ADD';fac.inputs[1].default_value=.58;fac.inputs[2].default_value={'glass':.035,'film':.17,'clear':.06}[k]
  links.new(q.outputs[0],fac.inputs[0]);g=nodes.new('ShaderNodeMixShader');g.location=(193,402)
  links.new(fac.outputs[0],g.inputs[0]);links.new(a.outputs[0],g.inputs[1]);links.new(b.outputs[0],g.inputs[2]);links.new(g.outputs[0],out.inputs[0])
  if hasattr(m,'surface_render_method'):m.surface_render_method='DITHERED'
  return m
 if k in ('wood','steel','frame','denim','rail','kraft','cardboard','teal','basket','sweet','biscuit','rubber','black','soft'):
  tex=nodes.new('ShaderNodeTexCoord');tex.location=(-880,115)
  v=nodes.new('ShaderNodeVectorMath');v.location=(-665,115);v.operation='MULTIPLY';v.inputs[1].default_value={'wood':(4,220,134),'steel':(16,1300,1300),'denim':(400,450,450)}.get(k,(180,180,180))
  links.new(tex.outputs['Object'],v.inputs[0]);noise=nodes.new('ShaderNodeTexNoise');noise.location=(-462,151)
  noise.inputs['Scale'].default_value=1.7;noise.inputs['Detail'].default_value=2.5;noise.inputs['Roughness'].default_value=.68;links.new(v.outputs[0],noise.inputs[0])
  mix=nodes.new('ShaderNodeMixRGB');mix.location=(-225,180);var={'wood':.3,'sweet':.5,'biscuit':.32,'kraft':.18,'black':.22,'rubber':.26}.get(k,.085)
  mix.inputs[1].default_value=tuple(t*(1-var)for t in c[:3])+(1.,);mix.inputs[2].default_value=tuple(t*(1+var)for t in c[:3])+(1.,);links.new(noise.outputs[0],mix.inputs[0]);links.new(mix.outputs[0],b.inputs['Base Color'])
  bump=nodes.new('ShaderNodeBump');bump.location=(-225,-140);bump.inputs['Distance'].default_value=.00042 if k in ('sweet','biscuit')else .00012;bump.inputs['Strength'].default_value=.19
  links.new(noise.outputs[0],bump.inputs['Height']);links.new(bump.outputs[0],b.inputs['Normal'])
 return m

_font=None;_glyph={}
def glyphs(s):
 global _font
 if s in _glyph:return _glyph[s]
 if _font is None:_font=json.loads(gzip.decompress((H/'glyph62.json.gz').read_bytes()))['chars']
 advance=0.;vert=[];tri=[]
 for c in s:
  w,v,t=_font[c]
  a=len(vert);vert.extend((x+advance,y)for x,y in v);tri.extend((a+x,a+y,a+z)for x,y,z in t);advance+=w
 if not vert:raise ValueError(s)
 x,y=zip(*vert);cx=(max(x)+min(x))*.5;cy=(max(y)+min(y))*.5
 _glyph[s]=([(p-cx,q-cy)for p,q in vert],tri,max(x)-min(x),max(y)-min(y))
 return _glyph[s]

class G:
 def __init__(self):self.v=[];self.f=[];self.m=[];self.s=[];self.slots={};self.labels=[]
 def idx(self,k):return self.slots.setdefault(k,len(self.slots))
 def face(self,f,k,sm=False):
  self.f.append(tuple(f));self.m.append(self.idx(k));self.s.append(sm)
 def piece(self,vs,fs,k,sm=False):
  v=len(self.v);self.v.extend(vs);n=self.idx(k);ct=len(fs)
  self.f.extend(tuple(v+i for i in f)for f in fs);self.m.extend([n]*ct);self.s.extend([sm]*ct)
 def box(self,p,d,k,r=None):
  a,b,c=(u*.5 for u in d)
  if min(a,b,c)<=0:raise ValueError(('box',p,d,k))
  q=V(p);m=rot(r)
  self.piece([tuple(q+m@V((x,y,z)))for z in (-c,c)for x,y in ((-a,-b),(a,-b),(a,b),(-a,b))],[(3,2,1,0),(4,5,6,7),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)],k)
 def quad(self,pts,k):self.piece(pts,[(0,1,2,3)],k)
 def pane(self,x,y,z,w,h,k='glass'):
  self.quad([(x-w/2,y,z-h/2),(x+w/2,y,z-h/2),(x+w/2,y,z+h/2),(x-w/2,y,z+h/2)],k)
 def beam(self,a,b,w,d,k):
  a=V(a);b=V(b);v=b-a
  self.box((a+b)/2,(w,d,v.length),k,v.to_track_quat('Z','Y').to_matrix())
 def loft(self,rings,k,cap=True,sm=True):
  n=len(rings[0]);start=len(self.v)
  for ring in rings:self.v.extend(ring)
  for i in range(len(rings)-1):
   q=start+i*n
   for j in range(n):
    h=(j+1)%n;self.face((q+j,q+h,q+n+h,q+n+j),k if isinstance(k,str)else k[i],sm)
  if cap:
   self.face(range(start+n-1,start-1,-1),k if isinstance(k,str)else k[0])
   end=start+(len(rings)-1)*n
   self.face(range(end,end+n),k if isinstance(k,str)else k[-1])
 def round(self,p,d,rad,k,n=3,r=None,ch=0):
  a,b,c=(u*.5 for u in d)
  if min(a,b,c)<=0:raise ValueError((p,d,k))
  rad=max(1e-6,min(rad,min(a,b)*.998));q=V(p);m=rot(r);ch=min(ch,c*.7,rad*.88)
  layers=[(-c,ch),(-c+ch,0),(c-ch,0),(c,ch)]if ch>.00004 else[(-c,0),(c,0)]
  rings=[]
  for z,bv in layers:
   ring=[]
   for i,(x,y)in enumerate(((a-rad,b-rad),(rad-a,b-rad),(rad-a,rad-b),(a-rad,rad-b))):
    for j in range(n+1):
     t=(i+j/n)*pi/2;ring.append(tuple(q+m@V((x+(rad-bv)*cos(t),y+(rad-bv)*sin(t),z))))
   rings.append(ring)
  self.loft(rings,k,True,False)
 def spin(self,p,profile,k,n=16,r=None,cap=True,sm=True):
  q=V(p);m=rot(r);points=[(cos(j*2*pi/n),sin(j*2*pi/n))for j in range(n)]
  self.loft([[tuple(q+m@V((x*a,y*a,z)))for x,y in points]for a,z in profile],k,cap,sm)
 def rod(self,a,b,rad,k,n=10,r2=None):
  a=V(a);v=V(b)-a
  if v.length<.00001:return
  self.spin(a,[(rad,0),(rad if r2 is None else r2,v.length)],k,n,v.to_track_quat('Z','Y').to_matrix())
 def line(self,p,rad,k,n=9,cap=True):
  points=list(map(V,p));rings=[];normal=V((0,0,1))
  for i,v in enumerate(points):
   t=(points[min(i+1,len(p)-1)]-points[max(0,i-1)]).normalized()
   if abs(normal.dot(t))>.988:normal=V((0,1,0))if abs(t.y)<.99 else V((1,0,0))
   u=t.cross(normal).normalized();normal=u.cross(t).normalized()
   rings.append([tuple(v+rad*(normal*cos(j*2*pi/n)+u*sin(j*2*pi/n)))for j in range(n)])
  self.loft(rings,k,cap,True)
 def oval(self,p,d,k,n=10,l=5,r=None):
  a,b,c=d;q=V(p);m=rot(r)
  self.loft([[tuple(q+m@V((a*cos(2*pi*j/n)*cos(t),b*sin(2*pi*j/n)*cos(t),c*sin(t))))for j in range(n)]for t in [-1.554+i*3.108/l for i in range(l+1)]],k,True,True)
 def ink(self,s,p,w,h,k='ink',r=FACE,radius=0):
  v,f,dx,dy=glyphs(s);scl=min(w/dx,h/dy);q=V(p);rr=rot(r)
  self.labels.append(s)
  if radius:
   self.piece([tuple(q+rr@V((radius*sin(x*scl/radius),y*scl,radius*(cos(x*scl/radius)-1))))for x,y in v],f,k)
  else:self.piece([tuple(q+rr@V((x*scl,y*scl,0)))for x,y in v],f,k)
 def add(self,g,p=(0,0,0),r=None):
  m=rot(r);q=V(p);start=len(self.v);self.v.extend(tuple(q+m@V(v))for v in g.v)
  table=[self.idx(k)for k in g.slots];self.f.extend(tuple(start+j for j in f)for f in g.f);self.s.extend(g.s);self.m.extend(table[k]for k in g.m);self.labels.extend(g.labels)
 def mesh(self,name):
  mesh=D.meshes.new('S62 · '+name);mesh.from_pydata(self.v,[],self.f)
  for k in self.slots:mesh.materials.append(material(k))
  mesh.polygons.foreach_set('material_index',np.asarray(self.m,dtype=np.int32))
  mesh.polygons.foreach_set('use_smooth',np.asarray(self.s,dtype=np.bool_))
  mesh.update()
  if self.labels:mesh['印字']=' · '.join(dict.fromkeys(self.labels))[:500]
  if mesh.validate(verbose=False):raise ValueError(('invalid mesh',name))
  return mesh

class Shop:
 def __init__(self,parent,origin,az,seed):
  self.root=D.collections.new('S62 · 三角市 · 校园超市');parent.children.link(self.root);self.az=az;self.origin=V(origin);self.rng=random.Random(seed);self.groups={};self.cache={};self.stock=[];self.intervals=[];self.anchors=[]
  # Share original SKU meshes and stock placement statistics across stores in one file.
  self.packs={}
  for mesh in D.meshes:
   if 's62.3_mesh' not in mesh:continue
   code=json.loads(mesh['s62.3_mesh'])
   key=tuple(code)if isinstance(code,list)else code
   self.cache[key]=mesh
   if 's62.3_spec' in mesh:self.packs[key]=json.loads(mesh['s62.3_spec'])
  self.anchor=self.put('00 定位','入口中心 · 局部 +Y 朝店内',None,origin,az,parent=False)
  self.anchor.empty_display_type='PLAIN_AXES';self.anchor.empty_display_size=.28
 def group(self,k):
  if k not in self.groups:
   c=D.collections.new('S62 · '+k);self.root.children.link(c);self.groups[k]=c
  return self.groups[k]
 def put(self,grp,name,mesh=None,p=(0,0,0),r=None,parent=None,key=None):
  if key in self.cache:mesh=self.cache[key]
  elif isinstance(mesh,G):mesh=mesh.mesh(name)
  if key is not None:
   self.cache[key]=mesh
   if 's62.3_mesh' not in mesh:mesh['s62.3_mesh']=json.dumps(key,separators=(',',':'))
  ob=D.objects.new('S62 · '+name,mesh);self.group(grp).objects.link(ob)
  if parent is not False:ob.parent=parent if parent is not None else self.anchor
  ob.location=V(p);ob.rotation_euler=rot(r).to_euler()
  if mesh is None:ob.empty_display_size=.11;ob.empty_display_type='PLAIN_AXES'
  return ob
 def solid(self,name,x0,x1,y0,y1,z0,z1):
  assert x0<x1 and y0<y1 and z0<z1
  self.intervals.append([name,x0,x1,y0,y1,z0,z1])

# SPDX-License-Identifier: GPL-3.0-only
"""Leaf laminae and corollas, reworking the mature shapes after lotus8.apply.
Ribs follow the vascular bundles of each petal and radial leaf sector.
The first stem rings, support trichomes, wind animation and wave coordinates stay intact.
"""
from math import tau,pi
import numpy as np
import bpy
D=bpy.data
def data(items,field='co',n=3,dtype='f'):
 buf=np.empty(len(items)*n,dtype=dtype);items.foreach_get(field,buf)
 return buf.reshape(-1,n)
def smooth(q):
 v=np.clip(q,0,1);return v*v*(3-2*v)
def unit(a):
 return a/np.maximum(np.linalg.norm(a,axis=-1,keepdims=True),1.e-10)
def flower(mesh,xyz,c,idx):
 attr=mesh.attributes.get('纤维')
 if not attr:return
 f=data(attr.data,'vector')
 selection=np.where(f[:,2]!=0)[0]
 if not len(selection):return
 corners=np.flatnonzero(np.diff(f[selection,2])!=0)+1
 petals=np.split(selection,corners)
 if mesh.name.startswith('莲 · '):idx=6 if 'bud' in mesh.name else 7
 rng=np.random.default_rng(299+idx)
 U=rng.uniform
 sprout='bud' in mesh.name
 fullsize='单株' in mesh.name or mesh.name.startswith('莲 · ')
 old=xyz.copy()
 for i,ids in enumerate(petals):
  width=np.flatnonzero(f[ids,1]>0)[0]
  points=ids.reshape(-1,width)
  verts=xyz[points]
  L,W=points.shape
  v,k=np.meshgrid(np.linspace(0,1,L),np.linspace(-1,1,W),indexing='ij')
  phase=U(-pi,pi);grade=U(.71,1.32)
  if not sprout:
   # A narrow claw, an ovate blade and an apical cusp. Margin rolled back independently at left and right.
   mid=verts[:,[W//2-1,W//2]].mean(1)
   root=mid[0];delta=mid[-1]-root
   length=np.linalg.norm(delta)
   band=unit(np.mean(verts[3:-3,-1]-verts[3:-3,0],0))
   norm=unit(np.cross(delta,band))
   if norm[2]<0:norm=-norm
   half=np.max(np.linalg.norm(verts[:,-1]-verts[:,0],axis=1))*.49
   s=.5-.5*np.cos(v*pi)
   # Parameter clusters at the old polygonal rim; trace a smoothed midrib by cubic Hermite interpolation.
   t=.41*v+.59*s
   m=t[:,0,None]
   offset=np.mean(mid[L//3:L//2]-root,0)-(.416*delta)
   curve=root+m*delta+4*m*(1-m)*offset
   edge=(np.sin(pi*t)**U(.49,.76))*(.72+.52*t)
   slope=U(-.18,.18);tension=U(-.37,.41)
   blade=.002+edge*(1+slope*k+.046*np.sin(6*t+phase*k))
   rib=half*k*blade
   twist=half*(.36*k*k+tension*k*(.16+1.45*t)+.041*k**4*np.sin(12*t+phase))*edge
   tip=U(-.015,.006)*t**4+U(-.004,.005)*t**3*k*edge
   fold=.0014*np.sin(9*k+phase+1.6*t)*edge*t+.00042*np.sin(20*t+2*phase)*k**6*edge
   vein=14.7*k+.51*np.sin(4*t+3*k+phase)+.21*np.cos(6*k+phase-.8*t)
   ridge=np.exp(-12*np.sin(vein)**2)*.00021*edge
   q=curve[:,None,:]+band*rib[...,None]+norm*(twist+tip+fold+ridge)[...,None]
   q+=unit(delta)*(-.115*half*edge*k**2+.00041*edge*np.cos(12*t+phase)*k**3)[...,None]
   xyz[points]=q
  else:t=v
  # Pigment diffusion at tips and scarred rims. Variations follow bundles, not world coordinates.
  course=k*(14.6+U(-1.9,1.9))+.47*np.sin(k*3.1+t*4.7+phase)+.24*np.cos(k*7.3-t*3+phase)
  bundles=np.exp(-11*np.sin(course)**2)
  var=.063*np.sin(k*8+phase)+.079*np.cos(course*1.38+phase)+.026*np.sin(course*3)
  tip=smooth((t+var*t*(1-t)*1.8-U(.48,.75))/.42)
  pigment=np.clip(grade*(.039+.142*t+.097*bundles+tip*.58+.21*t**9+.027*k**6+var*t*.53),0,.96)
  if sprout:pigment=np.clip(.87*pigment+.18*t+.033,0,.94)
  ivory=np.array([.92,.696,.692]);carmine=np.array([.695,.022,.139])
  col=ivory[None,None,:]+pigment[...,None]*(carmine-ivory)
  base=(1-smooth(t/.36))[:,:,None]
  col=col*(1-.71*base)+base*.71*np.array([.93,.49,.055])
  if i<4:col=col*t[:,:,None]**.77+(1-t[:,:,None]**.77)*np.array([.083,.142,.019])
  c[points,:3]=col
  f[points,0]=course*3.6;f[points,1]=t*4.9
 attr.data.foreach_set('vector',f.ravel())
 # Wet points must remain attached to transformed petals.
 for sl,ma in enumerate(mesh.materials):
  if not ma.name.endswith(' · 露'):continue
  faces=np.where(data(mesh.polygons,'material_index',1,'i')[:,0]==sl)[0]
  dp=np.unique([v for i in faces for v in mesh.polygons[int(i)].vertices])
  if len(dp)%63:continue
  for points in dp.reshape(-1,63):
   center=old[points].mean(axis=0)
   near=selection[np.argmin(np.sum((old[selection]-center)**2,axis=1))]
   xyz[points]+=xyz[near]-old[near]
def apply(common,seasons):
 g=D.collections.get('夏 · 莲塘')
 if not g:return
 seen=set()
 for o in sorted(g.objects,key=lambda o:o.name):
  m=o.data
  if not m or m in seen or m.get('莲形十'):continue
  seen.add(m)
  if '色素' not in m.color_attributes:continue
  xyz=data(m.vertices);cl=m.color_attributes['色素'];c=data(cl.data,'color',4)
  if m.name.startswith('荷叶'):leaf(m,xyz,c)
  else:flower(m,xyz,c,len(seen))
  assert np.all(np.isfinite(xyz))
  m.vertices.foreach_set('co',xyz.ravel());m.color_attributes['色素'].data.foreach_set('color',c.ravel())
  m.update()
  if m.name.startswith('荷叶'):refine(m)
  m['莲形十']=True
 shader()
 print('LOTUS10',len(seen),flush=True)
def leaf(m,xyz,c):
 # Vertex order of the stem and 13/28 concentric rings stays fixed up to here.
 from random import Random
 seed=int(m.name.split('·')[-1]);high='True' in m.name
 rand=Random(seed);r=rand.uniform(.155,.302);floating=seed%7 in (0,3)
 if not floating:rand.uniform(.18,.64)
 rand.uniform(-.26,.26);rand.uniform(-.19,.19)
 aspect=rand.uniform(.81,1.02);a=rand.random()*tau;b=rand.random()*tau
 veins=rand.randint(16,21)
 n=veins*(12 if high else 6);h=29 if high else 14;end=312+n*h
 assert len(xyz)>=end
 # Bend the lamina, the original ribs underneath and its water beads together.
 x,y,z=xyz[312:].T
 radius=np.hypot(x,y/aspect)/r;phi=np.arctan2(y/aspect,x)
 old=xyz[300:312,2].mean()
 rise=r*radius**2*(.055*np.sin(phi*2+a)+.032*np.cos(phi*7-1.75*radius+b))
 relief=radius**4*(.0015*np.cos(21*phi+a)+.0017*np.sin(15*phi-b))
 z[:]=old+(z-old)*(.88 if not floating else .92)+(rise+relief)*(.88 if not floating else .12)
 # Remove broad painted spokes. The vascular field has its own spatial coordinates.
 v,t=np.meshgrid(np.linspace(.002,1,h),np.arange(n)*tau/n,indexing='ij')
 mask=np.exp(-4.25*(1-np.cos(veins*t)))
 pig=c[312:end,:3].reshape(h,n,3)
 pig*=np.array([.97,1.08,.97])/(1-.405*mask[...,None])
 # Periodic phase encoded with a sine and cosine, so the join has no discontinuity.
 phase=veins*t+.135*v*np.cos(6*t+b)+.29*v**3*np.sin(10*t+a)
 field=np.zeros_like(xyz)
 field[312:end]=np.stack([np.cos(phase),np.sin(phase),v],axis=2).reshape(-1,3)
 m.attributes.new(name='盾叶脉序',type='FLOAT_VECTOR',domain='POINT').data.foreach_set('vector',field.ravel())
 m['叶宽']=n;m['叶面末端']=end

def refine(m):
 # Subdivide each source sheet once. The stalk, individual dew beads and supporting tubes are untouched.
 import bmesh
 n=m['叶宽'];end=m['叶面末端']
 bm=bmesh.new();bm.from_mesh(m)
 bm.verts.ensure_lookup_table()
 edges=[e for e in bm.edges if all(312<=x.index<end for x in e.verts)]
 bmesh.ops.subdivide_edges(bm,edges=edges,cuts=1,use_grid_fill=True,smooth=.83)
 bm.to_mesh(m);bm.free()
 m.update()
 assert m.color_attributes.get('色素') and m.attributes.get('盾叶脉序')

def shader():
 def N(kind,x,y,title=''):
  n=nt.nodes.new('ShaderNode'+kind);n.location=(x,y);n.label=title;return n
 def wire(f,t):
  if isinstance(f,(int,float)):t.default_value=f
  else:nt.links.new(f,t)
 def op(kind,a,b,x,y,title=''):
  n=N('Math',x,y,title);n.operation=kind
  wire(a,n.inputs[0]);wire(b,n.inputs[1]);return n.outputs[0]
 def mapping(a,l,h,r,s,x,y,title):
  n=N('MapRange',x,y,title);n.clamp=True;n.interpolation_type='SMOOTHSTEP'
  for i,d in enumerate((a,l,h,r,s)):wire(d,n.inputs[i])
  return n.outputs[0]
 def get(kind):return next(n for n in nt.nodes if n.type==kind)
 for name in ('荷叶','花被'):
  m=D.materials.get('宁荫 · '+name)
  if not m or m.get('脉序十'):continue
  nt=m.node_tree;p=get('BSDF_PRINCIPLED');mix=get('MIX_SHADER')
  p.location.x=1740;get('BSDF_TRANSLUCENT').location.x=1740;mix.location.x=2090;get('OUTPUT_MATERIAL').location.x=2320
  attr=N('Attribute',-1810,-1840,name+' · 维管束坐标')
  sel=N('SeparateXYZ',-1550,-1840)
  wire(attr.outputs['Vector'],sel.inputs[0]);x,y,v=sel.outputs
  if name=='花被':
   attr.attribute_name='纤维'
   # Thick base, thin tips and stronger light transmission through expanded tissue.
   softness=mapping(y,0,4.9,.196,.53,-840,-1840,'基生渐厚')
   wire(softness,mix.inputs[0]);p.inputs['Specular IOR Level'].default_value=.18
   p.inputs['Roughness'].default_value=.55
   m['脉序十']=True;continue
  attr.attribute_name='盾叶脉序'
  # Lateral veins arch outwards from each radial bundle and narrow near the margin.
  radial=op('ARCTAN2',y,x,-1310,-1600)
  half=op('MULTIPLY',radial,.5,-1120,-1600)
  length=op('ABSOLUTE',op('SINE',half,0,-920,-1600),0,-720,-1600)
  primary=mapping(length,.012,.116,1,0,-488,-1450,'主脉')
  step=op('MULTIPLY',v,16.7,-1320,-2110)
  stagger=op('MULTIPLY',op('SINE',op('MULTIPLY',v,28.3,-1320,-2400),0,-1130,-2400),.15,-920,-2390)
  phase=op('SUBTRACT',op('ADD',step,stagger,-710,-2120),op('MULTIPLY',length,.96,-710,-1860),-500,-1860)
  flow=op('ABSOLUTE',op('SINE',op('MULTIPLY',phase,pi,-310,-1900),0,-110,-1900),0,74,-1900)
  cross=mapping(flow,.0,.148,.55,0,280,-1900,'侧脉')
  vein=op('MAXIMUM',primary,cross,502,-1590)
  source=N('TexCoord',-510,-2460);cells=N('TexVoronoi',-200,-2460,'细胞间末级细脉');cells.feature='DISTANCE_TO_EDGE'
  wire(source.outputs['Object'],cells.inputs[0]);cells.inputs['Scale'].default_value=238.
  net=mapping(cells.outputs[0],.005,.067,.202,0,255,-2490,'网脉')
  combine=op('ADD',net,vein,708,-1680)
  mask=mapping(v,.024,.147,0,1,257,-3350,'平滑脉心')
  weight=op('MULTIPLY',combine,mask,915,-1620)
  delta=op('MULTIPLY',weight,.68,1128,-1620)
  col=N('MixRGB',1370,40,'浅黄维管束')
  wire(delta,col.inputs[0]);wire(p.inputs[0].links[0].from_socket,col.inputs[1]);col.inputs[2].default_value=(.194,.31,.063,1)
  wire(col.outputs[0],p.inputs[0]);wire(col.outputs[0],get('BSDF_TRANSLUCENT').inputs[0])
  bump=N('Bump',1350,-370,'脉序凹凸');wire(weight,bump.inputs['Height'])
  bump.inputs['Strength'].default_value=.51;bump.inputs['Distance'].default_value=.00038
  wire(p.inputs['Normal'].links[0].from_socket,bump.inputs['Normal']);wire(bump.outputs[0],p.inputs['Normal'])
  wire(mapping(weight,.08,.85,.276,.14,1310,-1110,'脉序与透射'),mix.inputs[0])
  p.inputs['Roughness'].default_value=.634
  m['脉序十']=True

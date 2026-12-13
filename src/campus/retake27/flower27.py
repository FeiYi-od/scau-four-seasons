# SPDX-License-Identifier: GPL-3.0-only
"""Nelumbo open flower and bud, incremental on R26b. Units in metres.
Base controls are unchanged. Petal patches follow increasing basal inclination, with
curvilinear shoulders, rolled margins and an independent vascular field per tepal.
"""
import bpy,numpy as np,random,math
from math import pi,tau
from numpy import sin,cos,exp
from mathutils import Vector as V
D=bpy.data;TAG='宁荫 · 花序27';N=49*57;START=2422+18*11
def read(rows,key='co',n=3):
 a=np.empty((len(rows),n),'f');rows.foreach_get(key,a.ravel());return a
def sm(x):
 x=np.clip(x,0,1);return x*x*(3-2*x)
def mix(a,b,t):
 t=t[...,None];return np.asarray(a)*(1-t)+np.asarray(b)*t
def shape(ob,material):
 m=ob.data.copy();src=ob.data;bud='bud' in ob.name
 p=read(m.vertices);attr=m.color_attributes['色素'].data;col=read(attr,'color',4);F=m.attributes['纤维'].data;fib=read(F,'vector')
 old=p[:START].copy();base=p[22*48:22*49,2].mean()
 n=14 if bud else 22;assert len(p)>=START+n*N
 phi=math.atan2(-.76,.298)-ob.rotation_euler.z
 rng=random.Random(354341 if bud else 87243);u=rng.uniform
 T,k=np.meshgrid(np.linspace(0,1,57),np.linspace(-1,1,49),indexing='ij')
 t=.245*T+.755*(.5-.5*cos(pi*T))
 end=START+n*N
 # Orient the innermost petals around the receptacle without aiming the flower at a lens.
 # The front of the head is the open, south-east side of the colony.
 for j in range(n):
  sel=slice(START+j*N,START+(j+1)*N)
  layer,idx,count=next((l,j-b,e-b) for l,(b,e) in enumerate([(0,4),(4,11),(11,17),(17,22)]) if b<=j<e)
  sepal=layer==0
  x1,x2,x3,x4,x5=[u(0,tau) for _ in range(5)]
  a=phi+(1.14,.39,-.10,.61)[layer]+idx*tau/count+u(-.065,.065)
  a+=.027*sin(x2+3*t)*t+u(-.073,.075)*t**2
  # Broader, rounder ends, small upturned beak at the adaxial tip.
  w=u(.445,.592);s=np.clip(sin(pi*t**u(1.04,1.22)),0,1)**w
  s=s*(1-u(.03,.24)*t**12)+.00075
  turn=u(-.17,.19);idxv=u(-.06,.07)
  zeta=u(-.1,.11);bow=u(.13,.32)
  # Veins branch toward the rim. All relief is part of the original moving patch.
  v=k*(u(12.9,19.8)+u(-1.4,2.7)*t)+.18*sin(8*t+x4+4*k)+.71*sin(x5+4*k+t)+.21*sin(k*7+x1+3*t)
  vein=exp(-17*sin(v*pi)**2)
  ripple=.000148*vein+.00027*sin(k*17+x3+2*t)+.00054*cos(7*k+x1+2*t)
  if bud:
   # Three enclosing whorls. Each edge tucks under the next member of its own whorl.
   row,ind,total=next((l,j-b,e-b) for l,(b,e) in enumerate([(0,4),(4,9),(9,14)]) if b<=j<e)
   alpha=phi+(.11,.63,1.197)[row]+ind*tau/total+u(-.033,.033)
   height=(.049,.069,.08)[row]*u(.957,1.029)
   hh=t*height+.001
   f=np.clip((hh+.002)/.089,.004,.999)
   span=(.0299-.00404*row)*sin(pi*f**.96)**.735*(1.-.214*f)
   span+=.00046*sin(5*f+x2)*s+.00182*k*s+.00032*k*k*s
   if row==0:span+=.0063*t**4
   if row==2:span*=1.-.76*t**11
   aa=alpha+.164*f+k*(pi/total+.174)*s**.46
   xx=span*cos(aa);yy=span*sin(aa)
   coords=np.stack((xx*.95233-hh*.30506,yy,base+hh*.95233+.30506*xx),axis=-1)
  else:
   length=(.063,.089,.082,.066)[layer]*u(.91,1.061)
   width=(.017,.0275,.026,.023)[layer]*u(.91,1.087)
   ang=(-.28,.062,.38,.728)[layer]+(.074 if layer else .15)*cos(x2)
   # Unfurl on an arc rather than tapering a plane. The tangent changes along each midrib.
   curve=(.105,.27,.273,.245)[layer]+u(-.105,.143)
   theta=ang+curve*t*.5
   d=length*t*np.sinc((curve*.5/pi)*t)
   r=.0087+d*cos(theta)+.002*(1-(1-t)**6)
   h=.001+layer*.0016+d*sin(theta)
   h+=u(-.007,.0054)*t**5+u(-.0015,.002)*t*sin(pi*t)
   # Narrow the base at the ovary to avoid intersections, keep expressive overlap at shoulder.
   width=np.minimum(width*s,(r-.001)*math.tan(pi/count)*.946+.0004)
   side=width*k*(1+zeta*k+.024*sin(10*t+x4)+.009*cos(21*t+2*k+x1))
   cross=width*(bow*k*k*1.26+turn*k*(.32+t)+.14*k**4*s*(.5+.5*sin(6*t+x4))+.072*sin(3*k+t*4+x1))
   cross+=s*ripple+width*t**2*k**4*(.068*sin(13*t+x5+2*k)+.028*sin(22*t+x1+6*k))
   cross+=u(-.005,.006)*t**3*s*k
   r-=sin(ang+curve*t)*cross+.057*width*k**2
   h+=cos(ang+curve*t)*cross
   curl=sm((t-.815)/.185)
   h+=curl*u(-.0028,.0024)+.00043*k**3*s*sin(20*t+6*k+x4)
   xx=r*cos(a)-side*sin(a);yy=r*sin(a)+side*cos(a)
   coords=np.stack((xx*.999962+h*.00876,yy,base+h*.999962-.00876*xx),axis=-1)
  fade=u(.64,.84)
  pink=(.013+.064*t+.039*k**4+.14*sm((t-.40)/.57)+.146*sm((t-fade)/(.98-fade))+.343*t**17)
  pink+=.032*vein*t+.076*sm((abs(k)-.8)/.2)*t+.07*vein*sm((t-.54)/.46)
  pink+=.024*sin(2.8*k+x4+t*6)*s
  pink*=u(.68,1.31)
  if bud:pink=.079+.84*pink+.21*t
  c=mix((.805,.731,.684),(.556,.008,.116),np.clip(pink,.01,.98))
  c=mix((.76,.445,.068),c,sm(t/.315)) if not sepal else mix((.035,.122,.027),c,sm((t-.06)/(.92 if bud else .68)))
  c*=u(.88,1.02)*(.993+.011*sin(x1+v*6.28)+.014*cos(x5+v*3.56))[...,None]
  p[sel]=coords.reshape(-1,3);col[sel,:3]=c.reshape(-1,3)
  fib[sel]=np.stack((v*1.33,t*4.9+idxv,0*t+j*2.71+.55),axis=-1).reshape(-1,3)
 if not bud:
  z=p[end:,2]-base
  p[end:,2]+=.0048*sm((z-.007)/.021)
  col[end:,:3]*=np.array([.86,.825,.76])
 assert np.all(np.isfinite(p)) and np.array_equal(p[:START],old)
 m.vertices.foreach_set('co',p.ravel());attr.foreach_set('color',col.ravel());F.foreach_set('vector',fib.ravel())
 idx=next(i for i,mat in enumerate(m.materials) if '花被' in mat.name)
 m.materials[idx]=material;m.update()
 m.name='宁荫·花冠27 · '+('蕾' if bud else '开');src.use_fake_user=True;ob[TAG]=src.name;ob.data=m
 return dict(n=n,stem_error=float(np.max(abs(p[:2422]-old[:2422]))),axis=phi,source=src.name)
def glass(mat):
 m=mat.copy();m.name='宁荫 · 花被27 · 细脉'
 net=m.node_tree;nodes=net.nodes
 named={n.label:n for n in nodes if n.label}
 # Narrow very coarse mottling. Give thin margins more forward scatter than the waxy bases.
 for n in nodes:
  if n.type=='BUMP':n.inputs['Strength'].default_value*=.55
  if n.type=='MAP_RANGE' and not n.label:
   n.inputs['To Min'].default_value=.789;n.inputs['To Max'].default_value=1.18
  if n.type=='BSDF_PRINCIPLED':
   n.inputs['Sheen Weight'].default_value=.037;n.inputs['Specular IOR Level'].default_value=.184
 named['顺脉走向'].inputs[1].default_value=(1.6,.21,.44)
 named['微脉'].inputs['Scale'].default_value=1.17
 named['高光细脉'].inputs['Strength'].default_value=.19
 named['薄缘透射'].color_ramp.elements[0].color=(.936,.764,.844,1)
 for label,lo,hi in [('直射透光率',.102,.35),('基生渐厚',.225,.61),('组织表面散射',.416,.633)]:
  named[label].inputs['To Min'].default_value=lo;named[label].inputs['To Max'].default_value=hi
 named['直射透光率'].inputs['From Min'].default_value=.225
 named['直射透光率'].inputs['From Max'].default_value=.61
 return m
def apply():
 flowers=[D.objects['莲 · 单株 · '+k] for k in ('open','bud')]
 if all(TAG in o for o in flowers):return {'skipped':True}
 assert all(TAG not in o for o in flowers)
 m=glass(next(q for q in flowers[0].data.materials if '花被' in q.name))
 return {o.name:shape(o,m) for o in flowers}
def check(ob):
 from mathutils.bvhtree import BVHTree
 p=read(ob.data.vertices);n=14 if 'bud' in ob.name else 22
 faces=[(i,i+1,i+50,i+49) for i in range(N-49) if i%49!=48]
 bs=[BVHTree.FromPolygons(p[START+j*N:START+(j+1)*N].tolist(),faces) for j in range(n)]
 hits=set()
 for i in range(n):
  for j in range(i):
   for a,b in bs[i].overlap(bs[j]):hits.update([(i,a),(j,b)])
 print('INTERSECT',ob.name,len(hits),n*len(faces),len(hits)/(n*len(faces)),sum(1 for _,k in hits if k//48>42),flush=True)

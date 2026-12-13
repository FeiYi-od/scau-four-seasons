# SPDX-License-Identifier: GPL-3.0-only
import bpy as b, sys, os, math, random, json, pathlib, time
from mathutils import Vector as V, Matrix, Euler
from math import cos,sin,pi,tau,sqrt,atan2,hypot,radians
import numpy as np
D=b.data
root=pathlib.Path(__file__).resolve().parent
def section(n,parent=None):
 c=D.collections.new(n)
 if parent:parent.children.link(c)
 return c
def add(n,d,group,loc=(0,0,0),rot=0,sc=1):
 o=D.objects.new(n,d)
 group.objects.link(o); o.location=loc
 if isinstance(rot,(int,float)):o.rotation_euler.z=rot
 else:o.rotation_euler=rot
 o.scale=(sc,sc,sc) if isinstance(sc,(float,int)) else sc
 return o
def mesh(n,v,f,mats,mi=None,smooth=False):
 m=D.meshes.new(n);m.from_pydata(v,[],f);m.update()
 for mat in mats:m.materials.append(mat)
 if mi is not None:m.polygons.foreach_set('material_index',np.asarray(mi,dtype=np.int32))
 if smooth:m.polygons.foreach_set('use_smooth',np.ones(len(f),dtype=bool))
 return m
def rgba(c):
 if isinstance(c,str):
  return tuple(((int(c[i:i+2],16)/255+.055)/1.055)**2.4 for i in [0,2,4])+(1,)
 if type(c) in [float,int]:return (c,c,c,1)
 return (*c[:3],1)
def nod(tree,t,x,y):
 o=tree.nodes.new(t if t.startswith('ShaderNode') else 'ShaderNode'+t);o.location=x,y;return o
def wire(t,a,i,c,j):t.links.new(a.outputs[i],c.inputs[j])
def basic(n,c,r=.65,metal=0):
 m=D.materials.new(n);m.use_nodes=True;m.diffuse_color=rgba(c);t=m.node_tree
 p=t.nodes.get('Principled BSDF');p.inputs['Base Color'].default_value=rgba(c);p.inputs['Roughness'].default_value=r;p.inputs['Metallic'].default_value=metal
 return m
def colorramp(t,inputs,x=-360,y=0):
 nd=nod(t,'ValToRGB',x,y);cr=nd.color_ramp;a,z=cr.elements
 a.position=inputs[0][0];a.color=rgba(inputs[0][1]);z.position=inputs[-1][0];z.color=rgba(inputs[-1][1])
 for pos,c in inputs[1:-1]:cr.elements.new(pos).color=rgba(c)
 return nd
def mix(t,a,i,d,j,mode='MULTIPLY',fac=1,x=-300,y=350):
 o=nod(t,'MixRGB',x,y);o.blend_type=mode;o.inputs[0].default_value=fac
 if hasattr(a,'outputs'):wire(t,a,i,o,1)
 else:o.inputs[1].default_value=rgba(a)
 if hasattr(d,'outputs'):wire(t,d,j,o,2)
 else:o.inputs[2].default_value=rgba(d)
 return o
def image_tex(t,path,x,y,raw=False):
 o=nod(t,'TexImage',x,y);o.image=D.images.load(str(root/path),check_existing=True)
 if raw:o.image.colorspace_settings.name='Non-Color'
 return o
def noise(t,co,output,scale,x=-780,y=0,dim='3D',detail=5,rough=.67):
 o=nod(t,'TexNoise',x,y);o.noise_dimensions=dim;o.inputs['Scale'].default_value=scale;o.inputs['Detail'].default_value=detail;o.inputs['Roughness'].default_value=rough;wire(t,co,output,o,'Vector')
 return o
def surface(n,asset,scale,fac=1,height=.02,axis=None,lime=False):
 if D.materials.get(n):return D.materials[n]
 m=basic(n,'838071');t=m.node_tree;p=t.nodes['Principled BSDF']
 uv=nod(t,'TexCoord',-1700,450);ma=nod(t,'VectorMath',-1450,520);ma.operation='MULTIPLY'
 wire(t,uv,'Object',ma,0);ma.inputs[1].default_value=axis or (1/scale,)*3
 maps={}
 for j,mp in enumerate(('Diffuse','Rough','Displacement')):
  path=root/'assets'/asset/(mp+'.jpg')
  if not path.exists():continue
  a=image_tex(t,path,-1170,620-j*340,mp!='Diffuse');maps[mp]=a;a.projection='BOX';a.projection_blend=.25;wire(t,ma,0,a,0)
 if 'Rough' in maps:wire(t,maps['Rough'],0,p,'Roughness')
 if 'Displacement' in maps:
  bu=nod(t,'Bump',-330,-160);bu.inputs['Strength'].default_value=.58;bu.inputs['Distance'].default_value=height;wire(t,maps['Displacement'],0,bu,'Height');wire(t,bu,0,p,'Normal')
 ns=noise(t,uv,'Object',.135 if not axis else 2.1,-1100,980)
 ramp=colorramp(t,[(.15,(.45,.42,.37)),(.8,(1.38,1.42,1.2))],-850,1020);wire(t,ns,'Fac',ramp,0)
 col=mix(t,maps['Diffuse'],0,ramp,0,x=-760,y=600)
 col=mix(t,col,0,fac,0,x=-540,y=520)
 if lime:
  z=nod(t,'SeparateXYZ',-1100,-520);wire(t,uv,'Object',z,0);a=nod(t,'Math',-780,-640);a.operation='MULTIPLY_ADD';wire(t,ns,0,a,0);a.inputs[1].default_value=.15;wire(t,z,2,a,2)
  a2=nod(t,'MapRange',-560,-570);a2.inputs[1].default_value=.98;a2.inputs[2].default_value=1.02;a2.inputs[3].default_value=.79;a2.inputs[4].default_value=0;wire(t,a,0,a2,0)
  faint=noise(t,uv,'Object',15,-1400,-1150,detail=3)
  flecks=colorramp(t,[(.26,'68634c'),(.57,'ded8c5'),(.83,'e2dec6')],-930,-1120);wire(t,faint,0,flecks,0)
  wash=mix(t,col,0,flecks,0,'MIX',.78,-370,-1030)
  col=mix(t,col,0,wash,0,'MIX',x=-300,y=600);wire(t,a2,0,col,0)
 if n.startswith('树皮 · 杉木'):
  sep=nod(t,'SeparateXYZ',-1230,-600);wire(t,uv,'Object',sep,0)
  sg=noise(t,uv,'Object',6.85,-1490,-1000,detail=3)
  h=nod(t,'Math',-870,-930);h.operation='MULTIPLY_ADD';wire(t,sg,0,h,0);h.inputs[1].default_value=.4;wire(t,sep,2,h,2)
  wet=colorramp(t,[(0,'3b2e28'),(.28,'6d5d40'),(.38,'acac76'),(.63,'eee8da'),(.97,'ffffff')],-580,-780);wire(t,h,0,wet,0)
  col=mix(t,col,0,wet,0,x=-260,y=630)
 wire(t,col,0,p,0)
 return m
def foliage(n,c,trans=.28):
 m=basic(n,c,.54);t=m.node_tree;p=t.nodes['Principled BSDF'];out=t.nodes['Material Output'];out.location=(550,240)
 p.inputs['Specular IOR Level'].default_value=.26
 uv=nod(t,'TexCoord',-1050,60);ns=noise(t,uv,'Object',4.3,-870,100,detail=3);q=colorramp(t,[(.12,tuple(x*.42 for x in rgba(c)[:3])),(.85,tuple(x*1.22 for x in rgba(c)[:3]))],-610,180);wire(t,ns,0,q,0)
 rand=nod(t,'ObjectInfo',-910,500);u=colorramp(t,[(.16,(.67,.75,.78)),(.84,(1.23,1.11,.94))],-680,510);wire(t,rand,'Random',u,0)
 col=mix(t,q,0,u,0,x=-340,y=370);wire(t,col,0,p,0)
 tr=nod(t,'BsdfTranslucent',-30,-470);wire(t,col,0,tr,0)
 mixs=nod(t,'MixShader',290,260);mixs.inputs[0].default_value=trans;wire(t,p,0,mixs,1);wire(t,tr,0,mixs,2);wire(t,mixs,0,out,0)
 return m
class Batch:
 def __init__(self):
  self.v=[];self.f=[];self.mi=[]
 def face(self,a,m=0):
  k=len(self.v);self.v.extend(a);self.f.append(tuple(range(k,k+len(a))));self.mi.append(m)
 def grid(self,rows,mat=0,loop=False):
  b=len(self.v);l=len(rows[0])
  for j,row in enumerate(rows):
   self.v.extend(row)
   if j:
    for i in range(l-1+loop):
     a=b+(j-1)*l+i;c=b+(j-1)*l+(i+1)%l;self.f.append((a,c,c+l,a+l))
     self.mi.append(mat if type(mat)==int else mat[j-1])
 def tube(self,path,rads,sides=6,mat=0,flute=0):
  rows=[];d=V((0,1,0))
  for i,(p,r) in enumerate(zip(path,rads)):
   axis=(path[min(len(path)-1,i+1)]-path[max(i-1,0)]).normalized()
   u=d.cross(axis)
   if u.length<.0001:u=V((1,0,0)).cross(axis)
   u.normalize();d=axis.cross(u);row=[]
   for k in range(sides):
    a=k*tau/sides;off=r*(1+flute*(sin(9*a+.4)+.5*cos(17*a)+.42*sin(6*a+.13*i)))
    row.append(tuple(p+(u*cos(a)+d*sin(a))*off))
   rows.append(row)
  self.grid(rows,mat,True)
 def cube(self,x,y,z,w,d,h,mat=0,a=0):
  u=V((cos(a),sin(a),0))*w/2;v=V((-sin(a),cos(a),0))*d/2;c=V((x,y,z));k=len(self.v)
  for f in (-1,1):
   q=c+V((0,0,h/2*f));self.v.extend((q-u-v,q+u-v,q+u+v,q-u+v))
  for f in ((0,3,2,1),(4,5,6,7),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)):self.f.append(tuple(i+k for i in f));self.mi.append(mat)
 def finish(self,n,mats,smooth=False):
  return mesh(n,self.v,self.f,mats,self.mi,smooth)
def key(obj,path,start,end,first=1,last=145,index=None):
 for frame,v in ((first,start),(last,end)):
  if index is None:setattr(obj,path,v);obj.keyframe_insert(path,frame=frame)
  else:getattr(obj,path)[index]=v;obj.keyframe_insert(path,index=index,frame=frame)

# SPDX-License-Identifier: MIT
"""Local coordinates are east, north, up in metres. glTF export converts to Y-up."""
from math import *
import json,struct,functools,pickle
import numpy as np,mapbox_earcut as ear
from shapely import orient_polygons
from shapely.geometry import Polygon
from array import array

def polys(g):
 if g.is_empty:return
 if g.geom_type=='Polygon':
  if g.area>0.001:yield g
 elif hasattr(g,'geoms'):
  for p in g.geoms:yield from polys(p)
def lines(g):
 if g.is_empty:return
 if g.geom_type in ('LineString','LinearRing'):yield g
 elif hasattr(g,'geoms'):
  for p in g.geoms:yield from lines(p)
@functools.lru_cache(None)
def rgb(c):
 if isinstance(c,str):return bytes.fromhex(c[1:])
 return bytes(c)
@functools.lru_cache(None)
def tint(c,q):
 return bytes(min(255,round(a*q)) for a in rgb(c))
def ring(x,y,r,n=16,phi=0):
 return [(x+r*cos(i*2*pi/n+phi),y+r*sin(i*2*pi/n+phi)) for i in range(n)]
class Mesh:
 def __init__(self,name,group='建筑',x=0,y=0,z=0,angle=0):
  self.name=name;self.group=group
  self.tr=(x,y,z,angle,1,1,1)
  self.pos=array('f');self.colors=bytearray();self.idx=array('I')
  self.multi=group in ['植被','水生','草地','花境']
 def vertex(self,p,c):
  self.pos.extend(p)
  if self.multi:
   if isinstance(c,tuple):self.colors.extend(b''.join(rgb(v) for v in c))
   else:self.colors.extend(rgb(c)*4)
  else:self.colors.extend(rgb(c))
 def face(self,points,color):
  k=len(self.pos)//3
  for p in points:self.vertex(p,color)
  for i in range(1,len(points)-1):self.idx.extend([k,k+i,k+i+1])
 def gradient(self,points,colors):
  k=len(self.pos)//3
  for p,c in zip(points,colors):self.vertex(p,c)
  for i in range(1,len(points)-1):self.idx.extend([k,k+i,k+i+1])
 def box(self,x,y,z,sx,sy,sz,color,angle=0):
  if min(sx,sy,sz)<1e-5:return
  a,b=cos(angle)*sx*.5,sin(angle)*sx*.5
  c,d=-sin(angle)*sy*.5,cos(angle)*sy*.5
  v=[(x-a-c,y-b-d),(x+a-c,y+b-d),(x+a+c,y+b+d),(x-a+c,y-b+d)]
  self.prism(v,z-sz*.5,z+sz*.5,color)
 def cylinder(self,x,y,z,r,h,color,n=12):
  self.prism(ring(x,y,r,n),z-h/2,z+h/2,color)
 def prism(self,pts,z0,z1,c):
  k=len(self.pos)//3;n=len(pts)
  for z in (z0,z1):
   for x,y in pts:self.vertex((x,y,z),c)
  for j in range(n):
   a=k+j;b=k+(j+1)%n
   self.idx.extend([a,b,b+n,b+n,a+n,a])
  for j in range(1,n-1):self.idx.extend([k,k+j+1,k+j,k+n,k+n+j,k+n+j+1])
 def poly(self,points,z0,z1,color):
  self.extrude(Polygon(points).buffer(0),z0,z1,color)
 def extrude(self,g,z0,z1,c,side=None):
  for p in polys(orient_polygons(g)):
   rings=[list(r.coords)[:-1] for r in [p.exterior,*p.interiors]]
   xy=np.asarray([q for r in rings for q in r],dtype='f8')
   ends=np.cumsum([len(r) for r in rings],dtype='u4')
   ix=ear.triangulate_float64(xy,ends)
   if len(ix)==0:continue
   k=len(self.pos)//3
   for x,y in xy:self.vertex((x,y,z1),c)
   self.idx.frombytes((ix+k).astype('u4').tobytes())
   if z0 is None or z0==z1:continue
   k=len(self.pos)//3
   for x,y in xy:self.vertex((x,y,z0),side or c)
   self.idx.frombytes((ix[::-1]+k).astype('u4').tobytes())
   for r in rings:
    for (x,y),(a,b) in zip(r,r[1:]+r[:1]):
     self.face([(x,y,z0),(a,b,z0),(a,b,z1),(x,y,z1)],side or c)
 def plane(self,g,z,c):self.extrude(g,None,z,c)
 def arrays(self):
  vs=np.frombuffer(self.pos,'<f4').reshape(-1,3);ix=np.frombuffer(self.idx,'<u4').reshape(-1,3)
  colors=np.frombuffer(self.colors,'u1').reshape(len(vs),-1,3)
  assert np.isfinite(vs).all() and ix.max()<len(vs),self.name
  return vs,ix,colors
class Scene:
 def __init__(self):self.data=[]; self.instances={}
 def make(self,*args,**kwargs):
  m=Mesh(*args,**kwargs);self.data.append(m);return m
 def add(self,m,x,y,z,a,sx,sy,sz):
  self.instances.setdefault(m.name,[]).append((x,y,z,a,sx,sy,sz))
 def save(self,file):
  out=[(m.name,m.group,*m.arrays(),self.instances.get(m.name,[m.tr])) for m in self.data if m.idx]
  with open(file,'wb') as f:pickle.dump(out,f,5)
def export(data,name,web=False,season=0):
 # web edition stores tree transforms in a sidecar, exported GLBs are standard glTF 2.0.
 buf=bytearray()
 root={'asset':{'version':'2.0','generator':'Wushan / South China Agricultural University','copyright':'Map data © OpenStreetMap contributors (ODbL), East Asian Buildings via Overture (CC BY 4.0)'},'scenes':[{'nodes':[]}],'scene':0,'nodes':[],'meshes':[],'accessors':[],'bufferViews':[],'materials':[{'name':n,'doubleSided':True,'pbrMetallicRoughness':{'metallicFactor':0,'roughnessFactor':r}} for n,r in [('矿物色',.82),('湖水',.18),('木叶',.8)]]}
 def push(a,tp,ct,**kw):
  start=len(buf);buf.extend(a.tobytes());buf.extend(bytes(-len(buf)%4));v=len(root['bufferViews'])
  root['bufferViews'].append(dict(buffer=0,byteOffset=start,byteLength=a.nbytes,target=34963 if tp=='SCALAR' else 34962))
  root['accessors'].append(dict(bufferView=v,type=tp,componentType=ct,count=len(a),**kw));return v
 lut=np.arange(256,dtype='f4')/255
 lut=np.rint(np.where(lut<=.04045,lut/12.92,((lut+.055)/1.055)**2.4)*255).astype('u1')
 groups={};metadata={}
 def node(d):
  i=len(root['nodes']);root['nodes'].append(d);return i
 for nm,group,v,ix,c,trs in data:
  if not web and (group=='水生' and season!=1 or nm.startswith('LOD_')):continue
  if group not in groups:
   groups[group]=node(dict(name=group,children=[]));root['scenes'][0]['nodes'].append(groups[group])
  kids=root['nodes'][groups[group]]['children']
  xyz=v[:,[0,2,1]].copy();xyz[:,2]*=-1
  idx=ix.ravel();small=len(v)<65536
  attr={'POSITION':push(xyz,'VEC3',5126,min=xyz.min(0).tolist(),max=xyz.max(0).tolist())}
  for j in range(c.shape[1] if web else 1):
   col=np.empty((len(v),4),'u1');col[:,:3]=lut[c[:,j if web else min(c.shape[1]-1,season)]];col[:,3]=255
   attr['COLOR_0' if not j else '_SEASON'+str(j)]=push(col,'VEC4',5121,normalized=True)
  prim=dict(attributes=attr,indices=push(idx.astype('u2') if small else idx,'SCALAR',5123 if small else 5125),material=1 if group=='水面' else 2 if group in ['水生','植被','花境'] else 0)
  index=len(root['meshes']);root['meshes'].append(dict(name=nm,primitives=[prim]))
  if web and group in ['水生','植被','花境']:
   metadata[nm]=[[round(a,3) for a in tr] for tr in trs]
   kids.append(node(dict(name=nm,mesh=index,extras={'proto':nm,'layer':group})));continue
  for j,(x,y,z,a,sx,sy,sz) in enumerate(trs):
   kids.append(node(dict(name=nm+(f'_{j+1}' if len(trs)>1 else ''),mesh=index,translation=[x,z,-y],rotation=[0,sin(a/2),0,cos(a/2)],scale=[sx,sz,sy],extras={'layer':group})))
 root['buffers']=[{'byteLength':len(buf)}]
 js=json.dumps(root,separators=(',',':'),ensure_ascii=False).encode();js+=b' '*(-len(js)%4)
 with open(name,'wb') as f:
  f.write(struct.pack('<4sIIII',b'glTF',2,28+len(js)+len(buf),len(js),0x4e4f534a));f.write(js);f.write(struct.pack('<II',len(buf),0x004e4942));f.write(buf)
 if web:json.dump(metadata,open('build/trees.json','w'),separators=(',',':'),ensure_ascii=False)

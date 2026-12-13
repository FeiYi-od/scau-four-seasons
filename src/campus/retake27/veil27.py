# SPDX-License-Identifier: GPL-3.0-only
"""Second pass on the flower. Relax width gradients and vary the path length through each tepal."""
import bpy,numpy as np
from flower27 import read,START,N,sm,mix
from math import pi
D=bpy.data;key='叶脉厚度27'
def tune(m):
 t=m.node_tree;g=t.nodes;link=t.links.new
 labels={n.label:n for n in g if n.label}
 shadow=labels['直射透光率'];shadow.inputs['To Min'].default_value=.155;shadow.inputs['To Max'].default_value=.386
 base=labels['基生渐厚']
 attr=g.new('ShaderNodeAttribute');attr.attribute_name=key;attr.label='不同花瓣的背光系数'
 attr.location=base.location.x,base.location.y-563
 k=g.new('ShaderNodeMath');k.operation='MULTIPLY';k.location=base.location.x+233,base.location.y-253
 k.label='组织厚度与含水量'
 for edge in list(base.outputs[0].links):link(k.outputs[0],edge.to_socket)
 link(attr.outputs['Fac'],k.inputs[1]);link(base.outputs[0],k.inputs[0])
 for n in g:
  if n.type=='BSDF_PRINCIPLED':n.inputs['Specular IOR Level'].default_value=.149
def amend(o):
 m=o.data
 assert key not in m.attributes
 p=read(m.vertices);v=read(m.attributes['纤维'].data,'vector')
 f=m.color_attributes['色素'].data;c=read(f,'color',4)
 trans=np.ones(len(p),'f');bud='bud' in o.name
 t,k=np.meshgrid(np.linspace(0,1,57),np.linspace(-1,1,49),indexing='ij')
 t=.245*t+.755*(.5-.5*np.cos(pi*t))
 src=p.copy()
 for j in range(14 if bud else 22):
  sl=slice(START+j*N,START+(j+1)*N);P=p[sl].reshape(57,49,3)
  phi=j*2.39996;U=v[sl,0].reshape(t.shape)
  ribs=np.exp(-12*np.sin(U*2.35)**2)
  trans[sl]=(1.036+.074*np.cos(phi)+.064*k*k-.048*ribs+.028*np.cos(phi+2*k+7*t)).ravel()
  color=c[sl,:3].reshape(57,49,3)
  ink=.66+.24*np.sin(phi)+.08*np.cos(4*U+phi)
  edge=sm((abs(k)-.72)/.28)*sm((t-.26)/.60)
  tips=sm((t-.733)/.262)
  color[:]=mix(color,(.537,.011,.104),ink*(.262*tips+.18*edge+.075*ribs*t**2))
  if j<4 and bud:
   color[:]=mix(color,(.078,.178,.036),.73*sm((.938-t)/.42))
  if bud:continue
  # Diffuse abrupt changes to the rolled shoulders. Preserve the meridian and
  # both attachment points. The subtle relief follows the vascular lines.
  mid=P[:,24:25].copy()
  for it in range(17):
   P[1:-1]+=.25*(P[:-2]+P[2:]-2*P[1:-1])
  P+=mid-P[:,24:25]
  x=(P[:,48:49]-P[:,:1])
  normals=np.cross(np.gradient(P,axis=0),np.gradient(P,axis=1))
  normals/=np.maximum(np.linalg.norm(normals,axis=-1,keepdims=True),1e-9)
  border=(np.sin(8*t+phi+1.9*k)*.00088+np.sin(25*t-phi+k)*.00028)*k**4
  crease=.00031*np.sin(5*k+phi+4*t)+.000047*ribs
  P+=normals*((border+crease)*np.sin(np.pi*t)**.44)[:,:,None]
 # Colour variation and gloss on the stalk. Keep its skin and thorns in the same positions.
 z=(p[:2422,2]+.55);u=np.arctan2(p[:2422,1],p[:2422,0])
 c[:2422,:3]*=(.94+.106*np.sin(36*z-3*u)+.054*np.cos(114*z+u*2))[:,None]
 m.vertices.foreach_set('co',p.ravel());f.foreach_set('color',c.ravel())
 m.attributes.new(name=key,type='FLOAT',domain='POINT').data.foreach_set('value',trans)
 m.update()
 return dict(stem_error_m=float(abs(p[:START]-src[:START]).max()),peak_deviation_mm=float(np.max(np.linalg.norm(p-src,axis=1)))*1000)
def apply():
 blooms=[D.objects['莲 · 单株 · '+s] for s in ('open','bud')]
 result={o.name:amend(o) for o in blooms}
 mat=next(m for m in blooms[0].data.materials if m.name.startswith('宁荫 · 花被27'))
 tune(mat)
 for ob in blooms:
  slot=ob.material_slots[0];stalk=slot.material.copy();slot.link='OBJECT';slot.material=stalk
  stalk.name='荷梗27 · 细蜡质'
  for n in stalk.node_tree.nodes:
   if n.type=='BSDF_PRINCIPLED':n.inputs['Specular IOR Level'].default_value=.119
 gains={}
 for g in D.node_groups:
  for n in g.nodes:
   if n.name.startswith('近身波幅 | '):
    n.inputs[1].default_value=1.46 if 'ningyin' in g.name else 1.27
    gains[g.name+' | '+n.name]=round(n.inputs[1].default_value,3)
 assert len(gains)==4
 result['wave_gain']=gains
 return result

# SPDX-License-Identifier: GPL-3.0-only
"""Generated water, sky and near wake for the presentation render only."""
from mathutils import Vector
from math import pi,sin,cos
import bpy as b,numpy as np
def ocean(sc,bg,studio):
 for o in studio.objects:
  if o.type=='LIGHT':o.data.energy*=.29
 sun=b.data.lights.new('晨光','SUN');sun.energy=3.1;sun.angle=.045;sun.color=(1,.862,.665)
 ob=b.data.objects.new('晨光',sun);studio.objects.link(ob)
 ob.rotation_euler=Vector((.48,.77,-.65)).to_track_quat('-Z','Y').to_euler()
 def create(tree,key,inputs={}):
  n=tree.nodes.new(key)
  for q,v in inputs.items():
   if hasattr(v,'node'):tree.links.new(v,n.inputs[q])
   else:n.inputs[q].default_value=v
  return n
 def ramp(tree,input,points):
  n=create(tree,'ShaderNodeValToRGB',{0:input});r=n.color_ramp
  r.elements.remove(r.elements[-1]);r.elements[0].position=points[0][0];r.elements[0].color=points[0][1]
  for a,c in points[1:]:r.elements.new(a).color=c
  return n.outputs[0]
 def mathf(t,mode,a,c):
  node=create(t,'ShaderNodeMath',{0:a,1:c});node.operation=mode;return node.outputs[0]
 w=sc.world.node_tree
 tc=create(w,'ShaderNodeTexCoord')
 norm=tc.outputs['Normal']
 z=create(w,'ShaderNodeSeparateXYZ',{0:norm}).outputs[2]
 sky=ramp(w,mathf(w,'ABSOLUTE',z,0),[(.0,(1.39,1.65,1.91,1)),(.071,(.728,.982,1.282,1)),(.23,(.274,.55,.874,1)),(.66,(.052,.225,.66,1))])
 w.links.new(sky,bg.inputs[0]);bg.inputs[1].default_value=.795
 def expand(m,n,r):
  a=np.linspace(-1,1,n);return a*m+np.sign(a)*abs(a)**17*r
 xx=expand(166,841,755);yy=expand(77,625,746)
 X,Y=np.meshgrid(xx,yy);Z=np.zeros_like(X)
 rng=np.random.default_rng(801)
 for size,count,amp in [(19,5,.114),(7,7,.071),(3.3,6,.034),(1.68,4,.014)]:
  for _ in range(count):
   a=rng.uniform(-.83,1.1);t=(X*np.sin(a)+Y*np.cos(a))*2*pi/size*rng.uniform(.64,1.29)+rng.uniform(-pi,pi)
   Z+=amp/np.sqrt(count)*(np.sin(t)+.22*np.sin(t*2))
 u=X+57.3;w=np.abs(Y)
 width=np.interp(X,[-60,-57.3,-50,-42,-30,-15,13,31,44,49,55,58,63],[0,.03,1.6,3.19,4.4,5.2,5.26,4.82,4.21,3.92,3.45,2.069,.0])
 off=w-width
 ph=off-u*.129
 spray=np.exp(-.5*(off/(.39+.018*np.maximum(0,u)))**2)*np.clip(1-u/235,.25,1)*np.clip((u+1)/2,0,1)
 foam=np.exp(-.5*((ph+.062*u)/(.47+.008*np.abs(u)))**2)*np.exp(-np.abs(u)*.021)*np.clip((u+.5)/2,0,1)
 tail=np.maximum(X-55,0)
 wash=(np.exp(-((w-1.95-tail*.032)/(2.56+tail*.055))**2)+.22*np.exp(-.5*(w/(4.9+tail*.071))**2))*np.exp(-tail/64)*np.clip((X-55)/5,0,1)
 crest=np.exp(-.5*(ph/(.63+.015*np.abs(u)))**2)*np.exp(-np.abs(u)*.017)*np.clip(u/2,0,1)
 h=Z+spray*.16+foam*.31+crest*.21+wash*(Z*.36+.061)+np.cos(ph*2.43)*crest*.115
 F=np.clip(spray*.57+foam*.96+crest*.66+wash*1.03,0,1)
 q=len(xx);idx=np.arange(X.size).reshape(X.shape)[:-1,:-1].ravel()
 me=b.data.meshes.new('海面');me.vertices.add(X.size)
 me.vertices.foreach_set('co',np.stack([X,Y,h],2).reshape(-1).astype('f4'))
 me.loops.add(idx.size*4);me.loops.foreach_set('vertex_index',np.stack([idx,idx+1,idx+q+1,idx+q],1).ravel().astype('i4'))
 me.polygons.add(idx.size);me.polygons.foreach_set('loop_start',np.arange(idx.size,dtype='i4')*4)
 me.polygons.foreach_set('use_smooth',np.ones(idx.size,bool));me.update()
 layer=me.attributes.new('Wake','FLOAT','POINT');layer.data.foreach_set('value',F.ravel().astype('f4'))
 surf=b.data.objects.new('海面',me);studio.objects.link(surf)
 mat=b.data.materials.new('苍青海面');mat.use_nodes=True;me.materials.append(mat)
 t=mat.node_tree;pr=t.nodes.get('Principled BSDF')
 coord=create(t,'ShaderNodeTexCoord').outputs['Object']
 noise=create(t,'ShaderNodeTexNoise',{'Vector':coord,'Scale':2.62,'Detail':6,'Roughness':.647}).outputs[0]
 grain=create(t,'ShaderNodeTexNoise',{'Vector':coord,'Scale':17.93,'Detail':3.8}).outputs[0]
 a=create(t,'ShaderNodeAttribute');a.attribute_name='Wake'
 combined=mathf(t,'ADD',mathf(t,'SUBTRACT',noise,.48),mathf(t,'MULTIPLY',grain,.34))
 mask=mathf(t,'MULTIPLY',a.outputs['Fac'],mathf(t,'ADD',.333,mathf(t,'MULTIPLY',combined,2.374)))
 col=ramp(t,mask,[(.0,(.013,.083,.091,1)),(.18,(.059,.144,.138,1)),(.39,(.186,.427,.469,1)),(.67,(.78,.873,.847,1)),(.97,(1,1,1,1))])
 t.links.new(col,pr.inputs['Base Color']);pr.inputs['IOR'].default_value=1.334
 rough=mathf(t,'ADD',.139,mathf(t,'MULTIPLY',mask,.46));t.links.new(rough,pr.inputs['Roughness'])
 bump=create(t,'ShaderNodeBump',{'Strength':.56,'Distance':.076,'Height':mathf(t,'ADD',noise,mathf(t,'MULTIPLY',grain,.22))})
 t.links.new(bump.outputs[0],pr.inputs['Normal'])
 sc.camera.data.clip_end=1140

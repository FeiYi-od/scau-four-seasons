# SPDX-License-Identifier: GPL-3.0-only
"""Roof lap joints, staggered by roll. Smooth the lotus leaf rim at close range."""
import bpy
from math import hypot
D=bpy.data
def apply():
 n=pads=0
 for m in list(D.materials):
  if not m.name.startswith('五山25 / ') or not m.node_tree:continue
  tree=m.node_tree;link=tree.links.new
  b=next(a for a in tree.nodes if a.type=='BSDF_PRINCIPLED')
  def make(t,x,y):
   a=tree.nodes.new('ShaderNode'+t);a.location=x,y;return a
  coord=make('TexCoord',-1640,-2780)
  stagger=make('TexBrick',-1400,-2780)
  stagger.label='错缝压接的卷材';stagger.offset=.315;stagger.offset_frequency=2
  for key,value in [('Scale',1.),('Mortar Size',.014),('Mortar Smooth',.85),('Brick Width',5.78),('Row Height',1.02),('Color1',(.826,.81,.8,1.)),('Color2',(1.05,1.07,1.055,1.)),('Mortar',(.37,.33,.32,1.))]:
   stagger.inputs[key].default_value=value
  link(coord.outputs['Object'],stagger.inputs[0])
  mul=make('MixRGB',-941,-2780);mul.inputs[0].default_value=.64;mul.blend_type='MULTIPLY'
  link(b.inputs[0].links[0].from_socket,mul.inputs[1]);link(stagger.outputs[0],mul.inputs[2])
  link(mul.outputs[0],b.inputs[0])
  bump=make('Bump',-597,-2780);bump.inputs['Distance'].default_value=.004;bump.inputs['Strength'].default_value=.43;bump.invert=True
  if b.inputs['Normal'].is_linked:link(b.inputs['Normal'].links[0].from_socket,bump.inputs['Normal'])
  link(stagger.outputs['Fac'],bump.inputs['Height']);link(bump.outputs[0],b.inputs['Normal'])
  n+=1
 for ob in D.collections['夏 · 莲塘'].objects:
  if ob.type!='MESH' or not ob.data.name.startswith('荷叶') or hypot(ob.location.x+460.85,ob.location.y-218.12)>6:continue
  if any(a.type=='SUBSURF' for a in ob.modifiers):continue
  md=ob.modifiers.new('柔化叶缘','SUBSURF');md.levels=1;md.render_levels=1;md.boundary_smooth='ALL';pads+=1
 return dict(roofs=n,rims=pads)

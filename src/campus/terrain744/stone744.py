# SPDX-License-Identifier: GPL-3.0-only
"""World-space aggregate and casting variation on new masonry only.
Golden highlights come from the sun and sky, not from an emissive shader."""
import bpy
def aggregate(base,k):
 name='R74 · '+['踏面 / 火烧面细石','坡脚 / 细骨料混凝土','边带 / 深灰防滑条'][k]
 if name in bpy.data.materials:return bpy.data.materials[name]
 mat=bpy.data.materials.new(name);mat.use_nodes=True
 nodes=mat.node_tree.nodes;links=mat.node_tree.links;nodes.clear()
 def node(kind,px,py):
  n=nodes.new('ShaderNode'+kind);n.location=(px,py);return n
 geo=node('NewGeometry',-1200,180)
 def scale(amt,py,detail,rough):
  n=node('TexNoise',-972,py);n.noise_dimensions='3D'
  n.inputs['Scale'].default_value=amt
  n.inputs['Detail'].default_value=detail;n.inputs['Roughness'].default_value=rough
  links.new(geo.outputs['Position'],n.inputs['Vector'])
  return n.outputs['Fac']
 broad=scale((1.2,.53,2.18)[k],550,5.6,.65)
 gran=scale((14.,12.,28.)[k],130,3.1,.68)
 dot=scale((147.,96.,183.)[k],-270,2.6,.58)
 def mix(a,b,f,px,py):
  n=node('MixRGB',px,py);n.blend_type='MIX';n.inputs[0].default_value=f
  links.new(a,n.inputs[1]);links.new(b,n.inputs[2]);return n.outputs[0]
 middle=mix(broad,gran,.32,-598,350)
 blend=mix(middle,dot,(.64,.35,.62)[k],-325,215)
 tone=node('ValToRGB',-108,315);r=tone.color_ramp
 palettes=[
 ((.182,.178,.170,1.),(.345,.34,.324,1.),(.54,.527,.513,1.)),
 ((.124,.119,.104,1.),(.218,.209,.188,1.),(.324,.312,.283,1.)),
 ((.041,.044,.047,1.),(.077,.084,.087,1.),(.142,.151,.154,1.))]
 low,mid,hi=palettes[k];mat.diffuse_color=mid
 for i,u,col in [(0,.316,low),(1,.69,hi)]:r.elements[i].position=u;r.elements[i].color=col
 r.elements.new(.515).color=mid;links.new(blend,tone.inputs[0])
 rough=node('MapRange',-96,-100);rough.inputs[3].default_value=.52;rough.inputs[4].default_value=.87
 links.new(gran,rough.inputs[0])
 bump=node('Bump',-103,-402);bump.inputs['Strength'].default_value=.46
 bump.inputs['Distance'].default_value=(.0021,.0036,.0019)[k];links.new(dot,bump.inputs['Height'])
 main=node('BsdfPrincipled',338,197);main.inputs['Specular IOR Level'].default_value=.31
 links.new(tone.outputs[0],main.inputs['Base Color']);links.new(rough.outputs[0],main.inputs['Roughness']);links.new(bump.outputs[0],main.inputs['Normal'])
 out=node('OutputMaterial',700,130);links.new(main.outputs[0],out.inputs['Surface'])
 return mat
def dress(k,mats):
 specs={'stairs':{0:0,2:1},'returnT':{0:0,1:2},'returnS':{0:0,2:1},'returnW':{2:1},'walled':{2:1},'caps':{0:0},'apron':{0:0},'steps':{5:0},'nosing':{1:2},'stairtip':{1:2}}
 for j,tag in specs.get(k,{}).items():mats[j]=aggregate(mats[j],tag)
 return mats

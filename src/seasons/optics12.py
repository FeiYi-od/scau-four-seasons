# SPDX-License-Identifier: GPL-3.0-only
"""R12. Vary physical atmospheric path length and surface response; no camera or post filters."""
from studio import *
import seasons as controls
def install(scenes):
 for i,s in enumerate(scenes):
  mat,density=controls.atmosphere(s)
  if i!=3:
   domain=next(x for x in s.collection.objects if x.name.startswith('天河 · 空气'))
   # Haze boundary layer extends below the water beds and above the highest roof.
   # Keep 17.7 km clipping distance. Less extinction at high elevation angles.
   domain.scale.z=224./386.
   domain.location.z=93
   density.default_value=[.000112,.000149,.000149][i]
   vol=next(n for n in mat.node_tree.nodes if n.type=='VOLUME_SCATTER')
   vol.inputs['Anisotropy'].default_value=.307
   vol.inputs['Color'].default_value=(.606,.75,.991,1)
  mat[controls.DENSITY_BASE]=density.default_value
  if i==0:
   w=s.world;t=w.node_tree
   a=t.nodes['五山 · 原天光']
   a.image=D.images.load(str(root/'assets/rustig_koppie_puresky.hdr'),check_existing=True)
   bg=controls.find_socket(t,'BACKGROUND','Strength')
   # Peak longitude -35.0244 degrees, elevation 28.257 degrees. Mid-March at Wushan.
   coord=a.inputs[0].links[0].from_node.inputs['Rotation']
   for frame,offset in ((1,0),(240,-.00073)):
    coord.default_value[2]=radians(-35.0244+16.3572)+offset
    coord.keyframe_insert('default_value',index=2,frame=frame)
   bg.default_value=.368
   w['五山_光强']=float(bg.default_value)
   s.view_settings.exposure=1.61
  if i==1:s.view_settings.exposure=1.85
 # Relative glint, surface roughness and optical density of material on actual roof geometry.
 for name,tint,rough in [('绿釉筒瓦',(.54,.604,.768,1),.32),('绿釉板瓦',(.516,.593,.706,1),.41),('老化瓦',(.7,.764,.811,1),.515)]:
  m=D.materials.get('五山 | '+name)
  if not m:continue
  t=m.node_tree
  bs=next(n for n in t.nodes if n.type=='BSDF_PRINCIPLED')
  base=bs.inputs['Base Color']
  nd=nod(t,'MixRGB',bs.location.x-236,bs.location.y+112)
  nd.blend_type='MULTIPLY';nd.inputs[0].default_value=1.
  nd.label='釉下暗胎'
  t.links.new(base.links[0].from_socket,nd.inputs[1]);nd.inputs[2].default_value=tint
  t.links.new(nd.outputs[0],base)
  if not bs.inputs['Roughness'].is_linked:bs.inputs['Roughness'].default_value=rough
  bs.inputs['Specular IOR Level'].default_value=.32
 # Pigment is sampled inside the volumetric canopy, never over the image.
 for m in D.materials:
  if not m.name.startswith(('花序 · yellow','花序 · bau','花序 · white','花序 · silk')):continue
  tint=(1.0,.831,.21,1) if 'yellow' in m.name else ((.922,.95,1,1) if 'white' in m.name else (1,.801,.971,1))
  t=m.node_tree;bs=next(n for n in t.nodes if n.type=='BSDF_PRINCIPLED')
  base=bs.inputs[0]
  if not base.is_linked:continue
  nd=nod(t,'MixRGB',-266,-246);nd.blend_type='MULTIPLY';nd.inputs[0].default_value=1.;nd.label='花瓣色素'
  t.links.new(base.links[0].from_socket,nd.inputs[1]);nd.inputs[2].default_value=tint
  for b in t.nodes:
   if b.type in ['BSDF_TRANSLUCENT','BSDF_PRINCIPLED']:t.links.new(nd.outputs[0],b.inputs[0])

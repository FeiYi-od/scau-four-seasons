# SPDX-License-Identifier: GPL-3.0-only
"""A water column under the animated interface. Coefficients are estimates, not turbidity measurements."""
from studio import *
def apply(common):
 group=section('水下介质 · 吸收和悬浮物',common)
 top=-.579
 for k,title,absorb,scatter in [('ningyin','宁荫湖',1.84,.143),('hongze','洪泽湖',1.43,.106)]:
  p=json.loads((root/'stage/shore.json').read_text())[k][:-1]
  a=np.array(p);x,y=a.min(0);u,v=a.max(0)
  m=basic(title+' · 水下介质','56725c')
  t=m.node_tree;t.nodes.remove(t.nodes['Principled BSDF'])
  ab=nod(t,'VolumeAbsorption',-440,140);ab.inputs['Color'].default_value=(.42,.69,.59,1);ab.inputs['Density'].default_value=absorb
  sc=nod(t,'VolumeScatter',-440,-55);sc.inputs['Color'].default_value=(.34,.49,.26,1);sc.inputs['Density'].default_value=scatter;sc.inputs['Anisotropy'].default_value=.31
  node=nod(t,'AddShader',-150,110);wire(t,ab,0,node,0);wire(t,sc,0,node,1);wire(t,node,0,t.nodes['Material Output'],'Volume')
  # Homogeneous understory, bounded by the actual sloping bed and shore meshes.
  a=Batch();a.cube((x+u)/2,(y+v)/2,top-.91,u-x+.6,v-y+.6,1.82)
  o=add(title+' · 水下消光域',a.finish('水体内部',[m]),group);o.display_type='WIRE'
  o['假设']='静水面下 29 mm 以深叠加均匀吸收、前向散射。上层沿用真实波面折射。'
 m=D.materials.get('湖光')
 if m:
  bs=m.node_tree.nodes['Principled BSDF']
  bs.inputs['Base Color'].default_value=(.61,.73,.6,1)
  bs.inputs['Transmission Weight'].default_value=.981
  bs.inputs['Roughness'].default_value=.019

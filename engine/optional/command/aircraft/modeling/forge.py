# SPDX-License-Identifier: GPL-3.0-only
"""Shared materials and node construction. Axes: X forward, Y left, Z up."""
import bpy

# sRGB, metallic, microfacet roughness
colors = {
 'paint':('C3A575',.16,.61), 'light':('D6BD8E',.12,.59),
 'shade':('A38A63',.22,.64), 'edge':('E0CAA2',.26,.55),
 'dark':('413E36',.63,.52), 'steel':('8C8981',.83,.37),
 'rubber':('282824',0,.8), 'track':('645A49',.68,.57),
 'pad':('353430',.01,.78), 'bolt':('897A60',.59,.48),
 'black':('17191B',.18,.66), 'glass':('174353',.59,.14),
 'optic':('822D46',.61,.13), 'red':('AF2617',.27,.22),
 'amber':('E88822',.25,.21), 'lamp':('F3EDD3',.36,.24),
 'canvas':('726D4D',0,.87), 'white':('EFE4CC',.03,.62),
 'olive':('53543B',.17,.68), 'leather':('664837',.04,.57)
}
def rgb(s):
    return tuple(((k+.055)/1.055)**2.4 if k>.04045 else k/12.92 for k in bytes.fromhex(s) for k in [k/255])+(1.,)

def mat(key):
    if isinstance(key,bpy.types.Material): return key
    name = 'AV_'+key
    old = bpy.data.materials.get(name)
    if old: return old
    color,m,r=colors[key]
    a=bpy.data.materials.new(name)
    a.use_nodes=True
    a.diffuse_color=rgb(color)
    a.metallic=m; a.roughness=r
    p=a.node_tree.nodes.get('Principled BSDF')
    for k,v in [('Base Color',rgb(color)),('Metallic',m),('Roughness',r)]: p.inputs[k].default_value=v
    style(a,key)
    return a

def node(name,parent=None,loc=(0,0,0),mesh=None):
    a=bpy.data.objects.new(name,mesh)
    bpy.context.collection.objects.link(a)
    a.parent=parent
    a.location=loc
    if mesh is None:
        a.empty_display_type='PLAIN_AXES'
        a.empty_display_size=.14
    return a



colors.update({
  'haze':('83919D',.17,.61),'sky':('BBC6CB',.12,.61),'slate':('495565',.22,.62),
  'frame':('969754',.25,.62),'tire':('282A2B',0,.81),'window':('96C1CA',.05,.18),
  'tint':('DAC490',.06,.16),'yellow':('FFBA27',.12,.54),'green':('44734D',.1,.57),
  'navy':('243447',.2,.53),'blue':('365990',.08,.44),'display':('082729',.17,.33),
  'dial':('111819',.19,.54),'ledBlue':('56A9FC',0,.3),'ledCyan':('65F3F1',0,.35),
  'ledGreen':('84F689',0,.3),'ledRed':('FB4832',0,.35),'ledAmber':('FFAF32',0,.3),
  'hud':('80DBC6',.04,.19),'seat':('232625',.01,.69),'fabric':('636445',0,.82)
})

def custom(key,hex6,metallic=.15,roughness=.55):
    colors[key]=(hex6.lstrip('#'),metallic,roughness)
    return mat(key)

def style(a,key):
    p=a.node_tree.nodes.get('Principled BSDF')
    if key.startswith('led'):
        p.inputs['Emission Color'].default_value=a.diffuse_color
        p.inputs['Emission Strength'].default_value=.82
    if key in ['window','tint','hud']:
        alpha={'window':.108,'tint':.135,'hud':.18}[key]
        p.inputs['Alpha'].default_value=alpha
        a.diffuse_color=(*a.diffuse_color[:3],alpha)
        a.surface_render_method='BLENDED'
        a.use_transparency_overlap=False
        a.use_transparent_shadow=True

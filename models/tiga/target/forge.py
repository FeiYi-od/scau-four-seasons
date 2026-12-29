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
    name = 'M1_'+key
    old = bpy.data.materials.get(name)
    if old: return old
    color,m,r=colors[key]
    a=bpy.data.materials.new(name)
    a.use_nodes=True
    a.diffuse_color=rgb(color)
    a.metallic=m; a.roughness=r
    p=a.node_tree.nodes.get('Principled BSDF')
    for k,v in [('Base Color',rgb(color)),('Metallic',m),('Roughness',r)]: p.inputs[k].default_value=v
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

# SPDX-License-Identifier: GPL-3.0-only
"""Cloth flown on the after mast. The default export ships a baked mosaic only."""
import numpy as np
from math import pi,sin,cos
import bpy
from mathutils import Vector
import parts
from finish import stamp

def school_material(edition):
    from pathlib import Path
    name='Fly_'+edition.capitalize()
    image=bpy.data.images.load(str(Path(__file__).with_name(edition+'.png')))
    image.pack()
    image.filepath_raw='//'+edition+'.png'
    m=bpy.data.materials.new(name);m.use_nodes=True
    tree=m.node_tree
    bs=tree.nodes.get('Principled BSDF')
    tex=tree.nodes.new('ShaderNodeTexImage');tex.image=image;tex.extension='EXTEND';tex.location=(-710,420)
    tree.links.new(tex.outputs['Color'],bs.inputs['Base Color'])
    m.roughness=bs.inputs['Roughness'].default_value=.87
    return m

def build(edition='mosaic'):
    original=edition=='original'
    # Never create a high-resolution source pattern when baking a masked release.
    if edition in ('red','white'):
        material=school_material(edition)
    elif original:
        import historical
        banner=historical.draw()
    else:
        palette=np.array([[167,103,93],[202,151,142],[204,164,158],[220,188,181],[193,147,135],[214,172,165]])
        cells=np.array([[3,1,2,4,1,5,3,2,4],[1,0,4,1,5,4,2,3,1],[4,1,0,4,0,2,4,5,2],[2,0,1,0,4,5,1,2,5],[1,4,0,1,3,4,2,4,3],[3,2,4,2,1,2,3,2,5]])
        banner=np.repeat(np.repeat(palette[cells],48,0),48,1)
    if edition not in ('red','white'):
        banner[:3]=[192,172,149];banner[-3:]=[192,172,149];banner[:,:6]=[201,190,155]
        material=stamp('Fly_Original' if original else 'Fly_Mosaic',banner,.87,.0)
    material.use_backface_culling=False
    nt=material.node_tree
    pr=nt.nodes.get('Principled BSDF');pr.inputs['Sheen Weight'].default_value=.136
    x,y,h=24.69,-.38,20.92
    parts.start('Shell_Halyard')
    parts.tube((24.464,0,20.99),(x,y,h+.039),.03,6,10)
    parts.tube((x,y,h+.04),(x,y,h-2.16),.016,24,8)
    parts.tube((x,y,h-2.16),(24.399,-.39,18.83),.015,24,8)
    for dz in (.012,.941,1.992):
        parts.tube((x,y,h-dz),(x+.046,y,h-dz),.024,7,8)
    parts.done()
    cols=55;rows=27
    pts=[];faces=[];uv=[]
    for j in range(rows+1):
        v=j/rows
        for i in range(cols+1):
            u=i/cols
            lateral=(.28*sin(u*7.1+v*1.2)+.115*sin(u*14.1-v*1.7)+.056*sin(21*u+4*v))*u
            pts.append((u*2.913-lateral*.073,-.49*u+lateral,-2*v-.39*u+.083*sin(u*7+v*1.9)*u))
            uv.append((u,1-v))
            n=j*(cols+1)+i
            if i and j:faces.append((n-cols-2,n-1,n,n-cols-1))
    m=bpy.data.meshes.new('Ensign');m.from_pydata(pts,[],faces);m.materials.append(material)
    for f in m.polygons:f.use_smooth=True
    layer=m.uv_layers.new()
    for loop in m.loops:layer.data[loop.index].uv=uv[loop.vertex_index]
    ob=bpy.data.objects.new('Ensign',m);bpy.context.collection.objects.link(ob);ob.location=(x+.023,y,h)
    ob['edition']=edition
    ob['support']='after mast'
    return ob

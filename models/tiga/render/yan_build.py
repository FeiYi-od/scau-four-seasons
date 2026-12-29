# SPDX-License-Identifier: GPL-3.0-only
# Local, CPU-only Blender adapter for the upstream coloured district meshes.
import bpy as b, sys, math, pathlib, importlib.util
root=pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(root.parents[2]/'src/districts'))
from scene import MeshCollector
from yanshan import dorm8 as src
c=MeshCollector()
c.district='yanshan'
src.build(c)
data=c.sites['yanshan-dorm-8']
b.ops.wm.read_factory_settings(use_empty=True)
s=b.context.scene
s.unit_settings.system='METRIC'
s.world=b.data.worlds.new('Neutral')
objects=b.data.collections.new('燕山研宿8栋 · long45343')
s.collection.children.link(objects)
mat_cache={}
def srgb(hexcol):
    rgb=[a/255. for a in bytes.fromhex(hexcol[1:])]
    return [v/12.92 if v<=.04045 else ((v+.055)/1.055)**2.4 for v in rgb]+[1.]
def material(key):
    if key in mat_cache:return mat_cache[key]
    m=b.data.materials.new(key)
    m.use_nodes=True; t=m.node_tree; n=t.nodes.new; l=t.links.new
    bs=next(nn for nn in t.nodes if nn.type=='BSDF_PRINCIPLED')
    glass=key in (src.GLASS,src.SHOPG)
    metal=key in (src.STEEL,src.RAIL,src.GRILLE,src.POST,src.SHED)
    clay=key in (src.BRICK,src.BRICK_L)
    base=srgb(key)
    m.diffuse_color=base
    bs.inputs['Base Color'].default_value=base
    bs.inputs['Roughness'].default_value=.19 if glass else .39 if metal else .72
    bs.inputs['Metallic'].default_value=.28 if metal else .135 if glass else .0
    if glass:
        bs.inputs['Coat Weight'].default_value=.43
        bs.inputs['Coat Roughness'].default_value=.14
    if clay or key in (src.CONC,src.PATIO,src.WHITE,src.SLABW,'#aca9a3'):
        co=n('ShaderNodeTexCoord')
        tex=n('ShaderNodeTexNoise')
        tex.inputs['Scale'].default_value=6 if not clay else 27
        tex.inputs['Detail'].default_value=4
        l(co.outputs['Object'],tex.inputs['Vector'])
        mix=n('ShaderNodeMixRGB')
        mix.inputs[1].default_value=tuple(v*.755 for v in base[:3])+(1,)
        mix.inputs[2].default_value=tuple(v*1.215 for v in base[:3])+(1,)
        l(tex.outputs['Fac'],mix.inputs[0]);l(mix.outputs[0],bs.inputs['Base Color'])
        bump=n('ShaderNodeBump');bump.inputs['Strength'].default_value=.19;bump.inputs['Distance'].default_value=.004
        l(tex.outputs['Fac'],bump.inputs['Height']);l(bump.outputs[0],bs.inputs['Normal'])
    mat_cache[key]=m
    return m
def obj_to(parts,target):
    for p in parts:
        me=b.data.meshes.new(p['name'])
        me.from_pydata(p['verts'],[],p['faces'])
        me.materials.append(material(p['material']));me.update()
        ob=b.data.objects.new(p['name'],me)
        target.objects.link(ob)
obj_to(data['parts'],objects)
stage=b.data.collections.new('取景地坪 · 可关闭')
s.collection.children.link(stage)
obj_to([dict(name='取景地坪',material='#aca9a3',verts=[(x,y,-.01) for x,y in [(-245,469),(80,469),(80,724),(-245,724)]],faces=[(0,1,2,3)])],stage)
s['ModelSource']='KevinYoung-Kw/scau-wushan @534d3bb1; long45343; 89aadfbe; yanshan-dorm-8'
s['ModelPad']='613936877'
print('Model stats',len(data['parts']),len(mat_cache))
b.ops.wm.save_as_mainfile(filepath=str(root/'yanshan-8.blend'),compress=True)

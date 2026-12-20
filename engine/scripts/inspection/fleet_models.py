# SPDX-License-Identifier: GPL-3.0-only
"""Read the actual Blender scene without realizing instances or saving the file.

blender -b --factory-startup --disable-autoexec Full.blend --python-exit-code 1 \
    --python scripts/inspection/fleet_models.py -- report.json
"""
from collections import Counter
from pathlib import Path
import json
import re
import sys

import bpy
import numpy as np

clouds = {}

# These are reviewed placement families from the upstream modelling scripts.
# Other names (including signs, roofs and bus stops) remain candidates.
PLACEMENT = ('通勤单车','电动自行车','停驻 · 车列','廊下 · 课间停放','教三41 · 课间停驻',
             '教四东坪 · 私人通勤单车','三角市 · 姜黄自行车','三角市 · 湖青自行车',
             '三角市 · 炭黑电动自行车','三角市 · 陶红自行车')
NAME = re.compile(r'自行车|车棚|停车|车库|单车|电瓶|校巴|车队|中巴|私家车|客车|公交|轿车|汽车|小车|电动|货车|面包车|摩托|车列|车位|车站|车身|车辆|小巴|小蓝|小黄|通勤|停驻|校车|骑行|共享|电驴|通学|滑板车|bicycle|bike|\bcar\b|truck|moped|scooter|motor|bus\b', re.I)


def rounded(v):
    return [round(float(x),6) for x in v]


def model(o):
    if o.instance_collection:
        return 'collection:' + o.instance_collection.name
    if o.type == 'MESH':
        return 'mesh:' + o.data.name
    return o.type


def pose(name, index, reference, pos, rotation, scale, family):
    x,y,z = pos
    return dict(object=name,instance=index,family=family,model=reference,enu=rounded(pos),
                p=rounded([x,z-6.13,-y]),euler=rounded(rotation),scale=rounded(scale))


def inspect():
    scene = bpy.context.scene
    names = {o.name for o in scene.objects}
    placed, candidates, models = [], [], {}
    def register(o):
        ref = model(o)
        if ref in models:
            return ref
        children = o.instance_collection.all_objects if o.instance_collection else [o]
        meshes = [m for m in children if m.type == 'MESH' and (m == o or not m.hide_render)]
        if len(meshes) == 1 and o.type == 'MESH':
            xyz = np.empty((len(o.data.vertices),3),dtype='f4')
            o.data.vertices.foreach_get('co',xyz.ravel())
            clouds[ref] = xyz
        models[ref] = dict(meshes=len(meshes),vertices=sum(len(m.data.vertices) for m in meshes),
            triangles=sum(len(m.data.loops)-2*len(m.data.polygons) for m in meshes))
        return ref
    for o in bpy.data.objects:
        name = o.name
        if o.hide_render or name not in names:
            continue
        if name.startswith('校园 · 日常停放 '):
            links = [node.inputs['Object'].default_value for mod in o.modifiers if mod.type=='NODES'
                     for node in mod.node_group.nodes if node.bl_idname == 'GeometryNodeObjectInfo']
            if len(links) != 1 or not links[0] or not o.matrix_world.is_identity:
                raise ValueError('Unverified instance frame: ' + name)
            ref = register(links[0])
            attributes = o.data.attributes
            for v in o.data.vertices:
                i = v.index
                placed.append(pose(name,i,ref,v.co,attributes['Rotation'].data[i].vector,
                                   attributes['Scale'].data[i].vector,'point'))
        elif (name.startswith('R57 · ') and o.instance_collection) or (
             name.startswith(PLACEMENT) and (o.instance_collection or o.type == 'MESH')):
            loc,rot,scale = o.matrix_world.decompose()
            placed.append(pose(name,-1,register(o),loc,rot.to_euler('XYZ'),scale,
                        'r57' if name.startswith('R57 · ') else 'standalone'))
        elif NAME.search(name):
            loc = o.matrix_world.translation
            candidates.append(dict(object=name,type=o.type,model=model(o),enu=rounded(loc),
                                   collections=[c.name for c in o.users_collection]))
    return dict(file=Path(bpy.data.filepath).name,schema=1,scene=scene.name,sceneObjects=len(names),
                note='Authored placements and origins only. Render visibility and compiled inclusion require independent verification.',
                counts=dict(Counter(u['family'] for u in placed)),models=models,placements=placed,
                unchecked=candidates)


if __name__ == '__main__':
    out = Path(sys.argv[sys.argv.index('--')+1])
    report = inspect()
    print(report['scene'],report['counts'],'models',len(report['models']),'unchecked',len(report['unchecked']),flush=True)
    with out.open('x', encoding='utf-8') as f:
        json.dump(report,f,ensure_ascii=False,separators=(',',':'))
        f.write('\n')
    if len(sys.argv) > sys.argv.index('--')+2:
        with Path(sys.argv[sys.argv.index('--')+2]).open('xb') as f:
            np.savez_compressed(f,**clouds)

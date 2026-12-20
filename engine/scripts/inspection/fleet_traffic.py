# SPDX-License-Identifier: GPL-3.0-only
"""Read the original animated traffic, never the current scene's path table.

blender -b --factory-startup --disable-autoexec Full.blend --python-exit-code 1 \
  --python scripts/inspection/fleet_traffic.py -- empty-new-folder
"""
from collections import Counter
import json
from pathlib import Path
import re
import sys

import bpy
import numpy as np

TRAFFIC='五山 · 快速路交通 25'
CANDIDATE=re.compile(r'车|校巴|轮胎|轮毂|巴士|货厢|越野|面包|两厢|厢货|小客|(?:CAR|WHEEL|TRUCK|BUS|TYRE|TIRE|BICYCLE|BIKE|SCOOTER|MOTORCYCLE)\b',re.I)


def srgb(mat):
    p=next((m for m in mat.node_tree.nodes if m.type=='BSDF_PRINCIPLED'),None) if mat.node_tree else None
    base=p.inputs['Base Color'].default_value if p else mat.diffuse_color
    linear=np.array(base[:3])
    color=np.where(linear<.0031308,12.92*linear,1.055*linear**(1/2.4)-.055)
    return list(map(int,np.rint(color.clip(0.,1.)*255)))


def part(obj):
    mesh=obj.data
    mesh.calc_loop_triangles()
    xyz=np.array([tuple(v.co) for v in mesh.vertices],dtype='f4')
    q=np.array([tuple(t.vertices) for t in mesh.loop_triangles],dtype='i4')
    slots=np.array([t.material_index for t in mesh.loop_triangles],dtype='i4')
    palette=[]
    for j,m in enumerate(mesh.materials):
        palette.append(dict(label=m.name,ink=srgb(m),faces=int(np.sum(slots==j))))
    count=len(q)
    record=dict(vertices=len(xyz),triangles=count,palette=palette)
    return record,dict(p=xyz,q=q,i=slots)


def extract(out):
    collection=bpy.data.collections[TRAFFIC]
    objects={o.name:o for o in collection.all_objects if o.type=='MESH'}
    models,archive,rows,others={}, {}, [], []
    active={o.name for o in bpy.context.scene.objects if not o.hide_render}
    types=Counter()
    for name,o in sorted(objects.items()):
        if name not in active or not o.animation_data:raise ValueError('Check animated instance '+name)
        if o.parent:continue
        kind=name.split(' · ')[-1]
        types[kind]+=1
        children=sorted([j for j in o.children if j.name in objects],key=lambda q:-q.location.x)
        if len(children)!=2:raise ValueError('Expected two independent axles at '+name)
        parts=[]
        for node in [o,*children]:
            key=node.data.name
            if key not in models:
                record,data=part(node)
                record['key']='p'+str(len(models))
                archive.update({record['key']+k:v for k,v in data.items()})
                models[key]=record
            pts=[round(float(x),6) for x in node.matrix_world.translation]
            parts.append(dict(name=node.name,mesh=key,enu=pts,local=[round(float(x),6) for x in node.location]))
        action=o.animation_data.action
        rows.append(dict(name=name,kind=kind,road=name.split(' · ')[0],parts=parts,
                         frames=[float(f) for f in action.frame_range]))
    if 3*len(rows)!=len(objects):raise ValueError('Unowned traffic part')
    for o in bpy.data.objects:
        if o.name not in active or o.name in objects:continue
        if o.type!='MESH' and not o.instance_collection:continue
        key=o.data.name if o.data else o.instance_collection.name
        groups=[c.name for c in o.users_collection]
        pigments=[m.name for m in o.data.materials if m and CANDIDATE.search(m.name)] if o.type=='MESH' else []
        if not pigments and not CANDIDATE.search(str((o.name,key,groups))):continue
        others.append(dict(object=o.name,mesh=key,collections=groups,materials=pigments,
                           enu=[round(float(x),5) for x in o.matrix_world.translation]))
    doc=dict(schema=1,source=Path(bpy.data.filepath).name,collection=TRAFFIC,types=dict(types),
             frame=bpy.context.scene.frame_current,models=models,traffic=rows,otherCandidates=others)
    out.mkdir()
    with (out/'inventory.json').open('x',encoding='utf-8') as f:
        json.dump(doc,f,ensure_ascii=False,separators=(',',':'))
        f.write('\n')
    with (out/'traffic.npz').open('xb') as f:np.savez_compressed(f,**archive)
    # Keep an editable, local-only material library for checking declarations.
    bpy.data.libraries.write(str((out/'traffic.blend').resolve()),{o.data for o in objects.values()},
                             fake_user=True,compress=True)
    print('Traffic',types,len(models),'meshes',len(others),'other name/material candidates')


if __name__=='__main__':
    extract(Path(sys.argv[sys.argv.index('--')+1]))

# SPDX-License-Identifier: GPL-3.0-only
"""blender --background --factory-startup --python-exit-code 1 --python verify_furnish.py"""
from collections import defaultdict
from itertools import combinations
import json
from mathutils import Vector
import bpy
import numpy as np
from pathlib import Path
import sys

HERE=Path(__file__).resolve().parent
sys.path[:0]=[str(HERE),str(HERE.parent)]
sys.dont_write_bytecode=True
import furnish
from scene import MeshCollector

Z={'qilin-south-33':-2.3729547557,'qilin-south-34':1.0165150822}


def run(sid,site):
    pack=bpy.data.collections.new('check '+sid)
    bpy.context.scene.collection.children.link(pack)
    root=bpy.data.objects.new(sid,None)
    pack.objects.link(root)
    root.location=(*site['xy'],Z[sid])
    root['site']=sid
    root['parcel']=site['pad']
    # Exercise the glass hook on each real shell aperture.
    panes=[]
    for part in site['parts']:
        if part['name'] not in {'高侧玻璃','推拉玻璃'}:
            continue
        q=bpy.data.meshes.new(part['name'])
        q.from_pydata([(x-root.location.x,y-root.location.y,z) for x,y,z in part['verts']],[],part['faces'])
        q.update()
        assert not q.validate()
        ob=bpy.data.objects.new(q.name,q)
        ob['part']=part['name']
        pack.objects.link(ob)
        ob.parent=root
        panes.append(q)
    branches=furnish.build(pack,sid)
    bpy.context.view_layer.update()
    assert len(panes)==2 and all(q.materials[0].name.startswith(furnish.SOURCE+'清玻') for q in panes)
    base=next(o for o in branches.objects if o.parent==root)
    air=sid.endswith('34')
    expected=(876.401,190.700) if air else (891.085,146.079)
    assert (base.matrix_world.translation-Vector((*expected,Z[sid]))).length<.002
    inv=base.matrix_world.inverted()
    meshes=set()
    slots=defaultdict(lambda:defaultdict(list))
    bodies=list(branches.all_objects)
    for ob in bodies:
        if ob.type!='MESH':
            continue
        meshes.add(ob.data)
        assert ob.get('site')==sid
        assert ob.parent==base or ob.parent.parent==base
        text=ob.get('part')
        tag=' '.join((text if ob.parent==base else ob.parent['part']).split()[:4])
        label=text.split()[-1]
        T=inv@ob.matrix_world
        p=np.array([T@Vector(c) for c in ob.bound_box])
        assert np.isfinite(p).all()
        slots[tag][label].append((p.min(axis=0),p.max(axis=0)))
    assert len(slots)==(104 if air else 40)
    sizes=defaultdict(list)
    for tag,room in slots.items():
        def span(a,b):
            return max((a[0]-b[1]).max(),(b[0]-a[1]).max())
        bed,=room['上铺与钢架']
        door,=room['门扇']
        light,=room['顶灯']
        sizes['door-bed'].append(span(door,bed))
        sizes['bed-light'].append(span(bed,light))
        sizes['bed-back'].append((5.039 if air else 5.330)-bed[1][1])
        for drape in room['床帘或蚊帐']:
            sizes['door-drape'].append(span(drape,door))
        for veil in room['窗后软帘']:
            sizes['veil-bed'].append(bed[0][1]-veil[1][1])
            sizes['veil-door'].append(span(door,veil))
            sizes['veil-window'].append(veil[0][1]-1.836)
            for drape in room['床帘或蚊帐']:
                sizes['veil-drape'].append(span(drape,veil))
        for pot in room['窗台盆栽']:
            sizes['pot-window'].append(1.662-pot[1][1])
        for a,b in combinations(room['挂衣'],2):
            sizes['garment-gap'].append(span(a,b))
        if air:
            assert len(room['分体外机'])==len(room['包边进风孔'])==1
    summary={k:round(float(min(v)),5) for k,v in sizes.items()}
    print(sid,summary,flush=True)
    assert min(summary.values())>.0005,summary
    counts=dict(objects=len(bodies),meshCount=len(meshes),
                triangles=sum(sum(len(face.vertices)-2 for face in m.polygons) for m in meshes),
                doors=len(slots),acUnits=branches['ac_count'],
                clothes=sum(len(r['挂衣']) for r in slots.values()),
                lights=sum(o.type=='LIGHT' for o in bodies))
    assert sum(o.get('part','').endswith(' 门扇') for o in bodies)==branches['door_count']
    assert len({o.data for o in bodies if o.get('part','')=='上铺与钢架'})==1
    print(sid,counts,flush=True)
    return meshes,counts


if __name__=='__main__':
    collector=MeshCollector().add('qilin_south')
    records=json.loads((HERE/'status.json').read_text())
    a,ca=run('qilin-south-33',collector.sites['qilin-south-33'])
    b,cb=run('qilin-south-34',collector.sites['qilin-south-34'])
    assert len(a&b)>=11
    union=a|b
    print('BOTH',len(a&b),len(union),sum(len(f.vertices)-2 for m in union for f in m.polygons),flush=True)
    if 'localCheck' in records:
        assert records['localCheck']['furnish']=={'qilin-south-33':ca,'qilin-south-34':cb}

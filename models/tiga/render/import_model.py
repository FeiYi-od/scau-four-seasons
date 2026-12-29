# SPDX-License-Identifier: GPL-3.0-only
import bpy as b, math, os, sys, time, numpy as np, json
from mathutils import Matrix,Vector
from pathlib import Path
out=Path(__file__).resolve().parent
def pp(*a):print(*a,flush=True)
def rig():
    s=b.context.scene
    old=set(b.data.objects)
    b.ops.import_scene.gltf(filepath=str(out.parents[2]/'Wushan-parts'/'tiga'/'迪迦复合型-53米.glb'))
    items={o for o in set(b.data.objects)-old if o.name!='Icosphere'}
    base=b.data.objects.new('53m · alignment',None);s.collection.objects.link(base)
    for o in items:
        if not o.parent:o.parent=base
    s.frame_set(0);b.context.view_layer.update()
    return items,base
def bounds(items):
    deps=b.context.evaluated_depsgraph_get()
    limits=[]
    for src in items:
        if src.type!='MESH':continue
        ob=src.evaluated_get(deps)
        verts=ob.data.vertices
        if not len(verts):continue
        co=np.empty(len(verts)*3,dtype=np.float32);verts.foreach_get('co',co)
        M=np.asarray(ob.matrix_world,dtype=np.float32)
        p=co.reshape(-1,3)@M[:3,:3].T+M[:3,3]
        limits.append((p.min(axis=0),p.max(axis=0)))
        pp(src.name,len(verts),np.round(limits[-1],3))
    return np.min([x[0] for x in limits],axis=0),np.max([x[1] for x in limits],axis=0)
if __name__=='__main__':
    b.ops.wm.read_factory_settings(use_empty=True)
    items,base=rig()
    for obj in items:
        a=obj.animation_data
        pp('OBJ',obj.name,obj.type,obj.parent.name,str(a.action.name if a and a.action else '-'),len(a.nla_tracks) if a else '-')
    for m in b.data.materials:
        pp('MAT',m.name,[n.type for n in m.node_tree.nodes])
    pp('calc',bounds(items))
    pp('actions',[(x.name,tuple(x.frame_range)) for x in b.data.actions][:12])

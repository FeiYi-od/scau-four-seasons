# SPDX-License-Identifier: GPL-3.0-only
"""Only touch planting points or surface vertices confirmed in the new footprint."""
import json
from pathlib import Path
import bpy
import numpy as np
from mathutils import Vector

D=bpy.data
GROUND='五山地貌 · DSM 滤波与场坪修正'


def shop_cut():
    """Local excavation, not a uniform lowering of the building or of the street.
    The old base contains both 2 m vertices and adaptive samples near paths."""
    obj=D.objects[GROUND]
    mesh=obj.data
    if len(mesh.vertices)!=2948489 or not np.allclose(np.array(obj.matrix_world),np.eye(4)):
        raise RuntimeError('Recheck R74.4 ground transform before grading.')
    pts=np.empty((len(mesh.vertices),3),'f')
    mesh.vertices.foreach_get('co',pts.ravel())
    x,y,z=pts.T
    t=np.minimum.reduce([(x-1010.16)/.84,(1029-x)/2.,(y+513.)/2.,(-487.15-y)/1.85])
    deeper=np.minimum.reduce([(x-1025.)/2.,(1033.-x)/2.,(y+511.)/2.,(-487.15-y)/1.85])
    t=np.maximum(t,deeper)
    index=np.flatnonzero((t>0)&(z>-5.25))
    if len(index)<50:
        raise RuntimeError('Unexpected number of ground points at dorm 13')
    t=np.minimum(1.,t[index])
    t=t*t*(3-2*t)
    old=z[index].copy()
    z[index]=old+t*(-5.25-old)
    core=(x>=1011)&(x<=1027)&(y>=-511)&(y<=-489)
    core|=(x>=1027)&(x<=1031)&(y>=-509)&(y<=-489)
    assert np.all(z[core]<=-5.24999)
    assert (x[index]>1010.15).all() and (y[index]<-487.14).all()
    mesh.vertices.foreach_set('co',pts.ravel())
    mesh.update()
    rows=list(zip(index.tolist(),old.tolist()))
    doc=D.texts.new('R78 · 泰山13店前原始高程.json')
    doc.write(json.dumps(rows,separators=(',',':')))
    return {'name':obj.name,'count':len(index),'old':doc.name,
            'maxDrop':float((old-z[index]).max()),'coreMaxZ':float(z[core].max())}


def relocate(keys):
    edits=json.loads((Path(__file__).parent/'plants.json').read_text(encoding='utf8'))
    if 'qilin_south' in keys:
        changes=Path(__file__).parents[1]/'qilin_south/trees.json'
        edits.extend(json.loads(changes.read_text(encoding='utf8')))
    if len(set((n,i) for _,n,i,xy,dest in edits))!=len(edits):
        raise ValueError('Conflicting planting changes')
    log=[]
    touched=set()
    for region,name,ix,expect,dest in edits:
        if region not in keys:
            continue
        obj=D.objects[name]
        world=obj.matrix_world
        if ix<0:
            pos=world.translation.copy()
        else:
            pos=world@obj.data.vertices[ix].co
        if np.linalg.norm(np.array(pos)[:2]-expect)>.065:
            raise RuntimeError(f'Vegetation mismatch {name} {ix}, got {tuple(pos)}')
        if ix<0:
            assert obj.type=='EMPTY' and not obj.parent
            obj.location+=Vector(dest)-pos
        else:
            obj.data.vertices[ix].co=world.inverted()@Vector(dest)
            touched.add(obj.data)
        log.append(dict(name=name,index=ix,old=list(pos),new=dest))
    for mesh in touched:
        mesh.update()
    return log


def live_tree(group,root):
    # Both projects reference the same R74.4 tree geometry.
    from commute import TREE
    source=D.objects.get('母株 全域 · 乔木 1')
    tree=D.objects.new('泰山 13 · 铺面前乔木',source.data if source else D.meshes[TREE])
    tree.parent=root
    tree.location=Vector((1012.109,-502.687,-4.821))-root.location
    tree.rotation_euler=(0,-.088,-1.57)
    tree.scale=(1.41,1.17,1.81)
    group.objects.link(tree)

# SPDX-License-Identifier: GPL-3.0-only
"""Recreate original R67 road shells from the pinned upstream Blender recipe.

blender -b --factory-startup --disable-autoexec --python-exit-code 1 \
  --python scripts/inspection/street_templates.py -- /checkout/src/campus/ride69/road NEW_FOLDER

Leaves the source project alone. Only the geometry declarations of the
verified recipe are evaluated. No scene setup, rendering or world handlers.
"""
import ast
from dataclasses import asdict
from hashlib import sha256
from pathlib import Path
import json
import sys
from types import ModuleType

import bpy
import numpy as np

SHA='55aaf6a11f1911a3ad0b5c80945bd775c3ca06b2f05f922b7855fb5074490638'


def recipe(path):
    code=path.read_bytes()
    if sha256(code).hexdigest()!=SHA:raise ValueError('Review changed distant67.py')
    tree=ast.parse(code)
    declarations=[]
    for node in tree.body:
        if isinstance(node,ast.ClassDef) and node.name=='Parking':break
        if isinstance(node,ast.ImportFrom) and node.module not in ('math','random','dataclasses','mathutils'):
            continue
        if isinstance(node,ast.Import) and any(n.name not in ('bpy','numpy') for n in node.names):continue
        declarations.append(node)
    mod=ModuleType('original_distant67')
    sys.modules[mod.__name__]=mod
    exec(compile(ast.Module(body=declarations,type_ignores=[]),'distant67.py','exec'),mod.__dict__)

    # Tag each block when the original author builds it. This distinguishes
    # side sheet metal, window seals, wheel arches and handles even where
    # one paint is shared. No global Blender operator modifies the recipe.
    class SourceMesh(mod.Mesh):
        def __init__(self):
            super().__init__()
            self.block=[]
            self.layer=[]
            self.serial=0

        def add(self,*args,**kwargs):
            first=len(self.f)
            super().add(*args,**kwargs)
            group=sys._getframe(1)
            while group.f_code.co_name in ('grid','box','rod','oval','lathe'):
                group=group.f_back
            count=len(self.f)-first
            self.layer.extend([group.f_code.co_name]*count)
            self.block.extend([self.serial]*count)
            self.serial+=1

    mod.Mesh=SourceMesh
    return mod


def archive(mesh,labels,ink,mapping):
    mesh.calc_loop_triangles()
    def take(items,key,size,dt):
        values=np.empty(len(items)*size,dtype=dt)
        items.foreach_get(key,values)
        return values.reshape(len(items),size)

    tris=mesh.loop_triangles
    poly=take(tris,'polygon_index',1,'i4').ravel()
    ix=take(tris,'vertices',3,'i4')
    ids=take(tris,'loops',3,'i4')
    normals=take(mesh.corner_normals,'vector',3,'f4')[ids]
    indices=take(tris,'material_index',1,'i4').ravel()
    colors=np.array([mapping[m] for m in mesh.materials],dtype='i2')[indices]
    return dict(p=take(mesh.vertices,'co',3,'f4'),q=ix,n=normals,i=colors,
                part=np.array(labels)[poly],piece=np.array(ink,dtype='i4')[poly])


def extract(src,out):
    if out.exists():raise FileExistsError(out)
    if bpy.data.filepath or not bpy.app.background or '--factory-startup' not in sys.argv:
        raise ValueError('run in a fresh background --factory-startup session only')
    mod=recipe(src/'distant67.py')
    bpy.ops.wm.read_factory_settings(use_empty=True)
    out.mkdir()
    palette=mod.palette()
    rows=[]
    studio=bpy.context.scene
    studio.name='R67 · 原车尺寸对照'
    studio.unit_settings.system='METRIC'
    for index,spec in enumerate(mod.CARS):
        model=mod.Car(spec,palette)
        finishes={**palette,'paint':model.paint}
        tones=[dict(name=key,label=m.name,albedo=list(m.diffuse_color[:3]),
                    roughness=m.roughness,metal=m.metallic) for key,m in finishes.items()]
        mapping={m:j for j,m in enumerate(finishes.values())}
        label=spec.kind
        origin=bpy.data.objects.new(spec.name,None)
        collection=bpy.data.collections.new(spec.name)
        collection.objects.link(origin)
        origin.location.y=index*3.1
        studio.collection.children.link(collection)
        origin['ws_id']='fleet.street.teaching-'+label
        origin['ws_asset']=label
        origin['ws_source']='distant67.py'
        origin['ws_wheelbase_m']=spec.wheelbase
        data={}
        wheels=[]
        for name,g in (('shell',model.g),('inside',model.cabin)):
            ob=mod.link(collection,spec.name+' · '+name,g.finish(spec.name+' · '+name),origin)
            ob['ws_part']=name
            part=archive(ob.data,g.layer,g.block,mapping)
            data.update({name+'_'+k:v for k,v in part.items()})
        wheel=mod.wheel(spec,palette)
        n=len(wheel.polygons)
        wt=archive(wheel,['wheel']*n,[0]*n,mapping)
        data.update({'tyre_'+k:v for k,v in wt.items()})
        for front,x in enumerate(model.wheels):
            for sign in [1,-1]:
                name='wheel'+('F' if front else 'R')+('L' if sign>0 else 'R')
                ob=mod.link(collection,spec.name+' · '+name,wheel,origin)
                ob['ws_part']=name
                ob.location=(x,sign*model.track,spec.radius-.0032)
                ob.rotation_euler.z=0. if sign>0 else np.pi
                wheels.append(dict(name=name,centre=list(ob.location)))
        # Keep cross sections as data for driver packaging and door jambs.
        sections=[]
        for t in model.ts:
            w,belt,top,rail=model.section(t)
            sections.append([float(v) for v in (t*model.half,w,belt,top,rail)])
        counts={role:len(data[role+'_q']) for role in ('shell','inside','tyre')}
        counts['total']=counts['shell']+counts['inside']+4*counts['tyre']
        tag=sha256()
        for k in sorted(data):tag.update(data[k].tobytes())
        rows.append(dict(**asdict(spec),wheelCentres=wheels,palette=tones,parts=counts,
                         geometry=tag.hexdigest(),pillar=model.pillar,breaks=model.breaks,
                         clearance=model.clearance,sections=sections))
        with (out/(label+'.npz')).open('xb') as f:np.savez_compressed(f,**data)
        print(spec.name,counts)
    with (out/'source.json').open('x',encoding='utf-8') as f:
        json.dump(dict(schema=1,recipe='distant67.py',sha256=SHA,vehicles=rows),f,ensure_ascii=False)
    bpy.context.view_layer.update()
    result=bpy.ops.wm.save_as_mainfile(filepath=str((out/'street.blend').resolve()),copy=True,compress=True)
    if 'FINISHED' not in result:raise RuntimeError('cannot save vehicle source comparison')


if __name__=='__main__':
    src,out=map(Path,sys.argv[sys.argv.index('--')+1:])
    extract(src,out)

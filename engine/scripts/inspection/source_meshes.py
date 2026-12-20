# SPDX-License-Identifier: GPL-3.0-only
"""Read the R60.1 architectural authoring mesh library without saving Blender.

Run with blender --background --factory-startup --disable-autoexec --python
scripts/inspection/source_meshes.py -- original.blend terrain74 NEW_FOLDER
All output is offline scratch. World coordinates are Blender east/north/up.
"""
import sys
from pathlib import Path
import json
import hashlib

import bpy
import numpy as np


def select(name, row, move):
    if row[1] != 'MESH':
        return False
    op, _, group = move
    if op != 'Z':
        return False
    if group == '三馆主体':
        return name.startswith(('西馆', '东馆', '主馆'))
    if group == '西南门':
        return name.endswith('值班室')
    if group == '总馆':
        return '｜' in name
    if group in ('芷园','数信','教四东实'):
        return (row[12]>=24 and not any(t in name for t in (
            '树','乔木','竹丛','盆景','植株','绿植','叶片','苗圃','花盆','藤架','盆栽','灌丛')))
    return group in ('建筑基座','图书馆后座','理学院旧址','红满堂','天文台',
                     '农学馆','农林化学馆','教五','老宿舍北台 · 图4-9',
                     '农业博物馆','校史馆','经管','教三','三角市','棕榈庭主楼') or (
                     any(c.startswith('棕榈庭 · E座') for c in row[0]))


def digest(file):
    h = hashlib.sha256()
    with file.open('rb') as f:
        while data := f.read(8<<20):
            h.update(data)
    return h.hexdigest()


def extract(blend,terrain,folder):
    folder.mkdir()
    anchors = json.loads((terrain/'anchors.json').read_bytes())
    moves = json.loads((terrain/'model/moves.json').read_bytes())
    keys = sorted(n for n, obj in anchors.items() if select(n,obj,moves[n]))
    print('selected',len(keys),flush=True)
    with bpy.data.libraries.load(str(blend.resolve()),link=True) as (source,target):
        absent = set(keys)-set(source.objects)
        if absent:
            raise ValueError('Missing objects '+str(sorted(absent)[:10]))
        target.objects=keys[:]
    for obj in target.objects:
        bpy.context.scene.collection.objects.link(obj)
    bpy.context.view_layer.update()
    meshes,objects = {},{}
    count,total,misaligned = 0,0,[]
    with (folder/'vertices.f32').open('xb') as vertices, (folder/'faces.u32').open('xb') as faces:
        for ob in target.objects:
            name = ob.name
            mesh = ob.data
            if mesh.name not in meshes:
                p = np.empty((len(mesh.vertices),3),'f')
                mesh.vertices.foreach_get('co',p.ravel())
                tri = np.empty((len(mesh.loop_triangles),3),'i')
                mesh.loop_triangles.foreach_get('vertices',tri.ravel())
                mat = np.empty((len(tri),1),'i')
                mesh.loop_triangles.foreach_get('material_index',mat.ravel())
                key = hashlib.sha256(p.tobytes()+tri.tobytes()+mat.tobytes()).hexdigest()
                meshes[mesh.name] = dict(hash=key,vertices=[count,len(p)],faces=[total,len(tri)],
                                         materials=[x.name if x else None for x in mesh.materials])
                p.astype('<f4').tofile(vertices)
                np.column_stack([tri,mat]).astype('<u4').tofile(faces)
                count+=len(p)
                total+=len(tri)
            M = np.asarray(ob.matrix_world)
            box = np.asarray(ob.bound_box)@M[:3,:3].T+M[:3,3]
            bounds = np.r_[box.min(0),box.max(0)]
            err = np.max(abs(bounds-anchors[name][11]))
            # Hidden linked roots may retain identity on Blender's inactive
            # dependency graph. Use the local transform only when an independent
            # 6-coordinate bound and root position both agree.
            if err > .01 and not ob.parent:
                pose = np.asarray(ob.matrix_basis)
                q = np.asarray(ob.bound_box)@pose[:3,:3].T+pose[:3,3]
                test = np.r_[q.min(0),q.max(0)]
                if (np.max(abs(test-anchors[name][11]))<.005 and
                        np.max(abs(pose[:3,3]-anchors[name][10]))<.005):
                    M,bounds,err = pose,test,0.
            if err > .01:
                misaligned.append([name,round(float(err),5)])
            objects[name]=dict(mesh=mesh.name,parent=ob.parent.name if ob.parent else None,
                               transform=M[:3].tolist(),group=anchors[name][0],move=moves[name],
                               rendered=not ob.hide_render,bounds=bounds.round(5).tolist())
    print('instances',len(objects),'meshes',len(meshes),'vertices',count,'triangles',total,
          'other frames',len(misaligned),misaligned[:4],flush=True)
    inputs = {p.name:digest(p) for p in (blend,terrain/'anchors.json',terrain/'model/moves.json')}
    result = dict(schema=1,frame='ENU',inputs=inputs,meshes=meshes,objects=objects,other=misaligned)
    (folder/'index.json').write_text(json.dumps(result,ensure_ascii=False,allow_nan=False))


if __name__ == '__main__':
    extract(*map(Path,sys.argv[sys.argv.index('--')+1:]))

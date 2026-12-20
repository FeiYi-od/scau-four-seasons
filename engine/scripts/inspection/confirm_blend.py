# SPDX-License-Identifier: MIT
"""Recast the reviewed perimeter segments in an already assembled scene.

blender -b Full.blend --disable-autoexec --python-exit-code 1 \
  --python scripts/inspection/confirm_blend.py -- perimeter.json result.json
No operators, no saves. World (east,up,south) and Blender (east,north,Z)
differ by the vertical datum and a rotation about the east axis.
"""
import argparse
import json
from pathlib import Path
import sys

import bpy
from mathutils import Vector
import numpy as np


def main():
    args = argparse.ArgumentParser()
    args.add_argument('source',type=Path)
    args.add_argument('output',type=Path)
    args.add_argument('--scene',help='Assembled scene. Defaults to the scene selected on load')
    args.add_argument('--datum',type=float,default=6.13)
    opts = args.parse_args(sys.argv[sys.argv.index('--')+1:])
    if opts.output.exists():
        raise FileExistsError(opts.output)
    report = json.loads(opts.source.read_bytes())
    if opts.scene:
        bpy.context.window.scene = bpy.data.scenes[opts.scene]
    scene = bpy.context.scene
    dg = bpy.context.evaluated_depsgraph_get()
    objects,boxes = [],[]
    for obj in scene.objects:
        if obj.type!='MESH' or obj.hide_render:
            continue
        mesh = obj.evaluated_get(dg)
        corners = np.array([mesh.matrix_world @ Vector(v) for v in mesh.bound_box])
        boxes.append((corners.min(0),corners.max(0)))
        objects.append(mesh)
    if not objects:
        raise ValueError('No mesh objects in the selected assembly')
    boxes = np.asarray(boxes)

    def point(v):
        return np.array([v[0],-v[2],v[1]+opts.datum])

    def game(v):
        return [round(float(n),5) for n in [v[0],v[2]-opts.datum,-v[1]]]

    def cast(start,end):
        lo,hi = np.minimum(start,end)-.0001,np.maximum(start,end)+.0001
        ids = np.flatnonzero(((boxes[:,0]<=hi)&(boxes[:,1]>=lo)).all(axis=1))
        hits = []
        for idx in ids:
            obj = objects[idx]
            m = obj.matrix_world
            inv = m.inverted_safe()
            a,b = inv@Vector(start),inv@Vector(end)
            ok,p,_,face = obj.ray_cast(a,b-a,distance=(b-a).length,depsgraph=dg)
            if not ok:
                continue
            xyz = m@p
            material = None
            if 0<=face<len(obj.data.polygons):
                n=obj.data.polygons[face].material_index
                if n<len(obj.data.materials):
                    material=obj.data.materials[n]
            hits.append([round(float((xyz-Vector(start)).length),5),obj.name,face,
                         game(xyz),material.name if material else ''])
        return sorted(hits)

    result={'scene':scene.name,'objects':len(scene.objects),'rows':[],
            'assembly':Path(bpy.data.filepath).name,'source':report['source'],'datum':opts.datum}
    for site in report['sites']:
        for seg in site['segments']:
            eye,target = point(seg['eye']),point(seg['target'])
            direction = eye-target
            direction /= np.linalg.norm(direction[:2])
            normal = np.r_[direction[:2],0.]
            if seg['mode']=='above':
                normal *= -1
            gap=cast(target-normal*.65,target+normal*.4)
            sight=cast(eye-.01*direction,target-3*direction)
            inner,outer = target-normal*.05,target+normal*.05
            top,low = np.array([0,0,4.]),np.array([0,0,6.])
            result['rows'].append(dict(site=site['site'],segment=seg,clear=not gap,gap=gap,
                sight=sight,inner=cast(inner+top,inner-low),outer=cast(outer+top,outer-low),
                foot=cast(eye,eye-[0,0,3.2])))
    rows = result['rows']
    print(scene.name,len(scene.objects),'objects',len(rows),'segments',
          sum(r['clear'] for r in rows),'clear',sum(not r['sight'] for r in rows),'clear sight')
    with opts.output.open('x',encoding='utf-8') as out:
        json.dump(result,out,ensure_ascii=False,indent=1)
        out.write('\n')


if __name__=='__main__':
    main()

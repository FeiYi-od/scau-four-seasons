# SPDX-License-Identifier: GPL-3.0-only
"""Reopen and verify R78. Does not save a Blender file or need the source assets."""
import argparse
import json
from pathlib import Path
import sys

import bpy
from mathutils import Vector
from mathutils.bvhtree import BVHTree
import numpy as np

sys.dont_write_bytecode=True
HERE=Path(__file__).resolve().parent
sys.path.insert(0,str(HERE))
from assemble import ROOT, TOUR
from commute import inventory,count

D=bpy.data


def require(condition,reason):
    if not condition:
        raise RuntimeError(reason)


def world_points(o):
    mesh=o.data
    xyz=np.empty((len(mesh.vertices),3),'f')
    mesh.vertices.foreach_get('co',xyz.ravel())
    transform=np.array(o.matrix_world)
    return xyz@transform[:3,:3].T+transform[:3,3]


def cloud(collection):
    # Keep the instanced wheels and stand in their local frame for classification.
    points=[world_points(o)for o in collection.all_objects if o.type=='MESH' and not o.hide_render]
    return np.vstack(points)-np.array(collection.instance_offset)


def surface(sid):
    label={'ts-shop-13':'踏步侧铺石','ts-park-78':'停车区地坪'}[sid]
    parts=[o for o in D.collections[ROOT].all_objects if o.get('site')==sid and o.get('part')==label]
    require(parts,'Missing pavement '+sid)
    vs=[];faces=[]
    for o in parts:
        start=len(vs)
        vs.extend(world_points(o).tolist())
        faces.extend(tuple(i+start for i in f.vertices)for f in o.data.polygons)
    return BVHTree.FromPolygons(vs,faces)


def parked(row,hull,ground):
    # Three independent signed distances to real triangles in the reopened file.
    # Each low point is cast vertically onto the supporting pavement, never the bounding box.
    o=D.objects[row['name']]
    col=o.instance_collection
    require(o.instance_type=='COLLECTION' and col.name==row['origin'],o.name+' lost its source')
    require((o.matrix_world.translation-Vector(row['pos'])).length<.0002,o.name+' moved')
    require(not o.hide_render and o.get('R78_parked')==row['site'],o.name+' not in view')
    low=hull[hull[:,2]<.045]
    xf=np.array(o.matrix_world)
    world=low@xf[:3,:3].T+xf[:3,3]
    masks=[(low[:,0]*s>.284)&(np.abs(low[:,1])<.109)for s in (1,-1)]+[np.abs(low[:,1])>.109]
    result={}
    for label,mask in zip(('wheel_1','wheel_2','stand'),masks):
        distances=[]
        for x,y,z in world[mask]:
            point=ground.ray_cast((x,y,z+.12),(0.,0.,-1.),.44)[0]
            if point is not None:
                distances.append((z-point.z)*1e3)
        require(bool(distances),o.name+' no ground for '+label)
        result[label]=round(float(min(distances)),4)
    print('Support mm',o.name,result,flush=True)
    require(max(map(abs,result.values()))<.6,'Contact check failed '+o.name)
    return result


def verify():
    doc=json.loads(D.texts['R78 · 装配记录.json'].as_string())
    scene=D.scenes[TOUR]
    bpy.context.window.scene=scene
    bpy.context.view_layer.update()
    full=doc['source']=='R74.4'
    sites={item['id']for item in doc['sites']}
    roots={o.get('site'):o for o in D.collections[ROOT].all_objects if o.get('parcel')}
    require(sites==set(roots),'Incomplete building roots')
    # Keep duplicate data from being counted as additional architecture.
    parts=list(D.collections[ROOT].all_objects)
    hidden=[o.name for o in parts if o.hide_render]
    print('Installed',len(sites),'groups',len(parts),'objects',len(hidden),'hidden',hidden[:3],flush=True)
    require(not hidden,'Unexpected hidden R78 objects')
    missing=[im.name for im in D.images if im.users and im.source=='FILE' and
             not im.packed_file and not Path(bpy.path.abspath(im.filepath)).is_file()]
    linked=[lib.name for lib in D.libraries if lib.users]
    loose=[im.name for im in D.images if im.users and im.source=='FILE' and not im.packed_file]
    print('Images',len(D.images),'loose',loose[:6],'missing',missing[:6],'linked libraries',linked,flush=True)
    require(not (missing or linked or loose),'Pack external dependencies first')
    if full:
        for name in doc['changes']['hidden']:
            ob=D.objects[name]
            require(ob.hide_render and ob.hide_viewport,'Old shell overlaps '+name)
        for row in doc['changes']['transplants']:
            ob=D.objects[row['name']]
            pos=ob.matrix_world.translation if row['index']<0 else ob.matrix_world@ob.data.vertices[row['index']].co
            require((Vector(row['new'])-pos).length<.0004,'Vegetation mismatch '+row['name'])
        require(scene.world!=D.scenes['00 · R74.4 五山地形巡看'].world,'Inspection light shared with original')
    markers=sorted(scene.timeline_markers,key=lambda m:m.frame)
    require(len(markers)==len(doc['views']),'Frame index mismatch')
    for (key,spec),mark in zip(doc['views'].items(),markers):
        require(mark.camera.get('R78_view')==key and abs(mark.camera.data.lens-spec[4])<.0001,
                'Marker or lens mismatch '+key)
    test=[1,len(markers),len(markers)//2+1,1]
    for idx in test:
        scene.frame_set(idx)
        obj=markers[idx-1].camera
        require(abs(scene.view_settings.exposure-obj['R78_exposure'])<.001,'Missing exposure key at '+str(idx))
        require(scene.camera==obj,'No bound camera at '+str(idx))
    fleet=inventory()
    contacts={}
    by_site={}
    if 'commute' in doc.get('changes',{}):
        plan=doc['changes']['commute']
        require(count(fleet)==plan['after'],'Visible fleet changed')
        if full:
            require(plan['before']==plan['after']=={'小蓝':115,'小黄':110},'R57 counts differ')
            require(sorted(n for n,row in fleet.items() if row[2])==plan['hidden'],'R57 hidden state')
        changed=[o.name for o in D.objects if o.get('R78_parked')]
        require(set(changed)=={row['name']for row in plan['moved']},'Other R57 moves')
        floor={sid:surface(sid) for sid in {r['site']for r in plan['moved']}}
        meshes={src:cloud(D.collections[src])for src in {r['origin']for r in plan['moved']}}
        for row in plan['moved']:
            by_site.setdefault(row['site'],[]).append(row['name'])
            contacts[row['name']]=parked(row,meshes[row['origin']],floor[row['site']])
    seasons={}
    if full:
        for s in D.scenes:
            found=[n for n in roots if roots[n].name in s.objects]
            if s==scene or '五山地形巡看' in s.name or len(found)==len(sites):
                seasons[s.name]={'sites':len(found),'R57':sum(1 for k,r in fleet.items() if not r[2] and k in s.objects)}
                require(len(found)==len(sites),'Not shared: '+s.name)
        print('Campus scenes',list(seasons),flush=True)
    return {'blender':bpy.app.version_string,'file':Path(D.filepath).name,
            'sites':sorted(sites),'views':{m.camera['R78_view']:m.frame for m in markers},
            'scenes':seasons,'linked':linked,'unpacked':loose,'images':len(D.images),'missing':missing,
            'R57_visible':count(fleet),'R57_relocated':by_site,'distances_mm':contacts,
            'version':doc['source'],'changed_plants':len(doc.get('changes',{}).get('transplants',[]))}


if __name__=='__main__':
    ap=argparse.ArgumentParser()
    ap.add_argument('report',type=Path)
    args=ap.parse_args(sys.argv[sys.argv.index('--')+1:])
    report=verify()
    with args.report.open('x',encoding='utf-8')as f:
        json.dump(report,f,indent=2,ensure_ascii=False)
        f.write('\n')
    print('Verified',args.report)

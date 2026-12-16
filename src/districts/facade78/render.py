# SPDX-License-Identifier: GPL-3.0-only
"""Batch export the inspection marker cameras, with optional local working sets.

Only for background use. The .blend on disk is never updated. For a comparison
use the same shot list and flags on both files, with --baseline on R74.4.
"""
import argparse
import json
from pathlib import Path
import sys
import time

import bpy
import bmesh
from mathutils import Vector
import numpy as np

sys.dont_write_bytecode=True
HERE=Path(__file__).resolve().parent
sys.path.insert(0,str(HERE))
from assemble import ROOT, TOUR, configure


def local_view(scene, frames):
    """Reduce distant instance clouds for street views; retain all R78 changes.
    All changes are limited to the current background Blender process.
    """
    always=('母株','五山地貌','天河 · 空气','湖盆散射','广州 · 外围','湖上风')
    cones=[]
    for _,_,pos,target,lens,_ in frames:
        tx,ty=np.subtract(target[:2],pos[:2])
        length=np.hypot(tx,ty)
        if length<.1:
            raise ValueError('Use uncropped rendering for vertical views')
        cones.append((pos[0],pos[1],float(tx/length),float(ty/length),
                      max(18/lens,.45)+.18,pos[2]))

    def keep(x,y,radius,cloud=False,tall=False):
        aggregate=False
        for px,py,tx,ty,tangent,height in cones:
            dx=x-px
            dy=y-py
            depth=dx*tx+dy*ty
            lateral=abs(dx*ty-dy*tx)
            high=height>32
            margin=radius+max(height*.27,58 if high else 75)
            if tall:
                distance=max(590,3.9*height+325) if high else (580 if cloud else 840)
            else:
                distance=max(428,2.64*height) if high else 267
                if cloud and high:
                    distance=min(distance,383)
            aggregate|=(depth+margin>0)&(lateral<depth*tangent+margin)&(depth<distance+margin)
            if isinstance(aggregate,bool) and aggregate:
                break
        return aggregate

    seen=set()
    custom=set()
    for key in (ROOT,'R78 · 定点机位'):
        if key in bpy.data.collections:
            custom.update(bpy.data.collections[key].all_objects)
    hide=[]
    trimmed=0
    for ob in scene.objects:
        if ob in custom or ob.get('R78_parked') or ob.hide_render or ob.name.startswith(always):
            continue
        if ob.type not in ('MESH','EMPTY','CURVE','FONT','LIGHT'):
            continue
        if ob.type=='LIGHT' and ob.data.type=='SUN':
            continue
        if ob.type=='MESH':
            m=ob.data
            if 0<len(m.polygons)<1200 and not ob.modifiers:
                continue
            if ob.modifiers and not len(m.polygons) and len(m.vertices)>0:
                if m in seen or len(m.edges) or m.users>1:
                    continue
                seen.add(m)
                q=np.empty((len(m.vertices),3),'f')
                m.vertices.foreach_get('co',q.ravel())
                transform=np.asarray(ob.matrix_world)
                xx,yy,_=(q@transform[:3,:3].T+transform[:3,3]).T
                tall=any(tag in ob.name for tag in ('乔木','林缘','flame','棕榈','palm','tree','cypress','林分','冠层','花径'))
                outside=~keep(xx,yy,12,True,tall)
                if outside.all():
                    hide.append(ob)
                elif outside.any():
                    bm=bmesh.new()
                    bm.from_mesh(m)
                    bm.verts.ensure_lookup_table()
                    bmesh.ops.delete(bm,geom=[bm.verts[int(i)] for i in np.nonzero(outside)[0]],context='VERTS')
                    bm.to_mesh(m)
                    bm.free()
                    m.update()
                    trimmed+=int(outside.sum())
                continue
        if ob.type in ('FONT','MESH','CURVE'):
            a=Vector(ob.bound_box[0])
            z=Vector(ob.bound_box[6])
            radius=(ob.matrix_world.to_3x3()@(z-a)).length*.5
            if radius>190 or (radius>14 and '｜' in ob.name and '材' not in ob.name):
                continue
            center=ob.matrix_world@((a+z)*.5)
            tall=radius>4.5
        else:
            center=ob.matrix_world.translation
            radius=26
            tall=True
        if not keep(center.x,center.y,radius,tall=tall):
            hide.append(ob)
    for ob in hide:
        ob.hide_render=True
    bpy.context.view_layer.update()
    print('Background render only: outlying objects',len(hide),'points',trimmed,flush=True)


def select_device(request):
    if request=='CPU':
        return 'CPU'
    prefs=bpy.context.preferences.addons['cycles'].preferences
    candidates=['METAL'] if sys.platform=='darwin' else ['OPTIX','CUDA','HIP','ONEAPI']
    for kind in (candidates if request=='AUTO' else [request]):
        try:
            prefs.compute_device_type=kind
            prefs.refresh_devices()
        except (AttributeError, TypeError, RuntimeError):
            continue
        if any(d.type==kind for d in prefs.devices):
            for dev in prefs.devices:
                dev.use=dev.type==kind
            print('Cycles device',kind,flush=True)
            return 'GPU'
    if request!='AUTO':
        raise RuntimeError('Requested device unavailable: '+request)
    return 'CPU'


def run(args):
    if not bpy.app.background:
        raise ValueError('Run with Blender -b on a fresh process')
    D=bpy.data
    if args.baseline:
        if TOUR in D.scenes or ROOT in D.collections:
            raise ValueError('Expected the original R74.4 file')
        views=json.loads((HERE/'cameras.json').read_text(encoding='utf8'))
        scene=D.scenes['00 · R74.4 五山地形巡看'].copy()
        configure(scene,views)
    else:
        scene=D.scenes[TOUR]
        views=json.loads(D.texts['R78 · 装配记录.json'].as_string())['views']
    bpy.context.window.scene=scene
    bpy.context.view_layer.update()
    shots=args.views.split(',')
    if len(set(shots))!=len(shots) or not set(shots)<=views.keys():
        raise ValueError('Duplicate or unknown camera name: '+str(set(shots)-views.keys()))
    out=args.output.resolve()
    out.mkdir(parents=True,exist_ok=True)
    for name in shots:
        f=out/(name+'.png')
        if f.exists():
            raise FileExistsError('Select an empty folder: '+str(f))
    if args.nearby:
        local_view(scene,[views[k]for k in shots])
    r=scene.render
    c=scene.cycles
    r.engine='CYCLES'
    c.device=select_device(args.device)
    c.samples=args.samples
    c.use_denoising=not args.raw
    c.use_adaptive_sampling=False
    c.use_animated_seed=False
    c.seed=78
    c.max_bounces=9
    c.diffuse_bounces=4
    c.transmission_bounces=7
    c.glossy_bounces=4
    c.volume_bounces=1
    c.transparent_max_bounces=16
    c.sample_clamp_indirect=8.
    r.use_motion_blur=False
    r.use_persistent_data=True
    r.film_transparent=False
    r.use_border=False
    r.use_crop_to_border=False
    r.use_sequencer=False
    r.use_compositing=False
    r.resolution_x=args.size
    r.resolution_y=round(args.size*.625)
    r.resolution_percentage=100
    r.image_settings.file_format='PNG'
    r.image_settings.color_mode='RGB'
    r.image_settings.color_depth='8'
    for key in shots:
        frame=list(views).index(key)+1
        scene.frame_set(frame)
        if not scene.camera or scene.camera.get('R78_view')!=key:
            raise RuntimeError('Marker mismatch: '+key)
        r.filepath=str(out/(key+'.png'))
        print('BEGIN',frame,key,views[key][1],time.ctime(),flush=True)
        started=time.monotonic()
        result=bpy.ops.render.render(write_still=True,scene=scene.name)
        if 'FINISHED' not in result or not Path(r.filepath).is_file():
            raise RuntimeError('No output: '+key)
        print('FINISHED',key,round(time.monotonic()-started,2),flush=True)


if __name__=='__main__':
    ap=argparse.ArgumentParser()
    ap.add_argument('--views',required=True)
    ap.add_argument('--output',type=Path,required=True)
    ap.add_argument('--size',type=int,default=1600)
    ap.add_argument('--samples',type=int,default=32)
    ap.add_argument('--device',default='AUTO')
    ap.add_argument('--raw',action='store_true',help='Disable denoising')
    ap.add_argument('--nearby',action='store_true',help='Skip remote points outside the union of nearby inspection areas')
    ap.add_argument('--baseline',action='store_true',help='Mount the same cameras only, on unmodified R74.4')
    run(ap.parse_args(sys.argv[sys.argv.index('--')+1:]))

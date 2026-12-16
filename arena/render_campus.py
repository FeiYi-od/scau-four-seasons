# SPDX-License-Identifier: GPL-3.0-only
"""Render named full-campus and indoor cameras from a saved HD edition without resaving."""
from pathlib import Path
import bpy
import sys
import argparse
import json
import time
import bmesh
from mathutils import Vector

p = argparse.ArgumentParser()
p.add_argument("--out", type=Path, required=True)
p.add_argument("--frames", default="30,46,23")
p.add_argument("--width", type=int, default=2880)
p.add_argument("--samples", type=int, default=32)
p.add_argument("--cpu", action="store_true")
p.add_argument("--indoor", action="store_true")
p.add_argument("--jpeg", type=int, default=0)
p.add_argument("--skip", action="store_true")
p.add_argument("--near", type=float, metavar="METRES",
               help="Cull distant objects outside the gym site for this render only")
opts=p.parse_args(sys.argv[sys.argv.index("--")+1:])
opts.out.mkdir(exist_ok=True, parents=True)
scene=bpy.data.scenes["00 · 五山综合体育馆内景" if opts.indoor else "00 · R74 五山地形巡看"]
bpy.context.window.scene=scene
if opts.near is not None:
    assert not opts.indoor and opts.near>0
    hidden=[]
    trim=[]
    lo,hi=-70-opts.near,316+opts.near
    south,north=-597-opts.near,-499+opts.near
    print("Selecting local objects",flush=True)
    for ob in list(scene.objects):
        if ob.hide_render or ob.type not in {"MESH","CURVE","FONT","EMPTY","SURFACE"}:
            continue
        box=[ob.matrix_world@Vector(p) for p in ob.bound_box]
        if (all(p.x<lo for p in box) or all(p.x>hi for p in box) or
                all(p.y<south for p in box) or all(p.y>north for p in box)):
            hidden.append(ob)
        elif (ob.type=="MESH" and not ob.data.polygons and len(ob.data.vertices)>100 and
              any(m.type=="NODES" for m in ob.modifiers) and not ob.name.startswith("阵列 / ")):
            trim.append(ob)
    print("Hiding",len(hidden),"trimming",len(trim),flush=True)
    # A transient render process never saves the file. Batch removal avoids
    # thousands of full dependency-graph invalidations from hide_render.
    bpy.data.batch_remove(ids=hidden)
    print("Trim plant scatter",flush=True)
    for ob in trim:
        if ob.data.users>1:
            ob.data=ob.data.copy()
        mesh=bmesh.new()
        mesh.from_mesh(ob.data)
        outside=[]
        for vert in mesh.verts:
            p=ob.matrix_world@vert.co
            if p.x<lo or p.x>hi or p.y<south or p.y>north:
                outside.append(vert)
        if outside:
            bmesh.ops.delete(mesh,geom=outside,context="VERTS")
            mesh.to_mesh(ob.data)
        mesh.free()
    print("Local render, culled",len(hidden),"objects",flush=True)
scene.render.engine="CYCLES"
scene.cycles.samples=opts.samples
scene.cycles.use_denoising=True
scene.cycles.max_bounces=5
scene.cycles.device="CPU"
if not opts.cpu:
    prefs=bpy.context.preferences.addons["cycles"].preferences
    for api in ("OPTIX","CUDA","METAL","HIP"):
        try:
            prefs.compute_device_type=api
            prefs.refresh_devices()
            if not any(d.type==api for d in prefs.devices):
                continue
            for d in prefs.devices:
                d.use=d.type==api
            scene.cycles.device="GPU"
            print("GPU",api,flush=True)
            break
        except (TypeError,RuntimeError):
            pass
scene.render.resolution_x=opts.width
scene.render.resolution_y=round(opts.width*9/16)
scene.render.resolution_percentage=100
scene.render.image_settings.file_format="JPEG" if opts.jpeg else "PNG"
scene.render.image_settings.color_mode="RGB"
if opts.jpeg:
    scene.render.image_settings.quality=opts.jpeg
scene.render.use_persistent_data=True
scene.render.film_transparent=False
scene.render.use_border=False
scene.render.use_sequencer=False
scene.render.use_compositing=False
scene.render.use_motion_blur=False
out={}
for f in map(int,opts.frames.split(",")):
    scene.frame_set(f)
    cam=scene.camera
    label=cam.name
    stamp=time.time()
    key=("room-" if opts.indoor else "campus-")+str(f).zfill(2)
    target=(opts.out/(key+(".jpg" if opts.jpeg else ".png"))).resolve()
    if opts.skip and target.exists():
        print("SKIP",key,flush=True)
        continue
    scene.render.filepath=str(target)
    print("Rendering",key,label,"...",flush=True)
    bpy.ops.render.render(write_still=True)
    out[key]=dict(frame=f,name=label,width=opts.width,source=bpy.data.filepath,near=opts.near,
                  seconds=round(time.time()-stamp,3),bytes=target.stat().st_size)
    print(out[key],flush=True)
(opts.out/("index-"+("indoor" if opts.indoor else "campus")+".json")).write_text(
    json.dumps(out,ensure_ascii=False,indent=2),encoding="utf-8")
print("RENDER_OK",flush=True)

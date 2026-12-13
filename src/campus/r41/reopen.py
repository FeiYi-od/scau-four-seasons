# SPDX-License-Identifier: GPL-3.0-only
"""Reopen a self-contained R41 campus, verify the model, then photograph real frames from it.
Blender -b FILE.blend --python-exit-code 1 -P r41/reopen.py -- folder 1920 18 G7 T7 ...
"""
import bpy,sys,json,os
from pathlib import Path
from mathutils import Vector
here=Path(__file__).resolve().parent
sys.path.insert(0,str(here))
import edition, scene41
s=bpy.data.scenes['00 · 教三到绿榕园 · 机位复核']
print('OPEN',bpy.context.scene.name,flush=True)
assert not bpy.data.libraries
media=[i for i in bpy.data.images if i.source in ('FILE','SEQUENCE','MOVIE') and i.filepath]+[f for f in bpy.data.fonts if f.filepath not in ('','<builtin>')]
failed=[i.name for i in media if not i.packed_file]
print('EXTERNAL',len(media),'missing',failed,flush=True);assert not failed
for sc in bpy.data.scenes:
 groups={c.name:len(c.all_objects) for c in sc.collection.children if c.name.startswith('R41 · ')}
 print(sc.name,len(sc.objects),'markers',len(sc.timeline_markers),groups,flush=True)
 assert len(groups)==5 and min(groups.values())>1
 for col in groups:
  assert bpy.data.collections[col]==sc.collection.children[col]
print('RETIRED',len([o for o in bpy.data.objects if o.get('R41替换保留')]),flush=True)
assert all(o.hide_render and o.hide_viewport for o in bpy.data.objects if o.get('R41替换保留'))
if bpy.context.window:bpy.context.window.scene=s
for i,k in enumerate(edition.views,60):
 s.frame_set(i);cam=bpy.data.objects['R41 · '+k]
 print('CAM',i,s.camera.name,round(s.view_settings.exposure,3),cam.name,flush=True)
 assert s.camera==cam
print('VERIFICATION OK',flush=True)
if '--' in sys.argv:
 folder,width,spp,*keys=sys.argv[sys.argv.index('--')+1:]
 if keys:
  s.animation_data_clear()
  scene41.shoot(s,folder,keys,int(width),int(spp))

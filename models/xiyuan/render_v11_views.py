# SPDX-License-Identifier: MIT
"""Render selected views directly from the packed V11, preserving the working file."""
import sys, os, bpy
from pathlib import Path
dest=Path(__file__).resolve().parent/'output'/'v11'
dest.mkdir(exist_ok=True)
scene=bpy.context.scene
assert scene.get('XY_asset_source')
pref=bpy.context.preferences.addons['cycles'].preferences
pref.compute_device_type=os.getenv('BACKEND','OPTIX');pref.refresh_devices()
for dev in pref.devices:dev.use=dev.type==pref.compute_device_type
scene.cycles.device='GPU' if any(d.use for d in pref.devices) else 'CPU'
scene.cycles.samples=int(os.getenv('SAMPLES','32'))
scene.cycles.adaptive_threshold=.018
scene.render.use_persistent_data=True
scene.render.resolution_x=int(os.getenv('W','1840'))
markers={m.camera.name:m.frame for m in scene.timeline_markers if m.camera}
for key in (sys.argv[sys.argv.index('--')+1:] or markers.keys()):
    scene.frame_set(markers[key])
    assert scene.camera.name==key
    aspect={'tower':1.19,'stair':.914,'dining':.75,'tray':.83}.get(key,.68)
    scene.render.resolution_y=int(scene.render.resolution_x*aspect)
    scene.render.filepath=str(dest/(key+'.png'))
    print('CAMERA',key,scene.frame_current,scene.view_settings.exposure,flush=True)
    bpy.ops.render.render(write_still=True)

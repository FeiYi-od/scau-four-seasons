# SPDX-License-Identifier: GPL-3.0-only
"""Native UHD-2 studio views. Blender 5.2 -b --python-exit-code 1 -P render8k.py [-- F-16C UH-1H Z-20].
Opens the published sources read-only. OptiX is intentionally required.
"""
import time, sys, struct
from pathlib import Path
import bpy, numpy as np
from mathutils import Vector
src=Path(__file__).resolve().parent
sys.path.insert(0,str(src))
import studio

# location, aim, main rotor azimuth (for a parked aircraft), horizontal and vertical fill
views={
    'F-16C':((16.9,24.7,11.45),(.04,0,2.25),None,.877,.797),
    'UH-1H':((13.1,-24.2,9.42),(-.85,0,2.41),.193,.871,.804),
    'Z-20':((18.2,-24.1,11.97),(-1.15,0,2.63),.69,.856,.815),
}

def compose(sc,id):
    p,target,az,fw,fh=views[id]
    if az is not None:
        rotor=bpy.data.objects['MainRotor']
        # Blender evaluates animated transforms again on render. Remove the
        # driving action for this in-memory parked pose only.
        # Huey keeps its frame-one keyed rotor pose at render time.
        if id=='Z-20':rotor.animation_data_clear()
        rotor.rotation_euler.z=az
    else:
        assert bpy.data.objects.get('F16_PortFairing')
        bpy.data.objects['Ribbon'].data.energy=3200
        bpy.data.objects['Front'].data.energy=560
    camera=sc.camera
    camera.location=p
    camera.rotation_euler=(Vector(target)-camera.location).to_track_quat('-Z','Y').to_euler()
    camera.data.lens=60
    bpy.context.view_layer.update()
    # Fit the real projected geometry, including pitot tubes and blade tips.
    sheets=[]
    for ob in sc.objects:
        if ob.type!='MESH' or ob.hide_render or ob.name=='Apron':continue
        v=np.empty((len(ob.data.vertices),3),'f')
        if len(v):
            ob.data.vertices.foreach_get('co',v.ravel())
            m=np.array(camera.matrix_world.inverted()@ob.matrix_world,dtype='f')
            sheets.append(v@m[:3,:3].T+m[:3,3])
    xyz=np.vstack(sheets)
    assert np.max(xyz[:,2])<0
    xy=xyz[:,:2]/(-xyz[:,2:])
    lo=xy.min(0);hi=xy.max(0)
    span=hi-lo
    ratio=16/9
    scale=min(fw/span[0],fh/(span[1]*ratio))
    camera.data.lens=float(scale*camera.data.sensor_width)
    cx,cy=(lo+hi)*scale*.5
    camera.data.shift_x=float(cx)
    camera.data.shift_y=float(cy-.008)
    print(id,'lens',camera.data.lens,'fill',span[0]*scale,span[1]*scale*ratio,flush=True)

def render(id):
    start=time.monotonic()
    path=src.parent/'build'/(id+'_8K.png')
    bpy.ops.wm.open_mainfile(filepath=str(src.parent/'build'/(id+'.blend')))
    scene=bpy.context.scene
    studio.configure(scene,7680,128)
    devices=bpy.context.preferences.addons['cycles'].preferences.devices
    assert any(d.use and d.type=='OPTIX' for d in devices)
    compose(scene,id)
    c=scene.cycles
    c.use_adaptive_sampling=True
    c.adaptive_min_samples=12
    c.adaptive_threshold=.009
    c.use_auto_tile=True
    c.tile_size=2560
    c.denoiser='OPENIMAGEDENOISE'
    c.denoising_input_passes='RGB_ALBEDO_NORMAL'
    c.denoising_prefilter='ACCURATE'
    c.denoising_quality='HIGH'
    c.denoising_use_gpu=True
    scene.render.image_settings.compression=14
    assert (scene.render.resolution_x,scene.render.resolution_y,scene.render.resolution_percentage)==(7680,4320,100)
    studio.render(scene,path)
    with path.open('rb') as f:
        h=f.read(26)
        assert h[:8]==b'\x89PNG\r\n\x1a\n'
        assert struct.unpack_from('>IIBB',h,16)==(7680,4320,16,2)
    print('Native 8K',id,path.stat().st_size,'bytes',round(time.monotonic()-start,2),'s',flush=True)

if __name__=='__main__':
    ids=sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else list(views)
    for id in ids:
        assert id in views
        render(id)

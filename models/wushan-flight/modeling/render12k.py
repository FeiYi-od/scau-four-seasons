# SPDX-License-Identifier: GPL-3.0-only
"""Native 11520x6480 RGB16. Blender -b --python-exit-code 1 -P render12k.py [-- Z-20 UH-1H F-16C].
Reuse 8K camera, lights and surface materials. Render files only, no .blend writes.
"""
import bpy, time, sys, struct, zlib
from pathlib import Path
src=Path(__file__).resolve().parent
sys.path.insert(0,str(src))
import render8k, studio

def verify(path):
    with path.open('rb') as f:
        assert f.read(8)==b'\x89PNG\r\n\x1a\n'
        count=0
        while True:
            length,tag=struct.unpack('>I4s',f.read(8))
            data=f.read(length)
            assert zlib.crc32(data,zlib.crc32(tag))==struct.unpack('>I',f.read(4))[0]
            if tag==b'IHDR':assert struct.unpack_from('>IIBB',data)==(11520,6480,16,2)
            if tag==b'IDAT':count+=length
            if tag==b'IEND':break
        assert not f.read(1) and count>0

def render(id):
    start=time.monotonic()
    out=src.parent/'build'/(id+'_12K.png')
    bpy.ops.wm.open_mainfile(filepath=str(src.parent/'build'/(id+'.blend')))
    scene=bpy.context.scene
    studio.configure(scene,11520,128)
    devices=bpy.context.preferences.addons['cycles'].preferences.devices
    assert any(d.use and d.type=='OPTIX' for d in devices)
    render8k.compose(scene,id)
    c=scene.cycles
    c.use_adaptive_sampling=True
    c.adaptive_min_samples=12
    c.adaptive_threshold=.009
    c.use_auto_tile=True
    c.tile_size=1920
    c.denoiser='OPENIMAGEDENOISE'
    c.denoising_input_passes='RGB_ALBEDO_NORMAL'
    c.denoising_prefilter='ACCURATE'
    c.denoising_quality='HIGH'
    # Stream tiles on the GPU. Keep full-frame OIDN working buffers in RAM
    # when the 16 GB card is sharing memory with other Blender processes.
    c.denoising_use_gpu=False
    scene.render.image_settings.compression=14
    assert (scene.render.resolution_x,scene.render.resolution_y,scene.render.resolution_percentage)==(11520,6480,100)
    studio.render(scene,out)
    verify(out)
    print('Native 12K RGB16, CRC passed',id,out.stat().st_size,'bytes',round(time.monotonic()-start,2),'s',flush=True)

if __name__=='__main__':
    ids=sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else ('Z-20','UH-1H','F-16C')
    for id in ids:
        assert id in render8k.views
        render(id)

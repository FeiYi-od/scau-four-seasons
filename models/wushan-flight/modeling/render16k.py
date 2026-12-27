# SPDX-License-Identifier: GPL-3.0-only
"""Blender 5.2 -b -t 10 --python-exit-code 1 -P render16k.py
Render the parked Z-20 at full 16K. Tile borders share the full sensor projection.
FFmpeg decodes native 16-bit rows only, with no scaling or colour conversion.
"""
import sys, time, struct, zlib, subprocess, os, ctypes, json, hashlib
from pathlib import Path
import bpy, numpy as np
src=Path(__file__).resolve().parent
sys.path.insert(0,str(src))
import render8k, studio
W,H=15360,8640
NX,NY=4,4
TW,TH=W//NX,H//NY
HALO=96
work=src/'tiles16k'
work.mkdir(exist_ok=True)
out=src.parent/'build'/'Z-20_16K.png'
begin=time.monotonic()
logfile=work/'render.log'
def log(*args):
    line=' '.join(map(str,[time.strftime('%H:%M:%S'),int(time.monotonic()-begin),'s',*args]))
    print(line,flush=True)
    with logfile.open('a',encoding='utf-8') as f:f.write(line+'\n')

def chunks(path):
    with path.open('rb') as f:
        assert f.read(8)==b'\x89PNG\r\n\x1a\n'
        while True:
            size,tag=struct.unpack('>I4s',f.read(8))
            data=f.read(size)
            assert zlib.crc32(data,zlib.crc32(tag))==struct.unpack('>I',f.read(4))[0]
            yield tag,data
            if tag==b'IEND':break
        assert not f.read(1)

def verify(path,w,h):
    size=total=0
    for tag,data in chunks(path):
        if tag==b'IHDR':
            assert struct.unpack('>IIBBBBB',data)==(w,h,16,2,0,0,0)
            size+=1
        if tag==b'IDAT':total+=len(data)
    assert size==1 and total>0

def free():
    mem=(ctypes.c_ulonglong*8)()
    mem[0]=64
    assert ctypes.windll.kernel32.GlobalMemoryStatusEx(ctypes.byref(mem))
    gpu=int(subprocess.check_output(['nvidia-smi','--query-gpu=memory.free','--format=csv,noheader,nounits'],creationflags=0x08000000).splitlines()[0])
    return gpu,min(mem[2],mem[4])//1048576

def bounds(i,j):
    x0=max(0,i*TW-HALO);x1=min(W,(i+1)*TW+HALO)
    y0=max(0,j*TH-HALO);y1=min(H,(j+1)*TH+HALO)
    return x0,y0,x1,y1

def path(i,j):return work/f'z20-{i}-{j}.png'

def paint(scene,i,j):
    x0,y0,x1,y1=bounds(i,j)
    dest=path(i,j)
    if dest.exists():
        try:
            verify(dest,x1-x0,y1-y0)
            log('resuming, tile valid',i,j)
            return
        except Exception:pass
    while True:
        gpu,ram=free()
        if gpu>=3280 and ram>=3900:break
        log('waiting for headroom: free MiB GPU / RAM',gpu,ram)
        time.sleep(7)
    r=scene.render
    # Cycles crops to an integer pixel region via floor. A quarter-pixel
    # guard on the RNA border value prevents underflow for repeating fractions.
    r.border_min_x=max(0,(x0+.25)/W)
    r.border_max_x=min(1,(x1+.25)/W)
    r.border_min_y=max(0,(H-y1+.25)/H)
    r.border_max_y=min(1,(H-y0+.25)/H)
    scene.cycles.denoising_use_gpu=gpu>=4450
    log('tile',i,j,'full sensor region',x0,y0,x1,y1,'MiB GPU / RAM',gpu,ram,'OIDN gpu',scene.cycles.denoising_use_gpu)
    studio.render(scene,dest)
    verify(dest,x1-x0,y1-y0)
    log('CRC passed',i,j,dest.stat().st_size)

def writechunk(f,tag,data):
    f.write(struct.pack('>I',len(data))+tag)
    f.write(data)
    f.write(struct.pack('>I',zlib.crc32(data,zlib.crc32(tag))))

def assemble():
    temp=work/'master.png'
    with temp.open('wb') as f:
        f.write(b'\x89PNG\r\n\x1a\n')
        writechunk(f,b'IHDR',struct.pack('>IIBBBBB',W,H,16,2,0,0,0))
        for tag,data in chunks(path(0,0)):
            if tag in (b'gAMA',b'cHRM',b'sRGB',b'iCCP',b'pHYs'):writechunk(f,tag,data)
        enc=zlib.compressobj(1)
        strip=np.empty((TH,W,3),dtype='>u2')
        for j in range(NY):
            for i in range(NX):
                x0,y0,x1,y1=bounds(i,j)
                raw=subprocess.check_output(['ffmpeg','-v','error','-threads','2','-i',str(path(i,j)),
                    '-f','rawvideo','-pix_fmt','rgb48be','-frames:v','1','pipe:1'],creationflags=0x08000000)
                arr=np.frombuffer(raw,dtype='>u2').reshape(y1-y0,x1-x0,3)
                l=i*TW-x0;t=j*TH-y0
                strip[:,i*TW:(i+1)*TW,:]=arr[t:t+TH,l:l+TW,:]
                del arr,raw
            # Bytewise PNG Sub filter. No colour quantisation or resampling.
            for r in strip:
                v=r.view('u1').reshape(-1)
                x=v.copy()
                x[6:]-=v[:-6]
                data=enc.compress(b'\1'+x.tobytes())
                if data:writechunk(f,b'IDAT',data)
            log('stitched native rows',j*TH,(j+1)*TH)
        writechunk(f,b'IDAT',enc.flush())
        writechunk(f,b'IEND',b'')
    verify(temp,W,H)
    os.replace(temp,out)
    log('Native 16K RGB16, CRC passed',out.name,out.stat().st_size,'bytes')

def main():
    log('START native 15360 x 8640 RGB16, 256 max samples, 96 pixel overlap on each edge')
    orig=src.parent/'build'/'Z-20.blend'
    fingerprint=hashlib.sha256(orig.read_bytes()+(src/'render8k.py').read_bytes()+b'z16-1').hexdigest()
    key=work/'fingerprint.txt'
    if key.exists() and key.read_text()!=fingerprint:raise RuntimeError('Inputs changed. Archive existing tiles16k before starting a new set.')
    key.write_text(fingerprint)
    bpy.ops.wm.open_mainfile(filepath=str(orig))
    sc=bpy.context.scene
    studio.configure(sc,W,256)
    assert any(d.use and d.type=='OPTIX' for d in bpy.context.preferences.addons['cycles'].preferences.devices)
    render8k.compose(sc,'Z-20')
    sc.render.use_border=True
    sc.render.use_crop_to_border=True
    sc.render.image_settings.compression=12
    sc.render.use_persistent_data=False
    c=sc.cycles
    c.use_adaptive_sampling=True
    c.adaptive_min_samples=16
    c.adaptive_threshold=.007
    c.use_auto_tile=True
    c.tile_size=2048
    c.denoiser='OPENIMAGEDENOISE'
    c.denoising_input_passes='RGB_ALBEDO_NORMAL'
    c.denoising_prefilter='ACCURATE'
    c.denoising_quality='HIGH'
    assert (sc.render.resolution_x,sc.render.resolution_y,sc.render.resolution_percentage)==(W,H,100)
    for j in range(NY):
        for i in range(NX):paint(sc,i,j)
    assemble()
if __name__=='__main__':main()

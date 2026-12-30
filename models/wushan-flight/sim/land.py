# SPDX-License-Identifier: MIT
"""Make a compact flyover mesh from an existing local Wushan atlas."""
import json,sys,struct,gzip,hashlib
from pathlib import Path
import numpy as np
from installed import installed, replacements, flyover, verified
here=Path(__file__).resolve().parent
repo=Path(sys.argv[1])
def read(p):return (repo/p).read_bytes()
def parts(b):
    n=int.from_bytes(b[:4],'little')
    return json.loads(b[4:4+n]),memoryview(b)[4+n:]
def lowhigh(b,n):
    lo,hi=np.frombuffer(b,'u1',n*2).reshape(2,-1)
    return (lo.astype('i2')+(hi.astype('i2')<<8))
atlas=json.loads(read('content/campus/atlas.json'))
contact=atlas['contact']
s,surface=parts(verified(repo/'public'/contact['path'],contact['sha256']))
w=s['width']//s['step']+1;h=s['height']//s['step']+1
assert (w,h,s['x'],s['z'])==(1601,993,-1600,-1152)
ground=lowhigh(surface,w*h).reshape(h,w).cumsum(1,dtype='i2')
n=s['trees']
start=2*w*h+(w*h+7)//8+((w-1)*(h-1)+7)//8
trees=np.stack([lowhigh(surface[start+2*n*i:],n) for i in range(6)],axis=1)
print('terrain',ground.min(),ground.max(),'trees',trees.shape,trees.min(0),trees.max(0))
def raw(p):
    path=repo/'public'/p['path']
    b=path.read_bytes() if path.exists() else b''.join(a.read_bytes() for a in sorted(path.parent.glob(path.stem+'.[0-9][0-9][0-9].wsp')))
    assert hashlib.sha256(b).hexdigest()==p['sha256']
    return b
g=atlas['geometry'];source=g.get('storage')
if source:
    volumes=[raw(source[key]) for key in ['base','revision']]
    buf=b''.join(volumes[i][pos:pos+n] for i,pos,n in source['spans'])
else: buf=raw(g)
assert hashlib.sha256(buf).hexdigest()==g['sha256']
header,data=parts(buf)
offset=0
layer,models=installed(repo,atlas)
cuts=replacements(layer,trees)
buildings=[];colors=[];retired=0
for lvl,tx,tz,faces,x0,y0,z0,x1,y1,z1,length,digest in header['pages']:
    blob=data[offset:offset+length];offset+=length
    if lvl>1: continue
    chunks,b=parts(gzip.decompress(blob));at=0
    for chunk,(count,x,y,z,step,material) in enumerate(chunks):
        p=b[at:];at+=count*(27 if material>=2 else 22)
        if material!=0:continue
        q=np.frombuffer(p,'u1',count*18).reshape(9,2,count).astype('i2')
        v=(q[:,0]+(q[:,1]<<8)).T.reshape(count,3,3)
        v[:,1:,:]+=v[:,0:1,:]
        v=v.astype('f')*step+np.array([x,y,z],'f')
        a=v.mean(1)
        alt=ground[np.clip(np.rint((a[:,2]+1152)/2).astype('i'),0,h-1),np.clip(np.rint((a[:,0]+1600)/2).astype('i'),0,w-1)]*.01
        area=np.linalg.norm(np.cross(v[:,2]-v[:,0],v[:,1]-v[:,0]),axis=1)*.5
        keep=(v[:,:,1].max(1)-alt>1.75)&(area>(1.30 if lvl else .76))&(area<12500)
        for row in cuts.get((digest,chunk),[]):
            if row['faces']!=count:raise ValueError('Invalid campus.five face range')
            for start,size in row['drop']:
                retired+=keep[start:start+size].sum()
                keep[start:start+size]=False
        if keep.sum():
            color=np.frombuffer(p,'u1',count*4,offset=18*count).reshape(4,-1).T
            buildings.append(v[keep]);colors.append(color[keep,:3])
print('retired flyover faces',retired)
for mesh,tint in flyover(layer,models):
    buildings.append(mesh);colors.append(tint)
v=np.concatenate(buildings);rgb=np.concatenate(colors)
print('aerial',len(v),v.min((0,1)),v.max((0,1)),np.percentile(rgb,[10,50,90],axis=0))
# Store triangle coordinates in 10cm precision; repeated byte planes compress well.
record=np.rint(v.reshape(-1,9)*10).astype('i2').view('u1').reshape(-1,18)
packed=np.concatenate([record,rgb],1).T.copy().tobytes()
blocks=[struct.pack('<II',len(trees),len(v)),ground.tobytes(),trees.tobytes(),packed]
(here/'site.bin.gz').write_bytes(gzip.compress(b''.join(blocks),compresslevel=4,mtime=0))
plate=read('public/campus/overflight.bin.gz')
assert parts(gzip.decompress(plate))[0]['geometry']==g['sha256']
(here/'plate.bin.gz').write_bytes(plate)
print('source',g['sha256'],'MiB',round((here/'site.bin.gz').stat().st_size/1048576,2))

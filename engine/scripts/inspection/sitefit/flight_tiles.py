# SPDX-License-Identifier: MIT
"""Group nearby places, crop their shared live geometry and compress independently."""
import numpy as np
from flight_detail import signature
from overflight import read,require,PIXEL,pointer,codec
import sys,gzip,struct,json,ctypes as ct,hashlib,argparse
from pathlib import Path
from PIL import Image,features

def groups(points,margin=102,radius=79):
    # Deterministic even when two contributors reorder the place directory.
    entries=sorted((p['id'],p['p'][0],p['p'][2]) for p in points)
    while entries:
        a=np.array([v[1:] for v in entries])
        d=np.max(abs(a[:,None]-a[None,:]),axis=2)
        owner=np.argmax(np.sum(d<=radius,axis=1))
        pick=d[owner]<=radius
        lo=np.floor((a[pick].min(axis=0)-margin)/4).astype(int)*4
        hi=np.ceil((a[pick].max(axis=0)+margin)/4).astype(int)*4
        yield [*lo.tolist(),*hi.tolist()],[r[0] for r,i in zip(entries,pick) if i]
        entries=[r for r,i in zip(entries,pick) if not i]

def bake(base,job,root,out,only=()):
    card=read(job/'signature.json')
    require(card==signature(base,root),'Changed release or rasterizer')
    x,z,end,last=card['box'];scale=card['scale']
    field=np.memmap(job/'world.field',mode='r',dtype=PIXEL,shape=((last-z)*scale,(end-x)*scale))
    lib=ct.CDLL(str((job/'raster.so').resolve()))
    lib.develop.restype=None
    book=read(base/'fixed.json')
    out.mkdir(exist_ok=True,parents=True)
    listing=[]
    for rect,keys in groups(book['points']):
        if only and not set(only).intersection(keys):continue
        x0,z0,x1,z1=rect
        require(x<=x0<x1<=end and z<=z0<z1<=last,'Edge place outside the complete survey')
        patch=np.ascontiguousarray(field[(z0-z)*scale:(z1-z)*scale,(x0-x)*scale:(x1-x)*scale])
        h,w=patch.shape
        rgb=np.empty((h,w,3),'u1');depth=np.empty((h,w),'u1')
        lib.develop(w,h,ct.c_float(scale),pointer(patch),pointer(rgb),pointer(depth))
        require(features.check('webp'),'Pillow must include WebP')
        # Colour and height are independently filtered. Resolve shade in
        # the browser, keeping daylight / rain settings free to change.
        colour=codec(Image.fromarray(rgb),'WEBP',quality=81,method=4)
        altitude=codec(Image.fromarray(depth).resize((w//4,h//4),Image.Resampling.BILINEAR),'PNG',compress_level=5)
        head=dict(schema=1,geometry=card['geometry'],box=rect,width=w,height=h,albedo=len(colour),
            mime='image/webp',heightBytes=len(altitude),step=4)
        raw=json.dumps(head,separators=(',',':')).encode()
        payload=gzip.compress(struct.pack('<I',len(raw))+raw+colour+altitude,mtime=0)
        name=hashlib.sha256(payload).hexdigest()
        file='sector-'+str(x0)+'-'+str(z0)+'.bin.gz'
        if only:(out/(file+'.webp')).write_bytes(colour)
        (out/file).write_bytes(payload)
        listing.append(dict(file=file,box=rect,places=keys,bytes=len(payload),sha256=name))
        print(len(listing),keys[0],w,h,len(colour),len(altitude),flush=True)
    (out/'regions.json').write_text(json.dumps(dict(schema=1,source=card,tiles=listing),indent=2,sort_keys=True)+'\n')
    print('Regions / places / bytes',len(listing),sum(len(i['places'])for i in listing),sum(i['bytes']for i in listing))

if __name__=='__main__':
    p=argparse.ArgumentParser()
    p.add_argument('base',type=Path)
    p.add_argument('job',type=Path)
    p.add_argument('out',type=Path)
    p.add_argument('--root',type=Path,default=Path('.'))
    p.add_argument('--only',nargs='*',default=[])
    a=p.parse_args()
    bake(a.base,a.job,a.root,a.out,a.only)

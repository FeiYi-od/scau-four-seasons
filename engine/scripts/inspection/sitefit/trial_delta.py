# SPDX-License-Identifier: MIT
"""Compare authoring surveys and, when available, their full-resolution top layers.

Locations use global X,Z and height uses metres, before the transfer image
encoder. Never load an executable, texture URL or script from the survey.
"""
from pathlib import Path
import hashlib
import base64
import gzip
import math

import numpy as np
from PIL import Image

from fixed import read, require
from overflight import PIXEL
from flight_tiles import tile


def overlap(a,b):
    return a[0]<b[2] and b[0]<a[2] and a[1]<b[3] and b[1]<a[3]


def envelope(boxes):
    return [min(b[0] for b in boxes),min(b[1] for b in boxes),
            max(b[2] for b in boxes),max(b[3] for b in boxes)]


def valid(box):
    return (isinstance(box,(list,tuple)) and len(box)==4 and
            all(type(k) in (int,float) and math.isfinite(k) for k in box) and
            box[2]>box[0] and box[3]>box[1])


def bounds(book,args):
    if args.asset:
        sites=[v for v in book['sites'] if v['asset']==args.asset]
        if not sites:return None
        require(all(valid(r.get('bounds')) for r in sites),
                'No signed bounds for '+args.asset+'. Supply --box.')
        return envelope([v['bounds'] for v in sites])
    if args.at:
        rows=[p for p in book['points'] if p['id']==args.at]
        if not rows:return None
        require(len(rows)==1,'Ambiguous anchor '+args.at)
        x,_,z=rows[0]['p']
        return [x-1,z-1,x+1,z+1]
    return args.box


def focus(book,args,old=None):
    # A moved or retired model also leaves a hole at its old location.
    boxes=[bounds(b,args) for b in (old,book) if b is not None]
    boxes=[b for b in boxes if b is not None]
    require(boxes,'Unknown asset or anchor '+str(args.asset or args.at))
    require(all(map(valid,boxes)) and math.isfinite(args.border) and args.border>=0,'Invalid focus or border')
    box=envelope(boxes)
    return [math.floor(box[0]-args.border),math.floor(box[1]-args.border),
            math.ceil(box[2]+args.border),math.ceil(box[3]+args.border)]


def changes(old,book,args,target):
    diff=dict(previous=bounds(old,args),current=bounds(book,args),sites=[],anchors=[])
    for field,keys in [('sites',['asset','bounds','digest','removedFaces','removedContacts','p','yaw']),
                       ('points',['p','support','target'])]:
        def table(b):
            values={m['id']:m for m in b[field]}
            require(len(values)==len(b[field]),'Repeated '+field+' ID')
            return values
        def local(m):
            if not m:return False
            if field=='sites':
                return valid(m.get('bounds')) and overlap(m['bounds'],target)
            x,_,z=m['p']
            return target[0]<=x<=target[2] and target[1]<=z<=target[3]
        left,right=table(old),table(book)
        for key in sorted(left.keys()|right.keys()):
            a,b=left.get(key,{}),right.get(key,{})
            if not (local(a) or local(b)):continue
            delta={k:[a.get(k),b.get(k)] for k in keys if a.get(k)!=b.get(k)}
            if delta:
                status='added' if not a else 'removed' if not b else 'changed'
                diff['sites' if field=='sites' else 'anchors'].append(dict(id=key,status=status,fields=delta))
    return diff


def digest(file):
    h=hashlib.sha256()
    with file.open('rb') as f:
        for data in iter(lambda:f.read(4<<20),b''):h.update(data)
    return h.hexdigest()


def baseline(root,book):
    if (root/'trial.json').is_file():
        stamp=read(root/'trial.json')
        require(stamp.get('trial') and stamp.get('schema')==1,'Invalid prior trial')
        box=stamp['window']
        path=root/'world.field'
    elif (root/'hi/signature.json').is_file():
        stamp=read(root/'hi/signature.json')
        require(stamp.get('schema')==1 and stamp.get('scale')==8,'Different detail resolution')
        box=stamp['box']
        path=root/'hi/world.field'
    else:return None
    require(all(stamp.get(k)==book[k] for k in ('geometry','contact','source')),'Mixed prior survey')
    if not path.is_file():return None
    require(valid(box) and all(type(k) is int for k in box),'Invalid prior frame')
    w,h=8*(box[2]-box[0]),8*(box[3]-box[1])
    require(max(w,h)<=26200 and path.stat().st_size==PIXEL.itemsize*w*h,'Incomplete prior field')
    if 'fieldSHA256' in stamp:
        require(stamp['fieldSHA256']==digest(path),'Changed prior field')
    if 'fixedSHA256' in stamp:
        require(stamp['fixedSHA256']==digest(root/'fixed.json'),'Changed prior survey')
    if 'scale' in stamp:
        require(stamp['models']=={r['asset']:r['sha256'] for r in book['files']},'Mixed prior models')
    return box,np.memmap(path,dtype=PIXEL,mode='r',shape=(h,w))


def crop(field,window,rect,scale):
    x,z=window[:2]
    x0,z0,x1,z1=rect
    require(x<=x0<x1<=window[2] and z<=z0<z1<=window[3],'Crop leaves the sampled grid')
    return field[(z0-z)*scale:(z1-z)*scale,(x0-x)*scale:(x1-x)*scale]


def layer_delta(before,after,rect,step=8):
    """Quantify height changes separately from changed pigments or ownership."""
    require(before.shape==after.shape and before.dtype==after.dtype==PIXEL,'Inconsistent comparison')
    palette=[(0,0,0,0),(255,202,66,235),(210,55,18,255),(0,107,173,255)]
    rgba=Image.new('RGBA',(after.shape[1],after.shape[0]))
    totals=np.zeros(4,dtype=np.int64)
    peak=None
    for j in range(0,after.shape[0],256):
        a,b=before[j:j+256],after[j:j+256]
        dh=b['h']-a['h']
        require(np.isfinite(dh).all(),'Bad height')
        slot=np.any(a['ink']!=b['ink'],axis=2).astype('u1')
        slot[dh>.02]=2
        slot[dh<-.02]=3
        totals+=np.bincount(slot.ravel(),minlength=4)
        rgba.paste(Image.fromarray(np.asarray(palette,'u1')[slot]),(0,j))
        v,u=np.unravel_index(np.argmax(abs(dh)),dh.shape)
        if peak is None or abs(float(dh[v,u]))>abs(peak['delta']):
            peak=dict(x=rect[0]+(int(u)+.5)/step,z=rect[1]+(j+int(v)+.5)/step,
                      before=float(a['h'][v,u]),after=float(b['h'][v,u]),delta=float(dh[v,u]))
    return rgba,dict(box=rect,metresPerPixel=1/step,threshold=.02,
                     samples=dict(zip(['same','surface','raised','lowered'],map(int,totals))),
                     largest=peak if peak and abs(peak['delta'])>.02 else None)


def heights(*layers):
    """Small offline field for the picker. Embed only the visible rectangle."""
    h,w=layers[0].shape
    # Large district reviews keep XZ, imagery and the numerical report,
    # without embedding a second copy of the whole world field.
    if h*w>4_194_304:return ''
    raw=bytearray()
    for plane in layers:
        require(plane.shape==(h,w) and np.isfinite(plane['h']).all(),'Inconsistent height sample')
        raw.extend(np.rint(plane['h'].astype('f8')*1000).astype('<i4').tobytes())
    return base64.b64encode(gzip.compress(raw,compresslevel=6,mtime=0)).decode('ascii')


def compare(out,root,old,book,args,target,plate,window,probe=None):
    diff=changes(old,book,args,target)
    prior=baseline(root,old)
    if prior is None:
        diff['coverage']='no-field'
        return diff
    earlier,field=prior
    if not overlap(earlier,target):
        diff['coverage']='outside'
        return diff
    # When a site has moved past the former trial boundary, compare the
    # true intersection only. Never stretch the previous image to fit.
    rect=[max(a,b) if i<2 else min(a,b) for i,(a,b) in enumerate(zip(earlier,target))]
    before=crop(field,earlier,rect,8)
    after=crop(plate.buf,window,rect,8)
    for label,patch in [('before',before),('after',after)]:
        _,data,_=tile(plate.lib,np.ascontiguousarray(patch),rect,8,book['geometry'])
        (out/(label+'.webp')).write_bytes(data)
    if probe is not None:probe.append(heights(before,after))
    overlay,stats=layer_delta(before,after,rect)
    overlay.save(out/'delta.png',compress_level=7)
    diff.update(stats)
    diff['coverage']='full' if rect==target else 'partial'
    return diff

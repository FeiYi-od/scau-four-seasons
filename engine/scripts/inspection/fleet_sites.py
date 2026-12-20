# SPDX-License-Identifier: MIT
"""Audit native site bicycles before adding their baked slices to the fleet.

The two sources use different conventions. HS is one linked mesh with 16
transforms. JS is one named aggregate of 29 authored shapes which the site
exporter deliberately skips. A name or a two-dimensional mark alone is not
a rendered vehicle.
"""
from pathlib import Path
import math
import numpy as np

from .parts.basis import grid, paint, place
from .parts.scan import classify
from .shells import read, source_frames
from .stock import digest, require, runs

# B1's north parapet is continuous. Rows finish before the two staircores.
# Coordinates are metres in the authored object frame, before site placement.
HS_BAYS = [1.50,6.60,9.25,11.90,14.55,17.20,19.85,
           29.95,32.60,35.25,39.40,42.05,44.70,47.35,50.00,52.65]


def exit_route(layout):
    # Waypoints for headless driver input only. The engine never reads them.
    # Direction describes a line to follow. A gate is an oriented half-plane
    # which must be crossed in order, with no teleportation between them.
    return dict(layout=layout,
                stages=[
                    dict(name='gallery',axis=0,until=61.98,heading=0,line=25.89),
                    dict(name='portico',axis=1,until=16.37,heading=-math.pi/2,line=64),
                    dict(name='court',axis=0,until=30.70,heading=-math.pi,line=14.35),
                    dict(name='turn',axis=0,until=27.20,heading=-math.pi+.92),
                    dict(name='west-exit',axis=0,until=-6.50,heading=-math.pi,line=7.75)])


def site_source(survey, sites, layouts, tag, master):
    table = sites / (tag+'.json')
    arrays = sites / (tag+'.npz')
    layout = layouts / (tag+'.json')
    signature = {file.name:digest(file.read_bytes()) for file in (table,arrays)}
    signature['layouts/'+layout.name] = digest(layout.read_bytes())
    for family in ('site-'+tag, 'site-base'):
        signature[family+'.raw'] = digest((survey/(family+'.raw')).read_bytes())
    records = read(table)
    with np.load(arrays) as data:
        points,colors,kinds = (data[t+str(master)] for t in 'pck')
    require((kinds==0).all(),'Recheck non-opaque units in '+tag)
    return (signature, records, points, colors, read(layout)['placement'], grid(survey,tag))


def check_js(survey,sites,layouts):
    signature,records,p,c,layout,frame = site_source(survey,sites,layouts,'js',7)
    name,_,mesh,mat = records[7]
    require(mesh==7 and name=='西天井_1F_架空单车','Changed court aggregate')
    # The pinned _b3.py uses three calls to parked_bike over 5,17,7
    # stations. Count each original shape, never a new map placement.
    cycles = [i in plain for n,plain in [(5,{0,2,4}),(17,{0,2,5,11,12,14}),(7,{1,2,3,5})]
              for i in range(n)]
    sizes = [5248 if cycle else 6348 for cycle in cycles]
    require(len(p)==sum(sizes),'Changed JS parking source count')
    local,v = place(p,np.asarray(mat),layout)
    status,exact,absent,uncertain,_ = classify(local,v,c,frame)
    require(status=='unanchored' and absent.all() and not exact.any() and not uncertain.any(),
            'Recheck site-js. Previously unused bikes have matching or ambiguous faces.')
    # Each source run must describe *one* independent authored body.
    for body in np.split(v.reshape(len(p),9),np.cumsum(sizes)[:-1]):
        bounds = np.ptp(body.reshape(-1,3),axis=0)
        require(.95<bounds[1]<1.14 and .59<bounds[0]<1.08 and 1.47<bounds[2]<1.9,
                'Unexpected JS body extent')
    return dict(source=name,mesh=mesh,instances=len(sizes),cycle=sum(cycles),moped=len(sizes)-sum(cycles),
                input=len(p),matched=0,reason='omitted by tools/site-geometry/layers.py',sha256=signature)


def pose_hs(v,c,mat,layout):
    # In the authored bicycle() rig the wheel contacts and handlebar point
    # along local +X. Require the front grip to sit ahead of the saddle.
    _,reference = place(np.array([[0,0,0],[1,0,0]]),np.asarray(mat),layout)
    origin,front = reference
    axis = front-origin
    axis /= np.linalg.norm(axis)
    require(abs(axis[1])<1e-5,'Unsupported angled bike axis')
    tires = v[(c==[26,27,29]).all(1)].reshape(-1,3)
    saddle = v[(c==[42,41,41]).all(1)].reshape(-1,3)
    grip = v.reshape(-1,3)
    grip = grip[grip[:,1]>origin[1]+1]
    require(len(grip)>0 and len(saddle)>0 and (grip.mean(0)-saddle.mean(0))@axis>.33,
            'Ambiguous bicycle direction')
    flat = v.reshape(-1,3)-origin
    side = np.array([axis[2],0,-axis[0]])
    width,height,length = np.ptp(flat@side),np.ptp(flat[:,1]),np.ptp(flat@axis)
    require(.48<width<.61 and .92<height<1.1 and 1.5<length<1.79,'Unexpected bicycle envelope')
    bottom = tires[tires[:,1]<tires[:,1].min()+.007]-origin
    ends = bottom@axis
    require(ends.min()<-.4 and ends.max()>.4 and abs(bottom@side).max()<.04,
            'Missing symmetric tyre contacts')
    origin[1] = tires[:,1].min()
    return dict(asset='cycle',p=[round(float(d),6) for d in origin],
                yaw=round(math.atan2(-axis[0],-axis[2]),8),bakedPitch=0,bakedAxis=round(float(origin[1]),6),
                width=round(float(width),5),height=round(float(height),5),length=round(float(length),5))


def recover_hs(survey,sites,layouts):
    signature,records,p,c,layout,frame = site_source(survey,sites,layouts,'hs',67)
    origin,unit = frame[:2]
    require('site-hs' not in read(survey/'kinds.json'),'Recheck HS contacts')
    # Keep the cell and local face number for each unique ordered triangle.
    ids,frames,keys = [],[],[]
    for group,q,o,step,rgb,kind in source_frames(survey,'site-hs'):
        require(np.array_equal(o,origin) and np.array_equal(step,unit),'Changed HS quantization')
        keys.append(paint(q,rgb[:,0],kind))
        ids.append(np.arange(len(q)))
        frames.append(np.full(len(q),int(group),'i4'))
    ids,frames,keys = map(np.concatenate,(ids,frames,keys))
    order = np.argsort(keys)
    ordered = keys[order]
    blocks,profiles = [],{}
    for index,(name,_,mesh,mat) in enumerate(records):
        if mesh!=67:continue
        require(name.startswith('HS_13栋_B1_自行车'),'Unexpected shared bike name')
        art,v = place(p,np.asarray(mat),layout)
        status,exact,_,uncertain,_ = classify(art,v,c,frame)
        require(status=='anchored' and exact.sum()>900 and not uncertain.any(),'Check geometry of '+name)
        wanted = paint(np.rint((v[exact]-origin)/unit),c[exact])
        at = np.searchsorted(ordered,wanted)
        require((at<len(ordered)).all() and (ordered[at]==wanted).all() and
                (np.searchsorted(ordered,wanted,side='right')==at+1).all(),
                'Not uniquely owned in site-hs: '+name)
        indices = order[at]
        spans = []
        for cell in np.unique(frames[indices]):
            for first,count in runs(ids[indices[frames[indices]==cell]]):
                spans.append((int(cell),first,count))
        blocks.append(spans)
        number = int(name.rsplit('.',1)[1]) if '.' in name else 0
        key = f'hs-067-{number+1:02d}'
        require(0<=number<len(HS_BAYS) and key not in profiles,'Missing bay or duplicate linked bicycle')
        # Leave the through lane open. Keep the real B1 datum instead of
        # relocating onto the roof or onto the grade beyond the parapet.
        _,bay = place(np.array([HS_BAYS[number],24.70,-3.58]),np.eye(4),layout)
        parking = dict(bay=[round(float(x),6) for x in bay],range=0,rise=.16,
                       bearing=layout['angle']-math.pi/2+.362)
        profiles[key] = dict(**pose_hs(v,c,mat,layout),
                             origin=dict(site='hs',object=index,name=name,mesh=mesh,input=len(p),parking=parking))
    require(len(profiles)==16,'Recheck HS linked instances')
    return blocks,profiles,dict(instances=len(blocks),input=len(blocks)*len(p),sha256=signature,
                                route=exit_route(layout))


def sites(survey,site_mesh,layouts):
    blocks,profiles,hs = recover_hs(survey,Path(site_mesh),Path(layouts))
    js = check_js(survey,Path(site_mesh),Path(layouts))
    return blocks,profiles,dict(hs=hs,js=js)

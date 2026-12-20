# SPDX-License-Identifier: MIT
"""Recover individual slices of the legacy decimated commuter and moped meshes.

The original life/pond streams have no object table. The reviewed intervals
below are bound to the complete upstream stream digest. Verify each wheel,
the ink, ownership and every ordered face against the current signed pages.
Never reapply old page numbers to a new geometry volume.
"""
from pathlib import Path
from collections import defaultdict
import argparse
import json
import math

import numpy as np

from ..campus import common
from .shells import read
from .stock import signed,raw,require,digest,contact_rows

LIFE = '497d2ef4a03dd167b53b12a99fd3898a237fe24e1a19e2d4843bd0cd96e07c05'
POND = '0248affb9f52477d6e9aac801c765d40c44ac00516cf6af0def3033cb6fa0822'
# Each tuple is (cell, first triangle, count). The pre-sorted web vertex
# stream is by bucket and paint, not by vehicle. Two vehicles share the
# material runs in 45, and one crosses from 45 into 47.
LIFE_ROWS = [
    [(1,50170,2900)],[(9,5327,2899)],[(9,8226,2899)],[(9,11125,2899)],
    [(20,1854,2899)],[(20,4753,2899)],[(20,7652,2898)],[(20,10550,2899)],
    [(22,1840,2899)],[(26,0,2898)],[(26,2898,2898)],[(29,0,2900)],
    [(32,0,2899)],[(44,0,2900)],[(44,2900,2900)],
    [(45,0,1455),(45,1617,375),(45,2369,162),(45,2693,642),(45,3979,12),(45,4003,12),(45,4027,242)],
    [(45,1455,162),(45,1992,377),(45,2531,162),(45,3335,644),(45,3991,12),(45,4015,12),
     (45,4269,402),(45,4851,224),(45,5751,661),(45,7129,238),(45,7613,6)],
    [(45,4671,180),(45,5075,676),(45,6412,717),(45,7367,246),(45,7619,1080)],
    [(45,8699,164),(47,0,2736)],[(47,2736,2900)]
]

# Pond group 1 stores one run per paint. Adjacent bicycles point in
# different directions, so nearest-centroid assignment steals parts from
# one basket and the other tyre. Each row is paint offset + 6 lengths,
# in the same object order as the two pairs of front and tail reflectors.
# Bike 5 has unpainted metal rims, hence the zero in the white run.
POND_INKS = [
    (0,[86,86,86,86,22,88]),(454,[42,30,37,34,32,37]),(666,[270]*6),
    (3798,[136,138,136,136,138,138]),(15439,[92]*6),(17008,[357,359,359,359,359,359]),
    (20310,[2]*6),(32465,[2]*6),(32477,[128,128,128,128,214,128]),
    (40687,[22,22,22,22,0,22]),(40797,[8]*6),
]
POND_ROWS = [[(1,first+sum(lengths[:i]),lengths[i]) for first,lengths in POND_INKS if lengths[i]]
             for i in range(6)]


def targets(tag,survey,blocks,out,profiles,keys=None):
    rows = read(survey/'groups.json')[tag]
    stream = raw(survey,tag)
    counts = [r[0]//3 for r in rows]
    at = np.cumsum([0]+counts)
    mask = np.full(len(stream),-1,'i4')
    indices = defaultdict(int)
    for ordinal,spans in enumerate(blocks):
        anchor = spans[0][0]
        indices[anchor] += 1
        key = keys[ordinal] if keys else f'{tag}-{anchor:03d}-{indices[anchor]:02d}'
        n = len(profiles)
        for cell,first,count in spans:
            start = at[cell]+first
            require(0<=first and first+count<=counts[cell] and count>0 and rows[cell][1]==0,'Invalid cell '+key)
            require((mask[start:start+count]<0).all(),'Overlapping bodies: '+key)
            mask[start:start+count] = n
        profiles.append((key,spans))
    # Match the Float32 decoding and near-arena grade operation exactly.
    active = np.concatenate([mask[at[i]:at[i+1]] for i,r in enumerate(rows) if not r[1]])
    p = np.concatenate([p for p,*_ in common.get_meshes(tag)])[active>=0]
    q = stream[mask>=0]
    require(len(p)==len(q) and (q['kind']==0).all() and (q['rgb']==q['rgb'][:,:1]).all(),
            'Unexpected material or seasonal face in '+tag)
    x,_,z = p.mean(1).T
    crop = common.replaced(x,z)
    cross = np.cross(p[:,1]-p[:,0],p[:,2]-p[:,0])
    keep = (.5*np.sqrt((cross*cross).sum(1))>1e-9)&~crop
    out.append((common.adjust(p),q['rgb'][:,0],mask[mask>=0],keep,crop))
    return mask


def measure(key,p,ink):
    # The tail reflector disambiguates the two ends, even when the pose
    # differs from a later Blender file. Derive the axle pitch and origin
    # from the actual tyre soles, not the mask of a neighbouring building.
    color = lambda rgb: p[(ink==rgb).all(1)].reshape(-1,3)
    rear = color([182,38,24])
    lens = color([216,215,190])
    electric = len(lens)>0
    front = lens if electric else color([113,141,139])
    require(len(rear)>0 and len(front)>0,'Missing directional witnesses: '+key)
    a,b = rear.mean(0)[[0,2]],front.mean(0)[[0,2]]
    ax = b-a
    require(.8 < np.linalg.norm(ax) < 1.25, 'Wrong marker spacing: '+key)
    ax /= np.linalg.norm(ax)
    # Points on either of the two lowest tyre arcs. The tyre colour is
    # also used on grips, pedals and the stand foot, so gate on longitude.
    rubber = color([37,36,34])
    relative = rubber[:,[0,2]]-(a+(b-a)*(.516 if electric else .64))
    dist = relative@ax
    side = relative@[ax[1],-ax[0]]
    hubs = []
    for sign in (1,-1):
        axis = dist*sign>.31
        require(axis.any(),'Missing tyre colour: '+key)
        arc = rubber[axis&(np.abs(side-np.median(side[axis]))<.12)]
        require(len(arc)>20,'Missing tyre: '+key)
        low = arc[:,1].min()
        band = arc[arc[:,1]<low+.015]
        mid = (band.min(0)+band.max(0))*.5
        mid[1] = low
        hubs.append(mid)
    nose,tail = hubs
    d = nose-tail
    wheelbase = np.linalg.norm(d[[0,2]])
    require(.83<wheelbase<1.25,'Bad wheelbase '+key)
    d /= wheelbase
    require(d[[0,2]]@ax>.98,'Axle direction mismatch '+key)
    pos = (nose+tail)*.5
    flat = p.reshape(-1,3)-pos
    width,height,length = [np.ptp(flat[:,[0,2]]@[d[2],-d[0]]),np.ptp(flat[:,1]),np.ptp(flat[:,[0,2]]@d[[0,2]])]
    require(.45<width<.85 and .84<height<1.35 and 1.35<length<1.92,'Wrong envelope '+key)
    return dict(asset='moped' if electric else 'cycle',p=[round(float(x),6) for x in pos],
                yaw=round(math.atan2(-d[0],-d[2]),8),bakedPitch=round(math.atan(d[1]),8),bakedAxis=round(float(pos[1]),6),
                width=round(float(width),5),height=round(float(height),5),length=round(float(length),5))


def build(survey,site_mesh=None,layouts=None):
    atlas = read(Path('content/campus/atlas.json'))
    common.SURVEY = survey
    verify = {'life':LIFE,'pond':POND}
    for tag,expected in verify.items():
        require(digest((survey/(tag+'.raw')).read_bytes())==expected,'Review changed geometry: '+tag)
    sources,profiles = [],[]
    owners = targets('life',survey,LIFE_ROWS,sources,profiles)
    contacts,obstacles,checks = contact_rows(survey,owners,atlas,'life')
    # Pond is a display-only layer in this bake. Never hide a visual body
    # while retaining one of its walls on a changed upstream survey.
    require('pond' not in read(survey/'kinds.json'),'Review new pond contact source')
    targets('pond',survey,POND_ROWS,sources,profiles)
    require(bool(site_mesh)==bool(layouts),'Supply both --site-mesh and --layouts')
    custom = {}
    if site_mesh:
        from .fleet_sites import sites
        blocks,custom,site_evidence = sites(survey,site_mesh,layouts)
        targets('site-hs',survey,blocks,sources,profiles,list(custom))
        verify['site-hs'] = site_evidence['hs']['sha256']['site-hs.raw']
    p,rgb,ids,keep,crop = [np.concatenate(column) for column in zip(*sources)]
    spans,levels = signed(p[keep],rgb[keep],ids[keep],atlas)
    units,omitted = [],[]
    for index,(key,pieces) in enumerate(profiles):
        sel = ids==index
        if crop[sel].all():
            omitted.append(key)
            continue
        require(not crop[sel].any(),'Partial building replacement: '+key)
        body = custom[key] if key in custom else measure(key,p[sel],rgb[sel])
        expected = int(keep[sel].sum())
        require(expected==sum(n for *_,n in spans[index]),'Incomplete new WSP '+key)
        title = '电动自行车' if body['asset']=='moped' else '通勤单车'
        units.append(dict(id='fleet.commuter.'+key,key=key,name=title+' · '+key.rsplit('-',1)[0],
                          **body,sourceFaces=int(sel.sum()),sourceParts=pieces,faces=expected,spans=spans[index],
                          contacts=contacts.get(index,[]),obstacles=obstacles.get(index,[])))
    summary = dict(raw=len(p),retained=int(keep.sum()),removed=int(crop.sum()),degenerate=int((~keep&~crop).sum()),
                   levels=levels,contacts=checks,units=len(units),omitted=omitted)
    if custom:summary['sites'] = site_evidence
    return dict(schema=1,revision=atlas['source'],source='decimated-commuters',contactFamily='life',
                rawSha256=verify,geometry=atlas['geometry']['sha256'],contact=atlas['contact']['sha256'],
                summary=summary,units=units)


if __name__ == '__main__':
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument('survey',type=Path)
    cli.add_argument('output',type=Path)
    cli.add_argument('--site-mesh',type=Path,help='Blender object tables and native mesh arrays for HS and JS')
    cli.add_argument('--layouts',type=Path,help='Paired upstream tools/site-geometry/layouts folder')
    args = cli.parse_args()
    result = build(args.survey,args.site_mesh,args.layouts)
    with args.output.open('xb') as f:f.write(common.compact(result)+b'\n')
    print(result['summary'])

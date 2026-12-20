# SPDX-License-Identifier: MIT
"""Check authored commuter origins against the signed scene, without
identifying objects from a name, a nearest point or a colour alone.

This query measures support for two tyres and the frame at the same yaw.
It is a negative control for unrelated pavement, vegetation and nearby
shared vehicles. Never use these approximate hits for deleting faces.
"""
import argparse
from collections import Counter, defaultdict
from pathlib import Path
import json

import numpy as np
from scipy.spatial import cKDTree
from scipy.spatial.transform import Rotation

from .shells import read, signed_scene, unpack, scene_frames
from .stock import require


def scan(authored, archive, remaining=False):
    units = [u for u in authored['placements'] if u['family'] in ('point','standalone')]
    centres = np.asarray([u['p'] for u in units])
    east = centres[:,0].argsort()
    xs = centres[east,0]
    atlas = read(Path('content/campus/atlas.json'))
    if remaining:
        from .fleet_audit import placements
        vehicles, exclude = placements(atlas, [])
    else:
        masks = read(Path('content/vehicles/stock.json'))
        require(masks['geometry'] == atlas['geometry']['sha256'], 'Stale stock projection')
        vehicles = masks['units']
        exclude = defaultdict(list)
        for i, vehicle in enumerate(vehicles):
            for page, part, at, n in vehicle['spans']:
                exclude[page,part].append((at,n,i))
    counts = [0] * len(vehicles)
    raw = signed_scene(Path('public/campus'),atlas['geometry'])
    pages = {'/'.join(map(str,row[:3])):row[-1] for row in unpack(raw)[0]['pages']}
    candidates = defaultdict(list)
    for key,q,origin,step,rgb,kind in scene_frames(raw):
        page,part = key.rsplit('/',1)
        ranges = sorted(exclude.pop((pages[page],int(part)), []))
        end = 0
        for at,n,i in ranges:
            require(end<=at<at+n<=len(q), 'Overlapping or incomplete source slice: '+key)
            end = at+n
            counts[i] += n
        lo,hi = q.min((0,1))*step+origin-[1,4,1], q.max((0,1))*step+origin+[1,4,1]
        bucket = east[np.searchsorted(xs,lo[0]):np.searchsorted(xs,hi[0],side='right')]
        if not len(bucket):continue
        ids = bucket[((centres[bucket]>=lo)&(centres[bucket]<=hi)).all(1)]
        if not len(ids):continue
        valid = np.ptp(q.astype('i4'),axis=1).max(1)*step[0] < .45
        for at,n,_ in ranges:
            valid[at:at+n] = False
        rows = np.flatnonzero(valid)
        points = q[rows]*step+origin
        mid = points.mean(1)
        for i in ids:
            delta = mid-centres[i]
            live = ((delta[:,0]**2 + delta[:,2]**2) < 1.0) & (np.abs(delta[:,1]) < 4)
            if live.any():
                candidates[i].append((key,points[live],rgb[rows[live],0]))
    require(not exclude and counts == [u['faces'] for u in vehicles], 'Incomplete vehicle coverage')
    data = []
    for i,u in enumerate(units):
        m = archive[u['model']]
        v = m*u['scale'] @ Rotation.from_euler('xyz',u['euler']).as_matrix().T
        pose = dict(object=u['object'],index=u['instance'],family=u['family'],model=u['model'],p=u['p'])
        if i not in candidates:
            data.append(dict(**pose,faces=0,aligned=0,front=0,rear=0))
            continue
        loaded = candidates[i]
        xyz = np.concatenate([a for _,a,_ in loaded])
        ink = np.concatenate([a for _,_,a in loaded])
        xy = (xyz[:,:,[0,2]]-centres[i,[0,2]])*[1,-1]
        near,which = cKDTree(v[:,:2]).query(xy)
        fit = near.max(1) < .02
        # Wheel samples at the two ends of the bicycle, not a central
        # handle or a nearby tree. Require actual compact printed geometry.
        axle = m[which,0].mean(1)
        ends = (m[which,2].mean(1)<.66)&(np.max(abs(m[which,1]),axis=1)<.1)
        front = int((fit&ends&(axle>.32)).sum())
        rear = int((fit&ends&(axle<-.32)).sum())
        common = Counter(tuple(a) for a in ink[fit].tolist()).most_common(3)
        data.append(dict(**pose,faces=len(xyz),aligned=int(fit.sum()),front=front,rear=rear,
                         frames=[k for k,_,_ in loaded],ink=common))
    summary = {}
    for kind in ('point','standalone'):
        group = [r for r in data if r['family']==kind]
        summary[kind] = dict(units=len(group),noCompactFaces=sum(not r['faces'] for r in group),
            multipleFaces=sum(r['faces']>=60 for r in group),
            tyrePairs=sum(min(r['front'],r['rear'])>=20 for r in group),
            strongestPair=max(min(r['front'],r['rear']) for r in group))
    report = dict(schema=1,source=authored['file'],geometry=atlas['geometry']['sha256'],summary=summary,rows=data)
    if remaining:
        report['excluded'] = dict(units=len(vehicles),faces=sum(counts))
    return report


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--remaining',action='store_true',
                        help='Exclude all four signed fleets, not just shared R57 vehicles')
    for name in ('inventory','clouds','output'):
        parser.add_argument(name,type=Path)
    args = parser.parse_args()
    with np.load(args.clouds) as clouds:
        report = scan(read(args.inventory),dict(clouds),args.remaining)
    with args.output.open('x',encoding='utf8') as f:
        json.dump(report,f,ensure_ascii=False,separators=(',',':'))
        f.write('\n')
    print(report['summary'])

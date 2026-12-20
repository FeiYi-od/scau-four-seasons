# SPDX-License-Identifier: MIT
"""Build collision pages from the signed unmodified HZ55 selection only."""
from collections import defaultdict
import math

import numpy as np

from provenance import read, require
from surface import contact_pages


def profile(points, center):
    y = np.round(points[:,1], 4)
    radius = np.linalg.norm((points-center)[:,[0,2]], axis=1)
    rings = []
    for z in np.unique(y):
        r = radius[y == z].max()
        # The profile validator excludes edges shorter than 0.4 mm.
        if rings and z-rings[-1][0] < .00045:
            rings[-1][1] = max(rings[-1][1],r)
        else:
            rings.append([z,r])
    return np.round(np.array(rings)-[center[1],0],6).tolist()


def furniture(i, p, source, anchor):
    center = (p.min(0)+p.max(0))*.5
    model = dict(p=center.round(6).tolist(), name=source['name'])
    if 39 <= i <= 44 or 127 <= i <= 133:
        kind = 'table' if i == 133 else 'column' if i < 45 else 'foot'
        n = 0 if i == 133 else i-38 if i < 45 else i-126
        body = dict(mode='fixed', shape='lathe', sides=28, surface='wood' if i < 45 else 'stone',
                    profile=profile(p,center))
        return dict(id=f'huize.{kind}.{n}',body=body,**model)
    if 141 <= i <= 146:
        # The seat system takes box hosts. Use an inscribed square, not
        # an extra visible stool, and allow a round seat to face outdoors.
        height = np.ptp(p[:,1])
        side = min(np.ptp(p[:,[0,2]],axis=0))/np.sqrt(2)
        d = center-anchor
        yaw = math.atan2(-d[0],-d[2])
        body = dict(mode='fixed', shape='box', surface='stone', size=np.round([side,height,side],6).tolist())
        slot = dict(id='sit',at=[0,height/2,0],height=height,depth=side,yaw=yaw,source=source['id'])
        return dict(id='huize.stool.'+str(i-140),body=body,seat=dict(slots=[slot]),**model)


def build(folder, anchor):
    records = read(folder/'new-raw.json')['objects']
    entities, lineage, surfaces = [], [], defaultdict(list)
    with np.load(folder/'new-raw.npz') as arrays:
        for i,r in enumerate(records):
            p, t = (arrays['arr_'+str(3*i+k)] for k in (0,1))
            q = p[t]
            n = np.cross(q[:,1]-q[:,0],q[:,2]-q[:,0])
            height = np.ptp(q[:,:,1],axis=1)
            top = (n[:,1]>1e-6) & (height<.0005)
            y = q[:,:,1].mean(1)

            def add(kind, selected):
                surfaces[kind].append(selected)
                lineage.append(dict(source=r['id'],name=r['name'],kind=kind,sourceFaces=len(selected)))

            # Indices are of the signed raw selection. Never resolve an
            # unreviewed revision with a name substring or a spatial box.
            if i in [0,7,8,19,107,108]:
                if i == 7:  # Treads only, not the top of the inset fascias.
                    top &= np.isin(y.round(3),[-9.019,-9.168,-9.317])
                if i == 19:  # Grout directly under the walking surface.
                    top &= y > -8.9
                require(top.any(), 'Missing tread or floor')
                add('floor',q[top])
            if i in [7,8,19,20,107,108]:
                add('wall',q[height>.028])
            if 115 <= i <= 120:
                add('roof',q[n[:,1]>1e-6])
            if 58 <= i <= 63:
                add('wall',q[n[:,1]<-1e-6])
            if i in (88,9) or 10 <= i <= 15 or 51 <= i <= 57:
                add('wall',q)
            if 134 <= i <= 140:
                add('wall',q[(height>.015)|top])
            e = furniture(i,p,r,anchor)
            if e:
                entities.append(e)
                lineage.append(dict(source=r['id'],entity=e['id'],name=r['name'],kind=e['body']['shape']))
    pages, payload = [], []
    for kind, values in surfaces.items():
        for row, blob in contact_pages('floor' if kind in ('floor','roof') else 'wall',np.concatenate(values)):
            row[2] = 'huize-'+kind
            pages.append(row)
            payload.append(blob)
    require(len(entities) == 19 and sum(p[3] for p in pages) == 25278, 'Recheck support geometry')
    return pages, b''.join(payload), entities, lineage

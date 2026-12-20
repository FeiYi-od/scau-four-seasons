# SPDX-License-Identifier: MIT
"""Reviewed rigid families in the pre-grade authoring data.

terrain743/place.py::route explicitly moves grouped teaching blocks, annexe
roofs, the training hall and Huize Pavilion as units. Reconstruct that
transform, prioritising complete Blender objects before the fallback
for unattributed upper vertices. A spatial address alone never
authorises moving a street, vehicle, tree or floor. Keep DS01 interiors and
individually placed objects in the separate base contact stream.
"""
from pathlib import Path
import json

import numpy as np
import shapely as sh


# Key = source block, value = primary export, source datum correction (m).
# None means the registered pad minus the original block base. Constants are
# source 'lift' values from terrain743/place.py or the shared library pad in
# terrain743/trend.py (40.18 in the old local frame with 30 m base offset).
REVIEWED = {
    '693481413': ('urban',-3.35),     # HZ55
    '957193796': ('urban',None),      # R56
    '8503651': ('urban',None),
    '317102400': ('urban',None),
    '205495147': ('urban',None),
    '205503559': ('urban',None),
    '614119183': ('urban',None),
    '614119184': ('urban',10.18),
    '614119185': ('urban',10.18),
    '1492101745': ('built',8.32),
    '205489317': ('built',None),
    '371361763': ('built',None),
    '614119152': ('built',5.45),
    '614119155': ('built',8.50),
    '205503560': ('built',7.48),
    '360701428': ('built',16.55),
}
DETAIL = {'urban':'urban_near','built':'fine'}


def reserved(src):
    """Projection masks are authoritative even while a vehicle is parked."""
    ranges = {(src.pages[int(page)][11],int(chunk)):(int(first),int(n))
              for first,n,*_,page,chunk in src.segments}
    mask = np.zeros(src.nfaces,bool)
    for name in ('stock','commuter','coach-parked','street-parked'):
        path = Path('content/vehicles')/(name+'.json')
        if not path.exists():
            continue
        data = json.loads(path.read_bytes())
        if data['geometry'] != src.atlas['geometry']['sha256']:
            raise ValueError('Projected vehicles differ from scene')
        for vehicle in data['units']:
            for page,chunk,start,n in vehicle['spans']:
                first,length = ranges[page,chunk]
                if start<0 or n<1 or start+n>length:
                    raise ValueError('Bad reserved source range')
                mask[first+start:first+start+n] = True
    return mask


def corrections(layer,models):
    src = layer.src
    unused = set(REVIEWED)
    families = {}
    for m in models:
        key = src.plots[m.owner]['key']
        if key not in REVIEWED:
            continue
        tag,shift = REVIEWED[key]
        if m.tag!=tag or not len(m.witness):
            raise ValueError('Unexpected primary source '+key)
        unused.remove(key)
        if shift is None:
            shift = src.base[m.owner]-src.original[m.owner]
        if not np.isfinite(shift):
            raise ValueError('Missing authored height '+key)
        for source in [tag,DETAIL[tag]]:
            families.setdefault(source,[]).append((m,float(shift)))
    if unused:
        raise ValueError('Missing reviewed hosts '+str(unused))
    from .bindings import library,match_rows
    slots = library(layer,REVIEWED)
    exclude = reserved(src)
    info,edits = {},{}
    for tag,group in families.items():
        ix,part,raw = src.frames(tag)
        points = part['p'][:,:,[0,2]].mean(1)
        clear = ~exclude[ix]&np.isin(part['ink'][:,3],[0,2,6])
        owner = np.full(len(ix),-1,'i4')
        dist = np.full(len(ix),np.inf)
        rise = np.zeros(len(ix))
        for m,shift in group:
            j = m.owner
            # The main wings share a datum over the open courtyards. Do not
            # allow a buffer to extend the authority across another building.
            area = m.shape.convex_hull.buffer(4.)
            inside = sh.contains_xy(area,*points.T)
            above = (raw.max(1)+shift > src.base[j]+1.45)
            valid = np.flatnonzero(clear&inside&above)
            d = sh.distance(m.shape,sh.points(points[valid]))
            take = d < dist[valid]
            pos = valid[take]
            dist[pos],owner[pos],rise[pos] = d[take],j,shift
        # A named parent owns the complete mesh, including mullions below
        # the legacy cutoff and annexes well outside a footprint. A nearby
        # roof witness can never move part of it onto a different datum.
        bound,parents,dz = match_rows(src,ix,tag,slots)
        if np.any(~clear[bound]):
            raise ValueError('Source claims reserved surfaces '+tag)
        owner[bound],rise[bound] = parents,dz
        fixed = np.zeros(len(ix),bool)
        fixed[bound] = True
        ids = np.flatnonzero(owner>=0)
        if not len(ids):
            continue
        j = owner[ids]
        before = part['p'][ids,:,1]
        moved = raw[ids].astype('f8') + rise[ids,None]
        # Never relocate a landing or a stair at the base of a wing.
        # The surveyed lower ends of long vertical walls stay embedded.
        high = np.ones(moved.shape,bool)
        legacy = ~fixed[ids]
        high[legacy] = moved[legacy] > src.base[j[legacy],None]+1.45
        moved = np.where(high,moved,before)
        faces = ix[ids]
        origin,step = layer.frame(faces)
        q = np.rint((moved-origin)/step)
        if abs(q).max()>32767:
            raise ValueError('Cannot preserve quantisation for '+tag)
        actual = origin+q*step
        edits[tag] = (faces,j,actual)
        for k in np.unique(j):
            key = layer.hosts[k]['id']
            t = j==k
            delta = before[t]-raw[ids[t]]
            y = actual[t]-raw[ids[t]]
            rigid = high[t].all(1)
            if not rigid.any():
                continue
            info.setdefault(key,{})[tag] = dict(
                faces=int(t.sum()),datum=round(float(rise[ids[t][0]]),5),
                measured=int(rigid.sum()),
                priorSkew=round(float(np.ptp(delta[rigid],axis=1).max()),5),
                currentSkew=round(float(np.ptp(y[rigid],axis=1).max()),5))
        print('Align',tag,len(ids),len(np.unique(j)),'prior max',round(float(abs(moved-before).max()),3),flush=True)
    layer.audit['datums'] = info
    return edits

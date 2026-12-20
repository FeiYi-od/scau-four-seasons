# SPDX-License-Identifier: MIT
"""Place external authored buildings from local axes, not the elevation raster.

The assembled tiles are a compact target for the same model, not the
source of window heights. R60 authored heights and module profiles are
read before the legacy drape. All descendants use one parent translation.
"""
from pathlib import Path
import json

import numpy as np

from common import DATUM
from .gallery import upper
from .datums import reserved


def axes(b):
    c,s = np.cos(b['azimuth']),np.sin(b['azimuth'])
    return np.array([[c,-s],[-s,-c]])


def center(b):
    return np.asarray(b['center'])*[1,-1]


def at(b, u, v):
    return np.stack(np.broadcast_arrays(u,v),axis=-1) @ axes(b) + center(b)


def placement(b,grid):
    """Constrain a horizontal building to its *outside* stair toe.

    Preserve the rise, the overhang and every storey difference. The original
    rigid shift is not always usable on today's contact surface. The floor
    must clear the centre path; allow for the 4 mm wear strip on the edge.
    Only the hidden bottom of the footings may extend into the earth.
    """
    width,depth = np.asarray(b['footprint'])/2
    ent = b['entry']
    run,step,n = ent['run'],ent['rise'],ent['treads']
    toe = ent['outer']
    if n<1 or not .02<step<.22 or abs(toe+depth+ent['apron']+n*run)>.001:
        raise ValueError('Invalid entrance profile')
    t = np.linspace(-.49,.49,25)*ent['width']
    terrain = grid(*at(b,t,toe-.08).T)
    if not np.isfinite(terrain).all():
        raise ValueError('Entrance outside ground')
    entry = slice(8,17)
    lower = np.max(terrain[entry])+.045
    upper = np.min(terrain[entry])+.18
    if lower>upper:
        raise ValueError('No usable central approach, rebuild the landing')
    first = np.clip(terrain[12]+step+.038,lower,upper)
    floor = np.round(first+(n-1)*step,3)
    delta = floor-(b['floor']-DATUM)
    deck = at(b,t[:,None],np.linspace(toe,-depth+1.8,17))
    sidewalk = grid(deck[:,:,0],deck[:,:,1])
    residual = floor-(n-1)*step-terrain
    if (floor-sidewalk[entry]).min()<.01:
        raise ValueError('Inner entry covered by ground')
    x,z = width+1.42,depth+1.42
    t = np.linspace(-1,1,121)
    outline = np.vstack([at(b,x*t,-z),at(b,x*t,z),at(b,x,z*t),at(b,-x,z*t),
                         at(b,0,toe),at(b,ent['width']*.5,toe),at(b,-ent['width']*.5,toe)])
    bottom = min(float(grid(*outline.T).min())-.16,b['foundation']-DATUM+delta)
    return dict(floor=float(floor),translation=float(delta),foundation=round(bottom,4),
                previous=b['sourceShift'],toe=at(b,0,toe).round(5).tolist(),steps=n,
                exposed=np.round([residual.min(),residual[12],residual.max()],4).tolist(),
                central=np.round([residual[entry].min(),residual[entry].max()],4).tolist())


def classify(b,local,authored):
    """Select the full assembly including the overhanging entry and steps.

    All three source vertices must belong to this root. Adjacent ground,
    curb and planting records have independent ownership.
    """
    reach = np.asarray(b['footprint'])*.5
    inside = (np.abs(local)<=reach+1.43).all(2)
    apron = (abs(local[:,:,0])<10.2)&(local[:,:,1]>=-reach[1]-4.15)&(local[:,:,1]<0)
    between = (authored>=b['foundation']-DATUM-.012)&(authored<=b['top']-DATUM+.012)
    return ((inside|apron)&between).all(1)


def surfaces(b,local,y):
    """Pick actual broad platform and tread tops, never the step underside."""
    ent = b['entry']
    dy = y-b['floor']+DATUM
    t = np.ptp(local,axis=1)
    flat = np.ptp(y,axis=1)<.003
    deck = flat&(abs(dy.mean(1))<.003)&(t[:,0]>b['footprint'][0])&(t[:,1]>b['footprint'][1])
    riser = np.rint(-dy.mean(1)/ent['rise']).astype(int)
    match = flat&(abs(t[:,0]-ent['width'])<.01)&(abs(t[:,1]-ent['run'])<.014)
    match &= (riser>=0)&(riser<ent['treads'])&(abs(dy.mean(1)+riser*ent['rise'])<.006)
    top = local[:,:,1].max(1)
    match &= abs(top+b['footprint'][1]*.5+ent['apron']+riser*ent['run'])<.014
    return deck,match


def assemble_parents(layer,grid):
    catalog = json.loads(Path('content/authoring/structures/backcourt.json').read_bytes())
    if catalog['schema']!=1 or catalog['frame']!='ENU':
        raise ValueError('Unknown architectural source')
    src = layer.src
    parents = catalog['roots']
    placements,keys = {},[]
    for b in parents:
        j = layer.register(b['id'],'backcourt-'+b['code'].lower(),b['group'])
        keys.append(j)
        layer.notes[j] = '教四南侧背景楼，字母为原作者的建模编号。高层、门窗与顶层设备共用一个父级。'
        placements[b['id']] = dict(**placement(b,grid),source=b['group'],levels=b['stories'],
                                   objects=len(b['objects']),batches={},deck=0,treads=0,roof=0)
    omit = reserved(src)
    for tag in ['urban','urban_near']:
        ids,part,raw = src.frames(tag)
        # Broad phase derived from source inventory, not arbitrary map tiles.
        bounds = np.asarray([b['bounds'] for b in parents])
        low,high = bounds[:,0,:].min(0)-.05,bounds[:,1,:].max(0)+.05
        p = part['p'][:,0,[0,2]]
        ok = ((p*[1,-1]>=low[:2])&(p*[1,-1]<=high[:2])).all(1)
        ok &= ~omit[ids]&np.isin(part['ink'][:,3],[0,2,6])
        ids,part,raw = ids[ok],part[ok],raw[ok]
        face_set = []
        owner_set = []
        shifts = []
        for j,b in zip(keys,parents):
            audit = placements[b['id']]
            local = (part['p'][:,:,[0,2]]-center(b))@axes(b)
            chosen = classify(b,local,raw)
            w = ids[chosen]
            if not len(w) or layer.assigned[w].any():
                raise ValueError('Missing or claimed root '+b['id'])
            base = raw[chosen].astype('f8')
            target = base+audit['translation']
            # These are existing lower endpoints of the structural base.
            skirt = abs(base-(b['foundation']-DATUM))<.004
            target[skirt] = audit['foundation']
            origin,step = layer.frame(w)
            shift = origin + np.rint((target-origin)/step)*step
            if not np.isfinite(shift).all():
                raise ValueError('Nonfinite root '+b['id'])
            coords = part['p'][chosen].astype('f8')
            ink = part['ink'][chosen,3]
            roof = np.zeros(len(w),bool)
            deck,treads = surfaces(b,local[chosen],base)
            walk = deck|treads
            top = np.flatnonzero(base.min(1)>b['floor']-DATUM+2.90*b['stories'])
            if len(top) and tag=='urban':
                projected = coords[top].copy()
                projected[:,:,1] = shift[top]
                n = np.cross(projected[:,1]-projected[:,0],projected[:,2]-projected[:,0])
                roof[top] = upper(projected,n,abs(n[:,1]),w[top],np.empty(0,'i8'))
            role = np.full(len(w),'shell' if tag=='urban' else 'detail',dtype='<U10')
            role[ink==6]='window'
            role[roof]='roof'
            role[walk]='entrance'
            owners = np.empty(len(w),'i4')
            for name in np.unique(role):
                owners[role==name] = layer.part(j,str(name),tag)
            before = coords[:,:,1]-base
            coords[:,:,1] = layer.visual(w,target,owners)
            error = coords[:,:,1]-target
            if np.max(abs(error))>.0051:
                raise ValueError('Placement precision lost for '+b['id'])
            if walk.any():
                layer.add_walk(j,'entrance',tag,coords[walk])
            if roof.any():
                layer.add_roof(np.full(int(roof.sum()),j),coords[roof],tag,selected=True)
            audit['deck'] += int(deck.sum())
            audit['treads'] += int(treads.sum())
            audit['roof'] += int(roof.sum())
            audit['batches'][tag]=dict(faces=len(w),glass=int(sum(ink==6)),
                priorSkew=round(float(np.ptp(before,axis=1).max()),5),
                currentSkew=round(float(np.ptp(error,axis=1).max()),5),
                priorRange=[round(float(before.min()),4),round(float(before.max()),4)])
            face_set.append(w)
            owner_set.append(owners)
            shifts.append(coords[:,:,1])
        matched = layer.match(tag,np.concatenate(face_set),np.concatenate(shifts),np.concatenate(owner_set))
        print('Authored parents',tag,sum(len(a) for a in face_set),'contacts',matched,flush=True)
    for key,audit in placements.items():
        if audit['deck']!=2 or audit['treads']!=audit['steps']*2 or not audit['roof']:
            raise ValueError('Missing structural coverage for '+key+': '+str(audit))
    layer.audit['externalRoots']=placements

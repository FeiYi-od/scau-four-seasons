# SPDX-License-Identifier: MIT
"""Reseat affected roots. Replace the old flat roof and edge pages by owner."""
import gzip
import json

import numpy as np

from batches import OWNER, fields
from stage import HERE
from rebase import load, unpack

# Upper surface of the main continuous plate (or first sloping eave),
# checked in the signed output per parcel. Dorms 20, 21 and 24 already
# supply two-level decks; colleges 2 and 3 already own their retirement.
DECK = {
    694564807:17.73, 694564808:17.57, 694564809:13.64, 693341427:21.51,
    693341426:22.24, 693341425:22.35, 693341424:25.39, 614119148:20.37,
    614119150:25.39, 317145478:31.08, 584464449:22.22, 614119145:14.78,
    693341419:23.53, 693341420:16.40, 1207105385:13.84,
    921932536:-2.50, 614119144:13.63, 8503652:13.89, 8503653:42.07, 8503654:41.68,
    865860587:3.85, 693341416:27.495, 1065818651:4.207, 1065818652:9.637,
}


def grounded(moves):
    # These are stationary survey trees, disjoint from the contributor's
    # horizontal transplants. The generated grade includes sub-cell detail.
    survey = json.loads((HERE/'root-grades.json').read_bytes())
    ids = {row[0] for row in moves}
    assert len(ids)==302 and len(survey)==18
    for i,x,before,z,after in survey:
        assert i not in ids and 0<abs(after-before)<=25
        ids.add(i)
        moves.append([i,x,before,z,x,after,z])


def pages(points,name):
    # Quantize once in world space; tile origins are whole multiples of 32 m.
    p = np.rint(np.asarray(points,dtype='f8')*100).astype('i4')
    direction = np.cross(p[:,1]-p[:,0],p[:,2]-p[:,0])
    p = p[np.any(direction!=0,axis=1)]
    tiles = p[:,:,[0,2]].sum(1)//9600
    for tx,tz in np.unique(tiles,axis=0):
        part = p[(tiles[:,0]==tx)&(tiles[:,1]==tz)]
        x,z = part.min(axis=(0,1))[[0,2]]//100
        X,Z = -(np.min(-part,axis=(0,1))[[0,2]]//100)
        part -= [tx*3200,0,tz*3200]
        assert abs(part).max()<32767
        row = [int(tx),int(tz),name,len(part),int(x),int(z),int(X),int(Z)]
        yield row,part.astype('<i2').view('u1').reshape(-1,18).T.tobytes()


def covers(root,info,atlas,groups,header):
    archive = next(r for r in atlas['layers'] if r['path']=='campus/architecture.bin.gz')
    old,_ = unpack(gzip.decompress(load(archive)))
    assert archive['sha256']==header['parentLayer']
    # Withdraw the complete authored roof component, including only its
    # roof and edge pages. Keep the source rows addressable via mapGeometry.
    # A key shared with a balcony, stair or threshold must fail this audit.
    elevation = old['elevation']
    owners = {k:elevation['parts'][i][:2] for k,i in elevation['owners']}
    count = 0
    for parcel in DECK:
        host = 'campus.plot.'+str(parcel)
        kinds = {k for k,v in owners.items() if v==[host,'roof']}
        assert kinds=={'architecture-'+k+'-'+str(parcel)for k in ('roof','edge')}
        count += sum(n for _,_,k,n,*_ in old['pages'] if k in kinds)
        groups[OWNER[parcel]].setdefault('retire',[]).append(host+'.roof')
    assert count==10850
    retired = set(DECK)
    vertices,_,_,indices = fields((root/'huashan.glb').read_bytes())
    for parcel,start,count in info['spans']:
        if parcel not in DECK:
            continue
        retired.remove(parcel)
        q = vertices[indices[start:start+count]]
        y = q[:,:,1]
        floor = DECK[parcel]
        v = np.cross(q[:,1]-q[:,0],q[:,2]-q[:,0])
        area2 = np.linalg.norm(v,axis=1)
        plate = np.max(np.abs(y-floor),axis=1)<.001
        if parcel==8503653:
            # The west gallery is only two storeys. Use its own continuous
            # slab including courtyard holes, not the nine-storey datum.
            plate |= np.max(np.abs(y-17.71),axis=1)<.001
        # Include complete principal slabs and larger roof landings.
        # Exclude downward soffits, tile battens, fins and decorative trims.
        up = (v[:,1]>.50*area2)&(plate|((y.min(1)>=floor-.001)&(v[:,1]>.4)))
        sides = ((y.min(1)>=floor-.35)&(np.ptp(y,axis=1)>.36)&
                 (np.abs(v[:,1])<area2*.5)&(area2>1.1))
        assert v[up,1].sum()>500
        for role,keep in [('roof',up),('rim',sides)]:
            if not keep.any():
                continue
            name = 'hsreal-'+role+'-'+str(parcel)
            if role=='roof':
                header['supports'].append(name)
            header['materials'][name] = 'stone'
            yield from pages(q[keep],name)
    assert not retired

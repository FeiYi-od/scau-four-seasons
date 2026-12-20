# SPDX-License-Identifier: MIT
"""Pair retired faces with their streamed replacements. Leave base WSP pages immutable."""
from collections import defaultdict
import gzip
import math
import numpy as np

from batches import OWNER, HUBS, nearest
from rebase import load, unpack, zipped
from stage import geometry
from supports import covers, grounded


def previous(atlas):
    # An architectural run is globally addressed. Centre-based assignment
    # alone would split an old facade as two neighbouring lots stream in.
    header,body = unpack(geometry(atlas))
    pages = {}
    first = offset = 0
    for p in header['pages']:
        pages[p[11]] = (first,body[offset:offset+p[10]])
        first += p[3]
        offset += p[10]
    assert offset==len(body)
    owners = np.full(first,-1,dtype='i2')
    archive = next(r for r in atlas['layers'] if r['path']=='campus/architecture.bin.gz')
    arch,data = unpack(gzip.decompress(load(archive)))
    at = sum(p[3]*18 for p in arch['pages'])
    elevation = arch['elevation']
    runs = np.frombuffer(data,dtype=[('start','<u4'),('n','<u2'),('part','<u2')],
                         count=elevation['mesh'][0],offset=at)
    mapped = np.array([OWNER.get(int(p[0].split('.')[-1]),-1) if p[0].startswith('campus.plot.')
                       and p[0].split('.')[-1].isdigit() else -1 for p in elevation['parts']])
    active = mapped[runs['part']]>=0
    for i,n,k in runs[active]:
        owners[i:i+n] = mapped[k]
    return pages,owners


def assign(placement, atlas, batches):
    pages, owners = previous(atlas)
    active = None
    totals = [0,0]
    for row in placement['render']:
        name, chunk, n = row['page'],row['chunk'],row['faces']
        if name!=active:
            first,raw = pages[name]
            chunks,data = unpack(gzip.decompress(raw))
            offsets = np.cumsum([0]+[a[0]*(22 if a[5]<2 else 27) for a in chunks])
            assert offsets[-1]==len(data)
            active = name
        count,x,y,z,step,texture = chunks[chunk]
        assert n==count
        xyz = np.frombuffer(data,'u1',count=18*n,offset=offsets[chunk])
        # WSP vertices two and three are signed deltas to vertex one.
        points = xyz.reshape(18,n).T.copy().view('<i2').reshape(-1,3,3)
        points[:,1:] += points[:,:1]
        centres = points.mean(1)[:,[0,2]]*step+[x,z]
        lo = first+row['fragment']
        original = owners[lo:lo+n]
        groups = nearest(centres)
        groups[original>=0] = original[original>=0]
        drops = np.zeros(n,bool)
        for i,k in row['drop']:
            drops[i:i+k] = True
        edits = defaultdict(list)
        for v,old,new in row['lower']:
            edits[groups[v//3]].append([v,old,new])
        for code in sorted(set(groups[drops]).union(edits)):
            idx = np.flatnonzero(drops & (groups==code))
            spans = []
            if len(idx):
                for run in np.split(idx,np.flatnonzero(np.diff(idx)>1)+1):
                    spans.append([int(run[0]),len(run)])
            batches[code]['render'].append(dict(row,drop=spans,lower=edits[code]))
            totals[0] += len(idx)
            totals[1] += len(edits[code])
    if totals!=[262832+16,121572-62]:
        raise ValueError('Unexpected retired face or vertex count')
    for row in placement['physical']:
        kind,x,z = row['id'].split('.')[-3:]
        suffix = kind.split('-')[-1]
        dest = OWNER.get(int(suffix)) if suffix.isdigit() else None
        if dest is None:
            dest = nearest(np.array([[int(x)*32+16,int(z)*32+16]]))[0]
        batches[dest]['physical'].append(row)
    if sum(n for r in placement['physical'] for _,n in r['drop'])!=14653:
        raise ValueError('Unexpected prior contact count')
    # An additive-only verge has no render withdrawal. Tree moves are
    # independent of visibility and belong to the nearest signed cut.
    signed = [i for i,v in batches.items() if v['render']]
    for tree in placement['trees']:
        point = np.array([tree[4],tree[6]])*.01
        code = signed[np.argmin(((HUBS[signed]-point)**2).sum(1))]
        batches[code]['trees'].append(tree)


def obstacles(objects):
    # The preview used 218 always-live, static boxes. Encode their same
    # outward-facing sides in 32 m contact pages. Lamp posts, courts, rails
    # and the lake garden wall now load only while physically nearby.
    boards = defaultdict(list)
    corners = np.array([(x,y,z) for z in (-.5,.5) for x,y in
                        ((-.5,-.5),(.5,-.5),(.5,.5),(-.5,.5))])
    faces = []
    for a,b,c,d in [(0,3,2,1),(4,5,6,7),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)]:
        faces.extend(((a,b,c),(c,d,a)))
    for kind,boxes in objects.items():
        for origin,size,yaw in boxes:
            u = math.cos(yaw)
            v = math.sin(yaw)
            # Generator coordinates are east, north, up. Convert each world
            # point after rotation and keep the source winding.
            vertices = (corners*size) @ np.array([[u,v,0],[-v,u,0],[0,0,1]]) + origin
            game = vertices[:,[0,2,1]]*[1,1,-1]
            triangles = np.rint(game[faces]*100).astype(int)
            assert np.all(np.any(np.cross(triangles[:,1]-triangles[:,0],triangles[:,2]-triangles[:,0]),1))
            boards[math.floor(origin[0]/32),math.floor(-origin[1]/32),'hsreal-'+kind].extend(triangles)
    for (tx,tz,name),triangles in sorted(boards.items()):
        p = np.asarray(triangles)
        x,z = np.min(p,axis=(0,1))[[0,2]]//100
        X,Z = -(np.min(-p,axis=(0,1))[[0,2]]//100)
        row = [tx,tz,name,len(p),int(x),int(z),int(X),int(Z)]
        p -= [tx*3200,0,tz*3200]
        assert np.max(abs(p))<32767
        yield row,p.astype('<i2').view('u1').reshape(-1,18).T.tobytes()


def layer(meta, data, atlas, sites, info, root):
    prior, = meta['placements']
    grounded(prior["trees"])
    groups = {k:dict(site=v['id'],asset=v['asset'],sha256=v['glbSHA256'],
                     grid=[],render=[],physical=[],trees=[]) for k,v in sites.items()}
    assign(prior,atlas,groups)
    meta['models'] = {v['asset']:v['glbSHA256'] for v in sites.values()}
    meta['regions'] = {}
    for v in sites.values():
        (x,_,z),(u,_,w) = v['bounds']
        meta['regions'][v['asset']] = [math.floor(x),math.floor(z),math.ceil(u),math.ceil(w)]
    meta['placements'] = [g for g in groups.values() if g['render']]
    for row,body in obstacles(info['objects']):
        meta['pages'].append(row)
        data += body
    for group in groups.values():
        if not group['render'] and (group['trees'] or group['physical']):
            raise ValueError('No render source for '+group['asset'])
    meta['materials'] = {'hsreal-steps':'stone','hsreal-lamp':'metal','hsreal-college':'stone',
                         'hsreal-wall':'stone','hsreal-barrier':'metal','hsreal-terrace-wall':'stone'}
    for row,body in covers(root,info,atlas,groups,meta):
        meta["pages"].append(row)
        data += body
    return zipped(meta,data)

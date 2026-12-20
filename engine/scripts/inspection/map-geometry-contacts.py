# SPDX-License-Identifier: MIT
"""Resolve East Laboratory render spans back to archived contact faces.
No contact or terrain file is edited. Coordinates are game XYZ in metres.
"""
from argparse import ArgumentParser
from collections import Counter, defaultdict
import gzip
from hashlib import sha256
from itertools import product
import json
from pathlib import Path

import numpy as np

from shells import read, scene_frames, signed_scene, source_frames, unpack, DATUM


def selected_faces(atlas, mask):
    if mask['geometry'] != atlas['geometry']['sha256'] or mask['source'] != atlas['source']:
        raise ValueError('Different map revision')
    blob = signed_scene(Path('public/campus'), atlas['geometry'])
    header, _ = unpack(blob)
    pages = {tuple(page[:3]): page[11] for page in header['pages']}
    spans = defaultdict(list)
    for page, chunk, start, count in mask['spans']:
        spans[page, chunk].append((start, count))
    points, refs, steps = [], [], []
    for label, p, centre, step, _, _ in scene_frames(blob):
        level, x, z, chunk = map(int, label.split('/'))
        page = pages[level, x, z]
        for start, n in spans.get((page, chunk), []):
            if start < 0 or n < 1 or start + n > len(p):
                raise ValueError('Invalid render range')
            points.append(p[start:start+n]*step+centre)
            steps.extend([step[0]]*n)
            refs.extend((page, chunk, k) for k in range(start, start+n))
    if len(set(refs)) != len(refs) or len(refs) != mask['matched']:
        raise ValueError('Unresolved or overlapping render range')
    return np.concatenate(points), refs, np.asarray(steps)


def cell(c):
    q = np.floor(c*10).astype('i8')
    return q[:,0] + q[:,1]*100000 + q[:,2]*1000000000


def source_matches(p, target, step):
    # Same ordered corners as scripts/campus/mesh.py. Only allow the
    # corresponding fragment's half-quantum and a Float32 rounding margin.
    centres = p.mean(1)
    keys = cell(target.mean(1))
    order = np.argsort(keys)
    keys = keys[order]
    hit = np.full(len(p), -1, 'i4')
    for offset in product([-.005, .005], repeat=3):
        q = cell(centres + offset)
        a, b = np.searchsorted(keys, q), np.searchsorted(keys, q, side='right')
        n = b-a
        ix = np.repeat(np.arange(len(p)), n)
        j = order[np.arange(len(ix)) + np.repeat(a - n.cumsum() + n, n)]
        error = np.abs(p[ix]-target[j]).max((1, 2))
        valid = error <= .5*step[j]+.0002
        hit[ix[valid]] = j[valid]
    return hit


def project(p):
    # Pinned contact.js bake() converts a vertical triangle to its longest
    # plan edge and transfers the third height to the nearer jamb.
    x, h, z = p.transpose(2, 0, 1)
    sq = lambda i, j: (x[:,i]-x[:,j])**2 + (z[:,i]-z[:,j])**2
    r,s,t = sq(0,1),sq(0,2),sq(1,2)
    longest = np.maximum.reduce([r,s,t])
    i = np.where(longest == r, 0, np.where(longest == s, 0, 1))
    j = np.where(longest == r, 1, 2)
    k = 3-i-j
    q = np.arange(len(p))
    a, b, c = h[q,i]+DATUM, h[q,j]+DATUM, h[q,k]+DATUM
    near = np.where(longest == r, s <= t, np.where(longest == s, r <= t, r <= s))
    low = np.where(near, np.minimum(a,c), a)
    high = np.where(near, np.maximum(a,c), a)
    return np.stack([x[q,i],-z[q,i],x[q,j]-x[q,i],z[q,i]-z[q,j],low,high,
                     np.where(near,b,np.minimum(b,c))-low,np.where(near,b,np.maximum(b,c))-high],1).astype('f4')


def cm_face(rows):
    # Same Float32 vertex reconstruction and centimetre encoding as
    # scripts/campus/surface.py outline_faces() and contact_pages().
    x,y,dx,dy,a,b,c,d = rows.T
    bottom = np.stack([x,a-DATUM,-y],1)
    high = np.where((b-a>.0001)[:,None], np.stack([x,b-DATUM,-y],1),
                    np.stack([x+dx,b+d-DATUM,-(y+dy)],1))
    end = np.stack([x+dx,a+c-DATUM,-(y+dy)],1)
    return np.rint(np.stack([bottom,high,end],1).astype('f8')*100).astype('i4').reshape(-1,9)


LAB_BOUNDS = (619, 815, 487, 556)


def contacts(capture, target, step, bounds=LAB_BOUNDS):
    left, right, back, front = bounds
    raw = np.fromfile(capture/'obstacles.f32','<f4').reshape(-1,13)
    kinds = read(capture/'kinds.json')
    found = {}
    for tag in ('urban','urban_near'):
        subset, faces = [], []
        for frame,q,centre,s,_,kind in source_frames(capture,tag):
            p = q*s+centre
            x,h,z = p.mean(1).T
            ids = np.flatnonzero((x>left)&(x<right)&(z>back)&(z<front)&(np.ptp(p[:,:,1],axis=1)>=.39))
            if len(ids):
                subset.append(p[ids])
                faces.extend((int(frame),int(i)) for i in ids)
        if not subset:
            continue
        p = np.concatenate(subset)
        hits = source_matches(p,target,step)
        # Confirm against the archived raw obstacle record before looking
        # up any compressed page. A mixed source bin stays excluded.
        groups = defaultdict(list)
        for i,row in enumerate(project(p)):
            groups[tuple(row)].append(i)
        records = np.flatnonzero((raw[:,8]==kinds.index(tag))&(raw[:,0]>left-11)&(raw[:,0]<right+11)&
                                 (raw[:,1]<11-back)&(raw[:,1]>-front-10))
        w = raw[records][:,[0,1,2,3,9,10,11,12]]
        compressed = defaultdict(list)
        for i, key in enumerate(cm_face(w)):
            candidates = groups.get(tuple(w[i]),[])
            if candidates and all(hits[k]>=0 for k in candidates):
                k = candidates[0]
                compressed[tuple(key)].append((int(records[i]),*faces[k],int(hits[k])))
            else:
                compressed[tuple(key)].append(None)
        for key, matches in compressed.items():
            if all(matches):
                found['wall-'+tag,key] = matches[0]
    return found


def archive(atlas, bounds=LAB_BOUNDS):
    left, right, back, front = bounds
    asset = atlas['contact']
    raw = (Path('public')/asset['path']).read_bytes()
    if sha256(raw).hexdigest() != asset['sha256']:
        raise ValueError('Contact hash mismatch')
    h, data = unpack(gzip.decompress(raw))
    n = (h['width']//h['step']+1)*(h['height']//h['step']+1)
    k = 2*n + (n+7)//8 + (h['width']//h['step']*(h['height']//h['step'])+7)//8 + 12*h['trees']
    for tx,tz,kind,length,x0,z0,x1,z1 in h['pages']:
        if x1 >= left and x0 < right and z1 >= back and z0 <= front:
            v = np.frombuffer(data,'u1',length*18,k).reshape(18,length).T.copy().view('<i2')
            p = v.astype('i4').reshape(-1,3,3)+np.array([tx*h['tile']*100,0,tz*h['tile']*100])
            yield f'surface.{kind}.{tx}.{tz}',kind,p
        k += length*18
    if len(data) != k:
        raise ValueError('Incomplete contact page')


def paths_report(paths, atlas, remove):
    # Conservative proximity only. Height uses the entire triangle range,
    # so a lintel can be reported even when a player can fit under it.
    results = {name: [] for name in ('steps','ramp','upstairs')}
    for page,_,raw in archive(atlas):
        p = raw*.01
        for name,rows in results.items():
            route = np.asarray(paths[name])
            probes = np.array([a+(b-a)*t for a,b in zip(route,route[1:])
                               for t in np.arange(0,1,.035/max(.001,np.linalg.norm(b-a)))] + [route[-1]])
            low,high = probes.min(0),probes.max(0)
            ids = np.flatnonzero(np.all((p.max(1)>=low-.5) & (p.min(1)<=high+[.5,1.76,.5]),axis=1))
            if not len(ids):
                continue
            q = p[ids]
            plan = q[:,:,[0,2]]
            edges = np.roll(plan,-1,axis=1)-plan
            length = np.sum(edges*edges,axis=2)
            d = np.full(len(q), np.inf)
            for pt in probes:
                v = pt[[0,2]]-plan
                t = np.clip(np.sum(v*edges,axis=2)/np.maximum(length,1e-10),0,1)
                gap = np.linalg.norm(v-edges*t[:,:,None],axis=2).min(1)
                inside = (q[:,:,1].min(1)<pt[1]+1.76)&(q[:,:,1].max(1)>pt[1])
                d = np.where(inside,np.minimum(gap,d),d)
            keep = np.array([(page,i) not in remove for i in ids])
            row = dict(page=page,before=ids[d<=.29].tolist(),after=ids[keep&(d<=.29)].tolist())
            if np.any(keep&np.isfinite(d)):
                row['nearestRetained'] = float(d[keep].min())
            rows.append(row)
    return results


def main():
    parser = ArgumentParser(description=__doc__)
    parser.add_argument('capture', type=Path)
    parser.add_argument('mask', type=Path)
    parser.add_argument('--route',type=Path,help='Optional East Lab sandbox source.json')
    args = parser.parse_args()
    atlas = read(Path('content/campus/atlas.json'))
    mask = read(args.mask)
    inputs = read(args.capture/'inputs.json')
    sources = read(Path('content/campus/upstream.json'))['sources']
    if inputs['rev'] != atlas['source'] or any(inputs['sources'].get(k) != v for k,v in sources.items()):
        raise ValueError('Different source revision')
    p, refs, step = selected_faces(atlas, mask)
    found = contacts(args.capture,p,step)
    spans, evidence = [], []
    nearby = Counter()
    for page,kind,triangles in archive(atlas):
        for i,tri in enumerate(triangles):
            key = (kind,tuple(tri.ravel()))
            if key not in found:
                x,y,z = tri.mean(0)*.01
                if 765 < x < 792 and 530 < z < 553:
                    nearby[page] += 1
                continue
            record, frame, face, ref = found[key]
            evidence.append([page,i,record,frame,face,*refs[ref]])
            if spans and spans[-1][0] == page and sum(spans[-1][1:]) == i:
                spans[-1][2] += 1
            else:
                spans.append([page,i,1])
    if not evidence:
        raise ValueError('No confirmed East Laboratory obstacle faces')
    report = dict(schema=1,source=atlas['source'],geometry=atlas['geometry']['sha256'],contact=atlas['contact']['sha256'],
                  matched=len(evidence),spans=spans,near423Retained=nearby,
                  evidenceColumns=['key','face','obstacle','frame','rawFace','page','chunk','sourceFace'],evidence=evidence)
    if args.route:
        report['proximity'] = paths_report(read(args.route), atlas, {(r[0],r[1]) for r in evidence})
    print(json.dumps(report,ensure_ascii=False,separators=(',',':')))


if __name__ == '__main__':
    main()

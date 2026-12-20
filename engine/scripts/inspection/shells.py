# SPDX-License-Identifier: MIT
"""Read-only checks of unassembled exports, web assembly and live scene pages.

Compare integer coordinates *within the same quantisation frame*. No epsilon,
screen visibility assumption, or welding. Coincident triangles are candidates
for source review, not a license to delete a face. Keep primitive references.
"""
import argparse
import csv
import gzip
import hashlib
import json
import struct
from collections import Counter
from pathlib import Path

import numpy as np

VERTEX = np.dtype([('xyz', '<i2', 3), ('rgb', 'u1', 3), ('kind', 'u1'),
                   ('normal', 'i1', 3), ('pad', 'u1')])
COLUMNS = ['stage','family','frame','a','b','east','up','south','areaM2',
           'inkA','inkB','maxChannel','normalY','vertices']
DATUM = 6.13


def read(path):
    return json.loads(path.read_bytes())


def unpack(buf):
    end = 4 + struct.unpack_from('<I', buf)[0]
    return json.loads(buf[4:end]), memoryview(buf)[end:]


def signed_scene(root, info):
    blob = b''.join(p.read_bytes() for p in sorted(root.glob('scene.[0-9][0-9][0-9].wsp')))
    if 'storage' in info:
        storage = info['storage']
        sources = [blob, (root / 'scene.revision.wsp').read_bytes()]
        for data, key in zip(sources, ('base','revision')):
            if hashlib.sha256(data).hexdigest() != storage[key]['sha256']:
                raise ValueError('Unexpected scene volume ' + key)
        blob = b''.join(sources[i][at:at+size] for i, at, size in storage['spans'])
    if len(blob) != info['bytes'] or hashlib.sha256(blob).hexdigest() != info['sha256']:
        raise ValueError('Stale or damaged scene input')
    return blob


def source_frames(root, tag):
    mesh = np.memmap(root / (tag + '.raw'), mode='r', dtype=VERTEX)
    at = 0
    for idx, row in enumerate(read(root/'groups.json')[tag]):
        n, season = row[:2]
        part = mesh[at:at+n].reshape(-1, 3)
        at += n
        if season or not n:
            continue
        centre = np.array(row[2:5])[[0,2,1]] * [1,1,-1] - [0,DATUM,0]
        step = np.array(row[5:8])[[0,2,1]] * [1,1,-1]
        yield str(idx), part['xyz'][:, :, [0,2,1]], centre, step, part['rgb'], part['kind'][:,0]
    if at != len(mesh):
        raise ValueError('Partial upstream stream ' + tag)


def scene_frames(blob):
    header, body = unpack(blob)
    at = 0
    for page in header['pages']:
        level, x, z = page[:3]
        size = page[10]
        chunks, data = unpack(gzip.decompress(body[at:at + size]))
        at += size
        cursor = 0
        for idx, (n, east, up, south, step, mat) in enumerate(chunks):
            coords = np.frombuffer(data, dtype='u1', count=18*n, offset=cursor)
            # Reconstruct signed Int16s including wrapping relative offsets.
            q = coords.reshape(18,n).T.copy().view('<i2').reshape(n,3,3)
            q[:,1:] += q[:,:1]
            cursor += 18*n
            if mat >= 2:
                rgb = np.frombuffer(data,'u1',n*9,cursor).reshape(9,n).T.reshape(n,3,3)
                kind = np.full(n,mat+69,'u1')
                cursor += 9*n
            else:
                vk = np.frombuffer(data,'u1',n*4,cursor).reshape(4,n).T
                rgb = np.broadcast_to(vk[:,None,:3],(n,3,3))
                kind = vk[:,3]
                cursor += 4*n
            yield (f'{level}/{x}/{z}/{idx}', q, np.array([east,up,south]),
                   np.full(3,step), rgb, kind)
        if cursor != len(data):
            raise ValueError('Unexpected scene layout')
    if at != len(body):
        raise ValueError('Unexpected scene size')


def scan_frame(frame, row, stats):
    label, q, centre, step, rgb, kind = frame
    stats['faces'] += len(q)
    stats['frames'] += 1
    # Signed 64-bit products preserve even the extreme int16 ranges.
    delta = q[:,1:].astype('i8') - q[:,:1]
    normal = np.cross(delta[:,0],delta[:,1])
    valid = np.any(normal != 0, axis=1)
    stats['collapsed'] += int((~valid).sum())
    stats['retracted'] += int(np.all(delta==0,axis=(1,2)).sum())
    # Sort cyclic rotations only. Opposite faces are often intentional.
    a,b,c = ((q.view('u2')[:,:,0].astype('i8')<<32) |
             (q.view('u2')[:,:,1].astype('i8')<<16) | q.view('u2')[:,:,2]).T
    rb, rc = (b<a)&(b<c), (c<a)&(c<b)
    v = [np.where(rb, j, np.where(rc,k,i)) for i,j,k in ((a,b,c),(b,c,a),(c,a,b))]
    # Compare only constant colours of the same opaque surface type. Glass
    # and text use UVs/alpha and never enter this conflict test.
    flat = ((rgb[:,0]==rgb[:,1]) & (rgb[:,1]==rgb[:,2])).all(axis=1)
    color = (rgb[:,0,0].astype('i4')<<16) | (rgb[:,0,1].astype('i4')<<8) | rgb[:,0,2]
    ok = np.flatnonzero(valid & flat & (kind<70))
    stats['eligible'] += len(ok)
    if len(ok)<2:
        return
    order = ok[np.lexsort(tuple(t[ok] for t in (color,kind,*v)))]
    prev, curr = order[:-1], order[1:]
    pair = kind[prev]==kind[curr]
    for part in v:
        pair &= part[prev]==part[curr]
    if not pair.any():
        return
    # Count additional triangles of exactly the same colour separately.
    stats['sameInkCopies'] += int(np.sum(pair & (color[prev]==color[curr])))
    heads = np.flatnonzero(np.r_[True,~pair])
    ends = np.r_[heads[1:]-1,len(order)-1]
    take = color[order[heads]]!=color[order[ends]]
    start, end = heads[take], ends[take]
    if not len(start):
        return
    # Save one record per unique surface, even if there are >2 paints.
    p, r = order[start], order[end]
    triangles = q[p]*step + centre
    n = np.cross(triangles[:,1]-triangles[:,0],triangles[:,2]-triangles[:,0])
    area = np.linalg.norm(n,axis=1)*.5
    stats['conflicts'] += len(p)
    stats['areaM2'] += float(area.sum())
    for i,j,tri,vec,m2 in zip(p,r,triangles,n,area):
        contrast = int(np.max(abs(rgb[i,0].astype(int)-rgb[j,0])))
        if m2 >= .005 and contrast >= 16:
            stats['review'] += 1
        fmt = lambda k: f'{kind[k]}:#{color[k]:06x}'
        row([label,int(i),int(j),*tri.mean(0).round(5),round(float(m2),8),
             fmt(i),fmt(j),contrast,round(float(vec[1]/(2*m2)),5),
             json.dumps(tri.round(6).tolist(),separators=(',',':'))])


def inputs(root, project):
    upstream = read(project/'content/campus/upstream.json')
    actual = read(root/'inputs.json')
    if actual['rev'] != upstream['rev'] or any(actual['sources'].get(k)!=v for k,v in upstream['sources'].items()):
        raise ValueError('Regenerate paired exports from the pinned source')
    return {'upstream':upstream['rev'],'inputs':len(upstream['sources']),
            'geometry':read(project/'content/campus/atlas.json')['geometry']['sha256']}


def run(root, out, project=Path('.')):
    summary = inputs(root,project)
    summary['stages'] = {}
    out.mkdir(parents=True, exist_ok=False)
    geometry = read(project/'content/campus/atlas.json')['geometry']
    with (out/'surfaces.csv').open('x',newline='',encoding='utf8') as stream:
        writer = csv.writer(stream)
        writer.writerow(COLUMNS)
        def scan(stage, family, frames):
            totals = Counter()
            for frame in frames:
                scan_frame(frame, lambda r: writer.writerow([stage,family,*r]), totals)
            summary['stages'].setdefault(stage,{})[family] = dict(totals)
            print(stage,family,totals['faces'],totals['sameInkCopies'],totals['conflicts'],
                  totals['review'],round(totals['areaM2'],2),flush=True)
        for stage, base in [('export',root/'unassembled'),('web',root)]:
            for tag in read(base/'groups.json'):
                scan(stage,tag,source_frames(base,tag))
        scan('game','scene',scene_frames(signed_scene(project/'public/campus',geometry)))
    (out/'surfaces.json').write_text(json.dumps(summary,ensure_ascii=False,indent=2)+'\n')


if __name__=='__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('paired',type=Path)
    parser.add_argument('out',type=Path)
    args = parser.parse_args()
    run(args.paired,args.out)

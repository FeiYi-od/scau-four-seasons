# SPDX-License-Identifier: MIT
"""Recover old Huashan wing ownership by matching two signed mesh streams."""
from pathlib import Path
from hashlib import sha256
import gzip
import json
import subprocess
import sys

import numpy as np

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent / 'huashan'))
from rebase import unpack, load
from stage import geometry

SURVEY = 'd6991615be2ba2b407329827e34f15ae2f6de513'
LEGACY = 'tools/site-geometry/layouts/hs.json'
GRID = 'web/source/web/site-hs.gz'
SCALE = .935
C, S = np.cos(.003), np.sin(.003)


def upstream(file, signature):
    data = subprocess.check_output(['git', 'show', SURVEY + ':' + file])
    if sha256(data).hexdigest() != signature:
        raise ValueError('Check the original source for ' + file)
    return data


def world(xyz):
    return xyz @ np.array([[C, 0, -S], [-S, 0, -C], [0, 1, 0]]) + [-1106, 6.58, -377.1]


def site(xyz):
    return (xyz - [-1106, 6.58, -377.1]) @ np.array([[C, -S, 0], [0, 0, 1], [-S, -C, 0]])


def span(mask):
    first, = np.where(np.diff(np.r_[False, mask, False]))
    return [[int(i),int(j-i)] for i,j in first.reshape(-1,2)]


def keys(xyz):
    return np.ascontiguousarray(xyz, dtype='<i4').reshape(-1,9).view('V36').reshape(-1)


def original(before):
    # Recreate the local-to-DS01 grid used for each of the old Blender
    # wings, preserving the original winding, including coincident faces.
    data = gzip.decompress(upstream(GRID, '0b8ff7b23e9c57c096c9fe5ff8fd26c672e717a72faa8337db54dda91fbb6cd7'))
    end = 8 + int.from_bytes(data[4:8], 'little')
    grid = json.loads(data[8:end])[0]
    centre, step = np.array(grid[2:5]), np.array(grid[5:8])
    chunks, src = [], {}
    for ob in json.loads((before/'objects.json').read_bytes()):
        if '衣物' in ob['name']:
            continue
        index = ob['key']
        if index not in src:
            with np.load(before/f'{index}.npz') as m:
                src[index] = m['vertices'], m['faces']
        v, faces = src[index]
        a = np.array(ob['matrix'])
        p = v @ a[:3,:3].T + a[:3,3]
        p = p @ np.array([[SCALE*C,SCALE*S,0],[-SCALE*S,SCALE*C,0],[0,0,1]]) + [-1106,377.1,12.71]
        q = np.rint((p-centre)/step).astype('i2')
        chunks.append(q[faces])
    signed = []
    for filename, signature in [
        ('site-base','b199749857287f94550e840f7d719836115de7ccde9c75d8e4b9ceb41b19e977'),
        ('site-hs','0b8ff7b23e9c57c096c9fe5ff8fd26c672e717a72faa8337db54dda91fbb6cd7')
    ]:
        data = gzip.decompress(upstream('web/source/web/'+filename+'.gz',signature))
        end = 8 + int.from_bytes(data[4:8], 'little')
        labels = json.loads(data[8:end])
        source = np.frombuffer(data[end:],'u1').reshape(14,-1).T.copy()
        here = []
        at = 0
        for r in labels:
            n = r[0]
            if r[2:8]==grid[2:8] and not r[1]:
                here.append(source[at:at+n])
            at += n
        assert len(source)==at
        signed.append(np.concatenate(here)[:,:6].copy().view('<i2').reshape(-1,3,3))
    q = np.concatenate(signed)
    # Query the survey against the full submitted mesh. Only a subset of
    # its objects were included by the older two-band web exporter.
    order = np.argsort(keys(q))
    table = keys(q[order])
    hits = np.zeros(len(q),bool)
    for t in chunks:
        k = keys(t)
        ix = np.searchsorted(table,k).clip(0,len(table)-1)
        hits[ix[table[ix]==k]] = True
    known = table[hits]
    sel = known[np.searchsorted(known,table).clip(0,len(known)-1)] == table
    hits[order] = sel
    decoded = q * step.astype('f4') + centre.astype('f4')
    decoded[:,:,2] -= 6.13
    xyz = decoded[:,:,[0,2,1]] * np.array([1,1,-1],dtype='f4')
    print('Selected DS01',len(known),int(hits.sum()),'of',len(hits),flush=True)
    return xyz, hits, len(signed[0])


def old_shell(atlas, before):
    xyz, hits, split = original(before)
    # Each WSP chunk has its own rounded origin and half-millimetre step.
    # Recompute the exact local integer under float32 arithmetic.
    a,b,c = xyz.transpose(1,0,2)
    cross = np.cross(b-a,c-a)
    live = np.sqrt((cross*cross).sum(axis=1))*.5>1.e-9
    wings = xyz[hits&live]
    np.save(before.parent/'covered.npy',xyz[:split][hits[:split]])
    print('Nondegenerate',len(wings),flush=True)

    head, body = unpack(geometry(atlas))
    pos = 0
    tables = {}
    cuts = []
    bands = [0,0,0]
    for level,_,_,_,x,_,z,X,_,Z,size,page in head['pages']:
        raw = body[pos:pos+size]
        pos += size
        if X < -1108 or x > -1009 or Z < -406 or z > -363:
            continue
        parts, mesh = unpack(gzip.decompress(raw))
        at = first = 0
        for chunk, (n,u,v,w,unit,texture) in enumerate(parts):
            buf = mesh[at:at+18*n]
            at += n * (22 if texture < 2 else 27)
            if -1150 < u < -970 and -460 < w < -315 and texture < 2:
                q = np.frombuffer(buf,'u1').reshape(18,n).T.copy().view('<i2').reshape(-1,3,3)
                q[:,1:] += q[:,:1]
                if level not in tables:
                    sizeXZ,height = [(48,20),(16,6),(8,3)][level]
                    cell = np.floor(wings.mean(1)/np.array([sizeXZ,height,sizeXZ],'f4')).astype(int)
                    tables[level] = {}
                    ids, inv, count = np.unique(cell,axis=0,return_inverse=True,return_counts=True)
                    for abc,ix in zip(ids,np.split(np.argsort(inv.ravel()),np.cumsum(count[:-1]))):
                        tables[level][tuple(abc)] = wings[ix]
                ref = np.array([u,v,w],dtype='f4')
                centre = (q.astype('f4')*unit+ref).mean(1)
                dims = np.array([(48,20,48),(16,6,16),(8,3,8)][level])
                ix = np.floor(centre/dims).astype(int)
                ids = np.unique(ix,axis=0)
                pool = [tables[level][tuple(key)] for key in ids if tuple(key) in tables[level]]
                if not pool:
                    first += n
                    continue
                src = np.concatenate(pool)
                table = np.sort(keys(np.rint((src-ref)/unit)))
                k = keys(q)
                sel = table[np.searchsorted(table,k).clip(0,len(table)-1)] == k
                if sel.any():
                    cuts.append(dict(page=page,chunk=chunk,fragment=first,faces=n,drop=span(sel),lower=[]))
                    bands[level] += int(sel.sum())
            first += n
        assert at == len(mesh)
    print('Old wing triangles by band', bands, 'chunks', len(cuts), flush=True)
    assert sum(bands)==len(wings)==929266
    return cuts


if __name__ == '__main__':
    source = Path(sys.argv[1])
    atlas = json.loads(Path('content/campus/atlas.json').read_bytes())
    result = old_shell(atlas, source/'before')
    (source/'render.json').write_text(json.dumps(result,separators=(',',':')))

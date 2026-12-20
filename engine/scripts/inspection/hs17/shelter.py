# SPDX-License-Identifier: MIT
"""Replace only wing camera/shelter faces, retaining all other signed pages."""
import gzip
from hashlib import sha256
import json
import subprocess

import numpy as np

from retire import unpack, keys
from model import wing, place, style, OPEN, turn_doors
from common import binary, zipped

BASE = 'eb01ec1f575ded6d008f090a51d97a3fd890f038'
FILE = 'campus/cover.bin.gz'
ORIGINAL = '22841574b56bbd5f6fd5230d52a8818a724393632972a48275d5455d0e1c6bf4'


def ordered(pts):
    return pts[np.arange(len(pts))[:,None],np.lexsort((pts[:,:,1],pts[:,:,2],pts[:,:,0]),axis=1)]


def encode(q):
    assert abs(q).max()<32767
    return q.astype('<i2').view('u1').reshape(-1,18).T.tobytes()


def panels(raw):
    batch = []
    rows = json.loads((raw/'rooms.json').read_bytes())
    for o in json.loads((raw/'objects.json').read_bytes()):
        name = o['name']
        if not (name.startswith(('HS_12栋','HS_13栋')) and '自行车' not in name):continue
        with np.load(raw/(str(o['key'])+'.npz')) as data:
            v,t = data['vertices'].astype('f8'),data['faces']
            glass = np.array([style(m)=='pane'for m in data['materials']])[data['slots']]
        if name.endswith('02_立面'):
            turn_doors(v,[r for r in rows if r['bay'] in OPEN and name.startswith('HS_'+r['bay'][:2]+'栋_'+r['bay'][3:5]+'_')])
        a = np.array(o['matrix'])
        p = place(wing(name),v@a[:3,:3].T+a[:3,3])[t]
        normal = np.cross(p[:,1]-p[:,0],p[:,2]-p[:,0])
        area = np.linalg.norm(normal,axis=1)*.5
        width,height,depth = np.ptp(p,axis=1).T
        wide = np.hypot(width,depth)
        top = abs(normal[:,1])>area*1.35
        panel = (wide>.54)&(height>1.05)&(area>.64)
        pane = glass&(wide>.32)&(height>.18)&(area>.07)
        batch.append(p[(top&(area>1.42))|(~top&(panel|pane))])
    return np.concatenate(batch)


def rebuild(raw):
    archive = subprocess.check_output(['git','show',BASE+':engine/public/'+FILE])
    assert sha256(archive).hexdigest()==ORIGINAL
    h,b = unpack(gzip.decompress(archive))
    old = np.load(raw/'covered.npy')
    parts,rows = [],[]
    offset = retired = 0
    for name,x,z,n in h['pages']:
        buf = b[offset:offset+n*18]
        offset += n*18
        if name=='site-base' and x in (-1152,-1024) and z in (-512,-384):
            q = np.frombuffer(buf,'u1').reshape(18,n).T.copy().view('<i2').reshape(n,3,3)
            survey = ordered(np.rint((old-[x,0,z])*100).astype('i4'))
            sel = np.isin(keys(q),keys(survey))
            retired += int(sel.sum())
            n -= int(sel.sum())
            if not n:continue
            buf = encode(q[~sel])
        rows.append([name,x,z,n])
        parts.append(buf)
    assert len(b)==offset
    points = panels(raw/'after')
    cells = np.floor(points.mean(1)[:,[0,2]]/128).astype(int)*128
    added = 0
    for x,z in np.unique(cells,axis=0).tolist():
        p = points[(cells==[x,z]).all(1)]
        q = ordered(np.rint((p-[x,0,z])*100).astype('i4'))
        q = np.unique(q.reshape(-1,9),axis=0).reshape(-1,3,3)
        a,b,c = q.transpose(1,0,2)
        q = q[np.linalg.norm(np.cross(b-a,c-a),axis=1)>1]
        if not len(q):continue
        rows.append(['hs17',x,z,len(q)])
        parts.append(encode(q))
        added += len(q)
    print('Camera and shelter',retired,'retired,',added,'new panels')
    return zipped(binary(dict(schema=1,pages=rows),b''.join(parts)))


if __name__=='__main__':
    from pathlib import Path
    import sys
    work = Path(sys.argv[1])
    (work/FILE.split('/')[-1]).write_bytes(rebuild(work/'raw'))

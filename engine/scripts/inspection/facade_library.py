# SPDX-License-Identifier: GPL-3.0-only
"""Recover named Blender assemblies in an existing signed campus export.

No per-window coordinates or face numbers are authored here. Refuse a match
unless every corner exists on the SAME source object in the pre-grade frame.
The old web kit triangulates some quads on the opposite diagonal, so compare
source vertices, not a presumed Blender triangle order. Instance and mesh
records stay in the authoring layer, separate from runtime pages.
"""
from pathlib import Path
from collections import Counter
import argparse
import gzip
import json
import hashlib
import sys

import numpy as np
from scipy.spatial import cKDTree

sys.path[:0] = [str(Path(__file__).resolve().parents[1]/'campus'),
                str(Path(__file__).resolve().parents[1])]
from common import DATUM, SURVEY
from structures.datums import reserved
from structures.bindings import glass as is_glass
from structures.source import Source


# Root tags from terrain743/place.py and the named authoring collections.
HOSTS = {
    '教五':'957193796', '数信':'8503651', '芷园':'205495147',
    '图书馆后座':'614119183', '红满堂':'205489317', '理学院旧址':'371361763',
    '农学馆':'614119152', '天文台':'360701428', '农业博物馆':'205503560',
    '西南门':'southwest-gate',
}
HALLS = {'西馆':'1492101743','东馆':'1492101745'}


def parent(name,row):
    group = row['move'][2]
    if group=='三馆主体':
        return HALLS.get(name[:2])
    if group=='总馆':
        # Keep the actual forecourt and sloped access in its own terrain stream.
        if '前坪铺地' in name or '石阶拼缝' in name or '双侧花池' in name:
            return None
        return '614119185' if name.endswith('614119185') else '614119184'
    if group in ('芷园','数信') and not any(label in name for label in (
            '窗','墙','门','玻','幕','柱','楼板','廊','阳台','冷柜','隔断','檐','栏','竖梃','立面')):
        return None
    return HOSTS.get(group)


class Library:
    def __init__(self,folder):
        data = json.loads((folder/'index.json').read_bytes())
        if data['schema']!=1 or data['frame']!='ENU':
            raise ValueError('Unsupported library layout')
        skip = {name for name,_ in data['other']}
        self.inputs = data['inputs']
        self.items = [dict(name=n,host=k,**r) for n,r in data['objects'].items()
                      if n not in skip and (k:=parent(n,r))]
        self.meshes = data['meshes']
        self.vertices = np.memmap(folder/'vertices.f32','<f4','r').reshape(-1,3)
        self.faces = np.memmap(folder/'faces.u32','<u4','r').reshape(-1,4)

    def geometry(self,item):
        m = self.meshes[item['mesh']]
        start,n = m['vertices']
        if start<0 or start+n>len(self.vertices):
            raise ValueError('Bad vertex range')
        a,k = m['faces']
        rows = self.faces[a:a+k]
        v = self.vertices[start:start+n]
        digest = hashlib.sha256(v.tobytes()+rows[:,:3].tobytes()+rows[:,3].tobytes()).hexdigest()
        if digest!=m['hash']:
            raise ValueError('Bad mesh '+item['name'])
        mat = np.asarray(item['transform'])
        return v@mat[:,:3].T+mat[:,3]


def ranges(faces):
    if not len(faces):
        return []
    q = np.sort(faces)
    if np.any(np.diff(q)<=0):
        raise ValueError('Repeated source face')
    pos = np.r_[0,np.flatnonzero(np.diff(q)!=1)+1]
    return np.c_[q[pos],np.diff(np.r_[pos,len(q)])].tolist()


def bind(lib,src,tag,omitted):
    ix,part,raw = src.frames(tag)
    allowed = ~omitted[ix]&np.isin(part['ink'][:,3],[0,2,6])
    ix,part,raw = ix[allowed],part[allowed],raw[allowed]
    p = part['p'][:,:,[0,2,1]].astype('f8')
    p[:,:,1] *= -1
    p[:,:,2] = raw+float(DATUM)
    mid = p.mean(1)
    center = cKDTree(mid)
    owners = np.full(len(ix),-1,'i4')
    cost = np.full(len(ix),np.inf)
    offset = np.zeros(len(ix))
    # WSP is quantised a second time (up to 10 mm per unit). Accept no
    # more than the sum of the legacy half-cell and WSP half-cell.
    tolerance = .0086
    keys = np.array([item['host'] for item in lib.items])
    ambiguous = np.zeros(len(ix),bool)
    for j,item in enumerate(lib.items):
        if (tag in ('built','fine')) != (item['move'][2] in (
                '西南门','三馆主体','农学馆','农业博物馆','理学院旧址','红满堂','天文台')):
            continue
        lo,hi=np.array(item['bounds']).reshape(2,3)
        # The pre-grade web export raises the three halls together by 80 mm.
        # This offset is evidenced by all three corners, not a terrain sample.
        bias=.08 if item['move'][2]=='三馆主体' else 0.
        lo[2]+=bias
        hi[2]+=bias
        local = np.asarray(center.query_ball_point((hi+lo)/2,(hi-lo).max()/2+.01,p=np.inf),'i8')
        if not len(local):
            continue
        local = local[((mid[local]>=lo-.01)&(mid[local]<=hi+.01)).all(1)]
        if not len(local):
            continue
        q = lib.geometry(item)
        q[:,2]+=bias
        distances = cKDTree(q).query(p[local],distance_upper_bound=tolerance,p=np.inf)[0].max(1)
        ok = np.isfinite(distances)
        valid,d = local[ok],distances[ok]
        conflict = (owners[valid]>=0)&(keys[owners[valid]]!=item['host'])
        ambiguous[valid[conflict]] = True
        use = d<cost[valid]
        picks = valid[use]
        owners[picks],cost[picks],offset[picks] = j,d[use],bias
    owners[ambiguous]=-1
    summary = {}
    glass = is_glass(part['ink'])
    labels = src.labels[ix]&0xffffff
    for j in np.unique(owners[owners>=0]):
        item = lib.items[j]
        mask = owners==j
        host = item['host']
        stat = summary.setdefault(host,Counter())
        stat['faces']+=int(mask.sum())
        stat['glass']+=int(glass[mask].sum())
        item.setdefault('evidence',{})[tag] = dict(rows=ranges(labels[mask]),margin=round(float(cost[mask].max()),6),
            count=int(mask.sum()),glass=int(glass[mask].sum()),ungradedBias=float(offset[mask][0]))
    print(tag,'identified',int((owners>=0).sum()),'disputed',int(ambiguous.sum()),
          {k:(v['faces'],v['glass']) for k,v in summary.items()},flush=True)


def run(library,source_pair,cache):
    lib = Library(library)
    src = Source(source_pair,cache)
    src.prepare()
    omitted = reserved(src)
    for tag in ('urban','built','urban_near','fine'):
        bind(lib,src,tag,omitted)
    rows = [dict(name=q['name'],collections=q['group'],mesh=q['mesh'],host=q['host'],sourceShift=q['move'][1],
                 matrix=q['transform'],bounds=q['bounds'],groups=q['evidence'])
            for q in lib.items if 'evidence' in q]
    meshes = {q['mesh']: {k:lib.meshes[q['mesh']][k] for k in ('hash','materials')} for q in rows}
    return dict(schema=1,source=src.atlas['source'],geometry=src.atlas['geometry']['sha256'],frame='ENU',
                files=lib.inputs,meshes=meshes,objects=rows)


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('library',type=Path)
    parser.add_argument('--source-pair',type=Path,default=SURVEY)
    parser.add_argument('--cache',type=Path,default=Path('local/architecture-cache'))
    parser.add_argument('--file',type=Path,default=Path('content/authoring/structures/library.json.gz'))
    parser.add_argument('--check',action='store_true')
    args=parser.parse_args()
    data=run(args.library,args.source_pair,args.cache)
    plain=json.dumps(data,ensure_ascii=False,allow_nan=False,separators=(',',':')).encode()
    if args.check:
        if gzip.decompress(args.file.read_bytes())!=plain:
            raise ValueError('Rebind named meshes')
    else:
        with args.file.open('xb') as f:
            f.write(gzip.compress(plain,compresslevel=9,mtime=0))
    print('Objects',len(data['objects']),'meshes',len(data['meshes']),flush=True)

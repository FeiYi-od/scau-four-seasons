# SPDX-License-Identifier: MIT
"""Trace R74.4 pedestrian stairways and connected aprons to exact WSP faces."""
import argparse
from itertools import permutations
from pathlib import Path
import sys
import gzip
import json
import numpy as np
import shapely as sh
from scipy.spatial import cKDTree

SCRIPTS=Path(__file__).resolve().parents[2]
sys.path[:0]=[str(SCRIPTS/'campus'),str(SCRIPTS)]
from common import SURVEY, DATUM, DEST, compact, zipped
from inspection.shells import unpack
from structures.source import Source, checked, sha
from structures.entrances import read, face_index

OUT=Path('content/authoring/structures/walkways.json.gz')


def planes(path):
    with np.load(path) as a:
        p=a['p'].astype('f8')[:,[0,2,1]]
        p[:,2]*=-1
        p[:,1]-=DATUM
        t=a['t'].reshape(-1,12,3)[:,2:4]
        if not np.array_equal(t%8,np.tile([[[4,5,6],[4,6,7]]],(len(t),1,1))):
            raise ValueError('Changed top topology '+str(path))
        return p[t].reshape(-1,3,3)


def index(src,model):
    table=read(src)
    checked(DEST/'navigation.bin.gz',src.atlas['navigation'])
    nav,_=unpack(gzip.decompress((DEST/'navigation.bin.gz').read_bytes()))
    roads={r[0]:r for r in nav['roads']}
    files={name:sha(model/name) for name in ('steps.json','steps.npz','接台设计.json','apron.npz')}
    top={name:planes(model/(name+'.npz')) for name in ('steps','apron')}
    labels,w=face_index(src)
    corners=src.faces[w]['p'].astype('f8')
    tree=cKDTree(corners.mean(1))
    order=np.asarray(list(permutations(range(3))))
    claimed={i for e in table['items'] for i in e.get('faces',[])}
    output=[]

    def bind(metadata,source,first,n):
        expected=top[source][2*first:2*(first+n)]
        if len(expected)!=2*n or n<1:
            raise ValueError('Truncated authoring geometry')
        _,nearest=tree.query(expected.mean(1))
        raw=corners[nearest]
        delta=abs(raw[:,order]-expected[:,None]).max(axis=(2,3)).min(1)
        row=dict(**metadata,source=source,first=first,count=n)
        output.append(row)
        if np.all(delta>.009):
            row['status']='unmatched'
            return
        if np.any(delta>.009):
            raise ValueError('Partial match '+row['host'])
        ids=labels[nearest].tolist()
        if len(set(ids))!=len(ids) or claimed.intersection(ids):
            raise ValueError('Reused support '+row['host'])
        claimed.update(ids)
        centers=raw[:,[0,1,2]].reshape(-1,6,3).mean(1)
        row.update(status='active',faces=ids,centers=centers.round(5).tolist(),
                   maximumError=round(float(delta.max()),7))

    offset=0
    for key,rise,count in json.loads((model/'steps.json').read_bytes()):
        code=str(key)+'.0'
        road=roads[code]
        if road[3]!='steps' or any(k!=code and k.startswith(str(key)+'.') for k in roads):
            raise ValueError('Road identity not unique '+str(key))
        points=top['steps'][offset*2:(offset+count)*2].reshape(-1,6,3).mean(1)
        # The original route also contains its level approaches. Test the
        # ordered projections on the entire polyline, preserving separate
        # flights where an intermediate path links two sections.
        line=sh.LineString(road[4])
        pts=sh.points(points[:,[0,2]])
        along=sh.line_locate_point(line,pts)
        if sh.distance(line,pts).max()>.20 or np.diff(along).min()<=0:
            raise ValueError('Different pedestrian link '+str(key))
        bind(dict(way=code,host='ground.road.'+code,role='steps',surveyRise=rise,
                  breaks=(np.flatnonzero(np.diff(along)>1.6)+1).tolist()),
             'steps',offset,count)
        offset+=count
    if offset*2!=len(top['steps']):
        raise ValueError('Incomplete stairs ledger')
    groups={'stairs':[e for e in table['items'] if e['category']=='顺坡接台阶'],
            'returnT':[e for e in table['items'] if e['category']=='沿墙转向']}
    offset=0
    for a in json.loads((model/'接台设计.json').read_bytes())['items']:
        e=groups[a['group']][a['index']]
        if a['osm']!=e['key'] or e['status']!='exterior' or offset!=a['first']:
            raise ValueError('Original apron is no longer connected')
        bind(dict(door=e['row'],host='campus.plot.'+e['key'],role='apron-'+str(e['index'])),
             'apron',offset,a['count'])
        offset+=a['count']
    if offset*2!=len(top['apron']):
        raise ValueError('Incomplete apron ledger')
    return dict(schema=1,frame='XYZ',source=table['source'],geometry=table['geometry'],
                contact=table['contact'],navigation=src.atlas['navigation']['sha256'],inputs=files,items=output)


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('model',type=Path)
    parser.add_argument('--cache',type=Path,required=True)
    parser.add_argument('--source-pair',type=Path,default=SURVEY)
    parser.add_argument('--out',type=Path,default=OUT)
    parser.add_argument('--check',action='store_true')
    args=parser.parse_args()
    src=Source(args.source_pair,args.cache)
    src.prepare()
    data=index(src,args.model)
    encoded=compact(data)
    if args.check:
        if gzip.decompress(args.out.read_bytes())!=encoded:
            raise ValueError('Walkway index changed')
    else:
        with args.out.open('xb') as f:
            f.write(zipped(encoded))
    for layer in ('steps','apron'):
        active=[q for q in data['items'] if q['status']=='active' and q['source']==layer]
        print(layer,len(active),sum(q['count'] for q in active),max(q['maximumError'] for q in active))


if __name__=='__main__':
    main()

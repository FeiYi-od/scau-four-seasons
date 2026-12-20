# SPDX-License-Identifier: MIT
"""Resolve R74.4 doorway parts to exact frozen ground and WSP addresses.

Only take complete authored boxes, recesses, step lips and rail vertices.
Proximity alone is never a selector for a face in the output.
"""
import argparse
from collections import Counter
import gzip
import json
from pathlib import Path
import sys

import numpy as np


scripts = Path(__file__).resolve().parents[2]
sys.path[:0] = [str(scripts/'campus'), str(scripts)]
from structures.source import Source, SURVEY, sha
from structures.entrances import read

targets = {2:'ts-dorm-03', 4:'ts-dorm-03', 6:'ts-dorm-04', 8:'ts-dorm-04',
           61:'ts-dorm-08', 62:'ts-dorm-08', 64:'ts-dorm-08',
           65:'ts-dorm-07', 68:'ts-dorm-07', 98:'south-sixth',
           102:'south-sixth', 114:'south-xiangyuan', 115:'south-xiangyuan'}
# R74 bank segments under the culture hall. The two overlapping courses
# cross the R78 north treads at y=-.305. Do not withdraw the flanking
# segments 5585/5587 or the lower ring beneath the south landing.
north_bank=(5586,5641,5642)
extras = {'lower.npz':'1602f0d990744a288a3e8903eea5ea6423f7aafb4841fe40c9300be93756f634',
          'stairmetal.npz':'35e4795f59903b8c84249a801f8a8011b1eaa75c07d72ac26f2abb00b45100f0',
          'stairtip.npz':'c9646d2fe205686b048c3363d3a962ce84c74de083aae62c3a60cfa2c496d75e',
          'returnW.npz':'c203e1c3bb4c4b2629efa6c0ff2905711d049e01af5abbdc50e7cad20d6a743a',
          'returnR.npz':'5015f64eaae6c6ffecb6faf70f24215d8f129eaea7dd15f8bc2553a466e8b59c'}
def blocks(src,ids):
    rows=[]
    for face in sorted(ids):
        seg=src.segments[np.searchsorted(src.segments[:,0],face,side='right')-1]
        first,count,_,_,_,_,_,page,chunk=map(int,seg)
        page_hash=src.pages[page][11]
        if not rows or (page_hash,chunk)!=(rows[-1]['page'],rows[-1]['chunk']):
            offset=int(sum(p[3] for p in src.pages[:page]))
            rows.append(dict(page=page_hash,chunk=chunk,fragment=first-offset,faces=count,drop=[]))
        drop=rows[-1]['drop']
        at=int(face-first)
        if drop and sum(drop[-1])==at:
            drop[-1][1]+=1
        else:
            drop.append([at,1])
    return rows

def nearest(points,vertices):
    pts=points.reshape(-1,points.shape[-1])
    q=vertices.reshape(-1,vertices.shape[-1])
    targets=np.unique(q,axis=0)
    unique,indices=np.unique(pts,axis=0,return_inverse=True)
    distances=np.linalg.norm(unique[:,None]-targets,axis=-1).min(1)
    return distances[indices].reshape(points.shape[:-1])

def xyz(p):
    v=p[...,[0,2,1]].astype('f8')
    v[...,1]-=6.13
    v[...,2]*=-1
    return v

def retiring(src,model,*,replacements=None):
    survey=read(src)
    selected=targets if replacements is None else {r:v['site'] for r,v in replacements.items()}
    ledger=json.loads((SURVEY/'districts.json').read_text()) if replacements is None else None
    hashes=survey['inputs']|extras
    for name,h in hashes.items():
        if sha(model/name)!=h:raise ValueError('Changed doorway input '+name)
    parts={}
    for name in ('stairs','stairtip','stairmetal','returnW','returnS','returnT','returnR'):
        with np.load(model/(name+'.npz')) as rec:
            parts[name]=xyz(rec['p']),rec['m']
    beds,mats=parts['stairs']
    beds=beds.reshape(-1,8,3)[mats[::12]==2].reshape(-1,4,8,3)
    ground=np.flatnonzero(src.labels>>24==src.names.index('ground'))
    labels=src.labels[ground]&0xffffff
    lookup=np.full(labels.max()+1,-1,'i4')
    lookup[labels]=ground
    material=src.faces['ink'][ground]
    # Same ink is also present at foundations and retaining walls. Match
    # vertices against the actual source object before accepting any face.
    eligible=(material[:,3]>=40)&(material[:,3]<=42)
    eligible|=(material[:,3]==0)&np.isin(material[:,0],[81,143])
    candidates=ground[eligible]
    centres=src.faces['p'][candidates].mean(1)
    retired=set()
    records=[]
    number=-1
    for e in survey['items']:
        if e['status']=='shared-interior':continue
        number+=1
        row=e['row']
        if row not in selected:continue
        key=e['key']
        station=selected[row]
        info=ledger['sites'][station] if ledger is not None else replacements[row]
        if info['pad']!=key or not info['shell'] or e['status']!='exterior':
            raise ValueError('No live source doorway '+str(row))
        xyz0=np.array(e['route']['centers'])
        box=xyz0[:,[0,2]]
        low,high=box.min(0)-2.6,box.max(0)+2.6
        nearby=candidates[np.all((centres[:,[0,2]]>=low)&(centres[:,[0,2]]<=high),axis=1)]
        saved=set()
        counts=Counter()
        def take(kind,ix):
            values=set(map(int,ix))
            if saved&values or retired&values or len(ix)!=len(values):
                raise ValueError('Overlapping stair parts')
            saved.update(values)
            counts[kind]+=len(values)
        def select(kind,corners,ink,n):
            # Require all three corners from a single indexed source.
            ix=nearby[src.faces['ink'][nearby,3]==ink]
            dist=nearest(src.faces['p'][ix],corners)
            match=ix[dist.max(1)<.004]
            if len(match)!=n:raise ValueError(f'{row} {kind} {len(match)} != {n}')
            take(kind,match)
        for a,b in np.array(e['faces']).reshape(-1,2):
            if a+1!=b:raise ValueError('Non-contiguous step')
            ix=lookup[a:a+10]
            xyz1=src.faces['p'][ix]
            if min(ix)<0 or not (src.faces['ink'][ix,3]==40).all():
                raise ValueError('Unknown tread layout')
            q=xyz1[0:2].reshape(-1,3)
            # Each of the 4 sides has 2 faces. Grade packing omits bottoms.
            if nearest(xyz1[:,:,[0,2]],q[:,[0,2]]).max()>.004 or np.ptp(xyz1[2:,:,1],axis=1).min()<.025:
                raise ValueError('Not an exact side wall')
            take('steps',ix)
        for block in beds[number]:
            select('base',block,41,10)
        if e['extra']:
            first=e['flightStart']
            span=slice(first,first+e['extra'])
            turn='bridge' in e
            p,m=parts['returnT' if turn else 'stairtip']
            strips=p.reshape(-1,8,3)[m[::12]==1][span]
            select('lip',strips,42,2*e['extra'])
            if turn:
                p,m=parts['returnS']
                select('return-base',p.reshape(-1,8,3)[m[::12]==2][e['bridge']],41,10)
                p,_=parts['returnW']
                select('return-wall',p.reshape(-1,8,3)[span],41,10*e['extra'])
            if turn or e['extra']>=4:
                stride=8 if turn else 24
                p,_=parts['returnR' if turn else 'stairmetal']
                tubes=p.reshape(-1,stride,3)
                contains=np.all((tubes[:,:,[0,2]]>=low)&(tubes[:,:,[0,2]]<=high),axis=(1,2))
                if not contains.any():raise ValueError('Missing handrail')
                select('rail',tubes[contains],0,(12 if turn else 44)*int(contains.sum()))
        if row==115:
            with np.load(model/'lower.npz') as lower:
                vertices=lower['p'].reshape(-1,8,3)
                materials=lower['m'].reshape(-1,12)
                for i in north_bank:
                    corners=xyz(vertices[i])
                    if not np.all(materials[i]==2) or abs(corners[:,1].max()+.305)>.001:
                        raise ValueError('Changed culture hall north foundation')
                    select('bank',corners,41,10)
        retired.update(saved)
        records.append(dict(key=key,index=e['index'],row=row,site=station,
            faces=sorted(int(src.labels[i])&0xffffff for i in saved),blocks=blocks(src,saved),counts=dict(counts),
            reason='R78 shell '+station,stationSha256=info['sha256']))
        if row==115:
            records[-1]['bank']=dict(source='lower.npz',boxes=north_bank,material=2,top=-.305)
    return dict(schema=1,source=survey['source'],geometry=survey['geometry'],contact=survey['contact'],
                doorfinal=hashes['doorfinal.csv'],inputs=hashes,items=records)

if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('model',type=Path)
    parser.add_argument('--cache',required=True,type=Path)
    parser.add_argument('--output',type=Path,default=Path(__file__).with_name('r78-retired.json'))
    parser.add_argument('--check',action='store_true')
    args=parser.parse_args()
    src=Source(SURVEY,args.cache)
    src.prepare()
    table=retiring(src,args.model)
    raw=json.dumps(table,ensure_ascii=False,separators=(',',':'))+'\n'
    if args.check:
        if args.output.read_text()!=raw:raise ValueError('Rebuild signed entrance removal list')
    else:
        with args.output.open('x')as stream:stream.write(raw)
    print([(e['row'],len(e['faces']))for e in table['items']])

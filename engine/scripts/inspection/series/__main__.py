# SPDX-License-Identifier: MIT
"""Create two independent GLB and rig pairs in a new output directory.

    python -m scripts.inspection.series local/take-01 [so7|cove]
"""
import argparse
from pathlib import Path
from hashlib import sha256
import gzip
import json
import numpy as np

from ..cabin_mesh import encode
from ..fleet_rig import rounded,box
from .mesh import unit, Skin
from .body import Shell, A, B
from .glazing import glasshouse
from .rollers import corners
from .lights import lights
from .cabin import cabin

EMIT={'headlamp':[.563,.588,.616],'brake':[.51,.008,.004],'signal':[.602,.165,.009],
      'instruments':[.035,.374,.323]}


def spec(key):
    c=key=='cove'
    # Overall dimensions and 3.000 m axle spacing follow the two public
    # reference envelopes in docs/electric-series.md. Track, tyres, stroke,
    # reduction and ergonomics belong to these original Wushan models.
    length,width,height=(4.999,1.996,1.60) if c else (4.997,1.963,1.455)
    r=.389 if c else .356
    track=1.706 if c else 1.682
    axle=3.
    hubs={'wheel'+ax+side:[k*track/2,r,z] for ax,z in [('F',-axle/2),('R',axle/2)]
          for side,k in [('L',-1.),('R',1.)]}
    x,h,z=(-.422,.538,.075) if c else (-.417,.405,.061)
    sill=.304 if c else .239
    slope=.417 if c else .375
    y=h+.389
    pivot=rounded([x,y,z-.483])
    door=dict(hinge=[.89,.629,A],tip=[.928,.629,B],yaw=1.11)
    beam=.688 if c else .601
    dash=dict(center=rounded([.002,y+.004,z-.647]),size=[.29,.125],normal=rounded(unit([0.,.42,1.])),
              strip=dict(center=rounded([x,.863+.113*c,-.702]),size=[.217,.047]))
    title='粟米 悠七' if c else '粟米 So七'
    return dict(modelId=key,name=title,units='metres',up='+Y',forward='-Z',dimensions=[length,width,height],
                track=track,wheelRadius=r,axleLength=axle,springTravel=.098 if c else .072,
                electricReduction=10.2 if c else 9.4,
                hubs=hubs,frontHub=[0,r,-axle/2],rearHub=[0,r,axle/2],
                steeringPivot=pivot,steeringAxis=rounded(unit([0.,slope,1.])),steeringRatio=11.75,
                seat=[x,h,z],eye=rounded([x,h+.811,z-.18]),grip=rounded([x+.169,*pivot[1:]]),
                foot=rounded([x+.123,sill+.005,z-.571]),steps=[[.78,sill,-.097]],dashboard=dash,door=door,
                entry=[[k*1.535,0.,a]for a in [.466,.679,.866]for k in [-1,1]],
                headlights=[[k*.658,beam,-2.417]for k in [-1,1]],
                box=box(np.array([[-width/2,0.,-length/2],[width/2,height,length/2]])),
                copyright='Original Wushan geometry, MIT',sourceTriangles=0,parts={},finishProfile='enamel-1')


def build(key):
    meta=spec(key)
    t=Skin(key=='cove')
    s=Shell(t,meta)
    s.make()
    glasshouse(s)
    corners(t,meta)
    lights(s)
    cabin(s)
    pivots={**meta['hubs'],'steering':meta['steeringPivot'],'headlamp':[0.,*meta['headlights'][0][1:]]}
    doors={}
    for suffix,k in [('L',-1),('R',1)]:
        for name in ('door','glassDoor'):
            role=name+suffix
            pivots[role]=rounded(np.array(meta['door']['hinge'])*[k,1,1])
            doors[role]=dict(side=k,yaw=k*meta['door']['yaw'],travel=[0.,0.,0.])
        for axle in ('F','R'):
            pivots['caliper'+axle+suffix]=meta['hubs']['wheel'+axle+suffix]
    raw,meta=encode(meta,t.store,t.paint,pivots,doors,EMIT,
                    {'doorL','doorR','steering','headlamp','signal','brake'},compact=True)
    blob=gzip.compress(raw,compresslevel=9,mtime=0)
    meta.update(sha256=sha256(blob).hexdigest(),bytes=len(blob))
    return blob,meta


def main():
    cli=argparse.ArgumentParser(description=__doc__)
    cli.add_argument('output',type=Path)
    cli.add_argument('model',choices=['so7','cove','all'],nargs='?',default='all')
    args=cli.parse_args()
    args.output.mkdir(parents=True)
    for model in (['so7','cove'] if args.model=='all' else [args.model]):
        data,s=build(model)
        (args.output/(model+'.glb.gz')).write_bytes(data)
        (args.output/(model+'.json')).write_text(json.dumps(s,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
        print(model,len(s['parts']),s['triangles'],s['bytes'],s['bounds'])


if __name__=='__main__':
    main()

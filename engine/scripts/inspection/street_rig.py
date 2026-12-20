# SPDX-License-Identifier: MIT
"""Use the source shells and wheel pivots of the four street67 templates.

Each model's axes and doors share the runtime cabin coordinates. Input
geometry must come from street_templates.py, not the decimated WSP.
"""
from collections import defaultdict
from hashlib import sha256
from pathlib import Path
import argparse
import gzip
import json

import numpy as np

from .stock import require
from .street_vehicles import RECIPES
from .fleet_rig import pose,rounded,box
from .cabin_mesh import encode

ORIGIN=np.array([.037,0.,0.])
GEOMETRY={
    'wagon':'f89055b73a08dcbba1633197af8ba250991475006d3a9df7bade97b100d10bd5',
    'fastback':'7d283e6c31b3c656ea0cf38c6ad09f34fa00007e04ab7928baaa301e23e1ed26',
    'sedan':'25a616671c78fecb6a26b1807f294b69a261799929036d9535d5501b97112fa2',
    'hatch':'c45f71c9ed00c3500a0119fea89c77ccdbae98d9f59050039cad7523cedde62b'}
# Seat cushion, driver offset, forward tilt of the column, headlamp height.
CABS={
    'wagon':(.622,.416,.417,.698),
    'fastback':(.414,.395,.359,.543),
    'hatch':(.498,.399,.384,.572),
    'sedan':(.432,.402,.377,.565)}
EMIT={'headlamp':[.58,.54,.46],'brake':[.36,.011,.003],'signal':[.5,.115,.006],
      'instruments':[.064,.36,.41]}


def unit(d):
    return rounded(np.array(d)/np.linalg.norm(d))


def make_spec(r):
    key=r['kind']
    height,driver,slope,beam=CABS[key]
    wide=r['width']
    wheelbase=r['wheelbase']
    rad=r['radius']
    track=wide-(.288 if key=='wagon' else .272)
    reach=round(wide/2+.591,4)
    sill=r['clearance']+.113
    door_start=.037-.5*wheelbase+rad+.081
    door_end=.037-r['pillar']*.5*r['length']
    hinge=rounded([wide*.46,.618,door_start])
    tip=rounded([wide*.493,.618,door_end])
    door=dict(hinge=hinge,tip=tip,yaw=1.093)
    hubs={k['name']:rounded([(-1 if k['name'][-1]=='L' else 1)*track/2,rad,
                             (-1 if k['name'][5]=='F' else 1)*wheelbase/2])
          for k in r['wheelCentres']}
    # Feet and hands are specified on the right of the actual driver,
    # measured in the axle frame, not reflected around vehicle centre.
    seat_z=.044 if key=='wagon' else .069
    rim_h=height+.385
    rim_z=seat_z-.478
    pivot=rounded([-driver,rim_h,rim_z])
    axis=unit([0,slope,1])
    ahead=r['length']*.5+.065
    lamp_x=wide*.305
    return dict(modelId=key,name=r['name'],units='metres',up='+Y',forward='-Z',
                axleLength=wheelbase,track=round(track,5),wheelRadius=rad,
                frontHub=[0,rad,-wheelbase*.5],rearHub=[0,rad,wheelbase*.5],hubs=hubs,
                steeringPivot=pivot,steeringAxis=axis,steeringRatio=11.75,door=door,
                steps=[rounded([wide*.405,sill,-.11])],seat=rounded([-driver,height,seat_z]),
                grip=rounded([-driver+.169,rim_h,rim_z]),foot=rounded([-driver+.123,sill+.005,seat_z-.571]),
                dashboard=dict(center=rounded([.034,rim_h-.036,seat_z-.625]),size=[.212,.091],
                               normal=unit([0,.515,1.])),
                eye=rounded([-driver,height+.811,seat_z-.18]),
                headlights=[rounded([side*lamp_x,beam,-ahead])for side in (-1,1)],
                entry=[rounded([side*reach,0,z])for z in (door_end+.174,door_end+.386,door_end+.57)for side in (-1,1)],
                box=box(np.array([[-wide*.505,0.,-.5*r['length']-.129],
                                  [wide*.505,r['height']+(.049 if key=='wagon' else .003),.5*r['length']+.129]])))


def verified(folder,row):
    key=row['kind']
    loaded=dict(np.load(folder/(key+'.npz')))
    tag=sha256()
    for k in sorted(loaded):tag.update(loaded[k].tobytes())
    require(row['geometry']==tag.hexdigest()==GEOMETRY[key],'Review the original template: '+key)
    return loaded


def geom(raw,part):
    v,q,i,n,layer,block=[raw[part+'_'+k] for k in ('p','q','i','n','part','piece')]
    p=pose(v[q]-(ORIGIN if part!='tyre' else 0))
    return p,pose(n),i.astype('i4'),layer,block


def wheel(parts,raw,meta):
    p,n,i,*_=geom(raw,'tyre')
    radius=meta['wheelRadius']
    # The original stationary contact patch clips the bottom 3.2 mm.
    # Restore rotation symmetry from the mirrored tread. Keep the
    # moulded shoulders, alloy openings, bolts and radial normals.
    for lateral in np.unique(p[...,0]):
        same=p[...,0]==lateral
        flat=same&(p[...,1]<-radius+.0034)
        if flat.any():
            ring=p[same]
            envelope=np.max(np.linalg.norm(ring[:,1:],axis=1))
            p[flat,1]=-np.sqrt(np.maximum(0.,envelope**2-p[flat,2]**2))
    for role,pivot in meta['hubs'].items():
        sign=[1,1,1] if role.endswith('L') else [-1,1,-1]
        parts[role].append((p*sign+pivot,n*sign,i))


def native(parts,raw,row):
    p,n,i,_,_=geom(raw,'inside')
    parts['cockpit'].append((p,n,i))
    p,n,i,_,_=geom(raw,'shell')
    ink=np.array([x['name'] for x in row['palette']])[i]
    roles=np.full(len(p),'body',dtype=object)
    roles[(ink=='screen')&(p[:,:,2].mean(1)<0)]='glassFront'
    roles[(ink=='glass')|((ink=='screen')&(p[:,:,2].mean(1)>0))]='glassSide'
    for key in np.unique(roles):
        chosen=roles==key
        parts[key].append((p[chosen],n[chosen],i[chosen]))


def pack(folder,row,source=False):
    raw=verified(folder,row)
    meta=make_spec(row)
    meta.update(sourceSHA256=RECIPES['distant67.py'],sourceGeometry=row['geometry'],
                sourceTriangles=row['parts']['total'],sourceParts=row['parts'],parts={})
    parts=defaultdict(list)
    pivots={**meta['hubs'],'steering':meta['steeringPivot'],'headlamp':[0.,*meta['headlights'][0][1:]]}
    doors={}
    wheel(parts,raw,meta)
    if source:native(parts,raw,row)
    else:
        from .street_cabin import finish
        finish(parts,row,raw,meta,pivots,doors)
    return encode(meta,parts,row['palette'],pivots,doors,EMIT,{'doorL','doorR'},compact=not source)


def build(folder,out,keys,source=False):
    data=json.loads((folder/'source.json').read_text(encoding='utf-8'))
    require(data['sha256']==RECIPES['distant67.py'],'Review changed source')
    out.mkdir()
    for row in data['vehicles']:
        if keys and row['kind'] not in keys:continue
        model,meta=pack(folder,row,source)
        blob=gzip.compress(model,compresslevel=9,mtime=0)
        meta.update(bytes=len(blob),sha256=sha256(blob).hexdigest())
        with (out/(row['kind']+'.glb.gz')).open('xb') as f:f.write(blob)
        with (out/(row['kind']+'.json')).open('x',encoding='utf-8') as f:
            json.dump(meta,f,ensure_ascii=False,indent=2)
            f.write('\n')
        print(row['kind'],meta['triangles'],len(meta['parts']),meta['bytes'])


if __name__=='__main__':
    cli=argparse.ArgumentParser(description=__doc__)
    cli.add_argument('templates',type=Path)
    cli.add_argument('output',type=Path)
    cli.add_argument('--model',action='append',choices=sorted(GEOMETRY))
    cli.add_argument('--source',action='store_true')
    args=cli.parse_args()
    build(args.templates,args.output,args.model,args.source)

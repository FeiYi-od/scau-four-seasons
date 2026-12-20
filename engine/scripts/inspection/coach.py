# SPDX-License-Identifier: MIT
"""Locate both source coaches across all signed levels, including glazing.

python -m scripts.inspection.coach SURVEY coach-raw.json
Run after the life commuter projection. It may share a page with a coach.
"""
import argparse
import gzip
from collections import Counter
from pathlib import Path
import math

import numpy as np

from ..campus import common
from ..campus.stock_contact import patch
from .commuter import LIFE
from .shells import read
from .stock import signed,raw,require,digest,contact_rows

# These are strictly reviewed source runs, not spatial crops. The last
# 344 faces in life/23 belong to a separate grate under the coach. Leave
# them in place. The southern bus is animated in the source .blend. Its
# current-frame origin is over six metres from the actual game geometry.
BODIES = (
    ('yuehan','粤汉路 · 南向校巴',1,66685,40736,-687.42,480.016,-2.974883,182),
    ('paifang','校巴 · 中巴外观研究',23,0,23242,-121.89,514.292,0.,194),
)


def measure(row,p,ink,kind):
    key,name,cell,first,count,x,z,yaw,windows = row
    require(len(p)==count and Counter(kind.tolist())=={0:count-windows,6:windows},
            'Body or window channel changed: '+key)
    # Ring extents survive both triangulation and the different tessellation
    # of the two sidewalls. The projected centre includes neither the mirror
    # offset nor the end overhangs. Measure the baked shear at all four tyres.
    dx,_,dz=(p.mean(1)-[x,0,z]).T
    co,si=np.cos(yaw),np.sin(yaw)
    side=co*dx-si*dz
    ahead=-si*dx-co*dz
    hubs=[]
    soles=[]
    for axle in (1,-1):
        wheels=[]
        for lateral in (-1,1):
            mask=(abs(ahead-2.328*axle)<.61)&(abs(side-1.135*lateral)<.24)
            tire=p[mask&(ink==[37,36,34]).all(1)].reshape(-1,3)
            require(len(tire)==5016,'Missing tyre on '+key)
            lo,hi=tire.min(0),tire.max(0)
            require(1.04 < hi[1]-lo[1] < 1.07,'Wrong rolling radius')
            foot=(lo+hi)*.5
            foot[1]=lo[1]
            wheels.append(foot.astype('f8'))
            soles.append(np.round(foot.astype('f8'),6).tolist())
        hubs.append(np.mean(wheels,0))
    center=(hubs[0]+hubs[1])*.5
    forward=hubs[0]-hubs[1]
    wheelbase=np.linalg.norm(forward[[0,2]])
    heading=math.atan2(-forward[0],-forward[2])
    require(abs(wheelbase-4.656)<.003 and abs(heading-yaw)<.001,'Axles moved: '+key)
    fresh=p.reshape(-1,3)-center
    local=fresh[:,[0,2]]@np.array([[co,-si],[-si,-co]])
    width,length=np.ptp(local,axis=0)
    height=np.ptp(fresh[:,1]-local[:,1]*forward[1]/wheelbase)
    require(abs(width-3.022)<.003 and abs(length-8.79)<.008 and abs(height-3.184)<.036,
            'Unexpected hull: '+key)
    return dict(id='fleet.coach.'+key,key=key,asset='coach',name=name,
                sourceParts=[[cell,first,count]],sourceFaces=count,glazing=windows,
                bakedP=np.round(center,6).tolist(),bakedAxis=round(center[1],6),
                bakedPitch=round(math.atan2(forward[1],wheelbase),8),
                bakedYaw=round(heading,8),bakedTyres=soles,width=round(width,6),
                height=round(height,6),length=round(length,6))


def build(survey):
    atlas=read(Path('content/campus/atlas.json'))
    prev=read(Path('content/vehicles/commuter.json'))
    common.SURVEY=survey
    require(digest((survey/'life.raw').read_bytes())==LIFE==prev['rawSha256']['life'],
            'Review changed life source')
    require(prev['revision']==atlas['source'] and prev['contactFamily']=='life','Wrong predecessor')
    old=[i for u in prev['units'] for i in u['obstacles']]
    groups=read(survey/'groups.json')['life']
    at=np.cumsum([0]+[r[0]//3 for r in groups])
    stream=raw(survey,'life')
    mask=np.full(len(stream),-1,'i4')
    for i,(_,_,cell,first,count,*_) in enumerate(BODIES):
        begin=at[cell]+first
        require(not groups[cell][1] and at[cell]<=begin<begin+count<=at[cell+1],'Invalid group')
        mask[begin:begin+count]=i
    contacts,obstacles,checks=contact_rows(survey,mask,atlas,'life',old)
    require(checks['obstaclesSha256']==prev['summary']['contacts']['obstaclesSha256'],'Wrong source barriers')
    active=np.concatenate([mask[at[i]:at[i+1]] for i,r in enumerate(groups) if not r[1]])
    p=np.concatenate([p for p,*_ in common.get_meshes('life')])[active>=0]
    sample=stream[mask>=0]
    owner=mask[mask>=0]
    require(len(sample)==len(p) and (sample['rgb']==sample['rgb'][:,:1]).all() and
            (sample['kind']==sample['kind'][:,:1]).all(),'Unexpected multi-colour face')
    ink,kind=sample['rgb'][:,0],sample['kind'][:,0]
    x,_,z=p.mean(1).T
    require(not common.replaced(x,z).any(),'Site overwrote a parked coach')
    keep=np.linalg.norm(np.cross(p[:,1]-p[:,0],p[:,2]-p[:,0]),axis=1)>2e-9
    spans,levels=signed(common.adjust(p[keep]),ink[keep],owner[keep],atlas,kind[keep])
    units=[]
    for i,row in enumerate(BODIES):
        selected=owner==i
        u=measure(row,p[selected],ink[selected],kind[selected])
        u.update(faces=int((keep&selected).sum()),spans=spans[i],obstacles=obstacles[i],contacts=contacts[i])
        require(u['faces']==sum(r[3] for r in spans[i]) and len(contacts[i])>0,'Unlinked coach')
        units.append(u)
    result=dict(schema=1,revision=atlas['source'],source='shuttle-coaches',contactFamily='life',
                rawSha256={'life':LIFE},geometry=atlas['geometry']['sha256'],contact=atlas['contact']['sha256'],
                summary=dict(raw=len(owner),retained=int(keep.sum()),degenerate=int((~keep).sum()),
                             levels=levels,contacts=checks),units=units)
    # Also require exact pre-takeover pages. A previously cleaned file must
    # not be accepted as the source of a second deletion on the same tiles.
    body=(Path('public')/atlas['contact']['path']).read_bytes()
    projected,removed=patch(result,gzip.decompress(body))
    require(removed==checks['faces'],'Stale surface or repeated takeover')
    result['projectedRawSha256']=digest(projected)
    return result


if __name__=='__main__':
    cli=argparse.ArgumentParser(description=__doc__)
    cli.add_argument('survey',type=Path)
    cli.add_argument('output',type=Path)
    args=cli.parse_args()
    result=build(args.survey)
    with args.output.open('xb') as f:f.write(common.compact(result)+b'\n')
    print(result['summary'])

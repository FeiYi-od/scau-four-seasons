# SPDX-License-Identifier: MIT
"""Re-rig the original campus shuttle, preserving native face colours and normals.

Extract with fleet_templates.py -- folder --coach first. The source meshes
remain GPL-3.0-only. The .blend copy and uncompressed arrays stay local.
"""
import argparse
from collections import defaultdict
import gzip
import hashlib
import json
from pathlib import Path

import numpy as np
from scipy.sparse import csr_matrix
from scipy.sparse.csgraph import connected_components

from .fleet_rig import box,pose,rounded
from .stock import require
from .cabin_mesh import encode
from .coach_detail import park_wipers,wheelhouses,liners,portals,door_parts

REVISION={
    'body':'859680f48764f18114bee22d9580fce07994ab2ed578154e79f5393ea7f0e26b',
    'reference':'66d4a01f5ae5dd554fd812da5133ad10cfe4062d19263c76a3025ebe57facd3b',
    'wheelFL':'73bf608e41f1eadefd996742531d0f3764150f102664b6a728bc53e1996b9994',
    'wheelFR':'57f0dd5029b1f7d5e40472f98a440b7b11ceeb11080ac64cd78f81c977f978bd',
    'wheelRL':'d88947bbae353f6d8fa6b877317b7212688618eff1d10a86dabfebbe9aecffc0',
    'wheelRR':'2e73994954d4a21909361998db4c27084fdfa1c888337adea2d6626607ec15fd'}
SHA=lambda blob:hashlib.sha256(blob).hexdigest()
# Original mesh uses Blender +X forward, +Y left, +Z up. The engine origin
# lies on the pavement exactly halfway between both axles, not the object pivot.
ORIGIN=np.array([.028,0,-.054])
HUBS={name:[x,.528,z] for row,z in [('F',-2.328),('R',2.328)]
      for side,x in [('L',-1.135),('R',1.135)] for name in ['wheel'+row+side]}
PIVOT=[-.49,1.532,-3.653]
AXIS=np.array([0.,.145,.122])
AXIS/=np.linalg.norm(AXIS)
PIVOTS={'steering':PIVOT,'headlamp':[0,.92,-4.398],**HUBS}
DOORS={}
for side,letter in [(-1,'L'),(1,'R')]:
    for role in ['door','glassDoor','step']:
        name=role+letter
        PIVOTS[name]=[side*.78,.369,-3.395] if role=='step' else [side*1.188,1.56,-3.395]
        DOORS[name]={'side':side,'travel':[side*.57,-.147,0] if role=='step' else [side*.27,0,1.023]}
EMIT={'headlamp':[.6,.51,.38],'brake':[.16,.006,.002],'signal':[.22,.08,.002],
      'display':[.48,.72,.16],'route':[.65,.29,.82],'instruments':[.05,.42,.53]}


def spec():
    return dict(modelId='coach',name='校巴',units='metres',up='+Y',forward='-Z',
                axleLength=4.656,track=2.27,wheelRadius=.528,frontHub=[0,.528,-2.328],
                rearHub=[0,.528,2.328],hubs=HUBS,steeringPivot=PIVOT,steeringAxis=rounded(AXIS),steeringRatio=12.5,
                steps=[[1.35,.222,-3.395],[1.14,.466,-3.395],[.934,.744,-3.395]],
                seat=[-.49,1.208,-3.272],grip=[-.292,1.532,-3.653],foot=[-.356,.8,-3.766],
                dashboard=dict(center=[.112,1.585,-3.877],size=[.244,.104],normal=[0,.7071068,.7071068]),
                eye=[-.49,2.07,-3.319],headlights=[[-.724,.92,-4.39],[.724,.92,-4.39]],
                entry=[[x,0,z] for z in [-3.28,-3.68,-2.95] for x in [-1.77,1.77]],
                box=box(np.array([[-1.22,0,-4.36],[1.22,3.16,4.36]])))


def label(p,q,i):
    # The original film has its own dummy driver. Do not leave a second
    # torso or pairs of hands behind the wheel. Preserve every passenger
    # seat and the fixed steering column, connected component by component.
    edges=(q.ravel(),np.roll(q,-1,axis=1).ravel())
    graph=csr_matrix((np.ones(q.size),edges),shape=(len(p),len(p)))
    _,labels=connected_components(graph,directed=False)
    piece=labels[q[:,0]]
    x,y,z=p[q].mean(1).T
    parts=np.full(len(i),'body',object)
    parts[np.isin(i,[25,26,27,28,29,30,31,32])&(x<4.28)]='cockpit'
    parts[np.isin(i,[33,34,35])]='omit'
    parts[np.isin(piece,[88,89,90,91])]='oldDoor'
    parts[np.isin(piece,[*range(3619,3651),3733,3816])]='steering'
    for ink,key in [(20,'glassSide'),(24,'glassFront'),(37,'display'),(38,'route'),
                    (42,'headlamp'),(43,'signal'),(44,'brake')]:
        parts[i==ink]=key
    require((parts=='steering').sum()==952 and (parts=='omit').sum()==1664,'Cabin topology changed')
    return parts,piece


def cushion(center,size,radius,rotation=None):
    """Small rounded solids for the missing driver seat base and controls."""
    h=np.array(size)*.5
    r=min(radius,min(h)*.94)
    inner=h-r
    v=[];n=[]
    for d in range(3):
        a,b=(d+1)%3,(d+2)%3
        for sign in (1,-1):
            axis=lambda j:[-h[j],-inner[j],inner[j],h[j]]
            grid=[]
            for u in axis(a):
                for t in axis(b):
                    p=np.zeros(3);p[d]=sign*h[d];p[a]=u;p[b]=t
                    grid.append(p)
            for j in range(3):
                for k in range(3):
                    m=j*4+k
                    for tri in [[m,m+4,m+5],[m,m+5,m+1]]:
                        q=np.array([grid[i] for i in tri[::sign]])
                        edge=q.clip(-inner,inner)
                        norm=q-edge
                        norm/=np.linalg.norm(norm,axis=1)[:,None]
                        v.append(edge+r*norm);n.append(norm)
    p=np.asarray(v);n=np.asarray(n)
    if rotation is not None:
        p=p@rotation.T;n=n@rotation.T
    return p+center,n


def furnish(parts):
    # bus24 supplies the high backrest, instruments, column and wheel. The
    # stationary driver originally concealed the empty space below the seat.
    # Complete that seat, the pedal well and hand controls with original paint.
    def solid(role,ink,center,size,r=.008,rotation=None):
        p,n=cushion(center,size,r,rotation)
        parts[role].append((p,n,np.full(len(p),ink)))
    solid('cockpit',25,[-.49,.931,-3.255],[.316,.378,.352],.025)
    solid('cockpit',27,[-.49,1.096,-3.248],[.48,.069,.433],.023)
    solid('cockpit',31,[-.49,1.16,-3.275],[.507,.096,.474],.039)
    solid('cockpit',31,[-.49,1.985,-3.022],[.327,.235,.136],.047)
    for x in [-.356,-.604]:
        solid('cockpit',14,[x,.765,-3.784],[.07,.043,.136])
        solid('cockpit',27,[x,.79,-3.766],[.103,.02,.151])
    # The steering wheel turns in its original tilted plane.
    r=np.array([[1,0,0],[0,AXIS[1],-AXIS[2]],[0,AXIS[2],AXIS[1]]])
    solid('steering',27,PIVOT,[.17,.057,.117],.024,r)
    solid('steering',32,PIVOT+AXIS*.029,[.06,.008,.021],.004,r)
    for side in [-1,1]:
        solid('steering',25,PIVOT+np.array([side*.116,.008,0]),[.064,.028,.052],.011,r)
        for offset in [-.011,.011]:
            mid=PIVOT+np.array([side*.116,.008,0])+r@np.array([0,.015,offset])
            solid('steering',32,mid,[.027,.003,.004],.001,r)
    # Hood and recessed dash, set below the bottom edge of the windscreen.
    solid('cockpit',25,[-.49,1.46,-3.934],[.575,.19,.255],.04)
    solid('cockpit',27,[-.49,1.449,-3.804],[.494,.13,.023],.011)
    for j in range(16):
        h=.023 if j%5 else .037
        solid('instruments',28,[-.49+(j-7.5)*.023,1.476-h*.5,-3.79],[.004,h,.003],.001)
    # An unobstructed, upward-facing instrument mount for a live speed
    # display. Its clear rectangle and normal are available in coach.json.
    r=np.array([[1,0,0],[0,.7071068,.7071068],[0,-.7071068,.7071068]])
    mid=np.array([.112,1.585,-3.877])
    solid('cockpit',25,[.112,1.430,-3.987],[.311,.213,.18],.025)
    solid('cockpit',14,mid-r[:,2]*.025,[.284,.146,.037],.014,r)
    solid('cockpit',27,mid-r[:,2]*.006,[.254,.114,.009],.004,r)
    for j in range(4):
        solid('cockpit',14,[.205,1.351+j*.032,-3.719],[.115,.009,.012],.002)


def collect(folder,meta):
    source=json.loads((folder/'templates.json').read_bytes())
    require(set(source['models'])==set(REVISION),'Missing original source')
    meta.update(source=source['source'],sourceMeshes=source['authoring'],meshSHA256=REVISION)
    palette=[]
    parts=defaultdict(list)
    for key,sha in REVISION.items():
        model=source['models'][key]
        with np.load(folder/(key+'.npz')) as m:
            p,q,i,n=m['p'],m['q'],m['i'],m['n']
        require(SHA(p.tobytes()+q.tobytes()+i.tobytes())==sha,'Wrong shuttle capture: '+key)
        require(np.allclose(np.linalg.norm(n,axis=2),1,atol=1e-6),'Invalid corner normals')
        if key=='reference':continue
        first=len(palette)
        palette.extend(model['palette'])
        normal=pose(n)
        if key=='body':
            roles,piece=label(p,q,i)
            points=pose(p[q]-ORIGIN)
            park_wipers(points,normal,piece)
            revision=0
            door_revision=-int((roles=='oldDoor').sum())
            for name in sorted(set(roles)-{'omit','oldDoor'}):
                mask=roles==name
                group=(points[mask],normal[mask],first+i[mask])
                if name in ('body','cockpit','signal'):
                    group=wheelhouses(*group,piece[mask])
                    revision+=len(group[0])-int(mask.sum())
                before=len(group[0])
                group=portals(*group)
                door_revision+=len(group[0])-before
                parts[name].append(group)
            meta['doorDelta']=door_revision
            parts['body'].append(liners())
            meta['wheelArchDelta']=revision
            meta.update(driverRemoved=int((roles=='omit').sum()))
        else:
            points=pose(p[q])
            require(abs(points[:,:,1].min()+.528)<.0001,'Wrong wheel centre')
            parts[key].append((points+HUBS[key],normal,i+first))
    meta['sourceTriangles']=sum(m['triangles'] for k,m in source['models'].items() if k!='reference')
    furnish(parts)
    door_parts(parts)
    return parts,palette


def pack(folder,source_sha):
    meta=spec()
    meta.update(sourceSHA256=source_sha,parts={})
    parts,palette=collect(folder,meta)
    return encode(meta,parts,palette,PIVOTS,DOORS,EMIT)


def build(inputs,out,sha):
    require(len(bytes.fromhex(sha))==32,'Expected source SHA256')
    asset,meta=pack(inputs,sha)
    zipped=gzip.compress(asset,compresslevel=9,mtime=0)
    meta.update(bytes=len(zipped),sha256=SHA(zipped))
    out.mkdir()
    with (out/'coach.glb.gz').open('xb') as f:
        f.write(zipped)
    with (out/'coach.json').open('x',encoding='utf-8') as f:
        json.dump(meta,f,ensure_ascii=False,indent=2)
        f.write('\n')
    print('coach',meta['bounds'],meta['triangles'],len(meta['parts']),meta['bytes'])


if __name__=='__main__':
    cli=argparse.ArgumentParser(description=__doc__)
    cli.add_argument('templates',type=Path)
    cli.add_argument('output',type=Path)
    cli.add_argument('source_sha256')
    args=cli.parse_args()
    build(args.templates,args.output,args.source_sha256)

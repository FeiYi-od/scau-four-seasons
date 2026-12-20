# SPDX-License-Identifier: MIT
"""Attach signed walk surfaces to existing route and entrance owners."""
import gzip
import json
from pathlib import Path

import numpy as np

from .entrances import face_index,read

PATH=Path('content/authoring/structures/walkways.json.gz')


def assemble_walkways(layer):
    src=layer.src
    table=json.loads(gzip.decompress(PATH.read_bytes()))
    if (table.get('schema')!=1 or table.get('frame')!='XYZ' or table['source']!=src.atlas['source'] or
            any(table[k]!=src.atlas[k]['sha256'] for k in ('contact','geometry','navigation'))):
        raise ValueError('Stale walkway sources')
    labels,w=face_index(src)
    hosts={h['id']:j for j,h in enumerate(layer.hosts)}
    doors={d['row']:d for d in read(src)['items']}
    assigned=set()
    active=[]
    unmatched=[]
    idx,positions,owners=[],[],[]
    for row in table['items']:
        host,role,n=row['host'],row['role'],row['count']
        name=host+'.'+role
        if name in assigned or n<1:
            raise ValueError('Invalid walking surface owner')
        assigned.add(name)
        if row['status']=='unmatched' and 'faces' not in row:
            unmatched.append(name)
            continue
        if row['status']!='active' or len(row['faces'])!=2*n:
            raise ValueError('Invalid walkway record')
        if row['source']=='steps':
            code=row['way']
            if host!='ground.road.'+code or role!='steps':
                raise ValueError('Unknown path binding')
            j=layer.register(host,'way-'+code.replace('.','-'),'步行台阶 '+code)
        elif row['source']=='apron':
            d=doors[row['door']]
            if (d['status']!='exterior' or d['row'] in layer.withdrawn or
                    host!='campus.plot.'+d['key'] or role!='apron-'+str(d['index'])):
                raise ValueError('Orphan approach')
            j=hosts[host]
        else:
            raise ValueError('Unknown walkway family')
        req=np.array(row['faces'])
        at=np.searchsorted(labels,req)
        if np.any(at>=len(labels)) or not np.array_equal(labels[at],req):
            raise ValueError('Missing walkway '+name)
        ids=w[at]
        p=src.faces['p'][ids].astype('f8')
        normals=np.cross(p[:,1]-p[:,0],p[:,2]-p[:,0])
        centers=p.reshape(-1,6,3).mean(1)
        if ((normals[:,1]<.80*np.linalg.norm(normals,axis=1)).any() or
                normals[:,1].min()<.001 or abs(centers-row['centers']).max()>.00001):
            raise ValueError('Inverted, steep or stale walkway '+name)
        part=layer.part(j,role,'ground')
        layer.add_walk(j,role,'ground',p)
        idx.append(ids)
        positions.append(p[:,:,1])
        owners.append(np.full(len(ids),part,'i4'))
        active.append(name)
    ids=np.concatenate(idx)
    y=np.concatenate(positions)
    if len(np.unique(ids))!=len(ids) or abs(layer.visual(ids,y,np.concatenate(owners))-y).max()>.00015:
        raise ValueError('Altered walkway')
    layer.audit['walkways']=dict(active=active,unmatched=unmatched,faces=len(ids))
    print('Walkways',len(active),'Bound faces',len(ids),'Unmatched',unmatched,flush=True)

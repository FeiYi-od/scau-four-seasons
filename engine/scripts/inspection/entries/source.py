# SPDX-License-Identifier: MIT
"""Index original R74.4 porticoes, individual flights and signed game faces.

Input: the terrain74 archive (not an exported image). Profiles use the same
four footing blocks as pack_steps.py. S744 culls ten replaced entries in the
integrated map. Require actual 3-D corner pairs before admitting any tread.
"""
import argparse
from collections import Counter
import csv
import gzip
from itertools import permutations
import json
from pathlib import Path
import sys

import numpy as np
from scipy.spatial import cKDTree

SCRIPTS = Path(__file__).resolve().parents[2]
sys.path[:0]=[str(SCRIPTS/'campus'),str(SCRIPTS)]
from common import DATUM, SURVEY
from structures.source import Source, sha


def load(folder):
    names = ['doorfinal.csv','pad.json','stairs.npz','returnT.npz','returnS.npz']
    inputs = {p:sha(folder/p) for p in names}
    with (folder/names[0]).open(encoding='utf-8-sig') as f:
        rows = list(csv.reader(f))[1:]
    pads = json.loads((folder/names[1]).read_bytes())
    boxes = {}
    for key,mode in [('stairs.npz','顺坡接台阶'),('returnT.npz','沿墙转向')]:
        with np.load(folder/key) as rec:
            pts = rec['p'].astype('f8').reshape(-1,8,3)
            mat = rec['m'].reshape(-1,12)
        if not np.all(mat==mat[:,:1]):
            raise ValueError('Unexpected material split')
        if key=='stairs.npz':
            bed = pts[mat[:,0]==2].reshape(-1,4,8,3)
        boxes[mode] = pts[mat[:,0]==0,4:]
    # Fifty-six original flights turn beside the wall. A real slab
    # covers their three straight treads, reaching the head of the return.
    with np.load(folder/'returnS.npz') as q:
        turns = q['p'].reshape(-1,8,3)[q['m'][::12]==0,4:].astype('f8')
    axis = bed[:,3,:,:2].mean(1)-bed[:,0,:,:2].mean(1)
    axis /= np.linalg.norm(axis,axis=1)[:,None]
    width = np.linalg.norm(bed[:,3,1,:2]-bed[:,3,0,:2],axis=1)+.074
    used,ordinal = Counter(),Counter()
    entries = []
    j,turn = 0,0
    for row,(key,name,x,y,recorded,length,kind) in enumerate(rows,2):
        ordinal[key]+=1
        center=np.array([x,y],float)
        item=dict(key=key,index=ordinal[key],row=row,name=name,category=kind,
                  toe=center.round(6).tolist(),recorded=float(recorded),extra=int(length))
        entries.append(item)
        if '相邻楼体' in kind:
            item['status']='shared-interior'
            continue
        direction=axis[j]
        h = pads[key][4]
        if (np.linalg.norm(center-bed[j,3,:,:2].mean(0)-direction*.004)>.0006 or
                abs(bed[j,3,4,2]+.116+.0705-h)>.00002):
            raise ValueError('Door bearing changed at row '+str(row))
        item.update(base=h,axis=direction.tolist(),width=float(width[j]))
        planes=[]
        for d,depth,level,trim in [(1.47,1.56,.44,.07),(.62,.32,.2715,0.),
                                   (.31,.32,.1005,0.),(0.,.32,-.0705,0.)]:
            a = center-direction*d
            u = direction*depth/2
            v = direction[::-1]*[1,-1]*(width[j]-trim)/2
            xy = np.stack([a-v-u,a+v-u,a+v+u,a-v+u])
            planes.append(np.c_[xy,np.full(4,h+level)])
        if kind in boxes:
            start = used[kind]
            used[kind] += int(length)
            item['flightStart']=start
            planes.extend(boxes[kind][start:used[kind]])
        elif int(length):
            raise ValueError('Missing flight group')
        if kind=='沿墙转向':
            link=turns[turn]
            if abs(link.mean(0)-np.r_[center-direction*.803,h+.4445]).max()>.001:
                raise ValueError('Return does not meet the porch')
            item['bridge']=turn
            planes.append(link)
            turn+=1
        item['planes']=np.asarray(planes)
        j+=1
    if j!=len(bed) or turn!=len(turns) or any(len(boxes[k])!=used[k] for k in boxes):
        raise ValueError('Incomplete authoring export')
    # Record the builder's own toe and datum. The index counts *all*
    # source flights, including superseded ones and sites whose terrain
    # needed no alteration. Never zip the shorter survey to the facade list.
    ledger=folder/'门外坡脚.csv'
    inputs[ledger.name]=sha(ledger)
    groups={'stairs':[e for e in entries if e['category']=='顺坡接台阶'],
            'returnT':[e for e in entries if e['category']=='沿墙转向']}
    with ledger.open(encoding='utf-8-sig') as f:
        for line,words in enumerate(list(csv.reader(f))[1:],2):
            key,_,kind,number,x,y,width,count,pitch,depth,z,*_=words
            e=groups[kind][int(number)]
            if e['key']!=key or int(count)!=e['extra'] or 'approach' in e:
                raise ValueError('Ambiguous stair-to-ground source '+str(line))
            e['approach']=dict(source=ledger.name,row=line,group=kind,ordinal=int(number),
                edge=[float(x),-float(y)],width=float(width),fall=float(pitch),
                transition=float(depth),y=round(float(z)-DATUM,6))
    return inputs,entries


def project(src,entries):
    ix=np.flatnonzero((src.faces['ink'][:,3]==40)&((src.labels>>24)==src.names.index('ground')))
    p=src.faces['p'][ix].astype('f8')
    normal=np.cross(p[:,1]-p[:,0],p[:,2]-p[:,0])
    selected = normal[:,1]>.001
    faces=p[selected]
    address=src.labels[ix[selected]]&0xffffff
    tree=cKDTree(faces.mean(1))
    claimed=set()
    codes={p['key']:p for p in src.plots}
    errors=[]
    order=np.asarray(list(permutations(range(3))))
    for e in entries:
        if not 'planes' in e:
            continue
        if e['key'] not in codes:
            raise ValueError('No cadastral parent')
        if abs(e['base']-DATUM-codes[e['key']]['base'])>.011:
            raise ValueError('Mismatched source building datum '+e['key'])
        planes=e.pop('planes')[:,:,[0,2,1]]
        planes[:,:,1]-=DATUM
        planes[:,:,2]*=-1
        expected=planes[:,[[0,1,2],[0,2,3]]].reshape(-1,3,3)
        _,positions=tree.query(expected.mean(1))
        measured=faces[positions]
        residual=abs(measured[:,order]-expected[:,None]).max(axis=(2,3)).min(1)
        if np.all(residual>.009):
            # Old door blocks removed by an authored replacement must not
            # acquire floating contacts in the middle of a new entrance.
            e['status']='retired'
            continue
        if np.any(residual>.009):
            raise ValueError('Partial source match at '+str(e['row']))
        ids=address[positions].tolist()
        if claimed.intersection(ids) or len(set(ids))!=len(ids):
            raise ValueError('Double use of a surveyed tread')
        claimed.update(ids)
        # Preserve a candidate approach for inspection. This describes the
        # exterior threshold only. Entry to a room requires separate evidence.
        route = planes if 'bridge' not in e else np.concatenate(
            (planes[:1],planes[-1:],planes[4:-1]))
        centers=route.mean(1)
        delta=centers[-1,[0,2]]-centers[-2,[0,2]]
        tangent=delta/np.linalg.norm(delta)
        depth=np.ptp(route[-1][:,[0,2]]@tangent)
        if not .1<depth<4 or np.ptp(route[:,:,1],axis=1).max()>.005:
            raise ValueError('Invalid entrance approach')
        e['route']=dict(frame='XYZ',centers=centers.round(5).tolist(),
            outside=tangent.round(7).tolist(),halfDepth=round(float(depth/2),5))
        width=np.ptp(route[-1][:,[0,2]]@np.array([-tangent[1],tangent[0]]))
        edge=centers[-1,[0,2]]+tangent*depth/2
        a=e.get('approach')
        if a:
            if (abs(edge-a['edge']).max()>.001 or abs(width-a['width'])>.001 or
                    not .082<centers[-1,1]-a['y']<.146):
                raise ValueError('Door ledger does not meet visible toe '+str(e['row']))
        elif e['extra']==0:
            # Existing sills measured in doorfinal have no supplemental run.
            if not .035<e['recorded']<.18:
                raise ValueError('Unsupported riser')
            e['approach']=dict(source='doorfinal.csv',row=e['row'],edge=edge.round(6).tolist(),
                width=float(width),y=round(float(centers[-1,1])-e['recorded'],6))
        e['faces']=ids
        e['status']='exterior'
        e['error']=round(float(residual.max()),6)
        errors.extend(residual.tolist())
    return dict(rows=len(entries),hosts=len(set(e['key'] for e in entries)),
                states=dict(Counter(e['status'] for e in entries)),triangles=len(claimed),
                maximumError=round(max(errors),6))


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('model',type=Path,help='terrain74/model')
    parser.add_argument('--source-pair',type=Path,default=SURVEY)
    parser.add_argument('--cache',type=Path,default=Path('local/architecture-cache'))
    parser.add_argument('--file',type=Path,default=Path('content/authoring/structures/entrances.json.gz'))
    parser.add_argument('--check',action='store_true')
    a=parser.parse_args()
    src=Source(a.source_pair,a.cache)
    src.prepare()
    inputs,entries=load(a.model)
    counts=project(src,entries)
    data=dict(schema=1,frame='ENU',source=src.atlas['source'],geometry=src.atlas['geometry']['sha256'],
              contact=src.atlas['contact']['sha256'],inputs=inputs,counts=counts,items=entries)
    raw=json.dumps(data,ensure_ascii=False,separators=(',',':'),allow_nan=False).encode()
    if a.check:
        if gzip.decompress(a.file.read_bytes())!=raw:
            raise ValueError('Rebuild authored portals')
    else:
        with a.file.open('xb') as f:
            f.write(gzip.compress(raw,compresslevel=9,mtime=0))
    print(counts)


if __name__=='__main__':
    main()

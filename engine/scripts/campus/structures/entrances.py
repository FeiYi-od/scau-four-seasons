# SPDX-License-Identifier: MIT
"""Pair authored entrance thresholds with the actual WSP stair surfaces."""
from collections import Counter
import gzip
import json
from pathlib import Path

import numpy as np

from common import DATUM


def read(src):
    table = json.loads(gzip.decompress(Path('content/authoring/structures/entrances.json.gz').read_bytes()))
    if (table['schema']!=1 or table['frame']!='ENU' or table['source']!=src.atlas['source'] or
            table['geometry']!=src.atlas['geometry']['sha256'] or
            table['contact']!=src.atlas['contact']['sha256']):
        raise ValueError('Rebuild entrance index for this map')
    items = table['items']
    counts = table['counts']
    unique = set((r['key'],r['index']) for r in items)
    if (counts['rows']!=len(items) or len(unique)!=len(items) or
            counts['states']!=dict(Counter(item['status'] for item in items))):
        raise ValueError('Invalid entrance catalog')
    return table


def face_index(src):
    candidates = np.flatnonzero((src.faces['ink'][:,3]==40)&
                                (src.labels>>24==src.names.index('ground')))
    addresses = src.labels[candidates]&0xffffff
    order = np.argsort(addresses)
    labels = addresses[order]
    if not np.all(np.diff(labels.astype('i8'))>0):
        raise ValueError('Ambiguous step face')
    return labels,candidates[order]


def walkable(src,table):
    hosts = {q['key']:j for j,q in enumerate(src.plots)}
    labels,ix = face_index(src)
    for item in table['items']:
        if item['status']!='exterior':
            if item['status'] not in ('shared-interior','retired') or 'faces' in item:
                raise ValueError('Unsupported entrance status')
            continue
        requested = np.asarray(item['faces'])
        at = np.searchsorted(labels,requested)
        if len(requested)!=2*(item['extra']+4+int('bridge' in item)) or not np.array_equal(labels[at],requested):
            raise ValueError('Missing flight '+item['key'])
        ids = ix[at]
        p = src.faces['p'][ids].astype('f8')
        surface = p.reshape(-1,6,3)
        crest = surface[:,:,1].mean(1)
        expected = np.array([.44,.2715,.1005,-.0705])+item['base']-DATUM
        if np.max(abs(crest[:4]-expected))>.006 or np.ptp(surface[:,:,1],axis=1).max()>.006:
            raise ValueError('Non-level doorway '+item['key'])
        if np.any(np.cross(p[:,1]-p[:,0],p[:,2]-p[:,0])[:,1]<=.001):
            raise ValueError('Door underside')
        toe = surface[3].mean(0)[[0,2]]
        outward = np.array(item['axis'])*[1,-1]
        if (abs(toe-item['toe']*np.array([1,-1])).max()>.006 or
                abs(toe-surface[0].mean(0)[[0,2]]-1.47*outward).max()>.006):
            raise ValueError('Stale entry axis')
        path = np.concatenate((surface[:1],surface[-1:],surface[4:-1])) if 'bridge' in item else surface
        route = item['route']
        if (route['frame']!='XYZ' or len(route['centers'])!=len(path) or
                np.max(abs(path.mean(1)-route['centers']))>.006):
            raise ValueError('Stale entry landing')
        axis = np.asarray(route['outside'])
        along = path[-1][:,[0,2]]-np.asarray(route['centers'][-1])[None,[0,2]]
        if abs(np.linalg.norm(axis)-1)>.00001 or abs((along@axis).max()-route['halfDepth'])>.006:
            raise ValueError('Stale entry toe')
        if 'approach' in item:
            a = item['approach']
            toe = path[-1].mean(0)[[0,2]]+route['halfDepth']*axis
            if (a['source'] not in table['inputs'] or
                    abs(toe-a['edge']).max()>.006 or
                    abs(np.ptp(along@(axis[::-1]*[1,-1]))-a['width'])>.009 or
                    not .035<path[-1,:,1].mean()-a['y']<.18):
                raise ValueError('Stale ground record')
        yield item,hosts[item['key']],ids,p


def assemble_entrances(layer):
    src = layer.src
    table = read(src)
    pages,positions,owners = [],[],[]
    removed = 0
    for item,j,ids,p in walkable(src,table):
        if item["row"] in layer.withdrawn:
            removed += len(ids)
            continue
        role = 'entry-'+str(item['index'])
        # The visible triangles already have the correct height. Reuse those
        # exact corners. No sloping replacement plane or inferred indoor floor.
        part = layer.part(j,role,'ground')
        # A return flight has a cap over three original treads. Keep the
        # buried mesh addresses discoverable, never let them be a second floor.
        support=np.concatenate((p[:2],p[8:])) if 'bridge' in item else p
        layer.add_walk(j,role,'ground',support)
        pages.append(ids)
        positions.append(p[:,:,1])
        owners.append(np.full(len(ids),part,'i4'))
    w,y = np.concatenate(pages),np.concatenate(positions)
    if (len(w)+removed!=table['counts']['triangles'] or len(np.unique(w))!=len(w) or
            layer.assigned[w].any()):
        raise ValueError('Conflicting entry ranges')
    actual = layer.visual(w,y,np.concatenate(owners))
    if np.max(abs(actual-y))>.00015:
        raise ValueError('Threshold rendering must be bit-preserving')
    layer.audit['entrances'] = dict(table['counts'],superseded=len(layer.withdrawn),
                                    active=len(pages),activeFaces=len(w))
    print('Entrances',table['counts'],flush=True)

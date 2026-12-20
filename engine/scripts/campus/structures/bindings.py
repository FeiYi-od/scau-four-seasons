# SPDX-License-Identifier: MIT
"""Named pre-grade mesh claims override the historical parcel heuristic."""
import gzip
import json
from pathlib import Path

import numpy as np


def glass(ink):
    # Same five original opaque window finishes as src/view/glazing.ts
    # and src/campus/master.py. Do not label every dark wall as glass.
    rgb = ink[:,0].astype('u4')*65536+ink[:,1].astype('u4')*256+ink[:,2]
    return np.isin(ink[:,3],[6,70])|((ink[:,3]==0)&np.isin(rgb,[
        0x33525a,0x465d64,0x708886,0x273638,0x85807a]))


def library(layer,reviewed):
    src = layer.src
    catalog = json.loads(gzip.decompress(Path('content/authoring/structures/library.json.gz').read_bytes()))
    if (catalog.get('schema')!=1 or catalog['source']!=src.atlas['source'] or
            catalog['geometry']!=src.atlas['geometry']['sha256'] or catalog['frame']!='ENU'):
        raise ValueError('Rebind Blender source library to this export')
    gate = layer.register('campus.exterior.southwest-gate','southwest-gate','西南门 · 校门内侧值班室')
    layer.notes[gate] = '按西南门原作者值班室网格和门楼共同标高安放。'
    hosts = {d['key']:j for j,d in enumerate(layer.hosts)}
    slots = {}
    manifest = {}
    for r in catalog['objects']:
        key = r['host']
        mesh = catalog['meshes'][r['mesh']]
        if not mesh['hash'] or key not in hosts or len(r['bounds'])!=6:
            raise ValueError('Unknown source mesh '+r['name'])
        j = hosts[key]
        if key in reviewed:
            shift = reviewed[key][1]
            if shift is None:
                shift = src.base[j]-src.original[j]
        else:
            shift = r['sourceShift']
        if abs(r['sourceShift']-shift)>.13 or not np.isfinite(shift):
            raise ValueError('Inconsistent parent registration '+key)
        host = layer.hosts[j]['id']
        root = manifest.setdefault(host,dict(objects=0,faces=0,sourceShift=r['sourceShift'],installedShift=float(shift)))
        if root['installedShift']!=shift:
            raise ValueError('Split datum '+key)
        root['objects']+=1
        for tag,group in r['groups'].items():
            if not 0<=group['margin']<=.00861 or sum(n for _,n in group['rows'])!=group['count']:
                raise ValueError('Invalid source matches '+r['name'])
            root['faces']+=group['count']
            slots.setdefault(tag,[]).append((j,shift,group['rows']))
    layer.audit['sourceObjects'] = manifest
    return slots


def match_rows(src,ix,tag,slots):
    """Convert a verified graded row address to the current WSP order."""
    if tag not in slots:
        return np.empty(0,'i8'),np.empty(0,'i4'),np.empty(0)
    limit = sum(row[0]//3 for row in src.tags[tag])
    owner = np.full(limit,-1,'i4')
    lift = np.zeros(limit)
    total = 0
    for j,dz,ranges in slots[tag]:
        for first,count in ranges:
            if not (0<=first<first+count<=limit) or np.any(owner[first:first+count]>=0):
                raise ValueError('Overlapping source mesh address')
            owner[first:first+count] = j
            lift[first:first+count] = dz
            total += count
    rows = src.labels[ix]&0xffffff
    present = np.flatnonzero(owner[rows]>=0)
    if len(present)!=total:
        raise ValueError('Missing bound '+tag+' faces')
    w = rows[present]
    return present,owner[w],lift[w]

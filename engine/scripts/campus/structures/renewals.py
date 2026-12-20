# SPDX-License-Identifier: MIT
"""Withdraw only surveyed superseded entrances, including their original side walls."""
import gzip
import hashlib
import json
from pathlib import Path

import numpy as np

from common import DEST, SURVEY
from inspection.shells import unpack
from .entrances import read
from .layer import pair

LEDGER = Path(__file__).resolve().parents[2]/'inspection/ascent/r78-retired.json'


def spans(ordered):
    out = []
    for i in ordered:
        if out and sum(out[-1]) == i:
            out[-1][1] += 1
        else:
            out.append([int(i),1])
    return out


def blocks(src,idx):
    hits = np.searchsorted(src.segments[:,0],idx,side='right')-1
    offsets = np.cumsum([0]+[p[3] for p in src.pages])
    rows = []
    for k in np.unique(hits):
        start,n,*_,page,chunk = map(int,src.segments[k])
        local = idx[hits==k]-start
        if min(local)<0 or max(local)>=n:
            raise ValueError('Bad entrance fragment')
        rows.append(dict(page=src.pages[page][11],chunk=chunk,fragment=start-int(offsets[page]),
                         faces=n,drop=spans(local)))
    return rows


def withdraw(layer,rows):
    if not rows:
        return
    raw = LEDGER.read_bytes()
    ledger = json.loads(raw)
    src = layer.src
    survey = read(src)
    if (ledger['schema']!=1 or any(ledger[k]!=survey[k] for k in ('source','geometry','contact')) or
            ledger['doorfinal']!=survey['inputs']['doorfinal.csv'] or
            any(ledger['inputs'][k]!=v for k,v in survey['inputs'].items())):
        raise ValueError('Stale retired entry sources')
    districts = json.loads((SURVEY/'districts.json').read_bytes())['sites']
    entries = {e['row']:e for e in survey['items']}
    candidates = {e['row']:e for e in ledger['items']}
    if len(set(rows))!=len(rows) or not set(rows)<=set(candidates) or len(candidates)!=len(ledger['items']):
        raise ValueError('Unknown or duplicate retired entrance')
    g = np.flatnonzero((src.labels>>24)==src.names.index('ground'))
    loc = src.labels[g]&0xffffff
    address = np.full(int(loc.max())+1,-1,'i4')
    address[loc] = g
    selected,records = [],[]
    for row in sorted(rows):
        r,e = candidates[row],entries[row]
        site = districts[r['site']]
        if (r['index']!=e['index'] or not e['key']==r['key']==site['pad'] or not site['shell'] or
                r['stationSha256']!=site['sha256'] or e['status']!='exterior' or
                not set(e['faces'])<=set(r['faces'])):
            raise ValueError('Missing replacement source for '+str(row))
        w = np.sort(address[r['faces']])
        if w[0]<0 or blocks(src,w)!=r['blocks']:
            raise ValueError('Source address changed at entrance '+str(row))
        selected.append(w)
        records.append({k:r[k] for k in ('row','site','stationSha256')})
    idx = np.sort(np.concatenate(selected))
    if min(np.diff(idx))<1:
        raise ValueError('A stair belongs to two replacement shells')
    # Match the same triangular wall projection as the signed surface compiler.
    # Never delete an entire collision tile, even at a rebuilt site.
    v = src.faces['p'][idx]
    groups = layer.contacts['wall-ground']
    ground = np.concatenate([p for _,p in groups])
    offset = np.concatenate([i+np.arange(len(p)) for i,p in groups])
    source,j,_ = pair(v,ground,v[:,:,1])
    walls = np.sort(offset[j])
    if not all(np.intersect1d(idx[source],w).size for w in selected):
        raise ValueError('No wall correspondence for a removed flight')
    h,_ = unpack(gzip.decompress((DEST/'surface.bin.gz').read_bytes()))
    first,physical = 0,[]
    for x,z,kind,n,*_ in h['pages']:
        if kind=='wall-ground':
            lo,hi = np.searchsorted(walls,[first,first+n])
            if lo!=hi:
                physical.append(dict(id=f'surface.{kind}.{x}.{z}',faces=n,drop=spans(walls[lo:hi]-first)))
        first += n
    render = [dict(**b,lower=[]) for b in blocks(src,idx)]
    layer.withdrawn = set(rows)
    layer.hidden = idx
    layer.hidden_walls = walls
    layer.renewal = dict(schema=1,geometry=ledger['geometry'],contact=ledger['contact'],
                         ledger=hashlib.sha256(raw).hexdigest(),entries=records,
                         physical=physical,render=render)
    layer.audit['renewal'] = dict(rows=sorted(rows),render=len(idx),walls=len(walls),stations=records)
    print('Withdrew',sorted(rows),len(idx),'visible',len(walls),'wall faces',flush=True)

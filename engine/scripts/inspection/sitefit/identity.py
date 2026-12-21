# SPDX-License-Identifier: MIT
"""Locate authored site plants by quantised geometry and per-corner ink, never a bounding box."""
from pathlib import Path
from hashlib import sha256
import importlib.util
import gzip
import sys
import json
import numpy as np

HERE=Path(__file__).resolve().parent
sys.path[:0]=map(str,(HERE.parent/'districts',HERE.parents[1]/'campus',HERE.parents[1]))
from common import SURVEY,load,world
from seams import Ledger,spans
PINS={'greenery.py':'1e3cf03acd1c9176f264558d86861046211299661720880aa4eab9cfa354cd45',
      'planting.json':'0eced9e56949ac89e0e0a1bb8bbf8fec99820634e8ff260d2773207076b9c576'}
RAW=np.dtype([('p','<i2',(3,)),('ink','u1',(4,)),('normal','u1',(4,))])
def check(ok,where):
    if not ok:raise ValueError(where)

def generator(pack):
    for path,want in PINS.items():
        check(sha256((pack/path).read_bytes()).hexdigest()==want,'Source changed '+path)
    spec=importlib.util.spec_from_file_location('site_greenery',pack/'greenery.py')
    g=importlib.util.module_from_spec(spec)
    spec.loader.exec_module(g)
    return g.greenery,json.loads((pack/'planting.json').read_bytes())

def packed(points,ink):
    raw=np.concatenate((np.ascontiguousarray(points,dtype='<i2').view('u1'),ink),axis=-1)
    return np.ascontiguousarray(raw.reshape(-1,30)).view('V30').ravel()

def anchors(spec,site):
    for tag,arr in spec.items():
        for i,source in enumerate(arr):
            if tag=='trees':
                at=source['at']
            elif tag=='palms':
                at=source[:3]
            else:at=None
            yield dict(key=site['id']+'.'+tag+'.'+str(i),row=i,kind=tag,source=source,
                p=world(site,at) if at is not None else None)

def transform(site,p):
    t=site['placement']
    c,s=np.cos(t['angle']),np.sin(t['angle'])
    # The upstream scale is strictly planimetric, including on the Huashan block.
    c*=t['scale'];s*=t['scale']
    return p@np.array([[c,s,0],[-s,c,0],[0,0,1.]])+t['translation']

def match_plants(pack,sites=('xy','js','hs'),select=None):
    generate,source=generator(pack)
    groups=load('groups')
    for key in sites:
        site=next(row for row in load('walk')['sites']if row['id']==key)
        tag='site-'+key
        # Match the original frame in double precision before the WebGL float cast.
        centre=groups[tag][0][2:5];step=groups[tag][0][5:8]
        found={}
        for layer in ['site-base',tag]:
            raw=np.memmap(SURVEY/(layer+'.raw'),mode='r',dtype=RAW).reshape(-1,3)
            offsets=np.cumsum([0]+[r[0]//3 for r in groups[layer]])
            check(len(raw)==offsets[-1],layer)
            included=[np.arange(offsets[j],offsets[j+1]) for j,g in enumerate(groups[layer])
                      if g[1]==0 and g[2:5]==centre and g[5:8]==step and g[-1]==0]
            allowed=np.concatenate(included)
            mask=raw[allowed]
            ids=packed(mask['p'],mask['ink'])
            order=np.argsort(ids,kind='stable')
            found[layer]=(ids[order],allowed[order])
        for source_id,(p,col,is_base) in zip(anchors(source[key],site),generate(site),strict=True):
            if source_id['p']is None:continue
            item=source_id['key']
            pos=np.rint((transform(site,p)-centre)/step)
            n=np.cross((pos[:,1]-pos[:,0])*step,(pos[:,2]-pos[:,0])*step)
            keep=np.linalg.norm(n,axis=1)>1.e-10
            if select is not None:
                selected=select(site,source_id,p,col,is_base)
                if selected is None:continue
                check(selected.dtype==bool and selected.shape==keep.shape,'Invalid component selector')
                keep &= selected
            local=pos.astype('<i2')
            ids=packed(local,col)
            source_id.update(radius=np.quantile(np.linalg.norm(p[:,:,:2]-np.array(source_id['source'].get('at')[:2] if source_id['kind']=='trees' else source_id['source'][:2]),axis=2),.992),
                top=float(p[:,:,2].max()),survives=int(keep.sum()))
            matches={}
            for layer,base in [('site-base',True),(tag,False)]:
                k=np.flatnonzero(keep&(is_base==base))
                expected=ids[k]
                current,source_idx=found[layer]
                m=current.searchsorted(expected)
                check((m<len(current)).all() and (current[m]==expected).all(),item+' colour/vertex mismatch in '+layer)
                # Repeated coincident faces within a plant are legitimate; a partial match is not.
                mult=current.searchsorted(expected,'right')-m
                if np.any(mult>1):
                    first={}
                    for j in np.flatnonzero(mult>1):
                        addr=m[j]
                        m[j]+=first.get(addr,0)
                        first[addr]=first.get(addr,0)+1
                    check(all(current.searchsorted(current[u],side='right')-u==n for u,n in first.items()),
                          item+' ambiguous authored face')
                matches[layer]=source_idx[m]+(list(groups).index(layer)<<24)
            yield source_id,np.concatenate(list(matches.values())).astype('<u4')

# SPDX-License-Identifier: MIT
"""Reindex a surveyed apron after removing the old HS12/13 contacts."""
import argparse
import gzip
import json
from pathlib import Path
import sys

import numpy as np

sys.path.insert(0,str(Path(__file__).resolve().parent.parent/'huashan'))
from rebase import ATLAS, PUBLIC, compact, load, ref, unpack, zipped


def reindex(atlas,fit,site):
    # SiteFit sees the packed live contacts. Only map a retained floor if
    # all nine signed coordinates of every split still match exactly.
    retired = {r['id']:r for r in site['physical']}
    grid = {i for i,*_ in site['grid']}
    if any(i in grid for i,*_ in fit['grid']):
        raise ValueError('A road sample crosses the new south bank')
    changed = 0
    surface,body = unpack(gzip.decompress(load(atlas['contact'])))
    offset = len(body)-sum(r[3]*18 for r in surface['pages'])
    pages = {}
    for x,z,k,n,*_ in surface['pages']:
        key = f'surface.{k}.{x}.{z}'
        if key in retired:
            pages[key] = (x,z,n,offset)
        offset += n*18
    for row in fit['contact']:
        key = row['page']
        if key not in retired:continue
        cut = retired[key]
        if not key.startswith('surface.floor.') or set(row)-{'page','faces','divide'} or not row.get('divide'):
            raise ValueError('Needs a fresh survey on '+key)
        x,z,n,offset = pages[key]
        if n!=cut['faces']:raise ValueError('Stale contact '+key)
        p = np.frombuffer(body,'u1',18*n,offset).reshape(18,n).T.copy().view('<i2').reshape(n,3,3)
        p = (p+[3200*x,0,3200*z]).reshape(n,9)
        mask = np.ones(n,bool)
        for first,count in cut['drop']:mask[first:first+count]=False
        live = int(mask.sum())
        if row['faces'] not in (n,live):raise ValueError('Unknown contact revision on '+key)
        for split in row['divide']:
            i,source,_ = split
            if row['faces']==live:i = int(np.flatnonzero(mask)[i])
            if not mask[i] or p[i].tolist()!=source:raise ValueError('Lost surveyed apron '+key)
            split[0] = int(mask[:i].sum())
        if row['faces']!=live:
            print(key,n,'->',live,'faces,',len(row['divide']),'verified subdivisions')
            row['faces'] = live
            changed += 1
    # WSP keeps its face addresses, including its original fallback paint
    # while the detailed GLB streams. No moves may share a lowered corner.
    cuts = {(r['page'],r['chunk']):r for r in site['render']}
    for row in fit['display']:
        cut = cuts.get((row['page'],row['chunk']))
        if not cut:continue
        if cut['fragment']!=row['fragment'] or cut['faces']!=row['faces']:
            raise ValueError('Stale display span')
        removed = {i for a,n in cut['drop'] for i in range(a,a+n)}
        lower = {3*i+1 for i,*_ in cut['lower']}
        if any(i in lower or i//9 in removed for i,*_ in row.get('move',[])):
            raise ValueError('Moving a retired source or south bank')
        if any(i in removed for a,n in row.get('omit',[]) for i in range(a,a+n)):
            raise ValueError('Overlapping retirement')
    return changed


def main(install):
    atlas = json.loads(ATLAS.read_bytes())
    refs = {r['path']:r for r in atlas['layers']}
    data = refs['campus/sitefit.bin.gz']
    source,_ = unpack(gzip.decompress(load(refs['campus/hs17.bin.gz'])))
    target,body = unpack(gzip.decompress(load(data)))
    for k in ['contact','geometry']:
        if source[k]!=target[k] or source[k]!=atlas[k]['sha256']:
            raise ValueError('Different '+k)
    site, = source['placements']
    if site['asset']!='hs17':raise ValueError('Unexpected placement')
    if not reindex(atlas,target['fit'],site):
        print('SiteFit already matches HS17')
        return
    if not install:raise SystemExit('Re-run with --install to write the joined layer and atlas')
    blob = zipped(target,body)
    # Some roadway packages pin the entire layer. Only the contact count
    # and verified floor indices changed, never its road or display data.
    # Preserve the existing road manifest formatting and all other pins.
    next_ref = ref(data['path'],blob)
    roads = Path('src/view/roadSurfaces.json')
    updated = None
    if roads.exists():
        prior = roads.read_bytes()
        doc = json.loads(prior)
        for parcel in doc.get('parcels',[]):
            layers = parcel['layers']
            if data['path'] not in layers:continue
            if layers[data['path']]!=data['sha256']:
                raise ValueError('Stale road manifest at '+parcel['id'])
            layers[data['path']] = next_ref['sha256']
        updated = prior.replace(data['sha256'].encode(),next_ref['sha256'].encode())
        if json.loads(updated)!=doc:raise ValueError('Unexpected road reference')
    (PUBLIC/data['path']).write_bytes(blob)
    if updated is not None:roads.write_bytes(updated)
    data.update(next_ref)
    ATLAS.write_bytes(compact(atlas)+b'\n')


if __name__=='__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--install',action='store_true')
    main(parser.parse_args().install)

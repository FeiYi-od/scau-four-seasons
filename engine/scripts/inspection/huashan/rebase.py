# SPDX-License-Identifier: MIT
"""Rebind surveyed cuts to Huashan's roadbed, only on untouched terrain samples."""
import argparse
import gzip
from hashlib import sha256
import json
from pathlib import Path
import struct

from stage import BASE, INPUTS, checked

ATLAS = Path('content/campus/atlas.json')
PUBLIC = Path('public')
BED = 'campus/roadbed.bin.gz'
NAV = 'campus/navigation.bin.gz'
LAYER = 'campus/hsreal.bin.gz'
# The initial PR 28 installation preceded roof and trunk alignment.
PREVIOUS = '1d47584669c0e752cc4f1b0e1cdc373afb6142146e084a2ea91ba97ee04a3661'
# Source receipts for the three pre-existing layers touched by this patch.
# During a merge they may already have been replaced on disk by git. An
# independent revision on either side must be preserved, then re-signed.
ORIGINAL = {
    'campus/districts.bin.gz':'e8cfd9f65ffab23e5361ad7cbee3e3024ada6bb2ca8c2d55f1043a6fe8a0856d',
    'campus/central.bin.gz':'7ac1b2520a091627b32f14c928e2d538e8ad25e1a443ed6a5be4e427a7a06c92',
    'campus/taishan.bin.gz':'03a6dac5ec5776de1d98c540b3b807d0ab171c757893e1650679741971f2d760'
}


def compact(data):
    return json.dumps(data, ensure_ascii=False, separators=(',', ':'), allow_nan=False).encode()


def digest(b):
    return sha256(b).hexdigest()


def ref(name, b):
    return dict(path=name, bytes=len(b), sha256=digest(b))


def unpack(data):
    end = 4+int.from_bytes(data[:4], 'little')
    return json.loads(data[4:end]), data[end:]


def zipped(head, body):
    data = compact(head)
    data += b' '*(-len(data)%4)
    return gzip.compress(struct.pack('<I',len(data))+data+body, compresslevel=8, mtime=0)


def put(path, data):
    if path.exists() and path.read_bytes()==data:
        return
    path.parent.mkdir(exist_ok=True,parents=True)
    path.write_bytes(data)


def load(r):
    data = (PUBLIC/r['path']).read_bytes()
    if r != ref(r['path'],data):
        raise ValueError('Wrong file or stale manifest: '+r['path'])
    return data


def merge(atlas, incoming):
    """Apply only the Huashan delta to the destination tree's own atlas."""
    for key in ('geometry','contact'):
        if atlas[key]['sha256']!=incoming[key]['sha256']:
            raise ValueError('A new survey is needed for '+key)
    here = {r['path']:r for r in atlas['layers']}
    patch = {r['path']:r for r in incoming['layers']}
    for path,dest,src in ((NAV,atlas['navigation'],incoming['navigation']),(BED,here[BED],patch[BED])):
        if dest['path']!=path or src['path']!=path or dest['sha256'] not in (
                src['sha256'],INPUTS[Path(path).name]):
            raise ValueError('Independent road revision at '+path)
        load(src)
        dest.update(src)
    for name,old in ORIGINAL.items():
        if name not in here or here[name]['sha256']!=old:
            continue
        if digest((PUBLIC/name).read_bytes())!=old:
            load(patch[name])
            here[name].update(patch[name])
    load(patch[LAYER])
    if LAYER not in here:
        atlas['layers'].append(patch[LAYER])
    elif here[LAYER]['sha256']==PREVIOUS:
        here[LAYER].update(patch[LAYER])
    elif here[LAYER]!=patch[LAYER]:
        raise ValueError('Independent Huashan layer revision')


def rebind(atlas, output):
    rows = atlas['layers']
    bed = next(r for r in rows if r['path']==BED)
    pin = INPUTS['roadbed.bin.gz']
    current = output.get(PUBLIC/BED)
    if current is None:
        current = load(bed)
    data = unpack(gzip.decompress(current))[0]['roadbed']
    if digest(current)!=bed['sha256'] or data['navigation'] != atlas['navigation']['sha256']:
        raise ValueError('Stale navigation digest in roadbed')
    base = checked((BASE/'roadbed.bin.gz').read_bytes(),pin)
    original = unpack(gzip.decompress(base))[0]['roadbed']
    # Cell ownership must be unchanged under every re-signed survey. Checking
    # both directions catches a correction removed by the new base as well.
    changed = {i for i,*_ in set(map(tuple,original['grid'])) ^ set(map(tuple,data['grid']))}
    for r in rows:
        if r['path'] in (BED,LAYER):
            continue
        source = load(r)
        raw = gzip.decompress(source)
        header, _ = unpack(raw)
        count = 0
        for p in header.get('placements',[]):
            survey = p.get('survey')
            if survey is None:
                continue
            if changed.intersection(k for k,*_ in survey['grid']+p['grid']):
                raise ValueError('Overlapping survey at '+p['site'])
            if survey['road'] == bed['sha256']:
                continue
            if survey['road'] != pin:
                raise ValueError('Unknown prior roadbed at '+p['site'])
            count += 1
        if count:
            # Preserve all original JSON bytes, padding, offsets, face payloads
            # and survey instructions except the exact references just checked.
            if raw.count(pin.encode()) != count:
                raise ValueError('Ambiguous roadbed reference '+r['path'])
            patched = raw.replace(pin.encode(),bed['sha256'].encode())
            dest = gzip.compress(patched, compresslevel=8,mtime=0)
            print('rebind', r['path'], count)
            output[PUBLIC/r['path']] = dest
            r.update(ref(r['path'],dest))


def write(atlas, output, check=False):
    output[ATLAS] = compact(atlas)+b'\n'
    if check:
        stale = [str(k) for k,v in output.items() if not k.exists() or k.read_bytes()!=v]
        if stale:
            raise ValueError('Out of date: '+', '.join(stale))
        return
    for path, payload in output.items():
        put(path,payload)


if __name__=='__main__':
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('--check', action='store_true')
    p.add_argument('--merge', type=Path, help='incoming Huashan atlas, keeping the current tree’s other regions')
    args = p.parse_args()
    atlas = json.loads(ATLAS.read_bytes())
    if args.merge:
        merge(atlas,json.loads(args.merge.read_bytes()))
    load(atlas['navigation'])
    load(next(r for r in atlas['layers'] if r['path']==LAYER))
    output = {}
    rebind(atlas,output)
    write(atlas,output,args.check)

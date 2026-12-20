# SPDX-License-Identifier: MIT
"""Rebind existing vehicle masks after independent geometry edits.

Input and output trees stay separate. Accept byte-identical page payloads
only. A hash prefix by itself is not enough to prove the geometry unchanged.
"""
import argparse
from pathlib import Path
import hashlib

from .shells import read, signed_scene, unpack
from .stock import require


def packets(root,atlas,selected):
    header,data = unpack(signed_scene(root/'public/campus',atlas['geometry']))
    result = {}
    at = 0
    for page in header['pages']:
        n,stamp = page[10:12]
        packet = data[at:at+n]
        at += n
        if stamp not in selected:continue
        require(stamp not in result and hashlib.sha256(packet).hexdigest()[:16]==stamp,'Ambiguous page '+stamp)
        result[stamp] = page,bytes(packet)
    require(at==len(data),'Unexpected WSP size')
    return result


def rebind(before,after,source,target):
    old = read(before/'content/campus/atlas.json')
    new = read(after/'content/campus/atlas.json')
    require(new['source']==old['source'],'Upstream revision changed')
    archive = read(source)
    require(archive['schema']==1 and archive['geometry']==old['geometry']['sha256']
            and archive['revision']==old['source'],'Use the signed original tree matching the vehicle table')
    stamps = {span[0] for unit in archive['units'] for span in unit['spans']}
    a,b = packets(before,old,stamps),packets(after,new,stamps)
    changed = [k for k in sorted(stamps) if k not in a or a[k]!=b.get(k)]
    require(not changed,'Vehicle pages changed; regenerate from the upstream mesh: '+','.join(changed))
    raw = source.read_bytes()
    original = archive['geometry'].encode()
    require(raw.count(original)==1,'Ambiguous geometry field')
    new_bytes = raw.replace(original,new['geometry']['sha256'].encode())
    with target.open('xb') as f:f.write(new_bytes)
    return dict(pages=len(stamps),units=len(archive['units']),geometry=new['geometry']['sha256'])


if __name__ == '__main__':
    cli = argparse.ArgumentParser(description=__doc__)
    for arg in ('before','after','source','target'):
        cli.add_argument(arg,type=Path)
    args = cli.parse_args()
    print(rebind(args.before,args.after,args.source,args.target))

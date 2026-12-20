# SPDX-License-Identifier: MIT
"""Store only changed gzip pages from a full fresh bake. Reuse data from
one immutable archive, never from a previous set of edits."""
from common import *


def scene_zip(data,level=8):
    # Pin the gzip OS field to the original archive (Unix). Python 3.13
    # changed that one byte even for mtime=0, invalidating every page ID.
    packet=zipped(data,level)
    return packet[:9]+b'\x03'+packet[10:]


def scene(data,reuse):
    if not reuse:return store(DEST/'scene.wsp',data)
    ref=json.loads((SOURCE/'atlas.json').read_bytes())['geometry']
    base=ref['storage']['base'] if 'storage' in ref else ref
    raw=b''.join(p.read_bytes() for p in sorted(DEST.glob('scene.[0-9][0-9][0-9].wsp')))
    if hashlib.sha256(raw).hexdigest()!=base['sha256']:
        raise ValueError('Original archive changed. Run mesh.py without --reuse-pages.')
    def pages(data):
        end=4+struct.unpack_from('<I',data)[0]
        return end,json.loads(data[4:end])['pages']
    at,before=pages(raw)
    prior={}
    for q in before:
        prior[tuple(q[:3])]=(q[11],at)
        at+=q[10]
    at,after=pages(data)
    changed=bytearray(data[:at])
    spans=[[1,0,at]]
    reused=0
    for q in after:
        checksum,start=prior.get(tuple(q[:3]),(None,0))
        if checksum==q[11] and raw[start:start+q[10]]==data[at:at+q[10]]:
            source=0
            reused+=1
        else:
            source,start=1,len(changed)
            changed.extend(data[at:at+q[10]])
        last=spans[-1]
        if source==last[0] and start==last[1]+last[2]:last[2]+=q[10]
        else:spans.append([source,start,q[10]])
        at+=q[10]
    if at!=len(data) or len(spans)>512 or len(changed)>8*1024*1024:
        raise ValueError(f'Too many changes for page reuse ({len(spans)} spans, {len(changed)} B). Run a full bake.')
    revision=store(DEST/'scene.revision.wsp',bytes(changed))
    print('Shared pages',reused,'of',len(after),'changed storage',len(changed))
    return dict(path=base['path'],bytes=len(data),sha256=hashlib.sha256(data).hexdigest(),
                storage=dict(base=base,revision=revision,spans=spans))

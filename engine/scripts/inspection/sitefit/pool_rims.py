# SPDX-License-Identifier: MIT
"""Finish the Huashan pool's existing, signed retirements.

A few orphan kerb caps were left suspended between the former boundary
and the inset fence. Require the original cut ranges, the exact surviving
source labels and a match of EVERY collision corner before retiring them.
The current pool barrier, its parapet, the raised dorm steps and the pool
itself stay in place. Run before generating the footway.
"""
from pathlib import Path
import argparse
import numpy as np
from section import Section, read
from roster import check, unpack
from parcel_grades import digest, encode
from join_parcels import packed

LAYER = 'campus/hsreal.bin.gz'
ROADS = Path('src/view/roadSurfaces.json')
ENDS = {('4f332c0618fa229f',5):124,('509a9f670cbaba73',0):6,('509a9f670cbaba73',1):58,
        ('4f332c0618fa229f',14):6,('509a9f670cbaba73',2):2}
GROUND = 'surface.wall-ground.-44.-5'


def runs(indices):
    out = []
    for i in sorted(indices):
        if out and sum(out[-1])==i:out[-1][1] += 1
        else:out.append([i,1])
    return out


def retire(h,s):
    pool, = [r for r in h['placements'] if r['site']=='huashan-pool']
    check(pool['asset']=='hspool' and h['models']['hspool']==pool['sha256']==
          '587fdfaadbcb084a109fc5d9b5048940be35fa35e5f0afd6af0b6845e106f617','A new pool needs a new survey')
    fence, = [i for i,r in enumerate(s.physics) if r[0]=='surface.hsreal-barrier.-44.-5']
    mesh = s.solid.p[s.ci==fence]
    check(np.count_nonzero((mesh[:,:,2].min(1)<-134.7)&(mesh[:,:,2].max(1)>-135.4))>=6,
          'Real fence missing')
    kerbs = []
    for addr,count in ENDS.items():
        b, = [v for v in pool['render'] if (v['page'],v['chunk'])==addr]
        idx, = [j for j,r in enumerate(s.scene) if tuple(r[:2])==addr]
        spans = {i for a,n in b['drop'] for i in range(a,a+n)}
        faces = s.tris[s.si==idx]
        check(set(map(int,faces['face']))==set(range(b['faces']))-spans,'Use a complete kerb capture')
        left = faces[np.isin(faces['ink'][:,3],[40,41])]
        check(len(left)==count and np.all(left['p']>[-1401.4,-2.51,-133.76]) and
              np.all(left['p']<[-1389.93,-1.43,-128.18]),'Expected old edge beside the surviving road')
        # The last strip is an 8-face continuation in two more blocks.
        # Its inner edge is at -132.28, still outside the new -132.02 kerb.
        curb = -132.26 if addr[1] in (14,2) else -132.3
        check(np.all((left['p'][:,:,2].max(1)<curb)|(left['p'][:,:,2].min(1)>-128.6)),
              'Keep the carriageway')
        kerbs.extend(left['p'][left['ink'][:,3]==41])
        spans.update(map(int,left['face']))
        check(all(k//3 not in spans for k,_,_ in b['lower']),'Different ground mask')
        b['drop'] = runs(spans)
    # The old 5.9 m stone triangle sits below grade at all three ends
    # but cuts straight across a valley in the *middle*. A live ray
    # from inside the bank hits it 1.6 m above the surveyed surface.
    strip, = [v for v in pool['render'] if (v['page'],v['chunk'])==('4f332c0618fa229f',21)]
    check(strip['faces']==20 and not strip['drop'] and [m[0] for m in strip['lower']]==list(range(6)),
          'Changed rail-side pavement')
    idx, = [i for i,r in enumerate(s.scene) if r[:4]==['4f332c0618fa229f',21,1,1586]]
    tri, = s.tris[(s.si==idx)&(s.tris['face']==1)]
    check(list(tri['ink'])==[181,173,153,0] and np.allclose(tri['p'],
          [[-1374,-1.525,-132.3],[-1368.4,-.37,-132.8],[-1374.3,-2.125,-132.5]],atol=.0001,rtol=0),
          'Different old paving at the bank lip')
    strip['drop'] = [[1,1]]
    strip['lower'] = strip['lower'][:3]
    block, = [r for r in pool['physical'] if r['id']==GROUND]
    check(block['faces']==59 and block['drop']==[[32,1],[57,2]],'Different former wall')
    i, = [i for i,r in enumerate(s.physics) if r[0]==GROUND]
    bank = s.solid.p[s.ci==i]
    check(len(bank)==56,'Unknown previous cut')
    gap = np.linalg.norm(np.asarray(kerbs).reshape(-1,3)[:,None]-bank[32:].reshape(1,-1,3),axis=2)
    err = float(gap.min(axis=0).max())
    check(err<.009 and bank[32:,:,1].min()>-2.51 and bank[:32,:,1].max()<-5,
          'New obstacle or mismatched wall')
    # These are original face indices. 0..31 are real posts down by the
    # water. 32 and 57..58 were withdrawn by the original pool integration.
    block['drop'] = [[32,27]]
    return err


def build(base,out):
    src = Path('public')/LAYER
    old = digest(src.read_bytes())
    atlas = read('content/campus/atlas.json')
    s = Section(base)
    check(atlas['layers']==s.meta['layers'] and s.meta['geometry']==atlas['geometry']['sha256'] and
          old==next(v['sha256'] for v in atlas['layers'] if v['path']==LAYER),'Resurvey the installed pool')
    h,data = unpack(src)
    err = retire(h,s)
    buf = packed(h,data)
    sha = digest(buf)
    roads = read(ROADS)
    for patch in roads['parcels']:
        if LAYER not in patch['layers']:continue
        check(patch['layers'][LAYER]==old and set(ENDS).isdisjoint((b['page'],b['chunk']) for b in patch['chunks']),
              'Changed panel ownership')
        patch['layers'][LAYER] = sha
    out.mkdir(parents=True,exist_ok=False)
    (out/src.parent).mkdir(parents=True)
    (out/src).write_bytes(buf)
    (out/'roadSurfaces.json').write_bytes(encode(roads)+b'\n')
    receipt = dict(before={str(src):old},after={},files=[dict(path=LAYER,sha256=sha,bytes=len(buf))],
                   retiredDraw=sum(ENDS.values())+1,retiredContact=24,maxError=err,
                   roads=[digest(ROADS.read_bytes()),digest((out/'roadSurfaces.json').read_bytes())])
    (out/'receipt.json').write_bytes(encode(receipt)+b'\n')
    print(receipt)


def install(path):
    from install_parcels import install as apply
    roads = (path/'roadSurfaces.json').read_bytes()
    check(read(path/'receipt.json')['roads']==[digest(ROADS.read_bytes()),digest(roads)],'Changed road surfaces')
    apply(path,Path('.'))
    ROADS.write_bytes(roads)


if __name__=='__main__':
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('source',type=Path)
    mode = p.add_mutually_exclusive_group(required=True)
    mode.add_argument('--out',type=Path)
    mode.add_argument('--install',action='store_true')
    a = p.parse_args()
    if a.install:install(a.source)
    else:build(a.source,a.out)

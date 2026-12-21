# SPDX-License-Identifier: MIT
"""Reconcile the active Huashan 12/13 west threshold with its signed apron.

Use a capture of the installed layers. The original landing and the handrail
are one rigid assembly. Terrain grading may move the earth behind it, never
the rail, post or one corner of the landing. Keep the physical wall and all
the sloped faces. Emit a *candidate* for install_parcels, never edit the host.
"""
from pathlib import Path
import argparse
from copy import deepcopy
import numpy as np
from section import Section, read
from roster import check, unpack
from parcel_grades import digest, encode
from join_parcels import packed
import west_walk as walk
from xinghu_shoulders import geometry, pieces, unpack as unpack_raw, ATLAS, ROADS, FIT

# The page IDs are content hashes, not labels or proximity guesses.
SLAB = '181bf4c80ada1e4e'
BLOCKS = {(SLAB,17), (SLAB,18), ('dc6b79a77f550a83',60), ('c2b4d1679051a357',39)}
APRON = 'surface.hsreal-west-apron.-35.-13'
LAND = 'surface.land.-35.-13'
WALL = 'surface.retaining.-35.-13'
STONE = (186,177,158,0)
WALL_FACE = (149,144,129,0)
RAIL = {(165,158,143,0),(64,84,79,0),(78,98,92,0),(72,92,86,0)}


def triangles(s, name):
    i, = [i for i,r in enumerate(s.physics) if r[0]==name]
    return np.rint(s.solid.p[s.ci==i].astype(float)*100).astype(int)


def apron(s):
    # Work in centimetres, the resolution of the actual support pages.
    p = np.unique(triangles(s, APRON).reshape(-1,3),axis=0)
    check(p.tolist() in (walk.SOURCE,walk.TARGET),'West apron rebuilt. Survey its new outline.')
    a,_,b,_ = walk.TARGET

    def below(x):
        t = min(1., max(0., (x-a[0])/(b[0]-a[0])))
        # Keep the existing bank below the deck, including at its narrow
        # overlap with the landing. No coplanar second supporting surface.
        return round(a[1]+(b[1]-a[1])*t)-2
    return below,p.tolist()==walk.TARGET


def contacts(fit,s,below):
    counts = {}
    for key in (LAND,WALL):
        entry, = [b for b in fit['contact'] if b['page']==key]
        p = triangles(s,key)
        check(len(p)==entry['faces'] and set(entry)=={'page','faces','move'},'New contact layout')
        edits = {i:(u,v) for i,u,v in entry['move']}
        for i,(_,v) in edits.items():
            check(i%3==1 and p.flat[i]==v,'New contact owner '+key)
        seen = {}
        for i,(x,y,z) in enumerate(p.reshape(-1,3).tolist()):
            if not (-109800<=x<=-109652 and -38600<=z<=-38460):
                continue
            height = below(x)
            if y<=height:
                continue
            check(y<=188 and (key!=WALL or height>106),'New structure in cut')
            index = 3*i+1
            start = edits.get(index,(y,y))[0]
            check(start>height,'Changed bank or retaining profile')
            edits[index] = (start,height)
            seen.setdefault((x,z),set()).add((y,height))
        check(all(len(heights)==1 for heights in seen.values()),'Split bank')
        counts[key] = [[x,z,*next(iter(h))] for (x,z),h in sorted(seen.items())]
        entry['move'] = [[i,u,v] for i,(u,v) in sorted(edits.items())]
    return counts


def display(fit,atlas,below):
    # Recover the original XYZ and material at the exact source face. Drop
    # only the conflicting grade entries, even if another page shares XYZ.
    meta,data = unpack_raw(geometry(atlas))
    offset = 0
    pages = {}
    for row in meta['pages']:
        if row[11] in {key for key,_ in BLOCKS}:
            raw = data[offset:offset+row[10]]
            check(digest(raw)[:16]==row[11],'Changed geometry page')
            pages[row[11]] = raw
        offset += row[10]
    blocks = {(b['page'],b['chunk']):b for b in fit['display']}
    counts = {}
    for page,chunk in sorted(BLOCKS):
        q,ink,origin,step = pieces(pages[page],chunk)
        b = blocks.get((page,chunk))
        if not b:
            # One post cap becomes independent of site grading altogether.
            continue
        check(b['faces']==len(q),'Changed landing geometry')
        edits = []
        for i,u,v in b.get('move',[]):
            x,y,z = q.reshape(-1,3)[i//3]*step+origin
            rgb = tuple(ink[i//9])
            if -1096.75<x<-1096.6 and -385.85<z<-384.5 and (rgb in RAIL or rgb in (WALL_FACE,STONE)):
                check(i%3==1 and q.flat[i]==u,'Different geometry owner')
                if rgb==WALL_FACE:
                    # The low edge stays at the original footing. Both ends
                    # of each upright follow the same cap as its collision.
                    height = min(y,below(round(x*100))*.01)
                    v = round((height-origin[1])/step)
                    category = 'retaining'
                else:
                    category = 'landing' if rgb==STONE else 'rail'
                    check((abs(y-1.18)<.001 if rgb==STONE else 1.12<y<2.09),'New threshold dimensions')
                    v = u
                counts[category] = counts.get(category,0)+1
            if u!=v:
                edits.append([i,u,v])
        if edits:b['move'] = edits
        else:b.pop('move',None)
    fit['display'] = [b for b in fit['display'] if b.get('move') or b.get('finish') or b.get('omit')]
    return counts


def build(base,out):
    atlas = read(ATLAS)
    src = Path('public')/FIT
    old = src.read_bytes()
    s = Section(base)
    check(all(atlas[k]['sha256']==s.meta[k] for k in ('geometry','contact','navigation'))
          and s.meta['layers']==atlas['layers'],'Use a new capture after installing changed layers')
    check(next(r['sha256'] for r in atlas['layers'] if r['path']==FIT)==digest(old),'Stale layer')
    h,tail = unpack(src)
    previous = deepcopy(h['fit'])
    below,installed = apron(s)
    grade = contacts(h['fit'],s,below)
    rigid = display(h['fit'],atlas,below)
    # Compare the uncompressed input to avoid rewriting due to an encoder change.
    if installed:
        check(previous==h['fit'],'Incomplete west approach')
        walk.walk()
        print('Verified the west entrance, retaining edge and rigid landing')
        return
    check(out is not None,'Rebuild in a fresh folder with --out')
    check(rigid.get('landing')==5 and rigid.get('rail')==90 and rigid.get('retaining')==17 and
          len(grade[LAND])==len(grade[WALL])==3,('Partial reconstruction',rigid,grade))
    new = packed(h,tail)
    parts,hs = walk.assemble()
    deck = walk.deck(parts[Path('public/models/hslane.glb.gz')])
    roads = read(ROADS)
    before = {r['path']:r['sha256'] for r in atlas['layers']}
    layers = {FIT:new,walk.HS:hs}
    for key in layers:
        check(before[key]==digest((Path('public')/key).read_bytes()),'Changed '+key)
    for patch in roads['parcels']:
        for key in layers.keys() & patch['layers'].keys():
            check(patch['layers'][key]==before[key] and patch['geometry']==atlas['geometry']['sha256']
                  and not BLOCKS.intersection((r['page'],r['chunk']) for r in patch['chunks']),
                  'Another road edits the same source. Reproject it before installation.')
            patch['layers'][key] = digest(layers[key])
    stored = {**parts,**{Path('public')/k:v for k,v in layers.items()}}
    outputs = {ROADS:encode(roads)+b'\n',walk.DECK:deck}
    out.mkdir(parents=True)
    for key,value in {**stored,**outputs}.items():
        (out/key.parent).mkdir(parents=True,exist_ok=True)
        (out/key).write_bytes(value)
    receipt = dict(before={str(k):digest(k.read_bytes()) for k in stored},
                   after={str(k):digest(v) for k,v in parts.items()},
                   files=[dict(path=k,sha256=digest(v),bytes=len(v)) for k,v in layers.items()],
                   views={str(k):[digest(k.read_bytes()),digest(v)] for k,v in outputs.items()},
                   contacts=grade,display=rigid)
    (out/'receipt.json').write_bytes(encode(receipt)+b'\n')
    print(receipt)


def install(out):
    from install_parcels import install as apply
    views = read(out/'receipt.json')['views']
    check(set(views)=={str(ROADS),str(walk.DECK)},'Incomplete view binding')
    for k,(before,after) in views.items():
        check(digest(Path(k).read_bytes())==before and digest((out/k).read_bytes())==after,'Changed view '+k)
    apply(out,Path('.'))
    for k in views:Path(k).write_bytes((out/k).read_bytes())


if __name__=='__main__':
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('capture',type=Path,help='Capture or reviewed candidate with --install')
    p.add_argument('--install',action='store_true')
    p.add_argument('--out',type=Path)
    a = p.parse_args()
    if a.out and a.out.exists():p.error('Choose a new output folder')
    if a.install:
        if a.out:p.error('Install and export are separate operations')
        install(a.capture)
    else:build(a.capture,a.out)

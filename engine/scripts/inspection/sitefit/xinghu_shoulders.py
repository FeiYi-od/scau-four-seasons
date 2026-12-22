# SPDX-License-Identifier: MIT
"""Rebuild the two dry shoulders of the Xinghu crossing in the road projection.

RoadCover sinks the old surface under a road. The mask extends into the
adjacent walk, so grass and stone at the same XZ may end up 328 mm apart.
Match the exposed strips to the signed support, retaining underlap beneath
the GLB. No camera, navigation, new mesh or runtime location test.
"""
import argparse
from collections import Counter, defaultdict
import gzip
import json
import math
from pathlib import Path
import sys

import numpy as np

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent/'huashan'))
from stage import checked, geometry
from rebase import ATLAS, BED, LAYER, PUBLIC, compact, digest, unpack
sys.path.insert(0, str(HERE.parents[3]/'tools/gamekit'))
from huashan import Ground

FIT = 'campus/sitefit.bin.gz'
ROADS = Path('src/view/roadSurfaces.json')
# Page, source piece, installed way and its junction with the bridge path.
BANKS = [('b3405fd77b75ca5d', 7, '613986274.0', '613986243.0'),
         ('b3405fd77b75ca5d', 8, '613986272.0', '613986241.0')]
PAVING = (181, 173, 153, 0)
SURFACES = {PAVING, (153, 183, 97, 4), (121, 123, 119, 5), (170, 148, 122, 0)}


def require(ok, message):
    if not ok:
        raise ValueError(message)


def segment(ways, road, crossing):
    _, _, width, _, points, *_ = ways[road]
    junction, = [i for i, p in enumerate(points) if p in ways[crossing][4]]
    require(0 < junction < len(points)-1, road)
    prev, centre, following = np.array(points[junction-1:junction+2])
    left, right = [v/np.linalg.norm(v) for v in (centre-prev, following-centre)]

    def project(xz):
        p = np.array(xz)-centre
        axis = left if p@(left+right)<0 else right
        return float(p@axis), abs(float(p@[-axis[1], axis[0]]))-width/2
    return project


def pieces(raw, chunk):
    rows, data = unpack(gzip.decompress(raw))
    n, x, y, z, step, mat = rows[chunk]
    require(mat==0, 'Expected untextured ground')
    start = sum(r[0]*(22 if r[5]<2 else 27) for r in rows[:chunk])
    ink = np.frombuffer(data, 'u1', 4*n, start+18*n).reshape(4,n).T
    q = np.frombuffer(data, 'u1', 18*n, start).reshape(18,n).T.copy().view('<i2').reshape(-1,3,3)
    q[:,1:] += q[:,:1]
    return q, ink, np.array([x,y,z]), step


def weld(uses, colours, project):
    # Each pair of unmatched half edges bounds a sliver. Weld only the
    # orphan middle vertices of two chains with the SAME end points. A
    # doorway or a bank with an intentional opening has no opposite chain.
    edges = Counter()
    for corners in uses.values():
        for a,b in zip(corners, corners[1:]+corners[:1]):
            edges[tuple(sorted([a,b]))] += 1
    neighbours = defaultdict(set)
    for (a,b), count in edges.items():
        if count==1:
            neighbours[a].add(b)
            neighbours[b].add(a)
    moves = {}
    for a in sorted(neighbours):
        along, side = project(a)
        if abs(along)>14 or abs(side)>1.3:
            continue
        for b in sorted(neighbours):
            if a>=b or math.dist(a,b)>.75 or len(neighbours[a]&neighbours[b])!=2:
                continue
            if PAVING not in colours[a] or PAVING not in colours[b]:
                continue
            # Preserve the original outer lawn edge and the road crown.
            target, source = sorted([a,b], key=lambda p:(-len(colours[p]),p))
            require(colours[source]=={PAVING} and source not in moves and
                    target not in moves and source not in moves.values(), 'Ambiguous edge')
            moves[source] = target
    return moves


def smooth(x):
    x = max(0.,min(1.,x))
    return x*x*(3.-2.*x)


def adjust(raw, hs, fit, page, chunk, project, ground):
    q, ink, origin, step = pieces(raw,chunk)
    rows = [r for p in hs['placements'] for r in p['render']
            if (r['page'],r['chunk'])==(page,chunk)]
    fragment, = {r['fragment'] for r in rows}
    require({r['faces'] for r in rows}=={len(q)}, 'Source piece changed')
    dropped = {i for r in rows for start,n in r['drop'] for i in range(start,start+n)}
    lower = {k:(before,after) for r in rows for k,before,after in r['lower']}
    for k,(before,after) in lower.items():
        face, vertex = divmod(k,3)
        require(q[face,vertex,1]==before, 'New source grade')
        q[face,vertex,1] = after
    source = q.copy()
    points = q*step+origin
    by_face, colours, at = {},defaultdict(set),defaultdict(list)
    for i,triangle in enumerate(points):
        rgb = tuple(ink[i])
        if i in dropped or rgb not in SURFACES:
            continue
        corners = []
        for j,(x,_,z) in enumerate(triangle):
            k = round(float(x),3),round(float(z),3)
            colours[k].add(rgb)
            corners.append(k)
            at[k].append(3*i+j)
        by_face[i] = corners
    moves = weld(by_face, colours, project)
    for a,b in moves.items():
        at[b].extend(at.pop(a))
    changed = 0
    for (x,z),indices in at.items():
        along,side = project((x,z))
        # Only reclaim the exposed part of a previous road cut. Preserve
        # the lake, the primary road, deep embankments and both end joins.
        if abs(along)>=18 or side<=-.55 or side>=3.5 or ground.lake(x,z):
            continue
        relevant = [i for i in indices if i in lower]
        if not relevant:
            continue
        fixed = {float(points.reshape(-1,3)[k,1]) for k in indices if k not in lower}
        bed = ground.height(x,z)
        # Original asphalt is 66 mm above bed. Leave 20 mm of underlap
        # at its edge, grading down to the turf over the remaining metre.
        target = bed-.004+.050*smooth((1.-side)/.9)
        weight = smooth((18-abs(along))/4)*smooth((3.5-side)/1.3)*smooth((side+.55)/.32)
        if fixed:
            # An existing stone lip can continue outside the road mask. Tie
            # the recessed edge to it without touching its original vertices.
            require(len(fixed)==1 and bed-.05<next(iter(fixed))<=bed and
                    all(tuple(ink[k//3])==(170,148,122,0) for k in indices if k not in lower),
                    'Expected an original stone edge under the raised bridge landing')
            target, weight = next(iter(fixed)), 1.
        for k in relevant:
            face, vertex = divmod(k,3)
            y = points[face,vertex,1]
            require(-.62 < y-bed < .09,'Different elevation layer')
            new = [x,y+weight*(target-y),z]
            q[face,vertex] = np.rint((new-origin)/step).astype('i2')
        changed += 1

    def signed_area(v):
        a,b,c = v.astype(float).transpose(1,0,2)
        return (b[:,2]-a[:,2])*(c[:,0]-a[:,0])-(b[:,0]-a[:,0])*(c[:,2]-a[:,2])
    require((signed_area(q)*signed_area(source)>=0).all(), 'Folded triangle')
    require(not np.any((signed_area(q)==0)&(signed_area(source)!=0)), 'Collapsed face')
    for a,b in moves.items():
        require(len({tuple(q.reshape(-1,3)[k]) for k in at[b]})==1, 'Split seam')
    block = next((r for r in fit['display'] if (r['page'],r['chunk'])==(page,chunk)),None)
    if block is None:
        block = dict(fragment=fragment,faces=len(q))
    require((block['fragment'],block['faces'])==(fragment,len(q)) and
            not block.get('move') and not block.get('omit'), 'Independent display edit')
    ties = [[int(k),int(source.flat[k]),int(q.flat[k])] for k in np.flatnonzero(source!=q)]
    print(page, chunk, changed, 'stations,',len(ties),'coordinates, welds',list(moves.items()))
    return dict(page=page,chunk=chunk,frame=[len(q),*origin.tolist(),step],covers=[],marks=[],panels=[],ties=ties)


def build():
    atlas = json.loads(ATLAS.read_bytes())
    deps = {r['path']:r for r in atlas['layers']}

    def read(row):
        return unpack(gzip.decompress(checked((PUBLIC/row['path']).read_bytes(), row['sha256'])))
    hs,_ = read(deps[LAYER])
    bed,_ = read(deps[BED])
    nav,_ = read(atlas['navigation'])
    ground = Ground(*read(atlas['contact']),bed['roadbed'])
    head,_ = read(deps[FIT])
    fit = head['fit']
    ways = {r[0]:r for r in nav['roads']}
    for lane in fit['lanes']:
        require(ways[lane['id']][4]==lane['before'], 'Different road alignment')
        ways[lane['id']][4] = lane['after']
    for i,old,new in fit['grid']:
        require(ground.grid[i]==old, 'Unexpected supporting grade')
        ground.grid[i] = new
    meta,data = unpack(geometry(atlas))
    blocks = {}
    offset = 0
    for p in meta['pages']:
        if p[11] in {k[0] for k in BANKS}:
            blocks[p[11]] = data[offset:offset+p[10]]
            require(digest(blocks[p[11]])[:16]==p[11], 'Different page')
        offset += p[10]
    road = json.loads(ROADS.read_bytes())
    require(road['schema']==1, 'Unexpected road layout')
    ids = {'xinghu-north','xinghu-south'}
    keep = [r for r in road['parcels'] if r['id'] not in ids]
    busy = {(r['page'],r['chunk']) for group in keep for r in group['chunks']}
    for key,(page,chunk,way,crossing) in zip(sorted(ids), BANKS, strict=True):
        require((page,chunk) not in busy, 'Shared road chunk')
        stamp = {k:deps[k]['sha256'] for k in (BED,LAYER,FIT)}
        part = adjust(blocks[page],hs,fit,page,chunk,segment(ways,way,crossing),ground)
        keep.append(dict(id=key,way=way,geometry=atlas['geometry']['sha256'],layers=stamp,chunks=[part]))
    road['parcels'] = sorted(keep,key=lambda r:r['id'])
    return compact(road)+b'\n'


if __name__=='__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--out',type=Path,help='Stage in a new file, compare by default')
    args = parser.parse_args()
    result = build()
    if args.out:
        with args.out.open('xb') as f:
            f.write(result)
    else:
        require(result==ROADS.read_bytes(), 'Rebuild with --out and review before replacing '+str(ROADS))
        print('Verified both shoulders')

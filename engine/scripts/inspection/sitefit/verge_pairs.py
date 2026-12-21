# SPDX-License-Identifier: MIT
"""Reconcile cuts on opposite swatches of the same surveyed WSP edge.

A ground cut can lower the soil but leave the neighbouring sod suspended.
Restore only dry, one-owner edges which were continuous before that cut.
"""
from collections import defaultdict

import numpy as np
from shapely.geometry import Point

from fixed import read
from roster import check
from xinghu_shoulders import pieces, geometry, unpack

MEADOW = (153,183,97,4)
SOD = (137,147,111,9)


def pairs(head,assets):
    owners = defaultdict(list)
    for site in head['placements']:
        for row in site['render']:
            owners[row['page'],row['chunk']].append((site['asset'],row))
    keys = {k for k,group in owners.items() if any(owner in assets and row['lower'] for owner,row in group)}
    wanted = {k for k,_ in keys}
    meta,data = unpack(geometry(read('content/campus/atlas.json')))
    pages = {}
    offset = 0
    for p in meta['pages']:
        if p[0]==0 and p[11] in wanted:
            pages[p[11]] = data[offset:offset+p[10]]
        offset += p[10]
    uses, edges = defaultdict(list),defaultdict(set)
    edits = {}
    for key in sorted(keys):
        page,chunk = key
        if page not in pages:continue
        positions,inks,origin,step = pieces(pages[page],chunk)
        rows = owners[key]
        matches = [r for asset,r in rows if asset in assets]
        # One page may straddle two authoring parcels. Preserve the
        # existing owner of every face; assign a newly joined neighbour
        # to the nearest lowered soil edge inside this same chunk.
        addresses,claim = [],{}
        for i,row in enumerate(matches):
            owned = {idx:(a,b) for idx,a,b in row['lower']}
            edits[(*key,i)] = row,owned
            for idx in owned:
                check(claim.setdefault(idx//3,i)==i,'Ambiguous contact owner')
                addresses.append((positions[idx//3,idx%3,[0,2]].astype(float),i))
        check(addresses,'Missing parent edges')
        skip = {i for _,r in rows for start,n in r['drop'] for i in range(start,start+n)}
        skip.update(i//3 for asset,r in rows if asset not in assets for i,_,_ in r['lower'])
        for f in np.where(np.isin(inks[:,3],[4,9]))[0]:
            if f in skip or tuple(inks[f]) not in (MEADOW,SOD):continue
            if f not in claim:
                centre = positions[f][:,[0,2]].mean(0)
                claim[f] = min((np.sum((centre-p)**2),j) for p,j in addresses)[1]
            ref = (*key,claim[f])
            lower = edits[ref][1]
            ink = int(inks[f,3])
            tri = positions[f]*step+origin
            # All XYZ must agree in the *source* mesh. An upper landing
            # and a lawn at matching XZ are not evidence of a missing seam.
            corners = [tuple(map(float,point.round(4))) for point in tri]
            for j,v in enumerate(corners):
                i = int(f*3+j)
                old = int(positions[f,j,1])
                before,after = lower.get(i,(old,old))
                check(before==old,'Changed authoring frame')
                uses[v].append((ref,i,old,ink,step,origin[1],after))
                edges[tuple(sorted((v,corners[(j+1)%3])))].add(ink)
    linked = {p for edge,tags in edges.items() if tags=={4,9} for p in edge}
    return {p:uses[p] for p in sorted(linked)}, edits


def join(head,axis,width,grid,folder,assets):
    shared, edits = pairs(head,assets)
    meta = read(folder/'scene/capture.json')['frame']
    wet = np.fromfile(folder/'scene/water.u8','u1')
    seams = []
    for (x,y,z),rows in shared.items():
        distance = axis.distance(Point(x,z))
        if distance>width/2+1. or not any(i!=j for _,_,i,_,_,_,j in rows):continue
        u,v = (int((t-meta[key])//meta['cell']) for t,key in ((x,'x'),(z,'z')))
        check(0<=u<meta['cols'] and 0<=v<meta['rows'],'Capture both sides of the path')
        k = v*meta['cols']+u
        check(not int(wet[k>>3])&(1<<(k&7)),'Do not move wet shorelines')
        check(all((i!=j)==(ink==4) for _,_,i,ink,_,_,j in rows),'New material ownership')
        gap = max(float(y-(j*scale+base)) for _,_,_,_,scale,base,j in rows)
        # Let the visible upper course own the crossing. Keep a more
        # deeply buried original station when it already clears the walk.
        level = grid.grade(np.array([[x,y,z]]))[0]
        target = min(y,round(level-.045,3))
        for key,i,old,_,step,base,_ in rows:
            new = int(round((target-base)/step))
            check(abs(new*step+base-target)<.0001 and -32768<=new<=old,'Regrade the shared lattice')
            lower = edits[key][1]
            if new!=old:lower[i] = old,new
            else:lower.pop(i,None)
        seams.append((x,z,y,target,gap,len(rows)))
    check(seams,'No eligible shoulder in this revision')
    for row,lower in edits.values():
        row['lower'] = [[i,*lower[i]] for i in sorted(lower)]
    return seams

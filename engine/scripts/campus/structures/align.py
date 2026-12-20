# SPDX-License-Identifier: MIT
"""Protect rigid plot shells, keeping authored height differences between wings."""
from dataclasses import dataclass

import numpy as np
import shapely as sh


@dataclass
class Claim:
    tag: str
    role: str
    faces: np.ndarray
    owner: np.ndarray
    target: np.ndarray


def shell(src):
    ix,part,h = src.frames('ground')
    # Body pieces share the source datum minus the plinth depth. Face colour
    # alone is not evidence: require a complete vertical span at the old datum.
    cand = np.isin(part['ink'][:,3],[0,1,11]) & (np.ptp(h,axis=1)>4.8)
    ix,part,h = ix[cand],part[cand],h[cand]
    xz = part['p'][:,:,[0,2]]
    row,g = src.bases.query(sh.points(xz.mean(1)),predicate='dwithin',distance=2.1)
    low = h[row].min(1)-src.original[g]
    high = h[row].max(1)-src.original[g]
    cand = (high>3)&(np.minimum(abs(low+3),abs(low+2))<.006)
    row,g = row[cand],g[cand]
    buildings = np.asarray(src.outlines)
    points = sh.points(xz[row])
    reach = sh.distance(buildings[g,None],points).max(1)
    # Don't join an overlapping neighbour just because its XY bounds intersect.
    cand = (reach<=.95)&(np.bincount(row[reach<=.95],minlength=len(h))[row]==1)
    row,g = row[cand],g[cand]
    allowed = np.zeros(len(src.plots),bool)
    notes = {}
    minimum = np.full(len(src.plots),np.nan)
    maximum = minimum.copy()
    outlines = list(src.outlines)
    edges = [p.boundary for p in outlines]
    for j in np.unique(g):
        s = row[g==j]
        coordinates = np.rint(xz[s].astype('f8')*10).astype('i4')
        lines = [np.unique(e,axis=0) for e in coordinates]
        if not all(len(e)==2 for e in lines):
            continue
        pairs,n = np.unique(np.asarray(lines),axis=0,return_counts=True)
        if len(pairs)<3 or not np.all(n==2):
            continue
        shape = src.outlines[j]
        fences = sh.union_all(sh.linestrings(pairs*.1))
        fills = sh.union_all(sh.get_parts(sh.polygonize(sh.get_parts(fences))))
        area = 0 if fills.is_empty else shape.intersection(fills).area / shape.union(fills).area
        # Some source shells have a doorway/open end. Preserve the gap, never
        # add a polygon or a collider to close it. Require exact boundary and
        # enough measured perimeter to identify these as the same plinth.
        on_edge = sh.distance(shape.boundary,sh.points(pairs.reshape(-1,2)*.1)).max()<.09
        if on_edge and .90 <= fences.length/shape.length <= 1.02:
            if fences.length < .98*shape.length:
                notes[int(j)] = '原外墙轮廓有开口。仅校正原有墙段，保留缺口。'
        elif area >= .80:
            outlines[j] = fills
        else:
            continue
        allowed[j] = True
        # Interior courtyards and junctions between authored wings also
        # carry windows. A dissolved footprint loses these true wall lines.
        edges[j] = fences
        tops = h[s].max(1)
        minimum[j], maximum[j] = tops.min(),tops.max()
    ok = allowed[g]
    row,g = row[ok],g[ok]
    return ix[row],g,h[row],minimum,maximum,outlines,edges,notes


def connected_panels(points,ink,rows):
    """Group only full shared 3-D edges with matching material.

    A shared corner, coplanarity, or close centroids never connect two parts.
    This also keeps both triangles of a pane together across WSP pages.
    """
    from scipy.sparse import coo_matrix
    from scipy.sparse.csgraph import connected_components

    xyz = np.rint(points*1000).astype('<i4').reshape(-1,3).view('V12').ravel()
    _,corner = np.unique(xyz,return_inverse=True)
    corner = corner.reshape(-1,3)
    edge = np.sort(np.stack([corner,np.roll(corner,-1,axis=1)],2),axis=2)
    color = np.broadcast_to(ink.copy().view('<u4').reshape(-1,1,1),edge.shape[:2]+(1,))
    keys = np.concatenate((edge,color),2).astype('<u4').view('V12').ravel()
    order = np.argsort(keys,kind='stable')
    same = keys[order[1:]]==keys[order[:-1]]
    a,b = order[1:][same]//3,order[:-1][same]//3
    graph = coo_matrix((np.ones(len(a),'u1'),(a,b)),shape=(len(rows),len(rows)))
    return connected_components(graph,directed=False)[1]


def attach(candidates,poles,raw,part):
    """Resolve party walls using the original repeating storey elevations.

    A protected cluster must agree on one of its original candidate owners.
    Storey templates come only from uniquely attributable panels on that host.
    """
    w,g = candidates
    one = np.bincount(w,minlength=len(raw))[w]==1
    if np.all(one):
        return w,g
    # Only an ambiguous parcel or its immediately linked geometry needs a graph.
    plots = np.unique(g[~one])
    cohort = np.unique(w[np.isin(g,plots)])
    xyz = part['p'][cohort].copy()
    xyz[:,:,1] = raw[cohort]
    groups = connected_panels(xyz,part['ink'][cohort],cohort)
    assignment = np.full(len(raw),-1,'i4')
    assignment[cohort] = groups
    omit = np.flatnonzero(assignment[w]<0)
    use = np.flatnonzero(assignment[w]>=0)
    cluster = assignment[w[use]]
    expected = np.bincount(groups)
    score = poles[use].copy()
    swatch = part['ink'].copy().view('<u4').ravel()
    for j in plots:
        positions = np.flatnonzero(g[use]==j)
        candidates = w[use[positions]]
        unique = w[one&(g==j)]
        for color in np.unique(swatch[candidates]):
            which = swatch[candidates]==color
            template = raw[unique[swatch[unique]==color]].ravel()
            if not len(template):
                continue
            ys = np.unique(template)
            probe = raw[candidates[which]]
            k = np.searchsorted(ys,probe)
            err = np.minimum(abs(ys[np.maximum(0,k-1)]-probe),abs(ys[np.minimum(len(ys)-1,k)]-probe))
            score[positions[which]] -= 1.6*np.maximum(0,1-err.max(1)/.02)
    # Each candidate must claim *every* source triangle in the cluster.
    key = cluster.astype('i8')*len(plots)+np.searchsorted(plots,g[use])
    _,rev,n = np.unique(key,return_inverse=True,return_counts=True)
    full = n[rev]==expected[cluster]
    cost = np.bincount(rev,weights=score)[rev]/n[rev]
    best = np.full(len(expected),np.inf)
    np.minimum.at(best,cluster[full],cost[full])
    chosen = full&(cost<=best[cluster]+.01)
    # Different tint does not imply a different storey. For an otherwise
    # unresolved party wall, require multiple unique panes at exactly the
    # same *pair* of original sill and head elevations on one claimant.
    # Never let a single nearby building or one shared endpoint vote.
    votes = np.zeros(len(use),bool)
    glass = part['ink'][:,3]==6
    ties = np.bincount(w[use[chosen]],minlength=len(raw))[w[use]]>1
    for j in np.unique(g[use][ties&chosen&glass[w[use]]]):
        template = raw[w[one&(g==j)&glass[w]]]
        if len(template)<4:
            continue
        check = np.flatnonzero(ties&chosen&(g[use]==j)&glass[w[use]])
        levels = np.column_stack([template.min(1),template.max(1)])
        from scipy.spatial import cKDTree
        tree = cKDTree(levels)
        t = raw[w[use[check]]]
        observed = tree.query_ball_point(np.column_stack([t.min(1),t.max(1)]),.01,
                                  p=np.inf,return_length=True)
        votes[check] = (observed>=4)&(np.ptp(t,axis=1)>.35)
    healthy = np.bincount(rev,weights=votes,minlength=len(n))[rev]==expected[cluster]
    chosen &= ~ties|healthy
    chosen &= np.bincount(w[use[chosen]],minlength=len(raw))[w[use]]==1
    selected = np.sort(np.r_[omit,use[chosen]])
    return w[selected],g[selected]


def fit_panels(src,tag,low,high,outlines,exclude):
    ix,part,raw = src.frames(tag)
    if tag=='ground':
        ok = np.isin(part['ink'][:,3],[0,2,6]) & ~np.isin(ix,exclude)
        ix,part,raw = ix[ok],part[ok],raw[ok]
    geometry = np.asarray(outlines)
    tree = sh.STRtree(geometry)
    owners,rows = [],[]
    c = part['p'][:,:,[0,2]].mean(1)
    for j in range(0,len(c),65000):
        r,g = tree.query(sh.points(c[j:j+65000]),predicate='dwithin',distance=2.2 if tag=='walls' else 1.2)
        rows.append(r+j)
        owners.append(g)
    w,g = np.concatenate(rows),np.concatenate(owners)
    y0,y1 = raw[w].min(1),raw[w].max(1)
    if tag=='ground':
        ok = (y0 > low[g]-1.13)&(y1 < high[g]+10.5)
    else:
        ok = (y0 > src.original[g]-.72)&(y1 < high[g]+5)
    w,g = w[ok],g[ok]
    # No need to compute 1M exact distances, only ambiguous parcels.
    tie = np.bincount(w,minlength=len(ix))[w]>1
    dist = np.zeros(len(w))
    dist[tie] = sh.distance(geometry[g[tie]], sh.points(c[w[tie]]))
    w,g = attach((w,g),dist,raw,part)
    return ix[w],g,raw[w]


def rigid(src, grid):
    faces,g,h,low,high,outlines,edges,notes = shell(src)
    # Lower only existing foundation bottom endpoints, using the signed terrain
    # grid (not a guessed height at the centre). Never bend upper vertices.
    p = src.faces['p'][faces]
    bottom = np.full(len(src.plots),np.inf)
    samples = max(2, int(np.ceil(np.max(np.ptp(p[:,:,[0,2]],axis=1))))+1)
    for t in np.linspace(0,1,samples):
        for i in range(3):
            point = p[:,i]*t+p[:,(i+1)%3]*(1-t)
            np.minimum.at(bottom,g,grid(point[:,0],point[:,2])-.18)
    v = h.astype('f8')+src.base[g,None]-src.original[g,None]
    skirt = (h < src.original[g,None]-1.8)&(v>bottom[g,None])
    v = np.where(skirt,bottom[g,None],v)
    claims = [Claim('ground','shell',faces,g,v)]
    stats = dict(plots=len(np.unique(g)),body=len(g),extensions=len(np.unique(g[skirt.any(1)])))
    for tag in ('ground','walls'):
        w,owners,raw = fit_panels(src,tag,low,high,edges if tag=='walls' else outlines,faces)
        y = raw.astype('f8')+src.base[owners,None]-src.original[owners,None]
        if tag=='ground':
            claims.append(Claim(tag,'roof',w,owners,y))
        else:
            glass = src.faces['ink'][w,3] == 6
            for role,sel in [('detail',~glass),('window',glass)]:
                claims.append(Claim(tag,role,w[sel],owners[sel],y[sel]))
        stats[tag] = len(w)
    return claims, notes, stats


def terrain():
    """Decode the bound support archive, including revised banks and road edges."""
    from common import sample, DEST, W, H, X, Z, STEP
    from inspection.shells import unpack
    import gzip
    h,data = unpack(gzip.decompress((DEST/'surface.bin.gz').read_bytes()))
    if (h['width'],h['height'],h['x'],h['z'],h['step']) != (W,H,X,Z,STEP):
        raise ValueError('Surface bounds and authoring frame differ')
    n = (W//STEP+1)*(H//STEP+1)
    d = np.frombuffer(data,'u1',n*2).reshape(2,n).T.copy().view('<i2').reshape(H//STEP+1,-1)
    grid = np.cumsum(d,axis=1)*.01
    return lambda x,z: sample(x,z,grid)

# SPDX-License-Identifier: MIT
"""Seat a road, its painted strips, and a later landing on one measured slope.

The triangles from each contributor use different diagonals. Matching only
vertices can leave stripes passing through the middle of a face. The signed
vertical difference of two planes is affine over their overlap, so checking
all intersection corners also covers the interior.
"""
import numpy as np
import shapely as sh
from roster import check


def weights(x,p):
    a,b,c = p.transpose(1,0,2)
    ab,ac,v = b-a,c-a,x-a
    det = ab[:,0]*ac[:,1]-ab[:,1]*ac[:,0]
    check((np.abs(det)>1.e-10).all(),'Skirts do not define ground')
    u = (v[:,0]*ac[:,1]-v[:,1]*ac[:,0])/det
    w = (v[:,1]*ab[:,0]-v[:,0]*ab[:,1])/det
    return np.stack([1.-u-w,u,w],axis=1).clip(0,1)


def contact(pos,upper,lower,reveal):
    a,b = [sh.polygons(pos[faces][:,:,[0,2]]) for faces in (upper,lower)]
    rows,cols = sh.STRtree(b).query(a,predicate='intersects')
    overlap = sh.intersection(a[rows],b[cols])
    xy,i = sh.get_coordinates(overlap,return_index=True)
    check(len(i),'Disjoint strip intersection')
    top,bottom = upper[rows[i]],lower[cols[i]]
    return (top,weights(xy,pos[top][:,:,[0,2]]),
            bottom,weights(xy,pos[bottom][:,:,[0,2]]),reveal)


def solve(pos, equations):
    # Jacobi relaxation towards the nominal paint offsets with a spring to
    # each original survey station. Shared edge corners use one variable.
    ids = np.concatenate([np.c_[a,b] for a,_,b,_,_ in equations])
    vectors = np.concatenate([np.c_[u,-w] for _,u,_,w,_ in equations])
    target = np.concatenate([np.full(len(a),v) for a,_,_,_,v in equations])
    active,indices = np.unique(ids,return_inverse=True)
    codes = indices.reshape(ids.shape)
    seed = pos[active,1]
    weight = .44
    bound = weight+2*np.bincount(codes.ravel(),weights=abs(vectors.ravel()))
    height = seed.copy()
    for _ in range(85):
        residual = target-(height[codes]*vectors).sum(1)
        delta = np.bincount(codes.ravel(),weights=(residual[:,None]*vectors).ravel())
        height += (delta+weight*(seed-height))/bound
    pos[active,1] = height


def clearance(p,match):
    a,u,b,w,_ = match
    return (p[a,1]*u).sum(1)-(p[b,1]*w).sum(1)


def separate(pos,match,above):
    # Move each trim by its own worst remaining deficit. Non-negative
    # barycentric weights guarantee no previously clear point gets worse.
    a,u,b,w,_ = match
    deficit = np.maximum(0.,.0035-clearance(pos,match))
    edits = np.zeros(len(pos))
    faces,t = (a,u) if above else (b,w)
    np.maximum.at(edits,faces,deficit[:,None]*t/(t*t).sum(1)[:,None])
    pos[:,1] += edits if above else -edits


def meet(p,base,trim,q,front,seams):
    # Merge coincident edge vertices within the same parcel. Keep the
    # independent meshes separate so either can stream or be picked first.
    a,pi = np.unique(p,axis=0,return_inverse=True)
    b,qi = np.unique(q,axis=0,return_inverse=True)
    pi,qi = pi.ravel(),qi.ravel()+len(a)
    pos = np.concatenate([a,b])
    raised = [contact(pos,pi[spec],pi[base],gap) for spec,gap in trim]
    below = [contact(pos,pi[base],qi[seams],.005),
             contact(pos,pi[base],qi[front],.013),
             contact(pos,qi[seams],qi[front],.008)]
    equations = raised+below
    solve(pos,equations)
    for pair in raised:separate(pos,pair,True)
    for pair in below:separate(pos,pair,False)
    clear = [clearance(pos,pair) for pair in equations]
    report = dict(contacts=sum(len(g) for g in clear),
                  minimum=float(min(g.min() for g in clear)),
                  maximum=float(max(g.max() for g in clear)))
    check(report['minimum']>=.003 and report['maximum']<.085,('Inspect shared road courses',report))
    p[:,1] = pos[pi,1]
    q[:,1] = pos[qi,1]
    return report

# SPDX-License-Identifier: GPL-3.0-only
"""Cut whole straight nosings in a Y-up building before draw and contact packing."""
import numpy as np


def bevel(t, edges, run=.03, drop=.02):
    """Return triangles, face parents and per-corner weights for facade.edit.

    Each edge gives both end points of the rectangular tread's upper lip and
    a 2D XZ vector towards the next, higher step. Coordinates are metres.
    The tread texture folds down over the new slant. Retain each side and
    the riser. Never change the height of a landing or extend the footprint.
    """
    t = np.asarray(t, float)
    if t.ndim != 3 or not len(t) or t.shape[1:] != (3,3) or not np.isfinite(t).all():
        raise ValueError('Invalid nosing source')
    if not (.009 <= run <= .065 and .009 <= drop <= min(.065, 1.25*run)):
        raise ValueError('Invalid nosing section')
    eps = 1e-5
    out = {}
    eye = np.eye(3)
    for a, b, direction in edges:
        a, b = np.asarray(a, float), np.asarray(b, float)
        axis = b-a
        span = np.linalg.norm(axis)
        h = np.array([direction[0], 0., direction[1]], float)
        if not np.isfinite([a,b,h]).all() or abs(axis[1])>eps or span<.1 or np.linalg.norm(h)<eps:
            raise ValueError('Missing or unlevel nosing')
        axis /= span
        h /= np.linalg.norm(h)
        if abs(axis@h)>eps:
            raise ValueError('Inconsistent uphill direction')
        distance = (t-a) @ h
        along = (t-a) @ axis
        high = abs(t[:,:,1]-a[1])<eps
        lip = (abs(distance)<eps)&high&(along>=-eps)&(along<=span+eps)
        if (lip&(along>eps)&(along<span-eps)).any():
            raise ValueError('Split the runs at intermediate lip vertices')
        seen = [0,0]
        for i in np.flatnonzero(lip.any(axis=1)):
            if i in out:
                raise ValueError('Common parent across flights')
            d = distance[i]
            if np.min(d)<-eps or np.max(t[i,:,1])>a[1]+eps:
                raise ValueError('Separate the touching landing first')
            if np.min(along[i])<-eps or np.max(along[i])>span+eps:
                raise ValueError('Face crosses the end of a nosing')
            flat = high[i].all()
            if lip[i].sum()==2:
                seen[int(flat)] += 1
            # No new cut reaches a lower corner, a landing or a trim strip.
            if (d[high[i]&~lip[i]] < run+eps).any():
                raise ValueError('Rising trim or short tread')
            if ((a[1]-t[i,:,1])[~high[i]] < drop+eps).any():
                raise ValueError('Shallow riser')
            # Cut only top edges at the retreat distance. All shared side
            # diagonals retain their existing endpoints.
            poly = []
            for k in range(3):
                j = (k+1)%3
                poly.append((eye[k], bool(lip[i,k])))
                if high[i,k] and high[i,j] and lip[i,k]!=lip[i,j]:
                    u = (run-d[k])/(d[j]-d[k])
                    poly.append(((1-u)*eye[k]+u*eye[j], None))
            polygons = [[w for w in poly if w[1] is not sign] for sign in (False,True)] if flat else [poly]
            out[i] = []
            normal = np.cross(t[i,1]-t[i,0], t[i,2]-t[i,0])
            for polygon in polygons:
                # Start at an unchanged corner on the side faces so the cut
                # is always an outer boundary, including a split side quad.
                start = 0 if flat else next(k for k,(w,_) in enumerate(polygon) if (w@t[i])[1]<a[1]-eps)
                polygon = polygon[start:]+polygon[:start]
                for j in range(1, len(polygon)-1):
                    trip = [polygon[0], polygon[j], polygon[j+1]]
                    w = np.array([r[0] for r in trip])
                    p = w @ t[i]
                    p[:,1] -= drop*np.array([r[1] is True for r in trip])
                    if np.cross(p[1]-p[0], p[2]-p[0])@normal<=0:
                        raise ValueError('Folded stair face')
                    out[i].append((p,w))
        if seen != [1,1]:
            raise ValueError('Expected one riser and one top at a full edge: '+str(seen))
    if not out:
        raise ValueError('Missing stair nosings')
    rows = [(p,i,w) for i,f in enumerate(t) for p,w in out.get(i,[(f,eye)])]
    return tuple(np.asarray(v) for v in zip(*rows,strict=True))

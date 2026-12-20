# SPDX-License-Identifier: MIT
"""Identify complete authored gallery slabs in the wall export.

The historical web importer only accepted decks over water and dropped most
upper walls. Require paired top and underside on the same host. Register
return faces and guards only where their own corners meet that gallery.
"""
from dataclasses import dataclass

import numpy as np
from scipy.spatial import cKDTree
import shapely as sh


@dataclass
class Gallery:
    top: np.ndarray
    components: np.ndarray
    counts: dict


def opposite(p,host,top,under):
    """All three XZ corners of a deck and its underside must correspond."""
    a = p[top].mean(1)-[0.,.18,0.]
    b = p[under].mean(1)
    match = cKDTree(a).sparse_distance_matrix(cKDTree(b),.012,output_type='coo_matrix')
    i,j = top[match.row],under[match.col]
    d = abs(p[i,:,None,:]-[0.,.18,0.]-p[j,None,:,:]).max(3)
    aligned = (d.min(1).max(1)<.012)&(d.min(2).max(1)<.012)&(host[i]==host[j])
    i,j = i[aligned],j[aligned]
    unique = (np.bincount(i)[i]==1)&(np.bincount(j)[j]==1)
    return i[unique],j[unique]


def galleries(p,ink,host,base):
    """The R78 palette is only one condition. Neither window strips nor
    plinths, standalone walls, narrow cornices or entry stairs are slabs.
    """
    n = np.cross(p[:,1]-p[:,0],p[:,2]-p[:,0])[:,1]
    side = np.linalg.norm(p[:,:,[0,2]]-np.roll(p[:,:,[0,2]],1,axis=1),axis=2).max(1)
    depth = abs(n)/np.maximum(side,.0001)
    height = np.ptp(p[:,:,1],axis=1)
    low = p[:,:,1].min(1)
    clear = low-base[host]>2.7
    color = ink.copy().view('<u4').ravel()
    def swatches(*codes):
        return np.isin(color,[int.from_bytes(bytes.fromhex(code),'little') for code in codes])

    slab = swatches('dfd2be')
    slab_plane = slab&clear&(height<.004)&(abs(depth-1.255)<.02)&(side>5)
    top,under = opposite(p,host,np.flatnonzero(slab_plane&(n>0)),np.flatnonzero(slab_plane&(n<0)))
    level = low[top]
    guide = sh.STRtree(sh.polygons(p[top][:,:,[0,2]]))
    parts = dict(deck=top,soffit=under)
    def attach(label,mask,y,reach=.055):
        take = np.flatnonzero(mask&clear)
        points = sh.points(p[take][:,:,[0,2]].reshape(-1,2))
        row,deck = guide.query(points,predicate='dwithin',distance=reach)
        near = take[row//3]
        ok = (host[near]==host[top[deck]])&(abs(level[deck]-y[near])<.012)
        valid = np.zeros(len(points),bool)
        valid[row[ok]] = True
        parts[label] = take[valid.reshape(-1,3).all(1)]

    # Heights come from the ungraded wall frame. Require all three corners
    # to return to a real gallery on that side, at that story and that host.
    attach('fascia',slab&(abs(height-.18)<.005),low+height)
    wall = swatches('a35238','b05941','c88e65','d8bc99','d8ceba')
    attach('divider',wall&(abs(height-2.63)<.005)&(abs(side-1.14)<.01),low)
    curb = swatches('c3bba9')
    attach('guard',curb&(abs(height-.55)<.005)&(side>2.),low-.015)
    attach('coping',curb&(height<.005)&(abs(depth-.13)<.01)&(side>2.),low-.566)
    attach('rail',swatches('4a585b')&(abs(height-.069)<.005)&(side>2.),low-.902)

    registered = np.zeros(len(p),bool)
    for rows in parts.values():
        registered[rows] = True
    support = np.zeros(len(p),bool)
    support[top] = True
    return Gallery(support,registered,{key:len(v) for key,v in parts.items()})

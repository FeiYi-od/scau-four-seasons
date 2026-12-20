# SPDX-License-Identifier: MIT
"""Huijing twin carriageway. Compile the same control sections into WSP and contacts.

Source control dimensions: d6991615 src/campus/terrain743/{decks,profiles}.py,
ways 283585449 and 653664023 in base.json. Elevations are modelling estimates.
All rows below are in Three XYZ metres, distance measured FROM the common fork.
"""
from dataclasses import dataclass
from functools import lru_cache
from hashlib import sha256

import numpy as np
import shapely as sh
from scipy.interpolate import PchipInterpolator
from scipy.spatial import cKDTree
from shapely.ops import linemerge

from common import DATUM, field, get_meshes, load, sample

WAYS = 283585449, 653664023
# Original R78 area groups, after grade splitting and pavement refinement.
# Half-open source ranges, all four materials of the TWO old deck strips only.
# 437/438 include triangulated descendants of the asphalt sides and soffits.
OLD = {
    144: (9741, ((4849,6275), (6603,9627)), '7b60a990c040c583'),
    145: (11036, ((7041,7791), (9484,11028)), 'd14e4f220bbebb17'),
    437: (858, ((0,858),), 'd87f8461ed4ab999'),
    438: (1538, ((510,1538),), '68c210f40b4e6de2'),
}
PAVEMENT, CONCRETE, FRAME, STRIPE = 0x797b77, 0xb5ad99, 0xb5bbb4, 0xe2dfa9


def legacy_mask(index, p, rgb):
    count, intervals, stamp = OLD[index]
    keep = np.zeros(len(p), bool)
    for lo, hi in intervals:
        keep[lo:hi] = True
    xyz = np.rint(p[keep].astype('f8')*100).astype('<i4')
    ink = rgb[keep,0].astype('i4') @ [65536,256,1]
    if len(p) != count or sha256(xyz.tobytes()).hexdigest()[:16] != stamp or not np.isin(
            ink, [PAVEMENT,CONCRETE,FRAME,STRIPE]).all():
        raise ValueError(f'Changed legacy Huijing source faces in ground group {index}')
    return keep


@lru_cache(maxsize=1)
def corridors():
    """Collect the old strips and neighbouring ground asphalt, NOT a bounding-box cut."""
    stale, paving = [], []
    for i, (p,rgb,k,n,_) in enumerate(get_meshes('ground')):
        if i not in OLD:
            continue
        old = legacy_mask(i,p,rgb)
        stale.append(p[old])
        q = p[(~old) & (k==5) & (n[:,2]>80)]
        paving.extend(sh.polygons(q[:,:,[0,2]]))
    if len(stale) != len(OLD):
        raise ValueError('Missing R78 ground source group')
    return np.concatenate(stale), sh.STRtree(paving)


def filter_contacts(walls, kinds):
    """Legacy contact.js keeps one edge plus height range per projected wall.

    Match all six coordinates BEFORE the arena apron blend. Quantisation noise
    in the source decode is below 0.1 mm. Match reversed edges as well.
    """
    stale, _ = corridors()
    near = np.flatnonzero((kinds==load('kinds').index('ground')) &
                          (walls.min(axis=1)>=stale.min(axis=(0,1))-.01).all(1) &
                          (walls.max(axis=1)<=stale.max(axis=(0,1))+.01).all(1))
    def edges(p, i, j):
        return np.column_stack((p[:,i,0],p[:,i,2],p[:,j,0],p[:,j,2],
                                p[:,:,1].min(1),p[:,:,1].max(1)))
    available = np.concatenate([edges(stale,i,j) for i in range(3) for j in range(3) if i!=j])
    errors, _ = cKDTree(available).query(edges(walls[near],0,2),distance_upper_bound=.0005)
    retired = near[np.isfinite(errors)]
    if len(retired) != 370:
        raise ValueError(f'Changed legacy Huijing contact set ({len(retired)})')
    keep = np.ones(len(walls),bool)
    keep[retired] = False
    return walls[keep], kinds[keep]


def combine(xz, y):
    return np.column_stack((xz[:,0],y,xz[:,1]))


def ease(t):
    s = np.clip(t,0,1)
    return s*s*(3-2*s)


def alignments():
    data = load('base')
    roads = data['roads'] + data['context_roads']
    for key in WAYS:
        pieces = [sh.LineString([(x,-y) for x,y in r['xy']]) for r in roads if r['id']==key]
        axis = linemerge(pieces)
        if key == WAYS[1]:
            axis = sh.reverse(axis)
        if axis.geom_type!='LineString' or not np.allclose(axis.coords[0],(68.905,584.782),atol=.001):
            raise ValueError(f'Changed axes at the common Huijing stop line ({key})')
        yield axis


@dataclass
class Sections:
    at: np.ndarray
    centre: np.ndarray
    right: np.ndarray
    grade: np.ndarray
    tie: np.ndarray

    def path(self, offset, dz=0.):
        xz = self.centre + self.right*offset
        y = self.grade.copy()
        # Meet the installed apron exactly across its crossfall. Fade out the
        # approach correction before the first grade control at d=9.50.
        active = self.tie>0
        if active.any():
            delta = sample(xz[active,0],584.782,field('under'))-sample(68.905,584.782,field('under'))
            y[active] += delta*self.tie[active]
        return combine(xz,y+dz)


def sections(axis, east, d):
    length = axis.length
    x0,z0 = axis.coords[0]
    # Intermediate absolute heights are in the survey datum. At the two
    # abutments use the installed lower terrain (the ENU bed was replaced).
    start = sample(x0,z0,field('under'))+.023
    end = sample(*axis.coords[-1],field('under'))+.035
    late = [67,length-139,length-81] if east else [68,114,177]
    levels = [6.316,7.15,8.17,8.78,7.70 if east else 7.62,4.62 if east else 4.63]
    y = PchipInterpolator([0,4.7,9.5,22,38,*late,length],
                          [start,start+.015,*(np.asarray(levels)-DATUM),end])(d)
    def interpolate(distance):
        return sh.get_coordinates(sh.line_interpolate_point(axis,np.clip(distance,0,length)))
    tangent = interpolate(d+1.7)-interpolate(d-1.7)
    normal = np.column_stack((tangent[:,1],-tangent[:,0]))/np.linalg.norm(tangent,axis=1)[:,None]
    # Start inside the flat approach, letting the existing road and the deck
    # meet tangentially. A raised end cap, even 2 cm, launches a fast wheel.
    y -= .048*(1-ease(d/3.8))
    # A single station and common edge at the fork. Do not offset the two
    # diverging OSM tangents independently where they share that edge.
    z = z0+d-1.9*ease((d-4)/22)
    x = 75.305+.00745*(z-592.634) if east else 62.904+.01530*(z-593.443)
    width = ease((d-3)/19)
    x = (x0+(2.8 if east else -2.8))*(1-width)+x*width
    near = np.column_stack((x,z))
    transverse = np.column_stack(((5.60+2.82*width)/8.42,np.zeros(len(d))))
    mix = ease((d-24)/11)[:,None]
    return Sections(d,near*(1-mix)+interpolate(d)*mix,transverse*(1-mix)+normal*mix,
                    y,1-ease(d/9.5))


class Bridge:
    def __init__(self):
        self.faces = []
        self.colors = []
        self.solids = []
        self.tops = []
        self.piers = []

    def panel(self, a,b,c,d, ink, contact='wall'):
        tris = np.stack((a,b,c,a,c,d),axis=1).reshape(-1,3,3)
        areas = np.linalg.norm(np.cross(tris[:,1]-tris[:,0],tris[:,2]-tris[:,0]),axis=1)
        tris = tris[areas>1e-7]
        self.faces.append(tris)
        self.colors.append(np.full(len(tris),ink,'i4'))
        if contact=='wall':
            self.solids.append(tris)
        if contact=='deck':
            self.tops.append(tris)

    def strip(self,a,b,ink,mode):
        self.panel(a[:-1],a[1:],b[1:],b[:-1],ink,mode)

    def beam(self,a,b,base,top,ink,cap=None,walk=False,sides=True):
        # One top, no coplanar double layers between wearing course and slab.
        A,B = a+[0,top,0],b+[0,top,0]
        C,D = a+[0,base,0],b+[0,base,0]
        self.strip(A,B,cap or ink,'deck' if walk else 'wall')
        self.strip(D,C,ink,'wall')
        if sides:
            self.strip(C,A,ink,'wall')
            self.strip(B,D,ink,'wall')
        self.panel(C[:1],D[:1],B[:1],A[:1],ink)
        self.panel(A[-1:],B[-1:],D[-1:],C[-1:],ink)

    def posts(self, centres,normals,width,length,height,ink):
        u = normals*width*.5
        v = np.column_stack((-normals[:,1],normals[:,0]))*length*.5
        a,b,c,d = [combine(centres[:,[0,2]]+shift,centres[:,1]) for shift in (-u-v,-u+v,u+v,u-v)]
        h = np.zeros_like(a)
        h[:,1] = height
        self.panel(a+h,b+h,c+h,d+h,ink)
        self.panel(d,c,b,a,ink)
        for r,s in ((a,b),(b,c),(c,d),(d,a)):
            self.panel(r,s,s+h,r+h,ink)

    def geometry(self):
        p = np.concatenate(self.faces).astype('f4')
        colors = np.concatenate(self.colors)
        rgb = ((colors[:,None] >> [16,8,0]) & 255).astype('u1')
        normal = np.cross(p[:,1]-p[:,0],p[:,2]-p[:,0])
        normal /= np.maximum(1e-9,np.linalg.norm(normal,axis=1)[:,None])
        kind = np.where(colors==PAVEMENT,5,0).astype('u1')
        return p,np.broadcast_to(rgb[:,None,:],p.shape),kind,np.int8(normal[:,[0,2,1]]*127),np.ones(len(p),bool)

    def contacts(self):
        return np.concatenate(self.tops).astype('f4'),np.concatenate(self.solids).astype('f4')


@lru_cache(maxsize=1)
def build():
    bridge = Bridge()
    _,pavement = corridors()
    stems = []
    for east,axis in enumerate(alignments()):
        length = axis.length
        d = np.r_[np.arange(0,24,.5),24.,np.arange(25,length-1),length]
        d = np.unique(np.r_[d,10.6,23.86,length-10.6])
        route = sections(axis,east,d)
        left,right = route.path(-4.21),route.path(4.21)
        bridge.beam(left,right,-1.07,0,CONCRETE,PAVEMENT,True)
        stems.append((left if east else right)[d<=23.86])
        active = (d>=10.6)&(d<=length-10.6)
        for side in (-1,1):
            # Longitudinal concrete verge and the two actual open rails.
            for width,lo,hi,color in [(.41,-1.052,.165,CONCRETE),(.16,.9,1.032,FRAME),(.104,.52,.608,FRAME)]:
                a,b = [route.path(4.02*side+shift)[active] for shift in (-width/2,width/2)]
                bridge.beam(a,b,lo,hi,color,walk=color==CONCRETE)
            edge = [route.path(3.72*side+shift,.012)[active] for shift in (-.041,.041)]
            bridge.strip(*edge,STRIPE,None)
            supports = np.arange(1.62,length-1,2.55)
            supports = supports[(supports>10.6)&(supports<length-10.6)]
            stands = sections(axis,east,length-supports if east else supports)
            bridge.posts(stands.path(4.02*side,.14),stands.right,.146,.146,.875,FRAME)
        a,b = [route.path(offset,.012) for offset in (-.057,.057)]
        midpoint = (d[1:]+d[:-1])*.5
        on = (midpoint>=3.25)&((length-midpoint if east else midpoint)%7.4<3.25)
        bridge.panel(a[:-1][on],a[1:][on],b[1:][on],b[:-1][on],STRIPE,None)
        # The source spaces piers from the survey way start, reversed on the
        # eastern width. Use actual lower asphalt footprints for clearances.
        stations = np.arange(13,length-6,24.6)
        piers = sections(axis,east,length-stations if east else stations)
        u = piers.centre
        base = sample(u[:,0],u[:,1],field('under'))-.83
        top = piers.grade-1.58
        ok = (top>base+.85)&(pavement.query_nearest(sh.points(u),return_distance=True,all_matches=False)[1]>1.3)
        n = piers.right[ok]
        bridge.posts(combine(u[ok],base[ok]),n,8.42*.27,1.83,(top-base)[ok],CONCRETE)
        bridge.posts(combine(u[ok],top[ok]-.12),n,8.42*.75,2.32,.67,CONCRETE)
        bridge.piers.extend(u[ok].tolist())
    # The median is intentionally open past d=23.86. Seat its tapered nose
    # on the same shared station vertices as the two neighbouring decks.
    a,b = stems
    active = (d[d<=23.86]>=3.)
    bridge.beam(a[active],b[active],-1.18,.117,CONCRETE,walk=True)
    return bridge

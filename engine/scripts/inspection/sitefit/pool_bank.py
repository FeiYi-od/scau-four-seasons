# SPDX-License-Identifier: MIT
"""Conform the bank outside the replacement pool to the actual collision grid.

The sunken former pool survives as disconnected flat ground triangles. Their
old edges are metres below the adjacent pavement. Split at the *same* survey
diagonals as Surface.height. Retain the surveyed steep drop, the inside of
the pool, and source IDs. No extra mesh, colliders or runtime location test.
"""
from pathlib import Path
from functools import lru_cache
import numpy as np
import shapely as sh

from section import read
from project_roads import check, ease
from roster import unpack
from seam_lattice import odd_parts

BLOCKS = {('2950f329a51f6197',15),('b0295ee984dfe8dd',11),*(('63a978b7546dacd5',n) for n in (3,5,6,9))}
# Stop behind the surviving retaining wall and under the new footpath
# where the grade turns west toward the sports courts.
BANDS = [(-1437.3,-135.8,-1367.68,-131.75),(-1371.8,-194.5,-1367.68,-133.05),
         (-1437.3,-132.4,-1430.5,-130.66),(-1437.3,-131.4,-1433.42,-121.9)]
ZONE = sh.union_all([sh.box(*r) for r in BANDS])
MATERIAL = {(153,183,97,4),(181,173,153,0),(121,123,119,5)}
PITCH = .001


def area(a):
    return np.cross(a[1]-a[0],a[2]-a[0])[1]


def tessellate(poly):
    # A deterministic fan per convex intersection. An input edge and its
    # reversed neighbour must use the same integer lattice in both frames.
    for cell in sh.get_parts(poly):
        if cell.area<1.e-9:continue
        pts = np.array(sh.orient_polygons(cell,exterior_cw=True).exterior.coords[:-1])
        # Western shoulder spans 1 and 2 mm fragments. Round *both*
        # owners directly to the coarser lattice, including the height.
        units = np.where(pts[:,0:1]<-1423,2,1)
        pts = np.rint(np.round(pts/(PITCH*units),5)).astype('i8')*units
        for i in range(1,len(pts)-1):
            tri = pts[[0,i,i+1]]
            u,v = tri[1:]-tri[0]
            sign = u[1]*v[0]-v[1]*u[0]
            if sign>0:yield tri*PITCH


class Grid:
    def __init__(self,s):
        self.s = s
        self.h = h = s.meta['frame']
        check(h['cell']==2 and h['x']%2==0 and h['z']%2==0,'Unexpected grade grid')
        self.heights = np.fromfile(s.path/'survey.i16','<i2').astype(float)
        bed = unpack(Path('public/campus/roadbed.bin.gz'))[0]['roadbed']
        stride = 4*(h['cols']-1)+1
        for i,_ in bed.get('refine',[]):
            x = h['x']+(i%stride)/2
            z = h['z']+(i//stride)/2
            check(not ZONE.covers(sh.Point(x,z)), 'Sub-metre grade requires a new survey')
        self.wet = np.fromfile(s.path/'water.u8','u1')

    @lru_cache(None)
    def level(self,x,z):
        h = self.h
        u,v = (x-h['x'])/2,(z-h['z'])/2
        count = h['cols']
        k = int(v)*count+int(u)
        check(not int(self.wet[k>>3])&(1<<(k&7)),'Do not grade across water')
        u,v = u%1,v%1
        a,b,c,d = self.heights[[k,k+1,k+count,k+count+1]]
        return (a+(b-a)*u+(c-a)*v+max(0.,u+v-1.)*(a-b-c+d))*.01

    @lru_cache(None)
    def sample(self,x,z):
        # Stop at the replacement fence. Fade back to untouched geometry
        # on outer edges shared with the next group. The new asphalt has
        # its own 66 mm reveal, so the shoulder ends *under* its edge.
        inside = max(min(x-left,right-x,z-top,bottom-z) for left,top,right,bottom in BANDS)
        return ease(inside/.18),self.level(x,z)-.019

    @staticmethod
    @lru_cache(None)
    def lattice(x,z):
        a,b,c,d = (x,z),(x+2,z),(x,z+2),(x+2,z+2)
        cells = (sh.Polygon([a,b,c]),sh.Polygon([b,c,d]))
        # Contain the blend back to the old panels on the fence side of
        # each edge. Respect the survey diagonal inside every sub-cell.
        lines = [(0,-1371.24),(1,-134.74),(0,-1367.90)]
        if x<=-1428:
            lines.extend([(0,-1437.0),(0,-1433.62),(0,-1430.78),
                          (1,-130.9),(1,-122.18)])
        for axis,line in lines:
            if axis==0 and x<line<x+2:
                split = sh.box(x,z,line,z+2),sh.box(line,z,x+2,z+2)
            elif axis==1 and z<line<z+2:
                split = sh.box(x,z,x+2,line),sh.box(x,line,x+2,z+2)
            else:continue
            cells = tuple(p for cell in cells for half in split if (p:=cell.intersection(half)).area>0)
        return cells

    def cut(self,poly,source=None):
        x0,z0,x1,z1 = poly.bounds
        if source is not None:
            plane = np.linalg.solve(np.c_[source[:,0],source[:,2],np.ones(3)],source[:,1])
        result = []
        for x in range(int(np.floor(x0/2))*2,int(np.ceil(x1/2))*2,2):
            for z in range(int(np.floor(z0/2))*2,int(np.ceil(z1/2))*2,2):
                for grid in self.lattice(x,z):
                    for tri in tessellate(poly.intersection(grid)):
                        p=[]
                        for u,v in tri:
                            weight,h = self.sample(float(u),float(v))
                            if weight<1 and source is not None:
                                old = plane[0]*u+plane[1]*v+plane[2]
                                h = old+(h-old)*weight
                            pitch = .002 if u<-1423 else PITCH
                            p.append([u,round(h/pitch)*pitch,v])
                        result.append(np.array(p))
        check(result,'Empty bank cell')
        return result


def conform(s,chunks):
    grid = Grid(s)
    frames = read(s.path/'fragment-frames.json')['frames']
    assigned = {(page,chunk,r[0]) for (page,chunk),b in chunks.items() for r in b['panels']}
    shapes,coords,selected = {},{},{}
    for si,(page,chunk,band,*rest) in enumerate(s.scene):
        if (page,chunk) not in BLOCKS:continue
        check(not band and frames[si][4] in (.0005,PITCH,.002),'Changed bank resolution')
        for row in s.tris[s.si==si]:
            ink = tuple(row['ink'])
            if ink not in MATERIAL:continue
            p = row['p'].astype(float)
            p = np.rint((p-frames[si][1:4])/frames[si][4])*frames[si][4]+frames[si][1:4]
            tri = sh.Polygon(p[:,[0,2]].round(3))
            if not tri.intersects(ZONE):continue
            key = page,chunk,int(row['face'])
            check(key not in shapes and area(p)>0,'Re-triangulated bank')
            shapes[key] = tri
            if key in assigned:continue
            coords[key] = p
            selected[key] = (si,ink)
    check({k[:2] for k in selected}==BLOCKS,'Incomplete bank capture')
    surface = sh.union_all(list(shapes.values()))
    check(abs(surface.area-sum(p.area for p in shapes.values()))<.00001,'Mixed contact layers')
    gaps = ZONE-surface
    check(12.19<gaps.area<12.191,('Recheck the surveyed holes',gaps.area))
    parts = {k:grid.cut(shapes[k],coords[k]) for k in selected}
    for hole in sh.get_parts(gaps):
        # Do not extend a distant parent into one of the narrow slivers.
        # Every child is assigned to the closest adjacent ground panel.
        for triangle in sh.get_parts(sh.constrained_delaunay_triangles(hole)):
            centre = triangle.centroid
            owner = min(selected,key=lambda k:(shapes[k].distance(centre),k))
            check(shapes[owner].distance(centre)<.6,'Unowned bank edge')
            parts[owner].extend(grid.cut(triangle))
    compiled = []
    for (page,chunk,face),(si,ink) in selected.items():
        record = chunks.setdefault((page,chunk),dict(page=page,chunk=chunk,frame=frames[si],
                                                     covers=[],marks=[],panels=[],coats=[]))
        _,*origin,scale = frames[si]
        key = (page,chunk,face)
        before = np.rint((coords[key]-origin)/scale).astype('i8')
        after = [np.rint((t-origin)/scale).astype('i8') for t in parts[key]]
        odd_parts(after,[0]*len(after))
        check(len(after)<=97 and np.max(np.abs(after))<32767 and all(area(q)>0 for q in after),
              ('Invalid slope subdivision',key,len(after)))
        positions = np.asarray(after)*scale+origin
        compiled.extend(positions)
        # The apron of the earlier, wider lane is no longer level. Reuse
        # the adjoining bank's turf only below the active carriageway.
        if ink==(181,173,153,0):
            u,v = (positions[:,1:]-positions[:,:1]).transpose(1,0,2)
            normals = np.cross(u,v)
            slope = np.hypot(normals[:,0],normals[:,2])>normals[:,1]
            steep = slope & sh.contains_xy(ZONE,positions[:,:,0].mean(1),positions[:,:,2].mean(1))
            if steep.any():record['coats'].append([face,*np.where(steep,4,0).tolist()])
        record['panels'].append([face,*before.ravel().tolist(),*map(int,ink),*np.ravel(after).tolist()])
    cells = sh.polygons(np.array(compiled)[:,:,[0,2]].round(4))
    joined = sh.union_all([*cells,*(shapes[k] for k in assigned if k in shapes)])
    missed = (ZONE-joined).area
    crossed = sh.area(cells).sum()+sum(shapes[k].area for k in assigned if k in shapes)-joined.area
    print('Bank',len(parts),'parents,',len(compiled),'triangles,',gaps.area,'->',missed,'m² uncovered,',crossed,'m² overlap')
    check(max(missed,crossed)<.002,'Regrade the bank intersections')

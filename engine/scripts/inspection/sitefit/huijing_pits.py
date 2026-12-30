# SPDX-License-Identifier: MIT
"""Reconcile the TS-011 paver cut-outs with their granite frames.

The original plaza.py accepted whole cells on a 24 x 42 bilinear grid by
testing their centres. Wide cells can therefore clear the stone on one side
and cover a trunk on the other. The signed plaza mesh and the frames are
still identical to the earlier TS-011 export. Only adjust the adjoining
corners of the original 130 mm slabs. The load-bearing meshes stay intact.

From engine/ pass the fixed.json from survey.ts. --out writes a new recipe,
otherwise require a byte match with the installed one.
"""
import argparse
import gzip
from pathlib import Path

import numpy as np
import shapely as sh
from scipy.spatial import cKDTree

from fixed import Model, read, require
from parcel_grades import digest, encode

OUT = Path('src/view/grounds/huijingPits.json')
SHA = 'c99a335ac3f283a8db1d889b48a03b9c2a1ad21584fa55365cf7e5b94cf4c628'
BLEND = 'c3e55c5f3a05d4189e53c008d2f974e46a1c9a9eadd670c416101b3322674e56'
STONE = 'huijinggate.stone'
FLOOR = 'taishan-huijinggate.625845c2dd0e9c7b8495'
FRAME = 'taishan-huijinggate.13a7754a751143242e88'
ISLAND = 'taishan-huijinggate.20aa3531a50d76ab1939'
# TS-011 config.py EXISTING_TREES_WORLD after Blender XY -> engine X,-Z.
# These are the authored sockets, not a request to plant or move trees.
CENTRES = [(962380,651383),(981905,655434),(962179,660080),(961977,668778),
           (971898,673856),(961776,677476),(976608,680806),(973360,685842),
           (984120,686316),(970761,693858),(961373,694871),(990140,700133),
           (961160,703586),(973852,704547),(967226,708974),(986645,709559)]


def apply_huijing(part, edits):
    """Apply the same signed local-space rows as the client; preserve indices."""
    require(edits['sha256']==part.resource.row['sha256']==SHA and
            edits['asset']==part.resource.key=='huijinggate' and
            edits['part']==part.node['name']==STONE and not part.repeated and
            edits['vertices']==len(part.local) and edits['triangles']==len(part.index),
            'Wrong plaza primitive')
    rows = np.asarray(edits['rows'],dtype=np.int64)
    idx = rows[:,0]
    require(rows.shape[1]==9 and 0<=idx[0] and idx[-1]<len(part.local) and np.all(np.diff(idx)>0)
            and abs(part.local[idx]*1e6-rows[:,1:4]).max()<=.501, 'Changed tree-pit corner')
    uv = part.attrib('TEXCOORD_0').copy()
    part.local[idx] = (rows[:,4:7]*1e-6).astype('<f4')
    uv[idx] = rows[:,7:]*1e-6
    return uv


def faces(part,key):
    (start,n), = [(a,n) for a,n,k in part.spans if k==key]
    return np.arange(start,start+n)


def tops(t):
    return np.cross(t[:,1]-t[:,0],t[:,2]-t[:,0])[:,1]>1e-6


def footprint(t):
    return sh.union_all(sh.polygons(t[:,:,::2]),grid_size=.001)


def verify_export(row, part, source):
    # Compare against the earlier published export. Keep even side/bottom
    # vertices — their duplicates share positions but use different UV axes.
    path = Path('tests/fixtures/ten/huijinggate.glb.gz')
    raw = path.read_bytes()
    old = Model({**row,'asset':'ts011','path':'../'+str(path),'sha256':digest(raw),
                 'bytes':len(raw),'rawBytes':len(gzip.decompress(raw))})
    before, = [p for p in old.parts() if p.node['name']==STONE]
    for key in (FLOOR,FRAME,ISLAND):
        require(part.resource.objects[key]['sha256']==BLEND and np.array_equal(
            before.positions()[before.index[faces(before,key)]],source[faces(part,key)]),
            'TS-011 geometry changed')


def frame_height(xz, cap, inset=.09):
    """Interpolate at the middle of the original 180 mm granite rim.
    TS-011 plaza.py seats the rim at +150 mm and the paver at +60 mm.
    """
    for tri in cap:
        uv = np.linalg.solve((tri[1:,::2]-tri[0,::2]).T,xz-tri[0,::2])
        if min(*uv,1-uv.sum())>=-1e-8:
            return tri[0,1]+uv@(tri[1:,1]-tri[0,1]) - inset
    raise ValueError('Tree socket outside its granite frame')


def corners(holes, centre, xz):
    ring = min(holes,key=lambda h:sh.Point(centre).distance(h))
    pts = np.array(ring.exterior.coords[:-1])
    # One socket joins the elliptical island. It has three exposed sides
    # and no independent interior ring. Leave the opening onto the island.
    if ring.area>8:
        require(np.allclose(centre,[971.898,673.856],rtol=0,atol=.001) and 255<ring.area<256,
                'Unexpected shared island')
        pts = pts[np.linalg.norm(pts-centre,axis=1)<1.75]
    distance,indices = cKDTree(xz).query(pts)
    old = np.unique(np.round(xz[indices],4),axis=0)
    require(distance.max()<.002 and len(old) in (4,6) and np.max(abs(old-centre))<1.85,
            'Changed plaza grid')
    for side,lane in enumerate(np.split(old,2)):
        for start,z in zip(lane[np.argsort(lane[:,1])],np.linspace(-1,1,len(lane)),strict=True):
            yield start, centre+1.03*np.array([2*side-1,z])


def fit_island(xyz, out, triangles, caps, seat):
    """Use the TS-011 granite itself as the seat for the sloped slabs."""
    ring = sh.union_all(sh.polygons(caps[:,:,::2]))
    outline = sh.Polygon(ring.exterior)
    lo,hi = np.reshape(outline.bounds,(2,2))
    centre = (lo+hi)*.5
    # plaza.py builds 48 chords with a 240 mm rim on the original ellipse.
    require(len(caps)==96 and np.allclose(centre,[980,668.5],atol=.0001,rtol=0)
            and np.allclose((hi-lo)*.5,[7.932,10.732],atol=.0001,rtol=0),
            'Changed island source')
    top = out[triangles][:,:,::2]
    surface = sh.union_all(sh.polygons(top))
    hole, = [h for h in surface.interiors if sh.Polygon(h).contains(sh.Point(centre))]
    knots = np.asarray(hole.coords[:-1])
    distances, ids = cKDTree(knots).query(top)
    boundary = distances<.001
    # Preserve the six corners already fitted to the shared tree opening.
    near, idx = cKDTree(top.reshape(-1,2)).query(knots)
    vertex = triangles.ravel()[idx]
    fixed = np.any(xyz[vertex]!=out[vertex],axis=1)
    require(len(knots)==48 and near.max()<.001 and fixed.sum()==6, 'Changed island cut-out')

    # Average adjacent directions in the ellipse's unit circle. This also
    # separates the two grid corners on nearly identical rays at the west.
    u = (knots-centre)/((hi-lo)*.5)
    u /= np.linalg.norm(u,axis=1)[:,None]
    directions = u+np.roll(u,-1,axis=0)+np.roll(u,1,axis=0)
    # Six triangles turn an entire grid corner along the rim. Their three
    # knots would invert on a convex arc. Stagger the seam within the stone
    # and verify these triangles finish entirely underneath the granite.
    under = (boundary & ~fixed[ids]).all(1)
    groups = ids[under]
    require(len(groups)==6, 'Changed island corner triangles')
    offsets = np.full(len(knots),.09)
    offsets[groups] = .035
    for group in groups:
        middle, = [i for i in group if (i-1)%len(knots) in group and (i+1)%len(knots) in group]
        offsets[middle] = .20
    rails = {d:outline.buffer(-d,join_style='mitre').exterior for d in np.unique(offsets)}
    for i in np.flatnonzero(~fixed):
        ray = sh.LineString([centre,centre+directions[i]*(hi-lo)*.5])
        point = ray & rails[offsets[i]]
        seat(knots[i],np.array(point.coords[0]),caps,.105)
    return ring, under


def bake(fixed):
    row, = [r for r in fixed['files'] if r['asset']=='huijinggate']
    require(row['sha256']==SHA and row['origins']==[[971.5258,-6.7142,683.2775]], 'New gate asset')
    part, = [p for p in Model(row).parts() if p.node['name']==STONE]
    xyz = part.positions()
    source = xyz[part.index]
    verify_export(row,part,source)
    slabs = faces(part,FLOOR)
    vertices = np.unique(part.index[slabs])
    upper = slabs[tops(source[slabs])]
    caps = source[faces(part,FRAME)]
    caps = caps[tops(caps)]
    rims = sorted(sh.get_parts(footprint(caps)),key=lambda r:r.centroid.y)
    holes = [sh.Polygon(h) for h in footprint(source[upper]).interiors]
    island = source[faces(part,ISLAND)]
    island = island[tops(island)]
    ellipse = footprint(island)
    outside = sh.Polygon(ellipse.exterior)
    out = xyz.copy()

    def seat(old,new,triangles,inset):
        ids = vertices[np.linalg.norm(xyz[vertices][:,::2]-old,axis=1)<.002]
        y = xyz[ids,1]
        require(abs(np.ptp(y)-.13)<.0001 and np.array_equal(out[ids],xyz[ids]), 'Changed slab')
        out[np.ix_(ids,[0,2])] = new
        out[ids,1] = frame_height(new,triangles,inset)+(y-y.max())

    for (x,z),rim in zip(CENTRES,rims,strict=True):
        centre = np.array([x,z])*.001
        require(np.max(abs(rim.centroid.coords[0]-centre))<.0006 and
                abs(rim.area-(2.24**2-1.88**2))<1e-5, 'Tree-frame anchor changed')
        cap = caps[np.linalg.norm(caps.mean(1)[:,::2]-centre,axis=1)<1.7]
        for old,new in corners(holes,centre,xyz[vertices][:,::2]):
            seat(old,new,cap,.09)

    # The fifth frame joins a 240 mm curved kerb. Two neighbouring
    # tile corners must land under the actual arc.
    # Move one internal joint by two rim widths to keep both paving
    # triangles well conditioned. Neither granite source is edited.
    x,z = np.array(CENTRES[4])*.001
    bx = x+1.10
    bz = (outside.buffer(-.09,join_style='mitre') &
          sh.LineString([(bx,z-2),(bx,z+2)])).bounds[3]
    gz = z-2.826
    gx = (outside.buffer(-.12,join_style='mitre') &
          sh.LineString([(x,gz),(x+3,gz)])).bounds[0]
    seat((974.532,674.458),np.array([bx,bz]),island,.105)
    seat((973.086,671.030),np.array([gx,gz]),island,.105)
    seat((973.012,675.927),np.array([973.372,675.927]),source[upper],0.)

    curve, under = fit_island(xyz,out,part.index[upper],island,seat)
    ids = np.flatnonzero(np.any(xyz!=out,axis=1))
    require(not np.isin(part.index[len(slabs):],ids).any(), 'Shared non-plaza vertices')
    # The TS-011 export uses planar UVs at 0.62 repeat/m. Retain the
    # projection axis of each side, lower and upper duplicate independently.
    uv = part.attrib('TEXCOORD_0')[ids]
    axes = np.abs(uv[:,:,None]-.62*xyz[ids,None,:]).argmin(2)
    projected = np.take_along_axis(xyz[ids],axes,axis=1)
    require(np.max(abs(uv-.62*projected))<.0001, 'Changed paver UV layout')
    after = uv+.62*(np.take_along_axis(out[ids],axes,axis=1)-projected)
    rows = np.rint(np.c_[part.local[ids],out[ids]-part.matrix[1][0],after]*1e6).astype(int)
    edits = dict(asset='huijinggate',sha256=SHA,part=STONE,vertices=len(xyz),triangles=len(part.index),
                 source=FLOOR,frame=FRAME,blend=BLEND,rows=np.c_[ids,rows].tolist())
    apply_huijing(part,edits)
    active = part.positions()[part.index[upper]]
    n = np.cross(active[:,1]-active[:,0],active[:,2]-active[:,0])
    require(np.all(n[~under,1]>.6) and np.all(n[under,1]>.18) and
            np.all(sh.covered_by(sh.polygons(active[under,:,::2]),curve)) and
            np.max(np.linalg.norm(n[:,::2],axis=1)/n[:,1])<.09,
            'Folded or steep paver')
    # Do not independently quantise the final edges. Intersecting two
    # rounded versions can create a spurious hairline on a slanted seam.
    paved = sh.union_all(sh.polygons(active[:,:,::2]))
    lawn = sh.Polygon(curve.interiors[0])
    boundary = sh.Polygon(curve.exterior)
    band = boundary.buffer(1)-boundary-sh.Polygon(rims[4].exterior)-sh.Polygon(rims[6].exterior)
    require((paved&lawn).area<1e-7 and (band-paved).area<1e-7, 'Open or buried island edge')
    for i,rim in enumerate(rims):
        inside = sh.Polygon(rim.interiors[0])
        require((inside&paved).area<1e-7, 'Covered root')
        outer = sh.Polygon(rim.exterior)
        around = outer.buffer(.15,join_style='mitre')-outer
        if i==4:
            # The aperture terminates at the authors' curved granite edge.
            require((around&paved&sh.Polygon(ellipse.interiors[0])).area<1e-6, 'Paver on island')
            around -= outside
        require((around-paved).area<1e-6, f'Open tree-pit edge {i}')
    print(len(rims),'frames,',len(ids),'moved corners,',len(part.index),'unchanged face addresses')
    return encode(edits)+b'\n'


if __name__=='__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('fixed',type=Path)
    parser.add_argument('--out',type=Path)
    args = parser.parse_args()
    data = bake(read(args.fixed))
    if args.out:
        with args.out.open('xb') as f:f.write(data)
    else:
        require(OUT.read_bytes()==data, 'Regenerate the tree-pit rows')

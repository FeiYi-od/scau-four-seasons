# SPDX-License-Identifier: MIT
"""Fit exposed WSP turf to two installed Blender pavements.

From engine/ run survey.ts fixed.json and capture.ts scene 534 420 1162
758 2 --source-road. Pass the containing folder here. The compiler checks
the original post-fit source, never a previous panel's output. Use --out
for a new roadSurfaces.json. By default compare the installed bytes.
"""
import argparse
from collections import Counter
from pathlib import Path

import numpy as np
import shapely as sh
from scipy.spatial import Delaunay

from fixed import Model, read, require
from parcel_grades import digest, encode
from roster import unpack

ROADS = Path('src/view/roadSurfaces.json')
# Blender source object, installed placement layer, GLB. No selection by
# mesh bounds, material name or approximate distance to a road centreline.
FLOORS = {
    'eastapproach': ('taishan-eastapproach.2ad3d8fa31950ded632b', 'eastapproach',
                     'cd9f40c1829aa73e97ac9cd0ccb89781734647a41075cbddf6e7743d0b3808a7'),
    'huijinggate': ('taishan-huijinggate.625845c2dd0e9c7b8495', 'taishan',
                    'c99a335ac3f283a8db1d889b48a03b9c2a1ad21584fa55365cf7e5b94cf4c628'),
}
# WSP page, fragment index, original face numbers and SHA-256 of the local
# frame, fragment offset, source IDs, swatches and quantised positions.
PARCELS = {
    'eastapproach': ('eastapproach', '852603757.0', [
        ('1788d937ae56a7fd', 8, [212, 222, 224, 229],
         '3b993126f46b1cb9d25334638c2b26d33ea9b9843ab0ea70b3a5ce6570746333'),
        ('1788d937ae56a7fd', 11, [33, 246, 253, 266, 268],
         '56f1f05af992e14d1eca3dd829fa338941e67b626a1999ae6584eba8c2897b6e'),
        ('928831d579b90848', 10, [1, 13],
         '0f4c884a64f57f0d5bcc617ffc26631630e93a18733e7ac8d84a7e3b162af005'),
        ('928831d579b90848', 11, [144, 147, 175, 178],
         '92112b17aed1db7ff171ae59d0952a1de2ba8acd173f9ad411128e7e035a1db7'),
        ('928831d579b90848', 17, [2, 4, 9, 11, 23, 42],
         '8bb5961fb80d750ec5d2f4f715557758e54cb5ca4ebad526fe146b668f6b0966'),
        ('48a86ba74b82e287', 4, [0, 2, 67, 74, 90, 92],
         'edd07d774eca523843ac0e5d083574279212f2d2fab376da882e1efc287be66d'),
    ]),
    'huijing-parking': ('huijinggate', '853584755.0', [
        ('ebaa24b3cd0f89a1', 7, [37, 40, 56, 57, 126, 129, 130, 133, 138, 141],
         'ac829802ba2cc503d85233006f812335cfbc0cee016bf12f4060abed4680ef2b'),
    ]),
    'huijing-square': ('huijinggate', '693481407.0', [
        ('ebaa24b3cd0f89a1', 8, [22, 27, 29, 214, 217, 219, 224],
         '170341947c805229f0868adb5b1ffd1e49a91bc2032538ad00b9bd1d9e6465ae'),
    ]),
}


def paving(fixed, asset, pits=None):
    source, _, sha = FLOORS[asset]
    row, = [r for r in fixed['files'] if r['asset']==asset]
    site, = [r for r in fixed['sites'] if r['asset']==asset]
    require(site['digest']==row['sha256']==sha and site['yaw']==0 and not site.get('turn')
            and row['origins']==[site['p']] and row['owners']==[site['owner']], 'Changed street placement')
    parts = []
    for p in Model(row).parts():
        if pits and p.node['name']==pits['part']:
            from huijing_pits import apply_huijing
            apply_huijing(p,pits)
        for start, count, key in p.spans:
            if key!=source:continue
            require(not p.repeated, 'Instanced walk')
            parts.append(p.positions()[p.index[start:start+count]])
    t = np.concatenate(parts)
    n = np.cross(t[:,1]-t[:,0],t[:,2]-t[:,0])
    return t[n[:,1]>.85*np.linalg.norm(n,axis=1)]


def overlaps(deck, turf):
    """The difference of two planes is affine. Check all vertices of each
    positive-area intersection, including crossings without a corner inside.
    """
    def heights(tris, idx):
        tri = tris[idx]
        uv = np.einsum('ni,nij->nj', xz-tri[:,0,::2], np.linalg.inv(tri[:,1:,::2]-tri[:,:1,::2]))
        w = np.c_[1-uv.sum(1),uv]
        return w, (w*tri[:,:,1]).sum(1)

    a,b = sh.polygons(deck[:,:,::2]),sh.polygons(turf[:,:,::2])
    i,j = sh.STRtree(a).query(b,predicate='intersects')
    cells = sh.intersection(b[i],a[j])
    keep = sh.area(cells)>1e-10
    xz,k = sh.get_coordinates(cells[keep],return_index=True)
    owner = i[keep][k]
    weights, grass = heights(turf,owner)
    return owner,weights,grass-heights(deck,j[keep][k])[1]


def sides(mesh):
    return Counter(tuple(sorted((tuple(a),tuple(b)))) for t in mesh
                   for a,b in zip(t,np.roll(t,1,axis=0),strict=True))


def face_order(cells, approved=None):
    """Qhull may rotate a face or visit neighbours in a different order.

    Only accept the recorded stream if every oriented face is present with
    the same multiplicity. A flipped edge or winding is a topology change.
    """
    def cycles(rows):
        return sorted(min((a,b,c),(b,c,a),(c,a,b)) for a,b,c in rows)

    actual = cycles(cells.tolist())
    if approved is None:
        return np.asarray(actual, dtype=np.intp)
    require(cycles(approved)==actual, 'Changed verge topology')
    return np.asarray(approved, dtype=np.intp)


def fit(source, origin, q, paving, order=None):
    i,_,gap = overlaps(paving,source*q+origin)
    require(len(np.unique(i[gap>1e-6]))==len(source), 'Unconfirmed pavement overlap')
    edges = sides(source)
    rim = {k for k,n in edges.items() if n==1}
    fixed = {v for edge in rim for v in edge}
    # Only an internal edge shared by TWO affected parents can split.
    # Keep the full outer contour byte-identical. Where an entire fan is
    # exposed, move its common centre once instead of adding any vertices.
    mesh, owners = [], []
    for i,t in enumerate(source):
        points = list(t)
        for a,b in zip(t,np.roll(t,1,axis=0),strict=True):
            pair = tuple(sorted((tuple(a),tuple(b))))
            if edges[pair]==2 and all(v in fixed for v in pair):
                points.extend(((7*a+b)/8,(a+7*b)/8))
        pts = np.array(points)
        if len(pts)>3:
            cells = Delaunay(pts[:,::2]*[1,-1]).simplices
            cells = face_order(cells, order[i] if order else None)
            pts = np.rint(pts).astype(int)[cells]
        else:
            pts = t[None]
        require(len(pts)%2==1, 'Unpaired subdivision')
        mesh.extend(pts)
        owners.extend([i]*len(pts))

    xyz, keys = np.unique(np.reshape(mesh,(-1,3)),axis=0,return_inverse=True)
    idx = keys.reshape(-1,3)
    owner, w, diff = overlaps(paving,xyz[idx]*q+origin)
    # Distribute the minimum lowering over free controls. Taper the added
    # 12 mm of underlap to zero at the shared, already buried outer edge.
    movable = np.array([tuple(v) not in fixed for v in xyz])
    weights = w.clip(0,1)*movable[idx[owner]]
    norm = np.linalg.norm(weights,axis=1)
    need = diff+np.minimum(.012,.036*norm)
    take = need>1.e-7
    require(np.all(norm[take]>1e-5), 'Exposed external border')
    drop = np.zeros(len(xyz))
    np.maximum.at(drop,idx[owner[take]],weights[take]*(need[take]/norm[take]**2)[:,None])
    xyz[:,1] -= np.ceil(drop/q).astype(int)
    out = xyz[idx]
    faces = out*q+origin
    normal = np.cross(faces[:,1]-faces[:,0],faces[:,2]-faces[:,0])
    result = sides(out)
    require(max(result.values())==2 and {k for k,n in result.items() if n==1}==rim
            and drop.max()<.22 and abs(out).max()<32768
            and np.all(np.linalg.norm(normal[:,::2],axis=1)<.70*normal[:,1])
            and overlaps(paving,faces)[2].max()<-.0002, 'Unsafe pavement subdivision')
    return out, np.array(owners)


def parcel(e, frames, top, page, chunk, faces, sha):
    i, = [i for i,r in enumerate(e.scene) if r[:3]==[page,chunk,0]]
    frame = frames[i]
    _,x,y,z,q = frame
    origin = np.array([x,y,z])
    rows = e.tris[(e.si==i)&np.isin(e.tris['face'],faces)]
    require(rows['face'].tolist()==faces and np.isin(rows['ink'][:,3],[4,9]).all(), 'Changed grass faces')
    source = np.rint((rows['p'].astype(float)-origin)/q).astype(int)
    colours = rows['ink'].tolist()
    require(digest(encode([frame,e.scene[i][3],faces,colours,source.tolist()]))==sha, 'Stale road frame')
    order = read(Path(__file__).with_suffix('.faces.json'))
    mesh, owners = fit(source,origin,q,top,[order.get(f'{page}:{chunk}:{f}') for f in faces])
    panels = [[face,*source[j].ravel().tolist(),*colours[j],*mesh[owners==j].ravel().tolist()]
              for j,face in enumerate(faces)]
    print(page,chunk,len(faces),'parents,',len(mesh)-len(faces),'additional triangles')
    return dict(page=page,chunk=chunk,frame=frame,covers=[],marks=[],panels=panels)


def supports(e, asset, top):
    # The road grade alone misses the first two square metres at the end
    # of the approach. Match each tile to its actual physical floor.
    kind = 'eastapproach-walk' if asset=='eastapproach' else 'taishan-huijinggate-floor'
    for x,y,z in top.mean(1):
        ix,ys = e.solid.ray(x,z)
        require(any(e.physics[e.ci[i]][2]==kind and e.physics[e.ci[i]][3] and abs(h-y)<.0051
                    for i,h in zip(ix,ys,strict=True)), 'Missing signed paving support')


def bake(folder):
    from section import Section
    fixed, e = read(folder/'fixed.json'), Section(folder/'scene')
    meta = read(e.path/'fragment-frames.json')
    atlas = read('content/campus/atlas.json')
    geometry = atlas['geometry']['sha256']
    require(meta['native'] and geometry==fixed['geometry']==e.meta['geometry']==meta['geometry']
            and atlas['layers']==e.meta['layers'], 'Recapture the installed --source-road scene')
    hashes = {r['path']:r['sha256'] for r in atlas['layers']}
    data = read(ROADS)
    rows = [r for r in data['parcels'] if r['id'] not in PARCELS]
    occupied = {(r['page'],r['chunk']) for group in rows for r in group['chunks']}
    floors = {a:paving(fixed,a) for a in FLOORS}
    for asset,top in floors.items():
        supports(e,asset,top)
    for name,(asset,way,records) in PARCELS.items():
        _,layer,sha = FLOORS[asset]
        deps = {f'campus/{k}.bin.gz':hashes[f'campus/{k}.bin.gz'] for k in ('roadbed','sitefit',layer)}
        path = Path('public')/f'campus/{layer}.bin.gz'
        placed, = [r for r in unpack(path)[0]['placements'] if r['asset']==asset]
        require(placed['sha256']==sha and digest(path.read_bytes())==hashes[str(path.relative_to('public'))],
                'Stale road owner')
        chunks = [parcel(e,meta['frames'],floors[asset],*r) for r in records]
        for c in chunks:
            key = c['page'],c['chunk']
            require(key not in occupied, 'Already owned road block')
            occupied.add(key)
        rows.append(dict(id=name,way=way,geometry=geometry,layers=deps,chunks=chunks))
    data['parcels'] = rows
    return encode(data)+b'\n'


if __name__=='__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('folder',type=Path)
    parser.add_argument('--out',type=Path)
    args = parser.parse_args()
    payload = bake(args.folder)
    if args.out:
        with args.out.open('xb') as f:f.write(payload)
    else:
        require(payload==ROADS.read_bytes(), 'Regenerate the eastern verges')

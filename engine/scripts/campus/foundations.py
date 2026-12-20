# SPDX-License-Identifier: MIT
"""Bring the site cuts' visible bed and retaining faces into the contact atlas.

The R78 site-nav packet describes slabs, stair flights and wall ribbons.
The terrain handoff is drawn separately in site-base, by shores() in the
source packer. Its bed is also the floor of several genuine sunken yards.
Read those exact faces. Never infer a closed wall from a site boundary.
"""
from common import *
from shapely import polygons, union_all, contains_xy
import argparse


def foundation_faces(openings):
    sites = [s for s in load('walk')['sites'] if not s.get('existing')]
    heights = np.array([world(s, [0, 0, min(f[0] for f in s['floors'])-.12])[1] for s in sites])
    masks = union_all([polygons([[x,z] for x,y,z in (world(s,[*p,0]) for p in ring)])
                       for s in sites for ring in s['terrain']])
    walls, beds = [], []
    for p, rgb, kind, _, _ in get_meshes('site-base'):
        # Semantic paint swatches in the pinned source. Cross-check against
        # both surveyed slab datums AND projection before accepting the batch.
        for swatch, selected in [([149,144,129],walls), ([156,150,133],beds)]:
            cut = p[(kind==0) & (rgb==swatch).all(axis=(1,2))]
            if not len(cut):
                continue
            if np.max(np.min(abs(cut[:,:,1].min(axis=1)[:,None] - heights),axis=1)) > .004:
                raise ValueError('Unexpected foundation datum, inspect the source pack')
            projected = np.cross(cut[:,1]-cut[:,0],cut[:,2]-cut[:,0])[:,1]
            if selected is walls:
                if np.any(abs(projected)>.0001):
                    raise ValueError('Expected vertical retaining faces')
            elif np.any(np.ptp(cut[:,:,1],axis=1)>.002):
                raise ValueError('Expected horizontal foundation beds')
            selected.append(cut)
    bed, wall = np.concatenate(beds), np.concatenate(walls)
    footprint = union_all(polygons(bed[:,:,[0,2]]))
    if masks.symmetric_difference(footprint).area > masks.area*.0001:
        raise ValueError('Base geometry disagrees with terrain cuts')
    # A terrain cut is widened where the final stair treads would otherwise
    # be buried. Trim the original skirt under that same flight. Record the
    # exact moves for the visual decoder, without retessellating the campus.
    joins=[]
    for shape, cap in openings:
        selected = contains_xy(shape.buffer(.025),wall[:,:,0],wall[:,:,2]) & (wall[:,:,1] > cap)
        for x,y,z in np.unique(wall[selected],axis=0):
            joins.append([round(float(v),5) for v in (x,y,z,cap)])
        wall[:,:,1][selected]=cap
    return {'footing':bed, 'retaining':wall},joins


def update(write=False):
    # A targeted rebake leaves existing tiles, tyre heights, trees, fixture
    # revisions and author-edited data byte-identical after decompression.
    from surface import contact_pages, site_polygons
    atlas_path = SOURCE/'atlas.json'
    atlas = json.loads(atlas_path.read_text())
    target = DEST/'surface.bin.gz'
    current = target.read_bytes()
    if atlas['contact']['sha256'] != hashlib.sha256(current).hexdigest() or atlas['contact']['bytes'] != len(current):
        raise ValueError('Contact file does not match its atlas')
    raw = gzip.decompress(current)
    n = struct.unpack('<I',raw[:4])[0]
    header = json.loads(raw[4:4+n])
    if sum(row[3] for row in header['pages']) != atlas['triangles']:
        raise ValueError('Incorrect contact count')
    data = bytearray(raw[4+n:])
    openings=[]
    site_polygons(openings)
    foundations, joins=foundation_faces(openings)
    if 'joins' in header and header['joins']!=joins:raise ValueError('Aperture profile changed')
    header['joins']=joins
    for kind, faces in foundations.items():
        expected = list(contact_pages(kind,faces))
        rows = [row for row in header['pages'] if row[2]==kind]
        if rows:
            offset=len(data)-sum(r[3]*18 for r in header['pages'])
            chunks=[]
            for row in header['pages']:
                end=offset+row[3]*18
                if row[2]==kind:chunks.append((row,data[offset:end]))
                offset=end
            if chunks!=expected:
                raise ValueError(f'Conflicting {kind} contacts. Reconcile source revision before baking.')
        else:
            if not write:
                raise ValueError(f'Missing {kind} contacts. Use --write to append them.')
            for row,block in expected:
                header['pages'].append(row)
                data.extend(block)
        print(kind,len(faces),'source faces,',sum(row[3] for row,_ in expected),'contacts')
    patched=binary(header,bytes(data))
    if patched!=raw:
        if not write:raise ValueError('Non-canonical contact header')
        atlas['contact']=store(target,zipped(patched))
        atlas['triangles']=sum(row[3] for row in header['pages'])
        atlas_path.write_text(json.dumps(atlas,ensure_ascii=False,indent=2,sort_keys=True)+'\n')
    print(atlas['contact'])


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--write', action='store_true')
    update(parser.parse_args().write)

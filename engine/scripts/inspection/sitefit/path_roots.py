# SPDX-License-Identifier: MIT
"""Bake signed, ground-level GLB road footprints for the grass pass.

Supply the survey.ts fixed.json + capture.ts scene/ directory. Use only
the signed Huashan road strips and the two verified eastern pavements.
Never infer a footprint from a model's rectangular bounds.
Use --contours NEW.json for a fresh set of clearance rings from the
survey. Review changed outlines before replacing path_roots.contours.json.
"""
from pathlib import Path
import argparse

import numpy as np
import shapely as sh

from fixed import Model, read
from east_verges import FLOORS, paving
from grade_models import apply_grade, mounted_grades
from parcel_grades import Grade, digest, encode
from roster import check, unpack

ATLAS = Path('content/campus/atlas.json')
OUT = Path('src/view/botany/pathRoots.json')
PUB = Path('public')
APRON = .182
STRIPS = ((32,36,38),(114,98,79))  # asphalt, footpath in linear RGB bytes

# road_mesh._lake_court is split between two source parcels. Its full-width
# courses and _observatory_apron's paving and side returns exclude inlays
# and the vertical skirts below the finished surface.
COURT = ((147,136,121),)
FORECOURTS = {'hslake-road_mesh-0': COURT, 'hslane-road_mesh-0': COURT,
              'hseast-road_mesh-0': ((100,91,77),(104,96,83),(115,106,92))}

# huashan_entries.walk_meshes emits five bands in three colours.
# squares() blends adjacent paving tiles across some triangles. Reject
# seams, paint, isolated detailing and side skirts as footprint sources.
ENTRIES = ((105,78,58),(97,35,23),(161,136,107),
           (142,136,128),(146,139,128),(149,142,133),(154,142,124),(163,149,130))


def panels(part, changes=None, *, court=False):
    name=part.node['name']
    if court:
        palette=FORECOURTS.get(name)
        if not palette:return
    elif '-road_mesh-' in name:
        palette=STRIPS
    elif name.endswith('-entries-mesh'):
        palette=ENTRIES
    else:
        return
    # Use the mounted walk at the downhill junction. The old pavers were
    # over 60 cm above grade and would fail the ground-level footprint test.
    if changes and (court or name.endswith('-entries-mesh')):
        apply_grade(part,changes,part.resource.row['sha256'])
    check(not part.repeated,'Survey instanced road strips separately')
    ink = np.rint(part.attrib('COLOR_0')[:,:3]*255).astype('i2')
    mask = np.logical_or.reduce([(ink==c).all(1) for c in palette])
    faces = part.index[mask[part.index].all(1)]
    if not len(faces):
        return
    p = part.positions()[faces]
    a,b,c = p.transpose(1,0,2)
    return p[np.cross(b-a,c-a)[:,1]>1.e-5]


def outline(p, height, *, contours=None, record=None):
    # A ramp, underpass or flyover can be above real grass. Only project
    # triangles which are on the measured soil, not merely above its XZ.
    v = np.concatenate((p, p.mean(1,keepdims=True)),axis=1).reshape(-1,3)
    dy = (v[:,1]-height(v)).reshape(-1,4)
    keep = (dy.min(1)>-.091)&(dy.max(1)<.25)
    return pavement_stencil(p[keep], contours=contours, record=record)


def source_key(planes):
    # Independent of triangle order and cyclic vertex order. Use the same
    # millimetre grid as the overlay. Elevation has already selected the
    # panels touching the soil.
    mm = np.rint(planes*1000).astype(np.int64).tolist()
    return digest(encode(sorted(sorted(face) for face in mm)))


def rings(region):
    """Editable integer XZ rings. The first ring of each polygon is its shell."""
    return [[np.rint(np.asarray(r.coords)[:-1]*1000).astype(np.int64).tolist()
             for r in (p.exterior, *p.interiors)]
            for p in sh.get_parts(sh.normalize(region))]


def restore(rows):
    parts = []
    for polygon in rows:
        shell, *holes = [np.asarray(ring)/1000 for ring in polygon]
        parts.append(sh.Polygon(shell, holes))
    region = sh.MultiPolygon(parts)
    check(region.is_valid and not region.is_empty, 'Invalid verge contours')
    return sh.set_precision(region,.001)


def clearance(planes, top, contours=None, record=None):
    # A sub-millimetre change near the 4 mm simplify threshold can close a
    # narrow gap. Check a signed mask against the *unsimplified pavement*,
    # never against a second platform's approximation of that gap.
    key = source_key(planes) if contours is not None or record is not None else None
    if record is None and contours is not None and key in contours:
        region = restore(contours[key])
        check(region.covers(top) and region.boundary.distance(top) >= APRON,
              'Recheck verge contours '+key)
        return region

    # Unseen or edited roads, and explicit --contours surveys, author the
    # whole footprint, including any islands, from the new GLB.
    region = sh.set_precision(top.simplify(.003).buffer(APRON+.018,quad_segs=3).simplify(.004),.001)
    if record is not None:
        record[key] = rings(region)
    return region


def pavement_stencil(p, *, contours=None, record=None):
    planes = p[:,:,[0,2]]
    if not len(planes):return sh.Polygon(), None
    # Import order can change after joining two Blender collections. Use
    # the same ring starts and diagonals when their geometry did not.
    shapes = sh.normalize(sh.polygons(planes))
    order = np.argsort(sh.to_wkb(shapes,byte_order=1))
    top = sh.normalize(sh.union_all(shapes[order],grid_size=.001))
    if top.is_empty:return top, None
    # Resolve root clearance before simplifying. A blade may lean across a
    # kerb. Preserve islands and holes, including narrow planted medians.
    region = clearance(planes, top, contours, record)
    pieces = sh.get_parts(sh.constrained_delaunay_triangles(sh.normalize(region)))
    # Exact integer millimetres give adjacent triangles identical edges.
    triangles = sorted(sorted((round(x*1000),round(z*1000)) for x,z in tri.exterior.coords[:-1])
                       for tri in pieces)
    packed = np.asarray(triangles)
    restored = sh.coverage_union_all(sh.polygons(packed*.001))
    check(restored.is_valid and abs(restored.area-region.area)<1.e-4
          and sh.set_precision(restored,.001).equals(region),'Lost an island')
    check(top.buffer(APRON,quad_segs=8).difference(restored).area<1.e-5,'Narrow root mask')
    check(restored.difference(top.buffer(APRON+.03,quad_segs=8)).area<1.e-5,'Overgrown root mask')
    verts, idx = np.unique(packed.reshape(-1,2),axis=0,return_inverse=True)
    origin = verts.min(0)
    return top, dict(origin=origin.tolist(), points=(verts-origin).ravel().tolist(), indices=idx.ravel().tolist())


def live_grade(folder):
    atlas = read(ATLAS)
    fixed = read(folder/'fixed.json')
    scene = read(folder/'scene/capture.json')
    check(atlas['geometry']['sha256']==fixed['geometry']==scene['geometry'] and
          atlas['contact']['sha256']==fixed['contact']==scene['contact'] and
          atlas['layers']==scene['layers'],'Stale terrain survey')
    layers = {a['path']:a['sha256'] for a in atlas['layers']}
    road, fit = [PUB/f'campus/{key}.bin.gz' for key in ('roadbed','sitefit')]
    for path in (road,fit):
        check(digest(path.read_bytes())==layers[str(path.relative_to(PUB))],'Stale backing layer')
    placements = []
    for path,sha in layers.items():
        if PUB/path in (road,fit):
            continue
        check(digest((PUB/path).read_bytes())==sha,'Stale parcel layer '+path)
        for item in unpack(PUB/path)[0].get('placements',[]):
            placements.extend(item.get('grid',[]))
    grid = Grade(PUB/atlas['contact']['path'],road,unpack(fit)[0]['fit'],placements)
    # The live coarse grid also contains authored placements and ramp edits.
    grid.base = np.fromfile(folder/'scene/survey.i16','<i2')
    check(len(grid.base)==len(grid.delta),'Incomplete assembled height grid')
    return fixed,grid,layers


def bake(folder, *, record=None):
    contours = read(Path(__file__).with_suffix('.contours.json')) if record is None else None
    fixed,grid,layers = live_grade(folder)
    grades = mounted_grades(read(ATLAS)['layers'],Path('.'))
    files = {r['asset']:r for r in fixed['files']}
    sites = {r['asset']:r for r in fixed['sites']}
    groups, courts = [], []
    total = area = 0
    for source in read('content/authoring/huashan/index.json')['sites']:
        key = source['asset']
        site = sites[key]
        row = files[key]
        check(site['region'] and site['yaw']==0 and
              site['digest']==row['sha256']==source['glbSHA256'] and
              row['origins']==[site['p']]==[[0,0,0]], 'New placement for '+key)
        model = Model(row)
        changes = grades.get(key,{})
        blocks = [p for part in model.parts()
                  if (p:=panels(part,changes.get(part.node['name']))) is not None and len(p)]
        # Keep stone masks separate. Regrading the co-packed original
        # streets would remove valid root exclusions on unrelated bends.
        stones = [p for part in model.parts() if part.node['name'] in FORECOURTS
                  if (p:=panels(part,changes.get(part.node['name']),court=True)) is not None and len(p)]
        for patches,target in ((blocks,groups),(stones,courts)):
            if not patches:continue
            p = np.concatenate(patches)
            top, stencil = outline(p,grid.grade, contours=contours, record=record)
            if not stencil:continue
            total += len(p)
            area += top.area
            target.append(dict(site=site['id'],asset=key,sha256=row['sha256'],**stencil))
    # east_verges checks every tile against the matching support, including
    # the end of the red walk where the coarse ground grid rises above it.
    for key in FLOORS:
        if key not in sites:continue
        site = sites[key]
        pits = read('src/view/grounds/huijingPits.json') if key=='huijinggate' else None
        p = paving(fixed,key,pits)
        top, stencil = pavement_stencil(p, contours=contours, record=record)
        check(stencil and site['region'],'Missing ground pavement '+key)
        total += len(p)
        area += top.area
        groups.append(dict(site=site['id'],asset=key,sha256=site['digest'],**stencil))
    groups.extend(courts)
    check(groups,'Mark the new road materials in the exporter')
    print(len(groups),'signed masks,',total,'input faces,',round(area,1),'m² before clearance (sum per asset),',
          sum(len(g['indices'])//3 for g in groups),'mask faces')
    return encode(dict(inset=APRON, roadbed=layers['campus/roadbed.bin.gz'],
                       fit=layers['campus/sitefit.bin.gz'], groups=groups))+b'\n'


if __name__=='__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('survey',type=Path)
    output = parser.add_mutually_exclusive_group()
    output.add_argument('--out',type=Path)
    output.add_argument('--contours',type=Path)
    args = parser.parse_args()
    record = {} if args.contours else None
    data = bake(args.survey, record=record)
    if args.contours:
        with args.contours.open('xb') as f:
            rows = [encode(k)+b': '+encode(v) for k,v in sorted(record.items())]
            f.write(b'{\n  '+b',\n  '.join(rows)+b'\n}\n')
    elif args.out:
        with args.out.open('xb') as f:f.write(data)
    else:
        check(OUT.read_bytes()==data,'Regenerate the changed path footprints with --out')

# SPDX-License-Identifier: MIT
"""Trace road paint and access covers. Read-only, no projection or map write path."""
from argparse import ArgumentParser
from collections import Counter, defaultdict
from typing import NamedTuple
import csv
import gzip
import json
from pathlib import Path

import numpy as np
import shapely as sh
from scipy.spatial import cKDTree

import common
from gate_apron import barycentric, footprint, mm
from gate_fit import FINE, REV, contacts, fragments, read, sha, signed_scene, unpack, verify
from huijing_span import build, legacy_mask, OLD, STRIPE
from inspection.shells import scene_frames, source_frames


# Only these inks are exclusive to the decoded families. Relief bars, lamps,
# railings and metal castings share other colours and require full provenance.
ZIJING = 0xe1dec2
STREET = (0xd1cfbd, 0xd7a633, 0x514c42, 0x272424)
EXCLUSIVE = (STRIPE, ZIJING, *STREET)
HS = (0x2b2e31, 0xaeb3b6, 0x35353a)
XY = (0x453e38, 0x656963, 0xa29c93, 0x685d53, 0x2a2623)
UPSTREAM = {
    'src/campus/addons/build_zijing.py':'f70679b5932b938e',
    'src/campus/terrain743/decks.py':'988120eb9ca832a5',
    'src/campus/landscape.py':'c2c53fed88955c15',
    'src/seasons/street12.py':'8858c0b30c527127',
    'src/districts/huashan/dorm_12_13/architecture.py':'4c9620859a738edc',
    'models/xiyuan/plan.js':'45497a42c66ddcf7',
    'models/xiyuan/upper.js':'a47e5112429a6690',
    'web/source/web/src/grade.js':'83b0ffe830b25663',
    'web/source/web/src/pavement.js':'713f9494385d6040',
    'models/xiyuan/detail.js':'2281025313c3b9a6',
}
DECODED = {'ground.raw':'90a72cf9c63565ca','urban_near.raw':'40d91bbe29faf67c',
           'fine.raw':FINE,'site-xy.raw':'3dbfbbceff0a8e05','site-hs.raw':'5ae404e6458f9686',
           'site-base.raw':'5761733ae320fbcd','groups.json':'eb4513988e412e89',
           'height.f32':'e63d980d3105579a','under.f32':'6afe91c54e6beff8',
           'walk.json':'5f45aced741d6c64','base.json':'e7cb9e67b1cc8791',
           'unassembled/ground.raw':'8a80a0c6a43371b3','unassembled/urban_near.raw':'9f840cb296847136',
           'unassembled/groups.json':'c8b878c1d0682f67'}


def stamps(root, pins):
    result = {}
    for name, stamp in pins.items():
        result[name] = sha((root / name).read_bytes())
        verify(result[name].startswith(stamp), 'Review changed source ' + name)
    return result


def covers():
    sites = {s['id']:s for s in common.load('walk')['sites']}
    # architecture.py:4672–4695,4731–4747. Z is not scaled in the site transform.
    hs = [(27,12.6),(29,11.4),(54,12.65),(57.4,11.6),(60,12.9),(39,3.7),(26.9,2.5),(26.2,4.1)]
    points = [common.world(sites['hs'],(*xy,-3.87)) for xy in hs]
    # plan.js:16–20,60–83. The jamb is 5.15 m back from D along the rotated
    # survey line, then upper.js:139 and detail.js:100 share the same centre.
    v = np.array([[216.,7.],[-7.,216.]]) @ [-391.,360.]
    v /= np.linalg.norm(v)
    xy = [62.64,37.2] - 13*v - 1.72*np.array([v[1],-v[0]])
    return np.array([*points,common.world(sites['xy'],(*xy,0.))])


def color(rgb):
    return rgb[:,0].astype('i4') @ [65536,256,1]


def district_faces(p, ink, tag, centres):
    xy = tag == 'site-xy'
    ids = np.flatnonzero(np.isin(ink, XY if xy else HS))
    for j, point in enumerate(centres):
        if xy != (j==8):
            continue
        d = p[ids] - point
        near = (np.linalg.norm(d[:,:,[0,2]],axis=2).max(1) < (.38 if xy else .31))
        near &= np.abs(d[:,:,1]).max(1)<.05
        for i in ids[near]:
            yield i, 'xy' if xy else f'hs{j+1}'


def sources(centres):
    """Replay the compiler grade before quantisation; retain absolute and local face numbers."""
    points, inks, refs = [], [], []
    for tag in ('ground','urban_near','fine','site-base','site-hs','site-xy'):
        at = 0
        for group, (p, rgb, kind, *_) in enumerate(common.get_meshes(tag)):
            ink = color(rgb)
            if tag.startswith('site'):
                role = dict(district_faces(p, ink, tag, centres))
            else:
                if tag=='fine':
                    mask = np.isin(ink, STREET)
                    # Fifteen retaining ribs per casting. Other 262d2e objects
                    # elsewhere in the stream do not identify an access cover.
                    idx = np.arange(at,at+len(p))
                    span = ((idx>=503165)&(idx<503421))|((idx>=583868)&(idx<583956))
                    mask |= (ink==0x262d2e)&span
                else:
                    mask = (ink==STRIPE)|(ink==ZIJING)
                    if tag=='ground' and group in OLD:
                        mask &= ~legacy_mask(group,p,rgb)
                role = {i:'zijing' if ink[i]==ZIJING else tag for i in np.flatnonzero(mask)}
            if role:
                ids = np.array(sorted(role))
                verify((kind[ids]==0).all(),'Changed surface type')
                v = common.adjust(p[ids])
                if tag=='ground':
                    within = common.inside(v[:,:,0],v[:,:,2])
                    v[:,:,1][within] = np.minimum(v[:,:,1][within],-.108)
                points.append(v)
                inks.append(ink[ids])
                refs.extend((tag,group,int(i),int(at+i),role[i]) for i in ids)
            at += len(p)
    p, rgb, *_ = build().geometry()
    ids = np.flatnonzero(color(rgb)==STRIPE)
    points.append(p[ids])
    inks.append(color(rgb)[ids])
    refs.extend(('huijing_span',0,int(i),int(i),'huijing') for i in ids)
    return np.concatenate(points), np.concatenate(inks), refs


def scene(atlas, selected):
    blob = signed_scene(Path('public/campus'),atlas['geometry'])
    header, _ = unpack(blob)
    pages = {tuple(row[:3]):row[-1] for row in header['pages']}
    q, origins, step, colors, refs = [], [], [], [], []
    asphalt, faces, count = [], [], 0
    for name, v, o, h, rgb, kind in scene_frames(blob):
        count += len(v)
        if kind[0]>=70:
            continue
        ink = color(rgb)
        layer, x, z, chunk = map(int,name.split('/'))
        page = pages[(layer,x,z)]
        mask = (kind==0) & np.isin(ink,selected)
        if mask.any():
            q.append(v[mask])
            colors.append(ink[mask])
            origins.append(np.broadcast_to(o,(int(mask.sum()),3)))
            step.append(np.full(int(mask.sum()),h[0]))
            refs.extend((page,chunk,int(i)) for i in np.flatnonzero(mask))
        road = (kind==5)&np.isin(ink,[0x797b77,0x727575])
        if road.any():
            asphalt.append(v[road]*h+o)
            faces.extend((page,chunk,int(i)) for i in np.flatnonzero(road))
    marks = tuple(map(np.concatenate,[q,origins,step,colors]))
    return (*marks,refs),np.concatenate(asphalt),faces,count


def bind(source, marks):
    v, ink, refs = source
    q, origin, step, colors, compiled = marks
    p = q*step[:,None,None]+origin[:,None,:]
    # The KD tree only prunes. Keep exact signed Int16s, original winding,
    # material and colour and require uniqueness in both directions.
    tree = cKDTree(v.mean(1))
    possible = tree.query_ball_point(p.mean(1),step*.9+1.e-4,return_sorted=True)
    i = np.repeat(np.arange(len(p)),np.fromiter(map(len,possible),int))
    j = np.array([k for row in possible for k in row],int)
    expected = np.rint((v[j]-origin[i,None,:].astype('f4'))/step[i,None,None].astype('f4'))
    ok = (expected==q[i]).all((1,2)) & (ink[j]==colors[i])
    i, j = i[ok], j[ok]
    verify(len(i)==len(set(i))==len(set(j)), 'Ambiguous WSP address')
    verify(np.isin(colors[i],EXCLUSIVE).sum()==np.isin(colors,EXCLUSIVE).sum(),
           'Unmatched road ink in the signed scene')
    order = np.argsort(j)
    i, j = i[order], j[order]
    return p[i], v[j], [refs[k] for k in j], [compiled[k] for k in i]


def columns(tris, names, points):
    """Height and address of every intersecting triangle, including lower layers."""
    a = tris[:,0]
    u, v = tris[:,1]-a, tris[:,2]-a
    det = u[:,0]*v[:,2]-u[:,2]*v[:,0]
    visible = np.flatnonzero(abs(det)>1.e-8)
    polys = sh.polygons(tris[visible][:,:,[0,2]])
    tree = sh.STRtree(polys)
    i, j = tree.query(sh.points(points[:,[0,2]]),predicate='intersects')
    j = visible[j]
    d = points[i]-a[j]
    s = (d[:,0]*v[j,2]-d[:,2]*v[j,0])/det[j]
    t = (d[:,2]*u[j,0]-d[:,0]*u[j,2])/det[j]
    y = a[j,1]+s*u[j,1]+t*v[j,1]
    layers = [[] for _ in points]
    for idx, height, face in zip(i,y,j):
        layers[idx].append((round(float((points[idx,1]-height)*1000),3),*names[face]))
    return [sorted(row) for row in layers],tree,visible


def supports(atlas):
    data = Path('public/campus/surface.bin.gz').read_bytes()
    verify(sha(data)==atlas['contact']['sha256'],'Unexpected support archive')
    h, blob = unpack(gzip.decompress(data))
    nx, nz = h['width']//h['step'], h['height']//h['step']
    n = (nx+1)*(nz+1)
    cursor = 2*n+(n+7)//8+(nx*nz+7)//8+12*h['trees']
    levels, names = [], []
    for x,z,key,count,*_ in h['pages']:
        if key in ('deck','floor','land','footing'):
            q = np.frombuffer(blob,'u1',18*count,cursor).reshape(18,count).T.copy()
            p = q.view('<i2').reshape(count,3,3)*.01+[x*h['tile'],0,z*h['tile']]
            levels.append(p)
            names.extend((key,x,z,i) for i in range(count))
        cursor += 18*count
    verify(cursor==len(blob),'Unexpected support layout')
    return np.concatenate(levels),names


def stages(survey, examples):
    """Vertical witnesses share XZ, even when an assembly pass retessellates a face."""
    points = np.array([row['xyz'] for row in examples])
    for key, folder in [('before',survey/'unassembled'),('graded',survey)]:
        selected, refs = [], []
        for tag in ('ground','urban_near'):
            for group, q, origin, step, rgb, kind in source_frames(folder,tag):
                # Reconstruct the Float32 mesh stage. Use the unrounded frame
                # ordinates, not the future page origin or terrain blend.
                centre = origin+[0,6.13,0]
                p = q*step.astype('f4')+centre.astype('f4')
                p[:,:,1] -= 6.13
                lo, hi = p.min((0,1)), p.max((0,1))
                inside = (points[:,[0,2]]>=lo[[0,2]])&(points[:,[0,2]]<=hi[[0,2]])
                if not inside.all(1).any():
                    continue
                ink = color(rgb)
                mask = ((kind==5)&(ink==0x797b77))|((kind==0)&(ink==STRIPE))
                ids = np.flatnonzero(mask)
                selected.append(p[ids])
                refs.extend((tag,int(group),int(i),int(kind[i])) for i in ids)
        hits, _, _ = columns(np.concatenate(selected).astype(float),refs,points)
        for row, column in zip(examples,hits):
            # Distances from the final WSP paint. A smaller mark distance
            # than a road distance means the paint is vertically above it.
            road = [d for d, *_, kind in column if kind==5]
            line = [d for d, *_, kind in column if kind==0]
            row[key] = dict(hits=column)
            if line and road:
                row[key]['topDifferenceMM'] = round(min(road)-min(line),3)


class Pavement(NamedTuple):
    road: np.ndarray
    tree: sh.STRtree
    ids: np.ndarray
    addresses: list
    hits: list


def components(q, indices):
    # Require a complete shared source edge, not a close corner or a shared
    # colour. Different source quantisers can split one dash into fragments.
    edges = defaultdict(list)
    for i in indices:
        vertices = list(map(tuple,q[i]))
        for j in range(3):
            edges[tuple(sorted((vertices[j-1],vertices[j])))].append(i)
    neighbours = defaultdict(set)
    for owners in edges.values():
        for i in owners:
            neighbours[i].update(owners)
    pending = set(indices)
    for first in indices:
        if first not in pending:
            continue
        stack, group = [first], []
        while stack:
            i = stack.pop()
            if i in pending:
                pending.remove(i)
                group.append(i)
                stack.extend(neighbours[i])
        yield sorted(group)


def crossing(archive, area, lo, hi, own):
    """Other opaque surfaces beside the proposed footprint; return addresses, never delete."""
    near = area.buffer(.008)
    x,z,u,v = near.bounds
    result = []
    for (page,chunk), triangles, colors, *_ in fragments(archive,np.array([x,lo,z]),np.array([u,hi,v])):
        relevant = (triangles.max(1)>=[x,lo,z]).all(1) & (triangles.min(1)<=[u,hi,v]).all(1)
        for i in np.flatnonzero(relevant):
            addr = (page,chunk,int(i))
            if addr in own:
                continue
            tri = triangles[i]
            if sh.MultiPoint(tri[:,[0,2]]).convex_hull.intersects(near):
                result.append((*addr,int(colors[i,21]),bytes(colors[i,18:21]).hex()))
    return result


def inspect(archive, t, dry, asphalt, extra, addresses, report):
    """More expensive pass only on whole groups, with a disparity at every centroid."""
    road, tree, ids, support, _ = asphalt
    area = footprint(t)
    if area.is_empty:
        return 'collapsed'
    # Small convex hulls. Test each edge normal, including exactly axial
    # strips where some GEOS versions divide by zero in oriented_envelope.
    hull = sh.get_coordinates(area.convex_hull)
    edges = np.diff(hull,axis=0)
    axes = edges / np.linalg.norm(edges,axis=1)[:,None]
    along = np.ptp(hull @ axes.T,axis=0)
    across = np.ptp(hull @ (axes[:,::-1]*[-1,1]).T,axis=0)
    best = np.argmin(along*across)
    sides = (along[best],across[best])
    report['widthLengthM'] = [round(float(s),5) for s in (min(sides),max(sides))]
    # landscape.py uses a 3 m by .15 m rectangle. Never treat a clipped
    # 23 cm tip, two touching markings, or a rotated sliver as a full dash.
    if not (2.96<max(sides)<3.04 and .14<min(sides)<.16 and .44<area.area<.46):
        return 'fragment'
    near = area.buffer(.008)
    if len(extra.query(near,predicate='intersects')):
        return 'another level'
    hits = tree.query(near,predicate='intersects')
    polys = tree.geometries[hits]
    coverage = sh.union_all(polys)
    overlap = sh.intersection(polys,area)
    disparity = area.difference(coverage).area + sh.area(overlap).sum()-sh.union_all(overlap).area
    if abs(disparity)>.001*area.area or not coverage.buffer(.001).covers(near):
        return 'edge or incomplete coverage'
    errors, gaps = [], []
    try:
        for tri in t:
            shape = sh.Polygon(tri[:,[0,2]])
            if shape.area<=1e-9:
                return 'collapsed'
            for j in hits:
                r = road[ids[j]]
                xz = sh.get_coordinates(shape.intersection(tree.geometries[j]))
                y = barycentric(xz,r) @ r[:,1]
                errors.extend(y-[dry(*a) for a in xz])
                gaps.extend(barycentric(xz,tri)@tri[:,1]-y)
    except ValueError:
        return 'no dry support'
    report.update(roadGridMM=mm(errors),paintRoadMM=mm(gaps))
    if max(abs(np.array(errors)))>.025:
        return 'road grid disparity'
    if min(gaps)<.04 or max(gaps)>.13:
        return 'height varies'
    refs = [support[ids[j]] for j in hits]
    report['support'] = sorted(refs)
    objects = crossing(archive,area,t[:,:,1].min()-.25,t[:,:,1].max()+2.8,set(refs+addresses))
    report['nearby'] = objects
    return 'check nearby geometry' if objects else 'review only'


def street(archive, bound, asphalt, extra, dry, contact):
    p, q, src, addresses = bound
    indices = [i for i,r in enumerate(src) if r[-1]=='urban_near']
    centre = p.mean(1)
    road = asphalt.hits
    selected = {i for i in indices if len(road[i])==1 and 45<road[i][0][0]<260}
    flagged, labels, count = [], {}, 0
    for group in components(q,indices):
        count += 1
        for i in group:
            labels[i] = src[group[0]][3]
        if selected.isdisjoint(group):
            continue
        item = dict(raw=[src[i][3] for i in group], xyz=centre[group].mean(0).round(4).tolist())
        flagged.append(item)
        if any(len(road[i])!=1 for i in group):
            status = 'multi or missing pavement'
        elif not selected.issuperset(group):
            status = 'partial disparity'
        elif any(dry[i] is None for i in group):
            status = 'no dry support'
        elif any(abs(dry[i]-road[i][0][0])>25 for i in group):
            status = 'road grid disparity'
        else:
            status = inspect(archive,p[group],contact,asphalt,extra,
                             [addresses[i] for i in group],item)
        item['review'] = status
    return dict(groups=count, flaggedFaces=len(selected), review=Counter(g['review'] for g in flagged),
                flagged=flagged),labels


def district(archive, centres, bound):
    p, _, src, addresses = bound
    result = []
    for j, point in enumerate(centres):
        label = 'xy' if j==8 else f'hs{j+1}'
        indices = [i for i,r in enumerate(src) if r[-1]==label]
        verify(len(indices)==(240 if j==8 else 80),'Incomplete district cover '+label)
        refs = {addresses[i] for i in indices}
        # Slightly off-centre to avoid the common radial fan apex.
        probe = point+[.013,0,.008]
        layers = []
        for (page,chunk), t, rgb, *_ in fragments(archive,point-.4,point+.4):
            mask = ((t.min(1)<=probe+[0,.08,0]).all(1) &
                    (t.max(1)>=probe-[0,.08,0]).all(1))
            for i in np.flatnonzero(mask):
                tri = t[i]
                if sh.Polygon(tri[:,[0,2]]).area<1.e-9:
                    continue
                b = barycentric(probe[None,[0,2]],tri)[0]
                if min(b)<0:
                    continue
                y = (b@tri[:,1]-probe[1])*1000
                addr = (page,chunk,int(i))
                layers.append([round(float(y),3),addr in refs,bytes(rgb[i,18:21]).hex(),*addr])
        result.append(dict(label=label,xyz=point.tolist(),probe=probe.round(4).tolist(),
                           faces=len(indices),layers=sorted(layers)))
    return result


def survey(args):
    common.SURVEY = args.survey
    verify(read(args.survey/'inputs.json')['rev']==REV,'Unexpected input revision')
    atlas = read(Path('content/campus/atlas.json'))
    run = dict(rev=REV,geometry=atlas['geometry']['sha256'],contact=atlas['contact']['sha256'],
               source=stamps(args.source,UPSTREAM),decoded=stamps(args.survey,DECODED))
    centres = covers()
    raw = sources(centres)
    marks, road, refs, run['faces'] = scene(atlas,np.unique(raw[1]))
    bound = bind(raw,marks)
    p, q, src, addresses = bound
    run['bound'] = len(p)
    centre = p.mean(1)
    levels, extra, _ = columns(*supports(atlas),centre)
    asphalt, tree, ids = columns(road,refs,centre)
    contact = contacts(atlas)
    dry = []
    for x,y,z in centre:
        try:
            dry.append(round(float((y-contact(x,z))*1000),3))
        except ValueError:
            dry.append(None)
    paving = Pavement(road,tree,ids,refs,asphalt)
    run['urban'], labels = street(atlas,bound,paving,extra,dry,contact)
    run['districts'] = district(atlas,centres,bound)
    summary = defaultdict(Counter)
    examples = []
    with args.rows.open('w',newline='',encoding='utf8') as out:
        writer = csv.writer(out)
        writer.writerow(['stream','group','face','raw','role','page','chunk','address',
                         'x','y','z','component','dryGridMM','asphaltMM','layersMM'])
        for i,r in enumerate(src):
            role = r[-1]
            summary[role]['bound'] += 1
            summary[role]['asphalt'+('0' if not asphalt[i] else '1' if len(asphalt[i])==1 else 'Many')] += 1
            if dry[i] is None:
                summary[role]['noDry'] += 1
            xyz = centre[i].round(5).tolist()
            writer.writerow([*r,*addresses[i],*xyz,labels.get(i),dry[i],
                             json.dumps(asphalt[i]),json.dumps(levels[i])])
            if (r[0],r[3]) in [('urban_near',1283044),('urban_near',581476),('urban_near',585264),
                               ('ground',1277122),('ground',1307158)]:
                examples.append(dict(source=r,wsp=addresses[i],xyz=xyz,dryGridMM=dry[i],
                                     asphaltMM=asphalt[i],layersMM=levels[i],component=labels.get(i)))
    stages(args.survey,examples)
    run.update(roles=summary,examples=examples,rows=sha(args.rows.read_bytes()))
    return run


if __name__=='__main__':
    cli = ArgumentParser(description=__doc__)
    for name in ('source','survey','report','rows'):
        cli.add_argument('--'+name,type=Path,required=True)
    args = cli.parse_args()
    verify(args.report.resolve()!=args.rows.resolve(),'Use separate report and row files')
    data = survey(args)
    args.report.write_text(json.dumps(data,indent=2,allow_nan=False)+'\n')
    print(data['faces'],data['bound'],data['urban']['groups'],data['urban']['review'])

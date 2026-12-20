# SPDX-License-Identifier: MIT
"""Offline only. Check the approach paint and access covers against rendered asphalt.

Default: verify the checked-in projection only. No WSP or support data is written.
"""
from argparse import ArgumentParser
from collections import defaultdict
import gzip
import json
import math
from pathlib import Path

import numpy as np
import shapely as sh

from gate_fit import REV, FINE, OUTPUT, bind, fragments, pack, read, sha, source, unpack, verify
from gate_profiles import EXTRA


def candidates(raw, v):
    # Source ranges are from the complete street12.py castings and paint,
    # after material sorting. Exclude the ring and outer kerb.
    pairs = [[500147, 500186], [500149, 500188], [500169, 500225], [581224, 581238],
             [500254, 500268], [500263, 500277]]
    arrows = [[500167, *range(500215, 500221)], [500168, *range(500221, 500225)],
              [500180, *range(500242, 500246)], [500181, *range(500246, 500250)]]
    bars = [[a, a+14] for a in [*range(500257,500263), *range(500265,500268)]]
    bars += [[a, a+4] for a in range(581256,581259)]
    # The opposite side uses 13 separate bars on either half of the crossing,
    # with four short white lines, two yellow marks and six arrows behind it.
    cross = [[i,i+39] for i in range(500151,500164)]
    cross += [[i,i+56] for i in range(500171,500178)]
    cross += [[i,i+14] for i in range(581226,581232)]
    short = [[500148,500187], [500150,500189], [500170,500226], [581225,581239],
             [500255,500269], [500264,500278]]
    inner = [[500164+j,*range(500203+4*j,500207+4*j)] for j in range(3)]
    inner += [[500178+j,*range(500234+4*j,500238+4*j)] for j in range(2)]
    inner.append([581232,*range(581246,581250)])
    for g in pairs+arrows+bars+cross+short+inner:
        for i in g:
            verify(bytes(raw[i][0]['rgb']).hex() in ('d1cfbd','d7a633'), 'Unexpected marking ink')
    # Every vertex must belong to exactly one original circular envelope.
    caps = []
    span = [*range(503165,503421),*range(583868,583956)]
    for x,z,r in [(-132.43,548,.327), (-129.348,552.17,.342), (-141.72,550.03,.306),
                  (-123.05,523.01,.311)]:
        cap = []
        for i in span:
            if np.linalg.norm(v[i][:,[0,2]]-[x,z],axis=1).max() <= r+.010:
                verify(bytes(raw[i][0]['rgb']).hex() in ('262d2e','514c42','272424'),
                       'Unexpected casting ink')
                cap.append(i)
        caps.append(cap)
    verify(sorted(sum(caps, [])) == span, 'Ambiguous cast iron segment')
    result = [('line',pairs), ('arrow',arrows), ('bar',bars), ('cover',caps[:3]),
              ('crossing',cross), ('short',short), ('arrow',inner), ('cover',caps[3:])]
    ids = [i for _,groups in result for group in groups for i in group]
    verify(len(set(ids))==len(ids)==496, 'Repeated or incomplete component')
    return [(kind,g) for kind,groups in result for g in groups]


def barycentric(xz, t):
    q = (xz-t[0,[0,2]]) @ np.linalg.inv(t[1:,[0,2]]-t[0,[0,2]])
    return np.column_stack((1-q.sum(1), q))


def footprint(tris):
    polygons = sh.polygons(tris[:, :, [0,2]])
    return sh.union_all(polygons[sh.area(polygons)>1.e-12])


class Inspection:
    def __init__(self, atlas, road, visible, hits):
        self.road = road
        contact, _ = unpack(gzip.decompress(Path('public/campus/surface.bin.gz').read_bytes()))
        self.floors = [sh.box(*row[4:8]) for row in contact['pages'] if row[2]=='floor']
        self.polys = sh.polygons(road.t[:,:,[0,2]])
        self.index = sh.STRtree(self.polys)
        v = np.array(list(visible.values()))
        lo, hi = v.min((0,1))-[.1,.3,.1], v.max((0,1))+[.1,2.8,.1]
        # Clusters whose assembly has already been identified exactly can
        # obscure the line. A rim overlapping in plan is not a second floor.
        projection = read(OUTPUT)
        verify(atlas['geometry']['sha256'] == projection['geometry'], 'Gate projection stale')
        furniture = set(hits.values())
        for row in projection['vessels']:
            for j in range(4,len(row),4):
                p, c, i, n = row[j:j+4]
                furniture.update((projection['pages'][p], c, k) for k in range(i,i+n))
        self.objects = []
        outlines = []
        for key, t, ink, origin, step, band in fragments(atlas, lo, hi):
            mask = (t.min(1)<=hi).all(1) & (t.max(1)>=lo).all(1)
            mask &= ~((ink[:,21]==5) & (ink[:,18:21]==[114,117,117]).all(1))
            for i in np.flatnonzero(mask):
                if (*key, i) in furniture:
                    continue
                outlines.append(sh.MultiPoint(t[i][:,[0,2]]).convex_hull)
                self.objects.append((bytes(ink[i,18:21]).hex(), t[i], (*key,int(i))))
        self.obstructions = sh.STRtree(outlines)

    def clearance(self, shape, report):
        near = shape.buffer(.008)
        verify(not any(f.intersects(near) for f in self.floors),'another floor is present')
        candidates = self.index.query(near, predicate='intersects')
        areas = sh.intersection(self.polys[candidates], shape)
        union = sh.union_all(areas)
        # WSP bands have different quantisation. Accept only sub-millimetre
        # seams with support around the *entire* envelope, never a street edge.
        missing = shape.difference(union).area
        overlap = max(0., sh.area(areas).sum()-union.area)
        report.update(missingM2=round(missing,9), overlapM2=round(float(overlap),9))
        verify(missing+overlap < .001*shape.area and
               sh.union_all(self.polys[candidates]).buffer(.001).covers(near),
               'pavement edge or incomplete coverage')
        if overlap > 1.e-10:
            for k, area in enumerate(areas):
                for j in np.flatnonzero(sh.intersects(areas[:k], area)):
                    shared = areas[j].intersection(area)
                    if shared.area < 1.e-10:
                        continue
                    probes = sh.get_coordinates(shared)
                    a, b = self.road.t[candidates[[j, k]]]
                    diff = barycentric(probes, a)@a[:,1]-barycentric(probes, b)@b[:,1]
                    verify(np.max(abs(diff))<.002, 'multi-height pavement overlap')
        for gap in sh.get_parts(shape.difference(union)):
            if gap.area < 1.e-10:
                continue
            # Measurements on each side must agree in elevation. At least
            # two distinct surfaces are needed to call a gap a packet seam.
            point = gap.representative_point()
            ids = self.index.query(point.buffer(.0015),predicate='intersects')
            y = [float((barycentric(sh.get_coordinates(point), self.road.t[j])@
                        self.road.t[j,:,1])[0]) for j in ids]
            verify(len(ids)>1 and np.ptp(y)<.002, 'uncertain packet seam')
        interfering = []
        for j in self.obstructions.query(near,predicate='intersects'):
            color, t, addr = self.objects[j]
            h = t[:,1]-[self.road.contact(x,z) for x,_,z in t]
            if color == 'aeaa99':
                apron = self.obstructions.geometries[j]
                if apron.area>1.e-9:
                    points = sh.get_coordinates(near.intersection(apron))
                    below = barycentric(points,t)@t[:,1]-[self.road.contact(x,z) for x,z in points]
                    if len(below) and max(below)<-.05:
                        continue
            # The original elevated divider frames are a documented overlay
            # on two white lines (street12.py 209-217), not a lateral kerb.
            dx = min(max(abs(t[:,0]-x)) for x in (-137.96,-130.92))
            known = ('divider' if color in ('8f8c83','333931','acaba0') and
                     dx<.172 and t[:,2].min()>543.84 and t[:,2].max()<545.805 and
                     h.min()>.08 and h.max()<1.1 else None)
            interfering.append([*addr, color, known])
        report['objects'] = sorted(interfering)
        verify(not any(r[-1] is None for r in interfering),
               'additional visual surface, column base or ambiguous overlap')

    def distance(self, triangles):
        """Extrema occur at each projected intersection polygon's vertices."""
        points, contacts, refs = [], [], set()
        for t in triangles:
            polygon = sh.Polygon(t[:,[0,2]])
            if polygon.area < 1.e-12:
                continue
            for j in self.index.query(polygon, predicate='intersects'):
                r = self.road.t[j]
                part = polygon.intersection(self.polys[j])
                xz = sh.get_coordinates(part)
                if not len(xz):
                    continue
                y = barycentric(xz, r) @ r[:,1]
                points.extend(barycentric(xz,t)@t[:,1]-y)
                contacts.extend(yy-self.road.contact(*v) for v,yy in zip(xz,y))
                refs.add(self.road.names[j])
        verify(len(points)>0, 'no supporting triangles')
        return points, contacts, sorted(refs)


def strip(t, road, frame, n):
    """Split only along a long axis. Two triangles per added station retain
    compatibility with the original face-address convention in pick.ts."""
    size, x, y, z, step = frame
    origin = np.array([x,y,z])
    q = np.rint((t-origin)/step)
    apex = int(np.argmin(np.linalg.norm(np.roll(q,1,0)-np.roll(q,-1,0),axis=1))) if n>1 else 0
    a,b,c = np.roll(q,-apex,0)
    def point(p):
        v = np.floor(p+.5)*step+origin
        height = road.height(v[0], v[2])
        v[1] = y+step*math.floor((height+.0035-y)/step+.5)
        return v
    u = v = point(a)
    corners, tris = [u], []
    for i in range(1,n+1):
        w = point((a*(n-i)+b*i)/n)
        t = point((a*(n-i)+c*i)/n)
        corners.extend([w,t])
        tris.append([u,w,t])
        if i>1:
            tris.append([u,t,v])
        u,v = w,t
    ys = [round((pt[1]-y)/step) for pt in corners]
    return [apex,*ys], tris


def mm(values):
    return [round(float(a)*1000,3) for a in (min(values), max(values))]


def project(kind, group, proof, hits, visible, frames, log, raw):
    t = np.array([visible[i] for i in group])
    area = footprint(t)
    old, contact, refs = proof.distance(t)
    log.update(areaM2=round(area.area,6), beforeMM=mm(old), supportMM=mm(contact), asphalt=refs)
    proof.clearance(area, log)
    verify(max(abs(np.array(contact)))<.025, 'unsupported grade')
    verify(min(old)>.04 and max(old)<.13, 'unexpected original elevation')
    out, after = [], []
    if kind == 'cover':
        # Lower a complete iron casting rigidly. Recess its lower edge,
        # leaving the patterned upper plate slightly above the pavement.
        plate = [y-proof.road.height(x,z) for x,y,z in t.reshape(-1,3)]
        delta = math.floor((.005-max(plate))/.0005)
        for i in group:
            key = hits[i][:2]
            verify(frames[key][-1]==.0005,'cover grid changed')
            out.append([*hits[i],delta])
        after = t+[0.,delta*.0005,0.]
        # The dark iron sidewall crosses the asphalt. The upper disc and all
        # fifteen pairs of relief strips must remain above it everywhere.
        top = [a for face,a in zip(group,after) if bytes(raw[face,0]['rgb']).hex() in ('262d2e','514c42')]
        heights, _, _ = proof.distance(top)
        log['reliefMM'] = mm(heights)
        verify(min(heights)>.0002, 'embedded cover relief')
        log['castingDeltaMM'] = delta*.5
    else:
        for i in group:
            key = hits[i][:2]
            levels, new = strip(visible[i], proof.road, frames[key], 8 if kind=='line' else 1)
            out.append([*hits[i],*levels])
            after.extend(new)
        after = np.array(after)
        verify(area.symmetric_difference(footprint(after)).area < .00001,
               'changed marking footprint')
    final, delta, _ = proof.distance(after)
    log.update(afterMM=mm(final), extra=len(after)-len(t))
    verify(max(abs(np.array(delta)))<.025,'unverified output support')
    if kind == 'cover':
        verify(min(final)<0 and .002 < max(final)<.006,'cover has not seated')
    else:
        verify(min(final)>.0008 and max(final)<.009,'paint gap outside tolerance')
    return out


def export(root,survey,atlas):
    verify(sha((root/'src/seasons/street12.py').read_bytes())==EXTRA['street12.py'],
           'Review the original approach and cover layout')
    groups, raw, v = source(root, survey)
    things = candidates(raw, v)
    ids = np.array([i for _, g in things for i in g])
    hits, visible, frames, road = bind(atlas, raw, v, ids)
    check = Inspection(atlas,road,visible,hits)
    payload = defaultdict(list)
    audit = []
    for kind, group in things:
        log = dict(kind=kind, source=group, fitted=False)
        audit.append(log)
        try:
            changes = project(kind,group,check,hits,visible,frames,log,raw)
        except ValueError as err:
            log['reason'] = str(err)
            continue
        log['fitted'] = True
        for page, chunk, face, *q in changes:
            payload[(page,chunk)].append([face,*q])
    pages = []
    for (page,chunk), changes in sorted(payload.items()):
        # Merge adjacent rows of an unchanged casting into one translation.
        spans, marks = [], []
        for face,*q in sorted(changes):
            if len(q)>1:
                marks.append([face,*q])
            elif spans and spans[-1][0]+spans[-1][1]==face and spans[-1][2]==q[0]:
                spans[-1][1]+=1
            else:
                spans.append([face,1,q[0]])
        pages.append(dict(page=page,chunk=chunk,frame=frames[(page,chunk)],
                          covers=spans,marks=marks))
    index = dict(geometry=atlas['geometry']['sha256'], chunks=pages)
    report = dict(revision=REV, fine=FINE, street=EXTRA['street12.py'],
                  contact=atlas['contact']['sha256'], geometry=index['geometry'],
                  projection=sha((pack(index)+chr(10)).encode()), matched=len(hits), groups=audit)
    return index, report


if __name__ == '__main__':
    cli = ArgumentParser(description=__doc__)
    cli.add_argument('--source',required=True,type=Path)
    cli.add_argument('--survey',required=True,type=Path)
    cli.add_argument('--out',type=Path,default=Path('src/view/gateApron.json'))
    cli.add_argument('--write',action='store_true',help='Write a verified projection')
    cli.add_argument('--report',required=True,type=Path)
    args = cli.parse_args()
    index, report = export(args.source,args.survey,read(Path('content/campus/atlas.json')))
    args.report.write_text(json.dumps(report, indent=2)+'\n')
    if args.write:
        args.out.write_text(pack(index)+'\n')
    else:
        verify(read(args.out)==index, 'Stale apron fit; inspect report before writing a replacement')
    for group in report['groups']:
        print(group['kind'],group['source'][0], group['beforeMM'],
              group.get('afterMM'),group.get('reason',''))

# SPDX-License-Identifier: MIT
"""Compare complete plot exteriors with near-field coverage. Never edit the scene."""
import argparse
import gzip
import json
import hashlib
import sys
from collections import Counter
from pathlib import Path

import numpy as np
from scipy.spatial import cKDTree

HERE = Path(__file__).resolve().parent
ENGINE = HERE.parents[2]
sys.path[:0] = [str(HERE), str(HERE.parent/'sitefit')]
from roster import digest, read, write  # noqa: E402
from fixed import Model, require  # noqa: E402
from grade_models import apply_grade, mounted_grades  # noqa: E402

VISIBLE = np.dtype([('face', '<u4'), ('ink', 'u1', 4), ('p', '<f4', (3, 3))])
FRONT = np.dtype([('p', '<f4', (3, 3)), ('ink', 'u1', 4)])
# In one pass, measure the fallback alone, what survives its exact retirements,
# fixed work common to both, and the replacement. Do not combine both LODs.
BASE, RETIRED, FIXED, DETAIL = 1, 2, 4, 8
BEFORE, AFTER = BASE | RETIRED | FIXED, BASE | FIXED | DETAIL
STEP = 1.
OFFSET = 2.5
ANGLE = np.cos(np.deg2rad(32))
MIN_RUN = 6.


def packets(root, geometry):
    manifest = read(root/'content/authoring/detail-packets.json')
    require(manifest['geometry'] == geometry, 'Detail catalogue does not match this survey')
    for item in manifest['packets']:
        path = root/'public'/item['path']
        require(path.stat().st_size == item['bytes'] and digest(path) == item['sha256'], item['id'])
        blob = gzip.decompress(path.read_bytes())
        end = int.from_bytes(blob[:4], 'little')+4
        card, n = json.loads(blob[4:end]), item['faces']
        require(len(blob)-end == n*19 and card['id'] == item['id'] and card['version'] == 1
                and sum(s[2] for s in card['spans']) == n, 'Bad detail frame')
        delta = np.frombuffer(blob, 'u1', n*18, end+n).reshape(18, n).T.copy().view('<i2')
        xyz = delta.reshape(-1, 3).cumsum(axis=0, dtype='<i2').astype('i4') + card['origin']
        require(np.array_equal(np.r_[xyz.min(0), xyz.max(0)], item['bounds']), 'Bad detail transform')
        yield item, card, (xyz.reshape(-1, 3, 3)*.001).astype('f4')


def wall_segments(t):
    """Return projected supporting lines of tall near-vertical nondegenerate faces."""
    t = t[np.ptp(t[:, :, 1], axis=1) >= 1.]
    n = np.cross(t[:, 1]-t[:, 0], t[:, 2]-t[:, 0])
    t = t[np.abs(n[:, 1]) < .24*np.linalg.norm(n, axis=1)]
    flat = t[:, :, ::2]
    spans = flat[:, [1, 2, 0]]-flat
    lengths = np.einsum('ijk,ijk->ij', spans, spans)
    index = lengths.argmax(1)
    keep = np.flatnonzero(lengths.max(1) >= .25**2)
    return flat[keep, index[keep]], spans[keep, index[keep]], t[keep, :, 1].max(1)


def runs(mask, points, spacing):
    """Split at edge ends, so a long detected gap never jumps around a corner."""
    change = np.diff(np.r_[0, np.asarray(mask, dtype='i1'), 0])
    return [dict(m=round((end-start)*spacing, 2),
                 xz=points[(start+end-1)//2].round(3).tolist(), first=int(start), end=int(end))
            for start, end in zip(np.flatnonzero(change == 1), np.flatnonzero(change == -1))
            if (end-start)*spacing >= MIN_RUN]


class Perimeters:
    def __init__(self, plots):
        points, tangents, feet, self.edges = [], [], [], []
        self.plots = plots
        for plot in plots:
            edges = []
            for polygon in plot['shape']:
                ring = np.asarray(polygon[0], dtype=float)  # exclude courtyards
                for start, vec in zip(ring, np.roll(ring, -1, axis=0)-ring):
                    length = np.linalg.norm(vec)
                    if length < .001:
                        continue
                    count = int(np.ceil(length/STEP))
                    begin = len(points)
                    points.extend(start + vec*((np.arange(count)+.5)/count)[:, None])
                    tangents.extend([vec/length]*count)
                    feet.extend([plot['base']]*count)
                    edges.append((slice(begin, begin+count), length/count))
            require(bool(edges), 'Empty plot '+plot['id'])
            self.edges.append(edges)
        self.p = np.asarray(points)
        self.dir = np.asarray(tangents)
        self.feet = np.asarray(feet)
        self.tree = cKDTree(self.p)
        self.flags = np.zeros(len(points), 'u1')

    def observe(self, triangles, flag):
        # Long walls, including those whose vertices all lie far from a probe,
        # must be tested against the full line rather than the nearest vertex.
        for offset in range(0, len(triangles), 24000):
            start, line, top = wall_segments(triangles[offset:offset+24000])
            if not len(start):
                continue
            length = np.linalg.norm(line, axis=1)
            unit = line/length[:, None]
            count = np.ceil(length/3).astype(int)
            ids = np.repeat(np.arange(len(start)), count)
            fraction = (np.arange(len(ids))+.5-(np.cumsum(count)-count)[ids])/count[ids]
            centers = start[ids]+line[ids]*fraction[:, None]
            pairs = cKDTree(centers).sparse_distance_matrix(
                self.tree, np.hypot(OFFSET, 1.5+.65), output_type='ndarray')
            i, j = ids[pairs['i']], pairs['j']
            rel = self.p[j]-start[i]
            d = unit[i]
            along = np.einsum('ij,ij->i', rel, d)
            dist = np.abs(rel[:, 0]*d[:, 1]-rel[:, 1]*d[:, 0])
            ok = ((dist <= OFFSET) & (along >= -.65) & (along <= length[i]+.65)
                  & (top[i] > self.feet[j]+.8)
                  & (np.abs(np.einsum('ij,ij->i', d, self.dir[j])) >= ANGLE))
            self.flags[j[ok]] |= flag

    def report(self):
        for plot, group in zip(self.plots, self.edges):
            total = before = after = 0.
            gaps, gains, losses, profiles = [], [], [], []
            for s, ds in group:
                p, marks = self.p[s], self.flags[s]
                old, new = (marks & BEFORE) != 0, (marks & AFTER) != 0
                total += len(p)*ds
                before += int(old.sum())*ds
                after += int(new.sum())*ds
                profiles.append(''.join(format(int(f), 'x') for f in marks))
                for dest, miss in [(gaps, ~new), (gains, new & ~old), (losses, old & ~new)]:
                    for r in runs(miss, p, ds):
                        dest.append(dict(edge=len(profiles)-1, **r))
            yield dict(id=plot['id'], name=plot['name'], area=plot['area'], plots=plot['inventory'],
                       center=plot['p'][::2], perimeter=round(total, 2), profiles=profiles,
                       outline=hashlib.sha256(json.dumps(plot['shape']).encode()).hexdigest(),
                       step=[float(ds) for _, ds in group],
                       before=round(before/total, 4), after=round(after/total, 4),
                       gaps=gaps, gains=gains, losses=losses)


def fixed_triangles(catalogue, root):
    # Match the placement of the signed fixed model. The arena shell owns
    # the geometry. Its other owner records are moving doors, not two copies.
    sites = {s['asset']: s for s in catalogue['sites']}
    grades = mounted_grades(read(root/'content/campus/atlas.json')['layers'], root)
    for row in catalogue['files']:
        edits = grades.pop(row['asset'], {})
        model = Model(row, root)
        yaw = sites.get(model.key, {}).get('yaw', 0)
        c, s = np.cos(yaw), np.sin(yaw)
        rotate = np.array([[c, 0, -s], [0, 1, 0], [s, 0, c]])
        batch, count = [], 0
        for part in model.parts():
            key = part.node.get('name')
            if key in edits:
                apply_grade(part, edits.pop(key), row['sha256'])
            lo, hi = part.boxes
            size = hi-lo
            candidates = np.flatnonzero((size[:, 1] >= 1.) &
                                        (np.linalg.norm(size[:, ::2], axis=1) >= .25))
            for i in candidates:
                pos = part.positions(i)
                if yaw:
                    pos = (pos-model.origin)@rotate+model.origin
                batch.append(pos.astype('f4')[part.index])
                count += len(part.index)
                if count >= 45000:
                    yield np.concatenate(batch)
                    batch, count = [], 0
        require(not edits, 'No matching primitive for '+model.key)
        if batch:
            yield np.concatenate(batch)
    require(not grades, 'A graded asset is missing')


def scan(scene, fixed, root=ENGINE):
    meta, catalogue = read(scene/'capture.json'), read(fixed)
    box = meta['frame']
    require(meta.get('authoringWorld') and meta.get('projection') and
            meta['rect'] == [box['x'], box['z'], box['x']+box['width'], box['z']+box['height']],
            'Use capture.ts --authoring on the whole campus')
    require(all(meta[k] == catalogue[k] for k in ('geometry', 'contact', 'source')), 'Mixed source frames')
    require(digest(scene/'fronts.bin') == meta['projection']['fronts'], 'Mixed facade frames')
    require(meta['layers'] == read(root/'content/campus/atlas.json')['layers'], 'Stale layer stack')
    plots = root/'content/campus/plots.json'
    probes = Perimeters(read(plots))
    count = Counter()
    pending = {}
    for row, card, positions in packets(root, meta['geometry']):
        probes.observe(positions, DETAIL)
        count['packets'] += 1
        count['parts'] += len(positions)
        for key, chunk, fragment, size, spans in card['masks']:
            addr = (key, chunk, fragment, size)
            mask = pending.setdefault(addr, np.zeros(size, 'bool'))
            for i, n in spans:
                require(0 <= i < i+n <= size and not mask[i:i+n].any(), 'Duplicate fallback retirement')
                mask[i:i+n] = True
                count['claimed'] += n
    faces = np.memmap(scene/'visible.bin', mode='r', dtype=VISIBLE)
    old = np.zeros(len(faces), 'bool')
    offset = 0
    for key, chunk, band, fragment, size, n in read(scene/'visible.json'):
        mask = pending.pop((key, chunk, fragment, size), None)
        if mask is not None:
            old[offset:offset+n] = mask[faces['face'][offset:offset+n]]
        offset += n
    require(not pending and offset == len(faces), 'Missing WSP chunk')
    count['visible'] = len(faces)
    count['retired'] = int(old.sum())
    require(count['retired'] == count['claimed'], 'Ambiguous or inactive fallback coverage')
    probes.observe(faces['p'][old], RETIRED)
    for pos in range(0, len(faces), 100000):
        pick = slice(pos, pos+100000)
        probes.observe(faces['p'][pick][~old[pick]], BASE)
    fronts = np.memmap(scene/'fronts.bin', mode='r', dtype=FRONT)
    probes.observe(fronts['p'], FIXED)
    count['fronts'] = len(fronts)
    count['models'] = len(catalogue['files'])
    for mesh in fixed_triangles(catalogue, root):
        probes.observe(mesh, FIXED)
    rows = list(probes.report())
    count.update(plots=len(rows), samples=len(probes.p), districts=len(set(r['area'] for r in rows)))
    return dict(schema=1, geometry=meta['geometry'], world=meta['authoringWorld'], plotsSHA=digest(plots),
                method=dict(step=STEP, maxOffset=OFFSET, angle=32, minRun=MIN_RUN),
                counts=dict(count), rows=rows)


def regressions(old, new):
    require(old['schema'] == new['schema'] == 1 and old['method'] == new['method'],
            'Use the same sampling method')
    current = {r['id']: r for r in new['rows']}
    require(len(current) == len(new['rows']), 'Duplicate current plot')
    for earlier in old['rows']:
        uid = earlier['id']
        row = current.get(uid)
        if row is None:
            yield uid, 'plot removed'
            continue
        if (earlier['outline'] != row['outline'] or earlier['center'] != row['center'] or earlier['perimeter'] != row['perimeter']
                or list(map(len, earlier['profiles'])) != list(map(len, row['profiles']))):
            yield uid, 'footprint changed, review new perimeter'
            continue
        for edge, (a, b) in enumerate(zip(earlier['profiles'], row['profiles'])):
            previous = np.array([bool(int(x, 16) & AFTER) for x in a])
            absent = np.array([not (int(y, 16) & AFTER) for y in b])
            for gap in runs(absent, np.arange(len(b)), row['step'][edge]):
                if previous[gap['first']:gap['end']].any():
                    yield uid, f"new or longer exterior gap on edge {edge}, {gap['m']} m"


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('scene', type=Path)
    parser.add_argument('fixed', type=Path)
    parser.add_argument('out', type=Path)
    parser.add_argument('--baseline', type=Path)
    args = parser.parse_args()
    report = scan(args.scene, args.fixed)
    write(args.out, report)
    print(report['counts'])
    if args.baseline:
        issues = list(regressions(read(args.baseline), report))
        for uid, issue in issues:
            print(uid, issue)
        if issues:
            raise SystemExit(1)


if __name__ == '__main__':
    main()

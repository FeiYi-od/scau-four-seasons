# SPDX-License-Identifier: MIT
"""Find parts absent from a paired delivery without a list of suspect assets."""
from collections import Counter, defaultdict
from pathlib import Path
import argparse
import gzip
import hashlib
import json

import numpy as np

from ..shells import inputs, read
from .basis import area, grid, paint, place, shape
from .sight import Neighborhood, candidates, sample


def components(points, rgb):
    """Dense component IDs. Connect exact positions within one flat pigment."""
    row = np.empty((len(points) * 3, 16), 'u1')
    # Treat signed zero as one vertex. All other positions remain exact.
    row[:, :12] = (np.ascontiguousarray(points, dtype='<f4') + 0.).reshape(-1, 3).view('u1')
    row[:, 12:15] = np.repeat(rgb, 3, axis=0)
    row[:, 15] = 0
    node, inv = np.unique(row.view('V16'), return_inverse=True)
    i = inv.reshape(-1, 3)
    parent = np.arange(len(node))
    while True:
        root = parent[i]
        leader = root.min(axis=1, keepdims=True)
        if (root == leader).all():
            return np.unique(root[:, 0], return_inverse=True)[1].ravel()
        np.minimum.at(parent, i, leader)
        parent = parent[parent]


def classify(art, world, rgb, data):
    origin, unit, colored, geometry = data
    scaled = np.rint((world - origin) / unit)
    outside = (abs(scaled) > 32767).any((1, 2))
    q = scaled.clip(-32767, 32767).astype('<i2')
    collapse = area(q * unit) <= 5e-11
    keys = paint(q, rgb)
    a = np.searchsorted(colored, keys)
    b = np.searchsorted(colored, keys, side='right')
    good = ~(outside | collapse)
    exact = good & (b == a + 1)
    absent = good & (a == b)
    raw = shape(q[absent])
    found = np.searchsorted(geometry, raw).clip(max=len(geometry) - 1)
    absent[absent] = geometry[found] != raw
    doubtful = good & ~(exact | absent)
    # Quarantine missing large surfaces and out-of-grid objects. Neither
    # provides reliable evidence of a missing fitting within a matched asset.
    span = np.ptp(art, axis=1)
    large = (span.max(1) > .43) | (span[:, 2] > .158) | (area(art) >= .0021)
    if np.count_nonzero(exact) < 3 or area(art[exact]).sum() < .001:
        status = 'unanchored'
    elif outside.any() or (large & absent).any():
        status = 'layout'
    elif not absent.any():
        status = 'intact'
    else:
        status = 'anchored'
    return status, exact, absent, doubtful, collapse


def families(p, labels, absent):
    """Area support for each island and rotation-invariant size by covariance."""
    surface = area(p.astype('f8'))
    total = np.bincount(labels, weights=surface)
    deleted = np.bincount(labels, weights=surface * absent)
    selected = np.flatnonzero((total > 0) & (deleted >= .65 * total))
    if not len(selected):
        return []
    # Similar disconnected pieces (successive tube sections, for instance)
    # may form one visible contour. Keep polygon count, metric size and
    # loss class. Colours remain separate at the component boundary only.
    faces = np.bincount(labels)
    xyz = p.astype('f8').reshape(-1, 3)
    vertex = np.repeat(labels, 3)
    means = np.array([np.bincount(vertex, weights=ax) for ax in xyz.T]).T / (faces[:, None] * 3)
    centre = xyz - means[vertex]
    cov = np.empty((len(selected), 3, 3))
    for i in range(3):
        for j in range(i + 1):
            val = np.bincount(vertex, weights=centre[:, i] * centre[:, j])
            cov[:, i, j] = cov[:, j, i] = val[selected] / (3 * faces[selected])
    sigma = np.sqrt(np.maximum(np.linalg.eigvalsh(cov), 0))
    dims = np.rint(np.log2(1 + 1e3 * sigma) * 8).astype(int)
    grouped = defaultdict(list)
    for island, size in zip(selected, dims):
        key = (int(faces[island]), *size.tolist(), bool(total[island] == deleted[island]))
        grouped[key].append(int(island))
    rows = []
    for key, members in grouped.items():
        lost = float(deleted[members].sum())
        if lost < .001:
            continue
        rows.append(dict(descriptor=list(key[:-1]), complete=key[-1], islands=len(members),
                         source=float(total[members].sum()), missing=lost, members=members))
    return sorted(rows, key=lambda group: -group['missing'])


def inspect(src, pair, tools, tag, out):
    layout = read(tools / 'layouts' / (tag + '.json'))['placement']
    table = read(src / (tag + '.json'))
    instances = defaultdict(list)
    for i, (_, _, master, mat) in enumerate(table):
        instances[master].append((i, np.array(mat)))
    frame = grid(pair, tag)
    context = Neighborhood(pair, tag, frame)
    totals = Counter()
    held = defaultdict(list)
    records, masks = [], {}
    with np.load(src / (tag + '.npz')) as data:
        for key, rows in instances.items():
            v, c, kind = (data[t + str(key)] for t in 'pck')
            opaque = kind == 0
            totals['nonOpaqueFaces'] += int((~opaque).sum()) * len(rows)
            v, c = v[opaque], c[opaque]
            totals['opaqueFaces'] += len(v) * len(rows)
            if not len(v):
                totals['nonOpaque'] += len(rows)
                continue
            objects, deleted = [], np.ones(len(v), bool)
            for index, matrix in rows:
                local, world = place(v, matrix, layout)
                status, _, absent, uncertain, collapse = classify(local, world, c, frame)
                totals[status] += 1
                totals['nonuniqueOrRepaintedFaces'] += int(uncertain.sum())
                totals['quantizedFaces'] += int(collapse.sum())
                if status not in ('anchored', 'intact'):
                    held[status].append(index)
                    continue
                objects.append(index)
                # A missing face must be absent in every anchored instance.
                deleted &= absent
            if not objects or not deleted.any():
                continue
            labels = components(v, c)
            groups = families(v, labels, deleted)
            if not groups:
                continue
            totals['reviewedObjects'] += len(objects)
            if len(groups) > 65534:
                raise ValueError('Split this unusually diverse template before analysing visibility')
            index = np.ones(labels.max() + 1, '<u2')
            for i, group in enumerate(groups, 2):
                index[group.pop('members')] = i
                group['id'] = i
            ids = np.where(deleted, index[labels], 0).astype('<u2')
            masks[str(key)] = ids
            samples = []
            for obj in representatives(table, objects):
                local, world = place(v, np.array(table[obj][3]), layout)
                _, _, missing, *_ = classify(local, world, c, frame)
                mode = np.where((ids == 0) & missing, 1, ids).astype('<u2')
                for anchor in candidates(world, ids >= 2):
                    result = sample(context, world, c, mode, anchor)
                    if result is None:
                        continue
                    views, buf = result
                    name = f'{tag}-{key}-{len(samples)}'
                    with gzip.GzipFile(filename=out / (name + '.bin.gz'), mode='xb', mtime=0, compresslevel=1) as f:
                        f.write(buf.tobytes())
                    samples.append(dict(file=name, object=obj, views=views))
            records.append(dict(site=tag, master=key, label=table[objects[0]][0], objects=objects,
                                groups=groups, samples=samples))
    np.savez_compressed(out / (tag + '-masks.npz'), **masks)
    return dict(site=tag, totals=totals, excluded=held, records=records)


def representatives(table, objects):
    """Sample a central occurrence, then the most distant distinct location."""
    centres = np.array([np.array(table[i][3])[:3, 3] for i in objects])
    first = np.linalg.norm(centres - np.median(centres, axis=0), axis=1).argmin()
    yield objects[first]
    d = np.linalg.norm(centres - centres[first], axis=1)
    if d.max() > 2:
        yield objects[d.argmax()]


def run(src, pair, tools, out, sites, project):
    out.mkdir(parents=True, exist_ok=False)
    report = inputs(pair, project)
    files = [pair / 'groups.json', pair / 'site-base.raw']
    report['sites'] = []
    for tag in sites:
        files.extend([src / (tag + ext) for ext in ('.json', '.npz')])
        files.extend([pair / ('site-' + tag + '.raw'), tools / 'layouts' / (tag + '.json')])
        result = inspect(src, pair, tools, tag, out)
        print(tag, len(result['records']), 'templates', dict(result['totals']), flush=True)
        report['sites'].append(result)
    report['sha256'] = {str(f.parent.name + '/' + f.name): hashlib.sha256(f.read_bytes()).hexdigest() for f in files}
    (out / 'candidates.json').write_text(json.dumps(report, ensure_ascii=False, indent=2) + '\n')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    for field in ('source', 'pair', 'tools', 'out'):
        parser.add_argument('--' + field, required=True, type=Path)
    parser.add_argument('--project', type=Path, default=Path('.'))
    parser.add_argument('--sites', nargs='+', choices=['hs', 'js', 'xy'], default=['hs', 'js'])
    args = parser.parse_args()
    run(args.source, args.pair, args.tools, args.out, args.sites, args.project)

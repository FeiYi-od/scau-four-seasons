# SPDX-License-Identifier: MIT
"""Identify the old East Laboratory faces individually against the R79
Blender export. No scene files are modified. Require a geometric match at
all three corners, regardless of tessellator winding or material naming.
"""
from argparse import ArgumentParser
from hashlib import sha256
from itertools import permutations, product
import json
from pathlib import Path

import numpy as np

from shells import read, scene_frames, signed_scene, unpack


def legacy(atlas):
    blob = signed_scene(Path('public/campus'), atlas['geometry'])
    header, _ = unpack(blob)
    pages = {tuple(page[:3]): page[11] for page in header['pages']}
    parts, refs = [], []
    # Broad phase only. The clock tower, vehicles and exterior paving
    # overlap this box. No address is retained by this test alone.
    for label, q, centre, step, _, _ in scene_frames(blob):
        pad = step * 32768
        if np.any(centre + pad < [619, -10, 487]) or np.any(centre - pad > [815, 41, 556]):
            continue
        level, x, z, chunk = map(int, label.split('/'))
        points = (q * step + centre).astype('f4')
        xx, yy, zz = points.mean(1).T
        ids = np.flatnonzero((xx > 619) & (xx < 815) & (zz > 487) & (zz < 556) &
                             (yy > -10) & (yy < 41) & (np.ptp(points, axis=1).max(1) >= .02))
        if len(ids):
            refs.append((pages[level, x, z], chunk, ids))
            parts.append(points[ids])
    return np.concatenate(parts), refs


def reference(folder):
    catalog = read(Path('content/authoring/r79.json'))
    rows, target, owner, sources = [], [], [], {}
    for name in ['taishan-eastlab', 'taishan-eastlab-lift']:
        header = read(folder / (name + '.json'))
        path = folder / (name + '.bin')
        with path.open('rb') as stream:
            digest = sha256()
            for block in iter(lambda: stream.read(1024 * 1024), b''):
                digest.update(block)
        count = header['counts']['triangles']
        if header['id'] != name or header['keys'] != ['205381523'] or header['geometry'] != 'raw' or \
                header['sha256'] != catalog['blend'] or digest.hexdigest() != header['binarySha256'] or \
                path.stat().st_size != 80 * count:
            raise ValueError('Mismatched eastlab source ' + name)
        sources[name] = header['binarySha256']
        xyz = np.memmap(path, dtype='<f4', mode='r', shape=(count, 3, 3))
        for obj in header['objects']:
            points = xyz[obj['start']:obj['start'] + obj['triangles']]
            keep = np.ptp(points, axis=1).max(1) >= .012
            if not keep.any():
                continue
            target.append(points[keep])
            owner.append(np.full(keep.sum(), len(rows), dtype='i4'))
            rows.append({k: obj[k] for k in ('id', 'name', 'triangles')} | {'pack': name})
    return np.concatenate(target), np.concatenate(owner), rows, sources


def cell(points):
    # 5 cm bins for candidate lookup only. Neighbouring bins are searched
    # as well when a centroid falls within tolerance of the boundary.
    a = np.floor(points * 20).astype('i8')
    return a[:, 0] + a[:, 1] * 100000 + a[:, 2] * 1000000000


def correspond(old, new, owner, tolerance=.005):
    centres, query = new.mean(1), old.mean(1)
    keys = cell(centres)
    order = np.argsort(keys, kind='stable')
    keys = keys[order]
    best = np.full(len(old), np.inf)
    ids = np.full(len(old), -1, 'i4')
    # A unique page face can have multiple equivalent counterparts in
    # this one replacement. The choice only labels its closest example.
    for offset in product([-.0052, .0052], repeat=3):
        q = cell(query + offset)
        a, b = np.searchsorted(keys, q), np.searchsorted(keys, q, side='right')
        n = b - a
        ix = np.repeat(np.arange(len(old)), n)
        j = order[np.arange(len(ix)) + np.repeat(a - n.cumsum() + n, n)]
        near = np.abs(centres[j] - query[ix]).max(1) < .0052
        ix, j = ix[near], j[near]
        error = np.minimum.reduce([np.abs(new[j][:, p] - old[ix]).max((1, 2)) for p in permutations(range(3))])
        np.minimum.at(best, ix, error)
        valid = (error == best[ix]) & (error <= tolerance)
        ids[ix[valid]] = owner[j[valid]]
    return ids, best


def spans(refs, ids):
    start = 0
    runs = []
    for page, chunk, indexes in refs:
        owner = ids[start:start+len(indexes)]
        start += len(indexes)
        for face in indexes[owner >= 0].tolist():
            if runs and runs[-1][:2] == [page, chunk] and runs[-1][2]+runs[-1][3] == face:
                runs[-1][3] += 1
            else:
                runs.append([page, chunk, face, 1])
    if start != len(ids) or sum(r[3] for r in runs) != np.sum(ids >= 0):
        raise ValueError('Incomplete source ranges')
    return runs


def main():
    parser = ArgumentParser(description=__doc__)
    parser.add_argument('lab', type=Path, help='Output of r79_blender_lab.py (lab folder)')
    args = parser.parse_args()
    atlas = read(Path('content/campus/atlas.json'))
    old, refs = legacy(atlas)
    new, owner, rows, sources = reference(args.lab)
    ids, best = correspond(old, new, owner)
    found = ids >= 0
    if not found.any():
        raise ValueError('No common geometry')
    counts = np.bincount(ids[found], minlength=len(rows))
    matches = [obj | dict(matched=int(n)) for obj, n in zip(rows, counts) if n]
    data = dict(schema=1, source=atlas['source'], geometry=atlas['geometry']['sha256'], targets=sources,
                matched=int(found.sum()), maxError=float(best[found].max()), spans=spans(refs, ids), objects=matches)
    print(json.dumps(data, ensure_ascii=False, separators=(',', ':')))


if __name__ == '__main__':
    main()

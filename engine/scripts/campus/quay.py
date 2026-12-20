# SPDX-License-Identifier: MIT
"""Bake walkable stone tops from the signed display meshes into an optional layer.

Run from the engine root with --out pointing at an empty scratch directory.
No support grid, base mesh, vertical obstacle, or water polygon is changed.
"""
import argparse
from collections import Counter
import hashlib
import json
from pathlib import Path
import sys

import numpy as np
from shapely import distance, points, polygons, union_all

from common import binary, zipped
from surface import contact_pages

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from inspection.shells import read, scene_frames, signed_scene

LAYER = 'campus/quay.bin.gz'
STAMP = Path('content/campus/atlas.json')
HYDRO = Path('content/campus/hydrology.json')


def select(candidates, water):
    """Require horizontal area, upward winding and actual bank proximity.

    Test every vertex, not just the centroid. This excludes vertical shells
    as well as long triangles spanning between unrelated bank segments.
    Retain positions from the signed triangles, never fill between them.
    """
    p = np.rint(candidates*100)*.01
    n = np.cross(p[:, 1]-p[:, 0], p[:, 2]-p[:, 0])
    up = n[:, 1] > .5*np.linalg.norm(n, axis=1)
    edges = []
    for body in water:
        mesh = np.array(body['water']['faces'])+body['p']
        edges.append(union_all(polygons(mesh[:, :, [0, 2]])).boundary)
    # Original coping width is 0.9 m, subject to decimetre XZ rounding.
    d = distance(points(p[:, :, None, [0, 2]]), edges)
    span = d.max(axis=1)
    nearest = span.argmin(axis=1)
    valid = up & (span.min(axis=1) <= 1.05)
    return p, np.flatnonzero(valid), nearest, int(up.sum())


def bake(out):
    if out.exists() and (not out.is_dir() or any(out.iterdir())):
        raise ValueError('Choose a new export directory')
    if any(out.resolve().is_relative_to(Path(d).resolve()) for d in ('content', 'public')):
        raise ValueError('Keep output distinct from the signed input')
    atlas, water = read(STAMP), read(HYDRO)
    source = signed_scene(Path('public/campus'), atlas['geometry'])
    contact = atlas['contact']
    data = Path('public/campus/surface.bin.gz').read_bytes()
    if hashlib.sha256(data).hexdigest() != contact['sha256'] or len(data) != contact['bytes']:
        raise ValueError('Stale base contact stream')
    chunks, labels = [], []
    for name, q, centre, step, rgb, kind in scene_frames(source):
        # The same ground-stone signature used by banks.grade. It occurs
        # in both near and coarse stream levels, alongside duplicate skirts.
        ix = np.flatnonzero((kind == 0) & (rgb[:, 0] == [179, 171, 146]).all(axis=1))
        if len(ix):
            chunks.append(centre+q[ix]*step)
            labels.extend((name, int(i)) for i in ix)
    candidates = np.concatenate(chunks)
    p, selected, bodies, up = select(candidates, water)
    seen, keep = set(), []
    for i in selected:
        key = tuple(sorted(map(tuple, p[i])))
        if key not in seen:
            keep.append(i)
            seen.add(key)
    if not keep:
        raise ValueError('No surveyed stone bank tops found')
    pages, payload = [], bytearray()
    for row, buf in contact_pages('quay', p[keep]):
        pages.append(row)
        payload.extend(buf)
    if sum(row[3] for row in pages) != len(keep):
        raise ValueError('Quantized face loss')
    header = dict(schema=1, name='quay', geometry=atlas['geometry']['sha256'],
                  contact=contact['sha256'], supports=['quay'], pages=pages)
    raw = zipped(binary(header, bytes(payload)))
    ref = dict(path=LAYER, bytes=len(raw), sha256=hashlib.sha256(raw).hexdigest())
    layers = atlas.setdefault('layers', [])
    layers[:] = [r for r in layers if r['path'] != LAYER]+[ref]
    counts = Counter(map(int, bodies[keep]))
    summary = dict(file=ref, candidate=len(p), rejectedInclination=len(p)-up,
                   rejectedDistance=up-len(selected), duplicate=len(selected)-len(keep),
                   triangles=len(keep), pages=len(pages),
                   waters={row['id']: counts[i] for i, row in enumerate(water)})
    path = out/'public'/LAYER
    path.parent.mkdir(exist_ok=True, parents=True)
    path.write_bytes(raw)
    (out/STAMP).parent.mkdir(exist_ok=True, parents=True)
    (out/STAMP).write_text(json.dumps(atlas, ensure_ascii=False, indent=2)+'\n')
    (out/'summary.json').write_text(json.dumps(summary, ensure_ascii=False, indent=2)+'\n')
    with (out/'faces.jsonl').open('x') as f:
        for i in keep:
            frame, index = labels[i]
            f.write(json.dumps(dict(water=water[bodies[i]]['id'], frame=frame, triangle=index,
                                    xyz=p[i].tolist()), separators=(',', ':'))+'\n')
    print(json.dumps(summary, ensure_ascii=False))


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--out', type=Path, required=True)
    bake(parser.parse_args().out)

# SPDX-License-Identifier: MIT
"""Check rendered Huashan asphalt against turf and old paving. Requires Shapely 2."""
import argparse
import gzip
import json
from pathlib import Path

import numpy as np
from shapely import STRtree, points, polygons

import models


def inspect(samples, faces, label):
    # The R-tree supplies candidates only. Interpolate the actual heights
    # to exclude verges beyond a bend, buried faces, and overhead geometry.
    tree = STRtree(polygons(faces[:, :, [0, 2]]))
    j, i = tree.query(points(samples[:, [0, 2]]))
    a = faces[i, 0].astype(float)
    b, c = faces[i, 1]-a, faces[i, 2]-a
    x, z = (samples[j]-a)[:, [0, 2]].T
    det = b[:, 0]*c[:, 2]-b[:, 2]*c[:, 0]
    det[abs(det)<1e-8] = np.nan
    u = (c[:, 2]*x-c[:, 0]*z)/det
    v = (b[:, 0]*z-b[:, 2]*x)/det
    above = a[:, 1]+u*b[:, 1]+v*c[:, 1]-samples[j, 1]
    hit = (u>=-1e-5)&(v>=-1e-5)&(u+v<=1.00001)&(above>.003)&(above<1.8)
    if hit.any():
        raise ValueError((label, int(hit.sum()), samples[j[hit][:8]], above[hit][:8]))


def survey(scene):
    asphalt, turf = [], []
    for card in json.loads(Path('content/authoring/huashan/index.json').read_bytes())['sites']:
        path = Path('public/models')/(card['asset']+'.glb.gz')
        for _, (p, _, colors), f in models.glb(gzip.decompress(path.read_bytes()))[1]:
            ink = colors[f[:, 0], :3]
            r, g, b = ink.T
            asphalt.append(p[f[(ink==[32, 36, 38]).all(axis=1)]])
            turf.append(p[f[(g>r)&(r<48)&(g>28)&(b<20)]])
    roads = np.concatenate(asphalt)
    centre = roads.mean(axis=1)
    samples = np.concatenate([centre, *[.85*roads[:, i]+.15*centre for i in range(3)]])
    assert len(samples)>=242488
    inspect(samples, np.concatenate(turf), 'Huashan ground')
    # capture.ts has already applied the cuts, drape and page overrides.
    rows = json.loads((scene/'visible.json').read_bytes())
    data = np.memmap(scene/'visible.bin', mode='r',
                     dtype=[('face', '<u4'), ('ink', 'u1', 4), ('p', '<f4', (3, 3))])
    near = np.repeat([r[2]==0 for r in rows], [r[5] for r in rows])
    # Include shared stone, clay and edge finishes, even when the old
    # apron came from a different asphalt or turf swatch.
    ground = near & (np.isin(data['ink'][:, 0], [153, 170, 174, 181])
                     | np.isin(data['ink'][:, 3], [88, 89, 90]))
    within = data['p'][:, :, 0].min(axis=1)<=samples[:, 0].max()
    inspect(samples, data['p'][ground & within], 'Campus ground')
    print(len(roads), 'asphalt triangles,', len(samples), 'samples clear')


if __name__=='__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('scene', type=Path)
    survey(parser.parse_args().scene)

# SPDX-License-Identifier: MIT
"""Compare a captured foot with the *pre-compiler* site-nav and site-base.
Read an existing decode.mjs snapshot only, without modifying the source tree.
"""
import argparse
import json
from math import sin, cos, hypot
from pathlib import Path

import numpy as np
from shapely import Point, Polygon

PICKS = {'fan-west': 306, 'fan-east': 294, 'entrance': 444}


def read(path):
    return json.loads(path.read_bytes())


def source(site, foot):
    tx, ty, tz = site['placement']['translation']
    theta = site['placement']['angle']
    c, s = cos(theta), sin(theta)
    x, h, z = foot
    x -= tx
    z = -z - ty
    u, v = (x*c + z*s)/site['placement']['scale'], (z*c - x*s)/site['placement']['scale']
    q, datum = Point(u, v), tz-6.13
    floors = []
    for i, (y, ring, holes) in enumerate(site['floors']):
        if Polygon(ring, holes).covers(q):
            floors.append({'index': i, 'height': y+datum})
    nearest = []
    for i, (a, b, low, d, e, high, width) in enumerate(site['ramps']):
        dx, dz = d-a, e-b
        length = hypot(dx, dz)
        along = ((u-a)*dx+(v-b)*dz)/length
        cross = ((u-a)*dz-(v-b)*dx)/length
        gap = hypot(max(0, abs(cross)-width/2), max(0, -along, along-length))
        projected = low+(high-low)*max(0, min(1, along/length))
        nearest.append({'index': i, 'outside': gap, 'projectedHeight': projected+datum})
    return {'local': [u, v, h-datum], 'floors': floors, 'nearestRamp': min(nearest, key=lambda r: r['outside'])}


def faces(snapshot, rows):
    dtype = np.dtype([('p', '<i2', (3,)), ('rgb', 'u1', (3,)), ('kind', 'u1'), ('other', 'u1', (4,))])
    data = np.memmap(snapshot/'site-base.raw', mode='r', dtype=dtype)
    start = 0
    for group, (n, season, *g) in enumerate(read(snapshot/'groups.json')['site-base']):
        block = data[start:start+n].reshape(-1, 3)
        start += n
        if season or not n:
            continue
        p = block['p'] * np.asarray(g[3:6], dtype='f4') + np.asarray(g[:3], dtype='f4')
        for row in rows:
            x, y, z = row['foot']
            lo, hi = p.min(axis=1), p.max(axis=1)
            ids = np.flatnonzero((lo[:, 0] <= x) & (hi[:, 0] >= x) & (lo[:, 1] <= -z) & (hi[:, 1] >= -z))
            a, b, c = p[ids].astype('f8').transpose(1, 0, 2)
            b, c = b-a, c-a
            den = b[:, 0]*c[:, 1] - b[:, 1]*c[:, 0]
            den[abs(den) < 1.e-8] = np.nan
            u = ((x-a[:, 0])*c[:, 1]+(z+a[:, 1])*c[:, 0])/den
            v = ((-z-a[:, 1])*b[:, 0]-(x-a[:, 0])*b[:, 1])/den
            h = a[:, 2]+u*b[:, 2]+v*c[:, 2]-6.13
            ok = (u >= -1.e-5) & (v >= -1.e-5) & (u+v <= 1.00001) & (abs(y-h) < 1.8)
            for k in np.flatnonzero(ok):
                row['faces'].append({'group': group, 'face': int(ids[k]), 'height': float(h[k]),
                                     'rgb': block['rgb'][ids[k], 0].tolist()})
    assert start == len(data)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('snapshot', type=Path)
    parser.add_argument('results', type=Path)
    args = parser.parse_args()
    site = next(s for s in read(args.snapshot/'walk.json')['sites'] if s['id'] == 'xy')
    rows = []
    for name, tick in PICKS.items():
        data = read(args.results/'cases'/(name+'.trace.json'))
        tap = next(x for x in data if x['tick'] == tick)
        rows.append({'name': name, 'tick': tick, 'foot': tap['p'], 'support': tap.get('support'),
                     **source(site, tap['p']), 'faces': []})
    faces(args.snapshot, rows)
    print(json.dumps({'rev': read(args.snapshot/'inputs.json')['rev'], 'rows': rows}, indent=2))


if __name__ == '__main__':
    main()

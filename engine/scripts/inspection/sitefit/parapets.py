# SPDX-License-Identifier: GPL-3.0-only
"""Inspect one exterior survey or preserve the signed, verified roof rims.

See parapets.md for capture and replay. Reads existing WSP surfaces only.
"""
import argparse
import json
import subprocess
import sys
from math import ceil, floor
from pathlib import Path
from tempfile import TemporaryDirectory

import numpy as np
from shapely.geometry import Polygon
from shapely.ops import unary_union

from detail_spans import payload
from section import Section

PALE = 0xd8ceba00  # src/campus/master.py, including the WSP surface kind
# Local capture, OSM outline, cap Y, valid L0/L1 top faces, collinear
# source faces, L0/L1 vertical faces, full horizontal area in m².
CAPS = (('qilin', '969710195', -.60, 8, 308, 4, 16, 0, 87.065),
        ('qilin', '969710196', 3.456, 16, 305, 7, 16, 0, 94.1),
        ('yanshan', '613936878', 24.479, 53, 105, 1, 60, 4, 95.035),
        ('taishan', '205502450', 15.913, 24, 296, 5, 16, 0, 90.2))


def survey(folder, plot, ink):
    s = Section(folder)
    frame = json.loads((folder/'fragment-frames.json').read_bytes())
    assert frame['geometry'] == s.meta['geometry']
    outline = Polygon(plot['shape'][0][0])
    a, b, c, d = outline.bounds
    x0, z0, x1, z1 = s.meta['rect']
    if not (x0 <= a-1 and z0 <= b-1 and x1 >= c+1 and z1 >= d+1):
        raise ValueError('Capture the entire outline with at least one metre of margin')
    # At X=1400 m the Float32 survey can round away 0.061 mm. Recover
    # integer half-mm cells before testing slopes or collinearity.
    cells = np.rint(s.tris['p'].astype('d')*2000).astype(np.int64)
    p = cells/2000
    band = np.array([r[2] for r in s.scene])[s.si]
    x, y, z = p.transpose(2, 0, 1)
    local = ((x >= a-1) & (x <= c+1) & (z >= b-1) & (z <= d+1)).all(1)
    near = local & (s.tris['ink'].copy().view('>u4').ravel() == ink)
    cross = np.cross(cells[:, 1]-cells[:, 0], cells[:, 2]-cells[:, 0])
    # Start from the coarse lip. It must have both the wall underneath
    # and an independently verifiable ring, not just a matching tint.
    flat = near & (np.ptp(y, axis=1) == 0) & (cross[:, 1] > 0)
    rims, runs = [], []
    for h in np.unique(y[flat & (band == 0), 0]):
        high = abs(y-h) <= .00051
        top = np.flatnonzero(near & high.all(1))
        if cross[top][:, [0, 2]].any() or (cross[top, 1] < 0).any():
            continue
        zero = int((cross[top, 1] == 0).sum())
        top = top[cross[top, 1] > 0]
        q = p[top]
        rim = unary_union([Polygon(t[:, [0, 2]]) for t in q])
        area = cross[top, 1].sum()/8.e6
        if (rim.geom_type != 'Polygon' or len(rim.interiors) != 1 or
                not Polygon(rim.interiors[0]).contains(outline.centroid) or
                abs(rim.area-area) > 1.e-6):
            continue
        # This family uses an 84 cm upstand. On YS-007 the short return
        # at the east recess is itself split into two L1 wall quads.
        low = abs(y-(h-.84)) <= .00051
        walls = np.flatnonzero(near & (high | low).all(1) & high.any(1) & low.any(1))
        support = walls[(band[walls] == 0) & (high[walls].sum(1) == 2)]
        if not len(support):
            continue
        host = np.bincount(s.si[support]).argmax()
        src = np.sort(np.r_[top[band[top] > 0], walls[band[walls] > 0]])
        assert np.array_equal(p[src].astype('f4'), s.tris['p'][src])
        assert not cross[walls, 1].any()
        runs.append((host, src))
        rims.append(dict(y=float(h), top=np.bincount(band[top], minlength=3).tolist(),
                         sides=np.bincount(band[walls], minlength=3).tolist(), collinear=zero,
                         area=float(area), detailArea=float(cross[src, 1].sum()/8.e6),
                         host=s.scene[host][:2], pages=sorted({s.scene[i][0] for i in s.si[src]})))
    report = dict(plot=plot['id'], geometry=frame['geometry'], ink=f'{ink:08x}',
                  upperWspFaces=int((local & (y.max(1) > plot['base']+4)).sum()), rims=rims)
    return report, runs, s, frame, p


def inspect(capture, plot, ink):
    """Subtract already carried faces. The full-detail survey sees all bands."""
    report, runs, s, _, _ = survey(capture, plot, ink)
    packet = json.loads(Path('src/view/residenceParapets.json').read_bytes())
    carried = set()
    if packet['geometry'] == report['geometry']:
        for host in packet['hosts']:
            for k, chunk, fragment, _, first, n, *_ in host['spans']:
                carried.update((packet['pages'][k], chunk, fragment, j) for j in range(first, first+n))
    for rim, (_, src) in zip(report['rims'], runs, strict=True):
        remaining = 0
        for j in src:
            page, chunk, _, fragment, *_ = s.scene[s.si[j]]
            remaining += int((page, chunk, fragment, int(s.tris['face'][j])) not in carried)
        rim.update(carried=len(src)-remaining, detailOnly=remaining)
    return report


def check_one(plot, args):
    if args.capture:
        return inspect(args.capture, plot, args.ink)
    a, b, c, d = Polygon(plot['shape'][0][0]).bounds
    rect = floor(a)-6, floor(b)-6, ceil(c)+6, ceil(d)+6
    with TemporaryDirectory() as work:
        capture = Path(work)/'site'
        subprocess.run(['node_modules/.bin/tsx', 'scripts/inspection/sitefit/capture.ts',
                        str(capture), *map(str, rect), '.5', '--authoring'], check=True, stdout=sys.stderr)
        return inspect(capture, plot, args.ink)


def build(folder, plots):
    pages, hosts, geometry = [], [], None
    for district, key, y, fixed, missing, zero, walls, returns, area in CAPS:
        report, runs, s, frame, p = survey(folder/district, plots[key], PALE)
        geometry = geometry or frame['geometry']
        assert geometry == frame['geometry']
        rim, = report['rims']
        assert rim['y'] == y and rim['top'] == [fixed, missing, 0]
        assert rim['sides'] == [walls, returns, 0] and rim['collinear'] == zero
        assert abs(rim['area']-area) < 1.e-6
        host, src = runs[0]
        tags = np.zeros(p.shape[:2], dtype=int)
        hosts.append(payload(s, frame['frames'], src, host, [PALE], pages, tags, p))
        print(key, len(src), 'faces', rim['detailArea'], 'm² of cap')
    assert len(pages) == 6 and len({h['host'] for h in hosts}) == 3
    return dict(geometry=geometry, palette=[PALE], pages=pages, hosts=hosts)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    subs = parser.add_subparsers(dest='action', required=True)
    check = subs.add_parser('inspect', help='report a single plot without changing the asset')
    check.add_argument('--capture', type=Path, help='reuse a local --authoring survey')
    check.add_argument('outline', help='OSM number from content/campus/plots.json')
    check.add_argument('--ink', type=lambda v: int(v, 16), default=PALE, help='8-digit RGB and WSP kind')
    bake = subs.add_parser('build', help='rebuild the four verified rims from local surveys')
    bake.add_argument('folder', type=Path)
    bake.add_argument('out', type=Path)
    args = parser.parse_args()
    plots = {r['key']: r for r in json.loads(Path('content/campus/plots.json').read_bytes())}
    if args.action == 'inspect':
        report = check_one(plots[args.outline], args)
        print(json.dumps(report, indent=2))
    else:
        args.out.write_text(json.dumps(build(args.folder, plots), separators=(',', ':'))+'\n')

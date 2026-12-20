# SPDX-License-Identifier: MIT
"""Independent, named holdouts. Neither scan.py nor rank.mjs imports this file."""
import argparse
from pathlib import Path
import re

import numpy as np

from ..shells import read
from .basis import area
from .scan import components
from .targets import CASES, LOST, identify


def require(ok, why):
    if not ok:
        raise AssertionError(why)


def check_rails(p, rgb, ids, floor):
    """Five members in each assembly, checked independently of ranking."""
    height = [0, 3.8, 7.3, 10.8, 14.3][floor - 1]
    labels = components(p, rgb)
    order = labels.argsort()
    rows = {}
    faces = 0
    for ix in np.split(order, np.flatnonzero(np.diff(labels[order])) + 1):
        if len(ix) < 80 or tuple(rgb[ix[0]]) != (194, 198, 201):
            continue
        q = p[ix].reshape(-1, 3).astype('f8')
        extent = np.ptp(q, axis=0)
        x, y, z = (q.max(0) + q.min(0)) * .5
        if not (1 < extent[0] < 4.4 and .032 < extent[2] < .046):
            continue
        if min(abs(y - edge) for edge in (-10.8, 16.08, 26.8)) > .5:
            continue
        key = (round(x, 3), round(y, 2))
        rows.setdefault(key, []).append(z - height)
        require((ids[ix] >= 2).all(), 'A rail fragment did not enter the candidate set')
        require(area(p[ix]).max() < .00210 and np.ptp(p[ix], axis=1).max() < .43, 'Check subdivision')
        faces += len(ix)
    for heights in rows.values():
        require(len(heights) == 5 and np.allclose(sorted(heights), 1.08 * np.array([.17, .37, .57, .77, .95]),
                                                 atol=.0001), 'Check five horizontal members per balcony')
    return len(rows), faces


def evaluate(src, scan, ranking):
    summary = read(scan / 'candidates.json')
    result = read(ranking / 'ranked.json')
    require(result['sha256'] == summary['sha256'], 'Changed input set')
    evidence = {}
    for stage in summary['sites']:
        tag = stage['site']
        table = read(src / (tag + '.json'))
        records = {r['master']: r for r in stage['records']}
        ranked = [r for r in result['ranked'] if r['site'] == tag]
        ranks = {r['master']: i for i, r in enumerate(ranked, 1)}
        positive = {i for r in records.values() for i in r['objects']}
        excluded = {i for i, (n, _, _, _) in enumerate(table) if n.startswith('主干与枝条 ·')
                    or tag == 'hs' and '衣物' in n or tag == 'js' and ('架空单车' in n or '北入口' in n and '灯具' in n)}
        require(not positive.intersection(excluded), 'Reported explicitly excluded object')
        print(tag, len(excluded), 'intentionally excluded, zero alerts')
        with np.load(scan / (tag + '-masks.npz')) as masks, np.load(src / (tag + '.npz')) as data:
            for case, (site, keys, *_) in CASES.items():
                if site != tag:
                    continue
                for master, count in keys.items():
                    p, c, k = (data[t + str(master)] for t in 'pck')
                    part, _ = identify(case, master, p, c, k)
                    ids = masks[str(master)]
                    require(len(records[master]['objects']) == count, (case, 'wrong instance count'))
                    observed = ranked[ranks[master] - 1]
                    target = np.isin(part[k == 0], list(LOST))
                    require((ids[target] >= 2).all(), (case, 'missed known deleted faces'))
                    if case != 'seat':
                        for label in sorted(set(part.tolist()) & LOST):
                            groups = np.unique(ids[part[k == 0] == label])
                            require(all(observed['groups'][i - 2]['peak'] > 0 for i in groups),
                                    (label, 'not visible from automatic cameras'))
                    evidence[case] = max(evidence.get(case, 0), observed['best']['interior'])
                    print(case, master, 'rank', ranks[master], 'matched', int(target.sum()) * count, 'faces')
            if tag == 'js':
                require(evidence['drinks'] > 10 * evidence['seat'], 'Small pivots outranked focal detail')
            if tag == 'hs':
                assemblies, faces = 0, 0
                for name, _, key, _ in table:
                    match = re.fullmatch(r'HS_1[23]栋_([1-5])F_02_立面', name)
                    if match:
                        p, c, k = (data[t + str(key)] for t in 'pck')
                        n, size = check_rails(p[k == 0], c[k == 0], masks[str(key)], int(match[1]))
                        assemblies += n
                        faces += size
                require((assemblies, faces) == (152, 671740), ('verify balcony count', assemblies, faces))
                print(assemblies, 'balcony assemblies,', faces, 'missing faces detected')
            if tag == 'xy':
                seats, removed, total = 0, 0., 0.
                for label in ('浅蓝连体桌', '橙色连体桌', '曲背四人桌'):
                    [r] = [r for r in ranked if r['label'].startswith(label + ' ')]
                    require(ranks[r['master']] <= 3, 'Chair template absent from top three')
                    g = max(r['groups'], key=lambda x: x['peak'])
                    require(g['islands'] == 4 and not g['complete'], 'Seat shells are partly retained')
                    seats += g['islands'] * r['instances']
                    total += g['source'] * r['instances']
                    removed += g['missing'] * r['instances']
                require(seats == 692 and .994 < removed / total < .995, 'Verify dining-room seat loss')
                print(seats, 'seat shells,', round(100 * removed / total, 3), 'percent of surface missing')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    for field in ('source', 'scan', 'ranking'):
        parser.add_argument('--' + field, required=True, type=Path)
    args = parser.parse_args()
    evaluate(args.source, args.scan, args.ranking)

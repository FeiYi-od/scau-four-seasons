# SPDX-License-Identifier: MIT
"""Probe the narrow dry shoulders outside the replacement Huashan pool.
Compare the rendered base (not the world-sized background) with the same
two-metre survey diagonals used by the dry contact mesh. Excludes the pool,
steps, kerbs, raised bridges and painted road surface. Run from engine/.
"""
import argparse
import json
from pathlib import Path

import numpy as np

from pool_bank import Grid
from roster import check
from section import Section

# Bounds are inside, not on, the outer feather of each join. Offset the two
# probe pitches independently to cross compact and wide WSP quantisation.
PROBES = (
    ('south', -1405.89,-134.58,-1372.04,-132.1,.17,.183),
    ('east', -1370.91,-162.1,-1368.17,-135.03,.17,.183),
    ('southeast', -1371.15,-135.41,-1368.07,-132.36,.17,.183),
    ('fence', -1370.86,-192.24,-1368.15,-162.2,.17,.183),
    ('bend', -1436.8,-134.6,-1426.5,-132,.117,.147),
    ('ramp', -1436.8,-131.9,-1431.1,-131,.117,.147),
    ('west', -1436.8,-131,-1433.7,-122.4,.117,.147),
)


def survey(scene):
    grid = Grid(scene)
    left, top, right, bottom = scene.meta['rect']
    report = {}
    for key, x0,z0,x1,z1,dx,dz in PROBES:
        check(left<=x0<x1<=right and top<=z0<z1<=bottom, 'Incomplete scene for '+key)
        error, empty, worst = [], 0, None
        for x in np.arange(x0,x1,dx):
            for z in np.arange(z0,z1,dz):
                y = grid.level(x,z)
                tops = [(h,ref[:4]) for k,h,ref,_ in scene.hits(x,z,y,10)
                        if k=='view' and ref[2]==0 and ref[0]!='f647a6b352435262' and ref[4][3]!=9]
                if not tops:
                    empty += 1
                    continue
                top_y, source = max(tops)
                delta = float(abs(top_y-y))
                if not worst or delta>worst['error']:
                    worst = dict(error=delta, x=x, z=z, ground=y, view=top_y, source=source)
                error.append(delta)
        check(error, 'No ground data for '+key)
        report[key] = dict(count=len(error)+empty, empty=empty, above15cm=sum(e>.15 for e in error),
                           worst=worst)
    return dict(count=sum(r['count'] for r in report.values()),
                empty=sum(r['empty'] for r in report.values()),
                above15cm=sum(r['above15cm'] for r in report.values()),
                maximum=max(r['worst']['error'] for r in report.values()), strips=report)


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('scene',type=Path)
    p.add_argument('--before',type=Path)
    p.add_argument('--out',type=Path)
    a = p.parse_args()
    scene = Section(a.scene)
    result = dict(after=survey(scene))
    if a.before:
        old = Section(a.before)
        check(all(old.meta[k]==scene.meta[k] for k in ('frame','geometry')), 'Different map projections')
        result['before'] = survey(old)
    if a.out:
        data = json.dumps(result,indent=2,allow_nan=False)
        with a.out.open('x') as f:f.write(data+'\n')
    for key, row in result.items():
        print(key, row['count'], 'samples,', row['empty'], 'empty,', row['above15cm'],
              'over 15 cm, max', round(row['maximum'],5), 'm')
    after = result['after']
    check(after['empty']==0 and after['maximum']<.022,'Recheck the shoulder against the live contact mesh')


if __name__=='__main__':
    main()

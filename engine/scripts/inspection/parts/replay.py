# SPDX-License-Identifier: MIT
"""Recheck the automatically selected cameras against signed scene pages."""
import argparse
import hashlib
import json
from pathlib import Path

import numpy as np

from ..shells import DATUM, inputs, read, signed_scene
from .audit import save_shots, trace
from .basis import grid, place
from .scan import classify


def replay(src, pair, tools, scan, ranking, out, project, names, limit, quarantine=False):
    out.mkdir(parents=True, exist_ok=False)
    report = inputs(pair, project)
    survey, ranked = read(scan / 'candidates.json'), read(ranking / 'ranked.json')
    if ranked['sha256'] != survey['sha256'] or ranked['upstream'] != report['upstream']:
        raise ValueError('Rankings and inputs are not paired')
    poses = {s['name']: s for s in read(ranking / 'poses.json')}
    if not names:
        names = [s['name'] for s in read(ranking / 'shortlist.json')[:limit]]
    if not names or len(set(names)) != len(names) or any(key not in poses for key in names):
        raise ValueError('Choose distinct visible samples from poses.json')
    selected = {row['name']: row for row in ranked['ranked'] if row['name'] in names}
    sites = sorted({row['site'] for row in selected.values()})
    files = [pair / 'groups.json', pair / 'site-base.raw']
    for tag in sites:
        files.extend([src / (tag + ext) for ext in ('.json', '.npz')])
        files.extend([pair / ('site-' + tag + '.raw'), tools / 'layouts' / (tag + '.json')])
    for path in files:
        key = path.parent.name + '/' + path.name
        if hashlib.sha256(path.read_bytes()).hexdigest() != survey['sha256'][key]:
            raise ValueError('Changed source ' + key)
    shots, rows, batches, unresolved = {}, [], [], []
    for tag in sites:
        frame = grid(pair, tag)
        origin, unit = frame[:2]
        layout = read(tools / 'layouts' / (tag + '.json'))['placement']
        table = read(src / (tag + '.json'))
        with np.load(src / (tag + '.npz')) as data, np.load(scan / (tag + '-masks.npz')) as masks:
            for key, row in selected.items():
                if row['site'] != tag:
                    continue
                obj = row['best']['object']
                title, _, master, mat = table[obj]
                if master != row['master'] or row['best']['pose'] != poses[key]['pose']:
                    raise ValueError('Mismatched object or camera')
                p, c, kind = (data[t + str(master)] for t in 'pck')
                p, c = p[kind == 0], c[kind == 0]
                local, v = place(p, np.array(mat), layout)
                status, exact, absent, uncertain, _ = classify(local, v, c, frame)
                ids = masks[str(master)]
                if status != 'anchored' or ((ids > 0) & ~absent).any() or uncertain.any():
                    if not quarantine:
                        raise ValueError((key, 'review ambiguous or changed export'))
                    unresolved.append(dict(name=key, object=obj, site=tag, template=master, status=status,
                        ambiguousFaces=int(uncertain.sum()), conflictingFaces=int(((ids > 0) & ~absent).sum())))
                    continue
                role = {g['id']: 3 if g['complete'] else 4 for g in row['groups']}
                index = np.array([1, 1, *(role[i] for i in range(2, len(role) + 2))], 'u1')
                shots[key] = dict(index=len(rows), source=(v, c, index[ids]), parts=[],
                                  eye=np.array(poses[key]['pose']['eye']), views=[poses[key]])
                q = np.rint((v - origin) / unit)
                xyz = q.astype('f4') * unit.astype('f4') + (origin + [0, DATUM, 0]).astype('f4')
                xyz[:, :, 1] -= DATUM
                batches.append((xyz, c, exact, np.full(len(v), len(rows), 'i4')))
                rows.append(dict(name=title, object=obj, template=master, pages={}, site=tag,
                                 opaque=dict(source=len(v), web=int(exact.sum()))))
    if unresolved:
        (out / 'quarantine.json').write_text(json.dumps(unresolved, indent=2) + '\n')
        print('Excluded from delivery evidence:', [row['name'] for row in unresolved], flush=True)
    if not rows:
        raise ValueError('No unique sources available for paired witnesses')
    scene = signed_scene(project / 'public/campus', read(project / 'content/campus/atlas.json')['geometry'])
    trace(scene, rows, list(map(np.concatenate, zip(*batches))), shots)
    save_shots(out, shots)
    report.update(objects=rows, witnesses={k: v['index'] for k, v in shots.items()},
                  details={3: 'complete', 4: 'partial'})
    (out / 'audit.json').write_text(json.dumps(report, ensure_ascii=False, indent=2) + '\n')
    print(len(rows), 'automatic views,', sum(row['wsp'] for row in rows), 'paired WSP faces')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    for field in ('source', 'pair', 'tools', 'scan', 'ranking', 'out'):
        parser.add_argument('--' + field, required=True, type=Path)
    parser.add_argument('--project', type=Path, default=Path('.'))
    parser.add_argument('--names', nargs='+')
    parser.add_argument('--limit', type=int, default=8)
    parser.add_argument('--quarantine', action='store_true',
                        help='Keep ambiguous site objects in a separate JSON without certifying their geometry')
    args = parser.parse_args()
    replay(args.source, args.pair, args.tools, args.scan, args.ranking, args.out, args.project, args.names, args.limit, args.quarantine)

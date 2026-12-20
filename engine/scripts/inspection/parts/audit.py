# SPDX-License-Identifier: MIT
"""Read-only lineage and camera fixtures for the loss of small connected parts."""
import argparse
import gzip
import hashlib
import json
from pathlib import Path
import subprocess

import numpy as np

from ..shells import DATUM, inputs, read, scene_frames, signed_scene
from .basis import area, grid, lookup, overlaps, paint, place, shape
from .targets import CASES, LOST, NAMES, STANDING, identify

DETAILS = dict(enumerate(sorted(LOST), start=3))


def web(site, grid_data, art, v, rgb, name):
    origin, unit, colors, geometry = grid_data
    q = np.rint((v - origin) / unit)
    if abs(q).max() > 32767:
        raise ValueError('Source outside export grid')
    q = q.astype('<i2')
    observed = lookup(colors, paint(q, rgb)) >= 0
    # An alternate winding, another material or a different RGB invalidates
    # the simple removal hypothesis, including geometry from the base layer.
    if overlaps(geometry, shape(q[~observed])):
        raise ValueError((name, 'review geometry-only site match'))
    # The fixtures exclude all named exemptions, explicit exclusions and
    # cutouts. For an opaque fitting the base thresholds are a subset here.
    span = np.ptp(art, axis=1)
    surface = area(art)
    if np.any(surface <= 1e-8):
        raise ValueError('Unexpected source degeneracy')
    survives = (surface >= {'hs': .00210, 'js': .00064}[site]) | (span[:, 2] > .158) | (span.max(1) > .43)
    collapsed = area(q * unit) <= 5e-11
    if not np.array_equal(observed, survives & ~collapsed):
        raise ValueError((name, 'unexplained difference from layers.py'))
    # Use the actual site grid and reproduce the decoder's two float32 steps.
    xyz = q.astype('f4') * unit.astype('f4') + (origin + [0, DATUM, 0]).astype('f4')
    xyz[:, :, 1] -= DATUM
    return xyz, observed, survives, collapsed


def stats(mask, surface, observed, survives, collapsed):
    return dict(source=int(mask.sum()), web=int(observed[mask].sum()),
                threshold=int((~survives[mask]).sum()), collapse=int((survives & collapsed)[mask].sum()),
                wouldCollapse=int((~survives & collapsed)[mask].sum()),
                area=float(surface[mask].sum()), webArea=float(surface[observed & mask].sum()))


def collect(src, pair, tools):
    objects, templates, rows, shots = [], [], [], {}
    for site in ('hs', 'js'):
        layout = read(tools / 'layouts' / (site + '.json'))['placement']
        raw = grid(pair, site)
        source = read(src / (site + '.json'))
        with np.load(src / (site + '.npz')) as d:
            for case, (tag, keys, example, destination, eye, target, fov) in CASES.items():
                if tag != site:
                    continue
                for key, count in keys.items():
                    instances = [(i, n, g, np.array(m)) for i, (n, g, k, m) in enumerate(source) if k == key]
                    if len(instances) != count:
                        raise ValueError((key, 'verify instance count'))
                    p, c, k = (d[prefix + str(key)] for prefix in 'pck')
                    labels, parts = identify(case, key, p, c, k)
                    if np.any((labels != '') & (k != 0)):
                        raise ValueError('Non-opaque target')
                    templates.append(dict(case=case, site=site, key=key, components=parts, instances=count,
                                          excludedNonOpaque=int((k != 0).sum())))
                    p, c, labels = p[k == 0], c[k == 0], labels[k == 0]
                    masks = {label: labels == label for label in sorted(set(labels.tolist()) - {''})}
                    lost = np.isin(labels, list(LOST))
                    for j, (obj, name, group, matrix) in enumerate(instances):
                        if NAMES[case] not in name or any(word in name for word in (
                                '架空单车', '北入口', '衣物', '场地_', '主干与枝条', 'TXT_', '招牌', '铭牌',
                                '标识', '门牌', '楼梯', '台阶', '踏步', '梯段', '折返梯', '十三阶', '外檐立体字')):
                            raise ValueError((name, 'not a supported fitting'))
                        art, v = place(p, matrix, layout)
                        xyz, observed, survives, collapsed = web(site, raw, art, v, c, name)
                        if observed[lost].any() or survives[lost].any() or collapsed[lost].any():
                            raise ValueError((name, 'review part classification'))
                        surface = area(art)

                        def measure(mask):
                            return stats(mask, surface, observed, survives, collapsed)

                        item = dict(site=site, object=obj, name=name, collection=group, case=case, template=key,
                                    centre=np.round(v.mean((0, 1)), 5).tolist(), pages={},
                                    opaque=measure(np.ones(len(v), bool)), lost=measure(lost),
                                    controls={key: measure(mask) for key, mask in masks.items()})
                        if key == next(iter(keys)) and j == example:
                            pose = place([eye, target], matrix, layout)[1].round(6)
                            mode = np.ones(len(v), 'u1')
                            for index, part in DETAILS.items():
                                mode[labels == part] = index
                            wider = place(STANDING[case], matrix, layout)[1].round(6)
                            angles = [(case, pose, fov), (case + '-standing', wider, 62)]
                            views = [dict(name=label, place=destination, hour=14, uv=[.5, .5],
                                          pose=dict(eye=view[0].tolist(), target=view[1].tolist(), fov=angle))
                                     for label, view, angle in angles]
                            shots[case] = dict(index=len(objects), eye=pose[0], parts=[], source=(v, c, mode), views=views)
                        rows.append((xyz, c, observed, np.full(len(v), len(objects), 'i4')))
                        objects.append(item)
                    print(case, key, count, 'verified against site stream', flush=True)
    return objects, templates, list(map(np.concatenate, zip(*rows))), shots


def trace(blob, objects, vectors, shots):
    p, color, present, owner = vectors
    hit = np.zeros(len(p), dtype='i4')
    mid = p.mean(axis=1)
    order = mid[:, 0].argsort()
    east = mid[order, 0]
    lower, upper = mid.min(0), mid.max(0)
    for page, q, origin, unit, rgb, kind in scene_frames(blob):
        low = origin + q.min((0, 1)) * unit - .006
        high = origin + q.max((0, 1)) * unit + .006
        if np.any(high < lower - 10) or np.any(low > upper + 10):
            continue
        candidates = order[np.searchsorted(east, low[0]):np.searchsorted(east, high[0], side='right')]
        m = candidates[((mid[candidates] >= low) & (mid[candidates] <= high)).all(1)]
        obj = np.full(len(q), -1)
        if len(m):
            request = np.rint((p[m] - origin.astype('f4')) / np.float32(unit[0]))
            ok = np.max(abs(request), axis=(1, 2)) <= 32767
            m, request = m[ok], request[ok]
            if len(m):
                if overlaps(np.sort(shape(q)), shape(request[~present[m]])):
                    raise ValueError((page, 'unexpected WSP geometry-only match'))
                keys = paint(q, rgb[:, 0], kind)
                idx = np.argsort(keys)
                where = lookup(keys[idx], paint(request, color[m]))
                found = where >= 0
                src = m[found]
                dst = idx[where[found]]
                if len(np.unique(dst)) != len(src):
                    raise ValueError((page, 'duplicate source assignment'))
                hit[src] += 1
                obj[dst] = owner[src]
                for row, n in zip(*np.unique(owner[src], return_counts=True)):
                    objects[row]['pages'][page] = int(n)
        # Preserve all intervening geometry from the signed WSP, including
        # unrelated neighbours. Non-paint surfaces are depth blockers.
        for item in shots.values():
            eye = item['eye']
            selected = obj == item['index']
            if not selected.any() and ((high < eye - 6).any() or (low > eye + 6).any()):
                continue
            v = q * unit + origin
            keep = ((v.max(1) >= eye - 6) & (v.min(1) <= eye + 6)).all(1)
            keep |= selected
            if keep.any():
                mode = np.where(selected, 2, 0).astype('u1')
                c = np.where(kind[:, None] >= 70, [133, 137, 135], rgb[:, 0]).astype('u1')
                item['parts'].append((v[keep], c[keep], mode[keep]))
    if not np.array_equal(hit, present.astype(int)):
        raise ValueError(('unmatched WSP triangles', int((hit != present).sum())))
    for row in objects:
        row['wsp'] = sum(row['pages'].values())
        if row['wsp'] != row['opaque']['web']:
            raise ValueError('Incorrect WSP accounting')


def save_shots(out, shots):
    for case, sample in shots.items():
        # 9 float32 coordinates, flat RGB, provenance byte. 0=context,
        # 1=source, 2=WSP, 3+ named source components from DETAILS.
        with gzip.GzipFile(filename=out / (case + '.bin.gz'), mode='xb', mtime=0) as f:
            for pos, color, group in [sample['source'], *sample['parts']]:
                buf = np.empty((len(pos), 40), 'u1')
                buf[:, :36] = np.ascontiguousarray(pos - sample['eye'], dtype='<f4').view('u1').reshape(-1, 36)
                buf[:, 36:39], buf[:, 39] = color, group
                f.write(buf.tobytes())
    poses = [view for sample in shots.values() for view in sample['views']]
    (out / 'poses.json').write_text(json.dumps(poses, indent=2) + '\n')


def run(src, pair, tools, out, project):
    out.mkdir(parents=True, exist_ok=False)
    report = inputs(pair, project)
    root = tools.resolve().parents[1]
    files = [tools / 'extract.py', tools / 'layers.py', *(tools / 'layouts' / (tag + '.json') for tag in ('hs', 'js')),
             root / 'src/districts/huashan/dorm_12_13/architecture.py',
             root / 'src/districts/history/jiaosan/_b2.py', root / 'src/districts/history/jiaosan/_seating.py']
    for path in files:
        rel = path.resolve().relative_to(root)
        expected = subprocess.check_output(['git', '-C', str(root), 'show', report['upstream'] + ':' + str(rel)])
        if path.read_bytes() != expected:
            raise ValueError('Wrong generator version ' + str(rel))
    files += [src / (tag + ext) for tag in ('hs', 'js') for ext in ('.json', '.npz')]
    files += [pair / f for f in ('groups.json', 'site-base.raw', 'site-js.raw', 'site-hs.raw')]
    report['sha256'] = {str(f.parent.name + '/' + f.name): hashlib.sha256(f.read_bytes()).hexdigest() for f in files}
    objects, templates, vectors, shots = collect(src, pair, tools)
    scene = signed_scene(project / 'public/campus', read(project / 'content/campus/atlas.json')['geometry'])
    trace(scene, objects, vectors, shots)
    save_shots(out, shots)
    report.update(objects=objects, templates=templates, details=DETAILS,
                  witnesses={k: v['index'] for k, v in shots.items()})
    (out / 'audit.json').write_text(json.dumps(report, ensure_ascii=False, indent=2) + '\n')
    print('Objects', len(objects), 'WSP triangles', sum(row['wsp'] for row in objects), flush=True)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    for field in ('source', 'pair', 'tools', 'out'):
        parser.add_argument('--' + field, required=True, type=Path)
    parser.add_argument('--project', type=Path, default=Path('.'))
    args = parser.parse_args()
    run(args.source, args.pair, args.tools, args.out, args.project)

# SPDX-License-Identifier: MIT
"""Reconcile Blender extracts, both legacy LODs and signed replacement receipts.
Only read data. A low polygon count alone is not evidence that a part is missing.
"""
import argparse
import re
import sys
from collections import Counter, defaultdict
from pathlib import Path

import numpy as np

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
from roster import Source, read, digest, write  # noqa: E402

ENGINE = HERE.parents[2]
DEFAULT = ('SouthB', 'A702C', 'corner63', 'green63', 'library28', 'lift', 'clock60')
# Only these archives have an established successor. A replacement means
# inspect its own receipt. It does not mean its interiors are confirmed.
SUCCESSORS = {'lab': 'campus.plot.205381523.roof', 'dorm': 'campus.plot.205502451.roof'}
FITTING = re.compile(r'靠背椅|座椅|餐椅|凳脚|椅架|椅背|连座长桌|餐桌|椅面|座垫|长凳|椅脚|阶桌|课桌|工作台|讲台|服务台')
ENVELOPE = re.compile(r'门窗|雨棚|招牌|门楣|字形|店面|玻璃墙|护栏|楼梯|立面|楼板|排窗|竖梃|顶板|灯箱|扶手')
EXTERNAL = re.compile(r'榕荫|株|叶脉|叶片|树皮|果荚|草滩|枝叶|树梢|树冠|草穗|落叶|栽植|花槽|绿篱|灌木|草丛|草坡|树根|棕榈叶|湿地|蕨')


def role(name):
    if EXTERNAL.search(name):
        return 'landscape'
    if FITTING.search(name):
        return 'fitting'
    if ENVELOPE.search(name):
        return 'envelope'
    return 'other'


def selected_rows(path):
    """The two tiers are additive. A chair wholly in LOD1 is not absent."""
    result = defaultdict(dict)
    for group, name, layer, count, lo, hi in read(path):
        key = group, name
        if layer not in (0, 1) or count <= 0 or layer in result[key]:
            raise ValueError(f'Ambiguous selection {key} layer {layer}')
        bounds = np.asarray([lo, hi], dtype=float)
        if bounds.shape != (2, 3) or not np.isfinite(bounds).all() or (bounds[0] > bounds[1]).any():
            raise ValueError(f'Bad selection bounds {key}')
        result[key][layer] = count, bounds
    return result


def box(values):
    return np.array([values.min(0), values.max(0)], dtype=float)


def dropped(raw, kept):
    # A support survives only if the export still reaches it. Count compression
    # and LOD reassignment alone do not change this test. Units are metres.
    total = raw[1]-raw[0]
    loss = np.r_[kept[0]-raw[0], raw[1]-kept[1]]
    threshold = np.maximum(.15, .20*total)
    return [label for label, cut, limit in zip(('west', 'south', 'foot', 'east', 'north', 'top'),
                                             loss, np.tile(threshold, 2)) if cut >= limit]


def receipt(root, fixed):
    manifest = read(root/'content/authoring/detail-packets.json')
    if not manifest['geometry'] == fixed['geometry'] == read(root/'content/campus/atlas.json')['geometry']['sha256']:
        raise ValueError('Stale static catalogue or replacement manifest')
    packets = {p['id']: p for p in manifest['packets']}
    results = defaultdict(list)
    for batch in read(root/'content/authoring/detail-sources.json')['sets']:
        key = batch['id']
        p = packets.pop(key)
        rows = batch['rows']
        if (digest(root/'public'/p['path']) != p['sha256'] or sum(r[5] for r in rows) != p['faces']
                or sum(r[4] for r in rows) != p['masked']):
            raise ValueError('Bad replacement receipt '+key)
        for i, name, original, prior, _, count in rows:
            if count <= 0:
                raise ValueError('Empty replacement '+name)
            entry = results[batch['source'], i]
            if any(a[0] == key for a in entry):
                raise ValueError('Duplicate receipt '+key)
            entry.append((key, name, original, prior, count))
    if packets:
        raise ValueError('Missing source ledger '+str(list(packets)))
    return results


def policy(source, group, name, references, assembly):
    if group in ('blue', 'yellow'):
        return 'vehicle'
    if source == 'SouthB' and ((name.startswith('实梯景 ·') and 'lift' in references)
                               or (name.startswith('泰山时计 ·') and 'clock60' in references)):
        return 'new-extract'
    if group in SUCCESSORS and SUCCESSORS[group] in assembly:
        return 'separate-model'
    if ((group == 'market' and 'corner63' in references) or
            (group == 'green' and 'green63' in references and re.search('门塔|入口|北$|门厅|字模', name))):
        return 'frontage-review'
    return ''


def summarize(source, i, layers, receipt_rows, policy_key):
    group, name, mesh, _, _ = source.items[i]
    n = source.meshes[mesh][3]
    v, _, _ = source.mesh(i)
    bounds = box(v)
    levels = [layers[k][0] if k in layers else 0 for k in (0, 1)]
    kept = None
    lost = []
    if layers:
        kept = box(np.concatenate([b for _, b in layers.values()]))
        lost = dropped(bounds, kept)
    for packet, label, original, prior, _ in receipt_rows:
        if (label, original, prior) != (name, n, sum(levels)):
            raise ValueError(f'Unreviewed source change at {source.name}/{i} in {packet}')
    status = policy_key or ('not-selected' if not layers else 'shortened' if lost else 'selected')
    if receipt_rows:
        status = 'packet'
    # Upper floors may share XZ. Export Blender height as a separate field,
    # never as absolute game height.
    return dict(source=source.name, row=i, mesh=mesh, group=group, name=name, kind=role(name),
                original=n, lod=levels, state=status, lost=lost,
                bounds=bounds.round(4).tolist(), kept=kept.round(4).tolist() if layers else None,
                packets=[p[0] for p in receipt_rows], recovered=sum(p[-1] for p in receipt_rows))


def survey(sync, fixed, names=DEFAULT, root=ENGINE):
    selected = selected_rows(sync/'selected.json')
    catalogue = read(fixed)
    installed = {part for site in catalogue['sites'] for part in site.get('retire', [])}
    supplements = receipt(root, catalogue)
    inputs = {'selected.json': digest(sync/'selected.json')}
    rows = []
    assigned = set()
    source_lock = read(HERE/'source-lock.json')
    # A model changed under a matching name/triangle count must not silently
    # inherit an old replacement. The signed ledger binds the original set.
    stale = set()
    for part, expected in source_lock.items():
        if part != 'selected.json':
            inputs[part] = digest(sync/part)
            if inputs[part] != expected:
                stale.add(Path(part).stem)
    for pair in list(supplements):
        if pair[0] in stale:
            del supplements[pair]
    for name in names:
        if not re.fullmatch(r'[a-zA-Z0-9_-]+', name):
            raise ValueError('Expected an extract name')
        source = Source(sync, name)
        for suffix in ('.bin', '.json'):
            if name+suffix not in inputs:
                inputs[name+suffix] = digest(sync/(name+suffix))
        for i, (group, label, *_) in enumerate(source.items):
            state = policy(name, group, label, names, installed)
            key = group, label
            if state == 'new-extract':
                layers = {}
            else:
                if key in assigned:
                    raise ValueError(f'Ambiguous legacy LOD identity {key}')
                assigned.add(key)
                layers = selected.get(key, {})
            rows.append(summarize(source, i, layers, supplements.pop((name, i), ()), state))
    if supplements:
        raise ValueError('Source records not found '+str(list(supplements)[:3]))
    unexpected, generated = [], Counter()
    for group, name in sorted(set(selected)-assigned):
        if group in ('blue', 'yellow') and name.startswith('R57 · '):
            generated['parked'] += 1
        elif (group, name) == ('corner', '07.1 · 前庭局部收口'):
            generated['apron'] += 1
        else:
            unexpected.append([group, name])
    return dict(schema=1, geometry=catalogue['geometry'], inputs=inputs, groups=len(set(r['group'] for r in rows)),
                counts=dict(Counter(r['state'] for r in rows)), generated=dict(generated),
                staleReceipts=sorted(stale), unboundSelections=unexpected, rows=rows)


def identity(row):
    return row['source'], row['group'], row['name']


def regressions(old, new):
    """Review new breaks, not the backlog. Reordering is harmless."""
    if old['schema'] != 1 or new['schema'] != 1:
        raise ValueError('Use the same receipt format')
    for group in new.get('staleReceipts', []):
        yield (group, '*', '*'), 'source changed, revalidate replacement receipts'
    current = {identity(row): row for row in new['rows']}
    if len(current) != len(new['rows']):
        raise ValueError('Duplicate object identity')
    for earlier in old['rows']:
        key = identity(earlier)
        row = current.pop(key, None)
        if earlier['state'] not in ('selected', 'shortened', 'packet'):
            continue
        if row is None:
            yield key, 'source removed or renamed'
        elif earlier['packets'] and not row['packets']:
            yield key, 'near replacement removed'
        elif not row['packets']:
            if not sum(row['lod']):
                yield key, 'absent from both LODs'
            elif set(row['lost'])-set(earlier['lost']):
                yield key, 'missing extents '+','.join(sorted(set(row['lost'])-set(earlier['lost'])))
            elif earlier['kept'] and (missing := dropped(np.asarray(earlier['kept']), np.asarray(row['kept']))):
                yield key, 'retained geometry moved or shrank '+','.join(missing)
    for key, row in current.items():
        if row['kind'] in ('fitting', 'envelope') and row['state'] in ('shortened', 'not-selected'):
            yield key, 'new authored component absent or shortened'
    unbound = set(map(tuple, new['unboundSelections']))-set(map(tuple, old['unboundSelections']))
    for group, name in sorted(unbound):
        yield ('selected.json', group, name), 'orphaned selection'


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('sync', type=Path)
    parser.add_argument('fixed', type=Path)
    parser.add_argument('out', type=Path)
    parser.add_argument('--extra', action='append', default=[], help='add <name>.bin and <name>.json')
    parser.add_argument('--baseline', type=Path)
    args = parser.parse_args()
    report = survey(args.sync, args.fixed, (*DEFAULT, *args.extra))
    write(args.out, report)
    print(len(report['rows']), report['groups'], report['counts'], 'unbound:', len(report['unboundSelections']))
    if report['staleReceipts']:
        print('Review stale packet sources:', report['staleReceipts'])
    if args.baseline:
        issues = list(regressions(read(args.baseline), report))
        for key, issue in issues:
            print('/'.join(key), issue)
        if issues:
            raise SystemExit(1)


if __name__ == '__main__':
    main()

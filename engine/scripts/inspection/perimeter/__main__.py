# SPDX-License-Identifier: MIT
"""Run from the repository root with python -m scripts.inspection.perimeter."""
import argparse
import csv
import json
from pathlib import Path

from .audit import audit, EYE, MIN_GAP, STANCES
from .geometry import perimeter
from .source import read_source, read_json


def main():
    parser = argparse.ArgumentParser(description='Read-only DS01 cut-edge inspection')
    parser.add_argument('--survey', type=Path, default=Path('local/survey'))
    parser.add_argument('--out', type=Path, default=Path('local/inspection/perimeter'))
    parser.add_argument('--site', action='append', help='Site ID from walk.json. Repeat to select several')
    parser.add_argument('--step', type=float, default=.125, help='Maximum spacing in metres')
    args = parser.parse_args()
    groups = read_json(args.survey/'groups.json')
    sites = {s['id']: s for s in read_json(args.survey/'walk.json')['sites']
             if not s.get('existing') and s.get('terrain')}
    wanted = list(dict.fromkeys(args.site)) if args.site else list(sites)
    if not wanted or not set(wanted).issubset(sites):
        parser.error('Choose from sites with an excavation: ' + ', '.join(sites))
    inputs = args.survey/'inputs.json'
    results = dict(schema=1, source=read_json(inputs)['rev'] if inputs.exists() else None,
                   families=list(groups), stepM=args.step, gapThresholdM=MIN_GAP, eyeHeightM=EYE,
                   cameraOffsetsM=STANCES, sites=[])
    samples = []
    for key in wanted:
        site = sites[key]
        boundary = perimeter(site, args.step)
        source = read_source(args.survey, groups, boundary.polygon)
        report, rows = audit(site, source, boundary)
        del source
        results['sites'].append(report)
        samples.extend(rows)
        print(key, report['observedM'], '/', report['perimeterM'], 'm observed',
              json.dumps(report['modes'], separators=(',', ':')), flush=True)
    args.out.mkdir(parents=True, exist_ok=True)
    (args.out/'perimeter.json').write_text(json.dumps(results, ensure_ascii=False,
                                               allow_nan=False, indent=2)+'\n', encoding='utf-8')
    with (args.out/'perimeter.csv').open('w', newline='', encoding='utf-8') as f:
        cols = ['site', 'mode', 'sample', 'intervalM', 'deltaM', 'groundY', 'wallY',
                'horizontal', 'clear3m', 'rimFace', 'wallFace', 'eye', 'target']
        writer = csv.DictWriter(f, cols)
        writer.writeheader()
        writer.writerows(samples)


if __name__ == '__main__':
    main()

# SPDX-License-Identifier: MIT
"""Install or verify two independently streamed buildings in one terrain layer."""
import argparse
from hashlib import sha256
import json
from pathlib import Path
import shutil
import sys
from tempfile import TemporaryDirectory

import numpy as np

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[2]
sys.path[:0] = [str(HERE), str(ROOT/'scripts'), str(ROOT/'scripts/campus')]
from common import binary, compact, zipped
from inspection.districts.registry import record
from surface import contact_pages
from plots import PINS, Survey
import history
import yanshan

LAYER = 'campus/exteriors.bin.gz'
SITES = {
    'house14': ('history', 'LS-012', '十四号楼', '383469182', history,
                'FeiYi-od · PR 30。沿用西、东入口的场地版。北坎和照片推定纵坡另存研究稿。'),
    'ys8': ('yanshan', 'YS-006', '燕山区研究生宿舍 8 栋', '613936877', yanshan,
            'long45343 · PR 43。楼体采用地形校正后的台地高程，北侧车棚、小院和两端坡口就近接地。')
}
STOPS = {
    'house14': [
        ('arrival', '西门', [-654.65, -2.07, 92.30], [-648.3, .4, 92.2]),
        ('east', '东门', [-594.5, -1.3, 93.75], [-611.5, .6, 93.3]),
    ],
    'ys8': [
        ('arrival', '南街', [-103, 6.74, -591.7], [-104, 9.2, -598.3]),
        ('cafe', '咖啡小院', [-119.9, 6.46, -610], [-113.5, 8.7, -608.6]),
        ('shed', '北侧车棚', [-85, 5.46, -625.1], [-85, 7.55, -619.3]),
    ]
}


def locations(model, title, area):
    owner = 'district.' + model.asset
    entries = [dict(id=owner, name=title, p=model.origin.tolist(),
                    view=dict(kind='model', asset=model.asset))]
    anchors = []
    for key, label, p, target in STOPS[model.asset]:
        anchor = owner + '.' + key
        anchors.append(anchor)
        stop = dict(travel=True, target=target)
        if model.asset == 'house14':
            stop['aliases'] = [title+label, '14号楼'+label]
            if key == 'arrival':
                stop['aliases'].append(SITES[model.asset][1])
        entries.append(dict(id=anchor, name=title+' · '+label, p=p, tags=['district.'+area], anchor=stop))
    size = [48, 18, 22] if model.asset == 'house14' else [73, 39, 35]
    center = model.origin + [0, size[1]*.5-3, 0]
    entries.append(dict(id=owner+'.zone', name=title, p=center.tolist(),
                        zone=dict(size=size, place=True, priority=8)))
    for p, source, yaw, tag, i in model.seats:
        width, depth, label = (.62, .28, '树凳') if tag == 'bench' else (.38, .38, '餐椅')
        height = round(float(p[1]-yanshan.BASE-.025), 4)
        entries.append(dict(id=f'{owner}.{tag}.{i}', name='咖啡小院 · '+label, yaw=float(yaw),
            p=(p-[0, height/2, 0]).round(5).tolist(),
            body=dict(mode='fixed', shape='box', size=[width, height, depth], friction=.68),
            seat=dict(slots=[dict(id='place', at=[0, height/2, -.06 if tag == 'bench' else 0], height=height, depth=depth, source=source)])))
    return entries, anchors


def build(source, out):
    atlas_file = Path('content/campus/atlas.json')
    book_file = Path('content/authoring/districts/index.json')
    survey = Survey(ROOT)
    atlas = survey.atlas
    book = json.loads((ROOT/book_file).read_bytes())
    book['sites'] = [r for r in book['sites'] if r['asset'] not in SITES]
    (out/book_file).parent.mkdir(parents=True, exist_ok=True)
    (out/book_file).write_bytes(compact(book))
    pack = dict(schema=1, id='campus.exteriors', title='历史建筑与燕山宿舍', map='campus',
                requires=['campus.world'], models={}, entities=[])
    layer = dict(schema=1, name='exteriors', geometry=PINS['geometry'], contact=PINS['contact'],
                 parentLayer=PINS['architecture'], models={}, regions={}, placements=[],
                 pages=[], supports=[], materials={})
    pages = []
    for model in (history.house(ROOT.parent, source), yanshan.dorm(ROOT.parent, survey)):
        asset = model.save(out)
        key = model.asset
        area, code, name, parcel, module, note = SITES[key]
        pack['models'][key] = asset['path']
        entries, anchors = locations(model, name, area)
        pack['entities'].extend(entries)
        summary = record(out, site=model.site, area=area, codes=[code], name=name,
            owner='district.'+key, anchors=anchors, origin=module.MODULE, signature=module.SOURCE,
            asset=asset, parts=model.parts, parcel=parcel, parents=model.parents,
            roles=model.roles, materials=model.palette, note=note)
        lo, hi = np.asarray(summary['bounds'])[:, [0, 2]]
        layer['models'][key] = asset['sha256']
        layer['regions'][key] = np.r_[np.floor(lo), np.ceil(hi)].astype(int).tolist()
        layer['placements'].append(survey.cut(parcel, model.site, asset))
        for group, mesh in model.contacts.items():
            kind = 'exteriors-'+key+'-'+group
            support = group != 'shell'
            for row, data in contact_pages('floor' if support else 'wall', np.concatenate(mesh)):
                row[2] = kind
                layer['pages'].append(row)
                pages.append(data)
            if support:
                layer['supports'].append(kind)
            layer['materials'][kind] = 'wood' if group == 'furniture' else 'stone'
    blob = zipped(binary(layer, b''.join(pages)), 7)
    (out/'public/campus').mkdir(parents=True, exist_ok=True)
    (out/'public'/LAYER).write_bytes(blob)
    ref = dict(path=LAYER, bytes=len(blob), sha256=sha256(blob).hexdigest())
    atlas['layers'] = [r for r in atlas['layers'] if r['path'] != LAYER] + [ref]
    for name, doc in [(atlas_file, atlas), (Path('content/packs/campus.exteriors.json'), pack)]:
        (out/name).parent.mkdir(exist_ok=True, parents=True)
        (out/name).write_bytes(compact(doc)+b'\n')
    print('contacts', sum(r[3] for r in layer['pages']), 'layer bytes', len(blob))


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('source', type=Path, help='Rebuilt models/house14 candidate.glb')
    parser.add_argument('--install', action='store_true', help='Write reviewed outputs instead of comparing')
    args = parser.parse_args()
    (ROOT/'local').mkdir(exist_ok=True)
    with TemporaryDirectory(dir=ROOT/'local') as tmp:
        staging = Path(tmp)
        build(args.source, staging)
        for file in sorted(staging.rglob('*')):
            if not file.is_file():
                continue
            dest = ROOT/file.relative_to(staging)
            if dest.exists() and file.read_bytes() == dest.read_bytes():
                continue
            if not args.install:
                raise SystemExit('Generated file differs: '+str(file.relative_to(staging)))
            dest.parent.mkdir(exist_ok=True, parents=True)
            shutil.copyfile(file, dest)

# SPDX-License-Identifier: MIT
"""Stage a pre-relief Qilin stand trial. Never write to a signed campus."""
import argparse
from hashlib import sha256
import json
import shutil
from pathlib import Path
import sys
from tempfile import TemporaryDirectory

import numpy as np

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[2]
sys.path[:0] = [str(ROOT/'scripts'), str(ROOT/'scripts/campus'), str(HERE.parent)]
from stand import stand, linear, ASSET, AXES, ORIGIN, SITE, SOURCE
from inscription import CREST, LETTERS
from inspection.districts.registry import record
from inspection.gzip_stamp import pinned
from supports import pages
from rebase import ref, zipped

INDEX = Path('content/authoring/districts/index.json')
ATLAS = Path('content/campus/atlas.json')
LAYER = 'campus/qilinstand.bin.gz'


def build(out, survey):
    atlas = json.loads(ATLAS.read_bytes())
    layers = {r['path']: r['sha256'] for r in atlas['layers']}
    if survey['geometry'] != atlas['geometry']['sha256'] or survey['road'] != layers['campus/roadbed.bin.gz']:
        raise ValueError('Re-run the west straight survey on this atlas')
    if LAYER in layers or 'campus/relief.bin.gz' != atlas['layers'][-1]['path']:
        raise ValueError('Expected the unmodified campus with its final relief layer')
    # The old elevation bake was signed against the old layer stack. Only
    # the scratch copy uses the documented pre-bake layout.
    atlas['layers'].pop()
    model = stand()
    for key, label, color, style in [('bank', '两端原坡收边', '#638f49', 'slab'),
                                      ('returns', '看台侧挡墙', '#728383', 'slab')]:
        if survey.get(key):
            t = (np.asarray(survey[key])-ORIGIN) @ np.array(AXES).T
            model.add(key, label, t, style, linear(color),
                      SOURCE.replace('stand.py', 'grade.ts'), color, 'floor' if key == 'bank' else 'wall')
            model.contact('bank' if key == 'bank' else 'wall', t)
    asset = model.save(out)
    path = out/'public'/asset['path']
    blob = pinned(path.read_bytes())
    path.write_bytes(blob)
    asset['sha256'] = sha256(blob).hexdigest()
    # Reuse the campus slope shader for just the clipped turf triangles.
    # Profile 8 uses the same procedural blades and grain as the sports bank.
    gl = model.gl
    slab = next(node for node in gl['nodes'] if node['name'] == ASSET+'.slab')
    primitive = gl['meshes'][slab['mesh']]['primitives'][0]
    bank = next(part for part in model.parts if part['id'] == SITE+'.bank')
    decks = Path('src/adapters/surfaceDecks.json')
    profiles = json.loads(decks.read_bytes())
    profiles[ASSET] = dict(sha256=asset['sha256'], parts=[dict(
        name=slab['name'], material=gl['materials'][primitive['material']]['name'], axis=0,
        vertices=gl['accessors'][primitive['attributes']['POSITION']]['count'],
        faces=gl['accessors'][primitive['indices']]['count']//3,
        runs=[[bank['firstFace'], bank['faces'], 8]])])
    (out/decks).parent.mkdir(exist_ok=True, parents=True)
    (out/decks).write_bytes((json.dumps(profiles, separators=(',', ':'), ensure_ascii=False)+'\n').encode())
    parts = [HERE/f for f in ('stand.py', 'inscription.py', 'grade.ts', 'install.py')]
    signature = sha256(b''.join(f.read_bytes().replace(b'\r\n', b'\n') for f in [*parts, LETTERS, CREST]))
    book = json.loads(INDEX.read_bytes())
    book['sites'] = [s for s in book['sites'] if s['id'] != SITE]
    (out/INDEX).parent.mkdir(exist_ok=True, parents=True)
    (out/INDEX).write_text(json.dumps(book), encoding='utf8')
    summary = record(out, site=SITE, area='qilin_south', codes=[], name='启林南运动场 · 西侧主席台',
                     owner='district.qilinstand', anchors=['district.qilinstand.track'],
                     origin=SOURCE, signature=signature.hexdigest(), asset=asset, parts=model.parts,
                     parcel='875393855', parents=model.parents, materials=model.palette, roles=model.roles,
                     note='西直道中央校训墙、主席台、两侧踏步与三排蓝看台。按实拍比例估算，非测绘。')
    page = out/INDEX.parent/(SITE+'.json.gz')
    page.write_bytes(pinned(page.read_bytes()))
    summary['digest'] = sha256(page.read_bytes()).hexdigest()
    updated = json.loads((out/INDEX).read_bytes())
    updated['sites'] = [summary if s['id'] == SITE else s for s in updated['sites']]
    (out/INDEX).write_bytes((json.dumps(updated, ensure_ascii=False, indent=2)+'\n').encode())
    rows, body = [], bytearray()
    materials = {}
    for key, pieces in sorted(model.contacts.items()):
        kind = ASSET+'-'+key
        materials[kind] = {'rail': 'metal', 'bank': 'soil'}.get(key, 'stone')
        for row, data in pages(np.concatenate(pieces), kind):
            rows.append(row)
            body.extend(data)
    mount = dict(site=SITE, asset=ASSET, sha256=asset['sha256'], grid=[],
                 survey=dict(road=survey['road'], grid=survey['grid']),
                 physical=[], render=survey['render'])
    lo, hi = np.asarray(summary['bounds'])[:, [0, 2]]
    layer = pinned(zipped(dict(schema=1, name=ASSET, geometry=survey['geometry'],
        contact=atlas['contact']['sha256'], parentLayer=layers['campus/architecture.bin.gz'],
        models={ASSET: asset['sha256']}, regions={ASSET: np.r_[np.floor(lo), np.ceil(hi)].astype(int).tolist()},
        pages=rows, supports=[ASSET+'-'+k for k in ('steps', 'bank') if k in model.contacts],
        materials=materials, placements=[mount]), body))
    (out/'public/campus').mkdir(exist_ok=True)
    (out/'public'/LAYER).write_bytes(layer)
    atlas['layers'].append(ref(LAYER, layer))
    (out/'content/packs').mkdir(parents=True)
    (out/'content/packs/campus.qilinstand.json').write_bytes((HERE/'pack.json').read_bytes())
    (out/ATLAS).parent.mkdir(exist_ok=True, parents=True)
    (out/ATLAS).write_bytes((json.dumps(atlas, ensure_ascii=False, indent=2)+'\n').encode())
    print(len(rows), 'contact pages,', len(layer), 'bytes,', summary['bounds'])


if __name__ == '__main__':
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument('survey', type=Path)
    cli.add_argument('out', type=Path, help='New trial folder, or an existing trial with --verify')
    cli.add_argument('--verify', action='store_true', help='Rebuild and compare the seven generated files')
    args = cli.parse_args()
    if Path.cwd().resolve() != ROOT:
        cli.error('Run from engine/')
    with TemporaryDirectory() as tmp:
        dest = Path(tmp)
        build(dest, json.loads(args.survey.read_bytes()))
        if not args.verify:
            args.out.mkdir(parents=True, exist_ok=False)
            for folder in ('public', 'content', 'src'):
                shutil.copytree(ROOT/folder, args.out/folder)
        for file in sorted(dest.rglob('*')):
            if file.is_file():
                target = args.out/file.relative_to(dest)
                if args.verify:
                    if file.read_bytes() != target.read_bytes():
                        raise SystemExit('Stale stand output: '+str(target))
                else:
                    target.write_bytes(file.read_bytes())

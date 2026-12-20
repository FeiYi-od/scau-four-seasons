# SPDX-License-Identifier: MIT
"""Offline assembly of the R3.5 insert. Input must be the unmodified host files."""
import argparse
import gzip
import json
import sys
from hashlib import sha256
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / 'campus'))
from common import compact, zipped
from assembly import glb, ORIGIN
from contact import contacts


def pretty(path, data):
    path.write_text(json.dumps(data, ensure_ascii=False, indent=2)+'\n')


def digest(b):
    return sha256(b).hexdigest()


def install(base, directory):
    index = Path('content/authoring/districts/index.json')
    registry = json.loads(index.read_bytes())
    site = next(s for s in registry['sites'] if s['asset']=='qilin37')
    page = index.parent / 'qilin-south-37.json.gz'
    model = Path('public/models/qilin37.glb.gz')
    layer = Path('public/campus/qilin.bin.gz')
    host = (base / model).read_bytes()
    packet = (base / page).read_bytes()
    contact = (base / layer).read_bytes()
    if (digest(host),digest(packet),digest(contact)) != (
        '8d71702c7cfbf9e473fe6833146f2b1f2d2f64b7325f4d6304e7b9bdf4c77204',
        '22186123eb44dbddf8a54aec40a13cec4cbf938e2e347b4fcdf5a0f6030fddc5',
        'd0f8deb5024aaedc2ef2b7cd521aaeac889f4ab422703a9a0f0102e74e3b5ede'):
        raise ValueError('Need the pre-insert host, source page and contacts from c25a94b')
    content = json.loads(Path('content/packs/campus.qilin.json').read_bytes())
    owner = np.array(next(e['p'] for e in content['entities'] if e['id']==site['owner']))
    source = json.loads(gzip.decompress(packet))
    if source['sha256'] != site['sha256']:
        raise ValueError('Host Blender source changed')
    original = sum(o['triangles'] for o in source['objects'])
    pack = json.loads((directory / 'parts.json').read_bytes())
    # Material partitions, door pivots and the island contact mesh address
    # the ordered R3.5 object list. A re-ordered blend needs a new mapping.
    keys = '\n'.join(o['name'] for o in pack['parts']).encode('utf-8')
    if digest(keys) != 'a7b3a0f00538b7f9f7f72cc77ace9a8828d13ac770d8efaf8f330d9fbcec48d4':
        raise ValueError('Unexpected R3.5 object order, recheck assembly and contacts')
    built = zipped(glb(gzip.decompress(host), source, directory, pack, owner))
    binding = digest(built)
    layer_blob = zipped(contacts(gzip.decompress(contact), binding, directory), 7)
    annex = dict(source=pack['source'], sha256=pack['sha256'], author='endneverend',
                 revision='45a8cbecb489ef84a6ef76cdf3997adaf8854dcb', origin=ORIGIN.tolist(),
                 objects=len(pack['parts']), triangles=sum(o['triangles'] for o in pack['parts']),
                 anchor='district.qilin37.studio', hostGLBSHA256=digest(host))
    source.update(glbSHA256=binding, annex=annex)
    page_blob = zipped(compact(source))
    bounds = np.array([o['bounds'] for o in source['objects']])
    note = '南立面首层三跨嵌入数学与信息学院、软件学院科创展厅与计维工作室。开间、门扇开启及步行线为游戏装配推定。'
    site.update(digest=digest(page_blob), bytes=len(page_blob), objects=len(source['objects']),
                glbSHA256=binding, annex=annex, bounds=[bounds[:,0].min(0).tolist(), bounds[:,1].max(0).tolist()])
    if note not in site['note']:
        site['note'] += note
    for key in (annex['anchor'],'district.qilin37.gallery'):
        if key not in site['anchors']:
            site['anchors'].append(key)
    atlas_path = Path('content/campus/atlas.json')
    atlas = json.loads(atlas_path.read_bytes())
    ref = next(r for r in atlas['layers'] if r['path']=='campus/qilin.bin.gz')
    current = digest(layer.read_bytes())
    if current != ref['sha256'] or current not in (digest(contact), digest(layer_blob)):
        raise ValueError('Qilin contact layer changed, merge affected pages independently')
    if digest(page.read_bytes()) not in (digest(packet), digest(page_blob)):
        raise ValueError('Qilin 37 source page changed, recheck source bindings')
    ref.update(bytes=len(layer_blob), sha256=digest(layer_blob))
    # The host tile finish is intentionally keyed by the compressed asset.
    tile_path = Path('src/adapters/campusTiles.ts')
    tile = tile_path.read_text()
    old = digest(model.read_bytes())
    if old not in (digest(host), binding) or tile.count(old) != 1:
        raise ValueError('Recheck qilin37 finish binding')
    tile_path.write_text(tile.replace(old,binding))
    layer.write_bytes(layer_blob)
    page.write_bytes(page_blob)
    model.write_bytes(built)
    pretty(index, registry)
    atlas_path.write_bytes(compact(atlas)+b'\n')
    print('qilin37', binding, len(built), 'bytes, triangles delta',
          sum(o['triangles'] for o in source['objects'])-original)
    print('source page', site['digest'], site['bytes'], 'bytes, bounds', site['bounds'])
    print('qilin contacts', ref)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('base', type=Path)
    parser.add_argument('directory', type=Path)
    args = parser.parse_args()
    install(args.base, args.directory)

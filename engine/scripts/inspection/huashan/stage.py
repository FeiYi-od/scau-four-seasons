# SPDX-License-Identifier: MIT
"""Prepare a private, offline copy of the audited Huashan inputs only."""
import argparse
from hashlib import sha256
import json
from pathlib import Path
import shutil
import struct

HERE = Path(__file__).resolve().parent
BASE = Path('content/authoring/huashan/base')
INPUTS = {
    "navigation.bin.gz": "441e57f8a521f6a44afda3dc20abb01d2b907187860160fda6e2e6260d9fedb7",
    "roadbed.bin.gz": "fa4f9211614f41aa6df7a4e47b0a348ce2308d671986143d481db6efb2b904a4",
    "architecture.bin.gz": "19979aec2c9156b0ce36dc73aca8dc8df4dea0b86f96cfb3fcbc1cc5c3878408",
    "surface.bin.gz": "ace3d87bafe448da4038c346078cdb255c5dc60791b66d6b9aea1290c7592236",
    "scene.wsp": "e74b7c7ef72a54c369af5f9863853078583037fc7ad347261bf22000b94cd5f2",
}


def checked(data, expected):
    if sha256(data).hexdigest() != expected:
        raise ValueError('Source drift: expected ' + expected)
    return data


def geometry(atlas):
    ref = atlas['geometry']
    public = Path('public/campus')
    storage = ref['storage']
    files = [b''.join(p.read_bytes() for p in sorted(public.glob('scene.???.wsp'))),
             (public/'scene.revision.wsp').read_bytes()]
    for key, data in zip(('base', 'revision'), files):
        checked(data, storage[key]['sha256'])
    return checked(b''.join(files[j][i:i+n] for j,i,n in storage['spans']), INPUTS['scene.wsp'])


def stage(source, dest):
    dest.mkdir(parents=True, exist_ok=False)
    (dest/'tmp').mkdir()
    (dest/'home').mkdir()
    (dest/'output').mkdir()
    (dest/'inputs').mkdir()
    (dest/'audited').mkdir()
    pins = json.loads((HERE/'pins.json').read_bytes())
    for key, digest in pins['files'].items():
        src = source/key
        if src.is_symlink() or not src.resolve().is_relative_to(source.resolve()):
            raise ValueError(key)
        data = checked(src.read_bytes(), digest)
        (dest/'audited'/src.name).write_bytes(data)
    atlas = json.loads(Path('content/campus/atlas.json').read_bytes())
    for name, digest in INPUTS.items():
        if name == 'scene.wsp':
            data = geometry(atlas)
        else:
            file = (BASE if name in ('navigation.bin.gz','roadbed.bin.gz') else Path('public/campus'))/name
            data = checked(file.read_bytes(), digest)
        (dest/'inputs'/name).write_bytes(data)
    plots = json.loads(Path('content/campus/plots.json').read_bytes())
    plots = [dict(id=p['id'],plot=p) for p in plots if p['area']=='huashan']
    (dest/'inputs'/'plots.json').write_text(json.dumps(plots))
    shutil.copyfile(HERE/'generate.py',dest/'generate.py')
    # No personal directories, repository, sockets, system temp or user packages.
    d = json.dumps(str(dest.resolve()))
    rules = ['(version 1)', '(allow default)', '(deny network*)',
             '(deny file-read* (subpath "/Users") (subpath "/Volumes") (subpath "/private/var/folders") (subpath "/private/tmp"))',
             '(allow file-read* (subpath '+d+'))', '(deny file-write*)',
             '(allow file-write* (subpath '+json.dumps(str(dest.resolve()/'output'))+') (literal "/dev/null"))']
    for folder in dest.resolve().parents:
        rules.append('(allow file-read-metadata (literal '+json.dumps(str(folder))+'))')
    (dest/'policy.sb').write_text('\n'.join(rules)+'\n')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('source', type=Path)
    parser.add_argument('dest', type=Path)
    args = parser.parse_args()
    stage(args.source, args.dest)

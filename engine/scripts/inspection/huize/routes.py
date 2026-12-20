# SPDX-License-Identifier: MIT
"""Reuse the authored indoor routes in an inspected, separately built installation."""
from argparse import ArgumentParser
from pathlib import Path
import shutil
from assemble import checked_grade
from bundle import ATLAS, LAYER, checksum, compact, read, require


def prepare(original, installed, output, grade=None):
    # Do not edit the source assembly's evidence, the compiled world or a replay.
    # The new fixture records both identities and will be recompiled by the walks.
    previous = read(original/'evidence.json')
    dist = installed/'dist/worlds/campus'
    manifest = read(dist/'meta.json')['manifest']
    item = manifest['maps']['campus']
    file = dist/item['path']
    require(checksum(file) == manifest['files'][item['path']]['sha256'], 'Build manifest differs')
    built = read(file)
    atlas = read(installed/ATLAS)
    require(built['version'] == item['version'] and built['atlas']['layers'] == atlas['layers'], 'Stale build')
    for key, label in [('geometry','atlas'), ('contact','contact')]:
        require(built['atlas'][key]['sha256'] == atlas[key]['sha256'] == previous[label], 'Different '+key)
    active = atlas['layers']
    wanted = checked_grade(original,grade)[0]['layers'] if grade else previous['layers']
    require(active == wanted or
            (active[:-1] == wanted and active[-1]['path'] == LAYER), 'Different input layers')
    for layer in active:
        require(checksum(installed/'public'/layer['path']) == layer['sha256'], 'Layer changed')
    for site in previous['placements']:
        model = built['models'][site['asset']]
        require(model['sha256'] == site['sha256'] == checksum(installed/'public'/model['path']),
                'Different model '+site['asset'])
    records = ('source.json', 'dorm9-proof.json', 'dorm9-path.json')
    hashes = {f:checksum(original/f) for f in records}
    require(read(original/'source.json')['roof']['status'] == 'game-addition', 'Unrecognised roof route')
    require(read(original/'dorm9-proof.json')['sha256'] == built['models']['dorm9']['sha256'], 'Dorm route mismatch')
    output.mkdir(parents=True)
    for name in ('content','public','src'):
        (output/name).symlink_to((installed/name).resolve(),target_is_directory=True)
    for name in records:
        shutil.copyfile(original/name,output/name)
        require(checksum(output/name) == hashes[name], 'Route changed during copy')
    shutil.copyfile(original/'evidence.json',output/'source-evidence.json')
    report = dict(schema=1,kind='route-fixture',version=built['version'],world=checksum(file),layers=active,
                  donor=previous['version'],original=checksum(original/'evidence.json'),routes=hashes)
    (output/'evidence.json').write_bytes(compact(report)+b'\n')
    print('Route fixture',report['version'],'from',report['donor'])


if __name__ == '__main__':
    p = ArgumentParser(description=__doc__)
    for name in ('assembly','built','out'):
        p.add_argument(name,type=Path)
    p.add_argument('--grade',type=Path)
    a = p.parse_args()
    prepare(a.assembly,a.built,a.out,a.grade)

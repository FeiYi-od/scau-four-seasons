# SPDX-License-Identifier: MIT
"""Reject invalid copies without writing to the source package or the base map."""
from argparse import ArgumentParser
from pathlib import Path
import shutil
from tempfile import TemporaryDirectory

from bundle import ATLAS, INDEX, MEDIA, checksum, compact, inspect, mount, read


def checks(root, package, expected):
    inspect(package,expected)
    with TemporaryDirectory() as tmp:
        home = Path(tmp)
        sample = home/'copy'
        shutil.copytree(package,sample)
        revised = home/'assembly'
        (revised/'content/campus').mkdir(parents=True)
        atlas = read(root/ATLAS)
        parent = next(f for f in atlas['layers'] if f['path'] == 'campus/architecture.bin.gz')
        parent['sha256'] = '0'*64
        (revised/ATLAS).write_bytes(compact(atlas))
        def fail(case, parent, input, wanted, reason):
            path = home/case
            try:
                mount(parent,input,path,wanted)
            except ValueError as error:
                if reason not in str(error) or path.exists():
                    raise
                print(case, 'rejected before installation')
                return
            raise RuntimeError('Unexpected acceptance '+case)
        fail('stale-parent',revised,package,expected,'structure layer')
        fail('bad-index',root,package,'0'*64,'approved digest')
        with (sample/MEDIA[1]).open('ab') as f:
            f.write(b'!')
        fail('bad-contact',root,sample,expected,'Changed input')
        shutil.copyfile(package/MEDIA[1],sample/MEDIA[1])
        with (sample/MEDIA[3]).open('ab') as f:
            f.write(b'!')
        fail('bad-model',root,sample,expected,'Changed input')
        # Existing files must survive even a valid package.
        try:
            mount(root,package,sample,expected)
        except ValueError as error:
            if 'destination' not in str(error) or checksum(sample/INDEX) != expected:
                raise
            print('existing output left intact')
            return
        raise RuntimeError('Reused existing output')


if __name__ == '__main__':
    p = ArgumentParser(description=__doc__)
    p.add_argument('assembly',type=Path)
    p.add_argument('bundle',type=Path)
    p.add_argument('--expect',required=True)
    a = p.parse_args()
    checks(a.assembly,a.bundle,a.expect)

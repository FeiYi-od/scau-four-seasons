# SPDX-License-Identifier: MIT
"""Build the R74.4 local detail layer from the verified Blender rebuild.
Normal HTML builds use the shipped data and need only the Python standard library.
"""
import argparse
import gzip
import hashlib
import json
import struct
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent
KEYS = ['relief', 'steps', 'lamps', 'roots']


def pack():
    blocks = [(ROOT/(k+'.bin')).read_bytes() for k in KEYS]
    data = struct.pack('<4s4I', b'W744', *map(len, blocks)) + b''.join(blocks)
    raw = gzip.compress(data, compresslevel=9, mtime=0)
    (ROOT/'detail744.gz').write_bytes(raw)
    print(json.dumps(dict(bytes=len(raw), sha256=hashlib.sha256(raw).hexdigest(),
                          sections=dict(zip(KEYS, map(len, blocks)))), indent=2))


if __name__ == '__main__':
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument('terrain', nargs='?', type=Path, help='Wushan/terrain74 with model/, checked/, initial/')
    ap.add_argument('--join', action='store_true', help='Reuse the four locally exported .bin files')
    a = ap.parse_args()
    if not a.join:
        if not a.terrain:
            ap.error('Specify Wushan/terrain74 or use --join')
        terrain = a.terrain.resolve()
        model = terrain/'model'
        report = json.loads((terrain/'checked/reopen.json').read_text(encoding='utf-8'))
        if report['refinement']['refined_cells'] != 3450 or report['refinement']['max_delta_m'] > .0002:
            raise ValueError('Expected the verified R74.4 model')
        digest = hashlib.sha256((model/'final.npz').read_bytes()).hexdigest()
        if digest != '07159d45957a77c1f2db6feea02a59abbcdc5c8a5dc640dccae6332d6ae50d84':
            raise ValueError('The 2 m reference grid has changed. Check the campus alignment first.')
        for name in KEYS:
            subprocess.run([sys.executable, '-B', ROOT/('pack_'+name+'.py'), model], cwd=ROOT, check=True)
    pack()

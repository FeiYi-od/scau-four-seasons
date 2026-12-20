# SPDX-License-Identifier: GPL-3.0-only
"""Restore the twelve entrance glyphs from the exact TS13 facade, unchanged.

python3 -B scripts/inspection/ts13/banner.py "$D/raw" "$D/banner"
node --import tsx scripts/inspection/ts13/banner.ts "$D/banner"
"""
import gzip
import hashlib
import sys
from pathlib import Path

import numpy as np
from pack import GLB, base, compact

sys.dont_write_bytecode = True
checks = {'shop.py': '36877e04dbe86d65b4aa23b32a64a588c4b0618bea43342d0c5d0b23e992af7e',
          'shop_letters.json': '71a57e0856f764bf4e6723498bb32d0284f1f432ee91a242c620ffa41f9dfe08'}


class Inscription:
    """Observe West.line output. All other parts already exist in the WSP."""
    def __init__(self):
        self.groups = {}

    def box(self, *args, **kwargs):
        pass

    cylinder = beam = box

    def mesh(self, name, pts, faces, color):
        if name in ('入口英文', '入口中文'):
            if color != '#fff4ce':
                raise ValueError('changed sign paint')
            self.groups.setdefault(name, []).append((pts, faces))


def export(src, dst):
    folder = src/'source'
    for path, sha in checks.items():
        if hashlib.sha256((folder/path).read_bytes()).hexdigest() != sha:
            raise ValueError('stale TS13 source '+path)
    sys.path.insert(0, str(folder))
    import shop
    letters = Inscription()
    shop.fascia(shop.West(letters))
    glb = GLB()
    del glb.doc['extensionsRequired'], glb.doc['extensionsUsed']
    glb.doc['materials'] = [dict(name='TS13-lit', doubleSided=True,
        pbrMetallicRoughness=dict(baseColorFactor=[1, .90466, .61721, 1], roughnessFactor=.53, metallicFactor=.03),
        emissiveFactor=[.23, .208, .142])]
    for language, name, text in [('en', '入口英文', 'ENTRANCE'), ('zh', '入口中文', '超市入口')]:
        pts, indices, ranges = [], [], []
        signs = letters.groups[name]
        if len(signs) != len(text):
            raise ValueError('wrong number of entrance letters')
        for char, (vertices, faces) in zip(text, signs):
            first = len(indices)
            for face in faces:
                if len(face) not in (3, 4):
                    raise ValueError('unexpected face')
                for i in range(1, len(face)-1):
                    indices.append([len(pts)+face[j] for j in (0, i, i+1)])
            ranges.append(dict(char=char, firstFace=first, faces=len(indices)-first))
            # The facade uses the original TS13 platform (30 mm below the
            # interior finish) and absolute XY in the source's ENU frame.
            pts.extend([[x, base[1]-.030+z-shop.SILL, -y] for x, y, z in vertices])
        glb.node('ts13_sign_'+language, np.array(pts)-base, np.array(indices),
                 np.full((len(pts), 4), 255, 'u1'), 0)
        glb.doc['nodes'][-1]['extras'] = dict(sourceIds=['ts-shop-13.entrance.'+language],
            group=name, text=text, glyphs=ranges, source='src/districts/taishan/shop.py#fascia')
    data = gzip.compress(glb.finish(), compresslevel=9, mtime=0)
    pack = dict(schema=1, id='ts13sign', map='campus', title='泰山 13 栋 · 入口灯箱字',
        requires=['ts13'], models={'ts13sign':'models/ts13sign.glb.gz'},
        entities=[dict(id='ts13sign.letters', name='ENTRANCE · 超市入口', p=[0,0,0],
                       view=dict(kind='model', asset='ts13sign'))])
    dst.mkdir(parents=True, exist_ok=False)
    for path, raw in [('public/models/ts13sign.glb.gz', data), ('content/packs/ts13sign.json', compact(pack))]:
        (dst/path).parent.mkdir(parents=True, exist_ok=True)
        (dst/path).write_bytes(raw)
    print(hashlib.sha256(data).hexdigest(), len(data))


if __name__ == '__main__':
    export(*map(Path, sys.argv[1:]))

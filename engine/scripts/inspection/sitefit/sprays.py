# SPDX-License-Identifier: MIT
"""Resolve the foliage of trained trees, without replacing any of the wood."""
from plantings import Ledger, PINS, attach, check, generator, match_plants, save, world
from pathlib import Path
import argparse
import numpy as np


def compile_sprays(ledger, pack):
    # The generator and its seed are pinned in identity.py. Record leaf
    # membership at the source, before it is split into two render bands.
    generate, _ = generator(pack)
    base = generate.__globals__['_Plant']

    class Crown(base):
        def __init__(self, seed):
            super().__init__(seed)
            self.clusters = []
            self.foliage_mask = []
        def put(self, *args, **kwargs):
            super().put(*args, **kwargs)
            self.foliage_mask.append(np.zeros(len(self.pieces[-1]), dtype=bool))
        def clump(self, *args, **kwargs):
            super().clump(*args, **kwargs)
            self.foliage_mask[-1][:] = True
        def leaves(self, *args, **kwargs):
            super().leaves(*args, **kwargs)
            self.foliage_mask[-1][:] = True
        def foliage(self, center, radii, rgb, *args):
            self.clusters.append((center.copy(), radii.copy()))
            super().foliage(center, radii, rgb, *args)

    def select(site, item, p, col, bands):
        if item['kind'] != 'trees' or not item['source'].get('clusters'):
            return
        specimen = Crown(4200 + item['row'])
        specimen.tree(site['id'], item['source'], item['row'])
        for a, b in zip(specimen.finish(), (p, col, bands), strict=True):
            check(np.array_equal(a,b), 'Different source geometry '+item['key'])
        # Convert after the author's courtyard clearance correction. As in
        # the map registration, plan scale never acts on the height.
        scale = site['placement']['scale']
        item['sprays'] = [world(site, c)+[round(float(r), 4) for r in
            (rad[0]*scale, rad[2], rad[1]*scale)] for c,rad in specimen.clusters]
        item['yaw'] = site['placement']['angle']
        return np.concatenate(specimen.foliage_mask)

    matched=[]
    for item, ids in match_plants(pack, ('hs',), select=select):
        row=dict(source=item['key'],p=item['p'],faces=len(ids),yaw=item['yaw'],sprays=item['sprays'])
        matched.append((row, ids))
    check(sum(len(t['sprays']) for t,_ in matched) == 99, 'Changed host branches')
    return dict(schema=1, source=ledger.atlas['source'], geometry=ledger.atlas['geometry']['sha256'],
                planting=PINS['planting.json'],trees=[t for t,_ in matched],pages=attach(ledger,matched))


if __name__=='__main__':
    arg=argparse.ArgumentParser(description=__doc__)
    for name in ['upstream','lineage','out']:
        arg.add_argument('--'+name,type=Path,required=True)
    args=arg.parse_args()
    doc=compile_sprays(Ledger(Path('.'),args.lineage), args.upstream/'tools/site-geometry')
    print(len(doc['trees']),'trees,',len(doc['pages']),'pages,',sum(t['faces'] for t in doc['trees']),'leaf faces')
    save(args.out,doc)

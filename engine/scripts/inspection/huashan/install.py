# SPDX-License-Identifier: MIT
"""Bake the verified preview's output into the native game, never a staged manifest."""
import argparse
import json
from pathlib import Path

from batches import models
from apron import repair
from cuts import layer
from rebase import ATLAS, NAV, BED, LAYER, PUBLIC, load, rebind, ref, unpack, write, zipped
from stage import HERE, INPUTS

PACK = Path('content/packs/campus.hsroads.json')


def install(root, check=False):
    atlas = json.loads(ATLAS.read_bytes())
    info = json.loads((root/'sources.json').read_bytes())
    pack = dict(schema=1,id='campus.hsroads',title='华山 · 西湖步桥、院落与校舍',
                map='campus',requires=['campus.world'],models={},entities=[])
    output = {}
    meta,data = unpack((root/'layer.bin').read_bytes())
    patch = repair(atlas,meta['placements'][0])
    sites = models(root,info,output,pack,patch)
    for key,name,p,target,aliases in json.loads((HERE/'visits.json').read_bytes()):
        pack['entities'].append(dict(id='huashan.'+key,name=name,p=p,tags=['district.huashan'],
            anchor=dict(travel=True,target=target,aliases=aliases)))
    output[PACK] = (json.dumps(pack,ensure_ascii=False,indent=2)+'\n').encode()
    bus = {r['path']:r for r in atlas['layers']}
    nav = atlas['navigation']
    for row in (nav,bus[BED]):
        load(row)
    output[PUBLIC/NAV] = zipped(*unpack((root/'navigation.bin').read_bytes()))
    fresh = ref(NAV,output[PUBLIC/NAV])
    header, payload = unpack((root/'roadbed.bin').read_bytes())
    header['roadbed']['navigation'] = fresh['sha256']
    output[PUBLIC/BED] = zipped(header,payload)
    bed = ref(BED,output[PUBLIC/BED])
    for old,new in ((nav,fresh),(bus[BED],bed)):
        if old['sha256'] not in (new['sha256'],INPUTS[Path(old['path']).name]):
            raise ValueError('Unrelated edits in '+old['path'])
        old.update(new)
    rebind(atlas, output)
    output[PUBLIC/LAYER] = layer(meta,data,atlas,sites,info,root)
    entry = ref(LAYER,output[PUBLIC/LAYER])
    if LAYER in bus:
        load(bus[LAYER])
        bus[LAYER].update(entry)
    else:
        atlas['layers'].append(entry)
    print('Huashan',nav,bed,entry)
    write(atlas,output,check)


if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('root',type=Path)
    p.add_argument('--check',action='store_true')
    args=p.parse_args()
    install(args.root,args.check)

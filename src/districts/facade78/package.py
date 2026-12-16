# SPDX-License-Identifier: MIT
"""Collect selected modules, anchored at the same heights as the R74.4 survey mesh."""
import importlib.util
import json
from pathlib import Path
import sys

HERE=Path(__file__).resolve().parent
SRC=HERE.parent
sys.path.insert(0,str(SRC))
from scene import MeshCollector

ZONES={'south':'南区','center':'中心区','taishan':'泰山','qilin_south':'启林南'}
ADDONS={'shop':'taishan','zhiyuan':'taishan','library':'center'}
DEFAULT=list(ZONES)+list(ADDONS)


def read(path):
    return Path(path).read_text(encoding='utf-8')


def module(path):
    modname='r78_'+path.parent.name+'_'+path.stem
    spec=importlib.util.spec_from_file_location(modname,path)
    obj=importlib.util.module_from_spec(spec)
    sys.modules[modname]=obj
    spec.loader.exec_module(obj)
    return obj


def gather(keys,strict=True):
    collector=MeshCollector()
    inventory=json.loads(read(HERE/'fit.json'))
    pads=inventory['pads']
    ids=set()
    names=set()
    records={}
    for key in keys:
        zone=ADDONS.get(key,key)
        root=SRC/zone
        if key in ADDONS:
            status=json.loads(read(root/(key+'.json')))
            collector.district=zone
            collector.current=None
            module(root/(key+'.py')).build(collector)
            collector.current=None
        else:
            status=json.loads(read(root/'status.json'))
            collector.add(zone)
            if zone=='south' and 'south-xiangyuan' in collector.sites:
                from garden import courtyard
                collector.current=collector.sites['south-xiangyuan']
                collector._groups={}
                courtyard(module(root/'model.py').hall_frame(collector))
                collector.current=None
        built=[k for k in collector.sites if k not in records]
        sites={s['id']:s for s in status['sites']}
        if not built or (strict and set(built)!=set(sites)):
            raise ValueError(f'{key}: model/status disagree: {set(built)^set(sites)}')
        for row in [status,*status['sites']]:
            ids.update(map(str,row.get('replaceIds',[])))
            names.update(row.get('replaceNames',[]))
        for k in built:
            site=collector.sites[k]
            if site['pad'] not in pads:
                raise KeyError(f"No anchor for {k} ({site['pad']})")
            site.update(z=pads[site['pad']],source_module=key)
            records[k]=sites.get(k,{})
    used={s['pad'] for s in collector.sites.values()}
    if not ids<=used:
        raise ValueError(f'Unbuilt IDs requested for removal: {ids-used}')
    views={k:v for k,v in json.loads(read(HERE/'cameras.json')).items() if v[0] in keys}
    return collector,records,sorted(ids),sorted(names),inventory['patches'],views


if __name__=='__main__':
    c,records,ids,names,patches,views=gather(sys.argv[1:] or DEFAULT)
    print(json.dumps(c.report(),ensure_ascii=False,indent=1))
    print('Replaced parcels',ids,'Named objects',len(names),'Views',len(views))

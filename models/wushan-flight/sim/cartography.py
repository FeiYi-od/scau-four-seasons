# SPDX-License-Identifier: MIT
"""Pull offline navigation geometry from the same engine as land.py."""
import json,gzip,sys,pathlib
from collections import Counter
from installed import installed
p=pathlib.Path(sys.argv[1])
r=gzip.open(p/'public/campus/navigation.bin.gz').read()
j=json.loads(r[4:int.from_bytes(r[:4],'little')+4])
assert (j['x'],j['z'],j['cols'],j['rows'])==(-1600,-1152,3201,1985)
meta={k:j[k] for k in ['roads','boundary','districts','water','plazas','sport']}
_,models=installed(p,json.loads((p/'content/campus/atlas.json').read_text('utf8')))
meta['installed']=[[name,x,z] for _,name,(x,_,z),_ in models]
plots=json.loads((p/'content/campus/plots.json').read_text('utf8'))
meta['plots']=[i['shape'] for i in plots]
places=json.loads((p/'content/campus/locations.json').read_text('utf8'))
meta['extra']=[[i['name'].split(' · ')[0],i['p'][0],i['p'][2]] for i in places if i['name'] in ['华农酸奶文化馆','红满堂','惠泽亭','竹园宾馆','五号楼','南区游泳馆北侧','行政楼花径','芷园食堂','西南门','绿榕园南侧','稻香园南广场','工程学院侧阶','教一南侧','教二北侧','教六 · 圆厅与宽阶']]
meta['bridge']=[[a[0][0],a[0][2]] for a in j['viaduct'][::3]]+[[a[-1][0],a[-1][2]] for a in reversed(j['viaduct'][::3])]
src=pathlib.Path(__file__).resolve().parent
(src/'chart.json').write_text(json.dumps(meta,ensure_ascii=False,separators=(',',':')),encoding='utf8')
print(len(meta['plots']),len(j['roads']),str(plots[0]['shape'])[:85],j['districts'],Counter(o[1] for o in j['roads']).most_common(16))

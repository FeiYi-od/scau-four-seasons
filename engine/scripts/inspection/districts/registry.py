# SPDX-License-Identifier: MIT
"""Model-facing and source-facing records for regionally streamed places."""
from hashlib import sha256
import json,re
from common import compact,zipped

def classify(name):
    for label,keys in [
        ('seat','坐条|凳|座面|座板|椅面|椅背|座椅|座席|木椅|看台.*区'),
        ('furniture','组合柜|上铺与钢架|床单与枕被|宿舍床|木书桌'),
        ('appliance','分体外机|包边进风孔|出风罩|空调室外机'),
        ('lighting','顶灯|日光灯|壁灯|防潮灯'),
        ('fabric','床帘|蚊帐|窗后软帘|挂衣'),
        ('sign','导览|标志|匾额|题名|门牌|题字|告示|校徽|标识|校训|门额|楹联'),
        ('stair','级阶|石阶|台阶|楼梯|踏步|踏面|梯段|条石|坡道|接坡'),
        ('entry','入口|进门|门扇|门框|旋转门|南门|大门|铁栅门|门厅'),
        ('roof','屋面|檐|屋顶|脊|屋盖|雨棚|屋瓦|天台|[.]roof$|高位白框 · 退台与排风带'),
        ('window','窗|玻璃|百叶'),('plant','花台|植物|花槽|地被|植栽|树木|树冠|盆栽'),
        ('water','水面|泳池'),('floor','板面|地面|楼板|平台|路基|地坪|铺地|走廊|栈道|路面'),
        ('rail','栏|扶手'),('wall','墙|山墙'),('column','柱|支架|桥墩')]:
        if re.search(keys,name):return label
    return 'other'

def record(folder,*,site,area,name,codes,owner,anchors,origin,signature,asset,parts,
           parcel=None,note='',parents=None,route=None,materials=None,bindings=None,roles=None):
    directory=folder/'content/authoring/districts'
    directory.mkdir(exist_ok=True,parents=True)
    index=directory/'index.json'
    book=json.loads(index.read_bytes()) if index.exists() else dict(schema=1,sites=[])
    if any(s['id']==site or s['asset']==asset['asset']for s in book['sites']):raise ValueError('duplicate '+site)
    parts=[p for p in parts if p['asset']==asset['asset']]
    if not parts or len({p['id'] for p in parts})!=len(parts):raise ValueError('ambiguous source '+site)
    objects=[]
    parents=parents or {}
    for part in parts:
        address={k:part[k] for k in ('node','instance','firstFace','faces') if k in part}
        source=parents.get(part['id'],{})
        label=part['name']
        data=dict(id=part['id'],name=label,role=(roles or {}).get(part['id']) or classify(label),draw=[address],
                  source=source.get('source',origin),triangles=part['faces'],bounds=[part['min'],part['max']])
        for key in ('parent','mesh','collection','start'):
            if key in source:data[key]=source[key]
        if materials and source.get('materials'):data['materials']=source['materials']
        for key in ('room','floors'):
            if key in part:data[key]=part[key]
        objects.append(data)
    page=dict(schema=1,id=site,sha256=signature,glbSHA256=asset['sha256'],objects=objects,materials=materials or [])
    binary=zipped(compact(page))
    (directory/(site+'.json.gz')).write_bytes(binary)
    bounds=[[op(p[k][i] for p in parts) for i in range(3)]for k,op in [('min',min),('max',max)]]
    summary=dict(id=site,name=name,area=area,codes=codes,collection=name,asset=asset['asset'],
        owner=owner,anchors=anchors,source=origin,sha256=signature,glbSHA256=asset['sha256'],
        digest=sha256(binary).hexdigest(),bytes=len(binary),objects=len(objects),status='installed',
        bounds=bounds,parcel=parcel,note=note)
    if bindings:summary['bindings']=bindings
    if route:summary['route']=route
    book['sites'].append(summary)
    book['sites'].sort(key=lambda s:s['id'])
    index.write_bytes(json.dumps(book,ensure_ascii=False,indent=2).encode()+b'\n')
    return summary

# SPDX-License-Identifier: MIT
"""Recover authored finishes *before* unlit glass, paint and masonry were batched.
Rebuild from the checked-in source cards and GLBs. No external survey necessary.
"""
from argparse import ArgumentParser
from gzip import decompress
from pathlib import Path
from hashlib import sha256
import numpy as np
from decks import profile
from fixed import Model, read, require, write

# These are Blender slot names, not colour guesses. A single object containing
# both panes and aluminium cannot identify a pane. Leave that assembly alone.
GLASS, DARK, THROUGH, BRICK, MOSAIC = range(1,6)
slots={
    '竹园 · 清晰幕墙玻': GLASS, '竹园 · 幕墙通透玻': GLASS, '竹园 · 薄玻璃': GLASS,
    '竹园 · 蓝玻幕墙': DARK, '竹园 · 底层暗窗玻': DARK, '四区 · 透玻': GLASS,
    '泰九 / 清玻': GLASS, '启林南 40 / 深暗端窗玻': DARK, 'M18 · 建筑透明窗玻璃': GLASS,
    'M18 · 门厅高透玻璃门': THROUGH, 'TS_Pool · 门厅钢化玻璃': THROUGH,
    'TS08 · 底层功能房玻璃': DARK, 'M18 · 蓝膜反射窗玻璃': DARK,
    '竹园 · 红砖条砖墙': BRICK, 'EW · 红砖竖条饰面砖': BRICK, '竹园 · 白色马赛克瓷砖': MOSAIC
}

def classify(m, uid):
    o=m.objects.get(uid)
    if not o or len(o.get('materials',[]))!=1:return
    material=m.src['materials'][o['materials'][0]].split('#',1)[0].strip()
    if m.key in ('twelve','thirteen')and material in ('glass','glass_dark'):
        return GLASS if material=='glass' else DARK
    return slots.get(material)

def part_plan(p):
    if p.repeated or not p.spans or p.albedo is not None or 'indices' not in p.prim:return
    transparent=p.material.get('alphaMode')=='BLEND'
    styles=np.zeros(len(p.index),dtype='u1')
    for first,n,uid in p.spans:
        style=classify(p.resource,uid)
        if not style:continue
        require(0<=first<first+n<=len(styles),'Invalid source interval')
        require(not styles[first:first+n].any(),'Ambiguous source finish')
        if transparent:
            if style not in (GLASS,DARK,THROUGH):continue
            style=THROUGH
        elif style==THROUGH:continue
        styles[first:first+n]=style
    if not styles.any():return
    # Duplicate vertices shared between unlike slots would smear across the
    # triangle. Require ownership of all three corners, including neighbours.
    ink=np.zeros(len(p.local),dtype='u1')
    selected=styles>0
    ink[p.index[selected]]=styles[selected,None]
    require((ink[p.index]==styles[:,None]).all(),'Conflicting source vertex on '+p.node['name'])
    plan=profile(p,styles,0.)
    del plan['axis']
    return plan

def build():
    result={}
    folder=Path('content/authoring/districts')
    for row in read(folder/'index.json')['sites']:
        key=row['asset']
        if row['status']!='installed':continue
        src=folder/(row['id']+'.json.gz')
        require(sha256(src.read_bytes()).hexdigest()==row['digest'],'Changed object card '+key)
        names=read(src).get('materials',[])
        if key not in ('twelve','thirteen')and not any(n.split('#',1)[0].strip() in slots for n in names):continue
        path='models/'+key+'.glb.gz'
        raw=Path('public',path).read_bytes()
        # The shader uses installed world positions, independent of the
        # building origin. Only the original face and vertex indices are used here.
        m=Model(dict(asset=key,path=path,sha256=row['glbSHA256'],origins=[[0,0,0]],
                     bytes=len(raw),rawBytes=len(decompress(raw))))
        parts=[plan for p in m.parts() if (plan:=part_plan(p))]
        if not parts:continue
        beds=[dict(name=r['node'],first=r['firstFace'],source=o['id'])
              for o in m.objects.values() if o['name']=='中庭 · 首层绿植花槽'
              for r in o.get('draw',[]) if r['faces']==12 and 'firstFace' in r]
        result[key]=dict(sha256=row['glbSHA256'],parts=parts)
        if beds:result[key]['beds']=beds
        print(key,len(parts),sum(p['vertices'] for p in parts),'bytes')
    return result

if __name__=='__main__':
    cli=ArgumentParser(description=__doc__)
    cli.add_argument('--out',type=Path,required=True)
    args=cli.parse_args()
    write(args.out,build())

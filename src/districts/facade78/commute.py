# SPDX-License-Identifier: GPL-3.0-only
"""Use the actual shared R57 collection instances. No second population in the campus."""
from collections import Counter
from pathlib import Path
import json
import os
import bpy
from mathutils import Vector

D=bpy.data
HERE=Path(__file__).resolve().parent
TREE='PH_tree_small_02_LOD1'
DESTINATIONS={'ts-park-78':'泰山 7、8 栋车棚','ts-shop-13':'泰山 13 栋阶侧'}
SPEC=json.loads((HERE/'commute.json').read_text(encoding='utf8'))


def inventory():
    return {o.name:(o.instance_collection.name,sorted(c.name for c in o.users_collection),
                    bool(o.hide_render),list(o.scale)) for o in D.objects
            if o.name.startswith('R57 · ') and o.instance_collection}


def count(rows):
    return dict(sorted(Counter(item[0].split(' · ')[0]for item in rows.values() if not item[2]).items()))


def stock_path():
    return Path(os.getenv('SCAU_R78_STOCK',HERE/'stock.blend')).expanduser()


def load_standalone(sites):
    # This code path is for an otherwise empty .blend only. Never append onto R74.4.
    wanted=sorted({r['origin'] for r in SPEC if r['site'] in sites})
    if not wanted:
        return
    if inventory():
        raise RuntimeError('Refusing to import a second R57 fleet')
    path=stock_path()
    if not path.is_file():
        raise FileNotFoundError('Set SCAU_R78_STOCK to the stock.blend extracted from R74.4.')
    with D.libraries.load(str(path),link=False) as (src,dst):
        missing=set(wanted)-set(src.collections)
        if missing or ('ts-shop-13'in sites and TREE not in src.meshes):
            raise ValueError('Missing R74.4 stock '+str(missing))
        dst.collections=wanted
        if 'ts-shop-13' in sites:
            dst.meshes=[TREE]


def fit(packs,full):
    old=inventory()
    if full and count(old)!={'小蓝':115,'小黄':110}:
        raise RuntimeError('Source differs from R74.4. Refusing to alter shared vehicles.')
    moves=[r for r in SPEC if r['site'] in packs]
    if len({r['name'] for r in moves})!=len(moves):
        raise ValueError('Duplicate parking instructions')
    for r in moves:
        sid=r['site']
        if full:
            o=D.objects[r['name']]
            if (not o.instance_collection or o.instance_collection.name!=r['origin']
                or o.parent or o.constraints or o.animation_data or o.hide_render
                or o.get('R78_parked') or o.rotation_mode!='XYZ'
                or (o.location+o.delta_location-Vector(r['old_xyz'])).length>.00015
                or (Vector(o.rotation_euler)-Vector(r['old_rot'])).length>.00015):
                raise RuntimeError('Modified R57 asset or pose: '+o.name)
        else:
            o=D.objects.new(r['name'],None)
            o.instance_type='COLLECTION'
            o.instance_collection=D.collections[r['origin']]
            packs[sid].objects.link(o)
        o.location=Vector(r['pos'])-o.delta_location
        o.rotation_euler=r['rot']
        o['R78_parked']=sid
        o['R78_原停放位置']=o.get('停放位置',o.name.split(' · ')[-1])
        o['停放位置']=DESTINATIONS[sid]
    post=inventory()
    if (full and post!=old) or (not full and set(post)!={r['name']for r in moves}):
        raise RuntimeError('Fleet identity or links changed')
    return dict(mode='in-place' if full else 'standalone',before=count(old),after=count(post),
                hidden=sorted(n for n,row in post.items() if row[2]),
                moved=moves,locations=DESTINATIONS)

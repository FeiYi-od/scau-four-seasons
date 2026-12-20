# SPDX-License-Identifier: MIT
"""Install or compare Qiongkura's independent Tianhe model against the signed campus."""
import argparse
from hashlib import sha256
import json
from pathlib import Path
import shutil
import sys
from tempfile import TemporaryDirectory

import numpy as np

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[2]
sys.path[:0] = [str(ROOT/'scripts'), str(ROOT/'scripts/campus'), str(HERE)]
from common import binary, compact, zipped
from inspection.districts.registry import record
from surface import contact_pages
from court import Court
from lot import ASSET, BASE, GATE, Lot, PARCEL, PINS, SITE
from model import Building, SOURCE

# Pin the authored file separately from the intermediate Blender export.
# A checksum for Tianhe.glb cannot identify the contributor's Python source.
SOURCE_SHA = 'c8d3e45f61d6bdf387d6b9a24ea4553de8a7e6cfef78bbf90b4622c82704bdfc'

NAME = '天河区国家档案馆'
OWNER = 'district.tianhe'
LAYER = 'campus/tianhe.bin.gz'


# x, y, width, depth and top in the same local coordinates as inside.py.
# Structural columns, stairs and the common lobby stay in court.py.
EXHIBITS = {
    'gallery': [(-8.87,6.33,8.8,.31,9.29),(4.65,7.5,16.66,.31,9.29),
                (-9.21,.58,7.18,.31,9.29),(9.36,-2.81,6.03,.31,9.29),
                (-3.72,5.37,.24,4.51,9.29),(1,-10.26,4.98,.42,9.29),
                (-2.52,-10.04,2.18,.25,9.29),(.78,3.13,1.22,1.99,7.50),
                (-9,-1.56,1.22,1.99,7.50),(9,-5.24,1.22,1.99,7.50)],
    'kapok': [(2.9,5.41,19.74,.28,10.74),(-6.85,2.62,.246,5.61,10.74),
              (-10.08,.37,6.48,.29,10.74),(8.64,-6.22,6.76,.29,9.72)],
    'family': [(-1.5,1.76,11.6,.16,9.28),(-10.29,-.55,5.31,.19,9.20),
               (8.28,4.18,8.24,.16,9.28),(4.224,3,.15,2.41,9.28)]
}


def locations(lot,asset,chairs):
    at = lot.point
    def point(u,v):
        return at(u,v,lot.grade(u,v))
    start = point(0,-52.9)
    lobby = at(0,-14.6,.615)
    gallery = at(-4.9,-5.8,6.12)
    entries = [dict(id=OWNER,name=NAME,p=lot.origin.tolist(),view=dict(kind='model',asset=ASSET))]
    anchors = []
    layouts = {key:'layout.tianhe.'+str(i) for i,key in enumerate(EXHIBITS)}
    for key, label, p, target in [
        ('arrival',NAME+' · 紫薇路',start,at(-5.75,-18,15.6)),
        ('lobby',NAME+' · 查阅大厅',lobby,at(0,-5.25,3.41)),
        ('gallery',NAME+' · 二楼粤港抗战史实展',gallery,at(.3,1.65,8.45)),
        ('kapok',NAME+' · 二楼红棉美术展',at(-.5,-2.5,6.12),at(1,5.2,8.36)),
        ('family',NAME+' · 二楼家风展',at(-1.7,-4.25,6.12),at(-1.5,1.6,8.35))]:
        anchor = OWNER+'.'+key
        anchors.append(anchor)
        entries.append(dict(id=anchor,name=label,p=p,tags=['district.yanshan']+([layouts[key]] if key in layouts else []),
                            anchor=dict(travel=True,target=target)))
    entries.append(dict(id=OWNER+'.zone',name=NAME,p=at(0,-9,4),
                        zone=dict(size=[45,16,45],place=True,priority=9)))
    north = lot.axes[1]
    yaw = float(np.arctan2(-north[0],-north[2]))
    for key,panels in EXHIBITS.items():
        for j,(x,y,w,d,top) in enumerate(panels):
            entries.append(dict(id=f'{OWNER}.panel.{key}.{j}',name=NAME+' · 展陈',tags=[layouts[key]],
                p=at(x,y,(6.12+top)*.5),yaw=yaw,
                body=dict(mode='fixed',shape='box',size=[w,round(top-6.12,4),d],friction=.6)))
    for n,(source,label,u,v,top,turn) in enumerate(chairs,1):
        # Keep the seat surface on the exact cushion. The foot reference
        # includes the same 12–15 mm clearance as a standing capsule.
        entries.append(dict(id=OWNER+'.chair.'+str(n),name=NAME+' · '+label,
            p=at(u,v,top-.25),yaw=yaw+turn*np.pi*.5,body=dict(mode='fixed',shape='box',size=[.5,.5,.49],friction=.68),
            seat=dict(slots=[dict(id='place',at=[0,.25,-.103 if turn else 0],height=.5,depth=.49,source=source)])))
    road = [point(0,-57.52),start]
    indoor = road + [point(0,-51.6), at(0,-45.3,GATE-BASE),at(0,-41.82,GATE-BASE),
                     at(0,-32.1,.142),at(0,-30.28,.142),at(0,-28.84,.613),
                     at(0,-22.66,.613),at(0,-20.6,.615),lobby]
    upper = indoor[:-1] + [at(0,-19.23,.615),at(10.5,-19.23,.615),at(10.5,-18.12,.615),
                      at(10.5,-8.08,6.12),at(10.5,-7.41,6.12),at(5,-7.41,6.12),gallery]
    # All three exhibits share the real stair and first landing. Branch
    # before the last turn. The final leg clears all three panel layouts.
    routes = [road,indoor] + [upper[:-1]+[e['p']] for e in entries if e['id'] in anchors[2:]]
    paths = [dict(id='route.tianhe.'+a.split('.')[-1],points=p,walkOnly=True,destination=a,site=ASSET)
             for a,p in zip(anchors,routes,strict=True)]
    return dict(schema=1,id='campus.tianhe',title='燕山 · '+NAME,map='campus',
                requires=['campus.world'],models={ASSET:asset['path']},entities=entries,paths=paths), anchors


def build(source,out):
    atlas_file = Path('content/campus/atlas.json')
    author = ROOT.parent/SOURCE/'build.py'
    if author.exists() and sha256(author.read_bytes()).hexdigest() != SOURCE_SHA:
        raise ValueError('Review the source revision and its GLB before updating SOURCE_SHA')
    book_file = Path('content/authoring/districts/index.json')
    atlas = json.loads((ROOT/atlas_file).read_bytes())
    book = json.loads((ROOT/book_file).read_bytes())
    book['sites'] = [r for r in book['sites'] if r['id'] != SITE]
    (out/book_file).parent.mkdir(parents=True,exist_ok=True)
    (out/book_file).write_bytes(compact(book))
    lot = Lot(ROOT,atlas)
    model = Building(lot,source)
    court = Court(model)
    asset = model.save_model(out)
    pack, anchors = locations(lot,asset,model.chairs)
    summary = record(out,site=SITE,area='yanshan',codes=['YS-019'],name=NAME,owner=OWNER,
        anchors=anchors,origin=SOURCE+'/build.py',signature=SOURCE_SHA,asset=asset,parts=model.parts,
        parcel=PARCEL,parents=model.parents,roles=model.roles,materials=model.palette,
        note='Qiongkura · PR 38。按紫薇路北侧 YS-019 轮廓配准，门前接坡按游戏地形调整。二楼三套展陈择一显示，室内动线为推定。九楼报告厅仅保留在原稿。')
    lo,hi = np.asarray(summary['bounds'])[:,[0,2]]
    region = np.r_[np.floor(lo),np.ceil(hi)].astype(int).tolist()
    layer = dict(schema=1,name=ASSET,geometry=PINS['geometry'],contact=PINS['contact'],
        parentLayer=PINS['architecture'],models={ASSET:asset['sha256']},regions={ASSET:region},
        placements=[lot.cut(asset['sha256'])],pages=[],supports=[],materials={})
    pages = []
    for group, mesh in court.tiles.items():
        kind = ASSET+'-'+group
        support = group in court.walk
        for row,data in contact_pages('floor' if support else 'wall',lot.world(mesh)):
            row[2] = kind
            layer['pages'].append(row)
            pages.append(data)
        if support:
            layer['supports'].append(kind)
        layer['materials'][kind] = dict(wood='wood',metal='metal',glass='glass',beds='grass',
                                        bushes='grass',case='glass',desk='wood').get(group,'stone')
    blob = zipped(binary(layer,b''.join(pages)),7)
    (out/'public/campus').mkdir(parents=True,exist_ok=True)
    (out/'public'/LAYER).write_bytes(blob)
    ref = dict(path=LAYER,bytes=len(blob),sha256=sha256(blob).hexdigest())
    if any(r['path']==LAYER for r in atlas['layers']):
        atlas['layers'] = [ref if r['path']==LAYER else r for r in atlas['layers']]
    else:
        atlas['layers'].append(ref)
    for name,doc in [(atlas_file,atlas),(Path('content/packs/campus.tianhe.json'),pack)]:
        (out/name).parent.mkdir(exist_ok=True,parents=True)
        (out/name).write_bytes(compact(doc)+b'\n')
    print(asset,'parts',len(model.parts),'contacts',sum(r[3] for r in layer['pages']),
          'layer bytes',len(blob),'arrival',pack['entities'][1]['p'])


if __name__=='__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('source', type=Path, help='Rebuilt Tianhe.glb from the contribution')
    parser.add_argument('--install', action='store_true', help='Write reviewed outputs instead of comparing')
    args = parser.parse_args()
    (ROOT/'local').mkdir(exist_ok=True)
    with TemporaryDirectory(dir=ROOT/'local') as tmp:
        staging = Path(tmp)
        build(args.source,staging)
        for file in sorted(staging.rglob('*')):
            if not file.is_file():
                continue
            dest = ROOT/file.relative_to(staging)
            if dest.exists() and file.read_bytes()==dest.read_bytes():
                continue
            if not args.install:
                raise SystemExit('Generated file differs: '+str(file.relative_to(staging)))
            dest.parent.mkdir(exist_ok=True,parents=True)
            shutil.copyfile(file,dest)

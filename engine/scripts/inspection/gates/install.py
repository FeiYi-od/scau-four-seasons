# SPDX-License-Identifier: MIT
"""Rebuild the in-engine gate derivatives from locally audited, signed source exports."""
import argparse
import gzip
import json
from pathlib import Path
import sys

import numpy as np

from geometry import Archive, BOOK, ORIGIN, PIN, read, signature
from fit import Frame,EAST,WEST,east,west
from planting import plants
from rebase import ATLAS, PUBLIC, compact, digest, ref, unpack, write, zipped
sys.path.insert(0,str(Path(__file__).resolve().parents[2]/'campus'))
from surface import contact_pages

INDEX = BOOK/'index.json'
TAISHAN = 'campus/taishan.bin.gz'
ENTRY = 'district.westgate'
E_ID,W_ID = 'taishan-huijinggate','huashan-westgate'
CREDIT = PIN['author']+' / scau-four-seasons #27 @ '+PIN['revision'][:7]
PROFILES = [
    (65,1.3526),(54,1.1893),(44,.9088),(34,.4422),(24,-.1859),(16,-.7168),
    (8,-1.2472),(3,-1.5649),(0,-1.7355),(-4,-1.9158),(-12,-2.0806)
]


def pretty(data):
    return (json.dumps(data,ensure_ascii=False,allow_nan=False,indent=2)+'\n').encode()


def district(frame):
    def pos(x,y,h):
        return frame.world(np.array([x,y,h])).round(4).tolist()
    pack = dict(schema=1,id='campus.gates',title='五山 · 华山西门',map='campus',
                requires=['campus.world'],models={'westgate':'models/westgate.glb.gz'},
                entities=[dict(id=ENTRY,name='华山西门',p=frame.archive.origin.tolist(),
                               view=dict(kind='model',asset='westgate'))],paths=[])
    spine = [pos(0,y,h)for y,h in PROFILES]
    # Existing visual tarmac continues 65 m past the navigation junction.
    # Do not move the waypoint inland or add a duplicate asphalt surface.
    for suffix,name,aliases,path,target in [
        ('entry','校外侧',['西门','西校门','华山西门','华农西门'],spine,pos(1,2,.47)),
        ('square','西门花池',['西门花池'],spine[:-1]+[pos(4,-4,-1.9493),pos(7,-4,-2.0007)],pos(9,1,-.51)),
        ('inside','校内侧',['西门校内侧'],spine[:6],pos(1,0,.33))
    ]:
        key = ENTRY+'.'+suffix
        pack['entities'].append(dict(id=key,name='华山西门 · '+name,p=path[-1],tags=['district.huashan'],
                                    anchor=dict(travel=True,aliases=aliases,target=target)))
        pack['paths'].append(dict(id='walk.'+key,site=ENTRY,destination=key,walkOnly=True,points=path))
    return pack


def append(header,chunks,asset,faces):
    for group,tri in faces.items():
        name = header['name']+'-'+asset+'-'+group
        support = group!='shell'
        for row,data in contact_pages('floor' if support else 'wall',tri):
            row[2] = name
            header['pages'].append(row)
            chunks.append(data)
        if support and name not in header['supports']:
            header['supports'].append(name)


def replace(base,lookup,labels,faces,site):
    header,body = unpack(gzip.decompress(read(base/PUBLIC/TAISHAN,True)))
    assert header['models']['huijinggate']==PIN['baseline']['huijinggate.glb.gz']
    assert not any(o['asset']=='huijinggate' for o in header['placements'])
    header['models']['huijinggate'] = site['glbSHA256']
    pages,header['pages'] = header['pages'],[]
    chunks = []
    off,removed,saved = 0,0,0
    for row in pages:
        tx,tz,kind,n = row[:4]
        data = body[off:off+n*18]
        off += n*18
        if kind.startswith('taishan-huijinggate-'):
            b = np.frombuffer(data,'u1').reshape(18,n)
            p = b.T.copy().view('<i2').reshape(-1,3,3)/100+[tx*32,0,tz*32]
            d,ids = lookup.query(signature(p),p=np.inf)
            if d.max()>.0051:
                raise ValueError('Ambiguous predecessor at '+kind)
            keep = labels[ids]
            saved += int(keep.sum())
            removed += int(n-keep.sum())
            if not keep.any():
                continue
            data = b[:,keep].tobytes()
            row[3] = int(keep.sum())
        header['pages'].append(row)
        chunks.append(data)
    assert off==len(body)
    print('East plaza contacts preserved / retired:',saved,removed)
    append(header,chunks,'entry',faces)
    kinds = {r[2]for r in header['pages']}
    header['supports'] = [s for s in header['supports']if s in kinds]
    return zipped(header,b''.join(chunks))


def build(source,base,check):
    for direction,(x,z,angle) in [('East',EAST),('West',WEST)]:
        info = json.loads(read(source/(direction+'-Gate.json')))
        if (info['approx_origin_xy_m']!=[x,-z] or info['rotate_local_z_deg']!=angle):
            raise ValueError('Changed survey origin at '+direction)
    output = {}
    book = json.loads(INDEX.read_bytes())
    site = next(s for s in book['sites']if s['id']==E_ID)
    old_page = site['digest']
    east_gate = Archive(E_ID,'huijinggate',ORIGIN)
    lookup,labels = east_gate.plaza(base)
    frame = Frame(EAST,east_gate)
    frame.core(source)
    east(frame)
    contacts = frame.finish()
    contacts['floor'] = np.concatenate([contacts['floor'],east_gate.fill])
    previous = PIN['access']['previous']
    site.update(source='taishan-huijinggate.blend + '+CREDIT+' + #32 @ '+PIN['access']['revision'][:7],
                note='东门。保留汇景北门原广场、石碑、围墙、树池、标牌及三个旅行点。保留闭合门房，展开人行、单车闸翼，抬起双向道闸，接入外卖架。')
    output.update(east_gate.finish(site))
    if old_page not in (PIN['baseline'][E_ID+'.json.gz'],previous[E_ID+'.json.gz'],site['digest']):
        raise ValueError('Independent plaza revision')
    output[PUBLIC/TAISHAN] = replace(base,lookup,labels,contacts,site)
    atlas = json.loads(ATLAS.read_bytes())
    old = next(r for r in atlas['layers'] if r['path']==TAISHAN)
    if old['sha256'] not in (PIN['baseline']['taishan.bin.gz'],previous['taishan.bin.gz'],digest(output[PUBLIC/TAISHAN])):
        raise ValueError('Independent Taishan revision')
    old.update(ref(TAISHAN,output[PUBLIC/TAISHAN]))

    west_gate = Archive(W_ID,'westgate',np.array([WEST[0],0,WEST[1]]))
    frame = Frame(WEST,west_gate)
    frame.core(source)
    west(frame)
    plants(frame,source)
    contacts = frame.finish()
    pack = district(frame)
    output[Path('content/packs/campus.gates.json')] = pretty(pack)
    site = dict(id=W_ID,name='华山西门',area='huashan',codes=[],collection='华山西门',asset='westgate',
                owner=ENTRY,anchors=[a['id']for a in pack['entities'][1:]],source=CREDIT,
                status='installed',parcel=None,note='西门校名碑、花池、镂空砖屏与稻穗围栏。沿原沥青路接入华山校道。')
    output.update(west_gate.finish(site))
    a,b = np.array(site['bounds'])[:,[0,2]]
    bounds = np.r_[np.floor(a),np.ceil(b)].astype(int).tolist()
    header = dict(schema=1,name='gates',geometry=atlas['geometry']['sha256'],contact=atlas['contact']['sha256'],
                  models={'westgate':site['glbSHA256']},regions={'westgate':bounds},pages=[],supports=[])
    chunks = []
    append(header,chunks,'west',contacts)
    name = 'campus/gates.bin.gz'
    output[PUBLIC/name] = zipped(header,b''.join(chunks))
    if any(r['path']==name and r!=ref(name,output[PUBLIC/name]) for r in atlas['layers']):
        raise ValueError('Independent gate layer')
    if any(s['id']==W_ID and s!=site and s['digest']!=previous[W_ID+'.json.gz'] for s in book['sites']):
        raise ValueError('Independent west gate revision')
    atlas['layers'] = [r for r in atlas['layers']if r['path']!=name]+[ref(name,output[PUBLIC/name])]
    book['sites'] = [s for s in book['sites']if s['id']!=W_ID]+[site]
    output[INDEX] = pretty(book)
    write(atlas,output,check)


if __name__=='__main__':
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('source',type=Path)
    p.add_argument('base',type=Path)
    p.add_argument('--check',action='store_true')
    args = p.parse_args()
    build(args.source,args.base,args.check)

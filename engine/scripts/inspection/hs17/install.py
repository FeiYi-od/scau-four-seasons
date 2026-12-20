# SPDX-License-Identifier: MIT
"""Build and verify the HS17 layer from two raw extracts and one approved model."""
import argparse
import json
import shutil
from hashlib import sha256
from pathlib import Path
from tempfile import TemporaryDirectory

import numpy as np

from contact import physical, structure
from model import PIVOT
from grade import grid, panels, landscape
from routes import refit, probes
from rebase import ref
from stage import INPUTS
from supports import pages
from common import compact, zipped, binary

ID = 'huashan-dorm-12-13'
NAME = '华山 12、13 栋学生宿舍'
OWNER = 'district.hs17'
ORIGIN = 'src/districts/huashan/dorm_12_13/'


def write(path,data):
    path.parent.mkdir(exist_ok=True,parents=True)
    path.write_bytes(data)


def register(out,asset,objects,box,anchors):
    index = Path('content/authoring/districts/index.json')
    book = json.loads(index.read_bytes())
    assert len(objects)==len({r['id'] for r in objects})==7909
    digest = sha256((Path('..')/ORIGIN/'six.py').read_bytes()).hexdigest()
    page = dict(schema=1,id=ID,sha256=digest,glbSHA256=asset['sha256'],objects=objects,materials=[])
    payload = zipped(compact(page))
    write(out/index.parent/(ID+'.json.gz'),payload)
    entry = dict(id=ID,name=NAME,area='huashan',codes=['HS-012','HS-013'],collection=NAME,
        asset='hs17',owner=OWNER,anchors=anchors,source='Qiongkura / scau-four-seasons #37 @ 34a9ed1 / '+ORIGIN+'six.py',
        sha256=digest,glbSHA256=asset['sha256'],digest=sha256(payload).hexdigest(),bytes=len(payload),
        objects=len(objects),status='installed',bounds=box,parcel='613986275',
        note='两翼保留米制开间与进深，沿原圆塔两处连接柱定位。152 间六人宿舍中开放首层四间、三层两间。')
    book['sites'] = sorted([s for s in book['sites'] if s['id']!=ID]+[entry],key=lambda s:s['id'])
    write(out/index,json.dumps(book,ensure_ascii=False,indent=2).encode()+b'\n')


def build(out,work):
    raw = work/'raw'
    asset,objects,box = json.loads((work/'model/model.json').read_bytes())
    blob = (work/'model/public'/asset['path']).read_bytes()
    assert sha256(blob).hexdigest()==asset['sha256']
    write(out/'public'/asset['path'],blob)
    site,demos = refit(raw/'after',out)
    write(work/'demos.json',compact(demos+probes(site)))
    entities = [dict(id=OWNER,name=NAME,p=PIVOT.tolist(),yaw=.003,view=dict(kind='model',asset='hs17'))]
    paths,anchors = [],[]
    for room,label in [(demos[0],'open'),(demos[2],'mixed')]:
        anchor = OWNER+'.'+label
        anchors.append(anchor)
        entities.append(dict(id=anchor,name='华山 '+room['id'][:2]+' 栋六人间',
            p=room['points'][-1],tags=['district.huashan'],anchor=dict(travel=True,target=room['target'])))
        paths.append(dict(id='walk.'+anchor,site='hs',walkOnly=True,destination=anchor,
                          points=site['approach']+room['points'][1:]))
    pack = dict(schema=1,id='campus.hs17',title=NAME,map='campus',requires=['campus.world'],
        models=dict(hs17=asset['path']),entities=entities,paths=paths)
    write(out/'content/packs/campus.hs17.json',compact(pack)+b'\n')
    register(out,asset,objects,box,anchors)
    path = Path('content/campus/atlas.json')
    atlas = json.loads(path.read_bytes())
    assert all(atlas[k]['sha256']==INPUTS[name] for k,name in [('geometry','scene.wsp'),('contact','surface.bin.gz')])
    parent = INPUTS['architecture.bin.gz']
    assert any(r['path']=='campus/architecture.bin.gz' and r['sha256']==parent for r in atlas['layers'])
    render = json.loads((raw/'render.json').read_bytes())
    assert sum(n for p in render for a,n in p['drop'])==929266
    lowered = landscape(atlas,render)
    plan = structure(atlas,raw/'after')
    cut = physical(atlas)
    panels(atlas,cut,plan)
    terrain = grid(atlas)
    print('South bank:',lowered,'corners,',len(terrain),'ground vertices,',sum(n for row in cut for a,n in row['drop']),'contact faces')
    placement = dict(site=ID,asset='hs17',sha256=asset['sha256'],retire=['campus.plot.613986275.roof'],
                     grid=terrain,physical=cut,render=render)
    low,high = np.array(box)[:,[0,2]]
    bounds = np.r_[np.floor(low),np.ceil(high)].astype(int).tolist()
    header = dict(schema=1,name='hs17',geometry=atlas['geometry']['sha256'],contact=atlas['contact']['sha256'],
                  parentLayer=parent,models={'hs17':asset['sha256']},regions={'hs17':bounds},pages=[],
                  supports=['hs17-floor','hs17-roof-613986275'],placements=[placement])
    body = []
    for kind,points in plan.items():
        for row,part in pages(points,kind):
            header['pages'].append(row)
            body.append(part)
    layer = zipped(binary(header,b''.join(body)),7)
    for name,data in [('campus/ascent.bin.gz',(work/'ascent/ascent.bin.gz').read_bytes()),('campus/hs17.bin.gz',layer)]:
        write(out/'public'/name,data)
        target = ref(name,data)
        if any(r['path']==name for r in atlas['layers']):
            atlas['layers'] = [target if r['path']==name else r for r in atlas['layers']]
        else:atlas['layers'].append(target)
    cover = (work/'cover.bin.gz').read_bytes()
    if atlas['cover']['sha256']!='22841574b56bbd5f6fd5230d52a8818a724393632972a48275d5455d0e1c6bf4' and atlas['cover']['sha256']!=sha256(cover).hexdigest():
        raise ValueError('Preserve any independent shelter updates before merging HS17')
    write(out/'public/campus/cover.bin.gz',cover)
    atlas['cover'] = ref('campus/cover.bin.gz',cover)
    write(out/path,compact(atlas)+b'\n')
    print('Bound',len(objects),'source objects,',len(layer),'contact bytes,',len(render),'retired chunks')


if __name__=='__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('work',type=Path)
    parser.add_argument('--install',action='store_true')
    args = parser.parse_args()
    with TemporaryDirectory(dir=args.work) as folder:
        out = Path(folder)
        build(out,args.work)
        for p in sorted(out.rglob('*')):
            if not p.is_file():continue
            dest = p.relative_to(out)
            if args.install:
                dest.parent.mkdir(parents=True,exist_ok=True)
                shutil.copyfile(p,dest)
            elif not dest.exists() or dest.read_bytes()!=p.read_bytes():
                raise SystemExit('Generated file differs: '+str(dest))

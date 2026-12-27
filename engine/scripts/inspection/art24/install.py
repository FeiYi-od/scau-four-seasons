# SPDX-License-Identifier: GPL-3.0-only
"""From engine/: python3 -IB scripts/inspection/art24/install.py [--install].
Re-survey the loaded campus, then compare every signed output by default.
"""
from argparse import ArgumentParser
from hashlib import sha256
import gzip
import json
from pathlib import Path
import subprocess
import sys
from tempfile import TemporaryDirectory

import numpy as np

HERE=Path(__file__).resolve().parent
ROOT=HERE.parents[2]
SOURCE=ROOT.parent/'src/districts/history/art_college'
sys.path[:0]=[str(p) for p in (HERE, SOURCE, ROOT/'scripts', ROOT/'scripts/campus', HERE.parent)]
from campus import ASSET, ID, OWNER, PARCEL, build
from common import compact, binary, zipped
from contact import pages
from gzip_stamp import pinned
from inspection.districts.registry import record
from model import College, SOURCE as PREFIX
from place_names import bind_district_entries
from routes import circuit, locations, TITLE
from rebase import digest, ref, unpack

ATLAS=Path('content/campus/atlas.json')
PACK=Path('content/packs/campus.art24.json')
MODEL='models/art24.glb.gz'
LAYER='campus/art24.bin.gz'
BOOK=Path('content/authoring/districts/index.json')
LINKS=Path('content/campus/links.json')
NOTE='东门、首层门厅、美术馆、西中庭和二三楼连廊。接坡及折返梯按游戏地形与层高适配。三楼博物馆具体翼段与 603 所在楼层待核。'


def source_digest():
    record=json.loads((SOURCE/'assembly-inputs.json').read_bytes())
    files=record['ordered']
    expected={'geometry.py','params.py','interior_geometry.py','interior_params.py','campus.py','inscriptions.json.gz'}
    if (record['schema']!=1 or record['entry']!='campus.py' or not isinstance(files,list)
            or len(files)!=len(expected) or set(files)!=expected):
        raise ValueError('LS-027 needs the complete set of registered inputs')
    return digest(compact([[p,sha256((SOURCE/p).read_bytes()).hexdigest()] for p in files]))


def index(folder, model, asset, anchors):
    target=folder/BOOK
    target.parent.mkdir(parents=True)
    book=json.loads(BOOK.read_bytes())
    book['sites']=[s for s in book['sites'] if s['id']!=ID]
    if any(PARCEL==s.get('parcel') or 'LS-027' in s['codes'] for s in book['sites']):
        raise ValueError('LS-027 is already assigned')
    target.write_bytes(compact(book))
    row=record(folder,site=ID,area='history',name=TITLE,codes=['LS-027'],owner=OWNER,anchors=anchors,
               origin=PREFIX+'campus.py',signature=source_digest(),asset=asset,parts=model.parts,
               parcel=PARCEL,parents=model.parents,roles=model.roles,materials=model.labels,note=NOTE)
    payload=folder/BOOK.parent/(ID+'.json.gz')
    body=pinned(payload.read_bytes())
    row.update(digest=digest(body))
    book['sites'].append(row)
    book['sites'].sort(key=lambda s:s['id'])
    return book,body,row


def mount(atlas, layer, cut):
    # Relief owns the final overlay. Prove the pre-existing ordered parent
    # set matches before adding this site; do not recompute another site's
    # height field. The relief body (including all road deltas) is unchanged.
    name='campus/relief.bin.gz'
    stack=atlas['layers']
    tail,=[r for r in stack if r['path']==name]
    # Independent buildings share one directory above this survey. Validate
    # its signed position and carry it through a byte-identical rebuild.
    shared='campus/buildings.bin.gz'
    newer=[r for r in stack if r['path']==shared]
    base=[r for r in stack if r['path'] not in (LAYER,name,shared)]
    parents=[atlas['cover'],atlas['finishes'],*base]
    path=Path('public')/name
    original=path.read_bytes()
    if digest(original)!=tail['sha256']:
        raise ValueError('Unsigned relief')
    head,body=unpack(gzip.decompress(original))
    spec=head['relief']
    refs=[[r['path'],r['sha256']] for r in parents]
    previous=[r for r in stack if r['path']==LAYER]
    if (stack!=[*base,*previous,*newer,tail] or len(previous)>1 or len(newer)>1
            or any(digest((Path('public')/r['path']).read_bytes())!=r['sha256'] for r in newer)):
        raise ValueError('Check the ordered layer files before rebuilding LS-027')
    suffix=[[r['path'],r['sha256']] for r in newer]
    approved=refs+[[r['path'],r['sha256']] for r in previous]+suffix
    if spec['parents']!=approved:
        raise ValueError('Another site changed the relief stack; re-survey')
    spec['parents']=refs
    # Two small west-campus registries bind to this file's exterior hash.
    # Reuse them only for a bit-identical original terrain and disjoint edits.
    header=digest(json.dumps(head,ensure_ascii=False,sort_keys=True,separators=(',',':')).encode())
    if (header!='c339b7abba6aab396a8d8fc3d4b71137670de2026b5b28140234242c2122cb20'
            or digest(body)!='109638a4689b4b8f4e0dffbb2cd1a2b58a73a4ed75e3131b0ffe307abeb2c7f3'):
        raise ValueError('Changed underlying relief, reassess the court and west bank')
    current=ref(LAYER,layer)
    if newer and previous!=[current]:
        raise ValueError('LS-027 geometry changed below existing buildings. Re-survey their parent.')
    spec['parents']=refs+[[LAYER,current['sha256']]]+suffix
    packed=pinned(zipped(binary(head,body),8))
    atlas['layers']=[*base,current,*newer,ref(name,packed)]
    files={path:packed}
    footprints={(block['page'],block['chunk']) for block in cut['render']}
    for registry in ('src/view/grounds/gradeJoins.json','src/view/botany/westRoots.json'):
        book=Path(registry)
        b=book.read_bytes()
        data=json.loads(b)
        if any((r['page'],r['chunk']) in footprints for r in data.get('rows',[])) or any(
                r['row']==12694 or r['before'][0]>-1000 for r in data.get('roots',[])):
            raise ValueError('Overlap with west campus, rebake '+registry)
        source=data['relief']
        if source not in (tail['sha256'],'bb17a03fd2e313adbf7b06de8024ae319fe70eeae0a52ba1b179ffca8aad13d9'):
            raise ValueError('Independent terrain change in '+registry)
        files[book]=b.replace(source.encode(),digest(packed).encode(),1)
    return files


def candidate(folder, survey):
    atlas=json.loads(ATLAS.read_bytes())
    layers={r['path']:r for r in atlas['layers']}
    host='campus.plot.'+PARCEL
    if (survey['host']!=host or survey['basis']!=dict(geometry=atlas['geometry']['sha256'],
            contact=atlas['contact']['sha256'],parentLayer=layers['campus/architecture.bin.gz']['sha256'])
            or survey['survey']['road']!=layers['campus/roadbed.bin.gz']['sha256']):
        raise ValueError('Stale LS-027 survey')
    asm=build(survey)
    model=College()
    blob=model.bake(asm)
    asset=dict(asset=ASSET,**ref(MODEL,blob))
    pack,anchors=locations(survey,asset,model)
    book,part_file,row=index(folder,model,asset,anchors)
    links=json.loads(LINKS.read_bytes())
    bind_district_entries(links,book['sites'],lambda p:pack if p==str(PACK) else json.loads(Path(p).read_bytes()))
    lo,hi=np.array(row['bounds'])[:,[0,2]]
    region=np.r_[np.floor(lo),np.ceil(hi)].astype(int).tolist()
    # Replant the one tree rooted inside the plaza. The other trees including
    # the avenue row, species, dimensions and save identities are unchanged.
    trunk,=[r for r in survey['roots'] if r[0]==12694]
    if trunk[1:4]!=[-61390,80,-25850]:
        raise ValueError('Resurvey the tree on the east plaza')
    cut=dict(site=ID,asset=ASSET,sha256=asset['sha256'],retire=[host+'.roof'],
             grid=[],survey=survey['survey'],render=survey['render'],physical=survey['physical'],
             retainRootSplits=True, trees=[[*trunk[:4],-61060,survey['transplant'],-25655]])
    header,raw=pages(asm)
    header.update(schema=1,name=ASSET,**survey['basis'],models={ASSET:asset['sha256']},
                  regions={ASSET:region},placements=[cut])
    layer=pinned(zipped(binary(header,raw)))
    overlay=mount(atlas,layer,cut)
    def pretty(d):
        return json.dumps(d,ensure_ascii=False,indent=2,allow_nan=False).encode()+b'\n'
    print('LS-027',model.triangles,'triangles',len(model.parts),'parts',len(model.batches),'draws')
    print('Region',region,'model',len(blob),'B layer',len(layer),'B',len(header['pages']),'contact pages')
    print('Model',asset['sha256'],'layer',digest(layer))
    return {**overlay,Path('public')/MODEL:blob,Path('public')/LAYER:layer,ATLAS:compact(atlas)+b'\n',
            BOOK:pretty(book),BOOK.parent/(ID+'.json.gz'):part_file,PACK:pretty(pack),LINKS:pretty(links)}


def main():
    parser=ArgumentParser(description=__doc__)
    parser.add_argument('--install',action='store_true')
    parser.add_argument('--walk',action='store_true',help='Physically walk the seven return routes')
    args=parser.parse_args()
    if Path.cwd()!=ROOT:
        parser.error('Run inside engine/')
    with TemporaryDirectory() as td:
        folder=Path(td)
        path=folder/'survey.json'
        subprocess.run(['node','--import','tsx',str(HERE/'survey.ts'),str(path)],check=True)
        survey=json.loads(path.read_bytes())
        results=candidate(folder,survey)
        for dest,buf in results.items():
            if dest.exists() and dest.read_bytes()==buf:
                continue
            if not args.install:
                raise SystemExit('Rebuild LS-027: '+str(dest))
            dest.parent.mkdir(parents=True,exist_ok=True)
            dest.write_bytes(buf)
        subprocess.run([sys.executable,'-B','scripts/campus_index.py']+([] if args.install else ['--check']),check=True)
        if args.walk:
            path.write_bytes(compact(circuit(survey)))
            subprocess.run(['node','--import','tsx',str(HERE/'walk.ts'),str(path)],check=True)


if __name__=='__main__':
    main()

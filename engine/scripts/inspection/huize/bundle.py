# SPDX-License-Identifier: MIT
"""Copy a verified optional addition into a *fresh* trial. Python 3.10+, stdlib only."""
from argparse import ArgumentParser
import gzip
from hashlib import sha256
import json
from pathlib import Path
import shutil
import struct

LAYER = 'campus/huize.bin.gz'
MEDIA = ('content/packs/huize.json','public/'+LAYER,'public/models/huize.glb.gz',
         'public/models/huizeDetail.glb.gz')
PROOF = ('model-source.json','contacts.json','source-proof.json')
ATLAS = 'content/campus/atlas.json'
INDEX = 'bundle.json'


def require(flag, message):
    if not flag:
        raise ValueError(message)


def read(file):
    return json.loads(file.read_bytes())


def compact(value):
    return json.dumps(value,ensure_ascii=False,separators=(',',':'),allow_nan=False).encode()


def checksum(file):
    return sha256(file.read_bytes()).hexdigest()


def check_output(root, target):
    for protected in [Path('src'),Path('scripts'),Path('public'),Path('content'),root/'content',root/'public']:
        require(not target.resolve().is_relative_to(protected.resolve()), 'Output cannot be inside a source folder')
    require(not target.exists(), 'Choose a new destination')


def trial(root, target):
    check_output(root,target)
    target.mkdir(parents=True)
    for folder in ['content','public']:
        shutil.copytree(root/folder,target/folder)
    for item in ['src','scripts']:
        shutil.copytree(item,target/item,ignore=shutil.ignore_patterns('__pycache__','*.pyc'))
    for name in ['package.json','package-lock.json','tsconfig.json']:
        shutil.copyfile(name,target/name)
    if Path('node_modules').is_dir():
        (target/'node_modules').symlink_to(Path('node_modules').resolve(),target_is_directory=True)


def replace(file, marker, value):
    text = file.read_text()
    require(text.count(marker) == 1, 'Update trial hook '+marker)
    file.write_text(text.replace(marker,value))


def loader(target):
    # Support both a standalone trial checkout and an integrated runtime.
    # Refuse a partial integration rather than registering two loaders.
    script = target/'scripts/build.mjs'
    scene = target/'src/view/scene.ts'
    source = script.read_text()
    view = scene.read_text()
    hooks = (source.count('media(fine.path,fine)'), view.count('new NearbyParts('),
             view.count('this.near?.update(this.camera.position)'))
    if any(hooks):
        require(hooks == (1,1,1) and ('modelRegions(def)' not in source or
                "r.asset!=='huize'||!fine" in source), 'Partial or duplicate pavilion integration')
        return
    marker = 'const paths={},details={},surface=def.atlas&&campus(def.atlas,raw)'
    replace(script, marker, marker+"""
  const fine=def.models.huizeDetail
  if(fine&&def.models.huize)media(fine.path,fine)""")
    # Site streaming and fine-detail streaming have separate owners. The
    # structural base stays live even when detail is absent or offline.
    if (target/'scripts/campus/model-regions.ts').exists():
        marker = '.modelRegions(def):undefined'
        replace(script,marker,".modelRegions(def)?.filter(r=>r.asset!=='huize'||!fine):undefined")
    replace(scene,'export class View{',"""import {NearbyParts} from '../../scripts/inspection/huize/loader'
declare const __GLB__:boolean,__SPATIAL__:boolean
export class View{
  private near?:NearbyParts""")
    marker = 'this.scene.add(mesh)\n      if(!e.body'
    replace(scene,marker,"""this.scene.add(mesh)
      if(__GLB__&&__SPATIAL__&&view.asset==='huize'&&w.def.models.huizeDetail)
        this.near=new NearbyParts(mesh,'huizeDetail',w.def.models.huizeDetail,prepare)
      if(!e.body""")
    marker = 'this.partitions.update(this.camera)'
    replace(scene,marker,'this.near?.update(this.camera.position)\n    '+marker)


def wsp(root, ref):
    require(ref['path'] in ('campus/scene.wsp','campus/scene.revision.wsp'), 'Unknown WSP layout')
    file = root/'public'/ref['path']
    if file.is_file():
        data = file.read_bytes()
    else:
        parts = sorted(file.parent.glob(file.stem+'.[0-9][0-9][0-9].wsp'))
        data = b''.join(p.read_bytes() for p in parts)
    require(len(data) == ref['bytes'] and sha256(data).hexdigest() == ref['sha256'], 'WSP inputs changed')
    return data


def source(root, proof):
    atlas = read(root/ATLAS)
    require(atlas['source'] == proof['source'] and atlas['geometry']['sha256'] == proof['geometry'] and
            atlas['contact']['sha256'] == proof['contact'], 'Wrong map')
    layers = atlas.get('layers',[])
    parents = [p for p in layers if p['path'] == 'campus/architecture.bin.gz']
    require(len(parents) == 1 and parents[0]['sha256'] == proof['parentLayer'],
            'Wrong or absent structure layer. Re-run provenance on this revision.')
    for item in [parents[0],atlas['contact']]:
        require(item['path'] in ['campus/architecture.bin.gz','campus/surface.bin.gz']
                and checksum(root/'public'/item['path']) == item['sha256'], 'Contact input changed')
    geometry = atlas['geometry']
    if 'storage' in geometry:
        spec = geometry['storage']
        data = [memoryview(wsp(root,spec[k])) for k in ('base','revision')]
        digest = sha256()
        size = 0
        for index,start,amount in spec['spans']:
            span = data[index][start:start+amount]
            digest.update(span)
            size += len(span)
        require(size == geometry['bytes'] and digest.hexdigest() == proof['geometry'], 'WSP revision changed')
    else:
        wsp(root,geometry)
    return atlas


def inspect(path, expected=None):
    if expected:
        require(checksum(path/INDEX) == expected, 'Bundle manifest does not match the approved digest')
    index = read(path/INDEX)
    require(index['schema'] == 1 and index['site'] == 'LS-029' and
            set(index['files']) == set(MEDIA+PROOF), 'Wrong package')
    for name in MEDIA + PROOF:
        file = path/name
        require(file.resolve().is_relative_to(path.resolve()) and file.is_file() and
                file.stat().st_size < 8*1024*1024 and checksum(file) == index['files'][name], 'Changed input '+name)
    proof = read(path/PROOF[2])
    raw = gzip.decompress((path/MEDIA[1]).read_bytes())
    header = json.loads(raw[4:4+struct.unpack_from('<I',raw)[0]])
    site, = header['placements']
    require(header['name'] == 'huize' and site['site'] == 'huize' and
            site['sha256'] == index['files'][MEDIA[2]] == header['models']['huize'] and
            header['parentLayer'] == proof['parentLayer'] and header['geometry'] == proof['geometry'] and
            header['contact'] == proof['contact'] and site['render'] == proof['render']
            and site['physical'] == proof['physical'], 'Changed layer ownership or parts')
    return proof


def pack(stage, target):
    root = stage/'near'
    check_output(root,target)
    target.mkdir(parents=True)
    for name in MEDIA + PROOF:
        out = target/name
        out.parent.mkdir(parents=True,exist_ok=True)
        shutil.copyfile((root if name in MEDIA else stage)/name,out)
    manifest = dict(schema=1, site='LS-029', files={k:checksum(target/k) for k in MEDIA+PROOF})
    (target/INDEX).write_bytes(compact(manifest)+b'\n')
    proof = inspect(target)
    source(root,proof)
    print('Bundle',checksum(target/INDEX),'parent',proof['parentLayer'])


def mount(root, package, target, expected=None):
    proof = inspect(package,expected)
    atlas = source(root,proof)
    require(len(atlas['layers']) < 8 and all(f['path'] != LAYER for f in atlas['layers']) and
            all(not (root/name).exists() for name in MEDIA), 'Layer or file already present, or layer budget full')
    trial(root,target)
    loader(target)
    for name in MEDIA:
        shutil.copyfile(package/name,target/name)
    for name in (*PROOF,INDEX):
        shutil.copyfile(package/name,target/name)
    inspect(target,expected)
    layer = target/MEDIA[1]
    atlas['layers'].append(dict(path=LAYER,sha256=checksum(layer),bytes=layer.stat().st_size))
    (target/ATLAS).write_bytes(compact(atlas))
    print('Installed in trial only:',target)


if __name__ == '__main__':
    parser = ArgumentParser(description=__doc__)
    handlers = parser.add_subparsers(dest='mode',required=True)
    save = handlers.add_parser('pack')
    save.add_argument('stage',type=Path)
    save.add_argument('out',type=Path)
    add = handlers.add_parser('mount')
    add.add_argument('assembly',type=Path)
    add.add_argument('package',type=Path)
    add.add_argument('out',type=Path)
    add.add_argument('--expect',required=True,help='Reviewed SHA-256 of bundle.json')
    args = parser.parse_args()
    if args.mode == 'pack':
        pack(args.stage,args.out)
    else:
        mount(args.assembly,args.package,args.out,args.expect)

# SPDX-License-Identifier: MIT
"""Recompile an isolated Huijing candidate, or verify all of its changed pages.

Run from the engine tree. The input is never written. The export contains only
the files to replace, plus a page-by-page report.
"""
import argparse
from collections import Counter
import gzip
import hashlib
import json
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile

SCRIPTS = Path(__file__).resolve().parent
sys.path.insert(0,str(SCRIPTS.parent))
from inspection.shells import signed_scene, read, unpack

ATLAS = Path('content/campus/atlas.json')
STOCK = Path('content/vehicles/stock.json')
PUBLIC = Path('public/campus')
WSP = PUBLIC/'scene.revision.wsp'
SURFACE = PUBLIC/'surface.bin.gz'
PIN = 'd6991615be2ba2b407329827e34f15ae2f6de513'


def require(ok, error):
    if not ok:
        raise ValueError(error)


def digest(buf):
    return hashlib.sha256(buf).hexdigest()


def contact(root,atlas):
    body = (root/SURFACE).read_bytes()
    require(atlas['contact']['bytes']==len(body) and digest(body)==atlas['contact']['sha256'],
            'Stale contact volume')
    head,raw = unpack(gzip.decompress(body))
    start = len(raw)-18*atlas['triangles']
    require(start>0,'Invalid contact stream')
    field = digest(raw[:start])
    pages = {}
    for row in head.pop('pages'):
        i,j,kind,n = row[:4]
        key = (i,j,kind)
        require(key not in pages,'Duplicate contact key')
        pages[key] = row+[digest(raw[start:start+18*n])]
        start += 18*n
    require(start==len(raw),'Wrong triangle count')
    return head,field,pages


def pages(base,root,atlas):
    """Validate physical volumes, logical archive, headers AND individual pages."""
    # A delta export has only one new fragment, never a second set of base volumes.
    if base!=root:
        with tempfile.TemporaryDirectory() as tmp:
            folder = Path(tmp)
            for src in (base/PUBLIC).glob('scene.[0-9][0-9][0-9].wsp'):
                (folder/src.name).symlink_to(src)
            (folder/WSP.name).symlink_to(root/WSP)
            data = signed_scene(folder,atlas['geometry'])
    else:
        data = signed_scene(root/PUBLIC,atlas['geometry'])
    head,raw = unpack(data)
    require(all(head[k]==atlas[k] for k in ('textures','totals')),'Scene header mismatch')
    result = {}
    start = 0
    for row in head['pages']:
        key = tuple(row[:3])
        stamp = digest(raw[start:start+row[10]])
        require(key not in result and stamp[:16]==row[11],'Duplicate or damaged WSP page')
        result[key] = row+[stamp]
        start += row[10]
    require(start==len(raw),'WSP size mismatch')
    return result


def changes(before, after, allow):
    delta = []
    for key in sorted(before.keys()|after.keys()):
        a,b = before.get(key),after.get(key)
        if a==b:
            continue
        require(allow(*key),f'Unexpected changed page {key}')
        delta.append(dict(key=list(key),before=a[-1] if a else None,after=b[-1] if b else None,
                          triangles=[a[3] if a else 0,b[3] if b else 0]))
    return delta


def inside(x,z,size):
    return 58//size<=x<=116//size and 582//size<=z<=845//size


def compare(source,out):
    before,after = read(source/ATLAS),read(out/ATLAS)
    require(before['source']==PIN and after['source']==PIN,'Expected pinned source geometry')
    remaining = set(before)|set(after)
    for k in remaining-{'geometry','totals','contact','triangles'}:
        require(before[k]==after[k],f'Unrelated atlas edit {k}')
    for tag,counts in before['totals'].items():
        require(tag=='ground' or counts==after['totals'][tag],f'Unrelated mesh edit {tag}')
    old,field,first = contact(source,before)
    new,field2,last = contact(out,after)
    require(old==new and field==field2,'Grid, water, trees, joints or page layout changed')
    walls = changes(first,last,lambda x,z,k: inside(x,z,32) and k in ('wall-ground','deck','wall-viaduct'))
    old = pages(source,source,before)
    new = pages(source,out,after)
    geo = changes(old,new,lambda level,x,z: inside(x,z,128>>level))
    require(any(key[2]=='wall-viaduct' for key in last),'Candidate lacks Huijing beams')
    # A subsequent full bake of the installed revision must be idempotent.
    require(bool(walls)==bool(geo),'Only one of the bridge layers changed')
    # Index stamps refer to the actual compressed page, not its ordinal.
    # Do not blindly re-sign any vehicle even under a valid new WSP digest.
    stock,second = read(source/STOCK),read(out/STOCK)
    a,b = before['geometry']['sha256'],after['geometry']['sha256']
    require(stock['geometry']==a and second==dict(stock,geometry=b),'Unexpected vehicle index edit')
    stable = {row[11] for key,row in old.items() if new.get(key)==row}
    used = {span[0] for unit in stock['units'] for span in unit['spans']}
    require(used<=stable,'Vehicle source page changed. Rebuild the affected face index.')
    counts = Counter()
    for item in walls:
        x,y = item['triangles']
        counts[item['key'][2]] += y-x
    return dict(schema=1,source=PIN,geometryBefore=a,geometryAfter=b,
                contactBefore=before['contact']['sha256'],contactAfter=after['contact']['sha256'],
                unchangedScenePages=len(stable),unchangedField=field,
                unchangedVehiclePages=len(used),vehicles=len(stock['units']),
                unchangedVehicleTriangles=sum(u['faces'] for u in stock['units']),
                sceneChanges=geo,contactTriangleDelta=dict(counts),contactChanges=walls)


def assemble(root):
    atlas = read(root/ATLAS)
    scene = read(root/'local/survey/scene-info.json')
    atlas.update(read(root/'local/survey/surface-info.json'))
    atlas.update({field:scene[field] for field in ('geometry','totals','textures')})
    (root/ATLAS).write_text(json.dumps(atlas,indent=2,ensure_ascii=False)+'\n')
    raw = (root/STOCK).read_bytes()
    key = json.loads(raw)['geometry'].encode()
    require(raw.count(key)==1,'Expected a unique stock geometry digest')
    (root/STOCK).write_bytes(raw.replace(key,atlas['geometry']['sha256'].encode()))


def bake(source,survey,out):
    require(not out.exists(),'Use a new, separate output directory')
    require(not any(out.is_relative_to(d) for d in (source/'public', source/'content',survey)),
            'Keep the output separate from signed data and survey inputs')
    require(read(survey/'inputs.json')['rev']==PIN,'Unexpected source revision')
    out.parent.mkdir(parents=True,exist_ok=True)
    with tempfile.TemporaryDirectory(dir=out.parent) as temporary:
        root = Path(temporary)
        local = root/'local/survey'
        local.mkdir(parents=True)
        for path in survey.iterdir():
            if path.is_file() and path.suffix in ('.raw','.f32','.json','.csv','.u8','.webp') and not path.name.endswith('-info.json'):
                (local/path.name).symlink_to(path)
        for file in (ATLAS,STOCK):
            (root/file).parent.mkdir(parents=True,exist_ok=True)
            shutil.copyfile(source/file,root/file)
        (root/PUBLIC).mkdir(parents=True)
        (root/'public/models').symlink_to(source/'public/models')
        (root/'content/packs').symlink_to(source/'content/packs')
        for path in (source/PUBLIC).glob('scene.[0-9][0-9][0-9].wsp'):
            (root/PUBLIC/path.name).symlink_to(path)
        for args in [['surface.py'],['mesh.py','--reuse-pages']]:
            subprocess.run([sys.executable,'-B',SCRIPTS/args[0],*args[1:]],cwd=root,check=True)
        assemble(root)
        report = compare(source,root)
        target = root/'export'
        for path in (ATLAS,STOCK,WSP,SURFACE):
            (target/path).parent.mkdir(exist_ok=True,parents=True)
            shutil.copyfile(root/path,target/path)
        (target/'changes.json').write_text(json.dumps(report,indent=2,ensure_ascii=False)+'\n')
        require(not out.exists(),'Output path now exists')
        target.rename(out)
    return report


if __name__=='__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--input',type=Path,default=Path('.'))
    parser.add_argument('--survey',type=Path,default=Path('local/survey'))
    destination = parser.add_mutually_exclusive_group(required=True)
    destination.add_argument('--output',type=Path)
    destination.add_argument('--verify',type=Path)
    cfg = parser.parse_args()
    if cfg.verify:
        result = compare(cfg.input.resolve(),cfg.verify.resolve())
        require(result==read(cfg.verify/'changes.json'),'Mismatched change report')
    else:
        result = bake(cfg.input.resolve(),cfg.survey.resolve(),cfg.output.resolve())
    print(json.dumps({k:len(v) if isinstance(v,list) else v for k,v in result.items()}))

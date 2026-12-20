# SPDX-License-Identifier: MIT
"""Apply the entrance compiler result to a complete draft and preserve game-side edits."""
from argparse import ArgumentParser
from hashlib import new, sha256
from pathlib import Path
from tempfile import TemporaryDirectory
import gzip
import json
import re
import shutil
import subprocess

from bundle import ATLAS, check_output, checksum, compact, mount, read, require, trial

ROOTS = ('content','public')


def base(commit):
    require(re.fullmatch('[0-9a-f]{7,64}',commit), 'Supply a local commit ID')
    raw = subprocess.check_output(['git','ls-tree','-r','-z',commit,'--',*ROOTS])
    entries = {}
    for row in raw.rstrip(b'\0').split(b'\0'):
        meta, name = row.split(b'\t',1)
        mode, kind, digest = meta.split()
        require(kind == b'blob' and mode in (b'100644',b'100755'), 'Unexpected object')
        entries[name.decode()] = digest.decode()
    require(ATLAS in entries, 'No campus at merge base')
    return entries


def files(root, algorithm):
    result = {}
    for folder in ROOTS:
        area = root/folder
        require(area.is_dir() and not area.is_symlink(), 'Missing or linked '+folder)
        for p in sorted(area.rglob('*')):
            require(not p.is_symlink(), 'Unexpected link '+str(p))
            if p.is_dir():
                continue
            require(p.is_file(), 'Unexpected input '+str(p))
            buf = p.read_bytes()
            obj = new(algorithm,('blob '+str(len(buf))+'\0').encode())
            obj.update(buf)
            result[str(p.relative_to(root))] = (obj.hexdigest(),sha256(buf).hexdigest())
    return result


def reconcile(baseline, donor, current):
    require(baseline.keys() <= donor.keys(), 'Incomplete map input or unreviewed deletion')
    require(baseline.keys() <= current.keys(), 'Incomplete engine input or unreviewed deletion')
    copy, preserve = {}, []
    for name in sorted(donor.keys()|current.keys()):
        old = baseline.get(name)
        remote = donor.get(name,(None,None))
        here = current.get(name,(None,None))
        if old == remote[0]:
            if old != here[0]:
                preserve.append(name)
            continue
        require(here[0] == old or here == remote, 'Conflicting map and engine data at '+name)
        copy[name] = remote[1]
    return copy,preserve


def road(data):
    blob = gzip.decompress(data)
    split = int.from_bytes(blob[:4],'little')+4
    return json.loads(blob[4:split]),blob[split:]


def checked_grade(original, folder):
    # Never install the road-only intermediate. Only terrain samples can
    # change between the two outputs. These include tree bases on the soil.
    origin = read(original/'evidence.json')
    atlas = read(original/ATLAS)
    require(origin['layers'] == atlas['layers'], 'Layer order or source changed')
    proof = read(folder/'proof.json')
    summary = proof['summary']
    ref = read(folder/'ref.json')
    require(proof['compiledFrom'] == origin['version'] and proof['source'] == atlas['source']
            and origin['atlas'] == proof['geometry'] == atlas['geometry']['sha256']
            and origin['contact'] == proof['contact'] == atlas['contact']['sha256'], 'Wrong grade inputs')
    require(ref == summary['ref'] and ref['path'] == 'campus/roadbed.bin.gz', 'Wrong grade reference')
    idx, = [i for i,f in enumerate(atlas['layers']) if f['path'] == ref['path']]
    previous = (original/'public'/ref['path']).read_bytes()
    revised = (folder/'roadbed.bin.gz').read_bytes()
    require(sha256(previous).hexdigest() == atlas['layers'][idx]['sha256'] == summary['parent']
            and sha256(revised).hexdigest() == ref['sha256'] and len(revised) == ref['bytes'], 'Stale grade')
    a, old = road(previous)
    b, new_bytes = road(revised)
    for key, label in [('grid','samples'),('refine','refinements'),('roots','roots')]:
        before = a['roadbed'].pop(key,[])
        after = b['roadbed'].pop(key,[])
        require(len(after)-len(before) == summary[label] and
                {tuple(x) for x in before} <= {tuple(x) for x in after}, 'Changed existing samples '+key)
    require(a == b and old == new_bytes, 'Grade altered source faces or contacts')
    atlas['layers'][idx] = ref
    return atlas,revised


def run(args):
    donor = args.assembly
    basis = base(args.base)
    algorithm = 'sha1' if len(basis[ATLAS]) == 40 else 'sha256'
    here = files(args.engine,algorithm)
    staged = files(donor,algorithm)
    origin = read(donor/'evidence.json')
    if args.soil:
        check_output(donor,args.grade)
        # Some campus adapters read support definitions relative to the
        # current directory. Never trust a symlink to another checkout.
        with TemporaryDirectory() as tmp:
            inputs = Path(tmp)
            for name in ROOTS:
                (inputs/name).symlink_to((donor/name).resolve(),target_is_directory=True)
            (inputs/'src').symlink_to(Path('src').resolve(),target_is_directory=True)
            subprocess.run(['node','--import','tsx','scripts/inspection/entries/grade.ts',
                            str(inputs),str(args.soil.resolve()),str(args.grade.resolve())],check=True)
    atlas,roadbed = checked_grade(donor,args.grade)
    changes = {ATLAS:compact(atlas),'public/campus/roadbed.bin.gz':roadbed}
    for name,buf in changes.items():
        staged[name] = (new(algorithm,('blob '+str(len(buf))+'\0').encode()+buf).hexdigest(),sha256(buf).hexdigest())
    additions, kept = reconcile(basis,staged,here)
    for ref in atlas['layers']:
        require(re.fullmatch(r'campus/[A-Za-z0-9_.-]+\.bin\.gz',ref['path']), 'Unexpected layer path')
        require(staged['public/'+ref['path']][1] == ref['sha256'], 'Source layer mismatch')
    receipt = dict(donor=origin['version'],source=checksum(donor/'evidence.json'),files=additions)
    digest = sha256(compact(receipt)).hexdigest()
    print('Map delta',digest,'from',origin['version'])
    print('Map',len(additions),*additions,sep='\n')
    print('Preserved engine data',len(kept),*kept,sep='\n')
    if not args.out:
        return
    require(args.map_digest == digest, 'Review the new map delta first')
    require(bool(args.package) == bool(args.expect), 'Provide both package and digest, or neither')
    check_output(donor,args.out)
    check_output(args.engine,args.out)
    with TemporaryDirectory() as tmp:
        root = Path(tmp)
        for key in ROOTS:
            shutil.copytree(args.engine/key,root/key)
        for name,expected in additions.items():
            dest = root/name
            dest.parent.mkdir(parents=True,exist_ok=True)
            if name in changes:
                dest.write_bytes(changes[name])
            else:
                shutil.copyfile(donor/name,dest)
            require(checksum(dest) == expected, 'Changed while copying '+name)
        if args.package:
            mount(root,args.package,args.out,args.expect)
        else:
            trial(root,args.out)
    for name,(_,expected) in here.items():
        if name not in additions:
            require(checksum(args.out/name) == expected, 'Engine file changed '+name)
    (args.out/'assembly.json').write_bytes(compact(dict(schema=1,base=args.base,mapDigest=digest,
        receipt=receipt,preserved=kept,optional=args.expect))+b'\n')


if __name__ == '__main__':
    p = ArgumentParser(description=__doc__)
    p.add_argument('assembly',type=Path)
    p.add_argument('--base',required=True)
    p.add_argument('--engine',type=Path,default=Path('.'),help='Unassembled content and public tree')
    p.add_argument('--grade',type=Path,required=True,help='Verified terrain compiler output')
    p.add_argument('--soil',type=Path,help='Rebuild --grade in a new directory using these observations')
    p.add_argument('--map-digest')
    p.add_argument('--package',type=Path)
    p.add_argument('--expect')
    p.add_argument('--out',type=Path)
    run(p.parse_args())

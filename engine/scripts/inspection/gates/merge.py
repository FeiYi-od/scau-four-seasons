# SPDX-License-Identifier: MIT
"""Copy only the two gate rows from a local patch commit into this campus."""
import argparse
from hashlib import sha256
import json
from pathlib import Path
import re
import subprocess

ATLAS = Path('content/campus/atlas.json')
INDEX = Path('content/authoring/districts/index.json')
BEFORE = json.loads(Path(__file__).with_name('pins.json').read_bytes())['baseline']


def manifest(revision,path):
    if not re.fullmatch('[0-9A-Fa-f]{7,40}',revision):
        raise ValueError('Expected local commit hash')
    return json.loads(subprocess.check_output(['git','show',f'{revision}:{path}']))


def verify(path,expected,size=None):
    blob = path.read_bytes()
    if sha256(blob).hexdigest()!=expected or (size is not None and len(blob)!=size):
        raise ValueError(f'Expected incoming asset at {path}')


def replace(dest,source,key,value,parent,field):
    patch, = [r for r in source if r[key]==value]
    rows = [i for i,r in enumerate(dest) if r[key]==value]
    if not rows and parent is None:
        dest.append(patch)
    else:
        i, = rows
        if dest[i]!=patch and (parent is None or dest[i][field]!=BEFORE[parent]):
            raise ValueError(f'Independent revision at {value}')
        dest[i] = patch
    return patch


def merge(atlas,book,incoming,catalog):
    # Never borrow another branch's survey, paths, roadbed or site list.
    for key in ('geometry','contact','navigation'):
        if atlas[key]!=incoming[key]:
            raise ValueError('Different campus '+key)
    for a in [atlas,incoming]:
        bed, = [r for r in a['layers'] if r['path']=='campus/roadbed.bin.gz']
        verify(Path('public')/bed['path'],bed['sha256'],bed['bytes'])
    for name,sid,model,prior in [
        ('taishan','taishan-huijinggate','huijinggate',True),
        ('gates','huashan-westgate','westgate',False)
    ]:
        filename = name+'.bin.gz'
        layer = replace(atlas['layers'],incoming['layers'],'path','campus/'+filename,
                        filename if prior else None,'sha256')
        verify(Path('public')/layer['path'],layer['sha256'],layer['bytes'])
        page = sid+'.json.gz'
        row = replace(book['sites'],catalog['sites'],'id',sid,page if prior else None,'digest')
        if row['asset']!=model or row['owner']!='district.'+model:
            raise ValueError('Wrong owner at '+sid)
        verify(INDEX.parent/page,row['digest'],row['bytes'])
        verify(Path('public/models')/(model+'.glb.gz'),row['glbSHA256'])


if __name__=='__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('revision',help='local gate commit, with both incoming assets already applied')
    parser.add_argument('--check',action='store_true')
    args = parser.parse_args()
    target = json.loads(ATLAS.read_bytes())
    index = json.loads(INDEX.read_bytes())
    merge(target,index,manifest(args.revision,ATLAS),manifest(args.revision,INDEX))
    for file,data,layout in [(ATLAS,target,dict(separators=(',',':'))),(INDEX,index,dict(indent=2))]:
        updated = (json.dumps(data,ensure_ascii=False,allow_nan=False,**layout)+'\n').encode()
        if file.read_bytes()!=updated:
            if args.check:
                raise ValueError('Out of date: '+str(file))
            file.write_bytes(updated)
            print('Updated',file)

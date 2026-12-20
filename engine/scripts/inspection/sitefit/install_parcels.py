# SPDX-License-Identifier: MIT
"""Install a reviewed parcel composition into a staging copy.
Refuse a changed source or changed receipt. Keep all unrelated atlas entries.
"""
from pathlib import Path
from hashlib import sha256
import argparse,json
from roster import check,unpack

def install(folder,dst,previous=None):
    info=json.loads((folder/'receipt.json').read_bytes())
    before=info['before'];after=info['after']
    if previous:
        # Never feed already-graded meshes back into the compiler. Allow an
        # upgrade only if both receipts start at the identical surveyed input
        # and the installed target still matches every previous output.
        old=json.loads((previous/'receipt.json').read_bytes())
        check(old['before']==before,'Different original parcel sources')
        before={**old['after'],**{'public/'+r['path']:r['sha256'] for r in old['files']}}
        check(set(before)==set(info['before']),'Incomplete previous receipt')
    atlas=dst/'content/campus/atlas.json'
    a=json.loads(atlas.read_bytes())
    todo=[]
    for layer in info['files']:
        path='public/'+layer['path']
        check(path in before and '..' not in Path(path).parts and path.startswith('public/campus/'),'Unexpected layer')
        data=(folder/path).read_bytes()
        check(layer['bytes']==len(data),'Layer length mismatch')
        item=next(r for r in a['layers']if r['path']==layer['path'])
        check(item['sha256']==before[path],'Target layer changed '+path)
        head,_=unpack(folder/path)
        check(head['geometry']==a['geometry']['sha256']and head['contact']==a['contact']['sha256'],'Wrong ground')
        if 'fit' in head:
            check(head['fit']['roadbed']==next(r['sha256']for r in a['layers']if r['path']=='campus/roadbed.bin.gz'),'Roadbed changed')
        item.update(layer)
        after[path]=layer['sha256']
    check(set(before)==set(after),'Incomplete parcel list')
    for key,expected in before.items():
        check('..' not in Path(key).parts and key.startswith(('public/campus/','public/models/','content/authoring/huashan/')),'Unexpected location')
        source=dst/key;candidate=folder/key
        data=candidate.read_bytes()
        check(sha256(source.read_bytes()).hexdigest()==expected,'Source changed '+key)
        check(sha256(data).hexdigest()==after[key],'Output changed '+key)
        todo.append((source,data))
    for path,data in todo:
        if path.read_bytes()!=data:path.write_bytes(data)
    old=atlas.read_text()
    fmt=dict(indent=2) if '\n 'in old else dict(separators=(',',':'))
    atlas.write_text(json.dumps(a,ensure_ascii=False,**fmt)+'\n')

if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('folder',type=Path)
    p.add_argument('target',type=Path)
    p.add_argument('--previous',type=Path,help='Directory containing the exact installed receipt')
    args=p.parse_args()
    install(args.folder,args.target,args.previous)

# SPDX-License-Identifier: MIT
"""Transfer a rebuilt South ridge into a later map without replacing other districts.

The original district build owns a much earlier map. This operation checks
the installed files first and only transfers the changed, signed assets.
"""
from hashlib import sha256
from pathlib import Path
import argparse,gzip,json

def check(ok,message):
    if not ok:raise ValueError(message)

def read(path):
    return json.loads(path.read_bytes())

def digest(data):return sha256(data).hexdigest()
def compact(obj):return json.dumps(obj,ensure_ascii=False,separators=(',',':'))

def layer(root):
    book=read(root/'content/campus/atlas.json')
    entry,=[r for r in book['layers'] if r['path']=='campus/garden.bin.gz']
    path=Path('public')/entry['path']
    data=(root/path).read_bytes()
    check(len(data)==entry['bytes'] and digest(data)==entry['sha256'],'Changed garden layer')
    raw=gzip.decompress(data)
    pos=4+int.from_bytes(raw[:4],'little')
    h=json.loads(raw[4:pos])
    check(all(h[k]==book[k]['sha256'] for k in ('geometry','contact')),'Wrong world')
    keep=[]
    for row in h['pages']:
        end=pos+18*row[3]
        if row[2]!='garden-ridge':keep.append((row,raw[pos:end]))
        pos=end
    check(pos+h['finishBytes']==len(raw),'Broken height or material page')
    return book,entry,h,keep,path,data

def install(candidate,root):
    atlas,live,old,protected,dst,_=layer(root)
    _,next_layer,new,other,_,payload=layer(candidate)
    check(live==next_layer or live['sha256']=='9025d956dd6c2d06938e272a6ba9f5359d802b76f532c833fef36fdfa4a2e62e',
          'Reconcile the changed garden package before grading')
    check(protected==other,'Changed a gate, stairs or terrace')
    check(all(v==new[k] for k,v in old.items() if k not in ('pages','models','finishBytes')),'Conflicting ownership')
    check(new['models']['linfeng']==old['models']['linfeng'],'Pavilion model changed')
    live.update(next_layer)
    updates={dst:payload,Path('content/campus/atlas.json'):(compact(atlas)+'\n').encode()}
    directory=Path('content/authoring/districts')
    index=directory/'index.json'
    book=read(root/index)
    for name in ('gardenland','arbgate'):
        asset=Path('public/models/'+name+'.glb.gz')
        original,=[s for s in book['sites'] if s['asset']==name]
        exported,=[s for s in read(candidate/index)['sites']if s['asset']==name]
        part=directory/(original['id']+'.json.gz')
        for base,row,models in [(root,original,old),(candidate,exported,new)]:
            doc=(base/part).read_bytes()
            check(digest(doc)==row['digest'] and len(doc)==row['bytes'],'Unregistered source index '+name)
            check(digest((base/asset).read_bytes())==models['models'][name]==row['glbSHA256']==
                  json.loads(gzip.decompress(doc))['glbSHA256'],'Unregistered model '+name)
        before,after=[json.loads(gzip.decompress((base/part).read_bytes()))['objects'] for base in (root,candidate)]
        check(len(before)==len(after),'Part count changed')
        for a,b in zip(before,after):
            check(a['id']==b['id'],'Source IDs changed')
            if a['id'] not in ('garden.ridge.soil','garden.plants.verge'):check(a==b,'Authored object changed '+a['id'])
        for k in ('glbSHA256','digest','bytes','bounds'):original[k]=exported[k]
        for file in (part,asset):updates[file]=(candidate/file).read_bytes()
    updates[index]=(json.dumps(book,ensure_ascii=False,indent=2)+'\n').encode()
    file=Path('content/venues/grounds.json')
    previous=(root/file).read_bytes();doc=read(candidate/file)
    check(digest(previous)=='d244fbe23d5f1ddf5ac5abba6f9ccbc69ce35464b59d2eef9195ea85306618ae'
          or json.loads(previous)==doc,'Forecourt edited independently')
    src=json.loads(previous)
    check(src['replaces']==doc['replaces'] and [b['id'] for b in doc['boxes']]==[b['id'] for b in src['boxes']],
          'Fixture ownership changed')
    lines=previous.decode().splitlines()
    check(len(lines)==2+len(doc['boxes']),'Changed grounds file format')
    for i,(a,b) in enumerate(zip(src['boxes'],doc['boxes'])):
        if a!=b:
            check(a['id'].startswith('grove-') or a['id']=='fence-east','Unexpected fixture change')
            lines[i+1]='  '+compact(b)+(',' if i+1<len(doc['boxes']) else '')
    lines[-1]='],"parkway":'+compact(doc['parkway'])+'}'
    updates[file]=('\n'.join(lines)+'\n').encode()
    check(json.loads(updates[file])==doc,'Unmerged fixture records')
    for dest,data in updates.items():
        if (root/dest).read_bytes()!=data:
            (root/dest).write_bytes(data)
            print(dest,len(data),digest(data)[:12])

if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    for arg in ('candidate','root'):parser.add_argument(arg,type=Path)
    args=parser.parse_args()
    install(args.candidate,args.root)

# SPDX-License-Identifier: MIT
"""Promote 36 only, on top of a matching input. No directory-wide replacement."""
from pathlib import Path
from hashlib import sha256
import argparse,gzip,json,tempfile,os

INDEX='content/authoring/districts/index.json'
ATLAS='content/campus/atlas.json'
PACK='content/packs/campus.community.json'
LAYER='campus/community.bin.gz'
OLD='campus/qilin.bin.gz'
HOST='qilin36'
NEW={'sichuang36':'qilin-sichuang36','sichuangfood':'qilin-sichuangfood'}

def check(ok,why):
    if not ok:raise ValueError(why)

def digest(data):return sha256(data).hexdigest()
def rows(obj,key):
    ret={r[key]:r for r in obj}
    check(len(ret)==len(obj),'duplicate '+key)
    return ret

def promote(base,stage,root,apply=False):
    for flag in ('review-only','draft-only'):
        check(not(stage/flag).exists(),flag+' build')
    check(root.resolve()!=stage.resolve(),'stage must be separate from target')
    def load(name):return json.loads((stage/name).read_bytes())
    def clean(name):return json.loads((base/name).read_bytes())
    pack=load(PACK)
    ids=rows(pack['entities'],'id')
    check(pack['id']=='campus.community' and pack['map']=='campus','wrong pack')
    check(pack['models']=={k:f'models/{k}.glb.gz' for k in NEW},'unexpected asset or provisional room')
    check(all(any(i=='district.'+k or i.startswith('district.'+k+'.') for k in NEW)for i in ids),'unknown owner')
    check(set(rows(load('community-inventory.json')['sites'],'site'))==set(NEW.values()),'build report')
    atlas=load(ATLAS);sites=load(INDEX)
    changed={PACK,ATLAS,INDEX}
    a,b=clean(ATLAS),clean(INDEX)
    old=rows(a['layers'],'path');ns=rows(atlas['layers'],'path')
    check(LAYER not in old and set(ns)==set(old)|{LAYER},'requires an uncut host')
    a['layers']=[ns[OLD] if k==OLD else l for k,l in old.items()]+[ns[LAYER]]
    check(a==atlas,'unrelated layer mutation')
    for layer in (OLD,LAYER):
        f='public/'+layer
        data=(stage/f).read_bytes()
        check(len(data)==ns[layer]['bytes'] and digest(data)==ns[layer]['sha256'],layer)
        changed.add(f)
    before=rows(b['sites'],'asset');after=rows(sites['sites'],'asset')
    check(set(after)-set(before)==set(NEW) and set(before)<=set(after),'unapproved installation')
    before.update({k:after[k]for k in (*NEW,HOST)})
    b['sites']=sorted(before.values(),key=lambda s:s['id'])
    check(b==sites,'unrelated site mutation')
    for key in (*NEW,HOST):
        item=after[key]
        check(item['codes']==['QN-012'] and item['parcel']=='1159609640','building identity')
        check(item['owner']=='district.'+key and item['id']==NEW.get(key,'qilin-south-36'),'owner')
        file='content/authoring/districts/'+item['id']+'.json.gz'
        glb=f'public/models/{key}.glb.gz'
        packet=(stage/file).read_bytes()
        page=json.loads(gzip.decompress(packet))
        check(len(packet)==item['bytes']and digest(packet)==item['digest'] and len(page['objects'])==item['objects'],file)
        check(digest((stage/glb).read_bytes())==page['glbSHA256']==item['glbSHA256'],glb)
        if key==HOST:
            arc=page['arcade']
            check(set(arc['assets'])==set(NEW)and arc['hostGLBSHA256']==digest((base/glb).read_bytes()),'stale host')
        else:
            check(digest((root/item['source']).read_bytes())==item['sha256'],'rebuild '+key)
            check(ids[item['owner']]['view']['asset']==key and all(ids[i]['anchor']['travel']for i in item['anchors']),'anchor')
        changed.update([file,glb])
    # Check every destination before touching any of them. Single-file atomic renames
    # prevent partially written gzips. The indices are published after the binaries.
    plan={}
    for k in sorted(changed,key=lambda k:(k in (PACK,INDEX,ATLAS),k)):
        out=root/k
        check(not out.is_symlink() and out.resolve().is_relative_to(root.resolve()),k)
        orig=(base/k).read_bytes() if (base/k).exists() else None
        actual=out.read_bytes() if out.exists() else None
        raw=(stage/k).read_bytes()
        data=(json.dumps(atlas,ensure_ascii=False,indent=2)+'\n').encode() if k==ATLAS else raw
        if actual==data:continue
        check(actual in (orig,raw),'local change or other baseline '+k)
        plan[out]=data
    if apply:
        for dest,data in plan.items():
            with tempfile.NamedTemporaryFile(dir=dest.parent,delete=False)as f:
                f.write(data)
            temp=Path(f.name)
            try:
                temp.chmod(0o644)
                os.replace(temp,dest)
            finally:temp.unlink(missing_ok=True)
    print('installed' if apply else 'verified',len(plan),'files',sum(map(len,plan.values())),'bytes')

if __name__=='__main__':
    p=argparse.ArgumentParser()
    for key in ('base','stage'):p.add_argument('--'+key,type=Path,required=True)
    p.add_argument('--apply',action='store_true')
    args=p.parse_args()
    promote(args.base,args.stage,Path.cwd(),args.apply)

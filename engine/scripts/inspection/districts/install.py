# SPDX-License-Identifier: MIT
"""Copy a checked map pack into the current source tree without changing other layers."""
import json,hashlib,gzip,struct,shutil
from pathlib import Path

def put(path,value):
    if not path.is_file() or path.read_bytes()!=value:
        path.parent.mkdir(exist_ok=True,parents=True)
        tmp=path.with_name(path.name+'.new')
        with tmp.open('xb') as f:f.write(value)
        tmp.replace(path)

def install(stage,kind):
    root=Path('content')
    atlas=root/'campus/atlas.json'
    target=json.loads(atlas.read_bytes())
    source=json.loads((stage/atlas).read_bytes())
    for k in ['geometry','navigation','contact']:
        if source[k]['sha256']!=target[k]['sha256']:raise ValueError(f'Review changed {k} first')
    name=f'campus/{kind}.bin.gz'
    layer,=[a for a in source['layers'] if a['path']==name]
    zipfile=Path('public')/name
    buf=(stage/zipfile).read_bytes()
    if hashlib.sha256(buf).hexdigest()!=layer['sha256']:raise ValueError('Damaged layer')
    data=gzip.decompress(buf)
    meta=json.loads(data[4:4+struct.unpack_from('<I',data)[0]])
    for a in target['layers']:
        if a['path']==name and a!=layer:raise ValueError('Existing layer differs. Rebuild using a clean base.')
    if layer not in target['layers']:target['layers'].append(layer)
    if meta.get('parentLayer') and meta['parentLayer'] not in {v['sha256']for v in target['layers']}:
        raise ValueError('Stage the matching structural revision first')
    pack=root/f'packs/campus.{kind}.json'
    product=json.loads((stage/pack).read_bytes())
    files={pack:(json.dumps(product,indent=2,ensure_ascii=False)+'\n').encode(),zipfile:buf}
    for k,digest in meta['models'].items():
        dest=Path('public')/product['models'][k]
        value=(stage/dest).read_bytes()
        if hashlib.sha256(value).hexdigest()!=digest:raise ValueError('Stale model '+k)
        files[dest]=value
    if kind=='garden':
        grounds=root/'venues/grounds.json'
        current=grounds.read_text()
        old=json.loads(current)
        replacement=json.loads((stage/grounds).read_bytes())
        # Preserve unrelated manual lines. Refuse to change a modified tree.
        by_id={v['id']:v for v in replacement['boxes']}
        wanted={i for i,v in by_id.items() if i.startswith('grove-') or i.startswith('fence-north')}
        existing={v['id'] for v in old['boxes']}
        if not wanted.issubset(existing) and hashlib.sha256(grounds.read_bytes()).hexdigest()[:12]!='76e0e31e8f00':
            raise ValueError('Reconcile modified forecourt plantings')
        for v in old['boxes']:
            if v['id'] in wanted and v!=by_id[v['id']]:
                enc=lambda a:json.dumps(a,separators=(',',':'),ensure_ascii=False)
                if current.count(enc(v))!=1:raise ValueError('Changed grounds formatting')
                current=current.replace(enc(v),enc(by_id[v['id']]))
        additions=[json.dumps(v,separators=(',',':'))for i,v in by_id.items() if i in wanted-existing]
        if additions:
            a,b=current.rsplit(']}',1)
            current=a.rstrip()+',\n  '+',\n  '.join(additions)+'\n]}'+b
        files[grounds]=current.encode()
    index=root/'authoring/districts/index.json'
    registry=json.loads(index.read_bytes())if index.exists()else dict(schema=1,sites=[])
    for entry in json.loads((stage/index).read_bytes())['sites']:
        if entry['asset'] not in meta['models']:continue
        path=index.with_name(entry['id']+'.json.gz')
        value=(stage/path).read_bytes()
        if entry['digest']!=hashlib.sha256(value).hexdigest():raise ValueError('Stale source page')
        files[path]=value
        if entry not in registry['sites']:registry['sites'].append(entry)
    registry['sites'].sort(key=lambda a:a['id'])
    files[index]=(json.dumps(registry,indent=2,ensure_ascii=False)+'\n').encode()
    for path,value in files.items():
        if path!=index and path.name!='grounds.json'and path.exists() and path.read_bytes()!=value:
            raise ValueError('Existing asset '+str(path))
    for path,value in files.items():put(path,value)
    put(atlas,(json.dumps(target,ensure_ascii=False,indent=2)+'\n').encode())

if __name__=='__main__':
    import sys
    install(Path(sys.argv[1]),sys.argv[2])

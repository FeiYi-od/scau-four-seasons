# SPDX-License-Identifier: MIT
"""Metadata-only migration for already installed site packets.

No Blender, terrain, meshes or transforms are written. Source tables are
local authoring data and are never added to the player download.
"""
import argparse,hashlib,json,gzip,sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[2]/'campus'))
from common import compact,zipped
from registry import classify

def sync(root,paths):
    directory=root/'content/authoring/districts'
    index=directory/'index.json'
    sites=json.loads(index.read_bytes())
    tags={};writes={};count=0
    def put_json(file,obj):
        if json.loads(file.read_bytes())==obj:return
        pretty=file.read_bytes().startswith(b'{\n  ')
        writes[file]=((json.dumps(obj,ensure_ascii=False,indent=2).encode() if pretty else compact(obj))+b'\n')
    for site in sites['sites']:
        if site['area']=='qilin':site['area']='qilin_south'
        for key in site['anchors']:
            if key in tags:raise ValueError('Ambiguous destination '+key)
            tags[key]='district.'+site['area']
        name=site['id']
        if name in ('south-arbgate','south-linfeng','south-gardenland'):continue
        file=next((folder/(name+'.json')for folder in paths if (folder/(name+'.json')).is_file()),None)
        if not file:continue
        source=json.loads(file.read_bytes())
        if site['sha256']!=source['sha256'] or source['id']!=name:raise ValueError('Changed packet '+name)
        objects={o['id']:o for o in source['objects'] if o['triangles']}
        page=directory/(name+'.json.gz')
        data=page.read_bytes()
        if hashlib.sha256(data).hexdigest()!=site['digest']:raise ValueError('Changed parts '+name)
        fragment=json.loads(gzip.decompress(data))
        fragment['materials']=[m['name']for m in source['materials']]
        for item in fragment['objects']:
            obj=objects.pop(item['id'],None)
            if obj:item['materials']=obj['materials']
            item['role']=classify(item['name'])
        if name=='taishan-eastpool':
            bindings=[]
            for i,suffix in [(0,'shallow'),(6,'lanes')]:
                obj=objects.pop(source['objects'][i]['id'])
                bindings.append(dict(source=obj['id'],entity=site['owner']+'.'+suffix,kind='water',
                        name=obj['name'].split(' / ')[-1],triangles=obj['triangles']))
            site['bindings']=bindings
        if objects:raise ValueError('Source without draw or native entity: '+str(list(objects)[:4]))
        if json.loads(gzip.decompress(data))!=fragment:
            value=zipped(compact(fragment))
            site.update(bytes=len(value),digest=hashlib.sha256(value).hexdigest())
            writes[page]=value
    put_json(index,sites)
    for pack in ('garden','districts','central','taishan','qilin'):
        file=root/('content/packs/campus.'+pack+'.json')
        if not file.is_file():continue
        data=json.loads(file.read_bytes())
        for e in data['entities']:
            if e['id']not in tags:continue
            if not e.get('anchor',{}).get('travel'):raise ValueError('Missing travel anchor '+e['id'])
            e['tags']=[k for k in e.get('tags',[])if not k.startswith('district.')]+[tags.pop(e['id'])]
            count+=1
        put_json(file,data)
    if tags:raise ValueError('No destination '+str(tags))
    for file,buf in writes.items():file.write_bytes(buf)
    print('destinations',count,'metadata updates',len(writes))
if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('root',type=Path)
    parser.add_argument('sources',nargs='*',type=Path)
    args=parser.parse_args()
    sync(args.root,args.sources)

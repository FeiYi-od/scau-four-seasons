# SPDX-License-Identifier: MIT
"""Assign each retained or authored draw to its signed packet and parcel."""
import gzip
import json
import math
from pathlib import Path
import struct
import subprocess
from functools import lru_cache

import numpy as np
import west

from prepare import PINS,original
from rebase import compact,digest

AUTHOR = Path('content/authoring/huashan')
ARCH = [('hsarch','arch','星湖石拱桥 · 桥身与栏柱'),('hslinks','links','星湖石拱桥 · 垂链和花槽')]
LABELS = {
    'huashan_east':'东门路面、台阶和路侧设施',
    'huashan_lake':'西园湖侧引道和护坡',
    'huashan_entries':'门前步道与铺地',
    'huashan_court':'15 栋前场与架空层',
    'huashan_xiyuan':'西园门前平台',
    'huashan_landmarks':'华山地物',
}
SOURCE = 'Qiongkura · scau-four-seasons / ec95852 + 9825629'


@lru_cache(maxsize=None)
def upstream(path):
    # A future edit in the working tree must not certify its own origin.
    raw = subprocess.check_output(['git','show',PINS['revision']+':'+path])
    return dict(path=path,sha256=digest(raw))


def export_recipe(asset,objects):
    parts = sorted({p for o in objects for p in o.get('inputs',[])})
    if not parts:
        return None
    assert asset in ('hsarch','hslinks','hsactivity','hstrack')
    names = (['stone_bridge','parts'] if asset in ('hsarch','hslinks')
             else ['build','survey','parts','details','scene'])
    sources = [upstream('src/districts/huashan/precinct/'+n+'.py') for n in names]
    return dict(revision=PINS['revision'],entry=sources[0],modules=sources[1:],
                exporter=upstream('tools/gamekit/export_huashan.py'),
                parts=[dict(path=p,sha256=PINS['files'][p]) for p in parts])


def glb(raw):
    assert raw[:4]==b'glTF' and len(raw)==int.from_bytes(raw[8:12],'little')
    n = int.from_bytes(raw[12:16],'little')
    doc = json.loads(raw[20:20+n])
    body = raw[28+n:]
    def field(i,dtype,size):
        a = doc['accessors'][i]
        view = doc['bufferViews'][a['bufferView']]
        b = np.frombuffer(body,dtype,count=size*a['count'],offset=view['byteOffset'])
        assert view['byteLength']==b.nbytes
        return b.reshape(-1,size)
    pieces = []
    for node in doc['nodes']:
        prim, = doc['meshes'][node['mesh']]['primitives']
        a = prim['attributes']
        assert prim['material']==0 and doc['accessors'][prim['indices']]['componentType']==5123
        fields = (field(a['POSITION'],'<f4',3),field(a['NORMAL'],'i1',4),field(a['COLOR_0'],'u1',4))
        faces = field(prim['indices'],'<u2',1).reshape(-1,3)
        assert len(faces)==node['extras']['sourceSpans'][0][1] and len(fields[0])>faces.max()
        pieces.append((node,fields,faces))
    return doc,pieces


def part(key,label,role,module,**extra):
    f = 'tools/gamekit/'+module+'.py'
    return dict(id=key,name=label,role=role,source=f,sha256=PINS['files'][f],**extra)


def batches(asset,info,pieces,table,spans):
    group = spans['groups'].get(asset)
    for i,(node,fields,faces) in enumerate(pieces):
        key = node['extras']['sourceSpans'][0][2]
        name = node['name']
        if not i and group:
            # Strip old pavement intervals first. The author emits the
            # complete road buffer followed by the independent scene buffer.
            total = sum(n for _,_,n,_,_ in group)
            kept = len(faces)-total
            cuts = spans['cuts'][asset]
            assert kept>0 and table[key]['triangles']==kept+sum(b-a for a,b in cuts)
            yield name,fields,faces[:kept],table[key],node['extras']['siteZone']
            offset = kept
            for mode in ('mesh','scene'):
                start = 0
                groups = {}
                for m,first,n,module,fn in group:
                    if m!=mode:continue
                    assert first==start
                    start += n
                    groups.setdefault(module,[]).append((offset+first,n,fn))
                for module,ranges in groups.items():
                    k = module[8:]
                    ref = info['id']+'.'+k+'-'+mode
                    obj = part(ref,LABELS[module],'ground' if mode=='mesh' else 'building',module,
                               ranges=ranges)
                    block = np.concatenate([faces[j:j+n] for j,n,_ in ranges])
                    yield asset+'-'+k+'-'+mode,fields,block,obj,'furnishing' if mode=='mesh' else 'shell'
                offset += start
            assert offset==len(faces)
            continue
        obj = table.get(key)
        if asset in ('hsarch','hslinks'):
            obj = part(info['id']+'.part-'+str(i+1),info['collection'],'building','huashan_landmarks',
                       parcel='613986242',inputs=['game/roads/landmarks/bridge.ply.gz'])
            name = asset+'-613986242-'+str(i)
        elif asset=='hsactivity' and '-614119144-' in name:
            n = int(name.rsplit('-',1)[1])
            obj = part(info['id']+'.614119144'+('' if n==0 else '.part-'+str(n+1)),
                       '新学活 · 圆厅、采光顶与折翼','building','huashan_landmarks',
                       parcel='614119144',inputs=['game/roads/landmarks/'+k+'.ply.gz'for k in ('rotunda','skylight','careers','wing','square')])
        elif asset=='hstrack' and '-west-' in name:
            obj = part(info['id']+'.stands','华山田径场 · 西看台和配楼','building','huashan_landmarks',
                       inputs=['game/roads/landmarks/'+k+'.ply.gz'for k in ('stands','south','north','middle')])
        elif asset=='hsyard' and '-317145478-' in name:
            obj = part(key,'华山 14 至 16 栋 · 架空层与外立面','building','huashan_court',parcel='317145478')
        elif asset=='hscourts' and obj and obj['triangles']!=len(faces):
            obj = dict(obj,edit='tools/gamekit/huashan_entries.py')
        elif asset=='hsyard' and '-lamp-' in name:
            obj = dict(obj,edit='tools/gamekit/huashan_lake.py')
        if not obj:raise ValueError((asset,name,key))
        yield name,fields,faces,obj,node['extras']['siteZone']


def pack(asset,base,draws):
    doc = {k:base[k]for k in ('asset','materials')}
    doc.update(scene=0,scenes=[dict(nodes=[])],nodes=[],meshes=[],accessors=[],bufferViews=[])
    payload = bytearray()
    def add(array,kind,form,**opts):
        index = len(doc['accessors'])
        view = dict(buffer=0,byteOffset=len(payload),byteLength=array.nbytes)
        if kind==5120:view['byteStride']=4
        doc['bufferViews'].append(view)
        doc['accessors'].append(dict(bufferView=index,componentType=kind,count=len(array),type=form,**opts))
        payload.extend(array.tobytes())
        payload.extend(bytes(-len(payload)%4))
        return index
    points,objects = [],[]
    for name,(p,n,c),faces,obj,zone in draws:
        ids,ind = np.unique(faces.ravel(),return_inverse=True)
        xyz = p[ids]
        assert len(ids)<65536 and np.all(np.isfinite(xyz))
        assert np.array_equal(p[faces],xyz[ind.reshape(-1,3)])
        attrs = dict(POSITION=add(xyz,5126,'VEC3',min=xyz.min(0).tolist(),max=xyz.max(0).tolist()),
                     NORMAL=add(n[ids],5120,'VEC3',normalized=True),
                     COLOR_0=add(c[ids],5121,'VEC4',normalized=True))
        idx = add(ind.astype('<u2'),5123,'SCALAR')
        slot = len(doc['nodes'])
        doc['scenes'][0]['nodes'].append(slot)
        doc['nodes'].append(dict(mesh=slot,name=name,extras=dict(siteZone=zone,sourceSpans=[[0,len(faces),obj['id']]])))
        doc['meshes'].append(dict(primitives=[dict(attributes=attrs,indices=idx,material=0)]))
        objects.append(dict(obj,triangles=len(faces),draw=[dict(node=name,firstFace=0,faces=len(faces))]))
        points.append(xyz)
    assert len({o['id']for o in objects})==len(objects)
    doc['buffers'] = [dict(byteLength=len(payload))]
    meta = compact(doc)
    meta += b' '*(-len(meta)%4)
    data = struct.pack('<4sIII4s',b'glTF',2,28+len(meta)+len(payload),len(meta),b'JSON')+meta
    data += struct.pack('<I4s',len(payload),b'BIN\0')+payload
    xyz = np.concatenate(points)
    bounds = [xyz.min(0).tolist(),xyz.max(0).tolist()]
    blob = gzip.compress(data,compresslevel=8,mtime=0)
    print(asset,len(blob),'bytes',len(objects),'draws',sum(o['triangles']for o in objects),'faces')
    assert len(blob)<1350000,asset
    return blob,objects,bounds


def split_bridge(hs,before):
    # The lakeside buildings retain their old replacement contract. Only
    # the 488 extra source faces can disappear when the arch is ready.
    asset,slug,_ = ARCH[0]
    old = next(p for p in before if p['asset']=='hslake')
    p = next(p for p in hs['placements'] if p['asset']=='hslake')
    prior = {(r['page'],r['chunk']):r for r in old['render']}
    own = []
    for r in p['render']:
        base = prior.get((r['page'],r['chunk']),{}).get('drop',[])
        rest = [s for s in r['drop']if s not in base]
        if rest:own.append(dict(r,drop=rest,lower=[]))
    assert sum(n for r in own for _,n in r['drop'])==488
    p['render'] = old['render']
    hs['placements'].append(dict(site='huashan-'+slug,asset=asset,grid=[],render=own,physical=[],trees=[]))


def build(root,hs,packdata,out):
    spans = json.loads((root/'spans.json').read_bytes())
    path = AUTHOR/'index.json'
    index = json.loads(original(str(path)))
    table = {s['asset']:s for s in index['sites']}
    before = hs['placements']
    hs['placements'] = json.loads((root/'placements.json').read_bytes())
    split_bridge(hs,before)
    for asset,slug,label in ARCH:
        key = 'district.hsroads.'+slug
        table[asset] = dict(id='huashan-'+slug,asset=asset,owner=key,collection=label,codes=[],parcels=[],status='installed')
        index['sites'].append(table[asset])
        packdata['models'][asset]='models/'+asset+'.glb.gz'
        packdata['entities'].append(dict(id=key,name=label,p=[0,0,0],view=dict(kind='model',asset=asset)))
    added = 0
    renew = {}
    for asset in list(spans['cuts'])+['hsactivity','hstrack','hsarch','hslinks']:
        info = table[asset]
        target = AUTHOR/(info['id']+'.json.gz')
        old = {}
        if asset in ('hsarch','hslinks'):
            base,pieces = glb((root/'hslake.glb').read_bytes())
            pieces = pieces[5:8] if asset=='hsarch' else pieces[8:]
        else:
            base,pieces = glb((root/(asset+'.glb')).read_bytes())
            old = {o['id']:o for o in json.loads(gzip.decompress(original(str(target))))['objects']}
        draws = list(batches(asset,info,pieces,old,spans))
        count = sum(len(t)for _,_,t,_,_ in draws)
        assert count==sum(len(t)for _,_,t in pieces)
        if asset=='hsyard':
            bank=west.shoulder(json.loads((root/'bed.json').read_bytes()),json.loads((root/'fit.json').read_bytes()))
            draws.append(bank)
            count+=len(bank[2])
            index['files'][west.SOURCE]=bank[3]['sha256']
        added += count-info.get('triangles',0)
        blob,objects,bounds = pack(asset,base,draws)
        out[Path('public/models')/(asset+'.glb.gz')]=blob
        sha = digest(blob)
        hs['models'][asset]=sha
        hs['regions'][asset] = [math.floor(bounds[0][0]),math.floor(bounds[0][2]),
                                math.ceil(bounds[1][0]),math.ceil(bounds[1][2])]
        for p in hs['placements']:
            if p['asset']==asset:p['sha256']=sha
        info.update(glbSHA256=sha,source=SOURCE,sha256=digest(compact(PINS)),triangles=count,bounds=bounds)
        desc = {k:info[k] for k in ('id','asset','owner','collection','codes','source','sha256','glbSHA256')}
        doc = dict(schema=1,**desc,objects=objects,materials=['Huashan'])
        out[target] = gzip.compress(compact(doc),compresslevel=8,mtime=0)
        info.update(bytes=len(out[target]),digest=digest(out[target]))
        recipe = export_recipe(asset,objects)
        if recipe:info['projectExport'] = recipe
        if asset in ('hsyard','hsactivity'):
            renew[asset] = np.concatenate([fields[0][faces]for name,fields,faces,obj,_ in draws if obj.get('parcel')])
    index['revisions'] = [index['revision'],PINS['revision']]
    # Keep both digests of the dorm script: installed PR 28 bodies still
    # refer to the former file, while the new facade imports the revision.
    index['additions'] = PINS['files']
    out[path]=(json.dumps(index,ensure_ascii=False,indent=2)+'\n').encode()
    print('net new triangles',added)
    return renew

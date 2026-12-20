# SPDX-License-Identifier: MIT
"""Open an evidenced room in their *owning* source. Never erase a whole residential tower."""
import gzip,struct
from mesh import *
from common import binary
from inspection.shells import unpack
from seams import decode

def fragments(tri,box):
    """Half-space clipping of XYZ and any attached vertex streams."""
    inside=list(tri)
    for axis in (0,2,1):
        for level,side in ((box[0][axis],1),(box[1][axis],-1)):
            poly,inside,outside=inside,[],[]
            for a,b in zip(poly[-1:]+poly[:-1],poly):
                da,db=side*(a[axis]-level),side*(b[axis]-level)
                if da*db<0:
                    p=a+(b-a)*(da/(da-db))
                    inside.append(p)
                    outside.append(p)
                if db<=0:outside.append(b)
                if db>=0:inside.append(b)
            for k in range(2,len(outside)):
                yield np.array([outside[0],outside[k-1],outside[k]])
            if len(inside)<3:return

def touches(p,b):
    return (p.max(1)>b[0]).all(1)&(p.min(1)<b[1]).all(1)

def clip_batch(blob,page,owner,box):
    n=20+struct.unpack_from('<I',blob,12)[0]
    doc=json.loads(blob[20:n])
    views=doc['bufferViews']
    blocks=[blob[n+8+v['byteOffset']:n+8+v['byteOffset']+v['byteLength']] for v in views]
    def read(k):
        a=doc['accessors'][k]
        kind={5120:'i1',5121:'u1',5123:'<u2',5125:'<u4',5126:'<f4'}[a['componentType']]
        return np.frombuffer(blocks[a['bufferView']],kind).reshape(a['count'],-1)
    def write(k,values):
        a=doc['accessors'][k]
        blocks[a['bufferView']]=values.tobytes()
        a['count']=len(values)
        if 'min'in a:a.update(min=values.min(0).tolist(),max=values.max(0).tolist())
    parts={o['id']:o for o in page['objects']}
    edited=0
    for node in doc['nodes']:
        spans=node.get('extras',{}).get('sourceSpans')
        if not spans:continue
        pr=doc['meshes'][node['mesh']]['primitives'][0]
        attr=pr['attributes']
        pos=read(attr['POSITION'])
        orig=node['translation']+owner
        idx=read(pr['indices']).reshape(-1,3)
        take=touches(pos[idx]+orig,box)
        if not take.any():continue
        channels={k:read(v) for k,v in attr.items()if k!='POSITION'}
        data=np.column_stack([pos+orig,*channels.values()])
        extra=[];faces=[];new=[]
        for begin,count,key in spans:
            part=parts[key]
            start=len(faces)
            for f in range(begin,begin+count):
                if not take[f]:
                    faces.append(idx[f])
                    continue
                for tri in fragments(data[idx[f]],box):
                    if np.linalg.norm(np.cross(tri[1,:3]-tri[0,:3],tri[2,:3]-tri[0,:3]))<1.e-8:continue
                    offset=len(pos)+len(extra)
                    extra.extend(tri)
                    faces.append([offset,offset+1,offset+2])
            size=len(faces)-start
            if not size:
                page.setdefault('withdrawn',[]).append(dict(id=key,name=part['name'],reason='sichuang36'))
                edited+=1
                continue
            if count!=size:
                part.update(originalTriangles=count,triangles=size)
                edited+=1
            new.append([start,size,key])
            part['draw']=[dict(node=node['name'],firstFace=start,faces=size)]
        if not new:raise ValueError('Removing a complete draw requires author review')
        used,mapped=np.unique(np.array(faces).reshape(-1),return_inverse=True)
        if len(used)>np.iinfo(idx.dtype).max:raise OverflowError('Promote indices')
        write(pr['indices'],mapped.ravel().astype(idx.dtype))
        remaining=np.vstack([data,np.array(extra).reshape(-1,data.shape[1])])[used]
        write(attr['POSITION'],(remaining[:,:3]-orig).astype('<f4'))
        i=3
        for name,values in channels.items():
            width=values.shape[1]
            array=remaining[:,i:i+width]
            if values.dtype.kind in 'ui':array=np.rint(array)
            write(attr[name],array.astype(values.dtype))
            i+=width
        node['extras']['sourceSpans']=new
    retired={p['id'] for p in page.get('withdrawn',[])}
    if retired:page['objects']=[p for p in page['objects'] if p['id']not in retired]
    if not edited:raise ValueError('Arcade does not intersect the building')
    body=bytearray()
    for v,b in zip(views,blocks,strict=True):
        v.update(byteOffset=len(body),byteLength=len(b))
        body.extend(b);body.extend(bytes(-len(body)%4))
    doc['buffers'][0]['byteLength']=len(body)
    head=compact(doc)
    head+=b' '*(-len(head)%4)
    return struct.pack('<4sIII4s',b'glTF',2,28+len(head)+len(body),len(head),b'JSON')+head+struct.pack('<I4s',len(body),b'BIN\0')+body

def host36(reg,box):
    wd=reg.out
    directory=wd/'content/authoring/districts'
    index=directory/'index.json'
    book=json.loads(index.read_bytes())
    item=next(a for a in book['sites']if a['asset']=='qilin36')
    origin=next(e['p']for e in json.loads((wd/'content/packs/campus.qilin.json').read_bytes())['entities']if e['id']==item['owner'])
    file=wd/'public/models/qilin36.glb.gz'
    page=directory/'qilin-south-36.json.gz'
    source=json.loads(gzip.decompress(page.read_bytes()))
    old=sha(file.read_bytes())
    if old!=item['glbSHA256'] or old!='c60379b26a8d976063515d6f321d01c5a406f85c3a0aea3232ecd7ea0af112b2' or sha(page.read_bytes())!=item['digest']:
        raise ValueError('Rebase the arcade cut onto a clean 36 host')
    data=zipped(clip_batch(gzip.decompress(file.read_bytes()),source,np.array(origin),box),7)
    binding=sha(data)
    source.update(glbSHA256=binding,arcade=dict(hostGLBSHA256=old,volume=box,assets=['sichuang36','sichuangfood']))
    packet=zipped(compact(source))
    item.update(digest=sha(packet),bytes=len(packet),glbSHA256=binding)
    item['objects']=len(source['objects'])
    item['note']+=' 生科与食品基地同属首层，按右起第三间及同框照估位。保留上层、楼梯及首层其余部分。'
    ref=next(a for a in reg.ledger.atlas['layers']if a['path']=='campus/qilin.bin.gz')
    file2=wd/'public'/ref['path']
    layer=file2.read_bytes()
    if sha(layer)!=ref['sha256']:raise ValueError('Damaged host layer')
    h,raw=unpack(gzip.decompress(layer))
    out=[];i=0;changed=0
    for info in h['pages']:
        x,z,k,n=info[:4]
        block=raw[i:i+n*18]
        i+=len(block)
        if k.startswith('qilin-qilin36-'):
            p=decode(block,n,x,z)
            ids=touches(p,box)
            if ids.any():
                clipped=[t for v in p[ids] for t in fragments(v,box)]
                a=np.vstack([p[~ids],np.asarray(clipped).reshape(-1,3,3)])
                q=np.rint((a-[x*32,0,z*32])*100)
                keep=np.any(np.cross(q[:,1]-q[:,0],q[:,2]-q[:,0]),axis=1)
                q=q[keep]
                if not len(q) or np.max(np.abs(q))>32766:raise ValueError(k)
                info[3]=len(q);changed+=1
                block=q.astype('<i2').view('u1').reshape(-1,18).T.tobytes()
        out.append(block)
    if not changed or i!=len(raw):raise ValueError('Host collision mismatch')
    h['models']['qilin36']=binding
    next(p for p in h['placements']if p['asset']=='qilin36')['sha256']=binding
    layer=zipped(binary(h,b''.join(out)),7)
    ref.update(bytes=len(layer),sha256=sha(layer))
    file2.write_bytes(layer);file.write_bytes(data);page.write_bytes(packet)
    index.write_bytes(json.dumps(book,ensure_ascii=False,indent=2).encode()+b'\n')
    print('36 host carved',changed,'pages',binding,flush=True)

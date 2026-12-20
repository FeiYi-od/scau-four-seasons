# SPDX-License-Identifier: MIT
"""Split Qiongkura's one-shot preview into independently streamed Huashan sites."""
import gzip
import json
from pathlib import Path
import struct
import numpy as np

from rebase import compact, digest, unpack
from stage import HERE, checked
from apron import graft

# Points assign non-building features (roads, lamps, paving) to a nearby lot.
# A whole building and all its previous architecture spans share one owner.
# Registration bounds are computed from the geometry, not these points.
GROUPS = [
    ('track', -1390,-299,'华山田径场与网球场',()),
    ('pool', -1414,-164,'泳场与南侧球场',(921932536,)),
    ('porch',-1300,-252,'华山 1、4 栋与竹铭书屋',(694564807,693341427)),
    ('bank',-1294,-375,'华山 19 栋与西湖沿岸',(614119145,)),
    ('lake',-1221,-311,'华山 2、5 栋',(694564808,693341426)),
    ('lane',-1112,-288,'华山 3、6、7 栋',(694564809,693341425,693341424)),
    ('courts',-994,-307,'华山 8 至 11 栋',(614119148,614119150)),
    ('yard',-1065,-466,'华山 14 至 16 栋',(317145478,)),
    ('north',-1148,-537,'华山 17、18 栋',(584464449,)),
    ('south',-1401,-62,'华山 20 至 24 栋与附楼',(693341417,693341418,693341419,693341420,693341421,1207105385)),
    ('activity',-967,-215,'华山学生活动中心',(614119144,)),
    ('science',-1008,-536,'教学科研楼与兽医学院',(8503652,8503653)),
    ('animal',-910,-538,'动科科技楼',(8503654,)),
    ('farm',-1338,5,'农业工程楼',(865860587,)),
    ('engineering',-1304,-112,'工程学院南北楼',(693341416,)),
    ('training',-1383,85,'机械工程训练中心与机械工程楼',(1065818651,1065818652)),
    ('chem',-1186,-53,'二号楼与庭院西侧',(614119153,)),
    ('agro',-1111,-60,'三号楼与庭院东侧',(614119152,)),
    ('ridge',-997,-650,'华山北侧校道',()),
    ('bend',-865,-367,'华山东侧校道',()),
    ('east',-757,-261,'天文台周边校道',()),
    ('outer',-639,-428,'中轴沿线校道',()),
]
OWNER = {key:i for i,(*_,lots) in enumerate(GROUPS) for key in lots}
PINS = json.loads((HERE/'pins.json').read_bytes())
HUBS = np.array([(x,z) for _,x,z,*_ in GROUPS])
REGISTER = Path('content/authoring/huashan')


def nearest(points):
    x,z = points[:,0,None],points[:,1,None]
    return np.argmin((x-HUBS[:,0])**2+(z-HUBS[:,1])**2,axis=1)


def owner(key):
    if isinstance(key,int):
        return OWNER[key]
    if key=='track' or key.startswith('court'):
        return int(key.startswith('court922'))
    return None


def fields(raw):
    start = 20+int.from_bytes(raw[12:16], 'little')
    gl = json.loads(raw[20:start])
    buf = memoryview(raw)[start+8:]
    if raw[:4]!=b'glTF' or len(buf)!=gl['buffers'][0]['byteLength'] or len(gl['bufferViews'])!=4:
        raise ValueError('Expected audited single-mesh output')
    arrays = []
    for row,kind,n in zip(gl['bufferViews'],['<f4','<f4','u1','<u4'],[3,3,4,3]):
        block = buf[row['byteOffset']:row['byteOffset']+row['byteLength']]
        a = np.frombuffer(block,dtype=kind).reshape(-1,n)
        if not np.all(np.isfinite(a)):
            raise ValueError('Invalid source vertex')
        arrays.append(a)
    return arrays


def zones(indices, points, info):
    buckets = np.full(len(indices),-1,dtype='i2')
    labels = np.full(len(indices),-1,dtype='i2')
    for i,(key,start,n) in enumerate(info['spans']):
        chosen = slice(start,start+n)
        labels[chosen] = i
        area = owner(key)
        if area is None:
            mid = points[indices[chosen]].mean(1)[:,[0,2]]
            area = nearest(mid)
        buckets[chosen] = area
    assert min(labels)>=0 and min(buckets)>=0
    return buckets,labels


def author(key):
    if not isinstance(key,int):
        return 'huashan_sport' if owner(key) is not None else 'road_mesh'
    section = GROUPS[OWNER[key]][0]
    if section in ('chem','agro'):
        return 'huashan_colleges'
    if section in ('farm','engineering','training'):
        return 'huashan_south'
    if section in ('animal','science','activity'):
        return 'huashan_north'
    return 'huashan_sport' if section=='pool' else 'huashan_dorms'


def archive(index, arrays, selected, ids, info, plots):
    pos, normals, colors, triangles = arrays
    name, _, _, label, parcels = GROUPS[index]
    asset, site = 'hs'+name, 'huashan-'+name
    pack = 'district.hsroads' if name=='chem' else 'district.hsroads.'+name
    source = 'Qiongkura · scau-four-seasons / '+PINS['revision'][:7]
    gl = dict(asset=dict(version='2.0',generator='Wushan | Huashan spatial assembly',
            copyright=source+' | MIT | map data © OpenStreetMap contributors (ODbL)'),
            extensionsUsed=['KHR_mesh_quantization'],scene=0,scenes=[dict(nodes=[])],
            materials=[dict(name='Huashan',doubleSided=True,
                pbrMetallicRoughness=dict(metallicFactor=0,roughnessFactor=1))],
            nodes=[], meshes=[], accessors=[], bufferViews=[])
    payload = bytearray()

    def field(a,dtype,kind,stride=0,**params):
        view = dict(buffer=0,byteOffset=len(payload),byteLength=a.nbytes)
        if stride:
            view['byteStride'] = stride
        gl['bufferViews'].append(view)
        gl['accessors'].append(dict(bufferView=len(gl['bufferViews'])-1,componentType=dtype,
                                    type=kind,count=len(a),**params))
        payload.extend(a.tobytes())
        payload.extend(bytes(-len(payload)%4))
        return len(gl['accessors'])-1

    corners = pos[triangles[selected]]
    bounds = np.array([op(corners,axis=(0,1)) for op in (np.min,np.max)])
    objects = []
    for k in np.unique(ids[selected]):
        key = info['spans'][k][0]
        file = 'tools/gamekit/'+author(key)+'.py'
        polygon = plots.get(str(key))
        title = {'road_mesh':'道路铺装','lamp':'路灯','verge':'接坡与庭院','track':'田径场',
                 'apron':'原水池北沿草皮'}.get(key)
        if not title:
            title = polygon['name'] if polygon else '球场 '+str(key)[5:]
            if title=='住宅':
                title = label
        obj = dict(id=site+'.'+str(key).replace('_','-'),name=title,role='building' if polygon else
                   'lighting' if key=='lamp' else 'ground',source=file,sha256=PINS['files'][file])
        if key=='apron':
            obj.update(source='scripts/inspection/huashan/apron.py',
                       sha256=digest((HERE/'apron.py').read_bytes()))
        if polygon:
            obj['parcel'] = str(key)
        row = selected[ids[selected]==k]
        # Keep 16-bit element buffers when possible. Compact the original
        # vertices only. Duplicate seams with separate normals stay distinct.
        for j,faces in enumerate(np.array_split(row,int(np.ceil(len(row)/27500)))):
            keep, remap = np.unique(triangles[faces].ravel(),return_inverse=True)
            xyz = pos[keep]
            normal = np.zeros((len(keep),4),'i1')
            normal[:,:3] = np.rint(normals[keep]*127)
            short = len(keep)<=65535
            vertex = field(xyz,5126,'VEC3',min=xyz.min(0).tolist(),max=xyz.max(0).tolist())
            normal_id = field(normal,5120,'VEC3',4,normalized=True)
            color_id = field(colors[keep],5121,'VEC4',normalized=True)
            idx = field(remap.astype('<u2' if short else '<u4'),5123 if short else 5125,'SCALAR')
            attrs = dict(POSITION=vertex,NORMAL=normal_id,COLOR_0=color_id)
            node = asset+'-'+str(key)+'-'+str(j)
            # A library instance is addressed by one source id. A building
            # split across draw calls keeps its shared parcel and file but
            # gives each independently inspectable fragment a stable id.
            part = obj['id'] if j==0 else obj['id']+'.part-'+str(j+1)
            meta = dict(siteZone='furnishing' if key in ('road_mesh','verge') else 'shell',
                        sourceSpans=[[0,len(faces),part]])
            gl['scenes'][0]['nodes'].append(len(gl['nodes']))
            gl['nodes'].append(dict(mesh=len(gl['meshes']),name=node,extras=meta))
            gl['meshes'].append(dict(primitives=[dict(attributes=attrs,indices=idx,material=0)]))
            objects.append(dict(obj,id=part,triangles=len(faces),
                                draw=[dict(node=node,firstFace=0,faces=len(faces))]))
    gl['buffers'] = [dict(byteLength=len(payload))]
    meta = compact(gl)
    meta += b' '*(-len(meta)%4)
    raw = (struct.pack('<4sIII4s',b'glTF',2,28+len(meta)+len(payload),len(meta),b'JSON')+meta+
           struct.pack('<I4s',len(payload),b'BIN\0')+payload)
    model = gzip.compress(raw,compresslevel=6,mtime=0)
    sha = digest(model)
    codes = [c for k in parcels for c in plots[str(k)]['inventory']]
    header = dict(id=site,asset=asset,owner=pack,collection=label,codes=codes,
                  source=source,sha256=digest(compact(PINS)),glbSHA256=sha)
    data = dict(schema=1,**header,objects=objects,materials=['Huashan'])
    directory = gzip.compress(compact(data),compresslevel=8,mtime=0)
    register = dict(**header,bytes=len(directory),digest=digest(directory),status='installed',
                    triangles=len(selected),bounds=bounds.tolist(),parcels=list(parcels))
    entity = dict(id=pack,name=label if label.startswith('华山') else '华山 · '+label,p=[0,0,0],view=dict(kind='model',asset=asset))
    return register,entity,model,directory


def models(root, info, output, pack, patch):
    plots = {o['key']:o for o in json.loads(Path('content/campus/plots.json').read_bytes())}
    arrays = fields((root/'huashan.glb').read_bytes())
    assert len(arrays[3])==info['triangles']==1030790
    info['spans'].append(['apron',len(arrays[3]),len(patch)//3])
    arrays = graft(arrays,patch)
    groups,ids = zones(arrays[3],arrays[0],info)
    sites = {}
    assert len(groups)==1030806
    assert set(info['plots'])==set(OWNER)
    for group in sorted(set(groups)):
        row,entity,blob,page = archive(group,arrays,np.flatnonzero(groups==group),ids,info,plots)
        sites[group] = row
        filename = 'models/'+row['asset']+'.glb.gz'
        output[Path('public')/filename] = blob
        output[REGISTER/(row['id']+'.json.gz')] = page
        pack['models'][row['asset']] = filename
        pack['entities'].append(entity)
        print(row['id'],row['triangles'],len(blob))
    survey = (root.parent/'audited'/'huashan.json').read_bytes()
    plan = json.loads(checked(survey,PINS['files']['game/roads/huashan.json']))
    data = dict(schema=1,**PINS,ways=plan['ways'],sites=list(sites.values()))
    output[REGISTER/'index.json'] = (json.dumps(data,ensure_ascii=False,indent=2)+'\n').encode()
    return sites

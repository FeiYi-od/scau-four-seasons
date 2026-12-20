# SPDX-License-Identifier: MIT
"""Build a local, reversible South district addition over an existing campus."""
import argparse, shutil, json
from pathlib import Path
from hashlib import sha256
import numpy as np
from authored import pavilion,gate,normals,PIN
from garden_mesh import Model
from ridge import Ridge,herbarium
from common import compact,binary,zipped
from surface import contact_pages
from finishes import ground,chart
from landscape import approach,stair_plants,gate_plants
from inspection.districts.registry import record

def pack_layer(atlas,assets,r,p,g,labels):
    h=dict(name='garden',schema=1,geometry=atlas['geometry']['sha256'],contact=atlas['contact']['sha256'],
           models={v['asset']:v['sha256'] for v in assets},pages=[],supports=[])
    h['regions']={}
    for asset,objs in [('linfeng',p),('arbgate',g)]:
        pts=np.concatenate([o.p for o in objs]).reshape(-1,3)[:,[0,2]]
        h['regions'][asset]=np.r_[np.floor(pts.min(0)),np.ceil(pts.max(0))].astype(int).tolist()
    parts=[]
    def add(kind,v,walk=False):
        name='garden-'+kind
        for row,data in contact_pages('floor' if walk else 'wall',v):
            row[2]=name
            h['pages'].append(row)
            parts.append(data)
        if walk:h['supports'].append(name)
    def walls(items,ids):
        t=np.concatenate([items[i-1].p for i in ids])
        return t[np.abs(normals(t)[:,0,1])<.70]
    add('ridge',r.triangles,True)
    add('return',r.step.surfaces(),True)
    add('flight',p[13].surfaces(),True)
    add('porch',np.concatenate([p[10].surfaces(),r.approach_contact]),True)
    add('terrace',np.concatenate([p[i-1].surfaces() for i in (2,4,10)]),True)
    # The back of each seat is on the same short host as its slats.
    # Detached rails at 19 cm from the spine would block the seated body.
    # The hanging fretwork, conversely, is overhead camera geometry.
    add('pavilion',walls(p,(1,16,18,19,22,23,24,25,27,37,46,47,48,49,53,104)))
    add('gate',walls(g,(1,2,9,15,16,17,19,20,21,24,35,36,37,39,40,55,57,58,59,61,65)))
    add('guide',walls(g,(66,67,68,70,71,72,103,124,134,142,143,145,146,147,151,167,168)))
    add('curbs',np.concatenate([g[i-1].surfaces() for i in (16,65,66)]),True)
    # Only these exact supports are finished. The old sports slab below,
    # gates and unrelated pages retain their original material sources.
    h['materials']={'garden-'+k:'stone' for k in ('return','flight','porch','terrace','curbs')}
    finish=chart(labels,h['geometry'],h['contact'])
    h['finishBytes']=len(finish)
    parts.append(finish)
    return zipped(binary(h,b''.join(parts))),h

def benches(part):
    # Four rows of four original boards. Seat offsets are tangent to the
    # hexagon and the seated actor looks inward. No extra visible seats.
    for i,b in enumerate(part.p.reshape(4,4,36,3)):
        pts=b.reshape(-1,3)
        x,_,z=pts.mean(0)
        yaw=float(np.arctan2(x-99,z-450.4))
        s,c=np.sin(yaw),np.cos(yaw)
        width,depth=np.ptp(pts[:,[0,2]]@np.array([[c,s],[-s,c]]),axis=0).round(4)
        h=round(float(pts[:,1].max()-2.91),4)
        if not 1.65<width<3.1 or not .25<depth<.70:raise ValueError((x,z,width,depth))
        yield dict(id='garden.seat.'+str(i+1),name='林风亭 · 美人靠 '+str(i+1),
                   p=[round(x,4),2.91+h/2,round(z,4)],yaw=round(yaw,7),
                   body=dict(mode='fixed',shape='box',size=[width,h,depth],friction=.72),
                   seat=dict(slots=[dict(id=k,at=[t,h/2,0],height=h,depth=depth,source=part.source)
                       for t,k in ((-.60,'left'),(0,'center'),(.60,'right'))]))

def grounds(path,r):
    doc=json.loads(path.read_bytes())
    boxes=doc['boxes']
    keep=[]
    for box in boxes:
        x,y,z=box['center']
        if box['id']=='fence-north':
            if x!=101.18:raise ValueError('Forecourt changed')
            # The north sports rail originally crossed the top of the stairs.
            box['center'][0]=84.38
            box['size'][0]=1.24
        if box['id']=='fence-north-return':
            if x!=164.88:raise ValueError('Return rail changed')
            box['center'][0]=189.68
            box['size'][0]=21.36
        if box['id'].startswith('grove-') and 82<x<181 and 426<z<474:
            box['center'][1]=round(float(max(.1,r.sample(x,z))+box['size'][1]*.5),4)
        keep.append(box)
    # Leave both junctions, the gate inscription and the south axial view clear.
    # Use the same instanced tree renderer and physical trunks as the forecourt.
    for i,(x,z) in enumerate([(92,454.2),(107,453.5),(88,446.2),(93.8,447.2),(105.2,449.6),
        (89.4,432.7),(97,431.3),(103.6,434.4),(110.2,436.7),(114,432.9),(119.7,438.8),
        (126.1,435.7),(132,441.9),(137.9,435.6),(144,437.2),(149.8,431.6),
        (113.9,459.2),(119.3,463.3),(129.8,461.5),(147.9,451.7),(155.7,446.2),
        (164,446.8),(172.5,442.8),(176,449.2),(170,453.9),(174,435.4)]):
        at=round(float(max(.10,r.sample(x,z))+2.52),4)
        keep.append(dict(id=f'grove-{i+201}',center=[x,at,z],size=[.45,5.04,.45]))
    from corridor import resolve
    resolve(keep,r)
    # A small copy of the measured centreline travels with the slab. No
    # runtime authoring directory, spatial query or road-specific body.
    doc['parkway']={k:r.street[k] for k in ('way','line','shoulder')}
    doc['boxes']=keep
    path.write_bytes(compact(doc)+b'\n')
    return [(b['center'][0],b['center'][2]) for b in keep if b['id'].startswith('grove-')]

def make_pack(assets,r,p):
    def point(xz,eye=0):
        x,z=xz
        return [round(x,4),round(float(max(.1,r.sample(x,z)))+eye,4),round(z,4)]
    def anchor(k,name,at,target):
        return dict(id='garden.'+k,name=name,p=at,tags=['district.south'],anchor=dict(travel=True,target=target))
    entries=[dict(id='garden.'+k,name=name,p=[0,0,0],view=dict(kind='model',asset=v['asset']))
           for (k,name),v in zip([('pavilion','林风亭'),('arboretum','树木园正门'),('ridge','长岗山 · 园路')],assets)]
    entries.extend(benches(p[28]))
    gx,gz=herbarium(9.25,3.75)
    entries.extend([
        anchor('stairs','林风亭 · 白石阶',[98.79,.10,471],[99,4.2,450.4]),
        anchor('hall','林风亭 · 亭心',[99,2.91,450.45],[99,1.0,468]),
        anchor('gate','树木园 · 正门',point(herbarium(-9),.01),[158.8,4.55,435.2]),
        anchor('guide','树木园 · 全景导览',point(herbarium(9,-.55),.01),[round(gx,4),5.55,round(gz,4)]),
        anchor('east','林风亭 · 东侧步道',point([124.25,455.65]),[124.2,.45,471])])
    # Navigation uses the surveyed waypoints and real landing heights.
    # A shared prefix allows a route to start in the pavilion or at the sign.
    targets={e['id'].split('.')[-1]:e['p'] for e in entries if 'anchor' in e}
    stair=[[98.78,.1,473.27],targets['stairs']]
    hall=stair+[[98.82,.10,466.02],[98.835,.494,464.92],[98.84,.595,464.12],
                [98.98,2.91,453.6],targets['hall']]
    fork=hall+[[99.03,2.786,447.21],[99.04,2.66,446.75]]+[point(q) for q in
        [[99.06,445.87],[96.31,438.42],[105,440.75],[119,444.5],[137.93,449.58]]]
    gate=fork+[targets['gate']]
    guide=gate+[point([154.69,438.02]),point([158.085,435.668]),targets['guide']]
    east=fork+[point([131.14,452.56]),point([124.25,455.65])]
    # The eastern descent reaches the open plaza. Use its upper end as a
    # junction and a separate plaza-to-fork local path for the return.
    paths=[dict(id='route.garden.'+k,points=points,walkOnly=True,destination='garden.'+k,site='garden')
        for k,points in [('stairs',stair),('hall',hall),('gate',gate),('guide',guide),('east',east)]]
    paths.append(dict(id='route.garden.return',walkOnly=True,points=[east[-1]]+
        [point([124.22,z]) for z in (458.4,462,466,470)]+[[124.19,.10,473.48],[118.2,.1,471]]))
    paths.append(dict(id='route.garden.approach',walkOnly=True,
        points=[[106,.1,482],[98.78,.1,478],stair[0],targets['stairs']]))
    entries.extend([dict(id='garden.zone.'+k,name=name,p=at,zone=dict(size=size,place=True,priority=8))
        for k,name,at,size in [('pavilion','林风亭',[99,4.4,453],[10,6,19]),
            ('gate','树木园正门',[160,5.4,435],[21,7,19])]])
    return dict(schema=1,id='campus.garden',map='campus',title='树木园与林风亭',requires=['campus.world'],
        models={v['asset']:v['path'] for v in assets},entities=entries,paths=paths)

def stage(base,out):
    out.mkdir(parents=True,exist_ok=False)
    for name in ('public','content'):
        shutil.copytree(base/name,out/name)
    for name in ('scripts','node_modules','src'):
        (out/name).symlink_to(Path(name).resolve(),target_is_directory=True)

def register(out,assets,parts,pavilion_folder):
    src=json.loads((pavilion_folder/'south-linfeng.json').read_bytes())
    for i,(site,label,codes,anchors,key,parcel,origin,signature) in enumerate([
        ('south-linfeng','林风亭',['JD-11a'],['stairs','hall'],'pavilion','856024876',src['scene'],src['sha256']),
        ('south-arbgate','树木园正门与全景导览牌',['JD-11a'],['gate','guide'],'arboretum','854396418',
            'south/arbgate.py',PIN['arbgate.py']),
        ('south-gardenland','树木园与林风亭连接步道',[],['east'],'ridge','853584769',
            'R74.4 · 长岗山园路与真实等高线','e63d980d3105579a615f3ecd364f75cc920178676487e58fbb67937ffd00ecd2')]):
        record(out,site=site,area='south',name=label,codes=codes,owner='garden.'+key,asset=assets[i],
            anchors=['garden.'+a for a in anchors],origin=origin,signature=signature,parts=parts,parcel=parcel,
            parents={p['id']:p for p in src['objects']} if i==0 else {},
            note='新接坡与植被按原模和现场地形衔接，非实地测绘。')

def build(args):
    out=args.out
    p=pavilion(args.pavilion)
    g=gate(args.gate)
    r=Ridge(args.terrain)
    r.approach,r.approach_contact=approach()
    stage(args.base,out)
    catalog=out/'content/campus/atlas.json'
    atlas=json.loads(catalog.read_bytes())
    if len(atlas.setdefault('layers',[]))>=8 or (out/'content/packs/campus.garden.json').exists():
        raise ValueError('Use a base with room for the South district')
    roots=grounds(out/'content/venues/grounds.json',r)
    models=[]
    for key,items in [('linfeng',p+stair_plants(r)),('arbgate',g+gate_plants(r)),('gardenland',[r.step,r.approach])]:
        m=Model(key)
        if key=='gardenland':
            texture,labels=ground(r,roots)
            m.batch('gardenland.soil','soil',r.triangles,r.normals,np.ones_like(r.normals),
                    [[0,len(r.triangles),'garden.ridge.soil']],paving=texture)
            pts=r.triangles.reshape(-1,3)
            m.parts.append(dict(id='garden.ridge.soil',name='长岗山 · 接坡与园路',asset=key,node='gardenland.soil',
                firstFace=0,faces=len(r.triangles),min=pts.min(0).round(5).tolist(),max=pts.max(0).round(5).tolist()))
        m.authored(items)
        models.append(m)
    assets=[m.save(out) for m in models]
    layer,meta=pack_layer(atlas,assets,r,p,g,labels)
    filename='campus/garden.bin.gz'
    (out/'public'/filename).write_bytes(layer)
    atlas['layers'].append(dict(path=filename,bytes=len(layer),sha256=sha256(layer).hexdigest()))
    catalog.write_bytes(compact(atlas)+b'\n')
    pack=make_pack(assets,r,p)
    (out/'content/packs/campus.garden.json').write_bytes(compact(pack)+b'\n')
    source=out/'content/authoring/garden'
    source.mkdir(exist_ok=True,parents=True)
    (source/'sources.json.gz').write_bytes(zipped(compact(dict(schema=1,sources=PIN,models=assets,
        layer=atlas['layers'][-1],parts=[o for m in models for o in m.parts]))))
    register(out,assets,[o for m in models for o in m.parts],args.pavilion)
    print([(m['asset'],m['nodes'],m['faces'],m['bytes'])for m in assets],
          len(meta['pages']),len(layer),'bytes',len(pack['entities']),'entities')

if __name__=='__main__':
    parser=argparse.ArgumentParser()
    for opt in ('pavilion','gate','terrain','base','out'):parser.add_argument('--'+opt,required=True,type=Path)
    build(parser.parse_args())

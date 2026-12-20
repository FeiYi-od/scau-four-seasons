# SPDX-License-Identifier: MIT
"""Rebuild the two Liuyi models, fixtures and source-addressed WSP retirement layer."""
from hashlib import sha256
from pathlib import Path
from tempfile import TemporaryDirectory
import argparse, json, math, shutil, sys
import numpy as np

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[2]
SOURCE = ROOT.parent / 'src/districts'
sys.path[:0] = [str(p) for p in (HERE.parent/'districts', HERE.parent/'garden',
                 ROOT/'scripts', ROOT/'scripts/campus', SOURCE)]
from scene import MeshCollector
from common import compact, zipped, binary, DATUM
from garden_mesh import Model, tile
from registry import record
from surface import contact_pages

SITES = {'yanshan-liuyi':'liuyi', 'yanshan-store':'liuyistore'}
Y = 3.10 - DATUM
A = math.atan2(-.563,202.762)


def pos(x, y, h):
    c, s = math.cos(A), math.sin(A)
    return [round(v,5) for v in (-234.20+c*x-s*y, h+Y, -626.657-s*x-c*y)]


def tiles(raw, key):
    parts=[]
    for i, item in enumerate(raw['parts']):
        points=np.asarray(item['verts'])[:,[0,2,1]]
        if item['name']=='附房 · 北梯斜梁':
            # The source waist's top runs through the concrete nosings.
            # Keep the hollow soffit; tuck the two hidden upper corners
            # 2 cm below the low edge of each of the ten 23.8 cm treads.
            if points.shape!=(8,3) or not np.allclose(points[:,1],[1.88,-.18,.24,2.36]*2):
                raise ValueError('Review the north stair section')
            points[[2,6],1]=-.14
            points[[3,7],1]=2.24
        points[:,1]+=Y
        points[:,2]*=-1
        faces=[(f[0], f[k], f[k+1]) for f in item['faces'] for k in range(1,len(f)-1)]
        source=f'{key}.part.{i:03d}'
        parts.append(tile(source,item['name'],points[faces],item['material'][1:]))
    if key=='liuyi':
        # Keep the long-jump pit and the takeoff boards clear. The
        # remaining narrow lip slopes up to aisle four at local y=29.
        slab=[]
        a,b,edge=-3.05,-2.18,-2.4378
        # Baseline comes up to the first row's 34 cm kerb. Only the
        # 1.44 m aisle needs a lower toe for the runner approaching it.
        for left,profile in [(a,[(-36,.27,.27),(14.3,.27,.27)]),
                             (edge,[(14.3,.29,.34),(28.08,.29,.34),(28.28,.18,.27),
                                    (29.72,.18,.27),(29.92,.29,.34),(36,.29,.34)])]:
            for (low,h,i),(high,k,j) in zip(profile,profile[1:]):
                slab.append(quad(pos(left,low,h),pos(b,low,i),pos(b,high,j),pos(left,high,k)))
                slab.append(quad(pos(left,high,k),pos(left,low,h),pos(left,low,-.06),pos(left,high,-.06)))
        y=14.3
        slab.append(quad(pos(a,y,.27),pos(edge,y,.27),pos(edge,y,-.06),pos(a,y,-.06)))
        slab.append(quad(pos(edge,y,.27),pos(b,y,.27),pos(b,y,.34),pos(edge,y,.29)))
        parts.append(tile('liuyi.apron','看台 · 跑道侧过渡平台',np.concatenate(slab),'999589'))
    return parts


def benches(host, parts):
    # Concrete caps in _seats(). Leave all four 1.44 m aisles open.
    caps=sorted((p for p in parts if p.name=='看台 · 彩虹倒角坐面'),
                key=lambda p:p.p[:,:,1].max())
    if len(caps)!=5: raise ValueError('Review the new seat profile')
    for row,source in enumerate(caps):
        if abs(source.p[:,:,1].max()-(Y+.70+.36*row))>.005:
            raise ValueError('Seat surface and actor height differ')
        for j,(a,b) in enumerate([(-36,-25.72),(-24.28,-7.72),(-6.28,10.28),(11.72,28.28),(29.72,36)]):
            w=round(b-a-.012,4)
            n=math.floor(w/.69)
            slots=[dict(id=f's{k+1}',at=[round((k-(n-1)/2)*.69,4),.18,-.055],
                        depth=.51,height=.36,source=source.source) for k in range(n)]
            yield dict(id=f'{host}.row{row+1}.bay{j+1}',name=f'六一东看台 · 第{row+1}排',
                       p=pos(-1.78+(row+.5)*.62,(a+b)/2,.52+.36*row),yaw=math.pi/2+A,
                       body=dict(mode='fixed',shape='box',size=[w,.36,.62],friction=.68),seat=dict(slots=slots))


def quad(a,b,c,d):
    return np.array([[a,b,c],[a,c,d]])


def support(part):
    # Millimetre expansion joints can quantise into centimetre holes in
    # the tiled contact stream. Adjacent treads must round the same edge.
    q=part.surfaces()
    if part.name not in ('看台 · 顶部紫走道','看台 · 混凝土踏面','附房 · 楼梯踏面','附房 · 休息平台面'):
        return q
    c,s=math.cos(A),math.sin(A)
    u,v=q[:,:,0]+234.20,-q[:,:,2]-626.657
    x,y=c*u+s*v,c*v-s*u
    if part.name=='看台 · 混凝土踏面':
        step=3.5/12
        x=-2.18+np.rint((x+2.18)/step)*step
    elif part.name=='看台 · 顶部紫走道':
        y=np.rint(y/4)*4
        y+=np.where(np.abs(y)==36,np.sign(y)*.01,0)
        x=np.where(x<2,1.32,2.43)
    else:
        # Every nosing and landing lies on the original 4 cm lattice.
        y=np.rint(y/.04)*.04
    q[:,:,0]=-234.20+c*x-s*y
    q[:,:,2]=-626.657-s*x-c*y
    if part.name in ('看台 · 混凝土踏面','附房 · 楼梯踏面'):
        # Bevel only the contact nosing. A square 24 cm lip is taller
        # than the walker's single-step allowance. Leave every centre
        # and the back of each step at its authored height.
        pieces=[]
        for first,second in q.reshape(-1,2,3,3):
            a,b,c=first
            d=second[2]
            if part.name=='看台 · 混凝土踏面':
                a,b,c,d=a,d,c,b
            elif a[2]<-626:
                a,b,c,d=d,c,b,a
            u=(d-a)/np.linalg.norm(d-a)*.06
            drop=np.array([0,.04,0])
            pieces.extend([quad(a-drop,b-drop,b+u,a+u),quad(a+u,b+u,c,d)])
        return np.concatenate(pieces)
    return q


def handrails(raw):
    # Use the axes of the author's eight-sided top rails. A single panel
    # below each axis catches the player and ball without wire colliders.
    count=0
    for part in raw['parts']:
        if part['name'] not in ('附房 · 不锈钢扶手','附房 · 楼梯扶手','附房 · 过渡斜扶手'):
            continue
        rings=np.asarray(part['verts']).reshape(-1,2,8,3)
        for a,b in rings.mean(axis=2)[:,:,[0,2,1]]:
            a[1]+=Y
            b[1]+=Y
            a[2]*=-1
            b[2]*=-1
            base=np.array([0,1.05,0])
            yield quad(a,b,b-base,a-base)
            count+=1
    if count!=20:raise ValueError('Review terrace and stair handrails')


def contacts(parts, stand, raw):
    # Do not turn wire, bolt heads, mortar lines or iron window bars into
    # thousands of obstacles. Walkable treads and solid sides stay separate.
    # Select the names from the contributor's local scene in source order.
    # Adding a cosmetic part must never move an unrelated collider.
    def selected(names, count):
        ids=[i for i,p in enumerate(parts) if p.name in names]
        missing=names.difference(parts[i].name for i in ids)
        if missing or len(ids)!=count:
            raise ValueError(f'Review contact sources: {sorted(missing)}, found {len(ids)}/{count}')
        return ids

    if stand:
        floors = selected({
            '看台 · 红棕基座', '看台 · 混凝土踏面', '看台 · 顶部紫走道', '看台 · 后沿收边',
            '看台 · 树池土壤', '看台 · 树池围沿', '看台 · 栏下压顶', '大屏 · 锚台',
            '大屏 · 箱体', '附房 · 门前散水', '附房 · 平屋面', '附房 · 西侧挑檐',
            '附房 · 门槛石', '附房 · 楼梯踏面', '附房 · 休息平台面', '附房 · 门厅地坪',
            '附房 · 厕内暗地', '附房 · 空调顶盖'
        }, 20)
        walls = selected({
            '看台 · 水泥半级踏道', '看台 · 坡体护坡', '看台 · 紫走道前沿', '大屏 · 圆钢柱',
            '大屏 · 箱体', '附房 · 橙砖勒脚', '附房 · 内衬墙体', '附房 · 橙砖面',
            '附房 · 平屋面', '附房 · 西侧挑檐', '附房 · 门内暗面', '附房 · 凹进门扇',
            '附房 · 凹进窗玻', '附房 · 楼梯实心台体', '附房 · 休息平台台体', '附房 · 北梯斜梁',
            '附房 · 磨砂窗玻', '附房 · 门厅内顶', '附房 · 门厅背墙', '附房 · 门厅侧墙',
            '附房 · 厕内暗腔背', '附房 · 厕内暗腔侧', '附房 · 洗手台面', '附房 · 空调外机'
        }, 25)
    else:
        floors = selected({
            '铁皮房 · 混凝土地坪', '铁皮房 · 浅白屋顶'
        }, 2)
        walls = selected({
            '铁皮房 · 绿箱主体', '铁皮房 · 浅白屋顶'
        }, 2)
    floor=[support(parts[i]) for i in floors]
    wall=[parts[i].p[np.abs(parts[i].normal[:,0,1])<.68] for i in walls]
    if stand:
        wall.extend(handrails(raw))
        waist=parts[selected({'附房 · 北梯斜梁'},1)[0]]
        wall.append(waist.p[waist.normal[:,0,1]<-.68])
        # The rigid seat entity already supplies each 36 cm riser and its
        # tread. Retain only the solid ends below the stepped rows.
        for y in (-36,36):
            for row in range(5):
                x=-1.78+row*.62
                wall.append(quad(*[pos(u,y,z) for u,z in [
                    (x,-.2),(x+.62,-.2),(x+.62,.34+.36*row),(x,.34+.36*row)]]))
        # Walkway between the outer lane and the apron, with a gentle
        # approach to the first half-step. All four aisles share it.
        floor.append(parts[-1].surfaces())
        wall.append(quad(*[pos(2.43,y,z) for y,z in [(-36,2.38),(36,2.38),(36,3.55),(-36,3.55)]]))
    return np.concatenate(floor),np.concatenate(wall)


def build(out):
    models,entities,pages={},[],[]
    spec=json.loads((HERE/'replaced.json').read_bytes())
    retired=json.loads((HERE/'withdrawal.json').read_bytes())
    if any(retired[k]!=spec[k] for k in ('geometry','contact')):
        raise ValueError('Review superseded field equipment against this delivery')
    for cut in spec['cuts'].values():
        # No old stand or relocated storage building in distant or mobile views.
        cut['fallback']=False
    for section in ('physical','render'):
        spec['cuts']['liuyi'][section].extend(retired[section])
    atlas=json.loads((ROOT/'content/campus/atlas.json').read_bytes())
    for k in ('geometry','contact'):
        if atlas[k]['sha256']!=spec[k]: raise ValueError('Re-index the changed '+k)
    if not any(s['path']=='campus/architecture.bin.gz' and s['sha256']==spec['parent'] for s in atlas['layers']):
        raise ValueError('Re-index the changed architecture layer')
    h=dict(schema=1,name='liuyi',geometry=spec['geometry'],contact=spec['contact'],parentLayer=spec['parent'],
           models={},regions={},pages=[],supports=[],placements=[])
    folder=out/'content/authoring/districts'
    folder.mkdir(parents=True)
    idx=Path('content/authoring/districts/index.json')
    book=json.loads((ROOT/idx).read_bytes())
    book['sites']=[s for s in book['sites'] if s['id'] not in SITES]
    (out/idx).write_bytes(compact(book))
    scene=MeshCollector().add('yanshan')
    origin='src/districts/yanshan/model.py'
    signature=sha256((ROOT.parent/origin).read_bytes()).hexdigest()
    for site,key in SITES.items():
        stand=key=='liuyi'
        raw=scene.sites[site]
        if raw['pad']!='liuyi': raise ValueError('Review ground datum')
        parts=tiles(raw,key)
        model=Model(key)
        model.authored(parts)
        lo,hi=[fn([p[k] for p in model.parts],0) for fn,k in [(np.min,'min'),(np.max,'max')]]
        center=np.round((lo+hi)*.5,4)
        for node in model.nodes:
            node['translation']=(np.array(node.get('translation',[0,0,0]))-center).tolist()
        asset=model.save(out)
        models[key]=asset['path']
        h['models'][key]=asset['sha256']
        h['regions'][key]=np.r_[np.floor(lo[[0,2]]),np.ceil(hi[[0,2]])].astype(int).tolist()
        h['placements'].append(dict(site=site,asset=key,sha256=asset['sha256'],**spec['cuts'][site.split('-')[1]]))
        host='district.'+key
        entities.append(dict(id=host,name=raw['name'],p=center.tolist(),view=dict(kind='model',asset=key)))
        if stand:
            entities.extend(benches(host,parts))
            # The top deck is for pedestrians. Land at the track entrance
            # to the third stair so the same pin is reachable by bicycle.
            at,target=pos(-6.8,11,.174),pos(-.1,11,2.1)
        else:
            at,target=pos(-2.2,-49.2,-.047),pos(1.63,-51.8,1.35)
        anchor=host+'.arrival'
        entities.append(dict(id=anchor,name='六一东看台' if stand else '六一器材室',
                          p=at,tags=['district.yanshan'],anchor=dict(travel=True,target=target)))
        info=record(out,site=site,name=raw['name'],area='yanshan',codes=[],owner=host,anchors=[anchor],
                    origin=origin+' / '+('_stand' if stand else '_store'),signature=signature,
                    parents={'liuyi.apron':dict(source='engine/scripts/inspection/liuyi/stadium.py')},
                    asset=asset,parts=model.parts,roles={p.source:'seat' for p in parts if '坐面' in p.name},
                    note=('六一运动场 3.10 m 基准。北梯斜梁上缘避让十级踏面，第四梯道前平台为跳远区留出边界。' if stand else
                          '六一运动场 3.10 m 基准。东南铁皮器材室沿用原场地位置，保留站点编号。'))
        floor,wall=contacts(parts,stand,raw)
        for mode,p in [('floor',floor),('wall',wall)]:
            tag='liuyi-'+key+'-'+mode
            for ref,data in contact_pages(mode,p):
                ref[2]=tag
                h['pages'].append(ref)
                pages.append(data)
            if mode=='floor':h['supports'].append(tag)
        print(site,info['objects'],asset['faces'],asset['bytes'],'bytes',len(floor),'floor',len(wall),'wall',at)
    path='campus/liuyi.bin.gz'
    blob=zipped(binary(h,b''.join(pages)),7)
    (out/'public/campus').mkdir(parents=True)
    (out/'public'/path).write_bytes(blob)
    # Keep the mounting order of later submissions unchanged.
    layer=dict(path=path,bytes=len(blob),sha256=sha256(blob).hexdigest())
    current=[s for s in atlas['layers'] if s['path']==path]
    if current:
        old,=current
        old.update(layer)
    else:
        atlas['layers'].append(layer)
    pack=dict(schema=1,id='campus.liuyi',title='六一运动场 · 看台与器材室',
              map='campus',requires=['campus.world'],models=models,entities=entities)
    for k,v in [('campus/atlas',atlas),('packs/campus.liuyi',pack)]:
        path=out/f'content/{k}.json'
        path.parent.mkdir(exist_ok=True,parents=True)
        path.write_bytes(compact(v)+b'\n')
    print(len(blob),'bytes contacts',sum(len(e.get('seat',{}).get('slots',[])) for e in entities),'seats')


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--install',action='store_true',help='Write reviewed files to the engine. Default compares with installed files.')
    args=parser.parse_args()
    with TemporaryDirectory() as tmp:
        out=Path(tmp)
        build(out)
        for f in sorted(out.rglob('*')):
            if f.is_file():
                dest=ROOT/f.relative_to(out)
                if args.install:
                    dest.parent.mkdir(parents=True,exist_ok=True)
                    shutil.copyfile(f,dest)
                elif not dest.is_file() or f.read_bytes()!=dest.read_bytes():
                    raise SystemExit(f'Generated file differs: {f.relative_to(out)}')

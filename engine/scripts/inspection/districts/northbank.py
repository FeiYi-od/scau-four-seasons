# SPDX-License-Identifier: MIT
"""Place the local Hongze North and Yanshan buildings into the live campus.

Use bundle.py --layer northbank --sets northbank after north_sources.py.
Coordinates below are building-local (right, up, towards the front).
"""
from collections import defaultdict
import re
import numpy as np
from authored import normals
from garden_mesh import tile, surface
from seams import fall
from structure import terrain, habitat


class Frame:
    def __init__(self,item,ox=0,oz=0):
        x,y,a,h=item.packet.doc['registration']
        self.p=np.array([x+ox,h,-y+oz])
        a=np.radians(a)
        self.right=np.array([np.cos(a),0.,-np.sin(a)])
        self.front=np.array([np.sin(a),0.,np.cos(a)])

    def __call__(self,x,y,z):
        return self.p+self.right*x+[0,y,0]+self.front*z

    def local(self,x,z):
        dx=x-self.p[0];dz=z-self.p[2]
        return self.right[0]*dx+self.right[2]*dz,self.front[0]*dx+self.front[2]*dz


def pad(item,frame,box,fade):
    # Only lower the ground under the building. The pad follows the actual
    # grade between the rigid outer step and its nearest road, not vice versa.
    x0,z0,x1,z1=box
    h=frame.p[1]
    def cut(x,z,y):
        u,v=frame.local(x,z)
        d=np.maximum.reduce([x0-u,u-x1,z0-v,v-z1])
        return y+np.minimum(h-.11-y,0)*fall(1-(d-.28)/fade)
    item.grade=cut
    faces=[]
    def quad(a,b,c,d):
        faces.extend([[a,b,c],[a,c,d]])
    def local(u,v):return frame(u,-.008,v)
    corners=np.array([[x0,z0],[x0,z1],[x1,z1],[x1,z0]])
    quad(*[local(*v) for v in corners])
    for a,b in zip(corners,np.roll(corners,-1,axis=0)):
        prev=None
        for t in np.linspace(0.,1.,int(np.ceil(np.linalg.norm(b-a)/.68))+1):
            i=(1-t)*a+b*t
            outer=i+fade*np.array([2*(i[0]-x0)/(x1-x0)-1,2*(i[1]-z0)/(z1-z0)-1])
            end=local(*outer)
            x,_,z=end
            end[1]=min(terrain(item,x,z),cut(x,z,terrain(item,x,z)))-.053
            inside=local(*i)
            if prev is not None:quad(prev[0],prev[1],end,inside)
            prev=(inside,end)
    t=np.array(faces)
    # The outer edge is deliberately buried by a few cm so that sub-sample
    # terrain and the authored pavement meet without a floating white seam.
    t[normals(t)[:,0,1]<0]=t[normals(t)[:,0,1]<0,::-1]
    part=tile(item.site+'.threshold','门前 · 接地石材',t,'aa9f8f')
    item.extra.append(part)
    item.add('approach',t,True)


def contact(item,f,parts):
    floors=[];walls=[];roofs=[]
    for part in parts:
        name=part.name
        if re.search('装饰字|立体灯箱|花叶|手把|文本|台签|门牌|Plants|Leaves|Roll_tiles|MainTiles|RoofTiles',name):continue
        t=part.p
        if name.startswith('IN1_分诊岛'):
            # Ownership of the horizontal pad passes to the registered
            # seat body. Keep the tilted backs and the rest of the island.
            c=t.mean(1)
            u,v=f.local(c[:,0],c[:,2])
            height=c[:,1]-f.p[1]
            pad=(np.abs(height-.736)<.032)&(np.minimum(abs(u-4),abs(u-6.72))<.24)
            pad&=np.minimum.reduce([abs(v-z) for z in [4.625,.901,-2.824]])<1.54
            t=t[~pad]
        normal=normals(t)[:,0,1]
        area=np.linalg.norm(np.cross(t[:,1]-t[:,0],t[:,2]-t[:,0]),axis=1)*.5
        stairs=bool(re.search('台阶|坡道|Steps|Stair|Step_nose|Landing|Nosings',name))
        support=(normal>.65)&(area>(.012 if stairs else .11))
        if support.any():
            target=roofs if re.search('屋顶|屋面|Roof|MainSlope|高位白框|顶层',name)else floors
            target.append(t[support])
        # Step risers are rendered, and the walk solver uses actual step
        # heights. Keep railings and the supporting walls underneath them.
        barrier=(np.abs(normal)<.62)&(area>.037)&(np.ptp(t[:,:,1],axis=1)>(.24 if stairs else .194))
        if barrier.any():walls.append(t[barrier])
    for group,rows,walk in [('floor',floors,True),('shell',walls,False),('roof',roofs,True)]:
        if rows:item.add(group,np.concatenate(rows),walk)


def draw(item,parts):
    # Independent bins let the renderer discard high-density details of
    # distant rooms. Keep the per-object source ranges, incl. instanced parts.
    groups=defaultdict(list)
    building=item.key=='hospital'
    for part in parts+item.extra:
        src=item.packet.source.get(part.source,{})
        collection=src.get('collection','')
        fine=building and collection and not re.match(r'^0[1-7] ',collection)
        name=part.name
        style=surface(part)
        if building and fine:
            level=round((part.p[:,:,1].mean()+8.62-1.75)/4.24)
            wing=round((part.p[:,:,0].mean()+540)/21.)
            zone='lab'
            key=f'room{level}.{wing}'
            style='paint'
        else:
            zone='sign' if style=='sign' else 'shell'
            key='outer'
            if re.search('Roof|Tiles|Rafters',name):style='roof'
            if re.search('plinth|Plinth|stair|granite|stone',name):style='stone'
            if re.search('Hinge|Flashing|iron|CanopySteel',name):style='metal'
        groups[key,zone,style].append(part)
    model=item.models
    for (key,zone,style),items in groups.items():
        name=item.key+'.'+key+'.'+style
        count=0;spans=[]
        for o in items:
            n=len(o.p)
            spans.append([count,n,o.source])
            b=o.p.reshape(-1,3)
            model.parts.append(dict(id=o.source,name=o.name,asset=model.id,node=name,firstFace=count,
                faces=n,min=b.min(0).round(5).tolist(),max=b.max(0).round(5).tolist()))
            count+=n
        rgb=np.concatenate([o.rgb for o in items])
        model.batch(name,style,np.concatenate([o.p for o in items]),np.concatenate([o.normal for o in items]),
                    np.repeat(rgb[:,None,:],3,axis=1),spans,zone)


def waiting(item,f):
    # clinical.py / atrium / rows. These six rails are part of one joined
    # object. Check every cushion in the evaluated mesh before publishing
    # a seat. The seat system uses right-handed offsets along +front.
    part,=[p for p in item.packet.items() if p.name.startswith('IN1_分诊岛')]
    # Only 0.48 m between the outside row's leading edge and wall. Turn
    # these three joined benches around their own centres to face the
    # 2.24 m aisle. Refuse a new upstream grouping or any split triangle.
    part.p=part.p.copy()
    part.normal=part.normal.copy()
    u,v=f.local(part.p[:,:,0],part.p[:,:,2])
    for z in [4.625,.901,-2.824]:
        inside=(abs(u-6.72)<.49)&(abs(v-z)<1.78)&(part.p[:,:,1]-f.p[1]<1.3)
        full=inside.all(1)
        if full.sum()!=1516 or (inside.any(1)!=full).any():
            raise ValueError('Recheck hospital bench extraction')
        centre=f(6.72,0,z)
        part.p[full]=centre+(part.p[full]-centre)*[-1,1,-1]
        part.normal[full]*=[-1,1,-1]
    vertices=part.p.reshape(-1,3)
    u,v=f.local(vertices[:,0],vertices[:,2])
    top=np.abs(vertices[:,1]-f.p[1]-.763)<.003
    yaw=float(np.arctan2(-f.right[0],-f.right[2]))
    for row,(x,z) in enumerate(((x,z) for x in [4,6.72] for z in [4.625,.901,-2.824]),1):
        seats=[]
        turn=1 if x==4 else -1
        for i in range(-2,3):
            offset=.627*i
            on=top&(np.abs(u-x)<.26)&(np.abs(v-z-turn*offset)<.305)
            if not on.any() or np.ptp(u[on])<.44 or np.ptp(v[on])<.55:
                raise ValueError('Missing chair '+str((row,i)))
            seats.append(dict(id='s'+str(i+3),at=[offset,.2315,-.155],depth=.478,height=.463,source=part.source))
        item.entity('waiting.'+str(row),'门诊 · 候诊椅 '+str(row),f(x,.5315,z),yaw=yaw if turn>0 else yaw-np.pi,
                    body=dict(mode='fixed',shape='box',size=[3.08,.463,.478],friction=.68),seat=dict(slots=seats))


def install(item,f,box,fade):
    item.parcel=item.packet.doc['campusParcel']
    pad(item,f,box,fade)
    parts=item.packet.items()
    contact(item,f,parts)
    draw(item,parts)
    item.assemble()


def retire_entrances(region):
    # A parcel replacement retires its shell. Its original stairs, return
    # flights, rail posts and riser contacts live in the separate ground mesh.
    # Match them by audited survey rows and all three projected vertices.
    from types import SimpleNamespace
    from inspection.ascent.retire import retiring
    from structures.layer import pair
    from bundle import Packet
    if region.door_source is None:raise ValueError('Pass the audited R74.4 terrain74/model with --door-source')
    ledger=region.ledger
    rows={}
    for station,numbers in [('history-twelve',(176,177)),('history-thirteen',(186,187)),
                            ('yanshan-hospital',(629,630,631))]:
        doc=Packet(region.sources,station).doc
        for row in numbers:
            rows[row]=dict(site=station,pad=doc['campusParcel'],shell=True,sha256=doc['sha256'])
    src=SimpleNamespace(atlas=ledger.atlas,labels=ledger.labels,faces=ledger.faces,names=ledger.names,
                        segments=ledger.blocks,pages=ledger.pages)
    entries=retiring(src,region.door_source,replacements=rows)['items']
    if {v['row'] for v in entries}!=set(rows):raise ValueError('Missing authored approaches')
    ground=np.flatnonzero(ledger.labels>>24==ledger.names.index('ground'))
    labels=ledger.labels[ground]&0xffffff
    for e in entries:
        address=ground[np.isin(labels,e['faces'])]
        v=ledger.faces['p'][address]
        xz=v[:,:,[0,2]].reshape(-1,2)
        walls=[]
        for _,_,start,source,t in ledger.physical_near([*(xz.min(0)-.05),*(xz.max(0)+.05)],['wall-ground']):
            if source!='base':continue
            _,matched,_=pair(v,t,v[:,:,1])
            walls.extend(start+matched)
        if not walls or len(address)!=len(e['faces']):raise ValueError('Inexact entrance '+str(e['row']))
        old=ledger.replaced_doors.get(e['site'],(np.array([],dtype=int),np.array([],dtype=int)))
        ledger.replaced_doors[e['site']]=(np.union1d(old[0],address),np.union1d(old[1],walls))


def northbank(region,Site):
    retire_entrances(region)
    a=Site(region,'history-twelve','twelve','十二号楼 · 体育教研部')
    f=Frame(a,-49.224,1.883)
    a.notes='PR 25 · 门牌与原 OSM 383469184 对齐。以南阶第一踏步为接地基准，旧地块外壳和屋顶同步退出；周边沿用现有湖岸。'
    entry=a.anchor('entry','十二号楼 · 南阶',f(-8.698,.006,7.287),f(-6.848,2.13,3.567))
    entry['anchor']['aliases']=['体育教研部','原教职员食堂','LS-010']
    habitat(a,f(0,5,0),[24.5,12.2,14.6])
    install(a,f,(-12.2,-6.38,12.2,7.45),5.85)

    a=Site(region,'history-thirteen','thirteen','十三号楼 · 校友会')
    f=Frame(a)
    a.notes='PR 25 · 保留前阶与廊柱。绝对标高按十三号楼南阶单独配准。两栋的相对平面坐标、朝向和比例沿用投稿，不复写校园树木或湖面。'
    entry=a.anchor('entry','十三号楼 · 前廊',f(0,-.204,11.42),f(0,3.1,5))
    entry['anchor']['aliases']=['校友会','原员生娱乐场','LS-011']
    habitat(a,f(0,4,2),[27,11,17.2])
    install(a,f,(-13.7,-5.45,13.7,10.65),3.45)

    a=Site(region,'yanshan-hospital','hospital','校医院 · 北门新院')
    f=Frame(a)
    a.notes='PR 24 · 按作者提供的 R74 轴线和角点近似配准。门厅与两侧附楼保持刚体，独立场景铺装在落客区收边。院外校道、围墙、树木及车辆沿用校园底本，位置待实测。候诊区外排与墙间仅宽 0.48 米，原位回转三组联椅，朝向中间过道。'
    a.anchor('entry','校医院 · 门诊入口',f(0,.045,24.15),f(0,3.4,12.1))
    a.anchor('lobby','校医院 · 挂号大厅',f(0,.348,12.8),f(-5.5,1.65,13))
    a.anchor('dispensary','校医院 · 取药窗口',f(0,.348,1.25),f(0,1.6,-5.5))
    habitat(a,f(0,11,4),[73,26,30])
    waiting(a,f)
    install(a,f,(-55.3,-10.05,56.65,24.5),3.75)

    anchors={e['id']:e['p'] for e in region.entities if 'anchor' in e}
    def route(name,points):
        dest='district.'+name
        return dict(id='walk.'+dest,site=dest.rsplit('.',1)[0],destination=dest,
                    walkOnly=True,points=points+[anchors[dest]])
    # The road mesh has the height of the old courtyard here. Lead from
    # the actual road margin up each landing and through the open lobby.
    door=anchors['district.hospital.entry']
    region.paths=[
        route('twelve.entry',[[-713.85,-8.11,174.3],[-713.85,-8.08,173.73]]),
        route('thirteen.entry',[[-655.928,-8.04,173.24],[-655.928,-7.916,172.22]]),
        route('hospital.lobby',[door]),
        route('hospital.dispensary',[door,anchors['district.hospital.lobby']])
    ]

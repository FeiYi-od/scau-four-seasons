# SPDX-License-Identifier: MIT
"""Pack the actual PR #41 fixtures into a streamed Liuyi model and contact layer.

From engine/: python -I scripts/inspection/liuyi/props.py [--blender PATH] [--install]
The contributor's pitch, lane rings, yellow markings and game goals are owned
by the pitch integration. Neither the retired basketball court nor its geometry
is an input to this importer.
"""
import argparse
from collections import defaultdict
from hashlib import sha256
import json
import math
from pathlib import Path
import shutil
import subprocess
import sys
from tempfile import TemporaryDirectory

import numpy as np

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[2]
sys.path[:0] = [str(p) for p in (HERE, HERE.parent/'garden', ROOT/'scripts', ROOT/'scripts/campus')]
from props_source import SIGNATURE
from common import binary, compact, zipped
from garden_mesh import Model, tile
from finishes import field, jpeg
from inspection.districts.registry import record
from surface import contact_pages

KEY = 'liuyiprops'
OWNER = 'district.'+KEY
SITE = 'yanshan-liuyiprops'
LAYER = 'campus/'+KEY+'.bin.gz'
ORIGIN = 'src/campus/fields.py'
OFFSET = .45  # keep high-speed full-ball touchline decisions clear of side posts
APR = -2.97
CROWN = 48.20
MATERIAL = dict(frame='metal', net='cloth', fence='metal', stone='stone',
                sand='soil', strip='rubber', grate='metal', base='stone')
FLOORS = {'sand','strip','grate','base'}


def quad(a, b, c, d):
    return np.asarray([[a,b,c],[a,c,d]], dtype=float)


def grade(p):
    # The north shoulder climbs towards the former equipment site. Raise
    # the outer rim to the surveyed bank, retaining the 48.20 m curb join.
    x, y = p[...,0], p[...,1]-42.195
    angle = np.degrees(np.arctan2(y,x))
    r = np.clip((np.hypot(x,y)-CROWN)/(53.6-CROWN),0,1)
    inner = np.interp(angle,[7,32,39.5,47,52],[.006,.006,.036,.078,.116])
    outer = np.interp(angle,[7,9.5,12,32,37,42,47,52],[.28,.255,.03,.006,.036,.099,.157,.232])
    return APR+inner+(outer-inner)*r


class Fixtures:
    def __init__(self, raw, pitch):
        self.raw = raw
        self.parts = defaultdict(list)
        self.contacts = defaultdict(list)
        self.names = {}
        self.goals = defaultdict(list)
        self.base = np.array(pitch['p'])
        yaw = pitch['yaw']
        if not np.allclose([*raw['pose'],raw['width'],raw['length']],
                           [self.base[0],-self.base[2],yaw,pitch['pitch']['width'],pitch['pitch']['length']],
                           atol=.0001, rtol=0):
            raise ValueError('Pitch no longer matches OSM 969710160 / 969710161')
        c, s = math.cos(yaw), math.sin(yaw)
        self.axes = np.array([[c,0,-s],[-s,0,-c],[0,1,0]])
        self.base[1] = 0
        self.spare = 0
        self.prev = ''
        for item in raw['fixtures']:
            self.fixture(item)
            self.prev = item['pigment']
        for item in raw['lights']:
            self.light(item)
        self.nets()

    def world(self, p):
        return np.asarray(p) @ self.axes + self.base

    def add(self, name, label, pigment, p, group=None):
        self.parts[name,pigment].append(p)
        self.names[name] = label
        if group:
            self.contacts[group].append(p)

    def tiles(self):
        for (name, pigment), batches in self.parts.items():
            key = KEY+'.'+name+'.'+self.raw['colors'][pigment].lower()
            part = tile(key, self.names[name]+' · '+pigment, self.world(np.concatenate(batches)),
                        self.raw['colors'][pigment])
            if pigment in ('金属','立柱','栅绿','单杠蓝','旧墙') or name.startswith(('side','mini','spare')):
                part.finish = 'paint' if pigment=='网绳' else 'metal'
            elif pigment=='砖沙':
                part.finish = 'soil'
            yield part

    def fixture(self, item):
        kind, pigment, args = item['kind'], item['pigment'], item['args']
        v = np.array(item['vertices'], dtype=float)
        ids = item['faces']
        x, y, _ = v.mean(0)
        if kind=='rod' and pigment=='栅绿':
            v[:,2] += APR-.1
            self.add('fence','西直道 · 菱形围网',pigment,v[ids])
            return
        if kind=='rod' and y>48 and x>25:
            v[:,2] += grade(v)-.1
            if pigment in ('单杠蓝','旧墙','深水泥'):
                self.add('bars','东北弯 · 高低单杠',pigment,v[ids],'frame' if args[2]<=.045 else None)
                return
            if self.prev in ('旧墙','网绳') and pigment!='网绳':
                self.spare += 1
            name = 'spare'+str(self.spare)
            self.goal(name,'东北弯 · 备用门 '+str(self.spare),pigment,v[ids],args)
            return
        if kind=='rod':
            east = 'east' if x>0 else 'west'
            if y>50:
                v[:,2] += -2.94-.12
                self.goal('mini.'+east,'北弯 · '+('东' if x>0 else '西')+'侧红白小门',pigment,v[ids],args)
            else:
                v[:,0] += math.copysign(OFFSET,x)
                v[:,2] += -2.89-.12
                half = 'north' if y>0 else 'south'
                label = ('北' if y>0 else '南')+'半场 · '+('东' if x>0 else '西')+'侧横场球门'
                self.goal('side.'+half+'.'+east,label,pigment,v[ids],args)
            return
        if kind=='quad':
            # Clip the green pocket to the outer edge of the shared lane ring.
            q = v[:,:2]-[0,42.195]
            radius = np.linalg.norm(q,axis=1)
            v[:,:2] = q*np.maximum(1,CROWN/radius)[:,None]+[0,42.195]
            v[:,2] = grade(v)
            self.add('apron','东北弯 · 健身区塑胶铺面',pigment,v[ids],'strip')
            for a,b in ((1,2),(0,1),(2,3),(3,0)):
                if (a,b) in ((0,1),(2,3)):
                    theta = math.degrees(math.atan2(v[a,1]-42.195,v[a,0]))
                    if min(abs(theta-7),abs(theta-52))>.01:
                        continue
                apron = quad(v[a],v[b],(*v[b,:2],-3.13),(*v[a,:2],-3.13))
                self.add('apron.edge','东北弯 · 塑胶收边','暗绿',apron)
            return
        v[:,2] += APR-.1
        if x>0:
            if kind=='box':
                self.add('sand.edge','东直道 · 沙坑收边',pigment,v[ids])
                self.contacts['base'].append(v[ids][2:4])
            elif pigment=='砖沙':
                self.add('sand','东直道 · 跳远沙坑',pigment,v[ids],'sand')
            else:
                self.add('board','东直道 · 起跳板',pigment,v[ids],'base')
            return
        if kind=='box':
            self.add('fence.base','西直道 · 围网基座',pigment,v[ids],'stone')
            self.contacts['fence'].append(quad((x,-42,APR+.14),(x,42,APR+.14),
                                                (x,42,APR+3.16),(x,-42,APR+3.16)))
        elif pigment=='淡绿':
            v[:,0] = np.minimum(v[:,0],-CROWN)
            self.add('west','西直道 · 缓冲带延伸',pigment,v[ids],'strip')
        else:
            self.add('drain','西直道 · 排水沟',pigment,v[ids],'grate' if pigment=='深水泥' else None)
            if pigment=='深水泥':
                # Match the five-centimetre slot between the paving and
                # the fence plinth and return both open ends to the soil.
                for i,j in ((0,1),(2,3),(3,0)):
                    edge = quad(v[i],v[j],(*v[j,:2],-3.11),(*v[i,:2],-3.11))
                    self.add('drain.lip','西直道 · 排水沟壁','深水泥',edge)

    def goal(self, name, label, pigment, triangles, args):
        # Only the actual metal members block the mouth. Paint bands retain
        # the contributor's outer dimensions. Net threads become one sheet.
        a, b, radius, _ = args
        self.add(name,label,pigment,triangles,'frame' if radius>=.02 else None)
        if radius==.008 and b[2]-a[2]>1.5:
            self.goals[name].append((a,b))

    def nets(self):
        if len(self.goals)!=10 or self.spare!=4:
            raise ValueError('Review goal counts')
        for name, lines in self.goals.items():
            # Two outermost back-net filaments define the opaque-to-balls
            # part of the net. Stored spares have no authored side net.
            if len(lines)!=(11 if name.startswith('side') else 9):
                raise ValueError('Review net spacing for '+name)
            ends = np.array([lines[0],lines[-1]],dtype=float)
            if name.startswith('spare'):
                ends[...,2] += grade(ends)-.1
                angle = math.atan2(ends[1,0,1]-ends[0,0,1],ends[1,0,0]-ends[0,0,0])
                delta = [-math.sin(angle),math.cos(angle)]
                depth = {1:1.10,2:1.10,3:1.05,4:1.0}[int(name[-1])]
                lift = .10
            else:
                side = name.startswith('side')
                sign = 1 if name.endswith('.east') else -1
                ends[...,0] += sign*OFFSET if side else 0
                ends[...,2] += (-2.89 if side else -2.94)-.12
                delta,depth,lift = [-sign,0],(1.45 if side else 1.10),(.22 if side else .2)
            front = ends.copy()
            front[...,:2] += np.array(delta)*depth
            front[:,1,2] += lift
            if name.startswith('spare'):
                front[...,2] += grade(front)-grade(ends)
            a,b = ends
            c,d = front
            net = self.contacts['net']
            net.extend([quad(a[0],b[0],b[1],a[1]),quad(a[1],b[1],d[1],c[1])])
            if not name.startswith('spare'):
                net.extend([quad(a[0],a[1],c[1],c[0]),quad(b[0],d[0],d[1],b[1])])

    def light(self, item):
        v = np.asarray(item['vertices'],dtype=float)
        x,y,_ = v.mean(0)
        pedestal = item['pigment']=='深水泥'
        if x<0:
            v[:,2] -= 3.10
        else:
            v[:,2] -= 3.03
            if pedestal:
                v[v[:,2]<-2,2] = -2.25
        name = 'light.'+('east' if x>0 else 'west')+('.north' if y>0 else '.south')
        p = v[item['faces']]
        self.add(name,('东' if x>0 else '西')+('北' if y>0 else '南')+' · 六头高杆灯',
                 item['pigment'],p,None if pedestal else 'frame')
        if pedestal:
            self.contacts['base'].append(p[2:4])
            self.contacts['stone'].append(p[4:])


def sand_finish(model, axes):
    # The sand study is one horizontal patch. Use a repeatable 1.28 x 1.76 m
    # mineral tile (150 texels/m on both axes) with shallow raking marks.
    rng = np.random.default_rng(969710161)
    shape = (264,192)
    fine,grit,cloud = [field(rng,shape[1],shape[0],s) for s in (0,.9,8)]
    y,x = np.indices(shape)
    marks = np.cos(2*np.pi*(x/12 + y/264) + .45*cloud)
    grain = 232 + 17*fine + 7*grit + 5*cloud + 6*marks
    prim = next(m['primitives'][0] for m in model.meshes if m['primitives'][0]['material']==model.indices['soil'])
    attrs = prim['attributes']
    row = model.accessors[attrs['POSITION']]
    offset = model.views[row['bufferView']]['byteOffset']
    pos = np.frombuffer(model.binary,dtype='<f4',count=3*row['count'],offset=offset).reshape(-1,3).copy()
    local = pos @ axes.T
    attrs['TEXCOORD_0'] = model.add((local[:,:2]/[1.28,1.76]).astype('<f4'),'VEC2')
    model.bitmap(prim['material'],jpeg(grain,80))


def build(raw, out):
    pitch = next(o for o in json.loads((ROOT/'content/packs/campus.football.json').read_bytes())['entities']
                 if o['id']=='liuyi.pitch')
    f = Fixtures(raw, pitch)
    model = Model(KEY)
    model.generator = 'Wushan · Liuyi field by long45343, PR #41'
    model.authored(list(f.tiles()))
    sand_finish(model,f.axes)
    for material in model.materials:
        material['name'] = material['name'].replace('garden ', 'Liuyi ')
    lo = np.min([p['min'] for p in model.parts],axis=0)
    hi = np.max([p['max'] for p in model.parts],axis=0)
    center = np.round((lo+hi)*.5,5)
    for node in model.nodes:
        node['translation'] = (np.asarray(node['translation'])-center).tolist()
    asset = model.save(out)
    anchor = OWNER+'.arrival'
    entities = [dict(id=OWNER,name='六一运动场 · 体育设施',p=center.tolist(),view=dict(kind='model',asset=KEY)),
                dict(id=anchor,name='六一运动场 · 北弯小球门',tags=['district.yanshan'],
                     p=f.world([-15.75,59.5,-2.925]).round(5).tolist(),
                     anchor=dict(travel=True,target=f.world([-19,59.5,-1.89]).round(5).tolist(),
                                 aliases=['六一小球门','北弯小球门']))]
    pack = dict(schema=1,id='campus.'+KEY,title='六一运动场 · 场内设施',map='campus',
                requires=['campus.world'],models={KEY:asset['path']},entities=entities)
    index = Path('content/authoring/districts/index.json')
    book = json.loads((ROOT/index).read_bytes())
    book['sites'] = [r for r in book['sites'] if r['id']!=SITE]
    (out/index).parent.mkdir(parents=True, exist_ok=True)
    (out/index).write_bytes(compact(book))
    record(out,site=SITE,area='yanshan',name='六一运动场 · 场内设施',codes=[],owner=OWNER,
           anchors=[anchor],origin=ORIGIN,signature=SIGNATURE,asset=asset,parts=model.parts,
           roles={p['id']:'lighting' for p in model.parts if '.light.' in p['id']},
           note='long45343 · PR #41。沿用场地实拍建模。四座横场球门各向场外移 0.45 米，保留边线球判定空间。')
    atlas_file = Path('content/campus/atlas.json')
    atlas = json.loads((ROOT/atlas_file).read_bytes())
    layer = dict(schema=1,name=KEY,geometry=atlas['geometry']['sha256'],contact=atlas['contact']['sha256'],
                 models={KEY:asset['sha256']},regions={KEY:np.r_[np.floor(lo[[0,2]]),np.ceil(hi[[0,2]])].astype(int).tolist()},
                 pages=[],supports=[],materials={})
    data = []
    for group,batches in f.contacts.items():
        tag = KEY+'-'+group
        for ref,buf in contact_pages('floor' if group in FLOORS else 'wall',f.world(np.concatenate(batches))):
            ref[2]=tag
            layer['pages'].append(ref)
            data.append(buf)
        if group in FLOORS:
            layer['supports'].append(tag)
        layer['materials'][tag] = MATERIAL[group]
    blob = zipped(binary(layer,b''.join(data)),7)
    (out/'public/campus').mkdir(parents=True,exist_ok=True)
    (out/'public'/LAYER).write_bytes(blob)
    ref = dict(path=LAYER,bytes=len(blob),sha256=sha256(blob).hexdigest())
    if any(r['path']==LAYER for r in atlas['layers']):
        atlas['layers'] = [ref if r['path']==LAYER else r for r in atlas['layers']]
    else:
        atlas['layers'].append(ref)
    for name,doc in [(atlas_file,atlas),(Path('content/packs/campus.'+KEY+'.json'),pack)]:
        (out/name).parent.mkdir(exist_ok=True,parents=True)
        (out/name).write_bytes(compact(doc)+b'\n')
    print(asset, 'sources',len(model.parts),'contacts',sum(r[3] for r in layer['pages']),ref,entities[1]['p'])


if __name__=='__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--blender',default=shutil.which('blender') or '/Applications/Blender.app/Contents/MacOS/Blender')
    parser.add_argument('--install',action='store_true')
    args = parser.parse_args()
    (ROOT/'local').mkdir(exist_ok=True)
    with TemporaryDirectory(dir=ROOT/'local') as tmp:
        path = Path(tmp)/'source.json'
        subprocess.run([args.blender,'-b','--factory-startup','--disable-autoexec','--python-exit-code','1',
                        '-P',str(HERE/'props_source.py'),'--',str(path)],check=True)
        out = Path(tmp)/'stage'
        build(json.loads(path.read_bytes()),out)
        for file in sorted(out.rglob('*')):
            if not file.is_file():
                continue
            dest = ROOT/file.relative_to(out)
            if dest.exists() and file.read_bytes()==dest.read_bytes():
                continue
            if not args.install:
                raise SystemExit('Generated file differs: '+str(file.relative_to(out)))
            dest.parent.mkdir(exist_ok=True,parents=True)
            shutil.copyfile(file,dest)

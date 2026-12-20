# SPDX-License-Identifier: MIT
"""Run only the signed numerical part of Qiongkura's PR 40, offline."""
from collections import defaultdict
from hashlib import sha256
import gzip
import json
import math
from pathlib import Path
import struct
import sys
from types import SimpleNamespace

HERE = Path(__file__).resolve().parent
IN = HERE/'inputs'
OUT = HERE/'output'
PINNED = HERE/'audited'


def unpack(raw):
    end = int.from_bytes(raw[:4],'little')+4
    return json.loads(raw[4:end]),raw[end:]


def output(filename,data):
    (OUT/filename).write_text(compact(data))


def compact(value):
    return json.dumps(value,separators=(',',':'),ensure_ascii=False,allow_nan=False)


def digest(data):
    return sha256(data).hexdigest()


class Page:
    def __init__(self,data):
        self.data = data

    def read_bytes(self):
        return self.data


def regular(root,key):
    if root == PINNED:
        return PINNED/Path(key).name
    return root[key]


def inputs():
    head,data = unpack((IN/'scene.wsp').read_bytes())
    atlas = json.loads((IN/'atlas.json').read_bytes())
    atlas['pages'] = head['pages']
    pages = {}
    offset = 0
    for row in head['pages']:
        size,key = row[10:12]
        pages['campus/pages/'+key+'.gz'] = Page(data[offset:offset+size])
        offset += size
    if offset!=len(data):raise ValueError('Truncated survey')
    plots = json.loads((IN/'plots.json').read_bytes())
    pack = json.loads((IN/'campus.hsroads.json').read_bytes())
    entities = [dict(id=p['id'],p=p['p'],plot=p) for p in plots]
    entities.extend(pack['entities'])
    # A measurement of a suggested pose, never a second live fleet.
    entities.append(dict(id='fleet.stock.139',ride=dict(access={})))
    atlas['stock'] = dict(units=[['fleet.stock.139',None,None,None,None]])
    return SimpleNamespace(root=pages,world=dict(entities=entities,atlas=atlas,index={e['id']:{} for e in entities}))


def read(_,name):
    return json.loads((PINNED/Path(name).name).read_bytes())


def binary(_,ref):
    data = (IN/Path(ref['path']).name).read_bytes()
    if digest(data)!=ref['sha256']:raise ValueError(ref['path'])
    return unpack(gzip.decompress(data))


def glb(raw):
    n = int.from_bytes(raw[12:16],'little')
    h = json.loads(raw[20:20+n])
    v = raw[28+n:]
    return h,[v[q['byteOffset']:q['byteOffset']+q['byteLength']]for q in h['bufferViews']]


# The standalone preview, source builder and publisher are not imported.
sys.modules['runtime'] = SimpleNamespace(Release=None,ROOT=PINNED,regular=regular,sha=digest)
sys.modules['build'] = SimpleNamespace(ROOT=PINNED,read=read)
sys.modules['road_preview'] = SimpleNamespace(_read=binary,_json=compact,_filename=None,finish=None,
                                             install=None,read_navigation=None)
sys.path.append(str(PINNED))
import huashan_east as east
from huashan_east import entries,lake,landmarks,xiyuan,court15,Ground,Surface,Scene

site = inputs()
world = site.world
atlas = world['atlas']
refs = {r['path'].split('/')[1].split('.')[0]:r for r in atlas['layers']}
hs,contacts = binary(site,refs['hsreal'])
header,_ = binary(site,refs['roadbed'])
bed = header['roadbed']
fit = binary(site,refs['sitefit'])[0]['fit']
prior = (IN/'prior-hsreal.bin.gz').read_bytes()
if east.HS!=digest(prior) or east.NAV!=atlas['navigation']['sha256']:
    raise ValueError('Survey revision')
former = unpack(gzip.decompress(prior))[0]
for old,current in zip(former['placements'],hs['placements'],strict=True):
    if old['asset']=='hsyard':
        old['sha256'] = current['sha256']
    if old!=current:raise ValueError('Changed address for '+current['asset'])
targets = {k:v[0] for k,v in east.CUT.items()} | landmarks.TARGETS
for name,key in targets.items():
    data = (IN/(name+'.glb.gz')).read_bytes()
    if digest(data)!=hs['models'][name] or former['models'][name]!=key:raise ValueError(name)
    if name=='hsyard':
        old = (IN/'prior-hsyard.glb.gz').read_bytes()
        if digest(old)!=key:raise ValueError(name)
        a,x = glb(gzip.decompress(old))
        b,y = glb(gzip.decompress(data))
        # .3 regraded these positions and normals, keeping every original
        # triangle index in all four nodes. Keep those edits on live faces.
        if a['nodes']!=b['nodes'] or {i for i,(p,q) in enumerate(zip(x,y,strict=True)) if p!=q}!={0,1,12}:
            raise ValueError('Resurvey the revised plaza')
    elif digest(data)!=key:raise ValueError(name)

east.check()
ground = Ground(*binary(site,atlas['contact']),bed)
east.grade(ground,bed)
landmarks.approaches(ground,bed)
lake.datum(ground,fit)
paths = entries.walks()
entries.fine_grade(ground,bed,paths,site)
nav,costs = binary(site,atlas['navigation'])
costs = entries.route_walks(nav,east.routing(nav,costs),paths)
placements = {p['asset']:p for p in hs['placements']}
east.trim_hill(site,hs,ground)
entries.settle_grass(site,placements,ground,paths,fit,bed)
court15.mask(site,placements,bed)
retained = []
for i,old,new in fit['grid']:
    x,z = 2*(i%1601)-1600,2*(i//1601)-1152
    if lake.inside(x,-z):continue
    if ground.grid[i]!=old:
        if not (-1110<=x<=-1096 and z==-386):raise ValueError(('Grade conflict',i,x,z,old,new,ground.grid[i]))
        continue
    retained.append([i,old,new])
fit['grid'] = retained
fit['roots'] = [r for r in fit['roots'] if r[0] not in (481,8584) and r[0] not in entries.TREES]
scenes = {k:Scene(site,ground) for k in east.CUT}
meshes = {k:Surface(ground) for k in east.CUT}
spans = defaultdict(list)


def record(fn,*args):
    def positions():
        return {(name,kind):len(obj.indices)//3 for kind,groups in [('mesh',meshes),('scene',scenes)] for name,obj in groups.items()}
    before = positions()
    result = fn(*args)
    for (name,kind),n in positions().items():
        start = before[name,kind]
        if n>start:spans[name].append([kind,start,n-start,fn.__module__,fn.__name__])
    return result


record(east.roadway,meshes)
record(east.canteen,meshes['hsyard'])
court,yard = scenes['hscourts'],scenes['hsyard']
# The .3 hscross pavement was already cut back to the same kerb. Its
# sloped landing terminates at X -1008.82. Do not remove or cover it.
if not any(a['id']=='hscross' and a['contacts']==1392 for a in fit['aprons']):raise ValueError('Missing hscross')
record(east.frontage,court)
record(east.furnish,court,yard)
record(east.hillside,court)
record(east.railing,yard)
# Rear landing 6 is only 1.5 m into the transition between the two
# grades. The original interpolation drags its door, lintel and soffit
# below the retained 8.36 m tread. Use the uphill storey at this return,
# including the two ends of its continuous gallery beam. The six frame
# heads keep their full thickness and clear 2.13 m at shoulder width.
elevation = court15.elevation


def entrance_height(h,u,v):
    y = elevation(h,u,v)
    t = max(0,min(1,(u-25.0)/1.4,(v+22.3)/3.1,(3.2-v)/2.2))
    if t>0:
        y += (elevation(h,29,6)-y)*t
    if abs(h-(court15.REAR+2.55))<.066:
        y += .05
    return y


court15.elevation = entrance_height
try:
    shell = court15.build_shell(site,ground)
finally:
    court15.elevation = elevation
record(court15.square,scenes,meshes,east.planter,east.bicycle)
record(entries.walk_meshes,meshes,paths)
record(entries.squares,meshes)
platform = xiyuan.extend(site,fit,ground,scenes['hsnorth'].steps)
record(xiyuan.furniture,platform,scenes['hsnorth'])
record(lake.build,site,fit,platform,yard,meshes['hsyard'])
record(entries.halls,court,world)
court15.address(world)
for x,y in [(-927.35,258.1),(-927.35,260.),(-929.9,266.65),(-988.1,315.4),(-989.7,324.)]:
    record(east.planter,court,x,y,court.ground(x,y)+.083,math.pi/2)
for i,color in enumerate(('4c7779','a05f3b','607188','414952','75869b')):
    x,y = -941.6+i*1.02,268.06
    record(east.bicycle,court,x,y,court.ground(x,y)+.106,color,1.31)
court.barriers.append(((-939.56,268.06,court.ground(-939.56,268.06)+.53),(4.96,1.68,.90),0))
entries.open_arc(placements['hscourts'])
entries.tree_positions(site,placements,ground,bed)
landmarks.hide_bridge(site,placements['hslake'])
landmarks.hide_entry(site,placements['hsactivity'])
landmarks.park(world,ground)
landmarks.stadium(placements['hstrack'])
east.streetscape(placements,ground)
east.garden_path(site,court.arch,placements['hsagro'])
for name in targets:
    raw = gzip.decompress((IN/(name+'.glb.gz')).read_bytes())
    if name in landmarks.TARGETS:
        scenes[name] = Scene(site,ground)
        doc,chunks = glb(raw)
        delta = landmarks.install(doc,chunks,name,scenes[name])
        raw = east.pack(doc,chunks)
    else:
        raw,delta = east.splice(raw,name,scenes[name],meshes[name],shell if name=='hsyard' else None)
    print(name,'delta',delta,'bytes',len(raw),'steps',len(scenes[name].steps),'boxes',len(scenes[name].barriers))
    (OUT/(name+'.glb')).write_bytes(raw)

landmarks.locations(world)
output('visits.json',[e for e in world['entities'] if e.get('anchor') or e['id']=='fleet.stock.139'])
output('spans.json',dict(groups=spans,cuts={k:v[1]for k,v in east.CUT.items()}))
output('boxes.json',{k:scene.barriers for k,scene in scenes.items()})
output('placements.json',hs['placements'])
output('bed.json',bed)
output('fit.json',fit)
output('navigation.json',nav)
(OUT/'costs.bin').write_bytes(costs)
output('steps.json',{k:s.steps for k,s in scenes.items()})
output('paving.json',scenes['hsactivity'].paving)

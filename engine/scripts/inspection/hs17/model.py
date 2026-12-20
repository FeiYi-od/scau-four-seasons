# SPDX-License-Identifier: MIT
"""HS17: preserve the submitted meshes and instance matrices in a regional GLB."""
from collections import defaultdict
from hashlib import sha256
from pathlib import Path
import json
import re
import sys
import numpy as np

from retire import SCALE, HERE, world

ROOT = HERE.parents[2]
sys.path[:0] = [str(p) for p in (HERE.parent/'garden', HERE.parent/'districts',
                                  ROOT/'scripts', ROOT/'scripts/campus')]
from garden_mesh import Model
from finishes import jpeg, field
from repeats import rails

OPEN = ('12/1F/14','12/1F/11','13/1F/16','13/1F/13','12/3F/5','13/3F/7')
# Rigid, one metre per metre. The old site's 0.935 plan fit applies only to
# the unchanged tower joint (71,0) or (71,16), never to a room or a door.
ORIGIN = np.array([71*SCALE,8*SCALE,0.])
PIVOT = world(ORIGIN).round(6)
AXIS = np.array([[1,0,0],[0,0,1],[0,-1,0]])


def shift(tag):
    return np.array([71,0 if tag=='12' else 16,0])*(SCALE-1)


def place(tag, xyz):
    return world(np.array(xyz)+shift(tag))


def wing(name):
    if name.startswith('HS17 '):
        return name[5:7]
    if name.startswith('HS_StairRest_'):
        return name.split('_')[2]
    if name.startswith('HS_'):
        return name[3:5]
    return name[:2]


def turn_doors(v, rows):
    for row in rows:
        # Hinge axis from the three steel pins in door_unit. Rotate the leaf
        # and its hardware as one part, leaving the transom and jambs fixed.
        d = row['d']
        x,y,z = (v-[row['x'],row['y'],row['z']]).T * np.array([d,d,1])[:,None]
        selected = (abs(x)<.459)&(abs(y+.121)<.12)&(z>-.01)&(z<2.006)
        if selected.sum()!=72:
            raise ValueError('Review changed door '+row['bay'])
        v[selected,0] = row['x'] + d*(-.446-(y[selected]+.1265))
        v[selected,1] = row['y'] + d*(-.1265+(x[selected]+.446))


def tile_map(k):
    # Seamless, mipmapped relief in the same metric grid as the source floor.
    rng = np.random.default_rng(121306)
    size = 512
    n = 8 if k=='brick' else 4
    y,x = np.indices((size,size),dtype='f4')/(size/n)
    if k=='brick':
        x += np.floor(y)*.5
    edge = np.minimum(np.abs(np.mod(x+.5,1)-.5),np.abs(np.mod(y+.5,1)-.5))
    seams = 1-np.clip((edge-.005)*64,0,1)
    shades = rng.uniform(-6,6,(n,n))[np.floor(y).astype(int),np.floor(x).astype(int)%n]
    base = 232 + shades + 3*field(rng,size,size,5) + 5*field(rng,size,size,0)
    base += (-55 if k=='tile' else 15)*seams
    return jpeg(np.broadcast_to(base[:,:,None],(size,size,3)),92)


def style(material):
    m = material.split('|')[-1].strip()
    if m in ('room_floor','floor_tile','floor_grey','paving','plaza_tile'):return 'tile'
    if m=='red_brick':return 'brick'
    if m in ('glass','glass_room','glass_strip','glass_dark','glass_blue','glazing_8'):return 'pane'
    if m.startswith('emit_') or m=='lamp':return 'lamp'
    return 'paint'


def bands(key,p):
    # Only the far draw uses a subset. All source indices and the full
    # object remain available at the same place up close. Keep spokes and
    # the two tyre rings visible even across the path.
    service = key.startswith('HS17')
    if '自行车' in key:return dict(near=21,reach=34,faces=[])
    if '地脚' in key:return dict(near=3,reach=4,faces=[])
    if '衣物' in key:return dict(near=8,reach=15,faces=[])
    if '单扇门' in key:return dict(near=9,reach=62,faces=[]) if len(p)<30 else coarse(p,9,62,96)
    if '空调外机' in key:return coarse(p,6,60,100)
    if '洗' in key:return coarse(p,5,24,82)
    if service and 'Service' in key:return coarse(p,10,14,78)
    if service and 'Loft' in key:return coarse(p,11,14,48)
    if service:return dict(near=10,reach=13,faces=[])
    return dict(near=11,reach=24,faces=[])


def coarse(p,near,reach,n):
    area = np.linalg.norm(np.cross(p[:,1]-p[:,0],p[:,2]-p[:,0]),axis=1)
    return dict(near=near,reach=reach,faces=np.sort(np.argsort(-area,kind='stable')[:min(n,len(p)-1)]).tolist())


class Dorm(Model):
    generator = 'Wushan • Huashan 12/13 • Qiongkura #37'

    def material(self,key):
        if key not in self.indices:
            i = super().material(key)
            m = self.materials[i]
            m['name'] = 'HS17 '+key
            if key=='lamp':
                m['emissiveFactor'] = [.80,.70,.52]
            if key in ('tile','brick'):
                self.bitmap(i,tile_map(key),False)
                m['pbrMetallicRoughness']['roughnessFactor'] = .48 if key=='tile' else .78
        return self.indices[key]

    def add_part(self, label, key, v, tri, rgb, refs, matrices=None):
        p = v[tri]
        normal = np.cross(p[:,1]-p[:,0],p[:,2]-p[:,0])
        normal /= np.maximum(np.linalg.norm(normal,axis=1,keepdims=True),1e-14)
        # Attribute tuples use original vertex indices. Never weld a railing
        # or round a bent balcony to a coarser position just to reduce size.
        colors = np.rint(np.clip(rgb,0,1)*255).astype('u1')
        n = np.rint(np.clip(normal,-1,1)*127).astype('i1')
        tags = np.c_[n,colors.view('i1')]
        shade, ix = np.unique(tags.view('V6').ravel(),return_inverse=True)
        unit = len(shade)
        unique, index = np.unique(tri.astype('i8')*unit+ix.reshape(-1,1),return_inverse=True)
        ind = unique//unit
        colors = np.ascontiguousarray(shade[unique%unit]).view('u1').reshape(-1,6)
        loc = v[ind]
        attrs = dict(POSITION=self.add(loc.astype('<f4'),'VEC3'),
                     NORMAL=self.add(colors[:,:3].view('i1'),'VEC3',True),
                     COLOR_0=self.add(colors[:,3:],'VEC3',True))
        if key in ('tile','brick'):
            side = abs(colors[:,:3].view('i1').astype(int)).argmax(1)
            uv = np.c_[np.where(side==0,loc[:,2],loc[:,0]),np.where(side==1,loc[:,2],loc[:,1])]
            uv /= ([1.92,.64] if key=='brick' else [2.,2.])
            attrs['TEXCOORD_0'] = self.add(uv.astype('<f4'),'VEC2')
        indices = self.add(index.ravel().astype('<u2' if len(unique)<65535 else '<u4'),'SCALAR')
        primitive = dict(attributes=attrs, indices=indices, material=self.material(key))
        extras = dict(siteZone='shell')
        node = dict(name=label, mesh=len(self.meshes), extras=extras)
        if matrices is not None:
            extras['sourceIds'] = [r['id'] for r in refs]
            extras['siteZone'] = 'furnishing'
            extras['siteBands'] = bands(refs[0]['mesh'],p)
            if all(ref.get('room') in self.rooms for ref in refs):
                extras['siteBands']['rooms'] = [self.rooms[ref['room']] for ref in refs]
            tt, rr, ss = zip(*matrices)
            inst = {k:self.add(np.asarray(a,dtype='<f4'),kind) for k,a,kind in (
                ('TRANSLATION',tt,'VEC3'),('ROTATION',rr,'VEC4'),('SCALE',ss,'VEC3'))}
            node['extensions'] = dict(EXT_mesh_gpu_instancing=dict(attributes=inst))
            for i,ref in enumerate(refs):
                ref['draw'].append(dict(node=label,instance=i,faces=len(tri)))
        else:
            extras['siteDetailScale'] = 3.4 if key=='paint' else 2.35
            if key in ('pane','lamp') or (key=='paint' and 'fittings' in label):
                extras['siteZone'] = 'furnishing'
            spans = []
            start = 0
            for ref,count in refs:
                spans.append([start,count,ref['id']])
                ref['draw'].append(dict(node=label,firstFace=start,faces=count))
                start += count
            assert start==len(tri)
            extras['sourceSpans'] = spans
        self.nodes.append(node)
        self.meshes.append(dict(primitives=[primitive]))
        self.faces += len(tri)*(len(refs) if matrices is not None else 1)


def instance(a,tag,flip):
    columns = a[:3,:3] * [flip,1,1]
    scale = np.linalg.norm(columns,axis=0)
    rotation = columns / scale
    yaw = np.arctan2(rotation[1,0],rotation[0,0])
    c,s = np.cos(yaw),np.sin(yaw)
    assert np.allclose(rotation,[[c,-s,0],[s,c,0],[0,0,1]],atol=2e-5)
    return (AXIS @ (a[:3,3]+shift(tag)-ORIGIN),
            [0,np.sin(yaw/2),0,np.cos(yaw/2)],scale[[0,2,1]])


def metadata(o):
    name,mesh = o['name'],o['mesh']
    role = 'other'
    for part,kind in [('Chair','seat'),('Loft','bed'),('Study','desk'),('Locker','locker'),
                      ('entry','service'),('屋面','roof'),('室内','stair'),('StairRest','stair'),
                      ('结构','floor'),('立面','wall'),('玻璃','window'),('洗','appliance'),
                      ('自行车','bicycle'),('衣','fabric'),('单扇门','entry')]:
        if part in name:
            role = kind
            break
    room = o.get('bay') or (name.split(' ')[1] if name.startswith('HS17 ') else None)
    level = re.search(r'([1-5])F',name)
    script = 'six.py' if name.startswith(('HS17 ','HS_StairRest','HS_Site')) else 'architecture.py'
    ref = dict(id='hs17.'+sha256(name.encode()).hexdigest()[:18], name=name, mesh=mesh, role=role,
               source='src/districts/huashan/dorm_12_13/'+script, collection=o['collection'],draw=[])
    if room:ref['room'] = room
    if level:ref['floors'] = [int(level[1])]
    return ref


def build(raw, dest, rows):
    model = Dorm('hs17')
    model.rooms = {}
    for r in rows:
        # Local room box, including enough of the balcony and gallery to
        # resolve the entire room before a visitor reaches either door.
        a = np.array([r['x'],r['y'],r['z']])+shift(r['bay'][:2])-ORIGIN
        near = -3.95 if r['bay'] in OPEN else -1.82
        corners = np.array([a+[-2.36,near*r['d'],-.23],a+[2.36,10.65*r['d'],3.44]])@AXIS.T
        model.rooms[r['bay']] = np.r_[corners.min(0),corners.max(0)].round(5).tolist()
    refs, groups, merged, parts, facades = [], defaultdict(list), defaultdict(list), [], []
    for o in json.loads((raw/'objects.json').read_bytes()):
        a = np.array(o['matrix'])
        flip = -1 if np.linalg.det(a[:3,:3])<0 else 1
        groups[o['key'],flip].append((o,a))
    bounds = []
    opened = []
    for (k,flip),obs in groups.items():
        with np.load(raw/f'{k}.npz') as m:
            v,t,slots = m['vertices'].astype('f8'),m['faces'],m['slots']
            styles = np.array([style(name) for name in m['materials']])[slots]
            colors = m['colors'][slots].copy()
        name = obs[0][0]['name']
        if name.endswith('02_立面'):
            doors = [r for r in rows if r['bay'] in OPEN and name.startswith('HS_'+r['bay'][:2]+'栋_'+r['bay'][3:5]+'_')]
            turn_doors(v,doors)
            opened.extend(r['bay'] for r in doors)
        if flip==-1:t=t[:,[0,2,1]]
        repeated = len(obs)>1
        records, matrices = [], []
        for o,a in obs:
            block = wing(o['name'])
            if name=='HS_Site_Aprons17':
                # The reference apron ends in the adjacent DS01 landing.
                # Use the original game-side terminal edge at either end.
                q = v.copy()
                q += np.where((q[:,1]>=16)[:,None],shift('13'),shift('12'))
                q[:,0] = np.interp(q[:,0],[-4.615,5.06247,21.93153,90.25405,93.385],
                                    [0,5.06247,21.93153,90.25405,98*SCALE])
                q[(v[:,0]==24)&(v[:,1]<=0),0] = 20*SCALE
            else:
                assert block in ('12','13'),o['name']
                q = v@a[:3,:3].T+a[:3,3]+shift(block)
            lo,hi = q.min(0),q.max(0)
            box = world(np.array([[x,y,z] for x in (lo[0],hi[0]) for y in (lo[1],hi[1]) for z in (lo[2],hi[2])]))
            ref = metadata(o)
            ref.update(triangles=len(t),bounds=[box.min(0).round(5).tolist(),box.max(0).round(5).tolist()])
            bounds.append(ref['bounds'])
            refs.append(ref)
            records.append(ref)
            if repeated:matrices.append(instance(a,block,flip))
        points = (v*[flip,1,1] if repeated else q-ORIGIN)@AXIS.T
        parts.append((points,t,styles,colors,records,matrices,k,flip,name,repeated))
        if not repeated and name.endswith('02_立面'):
            facades.append((points,t,styles,slots,colors,records[0]))
    rails(facades,model)
    for points,t,styles,colors,records,matrices,k,flip,name,repeated in parts:
        for key in sorted(set(styles.tolist())-{''}):
            mask = styles==key
            triangles = t[mask]
            color = colors[mask]
            if repeated:
                label = f'hs17-{k}-{"rev" if flip<0 else "std"}-{key}'
                model.add_part(label,key,points,triangles,color,records,matrices)
            else:
                # Group opaque spans by wing. Partitions splits each by floor.
                group = wing(name) if name.startswith(('HS_12栋','HS_13栋')) and key=='paint' else 'all'
                if key=='paint':
                    # Split large architectural shadow casters from the
                    # thin pipes, rails and fittings without changing topology.
                    a,b,c = points[triangles].transpose(1,0,2)
                    small = np.linalg.norm(np.cross(b-a,c-a),axis=1)<.038
                    if small.any():
                        merged['fittings',group].append((points,triangles[small],color[small],records[0]))
                    if small.all():continue
                    triangles,color = triangles[~small],color[~small]
                merged[key,group].append((points,triangles,color,records[0]))
    assert sorted(opened)==sorted(OPEN)
    for i,((key,_),items) in enumerate(merged.items()):
        points,triangles,colors,parts = [],[],[],[]
        first = 0
        for v,t,rgb,ref in items:
            points.append(v)
            triangles.append(t+first)
            colors.append(rgb)
            parts.append((ref,len(t)))
            first += len(v)
        model.add_part(f'hs17-part-{i}-{key}','paint' if key=='fittings' else key,np.concatenate(points),np.concatenate(triangles),np.concatenate(colors),parts)
    asset = model.save(dest)
    assert sum(p['triangles'] for p in refs)==asset['faces']
    print(asset,len(refs),'objects',flush=True)
    return asset,refs,[np.min(np.array(bounds)[:,0],axis=0).tolist(),np.max(np.array(bounds)[:,1],axis=0).tolist()]


if __name__ == '__main__':
    raw, out = map(Path,sys.argv[1:])
    data = build(raw,out,json.loads((raw/'rooms.json').read_bytes()))
    (out/'model.json').write_text(json.dumps(data,ensure_ascii=False))

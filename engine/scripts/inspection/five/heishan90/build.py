# SPDX-License-Identifier: GPL-3.0-only
"""Assemble only the street-facing authored NQ-007 kit against the live campus."""
from functools import lru_cache
import json
import math
from pathlib import Path
import sys

import bpy
from mathutils import Matrix, Vector
import numpy as np

HERE = Path(__file__).resolve().parent
SOURCE = HERE.parents[4] / 'models/heishan_lane'
sys.path[:0] = [str(HERE), str(SOURCE)]
import fit
from packet import Packet
from grade import resolve

src, dest = map(Path, sys.argv[sys.argv.index('--')+1:])
survey = json.loads((src/'survey.json').read_bytes())
origin = np.array(survey['p'])
grid = survey['grid']
angle = math.radians(fit.REF['yawDeg'])
c, s = math.cos(angle), math.sin(angle)
basis = np.array([[c,-s,0],[0,0,1],[-s,-c,0]])


def world(a):
    return np.asarray(a) @ basis.T + origin


@lru_cache(None)
def height(u, v):
    # Half-metre subcells share SurfaceData.height's NW/SE diagonal.
    x, _, z = world((u,v,0))
    a, b = (x-grid['x'])/grid['step'], (z-grid['z'])/grid['step']
    i,j = int(a),int(b)
    t,r = a-i,b-j
    y0,y1 = grid['rows'][j][i:i+2]
    y2,y3 = grid['rows'][j+1][i:i+2]
    return y0+(y1-y0)*t+(y2-y0)*r+max(t+r-1,0)*(y0-y1-y2+y3)-origin[1]


class Lane(fit.Pavement):
    # Carry the existing east axis out to service lane 854849171.0.
    # The narrow return to the existing verge stays well north of the
    # tree at -209.5/494.6, outside the line of the two stone stops.
    def __init__(self, group, islands, mats):
        super().__init__(group,height,islands,mats)
        for i in range(-5,2):
            for j in range(-40,-26):
                self.add(i,j)
        changes = resolve(world(self.vs).tolist(),self.top,survey['ground'])
        for i,lift in changes.items():
            u,v,z = self.vs[i]
            self.vs[i] = u,v,z+lift
        self.sid = [(a,a+1,b+1,b) for a,b in sorted(self.edges)]
        me = self.ob.data
        me.clear_geometry()
        me.from_pydata(self.vs,[],self.top+self.sid)
        me.polygons.foreach_set('material_index',[0]*len(self.top)+[1]*len(self.sid))
        self.tree = fit.BVHTree.FromPolygons(self.vs,self.top,all_triangles=True)

    def point(self, i, j):
        key = (i,j)
        if key not in self.points:
            u = 1.671 if i==4 else .5*i
            v = .5*j
            bed = height(u,v)
            # Continuous apron, with a feathered road edge and no buried
            # coplanar bottom face. Leave the four original treads alone.
            lift = .017+.050*max(0,min(1,(v+20)/2,(59-v)/2))
            self.points[key] = len(self.vs)
            self.vs.extend(((u,v,bed+lift),(u,v,bed-.095)))
        return self.points[key]


bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
group = bpy.data.collections.new(fit.LABEL)
scene.collection.children.link(group)
parts, mats = fit.assets(src/'src/candidate.blend')
report = {}
islands = fit.plants(scene,height,report)
assert fit.face(group,parts,mats)==8
front = len(group.objects)
pad = Lane(group,islands,mats)
fit.vehicles(group,parts,pad,islands,report)
fit.street(group,parts,pad,mats)
fit.planting(group,parts,pad,mats)
bpy.context.view_layer.update()
model = Packet(origin)
support = list(np.array(pad.vs)[np.array(pad.top)])
walls = []


def quad(rows,a,b,c,d):
    rows.extend([(a,b,c),(a,c,d)])


def block(x,y,width,depth,lo,hi,yaw=0,lid=False):
    ca,sa = math.cos(yaw),math.sin(yaw)
    ring = [(x+u*ca-v*sa,y+u*sa+v*ca) for u,v in
            [(-width/2,-depth/2),(width/2,-depth/2),(width/2,depth/2),(-width/2,depth/2)]]
    for p,q in zip(ring,ring[1:]+ring[:1]):
        quad(walls,(*p,lo),(*q,lo),(*q,hi),(*p,hi))
    if lid:
        quad(support,*[(*p,hi) for p in ring])


def post(u,v,w,h):
    foot = pad.at(u,v)
    foot = height(u,v) if foot is None else foot
    block(u,v,w,w,foot-.025,foot+h,lid=True)


for u in (0,-5.9):
    post(u,0,.395,.52)
for u,v in [(-16.8,-2.31),(-4.147,31.874),(6.84,57.62)]:
    post(u,v,.163,6.1)
for u,v in [(-12,-17),(-10.5,-16.6),(-9,-16),(-7.5,-15.5),(-6.2,-14.8),
            (-5.6,-13.6),(-5.2,-12.25),(-5.1,-10.8)]:
    post(u*.75+1,v*.75+1.2,.09,.74)

# The small real booth is behind the bend. Its ridge is a hipped cap.
base = max(height(u,v) for u in (5.65,10.35) for v in (-7,-4))+.04
block(8,-5.5,4.7,3,base-.4,base,lid=True)
block(8,-5.5,4.1,2.7,base,base+2.36)
a,b,d,e = [(x,y,base+2.36) for x,y in [(5.8,-6.95),(10.2,-6.95),(10.2,-4.05),(5.8,-4.05)]]
r,t = (7.35,-5.5,base+2.85),(8.65,-5.5,base+2.85)
quad(support,a,b,t,r)
quad(support,d,e,r,t)
support.extend([(b,d,t),(e,a,r)])
block(3.78,1.7,.48,.58,height(3.78,1.7)-.02,height(3.78,1.7)+1.42,lid=True)
for lo,hi in [(2.79,26.4),(30.2,53.81)]:
    block(3.71,(lo+hi)/2,.57,hi-lo,.86,3.72)
for j in range(96):
    v = j*.5+.25
    if 27.25<v<29.75:
        continue
    b = height(-3,v)
    for u in (-4.36,-1.64):
        quad(walls,(u,v-.25,b-.16),(u,v+.25,b-.16),(u,v+.25,b+.34),(u,v-.25,b+.34))
for v in (0,27.5,29.5,48):
    b = height(-3,v)
    quad(walls,(-4.36,v,b-.16),(-1.64,v,b-.16),(-1.64,v,b+.34),(-4.36,v,b+.34))
post(2.4,60,.56,3.8)

# Match left and right openings to retained 51 m gallery courses. The
# four continuous old gallery tops stay as supports and visual soffits.
# Keep new tile tops 18 mm proud of those plates, not coincident.
lift = -1.12+.018 - (origin[1]+.57+3.15+.045*3.15/3.14)
stands = []
for i,ob in enumerate(group.objects):
    label = ob.data.name.split('.')[0]
    part = label[-2:]
    if i<front:
        style = 'facade'
        if label.startswith('空调外机'):
            style = 'compressor' if '阳台' in label else 'bracket'
        model.add(style,ob,lift)
    elif ob==pad.ob:
        model.add('paving',ob)
    elif label.startswith('共享电单车'):
        # Select the visible ends of the original fitted rows, leaving
        # the crossing, tree pits and any active ride clear.
        pose = fit.I @ ob.matrix_world
        u,v,h = pose.translation
        if not ((u>-10.5 and (v<6 or 16<v<20 or 31<v<35 or 42<v<46)) or
                (-14<u<-11 and (v<2 or 27<v<31))):
            continue
        if any(math.dist(world((u,v,h))[[0,2]],[x,z])<2.2 for x,_,z in survey['vehicles']):
            continue
        model.add('stand'+part,ob)
        stands.append([u,v])
        sz = pose.to_scale().x
        block(u,v,.45*sz,1.45*sz,h-.09,h+.93*sz,pose.to_euler().z,lid=True)
    elif label.startswith('复叶枝'):
        model.add('leaf'+part,ob)
    elif label.startswith('细叶绿篱'):
        model.add('hedge'+part,ob)
    elif label.startswith('红叶灌木'):
        model.add('shrub'+part,ob)
    elif label.startswith(('斑驳行道树','树下转弯')):
        model.add('trunks',ob)
    else:
        model.add('street',ob)


def flatten(tri):
    return world(tri).round(5).reshape(-1,9).tolist()


def sole(u,v):
    h = pad.at(u,v)
    assert h is not None,(u,v)
    return world((u,v,h)).round(5).tolist()


road = [survey['start']] + [sole(u,v) for u,v in
        [(0,-19.75),(.34,-10),(.86,-2),(.86,1.4),(0,5),(0,15),(0,24),(-.62,28.3)]]
support = np.array(support)
assert np.all(np.cross(support[:,1]-support[:,0],support[:,2]-support[:,0])[:,2]>0)
assert len(stands)>15 and report['maxTireGap']<.001
print('Parking',len(stands),'of',report['bikes'],'tyre gap',report['maxTireGap'])
bounds = model.save(dest/'public/models/heishan90.glb.gz')
site = dict(key='heishan90',title='黑山 12 栋南巷',p=survey['p'],bounds=bounds,
            entry=road[-1],target=world((3.81,28.3,2.91)).round(5).tolist(),
            road=road,support=flatten(support),walls=flatten(walls),
            trees=survey['trees'],physical=[],render=survey['render'])
target = dest/'scripts/inspection/five/heishan90/site.json'
target.parent.mkdir(parents=True,exist_ok=True)
target.write_text(json.dumps(site,ensure_ascii=False,allow_nan=False,separators=(',',':'))+'\n',encoding='utf-8')
print('Installed',bounds,road,len(support),len(walls))

# SPDX-License-Identifier: GPL-3.0-only
"""Adapt the editable NQ-017 trial for a continuous west-east stair circuit.

Run under Blender with the first trial .blend as input and a new output path after --.
This is a game adaptation, not a claim about the built doors in Guangzhou.
"""
from collections import Counter
from pathlib import Path
import hashlib
import math
import sys

import bmesh
import bpy
from mathutils import Vector

source=Path(bpy.data.filepath)
destination=Path(sys.argv[sys.argv.index('--')+1]).resolve()
if not bpy.app.background or not source.is_file() or destination.suffix!='.blend' or destination.exists():
    raise ValueError('Open an exported north-door study in background mode and choose a fresh .blend path')
scene=bpy.context.scene
assert not bpy.data.libraries and 'WS North / trial' in bpy.data.collections
assert scene.unit_settings.system=='METRIC' and scene.unit_settings.scale_length==1
assert 'WS / north terrace' not in bpy.data.objects
changes=Counter()

def edit_blocks(object_name, change):
    """Operate on connected solids in east/up/south coordinates, one block per edit."""
    obj=bpy.data.objects[object_name]
    assert obj.data.users==1 and not obj.hide_render
    world=obj.matrix_world
    inverse=world.inverted()
    data=bmesh.new()
    data.from_mesh(obj.data)
    islands=[]
    for v in data.verts:
        if v.tag:
            continue
        v.tag=True
        island=[v]
        for q in island:
            for e in q.link_edges:
                n=e.other_vert(q)
                if not n.tag:
                    n.tag=True
                    island.append(n)
        islands.append(island)
    for island in islands:
        pts=[world@v.co for v in island]
        src=[Vector((v.x,v.z,-v.y)) for v in pts]
        low,high=(Vector(tuple(f(dim) for dim in zip(*src))) for f in (min,max))
        material=obj.data.materials[island[0].link_faces[0].material_index].name.split(' / ')[-1]
        blocks=change(low,high,material,src)
        if blocks is None:
            continue
        if not blocks:
            bmesh.ops.delete(data,geom=island,context='VERTS')
            continue
        for j,coords in reversed(list(enumerate(blocks))):
            target=island
            if j:
                copied=bmesh.ops.duplicate(data,geom=island+list({e for v in island for e in v.link_edges})+
                                             list({f for v in island for f in v.link_faces}))
                target=[copied['vert_map'][v] for v in island]
            for v,p in zip(target,coords):
                v.co=inverse@Vector((p.x,-p.z,p.y))
    data.normal_update()
    data.to_mesh(obj.data)
    data.free()
    obj.data.update()

def gap(pts,axis,a,b):
    """Clip axis-aligned boards and rail stock to either side of an opening."""
    lo=min(p[axis] for p in pts)
    hi=max(p[axis] for p in pts)
    sides=[]
    if lo<a-.005:
        sides.append((lo,min(a,hi)))
    if hi>b+.005:
        sides.append((max(b,lo),hi))
    result=[]
    for start,end in sides:
        ps=[p.copy() for p in pts]
        for p in ps:
            p[axis]=start+(end-start)*(p[axis]-lo)/(hi-lo)
        result.append(ps)
    return result

def entrance(lo,hi,material,pts):
    if 120.25<lo.x and hi.x<120.61 and lo.z<508.37 and hi.z>504.07:
        changes['west reveal']+=1
        return gap(pts,2,504.07,508.37)
    if hi.y<.12 and material in {'terrazzo','poolblue','honey'}:
        # The threshold and 1F datum are 100 mm. Bring the west walk from
        # 80 to 95 mm and shift the inlaid lines by the same amount.
        changes['west paving']+=1
        return [[Vector((v.x,v.y+.015,v.z)) for v in pts]]

def terrace(lo,hi,material,pts):
    if 503.4<lo.z and hi.z<503.55 and lo.y>5.16 and hi.y<6.42:
        if (lo.x+hi.x)/2>176.72 and (lo.x+hi.x)/2<179.58:
            changes['east bars']+=1
            return []
        if hi.x-lo.x>60:
            changes['east rails']+=1
            return gap(pts,0,176.697,179.613)
    # The original top of the east landing overlaps 69 cm of the long slab.
    if abs(lo.x-173.2)<.01 and abs(hi.x-181.7)<.01 and abs(hi.z-504.06)<.01:
        changes['landing seam']+=1
        return [[Vector((v.x,v.y,min(v.z,503.37))) for v in pts]]

edit_blocks('西侧连廊 · 1F',entrance)
edit_blocks('主馆 / 入口、立柱与北面骑楼',terrace)
assert changes['west reveal']>=15 and changes['east rails']==3 and changes['landing seam']==1 and changes['east bars']>=9,changes
assert changes['west paving']==15,changes

# Fixed jambs, stair threshold and matching guards on previously open edges.
vertices=[]
faces=[]
slots=[]
paints=[]
def box(x0,x1,y0,y1,z0,z1,finish='烟灰粉末钢'):
    assert x0<x1 and y0<y1 and z0<z1
    k=len(vertices)
    for y in (y0,y1):
        vertices.extend([(x0,-z1,y),(x1,-z1,y),(x1,-z0,y),(x0,-z0,y)])
    for indices in ((3,2,1,0),(4,5,6,7),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)):
        faces.append([k+i for i in indices])
        if finish not in paints:
            paints.append(finish)
        slots.append(paints.index(finish))

for x in (504.07,508.37):
    box(120.245,120.635,.06,3.49,x-.067,x+.067,'框架银')
    box(120.233,120.645,.12,1.14,x-.073,x+.073,'绿釉')
box(120.253,120.63,2.94,3.51,504.132,508.308,'浅色搪瓷')
box(120.247,120.63,2.87,2.945,504.132,508.308,'绿釉')
box(120.43,120.86,-.01,.10,504.07,508.37,'花岗岩')
box(120.54,120.62,.10,.104,504.148,508.292,'绿釉')

def rail(x1,x2,z1,z2):
    length=max(x2-x1,z2-z1)
    segments=math.ceil(length/1.5)
    def bar(low,high,s):
        box(x1-s,x2+s,5.22+low,5.22+high,z1-s,z2+s)
    bar(1.07,1.135,.041)
    bar(.115,.16,.034)
    bar(.59,.625,.022)
    for i in range(segments*6+1):
        t=i/(segments*6)
        x=x1+t*(x2-x1)
        z=z1+t*(z2-z1)
        main=i%6==0
        s=.027 if main else .009
        box(x-s,x+s,5.20 if main else 5.36,6.31,z-s,z+s,'烟灰粉末钢' if main else '框架银')

# The folded soffit hangs at 6.86 m and projects further north toward the
# east corner. Follow its diagonal, leaving at least 20 cm before the fins.
start,end=508.77,507.85
first=len(vertices)
rail(131.425,195.65,start,start)
for i in range(first,len(vertices)):
    x,y,z=vertices[i]
    vertices[i]=(x,y+(start-end)*(x-131.425)/(195.65-131.425),z)
rail(131.425,131.425,start,509.08)
rail(195.65,195.65,503.47,end)
rail(181.63,181.63,502.02,503.47)
geometry=bpy.data.meshes.new('WS / north terrace')
geometry.from_pydata(vertices,[],faces)
for mat in paints:
    geometry.materials.append(bpy.data.materials['SCAU · 馆 / '+mat])
geometry.polygons.foreach_set('material_index',slots)
geometry.update()
obj=bpy.data.objects.new(geometry.name,geometry)
bpy.data.collections['02 中 · 竞赛馆'].objects.link(obj)
scene['wushan.terrace_source_sha256']=hashlib.sha256(source.read_bytes()).hexdigest()
scene['wushan.terrace_note']='游戏改动。西侧一楼连廊局部开口，东平台护栏开口，二层为双向观景廊，未开放穿玻璃进入二层内场。'
bpy.context.view_layer.update()
destination.parent.mkdir(exist_ok=True,parents=True)
bpy.ops.wm.save_as_mainfile(filepath=str(destination),compress=True,check_existing=False)
print(dict(changes))
